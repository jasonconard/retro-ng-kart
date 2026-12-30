import type { Ride, RideHud } from "../rides/ride";
import type { Racer } from "../../models/racer";
import type { Mover } from "./air-traffic";
import { LEVEL, PLANES } from "./airport-layout";
import {
  JUMP_BY,
  JUMP_FROM,
  JUMP_ROUTE,
  type PlanePose,
  TOUR_ROUTE,
} from "./flight-path";
import { RAMP } from "./ramp";

/**
 * LE GRAND TOUR : on monte par la rampe dans la soute, l'avion décolle et fait le tour de
 * l'île. En l'air la rampe s'ouvre : on y attend, on regarde autour, on saute quand on
 * veut (une voile prêtée s'ouvre), ou l'on reste jusqu'au parking. Le kart est porté :
 * HubService saute sa physique tant que `aboard`. Rien d'alloué par pas.
 */

const PLANE = PLANES.find((one) => one.id === "tour")!;
/** Ses angles (rad, + : son bout monte) : au sol, en vol, fermée */
export const RAMP_DOWN = -Math.asin(RAMP.high / RAMP.long);
export const RAMP_FLY = -0.1;
export const RAMP_SHUT = 0.47;
/** Où le kart se tient (vers l'avant, au-dessus des roues) : au fond, au bord de la rampe */
const INSIDE = -30;
const EDGE = -84;
/** On monte, on descend, la rampe tourne, on va au bord (s) */
const WALK = 1.7;
const TURN = 1.3;
const STEP_OUT = 1.1;
const BOARD_REACH = 62;
/** Où l'on monte, où l'on redescend : derrière la rampe, au sol */
export const BOARD = { x: PLANE.x, y: PLANE.y + 138 } as const;
/** La rampe s'ouvre à cette hauteur au-dessus du sol (px) */
const OPEN_ABOVE = 210;

type Phase = "idle" | "boarding" | "riding" | "leaving";
export type TourEvent = "jump" | "done" | null;

const ease = (t: number) => t * t * (3 - 2 * t);
const DEG = 180 / Math.PI;

export class GrandTour implements Ride {
  readonly id = "air";
  readonly shore = { ...BOARD, rotation: 0, h: LEVEL };
  phase: Phase = "idle";
  /** Son angle, à ce pas et au précédent */
  ramp = RAMP_DOWN;
  prevRamp = RAMP_DOWN;
  /** Le kart est au fond de la soute : on ne le voit pas */
  hidden = false;
  /** La voile prêtée, jusqu'au sol */
  sailing = false;
  /** Vers où l'on regarde (rad autour de l'avion) */
  look = 0;
  readonly tilt = { pitch: 0, roll: 0 };
  private t = 0;
  /** 0 au fond, 1 au bord de la rampe */
  private out = 0;
  private readonly from = { x: 0, y: 0, rotation: 0 };
  private jumped = true;

  constructor(readonly plane: Mover) {}

  get aboard(): boolean {
    return this.phase !== "idle";
  }

  /** L'avion attend, le kart est derrière lui */
  near(x: number, y: number, h: number): boolean {
    return (
      !this.aboard &&
      !this.plane.route &&
      this.ramp < RAMP_DOWN + 0.05 &&
      Math.abs(h - LEVEL) < 14 &&
      Math.hypot(x - BOARD.x, y - BOARD.y) < BOARD_REACH
    );
  }

  board(racer: Racer) {
    this.phase = "boarding";
    this.t = this.out = this.look = 0;
    this.hidden = this.sailing = false;
    // (la touche encore tenue ne le fait pas sauter)
    this.jumped = true;
    this.from.x = racer.x;
    this.from.y = racer.y;
    this.from.rotation = racer.rotation;
  }

  /** Un défi : d'un coup au bord de la rampe ouverte, au-dessus de la cible */
  drop(racer: Racer) {
    this.phase = "riding";
    this.t = this.look = 0;
    this.out = 1;
    this.hidden = this.sailing = false;
    this.jumped = true;
    this.ramp = this.prevRamp = RAMP_FLY;
    this.plane.start(JUMP_ROUTE);
    this.plane.skip(JUMP_FROM);
    this.plane.spin = 1;
    this.hold(racer, this.plane.pose, EDGE);
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevH = racer.h;
    racer.prevRotation = racer.rotation;
  }

  /** Emmené ailleurs : l'avion finit son tour sans lui */
  leave() {
    if (this.aboard && !this.plane.route) {
      this.plane.park();
    }
    this.phase = "idle";
    this.hidden = false;
    this.tilt.pitch = this.tilt.roll = 0;
  }

  /** La rampe : au sol ouverte, en vol selon qui est à bord */
  rampTick(dt: number) {
    this.prevRamp = this.ramp;
    const { plane } = this;
    let want = RAMP_SHUT;
    if (this.phase === "leaving") {
      want = RAMP_DOWN;
    } else if (!plane.route) {
      want =
        this.phase === "boarding" && this.t >= WALK ? RAMP_SHUT : RAMP_DOWN;
    } else if (this.phase === "riding" && (this.open || this.out > 0)) {
      want = RAMP_FLY;
    }
    const step = ((RAMP_SHUT - RAMP_DOWN) / TURN) * dt;
    this.ramp += Math.max(-step, Math.min(step, want - this.ramp));
  }

  /** En l'air, assez haut, pas encore en descente vers la piste */
  private get open(): boolean {
    const { s, pose, route } = this.plane;
    if (route === JUMP_ROUTE) {
      return true;
    }
    return (
      s > TOUR_ROUTE.clear &&
      s < TOUR_ROUTE.approach + 300 &&
      pose.z > LEVEL + OPEN_ABOVE
    );
  }

  private get way(): number {
    return this.plane.route === JUMP_ROUTE ? JUMP_BY : TOUR_ROUTE.length;
  }

  /** Là-haut : ni herbe ni ombres au sol à dessiner */
  get high(): boolean {
    return this.phase === "riding" && this.plane.pose.z > LEVEL + 230;
  }

  get ready(): boolean {
    return this.phase === "riding" && this.open && this.out >= 1;
  }

  /** Un pas (s), l'avion déjà avancé ; il place le kart */
  tick(racer: Racer, steer: number, jump: boolean, dt: number): TourEvent {
    this.t += dt;
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevH = racer.h;
    racer.prevRotation = racer.rotation;
    racer.speed = 0;
    const { plane } = this;
    if (this.phase === "boarding") {
      const t = Math.min(1, this.t / WALK);
      this.climb(racer, t);
      if (t >= 1) {
        this.hidden = true;
      }
      if (t >= 1 && this.ramp >= RAMP_SHUT - 0.01) {
        this.phase = "riding";
        this.t = 0;
        plane.start(TOUR_ROUTE);
      }
      return null;
    }
    if (this.phase === "leaving") {
      this.hidden = this.t < TURN;
      const t = Math.max(0, Math.min(1, (this.t - TURN) / WALK));
      this.descend(racer, t);
      if (t >= 1) {
        this.leave();
        return "done";
      }
      return null;
    }
    this.look += (steer * 2.6 - this.look) * Math.min(1, dt * 2.2);
    if (!plane.route) {
      this.phase = "leaving";
      this.t = 0;
      this.hidden = true;
      this.look = 0;
      this.tilt.pitch = this.tilt.roll = 0;
      return null;
    }
    const lowered = Math.abs(this.ramp - RAMP_FLY) < 0.02;
    const way = this.open && lowered ? 1 : -1;
    if (way < 0 || lowered) {
      this.out = Math.max(0, Math.min(1, this.out + (way * dt) / STEP_OUT));
    }
    this.hidden = this.out <= 0;
    this.hold(racer, plane.pose, INSIDE + (EDGE - INSIDE) * ease(this.out));
    // (un défi : trop loin de la cible, la rampe se lève et le fait glisser)
    const tipped = plane.route === JUMP_ROUTE && plane.s > JUMP_BY;
    if (tipped || (jump && !this.jumped && this.ready)) {
      this.phase = "idle";
      this.sailing = true;
      this.tilt.pitch = this.tilt.roll = 0;
      return "jump";
    }
    this.jumped = jump;
    return null;
  }

  get pace(): number {
    return this.plane.v;
  }

  hud(): RideHud {
    return {
      ride: this.id,
      open: this.ready,
      share: this.plane.route
        ? Math.round((this.plane.s / this.way) * 100) / 100
        : 0,
    };
  }

  /** Posé dans l'avion, à `u` px de son milieu, sur la rampe ou sur le plancher */
  private hold(racer: Racer, pose: PlanePose, u: number) {
    const past = Math.max(0, RAMP.hinge - u);
    const w = RAMP.high + past * Math.sin(this.ramp) + 1;
    const [sp, cp] = [Math.sin(pose.pitch), Math.cos(pose.pitch)];
    const ahead = u * cp - w * sp;
    const right = w * Math.sin(pose.roll);
    const [sin, cos] = [Math.sin(pose.turn), Math.cos(pose.turn)];
    racer.x = pose.x - sin * ahead + cos * right;
    racer.y = pose.y - cos * ahead - sin * right;
    racer.h = pose.z + this.plane.hop + u * sp + w * cp * Math.cos(pose.roll);
    this.tilt.pitch = pose.pitch - (past > 0 ? this.ramp : 0);
    this.tilt.roll = pose.roll;
    this.face(racer, 180 + pose.turn * DEG);
  }

  /** De là où il est jusqu'au pied de la rampe, puis tout droit dans la soute */
  private climb(racer: Racer, t: number) {
    const foot = PLANE.y - RAMP.hinge + RAMP.long + 14;
    const half = 0.45;
    if (t < half) {
      const k = ease(t / half);
      racer.x = this.from.x + (PLANE.x - this.from.x) * k;
      racer.y = this.from.y + (foot - this.from.y) * k;
      racer.h = LEVEL;
      const gap = ((180 - this.from.rotation + 540) % 360) - 180;
      this.face(racer, this.from.rotation + gap * k);
      return;
    }
    this.roll(
      racer,
      foot + (PLANE.y - INSIDE - foot) * ((t - half) / (1 - half))
    );
    this.face(racer, 180);
  }

  /** Il ressort face à l'aérogare, et s'écarte de la rampe */
  private descend(racer: Racer, t: number) {
    this.roll(racer, PLANE.y - INSIDE + (BOARD.y + INSIDE - PLANE.y) * ease(t));
    this.face(racer, 0);
    this.tilt.pitch = -this.tilt.pitch;
  }

  /** Sur la rampe posée au sol, à ce y de la carte */
  private roll(racer: Racer, y: number) {
    const past = y - PLANE.y + RAMP.hinge;
    racer.x = PLANE.x;
    racer.y = y;
    const slope = Math.sin(RAMP_DOWN);
    racer.h = LEVEL + Math.max(0, RAMP.high + Math.max(0, past) * slope);
    const on = past > 0 && racer.h > LEVEL;
    this.tilt.pitch = on ? -RAMP_DOWN : 0;
  }

  private face(racer: Racer, degrees: number) {
    const rotation = ((degrees % 360) + 360) % 360;
    // (jamais un tour entier entre deux images, au passage par 0)
    const gap = rotation - racer.prevRotation;
    if (Math.abs(gap) > 180) {
      racer.prevRotation += gap > 0 ? 360 : -360;
    }
    racer.rotation = racer.heading = rotation;
    racer.angle = (rotation * Math.PI) / 180;
  }
}
