import { timingSafeEqual } from "node:crypto";

function triggerSecret() {
  const value = String(process.env.TPL_WORKER_TRIGGER_SECRET || "");
  return value.length >= 32 ? value : null;
}

export function authorisedWorkerRequest(request) {
  const expected = triggerSecret();
  const supplied = request.headers.get("x-tpl-worker-key") || "";
  if (!expected || supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

export async function dispatchPrivateWorker(request) {
  const secret = triggerSecret();
  if (!secret) return false;
  const configuredOrigin = process.env.URL || new URL(request.url).origin;
  const endpoint = new URL("/.netlify/functions/process-contribution-background", configuredOrigin);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-tpl-worker-key": secret
    },
    body: JSON.stringify({ event: "queue_ready" }),
    cache: "no-store"
  });
  return response.status === 202 || response.ok;
}

export const __test = { triggerSecret };
