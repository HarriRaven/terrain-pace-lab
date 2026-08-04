# Terrain Pace Lab v0.3.4.2 model and validation notes

## Release decision

Model v5.1 is suitable for controlled browser-beta integration. It is a
corrected release, not a fresh refit and not a claim of production validation.
The fitted numerical behaviour of both source models is unchanged.

## Separate model roles

### Prospective GPX route prediction

- Artefact: `tpl_route_model_v5_1.json`
- Model ID: `tpl_route_v5_1_8athlete_20260803`
- Cohort: eight pseudonymous athletes
- Role: predict route pace from target flat pace, gradient, supported surface,
  climb context and the selected downhill mode
- Status: rolling-origin validated browser beta

The retained history-only Typical-mode validation covered 1,285 activities:
median absolute percentage error 5.67%, mean bias −0.02%, and 90th-percentile
absolute error 19.93%. Whole activities were held out. Earlier validation also
passed the per-athlete median-error gate.

### Completed-FIT flat-equivalent estimation

- Artefact: `tpl_completed_fit_model_v5_1.json`
- Model ID: `tpl_completed_fit_v5_1_6athlete_20260803`
- Cohort: six pseudonymous athletes
- Role: infer flat-equivalent pace from an already completed FIT activity
- Status: held-out validated browser beta

The completed-run layer uses a separately calibrated positive-grade energetic
scale of 0.8. On 446 later activities its mean per-activity log-HR RMSE was
0.06433, compared with 0.06616 for the former climb-context inversion. The
bootstrap interval was broad (0.7–1.2), so the value remains a beta point
estimate rather than a universal physiological constant.

Garmin power was not used as a model target for either independent model role.

## v5.1 release corrections

- Removed the completed-FIT calibration from the prospective route artefact.
- Added explicit training, validation, provenance, support and dependency
  metadata.
- Preserved the validated eight-athlete route model rather than replacing it
  with the available six-athlete private snapshot.
- Marked the legacy circular `delta_vs_flat` / `relative_power` fitting path as
  non-production in the private model release.
- Corrected future input-building logic so missing body mass excludes only
  Garmin-power comparator rows, not independent HR, surface or downhill rows.

## Browser parity

The v5.1 engine was compared against the source behaviour over flat paces from
3:00 to 10:00/km, grades from −15% to +15%, all four supported surfaces, both
downhill modes and multiple climb lengths.

| Test | Comparisons | Maximum difference |
|---|---:|---:|
| Prospective route predictions | 146,888 | 0 s/km |
| Completed-FIT predictions | 20,984 | 0 s/km |

The machine-readable summary is in `MODEL_V5_1_BROWSER_PARITY.json`.

## Supported inputs and limitations

- Supported surface effects: tarmac, gravel, hard trail and grass.
- Mud and sand are recorded but do not receive fitted multipliers.
- Model grade support is clamped at the published boundaries.
- Shoe choice and technicality are recorded but are not predictive inputs.
- Static OSM-derived terrain coverage is currently Great Britain and the
  Netherlands; fallback terrain lookup can fail or be rate-limited elsewhere.
- New prospective routes are still required before making a production-
  validation claim.
