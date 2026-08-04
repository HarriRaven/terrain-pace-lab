import pako from "pako";

export function createBrowserTerrainSource(baseUrl = new URL("./", window.location.href)) {
  const resolveUrl = (relative) => new URL(relative, baseUrl);
  return {
    async readIndex(signal) {
      const response = await fetch(resolveUrl("terrain_tiles/tile_index.json"), { cache: "force-cache", signal });
      if (!response.ok) throw new Error(`Terrain index HTTP ${response.status}`);
      return response.json();
    },
    async readTile(tile, signal) {
      const response = await fetch(resolveUrl(tile.url), { cache: "force-cache", signal });
      if (!response.ok) throw new Error(`Terrain tile HTTP ${response.status}`);
      if (tile.compressed || String(tile.url).endsWith(".gz")) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        return JSON.parse(pako.ungzip(bytes, { to: "string" }));
      }
      return response.json();
    }
  };
}

export async function fileToBytes(file) {
  return new Uint8Array(await file.arrayBuffer());
}
