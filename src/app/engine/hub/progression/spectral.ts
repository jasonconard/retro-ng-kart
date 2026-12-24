import type { Point } from "../../models/point";
import { IslandDeck, PlatformFloor, PlatformSet } from "../hub-platforms";
import {
  GHOST_CHESTS,
  GHOST_POSTS,
  GHOST_WAYS,
  GhostChest,
  GhostPost,
  GhostWay,
  WAY_HALF,
} from "./spectral-places";

/**
 * La LANTERNE SPECTRALE, la capacité du Capitaine fantôme : la nuit, en balade, elle brûle
 * d'elle-même et rend visibles ET solides les passerelles et les coffres fantômes autour du
 * kart (spectral-places.ts). Les deux vont toujours ensemble :
 * - éteinte, une passerelle n'existe pas : elle ne porte ni n'arrête personne ;
 * - le jour qui se lève n'éteint pas la lanterne tant que le kart est sur une passerelle
 *   (ou en l'air au-dessus) : on ne tombe jamais parce qu'elle s'éteint.
 */
/** La nuit (0..1) où elle s'allume, où elle s'éteint : jamais elle n'hésite au crépuscule */
export const NIGHT_ON = 0.45;
export const NIGHT_OFF = 0.25;
/** Ce qu'elle montre autour du kart (px), le bord flou */
export const LIGHT_REACH = 250;
export const LIGHT_EDGE = 70;
/** « Œil de brume », le talent du Capitaine jouable (menu/catalog.ts) */
const MISTY_EYE = 1.8;

/** Jusqu'où éclaire la lanterne de ce pilote (px) */
export function lanternReach(driverId: string | undefined): number {
  return LIGHT_REACH * (driverId === "capitaine-fantome" ? MISTY_EYE : 1);
}
/** Le temps de s'allumer, de s'éteindre (ms) */
const KINDLE = 700;
const FADE = 1600;
/** Un coffre à portée du kart (px), en hauteur aussi */
const CHEST_REACH = 17;
const CHEST_TALL = 30;
/** Une borne éteinte parle au kart qui passe si près (px) */
const POST_REACH = 46;
/** En l'air, il ne quitte sa passerelle que tombé si bas sous elle (px) */
const FALLEN = 24;

const STEP = 12;

/** Une passerelle, comme les tabliers de l'île ; sans bord : rien n'y arrête le kart */
export function ghostDeck(way: GhostWay): IslandDeck {
  const line: [number, number, number][] = [];
  const at = (k: number) =>
    way.line[Math.max(0, Math.min(way.line.length - 1, k))];
  for (let k = 0; k + 1 < way.line.length; k++) {
    const [p, a, b, q] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP);
    for (let n = 0; n < steps; n++) {
      const t = n / steps;
      // (une courbe douce par tous les points ; la hauteur, sans dépasser)
      const curve = (c: 0 | 1) =>
        0.5 *
        (2 * a[c] +
          (b[c] - p[c]) * t +
          (2 * p[c] - 5 * a[c] + 4 * b[c] - q[c]) * t * t +
          (3 * a[c] - p[c] - 3 * b[c] + q[c]) * t * t * t);
      line.push([curve(0), curve(1), a[2] + (b[2] - a[2]) * t]);
    }
  }
  const [x, y, z] = way.line.at(-1)!;
  line.push([x, y, z]);
  return {
    id: "fantome-" + way.id,
    style: "trestle",
    half: WAY_HALF,
    rim: 0,
    line,
    rails: [],
    piers: [],
  };
}

/** Le kart, vu d'ici : `h` sa hauteur (px) */
export interface LanternKart extends Point {
  h: number;
  airborne: boolean;
}

export type LanternEvent = "lit" | "out" | null;

export class SpectralLantern {
  readonly decks: readonly IslandDeck[] = GHOST_WAYS.map(ghostDeck);
  private readonly sets = this.decks.map((deck) => new PlatformSet([], [deck]));
  private readonly floor: PlatformFloor = { platform: -1, h: 0, rim: false };
  /** Elle brûle : ce qu'elle montre porte le kart */
  lit = false;
  /** La passerelle qui porte le kart (-1 : aucune) */
  on = -1;
  /** 0 éteinte … 1 : sa lumière, pour les yeux */
  share = 0;
  /** Jusqu'où elle éclaire (px) : selon le pilote (lanternReach) */
  reach = LIGHT_REACH;

  /** Le sol fantôme à la hauteur `level` ; null : aucun, ou la lanterne est éteinte */
  at(x: number, y: number, level: number): PlatformFloor | null {
    const way = this.lit ? this.wayAt(x, y, level) : -1;
    return way < 0 ? null : this.floor;
  }

  private wayAt(x: number, y: number, level: number): number {
    for (let k = 0; k < this.sets.length; k++) {
      const found = this.sets[k].floor(x, y, level);
      if (found && !found.rim) {
        this.floor.h = found.h;
        return k;
      }
    }
    return -1;
  }

  /** Un pas ; `night` 0..1, `may` : la capacité, en balade */
  tick(kart: LanternKart, night: number, may: boolean): LanternEvent {
    const { x, y, h, airborne } = kart;
    if (!this.lit) {
      this.on = -1;
    } else if (!airborne) {
      const way = this.wayAt(x, y, h);
      this.on = way >= 0 && h > this.floor.h - 3 ? way : -1;
    } else if (this.on >= 0) {
      const under = this.sets[this.on].floor(x, y, h + FALLEN);
      this.on = under ? this.on : -1;
    }
    const was = this.lit;
    this.lit = this.on >= 0 || (may && night > (was ? NIGHT_OFF : NIGHT_ON));
    if (this.lit === was) {
      return null;
    }
    return this.lit ? "lit" : "out";
  }

  /** Une image : sa lumière (0..1) */
  animate(delta: number): number {
    this.share = Math.min(
      1,
      Math.max(0, this.share + (this.lit ? delta / KINDLE : -delta / FADE))
    );
    return this.share;
  }

  /** Emmené ailleurs, en course : éteinte aussitôt */
  leave() {
    this.lit = false;
    this.on = -1;
  }

  /** Le coffre que le kart touche ; null : aucun, ou elle est éteinte */
  chest(kart: LanternKart): GhostChest | null {
    return this.lit
      ? (GHOST_CHESTS.find(
          (one) =>
            Math.hypot(one.x - kart.x, one.y - kart.y) < CHEST_REACH &&
            Math.abs(one.z - kart.h) < CHEST_TALL
        ) ?? null)
      : null;
  }
}

/** Ce que la lumière montre à `d` px du kart (0..1) */
export function shownAt(d: number, share: number, reach = LIGHT_REACH): number {
  const edge = (reach - d) / LIGHT_EDGE;
  const k = Math.min(1, Math.max(0, edge)) * share;
  return k * k * (3 - 2 * k);
}

/** La borne au bord de laquelle passe le kart ; null : aucune */
export function postAt(kart: LanternKart): GhostPost | null {
  return (
    GHOST_POSTS.find(
      (one) =>
        Math.hypot(one.x - kart.x, one.y - kart.y) < POST_REACH &&
        Math.abs(one.z - kart.h) < CHEST_TALL
    ) ?? null
  );
}
