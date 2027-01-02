/**
 * Range les grands tours (tours.json, écrits par plan-tours.ts) dans les données du jeu :
 * les duels dans duel-courses.data.ts, les contre-la-montre dans
 * challenge-overrides.data.ts. Le départ et l'arrivée prennent le nom du lieu le plus
 * proche.
 *
 *   npx esbuild tools/challenges/draw-tours.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/draw-tours.mjs --tsconfig=tsconfig.json && node /tmp/draw-tours.mjs
 *
 * Ensuite : plan-tour-treats.ts (pièces, tremplins), puis measure-times.ts --ecrit.
 */
import { readFileSync } from "node:fs";
import {
  CARNET_PLACES,
  type CarnetRegionId,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import { GENERATED_OVERRIDES } from "../../src/app/engine/hub/challenges/challenge-overrides.data";
import type { TrialCourse } from "../../src/app/engine/hub/challenges/challenge-courses";
import {
  DRAWN_DUELS,
  type DrawnDuel,
} from "../../src/app/engine/hub/challenges/duel-courses.data";
import { writeDuels } from "./duels-file";
import { writeOverride } from "./treats-file";

/** Plus loin, un lieu ne dit plus où l'on est (challenge-audit.spec.ts) */
const NEAR = 720;
/** De part et d'autre du tracé, rien ne pousse (px) : le strict passage */
const ROOM = 34;

const away = (name: string, at: { x: number; y: number }) => {
  const place = CARNET_PLACES.find((p) => p.name === name);
  return Math.min(
    Infinity,
    ...(place?.points ?? []).map((p) => Math.hypot(p.x - at.x, p.y - at.y))
  );
};
/** Le nom prévu s'il est juste, sinon celui du lieu le plus proche */
function placeAt(wanted: string, at: { x: number; y: number }): string {
  if (away(wanted, at) < NEAR) return wanted;
  const names = CARNET_PLACES.map((p) => p.name);
  const best = names.reduce((a, b) => (away(b, at) < away(a, at) ? b : a));
  const d = Math.round(away(best, at));
  console.log(`  ${wanted} → ${best} (${d} px)${d < NEAR ? "" : " TROP LOIN"}`);
  return best;
}

const tours = JSON.parse(
  readFileSync("tools/challenges/tours.json", "utf8")
) as Record<string, { route: TrialCourse; grip: number[] }>;
const duels: Record<string, DrawnDuel> = { ...DRAWN_DUELS };
for (const [id, { route, grip }] of Object.entries(tours)) {
  console.log(id);
  const course: TrialCourse = {
    ...route,
    from: placeAt(route.from, route.start),
    to: placeAt(route.to, route.finish),
    cleared: ROOM,
  };
  if (id.startsWith("duel-")) {
    duels[id] = { route: course, grip };
  } else {
    writeOverride(
      GENERATED_OVERRIDES,
      id.slice("trial-".length) as CarnetRegionId,
      { trial: course }
    );
  }
}
writeDuels(duels);
