import { Injectable, inject } from "@angular/core";
import { CircuitService } from "./circuit.service";
import { TerrainProvider } from "../terrain/terrain-provider";
import { Checkpoint, onLevel } from "../models/checkpoint";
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
} from "../models/racer";
import { normalizeAngle } from "../ai/ai-driver";
import { paintLivery } from "../livery";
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
  CanvasTexture,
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

/** Ground under this value is a wall */
const WALL = 0.05;
/** A kart's sprite is drawn this many times its width stat wide (a sheet cell) */
const KART_PLANE_RATIO = 1.5;
/** Slower than this against a wall: not a hit (pushing against it) */
const WALL_HIT_SPEED = 0.6;
/** Share of the speed kept (backwards) when hitting a wall */
const WALL_BOUNCE = 0.45;
/** Both pedals: the kart turns this much tighter */
const BRAKE_TURN_RATIO = 1.45;
/** On a slippery ground, the traction stat (1..6) makes the karts grip more */
const GRIP_BASE = 0.7;
const GRIP_PER_TRACTION = 0.1;
/** Slopes: the height difference is read this far ahead (map pixels) */
const SLOPE_PROBE = 4;
/** Speed change per unit of slope (height / distance): slower uphill, faster down */
const SLOPE_EFFECT = 0.8;
const SLOPE_MIN_FACTOR = 0.6;
const SLOPE_MAX_FACTOR = 1.4;
/**
 * Ledges (circuits with cliffs): steeper than this going up stops the kart as a wall;
 * in the air, ground higher than the kart (plus this) too
 */
const LEDGE_SLOPE = 1;
const LEDGE_AIR = 0.5;
const LEDGE_PROBE = 3;

export interface FallView {
  /** Height offset of the kart (sinking: negative, dropped back: positive) */
  z: number;
  visible: boolean;
}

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

  private isWater(x: number, y: number): boolean {
    return this.terrain
      ? this.terrain.isWater(x, y)
      : this.circuitService.isWater(x, y);
  }

  public heightAt(x: number, y: number): number {
    return this.terrain
      ? this.terrain.heightAt(x, y)
      : this.circuitService.heightAt(x, y);
  }

  /**
   * The kart can't go there: a wall, or (circuits with ledges) a cliff going up. Water
   * is not blocked: the karts fall in.
   */
  public blocked(racer: Racer, x: number, y: number): boolean {
    if (this.getGround(x, y) <= WALL && !this.isWater(x, y)) {
      return true;
    }
    if (this.obstacle?.(racer, x, y)) {
      return true;
    }
    return this.isLedge(racer, x, y);
  }

  /** A cliff up from where the kart is (circuits with ledges or steep banks) */
  public isLedge(racer: Racer, x: number, y: number): boolean {
    const circuit = this.circuitService.currentCircuit;
    const ledges = this.terrain
      ? this.terrain.ledges
      : (circuit?.ledges ?? circuit?.banks);
    if (!ledges) {
      return false;
    }
    const next = this.heightAt(x, y);
    if (racer.airborne && !Number.isNaN(racer.h)) {
      return next > racer.h + LEDGE_AIR;
    }
    const dx = x - racer.x;
    const dy = y - racer.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) {
      return false;
    }
    // (read a bit ahead: the relief's cells have gentle corners at a cliff's foot,
    // pushing on there would climb it little by little)
    const probe = Math.max(dist, LEDGE_PROBE);
    const here = this.heightAt(racer.x, racer.y);
    const ahead = this.heightAt(
      racer.x + (dx / dist) * probe,
      racer.y + (dy / dist) * probe
    );
    return (Math.max(next, ahead) - here) / probe > LEDGE_SLOPE;
  }

  public move(racer: Racer, moveAction: MoveAction) {
    // In the air: the pedals do nothing, the kart flies on with its speed
    if (racer.airborne) {
      this.moveComputing(racer);
      return;
    }
    racer.ground = this.getGround(racer.x, racer.y);
    racer.accelerationLevel = this.driverService.getCarCurrentAccelerationLevel(
      moveAction,
      racer
    );
    this.moveComputing(racer);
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

    const nextX = racer.x + Math.sin(racer.angle) * racer.speed;
    const nextY = racer.y + Math.cos(racer.angle) * racer.speed;

    // (the karts can drive into the water: they fall in)
    if (this.blocked(racer, nextX, nextY)) {
      // A hit (not a kart already stopped against the wall)
      if (!racer.againstWall && Math.abs(racer.speed) > WALL_HIT_SPEED) {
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
   * The kart's height for this tick: it follows the ground, or flies (gravity) when
   * the ground falls away faster than a free fall. Returns what happened.
   */
  public updateHeight(racer: Racer): "takeOff" | "landing" | null {
    const ground = this.heightAt(racer.x, racer.y);
    racer.prevH = Number.isNaN(racer.h) ? ground : racer.h;
    if (Number.isNaN(racer.h)) {
      racer.h = ground;
    }
    if (racer.airborne) {
      racer.airTicks++;
      racer.vz -= GRAVITY;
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
    if (follow < freeFall - TAKE_OFF_GAP && follow < -TAKE_OFF_GAP) {
      racer.airborne = true;
      racer.airTicks = 0;
      racer.vz = freeFall;
      racer.h += racer.vz;
      return "takeOff";
    }
    racer.vz = Math.min(follow, MAX_RISE);
    racer.h = ground;
    return null;
  }

  /** Back on the ground at once (put back on the road, fished out...) */
  public resetHeight(racer: Racer) {
    racer.h = this.heightAt(racer.x, racer.y);
    racer.prevH = racer.h;
    racer.vz = 0;
    racer.airborne = false;
    racer.trick = false;
  }

  /**
   * Speed factor of the slope the kart drives on (1 on flat ground): < 1 uphill, > 1
   * downhill, in the way it moves (forward or backward). Not while jumping.
   */
  public getSlopeFactor(racer: Racer): number {
    if (!racer.speed || racer.jumpStart >= 0 || racer.airborne) {
      return 1;
    }
    const way = Math.sign(racer.speed) * SLOPE_PROBE;
    const here = this.heightAt(racer.x, racer.y);
    const ahead = this.heightAt(
      racer.x + Math.sin(racer.angle) * way,
      racer.y + Math.cos(racer.angle) * way
    );
    const slope = (ahead - here) / SLOPE_PROBE;
    return Math.min(
      SLOPE_MAX_FACTOR,
      Math.max(SLOPE_MIN_FACTOR, 1 - slope * SLOPE_EFFECT)
    );
  }

  /**
   * 0..1, share of the gap between the kart's rotation and its moving direction caught
   * up each tick: 1 on a dry ground (the weather's grip, times the ground's: ice)
   */
  public getGrip(racer: Racer): number {
    const weatherGrip = this.terrain
      ? (this.terrain.grip ?? 1) *
        (this.terrain.gripAt?.(racer.x, racer.y) ?? 1)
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
    if (this.getGround(x, y) > WALL && !this.isLedge(racer, x, y)) {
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
    // (a track with levels: the line of the kart's own level only)
    const passTrough =
      onLevel(racer.checkpoint, racer.h) &&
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

  public rotate(racer: Racer, direction: RotateDirection) {
    let rotationPerFrame = 0;
    racer.rotateDirection = direction;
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
          racer.speed > DRIFT_MIN_SPEED &&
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
    if (racer.jumpStart < 0) {
      return 0;
    }
    const t = now - racer.jumpStart;
    if (t < JUMP_UP_TIME) {
      return (JUMP_HEIGHT * t) / JUMP_UP_TIME;
    }
    if (t < JUMP_DOWN_START) {
      return JUMP_HEIGHT;
    }
    const down = t - JUMP_DOWN_START;
    return down < JUMP_UP_TIME ? JUMP_HEIGHT * (1 - down / JUMP_UP_TIME) : 0;
  }

  /** Sparks of the drift: charged by drifting long */
  public getDriftingFire(racer: Racer, currentTime: number): DriftFire {
    if (racer.status === RacerStatus.drifting) {
      const driftingDuration = currentTime - racer.driftingTime;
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

  public setBonus(racer: Racer, amount: number, duration: number) {
    if (racer.bonusTimeout >= 0) {
      clearTimeout(racer.bonusTimeout);
    }

    racer.bonus = amount;
    if (amount > 1 && !racer.ai) {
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

            // The garage's livery repaints the sprite sheet
            const tex = racer.driver.livery
              ? new CanvasTexture(
                  paintLivery(loaded.image, racer.driver.livery)
                )
              : loaded;
            if (tex !== loaded) {
              loaded.dispose();
            }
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
