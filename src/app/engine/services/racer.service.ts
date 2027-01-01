import { startZone, type StartZone } from "../race/start-gauge";
import { shrunkPedals } from "../hub/progression/shrink";
import {
  CREST_BREAK,
  CREST_LAUNCH,
  CREST_RISE,
  FLOAT_GRIP,
  FLOAT_GROUND,
  FLOAT_SUNK,
  floatsOn,
} from "../hub/progression/amphibious";
import { Injectable, inject } from "@angular/core";
import { CircuitService } from "./circuit.service";
import { TerrainProvider } from "../terrain/terrain-provider";
import { Checkpoint, jumpsOver, onLevel } from "../models/checkpoint";
import { RacingLine } from "../ai/racing-line";
import {
  COUNTER_DRIFT_BASE_RATIO,
  COUNTER_DRIFT_TRACTION_RATIO,
  DRIFT_BASE_RATIO,
  DRIFT_BLUE_TIME,
  DRIFT_MIN_SPEED,
  DRIFT_RED_TIME,
  FIRE_HOP_EXTEND,
  FIRE_HOP_MAX,
  DRIFT_TRACTION_RATIO,
  DriftFire,
  MoveAction,
  Design,
  Racer,
  RACER_PICS,
  RacerStatus,
  RotateDirection,
  ROTATION_BASE_RATIO,
  ROTATION_HAND_BASE_RATIO,
  ROTATION_HANDLING_RATIO,
  ROTATION_SPEED_RATIO,
  DRIFT_TURBOS,
  JUMP_DURATION,
  JUMP_DOWN_START,
  JUMP_HEIGHT,
  JUMP_UP_TIME,
  FALL_DROP_HEIGHT,
  FALL_DROP_TIME,
  FALL_SINK_DEPTH,
  FALL_SINK_TIME,
  TURNTABLE_VIEWS,
  GRAVITY,
  MAX_RISE,
  TAKE_OFF_GAP,
  type DriveActions,
} from "../models/racer";
import { normalizeAngle } from "../ai/ai-driver";
import { driftCharge } from "../race/talents";
import { Point } from "../models/point";
import { Hitbox, hitboxOfImage } from "../world/hitbox";
import {
  DoubleSide,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  TextureLoader,
  Vector2,
} from "three";
import { Observable, Observer } from "rxjs";
import { map } from "rxjs/operators";
import { DriverService } from "./driver.service";
import { Item, ItemType } from "../models/item";
import { RacerItem } from "../models/racerItem";
import { ControlsService } from "./controls.service";
import { AudioService } from "./audio.service";
import { SoundKey } from "../models/sound";
import { flipPose } from "../models/flip";
import { surfaceNormal } from "../world/bounce";

/** Ground under this value is a wall */
const WALL = 0.05;
/** A kart's sprite is drawn this many times its width stat wide (a sheet cell) */
const KART_PLANE_RATIO = 1.5;
/** Slower than this against a wall: not a hit (pushing against it) */
const WALL_HIT_SPEED = 0.6;
/** Share of the speed kept (backwards) when hitting a wall */
const WALL_BOUNCE = 0.45;
/**
 * A wall met at a slant (under WALL_HEAD_ON degrees off along it): the kart slides
 * along it instead of bouncing back, only its way into the wall taken off
 * (v' = v − (v·n)n). Each tick against it, its engine's level loses
 * WALL_SCRAPE_DRAG × sin²(angle) (10°: 1.5%, 30°: 12.5%, 55°: 34%), its nose
 * turning along it meanwhile (a 10° graze: ~4% in all). Steeper than WALL_HEAD_ON:
 * the bounce, as before.
 */
export const WALL_HEAD_ON = 60;
export const WALL_SCRAPE_DRAG = 0.5;
/**
 * Sliding along a wall met under WALL_ALIGN_ANGLE degrees, the kart's nose turns
 * toward the wall's way (WALL_ALIGN of the gap a tick, WALL_ALIGN_MAX degrees at
 * most): it follows a curved wall instead of grinding into it
 */
export const WALL_ALIGN_ANGLE = 40;
export const WALL_ALIGN = 0.5;
export const WALL_ALIGN_MAX = 6;
/**
 * Sliding along a wall: moved off it this much (map px) when the slide alone won't
 * do (a curve)
 */
const WALL_PUSH = 0.6;
/** The wall's normal read on these rings (map px) round the impact, these samples each */
const WALL_NORMAL_RINGS = [2, 4];
const WALL_NORMAL_SAMPLES = 16;
/** The normal read as going away from the wall by up to this (a sine): along it */
const WALL_NORMAL_SLACK = 0.25;
/**
 * A tick's way checked every this many map px (no going through a thin wall at a
 * turbo's speed)
 */
const PATH_STEP = 1;
/** Both pedals: the kart turns this much tighter */
const BRAKE_TURN_RATIO = 1.45;
/** On a slippery ground, the traction stat (1..6) makes the karts grip more */
const GRIP_BASE = 0.7;
const GRIP_PER_TRACTION = 0.1;
/** Slopes: the height difference is read this far ahead (map pixels) */
const SLOPE_PROBE = 4;
/** Downhill: speed change per unit of slope (height / distance), faster down */
const SLOPE_EFFECT = 0.8;
const SLOPE_MAX_FACTOR = 1.4;
/**
 * Uphill, the kart's top speed drops with the slope (CLIMB_DRAG: its progress over
 * the map its cosine, times 1 - CLIMB_DRAG × its sine: 84% at 15°, 65% at 30°, 46%
 * at 45°, 28% at 60°)
 */
const CLIMB_DRAG = 0.5;
/**
 * Steeper than SLOPE_FREE (height / distance: ~20°), the slope pulls the kart back
 * as its weight would: its speed level loses SLOPE_PULL per tick per unit of slope
 * past it. The engine's push is 1.6 to 4.9 a tick from a stop (its acceleration
 * stat), a third of it at top speed: 45° is climbed at a crawl, past ~50° only on
 * a run-up's momentum (or by the quickest karts, barely), and a kart standing there
 * rolls back down
 */
export const SLOPE_PULL = 3.95;
export const SLOPE_FREE = 0.37;
/**
 * Across a slope steeper than SLOPE_FREE, the kart slides down it sideways (map px a
 * tick per unit of slope past it, its share across the kart's way): no climbing a
 * steep slope by taking it at a slant
 */
export const SLOPE_SLIDE = 0.8;
/** The slope's gradient read over this many map px either side */
const GRADIENT_SPAN = 2;
/**
 * A face steeper than this (degrees) is a wall: the kart hits it, whatever the
 * terrain; under it, the slope is only hard to climb (SLOPE_PULL)
 */
export const WALL_SLOPE = 70;
const WALL_GRADE = Math.tan((WALL_SLOPE * Math.PI) / 180);
/**
 * In the water (the island's depth shares, TerrainProvider.waterDepth): the kart
 * sinks toward its depth SINK_RATE a tick (a share), up again RISE_RATE; going fast
 * it sinks slower (planing), down to 1 / (1 + SINK_SPEED_EASE) at its top speed; over
 * DROWN_SHARE the water closes over it (the deep water's 2: it sinks there, only
 * slower the faster it goes)
 */
export const DROWN_SHARE = 1.6;
const SINK_RATE = 0.02;
const RISE_RATE = 0.06;
const SINK_SPEED_EASE = 3;
const SINK_TOP_LEVEL = 200;
/**
 * Sunk deeper than this (a depth share: past the shallows' deepest level, its wheels
 * off the bed, over a third of it under the water), the kart can no longer hop: no
 * hopping on forever in the deep water (nor out of it)
 */
export const JUMP_SUNK_MAX = 1;
/** A prop's top the kart stands on: up to this much over it (map px, its bumps) */
const SOLID_STEP = 1;
/** A kart up or down a sidewalk's kerb: this much a tick (px) */
export const CURB_STEP = 0.3;
/** In the air: a steep face higher than the kart (plus this) stops it too */
const CLIFF_AIR = 0.5;
/**
 * A face's slope read at least this far ahead (map px): over CLIFF_SPAN px at a
 * time (the relief's own unevenness under it), every CLIFF_STEP px
 */
const CLIFF_PROBE = 3;
const CLIFF_SPAN = 4;
const CLIFF_STEP = 1;
/** A face lower than this (map px) is not a wall: a kerb, a bump */
const CLIFF_MIN_RISE = 2;
/**
 * A steep face stops a kart going up it at all: its way rising at least this share
 * of the face's own slope (~80° off straight up it); closer to along it, it drives
 * along its foot
 */
const CLIFF_FACING = 0.17;

export interface FallView {
  /** Height offset of the kart (sinking: negative, dropped back: positive) */
  z: number;
  visible: boolean;
}

/** A stick pushed less than this (0..1 of the full turn) starts no drift */
const DRIFT_STEER = 0.15;

@Injectable({
  providedIn: "root",
})
export class RacerService {
  private circuitService = inject(CircuitService);
  private controlsService = inject(ControlsService);
  private audioService = inject(AudioService);
  private driverService = inject(DriverService);

  /**
   * One geometry per kart size and sprite sheet cell, shared by the karts and the frames
   * (no GPU upload per frame).
   */
  private geometries = new Map<number, Map<Vector2, PlaneGeometry>>();
  /** Karts' hitboxes by sprite sheet */
  private hitboxes = new Map<string, Hitbox>();
  /** Moving obstacles (a crusher down): the kart can't go there, set by the game */
  public obstacle: ((racer: Racer, x: number, y: number) => boolean) | null =
    null;

  /**
   * The ground the karts drive on when it isn't the current circuit's (the hub's
   * island); null: the circuit
   */
  public terrain: TerrainProvider | null = null;

  /**
   * The checkpoints the karts drive through when they are not the current circuit's
   * (a race on the hub's island, in its frame: hub/race/hub-race.ts); null: the
   * circuit's
   */
  public course: {
    checkpoints: Checkpoint[];
    racingLine?: Pick<RacingLine, "sealedCheckpoints">;
  } | null = null;

  public getGround(x: number, y: number): number {
    return this.terrain
      ? this.terrain.ground(x, y)
      : this.circuitService.getGroundValue(x, y);
  }

  /** Carried by the water there (the amphibious kart, its floats out) */
  public afloat(racer: Racer): boolean {
    return (
      racer.floats &&
      floatsOn(racer, this.terrain?.waterDepth?.(racer.x, racer.y) ?? 0)
    );
  }

  private isWater(x: number, y: number): boolean {
    return this.terrain
      ? this.terrain.isWater(x, y)
      : this.circuitService.isWater(x, y);
  }

  /** The ground the karts drive on (the city's sidewalks: `curbAt`, over it) */
  public heightAt(x: number, y: number): number {
    const ground = this.groundHeightAt(x, y);
    return this.ride ? this.ride(x, y, ground) : ground;
  }

  /**
   * What the floating karts ride out at sea (the hub's: its waves' surface, given the
   * ground's height there), null: nobody floats, the ground as it is
   */
  public ride: ((x: number, y: number, ground: number) => number) | null = null;

  private groundHeightAt(x: number, y: number): number {
    const terrain = this.terrain;
    return terrain
      ? (terrain.rideAt?.(x, y) ?? terrain.heightAt(x, y))
      : this.circuitService.heightAt(x, y);
  }

  /** The city's sidewalk under a kart (px over the carriageway's level; 0: none) */
  public curbAt(x: number, y: number): number {
    return this.terrain?.curbAt?.(x, y) ?? 0;
  }

  /**
   * The kart can't go there: a wall, or (circuits with ledges) a cliff going up. Water
   * is not blocked: the karts fall in.
   */
  public blocked(racer: Racer, x: number, y: number): boolean {
    if (
      this.getGround(x, y) <= WALL &&
      !this.isWater(x, y) &&
      !this.clears(racer, x, y)
    ) {
      return true;
    }
    if (this.obstacle?.(racer, x, y)) {
      return true;
    }
    return this.isCliff(racer, x, y);
  }

  /**
   * The kart in the air over a wall it clears (a prop lower than it: the hub's
   * terrain alone knows), or on the ground in one already (landed in a prop jumped
   * onto: it drives out of it)
   */
  private clears(racer: Racer, x: number, y: number): boolean {
    const terrain = this.terrain;
    if (!terrain?.passOver) {
      return false;
    }
    if (racer.airborne && !Number.isNaN(racer.h)) {
      return terrain.passOver(x, y, racer.h);
    }
    return (
      this.getGround(racer.x, racer.y) <= WALL &&
      terrain.passOver(racer.x, racer.y, Infinity) &&
      terrain.passOver(x, y, Infinity)
    );
  }

  /**
   * A face up from where the kart is steeper than WALL_SLOPE (any terrain): a wall.
   * Down it, or along it, the kart drives on; in the air, it hits such a face higher
   * than itself (a gentler one: it lands on it)
   */
  public isCliff(racer: Racer, x: number, y: number): boolean {
    const dx = x - racer.x;
    const dy = y - racer.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) {
      return false;
    }
    // (read a bit ahead: the relief's cells have gentle corners at a cliff's foot,
    // pushing on there would climb it little by little)
    const probe = Math.max(dist, CLIFF_PROBE);
    const next = this.heightAt(x, y);
    const ahead = this.heightAt(
      racer.x + (dx / dist) * probe,
      racer.y + (dy / dist) * probe
    );
    const top = Math.max(next, ahead);
    const here = this.heightAt(racer.x, racer.y);
    if (racer.airborne && !Number.isNaN(racer.h)) {
      if (top <= racer.h + CLIFF_AIR) {
        return false;
      }
    } else if (top - here < CLIFF_MIN_RISE) {
      return false;
    }
    // (its steepest CLIFF_SPAN on the way: a narrow cliff read over the whole probe
    // would look gentler than it is)
    const ux = dx / dist;
    const uy = dy / dist;
    const steps = Math.ceil(probe / CLIFF_STEP);
    const run = probe / steps;
    for (let k = 0; k < steps; k++) {
      const x0 = racer.x + ux * run * k;
      const y0 = racer.y + uy * run * k;
      const rise =
        this.heightAt(x0 + ux * CLIFF_SPAN, y0 + uy * CLIFF_SPAN) -
        (k === 0 ? here : this.heightAt(x0, y0));
      if (rise <= 0) {
        continue;
      }
      // (the face's own slope, not the one along the kart's way: taken at a slant,
      // a cliff is no gentler)
      const [gx, gy] = this.gradientAt(
        x0 + (ux * CLIFF_SPAN) / 2,
        y0 + (uy * CLIFF_SPAN) / 2
      );
      const steep = Math.max(Math.hypot(gx, gy), rise / CLIFF_SPAN);
      if (steep > WALL_GRADE && rise / CLIFF_SPAN > CLIFF_FACING * steep) {
        return true;
      }
    }
    return false;
  }

  public move(racer: Racer, moveAction: MoveAction) {
    // In the air: the pedals do nothing, the kart flies on with its speed
    if (racer.airborne) {
      // (but its rotors pull it on, hub/progression/flight.ts; never backwards)
      if (racer.rotors) {
        racer.ground = 1;
        racer.accelerationLevel = Math.max(
          0,
          this.driverService.getCarCurrentAccelerationLevel(moveAction, racer)
        );
      }
      this.moveComputing(racer);
      return;
    }
    racer.ground = this.getGround(racer.x, racer.y);
    // (landed in a prop jumped over: driven out of it on the ground under it)
    if (racer.ground <= WALL && this.terrain?.groundUnderProps) {
      racer.ground = this.terrain.groundUnderProps(racer.x, racer.y);
    }
    if (racer.ground > WALL && this.afloat(racer)) {
      racer.ground = Math.max(racer.ground, FLOAT_GROUND);
    }
    racer.accelerationLevel = this.slopePull(
      racer,
      this.driverService.getCarCurrentAccelerationLevel(moveAction, racer)
    );
    this.moveComputing(racer);
    this.slopeSlide(racer);
  }

  /**
   * One tick in the water (or out of it): the kart sinks toward the water's depth
   * there (slower the faster it goes), comes up as it gets shallower. True when the
   * water has closed over it (it drowns). In the air: up out of it; hopping, as deep
   * as it was (a hop doesn't take it out of the water).
   */
  public sink(racer: Racer): boolean {
    if (racer.jumpStart >= 0 && !racer.airborne) {
      return racer.sunk >= DROWN_SHARE;
    }
    const depth = racer.airborne
      ? 0
      : Math.min(
          this.terrain?.waterDepth?.(racer.x, racer.y) ?? 0,
          racer.floats ? FLOAT_SUNK : Infinity
        );
    if (depth > racer.sunk) {
      const fast = Math.min(
        1,
        Math.abs(racer.accelerationLevel) / SINK_TOP_LEVEL
      );
      racer.sunk = Math.min(
        depth,
        racer.sunk + SINK_RATE / (1 + SINK_SPEED_EASE * fast)
      );
    } else {
      racer.sunk = Math.max(depth, racer.sunk - RISE_RATE);
    }
    return racer.sunk >= DROWN_SHARE;
  }

  /** The ground's slope at (x, y): its gradient (height / distance, x and y) */
  public gradientAt(x: number, y: number): [number, number] {
    const span = GRADIENT_SPAN;
    return [
      (this.heightAt(x + span, y) - this.heightAt(x - span, y)) / (2 * span),
      (this.heightAt(x, y + span) - this.heightAt(x, y - span)) / (2 * span),
    ];
  }

  /**
   * Across a steep slope, the kart slides down it sideways (SLOPE_SLIDE): the share
   * of the slope across its way. Not in the air, nor into a wall. A hop is only
   * drawn (the kart stays on the ground): it slides all the same, no hopping up a
   * steep slope
   */
  public slopeSlide(racer: Racer) {
    if (racer.airborne || racer.studs || racer.fallStart >= 0) {
      return;
    }
    const [gx, gy] = this.gradientAt(racer.x, racer.y);
    const steep = Math.min(Math.hypot(gx, gy), WALL_GRADE);
    const past = steep - SLOPE_FREE;
    if (past <= 0) {
      return;
    }
    const angle = MathUtils.degToRad(racer.rotation);
    const wx = Math.sin(angle);
    const wy = Math.cos(angle);
    const along = gx * wx + gy * wy;
    // (across its way, down the slope)
    const sx = -(gx - along * wx);
    const sy = -(gy - along * wy);
    const k = (SLOPE_SLIDE * past) / Math.hypot(gx, gy);
    const x = racer.x + sx * k;
    const y = racer.y + sy * k;
    if (!this.blocked(racer, x, y)) {
      racer.x = x;
      racer.y = y;
    }
  }

  public moveComputing(racer: Racer) {
    const ground = racer.groundBeforeJump || racer.ground;

    racer.speed =
      this.driverService.getCarCurrentSpeed(racer) / racer.difficulty;

    // Slippery ground: the kart keeps going its former way a bit
    const grip = this.getGrip(racer);
    racer.heading =
      (racer.heading +
        normalizeAngle(racer.rotation - racer.heading) * grip +
        360) %
      360;
    racer.angle = MathUtils.degToRad(racer.heading);
    racer.speed *= this.getSlopeFactor(racer);

    const dx = Math.sin(racer.angle) * racer.speed;
    const dy = Math.cos(racer.angle) * racer.speed;
    const nextX = racer.x + dx;
    const nextY = racer.y + dy;

    // (the karts can drive into the water: they fall in)
    const impact = this.pathBlocked(racer, nextX, nextY);
    if (impact && this.scrape(racer, dx, dy, impact)) {
      this.manageItems(racer);
      return;
    }
    if (impact) {
      // A hit (not a kart already stopped against the wall)
      if (
        !racer.againstWall &&
        Math.abs(racer.speed) > WALL_HIT_SPEED * shrunkPedals(racer.size ?? 1)
      ) {
        racer.wallHits++;
      }
      racer.againstWall = true;
      // Bounces back, slower
      racer.accelerationLevel = -racer.accelerationLevel * ground * WALL_BOUNCE;
    } else {
      this.manageCheckpoints(racer, nextX, nextY);
      this.manageItems(racer);

      racer.x = nextX;
      racer.y = nextY;
      racer.againstWall = false;
    }
  }

  /**
   * The first blocked point on the kart's way to (x, y) (checked every PATH_STEP
   * px: a turbo's long step doesn't jump a thin wall), or null
   */
  private pathBlocked(
    racer: Racer,
    x: number,
    y: number
  ): { x: number; y: number } | null {
    const dx = x - racer.x;
    const dy = y - racer.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / PATH_STEP));
    for (let k = 1; k <= steps; k++) {
      const px = racer.x + (dx * k) / steps;
      const py = racer.y + (dy * k) / steps;
      if (this.blocked(racer, px, py)) {
        return { x: px, y: py };
      }
    }
    return null;
  }

  /**
   * The kart's way (dx, dy) blocked at `impact`: met at a slant (under
   * WALL_HEAD_ON), it slides along the wall (its way into it taken off, a toll on
   * its speed growing with the angle) and its nose turns along it. False: met head
   * on, in a corner, or no wall's side to tell — the bounce, as before.
   */
  private scrape(
    racer: Racer,
    dx: number,
    dy: number,
    impact: { x: number; y: number }
  ): boolean {
    const step = Math.hypot(dx, dy);
    if (step === 0) {
      return false;
    }
    // (minuscule : le mur sondé et longé à sa taille)
    const small = shrunkPedals(racer.size ?? 1);
    const n = surfaceNormal(
      impact.x,
      impact.y,
      (x, y) => this.blocked(racer, x, y),
      small < 1
        ? WALL_NORMAL_RINGS.map((ring) => ring * small)
        : WALL_NORMAL_RINGS,
      WALL_NORMAL_SAMPLES
    );
    if (!n) {
      return false;
    }
    // (the sine of the angle it meets the wall at: 0 along it, 1 head on; read as
    // going along it when the normal, a rough read, says it's going away a bit;
    // well away: no wall's side to trust)
    const meet = -(dx * n.x + dy * n.y) / step;
    if (
      meet < -WALL_NORMAL_SLACK ||
      meet > Math.sin(MathUtils.degToRad(WALL_HEAD_ON))
    ) {
      return false;
    }
    const into = Math.max(0, meet);
    // v − (v·n)n: its way along the wall
    const tx = dx + into * step * n.x;
    const ty = dy + into * step * n.y;
    let moved = false;
    for (const share of [1, 0.5]) {
      for (const push of [0, WALL_PUSH, 2 * WALL_PUSH]) {
        const x = racer.x + tx * share + n.x * push * small;
        const y = racer.y + ty * share + n.y * push * small;
        if (!this.pathBlocked(racer, x, y)) {
          this.manageCheckpoints(racer, x, y);
          racer.x = x;
          racer.y = y;
          moved = true;
          break;
        }
      }
      if (moved) {
        break;
      }
    }
    if (!moved) {
      return false;
    }
    // The toll, growing with the angle
    racer.accelerationLevel *= 1 - WALL_SCRAPE_DRAG * into * into;
    racer.againstWall = false;
    racer.scrapes++;
    this.alignAlong(racer, n);
    return true;
  }

  /** Its nose turned a bit toward the wall's way nearest to it (a slant only) */
  private alignAlong(racer: Racer, n: { x: number; y: number }) {
    const angle = MathUtils.degToRad(racer.rotation);
    const fx = Math.sin(angle);
    const fy = Math.cos(angle);
    const facing = fx * n.x + fy * n.y;
    if (Math.abs(facing) > Math.sin(MathUtils.degToRad(WALL_ALIGN_ANGLE))) {
      return;
    }
    const along =
      (Math.atan2(fx - facing * n.x, fy - facing * n.y) * 180) / Math.PI;
    const gap = normalizeAngle(along - racer.rotation);
    // (the last degree at once: along it, it no longer rubs)
    const turn =
      Math.abs(gap) < 1
        ? gap
        : Math.max(-WALL_ALIGN_MAX, Math.min(WALL_ALIGN_MAX, gap * WALL_ALIGN));
    racer.rotation = (racer.rotation + turn + 360) % 360;
    racer.heading = (racer.heading + turn + 360) % 360;
    racer.angle = MathUtils.degToRad(racer.heading);
  }

  /**
   * The kart's height for this tick: it follows the ground, or flies (gravity) when
   * the ground falls away faster than a free fall. Returns what happened.
   */
  public updateHeight(racer: Racer): "takeOff" | "landing" | null {
    const floor = this.floorAt(racer);
    // (a sidewalk: its height added to the kart's step by step, CURB_STEP a tick: up a
    // kerb and down it, never a slope, a wall nor a take-off)
    const curb = floor.top ? 0 : this.curbAt(racer.x, racer.y);
    const before = racer.h;
    if (racer.airborne || Number.isNaN(racer.h)) {
      racer.curb = curb;
    } else {
      const was = racer.curb;
      racer.curb += Math.max(-CURB_STEP, Math.min(CURB_STEP, curb - was));
      racer.h += racer.curb - was;
    }
    const ground = floor.h + racer.curb;
    racer.prevH = Number.isNaN(before) ? ground : before;
    if (Number.isNaN(racer.h)) {
      racer.h = ground;
    }
    if (racer.airborne) {
      racer.airTicks++;
      // (its glider open: the sail's own, glider.ts)
      racer.vz = racer.glideVz ?? racer.vz - GRAVITY;
      racer.h += racer.vz;
      if (racer.h <= ground) {
        racer.h = ground;
        // (its fall speed kept: landed on a slope going down, it follows it, no
        // bouncing all the way down)
        racer.airborne = false;
        return "landing";
      }
      return null;
    }
    const follow = ground - racer.h;
    const freeFall = Math.min(racer.vz, MAX_RISE) - GRAVITY;
    // (the ground must go down: a slope that just ends keeps the kart on it)
    // (afloat: thrown up by a wave's crest it was climbing fast, amphibious.ts)
    const crest =
      this.ride !== null &&
      racer.vz > CREST_RISE &&
      follow < racer.vz - CREST_BREAK &&
      this.afloat(racer);
    if (crest || (follow < freeFall - TAKE_OFF_GAP && follow < -TAKE_OFF_GAP)) {
      racer.airborne = true;
      racer.airTicks = 0;
      racer.vz = crest
        ? Math.min(MAX_RISE, racer.vz * CREST_LAUNCH) - GRAVITY
        : freeFall;
      racer.h += racer.vz;
      return "takeOff";
    }
    racer.vz = Math.min(follow, MAX_RISE);
    racer.h = ground;
    return null;
  }

  /**
   * The ground under the kart: the relief, or a prop's top it came down onto (a low
   * wall jumped onto: it stands on it, drives along it, falls off its edge)
   */
  private floorAt(racer: Racer): { h: number; top: boolean } {
    const ground = this.heightAt(racer.x, racer.y);
    const top = this.terrain?.solidTop?.(racer.x, racer.y) ?? -Infinity;
    if (
      top > ground &&
      top !== Infinity &&
      !Number.isNaN(racer.h) &&
      top <= racer.h - racer.curb + SOLID_STEP
    ) {
      return { h: top, top: true };
    }
    return { h: ground, top: false };
  }

  /** Back on the ground at once (put back on the road, fished out...) */
  public resetHeight(racer: Racer) {
    racer.curb = this.curbAt(racer.x, racer.y);
    racer.h = this.heightAt(racer.x, racer.y) + racer.curb;
    racer.prevH = racer.h;
    racer.vz = 0;
    racer.airborne = false;
    racer.trick = false;
    racer.figure = racer.figureRow = 0;
  }

  /**
   * The slope ahead of the kart, the way it faces (height / distance: > 0 uphill)
   */
  public gradeAhead(racer: Racer): number {
    const angle = MathUtils.degToRad(racer.rotation);
    const here = this.heightAt(racer.x, racer.y);
    const ahead = this.heightAt(
      racer.x + Math.sin(angle) * SLOPE_PROBE,
      racer.y + Math.cos(angle) * SLOPE_PROBE
    );
    return (ahead - here) / SLOPE_PROBE;
  }

  /**
   * The kart's speed level `level` pulled back by the slope it stands on past
   * SLOPE_FREE (its weight): uphill it loses speed (more the steeper, SLOPE_PULL),
   * reversing up one too; stopped on a steep one, it rolls back down. Not in the
   * air (a hop, only drawn, pulled back all the same: hopping on and on up a slope
   * climbs no faster nor higher than driving up it).
   */
  public slopePull(racer: Racer, level: number): number {
    // (its studs in the ice: nothing pulls it back)
    if (racer.airborne || racer.studs) {
      return level;
    }
    const grade = this.gradeAhead(racer);
    const pull =
      SLOPE_PULL *
      Math.max(0, Math.min(Math.abs(grade), WALL_GRADE) - SLOPE_FREE);
    if (!pull) {
      return level;
    }
    if (grade > 0 && level >= 0) {
      return level - pull;
    }
    if (grade < 0 && level <= 0) {
      return level + pull;
    }
    return level;
  }

  /**
   * Speed factor of the slope the kart drives on (1 on flat ground), in the way it
   * moves (forward or backward): uphill, slower the steeper (CLIMB_DRAG); downhill, a
   * little faster. Not in the air (hopping: as on the ground, the hop only drawn).
   */
  public getSlopeFactor(racer: Racer): number {
    if (!racer.speed || racer.airborne) {
      return 1;
    }
    const way = Math.sign(racer.speed) * SLOPE_PROBE;
    const here = this.heightAt(racer.x, racer.y);
    const ahead = this.heightAt(
      racer.x + Math.sin(racer.angle) * way,
      racer.y + Math.cos(racer.angle) * way
    );
    let slope = (ahead - here) / SLOPE_PROBE;
    if (slope > 0) {
      // (going up at all: the slope's own steepness, not the one along its way)
      const [gx, gy] = this.gradientAt(racer.x, racer.y);
      slope = Math.max(slope, Math.hypot(gx, gy));
      const length = Math.hypot(1, slope);
      return (1 - (CLIMB_DRAG * slope) / length) / length;
    }
    return Math.min(SLOPE_MAX_FACTOR, 1 - slope * SLOPE_EFFECT);
  }

  /**
   * 0..1, share of the gap between the kart's rotation and its moving direction caught
   * up each tick: 1 on a dry ground (the weather's grip, times the ground's: ice)
   */
  public getGrip(racer: Racer): number {
    const weatherGrip = this.terrain
      ? racer.slick *
        (this.terrain.grip ?? 1) *
        (this.afloat(racer)
          ? FLOAT_GRIP
          : racer.studs
            ? 1
            : (this.terrain.gripAt?.(racer.x, racer.y) ?? 1))
      : (this.circuitService.weather?.grip ?? 1) *
        this.circuitService.gripAt(racer.x, racer.y);
    if (weatherGrip >= 1) {
      return 1;
    }
    return Math.min(
      1,
      weatherGrip *
        (GRIP_BASE + racer.driver.stats.traction * GRIP_PER_TRACTION)
    );
  }

  /**
   * Where the fallen kart is shown: it sinks, is hidden while fished out, then comes
   * down on the road just before it can go again.
   */
  public getFallView(
    racer: Racer,
    now: number,
    respawnDelay: number
  ): FallView {
    if (racer.fallStart < 0) {
      return { z: 0, visible: true };
    }
    const t = now - racer.fallStart;
    if (t < FALL_SINK_TIME) {
      const p = t / FALL_SINK_TIME;
      return { z: -FALL_SINK_DEPTH * p * p, visible: true };
    }
    const dropStart = respawnDelay - FALL_DROP_TIME;
    if (t < dropStart || !racer.respawned) {
      return { z: 0, visible: false };
    }
    const p = Math.min(1, (t - dropStart) / FALL_DROP_TIME);
    return { z: FALL_DROP_HEIGHT * (1 - p) * (1 - p), visible: true };
  }

  /**
   * The kart moved by something else than its wheels (a belt, a bump, a blast), unless
   * into a wall or up a cliff: the checkpoints it is pushed through count (a belt
   * carrying it over one: else the lap is lost)
   */
  public push(racer: Racer, dx: number, dy: number) {
    const x = racer.x + dx;
    const y = racer.y + dy;
    if (this.getGround(x, y) > WALL && !this.isCliff(racer, x, y)) {
      this.manageCheckpoints(racer, x, y);
      racer.x = x;
      racer.y = y;
    }
  }

  public manageCheckpoints(racer: Racer, nextX: number, nextY: number) {
    // (no laps: the hub)
    if (!racer.checkpoint) {
      return;
    }
    const circuit = this.course ?? this.circuitService.currentCircuit;
    // (the line drawn on past its ends: a kart cutting round one drives through it)
    const index = circuit.checkpoints.indexOf(racer.checkpoint);
    const { a, b } =
      circuit.racingLine?.sealedCheckpoints?.[index] ?? racer.checkpoint;
    // (a track with levels: the line of the kart's own level only, or the one it jumps
    // over, coming down past it: a comet off Grand Prix Riviera's deck)
    const passTrough =
      (onLevel(racer.checkpoint, racer.h) ||
        (racer.airborne && jumpsOver(racer.checkpoint, racer.h))) &&
      this.isThroughCheckpoint(racer.x, racer.y, nextX, nextY, a, b);

    if (passTrough) {
      const cps = circuit.checkpoints;
      racer.nbCheckpoint = racer.nbCheckpoint + 1;

      const cpId = racer.nbCheckpoint % cps.length;
      racer.checkpoint = cps[cpId];

      racer.turn = Math.floor(racer.nbCheckpoint / cps.length);
    }
  }

  public manageItems(racer: Racer) {
    if (this.terrain) {
      return;
    }
    const circuit = this.circuitService.currentCircuit;
    for (const item of circuit?.items ?? []) {
      if (
        Math.abs(item.tempPos.x - racer.x) < 6 &&
        Math.abs(-item.tempPos.y - racer.y) < 6
      ) {
        this.getItem(racer, item);
      }
    }
  }

  public getItem(racer: Racer, item: Item) {
    if (item.available) {
      const receivedItem: RacerItem = {
        img: item.img,
        libelle: item.libelle || "Unknown name",
        effectClass: "",
        effect: "",
      };

      switch (item.type) {
        case ItemType.super_malus:
          racer.points = 0;
          receivedItem.effectClass = "supermalus";
          receivedItem.effect = "pts = 0";
          break;
        case ItemType.malus:
          racer.points -= item.value;
          receivedItem.effectClass = "malus";
          receivedItem.effect =
            "-" + item.value + "pt" + (item.value > 1 ? "s" : "");
          break;
        case ItemType.bonus:
          racer.points += item.value;
          receivedItem.effectClass = "bonus";
          receivedItem.effect =
            "+" + item.value + "pt" + (item.value > 1 ? "s" : "");
          break;
        case ItemType.super_bonus:
          racer.points += item.value;
          receivedItem.effectClass = "superbonus";
          receivedItem.effect =
            "+" + item.value + "pt" + (item.value > 1 ? "s" : "");
          break;
        case ItemType.invert:
          if (!racer.ai) {
            this.controlsService.invertBindings(item.duration);
          }
          receivedItem.effectClass = "supermalus";
          receivedItem.effect = "inversion!!";
          break;
        case ItemType.slow:
          this.setBonus(racer, item.value, item.duration);
          receivedItem.effectClass = "supermalus";
          receivedItem.effect = "lenteur!!";
          break;
        case ItemType.speed:
          this.setBonus(racer, item.value, item.duration);
          receivedItem.effectClass = "superbonus";
          receivedItem.effect = "boost!!";
          break;
      }

      if (!racer.ai) {
        this.controlsService.gamepad.rumble("item");
      }
      if (racer.ai) {
        // (no sound nor HUD message for the AI karts)
      } else if (item.type === ItemType.super_bonus) {
        this.audioService.playSound(SoundKey.superbonus);
      } else {
        this.audioService.playSound(SoundKey.bonus);
      }

      // New arrays: the HUD signal only notifies on a new reference
      racer.receivedItems = [receivedItem, ...racer.receivedItems];

      racer.totalItems.push(receivedItem);

      setTimeout(() => {
        racer.receivedItems = racer.receivedItems.filter(
          (received) => received !== receivedItem
        );
      }, 1500);
    }

    if (item.timeout && item.available) {
      item.available = false;
      setTimeout(() => {
        item.available = true;
      }, item.timeout);
    } else {
      item.available = false;
    }
  }

  public isThroughCheckpoint(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    checkPointA: Point,
    checkPointB: Point
  ): boolean {
    const p1 = fromX < toX ? { x: fromX, y: fromY } : { x: toX, y: toY };
    const p2 = fromX < toX ? { x: toX, y: toY } : { x: fromX, y: fromY };

    const p3 = checkPointA.x < checkPointB.x ? checkPointA : checkPointB;
    const p4 = checkPointA.x < checkPointB.x ? checkPointB : checkPointA;

    const commonDivider =
      (p4.y - p3.y) * (p2.x - p1.x) - (p4.x - p3.x) * (p2.y - p1.y);
    if (!commonDivider) return false;

    const ua =
      ((p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x)) /
      commonDivider;
    const ub =
      ((p2.x - p1.x) * (p1.y - p3.y) - (p2.y - p1.y) * (p1.x - p3.x)) /
      commonDivider;

    return ua > 0 && ua < 1 && ub > 0 && ub < 1;
  }

  /** Steers it: as far as a stick is pushed, else the keys, all or nothing */
  public steer(racer: Racer, actions: DriveActions) {
    const { steer } = actions;
    if (steer !== undefined) {
      this.rotate(
        racer,
        steer < 0 ? RotateDirection.left : RotateDirection.right,
        Math.min(1, Math.abs(steer))
      );
      return;
    }
    if (actions[MoveAction.turn_left]) {
      this.rotate(racer, RotateDirection.left);
    }
    if (actions[MoveAction.turn_right]) {
      this.rotate(racer, RotateDirection.right);
    }
    if (actions[MoveAction.no_turn]) {
      this.rotate(racer, RotateDirection.front);
    }
  }

  /**
   * Turns it for a tick. `amount` (0..1): a stick pushed so far, the turn between the
   * wheels straight (a drift's own turn, in one) and the full lock's
   */
  public rotate(racer: Racer, direction: RotateDirection, amount = 1) {
    let rotationPerFrame = 0;
    // (a stick hardly pushed: straight on, for the drift a hop starts)
    racer.rotateDirection =
      amount < DRIFT_STEER ? RotateDirection.front : direction;
    if (direction === RotateDirection.front) {
      if (racer.status === RacerStatus.drifting) {
        rotationPerFrame = this.getRotationPerFrame(racer);
        if (racer.driftDirection === RotateDirection.left) {
          rotationPerFrame = -rotationPerFrame;
        }
      }
    } else {
      rotationPerFrame = this.getRotationPerFrame(racer);
      if (
        racer.status === RacerStatus.jumping &&
        racer.driftDirection === RotateDirection.front
      ) {
        racer.driftDirection = direction;
      }

      if (racer.status === RacerStatus.drifting) {
        if (racer.driftDirection === RotateDirection.front) {
          racer.driftDirection = direction;
        }

        if (racer.driftDirection === direction) {
          rotationPerFrame *=
            DRIFT_BASE_RATIO +
            racer.driver.stats.traction / DRIFT_TRACTION_RATIO;
        } else {
          rotationPerFrame *= -(
            COUNTER_DRIFT_BASE_RATIO +
            racer.driver.stats.traction / COUNTER_DRIFT_TRACTION_RATIO
          );
        }
      }
    }
    if (direction === RotateDirection.left) {
      rotationPerFrame = -rotationPerFrame;
    }
    if (amount < 1) {
      let straight = 0;
      if (
        racer.status === RacerStatus.drifting &&
        racer.driftDirection !== RotateDirection.front
      ) {
        straight = this.getRotationPerFrame(racer);
        if (racer.driftDirection === RotateDirection.left) {
          straight = -straight;
        }
      }
      rotationPerFrame = straight + (rotationPerFrame - straight) * amount;
    }

    racer.rotation = (racer.rotation - rotationPerFrame + 360) % 360;
  }

  public getRotationPerFrame(racer: Racer): number {
    const speedVar = racer.speed
      ? ROTATION_BASE_RATIO - Math.abs(racer.speed) / ROTATION_SPEED_RATIO
      : 0;
    const handlingVar =
      ROTATION_HAND_BASE_RATIO +
      racer.driver.stats.handling / ROTATION_HANDLING_RATIO;
    return speedVar * handlingVar * (racer.braking ? BRAKE_TURN_RATIO : 1);
  }

  public cancelDrift(racer: Racer) {
    if (racer.status === RacerStatus.drifting) {
      racer.status = RacerStatus.normal;
      racer.driftDirection = RotateDirection.front;
      racer.driftingTime = -1;
    }
  }

  public jump(racer: Racer) {
    if (
      racer.canJump &&
      racer.sunk <= JUMP_SUNK_MAX &&
      racer.status !== RacerStatus.drifting &&
      racer.status !== RacerStatus.jumping
    ) {
      // A hop during a mini-turbo (fire hop): lengthens it, no drift on landing
      const fireHop = this.fireHop(racer);
      racer.canJump = false;
      racer.status = RacerStatus.jumping;
      racer.groundBeforeJump = racer.ground;
      racer.jumpStart = performance.now();

      setTimeout(() => {
        racer.jumpStart = -1;
        racer.groundBeforeJump = null;
        if (
          !fireHop &&
          racer.speed > DRIFT_MIN_SPEED * shrunkPedals(racer.size ?? 1) &&
          racer.rotateDirection !== RotateDirection.front
        ) {
          racer.driftDirection = racer.rotateDirection;
          racer.status = RacerStatus.drifting;
          racer.driftingTime = performance.now();
        } else {
          racer.status = RacerStatus.normal;
        }
      }, JUMP_DURATION);

      // (hopping again at once during a mini-turbo)
      setTimeout(
        () => {
          racer.canJump = true;
        },
        fireHop ? JUMP_DURATION + 20 : 550
      );
    }
  }

  /** Height of the kart over the ground during a jump: up, short hold, down. */
  public getJumpHeight(racer: Racer, now: number): number {
    // (a heavy hit: thrown up, its somersault)
    const size = racer.size ?? 1;
    const flip = flipPose(racer, now).lift * size;
    if (racer.jumpStart < 0) {
      return flip;
    }
    const t = now - racer.jumpStart;
    let hop = 0;
    if (t < JUMP_UP_TIME) {
      hop = (JUMP_HEIGHT * t) / JUMP_UP_TIME;
    } else if (t < JUMP_DOWN_START) {
      hop = JUMP_HEIGHT;
    } else {
      const down = t - JUMP_DOWN_START;
      hop = down < JUMP_UP_TIME ? JUMP_HEIGHT * (1 - down / JUMP_UP_TIME) : 0;
    }
    return Math.max(hop * size, flip);
  }

  /** Sparks of the drift: charged by drifting long (Ninja Drift's sooner: talents.ts) */
  /** La couleur de la jauge du départ, déjà sentie dans la manette */
  private feltZone: StartZone = "grey";

  /**
   * Une image : le dérapage du joueur vibre tant qu'il dure, plus fort à chaque
   * couleur de ses flammes ; la jauge du départ, un petit coup à chaque couleur
   */
  public feel(player: Racer, now: number) {
    const pad = this.controlsService.gamepad;
    if (player.status === RacerStatus.drifting) {
      pad.rumbleDrift(this.getDriftingFire(player, now));
    }
    const zone = startZone(player.rev ?? 0);
    if (zone !== this.feltZone) {
      this.feltZone = zone;
      if (zone !== "grey") {
        pad.rumble("gauge");
      }
    }
  }

  public getDriftingFire(racer: Racer, currentTime: number): DriftFire {
    if (racer.status === RacerStatus.drifting) {
      const driftingDuration =
        (currentTime - racer.driftingTime) / driftCharge(racer);
      if (driftingDuration > DRIFT_RED_TIME) {
        return DriftFire.red;
      } else if (driftingDuration > DRIFT_BLUE_TIME) {
        return DriftFire.blue;
      }
    }
    return DriftFire.none;
  }

  /**
   * A hop while a mini-turbo runs: lengthens it (a few times). True: it was a fire
   * hop.
   */
  private fireHop(racer: Racer): boolean {
    const now = performance.now();
    if (racer.turboUntil < now || racer.fireHops >= FIRE_HOP_MAX) {
      return false;
    }
    racer.fireHops++;
    racer.turboUntil += FIRE_HOP_EXTEND;
    this.setBonus(racer, racer.bonus, racer.turboUntil - now);
    return true;
  }

  public driftTurbo(racer: Racer) {
    if (racer.driftingTime > 0) {
      const driftingFire = this.getDriftingFire(racer, performance.now());
      if (driftingFire !== DriftFire.none) {
        racer.miniTurbos++;
        const turbo = DRIFT_TURBOS[driftingFire];
        racer.turboUntil = performance.now() + turbo.time;
        racer.fireHops = 0;
        this.setBonus(racer, turbo.boost, turbo.time);
      }
    }

    this.cancelDrift(racer);
  }

  /** `quiet` : sans secousse dans la manette (une pièce) */
  public setBonus(
    racer: Racer,
    amount: number,
    duration: number,
    quiet = false
  ) {
    if (racer.bonusTimeout >= 0) {
      clearTimeout(racer.bonusTimeout);
    }

    racer.bonus = amount;
    if (amount > 1 && !racer.ai && !quiet) {
      this.controlsService.gamepad.rumble("turbo");
    }
    racer.bonusTimeout = setTimeout(() => {
      racer.bonus = 1;
    }, duration);
  }

  public getGeometryFromRacer(racer: Racer, picPos: Vector2): PlaneGeometry {
    const spriteCellNb = 10;

    const step = 1 / spriteCellNb;

    const x = picPos.x * step;
    const y = 1 - picPos.y * step;

    const carGeometry = new PlaneGeometry(
      racer.driver.stats.width * KART_PLANE_RATIO,
      racer.driver.stats.width * KART_PLANE_RATIO,
      1,
      1
    );

    // Map the plane onto one cell of the sprite sheet.
    // PlaneGeometry vertex order: top-left, top-right, bottom-left, bottom-right.
    const uv = carGeometry.getAttribute("uv");
    uv.setXY(0, x, y);
    uv.setXY(1, x + step, y);
    uv.setXY(2, x, y - step);
    uv.setXY(3, x + step, y - step);
    uv.needsUpdate = true;

    return carGeometry;
  }

  public updateRacerPic(racer: Racer, picPos: Vector2) {
    const width = racer.driver.stats.width;
    let sizeGeometries = this.geometries.get(width);
    if (!sizeGeometries) {
      sizeGeometries = new Map();
      this.geometries.set(width, sizeGeometries);
    }
    let geometry = sizeGeometries.get(picPos);
    if (!geometry) {
      geometry = this.getGeometryFromRacer(racer, picPos);
      sizeGeometries.set(picPos, geometry);
    }
    if (racer.design.plane.geometry !== geometry) {
      racer.design.plane.geometry = geometry;
      racer.design.geometry = geometry;
    }
  }

  public disposeRacerGeometries() {
    for (const sizeGeometries of this.geometries.values()) {
      for (const geometry of sizeGeometries.values()) {
        geometry.dispose();
      }
    }
    this.geometries.clear();
  }

  public loadDesignElement(racer: Racer): Observable<Design> {
    return this.loadCharacterMaterial(racer).pipe(
      map((material) => {
        racer.driver.sprite.mat = material;
        if (racer.tint !== null) {
          // Same driver used twice: tinted to tell the karts apart
          material.color.setHex(racer.tint);
        }

        const carPlane = new Mesh(undefined, material);
        carPlane.rotation.x = Math.PI / 2;

        const carObj = new Object3D();
        carObj.position.x = racer.x;
        carObj.position.y = -racer.y;
        carObj.position.z = racer.driver.stats.width * 0.75;
        racer.zBeforeJump = carObj.position.z;
        carObj.add(carPlane);

        racer.design = {
          material,
          geometry: null,
          plane: carPlane,
          obj: carObj,
        };
        this.updateRacerPic(racer, RACER_PICS.GO_FORWARD);

        return racer.design;
      })
    );
  }

  public loadCharacterMaterial(racer: Racer): Observable<MeshBasicMaterial> {
    return new Observable<MeshBasicMaterial>(
      (observer: Observer<MeshBasicMaterial>) => {
        const loader = new TextureLoader();

        loader.load(
          racer.driver.sprite.url,
          (loaded) => {
            // The hitbox from the drawn pixels (once per sheet)
            const url = racer.driver.sprite.url;
            let hitbox = this.hitboxes.get(url);
            if (!hitbox) {
              hitbox = hitboxOfImage(
                loaded.image,
                racer.driver.stats.width * KART_PLANE_RATIO,
                racer.driver.turntable >= TURNTABLE_VIEWS
              );
              this.hitboxes.set(url, hitbox);
            }
            racer.hitHalfWidth = hitbox.halfWidth;
            racer.hitHalfLength = hitbox.halfLength;

            const tex = loaded;
            tex.magFilter = NearestFilter;
            tex.minFilter = NearestFilter;

            const mat = new MeshBasicMaterial({
              map: tex,
              transparent: true,
              // The transparent pixels hide nothing behind (glows, other karts)
              alphaTest: 0.5,
              side: DoubleSide,
              // (one quad: three.js draws a transparent double-sided material
              // twice a frame otherwise, its shader's key rebuilt each time)
              forceSinglePass: true,
            });

            observer.next(mat);
            observer.complete();
          },
          () => {},
          () => {
            observer.error("ERR_LOAD_MESH");
          }
        );
      }
    );
  }
}
