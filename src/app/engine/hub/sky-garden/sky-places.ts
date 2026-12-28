import type { IslandPlatform } from "../hub-platforms";
import {
  SKY_ISLES,
  SKY_STEPS,
  type SkyIsleId,
  isleRise,
  skyIsle,
  skyIsleAt,
  skySpot,
} from "./sky-isles";

/**
 * Ce qui se dresse sur les Jardins suspendus et ce qu'on y trouve : ce qui arrête le kart
 * (dessiné à la même place par sky-models.ts), les coffres. De simples données, dans le
 * repère de chaque île (sky-isles.ts).
 */

export type SkySolidKind =
  | "linden"
  | "pear"
  | "cypress"
  | "willow"
  | "column"
  | "gate"
  | "rock"
  | "basin"
  | "jar"
  | "stall"
  | "crown"
  | "snail";

/** Un obstacle rond : `r` ce qu'il barre, `tall` sa hauteur au-dessus de l'herbe */
export interface SkySolid {
  kind: SkySolidKind;
  u: number;
  v: number;
  r: number;
  tall: number;
}

const at = (
  kind: SkySolidKind,
  r: number,
  spots: readonly (readonly [u: number, v: number, tall: number])[]
): SkySolid[] => spots.map(([u, v, tall]) => ({ kind, u, v, r, tall }));

/** Des colonnes en rond (ou en arc) : leur hauteur l'une après l'autre, 0 : tombée */
const ring = (
  radius: number,
  from: number,
  to: number,
  heights: readonly number[]
): SkySolid[] =>
  heights.flatMap((tall, k) => {
    const a = from + ((to - from) * (k + 0.5)) / heights.length;
    const [u, v] = [Math.cos(a) * radius, Math.sin(a) * radius];
    return tall > 0
      ? at("column", 2.2, [[Math.round(u), Math.round(v), tall]])
      : [];
  });

const TURN = Math.PI * 2;

export const SKY_SOLIDS: Readonly<Record<SkyIsleId, readonly SkySolid[]>> = {
  seuil: [
    // (la grande porte, face aux Grands Jardins)
    ...at("gate", 4, [
      [-18, 46, 44],
      [18, 46, 44],
    ]),
    ...at("linden", 2.6, [[70, 20, 42]]),
    ...at("cypress", 2, [
      [-74, -34, 34],
      [-82, -20, 27],
    ]),
    ...at("column", 2.2, [
      [-46, 62, 24],
      [48, 60, 15],
      [58, 50, 7],
    ]),
  ],
  jardins: [
    ...at("basin", 17, [[0, 0, 18]]),
    // (l'ancienne colonnade autour de la fontaine)
    ...ring(64, 0, TURN, [30, 30, 11, 30, 30, 6, 0, 30, 19, 30, 30, 30]),
    // (l'avenue du nord : ses colonnes, deux par deux)
    ...at("column", 2.2, [
      [-20, -186, 26],
      [20, -186, 26],
      [-20, -150, 9],
      [20, -150, 26],
      [-20, -114, 26],
      [20, -114, 14],
    ]),
    // (la colline des tilleuls)
    ...at("linden", 3.4, [
      [-196, -118, 58],
      [-232, -92, 44],
      [-160, -152, 48],
      [-214, -160, 40],
    ]),
    // (la butte des cyprès)
    ...at("cypress", 2.4, [
      [204, 52, 52],
      [226, 30, 41],
      [182, 76, 43],
      [236, 62, 33],
      [200, 86, 30],
    ]),
    ...at("linden", 3, [
      [124, -200, 46],
      [-108, 212, 48],
      [236, -112, 42],
      [-262, 74, 38],
      [52, 206, 40],
      [-176, 176, 34],
    ]),
    // (la jarre renversée d'où tombe la grande cascade)
    ...at("jar", 17, [[22, 262, 34]]),
    ...at("stall", 7, [[104, -92, 15]]),
    // (l'escargot de marbre : le plus rapide de son temps)
    ...at("snail", 9, [[-104, 96, 20]]),
  ],
  verger: [
    ...at("pear", 2.4, [
      [-34, -26, 34],
      [-66, 6, 27],
      [-4, -62, 29],
      [-28, 40, 28],
      [20, 58, 25],
      [18, -14, 26],
      [-72, 44, 22],
    ]),
  ],
  source: [
    ...at("rock", 15, [[52, -18, 40]]),
    ...at("rock", 11, [[70, 10, 27]]),
    ...at("rock", 9, [[34, -44, 22]]),
    ...at("willow", 2.8, [[-34, -58, 34]]),
    ...at("column", 2.2, [
      [-52, 52, 22],
      [-36, 66, 9],
    ]),
  ],
  theatre: [
    // (le mur de scène : ce qu'il en reste)
    ...ring(74, -2.75, -0.4, [30, 30, 30, 12, 30, 30]),
    ...at("cypress", 2, [
      [-104, 18, 30],
      [98, 28, 33],
    ]),
  ],
  belvedere: [
    ...ring(24, 0, TURN, [24, 24, 24, 24, 24, 24, 24, 24]),
    ...at("cypress", 2, [
      [-60, -30, 26],
      [58, 34, 22],
    ]),
  ],
  couronne: [
    ...at("crown", 9, [[0, 0, 74]]),
    ...ring(92, 2.2, 4.4, [22, 8, 26, 14]),
  ],
};

// ---- Les coffres ----

export interface SkyChest {
  id: string;
  /** Son île, ou la dernière marche de l'escalier */
  isle: SkyIsleId | "marche";
  u: number;
  v: number;
  turn: number;
  coins: number;
  name: string;
  nameEn: string;
}

export const SKY_CHESTS: readonly SkyChest[] = [
  {
    id: "jarre",
    isle: "jardins",
    u: -14,
    v: 274,
    turn: 1.2,
    coins: 60,
    name: "Le pourboire du jardinier",
    nameEn: "The gardener's tips",
  },
  {
    id: "poirier",
    isle: "verger",
    u: -52,
    v: -44,
    turn: 0.5,
    coins: 60,
    name: "Le goûter oublié",
    nameEn: "The forgotten snack",
  },
  {
    id: "coulisses",
    isle: "theatre",
    u: 8,
    v: -98,
    turn: 4.6,
    coins: 80,
    name: "La malle des costumes",
    nameEn: "The costume trunk",
  },
  {
    id: "marche",
    isle: "marche",
    u: 6,
    v: -10,
    turn: 2.2,
    coins: 120,
    name: "La dernière marche",
    nameEn: "The last step",
  },
  {
    id: "belvedere",
    isle: "belvedere",
    u: 0,
    v: 0,
    turn: 1.6,
    coins: 150,
    name: "Ce que tout le monde avait oublié",
    nameEn: "What everyone forgot",
  },
  {
    id: "couronne",
    isle: "couronne",
    u: -26,
    v: 22,
    turn: 0.7,
    coins: 200,
    name: "Les feuilles d'or",
    nameEn: "The golden leaves",
  },
];

/** Un coffre sur la carte : ses px, sa hauteur */
export function skyChestSpot(chest: SkyChest): {
  x: number;
  y: number;
  h: number;
} {
  if (chest.isle !== "marche") {
    return skySpot(chest.isle, chest.u, chest.v);
  }
  const { x, y, top } = SKY_STEPS.at(-1)!;
  return { x: x + chest.u, y: y + chest.v, h: top };
}

/** Un coffre s'ouvre à cette distance (px) */
export const SKY_CHEST_REACH = 12;
const STEP = 6;
const CHEST_SPOTS = SKY_CHESTS.map((chest) => ({
  chest,
  at: skyChestSpot(chest),
}));

/** Le coffre à portée d'un kart posé (null : aucun) */
export function skyChestAt(x: number, y: number, h: number): SkyChest | null {
  for (const { chest, at: spot } of CHEST_SPOTS) {
    if (
      Math.hypot(x - spot.x, y - spot.y) < SKY_CHEST_REACH &&
      Math.abs(h - spot.h) < STEP
    ) {
      return chest;
    }
  }
  return null;
}

// ---- Ce qui arrête le kart ----

/** Un obstacle arrête un kart posé sur l'île à cette hauteur (hub-tunnels.ts perches) */
export function skyGardenWall(x: number, y: number, h: number): boolean {
  const isle = skyIsleAt(x, y, h);
  if (!isle) {
    return false;
  }
  const [u, v] = [x - isle.x, y - isle.y];
  for (const one of SKY_SOLIDS[isle.id]) {
    const d = Math.hypot(u - one.u, v - one.v);
    if (d <= one.r && h < topOf(isle.id, one) - STEP) {
      return true;
    }
  }
  return false;
}

const topOf = (id: SkyIsleId, { u, v, tall }: SkySolid) => {
  const isle = skyIsle(id);
  return isle.top + isleRise(isle, u, v) + tall;
};

/** Le dessus des obstacles : un kart tombé là s'y pose, et en redescend */
export function skyGardenLids(): IslandPlatform[] {
  return SKY_ISLES.flatMap(({ id, x, y }) =>
    SKY_SOLIDS[id].map((one) => {
      const top = topOf(id, one);
      return {
        a: [x + one.u - one.r, y + one.v, top] as [number, number, number],
        b: [x + one.u + one.r, y + one.v, top] as [number, number, number],
        half: one.r,
      };
    })
  );
}
