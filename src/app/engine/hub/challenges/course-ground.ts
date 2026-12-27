import {
  ATTR_BRIDGE,
  ATTR_LAVA,
  ATTR_PORTAL,
  ATTR_TUNNEL,
  Island,
} from "../island";
import type { IslandPlatform } from "../hub-platforms";
import type { PlanGround } from "./course-planner";

/**
 * L'île vue par le placement des défis (course-planner.ts) : ses régions chargées
 * (Island.ensureAround), ses entrées, ses arènes de boss, ses circuits (features.json :
 * leurs boîtes), ses plateformes, ses personnages, et les parcours déjà posés
 * (`taken` : deux défis ne se marchent pas dessus).
 */

/** Les marges autour de ce qui est réservé (px) */
const SITE_CLEAR = 300;
const BOSS_CLEAR = 140;
const BOX_CLEAR = 60;
const SPOT_CLEAR = 90;

export interface CourseGroundExtras {
  /** Les circuits de l'île (features.json : x0, y0, x1, y1) */
  circuits?: readonly (readonly [number, number, number, number])[];
  /** Les arènes des boss (x, y, rayon) */
  bosses?: readonly { x: number; y: number; radius: number }[];
  /** Des points à éviter (stèles, personnages, autres parcours) : x, y, rayon */
  spots?: readonly (readonly [number, number, number])[];
}

/**
 * Les circuits courus sur l'île dans un domaine bâti et fermé (la halle de l'usine, le
 * palais et le jardin de la Soirée de Gala, la Forêt des Champignons, le bunker et le
 * souterrain du Labo Toxique, la caverne de la Mine de cristaux, le vaisseau mère du
 * Vaisseau alien, le port et la corniche du Grand Prix Riviera) : aucun défi dedans. Les autres boîtes de races.json sont larges (le
 * circuit ouvert et ses abords) et n'en sont pas. Un circuit en l'air ne ferme au sol
 * que sa boîte au sol (`groundBox` : le cercle du rayon tracteur sous le vaisseau).
 */
const CLOSED_RACES = new Set([
  "robot-factory",
  "gala",
  "mushroom-forest",
  "toxic-lab",
  "crystal-mine",
  "alien-ship",
  "orbital-station",
  "city",
  "urban-tour",
  "riviera",
]);

/** Les boîtes (x0, y0, x1, y1) des circuits fermés de races.json */
export function closedRaceBoxes(races: {
  circuits: {
    id: string;
    box?: [number, number, number, number];
    groundBox?: [number, number, number, number];
  }[];
}): [number, number, number, number][] {
  return races.circuits.flatMap((c) => {
    const box = c.groundBox ?? c.box;
    return box && CLOSED_RACES.has(c.id) ? [box] : [];
  });
}

/**
 * Les boîtes des circuits de features.json, au sol (`groundBox` d'abord : les pièges du
 * vaisseau, 1 500 px au-dessus du désert, ne ferment pas le terrain sous lui)
 */
export function featureBoxes(features: {
  circuits: {
    box: [number, number, number, number];
    groundBox?: [number, number, number, number];
  }[];
}): [number, number, number, number][] {
  return features.circuits.map((c) => c.groundBox ?? c.box);
}

export class CourseGround implements PlanGround {
  /** Les cercles réservés (x, y, rayon), les boîtes (x0, y0, x1, y1) */
  private readonly circles: number[][] = [];
  private readonly boxes: number[][] = [];
  /** Les passerelles roulables (sans tremplin), par case de 64 px : x, y, demi-largeur */
  private readonly decks = new Map<number, number[][]>();
  /** Les parcours déjà posés : leurs points (x, y, rayon) */
  readonly taken: number[][] = [];

  constructor(
    private readonly island: Island,
    extras: CourseGroundExtras = {}
  ) {
    const info = island.info;
    for (const deck of info.decks ?? []) {
      if (
        deck.lip ||
        deck.catch ||
        // (la Station orbitale, cachée : aucun défi n'y va)
        deck.apart ||
        deck.style === "helix" ||
        deck.style === "minehelix"
      ) {
        continue;
      }
      for (const [x, y] of deck.line) {
        const key = deckKey(x, y);
        const list = this.decks.get(key) ?? [];
        list.push([x, y, deck.half]);
        this.decks.set(key, list);
      }
    }
    for (const site of info.sites) {
      if (site.kind !== "place") {
        this.circles.push([site.x, site.y, SITE_CLEAR]);
      }
    }
    for (const arena of extras.bosses ?? []) {
      this.circles.push([arena.x, arena.y, arena.radius + BOSS_CLEAR]);
    }
    for (const npc of info.npcs ?? []) {
      this.circles.push([npc.x, npc.y, SPOT_CLEAR]);
    }
    for (const [x, y, r] of extras.spots ?? []) {
      this.circles.push([x, y, r]);
    }
    for (const [x0, y0, x1, y1] of extras.circuits ?? []) {
      this.boxes.push([
        x0 - BOX_CLEAR,
        y0 - BOX_CLEAR,
        x1 + BOX_CLEAR,
        y1 + BOX_CLEAR,
      ]);
    }
    for (const platform of info.platforms ?? []) {
      this.boxes.push(platformBox(platform));
    }
    for (const [x, y, reach] of info.towers ?? []) {
      this.circles.push([x, y, reach + BOX_CLEAR]);
    }
    for (const [x, y] of info.boostPads ?? []) {
      this.circles.push([x, y, SPOT_CLEAR]);
    }
  }

  inside(x: number, y: number): boolean {
    return (
      this.island.inside(x, y) &&
      this.island.pointLoaded(
        Math.floor(x / this.island.info.cell),
        Math.floor(y / this.island.info.cell)
      )
    );
  }

  heightAt(x: number, y: number): number {
    return this.island.heightAt(x, y);
  }

  wet(x: number, y: number): boolean {
    const island = this.island;
    return (
      island.isWet(x, y) ||
      island.isIce(x, y) ||
      (island.attrAt(x, y) & ATTR_LAVA) !== 0
    );
  }

  blocked(x: number, y: number): boolean {
    return this.island.solidAt(x, y) || this.island.floorAt(x, y);
  }

  covered(x: number, y: number): boolean {
    return (
      (this.island.attrAt(x, y) & (ATTR_TUNNEL | ATTR_PORTAL | ATTR_BRIDGE)) !==
      0
    );
  }

  bridge(x: number, y: number): boolean {
    if ((this.island.attrAt(x, y) & ATTR_BRIDGE) !== 0) {
      return true;
    }
    const i = Math.floor(x / 64);
    const j = Math.floor(y / 64);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        for (const [px, py, half] of this.decks.get((j + dj) * 4096 + i + di) ??
          []) {
          if ((x - px) ** 2 + (y - py) ** 2 < (half - 2) ** 2) {
            return true;
          }
        }
      }
    }
    return false;
  }

  road(x: number, y: number): boolean {
    return this.island.isRoad(x, y);
  }

  reserved(x: number, y: number): boolean {
    for (const [cx, cy, r] of this.circles) {
      if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) {
        return true;
      }
    }
    for (const [cx, cy, r] of this.taken) {
      if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) {
        return true;
      }
    }
    for (const [x0, y0, x1, y1] of this.boxes) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        return true;
      }
    }
    return false;
  }
}

function deckKey(x: number, y: number): number {
  return Math.floor(y / 64) * 4096 + Math.floor(x / 64);
}

function platformBox(platform: IslandPlatform): number[] {
  if ("a" in platform) {
    const reach = platform.half + BOX_CLEAR;
    return [
      Math.min(platform.a[0], platform.b[0]) - reach,
      Math.min(platform.a[1], platform.b[1]) - reach,
      Math.max(platform.a[0], platform.b[0]) + reach,
      Math.max(platform.a[1], platform.b[1]) + reach,
    ];
  }
  const rows = Math.ceil(platform.heights.length / platform.cols);
  return [
    platform.x - BOX_CLEAR,
    platform.y - BOX_CLEAR,
    platform.x + (platform.cols - 1) * platform.cell + BOX_CLEAR,
    platform.y + (rows - 1) * platform.cell + BOX_CLEAR,
  ];
}
