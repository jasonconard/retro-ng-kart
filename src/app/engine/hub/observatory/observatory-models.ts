import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { type Frame, TAU, bar, face, slab } from "../kermesse/kermesse-parts";
import { lowPoly } from "../progression/climb-models";
import { BINOCLE, WATCHERS } from "./observatory-folk";
import {
  EDGE,
  FLAT,
  GEODES,
  LEVEL,
  MID,
  PILLARS,
  PLANETS,
  PLANET_UP,
  type Planet,
  RAMPS,
  RAIL_TALL,
  RAMP_RAILS,
  RIDGE,
  RING_CUTS,
  RING_RAILS,
  RINGS,
  SCOPE,
  SCOPES,
  SUN,
  type TurningRing,
  around,
  groundAt,
  rampRail,
} from "./observatory-layout";

/** Les modèles de l'observatoire, autour de son soleil (x vers l'est, y vers le nord) */

const BRASS = ["#d9a24a", "#c98f3a", "#e6b765"];
const BRASS_DARK = "#8f6227";
const IRON = "#4a4560";
const STONE = ["#6f6386", "#645879", "#7b6e93"];
const ROCK = ["#4d4560", "#443c56", "#574e6b"];
export const TINTS = [
  ["#b07cf0", "#9563dd", "#c79bf8", "#e6ccff"],
  ["#72b4f5", "#5497e0", "#97cbfb", "#d4ecff"],
  ["#ee86cb", "#d768b2", "#f7a9dc", "#ffd9f1"],
] as const;

const here = (x: number, y: number, z: number): Vec => [
  x - MID.x,
  MID.y - y,
  z,
];
const wave = (k: number, by: number) => (((k * by) % 1) + 1) % 1;

/** Un cristal : un fût à six pans qui penche, sa pointe ; chaque pan a son ton, il brille */
function shaft(
  b: LowPolyBuilder,
  foot: Vec,
  [lx, ly]: readonly [number, number],
  long: number,
  r: number,
  tint: number,
  sides = 6
) {
  const n = Math.hypot(lx, ly, 1);
  const at = (t: number, wide: number, k: number): Vec => {
    const a = (k / sides) * TAU + long;
    return [
      foot[0] + (lx / n) * long * t + Math.cos(a) * wide,
      foot[1] + (ly / n) * long * t + Math.sin(a) * wide,
      foot[2] + (1 / n) * long * t,
    ];
  };
  const colors = TINTS[tint];
  const tip = at(1, 0, 0);
  const core = at(0.4, 0, 0);
  for (let k = 0; k < sides; k++) {
    const color = colors[k % 3];
    face(
      b,
      [
        at(0, r * 0.85, k),
        at(0, r * 0.85, k + 1),
        at(0.76, r, k + 1),
        at(0.76, r, k),
      ],
      core,
      color,
      true
    );
    face(
      b,
      [at(0.76, r, k), at(0.76, r, k + 1), tip],
      core,
      colors[(k % 2) + 2],
      true
    );
  }
}

/** Une touffe : un grand cristal, des petits qui s'écartent autour */
function cluster(
  b: LowPolyBuilder,
  foot: Vec,
  tall: number,
  tint: number,
  seed: number,
  small: number,
  sides = 6
) {
  shaft(
    b,
    foot,
    [(wave(seed, 0.618) - 0.5) * 0.3, (wave(seed, 0.381) - 0.5) * 0.3],
    tall,
    tall * 0.1,
    tint,
    sides
  );
  for (let k = 0; k < small; k++) {
    const a = (k / small) * TAU + seed;
    const long = tall * (0.3 + 0.32 * wave(seed + k, 0.7236));
    const off = tall * 0.1;
    shaft(
      b,
      [foot[0] + Math.cos(a) * off, foot[1] + Math.sin(a) * off, foot[2]],
      [Math.cos(a) * 0.55, Math.sin(a) * 0.55],
      long,
      long * 0.13,
      (tint + (k === 1 ? 1 : 0)) % 3,
      sides
    );
  }
}

export function ridgeModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, { x, y, tall, tint }] of RIDGE.entries()) {
      const z = groundAt(x, y) - 3;
      cluster(
        b,
        here(x, y, z),
        tall + 3,
        tint,
        k + 1,
        far ? 1 : 5,
        far ? 4 : 6
      );
      if (!far) {
        b.blob(here(x, y, z), tall * 0.24, tall * 0.1, ROCK[k % 3], 0.3);
      }
    }
  });
}

export function edgeModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, { x, y, tall, tint }] of EDGE.entries()) {
      cluster(b, here(x, y, groundAt(x, y) - 2), tall + 2, tint, k + 40, 3, 5);
    }
  });
}

// ---- Le cadran, le soleil, les anneaux ----

export function dialModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    // Un dallage en rayons, au ras du sol, sous les anneaux
    const cuts = far ? 24 : 48;
    const rows = [16, 62, 122, 198, FLAT - 14];
    for (let j = 1; j < rows.length; j++) {
      for (let k = 0; k < cuts; k++) {
        const up = LEVEL + 0.8;
        const at = (r: number, n: number): Vec => {
          const [x, y] = around(r, (n / cuts) * TAU);
          return here(x, y, up);
        };
        const p = [
          at(rows[j - 1], k),
          at(rows[j - 1], k + 1),
          at(rows[j] - 2.5, k + 1),
          at(rows[j] - 2.5, k),
        ];
        const color = STONE[(k + j) % 3];
        face(b, p, [0, 0, LEVEL - 10], color);
      }
    }
    // Le mât du soleil, son socle
    b.prism(
      [0, 0, LEVEL - 2],
      [0, 0, LEVEL + 10],
      16,
      12,
      far ? 6 : 12,
      STONE[2],
      STONE[0]
    );
    b.prism(
      [0, 0, LEVEL + 8],
      [0, 0, SUN.z],
      SUN.mast,
      SUN.mast * 0.6,
      far ? 5 : 8,
      BRASS[1]
    );
    for (const [x, y, up] of PILLARS) {
      const z = LEVEL + up;
      bar(
        b,
        here(x, y, LEVEL - 2),
        here(x, y, z + 1.5),
        far ? 1.6 : 1.8,
        IRON,
        far ? 3 : 5
      );
      if (!far) {
        // (son galet, contre le bord de l'anneau)
        const a = Math.atan2(y - MID.y, x - MID.x);
        const [ix, iy] = [x - Math.cos(a) * 3.2, y - Math.sin(a) * 3.2];
        b.prism(
          here(ix, iy, z - 5),
          here(ix, iy, z - 2.4),
          2.2,
          2.2,
          6,
          BRASS[2],
          BRASS[0],
          true
        );
      }
    }
  });
}

/** Le soleil : une boule à facettes, ses rayons ; il tourne sur lui-même */
export function sunModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    ball(
      b,
      [0, 0, 0],
      SUN.r,
      ["#ffc23d", "#ffb02e", "#ffd568"],
      far ? 6 : 10,
      true
    );
    const rays = 12;
    for (let k = 0; k < rays; k++) {
      const a = (k / rays) * TAU;
      const long = SUN.r + (k % 2 ? 11 : 19);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const root = (t: number, z: number): Vec => [
        c * (SUN.r - 1) - s * t,
        s * (SUN.r - 1) + c * t,
        z,
      ];
      const tip: Vec = [c * long, s * long, 0];
      const core: Vec = [c * SUN.r, s * SUN.r, 0];
      const four = [root(-4, 0), root(0, 3.4), root(4, 0), root(0, -3.4)];
      for (let n = 0; n < 4; n++) {
        face(b, [four[n], four[(n + 1) % 4], tip], core, BRASS[n % 3], true);
      }
    }
  });
}

function ball(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  r: number,
  colors: readonly string[],
  sides: number,
  bright = false
) {
  const rows = Math.max(3, Math.round(sides * 0.6));
  const at = (j: number, k: number): Vec => {
    const [v, u] = [(j / rows) * Math.PI, (k / sides) * TAU];
    return [
      x + Math.sin(v) * Math.cos(u) * r,
      y + Math.sin(v) * Math.sin(u) * r,
      z + Math.cos(v) * r,
    ];
  };
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < sides; k++) {
      const four = [at(j, k), at(j, k + 1), at(j + 1, k + 1), at(j + 1, k)];
      const p =
        j === 0
          ? [four[0], four[2], four[3]]
          : j === rows - 1
            ? [four[0], four[1], four[2]]
            : four;
      face(b, p, [x, y, z], colors[(j * 2 + k) % colors.length], bright);
    }
  }
}

/** Un anneau, à l'heure zéro ; `turn` : il tourne d'un bloc avec ses planètes */
export function ringModel(k: number, far = false): BufferGeometry {
  const ring = RINGS[k];
  return lowPoly((b) => {
    annulus(b, ring, far);
    for (const [n, one] of PLANETS.entries()) {
      if (one.ring === k) {
        planet(b, ring, one, n, far);
      }
    }
  });
}

function annulus(
  b: LowPolyBuilder,
  { r, half, up }: TurningRing,
  far: boolean
) {
  const cuts = far ? 32 : 72;
  const z = LEVEL + up;
  const at = (away: number, n: number, high: number): Vec => {
    const a = (n / cuts) * TAU;
    return [Math.cos(a) * away, Math.sin(a) * away, high];
  };
  for (let n = 0; n < cuts; n++) {
    const middle = at(r, n + 0.5, z - 1.5);
    const quad = (
      r0: number,
      z0: number,
      r1: number,
      z1: number,
      c: string,
      lit = false
    ) =>
      face(
        b,
        [at(r0, n, z0), at(r0, n + 1, z0), at(r1, n + 1, z1), at(r1, n, z1)],
        middle,
        c,
        lit
      );
    // (des plaques de deux tons : on voit l'anneau tourner)
    quad(
      r - half + 1.6,
      z,
      r + half - 1.6,
      z,
      BRASS[Math.floor(n / 3) % 2 ? 0 : 2]
    );
    quad(r - half, z - 3, r + half, z - 3, BRASS_DARK);
    quad(r - half, z - 3, r - half, z, BRASS[1]);
    quad(r + half, z - 3, r + half, z, BRASS[1]);
    if (!far) {
      const lit = n % 6 === 0;
      quad(r - half, z, r - half + 1.6, z, lit ? "#fff0b8" : BRASS_DARK, lit);
      quad(r + half - 1.6, z, r + half, z, lit ? "#fff0b8" : BRASS_DARK, lit);
    }
  }
}

function planet(
  b: LowPolyBuilder,
  { r, half, up }: TurningRing,
  one: Planet,
  seed: number,
  far: boolean
) {
  const [c, s] = [Math.cos(one.from), Math.sin(one.from)];
  // (le modèle a son y vers le nord : les angles de la carte y tournent à l'envers)
  const at = (away: number, z: number, side = 0): Vec => [
    c * away + s * side,
    -s * away + c * side,
    z,
  ];
  const z = LEVEL + up;
  const mid = z + PLANET_UP + one.r;
  ball(b, at(r, mid), one.r, [one.color, one.dark, one.color], far ? 6 : 10);
  if (!far) {
    // L'arche : deux montants sur les bords, une traverse à son équateur
    for (const side of [-1, 1]) {
      bar(
        b,
        at(r + side * (half - 1), z - 1),
        at(r + side * (half - 1), mid),
        0.9,
        BRASS_DARK,
        4
      );
      bar(
        b,
        at(r + side * (half - 1), mid),
        at(r + side * one.r * 0.9, mid),
        0.9,
        BRASS_DARK,
        4
      );
    }
    for (let k = 0; k < 4; k++) {
      const a = seed + k * 1.7;
      const v = 0.9 + wave(seed + k, 0.618) * 1.2;
      const [px, py, pz] = [
        Math.sin(v) * Math.cos(a),
        Math.sin(v) * Math.sin(a),
        Math.cos(v),
      ];
      const [x, y] = at(r, mid);
      b.blob(
        [x + px * one.r * 0.86, y + py * one.r * 0.86, mid + pz * one.r * 0.86],
        one.r * 0.3,
        one.r * 0.3,
        one.dark,
        0.12
      );
    }
  }
  if (one.belt) {
    const cuts = far ? 10 : 20;
    const [x, y] = at(r, mid);
    const edge = (away: number, k: number): Vec => {
      const a = (k / cuts) * TAU;
      const u = Math.cos(a) * away;
      return [x + u, y + Math.sin(a) * away, mid + u * 0.35];
    };
    for (let k = 0; k < cuts; k++) {
      const p = [
        edge(one.r * 1.3, k),
        edge(one.r * 1.3, k + 1),
        edge(one.r * 1.85, k + 1),
        edge(one.r * 1.85, k),
      ];
      for (const under of [mid - 60, mid + 60]) {
        face(b, p, [x, y, under], k % 2 ? "#f8e3b4" : "#e8c88a");
      }
    }
  }
}

export function rampsModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const { from, to, half } of RAMPS) {
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const long = Math.hypot(dx, dy);
      const [ux, uy] = [dx / long, dy / long];
      const at = (t: number, off: number, z: number): Vec =>
        here(
          from[0] + dx * t - uy * off,
          from[1] + dy * t + ux * off,
          from[2] + (to[2] - from[2]) * t + z
        );
      const cuts = far ? 2 : Math.round(long / 9);
      for (let k = 0; k < cuts; k++) {
        const [t0, t1] = [k / cuts, (k + 1) / cuts];
        const p = [
          at(t0, -half, 0),
          at(t0, half, 0),
          at(t1, half, 0),
          at(t1, -half, 0),
        ];
        const under = p.map(([x, y, z]): Vec => [x, y, z - 2]);
        const core = at((t0 + t1) / 2, 0, -1);
        face(b, p, core, k % 2 ? STONE[2] : "#8b7ea6");
        face(b, under, core, IRON);
        for (const [i, j] of [
          [0, 3],
          [1, 2],
        ]) {
          face(b, [p[i], p[j], under[j], under[i]], core, BRASS[1]);
        }
        if (!far && k % 2 === 0) {
          for (const side of [-1, 1]) {
            slab(
              b,
              (u, v, z) => at((t0 + t1) / 2 + u / long, v, z),
              [-1, 1],
              [side * (half - 1), side * (half - 2.4)],
              [0, 0.5],
              "#a9e4ff"
            );
          }
        }
      }
      // Ses jambes, là où elle est haute
      const legs = Math.max(1, Math.round(long / 60));
      for (let k = 0; k <= legs; k++) {
        const t = 0.08 + (0.84 * k) / legs;
        const [x, y] = [from[0] + dx * t, from[1] + dy * t];
        const z = from[2] + (to[2] - from[2]) * t;
        const ground = groundAt(x, y);
        // (pas de jambe sur un anneau d'en dessous)
        const away = Math.hypot(x - MID.x, y - MID.y);
        const over = RINGS.some(
          (one) =>
            Math.abs(away - one.r) < one.half + 4 && LEVEL + one.up < z - 4
        );
        if (z - ground > 14 && !over) {
          bar(b, here(x, y, ground - 2), at(t, 0, -1), 2, IRON, 5);
        }
      }
    }
  });
}

/** Les rambardes fixes des anneaux : une lisse, un poteau de loin en loin */
export function railsModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const step = far ? 4 : 2;
    for (const [k, runs] of RAMP_RAILS.entries()) {
      for (const [from, to, side] of runs) {
        const at = (n: number, up: number): Vec => {
          const [x, y, z] = rampRail(k, n, side);
          return here(x, y, z + up);
        };
        bar(b, at(from, RAIL_TALL), at(to, RAIL_TALL), 0.75, "#f0dcae", 3);
        for (let n = from; !far && n <= to; n += 2) {
          bar(b, at(n, -2), at(n, RAIL_TALL), 0.6, IRON, 3);
        }
      }
    }
    for (const [k, { r, half, up }] of RINGS.entries()) {
      for (const [from, to, side] of RING_RAILS[k]) {
        const edge = side === 1 ? r + half + 1.4 : r - half - 1.4;
        const at = (n: number, z: number): Vec => {
          const [x, y] = around(edge, (n / RING_CUTS) * TAU);
          return here(x, y, LEVEL + up + z);
        };
        for (let n = from; n < to; n += step) {
          const next = Math.min(to, n + step);
          bar(b, at(n, RAIL_TALL), at(next, RAIL_TALL), 0.75, "#f0dcae", 3);
          if (!far && (n - from) % 6 === 0) {
            bar(b, at(n, -4), at(n, RAIL_TALL), 0.6, IRON, 3);
          }
        }
      }
    }
  });
}

// ---- Les télescopes ----

export function scopeBaseModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y } of SCOPES) {
      const z = groundAt(x, y);
      const { base, pivot } = SCOPE;
      const sides = far ? 6 : 10;
      b.prism(
        here(x, y, z - 6),
        here(x, y, z + 7),
        base,
        base * 0.92,
        sides,
        STONE[1],
        STONE[0]
      );
      b.prism(
        here(x, y, z + 6),
        here(x, y, z + 26),
        base * 0.62,
        base * 0.42,
        sides,
        STONE[2],
        STONE[1]
      );
      b.prism(
        here(x, y, z + 25),
        here(x, y, z + pivot - 18),
        9,
        9,
        sides,
        BRASS[1],
        BRASS[0]
      );
    }
  });
}

/** Le haut d'un télescope : sa fourche, son tube ; il pivote (x : où il regarde) */
export function scopeHeadModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const { long, back, r } = SCOPE;
    const at: Frame = (u, v, z) => [u, -v, z];
    for (const side of [-1, 1]) {
      slab(
        b,
        at,
        [-6, 6],
        [side * (r + 2), side * (r + 6)],
        [-20, 5],
        IRON,
        BRASS[0]
      );
    }
    slab(b, at, [-8, 8], [-r - 6, r + 6], [-22, -17], IRON);
    const rise = 0.62;
    const [c, s] = [Math.cos(rise), Math.sin(rise)];
    const on = (u: number): Vec => [u * c, 0, u * s];
    const sides = far ? 6 : 12;
    b.prism(
      on(-back),
      on(8),
      r * 0.82,
      r * 0.82,
      sides,
      BRASS[1],
      BRASS[0],
      true
    );
    b.prism(
      on(6),
      on(long - 10),
      r,
      r * 1.08,
      sides,
      "#efe6f7",
      BRASS[2],
      true
    );
    b.prism(
      on(long - 12),
      on(long),
      r * 1.3,
      r * 1.3,
      sides,
      BRASS[2],
      BRASS_DARK,
      true
    );
    if (far) {
      return;
    }
    // Sa lentille, ses cerclages, son oculaire
    b.prism(
      on(long - 1),
      on(long + 0.6),
      r * 1.05,
      r * 1.02,
      sides,
      "#8fdcff",
      "#c8f1ff",
      true
    );
    for (const u of [18, 40]) {
      b.prism(
        on(u),
        on(u + 4),
        r * 1.16,
        r * 1.16,
        sides,
        BRASS[0],
        BRASS[0],
        true
      );
    }
    b.prism(on(-back - 12), on(-back + 2), 4, 5.5, 8, IRON, BRASS[1], true);
    b.prism(
      [4, 0, r + 9],
      [30, 0, r + 9 + 26 * (s / c)],
      2.6,
      2.6,
      6,
      IRON,
      BRASS[0],
      true
    );
  });
}

// ---- Le hameau ----

export function geodesModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, { x, y, r, way, tint }] of GEODES.entries()) {
      const z = groundAt(x, y) - 1.5;
      const [c, s] = [Math.cos(way), Math.sin(way)];
      const at: Frame = (u, v, up) =>
        here(x + u * c - v * s, y + u * s + v * c, z + up);
      const sides = far ? 7 : 12;
      const rows = far ? 3 : 5;
      // Une coque de roche en dôme, ouverte devant sur une bande de cristal
      const shell = (j: number, k: number, by = 1): Vec => {
        const v = (j / rows) * (Math.PI / 2);
        const a = (k / sides) * TAU;
        const bump = 1 + 0.07 * Math.sin(k * 2.3 + j * 1.9 + n);
        return at(
          Math.cos(v) * Math.cos(a) * r * bump * by,
          Math.cos(v) * Math.sin(a) * r * bump * by,
          Math.sin(v) * r * 1.15 * bump * by
        );
      };
      for (let j = 0; j < rows; j++) {
        for (let k = 0; k < sides; k++) {
          const crack = (k + n) % 4 === 1 && j > 0;
          face(
            b,
            j === rows - 1
              ? [shell(j, k), shell(j, k + 1), shell(j + 1, k)]
              : [
                  shell(j, k),
                  shell(j, k + 1),
                  shell(j + 1, k + 1),
                  shell(j + 1, k),
                ],
            at(0, 0, 0),
            crack ? TINTS[tint][(j + k) % 3] : ROCK[(j * 2 + k) % 3],
            crack
          );
        }
      }
      if (far) {
        continue;
      }
      // La porte ronde, son auvent, sa lanterne, des cristaux sur le toit
      const front = r * 0.98;
      slab(
        b,
        at,
        [front - 4, front + 1.6],
        [-4.4, 4.4],
        [0, 10.5],
        BRASS_DARK,
        BRASS[1]
      );
      slab(b, at, [front + 1, front + 2], [-3.2, 3.2], [0.6, 9], "#ffd98a");
      slab(b, at, [front, front + 5], [-5.4, 5.4], [10.5, 11.6], BRASS[0]);
      bar(b, at(front + 5, 6, 0), at(front + 5, 6, 9), 0.5, IRON);
      b.blob(at(front + 5, 6, 10), 1.6, 1.8, "#ffe9a8", 0, true);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.9 + n;
        shaft(
          b,
          at(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, r * 1.02),
          [Math.cos(a) * 0.35, Math.sin(a) * 0.35],
          7 + k * 2.4,
          1.7,
          tint,
          5
        );
      }
    }
  });
}

export function watchersModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, turn, size, look } of [BINOCLE, ...WATCHERS]) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], turn);
      const [u, v, w] = here(x, y, groundAt(x, y));
      b.shift(from, u, v);
      b.lift(from, w);
    }
  });
}
