import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(new URL("../", import.meta.url).pathname);
const excludedDirectories = new Set([".git", "node_modules"]);
const excludedFiles = new Set(["SHA256SUMS.txt"]);

async function filesBelow(directory, prefix = "") {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!excludedDirectories.has(entry.name)) {
        output.push(...await filesBelow(path.join(directory, entry.name), relative));
      }
    } else if (entry.isFile() && !excludedFiles.has(relative)) {
      output.push(relative);
    }
  }
  return output;
}

const files = (await filesBelow(root)).sort();
const lines = [];
for (const relative of files) {
  const digest = createHash("sha256").update(await readFile(path.join(root, relative))).digest("hex");
  lines.push(`${digest}  ${relative}`);
}
await writeFile(path.join(root, "SHA256SUMS.txt"), `${lines.join("\n")}\n`);
console.log(`Wrote ${lines.length} checksums.`);
