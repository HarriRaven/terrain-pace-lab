# Terrain Pace Lab v0.3.3 — model v5.1 deployment

This folder is a deployment-ready update for the Terrain Pace Lab GitHub
repository and Netlify deployment. It includes the integrated v5.1 route and
completed-FIT models but deliberately omits the 797 large `.json.gz` terrain
files. Extract it over the current repository so the existing
`terrain_tiles/gb` and `terrain_tiles/nl` folders remain in place.

## What changed

- The prospective GPX route model and completed-FIT model are separate,
  independently versioned artefacts.
- The browser now loads `tpl_route_model_v5_1.json` and
  `tpl_completed_fit_model_v5_1.json` through `tpl-engine-v5.1.js`.
- The validated numerical behaviour is unchanged from the source models; v5.1
  repairs provenance, role separation and release metadata.
- Visible version wording, dependency notices, OSM attribution and checksums
  are current.
- The optional future-data wording now says `pseudonymised`, not `anonymised`.

## Publish safely

1. Back up or commit the current repository state.
2. Extract or copy the contents of this folder over the current repository,
   allowing files to be overwritten. Do not delete the repository first, and
   do not add the enclosing update folder as an extra level.
3. Confirm that `index.html` remains at the repository root.
   Also confirm that `terrain_tiles/gb` and `terrain_tiles/nl` still contain
   the existing `.json.gz` files.
4. Commit on a branch such as `integrate-model-v5.1`.
5. Preview the branch deployment and test one GPX prediction and one completed
   FIT analysis.
6. Merge to the Netlify production branch only after those checks pass.

Suggested command-line commit:

```text
git add -A
git commit -m "Integrate Terrain Pace Lab model v5.1"
git push -u origin integrate-model-v5.1
```

## Release identity

- Browser package: `v0.3.3-model-v5.1`
- Route model: `tpl_route_v5_1_8athlete_20260803`
- Completed-FIT model: `tpl_completed_fit_v5_1_6athlete_20260803`
- Terrain coverage: Great Britain and Netherlands, 797 static tiles
- Release date: 3 August 2026

## Scope and privacy

This release does not upload or retain FIT files. Analysis remains in the
browser. The future contribution checkbox records interest only and is not a
consent or upload mechanism. The separate FIT-contribution service must not be
enabled until its governance, security, deletion and ICO launch gates are met.

No RDS files, FIT files, athlete-level rows, private lineage registers or
private validation inputs are included.
