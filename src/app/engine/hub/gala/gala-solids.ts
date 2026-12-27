import type { Racer } from "../../models/racer";
import { type Bar, type Post, Solids } from "../eastcoast/solids";
import { EAST, EAST_BARS, EAST_POSTS, PARTITION } from "./gala-east-layout";
import { GATE_BARS, OUT_BARS, OUT_POSTS } from "./gala-grounds-layout";
import { ballroomLight, BARS, DOMAIN, inBallroom, POSTS } from "./gala-layout";

/** Tout ce qui arrête le kart au palais : les deux ailes, la cour, le jardin. Pur. */

export const ALL_BARS: readonly Bar[] = [...BARS, ...EAST_BARS, ...OUT_BARS];
export const ALL_POSTS: readonly Post[] = [
  ...POSTS,
  ...EAST_POSTS,
  ...OUT_POSTS,
];
const solids = new Solids(ALL_BARS, ALL_POSTS);
const gates = new Solids(GATE_BARS, []);
/** Le kart, dans le repère du domaine (réutilisé : rien d'alloué à chaque pas) */
const here = { x: 0, y: 0, h: 0 };

/** `racing` : pendant la course, les grilles du jardin sont fermées */
export function galaBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number,
  racing = false
): boolean {
  const [u, v] = [x - DOMAIN.x, y - DOMAIN.y];
  if (u < -40 || u > 1240 || v < -10 || v > 1360) {
    return false;
  }
  here.x = racer.x - DOMAIN.x;
  here.y = racer.y - DOMAIN.y;
  here.h = racer.h;
  return solids.blocks(here, u, v) || (racing && gates.blocks(here, u, v));
}

export type GalaPlace =
  "ballroom" | "banquet" | "mirrors" | "palace" | "garden";
/** Où l'on est au palais (le nom du lieu à l'écran) ; null : dehors */
export function galaPlace(x: number, y: number, h: number): GalaPlace | null {
  const [u, v] = [x - DOMAIN.x, y - DOMAIN.y];
  if (
    u < 0 ||
    u > 1200 ||
    v < 0 ||
    v > 1320 ||
    h < DOMAIN.floor - 20 ||
    h > 220
  ) {
    return null;
  }
  if (v < EAST.v0) {
    return "garden";
  }
  if (inBallroom(x, y, h)) {
    return "ballroom";
  }
  if (u < EAST.u0) {
    return "palace";
  }
  return v < PARTITION.v ? "mirrors" : "banquet";
}

/** La part de la lumière des lustres (0..1), dans une aile ou l'autre */
export const galaLight = (x: number, y: number, h: number): number =>
  Math.max(ballroomLight(x, y, h), ballroomLight(x - EAST.u0, y, h));
