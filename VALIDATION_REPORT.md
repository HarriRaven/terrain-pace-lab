# Terrain Pace Lab v0.3.5 shared-processor integration — validation report

Date: 4 August 2026  
Status: **PASS for app integration, private worker, and deployed database controller; full storage lifecycle awaits deployment of v0.3.5**

## Outcome

The failed native-R intake path has been retired. Completed-FIT browser
analysis and private contributed-FIT processing now share one JavaScript core
for decoding, route cleaning, exact 100 m chunks and compressed JSON terrain
matching. R remains downstream model-fitting software only.

The current public deployment was not changed. The live pilot remains closed.

## Executable results

| Check | Result |
|---|---:|
| Shared-processor Node tests | 15/15 passed |
| App, pilot-security and integration tests | 17/17 passed |
| JavaScript syntax checks | Passed |
| Netlify background-worker bundle | 1.2 MB, passed |
| Native synthetic FIT records | 201 |
| Exact browser chunks | 20 × 100 m |
| Legacy-compatible derived distance | 1,800 m |
| Genuine compressed terrain tiles decoded | 2 |
| Private schema allowlist | 74/74 columns |
| Production dependency vulnerabilities | 0 |
| Real participant FITs processed | 0 |

The deterministic v0.3.1 synthetic artifact SHA-256 is
`78bbe26805d5a5cfe9eb8860d84bdf0e8932446ce1d7f541265ab3980870273f`.

## Browser integration

- `shared-processor-loader.js` loads the browser-only bundle before the app.
- Completed FITs use the bundle's activity parser, route-quality report,
  chunker, static-tile loader and matcher.
- The existing v5.1 completed-FIT inversion, lap aggregation, warnings, map,
  charts and downloads remain downstream of those shared chunks.
- If versioned static coverage is unavailable, the existing browser Overpass
  fallback remains available. The private worker does not use Overpass.
- The browser bundle contains no private job controller, table names, service
  key name or database credential name.

## Private worker and deployed controller

The worker uses the existing server-only Supabase URL and service-role key; a
direct database URL is no longer required. Four transactional RPC functions
were installed in the live project for claim, active-state check, safe failure
and atomic finalisation.

Live verification showed all four functions are:

- `SECURITY INVOKER`;
- executable by `service_role`;
- not executable by `anon` or `authenticated`.

Rollback-only tests against the deployed schema passed for:

1. atomic queued-job claim;
2. active-state confirmation;
3. `chunk_table` artifact insertion and accepted/succeeded finalisation;
4. sanitised failed/rejected transition;
5. withdrawal winning before finalisation;
6. zero residual synthetic contributions and artifacts after rollback.

The earlier `chunk_table_json_gz`/`chunk_table` schema mismatch was corrected
before any live processing.

## Privacy and lifecycle controls

- Exact coordinates and absolute timestamps remain transient and are absent
  from the derived artifact.
- Filenames, device/profile fields and developer fields cannot enter the
  allowlisted serializer.
- Private raw and derived object names are deterministic only after internal
  UUID allocation and are never exposed in the browser bundle.
- Derived uploads are non-overwriting, downloaded again for SHA-256
  verification, and deleted if withdrawal wins before finalisation.
- The private worker trigger requires an independent constant-time-checked
  secret. The request contains only a queue-ready event, never a FIT.

## Live state after validation

- Collection: disabled.
- Active consent versions: none.
- Active invitations: none.
- Raw private objects: zero.
- Derived private objects: zero.
- Active processing jobs: zero.
- Previous synthetic contributions: withdrawn, with deletion completed.
- Security advisor: informational server-only RLS notices only; no warning or
  error findings.

## Remaining gate

Deploy v0.3.5 with `TPL_WORKER_TRIGGER_SECRET`, verify the closed state, then
open one synthetic-only test window and execute:

`upload → queued → processing → private derived artifact → accepted → withdrawal → raw and derived deletion`

Until that deployment test passes, do not enable real FIT collection or use a
family member's activity. UK governance, signed DPIA and ICO fee/registration
decisions remain separate pre-real-data gates.
