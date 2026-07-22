# Terrain Pace Lab v0.2 beta

Terrain Pace Lab is a browser-based running terrain analysis and route prediction tool. It analyses completed FIT/FIT.GZ activities and planned GPX routes, estimates terrain-adjusted pace, and predicts route time from a target flat-road pace.

This beta build adds support for **static OpenStreetMap-derived terrain tiles**. For Great Britain and the Netherlands, the app can use terrain files hosted with the static webpage instead of querying public Overpass servers for every activity. This is more suitable for beta testing because it avoids most public Overpass rate-limiting, timeout and CORS problems.


## v0.2 beta changes

This version adds beta-test feedback improvements:

- visible version/build labelling for easier bug reports;
- cache-busting for app files and Netlify cache headers;
- contextual information icons for analysis mode and shoe choice;
- terrain cost shown as minutes:seconds rather than raw seconds;
- an approximate terrain-cost breakdown by gradient, surface and technicality.

## Requirements

- A modern web browser.
- An internet connection for browser libraries, map tiles and terrain-tile downloads.
- An uncompressed `.fit`, compressed `.fit.gz`, or `.gpx` route file.

## Run locally

Open a terminal in this folder and start a local web server.

Windows:

```bash
py -m http.server 8000
```

macOS/Linux:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000/
```

Do not open `index.html` by double-clicking it. Browser security rules are much less reliable when the page is loaded directly from `file://`.

## Build static terrain tiles

Run the tile-builder from the main `running-pace-app` project root, not from inside this folder. The project root should contain:

```text
data/osm_tiles_gb/tile_index.rds
data/osm_tiles_nl/tile_index.rds
terrain-pace-lab-v2/
```

Then run in R/RStudio:

```r
source("terrain-pace-lab-v2/scripts/build_static_terrain_tiles.R")
```

This writes:

```text
terrain-pace-lab-v2/terrain_tiles/tile_index.json
terrain-pace-lab-v2/terrain_tiles/gb/*.json.gz
terrain-pace-lab-v2/terrain_tiles/nl/*.json.gz
terrain-pace-lab-v2/terrain_tiles/tile_manifest.csv
```

After building the tiles, commit and deploy the generated `terrain_tiles` folder with the app.

## Deploy to Netlify

Use the same Netlify settings as before:

```text
Build command: leave blank
Publish directory: .
```

If the site is connected to GitHub, commit and push your changes; Netlify should redeploy automatically.

## Privacy

Activity and route files are parsed in your browser and are not uploaded to a Terrain Pace Lab server. For Great Britain and the Netherlands, terrain lookup can use static OpenStreetMap-derived tiles hosted with the app. This avoids sending route-area bounding boxes to Overpass for supported regions.

If a route is outside the static terrain coverage, the app may fall back to public Overpass lookup if enabled in the code. Overpass requests can include small route-area bounding boxes, so avoid analysing private routes if that concerns you.

## Attribution

Terrain data derived from OpenStreetMap © OpenStreetMap contributors. OpenStreetMap data is available under the Open Database License.

FIT decoding uses `fit-file-parser`. Compressed FIT support uses `pako`. Mapping uses Leaflet. Predictions are estimates, not medical, training or safety advice.

## Beta bug reports

When reporting an issue, please include the visible version label shown in the app footer, the file type tested (`.fit`, `.fit.gz`, or `.gpx`), browser, device/watch source, and whether the route was in Great Britain, the Netherlands, or outside the static tile coverage.
