import type { LowPolyBuilder } from "../../world/lowpoly";
import type { IslandStrip } from "../hub-platforms";
import type { CourseTreats } from "./course-treats";
import { drawRamp, v, z } from "./hub-challenge-courses";

/**
 * Le dessin des bosses de terre d'un défi, et du grand tremplin de son raccourci
 * (course-treats.ts). Les mini-tremplins sont dans le maillage de ceux des courses.
 */

type HeightAt = (x: number, y: number) => number;

const EARTH = "#a5794a";
const EARTH_LIGHT = "#bd9160";
const EARTH_DARK = "#7f5a35";
const TRACK = "#8c6540";
/** Ses côtés s'étalent jusque-là au-delà de ce qui porte le kart (px) */
const SKIRT = 9;
/** Un peu au-dessus de la pente du kart : ses roues touchent la terre */
const LIFT = 0.3;

/** Un versant : du sol à la crête, deux traces de roues, ses côtés étalés */
function drawSlope(b: LowPolyBuilder, strip: IslandStrip, h: HeightAt) {
  const { a, b: top, half } = strip;
  const [dx, dy] = [top[0] - a[0], top[1] - a[1]];
  const long = Math.hypot(dx, dy);
  const [rx, ry] = [-dy / long, dx / long];
  const at = (s: number, o: number, lift = LIFT) =>
    v(
      a[0] + dx * s + rx * o,
      a[1] + dy * s + ry * o,
      a[2] + (top[2] - a[2]) * s + lift
    );
  const foot = (s: number, o: number) => {
    const [x, y] = [a[0] + dx * s + rx * o, a[1] + dy * s + ry * o];
    return v(x, y, z(h, x, y, a[2]) - 1.5);
  };
  const steps = 3;
  for (let k = 0; k < steps; k++) {
    const [s0, s1] = [k / steps, (k + 1) / steps];
    const color = k === steps - 1 ? EARTH_LIGHT : EARTH;
    b.tri(at(s0, -half), at(s0, half), at(s1, half), color, true);
    b.tri(at(s0, -half), at(s1, half), at(s1, -half), color, true);
    for (const side of [-1, 1]) {
      const [i, o] = [side * half, side * (half + SKIRT)];
      b.tri(foot(s0, o), foot(s1, o), at(s1, i), EARTH_DARK, true);
      b.tri(foot(s0, o), at(s1, i), at(s0, i), EARTH_DARK, true);
    }
  }
  // (là où tout le monde passe : deux ornières)
  for (const o of [-6, 6]) {
    const up = LIFT + 0.25;
    b.tri(at(0, o - 2, up), at(0, o + 2, up), at(1, o + 2, up), TRACK, true);
    b.tri(at(0, o - 2, up), at(1, o + 2, up), at(1, o - 2, up), TRACK, true);
  }
}

export function drawTreats(
  b: LowPolyBuilder,
  { bumps, vaults }: CourseTreats,
  h: HeightAt
) {
  for (const strip of bumps ?? []) {
    drawSlope(b, strip, h);
  }
  for (const vault of vaults ?? []) {
    drawRamp(b, vault, h);
  }
}
