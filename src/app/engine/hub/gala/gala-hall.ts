import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import { type Frame, type Kit, model, TAU } from "../riviera/riviera-shapes";
import { ballroomFloor } from "./gala-floor";
import {
  BUFFETS,
  CHANDELIERS,
  COLUMNS,
  DOMAIN,
  GALLERY,
  PLANTS,
  PYRAMID,
  RAILS,
  type Spot,
  STAGE,
  STAIR,
  stairEdge,
  TALL,
  WING,
} from "./gala-layout";
import { bakeRoom } from "./gala-light";
import {
  archLine,
  archTrim,
  ballCeiling,
  balustrade,
  bouquet,
  buffet,
  chandelier,
  cornice,
  domain,
  GOLDEN,
  HUE,
  ORIGIN,
  panes,
  plants,
  rails,
  sides,
  wall,
} from "./gala-room";

/**
 * L'intérieur de la salle de bal : murs crème à moulures dorées, hautes fenêtres et leurs
 * rideaux rouges, colonnes et galerie, double escalier, plafond peint, lustres, estrade et
 * buffets. D'une seule pièce, sa lumière peinte dedans (gala-light.ts).
 */

function gallery(kit: Kit, f: Frame) {
  const { under, gallery: top } = TALL;
  const { u0, u1, v0, v1, wall } = WING;
  const edge = [
    u0 + GALLERY,
    u1 - GALLERY,
    v0 + GALLERY,
    v1 - GALLERY,
  ] as const;
  // Le plancher : quatre bandes, leur tranche moulurée
  const strips: readonly (readonly [Spot, Spot])[] = [
    [
      [u0 + wall, u1 - wall],
      [v0 + wall, edge[2]],
    ],
    [
      [u0 + wall, u1 - wall],
      [edge[3], v1 - wall],
    ],
    [
      [u0 + wall, edge[0]],
      [edge[2], edge[3]],
    ],
    [
      [edge[1], u1 - wall],
      [edge[2], edge[3]],
    ],
  ];
  for (const [us, vs] of strips) {
    const lay = (z: number, color: string) =>
      kit.quad(
        f(us[0], vs[0], z),
        f(us[1], vs[0], z),
        f(us[1], vs[1], z),
        f(us[0], vs[1], z),
        color
      );
    lay(under, HUE.ivory);
    lay(top, HUE.red);
  }
  const corners: readonly Spot[] = [
    [edge[0], edge[2]],
    [edge[1], edge[2]],
    [edge[1], edge[3]],
    [edge[0], edge[3]],
  ];
  corners.forEach((p, k) => {
    const q = corners[(k + 1) % 4];
    const face = (z0: number, z1: number, color: string) =>
      kit.quad(f(...p, z0), f(...q, z0), f(...q, z1), f(...p, z1), color);
    face(under, top, HUE.ivory);
    kit.bar(f(...p, top), f(...q, top), 0.6, HUE.gold);
    kit.bar(f(...p, under), f(...q, under), 0.6, HUE.gold);
    // (à l'ouest, ouverte devant le palier)
    if (k === 3) {
      balustrade(kit, f(...p, top), f(edge[0], STAIR.landing[1], top));
      balustrade(kit, f(edge[0], STAIR.landing[0], top), f(...q, top));
    } else {
      balustrade(kit, f(...p, top), f(...q, top));
    }
  });
  // Les colonnes, d'un trait jusqu'à la corniche
  for (const [u, v] of COLUMNS) {
    kit.slab(f, [u - 2.6, u + 2.6], [v - 2.6, v + 2.6], [0, 2.4], HUE.dado);
    kit.drum(f, [u, v], [2.4, 3.6], 2.4, 2, 8, HUE.gold);
    kit.drum(f, [u, v], [3.6, 34.6], 1.85, 1.55, 8, HUE.marble);
    kit.drum(f, [u, v], [34.6, 37.4], 1.6, 3, 8, HUE.gold);
    kit.slab(f, [u - 3, u + 3], [v - 3, v + 3], [37.4, under], HUE.ivory);
  }
}

/**
 * Le mur plein le long d'une volée, du sol à la galerie : aucun vide derrière les
 * marches. `at` : la place (v) à la part `t` de la volée
 */
function stairWall(kit: Kit, f: Frame, at: (t: number) => number) {
  const u = STAIR.u[0];
  /** Une bande entre deux parts de la volée, de `low` à `high` (selon la part) */
  const band = (
    [t0, t1]: Spot,
    off: number,
    low: (t: number) => number,
    high: (t: number) => number,
    color: string
  ) =>
    kit.quad(
      f(u + off, at(t0), low(t0)),
      f(u + off, at(t1), low(t1)),
      f(u + off, at(t1), high(t1)),
      f(u + off, at(t0), high(t0)),
      color
    );
  const slope = (lift: number) => (t: number) =>
    Math.min(TALL.under, t * TALL.gallery + lift);
  const level = (z: number) => () => z;
  const parts = 7;
  for (let k = 0; k < parts; k++) {
    const part: Spot = [k / parts, (k + 1) / parts];
    band(part, 0, level(0), level(TALL.under), HUE.cream);
    // (le soubassement et sa baguette montent avec les marches)
    band(part, 0.3, level(0), slope(7), HUE.dado);
    band(part, 0.6, slope(6.6), slope(7.6), HUE.gold);
  }
  // (deux cadres dorés, leur bas dans la pente)
  for (const [t0, t1] of [
    [0.06, 0.28],
    [0.34, 0.55],
  ]) {
    band([t0, t1], 0.3, slope(10), level(35.5), HUE.gold);
    band([t0 + 0.015, t1 - 0.015], 0.6, slope(11.4), level(34.5), HUE.panel);
  }
}

function staircase(kit: Kit, f: Frame) {
  const { u, feet, landing, steps } = STAIR;
  const [u0, u1] = u;
  const rise = TALL.gallery / steps;
  for (const side of [0, 1] as const) {
    const [foot, head] = [feet[side], landing[side]];
    const at = (t: number) => foot + (head - foot) * t;
    for (let k = 0; k < steps; k++) {
      const [t0, t1] = [k / steps, (k + 1) / steps];
      const [a, b, z] = [at(t0), at(t1), (k + 1) * rise];
      const [w0, w1] = [stairEdge(t0), stairEdge(t1)];
      const tread = (inset: number, lift: number, color: string) => {
        const s0 = u0 + inset;
        kit.quad(
          f(s0, a, z + lift),
          f(w0 - inset, a, z + lift),
          f(w1 - inset, b, z + lift),
          f(s0, b, z + lift),
          color
        );
        const back = a + (foot < head ? -lift : lift);
        kit.quad(
          f(s0, back, z - rise),
          f(w0 - inset, back, z - rise),
          f(w0 - inset, back, z + lift),
          f(s0, back, z + lift),
          color === HUE.red ? HUE.redDark : "#dccfb8"
        );
      };
      tread(0, 0, HUE.marble);
      tread(5, 0.25, HUE.red);
      // (le flanc, une moulure sous la marche)
      kit.quad(f(w0, a, 0), f(w1, b, 0), f(w1, b, z), f(w0, a, z), HUE.ivory);
      kit.quad(
        f(w0 + 0.3, a, z - rise - 1.6),
        f(w1 + 0.3, b, z - 1.6),
        f(w1 + 0.3, b, z - 0.4),
        f(w0 + 0.3, a, z - rise - 0.4),
        HUE.gold
      );
    }
    for (let k = 0; k < 4; k++) {
      const [t0, t1] = [k / 4, (k + 1) / 4];
      balustrade(
        kit,
        f(stairEdge(t0) - 0.8, at(t0), 1 + t0 * (TALL.gallery - 1)),
        f(stairEdge(t1) - 0.8, at(t1), 1 + t1 * (TALL.gallery - 1)),
        6
      );
    }
    stairWall(kit, f, at);
    // (derrière, jusqu'au mur : une cloison et son miroir, sous la galerie)
    const back: Frame = (s, o, z) => f(s, foot + (foot < head ? -o : o), z);
    const [w0, w1] = [WING.u0 + WING.wall, u0];
    kit.panel(back, [w0, w1], 0, [0, TALL.under], HUE.cream);
    kit.panel(back, [w0 + 3, w1 - 3], 0.3, [7, 34], HUE.gold);
    kit.panel(back, [w0 + 4, w1 - 4], 0.5, [8, 33], "#c9d9d8");
    kit.slab(back, [w0, w1], [0, 0.6], [0, 4.6], HUE.dado);
    // (au pied : un pilastre et son globe)
    const [pu, pv] = [stairEdge(0) - 0.6, foot + (foot < head ? -1.6 : 1.6)];
    kit.slab(f, [pu - 1.8, pu + 1.8], [pv - 1.8, pv + 1.8], [0, 8], HUE.ivory);
    kit.slab(f, [pu - 2.2, pu + 2.2], [pv - 2.2, pv + 2.2], [8, 9], HUE.gold);
    kit.bar(f(pu, pv, 9), f(pu, pv, 14), 0.4, HUE.gold);
    kit.bulb(f(pu, pv, 16), 2.1, HUE.flame);
  }
  // Le palier, la niche dessous : une fontaine de fleurs entre deux rideaux
  const [a, b] = landing;
  const top = TALL.gallery;
  kit.quad(f(u0, a, top), f(u1, a, top), f(u1, b, top), f(u0, b, top), HUE.red);
  const g: Frame = (s, o, z) => f(u1 + o, (a + b) / 2 + s, z);
  const half = (b - a) / 2;
  kit.panel(g, [-half, half], 0, [0, top], HUE.ivory);
  archTrim(kit, g, 0, [13, 20, 31], 0.4, 1.8, HUE.gold, 12);
  const niche = archLine(0, 13, 20, 31, 12);
  for (let k = 1; k < niche.length; k++) {
    kit.quad(
      g(niche[k - 1][0], 0.2, 0),
      g(niche[k][0], 0.2, 0),
      g(niche[k][0], 0.2, niche[k][1]),
      g(niche[k - 1][0], 0.2, niche[k - 1][1]),
      k % 2 ? HUE.redDark : HUE.red
    );
  }
  kit.drum(g, [0, 3], [0, 7], 1.6, 2.2, 8, HUE.marble);
  kit.drum(g, [0, 3], [7, 9.6], 1.4, 3.8, 8, HUE.gold);
  bouquet(kit, g(0, 3, 12.4), 4.2, 3);
  for (const s of [-19, 19]) {
    kit.panel(g, [s - 3.6, s + 3.6], 0.3, [6, 33], HUE.goldDark);
    kit.panel(g, [s - 2.8, s + 2.8], 0.5, [6.8, 32.2], HUE.panel);
  }
  kit.bar(g(-half, 0.3, top), g(half, 0.3, top), 0.7, HUE.gold);
  balustrade(kit, g(-half, -0.8, top), g(half, -0.8, top));
}

/** L'estrade de l'orchestre : ses deux marches, son tapis, son rideau, son piano */
function stage(kit: Kit, f: Frame) {
  const { u, v, r, high } = STAGE;
  const at = (k: number, away: number, z: number): Vec =>
    f(
      u + Math.cos((k / 28) * TAU) * away,
      v + Math.sin((k / 28) * TAU) * away,
      z
    );
  for (const [away, z0, z1, color] of [
    [r, 0, high / 2, HUE.wood],
    [r - 4, high / 2, high, HUE.woodDark],
  ] as const) {
    for (let k = 0; k < 28; k++) {
      kit.quad(
        at(k, away, z0),
        at(k + 1, away, z0),
        at(k + 1, away, z1),
        at(k, away, z1),
        color
      );
      kit.tri(at(k, away, z1), at(k + 1, away, z1), f(u, v, z1), HUE.wood);
      kit.bar(at(k, away, z1), at(k + 1, away, z1), 0.35, HUE.gold, 3);
    }
  }
  for (let k = 0; k < 28; k++) {
    kit.tri(
      at(k, r - 9, high + 0.15),
      at(k + 1, r - 9, high + 0.15),
      f(u, v, high + 0.15),
      HUE.red
    );
  }
  // (le grand rideau, sous la galerie)
  for (let k = 0; k < 18; k++) {
    const [a, b] = [u - 45 + k * 5, u - 40 + k * 5];
    const deep = (n: number) => WING.v0 + GALLERY - 3.6 + (n % 2) * 2.2;
    const low = 9 + 13 * Math.abs(Math.sin((k / 17) * Math.PI * 2)) ** 0.5;
    kit.quad(
      f(a, deep(k), 38.6),
      f(b, deep(k + 1), 38.6),
      f(b, deep(k + 1), 38.6 - low),
      f(a, deep(k), 38.6 - low),
      k % 2 ? HUE.redDark : HUE.redLight
    );
  }
  piano(kit, kit.frame(DOMAIN.x + u + 14, DOMAIN.y + v - 10, 0.35, high));
}

/** Un piano à queue, son couvercle levé */
function piano(kit: Kit, g: Frame) {
  const shape: readonly Spot[] = [
    [-9, -5.5],
    [6, -5.5],
    [9, -3.6],
    [8.4, -0.6],
    [3, 1.4],
    [-1, 5.5],
    [-9, 5.5],
  ];
  shape.forEach((p, k) => {
    const q = shape[(k + 1) % shape.length];
    kit.quad(g(...p, 4), g(...q, 4), g(...q, 7), g(...p, 7), HUE.black);
    kit.tri(g(...p, 7), g(...q, 7), g(-3, -1, 7), HUE.goldDark);
    kit.tri(
      g(p[0], p[1], 8 + (p[1] + 5.5) * 0.9),
      g(q[0], q[1], 8 + (q[1] + 5.5) * 0.9),
      g(-3, -1, 12),
      "#322c38"
    );
  });
  for (const [a, b] of [
    [-7, -4],
    [-7, 4],
    [6, -4],
  ]) {
    kit.bar(g(a, b, 0), g(a, b, 4), 0.6, HUE.black);
  }
  kit.slab(g, [-11.4, -9], [-5, 5], [4.6, 5.6], HUE.black, HUE.linen);
  for (let k = 0; k < 9; k++) {
    kit.slab(g, [-10.2, -9], [-4.4 + k, -3.9 + k], [5.6, 5.9], HUE.black);
  }
  kit.slab(g, [-16, -13.4], [-2.4, 2.4], [2.2, 3], HUE.black, HUE.red);
}

/** La pyramide de coupes de champagne, sur son guéridon */
function glasses(kit: Kit, g: Frame) {
  for (let n = 0; n < 4; n++) {
    const z = n * 2.8;
    const count = [10, 7, 4, 1][n];
    const away = [4.8, 3.3, 1.7, 0][n];
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TAU + n * 0.4;
      const [s, o] = [Math.cos(a) * away, Math.sin(a) * away];
      kit.bar(g(s, o, z), g(s, o, z + 1.3), 0.14, "#e9f6ff", 3);
      kit.drum(
        g,
        [s, o],
        [z + 1.3, z + 2.8],
        0.4,
        1.05,
        6,
        "#d5e6ee",
        "#ffd977"
      );
    }
  }
}

/** Les coupes, à part (leur origine au bord du guéridon) : elles tremblent (gala-view.ts) */
export function pyramidModel(): BufferGeometry {
  return bakeRoom(
    model([0, 0], false, (kit) => glasses(kit, kit.frame(0, 0))),
    false
  );
}

/** Les travées du mur ouest que l'escalier cache */
const behindStair = (s: number) => s > 990 && s < 1210;

export function hallModel(): BufferGeometry {
  return bakeRoom(
    model(ORIGIN, false, (kit) => {
      const f = domain(kit);
      ballroomFloor(kit, f);
      for (const side of sides(f)) {
        wall(kit, side, GOLDEN, side.name === "west" ? behindStair : undefined);
        cornice(kit, side);
      }
      gallery(kit, f);
      staircase(kit, f);
      ballCeiling(kit, f);
      const g: Frame = (a, o, z) => f(PYRAMID[0] + a, PYRAMID[1] + o, z);
      kit.drum(g, [0, 0], [0, 5.4], 6.4, 6.4, 12, HUE.linen);
      kit.drum(g, [0, 0], [5.4, 6], 6.8, 6.8, 12, HUE.gold);
      stage(kit, f);
      rails(kit, f, RAILS);
      plants(kit, f, PLANTS);
      BUFFETS.forEach((at, k) => buffet(kit, f, at, k));
      for (const one of CHANDELIERS) {
        chandelier(kit, f, one);
      }
    })
  );
}

export function panesModel(): BufferGeometry {
  return model(ORIGIN, false, (kit) => {
    for (const side of sides(domain(kit))) {
      panes(kit, side, side.name === "west" ? behindStair : undefined);
    }
  });
}
