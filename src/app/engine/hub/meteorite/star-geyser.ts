import { GRAVITY, type Racer } from "../../models/racer";
import { ROCKS } from "./meteorite-layout";

/**
 * LE GEYSER D'ÉTOILES : au cœur, tout en haut des rochers, un kart à l'arrêt, pédales lâchées, charge la
 * météorite, qui le lance très haut ; il redescend lentement, le volant et les pédales
 * répondent (freiner : descendre plus vite). Une voile ouverte prend la suite. Pur, rien
 * d'alloué par pas (1/60 s).
 */
export const HEART = ROCKS.at(-1);
/** Assez près du milieu (px), assez lent (px par pas) */
const NEAR = 34;
const SLOW = 1.3;
/** Au repos, il crache tout seul de temps en temps : on le voit du sol (s) */
const CALL_EVERY = 7;
const CALL_UP = 0.5;
const CALL_DOWN = 3.5;
const CALL_HIGH = 0.85;
/** Le temps de charger (pas) */
export const CHARGE = 105;
/** Ce qu'il monte (px), en combien de pas */
export const SOAR = 620;
const SOAR_TICKS = 190;
const LAUNCH = (2 * SOAR) / SOAR_TICKS;
const EASE_OFF = LAUNCH / SOAR_TICKS;
/** Il redescend à cette vitesse (px par pas) ; en freinant */
export const SINK = 0.95;
const DIVE = 2.1;
const TURN = 0.7;
const AIR_PACE = 0.9;

/** Ce qui s'affiche en grimpant : le rocher atteint ; au cœur : le geste */
export type GeyserTip = number | "release" | "wait" | null;
export type GeyserEvent = "charge" | "launch" | "land" | null;

export class StarGeyser {
  /** 0 … 1 : prêt à partir */
  charge = 0;
  phase: "idle" | "rising" | "drifting" = "idle";
  /** Le jet (0..1) : il gonfle en charge, éclate, retombe */
  breath = 0;
  /** Le kart est sur le cœur : le geste à faire s'affiche */
  onHeart = false;
  /** Le dernier rocher touché (1 : le premier) ; 0 : au sol */
  rock = 0;
  private dive = false;
  private time = 0;

  /** Le jet dessiné : le sien, ou celui qu'il crache au repos */
  get jet(): number {
    const t = this.time % CALL_EVERY;
    const call =
      t < CALL_UP ? t / CALL_UP : Math.max(0, 1 - (t - CALL_UP) / CALL_DOWN);
    return Math.max(this.breath, call * CALL_HIGH);
  }

  /** Le rocher atteint ; au cœur, lâcher les pédales, puis attendre ; null : rien */
  get tip(): GeyserTip {
    if (this.flying) {
      return null;
    }
    if (!this.onHeart) {
      return this.rock || null;
    }
    return this.charge > 0 ? "wait" : "release";
  }

  /** Une image (s) */
  tick(dt: number) {
    this.time += dt;
  }

  get flying(): boolean {
    return this.phase !== "idle";
  }

  /** Avant les pédales ; `may` : en balade, rien d'autre ne le porte */
  before(
    racer: Racer,
    may: boolean,
    gas: boolean,
    back: boolean,
    steer: number,
    top: number
  ): GeyserEvent {
    this.breath = Math.max(this.charge * 0.22, this.breath - 1 / 200);
    this.rock = may ? this.reached(racer) : 0;
    this.onHeart =
      may &&
      Math.abs(racer.h - HEART.top) < 3 &&
      Math.hypot(racer.x - HEART.x, racer.y - HEART.y) < NEAR;
    if (this.flying) {
      if (!may || racer.glideVz !== null || !racer.airborne) {
        const landed = may && !racer.airborne;
        this.stop(racer);
        return landed ? "land" : null;
      }
      racer.rotors = true;
      this.dive = back;
      racer.rotation = (racer.rotation - steer * TURN + 360) % 360;
      const pace = top * AIR_PACE;
      if (racer.accelerationLevel > pace) {
        racer.accelerationLevel += (pace - racer.accelerationLevel) * 0.05;
      }
      return null;
    }
    const still =
      this.onHeart &&
      !gas &&
      !back &&
      !racer.airborne &&
      Math.abs(racer.speed) < SLOW;
    if (!still) {
      this.charge = Math.max(0, this.charge - 3 / CHARGE);
      return null;
    }
    const first = this.charge === 0;
    this.charge += 1 / CHARGE;
    if (this.charge < 1) {
      return first ? "charge" : null;
    }
    this.charge = 0;
    this.breath = 1;
    this.phase = "rising";
    this.dive = false;
    racer.airborne = true;
    racer.airTicks = 0;
    racer.vz = LAUNCH;
    racer.rotors = true;
    return "launch";
  }

  /** Le rocher sous les roues ; en l'air : celui d'où il a sauté */
  private reached(racer: Racer): number {
    if (racer.airborne) {
      return this.rock;
    }
    for (const [k, { x, y, r, top }] of ROCKS.entries()) {
      if (
        Math.abs(racer.h - top) < 3 &&
        Math.hypot(racer.x - x, racer.y - y) < r + 4
      ) {
        return k + 1;
      }
    }
    return 0;
  }

  /** Avant sa hauteur (RacerService.updateHeight, qui retire GRAVITY) */
  lift(racer: Racer) {
    if (!this.flying || !racer.airborne || racer.glideVz !== null) {
      return;
    }
    const sink = this.dive ? DIVE : SINK;
    const next =
      racer.vz > -sink
        ? Math.max(-sink, racer.vz - EASE_OFF)
        : Math.min(-sink, racer.vz + EASE_OFF);
    if (next <= 0) {
      this.phase = "drifting";
    }
    racer.vz = next + GRAVITY;
  }

  /** Emmené ailleurs, posé, une voile ouverte */
  stop(racer: Racer | null) {
    if (this.flying && racer) {
      racer.rotors = false;
    }
    this.phase = "idle";
    this.charge = 0;
    this.onHeart = false;
    this.rock = 0;
  }
}
