// Les modèles des décors de l'île, vus d'en haut, pour la grande carte (painted_map.py).
//
// Pour chaque type et variante posés sur l'île : les triangles tournés vers le ciel de son
// modèle (hub-props.ts, propModel) et leur couleur. Écrit tools/hub/out/map-models.bin
// (12 float32 par triangle : 3 points, une couleur linéaire) et map-models.json (l'index).
// Lancé par painted_map.py ; seul : node tools/hub/map_models.mjs
import { build } from "esbuild";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const ISLAND = resolve(ROOT, "src/assets/hub/island1");
const OUT = resolve(HERE, "out");

mkdirSync(OUT, { recursive: true });
const bundle = resolve(OUT, "map-props.mjs");
await build({
  entryPoints: [resolve(ROOT, "src/app/engine/hub/hub-props.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  tsconfig: resolve(ROOT, "tsconfig.json"),
  outfile: bundle,
  logLevel: "error",
});
const { propModel, propTints, propTypeNames } = await import(
  pathToFileURL(bundle).href
);

const { propTypes } = JSON.parse(readFileSync(resolve(ISLAND, "island.json")));
const fauna = new Set(propTypeNames().fauna);
/** Les variantes posées, par type */
const laid = new Map();
for (const file of readdirSync(ISLAND)) {
  if (file.endsWith(".props.json")) {
    for (const [type, , , , , hue = 0] of JSON.parse(
      readFileSync(resolve(ISLAND, file))
    )) {
      const name = propTypes[type];
      laid.set(name, (laid.get(name) ?? new Set()).add(hue));
    }
  }
}

const index = [];
const parts = [];
let at = 0;
for (const type of [...laid.keys()].sort()) {
  if (fauna.has(type)) {
    continue;
  }
  // (teinté : un seul modèle, sa couleur multipliée)
  const tints = propTints(type) ?? null;
  const hues = tints ? [null] : [...laid.get(type)].sort((a, b) => a - b);
  for (const hue of hues) {
    const model = propModel(type, false, hue ?? undefined);
    if (!model) {
      continue;
    }
    const p = model.getAttribute("position").array;
    const c = model.getAttribute("color").array;
    const rows = [];
    for (let i = 0; i + 8 < p.length; i += 9) {
      const up =
        (p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) -
        (p[i + 4] - p[i + 1]) * (p[i + 6] - p[i]);
      if (up > 1e-5) {
        rows.push(...p.subarray(i, i + 9), ...c.subarray(i, i + 3));
      }
    }
    model.dispose();
    index.push({ type, hue, tints, at, count: rows.length / 12 });
    parts.push(Float32Array.from(rows));
    at += rows.length / 12;
  }
}
writeFileSync(resolve(OUT, "map-models.bin"), Buffer.concat(parts.map((x) => Buffer.from(x.buffer))));
writeFileSync(resolve(OUT, "map-models.json"), JSON.stringify(index));
console.log(`${index.length} modèles, ${at} triangles`);
