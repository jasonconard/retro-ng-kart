import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import {
  CREAM,
  type Frame,
  PAINTS,
  RED,
  TAU,
  WOOD,
  WOOD_DARK,
  YELLOW,
  bar,
  bulb,
  canopy,
  face,
  slab,
} from "../kermesse/kermesse-parts";
import { lowPoly, pick } from "../progression/climb-models";
import {
  CHILI,
  DOCK,
  DOCK_R,
  FLOATING,
  GIANT,
  HOPS,
  LEVEL,
  MID,
  PADS,
  PODIUM,
  RAMP,
  RAMPS,
  TEAPOT,
  TENTS,
} from "./balloons-layout";

/** Les modèles du camp, autour de son milieu (x vers l'est, y vers le nord, z de la carte) */

const ROPE = "#d9c7a0";
const WICKER = ["#b98148", "#a97340"];
const FLAME = "#ffb13d";
/** Les robes : deux couleurs, et la bande de l'équateur */
export const ROBES = [
  ["#e8503f", "#fff1d6", "#f3b53a"],
  ["#2f8fc4", "#f7efdc", "#e8503f"],
  ["#f3b53a", "#e8743a", "#7a4fa3"],
  ["#5fae5a", "#fff1d6", "#2f8fc4"],
  ["#9a5bb8", "#f7a8c4", "#f3b53a"],
  ["#ef6f9c", "#fff1d6", "#4fb8b0"],
] as const;

export const here = (x: number, y: number, z: number): Vec => [
  x - MID.x,
  MID.y - y,
  z,
];
const own: Frame = (u, v, z) => [u, v, z];

/** Un ballon entier fait ça de haut, son sommet compris ; à la taille 1 */
export const TALL = 46;
const RINGS: readonly (readonly [number, number])[] = [
  [4, 12],
  [13, 20],
  [20, 29],
  [22, 36],
  [19, 42],
  [11, 45.4],
  [0, TALL],
];

/** L'enveloppe : des fuseaux de deux couleurs, une bande à l'équateur */
function envelope(
  b: LowPolyBuilder,
  at: Frame,
  size: number,
  robe: readonly string[],
  sides: number,
  style = 0
) {
  const spot = (n: number, k: number): Vec => {
    const a = (k / sides) * TAU;
    const [r, z] = RINGS[n];
    return at(Math.cos(a) * r * size, Math.sin(a) * r * size, z * size);
  };
  const core = at(0, 0, 30 * size);
  for (let n = 0; n + 1 < RINGS.length; n++) {
    for (let k = 0; k < sides; k++) {
      // (des fuseaux, des damiers, des chevrons)
      const step =
        style === 0 ? k : style === 1 ? k + n : Math.floor(k / 2) + n;
      const color = n === 2 ? robe[2] : robe[step % 2];
      const p = [spot(n, k), spot(n, k + 1), spot(n + 1, k + 1)];
      face(b, n + 2 < RINGS.length ? [...p, spot(n + 1, k)] : p, core, color);
    }
  }
}

function basket(b: LowPolyBuilder, at: Frame, size: number, far = false) {
  const w = 4 * size;
  slab(b, at, [-w, w], [-w, w], [0, 6 * size], WICKER[0], WICKER[1]);
  if (far) {
    return;
  }
  slab(
    b,
    at,
    [-w - 0.5, w + 0.5],
    [-w - 0.5, w + 0.5],
    [5.4 * size, 6.6 * size],
    WOOD_DARK
  );
  for (const u of [-1, 1]) {
    for (const v of [-1, 1]) {
      bar(
        b,
        at(u * w, v * w, 6 * size),
        at(u * 3 * size, v * 3 * size, 12.4 * size),
        0.3 * size,
        ROPE,
        3
      );
    }
  }
  bulb(b, at(0, 0, 8.4 * size), 1.3 * size, FLAME);
}

function balloon(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  size: number,
  tint: number,
  sides: number,
  far = false
) {
  const at: Frame = (u, v, w) => [x + u, y + v, z + w];
  envelope(b, at, size, ROBES[tint % ROBES.length], sides, tint % 3);
  basket(b, at, size, far);
}

/** Les ballons du ciel, une robe à la fois : chaque groupe se balance à son rythme */
export const floatingModel = (tint: number) =>
  lowPoly((b) => {
    for (const one of FLOATING) {
      if (one.tint === tint) {
        balloon(b, here(one.x, one.y, one.z), one.size, tint, 10);
      }
    }
  });

export const farFloating = () =>
  lowPoly((b) => {
    for (const { x, y, z, size, tint } of FLOATING) {
      balloon(b, here(x, y, z), size, tint, 6, true);
    }
  });

/** Un ballon où l'on rebondit ; repère : le milieu de son sommet */
export const hopModel = (k: number) =>
  lowPoly((b) => {
    const size = HOPS[k].r / 22;
    balloon(b, [0, 0, -TALL * size], size, k, 14);
    // (une cible cousue sur le dessus : on y rebondit)
    for (const [r0, r1, color] of [
      [0, 4, RED],
      [4, 8, CREAM],
      [8, 11.5, RED],
    ] as const) {
      for (let n = 0; n < 14; n++) {
        const p = (r: number, a: number): Vec => [
          Math.cos((a / 14) * TAU) * r * size,
          Math.sin((a / 14) * TAU) * r * size,
          0.5 - (r / 11.5) * 0.7,
        ];
        face(
          b,
          r0
            ? [p(r0, n), p(r1, n), p(r1, n + 1), p(r0, n + 1)]
            : [p(0, 0), p(r1, n), p(r1, n + 1)],
          [0, 0, -50],
          color
        );
      }
    }
  });

/** Le grand ballon : rayé, sa terrasse de bois au sommet, ses quatre amarres */
export function giantModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const size = GIANT.r / 22;
    const foot = GIANT.top - TALL * size;
    const at: Frame = (u, v, z) => [u, v, foot + z];
    envelope(b, at, size, ["#e8503f", "#fff1d6", "#f3b53a"], far ? 10 : 24);
    basket(b, at, size, far);
    const top: Frame = (u, v, z) => [u, v, GIANT.top + z];
    b.prism(
      top(0, 0, -6),
      top(0, 0, 0),
      24,
      30,
      far ? 8 : 18,
      WOOD[1],
      WOOD[0],
      true
    );
    for (let k = 0; k < (far ? 0 : 12); k++) {
      const a = (k / 12) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      bar(b, top(c * 29, s * 29, 0), top(c * 29, s * 29, 5), 0.5, WOOD_DARK);
    }
    bar(b, top(0, 0, 0), top(0, 0, 34), 0.8, WOOD_DARK);
    const flag = [top(0, 0, 34), top(19, 0, 29), top(0, 0, 24)];
    b.tri(flag[0], flag[1], flag[2], YELLOW, true);
    for (let k = 0; k < 4; k++) {
      const a = ((k + 0.5) / 4) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      bar(b, at(c * 11, s * 11, 4), [c * 13, s * 13, LEVEL + 8], 0.6, ROPE, 3);
    }
    b.prism(
      [0, 0, LEVEL - 4],
      [0, 0, LEVEL + 14],
      15,
      12,
      8,
      "#8f928c",
      "#a9aba4",
      true
    );
  });
}

/** Le village de toile, les étals, les tremplins, les coussins, les guirlandes */
export function campModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, r, turn, tint } of TENTS) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const at: Frame = (u, v, z) => {
        const [ox, oy] = here(x, y, 0);
        return [ox + u * c - v * s, oy + u * s + v * c, LEVEL + z];
      };
      const robe = ROBES[tint % ROBES.length];
      canopy(
        b,
        at,
        [0, 0],
        [
          [r, 0],
          [r, 13],
          [r + 2.5, 14],
        ],
        far ? 6 : 12,
        [CREAM, robe[0]]
      );
      canopy(
        b,
        at,
        [0, 0],
        [
          [r + 2.5, 14],
          [r * 0.4, 24],
          [0, 33],
        ],
        far ? 6 : 12,
        [robe[0], robe[1]],
        far ? 0 : 3
      );
      if (!far) {
        // (l'entrée regarde le milieu du camp)
        slab(b, at, [-r - 1, -r + 1.5], [-4.5, 4.5], [0, 11], "#4a3a44");
        bar(b, at(0, 0, 32), at(0, 0, 41), 0.5, WOOD_DARK);
        b.tri(at(0, 0, 41), at(8, 0, 38.5), at(0, 0, 36), robe[2], true);
      }
    }
    for (const { foot, ux, uy } of RAMPS) {
      // (u : le long du tremplin ; v : à sa gauche ; l'y de la carte va vers le sud)
      const at: Frame = (u, v, z) =>
        here(foot[0] + ux * u + uy * v, foot[1] + uy * u - ux * v, LEVEL + z);
      const { long, half, high } = RAMP;
      const core = at(long / 2, 0, high * 0.3);
      const bands = far ? 2 : 6;
      for (let k = 0; k < bands; k++) {
        const [u0, u1] = [(k * long) / bands, ((k + 1) * long) / bands];
        const z = (u: number) => (u / long) * high;
        face(
          b,
          [
            at(u0, -half, z(u0)),
            at(u1, -half, z(u1)),
            at(u1, half, z(u1)),
            at(u0, half, z(u0)),
          ],
          core,
          k === bands - 1 ? RED : WOOD[k % 3]
        );
        for (const s of far ? [] : [-1, 1]) {
          face(
            b,
            [
              at(u0, s * half, -3),
              at(u1, s * half, -3),
              at(u1, s * half, z(u1)),
              at(u0, s * half, z(u0)),
            ],
            core,
            k % 2 ? CREAM : RED
          );
        }
      }
      face(
        b,
        [
          at(long, -half, -3),
          at(long, half, -3),
          at(long, half, high),
          at(long, -half, high),
        ],
        core,
        WOOD_DARK
      );
      // (des chevrons : par ici)
      for (let k = 0; k < (far ? 0 : 3); k++) {
        const u = 16 + k * 15;
        const z = (d: number) => (d / long) * high + 0.5;
        for (const s of [-1, 1]) {
          face(
            b,
            [
              at(u, s * 9, z(u)),
              at(u + 5, s * 9, z(u + 5)),
              at(u + 12, 0, z(u + 12)),
              at(u + 7, 0, z(u + 7)),
            ],
            core,
            YELLOW
          );
        }
      }
    }
    for (const { x, y, r } of PADS) {
      const [ox, oy] = here(x, y, 0);
      canopy(
        b,
        (u, v, z) => [ox + u, oy + v, LEVEL + z],
        [0, 0],
        [
          [r + 2, -1],
          [r + 1, 2.2],
          [r * 0.6, 3.4],
          [0, 3.8],
        ],
        far ? 6 : 16,
        [YELLOW, RED]
      );
    }
    const dock = here(DOCK.x, DOCK.y, LEVEL);
    b.prism(
      [dock[0], dock[1], LEVEL - 3],
      [dock[0], dock[1], LEVEL + 3],
      DOCK_R,
      DOCK_R - 1,
      12,
      WOOD[1],
      WOOD[0],
      true
    );
    if (far) {
      return;
    }
    stalls(b);
    // (des guirlandes de fanions, d'une tente à sa voisine)
    for (let k = 0; k + 1 < TENTS.length; k++) {
      const [p, q] = [TENTS[k], TENTS[k + 1]];
      const long = Math.hypot(q.x - p.x, q.y - p.y);
      if (long > 130) {
        continue;
      }
      const n = Math.round(long / 9);
      const at = (t: number, drop = 0): Vec =>
        here(
          p.x + (q.x - p.x) * t,
          p.y + (q.y - p.y) * t,
          LEVEL + 30 - 26 * t * (1 - t) - drop
        );
      for (let j = 0; j < n; j++) {
        b.tri(
          at(j / n),
          at((j + 0.8) / n),
          at((j + 0.4) / n, 5),
          pick(PAINTS, j + k),
          true
        );
      }
    }
    // (des caisses, des bonbonnes, des paniers, contre les tentes : rien au milieu)
    for (const [k, { x, y, r }] of TENTS.entries()) {
      const face = Math.atan2(y - MID.y, MID.x - x);
      for (const s of [-1, 1]) {
        const a = face + s * 0.75;
        const [ox, oy] = here(x, y, 0);
        const at: Frame = (u, v, z) => [
          ox + Math.cos(a) * r + u,
          oy + Math.sin(a) * r + v,
          LEVEL + z,
        ];
        const kind = (k * 2 + s + 1) % 3;
        if (kind === 0) {
          b.prism(
            at(0, 0, 0),
            at(0, 0, 7),
            2.2,
            2.2,
            8,
            pick(PAINTS, k),
            "#c9ced4",
            true
          );
        } else if (kind === 1) {
          slab(b, at, [-3, 3], [-3, 3], [0, 5.4], WOOD[k % 2], WOOD[2]);
        } else {
          slab(b, at, [-3, 3], [-3, 3], [0, 5], WICKER[0], WICKER[1]);
        }
      }
    }
  });
}

/** Les trois sources d'air chaud : l'étal aux piments, la table du thé, l'estrade */
function stalls(b: LowPolyBuilder) {
  const stand = (x: number, y: number): Frame => {
    const [ox, oy] = here(x, y, 0);
    return (u, v, z) => [ox + u, oy + v, LEVEL + z];
  };
  const chili = stand(CHILI.x, CHILI.y - 16);
  slab(b, chili, [-13, 13], [-5, 5], [0, 7], WOOD[1], WOOD[0]);
  for (const s of [-1, 1]) {
    bar(b, chili(s * 12, 5, 0), chili(s * 12, 5, 25), 0.7, WOOD_DARK);
  }
  slab(b, chili, [-15, 15], [-2, 8], [24, 26], RED, RED);
  for (let k = 0; k < 7; k++) {
    // (des chapelets de piments)
    const u = -11 + k * 3.7;
    b.prism(
      chili(u, 5, 24),
      chili(u + 0.6, 5, 17 - (k % 3)),
      1,
      0.2,
      4,
      k % 3 ? "#d8321f" : "#f0831f"
    );
  }
  const tea = stand(TEAPOT.x, TEAPOT.y + 16);
  b.prism(tea(0, 0, 0), tea(0, 0, 7), 2, 2, 6, WOOD_DARK);
  b.prism(tea(0, 0, 7), tea(0, 0, 8.2), 11, 11, 12, "#4fb8b0", CREAM, true);
  for (const [u, v] of [
    [-6, 4],
    [6, 5],
    [1, -7],
  ]) {
    b.prism(tea(u, v, 8.2), tea(u, v, 10.4), 1, 1.5, 6, CREAM, "#9c5a2c", true);
  }
  const stage = stand(PODIUM.x, PODIUM.y - 16);
  slab(b, stage, [-13, 13], [-8, 8], [0, 5], WOOD[0], WOOD[2]);
  slab(b, stage, [-13.4, 13.4], [-8.4, -8], [0, 5.4], RED);
  slab(b, stage, [-5, 5], [-7, -4], [5, 12], "#2f6f9f", YELLOW);
}

export function chiliModel(): BufferGeometry {
  return lowPoly((b) => {
    b.prism([0, 0, 0.6], [0, 0, 5.4], 3.4, 4.8, 9, "#3b3d47", "#e2471f", true);
    for (const a of [0.4, 2.5, 4.4]) {
      bar(
        b,
        [Math.cos(a) * 3, Math.sin(a) * 3, 0],
        [Math.cos(a) * 2.6, Math.sin(a) * 2.6, 1.4],
        0.5,
        "#26272e"
      );
      b.prism(
        [Math.cos(a) * 2, Math.sin(a) * 2, 5],
        [Math.cos(a) * 3.4, Math.sin(a) * 3.4, 8.4],
        0.9,
        0.2,
        5,
        "#d8321f"
      );
    }
  });
}

export function teapotModel(): BufferGeometry {
  return lowPoly((b) => {
    b.prism([0, 0, 0], [0, 0, 3], 2.4, 4.2, 9, "#4fb8b0", "#4fb8b0", true);
    b.prism([0, 0, 3], [0, 0, 6.4], 4.2, 2, 9, "#6fd0c8", "#4fb8b0", true);
    b.prism([0, 0, 6.4], [0, 0, 7.8], 0.9, 0.5, 6, YELLOW, YELLOW, true);
    b.prism([3.4, 0, 2.6], [7.4, 0, 6.2], 1.1, 0.6, 5, "#6fd0c8");
    bar(b, [-3.6, 0, 5], [-6.4, 0, 4.4], 0.5, YELLOW);
    bar(b, [-6.4, 0, 4.4], [-3.8, 0, 1.6], 0.5, YELLOW);
  });
}

/** Boudu : rond ici ; la vue l'aplatit. Son visage regarde vers +y */
export function sulkerModel(happy: boolean): BufferGeometry {
  return lowPoly((b) => {
    const sides = 16;
    const rows: readonly (readonly [number, number])[] = [
      [5, 0],
      [16, 9],
      [22, 21],
      [21.5, 31],
      [14, 39],
      [0, 42],
    ];
    const spot = (n: number, k: number): Vec => {
      const a = ((k + 0.5) / sides) * TAU;
      return [Math.cos(a) * rows[n][0], Math.sin(a) * rows[n][0], rows[n][1]];
    };
    for (let n = 0; n + 1 < rows.length; n++) {
      for (let k = 0; k < sides; k++) {
        const p = [spot(n, k), spot(n, k + 1), spot(n + 1, k + 1)];
        face(
          b,
          n + 2 < rows.length ? [...p, spot(n + 1, k)] : p,
          [0, 0, 20],
          Math.floor(k / 2) % 2 ? "#6f8fd0" : "#8fb0e8"
        );
      }
    }
    // (le visage, posé juste devant la toile)
    for (const s of [-1, 1]) {
      b.blob([s * 7, 20.4, 25], 3.6, 4.6, "#fffdf5", 0.05);
      b.blob(
        [s * 7 + (happy ? 0 : 0.8), 23.4, happy ? 26 : 23.4],
        1.6,
        2.2,
        "#2a2030",
        0.05
      );
      const [from, to] = happy ? [31.5, 32.5] : [29.2, 31.6];
      bar(b, [s * 3.4, 23.4, from], [s * 11, 21.4, to], 0.8, "#4a5f96");
      b.blob([s * 12.5, 19, 18], 2.4, 1.8, "#f3a0b0", 0.05);
    }
    // (la moue, ou le sourire)
    const mouth = (u: number) =>
      happy ? 13 + u * u * 0.09 : 16 - u * u * 0.09;
    for (let u = -6; u < 6; u += 3) {
      bar(
        b,
        [u, 22.4 - Math.abs(u) * 0.2, mouth(u)],
        [u + 3, 22.4 - Math.abs(u + 3) * 0.2, mouth(u + 3)],
        0.8,
        "#2a2030"
      );
    }
  });
}

/** La corde du maire, sous Boudu */
export const ropeModel = () =>
  lowPoly((b) => bar(b, [0, 0, 0], [0, 0, -26], 0.4, ROPE, 3));

/** La montgolfière de la promenade : le kart tient dans sa nacelle ; repère : son plancher */
export function rideModel(): BufferGeometry {
  return lowPoly((b) => {
    const size = 1.9;
    envelope(
      b,
      (u, v, z) => [u, v, z + 12],
      size,
      ["#f3b53a", "#e8503f", "#2f8fc4"],
      20,
      2
    );
    const w = 13;
    slab(b, own, [-w, w], [-w, w], [0, 1.6], WICKER[1], WOOD[0]);
    for (const s of [-1, 1]) {
      slab(
        b,
        own,
        [-w, w],
        [s * w - 0.8, s * w + 0.8],
        [1.6, 7],
        WICKER[0],
        WOOD_DARK
      );
      slab(
        b,
        own,
        [s * w - 0.8, s * w + 0.8],
        [-w, w],
        [1.6, 7],
        WICKER[0],
        WOOD_DARK
      );
      for (const v of [-1, 1]) {
        bar(b, [s * w, v * w, 6], [s * 6, v * 6, 36], 0.5, ROPE, 3);
        slab(
          b,
          (u, q, z) => [s * w + u, v * w + q, z],
          [-2, 2],
          [-2, 2],
          [0, 6],
          pick(PAINTS, s + v + 2)
        );
      }
    }
    bulb(b, [0, 0, 27], 3.4, FLAME);
  });
}

/** Un lampion de papier ; doré, plus gros */
export function lanternModel(gold: boolean): BufferGeometry {
  return lowPoly((b) => {
    const size = gold ? 1.35 : 1;
    const [paper, glow] = gold
      ? ["#ffd24a", "#fff0a8"]
      : ["#ff7a4a", "#ffc27a"];
    const rows = [
      [2, 0],
      [3.6, 2.6],
      [3.6, 6],
      [2.2, 8.4],
    ];
    const spot = (n: number, k: number): Vec => {
      const a = (k / 7) * TAU;
      return [
        Math.cos(a) * rows[n][0] * size,
        Math.sin(a) * rows[n][0] * size,
        rows[n][1] * size,
      ];
    };
    for (let n = 0; n + 1 < rows.length; n++) {
      for (let k = 0; k < 7; k++) {
        face(
          b,
          [spot(n, k), spot(n, k + 1), spot(n + 1, k + 1), spot(n + 1, k)],
          [0, 0, 4 * size],
          n === 0 ? glow : paper,
          true
        );
      }
    }
    b.tri(spot(3, 0), spot(3, 2), spot(3, 5), glow, true, true);
  });
}

/** L'anneau qui montre le ballon à viser */
export function haloModel(): BufferGeometry {
  return lowPoly((b) => {
    const spot = (r: number, k: number, z: number): Vec => [
      Math.cos((k / 24) * TAU) * r,
      Math.sin((k / 24) * TAU) * r,
      z,
    ];
    for (let k = 0; k < 24; k += 1) {
      const color = k % 2 ? "#fff3a8" : "#ffd24a";
      const p = [
        spot(20, k, 0),
        spot(24, k, 2),
        spot(24, k + 1, 2),
        spot(20, k + 1, 0),
      ];
      b.tri(p[0], p[1], p[2], color, true, true);
      b.tri(p[0], p[2], p[3], color, true, true);
    }
  });
}

/** Le souffle d'un brûleur : une flamme droite, haute d'une unité ×20 */
export function flameModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [r, h, color] of [
      [5, 20, "#ff8a2a"],
      [3, 13, "#ffd24a"],
    ] as const) {
      for (let k = 0; k < 6; k++) {
        const [p, q] = [(k / 6) * TAU, ((k + 1) / 6) * TAU];
        b.tri(
          [Math.cos(p) * r, Math.sin(p) * r, 0],
          [Math.cos(q) * r, Math.sin(q) * r, 0],
          [0, 0, h],
          color,
          true,
          true
        );
      }
    }
  });
}
