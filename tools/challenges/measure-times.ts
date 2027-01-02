/**
 * Conduit chaque défi de l'île avec le pilote propre (la vraie conduite, en 200cc :
 * testing/clean-pilot.ts) et écrit ses temps de référence (challenge-times.data.ts),
 * d'où viennent les médailles (challenge-catalog.ts), et la place de leurs panneaux
 * (challenge-signs.data.ts : challenge-sign.ts signSpot).
 *
 *   npx esbuild tools/challenges/measure-times.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/measure-times.mjs --log-level=warning \
 *     --tsconfig=tsconfig.json && node /tmp/measure-times.mjs [--ecrit] [défi…]
 *
 * Sans `--ecrit` : seulement le compte rendu. À refaire après chaque tracé changé
 * (challenge-audit.spec.ts dit si un temps ne colle plus).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import {
  HARD_TIMES,
  REFERENCE_TIMES,
} from "../../src/app/engine/hub/challenges/challenge-times.data";
import { signSpot } from "../../src/app/engine/hub/challenges/challenge-sign";
import { takenSpots } from "../../src/app/engine/hub/challenges/testing/challenge-spots";
import {
  COURSE_TREATS,
  duringRun,
} from "../../src/app/engine/hub/challenges/course-treats";
import {
  drive,
  driveHard,
} from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import { bench } from "./bench-ground";

const OUT = "src/app/engine/hub/challenges/challenge-times.data.ts";
const write = process.argv.includes("--ecrit");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const { ground, pilot, withRamps, ownRamps, nearTo, play } = await bench();
/** Un grand tour dure 80 s au plus (s) */
const LIMIT = 170;
const times: Record<string, number> = { ...REFERENCE_TIMES };
const hard: Record<string, number> = { ...HARD_TIMES };
for (const challenge of CHALLENGES) {
  if (only.length > 0 && !only.includes(challenge.id)) continue;
  const treats = COURSE_TREATS[challenge.id];
  const route = challenge.trial ?? challenge.theme?.course.route;
  const tour = !!treats && !!route && duringRun(challenge.id);
  withRamps(ownRamps());
  if (tour) nearTo(route.path);
  play(challenge.id);
  const run = drive(pilot(), ground, challenge);
  if (!run) continue;
  if (run.ok) times[challenge.id] = Math.round(run.time * 10) / 10;
  // (un défi refait : la même route, en dérapant et en prenant ses pièces ; un grand
  // tour : avec une figure sur chacun de ses tremplins)
  if (treats && route) {
    const keen = () => {
      const one = pilot();
      one.tricks = tour;
      return one;
    };
    const best = driveHard(keen, route, LIMIT, treats.coins);
    if (best.ok && best.walls <= run.walls)
      hard[challenge.id] = Math.round(best.time * 10) / 10;
    console.log(
      `   ${challenge.id} en dérapant : ${best.time.toFixed(1)} s, chocs ${best.walls}, ${best.note}`
    );
  } else {
    delete hard[challenge.id];
  }
  console.log(
    [
      run.ok && run.walls === 0 && run.wet < 0.5 ? "ok" : "KO",
      challenge.id.padEnd(22),
      `${run.time.toFixed(1)} s`.padStart(7),
      run.points === null ? "" : `${run.points} pts`,
      `chocs ${run.walls}`,
      run.wet > 0 ? `eau ${run.wet.toFixed(1)} s` : "",
      run.note,
      run.ok ? "" : `à (${run.at.join(", ")})`,
      `[${challenge.medals.join(" / ")}]`,
    ].join("  ")
  );
}
if (write) {
  const ids = new Set(CHALLENGES.map((c) => c.id));
  const lines = (of: Record<string, number>) =>
    Object.entries(of)
      .filter(([id]) => ids.has(id))
      .map(([id, t]) => `  "${id}": ${t},`)
      .join("\n");
  writeFileSync(
    OUT,
    `// Généré par tools/challenges/measure-times.ts : ne pas modifier à la main
/* eslint-disable */

/**
 * Le temps (s) d'une conduite propre sur chaque défi, mesuré à la vraie conduite en
 * 200cc (sans dérapage ni turbo) : les médailles en viennent
 */
export const REFERENCE_TIMES: Readonly<Record<string, number>> = {
${lines(times)}
};

/**
 * Celui d'une conduite qui dérape dans chaque longue courbe, lâche ses turbos dans les
 * bouts droits et prend les pièces : l'or des défis refaits en vient (HARD_MEDALS)
 */
export const HARD_TIMES: Readonly<Record<string, number>> = {
${lines(hard)}
};
`
  );
  console.log(`écrit : ${OUT}`);
  const arenas = JSON.parse(
    readFileSync("src/assets/hub/island1/arenas.json", "utf8")
  ) as Parameters<typeof takenSpots>[0];
  // (une ascension : le panneau au pied de la montagne, dans l'emprise du lieu)
  for (const spot of takenSpots(arenas)) {
    if (!/grimper|paroi/.test(spot.what)) {
      ground.taken.push([spot.x, spot.y, Math.min(spot.r, 60)]);
    }
  }
  const signs = CHALLENGES.flatMap((challenge) => {
    const at = challenge.start && signSpot(ground, challenge);
    if (challenge.start && !at) console.log(`${challenge.id} : pas de panneau`);
    return at
      ? [
          `  "${challenge.id}": [${at.join(", ")}, ${Math.round(ground.heightAt(...at) * 10) / 10}],`,
        ]
      : [];
  });
  writeFileSync(
    "src/app/engine/hub/challenges/challenge-signs.data.ts",
    `// Généré par tools/challenges/measure-times.ts : ne pas modifier à la main
/* eslint-disable */

/** Le panneau de chaque défi : x, y, la hauteur du sol (px) */
export const CHALLENGE_SIGNS: Readonly<
  Record<string, readonly [number, number, number]>
> = {
${signs.join("\n")}
};
`
  );
}
