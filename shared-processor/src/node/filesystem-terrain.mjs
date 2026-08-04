import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fail } from "../core/errors.mjs";

function rootPath(value) {
  return path.resolve(value instanceof URL ? fileURLToPath(value) : value);
}

function safeTilePath(root, relativeUrl) {
  if (typeof relativeUrl !== "string" || relativeUrl.includes("\0") || path.isAbsolute(relativeUrl)) {
    fail("terrain_tile_load_failed");
  }
  const normalised = relativeUrl.replaceAll("\\", "/");
  if (!normalised.startsWith("terrain_tiles/") || normalised.split("/").includes("..")) {
    fail("terrain_tile_load_failed");
  }
  const rootDirectory = rootPath(root);
  const resolved = path.resolve(rootDirectory, normalised);
  if (resolved !== rootDirectory && !resolved.startsWith(`${rootDirectory}${path.sep}`)) fail("terrain_tile_load_failed");
  return resolved;
}

export function createFilesystemTerrainSource(root) {
  const rootDirectory = rootPath(root);
  return {
    async readIndex() {
      const bytes = await readFile(path.join(rootDirectory, "terrain_tiles", "tile_index.json"));
      return JSON.parse(bytes.toString("utf8"));
    },
    async readTile(tile) {
      const filename = safeTilePath(rootDirectory, tile.url);
      const bytes = await readFile(filename);
      const json = tile.compressed || filename.endsWith(".gz")
        ? gunzipSync(bytes).toString("utf8")
        : bytes.toString("utf8");
      return JSON.parse(json);
    }
  };
}
