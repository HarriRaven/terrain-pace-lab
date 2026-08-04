import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { __test } from "../netlify/functions/_shared/pilot-service.mjs";
import { HttpError, readJson, requireAllowedOrigin } from "../netlify/functions/_shared/http.mjs";

function minimalFit() {
  const bytes = Buffer.alloc(14);
  bytes[0] = 14;
  bytes.write(".FIT", 8, "ascii");
  return bytes;
}

test("FIT validation accepts plain and gzip-wrapped FIT headers", () => {
  const fit = minimalFit();
  assert.equal(__test.validFitPayload(fit), true);
  assert.equal(__test.validFitPayload(gzipSync(fit)), true);
});

test("FIT validation rejects arbitrary and invalid gzip bytes", () => {
  assert.equal(__test.validFitPayload(Buffer.from("not a fit")), false);
  assert.equal(__test.validFitPayload(Buffer.from([0x1f, 0x8b, 0, 1, 2, 3])), false);
});

test("consent must contain every affirmative field", () => {
  const complete = {
    isUkBased: true,
    isAtLeast18: true,
    ownsActivity: true,
    consentsSpecialCategoryProcessing: true,
    permitsResearchUse: true,
    permitsPotentialCommercialUse: true,
    acceptsRouteProcessing: true,
    acceptsRaw30DayRetention: true,
    acceptsDerived3YearRetention: true,
  };
  assert.doesNotThrow(() => __test.assertAllConsent(complete));
  assert.throws(() => __test.assertAllConsent({ ...complete, ownsActivity: false }), HttpError);
});

test("credential identifiers and checksums are strictly validated", () => {
  assert.doesNotThrow(() => __test.assertHexSha256("a".repeat(64)));
  assert.throws(() => __test.assertHexSha256("A".repeat(64)), HttpError);
  assert.doesNotThrow(() => __test.assertUuid("89d3a324-7bd8-4de1-8c57-591183af3fc8"));
  assert.throws(() => __test.assertUuid("../../etc/passwd"), HttpError);
});

test("withdrawal completion is always later than the database request timestamp", () => {
  const requestedAt = "2026-08-04T08:13:45.289Z";
  const completedAt = __test.completionTimestamp(requestedAt, Date.parse(requestedAt) - 5000);
  assert.ok(Date.parse(completedAt) > Date.parse(requestedAt));
});

test("database errors and zero-row state updates fail closed", () => {
  assert.throws(
    () => __test.requireDbSuccess({ data: null, error: { code: "23514" } }, "deletion_request_update_failed", true),
    /deletion_request_update_failed/,
  );
  assert.throws(
    () => __test.requireDbSuccess({ data: null, error: null }, "withdrawal_completion_update_failed", true),
    /withdrawal_completion_update_failed/,
  );
  assert.deepEqual(__test.requireDbSuccess({ data: [], error: null }, "processing_cancel_failed"), []);
});

test("mutating requests fail closed when the Origin is absent or unapproved", () => {
  const previous = process.env.TPL_ALLOWED_ORIGINS;
  process.env.TPL_ALLOWED_ORIGINS = "https://terrain.example,https://preview.example";
  assert.doesNotThrow(() => requireAllowedOrigin(new Request("https://terrain.example/api", { headers: { origin: "https://terrain.example" } })));
  assert.throws(() => requireAllowedOrigin(new Request("https://terrain.example/api")), HttpError);
  assert.throws(() => requireAllowedOrigin(new Request("https://terrain.example/api", { headers: { origin: "https://evil.example" } })), HttpError);
  process.env.TPL_ALLOWED_ORIGINS = previous;
});

test("JSON reader rejects non-JSON and oversized bodies", async () => {
  await assert.rejects(() => readJson(new Request("https://example.test", { method: "POST", body: "x" })), HttpError);
  await assert.rejects(() => readJson(new Request("https://example.test", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ value: "x".repeat(40000) }),
  })), HttpError);
});
