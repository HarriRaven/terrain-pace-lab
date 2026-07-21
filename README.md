# Terrain Pace Lab v2

Terrain Pace Lab is a browser-based running terrain analysis and route prediction tool.

## What is new in v2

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

## Privacy

Activity and route files are parsed in your browser. They are not uploaded to a Terrain Pace Lab server. The app does contact public online services for browser libraries, map tiles and OpenStreetMap/Overpass terrain lookup. Overpass requests can include small route-area bounding boxes, so avoid analysing private routes if that concerns you.

The optional data contribution checkbox does not send anything. It only records interest in your downloaded JSON/report.

## Included files

Keep these files together in the same folder:

- `index.html`
- `terrain-pace-lab.css`
- `terrain-pace-lab.js`
- `terrain-pace-model.js`
- `README.md`
- `start-windows.bat`
- `start-mac-linux.sh`

## Notes

Predictions are estimates. They are intended for training and route-planning insight, not safety, medical or race-critical decision-making.
