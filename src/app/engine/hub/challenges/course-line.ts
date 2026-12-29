import type { Challenge } from "./challenge-catalog";
import { isFoggy } from "./fog-way";
import type { RoutePoint } from "./route-courses";

/**
 * LA LIGNE PEINTE AU SOL d'un défi (2026-12-29) : où vont ses flèches. Un itinéraire a
 * la sienne (ses routes) ; les autres défis à trajet suivent leur tracé, posé sur le
 * sol tel qu'il est ; un parcours de dérapage, la courbe qui passe par ses portes. Pas de
 * flèches dans la brume : là, on se guide aux lanternes.
 */

/** Une flèche hors d'une route : la demi-largeur du passage qu'on lui suppose (px) */
const OPEN = 17;
const STEP = 24;

const lines = new Map<string, readonly RoutePoint[] | null>();

/** Null : ce défi n'a pas de chemin à montrer */
export function courseLine(challenge: Challenge): readonly RoutePoint[] | null {
  let line = lines.get(challenge.id);
  if (line === undefined) {
    line = lineOf(challenge);
    lines.set(challenge.id, line);
  }
  return line;
}

function lineOf(challenge: Challenge): readonly RoutePoint[] | null {
  const { route, theme, trial, drift, kind } = challenge;
  if (route) {
    return route.points;
  }
  if (kind === "climb" || isFoggy(challenge)) {
    return null;
  }
  const path = (trial ?? theme?.course.route)?.path;
  if (path) {
    return onGround(path);
  }
  if (drift?.path) {
    return onGround(drift.path);
  }
  return drift && !drift.lesson
    ? onGround(
        curveThrough([drift.start, ...drift.gates].map(({ x, y }) => [x, y]))
      )
    : null;
}

/** (une hauteur inconnue : celle du sol, là où la flèche se couche) */
const onGround = (path: readonly (readonly [number, number])[]) =>
  path.map(([x, y]): RoutePoint => [x, y, Number.NaN, OPEN]);

/** Une courbe douce par ces points (Catmull-Rom), un point tous les STEP px */
export function curveThrough(
  through: readonly (readonly [number, number])[]
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < through.length - 1; i++) {
    const p1 = through[i];
    const p2 = through[i + 1];
    const p0 = through[i - 1] ?? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3 = through[i + 2] ?? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const steps = Math.max(
      1,
      Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / STEP)
    );
    for (let n = 0; n < steps; n++) {
      const t = n / steps;
      const at = (c: 0 | 1) =>
        0.5 *
        (2 * p1[c] +
          (p2[c] - p0[c]) * t +
          (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t +
          (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t);
      out.push([at(0), at(1)]);
    }
  }
  const last = through.at(-1)!;
  out.push([last[0], last[1]]);
  return out;
}
