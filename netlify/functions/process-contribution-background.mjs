import { jsonResponse } from "./_shared/http.mjs";
import { authorisedWorkerRequest } from "./_shared/worker-trigger.mjs";
import { adaptersFromEnvironment } from "../../shared-processor/src/node/supabase-adapters.mjs";
import { createHttpTerrainSource } from "../../shared-processor/src/node/http-terrain.mjs";
import { runOneProcessingJob } from "../../shared-processor/src/node/job-runner.mjs";

export default async (request) => {
  if (request.method !== "POST" || !authorisedWorkerRequest(request)) {
    return jsonResponse(404, { ok: false, code: "not_found" });
  }
  const terrainBaseUrl = process.env.TPL_TERRAIN_BASE_URL || process.env.URL;
  if (!terrainBaseUrl) return jsonResponse(503, { ok: false, code: "worker_not_configured" });

  let jobStore;
  try {
    const adapters = adaptersFromEnvironment(process.env);
    jobStore = adapters.jobStore;
    const result = await runOneProcessingJob({
      ...adapters,
      terrainSource: createHttpTerrainSource(terrainBaseUrl)
    });
    return jsonResponse(result.ok ? 200 : 409, result);
  } catch {
    return jsonResponse(500, { ok: false, status: "failed", safe_code: "processing_failed" });
  } finally {
    await jobStore?.close().catch(() => {});
  }
};
