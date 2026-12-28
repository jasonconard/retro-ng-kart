import { GRAVITY } from "../../models/racer";

/**
 * LE SUPER SAUT (capacité « super-saut », abilities.ts ; gagné contre Wukong) : la touche
 * de saut GARDÉE au sol le charge en une seconde ; relâchée, le kart s'envole. À fond, il
 * monte au toit d'une maison. Un petit appui reste le petit saut de toujours. Tourner dès
 * l'appui lance le dérapage, comme avant ; une fois la jauge partie, gauche et droite ne
 * font plus que viser : le kart tourne, sans déraper ni perdre sa charge.
 *
 * Pur : ni three.js, ni service, rien d'alloué par pas (un pas : 1/60 s).
 */

/** Sa hauteur à fond (px au-dessus du départ) : un toit de maison */
export const SUPER_JUMP_HEIGHT = 26;
/** Le petit saut d'abord : la charge commence au bout de ce temps, touche gardée (pas) */
export const CHARGE_AFTER = 14;
/** … et se remplit en ce temps (pas) */
export const CHARGE_TIME = 60;
/** Relâchée avant cette part de la charge : rien (un appui un peu long) */
export const CHARGE_LEAST = 0.2;
/** Avant la jauge, un stick poussé moins que ça (0..1) ne tourne pas vraiment */
export const CHARGE_STEER = 0.35;

export interface SuperJumpInput {
  /** La touche de saut */
  held: boolean;
  /** Il a la capacité, et le droit de s'en servir ici */
  may: boolean;
  /** Ses roues au sol (ni en l'air, ni sur une paroi, ni dans l'eau) */
  ground: boolean;
  /** Il tourne (0..1), ou dérape (1) */
  steer: number;
}

/** `ready` : chargé à fond, une fois ; un nombre : il s'envole, à cette vitesse verticale */
export type SuperJumpEvent = "charging" | "ready" | number | null;

/** La vitesse verticale (px par pas) qui monte à cette hauteur */
export function launchFor(height: number): number {
  return Math.sqrt(2 * GRAVITY * Math.max(0, height));
}

export class SuperJump {
  /** La touche tenue depuis (pas) */
  private held = 0;
  /** Perdue (il a tourné trop tôt, il a décollé) : à relâcher avant de recharger */
  private lost = false;

  /** Sa charge, 0..1 */
  get charge(): number {
    return this.lost
      ? 0
      : Math.min(1, Math.max(0, this.held - CHARGE_AFTER) / CHARGE_TIME);
  }

  tick(input: SuperJumpInput): SuperJumpEvent {
    if (!input.held) {
      const charge = this.charge;
      this.held = 0;
      this.lost = false;
      return input.may && input.ground && charge >= CHARGE_LEAST
        ? launchFor(SUPER_JUMP_HEIGHT * charge)
        : null;
    }
    const turns = this.held <= CHARGE_AFTER && input.steer > CHARGE_STEER;
    if (!input.may || !input.ground || turns) {
      this.lost = true;
    }
    if (this.lost) {
      return null;
    }
    this.held++;
    if (this.held === CHARGE_AFTER + 1) {
      return "charging";
    }
    return this.held === CHARGE_AFTER + CHARGE_TIME ? "ready" : null;
  }

  /** Emmené ailleurs, un défi qui part : rien de chargé, la touche à relâcher */
  reset() {
    this.held = 0;
    this.lost = true;
  }
}
