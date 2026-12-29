/**
 * Place l'habitant de chaque défi (challenge-hosts.ts) près de là où on le lance : devant,
 * sur le côté, au sec, hors de la route, du parcours et du panneau, tourné vers le départ.
 * Celui qui attend une livraison : juste après l'arrivée.
 *
 *   npx esbuild tools/challenges/plan-hosts.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/plan-hosts.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/plan-hosts.mjs
 *
 * Écrit : challenge-hosts.data.ts ; contrôle : challenge-hosts.spec.ts.
 */
import { writeFileSync } from "node:fs";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import { forwardOf } from "../../src/app/engine/hub/challenges/challenge-courses";
import {
  CHALLENGE_HOSTS,
  RECEIVERS,
} from "../../src/app/engine/hub/challenges/challenge-hosts";
import { CHALLENGE_SIGNS } from "../../src/app/engine/hub/challenges/challenge-signs.data";
import { movedStarts } from "../../src/app/engine/hub/challenges/challenge-starts";
import {
  gradeAt,
  pathFreeAt,
} from "../../src/app/engine/hub/challenges/course-planner";
import { drivenPoints } from "../../src/app/engine/hub/challenges/testing/driven-points";
import { allThemes } from "../../src/app/engine/hub/challenges/theme-courses";
import { villageNpcs } from "../../src/app/engine/hub/village/hub-village";
import { loadGround } from "./tool-ground";

const { island, ground } = await loadGround();
const moved = movedStarts(CHALLENGES, island.info.sites);
const driven = drivenPoints();
const others = [
  ...villageNpcs(),
  ...allThemes().map((t) => t.npc),
  ...(island.info.npcs ?? []),
].map(({ x, y }) => [x, y] as const);
const spots: Record<string, [number, number, number]> = {};

function place(
  id: string,
  x: number,
  y: number,
  rotation: number,
  path: readonly (readonly [number, number])[]
) {
  const [fx, fy] = forwardOf(rotation);
  let best: [number, number, number] | null = null;
  let score = Infinity;
  for (let r = 44; r <= 110; r += 6) {
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      const [px, py] = [x + dx * r, y + dy * r];
      const near = (points: readonly (readonly [number, number])[]) =>
        Math.min(...points.map(([u, v]) => Math.hypot(u - px, v - py)));
      let free = true;
      for (const [u, v] of [
        [0, 0],
        [9, 0],
        [-9, 0],
        [0, 9],
        [0, -9],
      ]) {
        free &&=
          pathFreeAt(ground, px + u, py + v, 0.6) &&
          !ground.road(px + u, py + v);
      }
      if (!free || gradeAt(ground, px, py) > 0.5) continue;
      // (rien entre lui et le kart)
      for (let d = 12; d < r; d += 8) {
        free &&= !ground.blocked(x + dx * d, y + dy * d);
      }
      if (!free) continue;
      const sign = CHALLENGE_SIGNS[id.replace("hote-", "")];
      if (sign && Math.hypot(sign[0] - px, sign[1] - py) < 34) continue;
      if (near(others) < 60) continue;
      if (path.length > 0 && near(path) < 30) continue;
      if (near(driven) < 26) continue;
      // (devant et de côté : à 55 degrés du cap)
      const ahead = dx * fx + dy * fy;
      const cost = Math.abs(ahead - 0.6) * 60 + Math.abs(r - 56);
      if (cost < score) {
        score = cost;
        const turn = (Math.atan2(x - px, y - py) * 180) / Math.PI;
        best = [Math.round(px), Math.round(py), Math.round((turn + 360) % 360)];
      }
    }
  }
  if (!best) {
    console.log(`${id} : PAS DE PLACE`);
    return;
  }
  spots[id] = best;
  others.push([best[0], best[1]]);
  console.log(id.padEnd(28), best.join(", ").padEnd(20), Math.round(score));
}

/** Un point tous les 12 px */
function dense(path: readonly (readonly [number, number])[]) {
  return path.flatMap(([x, y], i) => {
    const [u, v] = path[i + 1] ?? [x, y];
    const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / 12));
    return Array.from(
      { length: n },
      (_, k) => [x + ((u - x) * k) / n, y + ((v - y) * k) / n] as const
    );
  });
}

for (const id of Object.keys(CHALLENGE_HOSTS)) {
  const c = CHALLENGES.find((one) => one.id === id);
  if (!c?.start) {
    console.log(`${id} : défi inconnu`);
    continue;
  }
  const { x, y } = moved.get(id) ?? c.start;
  const [fx, fy] = forwardOf(c.rotation);
  const straight = [0, 160].map(
    (d) => [c.start!.x + fx * d, c.start!.y + fy * d] as const
  );
  place(
    `hote-${id}`,
    x,
    y,
    c.rotation,
    dense(c.trial?.path ?? c.drift?.path ?? straight)
  );
}
for (const id of Object.keys(RECEIVERS)) {
  const route = allThemes().find((t) => t.id === id)!.route!;
  const { x, y, rotation } = route.finish;
  const [fx, fy] = forwardOf(rotation);
  // (un peu après la ligne)
  place(`attend-${id}`, x + fx * 60, y + fy * 60, rotation, dense(route.path));
}
writeFileSync(
  "src/app/engine/hub/challenges/challenge-hosts.data.ts",
  `// Généré par tools/challenges/plan-hosts.ts : ne pas modifier

/** Sa place (px de la carte), son cap (degrés du kart) */
export type HostSpot = readonly [number, number, number];

export const HOST_SPOTS: Readonly<Record<string, HostSpot>> = {
${Object.entries(spots)
  .map(([id, spot]) => `  "${id}": [${spot.join(", ")}],`)
  .join("\n")}
};
`
);
