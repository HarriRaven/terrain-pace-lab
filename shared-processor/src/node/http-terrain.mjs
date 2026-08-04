import { gunzipSync } from "node:zlib";
import { fail } from "../core/errors.mjs";

function trustedBaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("terrain_unavailable");
  }
  const localTest = url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
  if (url.protocol !== "https:" && !localTest) fail("terrain_unavailable");
  url.pathname = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  url.search = "";
  url.hash = "";
  return url;
}

function tileUrl(baseUrl, relativeUrl) {
  if (typeof relativeUrl !== "string" || relativeUrl.includes("\0")) fail("terrain_tile_load_failed");
  const normalised = relativeUrl.replaceAll("\\", "/");
  if (!normalised.startsWith("terrain_tiles/") || normalised.split("/").includes("..")) {
    fail("terrain_tile_load_failed");
  }
  const resolved = new URL(normalised, baseUrl);
  if (resolved.origin !== baseUrl.origin) fail("terrain_tile_load_failed");
  return resolved;
}

async function fetchBytes(url) {
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`terrain_http_${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

export function createHttpTerrainSource(value) {
  const baseUrl = trustedBaseUrl(value);
  return {
    async readIndex() {
      try {
        const bytes = await fetchBytes(new URL("terrain_tiles/tile_index.json", baseUrl));
        return JSON.parse(Buffer.from(bytes).toString("utf8"));
      } catch (error) {
        fail("terrain_unavailable", error);
      }
    },
    async readTile(tile) {
      try {
        const url = tileUrl(baseUrl, tile?.url);
        const bytes = await fetchBytes(url);
        const text = tile?.compressed || url.pathname.endsWith(".gz")
          ? gunzipSync(bytes).toString("utf8")
          : Buffer.from(bytes).toString("utf8");
        return JSON.parse(text);
      } catch (error) {
        if (error?.name === "SafeProcessingError") throw error;
        fail("terrain_tile_load_failed", error);
      }
    }
  };
}
