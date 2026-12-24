import type { IslandInfo } from "../island";
import type { TunnelTerrain } from "../hub-tunnels";
import { CourseGate, gatePosts, rotationOf } from "./challenge-courses";
import type { PlanGround } from "./course-planner";
import type { RoutePoint } from "./route-courses";
import { KART_TOP, RoutePath } from "./theme-rules";

/**
 * Le placement des ITINÉRAIRES (route-courses.ts) : le plus court chemin d'un lieu à
 * un autre par les vraies routes et sentiers de l'île (`roads` de island.json : un
 * graphe, un sommet par point, les bouts d'une route reliés à celle qu'ils touchent),
 * adouci aux carrefours, puis roulé de bout en bout sur le sol du kart (TunnelTerrain :
 * le relief, les ponts, les tabliers, les tunnels) pour en lire la hauteur et ce qui
 * n'irait pas. Des fonctions pures, pour l'outil (tools/challenges/plan-routes.ts) et
 * pour le contrôle (route-planner.spec.ts : sur les données publiées).
 */

/** Les routes au moins aussi larges (demi-largeur, px) : les allées des villages non */
const MIN_HALF = 9;
/** Le bout d'une route rejoint une autre à moins de ça de son bord (px) */
const JOIN = 14;
/** Le pas du tracé adouci, celui gardé (px) */
const FINE = 8;
export const ROUTE_STEP = 24;
/** Les passes d'adoucissement (la moyenne de chaque point et de ses voisins) */
const SMOOTH = 14;
/** Le tracé essayé de tant en tant (px), le dénivelé permis d'un essai au suivant */
const WALK = 4;
const WALK_STEP = 6;

type Roads = Pick<IslandInfo, "roads" | "roadHalves">;

/** Un point du tracé avant sa hauteur : x, y, la demi-largeur de la route là */
export type RoadPoint = [number, number, number];

interface RoadGraph {
  nodes: RoadPoint[];
  links: [number, number][][];
}

/** Le graphe des routes : un sommet par point, ses voisins et leur distance */
export function roadGraph(info: Roads): RoadGraph {
  const nodes: RoadPoint[] = [];
  const links: [number, number][][] = [];
  const spans: [number, number][] = [];
  const link = (a: number, b: number) => {
    const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
    links[a].push([b, d]);
    links[b].push([a, d]);
  };
  for (const [i, road] of info.roads.entries()) {
    const half = info.roadHalves?.[i] ?? 26;
    if (half < MIN_HALF) {
      continue;
    }
    const first = nodes.length;
    for (const [x, y] of road) {
      nodes.push([x, y, half]);
      links.push([]);
      if (nodes.length - 1 > first) {
        link(nodes.length - 2, nodes.length - 1);
      }
    }
    spans.push([first, nodes.length - 1]);
  }
  // (chaque bout de route : relié au point le plus proche de celles qu'il touche)
  for (const [k, [first, last]] of spans.entries()) {
    for (const end of [first, last]) {
      const [x, y] = nodes[end];
      for (const [j, [from, to]] of spans.entries()) {
        if (j === k) {
          continue;
        }
        let near = -1;
        let best = Infinity;
        for (let n = from; n <= to; n++) {
          const d = Math.hypot(nodes[n][0] - x, nodes[n][1] - y);
          if (d < best) {
            best = d;
            near = n;
          }
        }
        if (near >= 0 && best <= nodes[near][2] + nodes[end][2] + JOIN) {
          link(end, near);
        }
      }
    }
  }
  return { nodes, links };
}

/** Le sommet du graphe le plus proche d'un lieu */
function nearestNode(graph: RoadGraph, x: number, y: number): number {
  let near = -1;
  let best = Infinity;
  for (const [n, [nx, ny]] of graph.nodes.entries()) {
    const d = Math.hypot(nx - x, ny - y);
    if (d < best) {
      best = d;
      near = n;
    }
  }
  return near;
}

/** Le plus court chemin par les routes entre deux points (null : aucun) */
export function roadPath(
  graph: RoadGraph,
  from: readonly [number, number],
  to: readonly [number, number]
): RoadPoint[] | null {
  const start = nearestNode(graph, ...from);
  const goal = nearestNode(graph, ...to);
  const cost = new Float64Array(graph.nodes.length).fill(Infinity);
  const came = new Int32Array(graph.nodes.length).fill(-1);
  const open = new Set([start]);
  cost[start] = 0;
  while (open.size > 0) {
    let at = -1;
    for (const n of open) {
      if (at < 0 || cost[n] < cost[at]) {
        at = n;
      }
    }
    if (at === goal) {
      break;
    }
    open.delete(at);
    for (const [next, d] of graph.links[at]) {
      if (cost[at] + d < cost[next]) {
        cost[next] = cost[at] + d;
        came[next] = at;
        open.add(next);
      }
    }
  }
  if (!Number.isFinite(cost[goal])) {
    return null;
  }
  const path: RoadPoint[] = [];
  for (let n = goal; n >= 0; n = came[n]) {
    path.push(graph.nodes[n]);
  }
  return path.reverse();
}

/** Une ligne brisée reprise à pas égaux (px), la largeur de son segment gardée */
export function resample(
  path: readonly RoadPoint[],
  step: number
): RoadPoint[] {
  const out: RoadPoint[] = [[...path[0]]];
  let left = step;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay, ah] = path[i - 1];
    const [bx, by, bh] = path[i];
    const length = Math.hypot(bx - ax, by - ay);
    let at = left;
    for (; at <= length; at += step) {
      const t = at / length;
      out.push([ax + (bx - ax) * t, ay + (by - ay) * t, Math.min(ah, bh)]);
    }
    left = at - length;
  }
  const last = path.at(-1)!;
  const end = out.at(-1)!;
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > step / 2) {
    out.push([...last]);
  }
  return out;
}

/** Le tracé adouci : les angles des carrefours arrondis, les deux bouts gardés */
export function smoothPath(path: readonly RoadPoint[]): RoadPoint[] {
  let line = resample(path, FINE);
  for (let k = 0; k < SMOOTH; k++) {
    line = line.map((p, i) => {
      const a = line[i - 1];
      const b = line[i + 1];
      return a && b
        ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4, p[2]]
        : p;
    });
  }
  return line;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Le tracé roulé de bout en bout, comme un kart (sa hauteur suivie pas à pas : un
 * tunnel pris par son entrée, un tablier monté par son bout) : la hauteur de la
 * chaussée à chaque point, et ce qui ne va pas (un mur, de l'eau, une marche)
 */
export function walkRoute(
  terrain: TunnelTerrain,
  path: readonly RoadPoint[]
): { points: RoutePoint[]; faults: string[] } {
  const faults: string[] = [];
  const points: RoutePoint[] = [];
  const say = (what: string, x: number, y: number) => {
    faults.push(`${what} (${Math.round(x)}, ${Math.round(y)})`);
  };
  let [x, y] = path[0];
  terrain.place(x, y);
  terrain.attend(Number.NaN);
  let h = terrain.rideAt(x, y);
  terrain.follow(x, y, h, false);
  points.push([round1(x), round1(y), round1(h), path[0][2]]);
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by, half] = path[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / WALK));
    for (let k = 1; k <= steps; k++) {
      x = ax + ((bx - ax) * k) / steps;
      y = ay + ((by - ay) * k) / steps;
      terrain.follow(x, y, h, false);
      const next = terrain.rideAt(x, y);
      if (Math.abs(next - h) > WALK_STEP) {
        say(`marche de ${Math.round(next - h)} px`, x, y);
      }
      h = next;
      terrain.attend(h);
      if (terrain.waterDepth(x, y) > 0 || terrain.isWater(x, y)) {
        say("eau", x, y);
      } else if (terrain.ground(x, y) <= 0.3) {
        say("mur", x, y);
      }
    }
    points.push([round1(x), round1(y), round1(h), half]);
  }
  terrain.place(0, 0);
  terrain.attend(Number.NaN);
  return { points, faults };
}

// ---- Le temps d'une conduite propre ----

/** Les pentes du kart (racer.service.ts CLIMB_DRAG, SLOPE_EFFECT, SLOPE_MAX_FACTOR) */
const CLIMB_DRAG = 0.5;
const DESCENT = { effect: 0.8, max: 1.4 };
/** Le pas de lecture des virages et des pentes (px : celui des contre-la-montre) */
const TIME_STEP = 64;

/**
 * Le temps (s) d'une conduite propre en 100cc, sans turbo : à fond en ligne droite
 * (KART_TOP), ralenti dans les virages (RoutePath), par le sol (`grip` : à chaque point)
 * et dans les montées, un peu plus vite en descente — comme le kart (racer.service.ts)
 */
export function routeTime(
  points: readonly RoutePoint[],
  grip: readonly number[]
): number {
  const every = Math.max(1, Math.round(TIME_STEP / ROUTE_STEP));
  const kept = points
    .map((point, i) => ({ point, grip: grip[i] ?? 1 }))
    .filter((_, i) => i % every === 0 || i === points.length - 1);
  const pace = kept.map(({ point, grip: g }, i) => {
    const next = kept[Math.min(kept.length - 1, i + 1)].point;
    const run = Math.hypot(next[0] - point[0], next[1] - point[1]) || 1;
    const slope = (next[2] - point[2]) / run;
    const angle = Math.atan(slope);
    return (
      g *
      (slope > 0
        ? Math.cos(angle) * (1 - CLIMB_DRAG * Math.sin(angle))
        : Math.min(DESCENT.max, 1 - DESCENT.effect * slope))
    );
  });
  const path = new RoutePath(
    kept.map(({ point }) => [point[0], point[1]] as const),
    pace
  );
  return path.timeOf(path.speeds(KART_TOP));
}

// ---- Les portes, le départ ----

/** Les portes : leur écart (px), leurs demi-largeurs essayées, un poteau au plus à
 * tant de la hauteur de la route (px) */
export const ROUTE_GATES = {
  step: 750,
  halves: [48, 42, 36, 32, 28, 24, 21],
  level: 12,
  shifts: [0, 48, -48, 96, -96, 144, -144, 192, -192, 240, -240],
};

/** Une porte au point `i` du tracé : large, ses poteaux hors de la chaussée, au sec */
export function routeGate(
  ground: PlanGround,
  points: readonly RoutePoint[],
  i: number
): CourseGate | null {
  const at = points[i];
  const a = points[Math.max(0, i - 1)];
  const b = points[Math.min(points.length - 1, i + 1)];
  if (!at) {
    return null;
  }
  for (const half of ROUTE_GATES.halves) {
    const gate: CourseGate = {
      x: at[0],
      y: at[1],
      z: at[2],
      rotation: round1(rotationOf(b[0] - a[0], b[1] - a[1])),
      half,
    };
    if (routeGateStands(ground, gate, at[3])) {
      return gate;
    }
  }
  return null;
}

/** Une porte posée sur le relief, hors des ponts et des tunnels, à côté de la chaussée */
export function routeGateStands(
  ground: PlanGround,
  gate: CourseGate,
  roadHalf: number
): boolean {
  const spots = [...gatePosts(gate), [gate.x, gate.y]];
  return (
    gate.half > roadHalf + 2 &&
    spots.every(
      ([x, y]) =>
        ground.inside(x, y) &&
        !ground.wet(x, y) &&
        !ground.blocked(x, y) &&
        !ground.covered(x, y) &&
        !ground.bridge(x, y) &&
        Math.abs(ground.heightAt(x, y) - gate.z) <= ROUTE_GATES.level
    )
  );
}

/** Les portes d'un tracé, tous les ROUTE_GATES.step px environ, et son arrivée */
export function routeGates(
  ground: PlanGround,
  points: readonly RoutePoint[]
): { gates: CourseGate[]; finish: CourseGate; last: number } | null {
  const near = (at: number, shifts: readonly number[]) => {
    for (const shift of shifts) {
      const i = Math.round((at + shift) / ROUTE_STEP);
      const gate = routeGate(ground, points, i);
      if (gate) {
        return { gate, i };
      }
    }
    return null;
  };
  const length = (points.length - 1) * ROUTE_STEP;
  const back = Array.from({ length: 24 }, (_, k) => -k * ROUTE_STEP);
  const end = near(length - ROUTE_STEP, back);
  if (!end) {
    return null;
  }
  const count = Math.max(1, Math.round(length / ROUTE_GATES.step)) - 1;
  const gates: CourseGate[] = [];
  for (let k = 1; k <= count; k++) {
    const found = near((length * k) / (count + 1), ROUTE_GATES.shifts);
    if (found) {
      gates.push(found.gate);
    }
  }
  return { gates, finish: end.gate, last: end.i };
}
