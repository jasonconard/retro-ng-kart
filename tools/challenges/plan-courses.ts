/**
 * Pose les parcours des défis du socle sur l'île (src/app/engine/hub/challenges) :
 * pour chaque zone du carnet, un contre-la-montre (tracé et portes obligatoires), un
 * drift en portes, un saut sur cibles, près des lieux dont ils portent le nom, sur un
 * terrain praticable (course-planner.ts). Écrit challenge-courses.data.ts.
 *
 *   npx esbuild tools/challenges/plan-courses.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-courses.mjs --log-level=warning \
 *     && node /tmp/plan-courses.mjs [zone…]
 *
 * Avec des zones en argument, seules celles-là sont reposées (les autres gardées).
 * Ensuite : npx ng test (course-planner.spec.ts contrôle chaque zone).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Island } from "../../src/app/engine/hub/island";
import { decodeBossArenas } from "../../src/app/engine/hub/boss/boss-catalog";
import {
  CARNET_REGIONS,
  CarnetPlace,
  CarnetRegionId,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import {
  regionPlaceList,
  regionPlaces,
} from "../../src/app/engine/hub/challenges/challenge-catalog";
import {
  RegionCourses,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import { GENERATED_COURSES } from "../../src/app/engine/hub/challenges/challenge-courses.data";
import {
  CourseGround,
  closedRaceBoxes,
  featureBoxes,
} from "../../src/app/engine/hub/challenges/course-ground";
import {
  courseFaults,
  nearestTrialPoint,
  planDriftAnyhow,
  JUMP_PLAN,
  planJump,
  planTrial,
  trialStarts,
  trialTrouble,
} from "../../src/app/engine/hub/challenges/course-planner";

const DIR = "src/assets/hub/island1/";
const OUT = "src/app/engine/hub/challenges/challenge-courses.data.ts";

globalThis.fetch = (async (url: string) => {
  try {
    return new Response(readFileSync(String(url)));
  } catch {
    return new Response(null, { status: 404 });
  }
}) as typeof fetch;

const island = await Island.load(DIR);
// (toute l'île chargée : les tracés font des détours)
for (let ry = 0; ry < island.info.regionRows; ry++) {
  for (let rx = 0; rx < island.info.regionCols; rx++) {
    await island.ensureRegion(rx, ry);
  }
}
const features = JSON.parse(readFileSync(`${DIR}features.json`, "utf8")) as {
  circuits: { box: [number, number, number, number] }[];
};
// (les circuits courus sur l'île dans un domaine fermé, races.json `box` — le
// Gala, sans pièges, n'est pas dans features.json)
const races = JSON.parse(readFileSync(`${DIR}races.json`, "utf8")) as {
  circuits: { id: string; box?: [number, number, number, number] }[];
};
const ground = new CourseGround(island, {
  circuits: [...featureBoxes(features), ...closedRaceBoxes(races)],
  bosses: decodeBossArenas(island.info.bosses),
  spots: ((island.info.hintSteles ?? []) as { x: number; y: number }[]).map(
    (s) => [s.x, s.y, 90] as const
  ),
});

const only = process.argv.slice(2) as CarnetRegionId[];
const out: Partial<Record<CarnetRegionId, RegionCourses>> = {
  ...GENERATED_COURSES,
};

/** Les points d'un parcours réservés pour les suivants */
function take(course: RegionCourses) {
  const r = 220;
  for (const c of [course.drift, course.jump]) {
    if (!c) continue;
    ground.taken.push([c.start.x, c.start.y, r]);
  }
  for (const g of course.drift?.gates ?? []) ground.taken.push([g.x, g.y, r]);
  for (const t of course.jump?.targets ?? []) ground.taken.push([t.x, t.y, r]);
  if (course.jump) {
    ground.taken.push([course.jump.ramp.a[0], course.jump.ramp.a[1], r]);
  }
  // (le contre-la-montre : son départ, ses portes, son arrivée ; un drift ou un saut
  // ne se pose pas sous un de ses mâts)
  const trial = course.trial;
  if (trial) {
    for (const g of [trial.start, ...trial.gates, trial.finish]) {
      ground.taken.push([g.x, g.y, 160]);
    }
  }
}

// (les zones gardées d'abord : les nouvelles les évitent)
for (const region of CARNET_REGIONS) {
  if (only.length > 0 && !only.includes(region.id) && out[region.id]) {
    take(out[region.id]!);
  }
}

for (const region of CARNET_REGIONS) {
  if (only.length > 0 && !only.includes(region.id)) continue;
  const places = regionPlaces(region.id);
  const course: RegionCourses = {};
  const faults: string[] = [];
  const t0 = Date.now();
  {
    // (le contre-la-montre : la paire de lieux de la zone dont le tracé est le plus
    // direct, ~2 800 px à vol d'oiseau ; sa première paire d'avant d'abord)
    const list = regionPlaceList(region.id);
    const pairs: [CarnetPlace, CarnetPlace][] = [];
    if (places.trial) pairs.push([places.trial.from, places.trial.to]);
    for (const a of list) {
      for (const b of list) {
        const d = Math.hypot(
          a.points[0].x - b.points[0].x,
          a.points[0].y - b.points[0].y
        );
        if (
          a !== b &&
          d >= 1400 &&
          d <= 5200 &&
          !pairs.some(([p, q]) => p === a && q === b)
        ) {
          pairs.push([a, b]);
        }
      }
    }
    const crow = ([a, b]: [CarnetPlace, CarnetPlace]) =>
      Math.hypot(a.points[0].x - b.points[0].x, a.points[0].y - b.points[0].y);
    const rest = pairs
      .slice(places.trial ? 1 : 0)
      .sort((p, q) => Math.abs(crow(p) - 2800) - Math.abs(crow(q) - 2800));
    const ordered = [...pairs.slice(0, places.trial ? 1 : 0), ...rest].slice(
      0,
      10
    );
    let best: { ratio: number; trial: TrialCourse } | null = null;
    for (const [a, b] of ordered) {
      trialTrouble.length = 0;
      const pa = a.points[0];
      const pb = b.points[0];
      const from = trialStarts(ground, pa.x, pa.y);
      const to = nearestTrialPoint(ground, pb.x, pb.y);
      const trial = from.length > 0 && to ? planTrial(ground, from, to) : null;
      if (!trial) continue;
      trial.from = a.name;
      trial.to = b.name;
      // (un tracé de plus de 5 200 px : en dernier recours)
      const ratio = trial.length / crow([a, b]) + (trial.length > 5200 ? 1 : 0);
      if (!best || ratio < best.ratio) best = { ratio, trial };
      if (ratio <= 1.45 && trial.length <= 5200) break;
    }
    if (best) {
      course.trial = best.trial;
      take({ trial: best.trial });
    } else {
      faults.push(`trial absent : ${trialTrouble.join(", ")}`);
    }
  }
  for (const kind of ["drift", "jump"] as const) {
    const place = places[kind];
    if (!place) continue;
    const p = place.points[0];
    await island.ensureAround(p.x, p.y, 2800);
    const found =
      kind === "drift"
        ? planDriftAnyhow(ground, p.x, p.y)
        : (planJump(ground, p.x, p.y) ??
          planJump(ground, p.x, p.y, { ...JUMP_PLAN, reach: 3600 }));
    if (found) {
      if (kind === "drift") course.drift = found as RegionCourses["drift"];
      else course.jump = found as RegionCourses["jump"];
      faults.push(
        ...courseFaults(ground, kind, found).map((f) => `${kind} ${f}`)
      );
      take({ [kind]: found });
    } else {
      faults.push(`${kind} absent`);
    }
  }
  out[region.id] = course;
  console.log(
    `${region.id}: contre-la-montre ${course.trial ? `${course.trial.from} → ${course.trial.to} ${course.trial.length} px, ${course.trial.gates.length} portes` : "—"} · drift ${course.drift ? `${course.drift.gates.length} portes à ${Math.round(Math.hypot(course.drift.start.x - places.drift!.points[0].x, course.drift.start.y - places.drift!.points[0].y))} px du lieu` : "—"} · saut ${course.jump ? `à ${Math.round(Math.hypot(course.jump.start.x - places.jump!.points[0].x, course.jump.start.y - places.jump!.points[0].y))} px du lieu` : "—"} (${((Date.now() - t0) / 1000).toFixed(1)} s)${faults.length > 0 ? ` DÉFAUTS : ${faults.join(" ; ")}` : ""}`
  );
}

const body = JSON.stringify(out, null, 0)
  .replace(/{"(trial|drift|jump)"/g, '{\n  "$1"')
  .replace(/,"(drift|jump|trial)":/g, ',\n  "$1":')
  .replace(/},"(\w+)":{/g, '},\n"$1":{');
writeFileSync(
  OUT,
  `// Généré par tools/challenges/plan-courses.ts : ne pas modifier à la main
// (une zone se reprend dans challenge-overrides.ts)
/* eslint-disable */
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { RegionCourses } from "./challenge-courses";

export const GENERATED_COURSES: Partial<Record<CarnetRegionId, RegionCourses>> =
${body};
`
);
console.log(`écrit : ${OUT}`);
