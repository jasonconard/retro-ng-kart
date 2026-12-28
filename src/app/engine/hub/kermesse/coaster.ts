import type { Racer } from "../../models/racer";
import {
  LEAN,
  RAIL_LENGTH,
  RAIL_RINGS,
  RING_REACH,
  type RailPose,
  STATION,
  besideRail,
  onRail,
  railPose,
} from "./coaster-track";
import { FLOOR } from "./kermesse-layout";

/**
 * Le Grand Tour : le kart monte à la gare, fait le tour de la cuvette sur la voie, revient
 * à la gare. Rien à rater : on se penche pour les anneaux, c'est tout. Il est porté, pas
 * conduit (HubService saute sa physique tant que `on`).
 */

/** Sur le quai, à moins de (px) du départ */
const BOARD_REACH = 44;
/** Le temps de monter sur la voie, d'en redescendre (s) */
const STEP_ON = 0.9;
/** Un kart roule à cette hauteur au-dessus de l'axe de la voie (px) */
export const RAIL_TOP = 1.2;
/** Il se penche, il se redresse (1/s) */
const LEANING = 6.5;
/** Ce que le corps se couche de plus, penché à fond (rad) */
const LEAN_ROLL = 0.3;

/** Où l'on descend : au bout du quai, dégagé, tourné vers l'allée */
export const EXIT = (() => {
  const at = besideRail(STATION, -30, 0);
  return { x: at.x, y: at.y, rotation: 0 };
})();
/** Où l'on monte : le quai, à gauche de la voie */
export const PLATFORM = (() => {
  const at = besideRail(STATION, -21, 0);
  return { x: at.x, y: at.y };
})();

export interface CoasterHud {
  rings: number;
  total: number;
  /** Le tour fait (0..1) */
  share: number;
}

export interface CoasterStep {
  /** Un anneau pris à ce pas (son rang), -1 : aucun */
  ring: number;
  /** Le tour vient de finir : combien d'anneaux ; -1 : pas encore */
  done: number;
}

type Phase = "idle" | "boarding" | "riding" | "leaving";

const DEG = 180 / Math.PI;
const turnTo = (from: number, to: number, t: number) =>
  from + (((to - from + 540) % 360) - 180) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

export class Coaster {
  phase: Phase = "idle";
  /** Où il en est sur la voie (px) */
  s = 0;
  /** Penché : -1 à gauche, 1 à droite */
  lean = 0;
  readonly taken = new Set<number>();
  readonly pose: RailPose = railPose();
  /** L'inclinaison du kart (rad), pour le dessin */
  readonly tilt = { pitch: 0, roll: 0 };
  private t = 0;
  private readonly from = { x: 0, y: 0, h: 0, rotation: 0 };
  private readonly step: CoasterStep = { ring: -1, done: -1 };

  get on(): boolean {
    return this.phase !== "idle";
  }

  /** Le kart est sur le quai : on peut monter */
  near(x: number, y: number, h: number): boolean {
    return (
      !this.on &&
      h < FLOOR + 14 &&
      Math.hypot(x - PLATFORM.x, y - PLATFORM.y) < BOARD_REACH
    );
  }

  board(racer: Racer) {
    this.phase = "boarding";
    this.s = 0;
    this.t = 0;
    this.lean = 0;
    this.taken.clear();
    this.keep(racer);
  }

  /** Emmené ailleurs (la carte, une course) : la voie l'oublie */
  leave() {
    this.phase = "idle";
    this.tilt.pitch = this.tilt.roll = 0;
  }

  /** Un pas (s), `steer` : -1 à gauche, 1 à droite. Il place le kart */
  tick(racer: Racer, steer: number, dt: number): CoasterStep {
    const { step } = this;
    step.ring = step.done = -1;
    if (!this.on) {
      return step;
    }
    this.t += dt;
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevRotation = racer.rotation;
    racer.prevH = racer.h;
    if (this.phase === "leaving") {
      const t = Math.min(1, this.t / STEP_ON);
      this.glide(racer, EXIT.x, EXIT.y, FLOOR, EXIT.rotation, t);
      if (t >= 1) {
        this.leave();
      }
      return step;
    }
    const lean = Math.max(-1, Math.min(1, steer));
    this.lean += (lean - this.lean) * Math.min(1, dt * LEANING);
    if (this.phase === "boarding") {
      onRail(0, this.pose);
      const { x, y, h } = besideRail(this.pose, 0, RAIL_TOP);
      const t = Math.min(1, this.t / STEP_ON);
      this.glide(racer, x, y, h, this.pose.way * DEG, t);
      if (t >= 1) {
        this.phase = "riding";
      }
      return step;
    }
    const before = this.s;
    this.s = Math.min(RAIL_LENGTH, before + this.pose.speed * dt);
    onRail(this.s, this.pose);
    const off = this.lean * LEAN;
    const { x, y, h } = besideRail(this.pose, off, RAIL_TOP);
    racer.x = x;
    racer.y = y;
    racer.h = h;
    this.face(racer, this.pose.way * DEG);
    racer.speed = this.pose.speed / 60;
    this.tilt.pitch = this.pose.slope;
    this.tilt.roll = this.pose.bank + this.lean * LEAN_ROLL;
    for (const [k, ring] of RAIL_RINGS.entries()) {
      if (
        ring.s > before &&
        ring.s <= this.s &&
        Math.abs(ring.side * LEAN - off) < RING_REACH
      ) {
        this.taken.add(k);
        step.ring = k;
      }
    }
    if (this.s >= RAIL_LENGTH - 1) {
      step.done = this.taken.size;
      this.phase = "leaving";
      this.t = 0;
      this.tilt.pitch = this.tilt.roll = 0;
      this.keep(racer);
    }
    return step;
  }

  hud(): CoasterHud {
    return {
      rings: this.taken.size,
      total: RAIL_RINGS.length,
      share: Math.round((this.s / RAIL_LENGTH) * 100) / 100,
    };
  }

  private keep(racer: Racer) {
    const { from } = this;
    from.x = racer.x;
    from.y = racer.y;
    from.h = Number.isNaN(racer.h) ? FLOOR : racer.h;
    from.rotation = racer.rotation;
  }

  /** Porté d'où il était jusque-là, par un petit bond */
  private glide(
    racer: Racer,
    x: number,
    y: number,
    h: number,
    rotation: number,
    t: number
  ) {
    const { from } = this;
    const k = ease(t);
    racer.x = from.x + (x - from.x) * k;
    racer.y = from.y + (y - from.y) * k;
    racer.h = from.h + (h - from.h) * k + 9 * Math.sin(Math.PI * t);
    this.face(racer, turnTo(from.rotation, rotation, k));
    racer.speed = 0;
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
