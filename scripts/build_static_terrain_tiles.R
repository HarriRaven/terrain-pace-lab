# Build lightweight static OSM terrain tiles for Terrain Pace Lab.
#
# Run this from the main running-pace-app project root, i.e. the folder that
# contains data/osm_tiles_gb and data/osm_tiles_nl. If the Terrain Pace Lab
# static app lives somewhere else, change app_dir below.

library(sf)
library(dplyr)
library(purrr)
library(tibble)
library(jsonlite)
library(readr)

# -----------------------------------------------------------------------------
# User settings
# -----------------------------------------------------------------------------

app_dir <- "terrain-pace-lab-v2"   # set to "." if running from inside the app folder
out_dir <- file.path(app_dir, "terrain_tiles")

input_sets <- tibble::tribble(
  ~coverage,       ~prefix, ~tile_index_path,
  "Great Britain", "gb",    "data/osm_tiles_gb/tile_index.rds",
  "Netherlands",   "nl",    "data/osm_tiles_nl/tile_index.rds"
)

# Geometry simplification tolerance in metres. Increase to reduce tile size;
# decrease if map matching becomes too coarse. 3-5 m is a good beta range.
simplify_tolerance_m <- 4

# Compress output tiles. The browser app reads these with pako.
write_compressed_tiles <- TRUE

# -----------------------------------------------------------------------------
# Helpers
# -----------------------------------------------------------------------------

normalise_tile_url <- function(prefix, filename) {
  gsub("\\\\", "/", file.path("terrain_tiles", prefix, filename))
}

clean_tag <- function(x) {
  if (is.null(x) || length(x) == 0) return(NULL)
  x <- x[[1]]
  if (is.null(x) || length(x) == 0 || is.na(x) || identical(x, "")) return(NULL)
  as.character(x)
}

get_tag <- function(row, nm) {
  if (!nm %in% names(row)) return(NULL)
  clean_tag(row[[nm]])
}

feature_id <- function(row, fallback) {
  candidates <- c("osm_row_id", "osm_id", "id", "fid")
  
  for (nm in candidates) {
    if (nm %in% names(row)) {
      val <- clean_tag(row[[nm]])
      if (!is.null(val) && nzchar(val)) return(val)
    }
  }
  
  fallback
}

line_to_coords <- function(geom) {
  xy <- sf::st_coordinates(geom)
  
  # For LINESTRING after st_cast, X and Y are lon/lat in EPSG:4326.
  coords_df <- data.frame(
    lon = round(xy[, "X"], 7),
    lat = round(xy[, "Y"], 7)
  )
  
  unname(split(coords_df, seq_len(nrow(coords_df)))) |>
    purrr::map(~ c(.x$lon, .x$lat))
}

sf_tile_to_ways <- function(tile_sf, prefix, tile_id) {
  if (is.null(tile_sf) || nrow(tile_sf) == 0) return(list())
  
  tile_sf <- sf::st_as_sf(tile_sf)
  tile_sf <- sf::st_make_valid(tile_sf)
  tile_sf <- sf::st_transform(tile_sf, 3857)
  
  tile_sf <- suppressWarnings(
    sf::st_simplify(
      tile_sf,
      dTolerance = simplify_tolerance_m,
      preserveTopology = TRUE
    )
  )
  
  tile_sf <- sf::st_transform(tile_sf, 4326)
  
  tile_sf <- suppressWarnings(
    sf::st_cast(tile_sf, "LINESTRING", warn = FALSE)
  )
  
  if (!nrow(tile_sf)) return(list())
  
  purrr::map(seq_len(nrow(tile_sf)), function(i) {
    row <- tile_sf[i, ]
    geom <- sf::st_geometry(row)[[1]]
    coords <- line_to_coords(geom)
    
    if (length(coords) < 2) return(NULL)
    
    tags <- list(
      highway    = get_tag(row, "highway"),
      surface    = get_tag(row, "surface"),
      tracktype  = get_tag(row, "tracktype"),
      smoothness = get_tag(row, "smoothness")
    )
    
    tags <- tags[!vapply(tags, is.null, logical(1))]
    
    id_base <- feature_id(row, paste0(tile_id, "_", i))
    
    list(
      id = paste0(prefix, "_", id_base, "_", i),
      tags = tags,
      geometry = coords
    )
  }) |>
    purrr::compact()
}

write_tile_json <- function(tile_obj, path, compressed = TRUE) {
  json <- jsonlite::toJSON(
    tile_obj,
    auto_unbox = TRUE,
    null = "null",
    digits = 7,
    pretty = FALSE
  )
  
  dir.create(dirname(path), recursive = TRUE, showWarnings = FALSE)
  
  if (compressed) {
    con <- gzfile(path, open = "wt", compression = 9)
    on.exit(close(con), add = TRUE)
    writeLines(json, con, useBytes = TRUE)
  } else {
    writeLines(json, path, useBytes = TRUE)
  }
}

make_flat_tile_index <- function(tile_manifest) {
  required_cols <- c(
    "id", "coverage", "prefix",
    "west", "south", "east", "north",
    "url", "compressed", "n_ways"
  )
  
  missing_cols <- setdiff(required_cols, names(tile_manifest))
  
  if (length(missing_cols) > 0) {
    stop(
      "Tile manifest is missing required columns: ",
      paste(missing_cols, collapse = ", ")
    )
  }
  
  tile_manifest |>
    dplyr::mutate(
      id = as.character(id),
      coverage = as.character(coverage),
      prefix = as.character(prefix),
      west = as.numeric(west),
      south = as.numeric(south),
      east = as.numeric(east),
      north = as.numeric(north),
      url = gsub("\\\\", "/", as.character(url)),
      compressed = as.logical(compressed),
      n_ways = as.integer(n_ways)
    ) |>
    dplyr::filter(
      !is.na(id),
      nzchar(id),
      !is.na(url),
      nzchar(url),
      is.finite(west),
      is.finite(south),
      is.finite(east),
      is.finite(north),
      west >= -180,
      east <= 180,
      south >= -90,
      north <= 90,
      east > west,
      north > south
    ) |>
    dplyr::select(
      id, coverage, prefix,
      west, south, east, north,
      url, compressed, n_ways
    ) |>
    dplyr::arrange(prefix, id)
}

validate_written_tile_index <- function(index_path) {
  idx <- jsonlite::fromJSON(index_path, simplifyVector = FALSE)
  
  if (is.null(idx$tiles) || length(idx$tiles) == 0) {
    stop("tile_index.json validation failed: no tiles found.")
  }
  
  first_tile <- idx$tiles[[1]]
  
  # This catches the previous bad structure:
  # tiles: [[{...}], [{...}]]
  if (is.null(names(first_tile)) || !"id" %in% names(first_tile)) {
    stop(
      "tile_index.json validation failed: tiles are not a flat array of objects. ",
      "Expected tiles[0].id, but did not find it."
    )
  }
  
  required_fields <- c(
    "id", "coverage", "prefix",
    "west", "south", "east", "north",
    "url", "compressed", "n_ways"
  )
  
  missing_fields <- setdiff(required_fields, names(first_tile))
  
  if (length(missing_fields) > 0) {
    stop(
      "tile_index.json validation failed: first tile is missing fields: ",
      paste(missing_fields, collapse = ", ")
    )
  }
  
  message("tile_index.json validation passed.")
  message("First tile id: ", first_tile$id)
  message("First tile url: ", first_tile$url)
  
  invisible(TRUE)
}

process_tile_set <- function(coverage, prefix, tile_index_path) {
  if (!file.exists(tile_index_path)) {
    warning("Missing tile index: ", tile_index_path)
    return(tibble::tibble())
  }
  
  tile_index <- readRDS(tile_index_path) |>
    dplyr::filter(!is.na(file_path), file.exists(file_path))
  
  message("Processing ", coverage, ": ", nrow(tile_index), " tiles")
  
  purrr::map_dfr(seq_len(nrow(tile_index)), function(i) {
    row <- tile_index[i, ]
    tile_id <- as.character(row$tile_id)
    
    out_name <- paste0(
      tile_id,
      if (write_compressed_tiles) ".json.gz" else ".json"
    )
    
    out_path <- file.path(out_dir, prefix, out_name)
    out_url <- normalise_tile_url(prefix, out_name)
    
    tile_sf <- readRDS(as.character(row$file_path))
    ways <- sf_tile_to_ways(tile_sf, prefix = prefix, tile_id = tile_id)
    
    if (!length(ways)) {
      return(tibble::tibble())
    }
    
    tile_obj <- list(
      schemaVersion = 1,
      tileId = tile_id,
      coverage = coverage,
      ways = ways
    )
    
    write_tile_json(
      tile_obj,
      out_path,
      compressed = write_compressed_tiles
    )
    
    if (i %% 25 == 0) {
      message("  ", coverage, ": ", i, " / ", nrow(tile_index), " tiles")
    }
    
    tibble::tibble(
      id = tile_id,
      coverage = coverage,
      prefix = prefix,
      west = as.numeric(row$xmin),
      south = as.numeric(row$ymin),
      east = as.numeric(row$xmax),
      north = as.numeric(row$ymax),
      url = out_url,
      compressed = write_compressed_tiles,
      n_ways = length(ways),
      size_bytes = file.info(out_path)$size
    )
  })
}

# -----------------------------------------------------------------------------
# Build
# -----------------------------------------------------------------------------

dir.create(out_dir, recursive = TRUE, showWarnings = FALSE)

tile_manifest <- purrr::pmap_dfr(input_sets, process_tile_set)

if (nrow(tile_manifest) == 0) {
  stop("No static terrain tiles were written. Check input tile indexes and paths.")
}

tile_index_tbl <- make_flat_tile_index(tile_manifest)

if (nrow(tile_index_tbl) == 0) {
  stop("No usable static terrain tiles were available for tile_index.json.")
}

index_obj <- list(
  schemaVersion = 1,
  generatedAt = format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC"),
  coverage = sort(unique(tile_index_tbl$coverage)),
  tileCount = nrow(tile_index_tbl),
  totalSizeBytes = sum(tile_manifest$size_bytes, na.rm = TRUE),
  tiles = tile_index_tbl
)

index_path <- file.path(out_dir, "tile_index.json")

jsonlite::write_json(
  index_obj,
  path = index_path,
  dataframe = "rows",
  auto_unbox = TRUE,
  pretty = TRUE,
  digits = 7,
  null = "null"
)

validate_written_tile_index(index_path)

readr::write_csv(
  tile_manifest,
  file.path(out_dir, "tile_manifest.csv")
)

message("Static terrain tiles written to: ", normalizePath(out_dir, mustWork = FALSE))
message("Tiles: ", nrow(tile_manifest))
message("Usable index tiles: ", nrow(tile_index_tbl))
message(
  "Total size: ",
  round(sum(tile_manifest$size_bytes, na.rm = TRUE) / 1024^2, 1),
  " MB"
)
