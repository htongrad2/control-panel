import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const directory = "dist";
const assets = (await readdir(directory, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== "sw.js")
  .map(entry => join(entry.parentPath, entry.name).slice(directory.length + 1))
  .sort();
const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");
const revision = createHash("sha256").update(worker);
for (const path of assets) {
  const digest = createHash("sha256").update(await readFile(join(directory, path))).digest("hex");
  revision.update(JSON.stringify([path, digest]));
}
const header = `const BUILD_ID = ${JSON.stringify(revision.digest("hex"))};\nconst ASSETS = ${JSON.stringify(assets)};\n`;
await writeFile(join(directory, "sw.js"), header + worker);
