# Terrain Pace Lab v0.3 browser beta

This is the controlled browser integration of the independently validated
eight-athlete v3 Terrain Pace Lab engine:

`tpl_independent_effort_v3_8athlete_uphill_context_20260729`

## What changed

- Replaced the legacy circular browser model with the independent v3 engine.
- Removed the universal 120-second-per-kilometre pace floor.
- Added **Typical** (q50) and **Performance** (q75) downhill modes.
- Added the validated climb-length-aware uphill pacing layer.
- Applied the supported surface multipliers:
  - Tarmac: 1.000×
  - Gravel: 1.011×
  - Hard trail: 1.041×
  - Grass: 1.016×
- Retained `wet_grass` as the stable internal data key while displaying
  **Grass** to users.
- Removed shoe and technicality effects from prediction. Both may still be
  recorded in downloads.
- Treats mud and sand as unsupported rather than inventing penalties.
- Rejects invalid coordinates, exact `(0,0)` records, and isolated
  multi-kilometre GPS teleports before distance or terrain processing.
- Moved **Load demo route** to the top-right page header.
- Updated model metadata, downloads, reports, explanations and confidence
  warnings.

## Scientific support boundaries

- Validated flat-pace range: 3:00–10:00/km.
- Grade values outside −15% to +15% use the nearest supported boundary and
  produce a warning.
- The climb-length correction is best supported through 2.4 km of continuous
  positive-grade climbing. Longer climbs are extrapolated and produce a
  warning.
- Typical q50 is the recommended default.
- Performance q75 changes downhill control only.

## Validation completed

- Production build and artifact validation passed.
- Browser engine checked against 2,666 offline q50/q75 downhill lookup points.
  Maximum numerical difference: approximately
  `1.05e-10 seconds per kilometre`.
- Typical and Performance are numerically identical on climbs.
- Performance is faster on supported descents.
- No legacy pace-floor, shoe-offset or technicality-offset code remains in the
  prediction path.
- Browser demo route completed in both modes.
- A synthetic GPX containing one `(0,0)` coordinate was analysed successfully;
  the point was removed and reported in Data quality.

## Important deployment note

This bundle does not include the large static OpenStreetMap terrain-tile
collection from the existing hosted platform. It retains the existing static
tile loader and Overpass fallback. Copy the production `terrain_tiles`
directory into `public/tpl/terrain_tiles` before replacing the established
hosted beta if static coverage must be preserved.
# v0.3.2 completed-run FIT uphill change

Completed FIT analysis now uses a separate energetic uphill model with a
positive-grade scale of 0.8 and no climb-length attenuation. The existing
climb-context layer remains unchanged for prospective GPX route prediction.

The FIT scale was selected using activity-weighted five-fold cross-validation
on earlier activities and checked on 446 later held-out activities. Mean
per-activity log-HR RMSE on meaningful uphill chunks was 0.06433, compared with
0.06616 for the previous climb-context FIT inversion. Garmin power was not
used. See `FIT_UPHILL_VALIDATION_REPORT.md` for limitations and full details.

