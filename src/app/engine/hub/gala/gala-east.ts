import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  type Kit,
  model,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import {
  CAKE,
  DRESSERS,
  EAST,
  EAST_DOORS,
  EAST_LAMPS,
  EAST_MIDDLE,
  EAST_RAILS,
  HEARTH,
  PARTITION,
  TABLE,
  TABLES,
  TORCHERES,
  TREES,
} from "./gala-east-layout";
import { layFloor } from "./gala-floor";
import { DOMAIN, type Spot, TALL } from "./gala-layout";
import { bakeRoom, type Lit } from "./gala-light";
import {
  archLine,
  archTrim,
  bouquet,
  buffet,
  chandelier,
  coffer,
  cornice,
  type Hall,
  HUE,
  panes,
  plants,
  rails,
  sconce,
  type Side,
  sides,
  split,
  type Tint,
  wall,
} from "./gala-room";
import { offLoop } from "./gala-track";

/**
 * L'intérieur de l'aile est : la salle de banquet (boiseries, tentures vertes, tables
 * dressées, cheminée) et la galerie des glaces (miroirs, torchères, voûte de ciel peint).
 */

const { u0, u1, v0, v1 } = EAST;
const { v: MID, half: THICK } = PARTITION;
export const EAST_ORIGIN: Spot = [
  DOMAIN.x + EAST_MIDDLE[0],
  DOMAIN.y + EAST_MIDDLE[1],
];
const EAST_LIT: Lit = { middle: EAST_MIDDLE, lamps: EAST_LAMPS };
export const bakeEast = (geometry: BufferGeometry) =>
  bakeRoom(geometry, true, EAST_LIT);
/** Un point (u, v, z) du domaine dans un modèle de l'aile est */
export const eastFrame = (kit: Kit): Frame => kit.frame(DOMAIN.x, DOMAIN.y);

/** Les deux salles, la cloison entre elles (sans travées : elle a son propre dessin) */
const BANQUET: Hall = { u0, u1, v0: MID, v1, doors: { west: EAST_DOORS.west } };
const MIRRORS: Hall = {
  u0,
  u1,
  v0,
  v1: MID,
  doors: { north: EAST_DOORS.north },
};
const isPartition = (hall: Hall, side: Side) =>
  side.name === (hall === BANQUET ? "north" : "south");

const FOREST: Tint = {
  wall: "#f0dcb4",
  panel: "#a8413c",
  dado: "#7a4a2c",
  drape: ["#1f5a49", "#34806a", "#2a6d59"],
};
const SILVER: Tint = {
  wall: "#eef0ee",
  panel: "#cfdce6",
  dado: "#c9b18a",
  drape: ["#31578f", "#5583bf", "#416da8"],
};

const OAK = ["#a9713f", "#a26a39", "#b17a46"] as const;
const WALNUT = ["#875329", "#7f4d25", "#8f5a2f"] as const;
const MAPLE = ["#dcb98a", "#d6b181", "#e2c194"] as const;
const SKYSTONE = ["#a9bccb", "#a2b6c6", "#b1c3d1"] as const;

/** Le mur de miroirs : trois arcs de glace dans la galerie, des tapisseries au banquet */
function partition(kit: Kit, f: Frame) {
  const high = TALL.ceiling + 1;
  const { solid, posts, arch } = PARTITION;
  const [middle, half, spring, top] = arch;
  for (const side of [-1, 1] as const) {
    // (-1 : la galerie ; o : 0 sur la face du mur, vers la salle)
    const g: Frame = (s, o, z) => f(s, MID + side * (THICK + o), z);
    const color = side < 0 ? SILVER.wall : FOREST.wall;
    kit.panel(g, [u0, solid], 0, [0, high], color);
    kit.slab(
      g,
      [u0, solid],
      [0, 0.5],
      [0, 4.6],
      side < 0 ? SILVER.dado : FOREST.dado
    );
    kit.slab(g, [u0, solid], [0, 0.9], [4.2, 4.8], HUE.gold);
    // (les deux arcades, puis la grande arche : le mur au-dessus de leur courbe)
    const above = (line: readonly Spot[]) => {
      for (let k = 1; k < line.length; k++) {
        const [a, b] = [line[k - 1], line[k]];
        kit.quad(
          g(a[0], 0, a[1]),
          g(b[0], 0, b[1]),
          g(b[0], 0, high),
          g(a[0], 0, high),
          color
        );
        kit.quad(
          g(a[0], 0, a[1]),
          g(b[0], 0, b[1]),
          g(b[0], -THICK, b[1]),
          g(a[0], -THICK, a[1]),
          HUE.ivory
        );
      }
    };
    for (let k = 1; k < posts.length; k++) {
      const [a, b] = [posts[k - 1] + 3, posts[k] - 3];
      const [s, wide] = [(a + b) / 2, (b - a) / 2];
      above(archLine(s, wide, 26, 40, 14));
      archTrim(kit, g, s, [wide, 26, 40], 0.4, 1.6, HUE.gold, 14, 26);
      kit.panel(
        g,
        [posts[k] - 3, k === 1 ? posts[k] + 3 : middle - half],
        0,
        [26, high],
        color
      );
    }
    kit.panel(g, [solid - 0.5, posts[0] + 3], 0, [26, high], color);
    above(archLine(middle, half, spring, top, 24));
    archTrim(kit, g, middle, [half, spring, top], 0.5, 3, HUE.gold, 24, spring);
    kit.panel(g, [middle + half, u1 - 3], 0, [spring, high], color);
    // (un blason au sommet)
    kit.slab(
      g,
      [middle - 5, middle + 5],
      [0.5, 2.4],
      [top - 2, top + 10],
      HUE.gold
    );
    kit.panel(
      g,
      [middle - 3.6, middle + 3.6],
      2.6,
      [top, top + 8.4],
      side < 0 ? SILVER.drape[2] : HUE.red
    );
    kit.b.blob(g(middle, 2.6, top + 4), 1.8, 2, HUE.gold, 0.02);
    for (const s of [750, 810, 870, 930]) {
      if (side < 0) {
        glass(kit, g, s);
      } else {
        tapestry(kit, g, s);
      }
    }
    for (const s of [780, 840, 900]) {
      sconce(kit, g, s, 26);
    }
  }
  // (les piles : des colonnes jusqu'à la naissance des arcs)
  for (const u of [...posts, middle - half - 3, middle + half + 3]) {
    const tall = u > 1060 ? spring : 26;
    kit.slab(f, [u - 3.4, u + 3.4], [MID - 3.4, MID + 3.4], [0, 3], HUE.dado);
    kit.drum(f, [u, MID], [3, 4.4], 3.2, 2.6, 10, HUE.gold);
    kit.drum(f, [u, MID], [4.4, tall - 4], 2.5, 2.2, 10, "#d9a896");
    kit.drum(f, [u, MID], [tall - 4, tall - 1], 2.3, 3.6, 10, HUE.gold);
    kit.slab(
      f,
      [u - 3.6, u + 3.6],
      [MID - 3.6, MID + 3.6],
      [tall - 1, tall],
      HUE.ivory
    );
  }
}

/** Une grande glace voûtée : ses carreaux, son reflet de ciel et de bougies */
function glass(kit: Kit, g: Frame, s: number) {
  const [half, spring, top] = [21, 34, 52];
  const tones = ["#b9d3de", "#a9c7d5", "#c8dde5", "#9dbecd"];
  const line = archLine(s, half, spring, top, 12);
  for (let a = 0; a < 6; a++) {
    for (let n = 0; n < 4; n++) {
      const [s0, s1] = [s - half + a * 7, s - half + (a + 1) * 7];
      const [z0, z1] = [6 + n * 7, 13 + n * 7];
      kit.panel(
        g,
        [s0, s1],
        0.3,
        [z0, z1],
        pickOf(tones, a * 3 + n * 5 + chance(a, n) * 2)
      );
    }
  }
  for (let k = 1; k < line.length; k++) {
    kit.tri(
      g(line[k - 1][0], 0.3, line[k - 1][1]),
      g(line[k][0], 0.3, line[k][1]),
      g(s, 0.3, spring),
      pickOf(tones, k)
    );
  }
  // (un éclat de biais, des bougies au loin)
  kit.quad(
    g(s - 16, 0.45, 6),
    g(s - 9, 0.45, 6),
    g(s + 9, 0.45, spring),
    g(s + 2, 0.45, spring),
    "#dbeaf0"
  );
  for (let k = 0; k < 7; k++) {
    kit.bulb(
      g(s - 15 + k * 5, 0.8, 37 + 4 * Math.sin((k / 6) * Math.PI)),
      0.6,
      HUE.flame
    );
  }
  for (let a = 1; a < 6; a++) {
    kit.panel(
      g,
      [s - half + a * 7 - 0.25, s - half + a * 7 + 0.25],
      0.6,
      [6, spring],
      HUE.gold
    );
  }
  for (const z of [13, 20, 27, 34]) {
    kit.panel(g, [s - half, s + half], 0.6, [z - 0.25, z + 0.25], HUE.gold);
  }
  archTrim(kit, g, s, [half, spring, top], 0.8, 2, HUE.gold, 12, 6);
  kit.slab(g, [s - half - 2, s + half + 2], [0, 1.8], [4.8, 6], HUE.ivory);
}

/** Une tapisserie : un soleil sur des collines, ses franges */
function tapestry(kit: Kit, g: Frame, s: number) {
  const o = 0.5;
  kit.bar(g(s - 20, 1.2, 53), g(s + 20, 1.2, 53), 0.7, HUE.gold);
  kit.panel(g, [s - 18, s + 18], o, [18, 53], HUE.redDark);
  kit.panel(g, [s - 16, s + 16], o + 0.2, [20, 51], "#e8d6a8");
  kit.quad(
    g(s - 16, o + 0.4, 20),
    g(s + 16, o + 0.4, 20),
    g(s + 16, o + 0.4, 27),
    g(s - 16, o + 0.4, 34),
    "#7f9a5c"
  );
  kit.tri(
    g(s - 4, o + 0.5, 20),
    g(s + 16, o + 0.5, 20),
    g(s + 16, o + 0.5, 37),
    "#4f7a56"
  );
  const sun = (k: number, r: number): Vec =>
    g(
      s + 2 + Math.cos((k / 16) * TAU) * r,
      o + 0.5,
      42 + Math.sin((k / 16) * TAU) * r
    );
  for (let k = 0; k < 16; k++) {
    kit.tri(sun(k, 3.6), sun(k + 1, 3.6), g(s + 2, o + 0.5, 42), HUE.gold);
    if (k % 2) {
      kit.tri(sun(k - 0.4, 3.6), sun(k + 0.4, 3.6), sun(k, 6.4), HUE.goldDark);
    }
  }
  for (let k = 0; k < 9; k++) {
    kit.tri(
      g(s - 18 + k * 4, o, 18),
      g(s - 14 + k * 4, o, 18),
      g(s - 16 + k * 4, o, 15.4),
      HUE.gold
    );
  }
}

/** Une table du banquet : sa nappe, son chemin rouge, ses couverts, ses chaises */
function table(kit: Kit, f: Frame, [u, v]: Spot, seed: number) {
  // (à la taille des convives)
  const g: Frame = (s, o, z) => f(u + s, v + o, z * 0.78);
  const { half, deep, seats, chair } = TABLE;
  kit.slab(g, [-half, half], [-deep, deep], [1, 6], HUE.linen);
  kit.slab(g, [-half, half], [-1.7, 1.7], [6, 6.15], "#2a6d59");
  for (let k = 0; k < seats; k++) {
    const s = -half + 5 + (k * (2 * half - 10)) / (seats - 1);
    for (const way of [-1, 1]) {
      kit.drum(g, [s, way * 3.5], [6, 6.3], 1.35, 1.5, 8, "#e6ebee", HUE.linen);
      if ((k + seed) % 3) {
        kit.b.blob(
          g(s, way * 3.5, 6.8),
          0.8,
          0.6,
          pickOf(["#c98a4a", "#b5493a", "#e8c46a"], k + seed),
          0.1
        );
      }
      kit.drum(g, [s + 2.1, way * 2.6], [6.9, 8.1], 0.25, 0.55, 6, "#ffd977");
      kit.bar(
        g(s + 2.1, way * 2.6, 6),
        g(s + 2.1, way * 2.6, 7),
        0.12,
        "#e9f6ff",
        3
      );
      // (la chaise : son assise, son dossier doré tourné vers la table)
      const at = way * chair;
      kit.slab(
        g,
        [s - 1.6, s + 1.6],
        [at - 1.5, at + 1.5],
        [2.4, 3.1],
        "#2a6d59",
        "#34806a"
      );
      kit.slab(
        g,
        [s - 1.6, s + 1.6],
        [at + way * 1.3 - 0.25, at + way * 1.3 + 0.25],
        [3.1, 8.4],
        HUE.gold
      );
      for (const [a, b] of [
        [-1.4, -1.2],
        [1.4, -1.2],
        [-1.4, 1.2],
        [1.4, 1.2],
      ]) {
        kit.bar(
          g(s + a, at + b, 0),
          g(s + a, at + b, 2.4),
          0.2,
          HUE.goldDark,
          3
        );
      }
    }
  }
  for (const s of [-28, 0, 28]) {
    kit.drum(g, [s, 0], [6, 6.8], 1.6, 0.7, 8, HUE.gold);
    kit.bar(g(s, 0, 6.8), g(s, 0, 13), 0.35, HUE.gold);
    for (const k of [-1, 0, 1]) {
      kit.bar(g(s, 0, 10.4), g(s + k * 2.4, 0, 12.4), 0.22, HUE.gold, 3);
      kit.bulb(g(s + k * 2.4, 0, k ? 13.8 : 14.4), 0.75, HUE.flame);
    }
  }
  for (const s of [-14, 14]) {
    bouquet(kit, g(s, 0, 8), 2.2, seed + s);
  }
}

/** La cheminée monumentale : son feu, son manteau, un kart d'or au-dessus */
function hearth(kit: Kit, f: Frame) {
  const g: Frame = (s, o, z) => f(u1 - 3 - o, HEARTH.v + s, z);
  const { half, deep } = HEARTH;
  for (const way of [-1, 1]) {
    kit.slab(
      g,
      [way * (half - 3.4) - 3.4, way * (half - 3.4) + 3.4],
      [0, deep - 1],
      [0, 19],
      HUE.marble
    );
    kit.slab(
      g,
      [way * (half - 3.4) - 4, way * (half - 3.4) + 4],
      [0, deep],
      [16.6, 19],
      HUE.gold
    );
  }
  kit.slab(
    g,
    [-half - 1.5, half + 1.5],
    [0, deep + 0.6],
    [19, 22],
    HUE.marble,
    HUE.ivory,
    true
  );
  kit.panel(g, [-half + 6.8, half - 6.8], 0.4, [0, 19], "#2b2024");
  for (const [s, o] of [
    [-3, 4],
    [3, 4.4],
    [0, 3],
  ]) {
    kit.bar(g(s - 4, o, 1.4), g(s + 4, o + 0.6, 1.8), 1, HUE.woodDark, 5);
  }
  for (let k = 0; k < 7; k++) {
    const [s, tall] = [-6 + k * 2, 6 + 5 * chance(k, 4)];
    kit.tri(
      g(s - 1.8, 3.6, 2),
      g(s + 1.8, 3.6, 2),
      g(s + chance(k, 1) - 0.5, 3.6, 2 + tall),
      k % 2 ? "#ffb347" : "#ff7f3a",
      true
    );
    kit.tri(
      g(s - 0.9, 3.9, 2),
      g(s + 0.9, 3.9, 2),
      g(s, 3.9, 2 + tall * 0.6),
      HUE.flame,
      true
    );
  }
  // (la hotte et son tableau)
  kit.quad(
    g(-half, deep - 1, 22),
    g(half, deep - 1, 22),
    g(half - 4, 0.5, 58),
    g(-half + 4, 0.5, 58),
    HUE.cream
  );
  for (const way of [-1, 1]) {
    kit.tri(
      g(way * half, deep - 1, 22),
      g(way * half, 0, 22),
      g(way * (half - 4), 0.5, 58),
      HUE.ivory
    );
  }
  const tilt = (s: number, z: number, o = 0.4): Vec =>
    g(s, (deep - 1.5) * (1 - (z - 22) / 36) + 0.5 + o, z);
  const board = (a: number, z0: number, z1: number, o: number, color: string) =>
    kit.quad(
      tilt(-a, z0, o),
      tilt(a, z0, o),
      tilt(a, z1, o),
      tilt(-a, z1, o),
      color
    );
  board(11, 27, 49, 0.3, HUE.gold);
  board(9.6, 28.4, 47.6, 0.6, "#5f8fa8");
  board(9.6, 28.4, 34, 0.8, "#6f9a5a");
  kit.quad(
    tilt(-6, 34, 1),
    tilt(6, 34, 1),
    tilt(4.4, 38, 1),
    tilt(-3, 38, 1),
    HUE.red
  );
  for (const s of [-4, 4]) {
    kit.b.blob(tilt(s, 33.6, 1.2), 1.7, 1.7, HUE.black, 0.02);
  }
  kit.b.blob(tilt(0.5, 40.4, 1.2), 1.9, 2.1, HUE.gold, 0.02);
}

/** La pièce montée, sur sa table ronde : cinq étages, un kart de sucre au sommet */
function cake(kit: Kit, f: Frame) {
  const at: Spot = [CAKE.u, CAKE.v];
  kit.drum(f, at, [0, 6], CAKE.r, CAKE.r - 0.6, 18, HUE.linen);
  kit.drum(
    f,
    at,
    [6, 6.5],
    CAKE.r + 0.4,
    CAKE.r + 0.4,
    18,
    HUE.gold,
    HUE.linen
  );
  const tiers = [8.4, 6.8, 5.2, 3.6, 2.2];
  tiers.forEach((r, n) => {
    const z = 6.5 + n * 3.6;
    kit.drum(
      f,
      at,
      [z, z + 3.6],
      r,
      r,
      16,
      n % 2 ? "#f8d9e0" : HUE.linen,
      HUE.linen
    );
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      const p = f(at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, z + 3.5);
      kit.tri(
        p,
        f(
          at[0] + Math.cos(a + 0.5) * r,
          at[1] + Math.sin(a + 0.5) * r,
          z + 3.5
        ),
        f(
          at[0] + Math.cos(a + 0.26) * (r + 0.4),
          at[1] + Math.sin(a + 0.26) * (r + 0.4),
          z + 1.8
        ),
        n % 2 ? HUE.red : "#e58a9a"
      );
      if (k % 3 === 0) {
        kit.b.blob(p, 0.6, 0.6, HUE.redLight, 0.05);
      }
    }
  });
  const g: Frame = (s, o, z) => f(at[0] + s, at[1] + o, 24.5 + z);
  kit.slab(g, [-2, 2], [-1, 1], [0.6, 1.8], HUE.red);
  for (const [s, o] of [
    [-1.3, -1.2],
    [1.3, -1.2],
    [-1.3, 1.2],
    [1.3, 1.2],
  ]) {
    kit.b.blob(g(s, o, 0.6), 0.65, 0.65, HUE.black, 0.02);
  }
  kit.b.blob(g(-0.4, 0, 2.7), 0.9, 1, HUE.gold, 0.02);
}

/** Une torchère : une figure dorée qui porte ses bougies */
function torchere(kit: Kit, f: Frame, [u, v]: Spot) {
  const at: Spot = [u, v];
  kit.slab(
    f,
    [u - 2.2, u + 2.2],
    [v - 2.2, v + 2.2],
    [0, 4],
    "#d9a896",
    HUE.ivory
  );
  kit.drum(f, at, [4, 8], 1.7, 0.9, 8, HUE.gold);
  kit.drum(f, at, [8, 11.4], 0.9, 1.3, 8, HUE.gold);
  kit.b.blob(f(u, v, 12.7), 0.95, 1.1, HUE.gold, 0.02);
  for (const way of [-1, 1]) {
    kit.bar(f(u + way * 1.1, v, 11), f(u + way * 2, v, 15), 0.35, HUE.gold);
  }
  kit.drum(f, at, [15, 15.8], 2.4, 2.8, 10, HUE.goldDark);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    const p: Spot = [u + Math.cos(a) * 2.2, v + Math.sin(a) * 2.2];
    kit.drum(f, p, [15.8, 18], 0.3, 0.3, 4, HUE.linen);
    kit.bulb(f(...p, 19), 0.75, HUE.flame);
  }
}

/** Le plafond du banquet : des poutres dorées, des caissons de bois et leurs rosaces */
function beams(kit: Kit, f: Frame) {
  const z = TALL.ceiling;
  const [a0, a1, b0, b1] = [u0 + 24, u1 - 24, MID + 24, v1 - 24];
  for (const [i, us] of split(a0, a1, 8).entries()) {
    for (const [j, vs] of split(b0, b1, 3).entries()) {
      const flat = (d: number, h: number, color: string) =>
        kit.quad(
          f(us[0] + d, vs[0] + d, h),
          f(us[1] - d, vs[0] + d, h),
          f(us[1] - d, vs[1] - d, h),
          f(us[0] + d, vs[1] - d, h),
          color
        );
      flat(0, z, "#8a5a34");
      flat(4, z - 0.5, HUE.gold);
      flat(5.4, z - 0.9, (i + j) % 2 ? "#2f6a58" : "#8f3530");
      const [cu, cv] = [(us[0] + us[1]) / 2, (vs[0] + vs[1]) / 2];
      for (let k = 0; k < 8; k++) {
        const p = (n: number, r: number): Vec =>
          f(
            cu + Math.cos((n / 8) * TAU) * r,
            cv + Math.sin((n / 8) * TAU) * r,
            z - 1.4
          );
        kit.tri(p(k - 0.4, 4), p(k + 0.4, 4), p(k, 10), HUE.gold);
        kit.tri(p(k, 4), p(k + 1, 4), f(cu, cv, z - 1.6), "#f1cf7a");
      }
    }
  }
}

export function eastModel(): BufferGeometry {
  return bakeEast(
    model(EAST_ORIGIN, false, (kit) => {
      const f = eastFrame(kit);
      layFloor(kit, f, { ...BANQUET, tiles: [OAK, WALNUT], off: offLoop });
      layFloor(kit, f, { ...MIRRORS, tiles: [MAPLE, SKYSTONE], off: offLoop });
      for (const [hall, tint] of [
        [BANQUET, FOREST],
        [MIRRORS, SILVER],
      ] as const) {
        for (const side of sides(f, hall)) {
          if (!isPartition(hall, side)) {
            wall(
              kit,
              side,
              tint,
              hall === BANQUET && side.name === "east" ? () => true : undefined
            );
          }
          cornice(kit, side);
        }
      }
      partition(kit, f);
      beams(kit, f);
      split(u0 + 24, u1 - 24, 6).forEach((us, k) =>
        coffer(kit, f, us, [v0 + 24, MID - 24], k + 41)
      );
      TABLES.forEach((at, k) => table(kit, f, at, k));
      DRESSERS.forEach((at, k) => buffet(kit, f, at, k + 5));
      hearth(kit, f);
      cake(kit, f);
      for (const at of TORCHERES) {
        torchere(kit, f, at);
      }
      rails(kit, f, EAST_RAILS);
      plants(kit, f, TREES);
      for (const one of EAST_LAMPS) {
        chandelier(kit, f, one);
      }
    })
  );
}

export function eastPanes(): BufferGeometry {
  return model(EAST_ORIGIN, false, (kit) => {
    const f = eastFrame(kit);
    for (const hall of [BANQUET, MIRRORS]) {
      for (const side of sides(f, hall)) {
        if (!isPartition(hall, side)) {
          panes(
            kit,
            side,
            hall === BANQUET && side.name === "east" ? () => true : undefined
          );
        }
      }
    }
  });
}
