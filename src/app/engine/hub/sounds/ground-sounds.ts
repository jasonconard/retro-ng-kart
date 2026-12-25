import type { GameSoundId } from "./game-sounds";

/** Ce que les roues touchent */
export type Ground =
  | "bois"
  | "suspendu"
  | "metal"
  | "gravier"
  | "paves"
  | "herbe"
  | "sable"
  | "neige"
  | "glace"
  // (les pneus à griffes sur une paroi marquée)
  | "griffes";

export const groundSoundId = (ground: Ground): GameSoundId => `sol-${ground}`;

/** Les tabliers (hub-platforms.ts, IslandDeck.style) */
const DECKS: Record<string, Ground> = {
  suspended: "suspendu",
  trestle: "bois",
  mine: "bois",
  minehelix: "bois",
  stone: "paves",
  iron: "metal",
  helix: "metal",
  alien: "metal",
  orbital: "metal",
};

/** La nature hors des routes ; un biome absent (la ville, la mer) : rien */
const NATURE: Record<string, Ground> = {
  beach: "sable",
  desert: "sable",
  snow: "neige",
  meadow: "herbe",
  forest: "herbe",
  sakura: "herbe",
  taiga: "herbe",
  jungle: "herbe",
  swamp: "herbe",
  bamboo: "herbe",
  tundra: "herbe",
  mushroom: "herbe",
  sandstone: "herbe",
  rock: "gravier",
  volcano: "gravier",
  helcrater: "gravier",
  forgevalley: "gravier",
  gorge: "gravier",
  redcanyon: "gravier",
  crystalwaste: "gravier",
  wasteland: "gravier",
  basalt: "gravier",
  blacksand: "sable",
};

/** Un chemin de terre : le sable et la neige tassés gardent leur bruit */
const LOOSE: Record<string, Ground> = {
  beach: "sable",
  blacksand: "sable",
  desert: "sable",
  snow: "neige",
};

export interface GroundPlace {
  biome: string | null;
  /** Dans l'eau (son propre bruit) */
  wet?: boolean;
  ice?: boolean;
  /** Dans une galerie */
  cave?: boolean;
  /** Le tablier sous le kart, sa matière */
  deck?: string | null;
  /** Une autre plate-forme : une rampe, le sol du vaisseau */
  platform?: boolean;
  bridge?: boolean;
  /** Un pont de pierre tout près */
  stone?: boolean;
  road?: boolean;
  /** Le revêtement de la route (hub-road-look.ts), null : inconnu, une piste */
  look?: number | null;
}

/** Ce que les roues touchent, null : rien à entendre (l'asphalte, l'eau, la ville) */
export function groundUnder(place: GroundPlace): Ground | null {
  if (place.deck) {
    return DECKS[place.deck] ?? null;
  }
  if (place.platform) {
    return "metal";
  }
  if (place.cave) {
    return "gravier";
  }
  if (place.wet) {
    return null;
  }
  if (place.ice) {
    return "glace";
  }
  if (place.bridge) {
    return place.stone ? "paves" : "bois";
  }
  if (place.road) {
    const look = place.look ?? null;
    if (look === null || look >= 2.5) {
      return null;
    }
    return look >= 1.75 ? "paves" : (LOOSE[place.biome ?? ""] ?? "gravier");
  }
  return NATURE[place.biome ?? ""] ?? null;
}

/** Une case de la grille (px), la portée d'une route autour de son axe */
const CELL = 128;
const REACH = 70;
const STEP = 32;

interface Roads {
  roads: [number, number][][];
  /** Le long de chaque route : [px, revêtement] */
  roadSurfaces?: ([number, number][] | null)[];
}

/** Le revêtement d'une route à `s` px de son début */
function lookAlong(marks: readonly [number, number][], s: number): number {
  let k = 0;
  while (k < marks.length - 1 && marks[k + 1][0] <= s) {
    k++;
  }
  const [from, look] = marks[k];
  const next = marks[k + 1];
  if (!next || s <= from) {
    return look;
  }
  return look + ((next[1] - look) * (s - from)) / (next[0] - from || 1);
}

/** Le revêtement des routes, en tout point de l'île (rangé une fois, au départ) */
export class RoadLooks {
  private readonly cells = new Map<string, number[]>();

  constructor({ roads, roadSurfaces }: Roads) {
    roads.forEach((road, r) => {
      const marks = roadSurfaces?.[r];
      if (!marks?.length) {
        return;
      }
      let s = 0;
      for (let k = 0; k < road.length - 1; k++) {
        const [ax, ay] = road[k];
        const [bx, by] = road[k + 1];
        const length = Math.hypot(bx - ax, by - ay);
        const steps = Math.max(1, Math.ceil(length / STEP));
        for (let i = 0; i < steps; i++) {
          const t = i / steps;
          const x = ax + (bx - ax) * t;
          const y = ay + (by - ay) * t;
          const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
          const cell = this.cells.get(key);
          const point = [x, y, lookAlong(marks, s + length * t)];
          if (cell) {
            cell.push(...point);
          } else {
            this.cells.set(key, point);
          }
        }
        s += length;
      }
    });
  }

  /** Celui de la route la plus proche, null : aucune (la piste d'un circuit) */
  at(x: number, y: number): number | null {
    let best = REACH * REACH;
    let look: number | null = null;
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cy - 1; j <= cy + 1; j++) {
        const cell = this.cells.get(`${i},${j}`);
        for (let k = 0; cell && k < cell.length; k += 3) {
          const d = (cell[k] - x) ** 2 + (cell[k + 1] - y) ** 2;
          if (d < best) {
            best = d;
            look = cell[k + 2];
          }
        }
      }
    }
    return look;
  }
}
