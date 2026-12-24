import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "../deep-builder";
import type { DeepModel, Dice, ModelSolid } from "../deep-models";
import {
  AQUEDUCT,
  FALLEN,
  SPIRAL,
  START_ARCH,
  WINDOW_TOWER,
} from "./city-course";

/**
 * Les bâtiments de la Cité engloutie : pierres par assises, bords rongés, arches et
 * coupoles cassées, chacun à sa façon. Un modèle est tourné vers +x (le sens de la
 * course), son sol à z = 0 (le fond, CITY_FLOOR).
 */

export const CITY_FLOOR = -235;
const up = (h: number) => h - CITY_FLOOR;

const STONE = [
  rgb("#cfd2bd"),
  rgb("#bcc6bd"),
  rgb("#d8cfb0"),
  rgb("#aebfc0"),
] as const;
const MOSS = rgb("#4f9f86");
const DEEP_MOSS = rgb("#3a7d78");
const CORAL = [rgb("#f07f8f"), rgb("#f2a65a"), rgb("#b98be0")] as const;
const GOLD = rgb("#e9b84c");
const GLOW = rgb("#7df6ea");
const AMBER = rgb("#ffd27a");
const DARK = rgb("#24404f");

const pick = <T>(dice: Dice, list: readonly T[]) =>
  list[Math.floor(dice() * list.length)];

/** Un bloc de pierre : jamais deux de la même teinte, l'algue gagne le bas et le haut */
function block(dice: Dice, tone: Rgb, high: number): Rgb {
  const moss = high < 0.12 ? 0.42 : high > 0.86 ? 0.36 : 0.06;
  return shade(
    blend(tone, dice() < 0.5 ? MOSS : DEEP_MOSS, moss * (0.4 + dice())),
    0.82 + dice() * 0.24
  );
}

interface Wall {
  from: readonly [number, number];
  to: readonly [number, number];
  z0: number;
  /** Son haut, de 0 à 1 le long du mur */
  top: (t: number) => number;
  thick: number;
  tone: Rgb;
  /** Percé là : [t, z] → vrai, pas de pierre */
  hole?: (t: number, z: number) => boolean;
  /** Une assise tous les tant de px, une pierre tous les tant */
  course?: number;
  stone?: number;
}

/** Un mur monté pierre à pierre, le haut rongé, ses trous ouverts */
function wall(b: DeepBuilder, dice: Dice, o: Wall) {
  const [ax, ay] = o.from;
  const dx = o.to[0] - ax;
  const dy = o.to[1] - ay;
  const long = Math.hypot(dx, dy);
  const ux = dx / long;
  const uy = dy / long;
  const course = o.course ?? 15;
  const cells = Math.max(1, Math.round(long / (o.stone ?? 17)));
  const tall = Math.max(...Array.from({ length: 9 }, (_, k) => o.top(k / 8)));
  const rows = Math.max(1, Math.ceil((tall - o.z0) / course));
  const half = o.thick / 2;
  const solid = (i: number, j: number) => {
    if (i < 0 || i >= cells || j < 0) {
      return false;
    }
    const t = (i + 0.5) / cells;
    const z = o.z0 + (j + 0.4) * course;
    return z < o.top(t) && !o.hole?.(t, z);
  };
  const p = (s: number, side: number, z: number): P3 => [
    ax + ux * s - uy * side,
    ay + uy * s + ux * side,
    z,
  ];
  const w = long / cells;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cells; i++) {
      if (!solid(i, j)) {
        continue;
      }
      const z0 = o.z0 + j * course;
      const open = !solid(i, j + 1);
      // (la dernière pierre d'une colonne : cassée, plus ou moins haute)
      const z1 = z0 + course * (open && dice() < 0.8 ? 0.45 + dice() * 0.5 : 1);
      const z2 = open ? z0 + course * (0.5 + dice() * 0.5) : z1;
      const s0 = i * w;
      const s1 = s0 + w;
      const tone = block(dice, o.tone, (j + 0.5) / rows);
      // (quelques pierres ressortent)
      const out = half + (dice() < 0.16 ? 1.6 : 0);
      const back = half + (dice() < 0.16 ? 1.6 : 0);
      b.quad(
        p(s0, -out, z0),
        p(s1, -out, z0),
        p(s1, -out, z2),
        p(s0, -out, z1),
        tone
      );
      b.quad(
        p(s1, back, z0),
        p(s0, back, z0),
        p(s0, back, z1),
        p(s1, back, z2),
        shade(tone, 0.95)
      );
      if (open) {
        b.quad(
          p(s0, -out, z1),
          p(s1, -out, z2),
          p(s1, back, z2),
          p(s0, back, z1),
          shade(blend(tone, MOSS, 0.4), 1.12)
        );
      }
      if (j > 0 && !solid(i, j - 1)) {
        b.quad(
          p(s0, back, z0),
          p(s1, back, z0),
          p(s1, -out, z0),
          p(s0, -out, z0),
          shade(tone, 0.62)
        );
      }
      if (!solid(i - 1, j)) {
        b.quad(
          p(s0, back, z0),
          p(s0, -out, z0),
          p(s0, -out, z1),
          p(s0, back, z1),
          shade(tone, 0.88)
        );
      }
      if (!solid(i + 1, j)) {
        b.quad(
          p(s1, -out, z0),
          p(s1, back, z0),
          p(s1, back, z2),
          p(s1, -out, z2),
          shade(tone, 0.88)
        );
      }
    }
  }
}

/** Un bouquet de coraux et d'algues accroché à la pierre */
function growth(
  b: DeepBuilder,
  dice: Dice,
  x: number,
  y: number,
  z: number,
  size: number
) {
  const tone = pick(dice, CORAL);
  const n = 3 + Math.floor(dice() * 3);
  for (let k = 0; k < n; k++) {
    const a = dice() * 6.28;
    const lean = 0.3 + dice() * 0.5;
    const high = size * (0.6 + dice() * 0.6);
    const ex = x + Math.cos(a) * high * lean;
    const ey = y + Math.sin(a) * high * lean;
    b.tube(
      [
        [x, y, z - 2],
        [(x + ex) / 2, (y + ey) / 2, z + high * 0.6],
        [ex, ey, z + high],
      ],
      [size * 0.16, size * 0.12, size * 0.07],
      4,
      shade(tone, 0.8 + dice() * 0.3)
    );
    b.ball(
      ex,
      ey,
      z + high,
      size * 0.13,
      size * 0.13,
      size * 0.13,
      5,
      shade(tone, 1.15),
      3
    );
  }
}

/** Une algue pendue, balancée */
function vine(
  b: DeepBuilder,
  dice: Dice,
  x: number,
  y: number,
  z: number,
  long: number
) {
  const w = 1.6 + dice() * 1.4;
  const turn = dice() * 3.14;
  const cx = Math.cos(turn) * w;
  const cy = Math.sin(turn) * w;
  const tone = shade(MOSS, 0.8 + dice() * 0.4);
  b.swaying(
    (_x, _y, at) => ((z - at) / long) * 0.5,
    () => {
      for (let k = 0; k < 3; k++) {
        const z0 = z - (long * k) / 3;
        const z1 = z - (long * (k + 1)) / 3;
        const s = k === 2 ? 0.15 : 0.9;
        b.quad(
          [x - cx, y - cy, z0],
          [x + cx, y + cy, z0],
          [x + cx * s, y + cy * s, z1],
          [x - cx * s, y - cy * s, z1],
          shade(tone, 1 - k * 0.1)
        );
        b.quad(
          [x + cx, y + cy, z0],
          [x - cx, y - cy, z0],
          [x - cx * s, y - cy * s, z1],
          [x + cx * s, y + cy * s, z1],
          shade(tone, 0.9 - k * 0.1)
        );
      }
    }
  );
}

/** Un arc de pierre dans le plan (y, z), épais de `thick` en x ; `gap` : claveaux tombés */
function arc(
  b: DeepBuilder,
  dice: Dice,
  o: {
    y: number;
    z: number;
    inner: number;
    outer: number;
    rise: number;
    thick: number;
    tone: Rgb;
    n?: number;
    gap?: (k: number) => boolean;
  }
) {
  const n = o.n ?? 11;
  const p = (k: number, r: number, x: number): P3 => {
    const a = Math.PI - (k / n) * Math.PI;
    return [x, o.y + Math.cos(a) * r, o.z + Math.sin(a) * r * o.rise];
  };
  const h = o.thick / 2;
  for (let k = 0; k < n; k++) {
    if (o.gap?.(k)) {
      continue;
    }
    const tone = shade(
      blend(o.tone, MOSS, dice() * 0.24),
      0.84 + (k % 2) * 0.12 + dice() * 0.08
    );
    const r1 = o.outer + (dice() < 0.3 ? 2.5 : 0);
    const [k0, k1] = [k + 0.04, k + 0.96];
    b.quad(
      p(k0, r1, -h),
      p(k1, r1, -h),
      p(k1, o.inner, -h),
      p(k0, o.inner, -h),
      tone
    );
    b.quad(
      p(k0, o.inner, h),
      p(k1, o.inner, h),
      p(k1, r1, h),
      p(k0, r1, h),
      tone
    );
    b.quad(
      p(k0, r1, h),
      p(k1, r1, h),
      p(k1, r1, -h),
      p(k0, r1, -h),
      shade(blend(tone, MOSS, 0.4), 1.12)
    );
    b.quad(
      p(k0, o.inner, -h),
      p(k1, o.inner, -h),
      p(k1, o.inner, h),
      p(k0, o.inner, h),
      shade(tone, 0.66)
    );
    b.quad(
      p(k0, r1, -h),
      p(k0, o.inner, -h),
      p(k0, o.inner, h),
      p(k0, r1, h),
      shade(tone, 0.9)
    );
    b.quad(
      p(k1, o.inner, -h),
      p(k1, r1, -h),
      p(k1, r1, h),
      p(k1, o.inner, h),
      shade(tone, 0.9)
    );
  }
}

/** Une colonne cannelée debout, plus ou moins entière */
function pillar(
  b: DeepBuilder,
  dice: Dice,
  x: number,
  y: number,
  z0: number,
  r: number,
  high: number,
  broken = false
) {
  const c = pick(dice, STONE);
  b.at({ x, y, z: z0, turn: dice() * 6 }, () => {
    b.box(0, 0, -3, r * 1.45, r * 1.45, 6, shade(blend(c, MOSS, 0.3), 0.9));
    b.lathe(
      [
        [r * 1.12, 3],
        [r, high * 0.3],
        [r * 0.95, high * 0.7],
        [r * 0.9, broken ? high : high - 5],
      ],
      9,
      (row, side) =>
        shade(blend(c, MOSS, row === 0 ? 0.36 : 0.08), side % 2 ? 0.8 : 1.04)
    );
    if (broken) {
      b.tri(
        [-r * 0.8, -r * 0.5, high],
        [r * 0.8, -r * 0.3, high],
        [r * 0.2, r * 0.5, high + r * 1.2],
        shade(c, 0.94)
      );
    } else {
      b.lathe(
        [
          [r * 0.92, high - 5],
          [r * 1.5, high - 1.5],
          [r * 1.5, high],
        ],
        9,
        shade(c, 1.06)
      );
    }
  });
}

/** Un cadre de lumière autour d'une ouverture, dans le plan (y, z) */
function frameLight(
  b: DeepBuilder,
  x: number,
  half: number,
  z0: number,
  z1: number,
  tone: Rgb
) {
  const w = 1.7;
  b.lit(1, () => {
    for (const side of [-1, 1]) {
      b.box(x, side * half, z0, 0.8, w, z1 - z0 - half * 0.42, tone);
    }
    b.box(x, 0, z0 - w, 0.8, half, w * 1.6, tone);
    const n = 8;
    for (let k = 0; k < n; k++) {
      const at = (j: number, r: number): P3 => {
        const a = Math.PI - (j / n) * Math.PI;
        return [
          x - 0.9,
          Math.cos(a) * r,
          z1 - half * 0.42 + Math.sin(a) * r * 0.42,
        ];
      };
      const far = (p: P3): P3 => [x + 0.9, p[1], p[2]];
      const [a, c, d, e] = [
        at(k, half - w),
        at(k + 1, half - w),
        at(k + 1, half + w),
        at(k, half + w),
      ];
      b.quad(e, d, c, a, tone);
      b.quad(far(a), far(c), far(d), far(e), tone);
      b.quad(a, c, far(c), far(a), tone);
    }
  });
}

// ---- L'arche du départ ----

const ARCH_SPAN = 57;
const ARCH_Z = up(START_ARCH.high) - 30;

const depart: DeepModel = {
  draw(b, dice) {
    for (const side of [-1, 1]) {
      const y = side * (ARCH_SPAN + 17);
      const tall = side < 0 ? 146 : 118;
      const tone = STONE[side < 0 ? 0 : 2];
      const s = 17;
      const corners: [number, number][] = [
        [-s, y - s],
        [s, y - s],
        [s, y + s],
        [-s, y + s],
      ];
      for (let k = 0; k < 4; k++) {
        wall(b, dice, {
          from: corners[k],
          to: corners[(k + 1) % 4],
          z0: -8,
          // (l'une a perdu son toit, l'autre son coin)
          top: (t) =>
            tall - (side < 0 ? 8 : 26) * Math.abs(Math.sin(t * 2.4 + k * 1.7)),
          thick: 5,
          tone,
          course: 13,
          stone: 12,
          hole: (t, z) =>
            k % 2 === 1 &&
            Math.abs(t - 0.5) < 0.2 &&
            z > tall * 0.52 &&
            z < tall * 0.74,
        });
      }
      b.box(0, y, -10, s + 6, s + 6, 15, shade(blend(tone, MOSS, 0.35), 0.86));
      b.box(0, y, ARCH_Z - 4, s + 4, s + 4, 5, shade(tone, 1.05));
      b.lit(0.95, () => {
        b.box(0, y, tall * 0.63 - 9, 3, 3, 18, AMBER);
      });
      growth(b, dice, -s - 3, y + side * 8, 4, 15);
      growth(b, dice, 6, y + side * (s - 2), tall - 20, 12);
      vine(b, dice, -s - 3, y - side * 6, tall * 0.8, 36);
      vine(b, dice, s + 3, y + side * 4, tall * 0.7, 30);
    }
    arc(b, dice, {
      y: 0,
      z: ARCH_Z,
      inner: ARCH_SPAN - 8,
      outer: ARCH_SPAN + 9,
      rise: 0.72,
      thick: 22,
      tone: STONE[0],
      n: 15,
      gap: (k) => k === 10,
    });
    // (la clef de voûte : un grand coquillage doré, un peu de travers)
    b.at({ x: -13, y: -2, z: ARCH_Z + 42, roll: 0.12 }, () => shell(b, 23));
    b.at({ x: 13, y: -2, z: ARCH_Z + 42, turn: Math.PI, roll: -0.12 }, () =>
      shell(b, 23)
    );
    for (const y of [-34, -14, 17, 33]) {
      vine(b, dice, 0, y, ARCH_Z + 30 - Math.abs(y) * 0.35, 13 + dice() * 9);
    }
    // La ligne : un damier de dalles, au fond, et ses deux bandes de lumière
    for (let i = -2; i < 2; i++) {
      for (let j = -7; j < 7; j++) {
        if (dice() < 0.06) {
          continue;
        }
        const c = (i + j) % 2 === 0 ? rgb("#f2efdc") : rgb("#2f4f63");
        const [x, y] = [i * 7 + 3.5, j * 7 + 3.5];
        const z = 9 + dice() * 0.7;
        b.quad(
          [x - 3.3, y - 3.3, z],
          [x + 3.3, y - 3.3, z],
          [x + 3.3, y + 3.3, z],
          [x - 3.3, y + 3.3, z],
          c
        );
      }
    }
    b.box(0, 0, -6, 17, 52, 14.6, shade(STONE[1], 0.85));
    b.lit(1, () => {
      for (const x of [-16.4, 16.4]) {
        b.box(x, 0, 8.6, 0.9, 50, 1.6, GLOW);
      }
    });
  },
  solids: [
    { x: 0, y: -(ARCH_SPAN + 17), r: 28, z0: -10, z1: 146, box: [19, 19, 0] },
    { x: 0, y: ARCH_SPAN + 17, r: 28, z0: -10, z1: 112, box: [19, 19, 0] },
    { x: 0, y: 0, r: 40, z0: ARCH_Z + 30, z1: ARCH_Z + 56, box: [11, 36, 0] },
  ],
};

/** Un éventail doré, dressé dans le plan (y, z), face à −x */
function shell(b: DeepBuilder, size: number) {
  const ribs = 9;
  const p = (k: number, r: number, x: number): P3 => {
    const a = Math.PI * (0.98 - (k / ribs) * 0.96);
    const w = r * (k === 0 || k === ribs ? 0.82 : 1);
    return [x, Math.cos(a) * w, Math.sin(a) * w];
  };
  b.lit(0.5, () => {
    for (let k = 0; k < ribs; k++) {
      const c = shade(GOLD, k % 2 ? 0.86 : 1.16);
      b.tri(p(k, 0, 0), p(k, size, -2), p(k + 0.5, size * 1.07, -5), c);
      b.tri(
        p(k, 0, 0),
        p(k + 0.5, size * 1.07, -5),
        p(k + 1, size, -2),
        shade(c, 0.85)
      );
    }
    b.ball(-3, 0, 1, 4, 5, 5, 7, GLOW, 5);
  });
}

// ---- La tour aux fenêtres ----

const TOWER_HALF = WINDOW_TOWER.half;
const SILL = up(WINDOW_TOWER.sill);
const LINTEL = up(WINDOW_TOWER.lintel);
const OPEN = WINDOW_TOWER.open;
const TOWER_TOP = LINTEL + 30;

const fenetres: DeepModel = {
  draw(b, dice) {
    const s = TOWER_HALF;
    const arched = (y: number, z: number) => {
      const side = Math.abs(y) / OPEN;
      return side < 1 && z > SILL && z < LINTEL - 13 * side * side;
    };
    const jag = (k: number) => (t: number) =>
      TOWER_TOP -
      5 -
      11 * Math.abs(Math.sin(t * 5.1 + k * 2.3)) -
      (k === 3 ? 14 * t : 0);
    // (l'avant et l'arrière, percés ; les côtés, deux petites fenêtres chacun)
    for (const x of [-s, s]) {
      wall(b, dice, {
        from: [x, -s],
        to: [x, s],
        z0: -10,
        top: jag(x < 0 ? 0 : 3),
        thick: 9,
        tone: STONE[1],
        course: 12.6,
        stone: 11.5,
        hole: (t, z) => arched((t - 0.5) * 2 * s, z),
      });
      frameLight(b, x - 5.4, OPEN, SILL + 1, LINTEL, x < 0 ? AMBER : GLOW);
      frameLight(b, x + 5.4, OPEN, SILL + 1, LINTEL, x < 0 ? AMBER : GLOW);
      // (un balcon, à moitié tombé)
      b.box(
        x + Math.sign(x) * 11,
        6,
        SILL - 7,
        7,
        26,
        4.5,
        shade(STONE[2], 0.94)
      );
      for (const y of [-14, 8, 28]) {
        b.box(
          x + Math.sign(x) * 8,
          y,
          SILL - 15,
          4,
          3,
          8,
          shade(STONE[2], 0.8)
        );
      }
    }
    for (const side of [-1, 1]) {
      wall(b, dice, {
        from: [-s, side * s],
        to: [s, side * s],
        z0: -10,
        top: jag(side + 2),
        thick: 9,
        tone: STONE[3],
        course: 16,
        stone: 15,
        hole: (t, z) =>
          Math.min(Math.abs(t - 0.3), Math.abs(t - 0.7)) < 0.09 &&
          ((z > SILL + 12 && z < SILL + 40) || (z > 40 && z < 74)),
      });
      b.lit(0.8, () => {
        for (const t of [-0.4, 0.4]) {
          b.box(t * s, side * (s - 3), 41, 6, 1, 32, shade(AMBER, 0.8));
        }
      });
    }
    // Le plancher où l'on passe, ses poutres
    b.box(
      0,
      0,
      SILL - 8,
      s - 4,
      s - 4,
      6.5,
      shade(STONE[0], 0.7),
      shade(blend(STONE[0], MOSS, 0.25), 0.9)
    );
    b.lit(0.9, () => {
      for (let k = -2; k <= 2; k++) {
        b.tri(
          [k * 16 - 5, -7, SILL - 1],
          [k * 16 + 5, 0, SILL - 1],
          [k * 16 - 5, 7, SILL - 1],
          GOLD
        );
      }
    });
    // Les quatre coins : des contreforts, des clochetons (il en manque un)
    for (const [k, [i, j]] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].entries()) {
      const [x, y] = [i * (s + 1), j * (s + 1)];
      b.box(
        x,
        y,
        -12,
        11,
        11,
        52 + k * 9,
        shade(blend(STONE[1], MOSS, 0.2), 0.88)
      );
      b.box(x, y, 40 + k * 9, 8, 8, 74 - k * 6, shade(STONE[1], 0.93));
      if (k !== 2) {
        b.lathe(
          [
            [8, TOWER_TOP - 22],
            [7, TOWER_TOP - 4],
            [9.5, TOWER_TOP - 2],
            [0, TOWER_TOP + 14 - k * 3],
          ],
          6,
          (row, one) =>
            shade(row === 2 ? DEEP_MOSS : STONE[0], one % 2 ? 0.86 : 1.02)
        );
      }
      growth(b, dice, x + i * 8, y + j * 8, 40 + k * 9, 13);
      vine(b, dice, x + i * 9, y, SILL - 6, 40 + dice() * 20);
    }
    for (let k = 0; k < 7; k++) {
      const side = k % 2 ? 1 : -1;
      vine(
        b,
        dice,
        side * (s + 6),
        (dice() - 0.5) * 80,
        TOWER_TOP - 20 - dice() * 14,
        16 + dice() * 18
      );
    }
  },
  solids: [
    ...[-1, 1].flatMap((x): ModelSolid[] => [
      {
        x: x * TOWER_HALF,
        y: 0,
        r: 50,
        z0: -20,
        z1: SILL - 2,
        box: [7, 50, 0],
      },
      {
        x: x * TOWER_HALF,
        y: 0,
        r: 50,
        z0: LINTEL - 3,
        z1: TOWER_TOP - 6,
        box: [5, 50, 0],
      },
      ...[-1, 1].map((y): ModelSolid => ({
        x: x * TOWER_HALF,
        y: y * (OPEN + 13),
        r: 16,
        z0: SILL - 8,
        z1: LINTEL,
        box: [5, 11, 0],
      })),
    ]),
    ...[-1, 1].map((y): ModelSolid => ({
      x: 0,
      y: y * (TOWER_HALF + 1),
      r: 58,
      z0: -20,
      z1: TOWER_TOP - 6,
      box: [TOWER_HALF + 8, 7, 0],
    })),
    {
      x: 0,
      y: 0,
      r: 60,
      z0: -20,
      z1: SILL - 2,
      box: [TOWER_HALF, TOWER_HALF, 0],
    },
  ],
};

// ---- La tour de l'horloge ----

const CLOCK_TOP = 208;

const horloge: DeepModel = {
  draw(b, dice) {
    const r = SPIRAL.tower;
    const sides = 14;
    // (le fût : des assises qui rétrécissent, quelques pierres tombées)
    const rows: [number, number][] = [
      [r + 7, -12],
      [r + 6, 12],
      [r, 18],
      [r - 1.5, 46],
      [r - 3, 74],
      [r - 4.5, 104],
      [r - 6, 134],
      [r - 7, 160],
      [r + 1, 166],
      [r + 1, 173],
      [r - 7, 174],
      [r - 8, 194],
    ];
    b.lathe(rows, sides, (row, side) => {
      const t = ((row * 5 + side * 3) % 7) / 7;
      if (row === 8 || row === 1) {
        return shade(STONE[2], 0.95 + t * 0.12);
      }
      return shade(
        blend(STONE[side % 3 === 0 ? 3 : 0], MOSS, row < 2 ? 0.34 : t * 0.2),
        0.8 + ((row + side) % 2) * 0.1 + t * 0.12
      );
    });
    // Les lucarnes, en vrille comme la descente
    for (let k = 0; k < 9; k++) {
      const a = Math.PI / 2 - (k / 9) * Math.PI * 2.5;
      const z = 150 - k * 14;
      b.at({ x: 0, y: 0, z, turn: a }, () => {
        const x = r - 3.2 - (z / 160) * 5;
        b.box(x + 1.2, 0, -2, 2.6, 6.5, 2.4, shade(STONE[2], 1.02));
        b.lit(1, () =>
          b.box(x + 0.6, 0, 1, 1.4, 4, 12, k % 3 === 1 ? GLOW : AMBER)
        );
        arc(b, dice, {
          y: 0,
          z: 13,
          inner: 4.2,
          outer: 7.2,
          rise: 1,
          thick: 3,
          tone: STONE[2],
          n: 5,
        });
      });
    }
    // L'escalier de pierre autour, qui s'interrompt : le même sens que la course
    const steps = 46;
    for (let k = 0; k < steps; k++) {
      if (k % 11 === 7 || (k > 26 && k < 31)) {
        continue;
      }
      const t = k / steps;
      const a = Math.PI / 2 - t * Math.PI * 2.5;
      const z = 164 - t * 156;
      b.at({ x: 0, y: 0, z, turn: a }, () => {
        const c = shade(blend(STONE[k % 3], MOSS, 0.18), 0.86 + (k % 2) * 0.12);
        const x = r + 3;
        b.box(x, 0, 0, 8.5, 6.6, 4, c);
        if (k % 4 === 0) {
          b.box(x + 7, 0, 4, 1, 1, 7, shade(STONE[2], 0.9));
        }
      });
    }
    // Les cadrans : une rose des marées, deux aiguilles arrêtées
    for (const [turn, tone] of [
      [Math.PI / 2 + 0.5, AMBER],
      [Math.PI + 0.3, GLOW],
      [-0.6, AMBER],
    ] as const) {
      b.at({ x: 0, y: 0, z: 0, turn }, () =>
        dial(b, r - 6.5, 184 - 22, 17, tone)
      );
    }
    // La couronne : une coupole dont il reste les côtes et trois quartiers
    const ribs = 8;
    const dome = (k: number, j: number, grow = 0): P3 => {
      const a = (k / ribs) * Math.PI * 2;
      const lat = (j / 4) * (Math.PI / 2) * 0.86;
      const d = Math.cos(lat) * (r - 7 + grow);
      return [
        Math.cos(a) * d,
        Math.sin(a) * d,
        194 + Math.sin(lat) * (24 + grow),
      ];
    };
    for (let k = 0; k < ribs; k++) {
      if (k !== 2 && k !== 5) {
        b.tube(
          [0, 1, 2, 3, 4].map((j) => dome(k, j)),
          [2.4, 2.2, 2, 1.8, 1.8],
          4,
          shade(GOLD, 0.92)
        );
      }
      for (let j = 0; j < 4; j++) {
        if ((k * 3 + j * 5) % 8 < 3) {
          const c = shade(DEEP_MOSS, 0.9 + ((k + j) % 2) * 0.25);
          b.quad(
            dome(k, j, -1),
            dome(k + 1, j, -1),
            dome(k + 1, j + 1, -1),
            dome(k, j + 1, -1),
            c
          );
          b.quad(
            dome(k, j + 1, -2),
            dome(k + 1, j + 1, -2),
            dome(k + 1, j, -2),
            dome(k, j, -2),
            shade(c, 0.6)
          );
        }
      }
    }
    b.lit(1, () => b.ball(0, 0, 202, 9, 9, 9, 8, AMBER, 6));
    // Les deux grands arcs-boutants, l'un entier, l'autre rompu
    for (const [turn, whole] of [
      [-Math.PI / 2 - 0.06, true],
      [-Math.PI * 0.78, false],
    ] as const) {
      b.at({ x: 0, y: 0, z: 0, turn }, () => buttress(b, dice, whole));
    }
    for (let k = 0; k < 10; k++) {
      const a = dice() * 6.28;
      vine(
        b,
        dice,
        Math.cos(a) * (r + 2),
        Math.sin(a) * (r + 2),
        164,
        20 + dice() * 26
      );
    }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + 0.4;
      growth(b, dice, Math.cos(a) * (r + 8), Math.sin(a) * (r + 8), 2, 17);
    }
  },
  solids: [
    { x: 0, y: 0, r: SPIRAL.tower + 9, z0: -20, z1: 172 },
    { x: 0, y: 0, r: SPIRAL.tower - 6, z0: 172, z1: CLOCK_TOP },
    { x: -10, y: -164, r: 9, z0: -20, z1: 172 },
    { x: -126, y: -104, r: 9, z0: -20, z1: 116 },
  ],
};

/** Un arc-boutant, de la tour à son pilier : la course passe dessous */
function buttress(b: DeepBuilder, dice: Dice, whole: boolean) {
  const far = 164;
  const top = whole ? 166 : 108;
  pillar(b, dice, far, 0, 0, 8, top + 6, !whole);
  const n = 12;
  const at = (t: number, low: number): P3 => {
    const x = SPIRAL.tower - 4 + (far - SPIRAL.tower + 4) * t;
    return [
      x,
      0,
      150 + Math.sin(t * Math.PI) * 24 - low + (whole ? 0 : -t * 12),
    ];
  };
  const last = whole ? n : 4;
  for (let k = 0; k < last; k++) {
    const [a, c] = [at(k / n, 0), at((k + 0.95) / n, 0)];
    const [e, f] = [at(k / n, 13), at((k + 0.95) / n, 13)];
    const tone = shade(blend(STONE[k % 3], MOSS, 0.15), 0.86 + (k % 2) * 0.12);
    const side = (p: P3, y: number): P3 => [p[0], y, p[2]];
    b.quad(side(e, -6), side(f, -6), side(c, -6), side(a, -6), tone);
    b.quad(side(a, 6), side(c, 6), side(f, 6), side(e, 6), tone);
    b.quad(
      side(a, -6),
      side(c, -6),
      side(c, 6),
      side(a, 6),
      shade(blend(tone, MOSS, 0.4), 1.1)
    );
    b.quad(side(e, 6), side(f, 6), side(f, -6), side(e, -6), shade(tone, 0.62));
    b.quad(side(c, -6), side(f, -6), side(f, 6), side(c, 6), shade(tone, 0.8));
    if (k % 3 === 1) {
      vine(b, dice, e[0], 0, e[2] + 1, 14 + dice() * 12);
    }
  }
}

/** Un cadran dressé, sa face vers +x */
function dial(b: DeepBuilder, x: number, z: number, r: number, tone: Rgb) {
  const n = 14;
  const p = (k: number, d: number, out: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [x + out, Math.cos(a) * d, z + Math.sin(a) * d];
  };
  for (let k = 0; k < n; k++) {
    b.quad(
      p(k, r, 0),
      p(k + 1, r, 0),
      p(k + 1, r, 5),
      p(k, r, 5),
      shade(STONE[2], 0.8)
    );
    b.quad(
      p(k, r, 5),
      p(k + 1, r, 5),
      p(k + 1, r - 3, 6),
      p(k, r - 3, 6),
      shade(GOLD, k % 2 ? 0.9 : 1.1)
    );
  }
  b.lit(0.85, () => {
    for (let k = 0; k < n; k++) {
      b.tri(
        [x + 5, 0, z],
        p(k, r - 3, 5),
        p(k + 1, r - 3, 5),
        shade(tone, k % 2 ? 0.72 : 0.92)
      );
    }
  });
  for (const [a, long, w] of [
    [2.2, r * 0.75, 1.4],
    [0.6, r * 0.5, 1.9],
  ]) {
    const [cy, cz] = [Math.cos(a), Math.sin(a)];
    b.quad(
      [x + 6.4, -cz * w, z + cy * w],
      [x + 6.4, cz * w, z - cy * w],
      [x + 6.4, cy * long + cz * w * 0.3, z + cz * long - cy * w * 0.3],
      [x + 6.4, cy * long - cz * w * 0.3, z + cz * long + cy * w * 0.3],
      DARK
    );
  }
}

// ---- La colonne géante tombée ----

const GIANT_LOW = up(FALLEN.low);
const GIANT_R = (FALLEN.high - FALLEN.low) / 2;

const colosse: DeepModel = {
  draw(b, dice) {
    const z = GIANT_LOW + GIANT_R;
    const n = 9;
    const line: P3[] = [];
    const radii: number[] = [];
    for (let k = 0; k <= n; k++) {
      line.push([
        Math.sin(k) * 0.6,
        -92 + (k / n) * 184,
        z + (k / n - 0.5) * 7,
      ]);
      radii.push(GIANT_R * (1.04 - (k / n) * 0.12));
    }
    b.tube(line, radii, 14, (k, side) =>
      shade(
        blend(
          STONE[k % 3 === 0 ? 2 : 0],
          MOSS,
          side > 2 && side < 7 ? 0.32 : 0.06
        ),
        side % 2 ? 0.78 : 1.04
      )
    );
    // (ses deux bagues dorées : on voit d'abord ce qu'il faut éviter)
    for (const y of [-34, 34]) {
      b.lit(0.9, () =>
        b.tube(
          [
            [0, y - 2.2, z + y * 0.02],
            [0, y + 2.2, z + y * 0.02],
          ],
          [GIANT_R + 1.6, GIANT_R + 1.6],
          14,
          GOLD
        )
      );
    }
    // Son chapiteau, cassé net ; ce qui la porte : un socle, un pan de mur
    b.at({ x: 0, y: 96, z: z + 3, roll: Math.PI / 2 - 0.05 }, () =>
      b.lathe(
        [
          [GIANT_R * 0.9, -4],
          [GIANT_R * 1.5, 7],
          [GIANT_R * 1.5, 13],
        ],
        12,
        (_r, side) => shade(STONE[2], side % 2 ? 0.88 : 1.04)
      )
    );
    b.box(0, -76, -10, 24, 21, 26, shade(blend(STONE[1], MOSS, 0.3), 0.86));
    b.box(3, -77, 16, 19, 17, GIANT_LOW - 15, shade(STONE[1], 0.92));
    for (const x of [-9, 9]) {
      wall(b, dice, {
        from: [x, 58],
        to: [x + 2, 100],
        z0: -8,
        top: (t) => GIANT_LOW + 6 + (t > 0.7 ? 16 : 0),
        thick: 12,
        tone: STONE[3],
        course: 13,
        stone: 13,
      });
    }
    growth(b, dice, 2, -58, z + GIANT_R - 2, 15);
    growth(b, dice, -3, 48, z + GIANT_R - 1, 18);
    growth(b, dice, -26, -80, 10, 15);
    for (const y of [-42, -20, 4, 26, 44]) {
      vine(b, dice, dice() * 8 - 4, y, GIANT_LOW + 2, 9 + dice() * 9);
    }
  },
  solids: [
    {
      x: 0,
      y: 0,
      r: 98,
      z0: GIANT_LOW - 2,
      z1: up(FALLEN.high) + 2,
      box: [GIANT_R - 2, 96, 0],
    },
    { x: 2, y: -77, r: 30, z0: -20, z1: GIANT_LOW, box: [22, 19, 0] },
    { x: 0, y: 80, r: 30, z0: -20, z1: GIANT_LOW, box: [16, 21, 0] },
  ],
};

// ---- L'aqueduc ----

const LONG = Math.hypot(
  AQUEDUCT.to.u - AQUEDUCT.from.u,
  AQUEDUCT.to.v - AQUEDUCT.from.v
);
const BAYS = 4;
const BAY = LONG / BAYS;
const SIDE = AQUEDUCT.half + 7;
const ARCH_UP = up(AQUEDUCT.arch);
const CANAL = up(AQUEDUCT.floor);
const CANAL_RIM = up(AQUEDUCT.rim);

const aqueduc: DeepModel = {
  draw(b, dice) {
    const x0 = -LONG / 2;
    for (let k = 0; k <= BAYS; k++) {
      const x = x0 + k * BAY;
      for (const side of [-1, 1]) {
        const y = side * SIDE;
        b.box(
          x,
          y,
          -14,
          8.5,
          8.5,
          26,
          shade(blend(STONE[1], MOSS, 0.34), 0.86)
        );
        b.box(
          x,
          y,
          12,
          6.5,
          6.5,
          ARCH_UP - 34,
          shade(STONE[(k + (side > 0 ? 1 : 0)) % 3], 0.92 + dice() * 0.1)
        );
        b.box(x, y, ARCH_UP - 24, 8.5, 8.5, 4, shade(STONE[2], 1.02));
        // (une lampe à chaque pilier, à la hauteur de qui passe dessous)
        b.lit(1, () =>
          b.box(x, y - side * 7.4, 30, 2, 1.2, 11, k % 2 ? GLOW : AMBER)
        );
        if (dice() < 0.6) {
          growth(b, dice, x + 7, y + side * 5, 8, 12);
        }
      }
      // Les arcs en travers, de pilier à pilier
      arc(b, dice, {
        y: 0,
        z: ARCH_UP - 22,
        inner: SIDE - 9,
        outer: SIDE + 1,
        rise: 0.6,
        thick: 11,
        tone: STONE[k % 3],
        n: 9,
      });
    }
    // Les arcs le long, un côté après l'autre : il en manque deux
    for (let k = 0; k < BAYS; k++) {
      for (const side of [-1, 1]) {
        if ((k === 1 && side > 0) || (k === 3 && side < 0)) {
          continue;
        }
        b.at(
          { x: x0 + (k + 0.5) * BAY, y: side * SIDE, z: 0, turn: Math.PI / 2 },
          () =>
            arc(b, dice, {
              y: 0,
              z: ARCH_UP - 20,
              inner: BAY / 2 - 8,
              outer: BAY / 2 - 1,
              rise: 0.9,
              thick: 9,
              tone: STONE[(k + 1) % 3],
              n: 7,
            })
        );
      }
    }
    // Le canal : son fond, ses bords, l'eau claire qui y file
    const parts = 11;
    for (let k = 0; k < parts; k++) {
      const x = x0 - 8 + ((k + 0.5) / parts) * (LONG + 16);
      const half = (LONG + 16) / parts / 2 - 0.15;
      const c = shade(blend(STONE[k % 4], MOSS, 0.12), 0.88 + dice() * 0.12);
      b.box(
        x,
        0,
        ARCH_UP,
        half,
        SIDE + 5,
        CANAL - ARCH_UP,
        c,
        shade(rgb("#6fc7cf"), 0.9 + (k % 2) * 0.1)
      );
      for (const side of [-1, 1]) {
        if ((k * 5 + (side > 0 ? 3 : 0)) % 9 === 4) {
          continue;
        }
        const high = CANAL_RIM - CANAL - (dice() < 0.3 ? 5 : 0);
        b.box(x, side * (SIDE + 1), CANAL, half, 4, high, shade(c, 1.04));
      }
    }
    b.lit(1, () => {
      for (const side of [-1, 1]) {
        b.box(
          0,
          side * (AQUEDUCT.half + 2.4),
          CANAL + 1,
          LONG / 2 + 6,
          0.8,
          2.2,
          GLOW
        );
      }
      // (les chevrons du courant, sur le fond du canal)
      for (let k = 0; k < 7; k++) {
        const x = x0 + 14 + k * (LONG / 7);
        b.tri(
          [x - 4, -13, CANAL + 0.5],
          [x + 9, 0, CANAL + 0.5],
          [x + 1, 0, CANAL + 0.5],
          GOLD
        );
        b.tri(
          [x + 1, 0, CANAL + 0.5],
          [x + 9, 0, CANAL + 0.5],
          [x - 4, 13, CANAL + 0.5],
          GOLD
        );
      }
    });
    for (let k = 0; k < 14; k++) {
      const side = k % 2 ? 1 : -1;
      vine(
        b,
        dice,
        x0 + dice() * LONG,
        side * (SIDE + 6),
        CANAL - 4,
        14 + dice() * 26
      );
    }
  },
  solids: [
    ...Array.from({ length: BAYS + 1 }, (_, k) => k).flatMap((k) =>
      [-1, 1].map((side): ModelSolid => ({
        x: -LONG / 2 + k * BAY,
        y: side * SIDE,
        r: 11,
        z0: -20,
        z1: ARCH_UP,
        box: [7.5, 7.5, 0],
      }))
    ),
    {
      x: 0,
      y: 0,
      r: LONG / 2 + 30,
      z0: ARCH_UP - 1,
      z1: CANAL,
      box: [LONG / 2 + 7, SIDE + 5, 0],
    },
    ...[-1, 1].map((side): ModelSolid => ({
      x: 0,
      y: side * (SIDE + 1),
      r: LONG / 2 + 10,
      z0: CANAL - 2,
      z1: CANAL_RIM - 3,
      box: [LONG / 2 + 7, 4, 0],
    })),
  ],
};

// ---- Les maisons, les coupoles, les obélisques ----

/** Une maison éventrée : des murs inégaux, des fenêtres noires, un étage qui pend */
const maison: DeepModel = {
  draw(b, dice) {
    const tone = pick(dice, STONE);
    const hx = 24 + dice() * 7;
    const hy = 19 + dice() * 6;
    const tall = 46 + dice() * 34;
    const wave = dice() * 6;
    const corners: [number, number][] = [
      [-hx, -hy],
      [hx, -hy],
      [hx, hy],
      [-hx, hy],
    ];
    const lost = Math.floor(dice() * 4);
    for (let k = 0; k < 4; k++) {
      const low = k === lost ? 0.4 : 1;
      wall(b, dice, {
        from: corners[k],
        to: corners[(k + 1) % 4],
        z0: -12,
        top: (t) => tall * low * (0.72 + 0.28 * Math.sin(wave + (k + t) * 2.1)),
        thick: 6,
        tone,
        course: 12,
        stone: 12,
        hole: (t, z) =>
          (k % 2 === 0
            ? Math.min(Math.abs(t - 0.26), Math.abs(t - 0.74)) < 0.12
            : Math.abs(t - 0.5) < 0.15) &&
          ((z > 14 && z < 30) ||
            (z > 48 && z < 64) ||
            (k === 0 && z < 30 && t < 0.5)),
      });
    }
    b.box(0, 0, -8, hx - 3, hy - 3, 9, shade(blend(tone, MOSS, 0.4), 0.7));
    // (le plancher de l'étage, il en reste un bout)
    b.at({ x: hx * 0.3, y: hy * 0.2, z: 36, lean: 0.12, roll: -0.08 }, () =>
      b.box(0, 0, 0, hx * 0.62, hy * 0.7, 3.5, rgb("#8a7a5c"))
    );
    if (dice() < 0.55) {
      b.lit(0.9, () =>
        b.box(-hx * 0.3, 0, 3, 3, 3, 8, dice() < 0.5 ? AMBER : GLOW)
      );
    }
    growth(b, dice, -hx - 5, hy * 0.4, 0, 15);
    growth(b, dice, hx * 0.5, -hy - 5, 0, 11);
    vine(b, dice, hx + 3.6, 0, tall * 0.6, 24);
    b.at({ x: -hx - 9, y: -hy * 0.7, z: 2, turn: dice() * 6, lean: 0.3 }, () =>
      b.box(0, 0, -2, 7, 5, 6, shade(tone, 0.86))
    );
  },
  solids: [{ x: 0, y: 0, r: 38, z0: -20, z1: 60, box: [30, 24, 0] }],
};

/** Une rotonde : des colonnes en rond, sa coupole crevée */
const rotonde: DeepModel = {
  draw(b, dice) {
    const r = 30;
    b.lathe(
      [
        [r + 9, -14],
        [r + 8, 3],
        [r + 3, 3.2],
        [r + 3, 7],
      ],
      16,
      (row, side) =>
        shade(blend(STONE[row % 3], MOSS, 0.25), 0.84 + (side % 2) * 0.08)
    );
    const n = 8;
    const fallen = Math.floor(dice() * n);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const down = k === fallen;
      pillar(
        b,
        dice,
        Math.cos(a) * r,
        Math.sin(a) * r,
        7,
        4,
        down ? 17 : 50,
        down
      );
    }
    const p = (k: number, j: number, inside = 0): P3 => {
      const a = (k / 16) * Math.PI * 2;
      const lat = (j / 5) * Math.PI * 0.5;
      const d = Math.cos(lat) * (r + 5 - inside);
      return [
        Math.cos(a) * d,
        Math.sin(a) * d,
        62 + Math.sin(lat) * (27 - inside),
      ];
    };
    const from = fallen * 2;
    for (let k = 0; k < 16; k++) {
      const near = Math.min((k - from + 16) % 16, (from - k + 16) % 16);
      const c = shade(
        blend(STONE[k % 2 ? 3 : 0], MOSS, 0.18),
        0.9 + (k % 2) * 0.1
      );
      if (near > 1) {
        b.quad(
          p(k, 0),
          p(k + 1, 0),
          [p(k + 1, 0)[0], p(k + 1, 0)[1], 56],
          [p(k, 0)[0], p(k, 0)[1], 56],
          shade(GOLD, 0.86)
        );
        b.quad(
          [p(k, 0)[0], p(k, 0)[1], 56],
          [p(k + 1, 0)[0], p(k + 1, 0)[1], 56],
          p(k + 1, 0),
          p(k, 0),
          shade(GOLD, 0.86)
        );
      }
      for (let j = 0; j < 5; j++) {
        if (near < 4 - j * 0.7 || (k * 7 + j * 3) % 13 === 5) {
          continue;
        }
        b.quad(p(k, j), p(k + 1, j), p(k + 1, j + 1), p(k, j + 1), c);
        b.quad(
          p(k, j + 1, 2),
          p(k + 1, j + 1, 2),
          p(k + 1, j, 2),
          p(k, j, 2),
          shade(c, 0.6)
        );
      }
    }
    b.lit(1, () => b.ball(0, 0, 16, 7, 7, 7, 8, GLOW, 5));
    b.lathe(
      [
        [9, 7],
        [5, 9],
        [4, 12],
        [7, 13],
      ],
      8,
      shade(STONE[2], 0.95)
    );
    growth(b, dice, r + 10, 6, 0, 16);
  },
  solids: [{ x: 0, y: 0, r: 35, z0: -20, z1: 90 }],
};

/** Un obélisque gravé, ses signes luisent ; un peu penché */
const obelisque: DeepModel = {
  draw(b, dice) {
    const high = 78 + dice() * 46;
    b.box(0, 0, -12, 13, 13, 17, shade(blend(STONE[1], MOSS, 0.3), 0.86));
    b.at(
      { x: 0, y: 0, z: 4, turn: dice() * 1.5, lean: (dice() - 0.5) * 0.14 },
      () => {
        b.at({ x: 0, y: 0, z: 0, turn: Math.PI / 4 }, () =>
          b.lathe(
            [
              [11.5, 0],
              [8, high],
              [0, high + 13],
            ],
            4,
            (row, side) =>
              row
                ? shade(GOLD, side % 2 ? 0.85 : 1.1)
                : shade(STONE[3], 0.84 + side * 0.07)
          )
        );
        b.lit(1, () => {
          for (let k = 0; k < 5; k++) {
            const z = high * (0.18 + k * 0.15);
            const half = 8.1 - (z / high) * 2.4;
            for (const side of [-1, 1]) {
              if (dice() < 0.2) {
                continue;
              }
              b.box(
                side * half,
                0,
                z,
                0.5,
                1 + dice() * 2.6,
                2 + dice() * 4,
                GLOW
              );
              b.box(
                0,
                side * half,
                z,
                1 + dice() * 2.6,
                0.5,
                2 + dice() * 4,
                GLOW
              );
            }
          }
        });
      }
    );
    growth(b, dice, 12, -11, 2, 10);
  },
  solids: [{ x: 0, y: 0, r: 13, z0: -20, z1: 88 }],
};

/** Des gradins et un pan de façade à trois arcades */
const facade: DeepModel = {
  draw(b, dice) {
    for (let k = 0; k < 3; k++) {
      b.box(
        -12 + k * 7,
        0,
        -12,
        12,
        48 - k * 5,
        15 + k * 5,
        shade(blend(STONE[k], MOSS, 0.3 - k * 0.07), 0.86)
      );
    }
    const arched = (y: number, z: number) =>
      [-28, 0, 28].some(
        (at) => Math.abs(y - at) < 9 && z < 52 - ((y - at) / 9) ** 2 * 8
      );
    wall(b, dice, {
      from: [10, -45],
      to: [10, 45],
      z0: 8,
      top: (t) =>
        58 +
        34 * Math.exp(-(((t - 0.36) / 0.24) ** 2)) -
        7 * Math.abs(Math.sin(t * 9)),
      thick: 8,
      tone: STONE[2],
      course: 10,
      stone: 9,
      hole: (t, z) =>
        arched((t - 0.5) * 90, z) || Math.hypot((t - 0.36) * 90, z - 70) < 7,
    });
    b.lit(0.9, () => b.ball(10, -12.6, 70, 2, 5, 5, 8, AMBER, 5));
    for (const y of [-42, -14, 14, 42]) {
      pillar(b, dice, -3, y, 14, 3.6, y > 30 ? 20 : 40, y > 30);
    }
    growth(b, dice, -22, 30, 2, 14);
    vine(b, dice, 5, -20, 62, 22);
    vine(b, dice, 5, 30, 50, 20);
  },
  solids: [
    { x: 6, y: 0, r: 48, z0: -20, z1: 62, box: [14, 46, 0] },
    { x: -12, y: 0, r: 48, z0: -20, z1: 6, box: [13, 47, 0] },
  ],
};

/** La bouche d'une colonne de bulles : un soupirail de pierre qui luit */
const soupirail: DeepModel = {
  draw(b, dice) {
    b.lathe(
      [
        [34, -10],
        [32, 3],
        [25, 6],
        [20, 1],
      ],
      12,
      (row, side) =>
        shade(blend(STONE[(row + side) % 3], MOSS, 0.2), 0.86 + dice() * 0.16),
      false
    );
    b.lit(1, () => {
      b.lathe(
        [
          [20, 0.8],
          [0, 0.4],
        ],
        12,
        (_row, side) => shade(GLOW, side % 2 ? 0.75 : 0.95),
        false
      );
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.28;
        b.box(Math.cos(a) * 28.5, Math.sin(a) * 28.5, 4, 1.8, 1.8, 4, AMBER);
      }
    });
    growth(b, dice, 30, 12, 0, 10);
  },
};

/** La Cité, dans le registre des modèles du fond (deep-places.ts) */
export const CITY_MODELS = {
  "cite-depart": depart,
  "cite-fenetres": fenetres,
  "cite-horloge": horloge,
  "cite-colosse": colosse,
  "cite-aqueduc": aqueduc,
  "cite-maison": maison,
  "cite-rotonde": rotonde,
  "cite-obelisque": obelisque,
  "cite-facade": facade,
  "cite-soupirail": soupirail,
} satisfies Record<string, DeepModel>;
