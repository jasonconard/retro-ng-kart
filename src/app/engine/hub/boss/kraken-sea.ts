import type { Point } from "../../models/point";
import type { DiveFlow, DiveWater } from "../progression/dive";
import { around } from "./kraken-cove";

/**
 * L'eau du Kraken, pure : la mer de l'arène comme le kart la sent et comme elle est
 * dessinée (kraken-water.ts), les vagues de l'île (`base`) avec, dessus, ce que le
 * boss lui fait :
 *
 * - ses vagues géantes : de vrais bourrelets d'eau qui s'élargissent, avec une OUVERTURE
 *   par où passer (sinon on les saute : ground-wave.ts) ;
 * - ses tentacules couchés : des RAMPES, du bout (à fleur d'eau) à la racine, d'où l'on
 *   décolle vers son œil ;
 * - le grand TOURBILLON : un entonnoir, qui attire et fait tourner ;
 * - et, sous la mer (sa dernière phase), le fond où le kart plonge (progression/dive.ts),
 *   ses cheminées de bulles qui rendent l'air.
 *
 * Distances en px de carte, temps en ms, hauteurs en px (la mer vers -1).
 */

// ---- Les rampes ----

/** Un tentacule couché : de son bout à sa racine (px du milieu), sa demi-largeur */
export const RAMP_TIP = 272;
export const RAMP_ROOT = 66;
export const RAMP_HALF = 9;
/** La hauteur de sa racine ; il se creuse comme un tremplin (puissance) */
export const RAMP_TOP = 24;
const RAMP_BEND = 1.7;

export interface Ramp {
  /** Où il est couché (rad, vers (sin, cos)) */
  angle: number;
  /** De combien il est hors de l'eau (0..1) */
  lift: number;
}

/** Sa hauteur à `t` de son bout (0) à sa racine (1), hors de l'eau */
export const rampRise = (t: number): number =>
  RAMP_TOP * Math.min(1, Math.max(0, t)) ** RAMP_BEND;

// ---- Les vagues géantes ----

export const SURGE_SPEED = 0.115;
/** Sa hauteur, sa demi-épaisseur */
export const SURGE_TOP = 8;
export const SURGE_WIDTH = 17;
/** La moitié de son ouverture (rad) */
export const SURGE_GAP = 0.55;
const SURGE_START = 40;

export interface Surge {
  at: number;
  /** Le milieu de son ouverture (rad) */
  gap: number;
}

export const surgeRadius = (surge: Surge, now: number): number =>
  SURGE_START + (now - surge.at) * SURGE_SPEED;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** La part de la vague à cet angle (0 dans son ouverture, 1 ailleurs) */
export const surgeShare = (surge: Surge, angle: number): number =>
  smooth((Math.abs(wrap(angle - surge.gap)) - SURGE_GAP) / 0.18);

// ---- Le grand tourbillon ----

export const MAELSTROM_DEPTH = 15;
const MAELSTROM_WIDTH = 105;
export const MAELSTROM_REACH = 262;
/** Sa force au bord et près du milieu (px par tick) : moins que le moteur */
export const MAELSTROM_PULL: readonly [number, number] = [0.08, 0.62];
export const MAELSTROM_SPIN = 0.75;

// ---- Le fond ----

export const SEABED = -112;
/** Le kart ne monte pas plus haut : la caméra reste sous l'eau */
const DIVE_CEILING = -16;
/** Le bord du fond (px en deçà de l'arène) */
export const DEEP_EDGE = 12;
/** Les cheminées de bulles : combien, à quelle part du rayon, leur rayon */
export const VENTS = 3;
const VENT_AWAY = 0.62;
export const VENT_RADIUS = 19;
const VENT_LIFT = 0.35;

export class KrakenSea {
  /** Les vagues de l'île en (x, y) : le jeu la donne ; seule, une mer plate */
  base: (x: number, y: number) => number = () => -1;
  readonly ramps: Ramp[] = [];
  readonly surges: Surge[] = [];
  /** De combien le tourbillon est ouvert (0..1) */
  whirl = 0;
  /** Le kart est sous l'eau */
  deep = false;
  readonly vents: readonly Point[];
  /** L'eau où il plonge (progression/dive.ts) */
  readonly water: DiveWater;
  private now = 0;

  constructor(readonly arena: Point & { radius: number }) {
    this.vents = Array.from({ length: VENTS }, (_, k) =>
      around(arena, ((k + 0.5) / VENTS) * Math.PI * 2, arena.radius * VENT_AWAY)
    );
    const edge = arena.radius - DEEP_EDGE;
    this.water = {
      surface: DIVE_CEILING,
      floorAt: () => SEABED,
      solid: (x, y) => Math.hypot(x - arena.x, y - arena.y) > edge,
      current: (x, y, _h, out: DiveFlow) => {
        if (this.inVent(x, y)) {
          out.h = VENT_LIFT;
        }
      },
    };
  }

  tick(now: number) {
    this.now = now;
    const far = this.arena.radius + 60;
    while (this.surges.length > 0 && surgeRadius(this.surges[0], now) > far) {
      this.surges.shift();
    }
  }

  shift(waited: number) {
    this.now += waited;
    for (const surge of this.surges) {
      surge.at += waited;
    }
  }

  inVent(x: number, y: number): boolean {
    return this.vents.some(
      (vent) => Math.hypot(vent.x - x, vent.y - y) < VENT_RADIUS
    );
  }

  /** La hauteur du sol du kart en (x, y) : l'eau, une rampe, ou le fond */
  rise(x: number, y: number): number {
    if (this.deep) {
      return SEABED;
    }
    const water = this.surface(x, y);
    const ramp = this.rampAt(x, y);
    return ramp > water ? ramp : water;
  }

  /** L'eau seule (son dessin) */
  surface(x: number, y: number): number {
    let high = this.base(x, y);
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    const d = Math.hypot(dx, dy);
    if (this.whirl > 0) {
      const k = d / MAELSTROM_WIDTH;
      high -= MAELSTROM_DEPTH * this.whirl * Math.exp(-k * k);
    }
    for (const surge of this.surges) {
      const off = (d - surgeRadius(surge, this.now)) / SURGE_WIDTH;
      if (off > -3 && off < 3) {
        const grown = smooth((this.now - surge.at) / 500);
        high +=
          SURGE_TOP *
          grown *
          Math.exp(-off * off) *
          surgeShare(surge, Math.atan2(dx, dy));
      }
    }
    return high;
  }

  /** Le dessus d'un tentacule couché en (x, y), NaN : aucun */
  private rampAt(x: number, y: number): number {
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    for (const ramp of this.ramps) {
      const sin = Math.sin(ramp.angle);
      const cos = Math.cos(ramp.angle);
      const along = dx * sin + dy * cos;
      if (
        along >= RAMP_ROOT &&
        along <= RAMP_TIP &&
        Math.abs(dx * cos - dy * sin) <= RAMP_HALF
      ) {
        const t = (RAMP_TIP - along) / (RAMP_TIP - RAMP_ROOT);
        return -1 + (0.6 + rampRise(t)) * ramp.lift;
      }
    }
    return Number.NaN;
  }

  /** Ce que le tourbillon fait à un kart sur l'eau (px par tick) ; null : rien */
  pull(x: number, y: number): Point | null {
    const dx = this.arena.x - x;
    const dy = this.arena.y - y;
    const d = Math.hypot(dx, dy) || 1;
    if (this.whirl <= 0 || d >= MAELSTROM_REACH) {
      return null;
    }
    const [low, high] = MAELSTROM_PULL;
    const force = (low + (high - low) * (1 - d / MAELSTROM_REACH)) * this.whirl;
    const ux = dx / d;
    const uy = dy / d;
    return {
      x: (ux - uy * MAELSTROM_SPIN) * force,
      y: (uy + ux * MAELSTROM_SPIN) * force,
    };
  }
}
