import type { Point } from "../../models/point";
import { GRAVITY } from "../../models/racer";
import type { BossPrey } from "./boss-foe";

/**
 * La ronde du Roi champignon : des chapeaux à rebonds qui sortent de terre en cercle et
 * tournent lentement. Un kart qui roule dessus est lancé (comme sur ceux de l'atoll,
 * islets.ts, et de la forêt, cap-bounce.ts : le même élan vers le haut, la même chute) ;
 * s'il regarde à peu près vers un roi, son vol est guidé jusqu'à l'endroit où il était
 * au départ du chapeau, dans toutes les cylindrées : à lui de choisir le bon moment.
 * Pur (roi-champignon.spec.ts).
 */

/** Un chapeau : son rayon, son dessus (px) */
export const CAP_RADIUS = 13;
export const CAP_TOP = 6;
/** Ils sortent, ils rentrent (ms) */
export const CAPS_RISE = 900;
export const CAPS_SINK = 450;
/** Assez sortis pour lancer (part de leur sortie) */
const CAPS_READY = 0.75;
/** La ronde tourne (rad par ms) */
export const CAPS_TURN = 0.000_13;
/** Le vol passe aussi haut au-dessus de ce qu'il vise (px) */
export const FLIGHT_OVER = 20;
/** Un vol guidé : le roi à moins de cet angle devant (rad), à moins de tant (px) */
export const FLIGHT_CONE = 1.15;
export const FLIGHT_FAR = 175;
/** Le joueur se détourne de plus que ça (rad) : son vol n'est plus guidé */
const FLIGHT_QUIT = 1.75;
/** L'aide au plus (px par tick) ; le kart tourne vers le roi (rad par tick) */
const GUIDE_MAX = 5;
const GUIDE_TURN = 0.035;
/** Lancé sans rien viser */
const FREE_HEIGHT = 34;

const TICK = 1000 / 60;

/** L'élan (px par tick) pour monter à `apex` px */
export function launchTo(apex: number): number {
  return Math.sqrt(2 * GRAVITY * apex) + GRAVITY / 2;
}

/** Les pas d'un vol lancé à `vz`, jusqu'à retomber à la hauteur `to` */
export function flightTicks(vz: number, to: number): number {
  // (à chaque pas : vz -= g, h += vz)
  const v = vz - GRAVITY / 2;
  const under = v * v - 2 * GRAVITY * to;
  return under <= 0
    ? Math.round(v / GRAVITY)
    : Math.max(1, Math.round((v + Math.sqrt(under)) / GRAVITY));
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Un vol : où il va (null : pas guidé), ses pas */
export interface CapFlight {
  to: Point | null;
  ticks: number;
  step: number;
  /** Vers une couronne (sinon : il en repart, il se pose) */
  attack: boolean;
}

/** Ce que le vol fait au kart à ce pas */
export interface FlightStep {
  push: Point | null;
  turn: number;
  landed: boolean;
}

export class CapRing {
  x = 0;
  y = 0;
  r = 0;
  count = 0;
  /** Sortis depuis, rentrés depuis (0 : pas encore) ; aucune ronde : count 0 */
  private from = 0;
  private sinks = 0;
  private turn = 0;
  private last = -1;
  /** Le chapeau qui vient de lancer, quand (la vue l'écrase) */
  pressed = { cap: -1, at: -Infinity };
  flight: CapFlight | null = null;
  private grounded = 0;

  open(at: Point, r: number, count: number, turn: number, now: number) {
    this.x = at.x;
    this.y = at.y;
    this.r = r;
    this.count = count;
    this.turn = turn;
    this.from = now;
    this.sinks = 0;
    this.last = now;
  }

  close(now: number) {
    if (this.count > 0 && this.sinks === 0) {
      this.sinks = now;
    }
  }

  clear() {
    this.count = 0;
    this.flight = null;
  }

  shift(waited: number) {
    this.from += waited;
    this.last += waited;
    this.pressed.at += waited;
    if (this.sinks > 0) {
      this.sinks += waited;
    }
  }

  /** De combien ils sont sortis (0..1) */
  out(now: number): number {
    if (this.count === 0) {
      return 0;
    }
    const up = Math.min(1, Math.max(0, (now - this.from) / CAPS_RISE));
    const down = this.sinks > 0 ? (now - this.sinks) / CAPS_SINK : 0;
    return Math.max(0, up - Math.max(0, down));
  }

  /** On peut rebondir */
  ready(now: number): boolean {
    return this.sinks === 0 && this.out(now) >= CAPS_READY;
  }

  cap(k: number): Point {
    const a = this.turn + (k / this.count) * Math.PI * 2;
    return {
      x: this.x + Math.cos(a) * this.r,
      y: this.y + Math.sin(a) * this.r,
    };
  }

  /** (x, y) à moins de `past` px d'un chapeau */
  near(x: number, y: number, past: number): boolean {
    for (let k = 0; k < this.count; k++) {
      const cap = this.cap(k);
      if (Math.hypot(x - cap.x, y - cap.y) < CAP_RADIUS + past) {
        return true;
      }
    }
    return false;
  }

  /**
   * Un pas de la ronde : l'élan (px par tick) donné au kart, 0 : aucun. `crowns` : les
   * rois debout ; `height` : la hauteur de leur couronne
   */
  tick(
    now: number,
    prey: BossPrey,
    crowns: readonly Point[],
    height: number
  ): number {
    if (this.count === 0) {
      return 0;
    }
    this.turn += CAPS_TURN * Math.min(100, Math.max(0, now - this.last));
    this.last = now;
    if (this.sinks > 0 && now - this.sinks >= CAPS_SINK) {
      this.count = 0;
      return 0;
    }
    if (this.flight || prey.airborne || !this.ready(now)) {
      return 0;
    }
    for (let k = 0; k < this.count; k++) {
      const cap = this.cap(k);
      if (Math.hypot(prey.x - cap.x, prey.y - cap.y) >= CAP_RADIUS) {
        continue;
      }
      this.pressed = { cap: k, at: now };
      const aim = aimed(prey, crowns);
      const vz = launchTo(aim ? height + FLIGHT_OVER : FREE_HEIGHT);
      this.start(aim, vz, aim ? height : 0, true);
      return vz;
    }
    return 0;
  }

  start(to: Point | null, vz: number, height: number, attack: boolean) {
    this.flight = {
      to: to && { x: to.x, y: to.y },
      ticks: flightTicks(vz, height),
      step: 0,
      attack,
    };
    this.grounded = 0;
  }

  /** Un pas du vol : l'aide qui mène le kart où il va */
  fly(prey: BossPrey): FlightStep | null {
    const { flight } = this;
    if (!flight) {
      return null;
    }
    const done: FlightStep = { push: null, turn: 0, landed: false };
    flight.step++;
    // (le kart est lancé au pas suivant : pas encore en l'air au premier)
    this.grounded = prey.airborne ? 0 : this.grounded + 1;
    if (this.grounded > 2) {
      this.flight = null;
      done.landed = true;
      return done;
    }
    const { to } = flight;
    const left = flight.ticks - flight.step;
    if (!to || left <= 0) {
      return done;
    }
    const dx = to.x - prey.x;
    const dy = to.y - prey.y;
    if (flight.attack && prey.heading !== undefined) {
      const off = wrap(Math.atan2(dx, dy) - prey.heading);
      const near = Math.hypot(dx, dy) < 22;
      if (!near && Math.abs(off) > FLIGHT_QUIT) {
        flight.to = null;
        return done;
      }
      if (!near && flight.step < flight.ticks * 0.45) {
        done.turn = Math.max(-GUIDE_TURN, Math.min(GUIDE_TURN, off));
      }
    }
    const px = dx / left - prey.vx;
    const py = dy / left - prey.vy;
    const k = Math.min(1, GUIDE_MAX / (Math.hypot(px, py) || 1));
    done.push = { x: px * k, y: py * k };
    return done;
  }
}

/** Le roi qu'un kart lancé là vise : devant lui, le plus dans son axe ; null : aucun */
export function aimed(prey: BossPrey, crowns: readonly Point[]): Point | null {
  const way =
    prey.heading ??
    (Math.hypot(prey.vx, prey.vy) > 0.05 ? Math.atan2(prey.vx, prey.vy) : 0);
  let best: Point | null = null;
  let least = FLIGHT_CONE;
  for (const one of crowns) {
    const dx = one.x - prey.x;
    const dy = one.y - prey.y;
    const off = Math.abs(wrap(Math.atan2(dx, dy) - way));
    if (off < least && Math.hypot(dx, dy) <= FLIGHT_FAR) {
      least = off;
      best = one;
    }
  }
  return best;
}

/** Le temps d'un vol (ms) */
export const flightTime = (height: number): number =>
  flightTicks(launchTo(height + FLIGHT_OVER), height) * TICK;
