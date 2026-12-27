import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  CAFES,
  CLUB,
  FOUNTAIN,
  JETTIES,
  JETTY_HALF,
  KIOSK,
  LIGHT,
  PALMS,
  PALM_TALL,
  PAVE,
  QUAY,
  RAIL_TALL,
  SEA,
  type Spot,
  WET_EDGES,
  alongQuay,
  inside,
  offLine,
  quayEdge,
} from "./riviera-layout";
import type { RivieraPlan } from "./riviera-plan";
import {
  pitStall,
  podium,
  startGate,
  streamers,
  timingTower,
} from "./riviera-race";
import {
  CLOTHS,
  FLOWERS,
  type Frame,
  INK,
  type Kit,
  TAU,
  awning,
  chance,
  dome,
  model,
  palm,
  parasolTable,
  person,
  pickOf,
  planter,
  streetLamp,
} from "./riviera-shapes";

/**
 * Le quai et le môle du Grand Prix Riviera, en cinq morceaux : la dalle claire et ses
 * joints, les murs jusque sous l'eau, le garde-corps, la promenade et ses cafés, le
 * yacht-club, le phare, les pontons. Chacun se dessine d'un seul appel.
 */

export interface Cell {
  id: string;
  /** x0, y0, x1, y1 (carte) */
  box: readonly [number, number, number, number];
}
export const CELLS: readonly Cell[] = [
  { id: "quai-nord", box: [2900, 10_540, 3420, 10_985] },
  { id: "quai-depart", box: [2900, 10_985, 3420, 11_470] },
  { id: "esplanade", box: [2960, 11_470, 3420, 11_920] },
  { id: "epingle", box: [2540, 11_400, 2960, 11_920] },
  { id: "mole", box: [2540, 10_980, 2900, 11_400] },
];
export const cellMiddle = ({ box }: Cell): Spot => [
  (box[0] + box[2]) / 2,
  (box[1] + box[3]) / 2,
];
const holds = (cell: Cell, x: number, y: number) =>
  CELLS.find(
    ({ box }) => x >= box[0] && x < box[2] && y >= box[1] && y < box[3]
  ) === cell;

const TILE = 32;
const TILES = ["#e9ddc3", "#e3d5b8", "#eee3cc", "#dfd0b2"];
const JOINT = "#cbbb9a";

/** Le contour coupé par un rectangle (Sutherland-Hodgman) */
function clip(points: readonly Spot[], [x0, y0, x1, y1]: Cell["box"]): Spot[] {
  let out: Spot[] = [...points];
  for (const [axis, limit, keep] of [
    [0, x0, 1],
    [0, x1, -1],
    [1, y0, 1],
    [1, y1, -1],
  ] as const) {
    const all = out;
    out = [];
    all.forEach((p, k) => {
      const q = all[(k + 1) % all.length];
      const [a, b] = [(p[axis] - limit) * keep, (q[axis] - limit) * keep];
      if (a >= 0) {
        out.push(p);
      }
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
  }
  return out.filter(
    ([x, y], k) =>
      Math.hypot(
        x - out[(k + 1) % out.length][0],
        y - out[(k + 1) % out.length][1]
      ) > 0.05
  );
}

function paving(kit: Kit, plan: RivieraPlan, cell: Cell) {
  const { box } = cell;
  if (kit.far) {
    const whole = clip(QUAY, box);
    kit.flat(whole, PAVE, TILES[0]);
    return;
  }
  for (let x = Math.floor(box[0] / TILE) * TILE; x < box[2]; x += TILE) {
    for (let y = Math.floor(box[1] / TILE) * TILE; y < box[3]; y += TILE) {
      const own: Cell["box"] = [
        Math.max(x, box[0]),
        Math.max(y, box[1]),
        Math.min(x + TILE, box[2]),
        Math.min(y + TILE, box[3]),
      ];
      const [mx, my] = [(own[0] + own[2]) / 2, (own[1] + own[3]) / 2];
      const road = plan.track.near(mx, my);
      if (road.away < 24 && road.z < 12) {
        // (toute sous la piste)
        continue;
      }
      const tint = pickOf(TILES, chance(x, y) * 40);
      const edge = QUAY.some((_, k) => offLine(...quayEdge(k), mx, my) < 24);
      if (!edge) {
        if (inside(QUAY, mx, my)) {
          tile(kit, own, tint);
        }
        continue;
      }
      const part = clip(QUAY, own);
      if (part.length > 2) {
        kit.flat(part, PAVE, tint);
      }
    }
  }
}

/** Une dalle entière et ses deux joints */
function tile(kit: Kit, [x0, y0, x1, y1]: Cell["box"], tint: string) {
  const j = 0.9;
  const rect = (a: number, b: number, c: number, d: number, color: string) =>
    kit.quad(
      kit.at(a, b, PAVE),
      kit.at(c, b, PAVE),
      kit.at(c, d, PAVE),
      kit.at(a, d, PAVE),
      color
    );
  rect(x0 + j, y0 + j, x1, y1, tint);
  rect(x0, y0, x0 + j, y1, JOINT);
  rect(x0 + j, y0, x1, y0 + j, JOINT);
}

/** Les murs du quai, du liseré jusque sous l'eau ; bittes, échelles */
function walls(kit: Kit, cell: Cell) {
  QUAY.forEach((_, k) => {
    const [a, b] = quayEdge(k);
    const wet = WET_EDGES.includes(k);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const parts = Math.ceil(long / (kit.far ? 160 : 40));
    alongQuay(k, long / parts, 0).forEach(({ x, y, way }, n) => {
      if (!holds(cell, x - Math.sin(way) * 4, y + Math.cos(way) * 4)) {
        return;
      }
      const f = kit.frame(x, y, way);
      const h = long / parts / 2;
      if (!wet) {
        kit.panel(f, [-h, h], 0, [-3, PAVE], INK.stone);
        return;
      }
      if (kit.far) {
        kit.panel(f, [-h, h], 0, [-3, PAVE], INK.stone);
        return;
      }
      // (le liseré de pierre blanche, en saillie sur l'eau ; ses joints)
      const top = PAVE + 0.35;
      kit.slab(f, [-h, h], [-1, 5], [PAVE - 1.6, top], INK.ivory);
      kit.panel(
        f,
        [-h, h],
        -0.2,
        [2, PAVE - 1.6],
        n % 2 ? INK.stone : "#d2bf99"
      );
      kit.panel(f, [-h, h], -0.2, [-0.4, 2], INK.shade);
      kit.panel(f, [-h, h], -0.2, [-16, -0.4], "#6f7f62");
      for (const u of [-h, -h / 3, h / 3]) {
        kit.panel(f, [u - 0.3, u + 0.3], -0.35, [-0.4, PAVE - 1.6], INK.shade);
      }
      // (une bitte d'amarrage, un anneau de pneu contre le mur)
      const g = kit.frame(x, y, way, top);
      kit.drum(g, [0, 1], [0, 2.4], 1, 0.8, 6, INK.iron);
      kit.drum(g, [0, 1], [2.4, 3.2], 1.6, 1.4, 6, INK.iron);
      if (n % 3 === 1) {
        for (const u of [10, 13.4]) {
          kit.slab(
            f,
            [u - 0.3, u + 0.3],
            [-1.6, -1],
            [-6, top + 0.4],
            INK.steel
          );
        }
        for (let z = -5; z < PAVE; z += 1.8) {
          kit.slab(f, [10, 13.4], [-1.5, -1.1], [z, z + 0.4], INK.steel);
        }
      }
    });
  });
}

/** Le garde-corps bas, ses montants à boule dorée */
function railings(kit: Kit, plan: RivieraPlan, cell: Cell) {
  for (const [a, b] of plan.rails) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const step = kit.far ? 80 : 10;
    const count = Math.max(1, Math.round(long / step));
    for (let k = 0; k < count; k++) {
      const s = ((k + 0.5) / count) * long;
      const [x, y] = [a[0] + Math.cos(way) * s, a[1] + Math.sin(way) * s];
      if (!holds(cell, x, y)) {
        continue;
      }
      const f = kit.frame(x, y, way, PAVE);
      const h = long / count / 2;
      if (kit.far) {
        kit.panel(f, [-h, h], 0, [RAIL_TALL - 1.4, RAIL_TALL], INK.white);
        continue;
      }
      kit.slab(
        f,
        [-h, h],
        [-0.35, 0.35],
        [RAIL_TALL - 0.8, RAIL_TALL],
        INK.white
      );
      kit.slab(f, [-h, h], [-0.2, 0.2], [2.4, 2.8], INK.white);
      kit.slab(
        f,
        [-0.45, 0.45],
        [-0.45, 0.45],
        [0, RAIL_TALL + 0.3],
        INK.white
      );
      kit.drum(
        f,
        [0, 0],
        [RAIL_TALL + 0.2, RAIL_TALL + 1.3],
        0.8,
        0.3,
        4,
        INK.gold
      );
    }
  }
}

/** Un kiosque de café, sa coupe glacée (ou sa tasse) géante sur le toit */
function kiosk(kit: Kit, k: number) {
  const cafe = CAFES[k];
  const { u, v, tall } = KIOSK;
  const f = kit.frame(cafe.x, cafe.y, cafe.way, PAVE);
  const cloth = CLOTHS[cafe.hue];
  kit.slab(f, [-u, u], [-v, v], [0, 6], cloth, INK.ivory);
  kit.slab(f, [-u, u - 6], [-v, v], [6, tall], INK.cream);
  kit.slab(
    f,
    [-u - 1, u + 1],
    [-v - 1, v + 1],
    [tall, tall + 1.6],
    INK.ivory,
    cloth
  );
  const front: Frame = (a, b, z) => f(b, a, z);
  awning(
    kit,
    front,
    [-v - 0.5, v + 0.5],
    [u + 0.5, tall],
    [u + 8, tall - 4],
    8,
    cloth
  );
  if (kit.far) {
    return;
  }
  kit.slab(f, [u - 2.4, u + 1], [-v - 0.4, v + 0.4], [5.6, 6.6], INK.teak);
  for (const s of [-1, 1]) {
    kit.slab(f, [u - 1, u], [s * v - 0.5, s * v + 0.5], [6, tall], INK.ivory);
  }
  kit.window(3 + k, () =>
    kit.panel(front, [-v + 1, v - 1], u - 5.8, [7.4, tall - 2.6], INK.warm)
  );
  person(kit, (a, b, z) => f(u - 4 + a, b + 3, z + 1.4), 120 + k);
  const top = tall + 1.6;
  if (k % 2) {
    // (une glace à deux boules)
    kit.drum(f, [-1, 0], [top, top + 7.5], 0.7, 2.8, 8, "#d9a05c");
    kit.b.blob(f(-1, 0, top + 9), 3.2, 2.8, "#f7a8bd", 0.06);
    kit.b.blob(f(-1, 0.4, top + 12.6), 2.6, 2.4, INK.ivory, 0.06);
    kit.b.blob(f(-1, 0.4, top + 15.2), 0.8, 0.8, INK.red, 0.02);
  } else {
    kit.drum(f, [-1, 0], [top, top + 0.8], 5, 5.4, 12, INK.ivory);
    kit.drum(
      f,
      [-1, 0],
      [top + 0.8, top + 6],
      2.4,
      3.7,
      12,
      INK.ivory,
      "#6b4027"
    );
    kit.bar(f(-1, 3.4, top + 4.8), f(-1, 5.6, top + 4), 0.5, INK.ivory);
    kit.bar(f(-1, 5.6, top + 4), f(-1, 3, top + 2.2), 0.5, INK.ivory);
    kit.drum(f, [-1, 0], [top + 3, top + 4.2], 3.4, 3.62, 12, cloth);
  }
}

/** Le yacht-club : un paquebot blanc, ses hublots, sa passerelle vitrée */
function club(kit: Kit) {
  const { x, y, u, v } = CLUB;
  const f = kit.frame(x, y, 0, PAVE);
  const round = kit.far ? 6 : 14;
  // (des ponts aux bouts arrondis, empilés)
  const deck = (
    u0: number,
    u1: number,
    w: number,
    [z0, z1]: Spot,
    color: string,
    top = color
  ) => {
    kit.slab(f, [u0 + w, u1 - w], [-w, w], [z0, z1], color, top);
    for (const c of [u0 + w, u1 - w]) {
      kit.drum(f, [c, 0], [z0, z1], w, w, round, color, top);
    }
  };
  deck(-u, u, v, [-4, 1.4], INK.stone);
  deck(-u + 4, u - 4, v - 4, [1.4, 18], INK.white);
  deck(-u + 2, u - 2, v - 2, [18, 20], INK.navy, INK.teak);
  deck(-u + 20, u - 14, v - 9, [20, 34], INK.white);
  deck(-u + 17, u - 11, v - 6.5, [34, 35.6], INK.navy, INK.ivory);
  if (kit.far) {
    kit.window(2, () => {
      for (const s of [-1, 1]) {
        kit.panel(f, [-u + 28, u - 28], s * (v - 3.8), [6, 13], INK.glass);
        kit.panel(f, [-u + 38, u - 32], s * (v - 8.8), [24, 31], INK.glass);
      }
    });
    return;
  }
  for (const s of [-1, 1]) {
    const g: Frame = (a, b, z) => f(a, s * b, z);
    for (let k = 0; k < 6; k++) {
      const a = -26 + k * 10.4;
      kit.slab(g, [a - 3.9, a + 3.9], [v - 4, v - 3.4], [2, 14.4], INK.navy);
      kit.window(k * 3 + s, () =>
        kit.panel(g, [a - 3.2, a + 3.2], v - 3.2, [2.6, 13.6], INK.glass)
      );
      kit.panel(g, [a - 0.25, a + 0.25], v - 3, [2.6, 13.6], INK.white);
    }
    for (let k = 0; k < 5; k++) {
      const a = -18 + k * 9;
      kit.window(k * 5 + 7 + s, () =>
        kit.panel(g, [a - 3.9, a + 3.9], v - 8.6, [23.4, 31.4], INK.glass)
      );
    }
    awning(kit, g, [-32, 32], [v - 3.6, 17], [v + 1.4, 13.6], 16, INK.navy);
    // (la rambarde du pont promenade)
    for (let k = 0; k < 9; k++) {
      const a = -32 + k * 8;
      kit.slab(
        g,
        [a - 0.25, a + 0.25],
        [v - 3.2, v - 2.7],
        [20, 23.6],
        INK.white
      );
    }
    kit.slab(g, [-32, 32], [v - 3.2, v - 2.7], [23, 23.6], INK.gold);
  }
  for (const [c, r, z, lo] of [
    [-u + v, v - 4, 9.4, 1],
    [u - v, v - 4, 9.4, -1],
  ] as const) {
    for (let k = -2; k <= 2; k++) {
      // (les hublots des bouts)
      const a = (lo > 0 ? Math.PI : 0) + k * 0.52;
      const g: Frame = (s, o, h) =>
        f(
          c + Math.cos(a) * (r + o) - Math.sin(a) * s,
          Math.sin(a) * (r + o) + Math.cos(a) * s,
          h
        );
      const port = (n: number, d: number, o: number) =>
        g(Math.cos((n / 8) * TAU) * d, o, z + Math.sin((n / 8) * TAU) * d);
      for (let n = 0; n < 8; n++) {
        kit.tri(port(n, 3, 0.2), port(n + 1, 3, 0.2), g(0, 0.2, z), INK.gold);
      }
      kit.window(k + 9, () => {
        for (let n = 0; n < 8; n++) {
          kit.tri(
            port(n, 2.2, 0.45),
            port(n + 1, 2.2, 0.45),
            g(0, 0.45, z),
            INK.glass
          );
        }
      });
    }
  }
  // (une cheminée de paquebot, un mât de signaux)
  kit.drum(f, [-12, 0], [35.6, 47], 5, 4.4, 10, INK.red);
  kit.drum(f, [-12, 0], [43, 46], 4.7, 4.6, 10, INK.white);
  kit.drum(f, [-12, 0], [46, 48], 4.6, 4.5, 10, INK.navy, "#22303f");
  kit.drum(f, [16, 0], [35.6, 64], 0.5, 0.3, 5, INK.white, INK.gold);
  kit.bar(f(16, -6, 54), f(16, 6, 54), 0.25, INK.white, 3);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const [p, q] = [
        f(16, s * (6 - k * 1.9), 54 + k * 2.8),
        f(16, s * (4.6 - k * 1.9), 56.4 + k * 2.8),
      ];
      kit.quad(
        p,
        q,
        [q[0] + 3, q[1], q[2]],
        [p[0] + 3, p[1], p[2]],
        pickOf(CLOTHS, k + (s > 0 ? 2 : 0))
      );
    }
  }
}

/** La fontaine : trois vasques, l'eau qui retombe */
export function fountain(
  kit: Kit,
  { x, y, r }: { x: number; y: number; r: number },
  z = PAVE
) {
  const f = kit.frame(x, y, 0, z);
  const sides = kit.far ? 8 : 16;
  dome(
    kit,
    f,
    [0, 0],
    [
      [r, 0],
      [r, 4],
      [r - 2.4, 4.4],
      [r - 2.4, 2.6],
    ],
    sides,
    [INK.ivory, INK.cream]
  );
  kit.drum(f, [0, 0], [2.4, 3], r - 2.2, r - 2.2, sides, "#57b9cf", "#6fcfe0");
  kit.drum(f, [0, 0], [3, 11], 2, 1.5, 8, INK.ivory);
  kit.drum(f, [0, 0], [9, 11.6], 2, 8, sides, INK.sand, "#8fdcea");
  if (kit.far) {
    return;
  }
  kit.drum(f, [0, 0], [11, 17], 1.4, 1, 8, INK.ivory);
  kit.drum(f, [0, 0], [15.4, 17.4], 1.2, 4.4, 12, INK.sand, "#a5e6f0");
  kit.drum(f, [0, 0], [17.4, 22], 0.9, 0.2, 6, "#e4f8fb");
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    const at = (d: number, z: number, w: number): Vec =>
      f(
        Math.cos(a) * d - Math.sin(a) * w,
        Math.sin(a) * d + Math.cos(a) * w,
        z
      );
    kit.quad(
      at(7.8, 11.6, -0.5),
      at(7.8, 11.6, 0.5),
      at(10.4, 9, 0.6),
      at(10.4, 9, -0.6),
      "#dff6fa"
    );
    kit.quad(
      at(10.4, 9, -0.6),
      at(10.4, 9, 0.6),
      at(11.6, 3, 0.4),
      at(11.6, 3, -0.4),
      "#c5edf5"
    );
    if (k % 3 === 0) {
      kit.b.blob(
        at(r + 4, 1.8, 0),
        2.6,
        2.4,
        k % 2 ? INK.leaf : pickOf(FLOWERS, k),
        0.2
      );
    }
  }
}

/** Le phare du môle, rouge et blanc, sa galerie, sa lanterne */
export const LANTERN_Z = PAVE + LIGHT.tall - 11;
function lighthouse(kit: Kit) {
  const { x, y, r, tall, foot } = LIGHT;
  const f = kit.frame(x, y, 0, PAVE);
  const g = kit.frame(foot.x, foot.y, 0, PAVE);
  const sides = kit.far ? 6 : 12;
  kit.drum(g, [0, 0], [-2, 7], foot.r, foot.r - 0.6, 8, INK.stone);
  kit.drum(g, [0, 0], [7, 8.4], foot.r, foot.r, 8, INK.ivory);
  const [low, high] = [8, tall - 16];
  const bands = 6;
  for (let k = 0; k < bands; k++) {
    const at = (n: number) => r - (n / bands) * 1.8;
    kit.drum(
      f,
      [0, 0],
      [
        low + ((high - low) * k) / bands,
        low + ((high - low) * (k + 1)) / bands,
      ],
      at(k),
      at(k + 1),
      sides,
      k % 2 ? INK.white : INK.red
    );
  }
  kit.b.prism(
    f(0, 0, high - 1),
    f(0, 0, high + 1.4),
    5,
    6.8,
    sides,
    INK.ivory,
    INK.stone
  );
  kit.b.prism(
    f(0, 0, high + 1.4),
    f(0, 0, high + 9),
    3.2,
    3.2,
    8,
    INK.warm,
    INK.warm
  );
  for (let k = 0; k < 8; k++) {
    // (la lentille, qui luit)
    const p = (n: number, h: number): Vec =>
      f(Math.cos((n / 8) * TAU) * 3.4, Math.sin((n / 8) * TAU) * 3.4, high + h);
    kit.quad(
      p(k, 2.4),
      p(k + 1, 2.4),
      p(k + 1, 8.6),
      p(k, 8.6),
      INK.warm,
      true
    );
    if (!kit.far) {
      kit.bar(p(k, 1.4), p(k, 9), 0.3, INK.red, 3);
    }
  }
  dome(
    kit,
    f,
    [0, 0],
    [
      [4.6, high + 9],
      [3.8, high + 11.6],
      [1, high + 14],
    ],
    8,
    [INK.red, "#b93930"]
  );
  kit.drum(f, [0, 0], [high + 13.6, high + 17.4], 0.8, 0.2, 5, INK.gold);
  if (kit.far) {
    return;
  }
  for (let k = 0; k < 10; k++) {
    const p = (n: number, h: number): Vec =>
      f(
        Math.cos((n / 10) * TAU) * 6.5,
        Math.sin((n / 10) * TAU) * 6.5,
        high + h
      );
    kit.bar(p(k, 1.4), p(k, 4.6), 0.16, INK.iron, 3);
    kit.bar(p(k, 4.6), p(k + 1, 4.6), 0.2, INK.iron, 3);
    kit.bar(p(k, 3), p(k + 1, 3), 0.12, INK.iron, 3);
  }
  // (la porte vers le large, trois lucarnes, les marches)
  const west: Frame = (a, b, z) => f(-b, a, z);
  kit.slab(west, [-2.2, 2.2], [r - 1.4, r + 0.5], [low, low + 9], INK.ivory);
  kit.panel(west, [-1.5, 1.5], r + 0.7, [low, low + 8], INK.navy);
  for (let k = 0; k < 3; k++) {
    const z = 28 + k * 14;
    const out = r - ((z - low) / (high - low)) * 1.8;
    kit.slab(
      west,
      [-1.5, 1.5],
      [out - 1, out + 0.3],
      [z - 0.7, z + 4.6],
      INK.ivory
    );
    kit.window(k * 4 + 1, () =>
      kit.panel(west, [-0.9, 0.9], out + 0.45, [z, z + 4], INK.glassDark)
    );
  }
}

/** Un ponton de bois : ses planches, ses pieux, sa passerelle vers le quai */
function jettyModel(kit: Kit, k: number) {
  const { x, y, dir, long } = JETTIES[k];
  const f: Frame = (u, v, z) => kit.at(x + dir * u, y + v, SEA + z);
  const [from, half] = [12, JETTY_HALF];
  kit.slab(f, [from, long], [-half, half], [0.4, 2.2], INK.woodDark, INK.teak);
  if (kit.far) {
    return;
  }
  const count = Math.round((long - from) / 3.2);
  for (let n = 0; n < count; n++) {
    const u = from + n * 3.2;
    kit.quad(
      f(u, -half, 2.35),
      f(u + 2.7, -half, 2.35),
      f(u + 2.7, half, 2.35),
      f(u, half, 2.35),
      n % 2 ? "#d3a26c" : "#c4915a"
    );
  }
  // (la passerelle descend du liseré)
  const top = PAVE - SEA + 0.6;
  kit.quad(
    f(-2, -1.8, top),
    f(-2, 1.8, top),
    f(from + 3, 1.8, 2.8),
    f(from + 3, -1.8, 2.8),
    INK.wood
  );
  for (const s of [-1.8, 1.8]) {
    kit.bar(f(-1, s, top + 3.6), f(from + 2, s, 6), 0.2, INK.white, 3);
    kit.bar(f(from + 2, s, 2.4), f(from + 2, s, 6), 0.2, INK.white, 3);
  }
  for (let u = from + 4; u <= long; u += (long - from - 5) / 3) {
    for (const s of [-1, 1]) {
      kit.drum(f, [u, s * (half + 0.7)], [-6, 7], 0.8, 0.8, 6, INK.woodDark);
      kit.drum(f, [u, s * (half + 0.7)], [7, 8.4], 1.1, 0.3, 6, INK.white);
    }
  }
  kit.drum(f, [long - 2, 0], [2.2, 6], 0.35, 0.35, 4, INK.white);
  kit.bulb(f(long - 2, 0, 6.8), 0.9);
}

/** Des promeneurs, tournés vers la piste ou vers l'eau */
export const STROLLERS: readonly Spot[] = [
  [3073, 10_640],
  [3066, 10_726],
  [3056, 10_922],
  [3078, 11_052],
  [3086, 11_172],
  [3084, 11_208],
  [3216, 10_752],
  [3216, 10_792],
  [3076, 11_440],
  [3060, 11_440],
  [3118, 11_404],
  [3124, 11_702],
  [3160, 11_676],
  [3134, 11_776],
  [3158, 11_796],
  [3200, 11_744],
  [3330, 11_720],
  [2848, 11_700],
  [2872, 11_706],
  [2758, 11_520],
  [2744, 11_260],
  [2574, 11_330],
  [2574, 11_160],
  [2574, 11_440],
  [2700, 11_830],
  [2830, 11_852],
  [2940, 11_862],
  [3020, 11_850],
];

export function cellModel(
  plan: RivieraPlan,
  cell: Cell,
  far = false
): BufferGeometry {
  const own = (x: number, y: number) => holds(cell, x, y);
  return model(cellMiddle(cell), far, (kit) => {
    paving(kit, plan, cell);
    walls(kit, cell);
    railings(kit, plan, cell);
    for (const [x, y, size] of PALMS) {
      if (own(x, y)) {
        palm(kit, x, y, PAVE, size, PALM_TALL);
        if (!far) {
          kit.drum(
            kit.frame(x, y, 0, PAVE),
            [0, 0],
            [0, 1.2],
            4.2,
            3.8,
            8,
            INK.sand,
            "#6b5138"
          );
        }
      }
    }
    for (const [x, y] of plan.lamps) {
      if (own(x, y)) {
        streetLamp(kit, x, y, PAVE, Math.PI / 2);
      }
    }
    for (const { x, y, way } of plan.planters) {
      if (own(x, y)) {
        planter(kit, x, y, PAVE, way);
      }
    }
    CAFES.forEach((cafe, k) => {
      if (own(cafe.x, cafe.y)) {
        kiosk(kit, k);
        for (const [x, y] of cafe.tables) {
          parasolTable(kit, x, y, PAVE, cafe.hue);
        }
      }
    });
    JETTIES.forEach(({ x, y, dir }, k) => {
      if (own(x + dir * 20, y)) {
        jettyModel(kit, k);
      }
    });
    if (!far) {
      for (const [k, [x, y]] of STROLLERS.entries()) {
        if (own(x, y)) {
          person(kit, kit.frame(x, y, chance(k, 8) * TAU, PAVE), 200 + k);
        }
      }
    }
    if (own(CLUB.x, CLUB.y)) {
      club(kit);
      fountain(kit, FOUNTAIN);
    }
    if (own(LIGHT.x, LIGHT.y)) {
      lighthouse(kit);
    }
    if (cell.id === "quai-depart") {
      startGate(kit, plan);
      timingTower(kit);
      podium(kit);
      for (let k = 0; k < 6; k++) {
        pitStall(kit, k);
      }
    }
    plan.pennants.forEach((feet, k) => {
      const y = (feet[0][1] + feet[1][1]) / 2;
      if (own(3100, y)) {
        streamers(kit, feet, k);
      }
    });
  });
}
