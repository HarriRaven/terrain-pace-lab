# OpenStreetMap attribution and ODbL notice

Terrain data and map content used by Terrain Pace Lab include information derived from OpenStreetMap.

© OpenStreetMap contributors. OpenStreetMap data is available under the Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright

## Map display

Interactive maps use OpenStreetMap standard raster tiles where available. Attribution must remain visible on or adjacent to the map and link to the OpenStreetMap copyright page.

## Terrain database

The app's terrain files retain selected path and road geometries and tags used for running-terrain inference, including `highway`, `surface`, `tracktype` and `smoothness`. Because actual geometries and a systematic extraction are retained, this dataset is treated conservatively as an ODbL derivative database, separate from Terrain Pace Lab's proprietary software.

Any public use of a substantial OSM-derived terrain database must:

- provide appropriate attribution;
- identify the ODbL licence;
- keep the terrain database logically and legally separate from proprietary application code and private athlete data; and
- provide the derivative database, or the changes needed to reproduce it from OpenStreetMap, on ODbL terms when the share-alike obligation applies.

The applicable Great Britain and Netherlands derivative database is distributed
in this repository under `terrain_tiles/`. Its coverage, tile bounds,
generation timestamp and object paths are recorded in
`terrain_tiles/tile_index.json` and `terrain_tiles/tile_manifest.csv`. The
reproducible extraction script is `scripts/build_static_terrain_tiles.R`.

The contents of `terrain_tiles/` are offered under ODbL 1.0. The proprietary
project licence does not apply to that directory.

No raw or derived athlete data is included in the OSM-derived terrain database.
