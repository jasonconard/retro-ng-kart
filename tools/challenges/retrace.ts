/**
 * Retrace des défis de l'île pour la conduite en 200cc (2026-12-25) : chacun est cherché
 * près des lieux de sa zone, puis CONDUIT par le pilote propre (testing/clean-pilot.ts)
 * avant d'être gardé ; un tracé qu'il ne finit pas, où il touche un mur ou qui sort de
 * la durée visée est refusé. Les tracés du socle vont dans challenge-overrides.data.ts
 * (avec le lieu dont ils portent le nom), les thèmes dans theme-courses.data.ts.
 *
 *   npx esbuild tools/challenges/retrace.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/retrace.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/retrace.mjs défi… [--bord]
 *
 * `--de=lieu --vers=lieu` : les bouts d'un tracé (ids du carnet), au lieu de chercher.
 * `--elan` : aucun tracé cherché, les départs des défis donnés décalés de peu quand un
 * solide barre leur élan.
 * `--bord` : aucun tracé cherché, les départs au milieu d'une route poussés à côté.
 * Ensuite : measure-times.ts --ecrit, puis npx ng test (challenge-audit.spec.ts).
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
  type CarnetPlace,
  type CarnetRegionId,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import {
  DRIFT_TIME,
  THEME_MEDALS,
  regionPlaceList,
} from "../../src/app/engine/hub/challenges/challenge-catalog";
import {
  COURSES,
  gatePosts,
  type JumpCourse,
  RAMP,
  type RegionCourses,
  type TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import {
  GENERATED_OVERRIDES,
  GENERATED_PLACES,
} from "../../src/app/engine/hub/challenges/challenge-overrides.data";
import {
  type PlanGround,
  TRIAL_PLAN,
  courseFaults,
  gateStands,
  nearestTrialPoint,
  pathFreeAt,
  DRIFT_PLAN,
  planDrift,
  planJump,
  pointAlong,
  planTrial,
  trialStarts,
  trialTrouble,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  amidRoad,
  besideRoad,
  clearStart,
  laneTrouble,
  pathFrom,
} from "../../src/app/engine/hub/challenges/roadside";
import { ROUTE_COURSES } from "../../src/app/engine/hub/challenges/route-courses";
import {
  RING_RAMP,
  type ThemeCourse,
  allThemes,
} from "../../src/app/engine/hub/challenges/theme-courses";
import { THEME_COURSES_DATA } from "../../src/app/engine/hub/challenges/theme-courses.data";
import {
  npcSpot,
  planItems,
  planPads,
  RINGS_PLAN,
  planRings,
  themeFaults,
} from "../../src/app/engine/hub/challenges/theme-planner";
import { THEME_TABLE } from "../../src/app/engine/hub/challenges/theme-table";
import { zoneBiomes } from "../../src/app/engine/hub/challenges/zone-biomes";
import { challengeRamps } from "../../src/app/engine/hub/challenges/hub-challenge-courses";
import {
  type Drive,
  driveDrift,
  driveItems,
  driveJump,
  drivePads,
  driveRings,
  driveRoute,
} from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import { takenSpots } from "../../src/app/engine/hub/challenges/testing/challenge-spots";
import type { IslandStrip } from "../../src/app/engine/hub/island";
import { bench } from "./bench-ground";
import { biomeGround, dataBody, routeGrip, takeCourse } from "./tool-ground";

/** Les lieux d'où aucun défi roulant ne part (en mer, sous l'eau, dans le ciel) */
const OFF_ROAD =
  /^(ilot-|epaves|station-etoiles|station-orbitale|oeuf-|vaisseau-|gala)/;
/** La durée visée d'un tracé (s, conduite propre) */
const SECONDS = { least: 18.5, min: 22.5, max: 42 };

/** Les plans de drift essayés, du plus large au plus serré, puis en pente */
const DRIFT_TRIES = [DRIFT_PLAN.grade, 0.34].flatMap((grade) =>
  [90, 70, 50].flatMap((band) =>
    [300, 270, 250].map((step) => ({
      ...DRIFT_PLAN,
      minGates: 6,
      band,
      step,
      grade,
      weave: band > 50 ? 45 : 40,
      apart: step + 40,
      runUp: 200,
      reach: 1300,
    }))
  )
);

const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
/** `--de=lieu --vers=lieu` (ids du carnet) : ce tracé-là, pas un autre */
const asked = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const verge = process.argv.includes("--bord");
const lanes = process.argv.includes("--elan");
const { island, ground, pilot, withRamps } = await bench();
const overrides: Partial<Record<CarnetRegionId, RegionCourses>> =
  structuredClone(GENERATED_OVERRIDES);
const places: Partial<
  Record<CarnetRegionId, { drift?: string; jump?: string }>
> = structuredClone(GENERATED_PLACES);
const themes = structuredClone(THEME_COURSES_DATA);

const arenas = JSON.parse(
  readFileSync("src/assets/hub/island1/arenas.json", "utf8")
) as Parameters<typeof takenSpots>[0];
const spots = takenSpots(arenas);
for (const spot of spots) {
  ground.taken.push([spot.x, spot.y, spot.r]);
}
function takeTheme(theme: ThemeCourse) {
  ground.taken.push([theme.start.x, theme.start.y, 220]);
  ground.taken.push([theme.npc.x, theme.npc.y, 60]);
  for (const g of theme.route
    ? [...theme.route.gates, theme.route.finish]
    : []) {
    ground.taken.push([g.x, g.y, 95]);
  }
  for (const ramp of theme.ramps ?? []) {
    ground.taken.push([ramp.a[0], ramp.a[1], 260]);
    ground.taken.push([ramp.b[0], ramp.b[1], 260]);
  }
  for (const pad of theme.pads ?? []) ground.taken.push([pad.x, pad.y, 170]);
  for (const item of theme.items ?? []) ground.taken.push([item.x, item.y, 60]);
}
for (const region of CARNET_REGIONS) {
  const kept: RegionCourses = { ...COURSES[region.id] };
  for (const kind of ["trial", "drift", "jump"] as const) {
    if (only.includes(`${kind}-${region.id}`)) delete kept[kind];
  }
  takeCourse(ground, kept);
}
for (const theme of allThemes()) {
  if (!only.includes(theme.id)) takeTheme(theme);
}
for (const zone of Object.values(themes)) {
  if (zone?.relay) ground.taken.push([zone.relay.x, zone.relay.y, 80]);
}
for (const route of ROUTE_COURSES) {
  ground.taken.push([route.start.x, route.start.y, 220]);
  ground.taken.push([route.finish.x, route.finish.y, 140]);
}

const crow = (a: CarnetPlace, b: CarnetPlace) =>
  Math.hypot(a.points[0].x - b.points[0].x, a.points[0].y - b.points[0].y);
const listOf = (region: CarnetRegionId) =>
  regionPlaceList(region).filter((p) => !OFF_ROAD.test(p.id));
const nearest = (list: CarnetPlace[], x: number, y: number) =>
  list
    .map((p) => ({
      p,
      d: Math.min(...p.points.map((q) => Math.hypot(q.x - x, q.y - y))),
    }))
    .sort((a, b) => a.d - b.d)[0];
const strip = (ramp: JumpCourse["ramp"], launch: number): IslandStrip => ({
  a: [...ramp.a],
  b: [...ramp.b],
  half: ramp.half,
  launch,
});
/** Les rampes gardées (celles des défis refaits enlevées) et celles qu'on essaie */
const keptRamps = challengeRamps().filter(
  (r) =>
    !only.some((id) => {
      const [kind, region] = id.split("-") as [string, CarnetRegionId];
      const ramps =
        kind === "jump"
          ? [COURSES[region]?.jump?.ramp]
          : kind === "rings"
            ? (allThemes().find((t) => t.id === id)?.ramps ?? [])
            : [];
      return ramps.some((q) => q?.a[0] === r.a[0] && q?.a[1] === r.a[1]);
    })
);
const clean = (d: Drive) => d.ok && d.walls === 0 && d.wet < 0.4;
const told = (d: Drive) =>
  `${d.time.toFixed(1)} s${d.points === null ? "" : `, ${d.points} pts`}, chocs ${d.walls} ${d.note}`;

const pairsUsed = new Set<string>();
const pair = (a: string, b: string) => [a, b].sort().join("|");
for (const region of CARNET_REGIONS) {
  const trial = COURSES[region.id]?.trial;
  if (trial && !only.includes(`trial-${region.id}`)) {
    pairsUsed.add(pair(trial.from, trial.to));
  }
}
for (const theme of allThemes()) {
  if (theme.route && !only.includes(theme.id)) {
    pairsUsed.add(pair(theme.route.from, theme.route.to));
  }
}
for (const route of ROUTE_COURSES) pairsUsed.add(pair(route.from, route.to));

/** Le départ poussé hors de la chaussée, les portes gardées */
function toVerge(route: TrialCourse): TrialCourse {
  const start = besideRoad(ground, route.start, route.path.slice(1, 6));
  return start === route.start
    ? route
    : { ...route, start, path: pathFrom(ground, start, route.path) };
}

/**
 * Une porte dont un poteau tombe au milieu d'une chaussée : élargie ou resserrée,
 * sinon un peu plus loin sur le tracé
 */
function offRoadPosts(route: TrialCourse): TrialCourse {
  const fixed = (gate: TrialCourse["finish"], shifts: number[]) => {
    const amid = (g: typeof gate) =>
      gatePosts(g).some(([x, y]) => amidRoad(ground, x, y));
    if (!amid(gate)) return gate;
    let [near, at, s] = [Infinity, 0, 0];
    route.path.forEach(([x, y], i) => {
      const [px, py] = route.path[Math.max(0, i - 1)];
      s += Math.hypot(x - px, y - py);
      const d = Math.hypot(x - gate.x, y - gate.y);
      if (d < near) [near, at] = [d, s];
    });
    for (const shift of shifts) {
      const [x, y, rotation] =
        shift === 0
          ? [gate.x, gate.y, gate.rotation]
          : pointAlong(route.path, at + shift);
      for (const half of [55, 66, 50, 72, 45, 78, 40, 84, 35, 30]) {
        const tried = {
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          z: Math.round(ground.heightAt(x, y) * 10) / 10,
          rotation: Math.round(rotation * 10) / 10,
          half,
        };
        if (!amid(tried) && gateStands(ground, tried, 0.85, pathFreeAt)) {
          return tried;
        }
      }
    }
    return gate;
  };
  return {
    ...route,
    gates: route.gates.map((g) =>
      fixed(g, [0, 60, -60, 120, -120, 180, -180, 240, -240])
    ),
    finish: fixed(route.finish, [0, -40, -80, -120]),
  };
}

/** Le sol où finir : hors des sites, des domaines et des autres départs */
function endsOf(base: PlanGround): PlanGround {
  return Object.assign(Object.create(base) as PlanGround, {
    inside: (x: number, y: number) =>
      base.inside(x, y) && !ground.reserved(x, y),
  });
}

/** Un tracé trop long ne sert à rien : pas cherché */
const SHORT = { ...TRIAL_PLAN, span: 4900 };

/** Un tracé qui repasse où il est déjà passé (aller et retour sur la même route) */
function doubles(path: TrialCourse["path"]): boolean {
  return path.some(([x, y], i) =>
    path
      .slice(0, Math.max(0, i - 8))
      .some(([px, py]) => Math.hypot(px - x, py - y) < 150)
  );
}

/** Un tracé de `near` (ou d'un autre lieu) vers un lieu de la zone, conduit */
function planRun(
  region: CarnetRegionId,
  near: CarnetPlace | undefined,
  local: PlanGround
): { route: TrialCourse; drive: Drive } | null {
  const list = listOf(region);
  near = list.find((p) => p.id === asked("de")) ?? near;
  const froms = near ? [near, ...list.filter((p) => p !== near)] : list;
  let best: { score: number; route: TrialCourse; drive: Drive } | null = null;
  for (const [rank, a] of froms.entries()) {
    // (le lieu voulu d'abord : un autre seulement s'il ne donne rien)
    if (best && (near ? rank > 0 : rank > 3 || best.score < 1.6)) break;
    const starts = trialStarts(local, a.points[0].x, a.points[0].y, 4);
    if (starts.length === 0) continue;
    const goals: {
      name: string;
      x: number;
      y: number;
      via?: [number, number];
      abroad?: boolean;
    }[] = list
      .filter((b) => b !== a && crow(a, b) > 1700 && crow(a, b) < 4700)
      .map((b) => ({ name: b.name, x: b.points[0].x, y: b.points[0].y }));
    // (une petite zone : un détour par un point de côté rallonge le tracé)
    for (const b of list) {
      const d = crow(a, b);
      if (b === a || d < 700 || d > 3000) continue;
      const [ax, ay, bx, by] = [
        a.points[0].x,
        a.points[0].y,
        b.points[0].x,
        b.points[0].y,
      ];
      for (const side of [900, -900, 1400, -1400]) {
        const x = (ax + bx) / 2 - ((by - ay) / d) * side;
        const y = (ay + by) / 2 + ((bx - ax) / d) * side;
        const total = Math.hypot(x - ax, y - ay) + Math.hypot(x - bx, y - by);
        if (total > 2400 && total < 4300) {
          goals.push({ name: b.name, x: bx, y: by, via: [x, y] });
        }
      }
    }
    for (const d of [2700, 3300]) {
      for (let k = 0; k < 10; k++) {
        const t = ((k + (d > 3000 ? 0.5 : 0)) / 10) * Math.PI * 2;
        goals.push({
          name: "*",
          x: a.points[0].x + Math.cos(t) * d,
          y: a.points[0].y + Math.sin(t) * d,
        });
      }
    }
    // (un lieu d'une zone voisine : une zone de deux lieux, comme le littoral)
    for (const b of CARNET_PLACES) {
      if (
        !b.stamps &&
        b.points[0] &&
        !OFF_ROAD.test(b.id) &&
        !list.includes(b) &&
        crow(a, b) > 1700 &&
        crow(a, b) < 4400
      ) {
        goals.push({
          name: b.name,
          x: b.points[0].x,
          y: b.points[0].y,
          abroad: true,
        });
      }
    }
    const target = CARNET_PLACES.find((p) => p.id === asked("vers"));
    if (target) {
      const via = goals.filter((g) => g.name === target.name && g.via);
      const { x, y } = target.points[0];
      goals.splice(0, goals.length, { name: target.name, x, y }, ...via);
    }
    const since = Date.now();
    for (const goal of goals) {
      if (best && best.score < 1.4) break;
      if (Date.now() - since > 150_000) break;
      const to = nearestTrialPoint(
        endsOf(goal.abroad ? ground : local),
        goal.x,
        goal.y,
        700
      );
      if (!to) continue;
      const via = goal.via && nearestTrialPoint(local, ...goal.via, 400);
      if (goal.via && !via) continue;
      let route = planTrial(ground, starts.slice(0, 2), to, SHORT, via);
      if (process.argv.includes("--refus")) {
        console.log(
          `  ${a.name} → ${goal.name}${goal.via ? " (détour)" : ""} : ${route ? `${route.length} px${doubles(route.path) ? ", repasse" : ""}` : trialTrouble.splice(0).slice(-2).join(" ; ")}`
        );
      }
      if (
        !route ||
        doubles(route.path) ||
        route.length < 2400 ||
        route.length > 5200
      )
        continue;
      // (l'arrivée : pas dans un site ni un domaine, pas sur le départ d'un autre)
      const { x: ex, y: ey } = route.finish;
      const taken = ground.taken.splice(0);
      const site = ground.reserved(ex, ey);
      ground.taken.push(...taken);
      const onStart = taken.some(
        ([tx, ty, r]) => Math.hypot(tx - ex, ty - ey) < r * 0.65
      );
      if (site || onStart) {
        if (process.argv.includes("--refus")) {
          console.log(
            `  arrivée ${site ? "dans un site" : "sur un autre défi"}`
          );
        }
        continue;
      }
      const close = nearest(listOf(region), route.finish.x, route.finish.y);
      route.from = a.name;
      if (goal.name === "*") {
        // (une arrivée sans nom : près d'un lieu de la zone, sinon pas de défi)
        if (close.d > 650 || close.p === a) continue;
        route.to = close.p.name;
      } else {
        route.to = goal.name;
      }
      if (pairsUsed.has(pair(route.from, route.to))) {
        if (process.argv.includes("--refus")) console.log("  déjà un tracé");
        continue;
      }
      route = offRoadPosts(toVerge(route));
      // (aucune porte chez un habitant, dans une paroi à grimper…)
      if (
        [...route.gates, route.finish].some((g) =>
          spots.some((q) => Math.hypot(q.x - g.x, q.y - g.y) < q.r)
        )
      ) {
        continue;
      }
      const run = driveRoute(pilot(), route);
      if (!clean(run) || run.time < SECONDS.least || run.time > SECONDS.max) {
        if (process.argv.includes("--refus")) {
          console.log(
            `  refusé : ${route.from} → ${route.to}, ${route.length} px, ${told(run)} ${run.at}`
          );
        }
        continue;
      }
      const straight = Math.hypot(
        route.finish.x - route.start.x,
        route.finish.y - route.start.y
      );
      const score =
        Math.min(1.3, route.length / straight) +
        Math.abs(run.time - 28) / 40 +
        // (trop court : seulement si rien de mieux)
        (run.time < SECONDS.min ? 0.6 : 0) +
        (goal.name === "*" || goal.abroad ? 0.15 : 0);
      if (!best || score < best.score) best = { score, route, drive: run };
    }
  }
  if (best) pairsUsed.add(pair(best.route.from, best.route.to));
  return best;
}

/** Le JSON d'un fichier de données, sur le disque maintenant */
function onDisk<T>(path: string, name: string): T {
  const text = readFileSync(path, "utf8");
  const at = text.indexOf("{", text.indexOf("=", text.indexOf(name)));
  return JSON.parse(text.slice(at, text.indexOf("};", at) + 1)) as T;
}

/** Ce qu'un autre retrace.ts lancé à côté a écrit : gardé, sauf les défis d'ici */
function mergeOthers() {
  const dir = "src/app/engine/hub/challenges";
  const theirs = onDisk<typeof overrides>(
    `${dir}/challenge-overrides.data.ts`,
    "GENERATED_OVERRIDES"
  );
  const names = onDisk<typeof places>(
    `${dir}/challenge-overrides.data.ts`,
    "GENERATED_PLACES"
  );
  const zones = onDisk<typeof themes>(
    `${dir}/theme-courses.data.ts`,
    "THEME_COURSES_DATA"
  );
  for (const { id: region } of CARNET_REGIONS) {
    for (const kind of ["trial", "drift", "jump"] as const) {
      if (verge || only.includes(`${kind}-${region}`)) continue;
      const course = theirs[region]?.[kind];
      if (course) {
        overrides[region] = { ...overrides[region], [kind]: course };
      }
      const place = kind === "trial" ? undefined : names[region]?.[kind];
      if (place) places[region] = { ...places[region], [kind]: place };
    }
    for (const theme of zones[region]?.themes ?? []) {
      const mine = themes[region]!.themes;
      const at = mine.findIndex((t) => t.id === theme.id);
      if (!verge && at >= 0 && !only.includes(theme.id)) mine[at] = theme;
    }
  }
}

/** Les deux fichiers réécrits (après chaque défi : un travail long peut s'arrêter) */
function save() {
  mergeOthers();
  writeFileSync(
    "src/app/engine/hub/challenges/challenge-overrides.data.ts",
    `// Généré par tools/challenges/plan-overrides.ts et retrace.ts : ne pas modifier à la
// main (une reprise à la main : challenge-overrides.ts)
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
  writeFileSync(
    "src/app/engine/hub/challenges/theme-courses.data.ts",
    `// Généré par tools/challenges/plan-themes.ts et retrace.ts : ne pas modifier à la main
// (une zone se reprend dans theme-overrides.ts)
/* eslint-disable */
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ZoneThemes } from "./theme-courses";

export const THEME_COURSES_DATA: Partial<Record<CarnetRegionId, ZoneThemes>> =
${dataBody(themes)};
`
  );
}

if (verge) {
  let moved = 0;
  for (const region of CARNET_REGIONS) {
    const trial = COURSES[region.id]?.trial;
    if (trial) {
      const put = offRoadPosts(toVerge(trial));
      if (
        JSON.stringify(put) !== JSON.stringify(trial) &&
        clean(driveRoute(pilot(), put))
      ) {
        overrides[region.id] = { ...overrides[region.id], trial: put };
        moved++;
        console.log(`trial-${region.id} : départ au bord`);
      }
    }
    for (const theme of themes[region.id]?.themes ?? []) {
      if (!theme.route) continue;
      const put = offRoadPosts(toVerge(theme.route));
      if (
        JSON.stringify(put) !== JSON.stringify(theme.route) &&
        clean(driveRoute(pilot(), put))
      ) {
        theme.route = put;
        theme.start = put.start;
        theme.grip = routeGrip(island, put.path);
        const npc = npcSpot(ground, put.start);
        if (npc) theme.npc = npc;
        moved++;
        console.log(`${theme.id} : départ au bord`);
      }
    }
  }
  console.log(`${moved} départs déplacés`);
  save();
}

/** Les défis donnés : leur départ décalé, le parcours gardé, conduit avant d'écrire */
if (lanes) {
  for (const id of only) {
    const [kind, region] = id.split("-") as [string, CarnetRegionId];
    const course = COURSES[region];
    const theme = themes[region]?.themes.find((t) => t.id === id);
    const told1 = (drive: Drive) => console.log(`${id} : ${told(drive)}`);
    const route = kind === "trial" ? course?.trial : theme?.route;
    if (route) {
      const start = clearStart(ground, route.start, route.path.slice(1, 8));
      if (!start) continue;
      const put = {
        ...route,
        start,
        path: pathFrom(ground, start, route.path),
      };
      const run = driveRoute(pilot(), put);
      told1(run);
      if (!clean(run)) continue;
      if (theme) {
        theme.route = put;
        theme.start = start;
        theme.grip = routeGrip(island, put.path);
        theme.npc = npcSpot(ground, start) ?? theme.npc;
      } else {
        overrides[region] = { ...overrides[region], trial: put };
      }
    } else if (kind === "drift" && course?.drift) {
      const { drift } = course;
      const start = clearStart(
        ground,
        drift.start,
        [[drift.gates[0].x, drift.gates[0].y]],
        (at) =>
          courseFaults(ground, "drift", { ...drift, start: at }).length === 0
      );
      if (!start) continue;
      const put = { ...drift, start };
      const run = driveDrift(
        pilot(),
        put,
        DRIFT_TIME.base + DRIFT_TIME.gate * put.gates.length
      );
      told1(run);
      if (clean(run)) overrides[region] = { ...overrides[region], drift: put };
    } else if (kind === "jump" && course?.jump) {
      const start = clearStart(
        ground,
        course.jump.start,
        [],
        (at) =>
          courseFaults(ground, "jump", { ...course.jump!, start: at })
            .length === 0
      );
      if (!start) continue;
      const put = { ...course.jump, start };
      withRamps([...keptRamps, strip(put.ramp, RAMP.launch)]);
      const run = driveJump(pilot(), put);
      told1(run);
      if (clean(run)) overrides[region] = { ...overrides[region], jump: put };
    } else if (theme?.ramps) {
      const start = clearStart(ground, theme.start, []);
      if (!start) continue;
      const put = { ...theme, start };
      withRamps([
        ...keptRamps,
        ...theme.ramps.map((r) => strip(r, RING_RAMP.launch)),
      ]);
      const slow = driveRings(pilot(), put, 90, 1.7);
      const fast = driveRings(pilot(), put, 90);
      told1(fast);
      if (clean(slow) && clean(fast)) theme.start = start;
    }
  }
  save();
}

for (const id of lanes ? [] : only) {
  const [kind, region] = id.split("-") as [string, CarnetRegionId];
  const local = biomeGround(island, ground, zoneBiomes(region));
  const list = listOf(region);
  const t0 = Date.now();
  const say = (text: string) => {
    save();
    console.log(`${id} : ${text} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  };
  if (kind === "trial") {
    const found = planRun(region, undefined, local);
    if (!found) {
      say("AUCUN tracé");
      continue;
    }
    overrides[region] = { ...overrides[region], trial: found.route };
    takeCourse(ground, { trial: found.route });
    say(
      `${found.route.from} → ${found.route.to}, ${found.route.length} px, ${told(found.drive)}`
    );
    continue;
  }
  if (kind === "drift" || kind === "jump") {
    let best: {
      d: number;
      place: CarnetPlace;
      course: RegionCourses;
      drive: Drive;
    } | null = null;
    if (kind === "drift") {
      for (const place of list) {
        const p = place.points[0];
        for (const plan of DRIFT_TRIES) {
          if (best && best.d < 700) break;
          const refused = ground.taken.length;
          for (let tries = 0; tries < 3; tries++) {
            const course = planDrift(local, p.x, p.y, plan);
            if (!course) break;
            const { start } = course;
            const near = nearest(list, start.x, start.y);
            if (best && near.d >= best.d) break;
            const run = driveDrift(
              pilot(),
              course,
              DRIFT_TIME.base + DRIFT_TIME.gate * course.gates.length
            );
            if (clean(run) && laneTrouble(ground, start) === 0) {
              best = {
                d: near.d,
                place: near.p,
                course: { drift: course },
                drive: run,
              };
              break;
            }
            // (pas conduisible : ce coin écarté, un peu plus loin)
            ground.taken.push([start.x, start.y, 130]);
          }
          ground.taken.length = refused;
        }
      }
    }
    for (const place of kind === "jump" ? list : []) {
      const p = place.points[0];
      if (best && best.d < 700) break;
      const refused = ground.taken.length;
      for (let tries = 0; tries < 8; tries++) {
        const course = planJump(local, p.x, p.y);
        if (!course || courseFaults(ground, "jump", course).length > 0) break;
        const { start, ramp } = course;
        if ([ramp.a, ramp.b].some(([x, y]) => ground.road(x, y))) {
          ground.taken.push([start.x, start.y, 130]);
          continue;
        }
        const near = nearest(list, start.x, start.y);
        if (best && near.d >= best.d) break;
        withRamps([...keptRamps, strip(course.ramp, RAMP.launch)]);
        const run = driveJump(pilot(), course);
        if (clean(run)) {
          best = {
            d: near.d,
            place: near.p,
            course: { jump: course },
            drive: run,
          };
          break;
        }
        // (pas conduisible : ce coin écarté, un peu plus loin)
        ground.taken.push([start.x, start.y, 130]);
      }
      ground.taken.length = refused;
    }
    if (!best) {
      say("AUCUN parcours");
      continue;
    }
    overrides[region] = { ...overrides[region], ...best.course };
    places[region] = { ...places[region], [kind]: best.place.id };
    takeCourse(ground, best.course);
    say(
      `à ${Math.round(best.d)} px de ${best.place.name}, ${best.course.drift ? `${best.course.drift.gates.length} portes, ` : ""}${told(best.drive)}`
    );
    continue;
  }
  const entry = THEME_TABLE[region]?.find((e) => e.family === kind);
  if (!entry) {
    say("inconnu");
    continue;
  }
  const near = list.find((p) => p.id === entry.near) ?? list[0];
  let theme: ThemeCourse | null = null;
  let run: Drive | null = null;
  const done = (
    found: Omit<ThemeCourse, "id" | "family" | "npc">
  ): ThemeCourse | null => {
    const npc = npcSpot(local, found.start, [
      ...(found.items ?? []),
      ...(found.pads ?? []),
    ]);
    return npc ? { id, family: entry.family, ...found, npc: npc } : null;
  };
  if (kind === "rings" || kind === "precision" || kind === "collect") {
    const refused = ground.taken.length;
    // (des anneaux : six tremplins si un lieu de la zone a la place, sinon cinq…)
    const around = [near, ...list.filter((p) => p !== near)];
    const wanted = (kind === "rings" ? [6, 5, 4] : [0]).flatMap((minCount) =>
      around.map((place) => ({ place, minCount }))
    );
    for (const { place, minCount } of wanted) {
      const p = place.points[0];
      for (let tries = 0; tries < 8 && !run; tries++) {
        const found =
          kind === "rings"
            ? planRings(local, p.x, p.y, { ...RINGS_PLAN, minCount })
            : kind === "precision"
              ? planPads(local, p.x, p.y)
              : planItems(local, p.x, p.y);
        if (!found) break;
        theme = done(found);
        if (theme) {
          if (kind === "rings") {
            withRamps([
              ...keptRamps,
              ...theme.ramps!.map((r) => strip(r, RING_RAMP.launch)),
            ]);
            const slow = driveRings(pilot(), theme, 90, 1.7);
            const fast = driveRings(pilot(), theme, 90);
            run = clean(slow) && clean(fast) ? fast : null;
          } else if (kind === "precision") {
            const d = drivePads(pilot(), theme, 120);
            run = clean(d) ? d : null;
          } else {
            const d = driveItems(
              pilot(),
              ground,
              theme,
              THEME_MEDALS.collect.window
            );
            run = clean(d) && d.time >= 25 && d.time < 55 ? d : null;
          }
        }
        if (!run) ground.taken.push([found.start.x, found.start.y, 150]);
      }
      if (run) break;
    }
    ground.taken.length = refused;
  } else {
    const found = planRun(region, near, local);
    if (found) {
      theme = done({ start: found.route.start, route: found.route });
      run = found.drive;
      if (theme) theme.grip = routeGrip(island, found.route.path);
    }
  }
  if (!theme || !run) {
    say("AUCUN parcours");
    continue;
  }
  const zone = (themes[region] ??= { themes: [] });
  const at = zone.themes.findIndex((t) => t.id === id);
  if (at >= 0) zone.themes[at] = theme;
  else zone.themes.push(theme);
  const faults = themeFaults(ground, theme);
  takeTheme(theme);
  const close = nearest(list, theme.start.x, theme.start.y);
  say(
    `à ${Math.round(close.d)} px de ${close.p.name}${theme.route ? ` → ${theme.route.to}, ${theme.route.length} px` : ""}, ${told(run)}${faults.length > 0 ? ` DÉFAUTS : ${faults.join(" ; ")}` : ""}`
  );
}
