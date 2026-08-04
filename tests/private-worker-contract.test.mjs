import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { authorisedWorkerRequest } from "../netlify/functions/_shared/worker-trigger.mjs";

const root = new URL("../", import.meta.url);

test("background worker trigger requires an independent constant-time secret", () => {
  const previous = process.env.TPL_WORKER_TRIGGER_SECRET;
  process.env.TPL_WORKER_TRIGGER_SECRET = "0123456789abcdef0123456789abcdef";
  const request = (value) => new Request("https://terrain.example/.netlify/functions/process-contribution-background", {
    method: "POST",
    headers: value ? { "x-tpl-worker-key": value } : {}
  });
  assert.equal(authorisedWorkerRequest(request()), false);
  assert.equal(authorisedWorkerRequest(request("wrong")), false);
  assert.equal(authorisedWorkerRequest(request(process.env.TPL_WORKER_TRIGGER_SECRET)), true);
  if (previous === undefined) delete process.env.TPL_WORKER_TRIGGER_SECRET;
  else process.env.TPL_WORKER_TRIGGER_SECRET = previous;
});

test("new uploads queue the shared Node processor version", async () => {
  const service = await readFile(new URL("netlify/functions/_shared/pilot-service.mjs", root), "utf8");
  const handler = await readFile(new URL("netlify/functions/finalise-contribution.mjs", root), "utf8");
  assert.match(service, /PROCESSOR_VERSION = "tpl_node_shared_v0\.3\.1"/);
  assert.match(service, /pipeline_version: PROCESSOR_VERSION/);
  assert.match(handler, /dispatchPrivateWorker/);
});

test("database lifecycle functions are invoker-only and service-role-only", async () => {
  const migration = await readFile(
    new URL("supabase/migrations/20260804162032_node_worker_rpc.sql", root),
    "utf8"
  );
  assert.equal((migration.match(/security invoker/g) || []).length, 4);
  assert.equal(migration.includes("security definer"), false);
  assert.equal((migration.match(/from public, anon, authenticated/g) || []).length, 4);
  assert.equal((migration.match(/to service_role/g) || []).length, 4);
  assert.match(migration, /p_artifact_kind <> 'chunk_table'/);
  assert.doesNotMatch(migration, /chunk_table_json_gz/);
});

test("private source is not referenced by any public browser script", async () => {
  const html = await readFile(new URL("index.html", root), "utf8");
  const loader = await readFile(new URL("shared-processor-loader.js", root), "utf8");
  assert.equal(html.includes("shared-processor/src/node"), false);
  assert.equal(loader.includes("src/node"), false);
  assert.equal(loader.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
});
