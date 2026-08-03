import { finaliseContribution } from "./_shared/pilot-service.mjs";
import { handleFunctionError, jsonResponse, readJson, requireAllowedOrigin, requireMethod } from "./_shared/http.mjs";

export default async (request) => {
  try {
    requireMethod(request, "POST");
    requireAllowedOrigin(request);
    const result = await finaliseContribution(await readJson(request));
    return jsonResponse(200, { ok: true, ...result });
  } catch (error) {
    return handleFunctionError(error);
  }
};
