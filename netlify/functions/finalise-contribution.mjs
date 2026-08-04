import { finaliseContribution } from "./_shared/pilot-service.mjs";
import { handleFunctionError, jsonResponse, readJson, requireAllowedOrigin, requireMethod } from "./_shared/http.mjs";
import { dispatchPrivateWorker } from "./_shared/worker-trigger.mjs";

export default async (request) => {
  try {
    requireMethod(request, "POST");
    requireAllowedOrigin(request);
    const result = await finaliseContribution(await readJson(request));
    const processorDispatched = await dispatchPrivateWorker(request).catch(() => false);
    return jsonResponse(200, { ok: true, ...result, processorDispatched });
  } catch (error) {
    return handleFunctionError(error);
  }
};
