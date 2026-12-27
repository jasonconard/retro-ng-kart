import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { YACHT } from "./riviera-layout";

/** L'air du port : le faisceau du phare, le sillage des yachts (transparents, rgba) */

type Corner = readonly [x: number, y: number, z: number, alpha: number];

function sheet(
  quads: readonly (readonly [Corner, Corner, Corner, Corner])[],
  tint: string
): BufferGeometry {
  const { r, g, b } = new Color(tint);
  const spots: number[] = [];
  const colors: number[] = [];
  for (const [p, q, s, t] of quads) {
    for (const [x, y, z, alpha] of [p, q, s, p, s, t]) {
      spots.push(x, y, z);
      colors.push(r, g, b, alpha);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  return geometry;
}

/** Deux faisceaux opposés, chacun à plat et debout, qui s'effacent au loin */
export function beamModel(): BufferGeometry {
  const marks: readonly (readonly [number, number, number])[] = [
    [4, 1.6, 0.4],
    [70, 6, 0.2],
    [180, 13, 0.08],
    [330, 22, 0],
  ];
  const quads: [Corner, Corner, Corner, Corner][] = [];
  for (const s of [-1, 1]) {
    for (let k = 0; k + 1 < marks.length; k++) {
      const [[a, w, p], [b, v, q]] = [marks[k], marks[k + 1]];
      for (const [y, z] of [
        [1, 0],
        [0, 1],
      ]) {
        for (const d of [-1, 1]) {
          // (vif au milieu, transparent aux bords)
          quads.push([
            [s * a, 0, 0, p],
            [s * b, 0, 0, q],
            [s * b, d * y * v, d * z * v * 0.6, 0],
            [s * a, d * y * w, d * z * w * 0.6, 0],
          ]);
        }
      }
    }
  }
  return sheet(quads, "#ffe9b8");
}

/** Le sillage : un V d'écume derrière la poupe, un peu de mousse à l'étrave */
export function wakeModel(): BufferGeometry {
  const { long, beam } = YACHT;
  const [stern, z] = [-long / 2, 0.9];
  const quads: [Corner, Corner, Corner, Corner][] = [];
  for (const s of [-1, 1]) {
    quads.push(
      [
        [stern, s * beam * 0.3, z, 0.5],
        [stern, s * beam * 0.5, z, 0.12],
        [stern - 90, s * beam * 1.7, z, 0],
        [stern - 80, s * beam * 0.9, z, 0],
      ],
      [
        [stern, 0, z, 0.35],
        [stern, s * beam * 0.3, z, 0.5],
        [stern - 55, s * beam * 0.45, z, 0],
        [stern - 60, 0, z, 0],
      ],
      [
        [long * 0.36, s * beam * 0.18, z, 0.55],
        [long * 0.34, s * beam * 0.36, z, 0],
        [-long * 0.2, s * beam * 0.72, z, 0],
        [-long * 0.1, s * beam * 0.44, z, 0.3],
      ]
    );
  }
  return sheet(quads, "#ffffff");
}
