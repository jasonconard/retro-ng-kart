import type { DiveFlow } from "../../progression/dive";
import { AQUEDUCT, CANAL_FLOW, CITY_VENTS, VENT_TOP } from "./city-course";

/**
 * L'eau de la Cité engloutie : ses colonnes de bulles, qui montent, et le courant de
 * l'aqueduc, qui file dans son canal. En course comme en balade (deep-ground.ts).
 */

/** Les bulles faiblissent sur leurs derniers px, sous leur haut */
const VENT_FADE = 30;
const FROM = AQUEDUCT.from;
const LONG = Math.hypot(
  AQUEDUCT.to.u - AQUEDUCT.from.u,
  AQUEDUCT.to.v - AQUEDUCT.from.v
);
const WAY = {
  u: (AQUEDUCT.to.u - AQUEDUCT.from.u) / LONG,
  v: (AQUEDUCT.to.v - AQUEDUCT.from.v) / LONG,
} as const;
/** Le courant naît un peu avant le canal, et porte encore un peu après */
const REACH = 34;

/** Où l'on est de l'aqueduc : le long de son axe, et de côté (px) */
export function onAqueduct(
  u: number,
  v: number,
  out: { along: number; side: number }
): { along: number; side: number } {
  const du = u - FROM.u;
  const dv = v - FROM.v;
  out.along = du * WAY.u + dv * WAY.v;
  out.side = du * -WAY.v + dv * WAY.u;
  return out;
}
export const AQUEDUCT_LONG = LONG;
export const AQUEDUCT_WAY = WAY;

/** (réemployé à chaque pas : rien d'alloué) */
const spot = { along: 0, side: 0 };

export function cityFlow(u: number, v: number, h: number, out: DiveFlow) {
  if (u < 1600 || u > 2500 || v < 260 || v > 1150) {
    return;
  }
  for (const vent of CITY_VENTS) {
    const d = Math.hypot(u - vent.u, v - vent.v);
    if (d < vent.r) {
      const wide = Math.min(1, (1 - d / vent.r) * 2.5);
      const high = Math.max(0, Math.min(1, (VENT_TOP - h) / VENT_FADE));
      out.h += vent.lift * wide * high;
    }
  }
  if (h < AQUEDUCT.floor - 6 || h > AQUEDUCT.rim + 34) {
    return;
  }
  onAqueduct(u, v, spot);
  if (
    spot.along > -REACH &&
    spot.along < LONG + REACH &&
    Math.abs(spot.side) < AQUEDUCT.half
  ) {
    const near = Math.min(1, (1 - Math.abs(spot.side) / AQUEDUCT.half) * 3);
    out.x += WAY.u * CANAL_FLOW * near;
    out.y += WAY.v * CANAL_FLOW * near;
  }
}
