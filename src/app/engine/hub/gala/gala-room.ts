import type { Vec } from "../../world/lowpoly";
import {
  chance,
  FLOWERS,
  type Frame,
  type Kit,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import {
  BAY,
  DOMAIN,
  DOOR,
  DOORS,
  GLASS,
  MIDDLE,
  type Spot,
  TALL,
  WING,
} from "./gala-layout";

/**
 * L'intérieur de la salle de bal : murs crème à moulures dorées, hautes fenêtres et leurs
 * rideaux rouges, colonnes et galerie, double escalier, plafond peint, lustres, estrade et
 * buffets. D'une seule pièce, sa lumière peinte dedans (gala-light.ts).
 */

/** Ce qui change d'une salle à l'autre : ses murs, ses panneaux, ses rideaux */
export interface Tint {
  wall: string;
  panel: string;
  dado: string;
  drape: readonly [dark: string, light: string, plain: string];
}

export const HUE = {
  cream: "#f4e4c1",
  ivory: "#fdf4de",
  panel: "#ecd5a6",
  dado: "#b9805a",
  gold: "#e4ae3e",
  goldDark: "#b98328",
  red: "#b3202e",
  redDark: "#8b1524",
  redLight: "#cc3040",
  marble: "#f1e9dc",
  wood: "#8a4f2c",
  woodDark: "#5f3420",
  black: "#1f1b22",
  linen: "#fbf5ea",
  glass: "#dff1f7",
  sky: "#9ccdea",
  skyDeep: "#86bfe6",
  cloud: "#fffaf0",
  flame: "#ffe7a8",
  leaf: "#4c8a4a",
} as const;

export const GOLDEN: Tint = {
  wall: HUE.cream,
  panel: HUE.panel,
  dado: HUE.dado,
  drape: [HUE.redDark, HUE.redLight, HUE.red],
};

/** Le modèle, son origine au milieu de l'aile, au ras du sol */
export const ORIGIN: Spot = [DOMAIN.x + MIDDLE[0], DOMAIN.y + MIDDLE[1]];
/** Un point (u, v, z) du domaine dans un modèle de l'aile */
export const domain = (kit: Kit): Frame => kit.frame(DOMAIN.x, DOMAIN.y);

/** Un mur vu de la salle : s le long, o vers l'intérieur, z au-dessus du sol */
export interface Side {
  name: "north" | "south" | "west" | "east";
  g: Frame;
  from: number;
  to: number;
  door?: number;
}
/** Une salle : ses quatre murs (leur milieu), ses portes */
export interface Hall {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  doors: Partial<Record<Side["name"], number>>;
}
export const BALL: Hall = { ...WING, doors: DOORS };
export function sides(
  f: Frame,
  { u0, u1, v0, v1, doors }: Hall = BALL
): readonly Side[] {
  return [
    {
      name: "north",
      g: (s, o, z) => f(s, v0 + o, z),
      from: u0,
      to: u1,
      door: doors.north,
    },
    {
      name: "south",
      g: (s, o, z) => f(s, v1 - o, z),
      from: u0,
      to: u1,
      door: doors.south,
    },
    {
      name: "west",
      g: (s, o, z) => f(u0 + o, s, z),
      from: v0,
      to: v1,
      door: doors.west,
    },
    {
      name: "east",
      g: (s, o, z) => f(u1 - o, s, z),
      from: v0,
      to: v1,
      door: doors.east,
    },
  ];
}

/** L'arc d'une ouverture : de sa naissance gauche à la droite */
export function archLine(
  s: number,
  half: number,
  spring: number,
  top: number,
  parts: number,
  grow = 0
): Spot[] {
  return Array.from({ length: parts + 1 }, (_, k) => {
    const a = Math.PI - (k / parts) * Math.PI;
    return [
      s + Math.cos(a) * (half + grow),
      spring + Math.sin(a) * (top - spring + grow),
    ];
  });
}

/** Un pan de mur percé d'une porte voûtée, de s0 à s1, du sol à `high` */
export function pierced(
  kit: Kit,
  g: Frame,
  [s0, s1]: Spot,
  door: number,
  o: number,
  high: number,
  color: string
) {
  const { half, spring, top } = DOOR;
  kit.panel(g, [s0, door - half], o, [0, high], color);
  kit.panel(g, [door + half, s1], o, [0, high], color);
  const line = archLine(door, half, spring, top, 16);
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    kit.quad(
      g(a[0], o, a[1]),
      g(b[0], o, b[1]),
      g(b[0], o, high),
      g(a[0], o, high),
      color
    );
  }
}

/** Le bandeau qui suit l'arc et ses jambages */
export function archTrim(
  kit: Kit,
  g: Frame,
  s: number,
  [half, spring, top]: readonly [number, number, number],
  o: number,
  wide: number,
  color: string,
  parts = 16,
  foot = 0
) {
  const [low, high] = [
    archLine(s, half, spring, top, parts),
    archLine(s, half, spring, top, parts, wide),
  ];
  for (let k = 1; k <= parts; k++) {
    kit.quad(
      g(low[k - 1][0], o, low[k - 1][1]),
      g(low[k][0], o, low[k][1]),
      g(high[k][0], o, high[k][1]),
      g(high[k - 1][0], o, high[k - 1][1]),
      color
    );
  }
  for (const side of [-1, 1]) {
    kit.panel(
      g,
      [s + side * half, s + side * (half + wide)],
      o,
      [foot, spring],
      color
    );
  }
}

/** Un rideau de velours retenu d'un côté de la fenêtre : ses plis, son embrasse */
function drape(
  kit: Kit,
  g: Frame,
  s: number,
  side: number,
  high: number,
  [dark, light]: Tint["drape"]
) {
  const folds = 5;
  const tie = 14;
  const rows = [
    { z: high, near: 0, far: 7.6 },
    { z: tie + 7, near: 2.4, far: 7.8 },
    { z: tie, near: 5, far: 7.6 },
    { z: 1, near: 3.4, far: 8.2 },
  ];
  for (let n = 1; n < rows.length; n++) {
    const [a, b] = [rows[n - 1], rows[n]];
    for (let k = 0; k < folds; k++) {
      const at = (row: (typeof rows)[number], t: number) =>
        s + side * (row.near + ((row.far - row.near) * t) / folds);
      const deep = (t: number) => 1.2 + (t % 2) * 1.3;
      kit.quad(
        g(at(a, k), deep(k), a.z),
        g(at(a, k + 1), deep(k + 1), a.z),
        g(at(b, k + 1), deep(k + 1), b.z),
        g(at(b, k), deep(k), b.z),
        k % 2 ? dark : light
      );
    }
  }
  kit.slab(
    g,
    [s + side * 4.6, s + side * 8],
    [1, 2.9],
    [tie - 0.6, tie + 0.8],
    HUE.gold
  );
}

/** Une travée du mur : dessous une fenêtre et ses rideaux, dessus un médaillon */
function wallBay(
  kit: Kit,
  g: Frame,
  s: number,
  seed: number,
  window: boolean,
  tint: Tint
) {
  if (window) {
    archTrim(kit, g, s, [9, 26, 33], 0.5, 1.5, HUE.gold, 10, 6);
    kit.slab(g, [s - 11, s + 11], [0, 1.4], [4.8, 6], HUE.ivory);
    // (la tringle, la cantonnière et ses pompons)
    kit.bar(g(s - 21, 2.4, 36.4), g(s + 21, 2.4, 36.4), 0.55, HUE.gold);
    for (const side of [-1, 1]) {
      drape(kit, g, s + side * 11, side, 36, tint.drape);
    }
    for (let k = 0; k < 4; k++) {
      const [a, b] = [s - 20 + k * 10, s - 10 + k * 10];
      const mid = (a + b) / 2;
      kit.quad(
        g(a, 2.9, 36.4),
        g(b, 2.9, 36.4),
        g(b, 2.9, 33.6),
        g(a, 2.9, 33.6),
        tint.drape[2]
      );
      kit.tri(
        g(a, 2.9, 33.6),
        g(b, 2.9, 33.6),
        g(mid, 2.9, 30.4),
        tint.drape[1]
      );
      kit.b.blob(g(mid, 2.9, 30), 0.7, 0.7, HUE.gold, 0.02);
    }
  } else {
    // (un grand miroir doré)
    kit.panel(g, [s - 12, s + 12], 0.3, [8, 34], HUE.gold);
    kit.panel(g, [s - 10.6, s + 10.6], 0.6, [9.4, 32.6], "#c9d9d8");
    kit.tri(
      g(s - 10.6, 0.8, 14),
      g(s + 3, 0.8, 32.6),
      g(s - 4, 0.8, 32.6),
      "#e4eeea"
    );
    for (const side of [-1, 1]) {
      for (const [z0, z1] of [
        [9, 20],
        [22, 33],
      ] as const) {
        kit.panel(
          g,
          [s + side * 15, s + side * 24],
          0.25,
          [z0, z1],
          HUE.goldDark
        );
        kit.panel(
          g,
          [s + side * 15.7, s + side * 23.3],
          0.45,
          [z0 + 0.7, z1 - 0.7],
          tint.panel
        );
      }
    }
  }
  // (à l'étage : un médaillon peint entre deux panneaux)
  const oval = (k: number, r: number, o: number): Vec =>
    g(
      s + Math.cos((k / 14) * TAU) * r * 1.35,
      o,
      50.5 + Math.sin((k / 14) * TAU) * r
    );
  for (let k = 0; k < 14; k++) {
    kit.tri(
      oval(k, 5.4, 0.3),
      oval(k + 1, 5.4, 0.3),
      g(s, 0.3, 50.5),
      HUE.gold
    );
    kit.tri(
      oval(k, 4.5, 0.6),
      oval(k + 1, 4.5, 0.6),
      g(s, 0.6, 50.5),
      pickOf(["#7a9dbb", "#a96a5a", "#7f9a72"], seed)
    );
  }
  for (const side of [-1, 1]) {
    kit.panel(g, [s + side * 11, s + side * 25], 0.25, [45, 56], HUE.goldDark);
    kit.panel(
      g,
      [s + side * 11.8, s + side * 24.2],
      0.45,
      [45.8, 55.2],
      tint.panel
    );
  }
}

/** Une applique entre deux travées : ses trois bougies */
export function sconce(kit: Kit, g: Frame, s: number, z: number) {
  kit.slab(g, [s - 0.8, s + 0.8], [0, 0.6], [z - 3, z + 2], HUE.gold);
  for (const k of [-1, 0, 1]) {
    kit.bar(g(s, 0.6, z - 1), g(s + k * 2.6, 2.6, z), 0.25, HUE.gold, 3);
    kit.slab(
      g,
      [s + k * 2.6 - 0.4, s + k * 2.6 + 0.4],
      [2.2, 3],
      [z, z + 1.8],
      HUE.ivory
    );
    kit.bulb(g(s + k * 2.6, 2.6, z + 2.8), 0.75, HUE.flame);
  }
}

/** Les travées d'un mur : leur milieu, leur rang ; pas devant sa porte */
export function bays({ from, to, door }: Side) {
  const out: { a: number; b: number; mid: number; k: number }[] = [];
  const runs: Spot[] =
    door === undefined
      ? [[from, to]]
      : [
          [from, door - BAY],
          [door + BAY, to],
        ];
  for (const [low, high] of runs) {
    const count = Math.max(1, Math.round((high - low) / BAY));
    const wide = (high - low) / count;
    for (let k = 0; wide > 1 && k < count; k++) {
      const a = low + k * wide;
      out.push({
        a,
        b: a + wide,
        mid: a + wide / 2,
        k: Math.round((a - from) / BAY),
      });
    }
  }
  return out;
}

/** Un mur entier, sa porte, ses rideaux ; `hidden` : les travées laissées nues */
export function wall(
  kit: Kit,
  side: Side,
  tint: Tint = GOLDEN,
  hidden: (s: number) => boolean = () => false
) {
  const { g: raw, door } = side;
  // (o : 0 sur la face du mur)
  const g: Frame = (s, o, z) => raw(s, o + WING.wall, z);
  const high = TALL.eave;
  for (const { a, b, mid, k } of bays(side)) {
    kit.panel(g, [a, b], 0, [0, high], tint.wall);
    if (!hidden(mid) && b - a > BAY - 12) {
      wallBay(kit, g, mid, k, windowAt(k), tint);
    }
    kit.slab(g, [a, b], [0, 0.5], [0, 4.6], tint.dado);
    kit.slab(g, [a, b], [0, 0.9], [4.2, 4.8], HUE.gold);
    if (
      a > side.from + 1 &&
      !(door !== undefined && Math.abs(a - door) <= BAY)
    ) {
      sconce(kit, g, a, 24);
    }
  }
  if (door === undefined) {
    return;
  }
  pierced(kit, g, [door - BAY, door + BAY], door, 0, high, tint.wall);
  archTrim(
    kit,
    g,
    door,
    [DOOR.half, DOOR.spring, DOOR.top],
    0.7,
    2.4,
    HUE.gold
  );
  for (const way of [-1, 1]) {
    // (de lourds rideaux de part et d'autre)
    for (let n = 0; n < 6; n++) {
      const s0 = door + way * (DOOR.half + 4 + n * 2.4);
      kit.quad(
        g(s0, n % 2 ? 1 : 2.6, 37),
        g(s0 + way * 2.4, n % 2 ? 2.6 : 1, 37),
        g(s0 + way * 2.4, n % 2 ? 2.6 : 1, 0.5),
        g(s0, n % 2 ? 1 : 2.6, 0.5),
        tint.drape[n % 2 ? 0 : 1]
      );
    }
    sconce(kit, g, door + way * 51, 24);
  }
}

/** La corniche dorée, la voussure jusqu'au plafond et ses nervures */
export function cornice(kit: Kit, { g: raw, from, to }: Side) {
  const g: Frame = (s, o, z) => raw(s, o + WING.wall, z);
  const high = TALL.eave;
  const count = Math.round((to - from) / BAY);
  const wide = (to - from) / count;
  kit.slab(
    g,
    [from, to],
    [0, 1.6],
    [high - 2.4, high],
    HUE.gold,
    HUE.gold,
    true
  );
  const deep = 22;
  const cove = (s: number, t: number, lift = 0): Vec => {
    const a = (t * Math.PI) / 2;
    const o = (1 - Math.cos(a)) * deep;
    const inset = Math.min(Math.max(s, from + 3 + o), to - 3 - o);
    return g(
      inset,
      o + lift,
      high + Math.sin(a) * (TALL.ceiling - high) - lift
    );
  };
  const rows = 4;
  for (let k = 0; k < count; k++) {
    const [a, b] = [from + k * wide, from + (k + 1) * wide];
    for (let n = 0; n < rows; n++) {
      const [t0, t1] = [n / rows, (n + 1) / rows];
      kit.quad(
        cove(a, t0),
        cove(b, t0),
        cove(b, t1),
        cove(a, t1),
        n % 2 ? HUE.cream : HUE.ivory
      );
      if (k > 0) {
        kit.quad(
          cove(a - 1, t0, 0.4),
          cove(a + 1, t0, 0.4),
          cove(a + 1, t1, 0.4),
          cove(a - 1, t1, 0.4),
          HUE.gold
        );
      }
    }
  }
}

/** Une travée sur deux a sa fenêtre, dedans comme dehors */
export const windowAt = (bay: number) => bay % 2 === 1 || bay === 0;

/** Un balustre doré entre deux points : ses barreaux, sa main courante */
export function balustrade(kit: Kit, p: Vec, q: Vec, tall = 6, step = 4.2) {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const count = Math.max(1, Math.round(long / step));
  const at = (t: number, up: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t + up,
  ];
  for (let k = 0; k <= count; k++) {
    const t = k / count;
    kit.b.prism(at(t, 0), at(t, tall * 0.45), 0.3, 0.75, 4, HUE.goldDark);
    kit.b.prism(at(t, tall * 0.45), at(t, tall), 0.75, 0.3, 4, HUE.goldDark);
  }
  kit.bar(at(0, tall), at(1, tall), 0.7, HUE.gold);
  kit.bar(at(0, 0.4), at(1, 0.4), 0.45, HUE.gold);
}

/** Un bouquet rond */
export function bouquet(kit: Kit, [x, y, z]: Vec, r: number, seed: number) {
  kit.b.blob([x, y, z], r, r * 0.8, HUE.leaf, 0.2);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + seed;
    const up = k % 2 ? 0.55 : 0.15;
    kit.b.blob(
      [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, z + up * r],
      r * 0.36,
      r * 0.34,
      pickOf([...FLOWERS, HUE.linen], k + seed),
      0.1
    );
  }
}

/** Un caisson : son cadre doré, son ciel, ses nuages */
export function coffer(kit: Kit, f: Frame, us: Spot, vs: Spot, seed: number) {
  const z = TALL.ceiling;
  const flat = ([s0, s1]: Spot, [t0, t1]: Spot, h: number, color: string) =>
    kit.quad(f(s0, t0, h), f(s1, t0, h), f(s1, t1, h), f(s0, t1, h), color);

  flat(us, vs, z, HUE.ivory);
  const inset = (d: number): readonly [Spot, Spot] => [
    [us[0] + d, us[1] - d],
    [vs[0] + d, vs[1] - d],
  ];
  flat(...inset(4), z - 0.5, HUE.gold);
  flat(...inset(5.6), z - 1, HUE.sky);
  flat(...inset(12), z - 1.3, HUE.skyDeep);
  // (deux nuages par caisson : une base plate, des bosses au-dessus)
  const [w, h] = [us[1] - us[0], vs[1] - vs[0]];
  for (let k = 0; k < 2; k++) {
    const long = Math.min(w, h) * (0.2 + 0.05 * chance(seed, k));
    const cu = us[0] + w * (k ? 0.68 : 0.32);
    const cv = vs[0] + h * (0.36 + 0.3 * chance(k, seed));
    const puff = (t: number): Spot => {
      const a = Math.PI * t;
      const bump = 0.72 + 0.28 * Math.abs(Math.sin(a * 3.5));
      return [cu - Math.cos(a) * long, cv - Math.sin(a) * long * 0.8 * bump];
    };
    const parts = 28;
    for (const [grow, dz, color] of [
      [1, 1.7, "#fbe3c8"],
      [0.8, 2, HUE.cloud],
    ] as const) {
      for (let i = 0; i < parts; i++) {
        const at = (t: number): Vec => {
          const [pu, pv] = puff(t);
          return f(cu + (pu - cu) * grow, cv + (pv - cv) * grow, z - dz);
        };
        kit.tri(at(i / parts), at((i + 1) / parts), f(cu, cv, z - dz), color);
      }
    }
  }
}

export const split = (from: number, to: number, count: number): Spot[] =>
  Array.from({ length: count }, (_, k): Spot => [
    from + ((to - from) * k) / count,
    from + ((to - from) * (k + 1)) / count,
  ]);

/** Le plafond du bal : ses caissons de ciel peint, le puits de la verrière */
export function ballCeiling(kit: Kit, f: Frame) {
  const [a0, a1, b0, b1] = GLASS;
  const z = TALL.ceiling;
  const edge = 25;
  const [u0, u1] = [WING.u0 + edge - 1, WING.u1 - edge + 1];
  const [v0, v1] = [WING.v0 + edge - 1, WING.v1 - edge + 1];
  split(u0, u1, 5).forEach((us, k) => {
    coffer(kit, f, us, [v0, b0], k + 1);
    coffer(kit, f, us, [b1, v1], k + 11);
  });
  split(b0, b1, 2).forEach((vs, k) => {
    coffer(kit, f, [u0, a0], vs, k + 21);
    coffer(kit, f, [a1, u1], vs, k + 31);
  });
  // (le puits : ses quatre joues, son cordon doré)
  const ring: readonly Spot[] = [
    [a0, b0],
    [a1, b0],
    [a1, b1],
    [a0, b1],
  ];
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % 4];
    kit.quad(
      f(...p, z),
      f(...q, z),
      f(...q, TALL.glass),
      f(...p, TALL.glass),
      HUE.ivory
    );
    kit.bar(f(...p, z - 0.6), f(...q, z - 0.6), 1.5, HUE.gold);
    kit.bar(f(...p, z + 7), f(...q, z + 7), 0.7, HUE.gold);
  });
}

export function chandelier(
  kit: Kit,
  f: Frame,
  [u, v, low, r]: readonly [number, number, number, number]
) {
  const { b } = kit;
  const big = r > 14;
  const hook = big ? TALL.vault - 1 : TALL.ceiling;
  kit.bar(f(u, v, low + r * 0.9), f(u, v, hook), 0.35, HUE.goldDark, 3);
  const tiers = big
    ? [
        [r, low, 16],
        [r * 0.68, low + 8, 12],
        [r * 0.36, low + 15, 6],
      ]
    : [
        [r, low, 10],
        [r * 0.55, low + 5.4, 6],
      ];
  kit.drum(f, [u, v], [low - 2, low + r * 0.9], 0.9, 0.5, 6, HUE.gold);
  for (const [ring, z, count] of tiers) {
    const at = (k: number, away: number, h: number): Vec => {
      const a = (k / count) * TAU;
      return f(u + Math.cos(a) * away, v + Math.sin(a) * away, h);
    };
    for (let k = 0; k < count; k++) {
      kit.bar(at(k, ring, z), at(k + 1, ring, z), 0.55, HUE.gold);
      if (k % 2 === 0) {
        kit.bar(at(k, 0.6, z + 3), at(k, ring, z), 0.3, HUE.gold, 3);
      }
      b.prism(at(k, ring, z), at(k, ring, z + 2.2), 0.42, 0.42, 4, HUE.linen);
      kit.bulb(at(k, ring, z + 3.4), 0.95, HUE.flame);
      // (les pampilles)
      kit.tri(
        at(k - 0.16, ring, z - 0.4),
        at(k + 0.16, ring, z - 0.4),
        at(k, ring, z - 3.4),
        "#e9f6ff",
        true
      );
      kit.tri(
        at(k, ring, z - 0.4),
        at(k + 1, ring, z - 0.4),
        at(k + 0.5, ring * 0.86, z - 2.6),
        "#d5e6ee"
      );
    }
  }
  b.blob(f(u, v, low - 3.4), 1.6, 2, "#e9f6ff", 0.05, true);
}

/** Un buffet : sa nappe à festons, ses plats, sa pièce montée, ses candélabres */
export function buffet(kit: Kit, f: Frame, [u, v]: Spot, seed: number) {
  const g: Frame = (s, o, z) => f(u + s, v + o, z);
  kit.slab(g, [-30, 30], [-5, 5], [0, 6], HUE.linen);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 10; k++) {
      kit.tri(
        g(-30 + k * 6, side * 5.2, 6),
        g(-24 + k * 6, side * 5.2, 6),
        g(-27 + k * 6, side * 5.2, 2.6),
        k % 2 ? HUE.red : HUE.gold
      );
    }
  }
  // (la pièce montée)
  for (const [r, z0, z1] of [
    [4.4, 6.6, 9.6],
    [3.3, 9.6, 12.4],
    [2.2, 12.4, 15],
  ]) {
    kit.drum(g, [0, 0], [z0, z1], r, r, 10, HUE.linen, "#f6dfe2");
    kit.drum(
      g,
      [0, 0],
      [z1 - 0.7, z1 + 0.1],
      r + 0.25,
      r + 0.25,
      10,
      "#e58a9a"
    );
  }
  kit.drum(g, [0, 0], [6, 6.6], 5.4, 5.4, 10, HUE.gold);
  kit.b.blob(g(0, 0, 15.8), 0.9, 0.9, HUE.red, 0.05);
  for (const side of [-1, 1]) {
    // (un candélabre, des plats : fruits, homard, petits fours)
    const c = side * 10;
    kit.bar(g(c, 0, 6), g(c, 0, 12), 0.4, HUE.gold);
    for (const k of [-1, 0, 1]) {
      kit.bar(g(c, 0, 9.6), g(c + k * 2.2, 0, 11.6), 0.25, HUE.gold, 3);
      kit.bulb(g(c + k * 2.2, 0, k ? 13 : 13.6), 0.7, HUE.flame);
    }
    kit.drum(g, [side * 17, 0], [6, 6.6], 3.4, 3.8, 10, "#d9dfe4");
    for (let k = 0; k < 6; k++) {
      kit.b.blob(
        g(
          side * 17 + Math.cos(k * 1.05) * (k ? 1.8 : 0),
          Math.sin(k * 1.05) * (k ? 1.8 : 0),
          k ? 7.4 : 8.6
        ),
        1,
        1,
        pickOf(["#d8453a", "#f0b03a", "#7aa83f", "#8a4a8f"], k + seed),
        0.08
      );
    }
    kit.drum(g, [side * 25, 0], [6, 6.5], 3.2, 3.4, 10, "#d9dfe4");
    for (let k = 0; k < 9; k++) {
      const [a, o] = [
        side * 25 - 1.8 + (k % 3) * 1.8,
        -1.8 + Math.floor(k / 3) * 1.8,
      ];
      kit.slab(
        g,
        [a - 0.6, a + 0.6],
        [o - 0.6, o + 0.6],
        [6.5, 7.6],
        k % 2 ? "#6f3d25" : "#e7b469",
        "#f7dfb8"
      );
    }
  }
}

export function rails(kit: Kit, f: Frame, lines: readonly (readonly Spot[])[]) {
  for (const line of lines) {
    // (un segment sur deux : ils sont courts dans les virages)
    const points = line.filter((_, k) => k % 2 === 0 || k === line.length - 1);
    for (let k = 1; k < points.length; k++) {
      balustrade(kit, f(...points[k - 1], 0), f(...points[k], 0), 6.6);
    }
    for (const [u, v] of [line[0], line.at(-1)]) {
      kit.slab(f, [u - 1.6, u + 1.6], [v - 1.6, v + 1.6], [0, 8], HUE.marble);
      kit.b.blob(f(u, v, 9.2), 1.5, 1.4, HUE.gold, 0.02);
    }
  }
}

/** Des plantes en caisse dans les coins */
export function plants(
  kit: Kit,
  f: Frame,
  spots: readonly (readonly [number, number, number])[]
) {
  for (const [u, v, seed] of spots) {
    kit.slab(
      f,
      [u - 3.4, u + 3.4],
      [v - 3.4, v + 3.4],
      [0, 5.6],
      HUE.ivory,
      "#6b4a30"
    );
    kit.slab(
      f,
      [u - 3.7, u + 3.7],
      [v - 3.7, v + 3.7],
      [4.8, 5.8],
      HUE.gold,
      "#6b4a30"
    );
    kit.bar(f(u, v, 5.6), f(u, v, 12), 0.6, HUE.wood);
    kit.b.blob(f(u, v, 15.4), 5, 5, HUE.leaf, 0.16);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + seed;
      kit.b.blob(
        f(u + Math.cos(a) * 4, v + Math.sin(a) * 4, 14 + (k % 3) * 2),
        0.9,
        0.9,
        "#f0922e",
        0.05
      );
    }
  }
}

/** Les vitres vues de la salle : à part, leur jour suit l'heure (gala-view.ts) */
export function panes(
  kit: Kit,
  side: Side,
  hidden: (s: number) => boolean = () => false
) {
  const g: Frame = (s, o, z) => side.g(s, o + WING.wall, z);
  for (const { a, b, mid: s, k } of bays(side)) {
    if (!windowAt(k) || hidden(s) || b - a <= BAY - 12) {
      continue;
    }
    kit.panel(g, [s - 9, s + 9], 0.25, [6, 26], HUE.glass);
    const line = archLine(s, 9, 26, 33, 10);
    for (let n = 1; n < line.length; n++) {
      kit.tri(
        g(line[n - 1][0], 0.25, line[n - 1][1]),
        g(line[n][0], 0.25, line[n][1]),
        g(s, 0.25, 26),
        "#c5e4f2"
      );
    }
    for (const bar of [-3, 3]) {
      kit.panel(g, [s + bar - 0.35, s + bar + 0.35], 0.5, [6, 31], "#b9a57e");
    }
    for (const z of [15, 26]) {
      kit.panel(g, [s - 9, s + 9], 0.5, [z - 0.35, z + 0.35], "#b9a57e");
    }
  }
}
