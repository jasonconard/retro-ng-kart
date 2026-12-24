import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { lowPoly, pick, quad } from "../progression/climb-models";
import { TINY_WORLD } from "../progression/shrink";
import {
  TINY_CIRCUIT,
  TINY_LOG,
  TINY_PETALS,
  TINY_PUDDLES,
  TINY_ROCKS,
  TINY_SHORTCUTS,
  TINY_TRACK,
  TRACK_HALF,
  type TinyPuddle,
  type TinyRock,
  fixed,
  fromTiny,
  onTrack,
  tinyHeight,
  trackGap,
} from "./tiny-course";

/**
 * Le circuit miniature dessiné (tiny-course.ts : les mêmes nombres) : x vers l'est, y vers
 * le nord, z la hauteur depuis TINY_BASE, dans le repère du tracé (posé à TINY_WORLD). Tout est grand comme vu d'une fourmi :
 * brins d'herbe, pâquerettes, cailloux, un rondin creux, une ficelle pour l'arrivée.
 */

export const TINY_BASE = 75;
/** La piste au-dessus du sol, comme les routes de l'île (chunks.ts ROAD_LIFT) */
const LIFT = 1.3;

const DIRT = ["#b58c58", "#ad8450", "#bd9562"];
const RIM = ["#8e6a40", "#977247"];
const BLADES = ["#4f9a3a", "#5cab41", "#468c36", "#6dbb4b"];
const STONE = ["#9a978f", "#8b8982", "#aaa79d"];
const BARK = ["#7a5232", "#6b4629", "#865c39"];
const WATER = "#7fc4e6";

/** Le sol dans le repère du tracé */
const level = (x: number, y: number): number => {
  const at = fromTiny(x, y);
  return (tinyHeight(at.x, at.y) - TINY_BASE) / TINY_WORLD;
};

const put = (x: number, y: number, up = 0): Vec => [
  x - TINY_CIRCUIT.x,
  TINY_CIRCUIT.y - y,
  level(x, y) + up,
];

/** La piste : un ruban bombé, ses bords rentrés dans la mousse */
function ribbon(b: LowPolyBuilder, step: number) {
  const n = TINY_TRACK.length;
  const across = [
    [-TRACK_HALF - 2.5, -0.6],
    [-TRACK_HALF + 1, LIFT],
    [0, LIFT + 0.12],
    [TRACK_HALF - 1, LIFT],
    [TRACK_HALF + 2.5, -0.6],
  ];
  const edge = (i: number, k: number): Vec => {
    const p = TINY_TRACK[i % n];
    const [off, up] = across[k];
    return put(p.x - p.dy * off, p.y + p.dx * off, up);
  };
  for (let i = 0; i < n; i += step) {
    const next = Math.min(n, i + step);
    for (let k = 1; k < across.length; k++) {
      const side = k === 1 || k === across.length - 1;
      quad(
        b,
        [edge(i, k - 1), edge(next, k - 1), edge(next, k), edge(i, k)],
        pick(side ? RIM : DIRT, i + k)
      );
    }
  }
}

/** Un ovale à plat sur la piste */
function oval(b: LowPolyBuilder, one: TinyPuddle, up: number, color: string) {
  const point = (k: number): Vec => {
    const a = (k / 12) * Math.PI * 2;
    const [t, o] = [Math.cos(a) * one.long, Math.sin(a) * one.half];
    return put(
      one.x + one.dx * t - one.dy * o,
      one.y + one.dy * t + one.dx * o,
      up
    );
  };
  for (let k = 0; k < 12; k++) {
    b.tri(put(one.x, one.y, up), point(k), point(k + 1), color);
  }
}

/** Un brin d'herbe : deux lames qui penchent */
function blade(b: LowPolyBuilder, one: TinyRock, k: number) {
  const [x, y, z] = put(one.x, one.y);
  const tall = 15 + fixed(k, 11) * 16;
  for (let j = 0; j < 2; j++) {
    const a = fixed(k, 12 + j) * Math.PI * 2;
    const lean = 4 + fixed(k, 14 + j) * 6;
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    const high = tall * (j ? 0.7 : 1);
    const low = one.r * 0.95;
    const mid: Vec = [
      x + cx * lean * 0.35,
      y + cy * lean * 0.35,
      z + high * 0.6,
    ];
    const tip: Vec = [x + cx * lean, y + cy * lean, z + high];
    const color = pick(BLADES, k + j);
    const side = (p: Vec, w: number): Vec => [
      p[0] - cy * w,
      p[1] + cx * w,
      p[2],
    ];
    const foot: Vec = [x, y, z - 1];
    b.tri(side(foot, -low), side(foot, low), side(mid, low * 0.7), color, true);
    b.tri(
      side(foot, -low),
      side(mid, low * 0.7),
      side(mid, -low * 0.7),
      color,
      true
    );
    b.tri(
      side(mid, -low * 0.7),
      side(mid, low * 0.7),
      tip,
      pick(BLADES, k + j + 1),
      true
    );
  }
}

/** Une pâquerette haute comme un arbre */
function daisy(b: LowPolyBuilder, one: TinyRock, k: number, petals: number) {
  const [x, y, z] = put(one.x, one.y);
  const tall = 34 + fixed(k, 21) * 22;
  const top: Vec = [
    x + fixed(k, 22) * 6 - 3,
    y + fixed(k, 23) * 6 - 3,
    z + tall,
  ];
  b.prism([x, y, z - 1], top, one.r * 0.8, one.r * 0.5, 5, "#5cab41");
  const pink = k % 3 === 0;
  for (let j = 0; j < petals; j++) {
    const a = (j / petals) * Math.PI * 2;
    const w = (Math.PI / petals) * 0.86;
    const ray = (t: number, r: number, up: number): Vec => [
      top[0] + Math.cos(t) * r,
      top[1] + Math.sin(t) * r,
      top[2] + up,
    ];
    const color = pink && j % 2 ? "#ffd3e2" : "#fffaf0";
    b.tri(ray(a, 2, 0.6), ray(a - w, 9, 2), ray(a, 12, 1.4), color, true);
    b.tri(ray(a, 2, 0.6), ray(a, 12, 1.4), ray(a + w, 9, 2), color, true);
  }
  b.blob([top[0], top[1], top[2] + 1], 3.4, 2.4, "#ffc93d", 0.05);
}

/** Les brins qui sont des pâquerettes : au bord, jamais dans les raccourcis */
const isDaisy = (one: TinyRock, k: number) =>
  one.kind === "stem" &&
  k % 11 === 0 &&
  trackGap(one.x, one.y) > TRACK_HALF + 7;

function log(b: LowPolyBuilder, sides: number) {
  const { half, thick, long, tall, dx, dy } = TINY_LOG;
  const point = (t: number, a: number, out: number): Vec => {
    const r = half + (out ? thick : 0);
    const off = Math.cos(a) * r;
    const [x, y] = [
      TINY_LOG.x + dx * t - dy * off,
      TINY_LOG.y + dy * t + dx * off,
    ];
    const ground = level(TINY_LOG.x + dx * t, TINY_LOG.y + dy * t);
    return [
      x - TINY_CIRCUIT.x,
      TINY_CIRCUIT.y - y,
      ground - 1 + Math.sin(a) * (tall + (out ? thick : 0)),
    ];
  };
  const parts = 4;
  for (let k = 0; k < sides; k++) {
    const [a0, a1] = [(k / sides) * Math.PI, ((k + 1) / sides) * Math.PI];
    for (let p = 0; p < parts; p++) {
      const [t0, t1] = [
        -long / 2 + (p * long) / parts,
        -long / 2 + ((p + 1) * long) / parts,
      ];
      for (const out of [0, 1]) {
        quad(
          b,
          [
            point(t0, a0, out),
            point(t1, a0, out),
            point(t1, a1, out),
            point(t0, a1, out),
          ],
          out
            ? pick(k > sides * 0.6 ? ["#6f9c47", "#7fae4e"] : BARK, k * 3 + p)
            : pick(["#4a2f1c", "#553722"], k + p)
        );
      }
    }
    for (const t of [-long / 2, long / 2]) {
      quad(
        b,
        [point(t, a0, 0), point(t, a0, 1), point(t, a1, 1), point(t, a1, 0)],
        pick(["#d9b98a", "#cfae7c"], k)
      );
    }
  }
}

/** L'arrivée : deux allumettes, une ficelle et ses fanions, une ligne de graines */
function finish(b: LowPolyBuilder) {
  const post = (side: number) => onTrack(0, side * (TRACK_HALF + 3));
  const [l, r] = [post(-1), post(1)];
  const tall = 17;
  for (const p of [l, r]) {
    b.prism(put(p.x, p.y, -1), put(p.x, p.y, tall), 0.9, 0.9, 4, "#e2c290");
    b.blob(put(p.x, p.y, tall + 1), 1.7, 2, "#d8412f", 0.05);
  }
  const flags = ["#d8412f", "#ffd23f", "#4a9bd0", "#fffaf0"];
  const count = 9;
  const line = (t: number, down = 0): Vec =>
    put(
      l.x + (r.x - l.x) * t,
      l.y + (r.y - l.y) * t,
      tall - Math.sin(t * Math.PI) * 2.5 - down
    );
  for (let k = 0; k < count; k++) {
    const [t0, t1] = [k / count, (k + 1) / count];
    b.tri(line(t0), line(t1), line((t0 + t1) / 2, 4), pick(flags, k), true);
  }
  for (let k = 0; k < 16; k++) {
    for (const row of [0, 1]) {
      const off = -TRACK_HALF + 2 + ((k + 0.5) / 16) * (TRACK_HALF * 2 - 4);
      const p = onTrack(row * 2.2 - 1.1, off);
      const at = put(p.x, p.y, LIFT + 0.1);
      b.box(at, 1.9, 2, 0.14, 0, (k + row) % 2 ? "#fffaf0" : "#3a2c22");
    }
  }
}

/** Tout près : la piste et ce qu'elle a de solide ; `near` faux : son modèle de loin */
export function tinyTrack(near: boolean): BufferGeometry {
  return lowPoly((b) => {
    ribbon(b, near ? 2 : 7);
    for (const one of TINY_PUDDLES) {
      if (near) {
        oval(
          b,
          { ...one, half: one.half + 1.2, long: one.long + 1.2 },
          LIFT + 0.16,
          "#80603a"
        );
      }
      oval(b, one, LIFT + 0.24, WATER);
    }
    for (const [k, one] of TINY_ROCKS.entries()) {
      if (one.kind === "stem") {
        if (isDaisy(one, k)) {
          daisy(b, one, k, near ? 9 : 5);
        } else if (near) {
          blade(b, one, k);
        }
      } else if (one.kind === "pebble") {
        b.blob(
          put(one.x, one.y, one.r * 0.45),
          one.r,
          one.r * 0.95,
          pick(STONE, k),
          near ? 0.12 : 0
        );
      }
    }
    log(b, near ? 9 : 4);
    if (near) {
      details(b);
    }
  }, 5);
}

function details(b: LowPolyBuilder) {
  finish(b);
  // Les racines : des nœuds qui se suivent, du bord vers la piste
  const roots = TINY_ROCKS.filter((one) => one.kind === "root");
  for (const [k, one] of roots.entries()) {
    b.blob(put(one.x, one.y, 0.6), one.r, one.r * 1.1, pick(BARK, k), 0.14);
    const next = roots[k + 1];
    if (next && Math.hypot(next.x - one.x, next.y - one.y) < 14) {
      b.prism(
        put(one.x, one.y, one.r * 0.6),
        put(next.x, next.y, next.r * 0.5),
        one.r * 0.8,
        next.r * 0.8,
        6,
        BARK[1]
      );
    }
  }
  // Les pétales qui lancent : une fleur rose à plat, une flèche dorée
  for (const petal of TINY_PETALS) {
    oval(b, petal, LIFT + 0.2, "#f79ac0");
    const tip = (t: number, o: number): Vec =>
      put(
        petal.x + petal.dx * t - petal.dy * o,
        petal.y + petal.dy * t + petal.dx * o,
        LIFT + 0.34
      );
    for (const t of [-4, 0]) {
      b.tri(
        tip(t + 4.5, 0),
        tip(t, -3.2),
        tip(t + 1.6, 0),
        "#fff0a0",
        true,
        true
      );
      b.tri(
        tip(t + 4.5, 0),
        tip(t + 1.6, 0),
        tip(t, 3.2),
        "#fff0a0",
        true,
        true
      );
    }
  }
  // Les raccourcis : de la terre tassée, et une feuille plantée à leur entrée
  for (const { a, b: end, half } of TINY_SHORTCUTS) {
    const l = Math.hypot(end.x - a.x, end.y - a.y);
    const [dx, dy] = [(end.x - a.x) / l, (end.y - a.y) / l];
    const edge = (t: number, o: number): Vec =>
      put(a.x + dx * t - dy * o, a.y + dy * t + dx * o, LIFT - 0.25);
    const parts = 14;
    for (let k = 0; k < parts; k++) {
      const [t0, t1] = [(k * l) / parts, ((k + 1) * l) / parts];
      const w = half - 1.2 + (k % 2) * 0.6;
      const v = half - 1.2 + ((k + 1) % 2) * 0.6;
      quad(
        b,
        [edge(t0, -w), edge(t1, -v), edge(t1, v), edge(t0, w)],
        pick(["#9c7a4c", "#947245"], k)
      );
    }
  }
  // Une coccinelle et un escargot regardent passer
  const lady = onTrack(120, TRACK_HALF + 9);
  b.blob(put(lady.x, lady.y, 2), 3.4, 2.8, "#d8412f", 0.03);
  b.blob(put(lady.x - 3.4, lady.y, 1.8), 1.5, 1.4, "#2a2030", 0);
  for (const [dx, dy] of [
    [0.8, 1.6],
    [0.8, -1.6],
    [-1, 1.5],
    [-1, -1.5],
  ]) {
    b.blob(put(lady.x + dx, lady.y + dy, 3.9), 0.65, 0.4, "#2a2030", 0);
  }
  const snail = onTrack(1130, TRACK_HALF + 11);
  b.prism(
    put(snail.x - 6, snail.y, 1.4),
    put(snail.x + 7, snail.y, 1.6),
    1.6,
    1.3,
    6,
    "#d9c49a"
  );
  b.blob(put(snail.x, snail.y, 5), 4.4, 4.2, "#c98a4b", 0.05);
  b.blob(put(snail.x + 0.4, snail.y + 0.4, 7.4), 2.6, 2.4, "#e0a86a", 0.05);
  for (const side of [-1, 1]) {
    b.prism(
      put(snail.x + 7, snail.y + side * 0.7, 2),
      put(snail.x + 8.6, snail.y + side * 1.6, 5),
      0.3,
      0.2,
      4,
      "#d9c49a"
    );
  }
}
