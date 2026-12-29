/**
 * Réunit les duels redessinés par plan-duels.ts (ses sorties, un fichier par zone) dans
 * duel-courses.data.ts. Une zone absente garde ce qu'elle y avait.
 *
 *   npx esbuild tools/challenges/draw-duels.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/draw-duels.mjs --tsconfig=tsconfig.json \
 *     && node /tmp/draw-duels.mjs sortie.txt…
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  DRAWN_DUELS,
  type DrawnDuel,
} from "../../src/app/engine/hub/challenges/duel-courses.data";

const all: Record<string, DrawnDuel> = { ...DRAWN_DUELS };
for (const file of process.argv.slice(2)) {
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.startsWith("{")) continue;
    const { zone, route, grip } = JSON.parse(line) as DrawnDuel & {
      zone: string;
    };
    all[`duel-${zone}`] = { route: { ...route, cleared: true }, grip };
  }
}
const body = Object.keys(all)
  .sort()
  .map((id) => `  "${id}": ${JSON.stringify(all[id])},`)
  .join("\n");
writeFileSync(
  "src/app/engine/hub/challenges/duel-courses.data.ts",
  `// Généré par tools/challenges/plan-duels.ts et draw-duels.ts : ne pas modifier
/* eslint-disable */
import type { TrialCourse } from "./challenge-courses";

/** Un duel en longues courbes : son tracé, le sol à chaque point (theme-courses.ts) */
export interface DrawnDuel {
  route: TrialCourse;
  grip: number[];
}

export const DRAWN_DUELS: Readonly<Record<string, DrawnDuel>> = {
${body}
};
`
);
console.log(Object.keys(all).join(", "));
