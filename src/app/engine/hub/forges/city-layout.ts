import { FOREWOMAN, SPARES } from "./forge-folk";
import type { Racer } from "../../models/racer";
import { type Bar, offBar, type Post, Solids } from "../eastcoast/solids";
import type { IslandStrip } from "../hub-platforms";
import { PAVING, QUAYS, SHOPS, SQUARE, STREETS } from "./city.data";
import {
  BRIDGE,
  bridgeAt,
  type Job,
  NORTH_BRIDGE,
  type Spot,
  toHall,
  type Worker,
} from "./foundry-layout";

/**
 * La cité autour de la grande fonderie : cinq ateliers ouverts sur la rue, une place, des
 * quais. Le plan vient de tools/hub/forge_streets.py (city.data.ts) ; ici, ce qui arrête
 * le kart, les lanternes, les taupes. Pur.
 */

export type ShopId = keyof typeof SHOPS;
export const SHOP_IDS = Object.keys(SHOPS) as ShopId[];

/** Le repère d'un atelier : u de sa façade vers le fond, v à droite en entrant */
export const shopToMap = (id: ShopId, u: number, v: number): Spot => {
  const { x, y, way } = SHOPS[id];
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return [x + u * c - v * s, y + u * s + v * c];
};
export const mapToShop = (id: ShopId, x: number, y: number): Spot => {
  const { x: sx, y: sy, way } = SHOPS[id];
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return [(x - sx) * c + (y - sy) * s, (y - sy) * c - (x - sx) * s];
};

/** L'épaisseur d'un mur, la hauteur sous le toit, le pas de porte dallé (px) */
export const WALL = 4;
export const EAVE = 32;
export const APRON = 12;
/** Le foyer, au fond : sa demi-largeur, sa profondeur */
export const HEARTH = { half: 13, deep: 15 } as const;

interface Plan {
  /** Le milieu du foyer (v) ; la cheminée monte au-dessus */
  hearth: number;
  /** Ce qui encombre l'atelier : (u, v, rayon, hauteur) */
  clutter: readonly (readonly [
    u: number,
    v: number,
    r: number,
    high: number,
  ])[];
  crew: readonly (readonly [u: number, v: number, way: number, job: Job])[];
}
/** L'aménagement de chaque atelier ; le milieu reste libre pour y entrer en kart */
export const PLANS: Record<ShopId, Plan> = {
  cloches: {
    hearth: -22,
    clutter: [
      [56, 24, 9, 22],
      [34, 32, 6, 14],
      [18, 33, 4.5, 10],
      [30, -33, 5, 9],
    ],
    crew: [
      [44, 24, 0.1, "anvil"],
      [48, -10, -2.4, "pour"],
    ],
  },
  roues: {
    hearth: 22,
    clutter: [
      [48, -28, 10, 24],
      [22, -34, 6, 12],
      [26, 33, 5, 9],
      [-7, -34, 5, 14],
    ],
    crew: [
      [40, -14, -2.3, "lever"],
      [36, 30, -1.4, "anvil"],
    ],
  },
  chaudrons: {
    hearth: 28,
    clutter: [
      [40, -30, 9, 14],
      [45, -8, 9, 14],
      [16, -34, 5.5, 10],
      [-7, 34, 6, 11],
    ],
    crew: [
      [28, -26, -0.2, "shovel"],
      [30, 29, 0, "bellows"],
    ],
  },
  armures: {
    hearth: -20,
    clutter: [
      [60, 28, 5, 20],
      [60, 14, 5, 20],
      [34, -33, 5, 9],
      [26, 33, 6, 11],
    ],
    crew: [
      [24, -32, 0, "anvil"],
      [15, 33, 0, "lever"],
    ],
  },
  lanternes: {
    hearth: 18,
    clutter: [
      [46, -26, 9, 9],
      [20, -32, 5, 12],
      [22, 31, 5, 12],
    ],
    crew: [
      [36, -14, -0.8, "pour"],
      [-8, 32, 3, "wave"],
    ],
  },
};

/** Les cheminées des ateliers : leur bouche (carte), sa hauteur (px au-dessus du sol) */
export const CHIMNEY = 74;
export const chimneyOf = (id: ShopId): Spot =>
  shopToMap(id, SHOPS[id].deep - HEARTH.deep / 2 - WALL, PLANS[id].hearth);

// ---- La place ----

export const STATUE = { r: 12, high: 11 } as const;
/** Son milieu : au nord de la rue, pour la laisser libre */
export const STATUE_AT: Spot = [SQUARE.x, SQUARE.y - 8];

// ---- Les lanternes des rues ----

type High = readonly [x: number, y: number, z: number];
/** La distance d'un point à une ligne */
export const offLine = (line: readonly (readonly number[])[], [x, y]: Spot) => {
  let best = Infinity;
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    best = Math.min(best, offBar([a[0], a[1]], [b[0], b[1]], x, y));
  }
  return best;
};
/** À `more` px de tout ce qui se roule, des murs et des quais */
export function openGround(at: Spot, street: number, more: number): boolean {
  const [u, v] = toHall(...at);
  return (
    !(u > -118 && u < 294 && Math.abs(v) < 122) &&
    STREETS.every(
      ({ half, line }, n) => n === street || offLine(line, at) > half + more
    ) &&
    [BRIDGE, NORTH_BRIDGE].every(
      ({ a, b, half }) => offBar(a, b, ...at) > half + 8 + more
    ) &&
    Math.hypot(at[0] - SQUARE.x, at[1] - SQUARE.y) > SQUARE.r + more &&
    SHOP_IDS.every((id) => {
      const [su, sv] = mapToShop(id, ...at);
      const { deep, half } = SHOPS[id];
      return !(su > -APRON - 10 && su < deep + 8 && Math.abs(sv) < half + 8);
    }) &&
    QUAYS.every((line) => offLine(line, at) > 5)
  );
}
/** Tous les 9 points d'une rue, d'un côté puis de l'autre, là où il y a la place */
export const STREET_LANTERNS: readonly High[] = STREETS.flatMap(
  ({ half, line }, n) => {
    const out: High[] = [];
    for (let k = 4; k < line.length - 2; k += 9) {
      const [a, b] = [line[k - 1], line[k + 1]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const first = out.length % 2 ? -1 : 1;
      for (const side of [first, -first]) {
        const off = side * (half + 4);
        const at: Spot = [
          line[k][0] - ((b[1] - a[1]) / long) * off,
          line[k][1] + ((b[0] - a[0]) / long) * off,
        ];
        if (openGround(at, n, 3)) {
          const row = PAVING[n].slice(k * 7, k * 7 + 7);
          out.push([...at, side > 0 ? row[6] : row[0]]);
          break;
        }
      }
    }
    return out;
  }
);

/** Les taupes de la cité : celles des ateliers, une sur la place (carte) */
export const CITY_WORKERS: readonly Worker[] = [
  ...SHOP_IDS.flatMap((id) =>
    PLANS[id].crew.map(([u, v, way, job]): Worker => {
      const [x, y] = shopToMap(id, u, v);
      return { u: x, v: y, way: way + SHOPS[id].way, job, z: SHOPS[id].z };
    })
  ),
  {
    u: SQUARE.x - 30,
    v: SQUARE.y - 22,
    way: 0.8,
    job: "carry",
    z: SQUARE.z,
  },
];

// ---- Ce qui se roule ----

/** Le sol de chaque atelier, à plat, son pas de porte compris */
export function shopStrips(): IslandStrip[] {
  return SHOP_IDS.map((id): IslandStrip => {
    const { deep, half, z } = SHOPS[id];
    return {
      a: [...shopToMap(id, -APRON + 2, 0), z],
      b: [...shopToMap(id, deep, 0), z],
      half,
    };
  });
}

// ---- Ce qui arrête le kart ----

/** Les quatre piliers de chaque pont */
export const BRIDGE_PIERS: readonly Post[] = [BRIDGE, NORTH_BRIDGE].flatMap(
  (span) =>
    [0.02, 0.98].flatMap((t) =>
      [-1, 1].map((way): Post => {
        const { a, b, half } = span;
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [x, y, z] = bridgeAt(t, span);
        const off = (way * (half + 2)) / long;
        return {
          x: x - (b[1] - a[1]) * off,
          y: y + (b[0] - a[0]) * off,
          r: 3,
          over: z + 18,
        };
      })
    )
);

function shopSolids(id: ShopId): { bars: Bar[]; posts: Post[] } {
  const { deep, half, z } = SHOPS[id];
  const over = z + EAVE + 16;
  const wall = (a: Spot, b: Spot): Bar => ({
    a: shopToMap(id, ...a),
    b: shopToMap(id, ...b),
    half: WALL / 2,
    over,
  });
  const post = ([u, v]: Spot, r: number, high: number): Post => {
    const [x, y] = shopToMap(id, u, v);
    return { x, y, r, over: z + high };
  };
  const { hearth, clutter, crew } = PLANS[id];
  const [side, back] = [half - WALL / 2, deep - WALL / 2];
  return {
    bars: [
      wall([1, -side], [back, -side]),
      wall([1, side], [back, side]),
      wall([back, -side], [back, side]),
      {
        ...wall(
          [back - HEARTH.deep / 2, hearth - HEARTH.half / 2],
          [back - HEARTH.deep / 2, hearth + HEARTH.half / 2]
        ),
        half: HEARTH.deep / 2,
      },
    ],
    posts: [
      ...clutter.map(([u, v, r, high]) => post([u, v], r, high)),
      ...crew.map(([u, v]) => post([u, v], 2.6, 10)),
    ],
  };
}
const SHOP_SOLIDS = SHOP_IDS.map(shopSolids);
export const QUAY = { half: 2, high: 6 } as const;
export const CITY_BARS: readonly Bar[] = [
  ...SHOP_SOLIDS.flatMap(({ bars }) => bars),
  ...QUAYS.flatMap((line) =>
    line.slice(1).map((b, k): Bar => {
      const a = line[k];
      return {
        a: [a[0], a[1]],
        b: [b[0], b[1]],
        half: QUAY.half,
        over: Math.max(a[2], b[2]) + QUAY.high,
      };
    })
  ),
];
export const CITY_POSTS: readonly Post[] = [
  { x: FOREWOMAN.x, y: FOREWOMAN.y, r: 3.4, over: SQUARE.z + 13 },
  ...SPARES.map(([dx, dy]): Post => ({
    x: FOREWOMAN.x + dx,
    y: FOREWOMAN.y + dy,
    r: 4,
    over: SQUARE.z + 8,
  })),
  ...SHOP_SOLIDS.flatMap(({ posts }) => posts),
  ...BRIDGE_PIERS,
  ...STREET_LANTERNS.map(([x, y, z]): Post => ({ x, y, r: 1.6, over: z + 26 })),
  { x: STATUE_AT[0], y: STATUE_AT[1], r: STATUE.r, over: SQUARE.z + 40 },
  {
    x: SQUARE.x - 30,
    y: SQUARE.y - 22,
    r: 2.6,
    over: SQUARE.z + 10,
  },
];
const solids = new Solids(CITY_BARS, CITY_POSTS);

export const cityBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean => solids.blocks(racer, x, y);

/** L'atelier où l'on est, ou la place */
export function cityPlace(
  x: number,
  y: number,
  h: number
): ShopId | "square" | null {
  for (const id of SHOP_IDS) {
    const { deep, half, z } = SHOPS[id];
    const [u, v] = mapToShop(id, x, y);
    if (u > -6 && u < deep && Math.abs(v) < half && Math.abs(h - z) < EAVE) {
      return id;
    }
  }
  return Math.hypot(x - SQUARE.x, y - SQUARE.y) < SQUARE.r &&
    Math.abs(h - SQUARE.z) < 30
    ? "square"
    : null;
}

/** La part de la lumière d'un foyer sur le kart (0..1) : elle s'efface à la façade */
export function shopLight(x: number, y: number, h: number): number {
  for (const id of SHOP_IDS) {
    const { deep, half, z } = SHOPS[id];
    const [u, v] = mapToShop(id, x, y);
    if (u > 0 && u < deep && Math.abs(v) < half && h > z - 10 && h < z + EAVE) {
      return Math.min(1, u / 20);
    }
  }
  return 0;
}
