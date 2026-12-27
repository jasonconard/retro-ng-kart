import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Actions } from "../ai/ai-driver";
import { MoveAction, Racer } from "../models/racer";
import {
  ACCELERATION_BASE,
  ACCELERATION_FADE,
  ACCELERATION_PER_STAT,
  BRAKE,
  MAX_SPEED_BASE,
  MAX_SPEED_PER_STAT,
} from "../services/driver.service";
import { Puffs } from "../arena/fx";
import { LowPolyBuilder } from "../world/lowpoly";
import {
  ArcTrap,
  ARC_LEVEL,
  ARC_SLOW_FLOOR,
  ARC_WARN,
  BLOCK_HEIGHT,
  CircuitTrap,
  clearsBeam,
  crusherState,
  CrusherStage,
  CrusherTrap,
  CRUSHER_TOP,
  dangerDuring,
  exitPoints,
  firingState,
  inRect,
  KART_TOP,
  launchSnowball,
  laserBeams,
  laserState,
  LaserTrap,
  LASER_REACH,
  Point2,
  rayCircle,
  rayRect,
  raySegment,
  rollSnowball,
  Snowball,
  snowballHits,
  snowballsLaunched,
  SnowballTrap,
  SNOWBALL_MAX_ACTIVE,
  SQUASH_HEIGHT,
  touchesBeam,
  walkerState,
  WalkerTrap,
  WALKER_RADIUS,
  WALKER_SLOW,
  WALKER_STAGGER,
  turnedBack,
  turnedInto,
  wayInto,
} from "./trap";
import { TrapSound } from "./trap-sounds";
import { castleRunner } from "./castle-traps";
import { Spikes } from "./spikes";
import { isLavaTrap } from "./lava-trap";
import { lavaRunner } from "./lava-traps";

/** What the traps need from the game */
export interface TrapHost {
  heightAt(x: number, y: number): number;
  isWall(x: number, y: number): boolean;
  /** Spins the kart out, unless protected (safe after a hit, shield): true if hit */
  hit(racer: Racer, now: number): boolean;
  /** The jump (hop) height of the kart now, 0: on the ground */
  hopHeight(racer: Racer, now: number): number;
  /** The kart can be hit (in play, not carried by a magnet...) */
  active(racer: Racer): boolean;
  sound(kind: TrapSound, volume: number): void;
  /** The kart falls through the floor (a trapdoor): put back as from the water */
  fall?(racer: Racer, now: number): void;
  /**
   * Its floor can't open (the hub's island: no hole in its ground): a trapdoor draws
   * its own pit under its opening (castle-traps.ts), its doors swinging down into it
   */
  solidFloor?: boolean;
  /**
   * The factory's ladle's model (Lava Works' pouring ladles: hub-props.ts
   * lavaLadlePieces, its portal and its pot round its tilt axis); none: not drawn
   */
  ladle?(): { portal: BufferGeometry; pot: BufferGeometry } | null;
  /**
   * A walker's figure (the island's model of it, its vertex colours, facing +y, its
   * scale in map pixels per model unit: the gala's waiter); none: not drawn
   */
  figure?(kind: string): { geometry: BufferGeometry; scale: number } | null;
}

/** A kart's half size against the crushers (map pixels) */
const KART_MARGIN = 4;
/** ...against a walker (map pixels) */
const KART_HALF = 5;
/** Sounds are heard this close to the player (map pixels) */
const HEAR_RANGE = 300;
/** A slam shakes the view this close (map pixels), this long (ms) */
const SHAKE_RANGE = 220;
const SHAKE_TIME = 380;
const SHAKE_POWER = 1.6;
/** A squashed kart stays flat this long (ms), then pops back */
const SQUASH_TIME = 650;
const SQUASH_POP = 250;
const SQUASH_SCALE = 0.3;
/** The AIs look this far ahead for traps (map pixels) */
export const AI_LOOK = 120;
/** Margins of the AIs' timing (ms) before / after crossing */
const AI_EARLY = 60;
const AI_LATE = 80;
/**
 * An AI waiting for a trap stops this far before its danger (map pixels): it gets
 * there with some speed when it goes, it doesn't crawl through it
 */
const AI_STOP_BACK = 40;
/** Its braking reckoned this much longer (a margin) */
const AI_BRAKE_MARGIN = 1.25;
/** An AI's run ahead reckoned this many ticks at most */
const AI_RUN_TICKS = 600;
/** An AI waits this long at most, then goes on regardless this long (ms) */
const AI_MAX_WAIT = 2500;
const AI_BRAVE = 1500;
const TICK_MS = 1000 / 60;
/** A beam's flash when it starts firing (ms) */
const LASER_FLASH = 90;
const ARC_BOLTS = 7;
const ARC_BOLT_POINTS = 6;
const ARC_REFRESH = 55;
/** The welding sparks: a spray every this many ms while they fire */
const ARC_SPRAY = 45;
/** Above the plate this high, a kart is not shocked */
const ARC_CLEAR = 2.5;

export interface Runner {
  tick(now: number, t: number, racers: Racer[], player: Racer): void;
  render(now: number, t: number): void;
  /** The kart can't go from where it is to (x, y) */
  blocks?(racer: Racer, x: number, y: number, t: number): boolean;
  /**
   * Along the ray from o (unit d), a kart reaching each distance after eta(distance)
   * ms: the trap on its way within AI_LOOK, not passed yet (where its danger starts
   * and ends, and whether it's dangerous as the kart crosses it), null: none. `h`:
   * the kart's height (a trap on another level of the track left out)
   */
  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null;
  dispose(): void;
}

/** Time (ms) a kart takes to cover a distance (map pixels) from where it is */
export type Eta = (distance: number) => number;

/** A trap across an AI's way: where its danger starts and ends (map pixels) */
export interface TrapCrossing {
  from: number;
  to: number;
  /** Dangerous while the kart crosses it (with the margins) */
  danger: boolean;
}

/**
 * A trap's crossing, from..to along the ray, dangerous when `danger` holds at some
 * time the kart is in it (its margins round it), null: passed or out of sight
 */
export function crossing(
  from: number,
  to: number,
  eta: Eta,
  t: number,
  danger: (t: number) => boolean
): TrapCrossing | null {
  if (to <= 0 || from > AI_LOOK) {
    return null;
  }
  return {
    from,
    to,
    danger: dangerDuring(
      danger,
      t + eta(from) - AI_EARLY,
      t + eta(to) + AI_LATE
    ),
  };
}

/** Shared by the traps: puffs, shakes, sounds, squashed karts */
export interface TrapFx {
  host: TrapHost;
  /** Where the traps' meshes go (their own group in the scene) */
  scene: Object3D;
  puffs: Puffs;
  impact(now: number, x: number, y: number, power: number): void;
  squash(racer: Racer, now: number): void;
  /** A sound heard from (x, y), fainter far from the player */
  soundAt(kind: TrapSound, x: number, y: number, player: Racer): void;
}

/**
 * The traps of a circuit (lasers across the corridors, crushers dropping from the
 * ceiling, electric plates, snowballs rolling down a slope): their timing from the race clock, hits on the karts,
 * walls while a crusher is down, the AIs' caution, low-poly visuals.
 */
export class Traps implements TrapFx {
  readonly puffs: Puffs;
  private readonly runners: Runner[] = [];
  private readonly impacts: {
    at: number;
    x: number;
    y: number;
    power: number;
  }[] = [];
  private readonly squashed = new Map<Racer, number>();
  /** Each AI waiting before a trap: since when (race time); it goes on regardless until */
  private readonly waiting = new Map<Racer, number>();
  private readonly braveUntil = new Map<Racer, number>();
  /** Race time of the last tick */
  private time = 0;
  /** The traps' meshes (and puffs): their own group, lit together (setLight) */
  readonly scene = new Group();
  /** One puff of each kind, hidden (compiled with the traps) */
  private readonly puffSamples: Mesh[] = [];

  constructor(
    private readonly parent: Scene,
    traps: CircuitTrap[],
    readonly host: TrapHost
  ) {
    parent.add(this.scene);
    this.puffs = new Puffs(this.scene);
    for (const trap of traps) {
      switch (trap.type) {
        case "laser": {
          this.runners.push(new Laser(trap, this));
          break;
        }
        case "crusher": {
          this.runners.push(new Crusher(trap, this));
          break;
        }
        case "arc": {
          this.runners.push(new Arc(trap, this));
          break;
        }
        case "snowball": {
          this.runners.push(new Snowballs(trap, this));
          break;
        }
        case "walker": {
          this.runners.push(new Walker(trap, this));
          break;
        }
        case "spikes": {
          this.runners.push(new Spikes(trap, this));
          break;
        }
        default: {
          // (Lava Works': lava-traps.ts; Dédale Ninja's: castle-traps.ts)
          this.runners.push(
            isLavaTrap(trap) ? lavaRunner(trap, this) : castleRunner(trap, this)
          );
        }
      }
    }
    // (one puff of each kind, hidden: their materials compiled with the traps' (the
    // island's warm-up, hub-features.ts), not at the first blast, a hitch)
    for (const sample of this.puffs.samples()) {
      sample.visible = false;
      this.puffSamples.push(sample);
      this.scene.add(sample);
    }
  }

  /** Physics step (`now`: the game's clock, `t`: the race time) */
  tick(now: number, t: number, racers: Racer[], player: Racer) {
    this.time = t;
    const active = racers.filter(
      (racer) =>
        racer.outAt < 0 && racer.fallStart < 0 && this.host.active(racer)
    );
    for (const runner of this.runners) {
      runner.tick(now, t, active, player);
    }
  }

  /** Every frame, after the karts are placed (a squashed kart is drawn flat) */
  render(now: number, t: number, racers: Racer[]) {
    for (const runner of this.runners) {
      runner.render(now, t);
    }
    this.puffs.render(now);
    for (const racer of racers) {
      const obj = racer.design?.obj;
      const at = this.squashed.get(racer);
      if (!obj || at === undefined) {
        continue;
      }
      const age = now - at;
      let scale = SQUASH_SCALE;
      if (age > SQUASH_TIME + SQUASH_POP) {
        this.squashed.delete(racer);
        scale = 1;
      } else if (age > SQUASH_TIME) {
        // (pops back, a bit over)
        const p = (age - SQUASH_TIME) / SQUASH_POP;
        scale =
          SQUASH_SCALE + (1 - SQUASH_SCALE) * p + Math.sin(p * Math.PI) * 0.25;
      }
      obj.scale.z = scale;
      obj.position.z -= racer.zBeforeJump * (1 - scale);
    }
  }

  /** The kart can't go there: a crusher down (karts bump off it as off a wall) */
  blocks(racer: Racer, x: number, y: number): boolean {
    for (const runner of this.runners) {
      if (runner.blocks?.(racer, x, y, this.time)) {
        return true;
      }
    }
    return false;
  }

  /**
   * An AI's driving with the traps: going flat out from where it is (its speed now,
   * its acceleration), it reckons when it crosses each trap ahead. One it can't stop
   * before any more (or is in), it drives through flat out; one that would be firing
   * (or down) as it crosses, it stops a little before (lifts off, then brakes) and
   * waits for the moment it can cross it, and the ones past it, flat out: then it goes
   */
  aiActions(racer: Racer, actions: Actions): Actions {
    const t = this.time;
    if (
      !racer.ai ||
      racer.ai.recoverTicks > 0 ||
      racer.ai.hitTicks > 0 ||
      (this.braveUntil.get(racer) ?? -Infinity) > t
    ) {
      return actions;
    }
    const angle = racer.angle;
    const d: Point2 = [Math.sin(angle), Math.cos(angle)];
    const o: Point2 = [racer.x, racer.y];
    const eta = aiEta(racer);
    const crossings: TrapCrossing[] = [];
    for (const runner of this.runners) {
      const found = runner.threat(o, d, eta, t, racer.h);
      if (found) {
        crossings.push(found);
      }
    }
    crossings.sort((a, b) => a.from - b.from);
    const stop = brakeDistance(racer) * AI_BRAKE_MARGIN;
    // (the first one it must wait for: those before it crossed flat out)
    const wait = crossings.find((trap) => trap.danger && trap.from > stop);
    if (!wait) {
      this.waiting.delete(racer);
      if (crossings.length === 0) {
        return actions;
      }
      // (traps ahead, clear as it goes flat out: flat out)
      return {
        ...actions,
        [MoveAction.go_forward]: true,
        [MoveAction.go_backward]: false,
        [MoveAction.brake_turn]: false,
        [MoveAction.no_move]: false,
      };
    }
    // (one it is committed to before: through it first, flat out)
    const committed = crossings.some(
      (trap) => trap.from <= stop && trap.from < wait.from
    );
    // Waited too long (traps out of step): goes for it
    const since = this.waiting.get(racer) ?? t;
    this.waiting.set(racer, since);
    if (t - since > AI_MAX_WAIT) {
      this.waiting.delete(racer);
      this.braveUntil.set(racer, t + AI_BRAVE);
      return actions;
    }
    // (waiting: not stuck against a wall)
    racer.ai.stuckTicks = 0;
    if (committed) {
      return {
        ...actions,
        [MoveAction.go_forward]: true,
        [MoveAction.go_backward]: false,
        [MoveAction.brake_turn]: false,
        [MoveAction.no_move]: false,
      };
    }
    // (lifts off, brakes to stop a bit before it, or already braking for a bend)
    const hard =
      racer.speed > 0.2 &&
      (wait.from - AI_STOP_BACK <= stop || !!actions[MoveAction.go_backward]);
    return {
      ...actions,
      [MoveAction.go_forward]: false,
      [MoveAction.brake_turn]: false,
      [MoveAction.go_backward]: hard,
      [MoveAction.no_move]: !hard,
    };
  }

  /** Camera shake (world units): a crusher slamming close */
  shake(now: number, x: number, y: number): number {
    let amount = 0;
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const impact = this.impacts[i];
      const since = now - impact.at;
      if (since > SHAKE_TIME) {
        this.impacts.splice(i, 1);
        continue;
      }
      const near = Math.max(
        0,
        1 - Math.hypot(impact.x - x, impact.y - y) / SHAKE_RANGE
      );
      amount += impact.power * near * (1 - since / SHAKE_TIME);
    }
    return amount;
  }

  /**
   * The traps tinted by a light (the island's hour: unlit, as bright as by day,
   * otherwise): every material but the glowing ones (additive, or marked `glow`: a
   * lantern's fire, a launcher's eyes), from its own color
   */
  setLight(light: Color) {
    this.scene.traverse((object) => {
      if (
        !(object instanceof Mesh || object instanceof LineSegments) ||
        Array.isArray(object.material)
      ) {
        return;
      }
      const material = object.material as MeshBasicMaterial;
      if (material.blending === AdditiveBlending || material.userData["glow"]) {
        return;
      }
      const base = (material.userData["base"] ??=
        material.color.clone()) as Color;
      material.color.copy(base).multiply(light);
    });
  }

  dispose() {
    for (const runner of this.runners) {
      runner.dispose();
    }
    for (const racer of this.squashed.keys()) {
      racer.design?.obj?.scale.set(1, 1, 1);
    }
    this.squashed.clear();
    this.puffs.dispose();
    for (const sample of this.puffSamples) {
      (sample.material as MeshBasicMaterial).dispose();
    }
    this.parent.remove(this.scene);
  }

  // ---- TrapFx ----

  impact(now: number, x: number, y: number, power: number) {
    this.impacts.push({ at: now, x, y, power });
  }

  squash(racer: Racer, now: number) {
    this.squashed.set(racer, now);
  }

  soundAt(kind: TrapSound, x: number, y: number, player: Racer) {
    const distance = Math.hypot(player.x - x, player.y - y);
    if (distance < HEAR_RANGE) {
      this.host.sound(kind, 1 - distance / HEAR_RANGE);
    }
  }
}

// ---- Helpers ----

/** Speed (map pixels per tick) of an engine level for the kart now */
function levelSpeed(racer: Racer): number {
  return (
    ((racer.bonus || 1) * (racer.ground || 1)) / Math.max(1, racer.difficulty)
  );
}

/**
 * An AI going flat out from where it is (DriverService: its engine level now, its
 * acceleration fading near its top speed, its own pace): the time it takes to cover
 * a distance (ms)
 */
export function aiEta(racer: Racer): Eta {
  const ground = racer.ground || 1;
  const max =
    (MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) * ground;
  const top = Math.max(
    max * (racer.ai?.pace ?? 1) * (racer.ai?.skill ?? 1),
    racer.accelerationLevel
  );
  const rate =
    ACCELERATION_BASE + ACCELERATION_PER_STAT * racer.driver.stats.acceleration;
  const k = levelSpeed(racer);
  const run: number[] = [0];
  let level = racer.accelerationLevel;
  let covered = 0;
  for (let tick = 0; tick < AI_RUN_TICKS && covered < AI_LOOK * 2; tick++) {
    level =
      level < 0
        ? level + BRAKE
        : Math.min(
            top,
            level + rate * (1 - ACCELERATION_FADE * Math.min(1, level / max))
          );
    covered += Math.max(0, level) * k;
    run.push(covered);
  }
  return (distance) => {
    if (distance <= 0) {
      return 0;
    }
    // (the first tick it is there, in between two)
    let lo = 0;
    let hi = run.length - 1;
    if (run[hi] < distance) {
      return hi * TICK_MS;
    }
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (run[mid] < distance) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const step = run[hi] - run[lo];
    const part = step > 0 ? (distance - run[lo]) / step : 1;
    return (lo + part) * TICK_MS;
  };
}

/** How far the kart goes braking from its speed now to a stop (map pixels) */
export function brakeDistance(racer: Racer): number {
  const level = Math.max(0, racer.accelerationLevel);
  const ticks = level / BRAKE;
  return ((level * (ticks + 1)) / 2) * levelSpeed(racer);
}

/** Height of the kart above the floor (in the air, hopping) */
export function liftOf(racer: Racer, host: TrapHost, now: number): number {
  const ground = host.heightAt(racer.x, racer.y);
  const h = Number.isNaN(racer.h) ? ground : racer.h;
  return Math.max(0, h - ground) + host.hopHeight(racer, now);
}

/** Its height over a roadway at `level` (px; none: over the ground there) */
export function liftOver(
  level: number | undefined,
  racer: Racer,
  host: TrapHost,
  now: number
): number {
  return level === undefined || Number.isNaN(racer.h)
    ? liftOf(racer, host, now)
    : Math.max(0, racer.h - level) + host.hopHeight(racer, now);
}

/** A kart at this height is on the roadway at `level` (either unknown: it is) */
export function onRoadway(level?: number, h?: number): boolean {
  return (
    level === undefined ||
    h === undefined ||
    Number.isNaN(h) ||
    Math.abs(h - level) <= ARC_LEVEL
  );
}

/** A box geometry of one color (vertex colors), moved by (x, y, z) */
export function colorBox(
  sx: number,
  sy: number,
  sz: number,
  color: Color,
  x = 0,
  y = 0,
  z = 0
): BufferGeometry {
  return colored(new BoxGeometry(sx, sy, sz).translate(x, y, z), color);
}

export function colored(
  geometry: BufferGeometry,
  color: Color
): BufferGeometry {
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

export function merge(geometries: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(geometries) ?? new BufferGeometry();
  for (const geometry of geometries) {
    geometry.dispose();
  }
  return merged;
}

export function glowMaterial(opacity = 1): MeshBasicMaterial {
  return new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

export function disposeTree(scene: Object3D, root: Object3D) {
  scene.remove(root);
  root.traverse((object) => {
    if (object instanceof Mesh || object instanceof LineSegments) {
      object.geometry.dispose();
      const material = object.material as MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    }
  });
}

// ---- Laser ----

interface Beam {
  a: Point2;
  b: Point2;
  z: number;
  mesh: Mesh;
  material: MeshBasicMaterial;
  firing: boolean;
  firedAt: number;
}

/**
 * Beams across a corridor between two posts: their lenses blink before firing (a faint
 * aiming line shows where), then a bright flickering bar hits the karts crossing it
 */
class Laser implements Runner {
  private readonly root = new Group();
  private readonly beams: Beam[] = [];
  private readonly lensMaterial: MeshBasicMaterial;
  private readonly color: Color;
  private beeps = -1;

  constructor(
    private readonly trap: LaserTrap,
    private readonly fx: TrapFx
  ) {
    const host = fx.host;
    this.color = new Color(trap.color ?? "#39ff7a");
    const specs = laserBeams(trap);
    const topZ = Math.max(...specs.map((spec) => spec.z));
    const white = new Color(1, 1, 1);

    // The posts out of the walls: a lens per beam and a glowing rail on their inner
    // face (they blink before firing)
    const posts = new LowPolyBuilder(() => 0, 11);
    const lenses: BufferGeometry[] = [];
    const angle = Math.atan2(-(trap.b[1] - trap.a[1]), trap.b[0] - trap.a[0]);
    const postHeight = Math.max(topZ + 4, 14);
    const rail = new Color(0.55, 0.55, 0.55);
    const done = new Set<string>();
    for (const spec of specs) {
      for (const [end, other] of [
        [spec.a, spec.b],
        [spec.b, spec.a],
      ]) {
        const length = Math.hypot(other[0] - end[0], other[1] - end[1]) || 1;
        const ux = (other[0] - end[0]) / length;
        const uy = (other[1] - end[1]) / length;
        const floor = host.heightAt(end[0], end[1]);
        const at = (d: number): [number, number] => [
          end[0] + ux * d,
          -(end[1] + uy * d),
        ];
        lenses.push(colorBox(2.4, 2.4, 2.4, white, ...at(4.6), floor + spec.z));
        const key = `${end[0]},${end[1]}`;
        if (done.has(key)) {
          continue;
        }
        done.add(key);
        posts.box([...at(1.5), floor], 6, 7, postHeight, angle, "#5a6470");
        posts.box(
          [...at(1.5), floor + postHeight],
          7,
          8,
          1.5,
          angle,
          "#3a424b"
        );
        lenses.push(
          colorBox(
            1,
            1,
            postHeight - 1,
            rail,
            ...at(4.4),
            floor + postHeight / 2
          )
        );
      }
    }
    const postMesh = posts.mesh();
    if (postMesh) {
      this.root.add(postMesh);
    }
    this.lensMaterial = new MeshBasicMaterial({ vertexColors: true });
    this.lensMaterial.userData["glow"] = true;
    this.root.add(new Mesh(merge(lenses), this.lensMaterial));

    // A beam: a white core in a colored glow, a glow on the floor under the lowest
    const core = this.color.clone().lerp(white, 0.7);
    const glow = this.color.clone().multiplyScalar(0.55);
    const floorGlow = this.color.clone().multiplyScalar(0.3);
    specs.forEach((spec, i) => {
      const [ax, ay] = spec.a;
      const [bx, by] = spec.b;
      const length = Math.hypot(bx - ax, by - ay);
      const parts = [
        colorBox(length, 0.7, 0.7, core, length / 2),
        colorBox(length, 2.2, 2.2, glow, length / 2),
      ];
      if (i === 0 || (trap.spacing ?? 0) > 0) {
        parts.push(
          colored(
            new PlaneGeometry(length, 6)
              .toNonIndexed()
              .translate(length / 2, 0, 0.3 - spec.z),
            floorGlow
          )
        );
      }
      // (all of one kind: indexed or not)
      const geometry = merge(
        parts.map((part) => (part.index ? part.toNonIndexed() : part))
      );
      const material = glowMaterial(0);
      const mesh = new Mesh(geometry, material);
      const floor = host.heightAt(ax, ay);
      mesh.position.set(ax, -ay, floor + spec.z);
      mesh.rotation.z = Math.atan2(-(by - ay), bx - ax);
      mesh.visible = false;
      this.root.add(mesh);
      this.beams.push({
        a: spec.a,
        b: spec.b,
        z: spec.z,
        mesh,
        material,
        firing: false,
        firedAt: -Infinity,
      });
    });
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const host = this.fx.host;
    let warning = 0;
    this.beams.forEach((beam, i) => {
      const state = laserState(this.trap, t, i);
      warning = Math.max(warning, state.warning);
      if (!state.firing) {
        return;
      }
      for (const racer of racers) {
        if (
          touchesBeam(
            [racer.prevX, racer.prevY],
            [racer.x, racer.y],
            beam.a,
            beam.b
          ) &&
          !clearsBeam(beam.z, liftOf(racer, host, now), racer.jumpStart >= 0) &&
          host.hit(racer, now)
        ) {
          this.sparks(now, racer, beam.z);
          this.fx.soundAt("zap", racer.x, racer.y, player);
        }
      }
    });
    // Beeps while warning
    const beep = warning > 0 ? Math.floor(warning * 3) : -1;
    if (beep !== this.beeps && beep >= 0) {
      const [mx, my] = this.middle();
      this.fx.soundAt("charge", mx, my, player);
    }
    this.beeps = beep;
  }

  render(now: number, t: number) {
    let lens = 0.3;
    this.beams.forEach((beam, i) => {
      const state = laserState(this.trap, t, i);
      if (state.firing && !beam.firing) {
        beam.firedAt = now;
      }
      beam.firing = state.firing;
      const mesh = beam.mesh;
      if (state.firing) {
        const flash = now - beam.firedAt < LASER_FLASH ? 1.7 : 1;
        const flicker = 0.85 + Math.random() * 0.3;
        mesh.visible = true;
        mesh.scale.set(1, flicker * flash, flicker * flash);
        beam.material.opacity = 0.75 + Math.random() * 0.25;
        lens = 1;
      } else if (state.warning > 0) {
        // (a faint aiming line, blinking faster as it comes)
        const blink = Math.sin(now / (25 + 60 * (1 - state.warning))) > 0;
        mesh.visible = true;
        mesh.scale.set(1, 0.22, 0.22);
        beam.material.opacity = (blink ? 0.35 : 0.12) * (0.4 + state.warning);
        lens = Math.max(lens, blink ? 1 : 0.3);
      } else {
        mesh.visible = false;
      }
    });
    this.lensMaterial.color.copy(this.color).multiplyScalar(lens);
  }

  threat(o: Point2, d: Point2, eta: Eta, t: number): TrapCrossing | null {
    // (its beams on the way, as one: from the first to the last, dangerous if one is)
    let near: TrapCrossing | null = null;
    this.beams.forEach((beam, i) => {
      if (beam.z > KART_TOP) {
        return;
      }
      const distance = raySegment(o, d, beam.a, beam.b);
      const one =
        distance === null
          ? null
          : crossing(
              distance - LASER_REACH,
              distance + LASER_REACH,
              eta,
              t,
              (at) => laserState(this.trap, at, i).firing
            );
      if (one) {
        near = near
          ? {
              from: Math.min(near.from, one.from),
              to: Math.max(near.to, one.to),
              danger: near.danger || one.danger,
            }
          : one;
      }
    });
    return near;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }

  private middle(): Point2 {
    const { a, b } = this.trap;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }

  /** Sparks where the beam hit the kart */
  private sparks(now: number, racer: Racer, z: number) {
    const ground = this.fx.host.heightAt(racer.x, racer.y);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.02 + Math.random() * 0.03;
      this.fx.puffs.puff(
        now,
        "fire",
        [racer.x, -racer.y, ground + z],
        [Math.cos(a) * s, Math.sin(a) * s, 0.02 + Math.random() * 0.03],
        0.35 + Math.random() * 0.35,
        -0.0002,
        500
      );
    }
  }
}

// ---- Crusher ----

/**
 * A press dropping from the ceiling: its marking on the floor (hazard stripes) and
 * its lights flash red before it slams; down, the karts bump off it; then it rises
 */
/** The robot arms' orange, their joints' */
const ARM_ORANGE = "#e8771e";
const ARM_ORANGE_DARK = "#a84f12";

class Crusher implements Runner {
  private readonly root = new Group();
  private readonly head = new Group();
  private readonly lightMaterial: MeshBasicMaterial;
  private readonly marking: Mesh;
  private readonly markingMaterial: MeshBasicMaterial;
  private readonly shadow: Mesh;
  private readonly shadowMaterial: MeshBasicMaterial;
  private readonly floor: number;
  private stage: CrusherStage | null = null;

  constructor(
    private readonly trap: CrusherTrap,
    private readonly fx: TrapFx
  ) {
    const { x, y, width, depth } = trap;
    this.floor = trap.level ?? fx.host.heightAt(x, y);
    const turn = (-(trap.angle ?? 0) * Math.PI) / 180;
    const metal = trap.color ?? "#4a525c";

    // The head: a heavy plate, hazard stripes round its bottom and under it, its shaft
    const builder = new LowPolyBuilder(() => 0, 23);
    const thickness = 7;
    builder.box([0, 0, 1.6], width, depth, thickness, 0, metal);
    const shaft = Math.min(width, depth) * 0.32;
    builder.box([0, 0, thickness + 1.6], shaft + 4, shaft + 4, 2, 0, "#30363d");
    if (trap.arm) {
      Crusher.armPieces(builder, trap.arm, shaft, thickness);
    } else {
      builder.box([0, 0, thickness + 3.6], shaft, shaft, 46, 0, "#2a2f35");
    }
    const stripe = 4;
    const band = (
      from: [number, number],
      to: [number, number],
      sx: number,
      sy: number
    ) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const count = Math.max(1, Math.round(length / stripe));
      for (let i = 0; i < count; i++) {
        const p = (i + 0.5) / count;
        builder.box(
          [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p, 0],
          sx || length / count,
          sy || length / count,
          1.6,
          0,
          i % 2 === 0 ? "#e8c020" : "#1a1a1a"
        );
      }
    };
    const w = width / 2;
    const h = depth / 2;
    band([-w, -h], [w, -h], 0, 1.2);
    band([-w, h], [w, h], 0, 1.2);
    band([-w, -h], [-w, h], 1.2, 0);
    band([w, -h], [w, h], 1.2, 0);
    // (underneath: stripes across, seen coming from afar)
    const strips = Math.max(2, Math.round(width / 6));
    for (let i = 0; i < strips; i++) {
      const x0 = -w + (width * i) / strips;
      const x1 = -w + (width * (i + 1)) / strips;
      const color = i % 2 === 0 ? "#7a6614" : "#1b1d20";
      builder.tri([x0, -h, 0], [x0, h, 0], [x1, h, 0], color, true, true);
      builder.tri([x0, -h, 0], [x1, h, 0], [x1, -h, 0], color, true, true);
    }
    const headMesh = builder.mesh();
    if (headMesh) {
      this.head.add(headMesh);
    }
    // Its warning lights, at the corners underneath
    const red = new Color(1, 1, 1);
    const lights = [-1, 1].flatMap((sx) =>
      [-1, 1].map((sy) =>
        colorBox(3, 3, 1.4, red, sx * (w - 3), sy * (h - 3), -0.4)
      )
    );
    this.lightMaterial = new MeshBasicMaterial({ vertexColors: true });
    this.lightMaterial.userData["glow"] = true;
    this.head.add(new Mesh(merge(lights), this.lightMaterial));
    this.head.position.set(x, -y, this.floor + (trap.top ?? CRUSHER_TOP));
    this.head.rotation.z = turn;
    this.root.add(this.head);

    // On the floor: its marking, the shadow growing as it comes down
    this.markingMaterial = new MeshBasicMaterial({
      map: Crusher.markingTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.markingMaterial.userData["glow"] = true;
    this.marking = new Mesh(
      new PlaneGeometry(width + 6, depth + 6),
      this.markingMaterial
    );
    this.marking.position.set(x, -y, this.floor + 0.25);
    this.marking.rotation.z = turn;
    // A robot arm's column beside the road (standing: its arm slides down it)
    if (trap.arm) {
      const column = new LowPolyBuilder(() => 0, 29);
      Crusher.columnPieces(column, trap.arm, trap.top ?? CRUSHER_TOP);
      const columnMesh = column.mesh();
      if (columnMesh) {
        columnMesh.position.set(x, -y, this.floor);
        this.root.add(columnMesh);
      }
    }
    this.shadowMaterial = new MeshBasicMaterial({
      color: 0x00_00_00,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.shadow = new Mesh(
      new PlaneGeometry(width, depth),
      this.shadowMaterial
    );
    this.shadow.position.set(x, -y, this.floor + 0.35);
    this.shadow.rotation.z = turn;
    this.root.add(this.marking, this.shadow);
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const state = crusherState(this.trap, t);
    if (
      state.stage === "down" &&
      this.stage !== null &&
      this.stage !== "down"
    ) {
      this.slam(now, player);
    }
    this.stage = state.stage;
    if (state.height >= SQUASH_HEIGHT) {
      return;
    }
    const host = this.fx.host;
    const { trap } = this;
    for (const racer of racers) {
      const at = turnedInto([racer.x, racer.y], trap);
      if (
        !onRoadway(trap.level, racer.h) ||
        !inRect(at, trap, KART_MARGIN - 1) ||
        liftOver(trap.level, racer, host, now) > state.height
      ) {
        continue;
      }
      if (host.hit(racer, now)) {
        this.fx.squash(racer, now);
      }
      // (pushed out, not stuck in it)
      const out = exitPoints(at, trap, KART_MARGIN + 1)
        .filter(
          ([ex]) => !trap.rail || (ex - trap.x) * trap.rail < trap.width / 2
        )
        .map((point) => turnedBack(point, trap))
        .find(([ex, ey]) => !host.isWall(ex, ey));
      if (out) {
        racer.x = out[0];
        racer.y = out[1];
      }
    }
  }

  render(now: number, t: number) {
    const state = crusherState(this.trap, t);
    const top = this.trap.top ?? CRUSHER_TOP;
    this.head.position.z = this.floor + state.height;
    const alarm = state.stage === "warning" || state.stage === "falling";
    const blink = Math.floor(now / 90) % 2 === 0;
    let light = state.stage === "down" ? 0.6 : 0.15;
    if (alarm) {
      light = blink ? 1 : 0.25;
    }
    this.lightMaterial.color.setRGB(light, light * 0.15, light * 0.08);
    // The marking: red flashing while warning
    if (alarm) {
      this.markingMaterial.color.setRGB(
        1,
        blink ? 0.25 : 0.6,
        blink ? 0.2 : 0.5
      );
      this.markingMaterial.opacity = blink ? 1 : 0.75;
    } else {
      this.markingMaterial.color.setRGB(0.75, 0.75, 0.75);
      this.markingMaterial.opacity = 0.7;
    }
    // The shadow: bigger and darker as it comes down
    const low = 1 - state.height / top;
    const grow = alarm ? 0.55 + 0.45 * state.progress : 0.55 + 0.45 * low;
    this.shadow.scale.set(grow, grow, 1);
    this.shadowMaterial.opacity =
      0.2 + 0.5 * Math.max(low, alarm ? state.progress : 0);
  }

  blocks(racer: Racer, x: number, y: number, t: number): boolean {
    const { trap } = this;
    return (
      crusherState(trap, t).height < BLOCK_HEIGHT &&
      onRoadway(trap.level, racer.h) &&
      inRect(turnedInto([x, y], trap), trap, KART_MARGIN) &&
      !inRect(turnedInto([racer.x, racer.y], trap), trap, KART_MARGIN)
    );
  }

  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null {
    const { trap } = this;
    const span = onRoadway(trap.level, h)
      ? rayRect(turnedInto(o, trap), wayInto(d, trap), trap, KART_MARGIN + 2)
      : null;
    return span
      ? crossing(
          span[0],
          span[1],
          eta,
          t,
          (at) => crusherState(this.trap, at).height < BLOCK_HEIGHT
        )
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }

  /**
   * The robot arm's moving part (with the head): its beam from the head's shaft to
   * the column, a joint at each end, orange with a dark wrist (builder's frame: the
   * head's middle, y up the map's -y)
   */
  private static armPieces(
    builder: LowPolyBuilder,
    arm: NonNullable<CrusherTrap["arm"]>,
    shaft: number,
    thickness: number
  ) {
    const cx = arm.dx * arm.reach;
    const cy = -arm.dy * arm.reach;
    const angle = Math.atan2(cy, cx);
    const z = thickness + 3.6;
    // (the wrist over the head, the beam, its joint on the column)
    builder.box([0, 0, z], shaft + 2, shaft + 2, 5, 0, "#2a2f35");
    const length = Math.hypot(cx, cy);
    builder.box([cx / 2, cy / 2, z + 5], length, 5, 4.5, angle, ARM_ORANGE);
    builder.box(
      [cx / 2, cy / 2, z + 9.5],
      length * 0.7,
      1.4,
      1,
      angle,
      "#1a1a1a"
    );
    builder.box([0, 0, z + 4], 7, 7, 7, angle, ARM_ORANGE_DARK);
    builder.box([cx, cy, z + 3], 8, 8, 9, angle, ARM_ORANGE_DARK);
  }

  /** The robot arm's column and its foot (standing, the head's floor at z 0) */
  private static columnPieces(
    builder: LowPolyBuilder,
    arm: NonNullable<CrusherTrap["arm"]>,
    top: number
  ) {
    const cx = arm.dx * arm.reach;
    const cy = -arm.dy * arm.reach;
    const angle = Math.atan2(cy, cx);
    builder.box([cx, cy, 0], 14, 14, 3, angle, "#30363d");
    builder.box([cx, cy, 3], 10, 10, 2, angle, "#e8c020");
    builder.box([cx, cy, 5], 6, 6, top + 18, angle, ARM_ORANGE);
    builder.box([cx, cy, top + 23], 8, 8, 4, angle, ARM_ORANGE_DARK);
  }

  private slam(now: number, player: Racer) {
    const { x, y, width, depth } = this.trap;
    this.fx.impact(now, x, y, SHAKE_POWER);
    this.fx.soundAt("slam", x, y, player);
    const w = width / 2 + 2;
    const h = depth / 2 + 2;
    for (let i = 0; i < 10; i++) {
      const side = i % 4;
      const p = Math.random() * 2 - 1;
      const sign = side % 2 === 0 ? -1 : 1;
      const px = side < 2 ? p * w : sign * w;
      const py = side < 2 ? sign * h : p * h;
      const length = Math.hypot(px, py) || 1;
      this.fx.puffs.puff(
        now,
        "smoke",
        [x + px, -(y + py), this.floor + 2],
        [(px / length) * 0.03, -(py / length) * 0.03, 0.006],
        3 + Math.random() * 2,
        0.006,
        900
      );
    }
  }

  /** Hazard stripes round the footprint (a frame), a faint grid inside */
  private static markingTexture(): CanvasTexture {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "rgba(10, 10, 12, 0.35)";
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "rgba(255, 200, 40, 0.25)";
      for (let i = 12; i < size - 8; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 8);
        ctx.lineTo(i + 0.5, size - 8);
        ctx.moveTo(8, i + 0.5);
        ctx.lineTo(size - 8, i + 0.5);
        ctx.stroke();
      }
      for (let i = -size; i < size * 2; i += 8) {
        ctx.fillStyle = "#f0c418";
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 4, 0);
        ctx.lineTo(i + 4 - size, size);
        ctx.lineTo(i - size, size);
        ctx.fill();
      }
      // (only the frame keeps the stripes)
      ctx.clearRect(6, 6, size - 12, size - 12);
      ctx.fillStyle = "rgba(10, 10, 12, 0.35)";
      ctx.fillRect(6, 6, size - 12, size - 12);
      ctx.strokeStyle = "rgba(255, 200, 40, 0.25)";
      for (let i = 14; i < size - 6; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 6);
        ctx.lineTo(i + 0.5, size - 6);
        ctx.moveTo(6, i + 0.5);
        ctx.lineTo(size - 6, i + 0.5);
        ctx.stroke();
      }
    }
    const texture = new CanvasTexture(canvas);
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    return texture;
  }
}

// ---- Electric plate ----

/** A floor plate crackling before it sparks: the karts on it while it does are shocked */
class Arc implements Runner {
  private readonly root = new Group();
  private readonly ringMaterial: MeshBasicMaterial;
  private readonly glowMaterial: MeshBasicMaterial;
  private readonly bolts: LineSegments;
  private readonly boltMaterial: LineBasicMaterial;
  private readonly positions: Float32Array;
  private readonly color: Color;
  private readonly floor: number;
  private refreshedAt = 0;
  /** The karts in the welding sparks now: their speed as they came in */
  private readonly slowedFrom = new Map<Racer, number>();

  constructor(
    private readonly trap: ArcTrap,
    private readonly fx: TrapFx
  ) {
    const { x, y, radius } = trap;
    this.floor = trap.level ?? fx.host.heightAt(x, y);
    this.color = new Color(trap.color ?? "#6ad8ff");
    const plate = new Mesh(
      new CircleGeometry(radius, 8),
      new MeshBasicMaterial({ color: 0x1c_22_28 })
    );
    plate.position.set(x, -y, this.floor + 0.2);
    this.ringMaterial = new MeshBasicMaterial({ color: this.color });
    this.ringMaterial.userData["glow"] = true;
    const ring = new Mesh(
      new RingGeometry(radius * 0.82, radius, 8),
      this.ringMaterial
    );
    ring.position.set(x, -y, this.floor + 0.3);
    this.glowMaterial = new MeshBasicMaterial({
      color: this.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const glow = new Mesh(new CircleGeometry(radius, 8), this.glowMaterial);
    glow.position.set(x, -y, this.floor + 0.4);
    this.positions = new Float32Array(
      ARC_BOLTS * (ARC_BOLT_POINTS - 1) * 2 * 3
    );
    const geometry = new BufferGeometry();
    const attribute = new BufferAttribute(this.positions, 3);
    attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", attribute);
    this.boltMaterial = new LineBasicMaterial({
      color: this.color.clone().lerp(new Color(1, 1, 1), 0.6),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.bolts = new LineSegments(geometry, this.boltMaterial);
    this.bolts.frustumCulled = false;
    this.bolts.visible = false;
    this.root.add(plate, ring, glow, this.bolts);
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    // (a kart out of the sparks: slowed afresh next time)
    for (const racer of this.slowedFrom.keys()) {
      if (
        Math.hypot(racer.x - this.trap.x, racer.y - this.trap.y) >=
        this.trap.radius + 2
      ) {
        this.slowedFrom.delete(racer);
      }
    }
    if (!this.state(t).firing) {
      return;
    }
    const host = this.fx.host;
    const slow = this.trap.slow;
    for (const racer of racers) {
      if (
        Math.hypot(racer.x - this.trap.x, racer.y - this.trap.y) >=
          this.trap.radius - 1 ||
        !onRoadway(this.trap.level, racer.h) ||
        liftOver(this.trap.level, racer, host, now) >= ARC_CLEAR
      ) {
        continue;
      }
      if (slow === undefined) {
        if (host.hit(racer, now)) {
          this.fx.soundAt("zap", racer.x, racer.y, player);
        }
        continue;
      }
      // (the welding sparks: slowed down, its own speed's floor kept)
      const floor =
        (this.slowedFrom.get(racer) ?? racer.speed) * ARC_SLOW_FLOOR;
      if (!this.slowedFrom.has(racer)) {
        this.slowedFrom.set(racer, racer.speed);
        this.fx.soundAt("zap", racer.x, racer.y, player);
      }
      racer.speed = Math.max(Math.min(racer.speed, floor), racer.speed * slow);
    }
  }

  render(now: number, t: number) {
    const state = this.state(t);
    if (state.firing) {
      this.glowMaterial.opacity = 0.35 + Math.random() * 0.25;
      this.ringMaterial.color.copy(this.color);
      this.refreshBolts(now, 1, 6);
      if (this.trap.slow !== undefined) {
        this.spray(now, 3);
      }
    } else if (state.warning > 0) {
      // (crackles now and then, more as it comes)
      const blink = Math.sin(now / (30 + 70 * (1 - state.warning))) > 0;
      this.glowMaterial.opacity = blink ? 0.12 + 0.15 * state.warning : 0.04;
      this.ringMaterial.color.copy(this.color).multiplyScalar(blink ? 1 : 0.35);
      this.refreshBolts(now, state.warning * 0.5, 2.5);
    } else {
      this.glowMaterial.opacity = 0;
      this.ringMaterial.color.copy(this.color).multiplyScalar(0.3);
      this.bolts.visible = false;
    }
  }

  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null {
    if (!onRoadway(this.trap.level, h)) {
      return null;
    }
    const span = rayCircle(
      o,
      d,
      [this.trap.x, this.trap.y],
      this.trap.radius + 3
    );
    return span
      ? crossing(span[0], span[1], eta, t, (at) => this.state(at).firing)
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }

  private state(t: number) {
    const { period, on, phase } = this.trap;
    return firingState(t, period, on, phase ?? 0, ARC_WARN);
  }

  /**
   * The welding sparks spraying out of the plate (the traps' prepared glowing puffs,
   * "fire": no material of their own), `count` every ARC_SPRAY ms: the 1-px bolts
   * alone were hardly seen (2026-12-22)
   */
  private spray(now: number, count: number) {
    if (now - this.sprayedAt < ARC_SPRAY) {
      return;
    }
    this.sprayedAt = now;
    const { x, y, radius } = this.trap;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * radius * 0.35;
      const s = 0.015 + Math.random() * 0.04;
      this.fx.puffs.puff(
        now,
        "fire",
        [x + Math.cos(a) * r, -y + Math.sin(a) * r, this.floor + 1.5],
        [Math.cos(a) * s, Math.sin(a) * s, 0.03 + Math.random() * 0.05],
        0.35 + Math.random() * 0.4,
        -0.0003,
        420 + Math.random() * 260
      );
    }
  }

  private sprayedAt = -Infinity;

  /** New zigzag bolts now and then (a share of them shown), up to `height` */
  private refreshBolts(now: number, share: number, height: number) {
    if (now - this.refreshedAt < ARC_REFRESH) {
      return;
    }
    this.refreshedAt = now;
    const { x, y, radius } = this.trap;
    const positions = this.positions;
    let shown = 0;
    let k = 0;
    for (let b = 0; b < ARC_BOLTS; b++) {
      const show = Math.random() < share;
      const a0 = Math.random() * Math.PI * 2;
      const a1 = a0 + (Math.random() - 0.5) * 2.5;
      const r0 = Math.random() * radius * 0.4;
      const r1 = radius * (0.6 + Math.random() * 0.4);
      let px = x + Math.cos(a0) * r0;
      let py = -y + Math.sin(a0) * r0;
      let pz = this.floor + 0.5;
      for (let s = 1; s < ARC_BOLT_POINTS; s++) {
        const p = s / (ARC_BOLT_POINTS - 1);
        const nx =
          x +
          Math.cos(a0 + (a1 - a0) * p) * (r0 + (r1 - r0) * p) +
          (Math.random() - 0.5) * 3;
        const ny =
          -y +
          Math.sin(a0 + (a1 - a0) * p) * (r0 + (r1 - r0) * p) +
          (Math.random() - 0.5) * 3;
        const nz =
          this.floor + 0.5 + Math.sin(p * Math.PI) * height * Math.random();
        const z0 = show ? pz : -1000;
        const z1 = show ? nz : -1000;
        positions.set([px, py, z0, nx, ny, z1], k);
        k += 6;
        px = nx;
        py = ny;
        pz = nz;
      }
      if (show) {
        shown++;
      }
    }
    this.bolts.geometry.getAttribute("position").needsUpdate = true;
    this.bolts.visible = shown > 0;
  }
}

// ---- A walker ----

/**
 * A figure walking to and fro (trap.ts walkerState: the gala's waiters), drawn with the
 * island's model of it (TrapHost.figure) in the traps' vertex-coloured material (the
 * ladle's: no pipeline of its own); a soft obstacle: a kart bumping into it loses a
 * little speed (once per bump), the figure staggers aside, leaning away from it
 */
class Walker implements Runner {
  private readonly root = new Group();
  private readonly body: Mesh | null = null;
  private readonly radius: number;
  /** The karts against it now (bumped once each time they come) */
  private readonly touching = new Set<Racer>();
  /** Its last stagger: when (ms, `now`), away from where (unit, map) */
  private staggerAt = -Infinity;
  private away: [number, number] = [0, 1];

  constructor(
    private readonly trap: WalkerTrap,
    private readonly fx: TrapFx
  ) {
    this.radius = trap.radius ?? WALKER_RADIUS;
    const figure = fx.host.figure?.(trap.figure ?? "waiter");
    if (figure) {
      const material = new MeshBasicMaterial({
        vertexColors: true,
        side: DoubleSide,
      });
      // (indoors, its light already in its colours: the night leaves it as it is)
      material.userData["glow"] = true;
      this.body = new Mesh(figure.geometry, material);
      this.body.scale.setScalar(figure.scale);
      this.root.add(this.body);
    }
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const state = walkerState(this.trap, t);
    const host = this.fx.host;
    for (const racer of racers) {
      const dx = racer.x - state.x;
      const dy = racer.y - state.y;
      const d = Math.hypot(dx, dy);
      if (d >= this.radius + KART_HALF || !host.active(racer)) {
        this.touching.delete(racer);
        continue;
      }
      if (this.touching.has(racer) || liftOf(racer, host, now) >= KART_TOP) {
        continue;
      }
      // (bumped: a little slower, the figure staggers away from the kart)
      this.touching.add(racer);
      racer.speed *= WALKER_SLOW;
      this.staggerAt = now;
      this.away = d > 0.01 ? [-dx / d, -dy / d] : [state.dx, state.dy];
      this.fx.soundAt("boing", state.x, state.y, player);
    }
  }

  render(now: number, t: number) {
    const state = walkerState(this.trap, t);
    const since = now - this.staggerAt;
    // (a stagger: pushed aside, leaning, back upright)
    const p = since < WALKER_STAGGER ? 1 - since / WALKER_STAGGER : 0;
    const push = Math.sin(p * Math.PI) * 5;
    const x = state.x + this.away[0] * push;
    const y = state.y + this.away[1] * push;
    this.root.position.set(x, -y, this.fx.host.heightAt(x, y));
    // (its front +y toward its way; world y the map's -y)
    this.root.rotation.set(0, 0, Math.atan2(state.dx, state.dy) + Math.PI);
    const lean = Math.sin(p * Math.PI * 3) * p * 0.5;
    if (this.body) {
      this.body.rotation.set(lean, 0, 0);
      // (a step: a little bob while it walks)
      this.body.position.z = state.moving
        ? Math.abs(Math.sin(t / 140)) * 0.6
        : 0;
    }
  }

  threat(): TrapCrossing | null {
    // (a soft obstacle: the AIs go on, a bump costs them little)
    return null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }
}

// ---- Snowballs ----

/** Burst: puffs of snow thrown out (few: mobiles), how long they fly (ms) */
const SNOW_PUFFS = 6;
const SNOW_PUFF_LIFE = 700;

/**
 * Snowballs rolling down a slope (trap.ts rollSnowball): one low-poly ball drawn as
 * many times as there are rolling (an instanced mesh), turning as it rolls, bursting
 * in a puff of snow; a kart in their way is spun out (the game's hit, as an object's)
 */
class Snowballs implements Runner {
  private readonly balls: Snowball[] = [];
  private readonly mesh: InstancedMesh;
  /** Its shadow on the snow (white on white: the shadow shows it coming) */
  private readonly shadow: InstancedMesh;
  private readonly flat = new Quaternion();
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly scale = new Vector3();
  private readonly axis = new Vector3();
  private lastT = 0;

  constructor(
    private readonly trap: SnowballTrap,
    private readonly fx: TrapFx
  ) {
    // A snowball of radius 1: flat-shaded snow, a few lumps showing it turn
    // (a little bluer than the snow it rolls on, its lumps of packed ice-grey: it
    // stands out on the piste and shows it turn)
    const b = new LowPolyBuilder(() => 0, 21);
    b.blob([0, 0, 0], 1, 1, "#e2ecf6", 0.16);
    b.blob([0.62, 0.2, 0.55], 0.42, 0.42, "#9fb3ca", 0.2);
    b.blob([-0.5, -0.45, -0.5], 0.38, 0.38, "#aabdd2", 0.2);
    b.blob([-0.3, 0.7, 0.1], 0.34, 0.34, "#a4b8ce", 0.2);
    const geometry = b.mesh()?.geometry ?? new BufferGeometry();
    this.mesh = new InstancedMesh(
      geometry,
      new MeshBasicMaterial({ vertexColors: true }),
      SNOWBALL_MAX_ACTIVE
    );
    this.mesh.count = 0;
    // (they roll far from their start: never culled as a whole)
    this.mesh.frustumCulled = false;
    fx.scene.add(this.mesh);
    this.shadow = new InstancedMesh(
      new CircleGeometry(1, 12),
      new MeshBasicMaterial({
        color: "#3a4a66",
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      }),
      SNOWBALL_MAX_ACTIVE
    );
    this.shadow.count = 0;
    this.shadow.frustumCulled = false;
    fx.scene.add(this.shadow);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const host = this.fx.host;
    // (its clock set back: the island's, a race starting there)
    this.lastT = Math.min(this.lastT, t);
    const launched = snowballsLaunched(this.trap, this.lastT, t).length;
    for (let k = 0; k < launched; k++) {
      if (this.balls.length < SNOWBALL_MAX_ACTIVE) {
        this.balls.push(launchSnowball(this.trap, host.heightAt));
      }
    }
    this.lastT = t;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      let end: string | null = rollSnowball(
        ball,
        this.trap,
        host.heightAt,
        host.isWall
      );
      for (const racer of racers) {
        if (
          snowballHits(ball, racer.x, racer.y, liftOf(racer, host, now)) &&
          host.hit(racer, now)
        ) {
          end = "kart";
        }
      }
      if (end) {
        this.burst(now, ball, player);
        this.balls.splice(i, 1);
      }
    }
  }

  render() {
    const host = this.fx.host;
    this.balls.forEach((ball, i) => {
      const ground = host.heightAt(ball.x, ball.y);
      this.position.set(ball.x, -ball.y, ground + ball.radius * 0.85);
      // (rolling round the horizontal axis across its way)
      this.axis.set(ball.vy, ball.vx, 0);
      if (this.axis.lengthSq() > 0) {
        this.axis.normalize();
        this.rotation.setFromAxisAngle(this.axis, ball.spin);
      }
      this.scale.setScalar(ball.radius);
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.mesh.setMatrixAt(i, this.matrix);
      // (its shadow on the ground, a little wider than the ball)
      this.position.set(ball.x, -ball.y, ground + 0.3);
      this.scale.setScalar(ball.radius * 1.15);
      this.matrix.compose(this.position, this.flat, this.scale);
      this.shadow.setMatrixAt(i, this.matrix);
    });
    this.mesh.count = this.balls.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.shadow.count = this.balls.length;
    this.shadow.instanceMatrix.needsUpdate = true;
  }

  threat(): TrapCrossing | null {
    // (the AIs drive on: hit now and then, never held up)
    return null;
  }

  dispose() {
    for (const mesh of [this.mesh, this.shadow]) {
      this.fx.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    }
  }

  /** A puff of snow where it ends */
  private burst(now: number, ball: Snowball, player: Racer) {
    const z = this.fx.host.heightAt(ball.x, ball.y) + ball.radius * 0.6;
    this.fx.soundAt("slam", ball.x, ball.y, player);
    for (let i = 0; i < SNOW_PUFFS; i++) {
      const a = (i / SNOW_PUFFS) * Math.PI * 2;
      const v = 0.02 + 0.004 * ball.radius;
      this.fx.puffs.puff(
        now,
        "snow",
        [ball.x, -ball.y, z],
        [Math.cos(a) * v, Math.sin(a) * v, 0.025],
        ball.radius * 0.45,
        -0.0004,
        SNOW_PUFF_LIFE
      );
    }
  }
}
