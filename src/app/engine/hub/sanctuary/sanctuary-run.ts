import type { Racer } from "../../models/racer";
import { SHRINK_FITS } from "../progression/shrink";
import {
  ALTAR,
  COURT,
  HEART_PAD,
  PADS,
  type PadId,
  SANCTUARY as S,
  Z,
  inSanctuary,
  inShrine,
} from "./sanctuary";

/**
 * Le déroulement d'une visite du sanctuaire : ses sceaux qui s'allument l'un après
 * l'autre, ses étapes, son chrono. Pur : ni dessin, ni son, ni sauvegarde.
 *
 * Un sceau ne s'allume que si celui d'avant l'est : venir du ciel droit sur la tour
 * n'ouvre pas le petit temple. L'étape gardée (`seals`) est rendue d'une visite à
 * l'autre ; le cœur touché, tout s'éteint et l'on peut recommencer.
 */

/** Les médailles du sablier (s) */
export const SANCTUARY_MEDALS = { or: 60, argent: 85, bronze: 130 } as const;
export type SanctuaryMedal = keyof typeof SANCTUARY_MEDALS;
/** Ce que vaut chaque médaille la première fois (pièces) */
export const SANCTUARY_COINS: Readonly<Record<SanctuaryMedal, number>> = {
  bronze: 60,
  argent: 100,
  or: 160,
};
const ORDER: readonly SanctuaryMedal[] = ["bronze", "argent", "or"];
const BEST_FIRST: readonly SanctuaryMedal[] = ["or", "argent", "bronze"];

export const sanctuaryMedal = (time: number | null): SanctuaryMedal | null =>
  time === null
    ? null
    : (BEST_FIRST.find((one) => time <= SANCTUARY_MEDALS[one]) ?? null);

/** Les pièces d'un temps, l'ancien meilleur déjà payé */
export function sanctuaryCoins(time: number, best: number | null): number {
  const rank = (one: number | null) => {
    const medal = sanctuaryMedal(one);
    return medal ? ORDER.indexOf(medal) : -1;
  };
  let coins = 0;
  for (let k = rank(best) + 1; k <= rank(time); k++) {
    coins += SANCTUARY_COINS[ORDER[k]];
  }
  return coins;
}

/** Ce qu'un pas a fait ; `recall` : vers l'étape gardée ; `out` : du cœur au parvis */
export type RunEvent =
  | { kind: "seal"; seals: number }
  | { kind: "start" }
  | { kind: "lost" }
  | { kind: "recall" }
  | { kind: "out" }
  | { kind: "heart"; time: number | null }
  | null;

const STEP = 1 / 60;
/** Le chrono s'arrête aussi loin du sanctuaire (px) */
const GONE = 460;

export class SanctuaryRun {
  /** Les sceaux de cette visite (0..3) */
  seals = 0;
  /** Le chrono (s), null : pas contre la montre */
  time: number | null = null;
  /** Il a nagé depuis la porte */
  private swum = false;
  /** La dalle sous ses roues : elle n'agit qu'en y arrivant */
  private on: PadId | "coeur" | "autel" | null = null;

  constructor(seals = 0) {
    this.seals = seals;
  }

  stop() {
    this.time = null;
  }

  /** Le kart vient d'être posé là par une rune : elle ne le reprend pas */
  moved() {
    this.on = null;
  }

  step(kart: Racer, swimming: boolean): RunEvent {
    const { u, v } = inSanctuary(kart.x, kart.y);
    const z = kart.h - S.base;
    if (this.time !== null) {
      this.time += STEP;
      if (Math.hypot(u, v) > GONE) {
        this.time = null;
        return { kind: "lost" };
      }
    }
    this.swum = swimming ? true : this.swum && v > -140;
    if (swimming || kart.airborne) {
      return null;
    }
    const pad = this.padUnder(kart, u, v, z);
    const fresh = pad !== this.on;
    this.on = pad;
    if (pad && fresh) {
      switch (pad) {
        case "sablier":
          this.seals = 0;
          this.swum = false;
          this.time = 0;
          return { kind: "start" };
        case "autel":
          if (this.seals === 3) {
            const { time } = this;
            this.seals = 0;
            this.time = null;
            return { kind: "heart", time };
          }
          break;
        case "coeur":
          return { kind: "out" };
        case "rappel":
          return this.seals > 0 ? { kind: "recall" } : null;
        case "gouffre":
          return { kind: "recall" };
      }
    }
    const next = this.reached(u, v, z);
    if (next === this.seals + 1) {
      this.seals = next;
      return { kind: "seal", seals: next };
    }
    return null;
  }

  /** L'étape où il est (0 : aucune) */
  private reached(u: number, v: number, z: number): number {
    if (
      this.swum &&
      u > COURT.u0 &&
      u < COURT.u1 &&
      v > COURT.v0 + 4 &&
      v < COURT.v1 &&
      Math.abs(z - Z.deck) < 4
    ) {
      return 1;
    }
    if (u > -20 && u < 60 && v > COURT.v1 && Math.abs(z - Z.second) < 4) {
      return 2;
    }
    return u > 0 && v < 0 && Math.abs(z - Z.tower) < 4 ? 3 : 0;
  }

  private padUnder(kart: Racer, u: number, v: number, z: number) {
    for (const id of Object.keys(PADS) as PadId[]) {
      const pad = PADS[id];
      if (
        Math.hypot(u - pad.u, v - pad.v) < pad.r + 1 &&
        Math.abs(z - pad.z) < 5
      ) {
        return id;
      }
    }
    if ((kart.size ?? 1) > SHRINK_FITS || Math.abs(z - Z.tower) > 4) {
      return null;
    }
    const { s, t } = inShrine(u, v);
    if (Math.hypot(s - ALTAR.u, t - ALTAR.v) < ALTAR.r + 5) {
      return "autel";
    }
    return Math.hypot(s - HEART_PAD.s, t - HEART_PAD.t) < HEART_PAD.r
      ? "coeur"
      : null;
  }
}
