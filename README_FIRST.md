# Terrain Pace Lab v0.3.4.2 — contribution-management usability patch

This folder is a deployment-ready update for the Terrain Pace Lab GitHub
repository and Netlify deployment. It includes the integrated v5.1 route and
completed-FIT models but deliberately omits the 797 large `.json.gz` terrain
files. Extract it over the current repository so the existing
`terrain_tiles/gb` and `terrain_tiles/nl` folders remain in place.

## What changed

- Adds a permanent contribution-management link to the main-app footer, visible
  even while collection is disabled.
- Shows a prominent status/withdrawal button immediately after a successful
  contribution and gives explicit management instructions in the private
  receipt.
- Fixes deletion finalisation using the database-generated request timestamp.
- Fails closed on critical deletion-state database errors, cancels outstanding
  processing runs, verifies derived/lineage updates, and rotates the one-time
  deletion credential after successful withdrawal.

- The prospective GPX route model and completed-FIT model are separate,
  independently versioned artefacts.
- The browser now loads `tpl_route_model_v5_1.json` and
  `tpl_completed_fit_model_v5_1.json` through `tpl-engine-v5.1.js`.
- The validated numerical behaviour is unchanged from the source models; v5.1
  repairs provenance, role separation and release metadata.
- Visible version wording, dependency notices, OSM attribution and checksums
  are current.
- Adds invitation-only contribution, receipt, status, withdrawal and scheduled
  retention functions while leaving collection closed in Supabase.
- Adds explicit, unticked contribution confirmations after a completed FIT
  analysis. Ordinary analysis still uploads nothing.
- Adds a private one-file signed-upload flow and keeps the Supabase service-role
  key server-side.

## Publish safely

1. Back up or commit the current repository state.
2. Extract or copy the contents of this folder over the current repository,
   allowing files to be overwritten. Do not delete the repository first, and
   do not add the enclosing update folder as an extra level.
3. Confirm that `index.html` remains at the repository root.
   Also confirm that `terrain_tiles/gb` and `terrain_tiles/nl` still contain
   the existing `.json.gz` files.
4. Add the required Netlify environment variables listed in
   `PILOT_DEPLOYMENT_CHECKLIST.md`; mark the service-role key as secret.
5. Push the update and verify that ordinary GPX/FIT analysis still works and
   that the contribution panel remains hidden while collection is disabled.

Suggested command-line commit:

```text
git add -A
git commit -m "Apply v0.3.4.2 contribution management UX patch"
git push origin main
```

## Release identity

- Browser package: `v0.3.4.2-pilot-model-v5.1`
- Route model: `tpl_route_v5_1_8athlete_20260803`
- Completed-FIT model: `tpl_completed_fit_v5_1_6athlete_20260803`
- Terrain coverage: Great Britain and Netherlands, 797 static tiles
- Release date: 4 August 2026

## Scope and privacy

Ordinary analysis remains in the browser. The contribution interface appears
only when the database switch is enabled and a controller-approved consent
version is active. The supplied project remains closed, so deploying these
files alone cannot accept a contribution.

No RDS files, FIT files, athlete-level rows, private lineage registers or
private validation inputs are included.
