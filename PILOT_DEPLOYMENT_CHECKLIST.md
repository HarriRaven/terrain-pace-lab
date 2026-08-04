# Terrain Pace Lab v0.3.4.2 closed-pilot deployment checklist

## Safe deployment state

Deploying this package does not enable FIT collection. The Supabase project must
continue to satisfy all three conditions below:

- `tpl_pilot_settings.collection_enabled = false`;
- no `tpl_consent_versions` row is approved for live use; and
- no active invitation has been issued.

The optional contribution panel remains hidden in that state. Ordinary FIT and
GPX analysis stays in the browser.

## Netlify environment variables

Set these under **Project configuration → Environment variables** with the
Functions scope:

1. `SUPABASE_URL` — the Terrain Pace Lab project URL.
2. `SUPABASE_PUBLISHABLE_KEY` — the project's publishable key. This is designed
   for browser use and is returned only while collection is enabled.
3. `SUPABASE_SERVICE_ROLE_KEY` — mark this as **Contains secret values** and
   restrict it to Functions. Never paste it into a repository file or browser
   script.
4. `TPL_ALLOWED_ORIGINS` — exact comma-separated production origins, for
   example `https://example.netlify.app,https://example.org`. Do not add paths
   or trailing slashes.

Redeploy after changing environment variables. Values declared in
`netlify.toml` are not used for function runtime secrets.

## Closed-state acceptance test

After pushing the package:

1. Confirm the Netlify deploy succeeds and all six functions are listed.
2. Open `/.netlify/functions/pilot-config` and confirm
   `"available": false`.
3. Test a familiar GPX route and completed FIT analysis.
4. Confirm the contribution panel does not appear.
5. Confirm the footer still shows **Manage or delete a FIT contribution** and
   that the link opens `manage-contribution.html` while collection is disabled.
6. Confirm Supabase still has zero FIT objects and zero contribution rows.
7. Confirm the scheduled `retention-cleanup` function is present.

After the next synthetic test, also confirm that the withdrawal response is
`withdrawn`, its deletion request is `completed`, its processing run is
`cancelled`, both private buckets are empty, and the same deletion credential
can no longer be used.

## Before synthetic end-to-end testing

Synthetic testing may proceed before ICO registration, but only after:

- the development consent documents have fixed version labels and hashes;
- a synthetic-only invitation has been created;
- the allowed Netlify origin is correct;
- deletion, retention and log checks are ready; and
- `collection_enabled` is switched on only for the test window and switched off
  immediately afterwards.

Use a generated FIT containing no real route, time, device or physiological
information. Delete the synthetic contribution and invitation after the test.

## Before any real invited contributor

Do not enable collection until all of these are complete:

- ICO registration and fee;
- signed-off DPIA;
- final privacy notice, terms and explicit-consent wording;
- version hashes registered and the version approved in Supabase;
- Supabase and Netlify data-processing/transfer records completed;
- tested raw, derived, withdrawal, model-lineage and backup deletion paths;
- security/log review showing no credentials, filenames, routes or FIT content;
- processor adapter validated against the established 100 m pipeline; and
- appropriate legal review of participant-facing wording.

## Live activation order

1. Register one approved consent version and set its `live_from` timestamp.
2. Issue one high-entropy, limited-use invitation.
3. Recheck the security and performance advisors.
4. Set `collection_enabled = true` last.
5. Make one controller-owned pilot contribution and verify receipt, status and
   deletion before inviting anyone else.

To close the pilot, set `collection_enabled = false` first. Existing deletion
and status endpoints remain usable while collection is closed.
