import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { TAU, bar, face } from "../kermesse/kermesse-parts";
import { RAMP } from "./ramp";
import { lowPoly } from "../progression/climb-models";
import {
  DOOR,
  gearOf,
  PLANE_SIZES,
  type ParkedPlane,
  type PlaneKind,
} from "./airport-layout";

/**
 * Les avions, ronds comme en 1960, chacun dans son repère : le nez vers +y, la droite vers
 * +x, posé sur z = 0. Les hélices sont à part : elles tournent.
 */

const WHITE = ["#fbf7ec", "#f3eddf", "#ffffff"];
const PANE = "#31465e";
const PANES = "#8fd9e8";
const METAL = ["#b9c2c9", "#a7b1b9"];
const TYRE = "#2c2d35";

/** Une plaque à contour convexe, épaisse de `z0` à `z1` ; `put` la couche ou la dresse */
function plate(
  b: LowPolyBuilder,
  outline: readonly (readonly [number, number])[],
  [z0, z1]: readonly [number, number],
  put: (p: number, q: number, z: number) => Vec,
  color: string,
  rim = color
) {
  const n = outline.length;
  const cp = outline.reduce((sum, [p]) => sum + p, 0) / n;
  const cq = outline.reduce((sum, [, q]) => sum + q, 0) / n;
  const core = put(cp, cq, (z0 + z1) / 2);
  for (const z of [z0, z1]) {
    face(
      b,
      outline.map(([p, q]) => put(p, q, z)),
      core,
      color
    );
  }
  for (let k = 0; k < n; k++) {
    const [p, q] = [outline[k], outline[(k + 1) % n]];
    face(
      b,
      [put(...p, z0), put(...q, z0), put(...q, z1), put(...p, z1)],
      core,
      rim
    );
  }
}

/** Le fuselage : ses anneaux (part de la longueur, part du rayon, relevé) */
const HULL: readonly (readonly [number, number, number])[] = [
  [-0.5, 0.1, 0.62],
  [-0.38, 0.44, 0.38],
  [-0.24, 0.82, 0.12],
  [-0.12, 1, 0],
  [0, 1, 0],
  [0.12, 1, 0],
  [0.24, 1, 0],
  [0.34, 0.96, -0.02],
  [0.42, 0.78, -0.08],
  [0.47, 0.5, -0.16],
  [0.5, 0.14, -0.22],
];

function hull(b: LowPolyBuilder, plane: ParkedPlane, sides: number) {
  const { long, r, axis } = PLANE_SIZES[plane.kind];
  const at = (n: number, k: number): Vec => {
    const [y, wide, up] = HULL[n];
    // (k = 0 : le dessus ; on tourne vers la droite)
    const a = (k / sides) * TAU;
    return [
      Math.sin(a) * wide * r,
      y * long,
      axis + up * r + Math.cos(a) * wide * r,
    ];
  };
  for (let n = 0; n + 1 < HULL.length; n++) {
    const middle: Vec = [
      0,
      ((HULL[n][0] + HULL[n + 1][0]) / 2) * long,
      axis + ((HULL[n][2] + HULL[n + 1][2]) / 2) * r,
    ];
    for (let k = 0; k < sides; k++) {
      // (de haut en bas : 0 au sommet, 1 sous le ventre)
      const down = Math.abs(((k + 0.5) / sides) * 2 - 1);
      const low = 1 - down;
      let color = WHITE[(n + k) % 3];
      if (low > 0.62) {
        color = plane.dark;
      } else if (low > 0.46) {
        color = plane.color;
      }
      if (n === 8 && low > 0.12 && low < 0.46) {
        color = PANE;
      }
      if (n < 1) {
        color = plane.color;
      }
      face(
        b,
        [at(n, k), at(n, k + 1), at(n + 1, k + 1), at(n + 1, k)],
        middle,
        color
      );
    }
  }
}

/** Les hublots, une rangée de chaque côté, juste au ras du fuselage */
function windows(b: LowPolyBuilder, kind: PlaneKind) {
  const { long, r, axis } = PLANE_SIZES[kind];
  const size = kind === "tour" ? 2.3 : 1.35;
  const count = kind === "tour" ? 9 : 8;
  for (const s of [-1, 1]) {
    for (let k = 0; k < count; k++) {
      const y = long * (-0.13 + (0.42 * k) / (count - 1));
      const z = axis + r * 0.26;
      const x = s * r * 1.005;
      const pane = Array.from({ length: 6 }, (_, j): Vec => {
        const a = (j / 6) * TAU;
        return [x, y + Math.cos(a) * size, z + Math.sin(a) * size * 1.25];
      });
      face(b, pane, [0, y, z], PANES);
    }
  }
}

function wings(b: LowPolyBuilder, plane: ParkedPlane) {
  const { kind, color } = plane;
  const { long, r, axis, span } = PLANE_SIZES[kind];
  const half = span / 2;
  const jet = kind === "jet";
  // (les hélices : l'aile haute et droite ; les jets : basse, en flèche)
  const z = jet ? axis - r * 0.35 : axis + r * 0.86;
  const chord = long * (jet ? 0.2 : 0.17);
  const sweep = jet ? long * 0.2 : long * 0.02;
  const flat = (p: number, q: number, h: number): Vec => [p, q, h];
  for (const s of [-1, 1]) {
    const tip = (part: number, from: number, to: number) =>
      [
        [s * half * part, long * 0.07 + from * chord - sweep * part],
        [s * half * part, long * 0.07 + to * chord - sweep * part],
      ] as const;
    const [a, c] = tip(0, -0.5, 0.5);
    const [d, e] = tip(0.86, -0.34, 0.36);
    const [f, g] = tip(1, -0.12, 0.2);
    const thick = r * 0.13;
    plate(b, [a, c, e, d], [z - thick, z + thick], flat, WHITE[1], WHITE[0]);
    plate(b, [d, e, g, f], [z - thick * 0.8, z + thick * 0.8], flat, color);
    // L'empennage
    const back = -long * 0.44;
    plate(
      b,
      [
        [0, back - long * 0.03],
        [0, back + long * 0.08],
        [s * half * 0.36, back + long * 0.02],
        [s * half * 0.36, back - long * 0.045],
      ],
      [axis + r * 0.55, axis + r * 0.72],
      flat,
      color
    );
  }
  // La dérive, haute et ronde
  const fin = axis + r * 0.5;
  plate(
    b,
    [
      [-long * 0.32, fin],
      [-long * 0.42, fin + r * 1.7],
      [-long * 0.46, fin + r * 2],
      [-long * 0.52, fin + r * 1.9],
      [-long * 0.5, fin],
    ],
    [-r * 0.1, r * 0.1],
    (y, h, x) => [x, y, h],
    color,
    plane.dark
  );
}

/** Où tournent ses hélices (dans son repère) */
export function propSpots(kind: PlaneKind): Vec[] {
  if (kind === "jet") {
    return [];
  }
  const { long, r, axis, span } = PLANE_SIZES[kind];
  const off = kind === "tour" ? [0.27, 0.56] : [0.34];
  return off.flatMap((part) =>
    [-1, 1].map((s): Vec => [
      s * (span / 2) * part,
      long * 0.21,
      axis + r * 0.7,
    ])
  );
}

function engines(b: LowPolyBuilder, plane: ParkedPlane, sides: number) {
  const { long, r, axis } = PLANE_SIZES[plane.kind];
  const fat = r * 0.34;
  for (const [x, y, z] of propSpots(plane.kind)) {
    b.prism(
      [x, y - long * 0.21, z],
      [x, y - long * 0.06, z],
      fat * 0.35,
      fat,
      sides,
      plane.color,
      plane.color,
      true
    );
    b.prism(
      [x, y - long * 0.06, z],
      [x, y - 1, z],
      fat,
      fat * 0.86,
      sides,
      METAL[0],
      TYRE,
      true
    );
  }
  if (plane.kind === "jet") {
    for (const s of [-1, 1]) {
      const [x, z] = [s * r * 1.55, axis + r * 0.35];
      b.prism(
        [x, -long * 0.36, z],
        [x, -long * 0.18, z],
        fat * 0.8,
        fat * 1.25,
        sides,
        plane.color,
        PANE,
        true
      );
      bar(
        b,
        [s * r * 0.7, -long * 0.26, z],
        [x, -long * 0.26, z],
        fat * 0.5,
        WHITE[1]
      );
    }
  }
}

/** Trois jambes, leurs roues */
function gear(b: LowPolyBuilder, kind: PlaneKind) {
  const { r, axis } = PLANE_SIZES[kind];
  for (const [y, x, wheel] of gearOf(kind)) {
    bar(b, [x, y, wheel], [x * 0.7, y, axis - r * 0.6], r * 0.08, METAL[1]);
    b.prism(
      [x - wheel * 0.45, y, wheel],
      [x + wheel * 0.45, y, wheel],
      wheel,
      wheel,
      8,
      TYRE,
      METAL[0],
      true
    );
  }
}

/** La porte, sur le flanc gauche, son cadre à la couleur de la compagnie */
function door(b: LowPolyBuilder, plane: ParkedPlane) {
  const { long, r, axis } = PLANE_SIZES[plane.kind];
  const [y, core] = [long * DOOR, [0, long * DOOR, axis] as Vec];
  for (const [out, half, z0, z1, color] of [
    [0.99, 0.36, -0.52, 0.62, plane.color],
    [1.02, 0.28, -0.46, 0.54, PANE],
  ] as const) {
    const at = (s: number, z: number): Vec => [
      -out * r,
      y + s * half * r,
      axis + z * r,
    ];
    face(b, [at(-1, z0), at(1, z0), at(1, z1), at(-1, z1)], core, color);
  }
}

/** L'ouverture de la soute, sombre, sous la queue ; ses lampes de part et d'autre */
function hatch(b: LowPolyBuilder) {
  const { long, r, axis } = PLANE_SIZES.tour;
  // (juste sous le ventre, qui remonte vers la queue)
  const under = (y: number) => {
    const u = y / long;
    const k = HULL.findIndex(([at]) => at >= u);
    const [p, q] = [HULL[k - 1], HULL[k]];
    const t = (u - p[0]) / (q[0] - p[0]);
    const mix = (i: 1 | 2) => p[i] + (q[i] - p[i]) * t;
    return axis + (mix(2) - mix(1)) * r - 0.5;
  };
  const rows = [-46, -58, -70, -82, -92];
  for (let k = 0; k + 1 < rows.length; k++) {
    const [y, z] = [rows[k], rows[k + 1]];
    const wide = (at: number) => 9.6 * Math.min(1, (at + 108) / 40);
    for (const [from, to, color, low] of [
      [-1, 1, "#23242e", 0],
      [-1.16, -1, "#ffd98a", 0.25],
      [1, 1.16, "#ffd98a", 0.25],
    ] as const) {
      const [a, c] = [wide(y), wide(z)];
      const [h, g] = [under(y) - low, under(z) - low];
      face(
        b,
        [
          [from * a, y, h],
          [to * a, y, h],
          [to * c, z, g],
          [from * c, z, g],
        ],
        [0, (y + z) / 2, axis + 10],
        color
      );
    }
  }
}

/** La rampe de la soute, sa charnière en 0 : elle part vers l'arrière */
export function rampModel(): BufferGeometry {
  const { long, wide } = RAMP;
  return lowPoly((b) => {
    const flat = (p: number, q: number, h: number): Vec => [p, q, h];
    const slab = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z: readonly [number, number],
      color: string
    ) =>
      plate(
        b,
        [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ],
        z,
        flat,
        color
      );
    slab(-wide, wide, -long, 0, [-1.2, 0], "#c95f25");
    for (let k = 0; k < 6; k++) {
      const y = -5 - k * 7.4;
      slab(-wide + 2.4, wide - 2.4, y - 1.6, y, [0, 0.35], "#e9dcc0");
    }
    for (const s of [-1, 1]) {
      const [x0, x1] = [s * wide, s * (wide - 1.3)];
      slab(Math.min(x0, x1), Math.max(x0, x1), -long, 0, [0, 1.6], "#f0bf3a");
    }
  });
}

export function planeModel(plane: ParkedPlane, far = false): BufferGeometry {
  return lowPoly((b) => {
    hull(b, plane, far ? 8 : 16);
    wings(b, plane);
    engines(b, plane, far ? 5 : 9);
    if (!far) {
      windows(b, plane.kind);
      gear(b, plane.kind);
      door(b, plane);
      if (plane.kind === "tour") {
        hatch(b);
      }
    }
  });
}

/** Une hélice à quatre pales, autour de +y */
export function propModel(kind: PlaneKind): BufferGeometry {
  const r = PLANE_SIZES[kind].r * (kind === "tour" ? 0.86 : 0.98);
  return lowPoly((b) => {
    b.prism(
      [0, 0, 0],
      [0, r * 0.3, 0],
      r * 0.17,
      r * 0.04,
      7,
      "#f0bf3a",
      "#f0bf3a",
      true
    );
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      const put = (p: number, q: number, y: number): Vec => [
        Math.cos(a) * p - Math.sin(a) * q,
        y + q * 0.3,
        Math.sin(a) * p + Math.cos(a) * q,
      ];
      const w = r * 0.1;
      plate(
        b,
        [
          [r * 0.12, -w * 0.6],
          [r * 0.7, -w],
          [r, -w * 0.5],
          [r, w * 0.5],
          [r * 0.7, w],
          [r * 0.12, w * 0.6],
        ],
        [0.1, 0.5],
        put,
        "#4a4e5c",
        "#e8e2d2"
      );
    }
  });
}
