# Completed-run FIT uphill calibration retained in model v5.1

This report documents the calibration retained unchanged in
`tpl_completed_fit_model_v5_1.json`. The v5.1 release separates it from the
prospective route model and adds lineage metadata; it does not refit the 0.8
coefficient.

## Decision

Adopt a **FIT-only positive-grade energetic scale of 0.8**, independent of contiguous climb length. The prospective GPX route-prediction model remains unchanged.

## Evidence

- Source: 6 athletes, 3,121 activities and 240,374 eligible HR/terrain chunks.
- Selection: activity-weighted five-fold CV on earlier activities, evaluated only on chunks at least 2% uphill.
- Bootstrap scale interval: 0.7 to 1.2; median 0.8.
- Later temporal test: mean per-activity log-HR RMSE 0.06433, versus 0.06616 for the old climb-length FIT method (2.76% lower).
- Garmin power was not used.

The gain in overall HR error is modest because most chunks are flat or gently graded. On meaningful uphill chunks, however, the old method retains a systematic underprediction of effort; the calibrated curve is much closer to the full energetic relationship.

## Behaviour

- Every positive-grade chunk counts, including isolated and short climbs.
- The uphill scale is applied to Minetti cost above the flat cost, then converted to a pace multiplier at the runner's inferred flat pace.
- Grades are supported through +15%; larger grades are clamped and flagged.
- Downhill q50 control and the existing tarmac/gravel/hard-trail/grass surface multipliers are unchanged.
- Mud and sand remain unsupported.

## Browser and supplied-FIT regression checks

- 800 route-prediction comparisons between v0.3.1 and v0.3.2 were identical
  to machine precision (maximum difference 0 seconds/km).
- Completed-run downhill multipliers were unchanged at −3%, −8% and −15%,
  with the flat point also unchanged.
- On `Mundaydean_madness.fit` (15.390 km; 4:54.9/km elapsed pace), a
  tarmac-only diagnostic isolates the uphill-engine effect:
  - previous climb-context FIT inversion: 4:45.3/km;
  - new energetic FIT inversion: 4:18.6/km.

The browser's mapped surface correction is retained and will make the final
flat-equivalent pace faster where trail is detected. Based on the earlier
v0.3.1 result, the expected full result is around 4:12/km, but this is an
inference until the file is rerun with the live terrain lookup; it is not used
as a calibration target.

## Qualification

This is a held-out beta calibration, not an immutable physiological constant. The six-athlete FIT/HR dataset is smaller than the eight-athlete route-model dataset, and nearby scales from roughly 0.7 to 1.0 perform similarly. New submitted routes should be used for prospective confirmation before a production-validation claim.
