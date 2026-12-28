/**
 * LE VOL (capacité « vol », abilities.ts : le pouvoir ultime, une fois tous les autres
 * gagnés et tous les boss de la terre ferme battus). DEUX APPUIS rapides sur la touche de
 * saut, au sol ou en l'air : les roues basculent et deviennent quatre hélices ; deux
 * appuis les rangent. Saut gardé : il monte ; le dérapage (frein) : il descend ; tout
 * lâché : il reste où il est, à sa hauteur.
 *
 * Partout sur l'île et la mer proche, jusqu'à FLIGHT_CEILING. Jamais en course, en défi,
 * en duel ni en combat. Pur : ni three.js, ni service, rien d'alloué par pas (1/60 s).
 */

/** Entre deux appuis (pas) */
export const DOUBLE_TAP = 17;
/** Sa montée, sa descente (px par pas), rejointes de cette part à chaque pas */
export const FLIGHT_RISE = 1.5;
export const FLIGHT_SINK = 1.6;
export const FLIGHT_EASE = 0.08;
/** Son élan au décollage */
export const FLIGHT_KICK = 0.7;
/** Le ciel s'arrête là (px au-dessus de la mer), doucement sur les derniers px */
export const FLIGHT_CEILING = 760;
export const CEILING_SOFT = 60;
/** Posé : hélices rangées si l'on descend encore à cette hauteur du sol (px) */
export const FLIGHT_LAND = 0.6;

export interface FlightInput {
  /** La touche de saut */
  held: boolean;
  /** Le dérapage, ou le frein : descendre */
  sink: boolean;
  may: boolean;
  h: number;
  ground: number;
  /** Jamais plus bas ici (px) : au-dessus du toit d'une halle (sans : le sol) */
  low?: number;
}

export type FlightEvent = "off" | "stowed" | "landed" | null;

export class Flight {
  /** Les hélices tournent */
  on = false;
  /** Sa vitesse verticale (px par pas), à lui donner tant que `on` */
  vz = 0;
  private was = false;
  private since = DOUBLE_TAP + 1;

  tick(input: FlightInput): FlightEvent {
    const press = input.held && !this.was;
    this.was = input.held;
    this.since++;
    let twice = false;
    if (press) {
      twice = this.since <= DOUBLE_TAP;
      // (trois appuis : pas deux doubles)
      this.since = twice ? DOUBLE_TAP + 1 : 0;
    }
    if (!input.may) {
      return this.stow() ? "stowed" : null;
    }
    // (au-dessus d'un toit : jamais rangées, il tomberait au travers)
    if (twice && !(this.on && input.low > -Infinity)) {
      if (this.stow()) {
        return "stowed";
      }
      this.on = true;
      this.vz = FLIGHT_KICK;
      return "off";
    }
    if (!this.on) {
      return null;
    }
    const room = Math.max(
      0,
      Math.min(1, (FLIGHT_CEILING - input.h) / CEILING_SOFT)
    );
    const low = input.low ?? -Infinity;
    if (input.h < low) {
      this.vz += (FLIGHT_RISE * 1.6 - this.vz) * 0.2;
      return null;
    }
    const sinking = input.sink && input.h > low + 6;
    const want = sinking ? -FLIGHT_SINK : input.held ? FLIGHT_RISE * room : 0;
    this.vz += (want - this.vz) * FLIGHT_EASE;
    // (jamais au-delà du plafond ; entré plus haut, il redescend doucement)
    this.vz = Math.min(
      this.vz,
      Math.max(-FLIGHT_SINK, FLIGHT_CEILING - input.h)
    );
    if (input.sink && input.h - input.ground <= FLIGHT_LAND) {
      this.stow();
      return "landed";
    }
    return null;
  }

  /** Emmené ailleurs : au sol, comme avant */
  reset() {
    this.stow();
    this.since = DOUBLE_TAP + 1;
    this.was = true;
  }

  private stow(): boolean {
    const was = this.on;
    this.on = false;
    this.vz = 0;
    return was;
  }
}
