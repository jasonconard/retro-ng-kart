/**
 * Réunit les duels redessinés par plan-duels.ts (ses sorties, un fichier par zone) dans
 * duel-courses.data.ts. Une zone absente garde ce qu'elle y avait.
 *
 *   npx esbuild tools/challenges/draw-duels.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/draw-duels.mjs --tsconfig=tsconfig.json \
 *     && node /tmp/draw-duels.mjs sortie.txt…
 */
import { readFileSync } from "node:fs";
import {
  DRAWN_DUELS,
  type DrawnDuel,
} from "../../src/app/engine/hub/challenges/duel-courses.data";
import { writeDuels } from "./duels-file";

const all: Record<string, DrawnDuel> = { ...DRAWN_DUELS };
for (const file of process.argv.slice(2)) {
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.startsWith("{")) continue;
    const { zone, route, grip } = JSON.parse(line) as DrawnDuel & {
      zone: string;
    };
    all[`duel-${zone}`] = { route: { ...route, cleared: 44 }, grip };
  }
}
writeDuels(all);
console.log(Object.keys(all).join(", "));
