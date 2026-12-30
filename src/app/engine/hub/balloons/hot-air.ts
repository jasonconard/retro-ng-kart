import { GRAVITY, type Racer } from "../../models/racer";
import {
  CROWN,
  HOPS,
  LEVEL,
  PADS,
  RAMP,
  RAMPS,
  type Top,
} from "./balloons-layout";

/**
 * L'AIR CHAUD : un coussin au sol lance le kart, un ballon où il retombe le relance, le bout
 * d'un tremplin aussi. En l'air il pèse moins, et les pédales et le volant répondent :
 * on vise le ballon suivant. Posé au sol, tout redevient normal.
 *
 * Pur : ni three.js, ni service, rien d'alloué par pas (un pas : 1/60 s).
 */

export const WEIGHT = 0.42;
const FALL = GRAVITY * WEIGHT;
const speedFor = (rise: number) => Math.sqrt(2 * FALL * rise);
/** Un ballon renvoie si haut au-dessus de lui (px) ; un tremplin, au-dessus de son bout */
export const HOP = 44;
export const RAMP_HOP = 50;
/** Un coussin lance si haut au-dessus du ballon qu'il vise */
const OVER = 26;
/** Rattrapé si près du bord d'un ballon, si peu sous son sommet (px) */
const CATCH = 7;
const UNDER = 12;
/** En l'air, pas plus vite que cette part de sa vitesse de pointe */
export const AIR_PACE = 0.46;
/** L'air chaud qui monte d'un ballon attire un peu qui descend dessus (px, px par pas) */
const DRAW = { reach: 26, high: 60, pull: 0.55 } as const;
/** Le volant en l'air (degrés par pas) */
const TURN = 1.5;
/** Au bout d'un tremplin : à cette distance du bord, à cette part de sa vitesse */
const LIP = 13;
const LIP_PACE = 0.35;

export type HotAirEvent = "pad" | "hop" | "ramp" | "land" | null;

export class HotAir {
  flying = false;
  /** Le ballon touché en dernier (rang de HOPS), et combien de rebonds en tout */
  last = -1;
  hops = 0;
  /** Le coussin, le tremplin qui vient de souffler ; le dessin y met sa flamme */
  blown = -1;
  blows = 0;

  /**
   * Avant les pédales. `may` : en balade, ou dans un défi d'ici ; `steer` : -1 à gauche … 1
   * à droite ; `top` : sa vitesse de pointe
   */
  before(racer: Racer, may: boolean, steer: number, top: number): HotAirEvent {
    if (!may || Number.isNaN(racer.h)) {
      this.stop(racer);
      return null;
    }
    if (!racer.airborne) {
      const landed = this.flying;
      this.stop(racer);
      return this.launch(racer, top) ?? (landed ? "land" : null);
    }
    if (this.flying && racer.glideVz !== null) {
      // (sa voile ouverte : elle le porte)
      this.stop(racer);
    }
    if (this.flying) {
      racer.rotors = true;
      racer.rotation = (racer.rotation - steer * TURN + 360) % 360;
      const pace = top * AIR_PACE;
      if (racer.accelerationLevel > pace) {
        racer.accelerationLevel += (pace - racer.accelerationLevel) * 0.14;
      }
    }
    return null;
  }

  stop(racer: Racer) {
    if (this.flying) {
      racer.rotors = false;
      this.flying = false;
    }
  }

  private launch(racer: Racer, top: number): HotAirEvent {
    if (Math.abs(racer.h - LEVEL) < 6) {
      for (const [k, pad] of PADS.entries()) {
        if (Math.hypot(racer.x - pad.x, racer.y - pad.y) < pad.r) {
          this.throw(racer, speedFor(pad.to + OVER - LEVEL));
          this.blow(k);
          return "pad";
        }
      }
      return null;
    }
    if (racer.speed < top * LIP_PACE) {
      return null;
    }
    for (const [k, { lip, ux, uy }] of RAMPS.entries()) {
      const [dx, dy] = [racer.x - lip[0], racer.y - lip[1]];
      const along = dx * ux + dy * uy;
      const a = (racer.rotation * Math.PI) / 180;
      const faces = Math.sin(a) * ux + Math.cos(a) * uy;
      if (
        along > -LIP &&
        along < 4 &&
        Math.abs(dy * ux - dx * uy) < RAMP.half &&
        racer.h > LEVEL + RAMP.high * 0.6 &&
        racer.h < LEVEL + RAMP.high + 6 &&
        faces > 0.4
      ) {
        this.throw(racer, speedFor(RAMP_HOP));
        this.blow(PADS.length + k);
        return "ramp";
      }
    }
    return null;
  }

  private blow(k: number) {
    this.blown = k;
    this.blows++;
  }

  /** Avant sa hauteur (RacerService.updateHeight) : ce qu'il ne pèse plus, les ballons */
  lift(racer: Racer): HotAirEvent {
    if (!racer.airborne || racer.glideVz !== null) {
      return null;
    }
    if (racer.vz <= 0) {
      for (const [k, HOP_] of HOPS.entries()) {
        if (this.meets(racer, HOP_, CATCH)) {
          this.last = k;
          return this.bounce(racer, HOP_.top);
        }
      }
      if (this.meets(racer, CROWN, 2)) {
        this.last = HOPS.length;
        return this.bounce(racer, CROWN.top);
      }
    }
    if (this.flying && racer.vz < 0) {
      this.draw(racer);
    }
    if (this.flying) {
      racer.vz += GRAVITY * (1 - WEIGHT);
    }
    return null;
  }

  private draw(racer: Racer) {
    for (const { x, y, r, top } of HOPS) {
      const over = racer.h - top;
      if (over < 0 || over > DRAW.high) {
        continue;
      }
      const [dx, dy] = [x - racer.x, y - racer.y];
      const away = Math.hypot(dx, dy);
      if (away > r * 0.5 && away < r + DRAW.reach) {
        racer.x += (dx / away) * DRAW.pull;
        racer.y += (dy / away) * DRAW.pull;
        return;
      }
    }
  }

  private meets(racer: Racer, one: Top, more: number): boolean {
    const over = racer.h - one.top;
    return (
      over < 0.6 - racer.vz &&
      over > -UNDER &&
      Math.hypot(racer.x - one.x, racer.y - one.y) < one.r + more
    );
  }

  private bounce(racer: Racer, top: number): HotAirEvent {
    racer.h = top;
    this.throw(racer, speedFor(HOP));
    this.hops++;
    return "hop";
  }

  private throw(racer: Racer, vz: number) {
    racer.airborne = true;
    racer.airTicks = 0;
    racer.vz = vz;
    this.flying = racer.rotors = true;
  }
}
