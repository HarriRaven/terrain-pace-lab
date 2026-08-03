import { getPilotConfig } from "./_shared/pilot-service.mjs";
import { handleFunctionError, jsonResponse, requireMethod } from "./_shared/http.mjs";

export default async (request) => {
  try {
    requireMethod(request, "GET");
    const config = await getPilotConfig();
    return jsonResponse(200, { ok: true, ...config });
  } catch (error) {
    return handleFunctionError(error);
  }
};
