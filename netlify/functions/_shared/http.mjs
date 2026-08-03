const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

export class HttpError extends Error {
  constructor(status, code, publicMessage) {
    super(code);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

export function jsonResponse(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

export function requireMethod(request, method) {
  if (request.method !== method) {
    throw new HttpError(405, "method_not_allowed", "This request method is not allowed.");
  }
}

export function requireAllowedOrigin(request) {
  const allowed = String(process.env.TPL_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const origin = request.headers.get("origin");
  if (!origin || !allowed.includes(origin)) {
    throw new HttpError(403, "origin_not_allowed", "This request could not be authorised.");
  }
}

export async function readJson(request, maxBytes = 32768) {
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "json_required", "A JSON request body is required.");
  }
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new HttpError(413, "request_too_large", "The request is too large.");
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, "request_too_large", "The request is too large.");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "invalid_json", "The request body is not valid JSON.");
  }
}

export function handleFunctionError(error) {
  if (error instanceof HttpError) {
    return jsonResponse(error.status, {
      ok: false,
      code: error.code,
      message: error.publicMessage,
    });
  }
  console.error(`[tpl-pilot] ${error?.code || "internal_error"}`);
  return jsonResponse(500, {
    ok: false,
    code: "internal_error",
    message: "The contribution service could not complete this request.",
  });
}
