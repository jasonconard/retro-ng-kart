import type { Racer } from "../../models/racer";
import type { Ride, RideEvent, RideHud, RideId } from "./ride";

/**
 * UNE PROMENADE SUR UNE BOUCLE : le kart monte, le véhicule suit une courbe fermée, à son
 * allure, et revient à son quai. On descend quand on veut (le saut), si le guide le permet.
 * Rien d'alloué par pas.
 */
export interface LoopPlan {
  id: RideId;
  /** La boucle, du quai au quai : x, y de la carte, hauteur */
  points: readonly (readonly [number, number, number])[];
  /** Son allure (px/s), au plus ; il part et arrive doucement (px) */
  pace: number;
  ease: number;
  /** Où le kart se tient : vers l'avant, au-dessus du repère du véhicule */
  seat: { ahead: number; up: number };
  board: { x: number; y: number; h: number; rotation: number; reach: number };
  /** Descendre en route : au-dessus de cette hauteur (px), une voile s'ouvre */
  sail: number | null;
  /** Il penche en virage (rad par rad/s) ; il se balance (rad) */
  bank: number;
  sway: number;
}

export interface LoopPose {
  x: number;
  y: number;
  z: number;
  /** Où il va (rad, monde : 0 vers le nord, + vers l'ouest) */
  turn: number;
  pitch: number;
  roll: number;
}
export const loopPose = (): LoopPose => ({
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  pitch: 0,
  roll: 0,
});

const STEP = 8;
const DEG = 180 / Math.PI;
/** On monte, on redescend (s) */
const WALK = 1.5;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** La boucle, un point tous les STEP px */
export class LoopPath {
  readonly length: number;
  private readonly spots: Float32Array;
  readonly count: number;

  constructor(points: LoopPlan["points"]) {
    const fine: number[][] = [];
    const n = points.length;
    for (let k = 0; k < n; k++) {
      const p = [-1, 0, 1, 2].map((d) => points[(k + d + n) % n]);
      for (let t = 0; t < 1; t += 1 / 60) {
        fine.push(
          [0, 1, 2].map((c) => {
            const [a, b, d, e] = p.map((one) => one[c]);
            return (
              0.5 *
              (2 * b +
                (d - a) * t +
                (2 * a - 5 * b + 4 * d - e) * t * t +
                (3 * b - a - 3 * d + e) * t ** 3)
            );
          })
        );
      }
    }
    fine.push(fine[0]);
    const flat = [0];
    for (let k = 1; k < fine.length; k++) {
      flat.push(
        flat[k - 1] +
          Math.hypot(...[0, 1, 2].map((c) => fine[k][c] - fine[k - 1][c]))
      );
    }
    this.length = flat.at(-1)!;
    this.count = Math.floor(this.length / STEP) + 1;
    this.spots = new Float32Array(this.count * 3);
    let j = 0;
    for (let k = 0; k < this.count; k++) {
      const s = (k / (this.count - 1)) * this.length;
      while (j + 2 < flat.length && flat[j + 1] < s) {
        j++;
      }
      const t = (s - flat[j]) / Math.max(1e-6, flat[j + 1] - flat[j]);
      for (let c = 0; c < 3; c++) {
        this.spots[k * 3 + c] = fine[j][c] + (fine[j + 1][c] - fine[j][c]) * t;
      }
    }
  }

  private spot(s: number, c: number): number {
    const at = Math.min(1, Math.max(0, s / this.length)) * (this.count - 1);
    const k = Math.min(this.count - 2, Math.floor(at));
    const a = this.spots[k * 3 + c];
    return a + (this.spots[k * 3 + 3 + c] - a) * (at - k);
  }

  at(s: number, out: LoopPose) {
    out.x = this.spot(s, 0);
    out.y = this.spot(s, 1);
    out.z = this.spot(s, 2);
    // (il regarde là où il sera : jamais un à-coup)
    const [a, b] = [Math.max(0, s - 14), Math.min(this.length, s + 14)];
    const dx = this.spot(b, 0) - this.spot(a, 0);
    const dy = this.spot(b, 1) - this.spot(a, 1);
    const flat = Math.hypot(dx, dy);
    if (flat > 2) {
      out.turn = Math.atan2(-dx, -dy);
    }
    out.pitch = Math.atan2(
      this.spot(b, 2) - this.spot(a, 2),
      Math.max(8, flat)
    );
  }
}

type Phase = "idle" | "boarding" | "riding" | "leaving";

export class LoopRide implements Ride {
  readonly id: RideId;
  readonly path: LoopPath;
  readonly pose = loopPose();
  private readonly prev = loopPose();
  readonly tilt = { pitch: 0, roll: 0 };
  readonly hidden = false;
  readonly shore: Ride["shore"];
  phase: Phase = "idle";
  sailing = false;
  /** Vers où l'on regarde (rad autour du véhicule) */
  look = 0;
  pace = 0;
  s = 0;
  /** Il rentre à vide au quai (s) : on l'attend */
  private empty = false;
  private t = 0;
  private time = 0;
  private pressed = true;
  private readonly from = { x: 0, y: 0, h: 0, rotation: 0 };

  constructor(readonly plan: LoopPlan) {
    this.id = plan.id;
    this.path = new LoopPath(plan.points);
    const { x, y, h, rotation } = plan.board;
    this.shore = { x, y, h, rotation };
    this.path.at(0, this.pose);
    this.path.at(0, this.prev);
  }

  get aboard(): boolean {
    return this.phase !== "idle";
  }

  get high(): boolean {
    return (
      this.plan.sail !== null &&
      this.phase === "riding" &&
      this.pose.z > this.plan.board.h + 170
    );
  }

  /** On peut descendre maintenant */
  get open(): boolean {
    const { sail, board } = this.plan;
    return (
      this.phase === "riding" &&
      this.t > 1 &&
      sail !== null &&
      this.pose.z > board.h + sail
    );
  }

  near(x: number, y: number, h: number): boolean {
    const { board } = this.plan;
    return (
      !this.aboard &&
      !this.empty &&
      Math.abs(h - board.h) < 14 &&
      Math.hypot(x - board.x, y - board.y) < board.reach
    );
  }

  board(racer: Racer) {
    this.enter("boarding");
    this.s = this.look = this.pace = 0;
    this.sailing = false;
    this.pressed = true;
    this.keep(racer);
  }

  leave() {
    // (abandonné en route : il réapparaît à son quai dès qu'on ne le voit plus)
    if (this.phase === "riding") {
      this.empty = true;
    } else {
      this.s = 0;
    }
    this.phase = "idle";
    this.tilt.pitch = this.tilt.roll = 0;
  }

  private enter(phase: Phase) {
    this.phase = phase;
    this.t = 0;
  }

  private keep(racer: Racer) {
    this.from.x = racer.x;
    this.from.y = racer.y;
    this.from.h = racer.h;
    this.from.rotation = racer.rotation;
  }

  /** Le véhicule, à chaque pas (s), avec ou sans le kart */
  roll(dt: number) {
    this.time += dt;
    Object.assign(this.prev, this.pose);
    const { path, plan, pose } = this;
    if (this.phase === "riding" || this.empty) {
      const left = path.length - this.s;
      const want =
        plan.pace *
        Math.max(0.08, ease((this.s + 12) / plan.ease)) *
        Math.max(0.08, ease((left + 4) / plan.ease));
      const hurry = this.empty ? 4 : 1;
      this.pace += (want * hurry - this.pace) * Math.min(1, dt * 1.6);
      this.s = Math.min(path.length, this.s + this.pace * dt);
      if (this.empty && this.s >= path.length) {
        this.empty = false;
        this.s = this.pace = 0;
      }
    } else {
      this.pace = 0;
    }
    const was = pose.turn;
    path.at(this.s, pose);
    const rate = wrap(pose.turn - was) / dt;
    const bank = Math.max(-0.35, Math.min(0.35, -rate * plan.bank));
    const rock = plan.sway * Math.sin(this.time * 1.1);
    pose.roll += (bank + rock - pose.roll) * Math.min(1, dt * 2);
    if (plan.sail !== null) {
      // (une nacelle reste droite)
      pose.pitch = plan.sway * 0.7 * Math.sin(this.time * 0.83);
    }
  }

  tick(racer: Racer, steer: number, jump: boolean, dt: number): RideEvent {
    this.t += dt;
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevH = racer.h;
    racer.prevRotation = racer.rotation;
    racer.speed = 0;
    const { plan } = this;
    if (this.phase === "boarding") {
      this.hop(racer, ease(this.t / WALK), true);
      if (this.t >= WALK) {
        this.enter("riding");
      }
      return null;
    }
    if (this.phase === "leaving") {
      this.hop(racer, ease(this.t / WALK), false);
      if (this.t >= WALK) {
        this.leave();
        return "done";
      }
      return null;
    }
    this.look += (steer * 2.6 - this.look) * Math.min(1, dt * 2.2);
    this.hold(racer);
    if (this.s >= this.path.length - 0.5) {
      this.enter("leaving");
      this.keep(racer);
      this.look = 0;
      return null;
    }
    if (jump && !this.pressed && this.open) {
      this.leave();
      this.sailing = plan.sail !== null;
      return "jump";
    }
    this.pressed = jump;
    return null;
  }

  private readonly seat = { x: 0, y: 0, h: 0, rotation: 0 };
  private sit() {
    const { pose, seat, plan } = this;
    const { ahead, up } = plan.seat;
    const [sin, cos] = [Math.sin(pose.turn), Math.cos(pose.turn)];
    const side = up * Math.sin(pose.roll);
    seat.x = pose.x - sin * ahead + cos * side;
    seat.y = pose.y - cos * ahead - sin * side;
    seat.h = pose.z + up * Math.cos(pose.roll) + ahead * Math.sin(pose.pitch);
    seat.rotation = 180 + pose.turn * DEG;
    return seat;
  }

  private hold(racer: Racer) {
    const seat = this.sit();
    racer.x = seat.x;
    racer.y = seat.y;
    racer.h = seat.h;
    this.tilt.pitch = this.pose.pitch;
    this.tilt.roll = this.pose.roll;
    this.face(racer, seat.rotation);
  }

  /** Un petit bond, du quai au véhicule ou l'inverse */
  private hop(racer: Racer, t: number, on: boolean) {
    const seat = this.sit();
    const { board } = this.plan;
    const { from } = this;
    const to = on ? seat : board;
    racer.x = from.x + (to.x - from.x) * t;
    racer.y = from.y + (to.y - from.y) * t;
    racer.h = from.h + (to.h - from.h) * t + 22 * 4 * t * (1 - t);
    const gap = ((((to.rotation - from.rotation) % 360) + 540) % 360) - 180;
    this.face(racer, from.rotation + gap * t);
    this.tilt.pitch = this.tilt.roll = 0;
  }

  private face(racer: Racer, degrees: number) {
    const rotation = ((degrees % 360) + 360) % 360;
    const gap = rotation - racer.prevRotation;
    if (Math.abs(gap) > 180) {
      racer.prevRotation += gap > 0 ? 360 : -360;
    }
    racer.rotation = racer.heading = rotation;
    racer.angle = (rotation * Math.PI) / 180;
  }

  hud(): RideHud {
    return {
      ride: this.id,
      open: this.open,
      share: Math.round((this.s / this.path.length) * 100) / 100,
    };
  }

  /** Le véhicule entre deux pas */
  drawn(alpha: number, out: LoopPose): LoopPose {
    const { prev, pose } = this;
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    // (rentré d'un coup au quai : pas de glissade)
    const near = Math.hypot(pose.x - prev.x, pose.y - prev.y) < 60;
    out.x = near ? mix(prev.x, pose.x) : pose.x;
    out.y = near ? mix(prev.y, pose.y) : pose.y;
    out.z = near ? mix(prev.z, pose.z) : pose.z;
    out.turn = prev.turn + wrap(pose.turn - prev.turn) * alpha;
    out.pitch = mix(prev.pitch, pose.pitch);
    out.roll = mix(prev.roll, pose.roll);
    return out;
  }
}
