import type { BufferGeometry } from "three";
import { GLOW } from "../hub-light";
import { FURNACE, RUN, type Spot } from "./foundry-layout";

/**
 * La lumière de la fonderie, peinte une fois pour toutes dans ses couleurs : le feu du
 * haut-fourneau et de la coulée, des lampes jaunes, le jour bleuté des fenêtres hautes. Le
 * soleil de l'île n'y entre pas. Ce qui luit garde sa couleur.
 */

type Tone = readonly [number, number, number];
export interface Fire {
  at: readonly [u: number, v: number, z: number];
  reach: number;
  tone: Tone;
}
export const HOT: Tone = [1.5, 0.62, 0.2];
export const LAMP: Tone = [0.92, 0.7, 0.42];
/** Les lampes pendues dans la nef et les bas-côtés */
export const HANGING: readonly (readonly [number, number, number])[] = [
  [44, 0, 58],
  [110, 0, 58],
  [44, -78, 40],
  [96, 78, 40],
  [226, 74, 40],
  [214, -80, 40],
];
export const FIRES: readonly Fire[] = [
  { at: [FURNACE.u - FURNACE.r - 6, 0, 14], reach: 62, tone: HOT },
  ...[-60, -20, 20, 60].map((v): Fire => ({
    at: [RUN.u, v, 5],
    reach: 26,
    tone: HOT,
  })),
  { at: [RUN.u, -86, 9], reach: 26, tone: HOT },
  ...HANGING.map((at): Fire => ({ at, reach: 44, tone: LAMP })),
];
/** Ce qu'il reste dans les coins */
const DIM: Tone = [0.42, 0.38, 0.42];
/** Un modèle sans lieu (une taupe, une machine qui bouge) */
const LOOSE: Tone = [1.02, 0.84, 0.66];

/** Peint la lumière dans un modèle ; `middle` : où est son origine, null : sans lieu */
export function bakeFire(
  geometry: BufferGeometry,
  middle: Spot | null = [0, 0],
  fires: readonly Fire[] = FIRES
) {
  const at = geometry.getAttribute("position");
  const color = geometry.getAttribute("color");
  const p = [0, 1, 2].map(() => [0, 0, 0]);
  for (let k = 0; k < at.count; k += 3) {
    for (let n = 0; n < 3; n++) {
      p[n] = [at.getX(k + n), at.getY(k + n), at.getZ(k + n)];
    }
    const [a, b, c] = p;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let normal = [
      e[1] * g[2] - e[2] * g[1],
      e[2] * g[0] - e[0] * g[2],
      e[0] * g[1] - e[1] * g[0],
    ];
    const long = Math.hypot(...normal) || 1;
    normal = normal.map((x) => x / long);
    for (let n = 0; n < 3; n++) {
      const i = k + n;
      if (color.getX(i) > 1.5) {
        color.setX(i, color.getX(i) - GLOW);
        continue;
      }
      const light = [0, 0, 0];
      if (middle) {
        const even = 1 + 0.16 * normal[2] + 0.12 * normal[0];
        DIM.forEach((x, m) => (light[m] = x * even));
        for (const {
          at: [fu, fv, fz],
          reach,
          tone,
        } of fires) {
          const d = [
            fu - middle[0] - p[n][0],
            middle[1] - fv - p[n][1],
            fz - p[n][2],
          ];
          const away = Math.hypot(...d) || 1;
          const face =
            Math.abs(d[0] * normal[0] + d[1] * normal[1] + d[2] * normal[2]) /
            away;
          const share = (0.3 + 0.7 * face) / (1 + (away / reach) ** 2.4);
          tone.forEach((x, m) => (light[m] += x * share));
        }
      } else {
        const even =
          0.8 + 0.2 * normal[2] + 0.12 * normal[0] - 0.08 * normal[1];
        LOOSE.forEach((x, m) => (light[m] = x * even));
      }
      color.setXYZ(
        i,
        color.getX(i) * Math.min(1.7, light[0]),
        color.getY(i) * Math.min(1.45, light[1]),
        color.getZ(i) * Math.min(1.3, light[2])
      );
    }
  }
  color.needsUpdate = true;
  return geometry;
}
