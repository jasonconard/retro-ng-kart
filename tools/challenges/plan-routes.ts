/**
 * Trace les itinéraires de l'île (src/app/engine/hub/challenges/route-courses.ts) :
 * pour chaque paire de lieux de ROUTES, le plus court chemin par les routes et
 * sentiers (route-planner.ts), sa hauteur lue en le roulant, ses portes, son temps de
 * référence. Écrit route-courses.data.ts.
 *
 *   npx esbuild tools/challenges/plan-routes.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-routes.mjs --log-level=warning \
 *     && node /tmp/plan-routes.mjs
 *
 * À relancer quand les routes de l'île changent. Ensuite : npx ng test
 * (route-planner.spec.ts contrôle chaque itinéraire).
 */
import { writeFileSync } from "node:fs";
import { loadGround, routeGrip } from "./tool-ground";
import { CARNET_PLACES } from "../../src/app/engine/hub/carnet/carnet-catalog";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import { rotationOf } from "../../src/app/engine/hub/challenges/challenge-courses";
import { freeAt } from "../../src/app/engine/hub/challenges/course-planner";
import type { RouteData } from "../../src/app/engine/hub/challenges/route-courses";
import {
  ROUTE_STEP,
  resample,
  roadGraph,
  roadPath,
  routeGates,
  routeTime,
  smoothPath,
  walkRoute,
} from "../../src/app/engine/hub/challenges/route-planner";
import { TunnelTerrain } from "../../src/app/engine/hub/hub-tunnels";

const OUT = "src/app/engine/hub/challenges/route-courses.data.ts";

/** Les itinéraires : leur id, le lieu de départ, celui d'arrivée (ids du carnet) */
const ROUTES: readonly [string, string, string][] = [
  ["route-refuge", "bergerie-estives", "refuge-grand-neve"],
  ["route-guinguette", "fermes", "guinguette-lac"],
  ["route-sources", "semaphore-crete", "sources-macaques"],
  ["route-centre-spatial", "gres-belvedere", "station-orbitale"],
  ["route-marais", "relais-mirage", "marais"],
  ["route-toit-neon", "base-tharsis", "toit-neon"],
];

/**
 * Le départ : loin de ceux des autres défis (deux fois START_RADIUS, un peu plus), des
 * entrées des courses et arènes (SITE_CLEAR de challenge.service.ts : plus près, il
 * serait déplacé hors de la route)
 */
const START_APART = 290;
const SITE_APART = 490;
/** Un bout du tracé coupé au plus (px) pour ça */
const TRIM = 700;

const { island, ground } = await loadGround();
const terrain = new TunnelTerrain(island);
const graph = roadGraph(island.info);
const starts = CHALLENGES.filter((c) => c.kind !== "route").flatMap((c) =>
  c.start ? [c.start] : []
);
const place = (id: string) => CARNET_PLACES.find((p) => p.id === id)!;

const out: RouteData[] = [];
for (const [id, fromId, toId] of ROUTES) {
  const from = place(fromId);
  const to = place(toId);
  const road = roadPath(
    graph,
    [from.points[0].x, from.points[0].y],
    [to.points[0].x, to.points[0].y]
  );
  if (!road) {
    console.log(`${id} : AUCUN CHEMIN`);
    continue;
  }
  const line = resample(smoothPath(road), ROUTE_STEP);
  const first = line.findIndex(
    ([x, y]) =>
      freeAt(ground, x, y, 0.6) &&
      starts.every((s) => Math.hypot(s.x - x, s.y - y) >= START_APART) &&
      island.info.sites.every(
        (s) => s.kind === "place" || Math.hypot(s.x - x, s.y - y) >= SITE_APART
      )
  );
  if (first < 0 || first * ROUTE_STEP > TRIM) {
    console.log(`${id} : PAS DE DÉPART (${first * ROUTE_STEP} px)`);
    continue;
  }
  const { points, faults } = walkRoute(terrain, line.slice(first));
  const laid = routeGates(ground, points);
  if (!laid || faults.length > 0) {
    console.log(`${id} : ${laid ? "" : "PAS D'ARRIVÉE "}${faults.join(" ; ")}`);
    continue;
  }
  const kept = points.slice(0, laid.last + 1);
  let length = 0;
  for (let i = 1; i < kept.length; i++) {
    length += Math.hypot(
      kept[i][0] - kept[i - 1][0],
      kept[i][1] - kept[i - 1][1]
    );
  }
  const grip = routeGrip(
    island,
    kept.map(([x, y]) => [x, y] as const)
  );
  const [a, b] = [kept[0], kept[3]];
  const route: RouteData = {
    id,
    region: from.region,
    from: from.name,
    to: to.name,
    start: {
      x: a[0],
      y: a[1],
      rotation: Math.round(rotationOf(b[0] - a[0], b[1] - a[1]) * 10) / 10,
    },
    gates: laid.gates,
    finish: laid.finish,
    length: Math.round(length),
    time: Math.round(routeTime(kept, grip) * 10) / 10,
    points: kept,
  };
  out.push(route);
  const end = to.points[0];
  const z = kept.map((p) => p[2]);
  console.log(
    `${id} : ${from.name} → ${to.name} (${from.region}) ${route.length} px, ${route.time} s, ${route.gates.length} portes (${[...route.gates, route.finish].map((g) => g.half).join(" ")}), départ à ${Math.round(Math.hypot(a[0] - from.points[0].x, a[1] - from.points[0].y))} px du lieu, arrivée à ${Math.round(Math.hypot(route.finish.x - end.x, route.finish.y - end.y))} px, hauteurs ${Math.min(...z)}..${Math.max(...z)}`
  );
}

writeFileSync(
  OUT,
  `// Généré par tools/challenges/plan-routes.ts : ne pas modifier à la main
/* eslint-disable */
import type { RouteData } from "./route-courses";

export const ROUTE_COURSES_DATA: readonly RouteData[] =
${JSON.stringify(out).replace(/},{"id"/g, '},\n{"id"')};
`
);
console.log(`écrit : ${OUT}`);
