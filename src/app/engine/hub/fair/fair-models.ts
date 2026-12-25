import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import {
  BOOTHS,
  BOOTH_DEEP,
  Booth,
  CAROUSEL,
  FAIR,
  FLOOR,
  GATES,
  GATE_HALF,
  GATE_TALL,
  POLES,
  RAMP,
  STRIKER,
  TARGET,
  TENT,
  TulipField,
  WHEEL,
  WHEEL_LEG,
  onAlley,
  tentMast,
} from "./fair-layout";
import { FAIR_CROWD } from "./fair-folk";

/**
 * La Foire aux Mille Ampoules, modelée (fair-layout.ts). Repère de chaque pièce : son
 * origine sur la carte, x vers l'est, y vers le nord (la carte va vers le sud : `-y`), z
 * au-dessus du sol de la foire. Ampoules : des facettes qui luisent (`bright`), plus
 * fortes la nuit. `far` : la même silhouette, de loin.
 */

const TAU = Math.PI * 2;
const RED = "#d8453a";
const CREAM = "#f7efdc";
const WOOD = "#8a5f3a";
const WOOD_DARK = "#5f3f26";
const PALE = "#d8c39a";
const STEEL = "#e9e4da";
const STEEL_DARK = "#b9b3a8";
const GOLD = "#e6b13c";
const LEAF = ["#5d9a3f", "#528c38", "#68a648"];
const AWNINGS = [
  "#d8453a",
  "#2f7fc2",
  "#e8a531",
  "#3f9a5b",
  "#8a56b8",
  "#e0699a",
];
const CABINS = [
  "#d8453a",
  "#e8a531",
  "#2f7fc2",
  "#3f9a5b",
  "#8a56b8",
  "#ef7d3c",
];
/** Ampoules : blanc chaud d'abord, puis les couleurs */
const BULBS = ["#ffe2a0", "#ffb84a", "#ff7a6a", "#8fd6ff", "#b6f08a"];
/** Les tulipes : la fleur, son ombre au ras du rang */
const TULIPS: readonly (readonly [string, string])[] = [
  ["#e23a3f", "#b52e35"],
  ["#ffd23f", "#dcae2c"],
  ["#f47bb0", "#cf5c90"],
  ["#fbf5ea", "#d9d2bd"],
  ["#8d55c9", "#6d3fa3"],
  ["#ff8f3c", "#d9702a"],
];

/** Une ampoule : trois facettes qui se croisent, vues de partout */
function bulb(b: LowPolyBuilder, [x, y, z]: Vec, size: number, color: string) {
  b.tri(
    [x - size, y, z],
    [x + size, y, z],
    [x, y, z + 1.7 * size],
    color,
    true,
    true
  );
  b.tri(
    [x, y - size, z],
    [x, y + size, z],
    [x, y, z + 1.7 * size],
    color,
    true,
    true
  );
  b.tri(
    [x - size, y - size, z],
    [x + size, y - size, z],
    [x, y + size, z],
    color,
    true,
    true
  );
}

/** Une barre entre deux points */
const bar = (
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  r: number,
  color: string,
  sides = 4
) => b.prism(p, q, r, r, sides, color);

/** Un cadre tourné : (u le long, v en travers, z) vers la carte */
const frame =
  (x: number, y: number, way: number, z0 = 0) =>
  (u: number, v: number, z: number): Vec => {
    const [c, s] = [Math.cos(way), Math.sin(way)];
    return [x + u * c - v * s, -(y + u * s + v * c), z0 + z];
  };
type Frame = ReturnType<typeof frame>;

/** Un pavé dans un cadre, sans dessous */
function slab(
  b: LowPolyBuilder,
  at: Frame,
  [u0, u1]: readonly [number, number],
  [v0, v1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
  color: string,
  top = color
) {
  const c = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ] as const;
  for (let k = 0; k < 4; k++) {
    const [p, q] = [c[k], c[(k + 1) % 4]];
    quad(b, [at(...p, z0), at(...q, z0), at(...q, z1), at(...p, z1)], color);
  }
  quad(
    b,
    [at(u0, v0, z1), at(u1, v0, z1), at(u1, v1, z1), at(u0, v1, z1)],
    top
  );
}

// ---- La grande roue ----

/** Les halos de la roue, dans son plan : autour des jantes, puis en étoile */
export const WHEEL_HALOS: readonly {
  x: number;
  z: number;
  size: number;
  color: string;
}[] = [
  ...Array.from({ length: 48 }, (_, k) => {
    const a = ((k + 0.5) / 48) * TAU;
    return { a, d: WHEEL.r + 0.6, size: 26, color: pick(BULBS, k) };
  }),
  ...Array.from({ length: WHEEL.cabins * 4 }, (_, k) => {
    const a = (Math.floor(k / 4) / WHEEL.cabins) * TAU;
    return {
      a,
      d: ((WHEEL.r - 14) * ((k % 4) + 1)) / 4.4,
      size: 17,
      color: BULBS[k % 2],
    };
  }),
].map(({ a, d, size, color }) => ({
  x: Math.sin(a) * d,
  z: -Math.cos(a) * d,
  size,
  color,
}));

/** Ce qui tourne : deux jantes, leurs rayons, leurs ampoules. Origine : le moyeu */
export function wheelModel(far = false): BufferGeometry {
  const { r, cabins, deep } = WHEEL;
  const side = deep + 4;
  return lowPoly((b) => {
    const at = (a: number, radius: number, y: number): Vec => [
      Math.sin(a) * radius,
      y,
      -Math.cos(a) * radius,
    ];
    const arcs = far ? 24 : 48;
    for (const y of [-side, side]) {
      for (let k = 0; k < arcs; k++) {
        const [p, q] = [(k / arcs) * TAU, ((k + 1) / arcs) * TAU];
        bar(b, at(p, r, y), at(q, r, y), far ? 1.7 : 1.1, STEEL, far ? 3 : 4);
        if (!far) {
          bar(b, at(p, r - 13, y), at(q, r - 13, y), 0.7, STEEL_DARK, 3);
          // (le treillis entre les deux cercles)
          bar(
            b,
            at(p, r - 13, y),
            at(k % 2 ? p : q, r, y),
            0.45,
            STEEL_DARK,
            3
          );
        }
      }
      for (let k = 0; k < cabins; k++) {
        const a = (k / cabins) * TAU;
        bar(b, at(a, 6, y * 0.8), at(a, r, y), far ? 1.3 : 0.8, STEEL, 3);
      }
      const lamps = far ? 48 : 96;
      for (let k = 0; k < lamps; k++) {
        const a = ((k + 0.5) / lamps) * TAU;
        bulb(
          b,
          at(a, r + 0.6, y + Math.sign(y) * 1.6),
          far ? 2.6 : 1.3,
          pick(BULBS, k)
        );
      }
      // (une étoile d'ampoules sur les rayons)
      const steps = far ? 5 : 13;
      for (let k = 0; k < cabins; k++) {
        for (let n = 1; n <= steps; n++) {
          bulb(
            b,
            at(
              ((k + 0.04) / cabins) * TAU,
              8 + ((r - 26) * n) / steps,
              y + Math.sign(y) * 1.4
            ),
            far ? 2.2 : 1,
            pick(BULBS, k % 2 ? 0 : 1 + (n % 3))
          );
        }
      }
    }
    for (let k = 0; k < cabins; k++) {
      const a = (k / cabins) * TAU;
      bar(b, at(a, r, -side), at(a, r, side), 0.7, GOLD);
      if (far) {
        // (de loin : les nacelles avec la roue)
        const [x, , z] = at(a, r, 0);
        b.box([x, 0, z - WHEEL.hang], 26, 22, 7, 0, pick(CABINS, k));
      } else {
        bar(b, at(a, r - 13, -side), at(a, r - 13, side), 0.5, STEEL_DARK, 3);
      }
    }
    b.prism([0, -side - 3, 0], [0, side + 3, 0], 8, 8, far ? 8 : 12, RED);
    for (const y of [-side - 3.2, side + 3.2]) {
      b.prism([0, y - 0.4, 0], [0, y + 0.4, 0], 5, 5, 8, GOLD);
    }
  });
}

/** Ses pieds, son quai de bois. Origine : son milieu, au sol */
export function wheelStand(far = false): BufferGeometry {
  const { low, hang, r, half } = WHEEL;
  const hub = low + hang + r;
  return lowPoly((b) => {
    for (const v of [-1, 1]) {
      const top = v * (WHEEL.deep + 8);
      for (const u of [-1, 1]) {
        const foot: Vec = [u * WHEEL_LEG.u, v * WHEEL_LEG.v, -3];
        b.prism(foot, [u * 3, top, hub], 3.2, 2, far ? 4 : 6, STEEL);
        if (!far) {
          b.box([foot[0], foot[1], -2], 11, 9, 4, 0, "#a9a294");
        }
      }
      for (const t of far ? [0.45] : [0.24, 0.45, 0.68]) {
        const y = v * WHEEL_LEG.v * (1 - t) + top * t;
        const x = WHEEL_LEG.u * (1 - t) + 3 * t;
        bar(b, [-x, y, hub * t], [x, y, hub * t], 1.1, STEEL_DARK);
      }
      bar(b, [0, top - v * 6, hub], [0, top + v * 2, hub], 3, STEEL_DARK, 8);
      // (des ampoules le long des pieds)
      const count = far ? 7 : 18;
      for (const u of [-1, 1]) {
        for (let n = 1; n < count; n++) {
          const t = n / count;
          bulb(
            b,
            [
              u * (WHEEL_LEG.u * (1 - t) + 3 * t),
              v * WHEEL_LEG.v * (1 - t) + top * t + v * 3,
              hub * t,
            ],
            far ? 1.8 : 0.9,
            BULBS[0]
          );
        }
      }
    }
    // (les quais, au nord et au sud des nacelles ; au milieu, elles passent)
    if (!far) {
      const long = half + 34;
      for (const v of [-1, 1]) {
        for (let k = 0; k < 12; k++) {
          const u0 = -long + (2 * long * k) / 12;
          const u1 = u0 + (2 * long) / 12 - 0.5;
          const [y0, y1] = [v * (WHEEL.deep + 1.4), v * (WHEEL.deep + 15)];
          quad(
            b,
            [
              [u0, y0, 0.45],
              [u1, y0, 0.45],
              [u1, y1, 0.45],
              [u0, y1, 0.45],
            ],
            k % 3 ? PALE : "#c9b183"
          );
        }
      }
    }
  });
}

/** Une nacelle : un panier ouvert. Origine : le milieu de son plancher */
export function cabinModel(k: number): BufferGeometry {
  const { half, deep, hang } = WHEEL;
  const color = pick(CABINS, k);
  return lowPoly((b) => {
    const [w, d] = [half + 0.8, deep + 0.6];
    slab(b, frame(0, 0, 0), [-w, w], [-d, d], [-2.2, 0], color, PALE);
    b.prism([0, 0, -5], [0, 0, -2.2], 2, 9, 6, color);
    for (const s of [-1, 1]) {
      slab(
        b,
        frame(0, 0, 0),
        [s * w - 0.7, s * w + 0.7],
        [-d, d],
        [0, 4.4],
        color,
        CREAM
      );
      for (const y of [-d, d]) {
        // (les suspentes : de ses coins à la jante)
        bar(b, [s * w, y, 0], [0, Math.sign(y) * (d + 2.6), hang], 0.55, STEEL);
        b.prism([s * w, y, 0], [s * w, y, 5.6], 0.9, 0.9, 5, GOLD);
        bulb(b, [s * w, y, 5.8], 1, BULBS[0]);
      }
      for (let n = -1; n <= 1; n++) {
        bulb(b, [s * (w + 0.9), n * 7, 2], 0.8, pick(BULBS, n + 5));
      }
    }
  });
}

/** Ses deux barres, qui se baissent en bas et tout en haut */
export function barsModel(): BufferGeometry {
  const { half, deep } = WHEEL;
  return lowPoly((b) => {
    for (const y of [-deep - 0.6, deep + 0.6]) {
      for (const z of [1.7, 3.7]) {
        for (let k = 0; k < 6; k++) {
          const u = -half + (2 * half * k) / 6;
          bar(b, [u, y, z], [u + half / 3, y, z], 0.5, k % 2 ? CREAM : RED);
        }
      }
    }
  });
}

// ---- Le manège ----

/** Une bête de manège, son museau vers +x : un corps, un cou, des pattes, une selle */
function mount(b: LowPolyBuilder, at: Frame, kind: number, z: number) {
  const coat = pick(["#f3ead8", "#c98a56", "#8fb7d8", "#e8a7b8"], kind);
  const dark = pick(["#cbb994", "#8f5b34", "#5f87a8", "#b9728a"], kind);
  const long = kind % 2 ? 4.4 : 5;
  b.prism(at(-long, 0, z + 5), at(long * 0.8, 0, z + 5.6), 2.1, 1.9, 6, coat);
  b.prism(
    at(long * 0.6, 0, z + 6),
    at(long * 1.15, 0, z + 10),
    1.5,
    1,
    5,
    coat
  );
  b.prism(
    at(long, 0, z + 10.2),
    at(long * 1.75, 0, z + 8.8),
    1.3,
    0.8,
    5,
    coat
  );
  for (const [u, v] of [
    [-3.4, 1],
    [-3.4, -1],
    [3, 1],
    [3, -1],
  ]) {
    bar(
      b,
      at(u, v, z + 4),
      at(u + (u > 0 ? 1.6 : -1.4), v, z + 0.6),
      0.55,
      dark,
      3
    );
  }
  // (des oreilles longues, ou une crinière)
  for (const v of [-0.7, 0.7]) {
    b.tri(
      at(long * 1.1, v, z + 10.4),
      at(long * 1.25, v, z + 10.4),
      at(long * 0.95, v * 1.6, z + (kind % 2 ? 14.5 : 12)),
      dark,
      true
    );
  }
  slab(
    b,
    at,
    [-1.8, 1.6],
    [-2.2, 2.2],
    [z + 6.6, z + 7.7],
    pick(AWNINGS, kind + 1)
  );
  bar(b, at(0, 0, z + 2), at(0, 0, 30), 0.35, GOLD, 4);
}

/** Tout ce qui tourne avec le manège. Origine : son milieu, au sol */
export function carouselModel(far = false): BufferGeometry {
  const { r, ring } = CAROUSEL;
  const top = CAROUSEL.top - FLOOR;
  const [eave, high] = [30, 47];
  return lowPoly((b) => {
    const sides = far ? 12 : 24;
    const at = (k: number, radius: number, z: number): Vec => {
      const a = (k / sides) * TAU;
      return [Math.cos(a) * radius, Math.sin(a) * radius, z];
    };
    for (let k = 0; k < sides; k++) {
      const next = k + 1;
      quad(
        b,
        [at(k, r, -2), at(next, r, -2), at(next, r, top), at(k, r, top)],
        k % 2 ? GOLD : RED
      );
      if (!far) {
        // (des lames alternées : on voit qu'il tourne)
        quad(
          b,
          [
            at(k, ring, top),
            at(next, ring, top),
            at(next, r, top),
            at(k, r, top),
          ],
          k % 2 ? "#c9a06a" : "#b98d57"
        );
        quad(
          b,
          [
            at(k, ring, top + 1.4),
            at(next, ring, top + 1.4),
            at(next, ring, top),
            at(k, ring, top),
          ],
          CREAM
        );
        b.tri(
          [0, 0, top + 1.4],
          at(k, ring, top + 1.4),
          at(next, ring, top + 1.4),
          k % 2 ? "#7d3f4a" : "#6d3440"
        );
      }
      // Le toit rayé, son bord festonné
      const cloth = Math.floor((k * 12) / sides) % 2 ? CREAM : RED;
      b.tri([0, 0, high], at(k, 40, eave), at(next, 40, eave), cloth, true);
      quad(
        b,
        [
          at(k, 40, eave),
          at(next, 40, eave),
          at(next, 40.6, eave - 4),
          at(k, 40.6, eave - 4),
        ],
        cloth
      );
      if (!far || k % 2) {
        bulb(b, at(k, 41.4, eave - 4), far ? 1.6 : 0.9, pick(BULBS, k));
      }
    }
    // Le fût du milieu, ses miroirs
    b.prism([0, 0, 0], [0, 0, eave + 4], 8.5, 8.5, 10, "#f0dcae");
    if (!far) {
      for (let k = 0; k < 10; k++) {
        const a = ((k + 0.5) / 10) * TAU;
        const p = frame(Math.cos(a) * 8.4, -Math.sin(a) * 8.4, -a);
        quad(
          b,
          [p(0, -1.7, 8), p(0, 1.7, 8), p(0, 1.7, 20), p(0, -1.7, 20)],
          k % 2 ? "#a8dbe8" : GOLD
        );
        bulb(b, p(0.6, 0, 22), 1, BULBS[0]);
      }
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * TAU + 0.1;
        const radius = k % 3 === 1 ? 16 : 20.5;
        // (elles courent dans le sens du manège)
        const p = frame(
          Math.cos(a) * radius,
          -Math.sin(a) * radius,
          -a - Math.PI / 2
        );
        mount(b, p, k, top + 1.6 + 2.2 * (k % 3));
      }
      for (let k = 0; k < 8; k++) {
        bar(b, [0, 0, eave + 2], at((k * sides) / 8, 40, eave), 0.5, WOOD);
      }
    }
    b.prism([0, 0, high - 1], [0, 0, high + 9], 0.7, 0.3, 5, GOLD);
    b.tri([0, 0, high + 9], [0, 0, high + 4.6], [8, 0, high + 6.6], RED, true);
  });
}

/** La marche ronde du manège, au sol */
export function carouselBase(): BufferGeometry {
  return lowPoly((b) => {
    for (let k = 0; k < 24; k++) {
      const [p, q] = [(k / 24) * TAU, ((k + 1) / 24) * TAU];
      const at = (a: number, r: number, z: number): Vec => [
        Math.cos(a) * r,
        Math.sin(a) * r,
        z,
      ];
      const r = CAROUSEL.r;
      quad(
        b,
        [
          at(p, r + 0.4, 1.1),
          at(q, r + 0.4, 1.1),
          at(q, r + 5, -0.6),
          at(p, r + 5, -0.6),
        ],
        k % 2 ? PALE : "#c9b183"
      );
    }
  });
}

// ---- Le chapiteau ----

/** Origine : son milieu, au sol */
export function tentModel(far = false): BufferGeometry {
  const { r, eave, high, masts, x, y } = TENT;
  return lowPoly((b) => {
    const sides = masts * 2;
    const at = (k: number, radius: number, z: number): Vec => {
      const a = (k / sides) * TAU;
      return [Math.cos(a) * radius, Math.sin(a) * radius, z];
    };
    // (la toile se creuse : trois pentes ; la bordure remonte entre deux mâts)
    const rows: [number, number][] = [
      [r + 2, eave],
      [r * 0.62, eave + 13],
      [r * 0.3, eave + 29],
      [5, high],
    ];
    const sag = (k: number) => (k % 2 ? 1.8 : 0);
    for (let k = 0; k < sides; k++) {
      const cloth = k % 2 ? CREAM : RED;
      for (let j = 0; j + 1 < rows.length; j++) {
        const [[r0, z0], [r1, z1]] = [rows[j], rows[j + 1]];
        const dip = (n: number) => (j === 0 ? sag(n) : 0);
        quad(
          b,
          [
            at(k, r0, z0 + dip(k)),
            at(k + 1, r0, z0 + dip(k + 1)),
            at(k + 1, r1, z1),
            at(k, r1, z1),
          ],
          cloth
        );
      }
      const [p, q] = [
        at(k, r + 2, eave + sag(k)),
        at(k + 1, r + 2, eave + sag(k + 1)),
      ];
      const tip = at(k + 0.5, r + 2.6, eave - 5);
      b.tri(p, q, tip, k % 2 ? RED : GOLD, true);
      bulb(b, tip, far ? 1.7 : 1, pick(BULBS, k));
      if (!far) {
        // (des ampoules en étoile sous la toile, et sur ses arêtes)
        for (const t of [0.2, 0.45, 0.7]) {
          bulb(
            b,
            at(k, (r + 2) * (1 - t) + 4 * t, eave + 1 + 17 * t + 24 * t * t),
            0.8,
            BULBS[0]
          );
        }
      }
    }
    // Le lanterneau et son drapeau
    b.prism([0, 0, high - 1], [0, 0, high + 5], 5.4, 4.6, 8, GOLD);
    b.prism([0, 0, high + 5], [0, 0, high + 10], 6, 0.3, 8, RED);
    bar(b, [0, 0, high + 9], [0, 0, high + 22], 0.6, WOOD_DARK);
    b.tri(
      [0, 0, high + 22],
      [0, 0, high + 14.5],
      [14, 0, high + 18],
      RED,
      true
    );
    for (let k = 0; k < masts; k++) {
      const mast = tentMast(k);
      const [mx, my] = [mast.x - x, -(mast.y - y)];
      b.prism([mx, my, -2], [mx, my, eave + 3], 1.6, 1.3, far ? 3 : 6, WOOD);
      if (!far) {
        // (le rideau noué au mât ; le hauban et son piquet)
        const a = Math.atan2(my, mx);
        for (const s of [-1, 1]) {
          const cloth = (z: number, off: number): Vec => [
            mx - Math.sin(a) * off * s,
            my + Math.cos(a) * off * s,
            z,
          ];
          quad(
            b,
            [cloth(eave, 0), cloth(eave, 7), cloth(10, 1.7), cloth(10, 0)],
            s > 0 ? RED : CREAM
          );
          quad(
            b,
            [cloth(10, 0), cloth(10, 1.7), cloth(1, 3.4), cloth(1, 0)],
            s > 0 ? RED : CREAM
          );
        }
        bulb(
          b,
          [mx - Math.cos(a) * 2, my - Math.sin(a) * 2, 13],
          1.1,
          BULBS[1]
        );
      }
    }
    if (far) {
      return;
    }
    // Le grand mât est une étoile suspendue (la piste reste libre) ; la piste de sable
    for (let k = 0; k < 28; k++) {
      const [p, q] = [(k / 28) * TAU, ((k + 1) / 28) * TAU];
      const spot = (a: number, radius: number, z: number): Vec => [
        Math.cos(a) * radius,
        Math.sin(a) * radius,
        z,
      ];
      b.tri(
        [0, 0, 0.5],
        spot(p, 38, 0.5),
        spot(q, 38, 0.5),
        k % 2 ? "#e6cd96" : "#dfc489"
      );
      quad(
        b,
        [
          spot(p, 38, 0.55),
          spot(q, 38, 0.55),
          spot(q, 42, 0.4),
          spot(p, 42, 0.4),
        ],
        k % 4 < 2 ? RED : CREAM
      );
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      bar(
        b,
        [0, 0, 51],
        [Math.cos(a) * 11, Math.sin(a) * 11, 45],
        0.5,
        GOLD,
        3
      );
      bulb(b, [Math.cos(a) * 11, Math.sin(a) * 11, 43], 1.8, pick(BULBS, k));
    }
    // Les gradins du fond, à l'ombre de la toile, hors de la piste
    // (dessinés avec la foule : fair-folk.ts)
  }, 11);
}

/** Une quille. Origine : son pied */
export function pinModel(): BufferGeometry {
  return lowPoly((b) => {
    // (fermée dessous : elle se renverse)
    b.prism([0, 0, 0], [0, 0, 3], 1.3, 2, 8, CREAM, CREAM, true);
    b.prism([0, 0, 3], [0, 0, 6], 2, 1, 8, CREAM);
    b.prism([0, 0, 6], [0, 0, 6.9], 1.05, 1.05, 8, RED);
    b.prism([0, 0, 6.9], [0, 0, 8.4], 1, 1.35, 8, CREAM);
    b.prism([0, 0, 8.4], [0, 0, 9.4], 1.35, 0.4, 8, CREAM);
  });
}

// ---- L'allée ----

function boothModel(b: LowPolyBuilder, one: Booth, far: boolean) {
  const { wide, kind, side } = one;
  // (v > 0 : vers l'allée)
  const at0 = frame(one.x - FAIR.x, one.y - FAIR.y, one.way);
  const at: Frame = (u, v, z) => at0(u, -side * v, z);
  const cloth = pick(AWNINGS, kind);
  const d = BOOTH_DEEP;
  slab(
    b,
    at,
    [-wide, wide],
    [-d, -d + 1.4],
    [-2, 15],
    pick(["#b98a55", "#a87a48"], kind)
  );
  for (const s of [-1, 1]) {
    slab(
      b,
      at,
      [s * wide - 0.7, s * wide + 0.7],
      [-d, d],
      [-2, s > 0 ? 7 : 8],
      WOOD
    );
    bar(b, at(s * wide, d, 0), at(s * wide, d, 13), 0.7, CREAM);
  }
  slab(b, at, [-wide, wide], [d - 3.4, d - 0.4], [-2, 5.4], cloth, PALE);
  // L'auvent rayé, plus haut derrière, son feston
  const strips = far ? 2 : Math.max(5, Math.round(wide / 2) | 1);
  for (let k = 0; k < strips; k++) {
    const [p, q] = [k, k + 1].map(
      (n) => -wide - 1.5 + ((2 * wide + 3) * n) / strips
    );
    const color = k % 2 ? CREAM : cloth;
    quad(
      b,
      [
        at(p, -d - 1, 18),
        at(q, -d - 1, 18),
        at(q, d + 3, 12.6),
        at(p, d + 3, 12.6),
      ],
      color
    );
    b.tri(
      at(p, d + 3, 12.6),
      at(q, d + 3, 12.6),
      at((p + q) / 2, d + 3.2, 10.2),
      color,
      true
    );
    bulb(
      b,
      at((p + q) / 2, d + 3.4, 9.6),
      far ? 1.4 : 0.7,
      pick(BULBS, k + kind)
    );
  }
  if (far) {
    return;
  }
  // Ce qu'on y vend, sur le comptoir et au mur
  const goods = Math.round(wide / 2.2);
  for (let k = 0; k < goods; k++) {
    const u = -wide + 2.6 + ((2 * wide - 5.2) * k) / Math.max(1, goods - 1);
    const color = pick(AWNINGS, k * 2 + kind + 1);
    switch (kind) {
      case 0: {
        // (des barbes à papa)
        bar(b, at(u, d - 1.8, 5.4), at(u, d - 1.8, 7.4), 0.2, PALE, 3);
        b.blob(
          at(u, d - 1.8, 8.4),
          1.2,
          1.3,
          k % 2 ? "#f6b3d1" : "#bfe2f5",
          0.2
        );
        break;
      }
      case 1: {
        // (des boîtes à renverser)
        for (const [du, z] of [
          [-0.9, 5.4],
          [0.9, 5.4],
          [0, 7.2],
        ]) {
          b.prism(
            at(u + du, d - 1.9, z),
            at(u + du, d - 1.9, z + 1.7),
            0.75,
            0.75,
            6,
            color
          );
        }
        break;
      }
      case 2: {
        // (des peluches pendues : une tête, deux oreilles)
        b.blob(at(u, -d + 3, 9.5), 1.5, 1.7, color, 0.15);
        for (const s of [-1, 1]) {
          b.blob(at(u + s * 1.1, -d + 3, 11.4), 0.6, 0.7, color, 0.1);
        }
        break;
      }
      case 3: {
        // (des cibles)
        for (const [size, tint, v] of [
          [1.9, CREAM, 1.7],
          [1.2, RED, 1.9],
          [0.5, GOLD, 2.1],
        ] as const) {
          b.prism(
            at(u, -d + v, 9.6),
            at(u, -d + v + 0.15, 9.6),
            size,
            size,
            9,
            tint
          );
        }
        break;
      }
      case 4: {
        // (des gaufres, une pile penchée)
        for (let n = 0; n < 2 + (k % 3); n++) {
          b.box(
            at(u + n * 0.2, d - 1.9, 5.4 + n * 0.7),
            2,
            2,
            0.6,
            n * 0.3,
            n % 2 ? "#d99a45" : "#e7b25e"
          );
        }
        break;
      }
      default: {
        // (des moulins à vent en papier)
        bar(b, at(u, d - 1.8, 5.4), at(u, d - 1.8, 9.4), 0.2, WOOD, 3);
        for (let n = 0; n < 4; n++) {
          const a = (n / 4) * TAU + k;
          b.tri(
            at(u, d - 1.6, 9.4),
            at(u + Math.cos(a) * 1.8, d - 1.6, 9.4 + Math.sin(a) * 1.8),
            at(
              u + Math.cos(a + 0.8) * 1.3,
              d - 1.2,
              9.4 + Math.sin(a + 0.8) * 1.3
            ),
            pick(AWNINGS, n + k),
            true
          );
        }
      }
    }
  }
}

/** Une guirlande entre deux points : son fil qui pend, ses ampoules */
function string(
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  sag: number,
  count: number,
  seed: number
) {
  const at = (t: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t - sag * 4 * t * (1 - t),
  ];
  for (let k = 0; k < count; k++) {
    const [a, c] = [at(k / count), at((k + 1) / count)];
    b.tri(a, c, [c[0], c[1], c[2] - 0.35], "#4c4038", true);
    if (k > 0) {
      const [x, y, z] = a;
      bulb(b, [x, y, z - 1.7], 0.75, pick(BULBS, k + seed));
    }
  }
}

/** Les deux arches, les baraques, les guirlandes, le mât de force. Origine : FAIR, au sol */
export function alleyModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    GATES.forEach((s, n) => gate(b, s, n ? 1 : -1, far));
    for (const one of BOOTHS) {
      boothModel(b, one, far);
    }
    // Le mât de force : son échelle, sa cloche, son socle
    const at = frame(STRIKER.x - FAIR.x, STRIKER.y - FAIR.y, 0.1);
    slab(b, at, [-2.6, 2.6], [-1.2, 1.2], [-2, STRIKER.tall - 5], "#2f7fc2");
    b.prism(
      at(0, 0, STRIKER.tall - 5),
      at(0, 0, STRIKER.tall),
      4,
      1.4,
      9,
      GOLD
    );
    for (let k = 0; k < (far ? 4 : 11); k++) {
      const z = 6 + (k * (STRIKER.tall - 14)) / (far ? 3 : 10);
      bulb(b, at(0, -1.7, z), far ? 1.8 : 1, pick(BULBS, Math.floor(k / 3)));
    }
    if (far) {
      return;
    }
    slab(b, at, [-5, 5], [-5, 3], [-2, 1], RED, CREAM);
    b.prism(at(4.5, -3, 1), at(4.5, -3, 9), 0.4, 0.4, 5, WOOD);
    b.prism(at(2.9, -3, 9), at(6.1, -3, 9), 1.3, 1.3, 7, WOOD_DARK);
    // Les guirlandes, de poteau en poteau, d'un côté à l'autre de l'allée
    POLES.forEach((pole, k) => {
      const [x, y] = [pole.x - FAIR.x, -(pole.y - FAIR.y)];
      b.prism([x, y, -2], [x, y, pole.tall], 1.1, 0.7, 5, k % 2 ? CREAM : RED);
      b.blob([x, y, pole.tall + 0.7], 1.1, 1.1, GOLD, 0.1);
      const next = POLES[k + 1];
      if (next) {
        string(
          b,
          [x, y, pole.tall],
          [next.x - FAIR.x, -(next.y - FAIR.y), next.tall],
          4.5 + 1.5 * jitter(k, 3, 7),
          11,
          k
        );
      }
    });
    balloons(b);
  });
}

/** Une arche d'entrée : deux tours rayées, un arc d'ampoules, une étoile */
function gate(b: LowPolyBuilder, s: number, out: number, far: boolean) {
  const { x, y, way } = onAlley(s);
  const at = frame(x - FAIR.x, y - FAIR.y, way);
  for (const side of [-1, 1]) {
    const v = side * GATE_HALF;
    for (let k = 0; k < 6; k++) {
      const z = (k * GATE_TALL) / 6 - (k ? 0 : 2);
      b.prism(
        at(0, v, z),
        at(0, v, ((k + 1) * GATE_TALL) / 6),
        4,
        4,
        far ? 5 : 8,
        k % 2 ? CREAM : RED
      );
    }
    b.prism(
      at(0, v, GATE_TALL),
      at(0, v, GATE_TALL + 13),
      5.4,
      0.3,
      far ? 5 : 8,
      "#2f7fc2"
    );
    b.tri(
      at(0, v, GATE_TALL + 19),
      at(0, v, GATE_TALL + 14.5),
      at(out * 6.5, v, GATE_TALL + 16.6),
      GOLD,
      true
    );
    bar(
      b,
      at(0, v, GATE_TALL + 12),
      at(0, v, GATE_TALL + 19),
      0.35,
      WOOD_DARK,
      3
    );
  }
  const cuts = far ? 6 : 14;
  const arc = (t: number, lift: number) =>
    [
      (t * 2 - 1) * (GATE_HALF - 3),
      GATE_TALL - 9 + lift + 15 * Math.sin(Math.PI * t),
    ] as const;
  for (let k = 0; k < cuts; k++) {
    const [v0, z0] = arc(k / cuts, 0);
    const [v1, z1] = arc((k + 1) / cuts, 0);
    for (const u of [-1.6, 1.6]) {
      quad(
        b,
        [at(u, v0, z0), at(u, v1, z1), at(u, v1, z1 + 9), at(u, v0, z0 + 9)],
        k % 2 ? "#23508f" : "#2a5c9f"
      );
    }
    quad(
      b,
      [
        at(-1.6, v0, z0 + 9),
        at(1.6, v0, z0 + 9),
        at(1.6, v1, z1 + 9),
        at(-1.6, v1, z1 + 9),
      ],
      GOLD
    );
    quad(
      b,
      [at(-1.6, v0, z0), at(1.6, v0, z0), at(1.6, v1, z1), at(-1.6, v1, z1)],
      GOLD
    );
    for (const u of [-2.4, 2.4]) {
      bulb(
        b,
        at(u, (v0 + v1) / 2, (z0 + z1) / 2 + 0.6),
        far ? 1.7 : 0.9,
        BULBS[0]
      );
      bulb(
        b,
        at(u, (v0 + v1) / 2, (z0 + z1) / 2 + 7),
        far ? 1.7 : 0.9,
        pick(BULBS, k + 1)
      );
    }
  }
  // (l'étoile, des deux côtés)
  for (const u of [-3, 3]) {
    const mid = GATE_TALL + 13;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + Math.PI / 2;
      const p = (angle: number, r: number) =>
        at(u, Math.cos(angle) * r, mid + Math.sin(angle) * r);
      b.tri(p(a, 8), p(a + 0.63, 3.4), p(a - 0.63, 3.4), "#ffd86a", true, true);
      b.tri(p(a, 0), p(a + 0.63, 3.4), p(a - 0.63, 3.4), "#ffeeb0", true, true);
    }
  }
}

/** Les bouquets de ballons, à deux coins de l'allée */
function balloons(b: LowPolyBuilder) {
  for (const [s, off] of [
    [92, 37],
    [706, -38],
  ]) {
    const { x, y } = onAlley(s, off);
    const foot: Vec = [x - FAIR.x, -(y - FAIR.y), 0];
    b.box(foot, 4, 3, 3.4, 0.3, WOOD);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4;
      const top: Vec = [
        foot[0] + Math.cos(a) * (1.5 + k * 0.5),
        foot[1] + Math.sin(a) * (1.5 + k * 0.5),
        15 + ((k * 5) % 7),
      ];
      b.tri(
        [foot[0], foot[1], 3.4],
        [foot[0] + 0.2, foot[1], 3.4],
        top,
        "#d9d2c0",
        true
      );
      b.blob([top[0], top[1], top[2] + 1.6], 1.8, 2.2, pick(AWNINGS, k), 0.05);
    }
  }
}

// ---- Le tremplin et sa cible ----

/** Origine : (0, 0) de la carte, le niveau de la mer */
export function rampModel(): BufferGeometry {
  const { a, b: end, half } = RAMP;
  const way = Math.atan2(end[1] - a[1], end[0] - a[0]);
  const long = Math.hypot(end[0] - a[0], end[1] - a[1]);
  const at = frame(a[0], a[1], way);
  const cuts = 6;
  return lowPoly((b) => {
    for (let k = 0; k < cuts; k++) {
      const [u0, u1] = [(long * k) / cuts, (long * (k + 1)) / cuts];
      const z = (u: number) => a[2] + ((end[2] - a[2]) * u) / long;
      quad(
        b,
        [
          at(u0, -half, z(u0)),
          at(u1, -half, z(u1)),
          at(u1, half, z(u1)),
          at(u0, half, z(u0)),
        ],
        k % 2 ? PALE : "#c9b183"
      );
      for (const s of [-1, 1]) {
        // (des flancs à rayures, un liseré d'ampoules)
        quad(
          b,
          [
            at(u0, s * half, FLOOR - 14),
            at(u1, s * half, FLOOR - 14),
            at(u1, s * half, z(u1)),
            at(u0, s * half, z(u0)),
          ],
          k % 2 ? RED : CREAM
        );
        bulb(
          b,
          at((u0 + u1) / 2, s * (half + 1), z((u0 + u1) / 2) - 1),
          1,
          pick(BULBS, k)
        );
      }
    }
    quad(
      b,
      [
        at(long, -half, FLOOR - 14),
        at(long, half, FLOOR - 14),
        at(long, half, end[2]),
        at(long, -half, end[2]),
      ],
      WOOD
    );
    for (const s of [-1, 1]) {
      // (deux mâts à fanions disent le bord de loin)
      const [u, v] = [long - 2, s * (half + 4)];
      b.prism(at(u, v, FLOOR - 14), at(u, v, end[2] + 22), 0.9, 0.6, 5, WOOD);
      for (let k = 0; k < 3; k++) {
        b.tri(
          at(u, v, end[2] + 21 - k * 6),
          at(u, v, end[2] + 16.6 - k * 6),
          at(u - 8, v + s * 2, end[2] + 19 - k * 6),
          pick(AWNINGS, k),
          true
        );
      }
    }
  });
}

/** La cible peinte au fond du vallon. Origine : son milieu, au niveau du sol */
export function targetModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const sides = far ? 12 : 30;
    const at = (k: number, r: number, z: number): Vec => {
      const a = (k / sides) * TAU;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    };
    const [r0, r1, r2] = TARGET.rings;
    for (let k = 0; k < sides; k++) {
      const z = far ? 1.4 : 0.8;
      b.tri([0, 0, z], at(k, r0, z), at(k + 1, r0, z), GOLD);
      quad(
        b,
        [at(k, r0, z), at(k + 1, r0, z), at(k + 1, r1, z), at(k, r1, z)],
        CREAM
      );
      quad(
        b,
        [at(k, r1, z), at(k + 1, r1, z), at(k + 1, r2, z), at(k, r2, z)],
        RED
      );
      quad(
        b,
        [
          at(k, r2, z),
          at(k + 1, r2, z),
          at(k + 1, r2 + 2, -1),
          at(k, r2 + 2, -1),
        ],
        WOOD_DARK
      );
      if (k % 2 === 0) {
        bulb(b, at(k, r2 - 1.5, z), far ? 1.8 : 1.2, BULBS[0]);
      }
    }
  });
}

// ---- Les tulipes ----

/** Les rangs d'un champ : des feuilles, le ras des fleurs. Origine : son milieu, son sol */
const ROW = 7.4;
function rows(
  field: TulipField,
  draw: (v: number, tint: number, n: number) => void
) {
  const { v, bands } = field;
  const count = Math.floor((2 * v) / ROW);
  for (let n = 0; n < count; n++) {
    const band = Math.floor((n / count) * bands.length);
    // (une allée d'herbe entre deux couleurs)
    if (n > 0 && band !== Math.floor(((n - 1) / count) * bands.length)) {
      continue;
    }
    draw(-v + (n + 0.5) * ROW, bands[band], n);
  }
}
/** Ses bouts ne sont pas droits */
const ends = (field: TulipField, n: number) =>
  [-field.u + 7 * jitter(n, 1, 4), field.u + 7 * jitter(n, 2, 4)] as const;

export function tulipRows(field: TulipField, far = false): BufferGeometry {
  const at = frame(0, 0, field.turn);
  return lowPoly((b) => {
    rows(field, (v, tint, n) => {
      const [u0, u1] = ends(field, n);
      const [flower, shade] = TULIPS[tint];
      const top = far ? 3.4 : 2.1;
      for (const s of [-1, 1]) {
        quad(
          b,
          [
            at(u0, v + s * 2.6, -0.8),
            at(u1, v + s * 2.6, -0.8),
            at(u1, v + s * 1.5, top),
            at(u0, v + s * 1.5, top),
          ],
          pick(LEAF, n)
        );
      }
      const wide = far ? 2.6 : 1.5;
      quad(
        b,
        [
          at(u0, v - wide, top),
          at(u1, v - wide, top),
          at(u1, v + wide, top),
          at(u0, v + wide, top),
        ],
        far ? flower : shade
      );
    });
  });
}

/** Ses fleurs, une à une, vues de près seulement */
export function tulipHeads(field: TulipField): BufferGeometry {
  const at = frame(0, 0, field.turn);
  return lowPoly((b) => {
    rows(field, (v, tint, n) => {
      const [u0, u1] = ends(field, n);
      const [flower, shade] = TULIPS[tint];
      for (let k = 0, u = u0 + 2; u < u1 - 1; k++, u += 4.6 + jitter(k, n, 9)) {
        const w = v + 1.1 * jitter(k, n, 5);
        const z = 4.1 + 0.9 * jitter(k, n, 6);
        b.tri(
          at(u - 0.25, w, 1),
          at(u + 0.25, w, 1),
          at(u, w, z),
          LEAF[1],
          true
        );
        const a = 3 * jitter(k, n, 7);
        const rim = [0, 1, 2].map((i) =>
          at(
            u + Math.cos(a + (i * TAU) / 3) * 1.15,
            w + Math.sin(a + (i * TAU) / 3) * 1.15,
            z + 2
          )
        );
        const foot = at(u, w, z - 0.5);
        for (let i = 0; i < 3; i++) {
          b.tri(foot, rim[i], rim[(i + 1) % 3], i ? flower : shade, true);
        }
      }
    });
  });
}

// ---- La foule ----

/** Les visiteurs arrêtés, en un seul maillage. Origine : FAIR, au sol */
export function crowdModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, turn, size, look } of FAIR_CROWD) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], (turn * Math.PI) / 180);
      b.shift(from, x - FAIR.x, -(y - FAIR.y));
    }
  });
}
