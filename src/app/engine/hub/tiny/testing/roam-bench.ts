import type { Actions } from "../../../ai/ai-driver";
import type { Driver } from "../../../models/driver";
import { MoveAction, Racer } from "../../../models/racer";
import { ROAM_CLASS } from "../../../models/rules";
import { gridRacer } from "../../../race/starting-grid";
import type { DriverService } from "../../../services/driver.service";
import type { RacerService } from "../../../services/racer.service";
import type { TunnelTerrain } from "../../hub-tunnels";
import type { ClimbEvent } from "../../progression/climber";
import { Glider, type Updraft } from "../../progression/glider";
import { KartClimb } from "../../progression/kart-climb";
import { KartShrink } from "../../progression/kart-shrink";

/*
 * Un kart en balade pour les tests (rien du jeu ne l'importe) : le vrai pas de
 * HubService (rapetisser, grimper, conduire, planer, la hauteur), sans dessin ni son
 */

/** Ce qu'un lieu dit au banc */
export interface BenchPlace {
  inside(x: number, y: number, h: number): boolean;
  room(x: number, y: number, h: number): boolean;
  aim?(racer: Racer): { dx: number; dy: number } | null;
  /** Il nage : ce pas est fait (sanctuary/) */
  swim?(racer: Racer, actions: Partial<Actions>): boolean;
}

export interface Keys {
  gas?: boolean;
  back?: boolean;
  /** −1 à gauche … 1 à droite */
  steer?: number;
  jump?: boolean;
  shrink?: boolean;
}

export interface Powers {
  shrink: boolean;
  climb: boolean;
  glide: boolean;
}

export const turnTo = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export class RoamBench {
  readonly racer: Racer;
  readonly shrinking = new KartShrink();
  readonly climb = new KartClimb();
  readonly glider: Glider;
  readonly events: (ClimbEvent | "shrink" | "grow" | "waits")[] = [];
  ticks = 0;
  /** Pas de suite sans avancer */
  still = 0;
  powers: Powers = { shrink: true, climb: true, glide: true };

  constructor(
    private readonly service: RacerService,
    private readonly drivers: DriverService,
    private readonly terrain: TunnelTerrain,
    private readonly place: BenchPlace,
    driver: Driver,
    drafts: readonly Updraft[] = []
  ) {
    this.glider = new Glider(drafts);
    this.racer = gridRacer([], ROAM_CLASS, driver, { x: 0, y: 0 }, 0, {});
    this.racer.size = 1;
    terrain.crags = this.climb.crags;
  }

  put(x: number, y: number, way: number, h: number) {
    const { racer } = this;
    this.shrinking.reset(racer);
    this.climb.reset();
    this.glider.reset(racer);
    racer.x = racer.prevX = x;
    racer.y = racer.prevY = y;
    racer.rotation =
      racer.prevRotation =
      racer.heading =
        ((way % 360) + 360) % 360;
    racer.angle = (racer.rotation * Math.PI) / 180;
    racer.speed = racer.accelerationLevel = 0;
    racer.airborne = false;
    racer.jumpStart = -1;
    this.terrain.attend(h);
    this.terrain.place(x, y);
    this.service.resetHeight(racer);
    this.still = 0;
  }

  step(keys: Keys) {
    const { racer, service, terrain, powers } = this;
    this.ticks++;
    const [px, py, ph] = [racer.x, racer.y, racer.h];
    const shrunk = this.shrinking.tick(racer, {
      held: !!keys.shrink,
      may: powers.shrink && !this.climb.on && racer.glideVz === null,
      room: this.place.room(racer.x, racer.y, racer.h),
      narrow: this.place.inside(racer.x, racer.y, racer.h),
    });
    if (shrunk && shrunk !== "refused") {
      this.events.push(shrunk);
    }
    const steer = keys.steer ?? 0;
    const actions: Actions = {
      [MoveAction.go_forward]: !!keys.gas,
      [MoveAction.go_backward]: !!keys.back,
      [MoveAction.no_move]: !keys.gas && !keys.back,
      [MoveAction.turn_left]: steer < 0,
      [MoveAction.turn_right]: steer > 0,
      [MoveAction.no_turn]: steer === 0,
      [MoveAction.jump]: !!keys.jump,
    } as Actions;
    if (this.place.swim?.(racer, actions)) {
      const moved = Math.hypot(racer.x - px, racer.y - py, racer.h - ph);
      this.still = moved < 0.02 ? this.still + 1 : 0;
      terrain.attend(racer.h);
      return;
    }
    terrain.attend(racer.h);
    const driven = this.climb.drive(
      racer,
      actions,
      {
        may: powers.climb,
        hit: false,
        max: this.drivers.getCarMaxSpeed(racer),
        ground: (x, y) => terrain.rideAt(x, y),
      },
      (event) => {
        this.events.push(event);
        if (event === "hop") {
          this.glider.spend();
        }
      }
    );
    if (!driven) {
      for (const [on, action] of [
        [keys.back, MoveAction.go_backward],
        [keys.gas, MoveAction.go_forward],
        [!keys.gas && !keys.back, MoveAction.no_move],
      ] as const) {
        if (on) {
          service.move(racer, action);
        }
      }
      service.steer(racer, actions);
      const pressed = !!keys.jump && !racer.jumpHeld;
      racer.jumpHeld = !!keys.jump;
      if (pressed && !racer.airborne) {
        service.jump(racer);
      }
    }
    terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
    terrain.attend(racer.h);
    if (!this.climb.on) {
      this.glide(keys);
      service.updateHeight(racer);
    }
    const aid = this.place.aim?.(racer);
    if (aid && !service.blocked(racer, racer.x + aid.dx, racer.y + aid.dy)) {
      racer.x += aid.dx;
      racer.y += aid.dy;
    }
    const moved = Math.hypot(racer.x - px, racer.y - py, racer.h - ph);
    this.still = moved < 0.02 ? this.still + 1 : 0;
  }

  private glide(keys: Keys) {
    const { racer } = this;
    this.glider.tick(racer, {
      held: !!keys.jump,
      dive: !!keys.back,
      may: this.powers.glide && (racer.size ?? 1) > 0.5,
      ground: this.terrain.heightAt(racer.x, racer.y),
      gas: !!keys.gas,
    });
    this.terrain.gliding = racer.glideVz !== null;
    if (racer.glideVz === null) {
      return;
    }
    const max = this.drivers.getCarMaxSpeed(racer);
    racer.accelerationLevel = this.glider.level(
      racer.accelerationLevel,
      max,
      racer.difficulty
    );
    const x = racer.x + this.glider.pull.x;
    const y = racer.y + this.glider.pull.y;
    if (!this.service.blocked(racer, x, y)) {
      racer.x = x;
      racer.y = y;
    }
  }

  private backing = false;
  private turning = 0;
  private stuck = 0;
  private wasBacking = false;

  /** Un pas vers un point de la carte ; trop de travers, il recule en se tournant */
  toward(x: number, y: number, more: Keys = {}) {
    const { racer } = this;
    const aim = (Math.atan2(x - racer.x, y - racer.y) * 180) / Math.PI;
    const left = turnTo(aim - racer.rotation);
    const flying = racer.airborne || this.climb.on;
    this.backing = !flying && Math.abs(left) > (this.backing ? 25 : 80);
    // (contre un mur : il fait sa manœuvre, comme un joueur)
    if (flying || this.backing !== this.wasBacking || !this.still) {
      this.stuck = 0;
    }
    this.wasBacking = this.backing;
    if (++this.stuck > 14 && !this.turning) {
      this.turning = this.backing ? 25 : -25;
      this.stuck = 0;
    }
    if (this.turning) {
      this.backing = this.turning < 0;
      this.turning -= Math.sign(this.turning);
    }
    this.step({
      gas: !this.backing,
      back: this.backing,
      steer: Math.abs(left) < 4 ? 0 : left > 0 ? -1 : 1,
      ...more,
    });
  }
}
