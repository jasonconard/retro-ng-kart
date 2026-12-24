/**
 * Relit chaque défi de l'île (testing/challenge-audit.ts : départ, panneau, donneur,
 * portes, objets, domaines fermés, habitants, voisins) et dit ce qui ne va pas.
 *
 *   npx esbuild tools/challenges/audit.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/audit.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/audit.mjs [défi…]
 */
import { readFileSync } from "node:fs";
import { CARNET_PLACES } from "../../src/app/engine/hub/carnet/carnet-catalog";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import { auditChallenge } from "../../src/app/engine/hub/challenges/testing/challenge-audit";
import { takenSpots } from "../../src/app/engine/hub/challenges/testing/challenge-spots";
import { loadGround } from "./tool-ground";

const only = process.argv.slice(2);
const { island, ground } = await loadGround();
const spots = takenSpots(
  JSON.parse(readFileSync("src/assets/hub/island1/arenas.json", "utf8"))
);
/** Le lieu du carnet le plus proche d'un point, sa distance */
const near = (x: number, y: number) => {
  const best = CARNET_PLACES.filter((p) => !p.stamps && p.points[0])
    .map((p) => ({
      name: p.name,
      d: Math.round(Math.hypot(p.points[0].x - x, p.points[0].y - y)),
    }))
    .sort((a, b) => a.d - b.d)[0];
  return `${best.name} à ${best.d}`;
};
let count = 0;
for (const c of CHALLENGES) {
  if (!c.start || (only.length > 0 && !only.includes(c.id))) continue;
  const faults = auditChallenge(ground, spots, c);
  count += faults.length;
  const s = c.start;
  console.log(
    `${faults.length > 0 ? "KO" : "ok"}  ${c.id.padEnd(20)} « ${c.name} » (${Math.round(s.x)}, ${Math.round(s.y)}) ${island.biomeAt(s.x, s.y)?.id}, ${near(s.x, s.y)}${c.finish ? ` ; arrivée : ${near(c.finish.x, c.finish.y)}` : ""}${faults.map((f) => `\n      - ${f}`).join("")}`
  );
}
console.log(`${count} défauts`);
