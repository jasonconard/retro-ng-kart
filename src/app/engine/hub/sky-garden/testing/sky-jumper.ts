import { MoveAction } from "../../../models/racer";
import type { RacerService } from "../../../services/racer.service";
import { SkyPilot, wayTo } from "../../aloft/testing/sky-pilot";
import {
  CHARGE_AFTER,
  CHARGE_TIME,
  SuperJump,
} from "../../progression/super-jump";

type SkyPilotRest =
  ConstructorParameters<typeof SkyPilot> extends [unknown, ...infer Rest]
    ? Rest
    : never;

export interface Goal {
  x: number;
  y: number;
}

/** Un joueur moyen, son planeur et son super saut (aux branchements de HubService) */
export class SkyJumper extends SkyPilot {
  readonly jump = new SuperJump();

  constructor(
    private readonly pilotage: RacerService,
    ...rest: SkyPilotRest
  ) {
    super(pilotage, ...rest);
  }

  /** Un pas de charge ou d'envol ; vrai : il s'est envolé */
  leap(held: boolean, may = true): boolean {
    const { racer } = this;
    const event = this.jump.tick({
      held,
      may,
      ground: !racer.airborne,
      steer: 0,
    });
    if (typeof event !== "number") {
      return false;
    }
    racer.airborne = true;
    racer.airTicks = 0;
    racer.vz = event;
    return true;
  }

  /** Il freine jusqu'à l'arrêt */
  halt() {
    for (let k = 0; k < 60; k++) {
      if (this.racer.speed > 0.05) {
        this.pilotage.move(this.racer, MoveAction.go_backward);
      }
      this.step({});
    }
  }

  /** Au pas, sur une marche : il se tourne vers le but, sans quitter `disc` */
  aim(to: Goal, disc: Goal & { r: number }) {
    let back = false;
    // (à petits coups de volant)
    this.slow = 3;
    for (let k = 0; k < 900; k++) {
      const { racer } = this;
      const away = Math.hypot(racer.x - disc.x, racer.y - disc.y);
      back = away > disc.r * 0.6 || (back && away > disc.r * 0.25);
      const off = ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180;
      if (!back && Math.abs(off) < 9) {
        break;
      }
      this.step({
        way: wayTo(racer, back ? disc : to),
        gas: racer.speed < 0.15,
      });
    }
    this.slow = 12;
    this.halt();
  }

  /**
   * Chargé en roulant droit vers le but (en l'air, le moteur ne pousse plus : c'est l'élan
   * qui porte), sans dépasser `pace` (px par pas), et lâché à fond, ou au ras du bord
   * (`left` : ce qui reste de sol devant lui, px)
   */
  charge(to: Goal, pace: number, left: () => number) {
    const full = CHARGE_AFTER + CHARGE_TIME + 1;
    let go = false;
    for (let k = 0; k < 400; k++) {
      const { racer } = this;
      const room = left() - 5 - racer.speed * 3;
      if (room < 0) {
        break;
      }
      this.leap(true);
      // (à l'arrêt d'abord : il s'élance quand il reste juste la place de finir la charge)
      go ||= room >= pace * Math.max(1, full - k);
      this.step({
        way: wayTo(racer, to),
        gas: go && racer.speed < pace,
      });
    }
    return this.leap(false);
  }
}
