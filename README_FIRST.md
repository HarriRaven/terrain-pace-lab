# Terrain Pace Lab v0.3.5 — shared processor, model v5.1, closed pilot

This is a deployment-ready update for the Terrain Pace Lab GitHub repository
and Netlify site. It integrates the validated shared JavaScript processor into
completed-FIT analysis and adds the private Node background worker. Collection
remains disabled.

The package deliberately omits the 797 large production `.json.gz` terrain
files. Extract it over the existing repository rather than replacing the
repository directory, so `terrain_tiles/gb` and `terrain_tiles/nl` remain in
place.

## What changed

- Completed FITs now use `tpl-shared-processor.browser.mjs` for FIT decoding,
  route normalisation, exact 100 m chunks and static terrain matching.
- The private worker imports the same source modules and writes a privacy-safe,
  checksum-verified `chunk_table.json.gz` artifact.
- New jobs use pipeline `tpl_node_shared_v0.3.1` and schema
  `tpl_chunk_table_v1`.
- The worker uses service-role-only transactional Supabase RPCs. It does not
  require or store a direct database password.
- The worker trigger is a protected Netlify background function. The full FIT
  never enters the function request; it is downloaded from the private bucket.
- The 74-column privacy allowlist, no-power eligibility and legacy training
  distance convention remain unchanged.
- The existing route and completed-FIT v5.1 model logic, interface, downloads,
  warnings and contribution consent flow remain in place.

## Safe deployment

1. Commit or back up the current repository.
2. Copy this folder's contents over the repository root. Do not delete the
   existing terrain folders first.
3. Confirm `terrain_tiles/gb` and `terrain_tiles/nl` still contain the 797
   production tile files.
4. Add `TPL_WORKER_TRIGGER_SECRET` in Netlify with Functions scope. Generate a
   random value of at least 32 characters and mark it secret.
5. Keep the existing Supabase and origin variables. `TPL_TERRAIN_BASE_URL` is
   optional; Netlify's trusted `URL` variable is used by default.
6. Deploy, then complete the closed-state checks in
   `PILOT_DEPLOYMENT_CHECKLIST.md`.

The database RPC migration in `supabase/migrations` has already been applied to
the current Terrain Pace Lab project and is included here for repository
history and reproducibility.

## Release identity

- Browser package: `v0.3.5-shared-processor-pilot-model-v5.1`
- Shared processor: `tpl_node_shared_v0.3.1`
- Derived schema: `tpl_chunk_table_v1`
- Route model: `tpl_route_v5_1_8athlete_20260803`
- Completed-FIT model: `tpl_completed_fit_v5_1_6athlete_20260803`
- Terrain coverage: Great Britain and Netherlands, 797 production tiles
- Release date: 4 August 2026

## Scope and privacy

Ordinary analysis remains in the browser and makes no contribution request.
The contribution interface appears only when the database switch and an active
consent version are both enabled. Deploying this package alone cannot accept a
contribution because the live switch is currently off.

No real FIT, RDS file, athlete-level table, credential or private lineage
register is included. The only FIT in `tests/fixtures` is explicitly synthetic.
