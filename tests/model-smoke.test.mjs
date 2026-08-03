import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEngine() {
  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, "tpl-engine-v5.1.js"), "utf8"), context);
  const route = JSON.parse(fs.readFileSync(path.join(root, "tpl_route_model_v5_1.json"), "utf8"));
  const completed = JSON.parse(fs.readFileSync(path.join(root, "tpl_completed_fit_model_v5_1.json"), "utf8"));
  return context.window.TPLV51Engine.create(route, completed);
}

test("route and completed-FIT engines load as separate v5.1 roles", () => {
  const engine = loadEngine();
  assert.match(engine.modelVersion, /v5_1/i);
  assert.match(engine.completedRunModelVersion, /v5_1/i);
  assert.notEqual(engine.modelVersion, engine.completedRunModelVersion);
});

test("route prediction and inversion remain numerically coherent", () => {
  const engine = loadEngine();
  const chunk = { dominantSurface: "gravel", surfaceMix: { gravel: 1 } };
  const prediction = engine.predict(300, 7.5, chunk, "Typical", 1200);
  assert.ok(Number.isFinite(prediction.predictedPaceSecPerKm));
  const inverse = engine.invertFlatPace(prediction.predictedPaceSecPerKm, 7.5, chunk, "Typical", 1200);
  assert.ok(Math.abs(inverse.flatPaceSecPerKm - 300) < 0.05);
});

test("completed-FIT prediction and inversion remain numerically coherent", () => {
  const engine = loadEngine();
  const chunk = { dominantSurface: "hard_trail", surfaceMix: { hard_trail: 1 } };
  const prediction = engine.predictCompletedRun(330, 11, chunk, "Typical");
  assert.ok(Number.isFinite(prediction.predictedPaceSecPerKm));
  const inverse = engine.invertCompletedRunFlatPace(prediction.predictedPaceSecPerKm, 11, chunk, "Typical");
  assert.ok(Math.abs(inverse.flatPaceSecPerKm - 330) < 0.05);
});

test("every local script and stylesheet referenced by index.html is packaged", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const refs = [...html.matchAll(/(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g)]
    .map((match) => match[1])
    .filter((ref) => !/^(?:https?:|data:|mailto:|#)/.test(ref));
  for (const ref of refs) {
    assert.equal(fs.existsSync(path.join(root, ref)), true, `missing local asset: ${ref}`);
  }
});
