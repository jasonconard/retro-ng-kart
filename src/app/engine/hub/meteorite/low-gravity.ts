import { GRAVITY, type Racer } from "../../models/racer";
import { LEVEL, ROCKS, type FloatingRock, inLight } from "./meteorite-layout";

/**
 * LA GRAVITÉ FAIBLE autour de la météorite. Le saut devient un vrai saut, haut et lent ; en
 * l'air, les pédales et le volant répondent (moins vite qu'au sol) ; un rocher raté de peu
 * rattrape le kart par son bord ; au sol, on rebondit.
 *
 * Pur : ni three.js, ni service, rien d'alloué par pas (un pas : 1/60 s).
 */

/** Ce que le kart pèse encore */
export const WEIGHT = 0.36;
/** La hauteur d'un saut (px) */
export const LEAP = 42;
export const LEAP_SPEED = Math.sqrt(2 * GRAVITY * WEIGHT * LEAP);
/** Le second saut, en l'air, une fois par envol : de quoi se rattraper (px) */
export const RESCUE = 30;
const RESCUE_SPEED = Math.sqrt(2 * GRAVITY * WEIGHT * RESCUE);
/** En l'air, pas plus vite que cette part de sa vitesse de pointe */
export const AIR_PACE = 0.5;
/** Le volant, plus vif (degrés par pas) : en l'air ; au sol, au pas, presque sur place */
const TURN_AIR = 1.1;
const TURN_SLOW = 1.9;
const SLOW = 1.1;
/** Un rocher rattrape le kart : si près de son bord, si peu sous son dessus (px) */
const CATCH = 9;
const CATCH_UNDER = 15;
const CATCH_LIFT = 2.4;
/** Un kart est haut comme ça (px) */
const TALL = 11;
/** Il rebondit au sol à partir de cette chute (px par pas), de cette part */
const BOUNCE_FROM = 0.95;
const BOUNCE = 0.42;

export type LightEvent = "leap" | "rescue" | "bounce" | "land" | null;

export class LowGravity {
  /** Il est là où tout est léger */
  on = false;
  private flew = false;
  /** Son second saut est pris */
  private spent = false;
  private leapt = false;
  private fell = 0;

  /**
   * Avant les pédales : le saut, les commandes en l'air. `jump` : la touche, tenue ;
   * `steer` : -1 à gauche … 1 à droite ; `top` : sa vitesse de pointe
   */
  before(
    racer: Racer,
    may: boolean,
    jump: boolean,
    steer: number,
    top: number
  ): LightEvent {
    const was = this.on;
    this.on =
      may && !Number.isNaN(racer.h) && inLight(racer.x, racer.y, racer.h);
    if (!this.on) {
      if (was) {
        racer.rotors = false;
      }
      this.flew = false;
      return null;
    }
    let event: LightEvent = null;
    const pressed = jump && !racer.jumpHeld;
    if (racer.airborne) {
      if (pressed && !this.spent && racer.glideVz === null) {
        // (tombé du bord sans sauter : le saut entier)
        const speed = this.leapt ? RESCUE_SPEED : LEAP_SPEED;
        this.spent = this.leapt;
        this.leapt = true;
        this.launch(racer, Math.max(racer.vz, speed));
        event = "rescue";
      }
    } else {
      this.spent = this.leapt = false;
      if (pressed) {
        this.leapt = true;
        this.launch(racer, LEAP_SPEED);
        event = "leap";
      } else if (this.flew) {
        event = this.landed(racer);
      }
    }
    if (steer) {
      const more = racer.airborne
        ? TURN_AIR
        : TURN_SLOW * Math.max(0, 1 - Math.abs(racer.speed) / SLOW);
      racer.rotation = (racer.rotation - steer * more + 360) % 360;
    }
    // (la touche est prise : ni petit saut, ni figure)
    racer.jumpHeld = jump;
    this.flew = racer.airborne;
    if (racer.airborne && racer.glideVz === null) {
      racer.rotors = true;
      const pace = top * AIR_PACE;
      if (racer.accelerationLevel > pace) {
        racer.accelerationLevel += (pace - racer.accelerationLevel) * 0.05;
      }
    }
    return event;
  }

  /** Avant sa hauteur (RacerService.updateHeight) : ce qu'il ne pèse plus, les rochers */
  lift(racer: Racer) {
    if (!this.on || !racer.airborne || racer.glideVz !== null) {
      return;
    }
    racer.vz += GRAVITY * (1 - WEIGHT);
    this.fell = racer.vz;
    for (const rock of ROCKS) {
      this.meet(racer, rock);
    }
  }

  private meet(racer: Racer, { x, y, r, top, deep }: FloatingRock) {
    const under = top - racer.h;
    if (under <= 0 || under > deep + TALL + 4) {
      return;
    }
    const away = Math.hypot(racer.x - x, racer.y - y);
    if (away > r + CATCH) {
      return;
    }
    if (under < CATCH_UNDER) {
      racer.h += Math.min(CATCH_LIFT, under + 0.5);
      racer.vz = Math.max(racer.vz, 0.12);
      return;
    }
    // (dessous : il s'y cogne doucement ; le rocher s'amincit vers le bas)
    const belly = top - deep * Math.max(0, 1 - (away / r) ** 2);
    if (racer.h + TALL + racer.vz > belly && racer.vz > 0) {
      racer.vz = -0.05;
    }
  }

  private landed(racer: Racer): LightEvent {
    if (racer.h < LEVEL + 8 && this.fell < -BOUNCE_FROM) {
      this.launch(racer, -this.fell * BOUNCE);
      return "bounce";
    }
    // (sur un rocher, il s'arrête plus court)
    if (racer.h > LEVEL + 8) {
      racer.accelerationLevel *= 0.6;
    }
    return "land";
  }

  private launch(racer: Racer, vz: number) {
    racer.airborne = true;
    racer.airTicks = 0;
    racer.vz = vz;
    this.fell = 0;
  }
}
