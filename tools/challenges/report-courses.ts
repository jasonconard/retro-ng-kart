/**
 * Rapport des parcours des défis (socle et thématiques) : pour chaque zone, chaque
 * parcours, le biome sous son départ, sa distance au lieu dont il porte le nom, sa
 * longueur. Pour repérer un défi posé loin de sa zone.
 *
 *   npx esbuild tools/challenges/report-courses.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/report-courses.mjs --log-level=warning \
 *     && node /tmp/report-courses.mjs
 */
import { readFileSync } from "node:fs";
import { Island } from "../../src/app/engine/hub/island";
import { CARNET_REGIONS } from "../../src/app/engine/hub/carnet/carnet-catalog";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import { regionPlaces } from "../../src/app/engine/hub/challenges/challenge-catalog";

const DIR = "src/assets/hub/island1/";
globalThis.fetch = (async (url: string) => {
  try {
    return new Response(readFileSync(String(url)));
  } catch {
    return new Response(null, { status: 404 });
  }
}) as typeof fetch;

const island = await Island.load(DIR);
for (const region of CARNET_REGIONS) {
  const places = regionPlaces(region.id);
  for (const c of CHALLENGES.filter((c) => c.region === region.id && c.start)) {
    await island.ensureAround(c.start!.x, c.start!.y, 200);
    const biome = island.biomeAt(c.start!.x, c.start!.y)?.id ?? "?";
    const place =
      c.kind === "drift"
        ? places.drift
        : c.kind === "jump"
          ? places.jump
          : null;
    const far = place
      ? Math.round(
          Math.hypot(
            c.start!.x - place.points[0].x,
            c.start!.y - place.points[0].y
          )
        )
      : null;
    const length = c.trial?.length ?? null;
    console.log(
      `${region.id.padEnd(9)} ${c.id.padEnd(22)} biome ${biome.padEnd(12)} (${Math.round(c.start!.x)}, ${Math.round(c.start!.y)})` +
        (far === null
          ? ""
          : ` à ${far} px de ${place!.name} [${place!.biome}]`) +
        (length === null ? "" : ` long ${length} px`)
    );
  }
}
