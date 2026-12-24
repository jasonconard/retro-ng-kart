import type { Point } from "../../models/point";
import type { Racer } from "../../models/racer";
import type { IslandSite } from "../island";
import {
  type HubRaceCourse,
  type HubRaceEntry,
  decodeRace,
} from "../race/hub-race-data";
import { SHRINK_FITS, TINY_WORLD as S } from "../progression/shrink";
import { TINY_HEIGHTS, TINY_HEIGHT_STEP } from "./tiny-heights";

/**
 * AU RAS DES PÂQUERETTES, la course du circuit miniature : une piste de terre battue dans
 * un coin de clairière, entre brins d'herbe géants, racines, cailloux et flaques. Tout le
 * monde y court rapetissé, la capacité est prêtée à tous (abilities.ts COURSE_NEEDS).
 *
 * Son repère : `u` vers l'est, `v` vers le sud (la carte), depuis TINY_CIRCUIT. Un tour
 * se mesure en px depuis la ligne d'arrivée (`s`), et de côté (`off`, vers la droite de
 * qui court). Tout est donné ici, la vue (tiny-course-view.ts) dessine les mêmes nombres.
 */

export const TINY_RACE = "tiny-race";
export const TINY_RACE_NAME = "Au ras des pâquerettes";

/**
 * Le tracé est mesuré dans son repère (autour du même milieu), puis posé sur l'île à
 * l'échelle TINY_WORLD : `inTiny` y mène un point de l'île, `fromTiny` en revient. Ce que
 * le jeu appelle (tinyGround, tinyRoad, onPetal, tinyBlocks, tinyHeight, tinyCourse,
 * tinySite) parle des points de l'île ; le reste, de ceux du repère.
 */
export const TINY_CIRCUIT = { x: 11_020, y: 8400, biome: "forest" } as const;

export const inTiny = (x: number, y: number): Point => ({
  x: TINY_CIRCUIT.x + (x - TINY_CIRCUIT.x) / S,
  y: TINY_CIRCUIT.y + (y - TINY_CIRCUIT.y) / S,
});
export const fromTiny = (x: number, y: number): Point => ({
  x: TINY_CIRCUIT.x + (x - TINY_CIRCUIT.x) * S,
  y: TINY_CIRCUIT.y + (y - TINY_CIRCUIT.y) * S,
});

/** La demi-largeur de la piste (px) */
export const TRACK_HALF = 17;

/** Le tracé, un tour lissé */
const PATH: readonly (readonly [number, number])[] = [
  [-40, 132],
  [40, 134],
  [125, 124],
  [182, 78],
  [172, 14],
  [112, -14],
  [56, 14],
  [6, 46],
  [-46, 24],
  [-46, -34],
  [8, -62],
  [80, -66],
  [158, -84],
  [186, -130],
  [140, -168],
  [54, -160],
  [-40, -146],
  [-130, -158],
  [-186, -122],
  [-180, -56],
  [-134, -8],
  [-124, 34],
  [-160, 58],
  [-192, 86],
  [-184, 124],
  [-140, 138],
  [-88, 132],
];
const LINE_STEP = 5;
/**
 * Les portes (px depuis la ligne d'arrivée, la dernière) : jamais entre l'entrée et la
 * sortie d'un raccourci, le prendre ne saute rien
 */
const CHECKPOINTS = [170, 330, 450, 610, 745, 1085, 1450, 1600, 0];

/** Un rond solide, sur la carte */
export interface TinyRock extends Point {
  r: number;
  /**
   * `stem` : un brin d'herbe (un kart à sa taille le couche) ; `pebble` : un caillou ;
   * `root` : un bout de racine ; `log` : une paroi du rondin
   */
  kind: "stem" | "pebble" | "root" | "log";
}

/** Un point de la piste : sa place, le sens de la course (unité) */
interface Spot extends Point {
  dx: number;
  dy: number;
}

/** Les cailloux et racines posés sur la piste : `s`, `off`, rayon */
const ON_TRACK: readonly (readonly [
  number,
  number,
  number,
  "pebble" | "root",
])[] = [
  [345, 12, 4.5, "pebble"],
  [470, -14, 5, "root"],
  [476, -8, 3.6, "root"],
  [480, -3, 2.6, "root"],
  [660, 13, 4.5, "pebble"],
  [1100, -11, 5, "pebble"],
  [1240, 14, 5, "root"],
  [1246, 8, 3.6, "root"],
  [1251, 3, 2.6, "root"],
  [1530, 12, 4.5, "pebble"],
];

/** Les flaques : `s`, `off`, demi-largeur, demi-longueur (la moitié de la piste au plus) */
const PUDDLES: readonly (readonly [number, number, number, number])[] = [
  [250, -9, 8, 16],
  [565, 9, 8, 15],
  [870, 8.5, 8, 18],
  [1320, 9, 8, 15],
];
/** Les pétales qui lancent, en ligne droite : `s`, `off`, demi-largeur, demi-longueur */
const PETALS: readonly (readonly [number, number, number, number])[] = [
  [40, 8, 6, 7],
  [705, -9, 6, 7],
];

/** Ce que la piste donne aux roues ; à côté, la mousse ; dans une flaque ; par un raccourci */
const GROUND = { track: 1, moss: 0.72, puddle: 0.6, shortcut: 0.9 } as const;
/** La mousse épaisse ne va pas plus loin de la piste (px) ; au-delà, le sol de l'île */
const MOSS_WIDE = 46;

export interface TinyPuddle extends Spot {
  half: number;
  long: number;
}

/** Un raccourci : tout droit de `a` à `b`, sa demi-largeur */
export interface TinyShortcut {
  id: "herbes" | "rondin";
  a: Point;
  b: Point;
  half: number;
}

/** Le tour lissé (Catmull-Rom) sur la carte, un point tous les LINE_STEP px environ */
function track(): Spot[] {
  const n = PATH.length;
  const fine: Point[] = [];
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((o) => PATH[(k + o + n) % n]);
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const [u, v] = [0, 1].map(
        (j) =>
          0.5 *
          (2 * b[j] +
            (c[j] - a[j]) * t +
            (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
            (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
      );
      fine.push({ x: TINY_CIRCUIT.x + u, y: TINY_CIRCUIT.y + v });
    }
  }
  const steps = fine.map((p, i) => {
    const q = fine[(i + 1) % fine.length];
    return Math.hypot(q.x - p.x, q.y - p.y);
  });
  const total = steps.reduce((sum, one) => sum + one, 0);
  const count = Math.round(total / LINE_STEP);
  const points: Point[] = [];
  let i = 0;
  let walked = 0;
  for (let k = 0; k < count; k++) {
    const want = (k * total) / count;
    while (walked + steps[i] < want) {
      walked += steps[i];
      i++;
    }
    const p = fine[i];
    const q = fine[(i + 1) % fine.length];
    const t = (want - walked) / (steps[i] || 1);
    points.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  }
  // (les virages arrondis : un petit kart braque large)
  for (let pass = 0; pass < 30; pass++) {
    const last = points.map((p) => ({ ...p }));
    for (const [k, p] of points.entries()) {
      const a = last[(k - 1 + count) % count];
      const b = last[(k + 1) % count];
      p.x = (a.x + last[k].x * 2 + b.x) / 4;
      p.y = (a.y + last[k].y * 2 + b.y) / 4;
    }
  }
  return points.map((p, k) => {
    const a = points[(k - 2 + count) % count];
    const b = points[(k + 2) % count];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { ...p, dx: (b.x - a.x) / l, dy: (b.y - a.y) / l };
  });
}

/** Le milieu de la piste, le tour entier */
export const TINY_TRACK: readonly Spot[] = track();
const COUNT = TINY_TRACK.length;
export const TINY_LAP = TINY_TRACK.reduce((sum, p, i) => {
  const q = TINY_TRACK[(i + 1) % COUNT];
  return sum + Math.hypot(q.x - p.x, q.y - p.y);
}, 0);
const PER = TINY_LAP / COUNT;

/** Le point de la piste à `s` px de la ligne, `off` px vers sa droite */
export function onTrack(s: number, off = 0): Spot {
  const k = ((s / PER) % COUNT) + (s < 0 ? COUNT : 0);
  const i = Math.floor(k) % COUNT;
  const p = TINY_TRACK[i];
  const q = TINY_TRACK[(i + 1) % COUNT];
  const t = k - Math.floor(k);
  return {
    x: p.x + (q.x - p.x) * t - p.dy * off,
    y: p.y + (q.y - p.y) * t + p.dx * off,
    dx: p.dx,
    dy: p.dy,
  };
}

const oval = ([s, off, half, long]: readonly [
  number,
  number,
  number,
  number,
]): TinyPuddle => ({ ...onTrack(s, off), half, long });
export const TINY_PUDDLES: readonly TinyPuddle[] = PUDDLES.map((one) =>
  oval(one)
);
export const TINY_PETALS: readonly TinyPuddle[] = PETALS.map((one) =>
  oval(one)
);

const at = (u: number, v: number): Point => ({
  x: TINY_CIRCUIT.x + u,
  y: TINY_CIRCUIT.y + v,
});
export const TINY_SHORTCUTS: readonly TinyShortcut[] = [
  // (par les hautes herbes, l'épingle du nord-est coupée)
  { id: "herbes", a: at(136, -76), b: at(134, -166), half: 5.5 },
  // (par le rondin creux, le virage du nord-ouest coupé)
  { id: "rondin", a: at(-112, -160), b: at(-168, -44), half: 6 },
];

/** Le rondin : son milieu, son sens, ses mesures ; ses parois sont des ronds serrés */
export const TINY_LOG = (() => {
  const { a, b } = TINY_SHORTCUTS[1];
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    dx: (b.x - a.x) / l,
    dy: (b.y - a.y) / l,
    half: 6.5,
    thick: 3,
    long: 52,
    tall: 12,
  };
})();

/** La distance d'un point au segment ab, et où il s'y projette (0..1) */
function segment(p: Point, a: Point, b: Point): { d: number; t: number } {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))
  );
  return { d: Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t), t };
}

/** La distance au milieu de la piste */
export function trackGap(x: number, y: number): number {
  let best = Infinity;
  for (const p of TINY_TRACK) {
    best = Math.min(best, (p.x - x) ** 2 + (p.y - y) ** 2);
  }
  return Math.sqrt(best);
}

/** Un tirage fixe dans [0, 1[ : le même décor chez tous */
export const fixed = (k: number, salt: number): number => {
  const v = Math.sin(k * 127.1 + salt * 311.7) * 43_758.5453;
  return v - Math.floor(v);
};

/** Tout ce qui arrête un kart, et les brins d'herbe */
export const TINY_ROCKS: readonly TinyRock[] = (() => {
  const out: TinyRock[] = ON_TRACK.map(([s, off, r, kind]) => {
    const { x, y } = onTrack(s, off);
    return { x, y, r, kind };
  });
  const { half, thick, long, dx, dy } = TINY_LOG;
  for (let t = -long / 2; t <= long / 2; t += 2.4) {
    for (const side of [-1, 1]) {
      const off = side * (half + thick / 2);
      out.push({
        x: TINY_LOG.x + dx * t - dy * off,
        y: TINY_LOG.y + dy * t + dx * off,
        r: thick / 2,
        kind: "log",
      });
    }
  }
  // (l'herbe : drue à l'intérieur des virages coupés, clairsemée autour de la piste)
  const free = (p: Point, r: number, gap: number) =>
    trackGap(p.x, p.y) > TRACK_HALF + r + 2 &&
    TINY_SHORTCUTS.every(
      ({ a, b, half: h }) => segment(p, a, b).d > h + r + 1
    ) &&
    out.every((one) => Math.hypot(one.x - p.x, one.y - p.y) > one.r + r + gap);
  const [grass] = TINY_SHORTCUTS;
  for (let k = 0; k < 500; k++) {
    const t = fixed(k, 1);
    const p = {
      x: grass.a.x + (grass.b.x - grass.a.x) * t + (fixed(k, 2) - 0.5) * 80,
      y: grass.a.y + (grass.b.y - grass.a.y) * t,
    };
    const r = 1.3 + fixed(k, 3) * 0.7;
    if (free(p, r, 3.4)) {
      out.push({ ...p, r, kind: "stem" });
    }
  }
  for (let k = 0; k < 900; k++) {
    const p = at((fixed(k, 4) - 0.5) * 520, (fixed(k, 5) - 0.5) * 440);
    const gap = trackGap(p.x, p.y);
    const pebble = k % 9 === 0;
    const r = pebble ? 3 + fixed(k, 6) * 4 : 1.3 + fixed(k, 6) * 0.9;
    if (gap < TRACK_HALF + 34 && free(p, r, pebble ? 10 : 7)) {
      out.push({ ...p, r, kind: pebble ? "pebble" : "stem" });
    }
  }
  return out;
})();

// ---- Le sol et les murs ----

const CELL = 24;
const cellKey = (i: number, j: number) => i * 4096 + j;
const cellOf = (value: number) => Math.floor(value / CELL);
const grid = new Map<number, { rocks: TinyRock[]; spots: Spot[] }>();
const cell = (i: number, j: number) => {
  const key = cellKey(i, j);
  let one = grid.get(key);
  if (!one) {
    one = { rocks: [], spots: [] };
    grid.set(key, one);
  }
  return one;
};
for (const rock of TINY_ROCKS) {
  cell(cellOf(rock.x), cellOf(rock.y)).rocks.push(rock);
}
for (const spot of TINY_TRACK) {
  cell(cellOf(spot.x), cellOf(spot.y)).spots.push(spot);
}

/** Le circuit tient dans ce rectangle autour de son milieu (px de l'île) */
export const TINY_REACH = { u: 262 * S, v: 222 * S } as const;
const near = (x: number, y: number) =>
  Math.abs(x - TINY_CIRCUIT.x) < TINY_REACH.u &&
  Math.abs(y - TINY_CIRCUIT.y) < TINY_REACH.v;

const inOval = (one: TinyPuddle, x: number, y: number) => {
  const [ox, oy] = [x - one.x, y - one.y];
  const along = (ox * one.dx + oy * one.dy) / one.long;
  const across = (-ox * one.dy + oy * one.dx) / one.half;
  return along * along + across * across < 1;
};

/** À quelle distance du milieu de la piste, cherché autour (Infinity : loin) */
function gapNear(x: number, y: number): number {
  let best = Infinity;
  const [ci, cj] = [cellOf(x), cellOf(y)];
  for (let i = ci - 2; i <= ci + 2; i++) {
    for (let j = cj - 2; j <= cj + 2; j++) {
      for (const p of grid.get(cellKey(i, j))?.spots ?? []) {
        best = Math.min(best, (p.x - x) ** 2 + (p.y - y) ** 2);
      }
    }
  }
  return Math.sqrt(best);
}

const inShortcut = (x: number, y: number) =>
  TINY_SHORTCUTS.some(
    ({ a, b, half }) => segment({ x, y }, a, b).d <= half + 1
  );

/** La part de vitesse du sol là (NaN : le sol de l'île) */
export function tinyGround(px: number, py: number): number {
  if (!near(px, py)) {
    return Number.NaN;
  }
  const { x, y } = inTiny(px, py);
  const gap = gapNear(x, y);
  if (gap <= TRACK_HALF) {
    return TINY_PUDDLES.some((one) => inOval(one, x, y))
      ? GROUND.puddle
      : GROUND.track;
  }
  if (inShortcut(x, y)) {
    return GROUND.shortcut;
  }
  return gap <= MOSS_WIDE ? GROUND.moss : Number.NaN;
}

/** Sur la piste ou un raccourci : une route, pour la course (l'aimant n'y vient pas) */
export const tinyRoad = (px: number, py: number): boolean => {
  if (!near(px, py)) {
    return false;
  }
  const { x, y } = inTiny(px, py);
  return gapNear(x, y) <= TRACK_HALF + 2 || inShortcut(x, y);
};

/** Le pétale sous (x, y), qui lance */
export const onPetal = (px: number, py: number): boolean => {
  if (!near(px, py)) {
    return false;
  }
  const { x, y } = inTiny(px, py);
  return TINY_PETALS.some((one) => inOval(one, x, y));
};

/** Au-dessus de cette hauteur sur le sol, un kart en l'air passe par-dessus (px) */
export const ROCK_TALL = 9;
/** Un kart à cette taille ou plus grand couche l'herbe */
const TRAMPLES = 0.7;
/** L'écart d'un kart à sa taille devant un caillou ; le petit frôle */
const SPAN = 2.5;

/** De combien (x, y) est enfoncé dans un caillou, pour un kart de cette taille */
export function rockDepth(x: number, y: number, size: number): number {
  let deep = -Infinity;
  const [ci, cj] = [cellOf(x), cellOf(y)];
  for (let i = ci - 1; i <= ci + 1; i++) {
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (const one of grid.get(cellKey(i, j))?.rocks ?? []) {
        if (one.kind !== "stem" || size < TRAMPLES) {
          deep = Math.max(
            deep,
            one.r + SPAN * size - Math.hypot(one.x - x, one.y - y)
          );
        }
      }
    }
  }
  return deep;
}

/** Le kart ne peut pas aller là (posé dans un caillou : il en sort toujours) */
export function tinyBlocks(racer: Racer, x: number, y: number): boolean {
  // (un kart à sa taille roule sur tout ça : le plus gros caillou lui fait un pixel)
  if (!near(x, y) || (racer.size ?? 1) > SHRINK_FITS) {
    return false;
  }
  const size = (racer.size ?? 1) / S;
  const to = inTiny(x, y);
  const from = inTiny(racer.x, racer.y);
  const deep = rockDepth(to.x, to.y, size);
  return (
    deep > 0 &&
    racer.h < tinyHeight(x, y) + ROCK_TALL * S &&
    deep > rockDepth(from.x, from.y, size) - 1e-6
  );
}

/** Le sol de l'île sous le circuit, relevé une fois (tiny-heights.ts), pour le dessin */
export function tinyHeight(x: number, y: number): number {
  const { u, v } = TINY_REACH;
  const cols = Math.ceil((2 * u) / TINY_HEIGHT_STEP) + 1;
  const rows = Math.ceil((2 * v) / TINY_HEIGHT_STEP) + 1;
  const i = Math.max(
    0,
    Math.min(cols - 1.001, (x - TINY_CIRCUIT.x + u) / TINY_HEIGHT_STEP)
  );
  const j = Math.max(
    0,
    Math.min(rows - 1.001, (y - TINY_CIRCUIT.y + v) / TINY_HEIGHT_STEP)
  );
  const [i0, j0] = [Math.floor(i), Math.floor(j)];
  const [fx, fy] = [i - i0, j - j0];
  const h = (a: number, b: number) => TINY_HEIGHTS[b * cols + a];
  return (
    (h(i0, j0) * (1 - fx) + h(i0 + 1, j0) * fx) * (1 - fy) +
    (h(i0, j0 + 1) * (1 - fx) + h(i0 + 1, j0 + 1) * fx) * fy
  );
}

// ---- La course ----

/** La place qu'un kart garde au bord de la piste et des cailloux (px) */
const KEEP = 4;
/** La ligne s'écarte d'un obstacle de tant de px par px de piste */
const EASE = 0.22;

/** Ce qui reste libre de la piste en chaque point : [de, à] de côté */
function corridors(): [number, number][] {
  const out = TINY_TRACK.map((): [number, number] => [
    -TRACK_HALF + KEEP,
    TRACK_HALF - KEEP,
  ]);
  const narrow = (s: number, off: number, half: number, long: number) => {
    for (const [i, one] of out.entries()) {
      const apart = Math.abs(
        ((i * PER - s + TINY_LAP * 1.5) % TINY_LAP) - TINY_LAP / 2
      );
      if (apart < long + 9) {
        if (off > 0) {
          one[1] = Math.min(one[1], off - half - KEEP);
        } else {
          one[0] = Math.max(one[0], off + half + KEEP);
        }
      }
    }
  };
  for (const [s, off, r] of ON_TRACK) {
    narrow(s, off, r, r);
  }
  for (const [s, off, half, long] of PUDDLES) {
    narrow(s, off, half - KEEP + 1, long);
  }
  // (resserrée peu à peu : la ligne contourne sans à-coup)
  for (const way of [1, -1]) {
    for (let k = 0; k < COUNT * 2; k++) {
      const i = (((way * k) % COUNT) + COUNT) % COUNT;
      const last = out[(i - way + COUNT) % COUNT];
      out[i][0] = Math.max(out[i][0], last[0] - PER * EASE);
      out[i][1] = Math.min(out[i][1], last[1] + PER * EASE);
    }
  }
  return out;
}

/** La ligne des adversaires : tendue comme un fil dans ce qui reste libre */
function racingOffsets(): { off: number; clearance: number }[] {
  const free = corridors();
  const offs = free.map(([from, to]) => Math.max(from, Math.min(to, 0)));
  const place = (i: number) => {
    const k = (i + COUNT) % COUNT;
    const p = TINY_TRACK[k];
    return { x: p.x - p.dy * offs[k], y: p.y + p.dx * offs[k] };
  };
  for (let pass = 0; pass < 260; pass++) {
    for (let i = 0; i < COUNT; i++) {
      const a = place(i - 3);
      const b = place(i + 3);
      const p = TINY_TRACK[i];
      const want =
        -((a.x + b.x) / 2 - p.x) * p.dy + ((a.y + b.y) / 2 - p.y) * p.dx;
      const [from, to] = free[i];
      // (pas toute la piste : une ligne qu'on peut suivre à plusieurs)
      const goal = Math.max(-9, Math.min(9, want));
      offs[i] = Math.max(from, Math.min(to, offs[i] + (goal - offs[i]) * 0.5));
    }
  }
  // (lissée une dernière fois)
  for (let pass = 0; pass < 12; pass++) {
    const last = [...offs];
    for (let i = 0; i < COUNT; i++) {
      const mean =
        (last[(i - 1 + COUNT) % COUNT] + last[i] * 2 + last[(i + 1) % COUNT]) /
        4;
      offs[i] = Math.max(free[i][0], Math.min(free[i][1], mean));
    }
  }
  return offs.map((off, i) => ({
    off,
    clearance: Math.max(3, Math.min(off - free[i][0], free[i][1] - off) + KEEP),
  }));
}

/** Le contour convexe des points, écarté de `margin` px (le dôme) */
function around(points: readonly Point[], margin: number): Point[] {
  const { x: cx, y: cy } = TINY_CIRCUIT;
  const ring = Array.from({ length: 24 }, (_, k) => {
    const a = (k / 24) * Math.PI * 2;
    const reach = Math.max(
      ...points.map((p) => (p.x - cx) * Math.cos(a) + (p.y - cy) * Math.sin(a))
    );
    return { d: reach + margin, a };
  });
  return ring.map((one, k) => {
    const two = ring[(k + 1) % ring.length];
    const det = Math.sin(two.a - one.a);
    return {
      x: cx + (one.d * Math.sin(two.a) - two.d * Math.sin(one.a)) / det,
      y: cy + (two.d * Math.cos(one.a) - one.d * Math.cos(two.a)) / det,
    };
  });
}

/** La grille : deux colonnes serrées, à la taille des karts */
const GRID = { first: 9, slot: 7, side: 6 };
/** Une porte dépasse la piste d'autant (px) ; franchie jusque plus loin */
const GATE_PAST = 3;
const SEAL_PAST = 16;

/** Le circuit, prêt à courir (HubService l'ajoute à ceux de races.json) */
export function tinyCourse(): HubRaceCourse {
  const line = racingOffsets().map(({ off, clearance }, i) => {
    const p = TINY_TRACK[i];
    return {
      ...fromTiny(p.x - p.dy * off, p.y + p.dx * off),
      clearance: clearance * S,
    };
  });
  const indexes = CHECKPOINTS.map((one) => Math.round(one / PER));
  const gate = (past: number) =>
    indexes.map((index) => {
      const { x, y, dx, dy } = TINY_TRACK[index];
      const half = TRACK_HALF + past;
      const a = fromTiny(x + dy * half, y - dx * half);
      const b = fromTiny(x - dy * half, y + dx * half);
      return [a.x, a.y, b.x, b.y];
    });
  const start = {
    ...TINY_TRACK[0],
    ...fromTiny(TINY_TRACK[0].x, TINY_TRACK[0].y),
  };
  const dome = around(TINY_TRACK, 48).map((p) => fromTiny(p.x, p.y));
  const xs = dome.map((p) => p.x);
  const ys = dome.map((p) => p.y);
  const entry: HubRaceEntry = {
    id: TINY_RACE,
    name: TINY_RACE_NAME,
    start: {
      x: start.x,
      y: start.y,
      direction: ((Math.atan2(start.dx, start.dy) * 180) / Math.PI + 360) % 360,
    },
    grid: Array.from({ length: 8 }, (_, k) => {
      const p = onTrack(
        -(GRID.first + GRID.slot * k),
        k % 2 ? GRID.side : -GRID.side
      );
      const at = fromTiny(p.x, p.y);
      return [at.x, at.y];
    }),
    checkpoints: gate(GATE_PAST),
    gates: gate(SEAL_PAST),
    line: line.flatMap((p) => [p.x, p.y]),
    clearance: line.map((p) => p.clearance),
    checkpointIndexes: indexes,
    music: "assets/m4a/pixel-speedster.m4a",
    musicVolume: 0.5,
    dome: dome.flatMap((p) => [p.x, p.y]),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
  const course = decodeRace(entry);
  if (!course) {
    throw new Error("circuit miniature : tracé refusé");
  }
  // (les adversaires le voient en grand : les distances de leur conduite sont en px)
  const { points, clearance, checkpointIndexes } = course.racingLine;
  course.racingLine.grown = {
    unit: S,
    line: {
      points: points.map((p) => ({ x: p.x / S, y: p.y / S })),
      clearance: clearance.map((one) => one / S),
      checkpointIndexes,
    },
  };
  return course;
}

/** Son arche, au sud de la piste (px de l'île), à la taille d'un grand kart */
const ARCH_AWAY = 55;
export function tinySite(): IslandSite {
  const { x, y } = TINY_CIRCUIT;
  return {
    id: TINY_RACE,
    name: TINY_RACE_NAME,
    kind: "race",
    unsigned: true,
    x,
    y: y + ARCH_AWAY,
    h: tinyHeight(x, y + ARCH_AWAY),
    archWay: [0, -1, 26],
  };
}
