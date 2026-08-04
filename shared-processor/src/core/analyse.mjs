import { parseFitBytes } from "./fit.mjs";
import { buildDistanceChunks, normaliseRouteRecords } from "./route.mjs";
import { loadStaticTerrainWays, matchTerrainToChunks } from "./terrain.mjs";

export async function analyseFitBytes({ fitBytes, terrainSource, chunkDistanceM = 100 }) {
  const parsedRecords = await parseFitBytes(fitBytes);
  const route = normaliseRouteRecords(parsedRecords);
  const browserChunks = buildDistanceChunks(route, chunkDistanceM);
  const terrain = await loadStaticTerrainWays(route, terrainSource);
  const chunks = matchTerrainToChunks(browserChunks, route, terrain.ways);
  return { route, chunks, terrain };
}
