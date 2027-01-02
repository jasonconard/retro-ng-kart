/** Les duels dessinés, écrits dans duel-courses.data.ts (draw-duels.ts, draw-tours.ts) */
import { writeFileSync } from "node:fs";
import type { DrawnDuel } from "../../src/app/engine/hub/challenges/duel-courses.data";

export function writeDuels(all: Record<string, DrawnDuel>) {
  const body = Object.keys(all)
    .sort()
    .map((id) => `  "${id}": ${JSON.stringify(all[id])},`)
    .join("\n");
  writeFileSync(
    "src/app/engine/hub/challenges/duel-courses.data.ts",
    `// Généré par tools/challenges/draw-duels.ts et draw-tours.ts : ne pas modifier
/* eslint-disable */
import type { TrialCourse } from "./challenge-courses";

/** Un duel dessiné : son tracé, le sol à chaque point (theme-courses.ts) */
export interface DrawnDuel {
  route: TrialCourse;
  grip: number[];
}

export const DRAWN_DUELS: Readonly<Record<string, DrawnDuel>> = {
${body}
};
`
  );
}
