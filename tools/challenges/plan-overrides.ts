/**
 * Reprend quelques parcours du socle mal posés par plan-courses.ts (étape 2 des défis,
 * 2026-12-22) et les écrit en surcharges (challenge-overrides.data.ts) :
 *
 * - un drift ou un saut cherché dans les biomes de sa zone seulement, autour de chacun
 *   de ses lieux, le plus près d'un lieu ; le défi prend le nom de ce lieu ;
 * - un contre-la-montre plus court (paires de lieux de la zone, ou d'un lieu vers un
 *   point à ~2 500 px dans ses biomes : le littoral, dont les lieux sont trop loin).
 *
 *   npx esbuild tools/challenges/plan-overrides.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-overrides.mjs --log-level=warning \
 *     && node /tmp/plan-overrides.mjs [travail…]
 *
 * Sans argument : tous les travaux (JOBS). Les surcharges d'avant sont gardées pour les
 * travaux non refaits. Ensuite : npx ng test (course-planner.spec.ts).
 */
import { writeFileSync } from "node:fs";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
  CarnetRegionId,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import { regionPlaceList } from "../../src/app/engine/hub/challenges/challenge-catalog";
import { zoneBiomes } from "../../src/app/engine/hub/challenges/zone-biomes";
import type {
  DriftCourse,
  JumpCourse,
  RegionCourses,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import { GENERATED_COURSES } from "../../src/app/engine/hub/challenges/challenge-courses.data";
import {
  GENERATED_OVERRIDES,
  GENERATED_PLACES,
} from "../../src/app/engine/hub/challenges/challenge-overrides.data";
import {
  JUMP_PLAN,
  courseFaults,
  nearestTrialPoint,
  planDriftAnyhow,
  planJump,
  planTrial,
  trialStarts,
} from "../../src/app/engine/hub/challenges/course-planner";
import { biomeGround, dataBody, loadGround, takeCourse } from "./tool-ground";

const OUT = "src/app/engine/hub/challenges/challenge-overrides.data.ts";

interface Job {
  id: string;
  region: CarnetRegionId;
  kind: "drift" | "jump" | "trial";
  biomes: string[];
  /** Un contre-la-montre : sa longueur au plus (px) ; son arrivée nommée ainsi s'il
   * finit loin des lieux de la zone (« * » : le lieu du carnet le plus proche) */
  maxLength?: number;
  finishName?: string;
  /** Un contre-la-montre entre deux points donnés (leurs noms : from, finishName),
   * cherché sur toute l'île (pas seulement dans les biomes de la zone) */
  fromAt?: [number, number, string];
  toAt?: [number, number];
}

const JOBS: Job[] = [
  { id: "desert-jump", region: "desert", kind: "jump", biomes: ["desert"] },
  { id: "bambou-jump", region: "bambou", kind: "jump", biomes: ["bamboo"] },
  {
    id: "toundra-jump",
    region: "toundra",
    kind: "jump",
    biomes: ["tundra", "taiga", "snow"],
  },
  {
    id: "toundra-drift",
    region: "toundra",
    kind: "drift",
    biomes: ["tundra", "taiga", "snow"],
  },
  {
    id: "montagne-jump",
    region: "montagne",
    kind: "jump",
    biomes: ["snow", "rock"],
  },
  {
    id: "montagne-drift",
    region: "montagne",
    kind: "drift",
    biomes: ["snow", "rock"],
  },
  {
    id: "toundra-trial",
    region: "toundra",
    kind: "trial",
    biomes: ["tundra", "taiga", "snow"],
    maxLength: 4200,
    // (le tracé monte de la toundra vers un col sans nom sur la carte)
    finishName: "Col des Aurores",
  },
  {
    // (l'ancien drift passait dans le jardin du palais de la Soirée de Gala,
    // agrandi le 2026-12-22 : x 8 900..10 100, y 13 960..15 280)
    id: "campagne-drift",
    region: "campagne",
    kind: "drift",
    biomes: zoneBiomes("campagne"),
  },
  {
    // (son arrivée au début de l'allée du palais de la Soirée de Gala, qui part de la
    // route au sud du domaine : l'entrée du palais agrandi, 2026-12-22)
    id: "sud-trial",
    region: "sud",
    kind: "trial",
    biomes: zoneBiomes("sud"),
    fromAt: [5326, 16_820, "Base Tharsis"],
    toAt: [9312, 15_567],
    finishName: "Palais de la Soirée de Gala",
  },
  {
    id: "cote-trial",
    region: "cote",
    kind: "trial",
    biomes: ["beach", "rock", "meadow"],
    maxLength: 4200,
    finishName: "Pointe aux Mouettes",
  },
];

const only = process.argv.slice(2);
const { island, ground } = await loadGround();

const overrides: Partial<Record<CarnetRegionId, RegionCourses>> =
  structuredClone(GENERATED_OVERRIDES);
const places: Partial<
  Record<CarnetRegionId, { drift?: string; jump?: string }>
> = structuredClone(GENERATED_PLACES);
const jobs = JOBS.filter((job) => only.length === 0 || only.includes(job.id));

// (les parcours gardés réservés : ceux générés, moins ceux qu'on refait)
for (const region of CARNET_REGIONS) {
  const kept: RegionCourses = {
    ...GENERATED_COURSES[region.id],
    ...overrides[region.id],
  };
  for (const job of jobs.filter((j) => j.region === region.id)) {
    delete kept[job.kind];
  }
  takeCourse(ground, kept);
}

const crow = (ax: number, ay: number, bx: number, by: number) =>
  Math.hypot(ax - bx, ay - by);

for (const job of jobs) {
  const local = biomeGround(island, ground, job.biomes);
  const list = regionPlaceList(job.region);
  const t0 = Date.now();
  if (job.kind === "trial") {
    let best: { ratio: number; trial: TrialCourse } | null = null;
    const tries: {
      from: string;
      fx: number;
      fy: number;
      to: string;
      tx: number;
      ty: number;
    }[] = [];
    if (job.fromAt && job.toAt) {
      const [fx, fy] = job.fromAt;
      const from = trialStarts(ground, fx, fy, 1, 200);
      const to = nearestTrialPoint(ground, job.toAt[0], job.toAt[1], 200);
      const trial = from.length > 0 && to ? planTrial(ground, from, to) : null;
      if (trial) {
        trial.from = job.fromAt[2];
        trial.to = job.finishName ?? trial.to;
        overrides[job.region] = { ...overrides[job.region], trial };
        takeCourse(ground, { trial });
      }
      console.log(
        trial
          ? `${job.id}: ${trial.from} → ${trial.to}, ${trial.length} px, ${trial.gates.length} portes, arrivée (${Math.round(trial.finish.x)}, ${Math.round(trial.finish.y)}) (${((Date.now() - t0) / 1000).toFixed(1)} s)`
          : `${job.id}: AUCUN tracé`
      );
      continue;
    }
    for (const a of list) {
      for (const b of list) {
        const d = crow(
          a.points[0].x,
          a.points[0].y,
          b.points[0].x,
          b.points[0].y
        );
        if (a !== b && d >= 1400 && d <= 3800) {
          tries.push({
            from: a.name,
            fx: a.points[0].x,
            fy: a.points[0].y,
            to: b.name,
            tx: b.points[0].x,
            ty: b.points[0].y,
          });
        }
      }
    }
    // (aucune paire : d'un lieu vers des points à ~2 500 px dans les biomes)
    if (job.finishName) {
      for (const a of list) {
        for (let k = 0; k < 16; k++) {
          const angle = (k / 16) * Math.PI * 2;
          tries.push({
            from: a.name,
            fx: a.points[0].x,
            fy: a.points[0].y,
            to: job.finishName,
            tx: a.points[0].x + Math.cos(angle) * 2500,
            ty: a.points[0].y + Math.sin(angle) * 2500,
          });
        }
      }
    }
    for (const t of tries) {
      const from = trialStarts(local, t.fx, t.fy);
      const to = nearestTrialPoint(local, t.tx, t.ty, 500);
      const trial = from.length > 0 && to ? planTrial(ground, from, to) : null;
      if (!trial || trial.length > (job.maxLength ?? 5200)) continue;
      // (son arrivée dans les biomes de la zone)
      if (local.reserved(trial.finish.x, trial.finish.y)) continue;
      trial.from = t.from;
      trial.to =
        t.to === "*"
          ? CARNET_PLACES.filter((p) => !p.stamps)
              .map((p) => ({
                p,
                d: crow(
                  p.points[0].x,
                  p.points[0].y,
                  trial.finish.x,
                  trial.finish.y
                ),
              }))
              .sort((a, b) => a.d - b.d)[0].p.name
          : t.to;
      if (trial.to === trial.from) continue;
      const ratio = trial.length / crow(t.fx, t.fy, to![0], to![1]);
      if (!best || ratio < best.ratio) best = { ratio, trial };
    }
    if (best) {
      overrides[job.region] = { ...overrides[job.region], trial: best.trial };
      takeCourse(ground, { trial: best.trial });
      console.log(
        `${job.id}: ${best.trial.from} → ${best.trial.to}, ${best.trial.length} px, ${best.trial.gates.length} portes (${((Date.now() - t0) / 1000).toFixed(1)} s)`
      );
    } else {
      console.log(`${job.id}: AUCUN tracé`);
    }
    continue;
  }
  // Un drift ou un saut : autour de chaque lieu de la zone, le plus près d'un lieu
  let best: {
    d: number;
    place: string;
    course: DriftCourse | JumpCourse;
  } | null = null;
  for (const place of list) {
    const p = place.points[0];
    const course =
      job.kind === "drift"
        ? planDriftAnyhow(local, p.x, p.y)
        : (planJump(local, p.x, p.y) ??
          planJump(local, p.x, p.y, { ...JUMP_PLAN, reach: 3000 }));
    if (!course) continue;
    const faults = courseFaults(ground, job.kind, course);
    if (faults.length > 0) continue;
    // (le lieu le plus proche du départ : le nom du défi)
    const near = list
      .map((q) => ({
        q,
        d: crow(q.points[0].x, q.points[0].y, course.start.x, course.start.y),
      }))
      .sort((a, b) => a.d - b.d)[0];
    if (!best || near.d < best.d) {
      best = { d: near.d, place: near.q.id, course };
    }
  }
  if (best) {
    overrides[job.region] = {
      ...overrides[job.region],
      [job.kind]: best.course,
    };
    places[job.region] = { ...places[job.region], [job.kind]: best.place };
    takeCourse(ground, { [job.kind]: best.course });
    const name = CARNET_PLACES.find((p) => p.id === best!.place)?.name;
    console.log(
      `${job.id}: à ${Math.round(best.d)} px de ${name} (${Math.round(best.course.start.x)}, ${Math.round(best.course.start.y)}) (${((Date.now() - t0) / 1000).toFixed(1)} s)`
    );
  } else {
    console.log(`${job.id}: AUCUN parcours`);
  }
}

writeFileSync(
  OUT,
  `// Généré par tools/challenges/plan-overrides.ts : ne pas modifier à la main
// (une reprise à la main : challenge-overrides.ts)
/* eslint-disable */
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { RegionCourses } from "./challenge-courses";

/** Les parcours du socle repris par l'outil (ils remplacent ceux générés) */
export const GENERATED_OVERRIDES: Partial<Record<CarnetRegionId, RegionCourses>> =
${dataBody(overrides)};

/** Le lieu dont un drift ou un saut repris porte le nom (son id dans le carnet) */
export const GENERATED_PLACES: Partial<
  Record<CarnetRegionId, { drift?: string; jump?: string }>
> = ${dataBody(places)};
`
);
console.log(`écrit : ${OUT}`);
