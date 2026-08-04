import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const indexHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");
const contributionScript = await readFile(new URL("../contribution-pilot.js", import.meta.url), "utf8");
const stylesheet = await readFile(new URL("../terrain-pace-lab.css", import.meta.url), "utf8");

test("contribution management remains discoverable while collection is closed", () => {
  assert.match(indexHtml, /href="manage-contribution\.html">manage or delete a FIT contribution<\/a>/i);
});

test("successful uploads expose a direct status and withdrawal action", () => {
  assert.match(indexHtml, /id="postUploadManagementLink"/);
  assert.match(indexHtml, />Check status or withdraw contribution<\/a>/);
  assert.match(contributionScript, /managementPanel\.hidden = false/);
  assert.match(contributionScript, /managementLink\.href = receipt\.managementUrl/);
  assert.match(stylesheet, /\.button-link\.management-button\s*\{/);
});

test("private receipts explain how to reach the withdrawal controls", () => {
  assert.match(contributionScript, /open managementUrl and upload this receipt there/);
});
