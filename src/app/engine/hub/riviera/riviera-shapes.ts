import { type BufferGeometry, ShapeUtils, Vector2 } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { LAMP, LAMP_IDS } from "../hub-light";
import { lowPoly } from "../progression/climb-models";
import type { Spot } from "./riviera-layout";

/**
 * De quoi modeler le Grand Prix Riviera : un atelier qui parle en px de la carte, ses
 * couleurs, et ce qui revient partout (palmiers, parasols, réverbères, passants). Repère
 * d'un modèle : son origine sur la carte, x vers l'est, y vers le nord (la carte va vers
 * le sud : `-y`), z au-dessus de la mer.
 */

export const TAU = Math.PI * 2;

export const INK = {
  cream: "#f7ecd4",
  ivory: "#fdf7e8",
  sand: "#ead9b5",
  stone: "#d9c7a3",
  shade: "#c2ad87",
  gold: "#e0a93f",
  slate: "#5b7089",
  slateDark: "#4a5d75",
  slateLight: "#7089a3",
  glass: "#7fb0c9",
  glassDark: "#35566f",
  red: "#d8453a",
  white: "#fbf7ec",
  navy: "#28486f",
  wood: "#a9764a",
  teak: "#c9965f",
  woodDark: "#6e4a2e",
  iron: "#2f4a52",
  steel: "#c9ced2",
  warm: "#ffe2a0",
  leaf: "#4f9a4a",
  leafDark: "#3b7f3f",
  trunk: "#a07c54",
} as const;
/** Les toiles : une couleur et le blanc */
export const CLOTHS = [
  "#d8453a",
  "#2f7fc2",
  "#e8a531",
  "#3f9a7b",
  "#e0699a",
] as const;
export const FLOWERS = ["#e23a6a", "#ff8a4c", "#ffd84f", "#c855b8"] as const;
const SHIRTS = [
  "#d8453a",
  "#2f7fc2",
  "#f2c14a",
  "#fbf7ec",
  "#3f9a7b",
  "#e0699a",
  "#ef7d3c",
  "#8a6bc0",
  "#7cc4dc",
];
const SKINS = ["#f0c39c", "#d9a074", "#a86f48", "#f5d2b0", "#7d5236"];
const HAIRS = ["#4a3224", "#2b2430", "#c99a4a", "#8a5a34", "#e9e4da"];

export const pickOf = <T>(list: readonly T[], k: number): T =>
  list[Math.abs(Math.floor(k)) % list.length];
/** Un hasard toujours le même : 0..1 */
export function chance(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43_758.5453;
  return s - Math.floor(s);
}

/** Un cadre posé sur la carte : (u le long de `way`, v à sa droite, z) */
export type Frame = (u: number, v: number, z: number) => Vec;

export class Kit {
  /** Les fenêtres allumées la nuit : du premier sommet au dernier, leur numéro */
  readonly lit: (readonly [number, number, number])[] = [];

  constructor(
    readonly b: LowPolyBuilder,
    readonly ox: number,
    readonly oy: number,
    readonly far: boolean
  ) {}

  /** Un point de la carte, dans le repère du modèle */
  at(x: number, y: number, z: number): Vec {
    return [x - this.ox, this.oy - y, z];
  }

  frame(x: number, y: number, way = 0, z0 = 0): Frame {
    const [c, s] = [Math.cos(way), Math.sin(way)];
    return (u, v, z) => this.at(x + u * c - v * s, y + u * s + v * c, z0 + z);
  }

  /** Une facette, tournée vers le ciel (la grande carte ne peint que celles-là) */
  tri(p: Vec, q: Vec, r: Vec, color: string, bright = false) {
    const up =
      (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) >= 0;
    this.b.tri(p, up ? q : r, up ? r : q, color, false, bright);
  }

  quad(p: Vec, q: Vec, r: Vec, s: Vec, color: string, bright = false) {
    this.tri(p, q, r, color, bright);
    this.tri(p, r, s, color, bright);
  }

  /** Un contour plein, à plat (points de la carte) */
  flat(points: readonly Spot[], z: number, color: string) {
    const flat = points.map(([x, y]) => new Vector2(x, y));
    for (const [i, j, k] of ShapeUtils.triangulateShape(flat, [])) {
      this.tri(
        this.at(...points[i], z),
        this.at(...points[j], z),
        this.at(...points[k], z),
        color
      );
    }
  }

  /** Un pavé dans un cadre, sans dessous */
  slab(
    f: Frame,
    [u0, u1]: Spot,
    [v0, v1]: Spot,
    [z0, z1]: Spot,
    color: string,
    top = color,
    closed = false
  ) {
    const c = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ] as const;
    for (let k = 0; k < 4; k++) {
      const [p, q] = [c[k], c[(k + 1) % 4]];
      this.quad(f(...p, z0), f(...q, z0), f(...q, z1), f(...p, z1), color);
    }
    this.quad(f(u0, v0, z1), f(u1, v0, z1), f(u1, v1, z1), f(u0, v1, z1), top);
    if (closed) {
      this.quad(
        f(u0, v0, z0),
        f(u1, v0, z0),
        f(u1, v1, z0),
        f(u0, v1, z0),
        color
      );
    }
  }

  /** Un panneau debout, face à `v` : de u0 à u1, de z0 à z1 */
  panel(
    f: Frame,
    [u0, u1]: Spot,
    v: number,
    [z0, z1]: Spot,
    color: string,
    bright = false
  ) {
    this.quad(
      f(u0, v, z0),
      f(u1, v, z0),
      f(u1, v, z1),
      f(u0, v, z1),
      color,
      bright
    );
  }

  bar(p: Vec, q: Vec, r: number, color: string, sides = 4) {
    this.b.prism(p, q, r, r, sides, color);
  }

  /** Un fût debout au point (u, v) d'un cadre */
  drum(
    f: Frame,
    [u, v]: Spot,
    [z0, z1]: Spot,
    r0: number,
    r1: number,
    sides: number,
    color: string,
    top = color
  ) {
    this.b.prism(f(u, v, z0), f(u, v, z1), r0, r1, sides, color, top);
  }

  /** Ce que `draw` dessine s'allume la nuit, à son moment (hub-light.ts LAMP) */
  window(id: number, draw: () => void) {
    const from = this.b.vertexCount;
    draw();
    this.lit.push([from, this.b.vertexCount, Math.abs(id) % LAMP_IDS]);
  }

  /** Une ampoule : elle luit, plus fort la nuit */
  bulb([x, y, z]: Vec, size: number, color: string = INK.warm) {
    const top: Vec = [x, y, z + size];
    const low: Vec = [x, y, z - size];
    const ring: Vec[] = [
      [x + size, y, z],
      [x, y + size, z],
      [x - size, y, z],
      [x, y - size, z],
    ];
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % 4];
      this.tri(p, q, top, color, true);
      if (!this.far) {
        this.tri(p, q, low, color, true);
      }
    });
  }
}

/** Un modèle : ses facettes en px de la carte autour de (ox, oy) */
export function model(
  [ox, oy]: Spot,
  far: boolean,
  draw: (kit: Kit) => void,
  seed = 11
): BufferGeometry {
  let kit: Kit | null = null;
  const geometry = lowPoly((b) => {
    kit = new Kit(b, ox, oy, far);
    draw(kit);
  }, seed);
  const color = geometry.getAttribute("color");
  for (const [from, to, id] of (kit as Kit | null)?.lit ?? []) {
    for (let k = from; k < to; k++) {
      color.setX(k, LAMP + 2 * id + Math.min(1, color.getX(k)));
    }
  }
  return geometry;
}

// ---- Ce qui revient partout ----

/** Un palmier de la promenade : son tronc renflé, ses palmes qui retombent */
export function palm(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  size: number,
  tall = 38
) {
  const { b, far } = kit;
  const f = kit.frame(x, y, chance(x, y) * TAU, z);
  const high = tall * size;
  const lean = 3.5 * size;
  const parts = far ? 1 : 5;
  for (let k = 0; k < parts; k++) {
    const [t, n] = [k / parts, (k + 1) / parts];
    b.prism(
      f(lean * t * t, 0, high * t),
      f(lean * n * n, 0, high * n),
      (2.1 - 0.8 * t) * size,
      (1.7 - 0.7 * t) * size,
      far ? 3 : 6,
      k % 2 ? INK.trunk : "#8f6d49"
    );
  }
  const fronds = far ? 5 : 11;
  for (let k = 0; k < fronds; k++) {
    const a = (k / fronds) * TAU + chance(x, k) * 0.35;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = (14 + 3 * chance(y, k)) * size;
    const rise = (k % 2 ? 4.5 : 1.5) * size;
    const drop = (k % 2 ? 2 : 8) * size;
    const wide = 2.9 * size;
    const p = (r: number, side: number, h: number): Vec =>
      f(lean + c * r - s * side, s * r + c * side, high + h);
    const green = pickOf([INK.leaf, "#5fae52", INK.leafDark], k);
    const mid = p(long * 0.5, 0, rise);
    if (far) {
      kit.tri(p(0, wide, 0), p(0, -wide, 0), p(long, 0, -drop), green);
      continue;
    }
    // (deux pans pliés le long de la nervure)
    for (const side of [-1, 1]) {
      const edge = p(long * 0.52, side * wide, rise - 1.8 * size);
      kit.tri(p(0, 0, 0), mid, edge, green);
      kit.tri(mid, p(long, 0, -drop), edge, side > 0 ? green : INK.leafDark);
    }
  }
  if (!far) {
    b.blob(
      f(lean, 0, high - 0.6 * size),
      2.2 * size,
      1.8 * size,
      "#c98a3c",
      0.1
    );
  }
}

/** Un parasol rayé, sa table, ses deux chaises */
export function parasolTable(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  hue: number
) {
  const f = kit.frame(x, y, chance(x, y) * TAU, z);
  const cloth = pickOf(CLOTHS, hue);
  const [r, eave, top] = [8, 11, 14.5];
  const sides = kit.far ? 4 : 10;
  const rim = (k: number, h = eave): Vec =>
    f(Math.cos((k / sides) * TAU) * r, Math.sin((k / sides) * TAU) * r, h);
  for (let k = 0; k < sides; k++) {
    const color = k % 2 ? INK.white : cloth;
    kit.tri(rim(k), rim(k + 1), f(0, 0, top), color);
    if (!kit.far) {
      // (le lambrequin)
      kit.quad(
        rim(k),
        rim(k + 1),
        rim(k + 1, eave - 1.5),
        rim(k, eave - 1.5),
        color
      );
    }
  }
  if (kit.far) {
    return;
  }
  kit.drum(f, [0, 0], [0, top + 1], 0.35, 0.3, 4, INK.white, INK.gold);
  kit.drum(f, [0, 0], [4, 4.6], 2.8, 2.8, 8, INK.ivory);
  for (const side of [-1, 1]) {
    kit.slab(
      f,
      [side * 5 - 1.2, side * 5 + 1.2],
      [-1.2, 1.2],
      [0, 2.6],
      INK.teak
    );
    const back = side * 6.1;
    kit.slab(f, [back - 0.25, back + 0.25], [-1.2, 1.2], [2.6, 6], INK.teak);
  }
}

/** Un réverbère à deux globes ; `glow` : où sont ses lumières (riviera-view.ts) */
export function streetLamp(kit: Kit, x: number, y: number, z: number, way = 0) {
  const f = kit.frame(x, y, way, z);
  if (kit.far) {
    kit.bar(f(0, 0, 0), f(0, 0, 26), 0.6, INK.iron, 3);
    kit.bulb(f(0, 0, 26), 2);
    return;
  }
  kit.drum(f, [0, 0], [0, 2.4], 1.7, 1.1, 6, INK.iron);
  kit.drum(f, [0, 0], [2.4, 24], 0.55, 0.42, 6, INK.iron);
  kit.drum(f, [0, 0], [24, 27], 0.7, 0.1, 6, INK.gold);
  kit.bar(f(-4, 0, 22.6), f(4, 0, 22.6), 0.35, INK.iron);
  for (const u of [-4, 4]) {
    kit.bar(f(u, 0, 22.6), f(u, 0, 24), 0.7, INK.gold);
    kit.b.blob(f(u, 0, 25.4), 1.6, 1.6, INK.warm, 0.02, true);
  }
}

/** Une jardinière de pierre fleurie */
export function planter(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  way: number
) {
  const f = kit.frame(x, y, way, z);
  if (kit.far) {
    return;
  }
  kit.slab(f, [-5, 5], [-2.1, 2.1], [0, 3.2], INK.sand, "#6b5138");
  kit.slab(f, [-5.4, 5.4], [-2.5, 2.5], [2.7, 3.3], INK.cream);
  for (let k = 0; k < 5; k++) {
    const u = -4 + k * 2;
    kit.b.blob(
      f(u, chance(x, k) - 0.5, 4.2),
      1.7,
      1.5,
      k % 2 ? pickOf(FLOWERS, x + k) : INK.leaf,
      0.25
    );
  }
}

/** Une personne : debout ou assise, `cheer` : les bras en l'air ; son devant vers `way` */
export function person(
  kit: Kit,
  f: Frame,
  seed: number,
  cheer = false,
  size = 1
) {
  const shirt = pickOf(SHIRTS, chance(seed, 1) * 99);
  const skin = pickOf(SKINS, chance(seed, 2) * 99);
  const hair = pickOf(HAIRS, chance(seed, 3) * 99);
  const at = (u: number, v: number, z: number) =>
    f(u * size, v * size, z * size);
  const { b } = kit;
  b.prism(at(0, 0, 0), at(0, 0, 3.4), 0.95 * size, 1.05 * size, 4, "#5b6478");
  b.prism(at(0, 0, 3.2), at(0, 0, 6.4), 1.45 * size, 1.15 * size, 5, shirt);
  b.prism(at(0, 0, 6.4), at(0, 0, 8.2), 0.85 * size, 0.8 * size, 5, skin, hair);
  b.prism(at(-0.15, 0, 8), at(-0.15, 0, 8.9), 0.98 * size, 0.6 * size, 5, hair);
  for (const side of [-1, 1]) {
    const hand = cheer ? at(0.5, side * 2.3, 8.3) : at(0.8, side * 1.5, 3.8);
    kit.tri(
      at(0, side * 1, 6.3),
      at(0, side * 1.25, 5.3),
      hand,
      cheer ? skin : shirt
    );
  }
}

/** Une toile rayée tendue de (u0, z0) à (u1, z1), sa frange en bas */
export function awning(
  kit: Kit,
  f: Frame,
  [u0, u1]: Spot,
  [v0, z0]: Spot,
  [v1, z1]: Spot,
  stripes: number,
  color: string,
  fringe = 1.6
) {
  const count = kit.far ? 1 : stripes;
  for (let k = 0; k < count; k++) {
    const a = u0 + ((u1 - u0) * k) / count;
    const c = u0 + ((u1 - u0) * (k + 1)) / count;
    const tint = k % 2 ? INK.white : color;
    kit.quad(f(a, v0, z0), f(c, v0, z0), f(c, v1, z1), f(a, v1, z1), tint);
    if (!kit.far) {
      const m = (a + c) / 2;
      kit.tri(f(a, v1, z1), f(c, v1, z1), f(m, v1, z1 - fringe), tint);
    }
  }
}

/** Une guirlande de fanions entre deux points, qui pend de `sag` */
export function pennants(
  kit: Kit,
  p: Vec,
  q: Vec,
  sag: number,
  count: number,
  size = 3.4
) {
  const at = (t: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t - sag * 4 * t * (1 - t),
  ];
  const parts = kit.far ? 4 : 10;
  for (let k = 0; k < parts; k++) {
    kit.bar(at(k / parts), at((k + 1) / parts), 0.14, INK.white, 3);
  }
  const flags = kit.far ? Math.ceil(count / 2) : count;
  const grow = kit.far ? 1.4 : 1;
  for (let k = 0; k < flags; k++) {
    const t = (k + 0.5) / flags;
    const half = (size * 0.5 * grow) / Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [a, c, m] = [at(t - half), at(t + half), at(t)];
    m[2] -= size * 1.25 * grow;
    kit.tri(a, c, m, k % 2 ? INK.white : pickOf(CLOTHS, k / 2));
  }
}

/** Un dôme à pans : ses rangs du bas vers le haut (rayon, hauteur) */
export function dome(
  kit: Kit,
  f: Frame,
  [u, v]: Spot,
  rings: readonly Spot[],
  sides: number,
  colors: readonly string[],
  turn = 0
) {
  const at = (k: number, [r, z]: Spot): Vec => {
    const a = (k / sides) * TAU + turn;
    return f(u + Math.cos(a) * r, v + Math.sin(a) * r, z);
  };
  for (let n = 0; n + 1 < rings.length; n++) {
    for (let k = 0; k < sides; k++) {
      kit.quad(
        at(k, rings[n]),
        at(k + 1, rings[n]),
        at(k + 1, rings[n + 1]),
        at(k, rings[n + 1]),
        pickOf(colors, n + k)
      );
    }
  }
}
