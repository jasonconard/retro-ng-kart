import { type BufferGeometry, Color, Vector3 } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { NOMADS, ZOHRA } from "./sandworm-folk";
import {
  ARCH,
  CAMELS,
  CARAVAN,
  FIRE,
  FLAG_TALL,
  FLANK_LAMPS,
  GREAT_LAMP,
  HEAD,
  HUMPS,
  MASTS,
  POLES,
  POLE_TALL,
  SAND,
  TAIL,
  TAIL_TIP,
  TENT,
  TENTS,
  WORM,
  backHalf,
  backZ,
  besideSpine,
  crestFlags,
  flankLamp,
  girth,
  meshZ,
  soften,
  thick,
} from "./sandworm-layout";

/**
 * Le Grand Dormeur, modelé (sandworm-layout.ts) : son corps d'écailles, sa tête, sa queue
 * dressée, ce que les nomades y ont accroché, leur campement. Repère : WORM, x vers l'est, y
 * vers le nord, z au-dessus de la mer. `far` : le modèle de loin.
 */

/** Les écailles, violettes contre le sable ; leur bord ; les flancs ; le ventre */
const PLATE = ["#7a4a72", "#6c4068", "#83527a"];
const RIM = ["#b27c98", "#a87190"];
const FLANK = ["#93607f", "#875676"];
const BELLY = ["#ecd3ae", "#e2c59c"];
const GLOW_SPOT = "#58f0d8";
const PAINT = "#f3c65c";
const CARPET = [
  "#b8323e",
  "#f1dfb4",
  "#2c5a8c",
  "#e2a43a",
  "#2c5a8c",
  "#f1dfb4",
];
const WOOD = ["#8a5f3a", "#7a5232", "#9a6c44"];
const ROPE = "#d9c08e";
const LAMP = "#ffd27a";
const FLAME = ["#ff9a34", "#ffd257", "#ff6d2a"];
const IRON = "#4a4148";
const EYE = "#f6b93b";
const DARK = "#2b1d2c";
const CAMEL = ["#d2a469", "#c4955a", "#dcb27a"];
const PENNANT = ["#e8574a", "#f2c23e", "#3f9fb8", "#e8574a", "#f2c23e"];
const CLOTH: readonly (readonly [string, string])[] = [
  ["#b8323e", "#f1dfb4"],
  ["#2c5a8c", "#e9d6a8"],
  ["#d98a2b", "#7f2f3a"],
  ["#3f7f78", "#f1dfb4"],
];

export const WARM_HALO = new Color("#ffb961");
export const TEAL_HALO = new Color("#62f2da");
export const SAND_TINT = new Color("#e8cf98");
export const FIRE_HALO = new Color("#ff8f3d");

const here = (x: number, y: number, z: number): Vec => [
  x - WORM.x,
  WORM.y - y,
  z,
];

function place(
  b: LowPolyBuilder,
  from: number,
  x: number,
  y: number,
  z: number,
  turn: number
) {
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, x - WORM.x, WORM.y - y);
  b.lift(from, z);
}

// ---- Le corps ----

/** Une écaille tous les PLATE_LONG px : large devant, elle passe sous la suivante */
const PLATE_LONG = 24;

/** Une tranche du corps à `s` : de l'échine au ventre par la gauche, puis par la droite */
function slice(s: number, wide: number, dip: number, far: boolean): Vec[] {
  const [r, t, w] = [girth(s), thick(s), backHalf(s)];
  const top = SAND + backZ(s) - dip;
  const half: (readonly [number, number])[] = far
    ? [
        [w * 0.8, 0],
        [r * wide, -t * 0.45],
        [r * 0.62, -t * 0.95],
      ]
    : [
        [w * (s > HEAD.from ? 0.84 : 0.55), 0],
        [w, -0.7],
        [r * wide, -t * 0.27],
        [r * wide * 0.99, -t * 0.56],
        [r * 0.68, -t * 0.88],
      ];
  // (la tête s'épaissit de part et d'autre de ce qui se roule : front, joues, lèvres)
  const swell =
    Math.max(0, 1 - Math.abs(s - HEAD.crown - 90) / 175) * (far ? 5 : 7);
  // (la lèvre s'arrondit au bout du museau)
  const lip = Math.max(0, (s - HEAD.tip + 40) / 40);
  const narrow = Math.sqrt(1 - 0.78 * lip * lip);
  const at = (v: number, z: number): Vec => {
    const [x, y] = besideSpine(s, v * narrow);
    return here(x, y, top + z + (Math.abs(v) >= w && z > -t / 2 ? swell : 0));
  };
  return [
    at(0, 0),
    ...half.map(([v, z]) => at(v, z)),
    at(0, -t),
    ...half.map((_, k) => {
      const [v, z] = half[half.length - 1 - k];
      return at(-v, z);
    }),
  ];
}

/** La couleur d'une face : le tapis des nomades sur la grande arche, sinon l'écaille */
function faceColor(n: number, k: number, count: number, s: number): string {
  const side = Math.min(k, count - 1 - k);
  const last = count / 2 - 1;
  const saddle = s - (ARCH.from + ARCH.long / 2);
  if (Math.abs(saddle) < 40 && side < last - 1) {
    return CARPET[Math.floor((saddle + 40) / 8) % CARPET.length];
  }
  if (side === last || side === last - 1) {
    return pick(BELLY, n + side);
  }
  return side < 2 ? pick(PLATE, n) : pick(FLANK, n + side);
}

/** Ses trois arches et sa tête, écaille après écaille */
function body(b: LowPolyBuilder, far: boolean) {
  const stretches = [
    [HUMPS[0].from, HUMPS[0].from + HUMPS[0].long],
    [ARCH.from, ARCH.from + ARCH.long],
    [HUMPS[2].from, HEAD.tip],
  ];
  const long = far ? 66 : PLATE_LONG;
  for (const [from, to] of stretches) {
    const count = Math.round((to - from) / long);
    for (let n = 0; n < count; n++) {
      const [s0, s1] = [n, n + 1].map((k) => from + ((to - from) * k) / count);
      if (Math.max(backZ(s0), backZ(s1)) < 0.4) {
        continue;
      }
      const cuts = far
        ? [
            [s0, 1, 0],
            [s1, 1, 0],
          ]
        : [
            [s0, 1.03, 0],
            [(s0 + s1) / 2, 1.015, 0.1],
            [s1 - 2, 0.99, 0.2],
            [s1, 0.94, 0.4],
            // (la tranche de l'écaille suivante : sans elle, on voit au travers)
            ...(n + 1 < count ? [[s1, 1.03, 0]] : []),
          ];
      const rings = cuts.map(([s, wide, dip]) => slice(s, wide, dip, far));
      for (let c = 0; c + 1 < rings.length; c++) {
        const [one, two] = [rings[c], rings[c + 1]];
        const sides = one.length;
        const rim = !far && c >= 2;
        for (let k = 0; k < sides; k++) {
          const j = (k + 1) % sides;
          // (sous le ventre, la tranche ne se voit pas)
          if (c === 3 && Math.min(k, sides - 1 - k) === sides / 2 - 1) {
            continue;
          }
          const face = faceColor(
            n,
            k,
            sides,
            (cuts[c][0] + cuts[c + 1][0]) / 2
          );
          // (de loin, le tapis garde ses deux couleurs les plus vues de près)
          const own = far && CARPET.includes(face) ? CARPET[1 + (n % 2)] : face;
          quad(
            b,
            [one[k], one[j], two[j], two[k]],
            rim && !BELLY.includes(own) && !CARPET.includes(own)
              ? pick(RIM, n)
              : own
          );
        }
      }
      if (!far) {
        spots(b, n, (s0 + s1) / 2);
      }
    }
  }
}

/** Ses taches qui luisent la nuit, le long des flancs ; un chevron peint sur le dos */
function spots(b: LowPolyBuilder, n: number, s: number) {
  const [r, t, z] = [girth(s), thick(s), SAND + backZ(s)];
  if (backZ(s) > 16) {
    for (const side of [1, -1]) {
      const size = 2 + 1.4 * Math.abs(jitter(n, side, 4));
      const at = (ds: number, dz: number): Vec => {
        const [x, y] = besideSpine(s + ds, side * (r * 1.03 + 0.5));
        return here(x, y, z - t * 0.42 + dz);
      };
      b.tri(at(-size, 0), at(0, size), at(size, 0), GLOW_SPOT, true, true);
      b.tri(at(-size, 0), at(size, 0), at(0, -size), GLOW_SPOT, true, true);
    }
  }
  if (n % 3 === 1 && backZ(s) > 3 && s < HEAD.from) {
    const at = (v: number, ds: number): Vec => {
      const [x, y] = besideSpine(s + ds, v);
      return here(x, y, SAND + backZ(s + ds) + 0.16);
    };
    for (const side of [1, -1]) {
      quad(b, [at(0, 6), at(0, 2), at(side * 9, -5), at(side * 9, -1)], PAINT);
    }
  }
}

/**
 * Un tuyau par ces points (x, y, hauteur au-dessus du sable, rayon), d'un seul tenant : une
 * couronne en travers à chacun ; `color` : celle de chaque tronçon
 */
function tube(
  b: LowPolyBuilder,
  way: readonly (readonly number[])[],
  sides: number,
  color: (k: number, side: number) => string
) {
  const spine = way.map(
    ([x, y, z]) => new Vector3(x - WORM.x, WORM.y - y, SAND + z)
  );
  const rings = way.map(([, , , r], k) => {
    const along = spine[Math.min(k + 1, way.length - 1)]
      .clone()
      .sub(spine[Math.max(k - 1, 0)])
      .normalize();
    // (une couronne garde son haut en haut : elle ne vrille pas)
    const flat = new Vector3(-along.y, along.x, 0);
    const side = (
      flat.lengthSq() < 1e-6 ? flat.set(1, 0, 0) : flat
    ).normalize();
    const up = side.clone().cross(along);
    return Array.from({ length: sides }, (_, n): Vec => {
      const a = (n / sides) * Math.PI * 2;
      const p = spine[k]
        .clone()
        .addScaledVector(side, Math.cos(a) * r)
        .addScaledVector(up, Math.sin(a) * r);
      return [p.x, p.y, p.z];
    });
  });
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let n = 0; n < sides; n++) {
      const j = (n + 1) % sides;
      quad(
        b,
        [rings[k][n], rings[k][j], rings[k + 1][j], rings[k + 1][n]],
        color(k, n)
      );
    }
  }
}

/** L'œil, contre la joue : son milieu (carte), sa hauteur, son rayon */
export const EYE_R = 10;
export function eyeAt(side: number): { at: Vec; out: number } {
  const s = HEAD.crown + 14;
  const [x, y] = besideSpine(s, side * (girth(s) - 3));
  const [ox, oy] = besideSpine(s, side * (girth(s) + 10));
  return {
    at: [x - WORM.x, WORM.y - y, SAND + backZ(s) - 11],
    out: Math.atan2(-(oy - y), ox - x),
  };
}

/** Une calotte de rayon `r`, son pôle vers +x */
function cap(
  b: LowPolyBuilder,
  r: number,
  reach: number,
  colors: readonly string[]
) {
  const [rows, sides] = [4, 10];
  const at = (i: number, k: number): Vec => {
    const a = (reach * i) / rows;
    const t = (k / sides) * Math.PI * 2;
    return [
      Math.cos(a) * r,
      Math.sin(a) * Math.cos(t) * r,
      Math.sin(a) * Math.sin(t) * r,
    ];
  };
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < sides; k++) {
      quad(
        b,
        [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)],
        pick(colors, i)
      );
    }
  }
}

/** Le globe d'un œil : l'iris d'ambre, la pupille en fente ; le pôle vers +x */
export const eyeModel = () =>
  lowPoly((b) => {
    cap(b, EYE_R, Math.PI * 0.55, [EYE, EYE, "#fbe6b4", "#fbe6b4"]);
    const out = EYE_R + 0.25;
    for (const s of [1, -1]) {
      b.tri([out, 0, -6], [out, 0, 6], [out, s * 1.8, 0], DARK, true);
    }
  }, 31);

/** Sa paupière, un rien plus grande, un trait de cils au bord */
export const lidModel = () =>
  lowPoly((b) => {
    cap(b, EYE_R + 1.1, Math.PI * 0.53, [RIM[0], RIM[1], PLATE[2], PLATE[0]]);
    const r = EYE_R + 1.5;
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.26;
      b.tri(
        [Math.cos(a) * r, Math.sin(a) * r, -0.7],
        [Math.cos(a) * r, Math.sin(a) * r, 0.7],
        [Math.cos(a) * (r + 3.4), Math.sin(a) * (r + 3.4), -2.2],
        DARK,
        true
      );
    }
  }, 32);

/** Ce qui fait un visage : l'arcade, les naseaux, les barbillons étalés sur le sable, la bouche */
function face(b: LowPolyBuilder) {
  for (const side of [1, -1]) {
    // (l'arcade, au-dessus de l'œil, en dehors de ce qui se roule)
    const brow = [-24, -9, 8, 24].map((ds, k) => {
      const s = HEAD.crown + 14 + ds;
      const [x, y] = besideSpine(s, side * (girth(s) - 1));
      return [x, y, backZ(s) - [6, 1.5, 1.5, 6][k], [0.6, 3.4, 3.4, 0.6][k]];
    });
    tube(b, soften(brow, 3), 6, () => RIM[0]);
    // (un naseau : une fente sombre à plat)
    const nose = (v: number, ds: number): Vec => {
      const s = HEAD.tip - 52 + ds;
      const [x, y] = besideSpine(s, side * v);
      return here(x, y, SAND + backZ(s) + 0.22);
    };
    quad(b, [nose(9, -6), nose(14, -2), nose(13, 6), nose(8.5, 3)], DARK);
    // (la bouche, un long trait le long de la mâchoire)
    for (let k = 0; k < 7; k++) {
      const lip = (n: number, dz: number): Vec => {
        const s = HEAD.crown + 48 + n * 19;
        const [x, y] = besideSpine(s, side * (girth(s) * 1.03 + 0.8));
        return here(x, y, SAND + Math.max(1, backZ(s) * 0.36) + dz);
      };
      quad(
        b,
        [lip(k, -0.8), lip(k + 1, -0.8), lip(k + 1, 0.9), lip(k, 0.9)],
        DARK
      );
    }
    // (trois barbillons, de la lèvre au sable)
    for (const [n, long] of [62, 82, 54].entries()) {
      const s = HEAD.tip - 80 + n * 27;
      const way = [0, 0.3, 0.65, 1].map((t, k) => {
        const out = girth(s) * 0.72 + long * t;
        const [x, y] = besideSpine(s + t * 14 + n * 6 * t, side * out);
        return [x, y, [backZ(s) * 0.45, 12 - n * 2, 4, 0.8][k], 3.4 - 2.9 * t];
      });
      tube(b, soften(way, 4), 6, (k) =>
        k > 8 ? GLOW_SPOT : RIM[(k >> 1) % 2]
      );
    }
  }
}

function lantern(b: LowPolyBuilder, [x, y, z]: Vec, r: number) {
  b.prism([x, y, z - r * 1.3], [x, y, z + r * 1.1], r * 0.8, r, 6, LAMP);
  b.prism([x, y, z + r * 1.1], [x, y, z + r * 1.9], r * 1.2, r * 0.3, 6, IRON);
  b.prism([x, y, z - r * 1.7], [x, y, z - r * 1.3], r * 0.5, r * 0.9, 6, IRON);
  for (let k = 0; k < 6; k++) {
    const [a, e] = [k, k + 0.72].map((n) => (n / 6) * Math.PI * 2);
    const at = (t: number, h: number): Vec => [
      x + Math.cos(t) * r * 0.96,
      y + Math.sin(t) * r * 0.96,
      z + h * r,
    ];
    b.tri(at(a, -1.1), at(e, -1.1), at(e, 0.95), LAMP, true, true);
    b.tri(at(a, -1.1), at(e, 0.95), at(a, 0.95), LAMP, true, true);
  }
}

/** La queue dressée, son dard, sa grande lanterne */
function tail(b: LowPolyBuilder, far: boolean) {
  const way = far ? TAIL.filter((_, k) => k % 4 === 0) : TAIL;
  tube(b, way, far ? 5 : 10, (k, n) => {
    // (le ventre clair au creux de la courbe, un liseré à chaque écaille)
    if (!far && n > 5 && n < 9) {
      return pick(BELLY, k >> 1);
    }
    return !far && k % 2 ? pick(RIM, k >> 1) : pick(PLATE, k >> 1);
  });
  const { x, y, z } = TAIL_TIP;
  if (!far) {
    b.prism(here(x, y, SAND + z - 9), here(x, y, SAND + z), 0.5, 0.5, 4, ROPE);
  }
  lantern(b, here(x, y, SAND + z - 17), 5);
}

/** Les deux mâts au plus haut du dos, leur corde de fanions, la grande lanterne dessous */
function rigging(b: LowPolyBuilder, far: boolean) {
  const foot = SAND + ARCH.tall - 8;
  for (const [x, y, z] of MASTS) {
    b.prism(here(x, y, foot), here(x, y, z), 1.6, 1.1, 5, WOOD[0]);
    lantern(b, here(x, y, z + 4), 4);
  }
  const { x, y, z, r } = GREAT_LAMP;
  lantern(b, here(x, y, z), r);
  if (far) {
    return;
  }
  b.prism(here(x, y, z + r), here(x, y, z + 16), 0.6, 0.6, 4, IRON);
  const [[ax, ay, top], [bx, by]] = MASTS;
  const rope = (t: number): Vec =>
    here(ax + (bx - ax) * t, ay + (by - ay) * t, top - 4 - 26 * t * (1 - t));
  const cuts = 10;
  for (let k = 0; k < cuts; k++) {
    const [p, q] = [rope(k / cuts), rope((k + 1) / cuts)];
    b.prism(p, q, 0.35, 0.35, 3, ROPE);
    const low: Vec = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2] - 5];
    b.tri(p, q, low, pick(PENNANT, k), true);
  }
  // Une échelle de corde, du dos jusqu'au sable, du côté du campement
  const s = ARCH.from + ARCH.long / 2 + 58;
  const side = -1;
  const rung = (n: number, v: number): Vec => {
    const [px, py] = besideSpine(s + v, side * (girth(s) + 1.2));
    return here(px, py, SAND + n * 5);
  };
  const rungs = Math.floor(backZ(s) / 5) - 1;
  for (let n = 0; n < rungs; n++) {
    b.prism(rung(n, -3), rung(n, 3), 0.45, 0.45, 4, WOOD[n % 3]);
    for (const v of [-3, 3]) {
      b.prism(rung(n, v), rung(n + 1, v), 0.3, 0.3, 3, ROPE);
    }
  }
}

/** Les petites lanternes de ses flancs, chacune à son crochet */
function flankLamps(b: LowPolyBuilder) {
  for (const one of FLANK_LAMPS) {
    const [x, y, z] = flankLamp(one);
    const [hx, hy] = besideSpine(one[0], one[1] * (girth(one[0]) - 3));
    b.prism(here(hx, hy, z + 5.4), here(x, y, z + 4.4), 0.5, 0.4, 4, WOOD[1]);
    lantern(b, here(x, y, z), 1.9);
  }
}

/** Le Grand Dormeur tout entier (`far` : sa silhouette et ses mâts) */
export const wormModel = (far = false): BufferGeometry =>
  lowPoly(
    (b) => {
      body(b, far);
      tail(b, far);
      rigging(b, far);
      if (!far) {
        face(b);
        flankLamps(b);
      }
    },
    far ? 42 : 41
  );

// ---- Le campement ----

/** Une tente à deux pans rayés, ouverte devant ; son faîte le long de x, sa porte vers -y */
function tent(b: LowPolyBuilder, [main, stripe]: readonly [string, string]) {
  const [w, d, h] = [TENT.wide / 2, TENT.deep / 2, TENT.tall];
  const bands = 7;
  const at = (k: number, v: number, z: number): Vec => {
    const t = (k / bands) * 2 - 1;
    // (le faîte creuse entre ses mâts)
    return [t * w, v, z - (z > 8 ? 2.2 * (1 - t * t) : 0)];
  };
  for (let k = 0; k < bands; k++) {
    const color = k % 2 ? stripe : main;
    for (const s of [1, -1]) {
      quad(
        b,
        [at(k, 0, h), at(k + 1, 0, h), at(k + 1, s * d, 6), at(k, s * d, 6)],
        color
      );
    }
    // (le mur du fond, l'auvent de devant laissé ouvert)
    quad(
      b,
      [
        at(k, d, 6),
        at(k + 1, d, 6),
        at(k + 1, d + 1.5, -1),
        at(k, d + 1.5, -1),
      ],
      color
    );
    // (une frange devant)
    b.tri(
      at(k, -d, 6),
      at(k + 1, -d, 6),
      at(k + 0.5, -d - 0.4, 3.9),
      stripe,
      true
    );
  }
  for (const s of [1, -1]) {
    b.tri([s * w, 0, h], [s * w, d, 6], [s * w, -d, 6], stripe, true);
    quad(
      b,
      [
        [s * w, d, 6],
        [s * w, -d, 6],
        [s * (w + 1), -d, -1],
        [s * (w + 1), d, -1],
      ],
      main
    );
    b.prism([s * w, 0, -1], [s * w, 0, h + 3], 0.5, 0.4, 5, WOOD[0]);
    b.prism(
      [s * (w - 0.5), -d, -1],
      [s * (w - 0.5), -d, 6.2],
      0.4,
      0.4,
      4,
      WOOD[1]
    );
    // (les haubans)
    b.prism([s * w, 0, h + 2], [s * (w + 8), 0, 0], 0.15, 0.15, 3, ROPE);
  }
  // Dedans : un tapis, des coussins, une lampe
  quad(
    b,
    [
      [-w + 1, -d - 2, 0.35],
      [w - 1, -d - 2, 0.35],
      [w - 1, d, 0.35],
      [-w + 1, d, 0.35],
    ],
    stripe
  );
  b.blob([-5, 4, 1.2], 2.3, 1.4, main, 0.1);
  b.blob([1, 5, 1.2], 2.3, 1.4, CARPET[2], 0.1);
  b.blob([6, 3, 1.2], 2, 1.3, CARPET[3], 0.1);
  lantern(b, [0, 2, 7], 1.1);
}

/** Un tapis à losanges, à plat sur le sable */
function carpet(
  b: LowPolyBuilder,
  wide: number,
  deep: number,
  [main, line]: readonly [string, string]
) {
  const flat = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    color: string
  ) =>
    quad(
      b,
      [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
      ],
      color
    );
  flat(-wide, -deep, wide, deep, 0.3, main);
  flat(-wide + 1, -deep + 1, wide - 1, deep - 1, 0.42, line);
  flat(-wide + 1.8, -deep + 1.8, wide - 1.8, deep - 1.8, 0.54, main);
  for (const x of [-wide * 0.5, 0, wide * 0.5]) {
    const r = Math.min(wide * 0.2, deep * 0.55);
    quad(
      b,
      [
        [x - r, 0, 0.66],
        [x, -r, 0.66],
        [x + r, 0, 0.66],
        [x, r, 0.66],
      ],
      line
    );
  }
}

/** Un dromadaire (2,2 m à la bosse), sa tête vers +y ; son tapis de selle, ses ballots */
function camel(b: LowPolyBuilder, rests: boolean, n: number) {
  const coat = CAMEL[n % CAMEL.length];
  const down = rests ? 2.9 : 0;
  const z = (h: number) => h - down;
  b.prism([0, -2.7, z(4.7)], [0, 0.2, z(4.9)], 1.15, 1.55, 7, coat);
  b.prism([0, 0.2, z(4.9)], [0, 2.7, z(4.8)], 1.55, 1.05, 7, coat);
  b.blob([0, -0.3, z(6.2)], 1.25, 1.45, coat, 0.08);
  b.prism([0, 2.3, z(4.8)], [0, 3.9, z(5.5)], 0.85, 0.6, 6, coat);
  b.prism([0, 3.9, z(5.5)], [0, 4.3, z(7.6)], 0.6, 0.48, 6, coat);
  b.prism([0, 3.9, z(7.7)], [0, 5.8, z(7.3)], 0.6, 0.36, 6, coat);
  for (const s of [1, -1]) {
    b.tri(
      [s * 0.3, 4, z(8.1)],
      [s * 0.7, 4, z(8.1)],
      [s * 0.6, 3.8, z(8.9)],
      coat,
      true
    );
    b.box([s * 0.42, 4.6, z(7.6)], 0.2, 0.28, 0.28, 0, DARK);
    for (const y of [-2.1, 2.1]) {
      if (rests) {
        b.box([s * 1.1, y, 0], 0.8, 2.6, 0.9, 0, CAMEL[1]);
      } else {
        b.prism([s * 0.75, y, 0], [s * 0.7, y, 4.4], 0.34, 0.55, 5, coat);
      }
    }
    // (les ballots, de part et d'autre)
    b.box(
      [s * 1.95, -0.6, z(3.7)],
      1.1,
      2.4,
      1.9,
      0,
      n % 2 ? CARPET[2] : CARPET[3]
    );
  }
  b.prism([0, -2.7, z(5)], [0, -3.3, z(3)], 0.18, 0.12, 4, CAMEL[1]);
  // (la selle, de part et d'autre de la bosse)
  for (const y of [-1.9, 1.1]) {
    b.box([0, y, z(5.9)], 3, 1.2, 0.5, 0, CARPET[0]);
  }
}

/** Tout le campement, et les fanions de la ligne des caravanes */
export const campModel = (): BufferGeometry =>
  lowPoly((b) => {
    const set = (
      draw: () => void,
      x: number,
      y: number,
      turn: number,
      size = 1
    ) => {
      const from = b.vertexCount;
      draw();
      b.resize(from, size);
      place(b, from, x, y, meshZ(x, y), turn);
    };
    for (const { x, y, turn, size, look } of TENTS) {
      set(() => tent(b, CLOTH[look]), x, y, turn, size);
    }
    for (const [x, y, turn, wide, deep, k] of [
      [17_572, 13_834, 0.35, 11, 6, 0],
      [17_613, 13_830, -0.5, 10, 6, 1],
      [17_580, 13_785, 0.2, 9, 5.5, 2],
      [17_622, 13_790, -0.9, 9, 5, 3],
      [17_646, 13_826, 1.5, 9, 5, 0],
    ]) {
      set(() => carpet(b, wide, deep, CLOTH[k]), x, y, turn);
    }
    // Le feu : ses pierres, ses bûches, la théière qui chauffe à côté
    set(
      () => {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          b.blob(
            [Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0.5],
            1.1,
            0.9,
            pick(["#8c8078", "#7a6f68"], k)
          );
          if (k % 3 === 0) {
            b.prism(
              [Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0.4],
              [0, 0, 2.6],
              0.6,
              0.5,
              5,
              WOOD[1]
            );
          }
        }
        b.blob([5.8, 2.6, 1.2], 1.1, 1.1, "#c9a14a", 0.05);
        b.prism([6.6, 2.9, 1.2], [7.9, 3.4, 2.2], 0.25, 0.15, 4, "#c9a14a");
      },
      FIRE.x,
      FIRE.y,
      0
    );
    // Les perches, leur corde de lampions
    for (const [k, [x, y]] of POLES.entries()) {
      const z = meshZ(x, y);
      b.prism(
        here(x, y, z - 2),
        here(x, y, z + POLE_TALL),
        0.6,
        0.45,
        5,
        pick(WOOD, k)
      );
      lantern(b, here(x, y, z + POLE_TALL - 2.2), 1.2);
      const next = POLES[k + 1];
      if (!next) {
        continue;
      }
      const on = (t: number): Vec =>
        here(
          x + (next[0] - x) * t,
          y + (next[1] - y) * t,
          SAND + POLE_TALL - 0.6 - 13 * t * (1 - t)
        );
      for (let n = 0; n < 6; n++) {
        b.prism(on(n / 6), on((n + 1) / 6), 0.18, 0.18, 3, ROPE);
        if (n > 0) {
          const [px, py, pz] = on(n / 6);
          b.blob(
            [px, py, pz - 0.9],
            0.7,
            0.8,
            n % 2 ? LAMP : GLOW_SPOT,
            0,
            true
          );
        }
      }
    }
    for (const [n, { x, y, turn, rests }] of CAMELS.entries()) {
      set(() => camel(b, rests, n), x, y, turn);
    }
    for (const { x, y, turn, size, look } of [ZOHRA, ...NOMADS]) {
      set(() => villagerModel(b, look), x, y, turn, size);
    }
    // Des jarres, des caisses, des selles posées
    for (const [k, [x, y]] of [
      [17_628, 13_744],
      [17_633, 13_747],
      [17_571, 13_738],
      [17_514, 13_766],
      [17_517, 13_772],
      [17_676, 13_834],
      [17_681, 13_838],
    ].entries()) {
      set(
        () => {
          b.prism(
            [0, 0, 0],
            [0, 0, 2.2],
            1,
            1.7,
            7,
            pick(["#b8693f", "#a55c36", "#c67a4c"], k)
          );
          b.prism(
            [0, 0, 2.2],
            [0, 0, 4],
            1.7,
            0.8,
            7,
            pick(["#b8693f", "#a55c36", "#c67a4c"], k)
          );
          b.prism([0, 0, 4], [0, 0, 4.6], 0.8, 1.1, 7, "#8f4c2c");
        },
        x,
        y,
        k,
        1 + 0.35 * jitter(k, 2, 9)
      );
    }
    for (const k of CARAVAN.crests.keys()) {
      for (const [n, [x, y]] of crestFlags(k).entries()) {
        const z = meshZ(x, y);
        b.prism(
          here(x, y, z - 4),
          here(x, y, z + FLAG_TALL),
          1,
          0.7,
          5,
          WOOD[k % 3]
        );
        // (vers le dehors de la ligne : on les voit de face en arrivant)
        const out = n === 0 ? 1 : -1;
        const at = (u: number, h: number): Vec => {
          const [px, py] = [
            x + Math.sin(u * 0.3 + n) * 1.4 + u * 0.3,
            y + out * u,
          ];
          return here(px, py, z + h);
        };
        for (let c = 0; c < 4; c++) {
          const [u, v] = [c * 7, (c + 1) * 7];
          const wide = (t: number) => 6.5 * (1 - t / 28);
          quad(
            b,
            [
              at(u, 21 + wide(u)),
              at(v, 21 + wide(v)),
              at(v, 21 - wide(v)),
              at(u, 21 - wide(u)),
            ],
            c === 1 ? "#f7ecd0" : PENNANT[k]
          );
        }
      }
    }
  }, 43);

/** La flamme du feu ; la lanterne d'un fanion, allumée */
export const flameModel = () =>
  lowPoly((b) => {
    b.blob([0, 0, 3], 2.3, 3.4, FLAME[0], 0.3, true);
    b.blob([0.4, 0.2, 3], 1.4, 2.6, FLAME[1], 0.3, true);
    b.blob([-1, 0.6, 5], 0.9, 2.4, FLAME[2], 0.3, true);
  }, 44);
export const flagLampModel = () =>
  lowPoly((b) => lantern(b, [0, 0, 0], 2.6), 45);
