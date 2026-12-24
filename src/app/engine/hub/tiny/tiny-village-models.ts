import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { TINY_TALL, type TinyFolk } from "./tiny-folk";
import { LAMPS, ROUND_START } from "./tiny-round";
import {
  TINY_HOUSES,
  TINY_VILLAGE,
  type TinyHouse,
  capTop,
} from "./tiny-village";

/**
 * Chapeau-Bas dessiné (tiny-village.ts : les mêmes nombres), dans son repère : x vers la
 * droite de qui entre (−u), y vers le fond, z au-dessus de `base`. Low-poly, une couleur
 * par facette, dans la matière des îlots. Le dehors (chapeau, pied, rempart) se voit de
 * loin ; le dedans (maisons, lampions, habitants) seulement de près.
 */

const V = TINY_VILLAGE;
/** Le sol dessiné juste au-dessus de celui de l'île */
export const FLOOR_UP = 1.3;
const ROOT = 6;

const CAP = ["#d2452f", "#c43c29", "#dd5338", "#b93526"];
const GILLS = ["#f3d6a0", "#e9c48a", "#f7e0b4"];
const PALE = "#fff3d2";
const STALK = ["#efe0c2", "#e4d2b0", "#f6ead0"];
const MOSS = ["#6f9c47", "#7fae4e", "#638d3f"];
const EARTH = ["#7c5a3a", "#8a6542", "#6e4f32"];
const WARM = "#ffd98a";
const DOOR = "#6b3f24";
const WOOD = "#7d5532";

const SIDES = 28;
/** Le rempart : sa crête */
const CREST = 15;

/** Un point du village dans le repère du dessin */
const at = (u: number, v: number, z = 0): Vec => [-u, v, z];
const round = (k: number, sides: number, r: number, z: number): Vec => {
  const a = (k / sides) * Math.PI * 2;
  return [Math.sin(a) * r, Math.cos(a) * r, z];
};

/** Une rangée de facettes entre deux anneaux */
function ring(
  b: LowPolyBuilder,
  sides: number,
  low: (k: number) => Vec,
  high: (k: number) => Vec,
  color: (k: number) => string
) {
  for (let k = 0; k < sides; k++) {
    quad(b, [low(k), low(k + 1), high(k + 1), high(k)], color(k));
  }
}

/** Le chapeau : son bombé tacheté, son dessous de lamelles */
function cap(b: LowPolyBuilder, sides: number, near: boolean) {
  const radii = near ? [0, 22, 44, 63, 77, V.cap] : [0, 40, 70, V.cap];
  const top = (r: number) => capTop(r) - V.base;
  for (let i = 1; i < radii.length; i++) {
    const [r0, r1] = [radii[i - 1], radii[i]];
    ring(
      b,
      sides,
      (k) => round(k, sides, r1, top(r1)),
      (k) => round(k, sides, r0, top(r0)),
      (k) => pick(CAP, k * 3 + i * 5)
    );
  }
  const under = V.brim + (near ? 5 : 0);
  ring(
    b,
    sides,
    (k) => round(k, sides, 4, under),
    (k) => round(k, sides, V.cap - 6, V.brim - 3),
    (k) => pick(GILLS, k)
  );
  ring(
    b,
    sides,
    (k) => round(k, sides, V.cap - 6, V.brim - 3),
    (k) => round(k, sides, V.cap, V.brim),
    () => CAP[3]
  );
  // (ses taches claires, à plat sur le bombé)
  const spots = near ? 17 : 9;
  for (let k = 0; k < spots; k++) {
    const a = k * 2.4;
    const r = 12 + ((k * 37) % 62);
    const size = 5 + ((k * 7) % 5);
    const middle: Vec = [Math.sin(a) * r, Math.cos(a) * r, top(r) + 1];
    const edge = (j: number): Vec => {
      const t = (j / 6) * Math.PI * 2;
      const x = middle[0] + Math.cos(t) * size;
      const y = middle[1] + Math.sin(t) * size;
      return [x, y, top(Math.min(V.cap, Math.hypot(x, y))) + 0.5];
    };
    for (let j = 0; j < 6; j++) {
      b.tri(middle, edge(j), edge(j + 1), PALE);
    }
  }
}

/** Le rempart de terre et de mousse, ouvert à l'entrée, ses racines jusqu'au chapeau */
function rampart(b: LowPolyBuilder, sides: number, near: boolean) {
  const lane = V.gate + 1.6;
  // (l'entrée est vers −v : l'anneau part de son bord et finit à l'autre)
  const edge = (k: number, r: number, z: number): Vec => {
    const open = Math.asin(lane / r);
    const a = Math.PI + open + (k / sides) * (Math.PI * 2 - open * 2);
    return [Math.sin(a) * r, Math.cos(a) * r, z];
  };
  const crest = (k: number) =>
    CREST + (k % sides === 0 ? 0 : jitter(k, 1, 4) * 1.6);
  const strips: [
    (k: number) => Vec,
    (k: number) => Vec,
    (k: number) => string,
  ][] = [
    [
      (k) => edge(k, V.outer + 1, -ROOT),
      (k) => edge(k, V.outer, 7),
      (k) => pick(EARTH, k),
    ],
    [
      (k) => edge(k, V.outer, 7),
      (k) => edge(k, V.outer - 4, crest(k)),
      (k) => pick(MOSS, k),
    ],
    [
      (k) => edge(k, V.outer - 4, crest(k)),
      (k) => edge(k, V.inner + 2, crest(k) - 1),
      (k) => pick(MOSS, k + 1),
    ],
    [
      (k) => edge(k, V.inner + 2, crest(k) - 1),
      (k) => edge(k, V.inner, -1),
      (k) => pick(EARTH, k + 1),
    ],
  ];
  for (const [low, high, color] of near ? strips : strips.slice(0, 3)) {
    ring(b, sides, low, high, color);
  }
  // Le passage : ses deux flancs, son linteau
  const [y0, y1] = [-V.outer - 1, -V.inner + 1];
  for (const side of [-1, 1]) {
    b.box(
      [side * (lane - 0.8), (y0 + y1) / 2, -1],
      1.6,
      y1 - y0,
      V.gateTall + FLOOR_UP + 1,
      0,
      EARTH[2]
    );
  }
  b.box(
    [0, (y0 + y1) / 2, V.gateTall + FLOOR_UP],
    lane * 2,
    y1 - y0,
    CREST - V.gateTall - FLOOR_UP - 1,
    0,
    MOSS[2]
  );
  // Les racines, du rempart au chapeau : la lumière passe entre elles
  const roots = near ? 22 : 11;
  for (let k = 0; k < roots; k++) {
    const a = Math.PI + ((k + 0.5) / roots) * Math.PI * 2;
    const lean = jitter(k, 3, 8) * 0.07;
    b.prism(
      [Math.sin(a) * 63, Math.cos(a) * 63, CREST - 4],
      [Math.sin(a + lean) * 68, Math.cos(a + lean) * 68, V.brim + 1],
      1.7,
      1.1,
      near ? 5 : 3,
      pick(["#8a6846", "#7a5a3b", "#98754f"], k)
    );
  }
  if (!near) {
    return;
  }
  // Le cadre de la porte, son enseigne, ses deux lanternes
  const y = y0 - 0.4;
  for (const side of [-1, 1]) {
    b.prism(
      [side * (V.gate + 0.7), y, -1],
      [side * (V.gate + 0.5), y, V.gateTall + 2.6],
      0.9,
      0.8,
      6,
      WOOD
    );
    b.blob([side * (V.gate + 0.7), y - 1.4, 6.4], 1, 1.3, WARM, 0.05, true);
  }
  b.prism(
    [-V.gate - 2.4, y, V.gateTall + 2.4],
    [V.gate + 2.4, y, V.gateTall + 2.4],
    0.9,
    0.9,
    6,
    WOOD
  );
  b.box([0, y - 1, V.gateTall + 3.4], 9, 0.6, 3.2, 0, "#e9d3a0");
  b.box([0, y - 1.4, V.gateTall + 5], 6.4, 0.4, 0.5, 0, DOOR);
  b.box([0, y - 1.4, V.gateTall + 4.1], 4.4, 0.4, 0.4, 0, DOOR);
}

/** Le dehors du village : `near`, de près ; sinon son modèle de loin */
export function villageShell(near: boolean): BufferGeometry {
  return lowPoly((b) => {
    const sides = near ? SIDES : 14;
    cap(b, sides, near);
    rampart(b, near ? 36 : 14, near);
    // Le pied, et de loin la lumière qui sort sous le chapeau
    b.prism([0, 6, -2], [0, 2, V.brim + 5], 10, 8, near ? 12 : 7, STALK[0]);
    if (!near) {
      ring(
        b,
        sides,
        (k) => round(k, sides, V.inner, CREST - 2),
        (k) => round(k, sides, V.inner, V.brim),
        () => "#d9a65c"
      );
    }
  }, 11);
}

/** Une porte et sa fenêtre allumée, tournées vers le milieu de la place */
function front(b: LowPolyBuilder, one: TinyHouse, r: number, foot: number) {
  const from = b.vertexCount;
  b.box([0, r, foot], 2.6, 0.7, 3.8, 0, DOOR);
  b.box([0, r + 0.2, foot + 3.8], 3.2, 0.9, 0.5, 0, WOOD);
  b.blob([0.8, r + 0.5, foot + 1.8], 0.2, 0.2, WARM, 0, true);
  for (const side of [-1, 1]) {
    const a = side * 0.72;
    const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
    b.box([x, y, foot + 2.3], 1.8, 1, 1.8, -a, WOOD);
    const [lx, ly] = [Math.sin(a) * (r + 0.58), Math.cos(a) * (r + 0.58)];
    const [cx, cy] = [Math.cos(a) * 0.65, -Math.sin(a) * 0.65];
    for (const [p, q] of [
      [-1, 1],
      [1, -1],
    ]) {
      b.tri(
        [lx + cx * p, ly + cy * p, foot + 2.6],
        [lx + cx * q, ly + cy * q, foot + 2.6 + (p < 0 ? 0 : 1.2)],
        [lx + cx * p, ly + cy * p, foot + 3.8],
        WARM,
        true,
        true
      );
    }
  }
  // (de la maison vers le milieu : +y du modèle)
  b.turn(from, [0, 0, 0], Math.atan2(-one.u, -one.v));
}

function dome(
  b: LowPolyBuilder,
  r: number,
  low: number,
  tall: number,
  colors: readonly string[],
  sides = 11
) {
  const rings = [
    [r, 0],
    [r * 0.82, 0.55],
    [r * 0.45, 0.88],
    [0.01, 1],
  ];
  for (let i = 1; i < rings.length; i++) {
    const [[r0, z0], [r1, z1]] = [rings[i - 1], rings[i]];
    ring(
      b,
      sides,
      (k) => round(k, sides, r0, low + z0 * tall),
      (k) => round(k, sides, r1, low + z1 * tall),
      (k) => pick(colors, k * 2 + i)
    );
  }
}

const shades = (color: string): string[] => {
  const n = Number.parseInt(color.slice(1), 16);
  return [1, 0.93, 1.06].map(
    (k) =>
      "#" +
      [16, 8, 0]
        .map((bit) =>
          Math.min(255, Math.round(((n >> bit) & 255) * k))
            .toString(16)
            .padStart(2, "0")
        )
        .join("")
  );
};

function house(b: LowPolyBuilder, one: TinyHouse) {
  const from = b.vertexCount;
  const { r, kind } = one;
  const colors = shades(one.color);
  const foot = FLOOR_UP;
  switch (kind) {
    case "champignon":
    case "mairie": {
      const tall = kind === "mairie" ? 12 : 8;
      b.prism([0, 0, 0], [0, 0, tall + 1], r * 0.72, r * 0.6, 10, STALK[2]);
      dome(b, r, foot + tall - 1.5, r * 0.8, colors);
      for (let k = 0; k < 6; k++) {
        const a = k * 1.05;
        b.blob(
          [
            Math.sin(a) * r * 0.62,
            Math.cos(a) * r * 0.62,
            foot + tall + r * 0.36,
          ],
          0.9,
          0.5,
          PALE,
          0.1
        );
      }
      front(b, one, r * 0.7, foot);
      if (kind === "mairie") {
        // (son drapeau : un bouton d'or)
        b.prism(
          [0, 0, foot + tall + 4],
          [0, 0, foot + tall + 9.5],
          0.25,
          0.2,
          4,
          WOOD
        );
        b.box([1.7, 0, foot + tall + 7], 3, 0.2, 2, 0, "#ffd23f");
      }
      break;
    }
    case "gland": {
      b.prism([0, 0, 0], [0, 0, 8], r * 0.8, r * 0.88, 11, colors[0]);
      b.prism([0, 0, 0], [0, 0, 1.6], r * 0.62, r * 0.84, 11, colors[1]);
      dome(b, r, foot + 6.5, r * 0.62, ["#6f5a3c", "#7d6746", "#645034"]);
      b.prism(
        [0, 0, foot + 6.5 + r * 0.6],
        [0.8, 0, foot + 9.5 + r * 0.6],
        0.7,
        0.4,
        5,
        WOOD
      );
      front(b, one, r * 0.82, foot);
      break;
    }
    case "coquille": {
      // (une coquille d'escargot : sa spire, de plus en plus petite en montant)
      for (let k = 0; k < 13; k++) {
        const t = k / 13;
        const a = t * Math.PI * 4;
        const size = r * (0.62 - 0.44 * t);
        const off = r * 0.36 * (1 - t);
        b.blob(
          [
            Math.sin(a) * off,
            Math.cos(a) * off,
            foot + size * 0.6 + t * r * 0.95,
          ],
          size,
          size,
          pick(colors, k),
          0.05
        );
      }
      front(b, one, r * 0.86, foot);
      break;
    }
    case "puits": {
      b.prism([0, 0, 0], [0, 0, foot + 2.4], r, r * 0.92, 9, colors[0]);
      b.prism(
        [0, 0, foot + 2.4],
        [0, 0, foot + 2.5],
        r * 0.7,
        r * 0.7,
        9,
        "#79c8e6"
      );
      for (const side of [-1, 1]) {
        b.prism(
          [side * r * 0.8, 0, foot + 2],
          [side * r * 0.8, 0, foot + 6],
          0.35,
          0.35,
          4,
          WOOD
        );
      }
      b.pyramid([0, 0, foot + 6], r * 2.1, 2.4, 0, "#5f8f3e");
      break;
    }
    case "pied": {
      // (le grand pied du milieu : une porte et des fenêtres jusqu'en haut)
      front(b, { ...one, u: 0, v: 1 }, r * 1.02, foot);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.2 + 0.6;
        const z = 9 + k * 2.1;
        b.blob(
          [
            Math.sin(a) * (9.4 - z * 0.05),
            Math.cos(a) * (9.4 - z * 0.05) - z * 0.1,
            z,
          ],
          0.9,
          1.2,
          WARM,
          0.05,
          true
        );
      }
      break;
    }
  }
  const middle = at(one.u, one.v);
  b.shift(from, middle[0], middle[1]);
}

/** Un habitant : sa robe ronde, sa bonne tête, son chapeau de champignon */
export function tinyFolkModel(one: TinyFolk): BufferGeometry {
  return lowPoly((b) => {
    const s = (TINY_TALL * one.size) / 3.6;
    b.prism([0, 0, 0], [0, 0, 1.7], 0.78, 0.5, 7, one.tunic);
    b.blob([0, 0, 2.05], 0.62, 0.58, "#f3d3ac", 0.04);
    for (const side of [-1, 1]) {
      b.box([side * 0.22, 0.56, 2.05], 0.14, 0.12, 0.2, 0, "#2a2030");
      b.blob([side * 0.78, 0.18, 1.2], 0.2, 0.2, "#f3d3ac", 0.05);
      b.box([side * 0.34, 0.2, -0.05], 0.4, 0.7, 0.25, 0, DOOR);
    }
    b.blob([0, 0.62, 1.92], 0.13, 0.13, "#e2a27c", 0);
    dome(b, 1.25, 2.3, 1.3, shades(one.hat), 8);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6 + 0.4;
      b.blob([Math.sin(a) * 0.8, Math.cos(a) * 0.8, 3.1], 0.2, 0.14, PALE, 0);
    }
    b.resize(0, s);
  }, 7);
}

/** Les logis creusés dans le rempart : des portes rondes et des fenêtres allumées */
function burrows(b: LowPolyBuilder) {
  const count = 26;
  for (let k = 1; k < count; k++) {
    const a = Math.PI + (k / count) * Math.PI * 2;
    const r = V.inner - 0.15;
    const [ux, uy] = [Math.cos(a), -Math.sin(a)];
    const disc = (z: number, size: number, off: number, bright: boolean) => {
      const [x, y] = [Math.sin(a) * (r - off), Math.cos(a) * (r - off)];
      const edge = (j: number): Vec => {
        const t = (j / 7) * Math.PI * 2;
        return [
          x + ux * Math.cos(t) * size,
          y + uy * Math.cos(t) * size,
          z + Math.sin(t) * size,
        ];
      };
      const color = bright ? (k % 3 ? WARM : "#ffb45c") : WOOD;
      for (let j = 0; j < 7; j++) {
        b.tri([x, y, z], edge(j), edge(j + 1), color, true, bright);
      }
    };
    for (const [z, size] of k % 2
      ? [[6 + (k % 3), 1]]
      : [
          [8.6, 0.8],
          [4 + (k % 4) * 0.4, 1.15],
        ]) {
      disc(z, size + 0.45, 0, false);
      disc(z, size, 0.12, true);
    }
  }
}

/** Au pied du rempart et sur la place : pas japonais, trèfles, petits champignons */
function garden(b: LowPolyBuilder) {
  const flat = (x: number, y: number, size: number, up: number, c: string) => {
    for (let j = 0; j < 6; j++) {
      const t = (j / 6) * Math.PI * 2;
      const n = t + Math.PI / 3;
      b.tri(
        [x, y, FLOOR_UP + up],
        [x + Math.cos(t) * size, y + Math.sin(t) * size, FLOOR_UP + up],
        [x + Math.cos(n) * size, y + Math.sin(n) * size, FLOOR_UP + up],
        c
      );
    }
  };
  // Les pas japonais : de l'entrée au pied, puis le tour de la place
  for (let k = 0; k < 9; k++) {
    flat(
      (k % 2 ? 1.6 : -1.6) + jitter(k, 2, 5),
      -52 + k * 4.4,
      1.7,
      0.1,
      "#cdbb93"
    );
  }
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    const r = 29 + jitter(k, 5, 2) * 2;
    flat(Math.sin(a) * r, Math.cos(a) * r, 1.5 + (k % 3) * 0.3, 0.1, "#cdbb93");
  }
  for (let k = 1; k < 46; k++) {
    const a = Math.PI + (k / 46) * Math.PI * 2;
    const r = 54.6 + jitter(k, 7, 3) * 0.6;
    const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
    if (k % 3 === 0) {
      const tall = 1.4 + (k % 4) * 0.5;
      b.prism([x, y, 0], [x, y, FLOOR_UP + tall], 0.4, 0.3, 5, STALK[0]);
      b.pyramid([x, y, FLOOR_UP + tall], 2, 1, 0.4, pick(CAP, k));
    } else {
      flat(x * 0.97, y * 0.97, 1.8 + (k % 3) * 0.5, 0.06, pick(MOSS, k));
      b.pyramid([x, y, FLOOR_UP], 1.3, 2.2 + (k % 3), k, pick(MOSS, k + 1));
    }
  }
}

/** Le dedans : la place, les maisons, les lampions éteints, les guirlandes */
export function villageInside(): BufferGeometry {
  return lowPoly((b) => {
    const floor = ["#a98a5c", "#b39466", "#9e8054"];
    const radii = [9, 22, 36, V.inner + 0.5];
    for (let i = 1; i < radii.length; i++) {
      ring(
        b,
        32,
        (k) => round(k, 32, radii[i], FLOOR_UP),
        (k) => round(k, 32, radii[i - 1], FLOOR_UP),
        (k) => pick(floor, k * 3 + i * 2)
      );
    }
    // Le passage, son seuil au ras du sol de l'île
    const lane = V.gate + 0.2;
    quad(
      b,
      [
        [-lane, -V.inner + 1, FLOOR_UP],
        [lane, -V.inner + 1, FLOOR_UP],
        [lane, -V.outer, FLOOR_UP],
        [-lane, -V.outer, FLOOR_UP],
      ],
      floor[1]
    );
    quad(
      b,
      [
        [-lane, -V.outer, FLOOR_UP],
        [lane, -V.outer, FLOOR_UP],
        [lane, -V.outer - 7, 0.4],
        [-lane, -V.outer - 7, 0.4],
      ],
      floor[2]
    );
    for (const one of TINY_HOUSES) {
      house(b, one);
    }
    for (const lamp of LAMPS) {
      const [x, y] = at(lamp.u, lamp.v);
      b.prism([x, y, 0], [x, y, FLOOR_UP + 4.6], 0.32, 0.24, 5, "#4e6b3a");
      b.blob([x, y, FLOOR_UP + 5], 0.75, 0.95, "#8f8672", 0.05);
      b.pyramid([x, y, FLOOR_UP + 5.7], 2, 1, 0.6, "#5f8f3e");
    }
    burrows(b);
    garden(b);
    // Les guirlandes, du pied au rempart
    for (let line = 0; line < 7; line++) {
      const a = 0.45 + (line / 7) * Math.PI * 2;
      for (let k = 1; k < 8; k++) {
        const t = k / 8;
        const r = 9 + t * 46;
        const z = 17 - Math.sin(t * Math.PI) * 4.5;
        const c = line % 2 === k % 2 ? "#ffb45c" : WARM;
        const [x, y] = [Math.sin(a) * r, Math.cos(a) * r + 5 * (1 - t)];
        b.tri([x - 0.5, y, z], [x + 0.5, y, z], [x, y, z - 1.1], c, true, true);
        b.tri([x, y - 0.5, z], [x, y + 0.5, z], [x, y, z - 1.1], c, true, true);
      }
    }
    // Le bouton doré du défi
    const [x, y] = at(ROUND_START.u, ROUND_START.v);
    b.prism(
      [x, y, 0],
      [x, y, FLOOR_UP + 0.25],
      ROUND_START.r,
      ROUND_START.r * 0.94,
      14,
      "#d9a02b",
      "#ffd23f"
    );
    for (const [dx, dy] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      b.box([x + dx, y + dy, FLOOR_UP + 0.2], 0.8, 0.8, 0.12, 0, "#8a5a1c");
    }
  }, 13);
}

/** Un lampion allumé, autour du sien */
export function lampGlow(): BufferGeometry {
  return lowPoly((b) => {
    b.blob([0, 0, FLOOR_UP + 5], 1.05, 1.3, "#ffcf6a", 0.04, true);
  });
}
