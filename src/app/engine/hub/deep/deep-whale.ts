import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import type { DiveFlow } from "../progression/dive";

/**
 * La petite-fille de la vieille baleine : elle passe sans fin entre la fosse et le
 * carrefour, lente, près de la surface. On ne lui rentre pas dedans : l'eau qu'elle
 * déplace écarte le kart. Pur, rien d'alloué par image.
 */

/** Sa ronde : son milieu, ses rayons (px), sa hauteur, son tour (s) */
export const WHALE = {
  u: 2200,
  v: 2000,
  a: 330,
  b: 400,
  h: -72,
  bob: 7,
  lap: 140,
} as const;
/** L'eau qu'elle écarte (px), et sa force (px par pas) */
const PUSH_REACH = 78;
const PUSH = 1.7;

export interface WhalePlace {
  u: number;
  v: number;
  h: number;
  /** Son tour dans la scène (rad, +x : l'est) */
  turn: number;
}

/** Où elle est à `time` (s) */
export function whaleAt(time: number, out: WhalePlace): WhalePlace {
  const a = (time / WHALE.lap) * Math.PI * 2;
  out.u = WHALE.u + Math.cos(a) * WHALE.a;
  out.v = WHALE.v + Math.sin(a) * WHALE.b;
  out.h = WHALE.h + Math.sin(a * 5) * WHALE.bob;
  // (v vers le sud, y de la scène vers le nord)
  out.turn = Math.atan2(-Math.cos(a) * WHALE.b, -Math.sin(a) * WHALE.a);
  return out;
}

/** L'eau qu'elle pousse devant et autour d'elle, ajoutée au courant */
export function whalePush(
  at: WhalePlace,
  u: number,
  v: number,
  h: number,
  out: DiveFlow
) {
  const du = u - at.u;
  const dv = v - at.v;
  const dh = h - at.h;
  if (Math.abs(du) > 140 || Math.abs(dv) > 140 || Math.abs(dh) > 60) {
    return;
  }
  // (un long corps : l'écart au segment de sa tête à sa queue)
  const x = Math.cos(at.turn);
  const y = -Math.sin(at.turn);
  const along = Math.max(-46, Math.min(46, du * x + dv * y));
  const su = du - x * along;
  const sv = dv - y * along;
  const d = Math.hypot(su, sv, dh) || 1;
  const near = Math.max(0, 1 - d / PUSH_REACH);
  out.x += (su / d) * PUSH * near;
  out.y += (sv / d) * PUSH * near;
  out.h += (dh / d) * PUSH * near;
}

/** Elle, la tête vers +x, 120 px de long */
export function whaleModel(b: DeepBuilder) {
  const back = rgb("#5f7fa0");
  const belly = rgb("#dfe8e6");
  const rows: [x: number, r: number, z: number][] = [
    [62, 5, -3],
    [54, 14, -1],
    [36, 20, 0],
    [12, 21, 0],
    [-14, 16, 1],
    [-36, 9, 3],
    [-54, 3.4, 5],
  ];
  const line = rows.map(([x, , z]): P3 => [x, 0, z]);
  const tone = (k: number, side: number): Rgb =>
    side < 5
      ? shade(belly, side % 2 ? 0.86 : 1)
      : shade(back, 0.86 + ((k + side) % 3) * 0.08);
  b.tube(
    line,
    rows.map(([, r]) => r),
    10,
    tone
  );
  const fin = shade(back, 0.86);
  // (la queue et les nageoires battent avec l'eau)
  b.swaying(
    (x, y) => Math.max(0, Math.abs(y) - 16, -x - 50) * 0.005,
    () => {
      for (const side of [-1, 1]) {
        b.tri([-50, 0, 5], [-62, side * 21, 6], [-68, side * 3, 6], fin);
        b.tri([-50, 0, 5], [-58, side * 8, 7], [-62, side * 21, 6], back);
        b.tri(
          [30, side * 17, -8],
          [18, side * 18, -8],
          [4, side * 44, -14],
          fin
        );
      }
    }
  );
  b.tri([-6, 0, 18], [-22, 0, 12], [-24, 0, 22], fin);
  for (const side of [-1, 1]) {
    b.ball(46, side * 16.4, 2, 1.8, 1.4, 1.8, 6, rgb("#1d2430"), 4);
    b.ball(46.6, side * 17.4, 2.9, 0.7, 0.6, 0.7, 4, rgb("#ffffff"), 2);
  }
  for (const [x, z] of [
    [24, 20.4],
    [4, 20.8],
  ]) {
    b.ball(x, 4, z, 2.2, 2, 0.9, 5, blend(belly, back, 0.3), 2);
  }
}
