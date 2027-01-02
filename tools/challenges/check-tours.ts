/**
 * Contrôle les grands tours proposés (tours.json, écrits par plan-tours.ts) sur l'île
 * entière, toutes ses plateformes comprises : chacun conduit de nouveau par deux pilotes.
 *
 *   npx esbuild tools/challenges/check-tours.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/check-tours.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/check-tours.mjs [défi…]
 */
import "./bare-ground";
import { readFileSync } from "node:fs";
import type { TrialCourse } from "../../src/app/engine/hub/challenges/challenge-courses";
import { courseFaults } from "../../src/app/engine/hub/challenges/course-planner";
import { driveRoute } from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import { bench } from "./bench-ground";

const tours = JSON.parse(
  readFileSync("tools/challenges/tours.json", "utf8")
) as Record<string, { clean: number; route: TrialCourse }>;
const wanted = process.argv.slice(2);
const { ground, pilot } = await bench();
for (const [id, { clean, route }] of Object.entries(tours)) {
  if (wanted.length > 0 && !wanted.includes(id)) continue;
  const runs = [pilot(), pilot("loki")].map((p) => driveRoute(p, route, 170));
  const faults = courseFaults(ground, "trial", route);
  const ok =
    faults.length === 0 &&
    runs.every((r) => r.ok && r.walls === 0 && r.wet === 0) &&
    Math.abs(runs[0].time - clean) < 0.2;
  console.log(
    `${ok ? "ok" : "KO"} ${id} : ${runs.map((r) => `${r.time.toFixed(1)} s, ${r.walls} chocs, ${r.wet.toFixed(1)} s d'eau`).join(" ; ")} (prévu ${clean}) ${faults.join(" ; ")}`
  );
}
