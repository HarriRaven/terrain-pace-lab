# Static terrain tiles — ODbL derivative database

This directory contains the Great Britain and Netherlands OpenStreetMap-derived
terrain database used by Terrain Pace Lab. It is distributed under the Open
Database License (ODbL) 1.0, separately from the proprietary application code.

© OpenStreetMap contributors. See `../OSM_ATTRIBUTION.md` and
https://www.openstreetmap.org/copyright.

Run `scripts/build_static_terrain_tiles.R` from the repository root to rebuild
this folder.

The app expects:

```text
terrain_tiles/tile_index.json
terrain_tiles/gb/*.json.gz
terrain_tiles/nl/*.json.gz
```

Do not edit generated tile files manually.
