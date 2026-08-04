import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

const appRoot = new URL("../", import.meta.url);
const fixtureRoot = new URL("fixtures/", import.meta.url);

test("v0.3.5 app loads the shared processor before its main analysis script", async () => {
  const html = await readFile(new URL("index.html", appRoot), "utf8");
  const source = await readFile(new URL("terrain-pace-lab.js", appRoot), "utf8");
  assert.ok(html.indexOf("shared-processor-loader.js") < html.indexOf("terrain-pace-lab.js"));
  assert.match(source, /SharedProcessor\.parseFitActivityBytes/);
  assert.match(source, /SharedProcessor\.normaliseRouteRecordsWithReport/);
  assert.match(source, /SharedProcessor\.buildDistanceChunks/);
  assert.match(source, /SharedProcessor\.loadStaticTerrainWays/);
  assert.match(source, /SharedProcessor\.matchTerrainToChunks/);
  assert.doesNotMatch(source.slice(0, 1500), /fit-file-parser/);
});

test("packaged browser bundle executes the real synthetic FIT and gzip terrain path", async () => {
  const shared = await import(new URL("tpl-shared-processor.browser.mjs", appRoot));
  const fitBytes = await readFile(new URL("native_static_terrain_synthetic.fit", fixtureRoot));
  const activity = await shared.parseFitActivityBytes(fitBytes);
  const { route, report } = shared.normaliseRouteRecordsWithReport(activity.records);
  const chunks = shared.buildDistanceChunks(route, 100);
  const terrainRoot = new URL("terrain_tiles/", fixtureRoot);
  const source = {
    async readIndex() {
      return JSON.parse(await readFile(new URL("tile_index.json", terrainRoot), "utf8"));
    },
    async readTile(tile) {
      const bytes = await readFile(new URL(tile.url.replace(/^terrain_tiles\//, ""), terrainRoot));
      return JSON.parse(gunzipSync(bytes).toString("utf8"));
    }
  };
  const terrain = await shared.loadStaticTerrainWays(route, source);
  const matched = shared.matchTerrainToChunks(chunks, route, terrain.ways);

  assert.equal(activity.records.length, 201);
  assert.equal(report.invalidCoordinateCount, 0);
  assert.equal(chunks.length, 20);
  assert.equal(matched.reduce((sum, chunk) => sum + chunk.distanceM, 0), 2000);
  assert.deepEqual([...new Set(matched.map((chunk) => chunk.dominantSurface))], ["tarmac"]);
  assert.deepEqual(terrain.selectedTiles, ["tile_x020_y010", "tile_x021_y010"]);
});

test("shared browser bundle excludes private controller and credential names", async () => {
  const bundle = await readFile(new URL("tpl-shared-processor.browser.mjs", appRoot), "utf8");
  for (const forbidden of [
    "TPL_SUPABASE_SECRET_KEY", "TPL_DATABASE_URL", "service_role",
    "claimNext", "tpl_processing_runs", "tpl_derived_artifacts"
  ]) assert.equal(bundle.includes(forbidden), false, forbidden);
});
