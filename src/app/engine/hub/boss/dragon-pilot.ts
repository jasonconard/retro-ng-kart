import type { AzureDragon } from "./azure-dragon";
import type { RideInput } from "./cloud-rails";
import { HAZARDS } from "./dragon-patterns";

/**
 * Un pilote pour les rails du Dragon azur : il ne sait que ce qui est annoncé. Il sert à
 * regarder le combat (hubDebug.autopilot) et aux tests (azure-dragon-sim.spec.ts : un joueur
 * moyen, avec ses oublis et sa réaction lente).
 */
export interface DragonPilotSkill {
  /** Il voit un coup annoncé après tant de ms */
  reaction: number;
  /** Il oublie d'esquiver un coup (tirage par coup : sa clé) */
  misses: (hazard: number) => boolean;
  /** Il tire à cette cadence au mieux (ms) */
  aim: number;
}

const PERFECT: DragonPilotSkill = {
  reaction: 0,
  misses: () => false,
  aim: 0,
};

export class DragonPilot {
  private readonly out: RideInput = {
    left: false,
    right: false,
    jump: false,
    fire: false,
  };
  private steeredAt = -Infinity;
  private firedAt = -Infinity;

  constructor(private readonly skill: DragonPilotSkill = PERFECT) {}

  drive(foe: AzureDragon, t: number): RideInput {
    const { out, skill } = this;
    out.left = out.right = out.jump = out.fire = false;
    const { rider } = foe;
    const seen = foe.hazards.filter(
      (one) =>
        !one.spent &&
        one.to > t &&
        t >= one.warnAt + skill.reaction &&
        !skill.misses(one.id)
    );
    // Combien de temps un rail reste sûr (ce qui se saute n'y compte pas)
    const calm = (rail: number) =>
      seen
        .filter((one) => !HAZARDS[one.kind].hop && one.rails.includes(rail))
        .reduce((first, one) => Math.min(first, one.from - t), 5000);
    const crossable = (to: number) => {
      const step = Math.sign(to - rider.rail);
      for (let rail = rider.rail + step; step !== 0; rail += step) {
        // (au-dessus de ce rail entre ces deux moments, la touche rejouée au plus tôt)
        const until = Math.abs(rail - rider.rail) * 230 + 170;
        if (
          seen.some(
            (one) =>
              !HAZARDS[one.kind].hop &&
              one.rails.includes(rail) &&
              one.from < t + until &&
              one.to > t + until - 340
          )
        ) {
          return false;
        }
        if (rail === to) {
          break;
        }
      }
      return true;
    };
    const open = foe.nextOpening(t);
    const wanted = foe.crates.find(
      (one) => !one.taken && one.at > t && one.at < t + 1500
    );
    let goal = rider.rail;
    if (open && t > open.from - 700) {
      goal = open.rail;
    } else if (wanted && (wanted.kind === "gong" || foe.rockets < 6)) {
      goal = wanted.rail;
    }
    // Le meilleur rail : sûr assez longtemps, puis le plus près du but
    let best = rider.rail;
    let score = -Infinity;
    for (let rail = 0; rail < 3; rail++) {
      if (rail !== rider.rail && !crossable(rail)) {
        continue;
      }
      const value =
        Math.min(900, calm(rail)) * 10 -
        Math.abs(rail - goal) * 300 -
        Math.abs(rail - rider.rail) * 40;
      if (value > score) {
        score = value;
        best = rail;
      }
    }
    if (best !== rider.rail && t - this.steeredAt > 210) {
      this.steeredAt = t;
      out.left = best < rider.rail;
      out.right = best > rider.rail;
    }
    // Sauter ce qui se saute
    const low = seen.find(
      (one) => HAZARDS[one.kind].hop && one.rails.includes(rider.rail)
    );
    out.jump = !!low && low.from - t < 190;
    // Tirer : une perle sur son rail, sa gorge en face ; le gong gardé pour l'ouverture
    const pearl = seen.some(
      (one) =>
        one.kind === "pearl" &&
        one.rails.includes(rider.rail) &&
        one.from - t < 1200
    );
    const facing = open && t > open.from && open.rail === rider.rail;
    const ready = t - this.firedAt > skill.aim;
    if (foe.gongs > 0) {
      const charging = foe.chargeAt > -Infinity;
      const full = charging && t - foe.chargeAt > 700;
      out.fire = open !== null && t > open.from - 500 && !full;
    } else if (ready && foe.rockets > 0 && (pearl || facing)) {
      this.firedAt = t;
      out.fire = true;
    }
    return out;
  }
}
