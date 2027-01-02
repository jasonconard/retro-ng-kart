import { cornerSpeed, driftGain, turnRate } from "../../../ai/speed-plan";
import type { Driver } from "../../../models/driver";
import {
  DRIFT_BLUE_TIME,
  DRIFT_MIN_SPEED,
  DRIFT_RED_TIME,
  DriftFire,
  JUMP_DURATION,
  MoveAction,
  TRICK_BOOST,
  TRICK_MIN_AIR_TICKS,
  type Racer,
  RacerStatus,
  RotateDirection,
} from "../../../models/racer";
import { type Difficulty, ROAM_CLASS } from "../../../models/rules";
import { gridRacer } from "../../../race/starting-grid";
import { BRAKE, type DriverService } from "../../../services/driver.service";
import type { RacerService } from "../../../services/racer.service";
import type { TunnelTerrain } from "../../hub-tunnels";

/**
 * Un pilote propre pour mesurer les défis : la VRAIE conduite (RacerService : moteur,
 * freins, volant, pentes, murs), le vrai sol (TunnelTerrain), aux branchements de
 * HubService.tick, dans la cylindrée de l'île (ROAM_CLASS). Il suit une ligne, regarde
 * devant lui, freine avant les virages ; ni dérapage ni turbo, sauf `drift` : le bouton
 * de saut est à qui le conduit. Ses temps donnent les médailles (challenge-times.ts).
 */

export type Line = readonly (readonly [number, number])[];

/** Le pas de la ligne suivie (px), la corde sur laquelle se lit un virage */
const STEP = 8;
const CHORD = 5;
/** La part des freins sur laquelle il compte, sa prudence dans les virages */
const BRAKES = 0.6;
const CARE = 0.92;
/** Au-dessous il ne descend pas (px par pas) */
const SLOWEST = 0.6;

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
export const wayTo = (
  from: { x: number; y: number },
  to: { x: number; y: number }
) => (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI;

/** La ligne en points réguliers, ses angles arrondis (comme on les prend au volant) */
export function smoothLine(line: Line, rounds = 6): [number, number][] {
  const fine: [number, number][] = [[line[0][0], line[0][1]]];
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / STEP));
    for (let k = 1; k <= n; k++) {
      fine.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
  }
  let out = fine;
  for (let r = 0; r < rounds; r++) {
    out = out.map((p, i) => {
      const a = out[Math.max(0, i - 2)];
      const b = out[Math.min(out.length - 1, i + 2)];
      return i === 0 || i === out.length - 1
        ? p
        : [(a[0] + p[0] + b[0]) / 3, (a[1] + p[1] + b[1]) / 3];
    });
  }
  return out;
}

/** Ce que la ligne permet à chaque point (px par pas), les freins comptés */
export function linePlan(line: [number, number][], racer: Racer): Float32Array {
  const n = line.length;
  const rate = turnRate(racer);
  const plan = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - CHORD)];
    const b = line[i];
    const c = line[Math.min(n - 1, i + CHORD)];
    const turn = Math.abs(
      wrap(
        wayTo({ x: b[0], y: b[1] }, { x: c[0], y: c[1] }) -
          wayTo({ x: a[0], y: a[1] }, { x: b[0], y: b[1] })
      )
    );
    const run = Math.max(
      1,
      (Math.hypot(b[0] - a[0], b[1] - a[1]) +
        Math.hypot(c[0] - b[0], c[1] - b[1])) /
        2
    );
    const bend = i < CHORD || i >= n - CHORD ? 0 : (turn * Math.PI) / 180 / run;
    plan[i] = Math.max(SLOWEST, cornerSpeed(bend, rate) * CARE);
  }
  const brake = (BRAKE / racer.difficulty) * BRAKES;
  for (let i = n - 2; i >= 0; i--) {
    const d = Math.hypot(
      line[i + 1][0] - line[i][0],
      line[i + 1][1] - line[i][1]
    );
    plan[i] = Math.min(plan[i], Math.sqrt(plan[i + 1] ** 2 + 2 * brake * d));
  }
  return plan;
}

export interface Pedals {
  gas?: boolean;
  brake?: boolean;
  /** Les deux pédales : serré */
  both?: boolean;
  /** 1 : à gauche (le cap grandit), -1 : à droite */
  steer?: number;
  jump?: boolean;
}

export class CleanPilot {
  racer!: Racer;
  ticks = 0;
  /** Pris au pied d'un tremplin : sa plateforme, le pas d'avant */
  private at = 0;
  /** Il fait sa figure au bord de chaque tremplin : son élan, à la réception */
  tricks = false;
  private bonusUntil = -1;
  private driftFrom = 0;
  private hopEnd = 0;
  private hopReady = 0;

  constructor(
    readonly service: RacerService,
    readonly drivers: DriverService,
    public terrain: TunnelTerrain,
    readonly driver: Driver,
    readonly difficulty: Difficulty = ROAM_CLASS
  ) {
    // (les turbos à l'heure des pas, pas à celle de la machine)
    service.setBonus = (racer, amount, duration) => {
      racer.bonus = amount;
      this.bonusUntil = this.ticks + (duration * 60) / 1000;
    };
    service.getDriftingFire = (racer) => {
      const time =
        racer.status === RacerStatus.drifting
          ? ((this.ticks - this.driftFrom) * 1000) / 60
          : 0;
      return time > DRIFT_RED_TIME
        ? DriftFire.red
        : time > DRIFT_BLUE_TIME
          ? DriftFire.blue
          : DriftFire.none;
    };
  }

  get seconds(): number {
    return this.ticks / 60;
  }

  put(x: number, y: number, rotation: number, h?: number) {
    this.racer = gridRacer(
      [],
      this.difficulty,
      this.driver,
      { x, y },
      rotation,
      {}
    );
    const { racer, terrain } = this;
    racer.x = racer.prevX = x;
    racer.y = racer.prevY = y;
    racer.heading = racer.rotation = rotation;
    terrain.inside = -1;
    terrain.platform = -1;
    terrain.attend(h ?? Number.NaN);
    terrain.attend(h ?? terrain.heightAt(x, y));
    this.service.resetHeight(racer);
    this.ticks = 0;
    this.at = 0;
    this.bonusUntil = -1;
    this.driftFrom = 0;
    this.hopReady = 0;
  }

  /** Le petit saut (RacerService.jump), son dérapage à l'atterrissage, en pas */
  private hop() {
    const { racer } = this;
    if (
      this.ticks >= this.hopReady &&
      racer.status !== RacerStatus.drifting &&
      racer.status !== RacerStatus.jumping
    ) {
      racer.status = RacerStatus.jumping;
      this.hopEnd = this.ticks + (JUMP_DURATION * 60) / 1000;
      this.hopReady = this.ticks + 33;
    }
  }

  private land() {
    const { racer } = this;
    if (racer.status !== RacerStatus.jumping || this.ticks < this.hopEnd) {
      return;
    }
    if (
      racer.speed > DRIFT_MIN_SPEED &&
      racer.rotateDirection !== RotateDirection.front
    ) {
      racer.driftDirection = racer.rotateDirection;
      racer.status = RacerStatus.drifting;
      racer.driftingTime = 1;
    } else {
      racer.status = RacerStatus.normal;
    }
  }

  /** Un pas, comme HubService.applyActions, updateHeight et onPlatform */
  step(o: Pedals) {
    const { racer, service, terrain } = this;
    this.ticks++;
    if (racer.bonus > 1 && this.ticks > this.bonusUntil) {
      racer.bonus = 1;
    }
    if (racer.status !== RacerStatus.drifting) {
      this.driftFrom = this.ticks;
    }
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    terrain.attend(racer.h);
    racer.braking = !!o.both;
    const pedal = o.both
      ? MoveAction.brake_turn
      : o.brake
        ? MoveAction.go_backward
        : o.gas
          ? MoveAction.go_forward
          : MoveAction.no_move;
    service.move(racer, pedal);
    const steer = Math.max(-1, Math.min(1, o.steer ?? 0));
    if (steer === 0) {
      service.rotate(racer, RotateDirection.front);
    } else {
      service.rotate(
        racer,
        steer > 0 ? RotateDirection.left : RotateDirection.right,
        Math.abs(steer)
      );
    }
    if (o.jump && !racer.jumpHeld && !racer.airborne) {
      this.hop();
    } else if (!o.jump) {
      service.driftTurbo(racer);
    }
    racer.jumpHeld = !!o.jump;
    this.land();
    const before = terrain.platform;
    terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
    terrain.attend(racer.h);
    const event = service.updateHeight(racer);
    const left = terrain.platforms?.strip(before);
    if (event === "takeOff") {
      racer.trick = this.tricks && !!left;
    } else if (event === "landing") {
      if (racer.trick && racer.airTicks >= TRICK_MIN_AIR_TICKS) {
        service.setBonus(racer, TRICK_BOOST.boost, TRICK_BOOST.time);
      }
      racer.trick = false;
    }
    if (
      left?.launch &&
      racer.airborne &&
      racer.airTicks === 0 &&
      terrain.platforms!.leftByEnd(before, racer.x, racer.y)
    ) {
      racer.vz = left.launch;
    }
  }

  /**
   * Le volant et les pédales pour suivre `line` d'ici ; `top` : l'allure à ne pas
   * dépasser (px par pas)
   */
  follow(line: [number, number][], plan: Float32Array, top = Infinity): Pedals {
    const { racer } = this;
    let near = Infinity;
    for (
      let i = Math.max(0, this.at - 6);
      i < Math.min(line.length, this.at + 40);
      i++
    ) {
      const d = Math.hypot(line[i][0] - racer.x, line[i][1] - racer.y);
      if (d < near) {
        near = d;
        this.at = i;
      }
    }
    const speed = Math.abs(racer.speed);
    const ahead = Math.round((14 + speed * 13) / STEP);
    const aim = line[Math.min(line.length - 1, this.at + ahead)];
    const off = wrap(wayTo(racer, { x: aim[0], y: aim[1] }) - racer.heading);
    const allowed = Math.min(top, plan[Math.min(line.length - 1, this.at + 1)]);
    const steer = Math.abs(off) < 1 ? 0 : Math.max(-1, Math.min(1, off / 6));
    return {
      steer,
      brake: speed > allowed * 1.12,
      both: Math.abs(off) > 28 && speed > 0.8,
      gas: speed <= allowed,
    };
  }

  /** De combien il doit tourner pour aller vers un point (degrés, > 0 : à gauche) */
  offTo(x: number, y: number): number {
    return wrap(wayTo(this.racer, { x, y }) - this.racer.heading);
  }

  steerTo(x: number, y: number): number {
    const off = this.offTo(x, y);
    return Math.abs(off) < 0.5 ? 0 : Math.max(-1, Math.min(1, off / 5));
  }

  /** De combien il doit tourner pour suivre la ligne (le point visé par `follow`) */
  offLine(line: [number, number][]): number {
    const ahead = Math.round((14 + Math.abs(this.racer.speed) * 13) / STEP);
    const aim = line[Math.min(line.length - 1, this.at + ahead)];
    return this.offTo(aim[0], aim[1]);
  }

  /** Repart au début d'une ligne (l'endroit où il en est) */
  restart() {
    this.at = 0;
  }

  /** Où il en est de sa ligne (son point) */
  get lineIndex(): number {
    return this.at;
  }

  get drifting(): boolean {
    return this.racer.status === RacerStatus.drifting;
  }

  /** Le rayon de son virage à cette vitesse (px), en dérapage ou non */
  turnRadius(speed: number, drift = false): number {
    const rate =
      turnRate(this.racer) *
      (0.5 - speed / 12) *
      (drift ? driftGain(this.racer) : 1);
    return speed / ((rate * Math.PI) / 180);
  }
}
