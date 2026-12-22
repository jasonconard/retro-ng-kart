/**
 * Contrôle les HABITANTS du village de départ et du hameau de la corniche
 * (src/app/engine/hub/village/village-folk.ts, hamlet-folk.ts)
 * sur les données de l'île : chacun au sec, hors des bâtiments, des tunnels et des
 * ponts, sur un sol presque plat, hors de la cuvette du prélude ; les boucles des
 * promeneurs dégagées tout du long (un point tous les 4 px, avec 3 px de marge).
 * Rien n'est écrit : les habitants sont en données à la main (l'île n'est pas
 * régénérée).
 *
 *   npx esbuild tools/challenges/plan-village.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-village.mjs --log-level=warning \
 *     && node /tmp/plan-village.mjs
 */
import { gradeAt } from "../../src/app/engine/hub/challenges/course-planner";
import { ISLAND_FOLK } from "../../src/app/engine/hub/village/hub-village";
import { loadGround } from "./tool-ground";

const { island, ground } = await loadGround();
const prelude = (island.info as { prelude?: { box: number[] } }).prelude?.box;
const faults: string[] = [];
const notes: string[] = [];
const MARGIN = 3;
const clear = (x: number, y: number): string | null => {
  if (!ground.inside(x, y)) return "hors de l'île";
  if (
    prelude &&
    x >= prelude[0] &&
    x <= prelude[2] &&
    y >= prelude[1] &&
    y <= prelude[3]
  ) {
    return "dans la cuvette du prélude";
  }
  if (ground.wet(x, y)) return "dans l'eau";
  if (ground.covered(x, y)) return "tunnel ou pont";
  for (const [dx, dy] of [
    [0, 0],
    [MARGIN, 0],
    [-MARGIN, 0],
    [0, MARGIN],
    [0, -MARGIN],
  ]) {
    if (ground.blocked(x + dx, y + dy)) return "dans un bâtiment ou un décor";
  }
  if (gradeAt(ground, x, y) > 0.35) return "pente trop forte";
  return null;
};
for (const folk of ISLAND_FOLK) {
  const fault = clear(folk.x, folk.y);
  if (fault) faults.push(`${folk.name} (${folk.x}, ${folk.y}) : ${fault}`);
  if (island.isRoad(folk.x, folk.y)) notes.push(`${folk.name} : sur une route`);
  const path = folk.walk?.path ?? [];
  for (let k = 0; k < path.length; k++) {
    const [ax, ay] = path[k];
    const [bx, by] = path[(k + 1) % path.length];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 4);
    for (let s = 0; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps;
      const y = ay + ((by - ay) * s) / steps;
      const f = clear(x, y);
      if (f) {
        faults.push(
          `${folk.name} : boucle (${Math.round(x)}, ${Math.round(y)}) ${f}`
        );
        break;
      }
    }
  }
}
console.log(notes.join("\n"));
console.log(
  faults.length > 0
    ? faults.join("\n")
    : `${ISLAND_FOLK.length} habitants : tout est praticable`
);
process.exit(faults.length > 0 ? 1 : 0);
