import { Driver } from "./driver";
import { RacerItem } from "./racerItem";
import {
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Vector2,
} from "three";
import { Checkpoint } from "./checkpoint";
import { DEFAULT_HITBOX } from "../world/hitbox";
import { PowerId } from "./power";

/** State of an AI driver */
export interface AiState {
  /** Index of the racing line point the kart is at */
  lineIndex: number;
  /** Lateral offset from the racing line (map pixels), so the karts spread out */
  offset: number;
  /** 0..1, fraction of its top speed the kart drives at */
  skill: number;
  /** Physics ticks spent (almost) still: stuck against a wall */
  stuckTicks: number;
  /** Physics ticks left to back up after being stuck */
  recoverTicks: number;
  /**
   * Pace (around 1) from the gap to the player: a bit slower far ahead, a bit quicker
   * far behind (the race stays close). Default 1.
   */
  pace?: number;
  /**
   * Over its top speed (around 1; 200cc only: an AI behind the player, ai/top-class.ts
   * stretchFor). Default 1.
   */
  stretch?: number;
  /**
   * A drift: the side the jump key is held for (1 left, -1 right; 0 or none: no
   * drift), the ticks since the hop
   */
  drift?: number;
  driftTicks?: number;
  /** The last corner (LineShape.corners) it chose to drift in or not */
  corner?: number;
  /** Its dice (drifting a corner or not), rolled from this */
  seed?: number;
  /** Ticks left to get away from a wall just hit head-on */
  hitTicks?: number;
  /** Ticks left to come back to the line after a wall (aiming close ahead on it) */
  rejoinTicks?: number;
  /**
   * Its shift from the line instead of `offset` (map px, the same way), as far as
   * asked: a conveyor belt's fast lane picked (hub-lanes.ts); none: its offset
   */
  lane?: number;
}

export const ROTATION_BASE_RATIO = 0.5;
export const ROTATION_SPEED_RATIO = 12;
export const ROTATION_HAND_BASE_RATIO = 1;
export const ROTATION_HANDLING_RATIO = 3;
export const DRIFT_BASE_RATIO = 0.8;
export const DRIFT_TRACTION_RATIO = 6;
export const COUNTER_DRIFT_BASE_RATIO = 0.2;
export const COUNTER_DRIFT_TRACTION_RATIO = 18;
export const DRIFT_MIN_SPEED = 0.5;
/** Mini-turbo charged by drifting long: blue sparks after this time (ms), red after */
export const DRIFT_BLUE_TIME = 1200;
export const DRIFT_RED_TIME = 2400;
/** Gravity (world units per tick²) of the karts in the air */
export const GRAVITY = 0.022;
/** Ground falling away by more than this under the free fall (per tick): take-off */
export const TAKE_OFF_GAP = 0.05;
/** Highest vertical speed taken from a slope (per tick) */
export const MAX_RISE = 0.6;
/**
 * Trick: the jump key pressed this soon after the take-off (or the hop began this soon
 * before it), with at least this many ticks in the air: a boost on landing
 */
export const TRICK_WINDOW = 250;
export const TRICK_MIN_AIR_TICKS = 8;
export const TRICK_BOOST = { boost: 1.5, time: 900 };
/** Fire hops: each hop during a mini-turbo lengthens it (ms), a few times */
export const FIRE_HOP_EXTEND = 160;
export const FIRE_HOP_MAX = 5;
/** Mini-turbos by level (DriftFire): speed factor and duration (ms) */
export const DRIFT_TURBOS: Record<number, { boost: number; time: number }> = {
  1: { boost: 1.55, time: 950 },
  2: { boost: 1.8, time: 1250 },
};
/** A short hop (quick enough to chain them: fire hops) */
export const JUMP_HEIGHT = 1.3;
export const JUMP_UP_TIME = 80;
export const JUMP_DOWN_START = 90;
export const JUMP_DURATION = 171;
/** Fall into the water: the kart sinks, then is fished out and dropped on the road */
export const FALL_SINK_TIME = 600;
export const FALL_SINK_DEPTH = 12;
export const FALL_DROP_HEIGHT = 14;
/** Fished out: the kart comes down over this time before the end of the delay */
export const FALL_DROP_TIME = 500;

export enum RotateDirection {
  front,
  left,
  right,
}

export enum MoveAction {
  no_move,
  go_forward,
  go_backward,
  turn_left,
  turn_right,
  no_turn,
  jump,
  object,
  /** Both pedals: holds the speed down to turn tighter */
  brake_turn,
  /** Sous l'eau : pique vers le fond (hub/progression/dive.ts) */
  dive,
}

/** What a kart's driver does in a tick */
export type DriveActions = Partial<Record<MoveAction, boolean>> & {
  /**
   * A stick's steering (-1 full left … 1 full right), as far as it is pushed; none:
   * the keys, all or nothing (turn_left, turn_right)
   */
  steer?: number;
};

export enum RacerStatus {
  normal,
  drifting,
  jumping,
}

export enum DriftFire {
  none,
  blue,
  red,
}

export const RACER_PICS = {
  SEE_LEFT: new Vector2(1, 0),
  TURN_LEFT: new Vector2(1, 0),
  SEE_RIGHT: new Vector2(3, 0),
  TURN_RIGHT: new Vector2(3, 0),
  GO_FORWARD: new Vector2(2, 0),
  DRIFT_LEFT_SMOKE: new Vector2(0, 1),
  DRIFT_LEFT_SMOKE2: new Vector2(1, 1),
  DRIFT_LEFT_SMOKE3: new Vector2(2, 1),
  DRIFT_LEFT_BLUE: new Vector2(0, 2),
  DRIFT_LEFT_BLUE2: new Vector2(1, 2),
  DRIFT_LEFT_BLUE3: new Vector2(2, 2),
  DRIFT_LEFT_RED: new Vector2(0, 3),
  DRIFT_LEFT_RED2: new Vector2(1, 3),
  DRIFT_LEFT_RED3: new Vector2(2, 3),
  DRIFT_RIGHT_SMOKE: new Vector2(3, 1),
  DRIFT_RIGHT_SMOKE2: new Vector2(4, 1),
  DRIFT_RIGHT_SMOKE3: new Vector2(5, 1),
  DRIFT_RIGHT_BLUE: new Vector2(3, 2),
  DRIFT_RIGHT_BLUE2: new Vector2(4, 2),
  DRIFT_RIGHT_BLUE3: new Vector2(5, 2),
  DRIFT_RIGHT_RED: new Vector2(3, 3),
  DRIFT_RIGHT_RED2: new Vector2(4, 3),
  DRIFT_RIGHT_RED3: new Vector2(5, 3),
};

/** The drift frames: by side, fire, then shaking frame */
export const DRIFT_PICS: Record<
  RotateDirection.left | RotateDirection.right,
  Record<DriftFire, Vector2[]>
> = {
  [RotateDirection.left]: {
    [DriftFire.none]: [
      RACER_PICS.DRIFT_LEFT_SMOKE,
      RACER_PICS.DRIFT_LEFT_SMOKE2,
      RACER_PICS.DRIFT_LEFT_SMOKE3,
    ],
    [DriftFire.red]: [
      RACER_PICS.DRIFT_LEFT_RED,
      RACER_PICS.DRIFT_LEFT_RED2,
      RACER_PICS.DRIFT_LEFT_RED3,
    ],
    [DriftFire.blue]: [
      RACER_PICS.DRIFT_LEFT_BLUE,
      RACER_PICS.DRIFT_LEFT_BLUE2,
      RACER_PICS.DRIFT_LEFT_BLUE3,
    ],
  },
  [RotateDirection.right]: {
    [DriftFire.none]: [
      RACER_PICS.DRIFT_RIGHT_SMOKE,
      RACER_PICS.DRIFT_RIGHT_SMOKE2,
      RACER_PICS.DRIFT_RIGHT_SMOKE3,
    ],
    [DriftFire.red]: [
      RACER_PICS.DRIFT_RIGHT_RED,
      RACER_PICS.DRIFT_RIGHT_RED2,
      RACER_PICS.DRIFT_RIGHT_RED3,
    ],
    [DriftFire.blue]: [
      RACER_PICS.DRIFT_RIGHT_BLUE,
      RACER_PICS.DRIFT_RIGHT_BLUE2,
      RACER_PICS.DRIFT_RIGHT_BLUE3,
    ],
  },
};

/** An AI drifting shows its drift (smoke, sparks) seen from behind within this angle */
export const OPPONENT_DRIFT_VIEW = 50;

/**
 * An AI drifting, seen from behind (`relative`: its heading to the camera's, degrees):
 * its drift's frame (smoke, then sparks: `fire`), as the player's, shaking with the
 * physics `ticks`; null: its usual view. A frame of its sprite sheet: no particle, at
 * no cost on a phone.
 */
export function opponentDriftPic(
  racer: Racer,
  relative: number,
  now: number,
  fire: DriftFire,
  ticks: number
): Vector2 | null {
  const side = racer.driftDirection;
  if (
    racer.status !== RacerStatus.drifting ||
    racer.spinUntil > now ||
    Math.abs(relative) > OPPONENT_DRIFT_VIEW ||
    (side !== RotateDirection.left && side !== RotateDirection.right)
  ) {
    return null;
  }
  return DRIFT_PICS[side][fire][Math.floor((ticks % 9) / 3)];
}

/**
 * The 32 views of the menu's turntable (rows 4 to 7, 8 per row), every 11.25°: 0 from
 * the front, 16 from behind; above 16 the kart turns left, below it turns right
 * (20 and 12: the diagonals, as the race's TURN_LEFT and TURN_RIGHT frames).
 */
export const TURNTABLE_VIEWS = 32;
export const REAR_VIEW = 16;
export const TURNTABLE_PICS = Array.from(
  { length: TURNTABLE_VIEWS },
  (_, i) => new Vector2(i % 8, 4 + Math.floor(i / 8))
);

/**
 * The view of a kart seen from behind at this angle (degrees, > 0: it heads to the
 * left of the camera): the race frames straight and on the diagonals, the turntable
 * between them and beyond (side, front...). Without turntable: the 3 race frames.
 */
export function viewPic(relative: number, turntable: number): Vector2 {
  const step = 360 / TURNTABLE_VIEWS;
  if (turntable < TURNTABLE_VIEWS) {
    if (relative > 25) {
      return RACER_PICS.TURN_LEFT;
    }
    return relative < -25 ? RACER_PICS.TURN_RIGHT : RACER_PICS.GO_FORWARD;
  }
  const offset = Math.round(relative / step);
  if (offset === 0) {
    return RACER_PICS.GO_FORWARD;
  }
  if (offset === 4) {
    return RACER_PICS.TURN_LEFT;
  }
  if (offset === -4) {
    return RACER_PICS.TURN_RIGHT;
  }
  const index =
    (((REAR_VIEW + offset) % TURNTABLE_VIEWS) + TURNTABLE_VIEWS) %
    TURNTABLE_VIEWS;
  return TURNTABLE_PICS[index];
}

export interface Design {
  material: MeshBasicMaterial;
  geometry: PlaneGeometry;
  plane: Mesh;
  obj: Object3D;
}

export class Racer {
  driver: Driver;
  /** Shown in the standings (the driver's name, numbered when it is used twice) */
  name: string;
  /** null: the player */
  ai: AiState | null;
  /** Color multiplied with the sprite (a driver used twice), null: none */
  tint: number | null;
  /** Race time when it crossed the finish line of the last lap (ms), null: racing */
  finishTime: number | null;
  /**
   * Its vehicle's model as its 3D kart shows it (kart, drakkar, carotte: its engine's
   * sound), undefined: not shown in 3D (the player's garage one, else a kart)
   */
  vehicle?: string;

  /** State at the previous physics tick, for the interpolated rendering */
  prevX: number;
  prevY: number;
  prevRotation: number;
  x: number;
  y: number;
  z: number;

  rotation: number;
  /**
   * Direction the kart moves to (degrees): follows the rotation at once on a dry
   * ground, with a delay on a slippery one
   */
  heading: number;
  angle: number;

  driftDirection: RotateDirection;

  accelerationLevel: number;
  speed: number;
  ground: number;
  groundBeforeJump: number;
  zBeforeJump: number;

  fps: number;

  status: number;
  driftingTime: number;

  canJump: boolean;
  /** performance.now() at the jump, -1 when not jumping */
  jumpStart: number;
  /** performance.now() when it fell into the water, -1 when not fallen */
  fallStart: number;
  /** Fished out: put back on the road (the fall's second half) */
  respawned: boolean;
  /**
   * How deep it has sunk into the water (the island's depth shares: 0 dry, the
   * shallows' limit 1; it sinks to the water's depth, slower the faster it goes,
   * RacerService.sink): over DROWN_SHARE, the water closes over it
   */
  sunk: number;
  /** It floats on the water now (the amphibious kart: hub/progression/amphibious.ts) */
  floats: boolean;
  /** Its studded tyres bite the ice under it (hub/progression/studs.ts) */
  studs: boolean;
  /**
   * Under its glider's sail (hub/progression/glider.ts): its vertical speed this tick
   * (px), in place of the fall's; null: no sail open
   */
  glideVz: number | null;
  /** En vol, ses roues en hélices (hub/progression/flight.ts) : les gaz l'emmènent */
  rotors: boolean;
  /** The grip its ground leaves it (1: all of it; a boss's slime: hardly any) */
  slick: number;
  /** Last position on the ground (not in the water), map pixels */
  lastDryX: number;
  lastDryY: number;
  rotateDirection: RotateDirection;

  bonus: number;
  bonusTimeout: number;
  /**
   * A conveyor belt's lane under it (hub-lanes.ts), eased: over 1 its speed carried
   * that much faster, under 1 its top speed held down; none: 1
   */
  belt?: number;
  /**
   * The Peinture's floor under it (engine/arena/paint.ts), eased: over 1 its team's
   * colour carrying it faster, under 1 the rivals' holding its top speed down; none: 1
   */
  paint?: number;
  /** Sa marche arrière, part de sa vitesse de pointe (Destruction) ; absente : 0,3 */
  reverse?: number;
  /**
   * Sa taille (hub/progression/shrink.ts) : 1, ou moins quand il a rapetissé ; sa
   * vitesse de pointe et ses bonds la suivent ; absente : 1
   */
  size?: number;
  /** La course des vagues : sa jauge de puissance, en vitesse de pointe (1 : vide) */
  surge?: number;
  /**
   * L'allure que lui donnent les talents (race/talents.ts), en vitesse de pointe : Luna
   * Star sous les étoiles, un kart dans l'ombre de Dark Bald ; aucun : 1
   */
  aura?: number;
  /** Son moteur emballé à l'arrêt, de 0 à 1 : la jauge du départ (race/start-gauge.ts) */
  rev?: number;

  design: Design;

  points: number;
  /** Counted for the challenges: falls into the water, walls hit, drift boosts */
  falls: number;
  wallHits: number;
  /** Steps spent scraping along a wall (heard: hub/sounds/kart-sounds.ts) */
  scrapes: number;
  miniTurbos: number;
  /** Blocked by a wall at the last tick (a hit counts once) */
  againstWall: boolean;
  /** Both pedals held: turns tighter */
  braking: boolean;
  /** The jump key was held at the last tick: a new hop needs a new press */
  jumpHeld: boolean;
  /** A drift's mini-turbo runs until then (ms, performance.now): hops lengthen it */
  turboUntil: number;
  /** Hops done during this mini-turbo (fire hops) */
  fireHops: number;
  /** Ticks spent in another kart's slipstream (a boost once full) */
  draftTicks: number;
  /**
   * Height (world units) and vertical speed (per tick): the kart follows the ground,
   * and takes off when it falls away faster than gravity (the top of a ramp, a bank,
   * the edge of a bridge): it flies on with its speed until it lands
   */
  h: number;
  prevH: number;
  /** Its part of `h` from a city's sidewalk (px): climbed step by step */
  curb: number;
  vz: number;
  airborne: boolean;
  /** Ticks in the air (this flight) */
  airTicks: number;
  /** A trick was done at the take-off (jump key at the right time): boost on landing */
  trick: boolean;
  /** When the trick began (ms, performance.now), for its spin */
  trickStart: number;
  /** Les figures réussies (un rond au stick, fini avant le sol : race/figure.ts) */
  figures: number;
  /** Sa figure en cours (0 : aucune … 1 finie), son côté, un tonneau ou une vrille */
  figure: number;
  figureSide: number;
  figureRoll: boolean;
  /** Réussies dans ce saut ; les pas avant qu'une autre redonne un turbo en vol */
  figureRow: number;
  figureRest: number;
  /** The object held (item boxes), its uses left, until when it is still drawn (ms) */
  power: PowerId | null;
  powerUses: number;
  /** Its object already kept once after its use (Hat Trick's talent: race/talents.ts) */
  powerKept = false;
  powerRollUntil: number;
  /** An AI uses its object from then (ms) */
  powerUseAt: number;
  /** Hit: spins out until then (ms); shielded, poisoned (blurred view), until then */
  spinUntil: number;
  /** After a hit: nothing can hit it again until then (ms), it blinks */
  safeUntil: number;
  shieldUntil: number;
  poisonUntil: number;
  /**
   * A heavy hit (models/flip.ts): its somersault began then (ms; -1: a plain spin)
   */
  flipAt: number;
  /** Its object held behind it, its key held (world/powers.ts Powers.hold) */
  holding: boolean;
  /** Slowed down (the green puddle) until then (ms) */
  slowUntil: number;
  /**
   * The new objects' effects until then (ms): the rainbow flower's glow, the comet's
   * fireball (it hits the karts it touches), the elek ball (an unbreakable golden
   * shield; with the comet, the kart rides the road's middle: race/rail.ts)
   */
  rainbowUntil: number;
  cometUntil: number;
  elekUntil: number;
  /** Hitbox, measured on the sprite's drawn pixels (map pixels, from the middle) */
  hitHalfWidth: number;
  hitHalfLength: number;
  /** Push from a bump with another kart (map pixels per tick), fading */
  knockX: number;
  knockY: number;
  nbCheckpoint: number;
  turn: number;
  /** A battle: hearts left; when it was knocked out (ms of the battle), -1: still in */
  hearts: number;
  outAt: number;
  /** A battle: the hits it gave with its objects (ties broken by them) */
  hitsGiven: number;
  /** A battle: the karts it knocked out (the scores' screen, counted only) */
  knockOutsGiven = 0;

  totalTime: number;

  difficulty: number;

  checkpoint: Checkpoint;

  receivedItems: RacerItem[];
  totalItems: RacerItem[];

  constructor(o: Partial<Racer>) {
    this.driver = o.driver;
    this.name = o.name ?? o.driver?.name ?? "";
    this.ai = o.ai ?? null;
    this.tint = o.tint ?? null;
    this.finishTime = o.finishTime ?? null;

    this.x = o.x || 0;
    this.y = o.y || 0;
    this.z = o.z;

    this.rotation = o.rotation;
    this.heading = o.heading ?? o.rotation ?? 0;
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevRotation = this.rotation;
    this.angle = o.angle || 0;

    this.driftDirection = o.driftDirection;
    this.accelerationLevel = o.accelerationLevel || 0;
    this.speed = o.speed || 0;
    this.ground = o.ground || 0;
    this.groundBeforeJump = o.groundBeforeJump || 0;
    this.zBeforeJump = o.zBeforeJump || 0;

    this.fps = o.fps;

    this.status = o.status;
    this.driftingTime = o.driftingTime;

    this.canJump = o.canJump;
    this.jumpStart = o.jumpStart ?? -1;
    this.fallStart = o.fallStart ?? -1;
    this.respawned = o.respawned ?? false;
    this.sunk = o.sunk ?? 0;
    this.floats = o.floats ?? false;
    this.studs = o.studs ?? false;
    this.glideVz = o.glideVz ?? null;
    this.slick = o.slick ?? 1;
    this.lastDryX = o.lastDryX ?? this.x;
    this.lastDryY = o.lastDryY ?? this.y;
    this.rotateDirection = o.rotateDirection;

    this.bonus = o.bonus;
    this.bonusTimeout = o.bonusTimeout;

    this.design = o.design;

    this.points = o.points;
    this.falls = o.falls ?? 0;
    this.wallHits = o.wallHits ?? 0;
    this.scrapes = o.scrapes ?? 0;
    this.miniTurbos = o.miniTurbos ?? 0;
    this.againstWall = o.againstWall ?? false;
    this.braking = false;
    this.jumpHeld = false;
    this.turboUntil = -1;
    this.fireHops = 0;
    this.draftTicks = 0;
    this.h = o.h ?? Number.NaN;
    this.prevH = this.h;
    this.curb = 0;
    this.vz = 0;
    this.airborne = false;
    this.airTicks = 0;
    this.trick = false;
    this.trickStart = -1;
    this.figures = 0;
    this.rotors = false;
    this.figure = 0;
    this.figureSide = 1;
    this.figureRoll = false;
    this.figureRow = 0;
    this.figureRest = 0;
    this.power = null;
    this.powerUses = 0;
    this.powerRollUntil = -1;
    this.powerUseAt = -1;
    this.spinUntil = -1;
    this.safeUntil = -1;
    this.shieldUntil = -1;
    this.poisonUntil = -1;
    this.flipAt = -1;
    this.holding = false;
    this.slowUntil = -1;
    this.rainbowUntil = -1;
    this.cometUntil = -1;
    this.elekUntil = -1;
    this.hitHalfWidth = o.hitHalfWidth ?? DEFAULT_HITBOX.halfWidth;
    this.hitHalfLength = o.hitHalfLength ?? DEFAULT_HITBOX.halfLength;
    this.knockX = 0;
    this.knockY = 0;

    this.turn = o.turn;
    this.hearts = o.hearts ?? 0;
    this.outAt = -1;
    this.hitsGiven = 0;
    this.totalTime = o.totalTime;

    this.difficulty = o.difficulty;

    this.nbCheckpoint = o.nbCheckpoint;
    this.checkpoint = o.checkpoint;

    this.receivedItems = o.receivedItems;
    this.totalItems = o.totalItems;
  }
}

/** A kart's clocks (performance.now) still running at a pause, moved on by its time */
export function shiftRacerClocks(
  racer: Racer,
  pausedAt: number,
  waited: number
) {
  // (started before the pause: -1 when not running)
  for (const key of [
    "jumpStart",
    "fallStart",
    "trickStart",
    "driftingTime",
    "flipAt",
  ] as const) {
    if (racer[key] > 0) {
      racer[key] += waited;
    }
  }
  // (ending after the pause began)
  for (const key of [
    "turboUntil",
    "powerRollUntil",
    "powerUseAt",
    "spinUntil",
    "safeUntil",
    "shieldUntil",
    "poisonUntil",
    "slowUntil",
    "rainbowUntil",
    "cometUntil",
    "elekUntil",
  ] as const) {
    if (racer[key] > pausedAt) {
      racer[key] += waited;
    }
  }
}
