# Terrain Pace Lab v2.3

Terrain Pace Lab is a browser-based running terrain analysis and route prediction tool.

## What is new in v2.3

This is a reliability patch for the hosted Netlify/GitHub Pages version.

- Fewer OpenStreetMap/Overpass lookup windows for long routes.
- Bounded Overpass geometry output to reduce response size.
- Slower retry/backoff after Overpass timeouts or rate limits.
- Additional Overpass endpoint fallback.
- Clearer terrain lookup quality summary in the Data quality panel.
- Fallback terrain selector for sections where OpenStreetMap lookup fails.
- Cleaner v2.3 labels in the app, footer and downloaded JSON.

## What was added in v2

- FIT and FIT.GZ upload support.
- GPX route prediction with headline route metrics, route modifier, slowdown estimate and difficulty score.
- Kilometre-by-kilometre predicted split table for GPX routes.
- Confidence / caution labelling based on OSM matching, steep gradients and limited-data surfaces.
- Display unit switch for min/km or min/mile.
- Downloadable JSON, CSV and self-contained HTML report.
- Demo route button for showing the tool without needing a file.
- Clearer privacy wording and optional data-contribution interest checkbox.
- Conservative browser pace floor for very fast predicted chunks.

## Requirements

- A modern web browser.
- An internet connection.
- For completed runs: a `.fit` or `.fit.gz` activity file.
- For route prediction: a `.gpx` route file.

## Run locally

### Windows

Double-click `start-windows.bat`, or open a terminal in this folder and run:

```bash
py -m http.server 8000
```

### macOS / Linux

Open a terminal in this folder and run:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000/
```

Do not open `index.html` directly from the file browser if you want automatic OpenStreetMap terrain lookup. A local server is required.

## Hosted use

This app can be deployed as a static site on Netlify or GitHub Pages. No build command is required; the publish directory is the repository root.

For Netlify:

```text
Build command: leave blank
Publish directory: .
```

When deployed, FIT/GPX parsing happens in the browser. The activity or route file is not uploaded by this tool. OpenStreetMap/Overpass requests may include small route-area bounding boxes so that terrain can be inferred.

## Overpass / OpenStreetMap limitations

Terrain lookup uses public Overpass endpoints. These services can be slow, rate-limited, or temporarily unavailable. Terrain Pace Lab v2.3 retries more slowly and uses fallback terrain where needed, but long or complex routes may still show a partial lookup warning.

Use the fallback terrain selector before analysis if you know the route is mostly road, gravel, trail, grass, mud or sand. This is used only where automatic terrain lookup is unavailable or incomplete.

## Files

Keep these files together in the same folder:

- `index.html`
- `terrain-pace-lab.css`
- `terrain-pace-lab.js`
- `terrain-pace-model.js`
- `README.md`
- `start-windows.bat`
- `start-mac-linux.sh`

## Notes

Predictions are estimates. They are not safety, coaching or medical advice. Route conditions, weather, fatigue, navigation, footwear, descent skill and surface wetness can all change real performance.


v2.3 notes
----------
- Fixes a browser map-matching crash caused by null geometry points returned by bounded Overpass queries.
- Uses shorter Overpass timeouts and fewer retries so failed map lookups fall back faster.
- Changes the OSM cache key so old failed lookups are not reused.
