# Terrain Pace Lab v0.3.2 — FIT uphill beta overlay

This overlay adds the separately calibrated completed-run FIT uphill model.
It does not change prospective GPX route prediction.

## Scientific change

- Positive-grade FIT chunks use 0.8 of the Minetti energetic increment above
  flat running cost.
- The FIT adjustment is independent of contiguous climb length: every uphill
  chunk counts.
- Downhill Typical q50 control and supported surface multipliers are unchanged.
- Selection used activity-weighted five-fold CV on earlier activities; the
  final comparison used the athlete-specific later temporal split.
- Garmin power was not used.

See `FIT_UPHILL_VALIDATION_REPORT.md` and
`tpl_completed_fit_uphill_v1.json` for the audit.

## Safe repository update

Copy these files over the cloned `HarriRaven/terrain-pace-lab` repository.
Do not delete the existing repository or its `terrain_tiles` directory.

Then run:

```powershell
git status
git add index.html terrain-pace-lab.css terrain-pace-lab.js terrain-pace-model.js tpl-engine-v3.js tpl-independent-model-v3.json OSM_ATTRIBUTION.md MODEL_AND_VALIDATION_NOTES.md FIT_UPHILL_VALIDATION_REPORT.md tpl_completed_fit_uphill_v1.json browser_fit_uphill_test.json README_FIRST.md SHA256SUMS.txt
git commit -m "Add calibrated completed-run FIT uphill model"
git push origin main
```

## Release identity

- Application beta: v0.3.2
- Route model: `tpl_independent_effort_v3_8athlete_uphill_context_20260729`
- Completed-run model: `tpl_completed_fit_uphill_v1_20260731`
