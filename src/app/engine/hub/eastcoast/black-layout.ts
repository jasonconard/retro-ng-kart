import type { Racer } from "../../models/racer";
import type { Crag } from "../progression/climber";
import ground from "./black-ground.json";
import { type Post, Solids } from "./solids";

/**
 * LA CÔTE NOIRE, sous le flanc est du volcan : une plage de sable noir, des orgues de basalte,
 * trois arches de lave refroidie au-dessus du sentier, des bassins d'eau chaude, trois geysers
 * qui lancent le kart, des veines de lave qui luisent la nuit, le Phare de Suie. Son terrain :
 * tools/hub/east_coast.py, les mêmes nombres (black-ground.json). Pur ; px de la carte.
 * Dessin : black-models.ts, black-view.ts.
 */

type Spot = readonly [number, number];

export const BLACK = { x: 26_300, y: 4700 } as const;
/** Où on la trouve : au croisement du phare et de la première arche */
export const BLACK_PLACE = { x: 26_372, y: 4800 } as const;

export const TRAIL = ground.trail as unknown as readonly Spot[];
export const VEINS = ground.veins as unknown as readonly (readonly (readonly [
  number,
  number,
  number,
])[])[];

export interface Pool {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** (degrés, sur la carte) */
  turn: number;
  level: number;
}
export const POOLS: readonly Pool[] = ground.pools.map(
  ([x, y, rx, ry, turn, level]) => ({ x, y, rx, ry, turn, level })
);
export const GEYSERS = ground.geysers;
export const HUTS = ground.huts as unknown as readonly (readonly [
  number,
  number,
  number,
])[];

// ---- Les arches ----

export interface LavaArch {
  x: number;
  y: number;
  level: number;
  /** Du milieu du passage à chaque pied ; la hauteur de la voûte */
  gap: number;
  tall: number;
  /** Le sens du passage (rad, monde) */
  way: number;
}
/** Le sens du sentier là où il passe le plus près */
function along(x: number, y: number): number {
  let best = Infinity;
  let way = 0;
  for (let k = 0; k + 1 < TRAIL.length; k++) {
    const [[ax, ay], [bx, by]] = [TRAIL[k], TRAIL[k + 1]];
    const away = Math.hypot((ax + bx) / 2 - x, (ay + by) / 2 - y);
    if (away < best) {
      best = away;
      way = Math.atan2(-(by - ay), bx - ax);
    }
  }
  return way;
}
export const ARCHES: readonly LavaArch[] = ground.arches.map((one, k) => ({
  ...one,
  tall: [52, 60, 46][k],
  way: along(one.x, one.y),
}));
/** Le rayon d'un pied */
export const ARCH_FOOT = 13;
/** Les deux pieds d'une arche */
export const archFeet = ({ x, y, gap, way }: LavaArch): readonly Spot[] =>
  [1, -1].map((s) => [
    x - Math.sin(way) * (gap + ARCH_FOOT - 2) * s,
    y - Math.cos(way) * (gap + ARCH_FOOT - 2) * s,
  ]);

// ---- L'Orgue, le phare ----

/** Le grand bouquet de colonnes : on roule sur son dessus, le geyser y mène */
export const ORGAN = ground.organ;
export const LIGHTHOUSE = { ...ground.light, tall: 168, foot: 22 } as const;
/** Son coffre, une seule fois (climb.service.ts) */
export const EMBER_CHEST = {
  id: "cote-noire-orgue",
  name: "Le magot de braise",
  nameEn: "The ember hoard",
  coins: 150,
  // (à côté de la ligne où le geyser pose le kart, pas dessus)
  x: ORGAN.x - 12,
  y: ORGAN.y - 26,
  z: ORGAN.top,
  way: 240,
} as const;
const CHEST_REACH = 17;
export const blackChestAt = (x: number, y: number, h: number) =>
  Math.abs(h - EMBER_CHEST.z) < 7 &&
  Math.hypot(x - EMBER_CHEST.x, y - EMBER_CHEST.y) < CHEST_REACH
    ? EMBER_CHEST
    : null;

/** Les barques tirées au sec : x, y, hauteur du sol, cap (rad, monde) */
export const BOATS: readonly (readonly [number, number, number, number])[] =
  ground.boats as unknown as readonly (readonly [
    number,
    number,
    number,
    number,
  ])[];

export function blackCrags(): Crag[] {
  return [
    { kind: "round", x: ORGAN.x, y: ORGAN.y, r: ORGAN.r + 3, top: ORGAN.top },
    {
      kind: "round",
      x: LIGHTHOUSE.x,
      y: LIGHTHOUSE.y,
      r: LIGHTHOUSE.foot,
      top: LIGHTHOUSE.level + LIGHTHOUSE.tall,
    },
    ...ARCHES.flatMap((arch) =>
      archFeet(arch).map(([x, y]): Crag => ({
        kind: "round",
        x,
        y,
        r: ARCH_FOOT,
        top: arch.level + arch.tall,
      }))
    ),
  ];
}

const SOLIDS = new Solids(
  [],
  BOATS.map(([x, y, z]): Post => ({ x, y, r: 6, over: z + 5 }))
);
export const blackBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
) => SOLIDS.blocks(racer, x, y);

/** Les emprises sans herbe (x0, y0, x1, y1) */
export const BLACK_GRASSLESS: readonly [number, number, number, number][] = [
  [ORGAN.x, ORGAN.y, ORGAN.r + 6],
  [LIGHTHOUSE.x, LIGHTHOUSE.y, 40],
].map(([x, y, r]) => [x - r, y - r, x + r, y + r]);

/** Sur la Côte noire : son nom à l'écran */
export const inBlack = (x: number, y: number, h: number) =>
  h < 260 && ((x - 26_330) / 430) ** 2 + ((y - 4900) / 1050) ** 2 < 1;
