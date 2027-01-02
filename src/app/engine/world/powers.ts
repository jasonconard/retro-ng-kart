import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  Object3D,
  Euler,
  MeshToonMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector3,
} from "three";
import {
  SHARP_CONE,
  SHARP_REUSE,
  SHARP_WAIT,
  SHARP_WAIT_RANDOM,
  aimAt,
  topClass,
} from "../ai/top-class";
import { AuraKind, AuraPose, Auras } from "./item-auras";
import { LASSO, Lassos } from "./item-lasso";
import { STORM, Storms } from "./item-storm";
import { Blast, Blasts } from "./blasts";
import { ItemTrails, TRAIL_EVERY } from "./item-trails";
import {
  ITEM_ORDER,
  ItemModel,
  itemGeometry,
  itemMaterial,
  starMaterial,
  inked,
} from "./item-models";
import { bounceOff } from "./bounce";
import { scatter, slickTexture, strikeMark, strikeTimer } from "./item-art";
import { THREAT_AHEAD, Threat, sideOf, timeToHit } from "./threats";
import { CRATE, CRATE_TURN, CrateStyle, crateGeometry } from "./item-crates";
import { RacingLine } from "../ai/racing-line";
import { GRAVITY, Racer, TAKE_OFF_GAP } from "../models/racer";
import {
  AIM_BACK,
  AIM_FORWARD,
  POWERS,
  PowerAim,
  PowerAimKind,
  PowerId,
  ROLL_TIME,
  drawPower,
  powerIcon,
} from "../models/power";
import { LOB_MIN_SHARE, aimFor, aimWay, lobShare } from "./power-aim";
import { Point } from "../models/point";
import { HEAVY_SPIN } from "../models/flip";
import { SurfacePlacer } from "./antigravity-place";
import type { WeaponBoost } from "../hub/school/weapon-school";
import {
  boostTime,
  keepsItem,
  lightningProof,
  shieldTime,
  shockTaken,
  spinShare,
} from "../race/talents";
import { HomingThing, ItemLoop, ItemSoundKind } from "./item-sounds";

const IMG = "assets/img/powers/";

/** The objects as they are (no permit: school/weapon-school.ts) */
const BASE_BOOST: Readonly<WeaponBoost> = {
  missileSpeed: 1,
  rockBlast: 1,
  shurikenSpeed: 1,
  shieldTime: 1,
  oilSize: 1,
};

/** The player's sounds of the objects (PowerHost.sound) */
export type PowerSoundKind = "pickup" | "roll" | "use" | "hit" | "flip";

/** Item boxes: rows across the racing line at these shares of a lap, boxes per row */
const BOX_ROWS = [0.12, 0.38, 0.63, 0.86];
const BOXES_PER_ROW = 4;
const BOX_SPACING = 9;
/** A box's halo, the same on every circuit; how much a box bobs, its return (ms) */
const HALO_SIZE = 13;
const BOX_BOB = 0.45;
const BOX_POP = 260;
const BOX_PICKUP = 6;
const BOX_RESPAWN = 2500;
/** The boxes' angle now (radians): all turn together */
const crateTurn = (now: number) =>
  ((now % CRATE_TURN) / CRATE_TURN) * Math.PI * 2;

/** Hits: spin-out times (ms), the speed kept */
const SPIN_HIT = 1100;
const SPIN_SLIP = 750;
const HIT_SPEED = 0.25;
/** After a hit (its spin-out), nothing hits the kart again this long (ms) */
const SAFE_AFTER_HIT = 1500;

const SHOCK_RADIUS = 76;
const SHOCK_PUSH = 3.2;
/** A shockwave's (the elek ball's) push: the speed kept, more by Loki (talents.ts) */
const SHOCK_SPEED = 0.5;
export function shockSpeed(racer: Racer): number {
  return 1 - (1 - SHOCK_SPEED) * shockTaken(racer);
}
/** Lightning: a kart seen ahead (closer than this, at most ~37° off the way) */
const LIGHTNING_RANGE = 320;
const LIGHTNING_CONE = 0.8;
/**
 * The lightning is told: its mark under its prey, falling `time` ms later; the last
 * `still` ms, the mark waits where the kart is going (braking, a boost, a swerve: out
 * of it). Its reach there (px)
 */
export const STRIKE = { time: 1500, still: 450, radius: 13 };
/** Its drawing's squares a side (laid on the relief point by point) */
const STRIKE_CELLS = 8;
/** No kart is this fast (px a tick): swapped, put back somewhere */
const STRIKE_LEAP = 8;
/** The hat: thrown ahead, comes back (a boomerang) */
const HAT_SPEED = 4;
const HAT_OUT_TICKS = 28;
const HAT_LIFE = 90;
/** Snatch: a ring around the kart, its radius */
const SNATCH_RADIUS = 68;
const CARROT = { boost: 1.45, time: 1300 };
/** The burger: the carrot's boost */
const BURGER = CARROT;
const SHIELD_TIME = 10_000;
/** The rainbow flower: the carrot's boost, twice as long */
const RAINBOW = { boost: CARROT.boost, time: CARROT.time * 2 };
/**
 * The comet: a fireball, its top speed twice its own this long; a kart it touches
 * (this close) gets a heavy hit; its fire's size
 */
const COMET = { boost: 2, time: 2000, radius: 10, size: 11 };
/**
 * The elek ball: an unbreakable golden shield this long, the kart driven along the
 * racing line at 1.5 times its top speed; a kart it touches (this close) pushed
 * aside (as the shockwave does), once in so long (ms)
 */
const ELEK = { boost: 1.5, time: 5000, radius: 10, push: 3.2, every: 450 };
/** UFOs drawn in a race at most (all the karts together) */
export const UFO_MAX = 2;
/**
 * The UFO: its height over the ground, its speed (px a tick, at least: faster than
 * its prey), its beam (ticks; the hit at its middle), its flight away (ticks), its
 * longest life (ticks), its saucer's radius
 */
/**
 * The sound of an object as it is used (heard by its kart, the others by their
 * distance). Not here: the lightning (where it strikes), the rock and the thrown
 * potion (where they land), the rainbow (a loop while it lasts)
 */
const USE_SOUNDS: Partial<Record<PowerId, ItemSoundKind>> = {
  shockwave: "shockwave",
  carrot: "carrot",
  burger: "burger",
  magicHat: "magicHat",
  oil: "oil",
  shield: "shield",
  shuriken: "shuriken",
  shootingStar: "shootingStar",
  tripleStar: "shootingStar",
  snatch: "snatch",
  ufo: "ufo",
  missile: "missile",
  tripleMissile: "missile",
  elekBall: "elekBall",
  comet: "comet",
};

/** The rings of light going up the UFO's beam at once */
const UFO_RINGS = 4;
const UFO = {
  height: 18,
  speed: 4.5,
  beam: 40,
  leave: 70,
  life: 1500,
  radius: 6,
  climb: 0.6,
};
/**
 * The missile: its speed (px a tick, at least: faster than its prey), its longest
 * life (ticks), it leaves the racing line this close to its target, hits it this
 * close; its life without a target (straight on); a battle's reach (no line to
 * follow: the nearest kart this close); its blast
 */
const MISSILE = {
  speed: 5,
  life: 720,
  home: 34,
  radius: 6,
  alone: 90,
  battleRange: 220,
  /** A kart this close: in front of its thrower or not, whatever the road does */
  near: 60,
  /** Its blast round its target: every kart this close is hit, its thrower too */
  blast: 24,
  /** Its height over the ground (px), and how fast it climbs or dives (px a tick) */
  z: 3,
  climb: 3,
};
/** The explosions: a missile's on its prey, lost or on a wall; the UFO's beam's… */
const HIT: Blast = { word: "BOOM", size: 11, reach: MISSILE.blast };
const MISS: Blast = { word: "BOOM", size: 7, reach: 11 };
const BEAM: Blast = { word: "KA-BOOM", look: "ray", size: 15, reach: 22 };
/** …a rock broken behind its kart, a kart knocked out (no word) */
const HELD_ROCK: Blast = { word: "KA-BOOM", size: 10, reach: 16 };
/** An item broken or spent, a star off a wall; the hat's trick */
const POOF: Blast = { word: null, size: 4, reach: 7, poof: true };
const MAGIC: Blast = {
  word: null,
  look: "ray",
  size: 6,
  reach: 10,
  poof: true,
};
/** The shockwave: its smoke runs along the ground as far as it pushes */
const WAVE: Blast = { word: null, size: 1, reach: SHOCK_RADIUS, wave: true };
/** The lightning on the ground: the same smoke, round where it strikes */
const STRUCK: Blast = { word: null, size: 1, reach: STORM.ring, wave: true };
const KNOCK_OUT: Blast = { word: null, size: 13, reach: 20 };
/** One oil slick behind the kart: its size (map pixels), its life, where it hits */
const OIL_SIZE = 18;
const OIL_LIFE = 20_000;
const OIL_RADIUS = 8;
const OIL_BEHIND = 14;
/**
 * On an anti-gravity section (the Toit Néon's dark façade): the slick's sheen, an
 * oily rim round it and a glint (radii: shares of its size), pulsing
 */
const OIL_RIM: [number, number] = [0.34, 0.43];
const OIL_GLINT: [number, number] = [0.13, 0.2];
const OIL_SHEEN_COLOR = 0x8a_6c_ff;
const OIL_GLINT_COLOR = 0x9c_f4_ff;
/**
 * Under the water: the ink's and the potion's bubble (its radius, how near a kart
 * touches it, how long it swells, how high it bobs), how far over or under its own
 * height an object reaches a kart, how fast a shot goes back to the track's height
 */
const BUBBLE = { radius: 7.5, touch: 13, swell: 350, bob: 1.6 } as const;
const BUBBLE_INK = 0x34_1c_74;
const BUBBLE_POTION = 0x5f_d8_5a;
const INK_PUFF = 0x4a_2c_90;
const POTION_PUFF = 0x9b_e8_5a;
const WATER_REACH = 24;
const WATER_FOLLOW = 0.3;
/** The bursts and the comet's fire there: foam, not flames */
const FOAM = 0x8f_ec_ff;
/**
 * The potion broken: a green puddle (its colour, laid flat), its life, where it
 * touches; a kart in it sees blurred (its poison) and is slowed (its speed's share)
 */
const PUDDLE_LIFE = 9000;
const PUDDLE_RADIUS = 8;
const POISON_TIME = 3000;
export const SLOW = { factor: 0.7, time: 2000 };
const SHURIKEN_SPEED = 4.5;
const SHURIKEN_LIFE = 80;
/** Thrown rock: speed (its longest throw twice the old one), flight, blast */
const ROCK_SPEED = 4.8;
const ROCK_FLIGHT = 30;
const ROCK_BLAST = 34;
/** A thrown rock's size (px: its radius), what meets a foe's body in flight */
const ROCK_SIZE = 3;
/** Thrown potion: speed and flight (a smaller arc than the rock) */
const POTION_SPEED = 4;
const POTION_FLIGHT = 22;
/**
 * The shooting star: straight on (its speed, ticks of life), off the walls and
 * obstacles a few times, its size, where it touches
 */
/** A physics step (ms) */
const TICK = 1000 / 60;
/**
 * Told to the kart it goes for (threatsTo): a shot, a potion, a kart on its comet or its
 * elek ball passing this close (px); the UFO, over its prey's flight too
 */
const SHOT_TOLD = 9;
const PUDDLE_TOLD = 14;
const RUSH_TOLD = 14;
const UFO_TOLD = 0.8;
/** What is thrown: an edge steeper than this (height / distance) down, it flies off it */
const FLY_SLOPE = 1.2;
/** In flight, it touches the karts this close to its height only (px) */
const FLY_TOUCH = 12;
/** Nothing falls longer than this (ticks over its time) */
const FLY_MAX = 300;
/** A face steeper than this (height / distance: a kart's WALL_SLOPE) is a wall */
const CLIFF_GRADE = 2.75;
/** Met at more of a slant than this (share of its slope on the way): gone along */
const CLIFF_FACING = 0.3;
/** A star's or a shuriken's step is looked at every so far (px): no thin wall missed */
const SHOT_STEP = 2;
const STAR = { speed: 4, life: 150, bounces: 4, radius: 5 };
/**
 * The three stars round their kart: their circle's radius, a turn (ms), their size,
 * how close a kart is touched by them
 */
const ORBIT = { radius: 9, turn: 700, size: 2.1, touch: 11 };
/** A star round a kart is whole this far from the camera (px, past 3) */
const ORBIT_NEAR = 10;
/** The thrown items' models: their radius (px) */
const MODEL_SIZE: Record<ItemModel, number> = {
  star: 3.4,
  hat: 3.7,
  shuriken: 3.6,
  rock: 3.9,
  potion: 3.6,
  missile: 3,
  ufo: 6.6,
};
/** What lies flat in flight, its top leant to who threw it (radians) */
const FLAT_LEAN = 0.6;
/** An object held behind its kart: this far behind, a kart touches it this close */
const HELD_BEHIND = 6;
/** Its model's radius (small: between the player's kart and the camera) */
const HELD_SIZE = 1.45;
/** …its front turned up to the camera over it (radians) */
const HELD_LEAN = 0.5;
const HELD_TOUCH = 7;
/** The model of an object held behind its kart */
const HELD_MODEL: Partial<Record<PowerId, ItemModel>> = {
  rock: "rock",
  potion: "potion",
  magicHat: "hat",
  shootingStar: "star",
};
/** Two objects in flight meet this close (one breaks the other) */
const CLASH_RADIUS = 6;
/** A trap dropped this far behind (map pixels), its owner safe from it a moment */
const DROP_BEHIND = 9;
const OWNER_SAFE = 1200;
/** An AI's object used the game's way (PowerHost.aiAim): its next use not before (ms) */
const AI_GAME_REUSE = 700;
/**
 * An AI holds its object behind it when a kart follows this close (px), this long
 * at least (ms) before it uses it
 */
const AI_GUARD = 45;
/** An AI shoots at a kart ahead closer than this, at most so far off its way (cos) */
const AI_SHOTS: Record<
  "shuriken" | "magicHat" | "lightning",
  [number, number]
> = {
  shuriken: [110, 0.97],
  magicHat: [100, 0.9],
  lightning: [LIGHTNING_RANGE, LIGHTNING_CONE],
};
const AI_HOLD_TIME = 1500;
/** An AI uses a boost (the flower, the comet, the elek ball) further back than this */
const AI_BOOST_RANK = 0.25;
/**
 * A straight road ahead (an AI's boost): the racing line's way over so many points,
 * then the next as many, at most so far apart (cos)
 */
const STRAIGHT_POINTS = 10;
const STRAIGHT_COS = 0.97;

/**
 * On a relief (the island's): what lies on the road (a slick, a ring) is tilted to
 * the ground's slope, read this far each way (map pixels), and drawn this much over it (over the road's paint: 1.7)
 */
const RELIEF_REACH = 5;
export const RELIEF_LIFT = 1.9;
const UP = new Vector3(0, 0, 1);
/** From a model's axes (x ahead, z up) to a kart's: x its right, y its up */
const KART_FRAME = new Euler(Math.PI / 2, 0, -Math.PI / 2, "ZXY");
/** A model's nose (the missile's) */
const NOSE = new Vector3(0, 1, 0);
/**
 * A ring (the shockwave's, the snatch's) on a relief: as wide as it grows, a plane
 * tilted to the slope under its centre would sink into a bump or float over a dip, so
 * its points are laid on the ground one by one, each tick of its short life
 */
const RING_SEGMENTS = 40;
const RING_INNER = 0.8;

/**
 * The sights shown while the player holds an aimed object's key: dots along its
 * way (so many, their size), how long a shot's line is (map px), a lob's mark where
 * it lands (its radius: the rock's blast, the potion's cloud), each kind's colour
 */
const SIGHT_DOTS = 12;
const SIGHT_DOT = 1.5;
const SIGHT_LINE: Partial<Record<PowerId, number>> = {
  shuriken: 80,
  magicHat: 90,
  shootingStar: 110,
  tripleStar: 110,
};
const SIGHT_COLOR: Record<Exclude<PowerAimKind, "none">, number> = {
  line: 0xff_e1_4a,
  lob: 0xff_8a_2a,
  lock: 0xff_33_55,
};
/** The lock's target over the kart it will hit: its size, its height over it */
const SIGHT_LOCK = 12;
const SIGHT_LOCK_LIFT = 5;

/**
 * What the player's sight shows of an aimed object (Powers.sightOf): dots along its
 * way (map px, each `z` over the ground), where it lands (a lob's; a lock with nobody
 * in sight: the road it strikes), the kart it will hit (a lock's)
 */
export interface PowerSight {
  kind: Exclude<PowerAimKind, "none">;
  points: { x: number; y: number; z: number }[];
  spot: { x: number; y: number; radius: number } | null;
  target: Racer | null;
}

/** What the game gives the objects: the world around them */
export interface PowerHost {
  /**
   * The ground's height. `level` (a height: PowersOptions.levels): where the track has
   * two grounds one over the other, the one nearest that height
   */
  heightAt(x: number, y: number, level?: number): number;
  /** A wall (or out of the map): the projectiles stop (`level`: as heightAt's) */
  isWall(x: number, y: number, level?: number): boolean;
  setBonus(racer: Racer, amount: number, duration: number): void;
  /** Moves a kart (not into a wall) */
  push(racer: Racer, dx: number, dy: number): void;
  /** 0: first .. 1: last */
  rankOf(racer: Racer): number;
  /** Two karts swap their places (the race's progress too) */
  swap(a: Racer, b: Racer): void;
  /**
   * The player's own sounds: a box taken (`pickup`), its roulette starting (`roll`),
   * an object used, hit (`hit`: a spin-out, `flip`: a heavy hit's somersault)
   */
  sound(kind: PowerSoundKind): void;
  /** Where the race is seen from: the camera (world) */
  eye?(): { x: number; y: number; z: number } | null;
  /**
   * An item's own sound where it happens: full for the player when it is one of
   * `heardBy` (its object, or one striking it), else heard by its distance
   */
  itemSound?(
    kind: ItemSoundKind,
    x: number,
    y: number,
    heardBy?: readonly (Racer | null)[]
  ): void;
  /** Draws the object of a box (default, or null: by the kart's place in the race) */
  draw?(racer: Racer): PowerId | null;
  /**
   * An AI's use of its object as the game wants it (the Épidémie's: a boost when an
   * infected kart comes close, the potion lobbed where a healthy kart goes): the aim
   * to use it with, null to keep it for now, undefined: the usual way
   */
  aiAim?(racer: Racer, now: number): PowerAim | null | undefined;
  /**
   * A kart in a potion's puddle (not its owner, its first moment): true, the game
   * took it (the Épidémie: a healthy kart contaminated), not sickened
   */
  puddle?(racer: Racer, owner: Racer, now: number): boolean;
  /** A kart was hit (it spins out) */
  onHit?(racer: Racer, now: number, by: Racer | null): void;
  /** Its object, just used up, stays in its hand (Hat Trick's talent: talents.ts) */
  kept?(racer: Racer, now: number): void;
  /**
   * A barrier nothing flies through, that is no wall of the ground (a race's dome on
   * the island): the hat turns back there, no star falls beyond
   */
  barrier?(x: number, y: number): boolean;
  /**
   * What stops a kart there that is no wall of the ground (the island's banks,
   * traps and walls, a map's obstacles): the shooting star bounces off it
   */
  obstacle?(racer: Racer, x: number, y: number): boolean;
  /** A wall there lower than `h`: what flies at that height goes over it */
  clears?(x: number, y: number, h: number): boolean;
}

/** An object on the ground or in flight, as Powers.eachThing gives it */
export type PowerThingKind =
  | "oil"
  | "puddle"
  | "shuriken"
  | "star"
  | "rock"
  | "potion"
  | "hat"
  | "missile"
  | "ufo";
export type PowerThingVisit = (
  kind: PowerThingKind,
  x: number,
  y: number,
  owner: Racer | null,
  key: object
) => void;

/**
 * How a kart is hit (Powers.hit): `from` where the object that hits it is (an
 * object behind it meets what it holds there first, its stars round it), `heavy` a
 * heavy hit (a somersault, models/flip.ts)
 */
export interface HitHow {
  from?: { x: number; y: number };
  heavy?: boolean;
}

/**
 * Something else than a kart the objects can hit (a boss: hub/boss/hub-boss.ts): the
 * missiles home in on it, the rocks' blasts reach it, only while it can be hit
 */
export interface PowersFoe {
  /**
   * Where a missile goes (its middle, its size; `z`: its middle's height over the
   * ground, px, 0 if none), null: out of reach now
   */
  target(from?: {
    x: number;
    y: number;
    vx: number;
    vy: number;
  }): { x: number; y: number; z?: number; radius: number } | null;
  /** A blast at (x, y) of `radius` reaches it */
  reached(x: number, y: number, radius: number): boolean;
  /**
   * Something at (x, y), `z` over the ground (px), of `radius` touches its body (in
   * 3D: a missile flying into it, a rock in flight); none: its target's circle
   */
  struck?(x: number, y: number, z: number, radius: number): boolean;
  /** Hit by an object (`by`: its thrower); `kind`: a missile or a rock's blast */
  hit(kind: "missile" | "rock", by: Racer, now: number): void;
}

export interface PowersOptions {
  /** A foe that is no kart (a boss): the missiles go for it, the blasts reach it */
  foe?: PowersFoe | null;
  /**
   * The racing line, where the boxes are given as `spots` (the island's): the
   * missiles follow it, the elek ball's kart too
   */
  line?: RacingLine | null;
  /**
   * A battle: the missile goes for the nearest kart (no standings), the elek ball
   * drives no kart (no racing line to follow)
   */
  battle?: boolean;
  /**
   * Where the boxes are (else: rows across the racing line). `level`: a box's height
   * on a track with levels (`levels`): it stands on the ground of that level there
   * (a deck's roadway, not the gorge under it), and is taken by the karts of that
   * level only
   */
  spots?: (Point & { level?: number })[];
  /** How high the boxes float over where they were put (a boss's arena flooded) */
  boxLift?: (x: number, y: number) => number;
  /** Time before a box taken comes back (ms) */
  respawn?: number;
  /** The boxes' looks, the circuit's (item-crates.ts) */
  crate?: CrateStyle;
  /** The circuit's anti-gravity sections: what lies on them drawn on their surface */
  surface?: SurfacePlacer | null;
  /**
   * The ground is a relief (the island's, not a flat map): what lies on the road is
   * tilted to its slope
   */
  relief?: boolean;
  /**
   * The track has levels, one over the other (Valhalla's two tunnels crossing in its
   * peak, on the island): what is dropped or thrown keeps the level of the kart it
   * came from, is drawn there, and only touches the karts of that level. The value:
   * two grounds at a place further apart than this (px) are two levels. None: a flat
   * map, one ground everywhere.
   */
  levels?: number;
  /**
   * Under the water (the Cité engloutie): the karts swim, so an object is where its
   * kart is, not on a road; the ink and the potion float there, in a bubble that
   * bursts on the kart it touches
   */
  water?: boolean;
  /**
   * The weapons' permits (the island's weapons school: school/weapon-school.ts): a
   * kart's objects upgraded (the missile faster, the rock's blast wider, the shield
   * longer…), null or none: as they are. The hub gives the player's, alone on the
   * island only (never online, never in the races apart)
   */
  upgrades?: ((racer: Racer) => WeaponBoost | null) | null;
}

interface Box {
  x: number;
  y: number;
  /** Its ground's height, on a track with levels (NaN: the only ground) */
  h: number;
  takenAt: number;
  /** Its crate, the halo its child */
  crate: Mesh;
  /** Its height as put down (px); none: on an anti-gravity section */
  foot?: number;
}

type Thing =
  | {
      kind: "oil";
      x: number;
      y: number;
      level: number;
      owner: Racer;
      at: number;
      mesh: Mesh;
      /** Where it makes a kart slip (px: OIL_RADIUS, wider with a permit) */
      radius: number;
    }
  | {
      /** The potion broken: a green puddle */
      kind: "puddle";
      x: number;
      y: number;
      level: number;
      owner: Racer;
      at: number;
      mesh: Mesh;
    }
  | {
      /**
       * The lightning told: its mark follows its prey, then stays ahead of it, and the
       * bolt falls there
       */
      kind: "strike";
      x: number;
      y: number;
      level: number;
      owner: Racer;
      target: Racer;
      at: number;
      /** The prey at the step before (its speed) */
      lastX: number;
      lastY: number;
      /** Where the bolt falls, once told */
      spot: Point | null;
      mark: Mesh;
      timer: Mesh;
    }
  | {
      kind: "shuriken";
      /** Off an edge, falling: its speed down (px a tick); `level` its own height */
      fall?: number;
      x: number;
      y: number;
      vx: number;
      vy: number;
      level: number;
      owner: Racer;
      ticks: number;
      model: Mesh;
      /** Broken by another object (gone at its next step) */
      gone?: boolean;
    }
  | {
      /** A shooting star: straight on, off the walls (`bounces` left) */
      kind: "star";
      /** Off an edge, falling: its speed down (px a tick); `level` its own height */
      fall?: number;
      x: number;
      y: number;
      vx: number;
      vy: number;
      level: number;
      owner: Racer;
      ticks: number;
      bounces: number;
      /** It came back off a wall: its thrower is no longer safe from it */
      bounced: boolean;
      model: Mesh;
      gone?: boolean;
    }
  | {
      /** Thrown in an arc: a rock explodes where it lands, a potion stays there */
      kind: "thrown";
      /** Off an edge, falling: its speed down (px a tick); `level` its own height */
      fall?: number;
      payload: "rock" | "potion";
      x: number;
      y: number;
      vx: number;
      vy: number;
      level: number;
      owner: Racer;
      ticks: number;
      flight: number;
      model: Mesh;
    }
  | {
      kind: "hat";
      /** Off an edge, falling: its speed down (px a tick); `level` its own height */
      fall?: number;
      x: number;
      y: number;
      vx: number;
      vy: number;
      level: number;
      owner: Racer;
      ticks: number;
      model: Mesh;
      gone?: boolean;
    }
  | {
      /** A homing missile: along the racing line to its target, then straight at it */
      kind: "missile";
      x: number;
      y: number;
      vx: number;
      vy: number;
      level: number;
      owner: Racer;
      target: Racer | null;
      /** Its point on the racing line (-1: it flies straight at its target) */
      index: number;
      ticks: number;
      model: Mesh;
      /** No kart to go for: after the foe (PowersOptions.foe) */
      foe?: boolean;
      /** After the foe: its height over the ground (px, it climbs to the foe's) */
      z?: number;
    }
  | {
      /**
       * The UFO: flies over the track to the first kart, beams it, leaves (the first
       * kart's own: off into space at once)
       */
      kind: "ufo";
      x: number;
      y: number;
      /** Its height (world) */
      z: number;
      owner: Racer;
      target: Racer | null;
      phase: "fly" | "beam" | "leave";
      /** Ticks in its phase, in all */
      ticks: number;
      age: number;
      model: Group;
      beam: Mesh;
      /** Its approach heard by its prey (once) */
    }
  | {
      kind: "flash";
      at: number;
      life: number;
      object: Sprite | Mesh;
      grow: number;
      /** A ring laid on the relief point by point: its centre, its level */
      drape?: Drape;
    };

/** A ring laid on the ground: its middle, its hole (a share of its radius) */
interface Drape {
  x: number;
  y: number;
  level: number;
  inner: number;
}

/** What flies straight (and breaks or is broken by what it meets) */
type Shot = Extract<Thing, { kind: "shuriken" | "star" | "hat" }>;

const isShot = (thing: Thing): thing is Shot =>
  thing.kind === "shuriken" || thing.kind === "star" || thing.kind === "hat";

/** The object a shot is (whether another object breaks it: PowerInfo.breakable) */
const SHOT_POWER: Record<Shot["kind"], PowerId> = {
  shuriken: "shuriken",
  star: "shootingStar",
  hat: "magicHat",
};

/**
 * The aim (models/power.ts PowerAim) a potion is lobbed with to break at `target`
 * (its kart's own speed carried by it, as Powers.throwStart), null: out of its reach
 * that way (too far, too close, behind the kart: a potion aimed behind is dropped)
 */
export function potionAimAt(
  racer: Racer,
  target: { x: number; y: number }
): PowerAim | null {
  const f = forward(racer);
  const ahead = Math.max(0, racer.speed);
  const dx = (target.x - racer.x) / POTION_FLIGHT - f.x * ahead;
  const dy = (target.y - racer.y) / POTION_FLIGHT - f.y * ahead;
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) {
    return null;
  }
  // (it leaves 6 px out, its way)
  const own = length - 6 / POTION_FLIGHT;
  const reach = (own / POTION_SPEED - LOB_MIN_SHARE) / (1 - LOB_MIN_SHARE);
  if (reach < -0.1 || reach > 1.05) {
    return null;
  }
  const sin = Math.sin(racer.angle);
  const cos = Math.cos(racer.angle);
  const aim = {
    x: (-dx * cos + dy * sin) / length,
    y: (dx * sin + dy * cos) / length,
    reach: Math.min(1, Math.max(0, reach)),
  };
  return aim.y >= 0 ? aim : null;
}

/**
 * The reach (0..1) a lob is thrown at to land `dist` ahead of its kart, as a kart
 * going its way sees it (its own speed share of `speed`, for `flight` ticks)
 */
export function lobReach(dist: number, speed: number, flight: number): number {
  const share = (dist - 6) / flight / speed;
  return Math.min(
    1,
    Math.max(0, (share - LOB_MIN_SHARE) / (1 - LOB_MIN_SHARE))
  );
}

/** Forward unit vector of a kart (the karts head to (sin, cos) of their angle) */
function forward(racer: Racer) {
  return { x: Math.sin(racer.angle), y: Math.cos(racer.angle) };
}

/**
 * The nearest kart ahead of `racer` (in front of it: at most `cone` off its way,
 * cosine) closer than `range`; null: none. `reachable`: the karts that count (the
 * ones on its level of the track).
 */
export function nearestAhead(
  racer: Racer,
  racers: Racer[],
  range: number,
  cone = 0,
  reachable?: (other: Racer) => boolean,
  way: { x: number; y: number } = forward(racer)
): Racer | null {
  const f = way;
  let best: Racer | null = null;
  let bestDist = range;
  for (const other of racers) {
    if (
      other === racer ||
      other.fallStart >= 0 ||
      (reachable && !reachable(other))
    ) {
      continue;
    }
    const dx = other.x - racer.x;
    const dy = other.y - racer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist && dist > 0 && (dx * f.x + dy * f.y) / dist > cone) {
      best = other;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * The item boxes and their objects: drawing one, using it (the player with its key,
 * the AIs when it makes sense), what it leaves on the road, the hits.
 */
export class Powers {
  private readonly boxes: Box[] = [];
  private readonly boxLift: PowersOptions["boxLift"] | null;
  private things: Thing[] = [];
  private readonly textures = new Map<string, Texture>();
  private readonly materials: (
    SpriteMaterial | MeshBasicMaterial | MeshToonMaterial
  )[] = [];
  private readonly shields = new Set<Racer>();
  /** The objects held behind their karts, the stars round them (drawn) */
  private readonly held = new Map<Racer, Mesh>();
  private readonly orbits = new Map<Racer, Mesh[]>();
  /** When the elek ball last pushed a kart aside (ms) */
  private readonly pushed = new Map<Racer, number>();
  /** The UFOs drawn in this race (UFO_MAX at most) */
  private ufos = 0;
  /** The racing line (the missiles follow it, the AIs look ahead on it) */
  private readonly line: RacingLine | null;
  private readonly battle: boolean;
  private readonly foe: PowersFoe | null;
  private readonly upgrades: ((racer: Racer) => WeaponBoost | null) | null;
  /** The UFO's beam and the rings going up it, made with the first one */
  private shapes: { beam: BufferGeometry; ring: BufferGeometry } | null = null;
  /** The puddles' drawings (made with the first one) */
  private slicks: Record<"oil" | "potion", MeshBasicMaterial> | null = null;
  private ticks = 0;
  private readonly crateStyle: CrateStyle;
  /** What the boxes share, made with the first one (item-crates.ts) */
  private crates: {
    geometry: BufferGeometry;
    body: MeshBasicMaterial;
    halo: SpriteMaterial;
  } | null = null;
  /** The slicks' sheen on the sections (made with the first one there) */
  private sheen: { rim: Mesh; glint: Mesh } | null = null;

  private readonly boxRespawn: number;
  private readonly surface: SurfacePlacer | null;
  private readonly relief: boolean;
  private readonly levels: number | null;
  private readonly water: boolean;
  /** The bubbles' shape and colours (made with the first one, shared) */
  private bubbles: {
    ball: BufferGeometry;
    ink: MeshBasicMaterial;
    potion: MeshBasicMaterial;
    shell: MeshBasicMaterial;
  } | null = null;
  private readonly normal = new Vector3();
  private readonly way = new Vector3();
  private readonly spin = new Quaternion();
  /** The player's sight (Powers.sight), made the first time it shows */
  private sightParts: { dots: Sprite[]; ring: Mesh; lock: Sprite } | null =
    null;

  /**
   * `racers`: the karts in play (an arena takes the ones knocked out off this list)
   */
  constructor(
    private readonly scene: Scene,
    private readonly racers: Racer[],
    private readonly host: PowerHost,
    line: RacingLine | null,
    private readonly options: PowersOptions = {}
  ) {
    this.boxRespawn = options.respawn ?? BOX_RESPAWN;
    this.boxLift = options.boxLift ?? null;
    this.surface = options.surface ?? null;
    this.relief = options.relief ?? false;
    this.levels = options.levels ?? null;
    this.water = options.water ?? false;
    this.battle = options.battle ?? false;
    this.foe = options.foe ?? null;
    this.upgrades = options.upgrades ?? null;
    this.line = options.line ?? line;
    this.crateStyle = options.crate ?? "colis";
    if (options.spots) {
      for (const spot of options.spots) {
        this.addBox(spot.x, spot.y, spot.level);
      }
    } else if (line) {
      this.placeBoxes(line);
    }
  }

  /** A kart's objects as its permits make them (none: as they are) */
  boostOf(racer: Racer | null): Readonly<WeaponBoost> {
    return (racer && this.upgrades?.(racer)) ?? BASE_BOOST;
  }

  /**
   * One of each thing made as the race goes, at (x, y): an oil slick, a ring or a
   * shield (their colored, added light), a sprite (the items thrown, the flashes):
   * their programs compiled at the race's start (the hub's), not at their first use
   * in it; to be removed then (their materials are the powers', disposed with them)
   */
  samples(x: number, y: number): (Mesh | Sprite)[] {
    const ring = new Mesh(
      new RingGeometry(RING_INNER, 1, RING_SEGMENTS),
      this.meshMaterial(0xff_ff_ff, 0.8)
    );
    // (each drawing loaded with them: seen at once the first time)
    const sprites = ["puff", "bolt", "lightning"].map(
      (name) => new Sprite(this.spriteMaterial(`${IMG}${name}.png`))
    );
    // (the sprites of other states: the sight's dots and its lock, drawn over all)
    const sight = new Sprite(this.sightMaterial());
    const lockMaterial = this.spriteMaterial(IMG + "aim-lock.svg");
    lockMaterial.depthTest = false;
    const lock = new Sprite(lockMaterial);
    const things: (Mesh | Sprite)[] = [
      this.slickMesh("oil"),
      this.slickMesh("potion"),
      ring,
      ...sprites,
      sight,
      lock,
      this.strikeMeshes().mark,
      ...this.blasts.samples(),
      ...this.trails.samples(),
      ...this.auras.samples(),
      ...this.lassos.samples(),
      ...this.storms.samples(),
      this.itemSample(),
    ];
    if (this.water) {
      things.push(this.bubble("ink"));
    }
    for (const thing of things) {
      thing.position.set(x, -y, 0);
    }
    return things;
  }

  /** One thrown item, all their shapes made ready with it */
  private itemSample(): Mesh {
    for (const item of Object.keys(MODEL_SIZE) as ItemModel[]) {
      this.scene.remove(this.itemMesh(item));
    }
    const sample = this.itemMesh("star");
    sample.geometry = sample.geometry.clone();
    return sample;
  }

  /**
   * A pause over (`waited` ms): what waits on the road, the boxes taken and the
   * effects are as old as before it
   */
  shift(waited: number) {
    for (const box of this.boxes) {
      box.takenAt += waited;
    }
    for (const thing of this.things) {
      if ("at" in thing) {
        thing.at += waited;
      }
    }
    this.blasts.shift(waited);
    this.trails.shift(waited);
    this.drops.shift(waited);
    this.lassos.shift(waited);
    this.storms.shift(waited);
  }

  /** The boxes that can be taken now */
  availableBoxes(now: number): Point[] {
    return this.boxes.filter((box) => now - box.takenAt >= this.boxRespawn);
  }

  /** The circuit's crate and its halo: one model, two materials for all its boxes */
  private crateParts() {
    if (!this.crates) {
      const body = new MeshBasicMaterial({
        vertexColors: true,
        side: DoubleSide,
      });
      const glow = this.texture(IMG + "box-halo.png");
      // (a soft light, not a drawing)
      glow.colorSpace = NoColorSpace;
      const halo = new SpriteMaterial({
        map: glow,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      });
      this.materials.push(body, halo);
      this.crates = { geometry: crateGeometry(this.crateStyle), body, halo };
    }
    return this.crates;
  }

  private addBox(x: number, y: number, spotLevel?: number) {
    // (a track with levels: the box on its own level's ground)
    const level =
      this.levels === null || spotLevel === undefined ? Number.NaN : spotLevel;
    const h = Number.isNaN(level) ? Number.NaN : this.ground(x, y, level);
    const { geometry, body, halo } = this.crateParts();
    const crate = new Mesh(geometry, body);
    const glow = new Sprite(halo);
    glow.scale.set(HALO_SIZE, HALO_SIZE, 1);
    crate.add(glow);
    this.scene.add(crate);
    const box: Box = { x, y, h, takenAt: -Infinity, crate };
    this.boxes.push(box);
    // (on an anti-gravity section: standing on it, turned to its normal)
    if (this.surface?.poseAt(x, y, this.surfaceLevel(level))) {
      this.putCrate(crate, x, y, 0);
      return;
    }
    this.put(crate, x, y, CRATE / 2 + 1, false, 0, level);
    box.foot = crate.position.z;
  }

  /** A box's crate on its section: its centre over the surface, spun round its normal */
  private putCrate(crate: Mesh, x: number, y: number, now: number) {
    this.put(crate, x, y, CRATE / 2 + 1, true, crateTurn(now));
  }

  // ---- Boxes ----

  private placeBoxes(line: RacingLine) {
    const points = line.points;
    for (const share of BOX_ROWS) {
      const index = Math.floor(points.length * share);
      const p = points[index];
      const q = points[(index + 3) % points.length];
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      // Across the line
      const ax = -(q.y - p.y) / length;
      const ay = (q.x - p.x) / length;
      const room = Math.max(0, (line.clearance[index] ?? 20) - 6);
      const spacing = Math.min(BOX_SPACING, (2 * room) / (BOXES_PER_ROW - 1));
      for (let i = 0; i < BOXES_PER_ROW; i++) {
        const offset = (i - (BOXES_PER_ROW - 1) / 2) * spacing;
        this.addBox(p.x + ax * offset, p.y + ay * offset);
      }
    }
  }

  // ---- Each tick ----

  update(now: number) {
    this.ticks++;
    this.pickBoxes(now);
    for (const racer of this.racers) {
      if (racer.shieldUntil <= now) {
        this.removeShield(racer);
      }
    }
    this.updateHeld(now);
    this.updateEffects(now);
    this.updateThings(now);
    this.blasts.update(now);
    this.trails.update(now);
    this.drops.update(now);
  }

  private pickBoxes(now: number) {
    for (const box of this.boxes) {
      if (now - box.takenAt < this.boxRespawn) {
        continue;
      }
      for (const racer of this.racers) {
        if (
          racer.fallStart < 0 &&
          Math.hypot(racer.x - box.x, racer.y - box.y) < BOX_PICKUP &&
          // (a track with levels: not the box of the deck over or under the kart)
          (Number.isNaN(box.h) ||
            Number.isNaN(racer.h) ||
            // (floating higher or lower than it was put: a boss's arena's water)
            Math.abs(racer.h - box.h - (this.boxLift?.(box.x, box.y) ?? 0)) <=
              this.levels)
        ) {
          box.takenAt = now;
          const rolls = racer.power === null && racer.powerRollUntil < now;
          if (rolls) {
            racer.powerRollUntil = now + ROLL_TIME;
            racer.power = this.drawFor(racer);
            racer.powerUses = POWERS[racer.power].uses;
            racer.powerKept = false;
            // The AIs wait a bit (and the right moment) to use it
            racer.powerUseAt =
              now +
              ROLL_TIME +
              (topClass(racer)
                ? SHARP_WAIT + Math.random() * SHARP_WAIT_RANDOM
                : 600 + Math.random() * 2500);
          }
          if (racer.ai) {
            // (an AI's box: heard by its distance)
            this.host.itemSound?.("pickup", racer.x, racer.y);
          } else {
            this.host.sound("pickup");
            if (rolls) {
              this.host.sound("roll");
            }
          }
          break;
        }
      }
    }
  }

  /**
   * A box's object for the kart: the host's draw or by its place; the UFO twice in a
   * race at most (then drawn again without it)
   */
  private drawFor(racer: Racer): PowerId {
    const luck = racer.driver?.stats?.luck;
    const rank = this.host.rankOf(racer);
    let power = this.host.draw?.(racer) ?? drawPower(rank, Math.random(), luck);
    if (power === "ufo" && this.ufos >= UFO_MAX) {
      power = drawPower(rank, Math.random(), luck, ["ufo"]);
    }
    if (power === "ufo") {
      this.ufos++;
    }
    return power;
  }

  /** UFOs drawn in this race so far */
  get ufosDrawn(): number {
    return this.ufos;
  }

  /** The object can be used (drawn, not spinning out) */
  ready(racer: Racer, now: number): boolean {
    return (
      racer.power !== null &&
      now >= racer.powerRollUntil &&
      racer.spinUntil < now &&
      racer.fallStart < 0
    );
  }

  /** The AIs use their objects when it makes sense (or after a while anyway) */
  updateAi(racer: Racer, now: number) {
    if (!racer.ai || !this.ready(racer, now) || now < racer.powerUseAt) {
      return;
    }
    // (the game's own way first: the Épidémie's)
    const own = this.host.aiAim?.(racer, now);
    if (own !== undefined) {
      if (own) {
        this.use(racer, now, own);
        racer.powerUseAt = now + AI_GAME_REUSE;
      }
      return;
    }
    const waited = now - racer.powerUseAt > 6000;
    const power = racer.power as PowerId;
    const info = POWERS[power];
    const beside = this.beside(racer);
    // (200cc: a wider look ahead, the shot aimed at its target, ai/top-class.ts)
    const sharp = topClass(racer);
    const ahead = (range: number, cone: number) =>
      nearestAhead(racer, this.racers, range, cone, beside);
    const shotAt = (range: number, cone: number): PowerAim | null => {
      const target = ahead(range, sharp ? Math.min(cone, SHARP_CONE) : cone);
      return target ? (sharp ? aimAt(racer, target) : AIM_FORWARD) : null;
    };
    const following = (range: number) =>
      nearestAhead(racer, this.racers, range, 0.5, beside, {
        x: -Math.sin(racer.angle),
        y: -Math.cos(racer.angle),
      });
    // (an object it can hold, a kart close behind: held there a moment, a guard)
    if (info.hold && !racer.holding && !waited && following(AI_GUARD)) {
      this.hold(racer, now, true);
      racer.powerUseAt = now + AI_HOLD_TIME;
      return;
    }
    let aim: PowerAim | null = null;
    switch (power) {
      case "carrot":
      case "burger":
      case "shield": {
        aim = AIM_FORWARD;
        break;
      }
      case "snatch": {
        aim = this.snatchTarget(racer, now) ? AIM_FORWARD : null;
        break;
      }
      case "shuriken":
      case "magicHat": {
        const [range, cone] = AI_SHOTS[power];
        aim = shotAt(range, cone);
        break;
      }
      case "lightning": {
        const [range, cone] = AI_SHOTS[power];
        const target = ahead(range, cone);
        aim = target && !lightningProof(target) ? AIM_FORWARD : null;
        break;
      }
      case "rock":
      case "potion": {
        // (a kart ahead in its throw's reach: thrown to land on it)
        const rock = power === "rock";
        const speed = rock ? ROCK_SPEED : POTION_SPEED;
        const flight = rock ? ROCK_FLIGHT : POTION_FLIGHT;
        const longest = 6 + speed * flight;
        const target = ahead(longest, sharp ? SHARP_CONE : 0.9);
        const dist = target
          ? Math.hypot(target.x - racer.x, target.y - racer.y)
          : 0;
        if (target && dist > longest * LOB_MIN_SHARE) {
          const reach = lobReach(dist, speed, flight);
          aim = sharp ? aimAt(racer, target, reach) : { x: 0, y: 1, reach };
        } else if (!rock && following(70)) {
          aim = AIM_BACK;
        }
        break;
      }
      case "oil": {
        aim = following(70) ? AIM_BACK : null;
        break;
      }
      case "shockwave": {
        aim = this.racers.some(
          (other) =>
            other !== racer &&
            Math.hypot(other.x - racer.x, other.y - racer.y) <
              SHOCK_RADIUS * 0.6 &&
            beside(other)
        )
          ? AIM_FORWARD
          : null;
        break;
      }
      case "shootingStar":
      case "tripleStar": {
        aim = shotAt(110, 0.95);
        if (!aim && following(80)) {
          aim = AIM_BACK;
        }
        break;
      }
      case "rainbow":
      case "comet":
      case "elekBall": {
        // (behind in the race, or a straight road ahead)
        aim =
          this.host.rankOf(racer) > AI_BOOST_RANK || this.straightAhead(racer)
            ? AIM_FORWARD
            : null;
        break;
      }
      case "missile":
      case "tripleMissile": {
        aim = this.missileTarget(racer) ? AIM_FORWARD : null;
        break;
      }
      case "ufo": {
        aim = AIM_FORWARD;
        break;
      }
    }
    if (!aim && waited) {
      aim = info.kind === "trap" ? AIM_BACK : AIM_FORWARD;
    }
    if (aim) {
      this.use(racer, now, aim);
      racer.powerUseAt = now + (sharp ? SHARP_REUSE : 700);
    }
  }

  /**
   * The kart's object held behind it (`on`: its key pressed and held) or not any
   * more (let go: Powers.use throws it). Only an object that is held (PowerInfo.hold),
   * drawn, its kart not spinning. True: held.
   */
  hold(racer: Racer, now: number, on: boolean): boolean {
    if (!on) {
      racer.holding = false;
      return false;
    }
    if (!this.ready(racer, now) || !POWERS[racer.power as PowerId].hold) {
      return false;
    }
    racer.holding = true;
    return true;
  }

  /**
   * Uses the kart's object (one use). `aim`: where it goes, relative to the kart
   * (models/power.ts PowerAim): the shuriken, the stars and the hat go its way (the
   * hat never behind), the rock and the potion are thrown its way as far as its
   * reach (the potion aimed behind: broken there), the lightning strikes the nearest
   * kart that way; the others take no aim. An object held behind is let go so. Used up,
   * it stays now and then in Hat Trick's hand (race/talents.ts).
   */
  use(racer: Racer, now: number, aim: PowerAim = AIM_FORWARD) {
    racer.holding = false;
    if (!this.ready(racer, now)) {
      return;
    }
    const power = racer.power as PowerId;
    const aimed = aimFor(power, aim);
    const way = aimWay(racer.angle, aimed);
    racer.powerUses--;
    if (racer.powerUses <= 0) {
      racer.power = null;
    }
    if (!racer.ai) {
      this.host.sound("use");
    }
    const f = forward(racer);
    const level = this.levelOf(racer);
    const used = USE_SOUNDS[power];
    if (used) {
      // (the UFO's: everyone's, it goes for the first wherever it is; a missile's: its
      // prey's too)
      this.host.itemSound?.(
        used,
        racer.x,
        racer.y,
        power === "ufo"
          ? this.racers
          : used === "missile"
            ? [racer, this.missileTarget(racer)]
            : [racer]
      );
    }
    switch (power) {
      case "shockwave": {
        this.shockwave(racer, now);
        break;
      }
      case "lightning": {
        // (a race together: the host's own prey, where the karts differ a little)
        const target = this.givenPrey ?? this.lockTarget(racer, way);
        this.struck = target;
        if (!target) {
          // Nobody in sight: it strikes the road ahead
          const reach = LIGHTNING_RANGE * 0.5;
          this.bolt(
            now,
            racer.x + way.x * reach,
            racer.y + way.y * reach,
            level
          );
        }
        if (target) {
          this.markStrike(racer, target, now);
        } else {
          this.host.itemSound?.("lightning", racer.x, racer.y, [racer]);
        }
        break;
      }
      case "carrot": {
        this.host.setBonus(racer, CARROT.boost, CARROT.time * boostTime(racer));
        break;
      }
      case "burger": {
        this.host.setBonus(racer, BURGER.boost, BURGER.time * boostTime(racer));
        break;
      }
      case "magicHat": {
        // (the kart's speed ahead, its own the way aimed: ahead, as before)
        const ahead = Math.max(0, racer.speed);
        this.things.push({
          kind: "hat",
          x: racer.x + way.x * 6,
          y: racer.y + way.y * 6,
          vx: f.x * ahead + way.x * HAT_SPEED,
          vy: f.y * ahead + way.y * HAT_SPEED,
          level,
          owner: racer,
          ticks: 0,
          model: this.itemMesh("hat"),
        });
        break;
      }
      case "oil": {
        this.dropOil(racer, now);
        break;
      }
      case "shield": {
        racer.shieldUntil =
          now +
          SHIELD_TIME * this.boostOf(racer).shieldTime * shieldTime(racer);
        this.addShield(racer);
        break;
      }
      case "potion": {
        if (aimed.y >= 0) {
          this.throw(
            racer,
            "potion",
            POTION_SPEED,
            POTION_FLIGHT,
            way,
            aimed.reach
          );
          break;
        }
        this.host.itemSound?.("potion", racer.x, racer.y, [racer]);
        this.dropPuddle(
          racer,
          racer.x - f.x * DROP_BEHIND,
          racer.y - f.y * DROP_BEHIND,
          now,
          level
        );
        break;
      }
      case "rock": {
        this.throw(racer, "rock", ROCK_SPEED, ROCK_FLIGHT, way, aimed.reach);
        break;
      }
      case "shuriken": {
        const ahead = Math.max(0, racer.speed);
        const speed = SHURIKEN_SPEED * this.boostOf(racer).shurikenSpeed;
        this.things.push({
          kind: "shuriken",
          x: racer.x + way.x * 6,
          y: racer.y + way.y * 6,
          vx: f.x * ahead + way.x * speed,
          vy: f.y * ahead + way.y * speed,
          level,
          owner: racer,
          ticks: 0,
          model: this.itemMesh("shuriken"),
        });
        break;
      }
      case "shootingStar": {
        this.launchStar(racer, way, STAR.bounces);
        break;
      }
      case "tripleStar": {
        // (one of the three round the kart, straight on)
        this.launchStar(racer, way, STAR.bounces);
        break;
      }
      case "rainbow": {
        const time = RAINBOW.time * boostTime(racer);
        racer.rainbowUntil = now + time;
        this.host.setBonus(racer, RAINBOW.boost, time);
        break;
      }
      case "comet": {
        const time = COMET.time * boostTime(racer);
        racer.cometUntil = now + time;
        this.host.setBonus(racer, COMET.boost, time);
        break;
      }
      case "elekBall": {
        const time = ELEK.time * boostTime(racer);
        racer.elekUntil = now + time;
        this.host.setBonus(racer, ELEK.boost, time);
        break;
      }
      case "missile":
      case "tripleMissile": {
        this.launchMissile(racer);
        break;
      }
      case "ufo": {
        this.launchUfo(racer);
        break;
      }
      case "snatch": {
        // A ring around the kart: the nearest kart it touches with an object loses it
        this.ring(racer, now, 0xff_8a_2a, SNATCH_RADIUS);
        const target = this.snatchTarget(racer, now);
        this.lassos.throw(
          racer,
          target,
          target?.power ? this.lootLook(target.power) : null,
          now
        );
        if (target) {
          racer.power = target.power;
          racer.powerUses = target.powerUses;
          racer.powerKept = false;
          racer.powerRollUntil = now;
          racer.powerUseAt = now + 800;
          racer.holding = false;
          target.power = null;
          target.powerUses = 0;
          target.holding = false;
        }
        break;
      }
    }
    if (racer.power === null && this.keeps(racer, power)) {
      racer.power = power;
      racer.powerUses = 1;
      racer.powerKept = true;
      this.showKept(racer, now);
    }
  }

  /**
   * Is the object just used up still in its hand (Hat Trick's: race/talents.ts)? Never
   * the UFO (UFO_MAX a race)
   */
  protected keeps(racer: Racer, power: PowerId): boolean {
    return power !== "ufo" && keepsItem(racer, racer.powerKept);
  }

  /** An object kept: a hat pops where its kart is; the player's slot tells it too */
  protected showKept(racer: Racer, now: number) {
    this.blast(now, MAGIC, racer.x, racer.y, this.levelOf(racer));
    if (!racer.ai) {
      this.host.sound("pickup");
    }
    this.host.kept?.(racer, now);
  }

  /** A shooting star from the kart, `way` (the kart's speed ahead, its own that way) */
  private launchStar(
    racer: Racer,
    way: { x: number; y: number },
    bounces: number
  ) {
    const f = forward(racer);
    const ahead = Math.max(0, racer.speed);
    this.things.push({
      kind: "star",
      x: racer.x + way.x * 6,
      y: racer.y + way.y * 6,
      vx: f.x * ahead + way.x * STAR.speed,
      vy: f.y * ahead + way.y * STAR.speed,
      level: this.levelOf(racer),
      owner: racer,
      ticks: 0,
      bounces,
      bounced: false,
      model: this.itemMesh("star"),
    });
  }

  /**
   * Each object lying or flying on the ground now (the Peinture's splashes,
   * engine/arena/paint.ts): its kind (a thrown one: its payload), where it is, its
   * thrower, the object itself (the same while it lasts: its key). Nothing allocated:
   * read every step
   */
  eachThing(visit: PowerThingVisit) {
    for (const thing of this.things) {
      switch (thing.kind) {
        case "flash":
        case "strike": {
          break;
        }
        case "thrown": {
          visit(thing.payload, thing.x, thing.y, thing.owner, thing);
          break;
        }
        default: {
          visit(thing.kind, thing.x, thing.y, thing.owner, thing);
        }
      }
    }
  }

  // ---- The new objects: the missile, the UFO, the glows ----

  /** The missiles and UFOs in flight, with their prey (their beeps: item-sounds.ts) */
  homing(): HomingThing[] {
    return this.things.filter(
      (thing): thing is Extract<Thing, { kind: "missile" | "ufo" }> =>
        thing.kind === "missile" || thing.kind === "ufo"
    );
  }

  /**
   * The kart a missile goes for: the nearest in front of its thrower, never one
   * behind; in a race along the road (a bend may put it aside), in a battle in its
   * reach. Null: nobody (it goes straight on).
   */
  missileTarget(racer: Racer): Racer | null {
    const others = this.racers.filter(
      (other) => other !== racer && other.outAt < 0
    );
    const f = forward(racer);
    const from = this.lineIndexAt(racer.x, racer.y, this.levelOf(racer));
    const count = this.line?.points.length ?? 0;
    let best: Racer | null = null;
    let bestDist = this.battle ? MISSILE.battleRange : Infinity;
    for (const other of others) {
      const dx = other.x - racer.x;
      const dy = other.y - racer.y;
      let dist = Math.hypot(dx, dy);
      if (this.battle && other.fallStart >= 0) {
        continue;
      }
      if (from < 0 || dist < MISSILE.near) {
        if (dx * f.x + dy * f.y <= 0) {
          continue;
        }
      } else {
        // (further: ahead on the road, by half a lap at most)
        const at = this.lineIndexAt(other.x, other.y, this.levelOf(other));
        const ahead = (at - from + count) % count;
        if (ahead === 0 || ahead > count / 2) {
          continue;
        }
        dist = Math.max(dist, this.alongLine(from, ahead));
      }
      if (dist < bestDist) {
        best = other;
        bestDist = dist;
      }
    }
    return best;
  }

  /** How long the racing line is from its point `from`, `count` points on */
  private alongLine(from: number, count: number): number {
    const points = this.line?.points ?? [];
    let length = 0;
    for (let i = from; i < from + count; i++) {
      const a = points[i % points.length];
      const b = points[(i + 1) % points.length];
      length += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return length;
  }

  /**
   * The first kart (the UFO's prey): the best placed (a battle: the most hearts,
   * then the most hits given), still in play
   */
  leader(): Racer | null {
    let best: Racer | null = null;
    for (const racer of this.racers) {
      if (racer.outAt >= 0) {
        continue;
      }
      const rank = this.host.rankOf(racer);
      const bestRank = best ? this.host.rankOf(best) : Infinity;
      if (
        rank < bestRank ||
        (best && rank === bestRank && racer.hitsGiven > best.hitsGiven)
      ) {
        best = racer;
      }
    }
    return best;
  }

  /** A straight road ahead of an AI (its racing line); no line: as if it were */
  private straightAhead(racer: Racer): boolean {
    const line = this.line;
    const index = racer.ai?.lineIndex;
    if (!line || index === undefined || this.battle) {
      return true;
    }
    const points = line.points;
    const count = points.length;
    const a = points[index % count];
    const b = points[(index + STRAIGHT_POINTS) % count];
    const c = points[(index + 2 * STRAIGHT_POINTS) % count];
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const vx = c.x - b.x;
    const vy = c.y - b.y;
    const lengths = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    return lengths === 0 || (ux * vx + uy * vy) / lengths > STRAIGHT_COS;
  }

  /** The racing line's point nearest to (x, y) (-1: no line, a battle) */
  private lineIndexAt(x: number, y: number, level: number): number {
    if (!this.line || this.battle) {
      return -1;
    }
    // (two roads one over the other: its own level's, the nearest at all without one)
    const { points, heights } = this.line;
    const nearest = (apart: number) => {
      let best = -1;
      let bestDist = Infinity;
      for (const [i, point] of points.entries()) {
        const dist = (point.x - x) ** 2 + (point.y - y) ** 2;
        if (
          dist < bestDist &&
          !(heights && Math.abs(heights[i] - level) > apart)
        ) {
          best = i;
          bestDist = dist;
        }
      }
      return best;
    };
    const own = nearest(this.levels ?? Infinity);
    return own < 0 ? nearest(Infinity) : own;
  }

  /** A missile from the kart, after the kart its lock shows */
  private launchMissile(racer: Racer) {
    const f = forward(racer);
    const x = racer.x + f.x * 6;
    const y = racer.y + f.y * 6;
    const speed = Math.max(
      MISSILE.speed * this.boostOf(racer).missileSpeed,
      racer.speed + 1
    );
    const model = this.missileModel();
    const target = this.missileTarget(racer);
    this.things.push({
      kind: "missile",
      x,
      y,
      vx: f.x * speed,
      vy: f.y * speed,
      level: this.levelOf(racer),
      owner: racer,
      target,
      index: this.lineIndexAt(x, y, this.levelOf(racer)),
      ticks: 0,
      model,
      foe: !target && this.foe !== null,
      z: MISSILE.z,
    });
  }

  /**
   * A missile's step: along the racing line (no mountain crossed, the track's own
   * way) until close to its target, then straight at it; nothing breaks it. Its
   * target hit (or what it holds behind it: a missile comes from behind). False:
   * gone.
   */
  private updateMissile(
    thing: Extract<Thing, { kind: "missile" }>,
    now: number
  ) {
    thing.ticks++;
    if (thing.foe && this.foe) {
      return this.updateFoeMissile(thing, this.foe, now);
    }
    const target = thing.target;
    const life = target ? MISSILE.life : MISSILE.alone;
    if (thing.ticks > life || (target && target.outAt >= 0)) {
      this.blast(now, MISS, thing.x, thing.y, thing.level);
      return false;
    }
    // (a permit: faster, and faster than its target by as much more)
    const boost = this.boostOf(thing.owner).missileSpeed;
    const speed = Math.max(
      MISSILE.speed * boost,
      (target?.speed ?? 0) + 2.5 * boost
    );
    const dist = target
      ? Math.hypot(target.x - thing.x, target.y - thing.y)
      : Infinity;
    const fromX = thing.x;
    const fromY = thing.y;
    if (target && (thing.index < 0 || dist < MISSILE.home)) {
      // (close: straight at it)
      thing.index = -1;
      const step = Math.min(speed, dist);
      thing.x += ((target.x - thing.x) / (dist || 1)) * step;
      thing.y += ((target.y - thing.y) / (dist || 1)) * step;
      thing.level = this.levelOf(target);
    } else if (thing.index >= 0 && this.line) {
      // (along the line, point after point)
      const points = this.line.points;
      const heights = this.line.heights;
      let left = speed;
      while (left > 0) {
        const next = points[(thing.index + 1) % points.length];
        const d = Math.hypot(next.x - thing.x, next.y - thing.y);
        if (d <= left) {
          thing.x = next.x;
          thing.y = next.y;
          thing.index = (thing.index + 1) % points.length;
          left -= d;
        } else {
          thing.x += ((next.x - thing.x) / d) * left;
          thing.y += ((next.y - thing.y) / d) * left;
          left = 0;
        }
      }
      thing.level =
        heights && !Number.isNaN(thing.level)
          ? heights[thing.index]
          : this.follow(thing.x, thing.y, thing.level);
    } else {
      // (nobody to go for: straight on)
      thing.x += thing.vx;
      thing.y += thing.vy;
      thing.level = this.follow(thing.x, thing.y, thing.level);
    }
    const dx = thing.x - fromX;
    const dy = thing.y - fromY;
    if (dx !== 0 || dy !== 0) {
      thing.vx = dx;
      thing.vy = dy;
    }
    this.orient(
      thing.model,
      thing.x,
      thing.y,
      // (after a kart in the air: up to it)
      3 + (target && thing.index < 0 ? this.riseOf(target) : 0),
      thing.vx,
      thing.vy,
      thing.level
    );
    if (this.ticks % 3 === 0) {
      this.missileSmoke(now, thing.model);
    }
    if (target && dist < MISSILE.radius && target.fallStart < 0) {
      // (its target still getting over a hit — spinning, somersaulting, safe
      // after it: the missile bursts on it to no effect, no missiles in a row;
      // hit() leaves a safe kart alone)
      this.missileBlast(thing, target, now, { x: fromX, y: fromY });
      return false;
    }
    return true;
  }

  /**
   * A missile after the foe, in 3D: at it while it can be hit (turning to it, not at
   * once; climbing to its height to meet it where it is, its head in the air), bursting
   * where it touches its body (PowersFoe.struck), in the air; straight on near the
   * ground while it cannot (out of reach under the sand); gone after its life or on a
   * wall (the ground under it is followed, never hit)
   */
  private updateFoeMissile(
    thing: Extract<Thing, { kind: "missile" }>,
    foe: PowersFoe,
    now: number
  ): boolean {
    // (a boss of several bodies: the one it heads to)
    const spot = foe.target({
      x: thing.x,
      y: thing.y,
      vx: thing.vx,
      vy: thing.vy,
    });
    const level = thing.level;
    const z = thing.z ?? MISSILE.z;
    if (thing.ticks > MISSILE.life || this.isWall(thing.x, thing.y, level)) {
      this.blast(now, MISS, thing.x, thing.y, level, z);
      return false;
    }
    const speed = MISSILE.speed * this.boostOf(thing.owner).missileSpeed + 1;
    let rise = (MISSILE.z - z) * 0.2;
    if (spot) {
      const dist = Math.hypot(spot.x - thing.x, spot.y - thing.y);
      // (turning towards it, not at once: a curve)
      const tx = (spot.x - thing.x) / (dist || 1);
      const ty = (spot.y - thing.y) / (dist || 1);
      const vx = thing.vx / (Math.hypot(thing.vx, thing.vy) || 1);
      const vy = thing.vy / (Math.hypot(thing.vx, thing.vy) || 1);
      const turn = Math.min(1, 0.25 + thing.ticks / 60);
      const wx = vx + (tx - vx) * turn;
      const wy = vy + (ty - vy) * turn;
      const w = Math.hypot(wx, wy) || 1;
      thing.vx = (wx / w) * speed;
      thing.vy = (wy / w) * speed;
      // (its height: the foe's by the time it gets there)
      const eta = Math.max(1, dist / speed);
      rise = ((spot.z ?? 0) - z) / eta;
    }
    rise = Math.max(-MISSILE.climb, Math.min(MISSILE.climb, rise));
    // (two half steps: nothing thin flown through between two ticks)
    for (let k = 1; k <= 2; k++) {
      const x = thing.x + (thing.vx * k) / 2;
      const y = thing.y + (thing.vy * k) / 2;
      const at = Math.max(MISSILE.z, z + (rise * k) / 2);
      if (spot && this.foeStruck(foe, spot, x, y, at)) {
        thing.level = this.follow(x, y, level);
        this.blast(now, HIT, x, y, thing.level, at);
        foe.hit("missile", thing.owner, now);
        return false;
      }
    }
    thing.x += thing.vx;
    thing.y += thing.vy;
    thing.z = Math.max(MISSILE.z, z + rise);
    thing.level = this.follow(thing.x, thing.y, level);
    this.orient(
      thing.model,
      thing.x,
      thing.y,
      thing.z,
      thing.vx,
      thing.vy,
      thing.level
    );
    if (this.ticks % 3 === 0) {
      this.missileSmoke(now, thing.model);
    }
    return true;
  }

  /** A missile at (x, y), `z` over the ground, touches the foe (its body, else its circle) */
  private foeStruck(
    foe: PowersFoe,
    spot: { x: number; y: number; radius: number },
    x: number,
    y: number,
    z: number
  ): boolean {
    if (foe.struck) {
      return foe.struck(x, y, z, MISSILE.radius);
    }
    return Math.hypot(spot.x - x, spot.y - y) < spot.radius + MISSILE.radius;
  }

  /**
   * A missile bursting on its target: every kart in its blast is hit (its thrower
   * too), each by the usual rules (safe, shields, the elek ball, the comet). Its
   * target meets it from where it came (what it holds behind stops it).
   */
  private missileBlast(
    thing: Extract<Thing, { kind: "missile" }>,
    target: Racer,
    now: number,
    from: { x: number; y: number }
  ) {
    const level = this.levelOf(target);
    this.blast(now, HIT, target.x, target.y, level);
    this.host.itemSound?.("missileBlast", target.x, target.y, [target]);
    this.hit(target, now, SPIN_HIT, thing.owner, { from });
    for (const racer of this.touching(
      target.x,
      target.y,
      MISSILE.blast,
      level
    )) {
      if (racer !== target) {
        this.hit(racer, now, SPIN_HIT, thing.owner, {
          from: { x: target.x, y: target.y },
        });
      }
    }
  }

  /**
   * The UFO from over the kart: after the first kart; the first's own flies off into
   * space (no effect)
   */
  private launchUfo(racer: Racer) {
    const leader = this.leader();
    const target = leader === racer ? null : leader;
    const model = this.ufoModel();
    const beam = model.userData["beam"] as Mesh;
    // (low just ahead of its kart, in sight, then up over the track)
    const f = forward(racer);
    const x = racer.x + f.x * 14;
    const y = racer.y + f.y * 14;
    this.things.push({
      kind: "ufo",
      x,
      y,
      z: this.ground(x, y, this.levelOf(racer)) + UFO.height * 0.35,
      owner: racer,
      target,
      phase: target ? "fly" : "leave",
      ticks: 0,
      age: 0,
      model,
      beam,
    });
  }

  /**
   * The UFO's step: over the track (over the mountains: its height over the ground
   * under it) to its prey, a beam on it (a heavy hit: a shield breaks taking it, the
   * elek ball keeps it off), then away into the sky. False: gone.
   */
  private updateUfo(thing: Extract<Thing, { kind: "ufo" }>, now: number) {
    thing.ticks++;
    thing.age++;
    const target = thing.target;
    if (thing.age > UFO.life && thing.phase !== "leave") {
      thing.phase = "leave";
      thing.ticks = 0;
    }
    thing.beam.visible = false;
    (thing.model.userData["rings"] as Group).visible = false;
    switch (thing.phase) {
      case "fly": {
        const t = target as Racer;
        const dx = t.x - thing.x;
        const dy = t.y - thing.y;
        const dist = Math.hypot(dx, dy);
        const speed = Math.max(UFO.speed, t.speed * 1.6 + 1);
        const step = Math.min(speed, dist);
        thing.x += (dx / (dist || 1)) * step;
        thing.y += (dy / (dist || 1)) * step;
        // (its prey's level: over the deck it is on, not under it)
        const floor =
          this.ground(thing.x, thing.y, this.levelOf(t)) + UFO.height;
        // (up quickly over a ridge, down gently after it)
        thing.z =
          floor > thing.z
            ? Math.min(
                floor,
                thing.z + Math.max(UFO.climb, floor - thing.z - UFO.height)
              )
            : thing.z + (floor - thing.z) * 0.05;
        if (dist < 4 && t.fallStart < 0) {
          thing.phase = "beam";
          thing.ticks = 0;
          this.host.itemSound?.("ufoLaser", t.x, t.y, [t]);
        }
        break;
      }
      case "beam": {
        const t = target as Racer;
        thing.x += (t.x - thing.x) * 0.5;
        thing.y += (t.y - thing.y) * 0.5;
        const ground = this.ground(t.x, t.y, this.levelOf(t));
        const length = Math.max(1, thing.z - ground);
        this.showBeam(thing, length);
        (thing.beam.material as MeshBasicMaterial).opacity =
          0.45 + 0.25 * Math.sin(thing.ticks * 0.8);
        if (thing.ticks === Math.floor(UFO.beam / 2)) {
          this.flash(
            now,
            IMG + "bolt.png",
            t.x,
            t.y,
            8,
            24,
            400,
            this.levelOf(t)
          );
          this.blast(now, BEAM, t.x, t.y, this.levelOf(t));
          this.hit(t, now, SPIN_HIT, thing.owner, { heavy: true });
        }
        if (thing.ticks >= UFO.beam) {
          thing.phase = "leave";
          thing.ticks = 0;
        }
        break;
      }
      case "leave": {
        // (off into the sky, faster and faster)
        thing.z += 0.5 + thing.ticks * 0.08;
        if (thing.ticks > UFO.leave) {
          return false;
        }
        break;
      }
    }
    thing.model.position.set(thing.x, -thing.y, thing.z);
    // (its pilot looks at who watches it, swaying a little)
    const eye = this.host.eye?.();
    const facing = eye
      ? Math.atan2(eye.y + thing.y, eye.x - thing.x) + Math.PI / 2
      : 0;
    thing.model.rotation.z = facing + 0.5 * Math.sin(thing.age * 0.035);
    return true;
  }

  /**
   * Each step: the comet's fire hits the karts it touches (heavy), the elek ball
   * pushes them aside
   */
  private updateEffects(now: number) {
    for (const racer of this.racers) {
      if (racer.fallStart >= 0) {
        continue;
      }
      const level = this.levelOf(racer);
      if (racer.cometUntil > now) {
        for (const other of this.touching(
          racer.x,
          racer.y,
          COMET.radius,
          level
        )) {
          if (
            other !== racer &&
            other.safeUntil <= now &&
            this.abreast(racer, other)
          ) {
            this.hit(other, now, SPIN_HIT, racer, { heavy: true });
          }
        }
      }
      if (racer.elekUntil > now) {
        this.elekPush(racer, now, level);
      }
    }
  }

  /** The elek ball's kart pushes aside the karts it touches (its golden shield) */
  private elekPush(racer: Racer, now: number, level: number) {
    const f = forward(racer);
    // (its right: the karts its way across)
    const rx = f.y;
    const ry = -f.x;
    for (const other of this.touching(racer.x, racer.y, ELEK.radius, level)) {
      if (
        other === racer ||
        other.elekUntil > now ||
        !this.abreast(racer, other) ||
        (this.pushed.get(other) ?? -Infinity) + ELEK.every > now
      ) {
        continue;
      }
      this.pushed.set(other, now);
      if (other.shieldUntil > now) {
        // (a shield takes the shock and goes, as the shockwave's)
        this.hit(other, now, 0);
        continue;
      }
      const side =
        Math.sign((other.x - racer.x) * rx + (other.y - racer.y) * ry) || 1;
      const push = ELEK.push * shockTaken(other);
      other.knockX += rx * side * push;
      other.knockY += ry * side * push;
      other.accelerationLevel *= shockSpeed(other);
      this.flash(
        now,
        IMG + "lightning.png",
        other.x,
        other.y,
        6,
        6,
        300,
        level
      );
    }
  }

  /** A colour of the rainbow (hue 0..1) */
  /** The UFO's beam and its rings (one of each, shared) */
  private shapesOf() {
    if (!this.shapes) {
      // (along z: the world's up)
      const beam = new CylinderGeometry(1.4, 5, 1, 16, 1, true);
      beam.rotateX(Math.PI / 2);
      const ring = inked(
        [{ shape: new TorusGeometry(1, 0.07, 5, 20), color: "#ffd83d" }],
        0.05
      );
      this.shapes = { beam, ring };
    }
    return this.shapes;
  }

  /** A missile, its nose along y */
  private missileModel(): Mesh {
    return this.itemMesh("missile");
  }

  private missileSmoke(now: number, missile: Object3D) {
    this.trails.add(now, this.water ? "foam" : "missile", missile.position);
  }

  /** The UFO: a saucer and its pilot; its beam under it and its rings (hidden) */
  private ufoModel(): Group {
    const shapes = this.shapesOf();
    const group = new Group();
    const saucer = this.itemMesh("ufo");
    const beam = new Mesh(shapes.beam, this.meshMaterial(0xff_f0_80, 0.5));
    const rings = new Group();
    for (let i = 0; i < UFO_RINGS; i++) {
      const ring = new Mesh(shapes.ring, this.auras.glow);
      ring.renderOrder = ITEM_ORDER;
      rings.add(ring);
    }
    beam.visible = rings.visible = false;
    group.add(saucer, beam, rings);
    group.userData["beam"] = beam;
    group.userData["rings"] = rings;
    this.scene.add(group);
    return group;
  }

  /** The beam's light down to the ground (`length`), its rings going up it */
  private showBeam(thing: Extract<Thing, { kind: "ufo" }>, length: number) {
    const { beam, model } = thing;
    const rings = model.userData["rings"] as Group;
    beam.visible = rings.visible = true;
    beam.scale.set(1, 1, length);
    beam.position.set(0, 0, -length / 2);
    rings.children.forEach((ring, i) => {
      const up = (thing.ticks / 38 + i / UFO_RINGS) % 1;
      ring.position.z = -length * (1 - up);
      ring.scale.setScalar(5.2 - 3.6 * up);
    });
  }

  /** A model `z` over the ground at (x, y), its nose (its y) turned to (vx, vy) */
  private orient(
    model: Object3D,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    level: number
  ) {
    model.position.set(x, -y, this.ground(x, y, level) + z);
    // (world y is the map's -y)
    this.way.set(vx, -vy, 0).normalize();
    model.quaternion.setFromUnitVectors(NOSE, this.way);
  }

  // ---- Hits ----

  /**
   * A kart hit (`by` another one): spins out, slowed (a shield takes the hit instead;
   * an object from behind meets what it holds there first, an object its stars round
   * it). `how.heavy`: a heavy hit, a somersault (models/flip.ts), longer. True: hit.
   */
  hit(
    racer: Racer,
    now: number,
    spin: number,
    by: Racer | null = null,
    how: HitHow = {}
  ): boolean {
    if (racer.fallStart >= 0 || racer.safeUntil > now) {
      return false;
    }
    // (the elek ball's golden shield never breaks; the comet's fire burns through)
    if (racer.elekUntil > now || racer.cometUntil > now) {
      return false;
    }
    if (how.from && this.guard(racer, now, how.from, by)) {
      return false;
    }
    if (racer.shieldUntil > now) {
      racer.shieldUntil = -1;
      this.removeShield(racer);
      this.shieldBroken(racer);
      return false;
    }
    const heavy = !!how.heavy;
    // (Punk Fox gets over it sooner)
    racer.spinUntil =
      now + (heavy ? Math.max(spin, HEAVY_SPIN) : spin) * spinShare(racer);
    racer.flipAt = heavy ? now : -1;
    racer.safeUntil = racer.spinUntil + SAFE_AFTER_HIT;
    racer.accelerationLevel *= HIT_SPEED;
    if (racer.ai) {
      // (an AI hit: heard by its distance)
      this.host.itemSound?.(heavy ? "flip" : "spin", racer.x, racer.y);
    } else {
      this.host.sound(heavy ? "flip" : "hit");
    }
    this.host.onHit?.(racer, now, by === racer ? null : by);
    return true;
  }

  /**
   * An object reaching the kart from `from`: one of its stars round it takes it, or
   * (from behind) the object it holds there: a star or a hat broken in its place, a
   * rock bursting on its back (its holder somersaults), a potion breaking on it (its
   * holder sickened). True: the kart is not hit by the object itself.
   */
  private guard(
    racer: Racer,
    now: number,
    from: { x: number; y: number },
    by: Racer | null
  ): boolean {
    if (this.orbiting(racer, now)) {
      this.loseOrbitStar(racer, now);
      return true;
    }
    if (!racer.holding || !racer.power) {
      return false;
    }
    const f = forward(racer);
    if ((from.x - racer.x) * f.x + (from.y - racer.y) * f.y >= 0) {
      return false;
    }
    const power = racer.power;
    this.breakHeld(racer, now);
    if (power === "rock") {
      this.hit(racer, now, SPIN_HIT, by, { heavy: true });
    } else if (power === "potion") {
      this.sicken(racer, now);
    }
    return true;
  }

  /** Where the kart's held object is (behind it) */
  private heldAt(racer: Racer): { x: number; y: number } {
    const f = forward(racer);
    return { x: racer.x - f.x * HELD_BEHIND, y: racer.y - f.y * HELD_BEHIND };
  }

  /** The object held behind the kart broken (one use gone): its burst */
  private breakHeld(racer: Racer, now: number) {
    const power = racer.power;
    const { x, y } = this.heldAt(racer);
    racer.holding = false;
    racer.powerUses--;
    if (racer.powerUses <= 0) {
      racer.power = null;
      racer.powerUses = 0;
    }
    const level = this.levelOf(racer);
    if (power === "rock") {
      this.blast(now, HELD_ROCK, x, y, level);
    } else if (power === "potion") {
      this.potionCloud(now, x, y, level);
    } else {
      this.blast(now, POOF, x, y, level);
    }
  }

  /** The potion's effect: the view blurred, slowed (a shield keeps it off) */
  protected sicken(racer: Racer, now: number) {
    if (
      racer.shieldUntil > now ||
      racer.elekUntil > now ||
      racer.cometUntil > now ||
      racer.fallStart >= 0
    ) {
      return;
    }
    racer.poisonUntil = Math.max(racer.poisonUntil, now + POISON_TIME);
    if (racer.slowUntil <= now) {
      racer.slowUntil = now + SLOW.time;
      this.host.setBonus(racer, SLOW.factor, SLOW.time);
    }
  }

  /** The kart's three stars turn round it (drawn, not fallen) */
  protected orbiting(racer: Racer, now: number): boolean {
    return (
      racer.power === "tripleStar" &&
      racer.powerUses > 0 &&
      now >= racer.powerRollUntil &&
      racer.fallStart < 0
    );
  }

  /** The items heard as long as they last: each kart's stars round it, its rainbow, a UFO */
  soundLoops(now: number): ItemLoop[] {
    const loops: ItemLoop[] = [];
    for (const racer of this.racers) {
      if (this.orbiting(racer, now)) {
        loops.push({ racer, kind: "tripleStar" });
      }
      if (racer.rainbowUntil > now) {
        loops.push({ racer, kind: "rainbow" });
      }
    }
    for (const thing of this.things) {
      if (thing.kind === "ufo" && thing.target && thing.phase !== "leave") {
        loops.push({ racer: thing.target, kind: "ufo", at: thing });
      }
    }
    return loops;
  }

  /** One star of the kart's round it gone (broken, or into a kart) */
  private loseOrbitStar(racer: Racer, now: number) {
    racer.powerUses--;
    if (racer.powerUses <= 0) {
      racer.power = null;
      racer.powerUses = 0;
    }
    this.blast(now, POOF, racer.x, racer.y, this.levelOf(racer));
  }

  /**
   * Each step: what is held behind the karts (a rock touched by a kart bursts, that
   * kart somersaulting; a potion breaks on it), the stars round them (a kart they
   * touch spins out, a star gone)
   */
  private updateHeld(now: number) {
    for (const racer of this.racers) {
      if (racer.holding && (!racer.power || !POWERS[racer.power].hold)) {
        racer.holding = false;
      }
      if (racer.holding && racer.fallStart < 0) {
        const power = racer.power;
        if (power === "rock" || power === "potion") {
          const { x, y } = this.heldAt(racer);
          const other = this.touching(
            x,
            y,
            HELD_TOUCH,
            this.levelOf(racer)
          ).find((kart) => kart !== racer && kart.safeUntil <= now);
          if (other) {
            this.breakHeld(racer, now);
            if (power === "rock") {
              this.hit(other, now, SPIN_HIT, racer, { heavy: true });
            } else {
              this.sicken(other, now);
            }
          }
        }
      }
      if (this.orbiting(racer, now)) {
        const other = this.touching(
          racer.x,
          racer.y,
          ORBIT.touch,
          this.levelOf(racer)
        ).find((kart) => kart !== racer && kart.safeUntil <= now);
        if (other && this.hit(other, now, SPIN_SLIP, racer)) {
          this.loseOrbitStar(racer, now);
        }
      }
    }
  }

  /** Two karts touched: a shield shocks the other one */
  contact(a: Racer, b: Racer, now: number) {
    for (const [shielded, other] of [
      [a, b],
      [b, a],
    ]) {
      if (
        shielded.shieldUntil > now &&
        other.shieldUntil <= now &&
        // (the elek ball's kart: the shock taken by its golden shield, both kept)
        other.elekUntil <= now
      ) {
        this.hit(other, now, SPIN_HIT, shielded);
        shielded.shieldUntil = -1;
        this.removeShield(shielded);
        this.shieldBroken(shielded);
        return;
      }
    }
  }

  /**
   * An expanding ring around the kart (an effect only): flat on a map, turned to an
   * anti-gravity section's surface, laid on the ground point by point on a relief
   */
  private ring(
    racer: Racer,
    now: number,
    color: number,
    radius: number,
    /** Its hole (a share of its radius) */
    inner = RING_INNER
  ) {
    const ring = new Mesh(
      new RingGeometry(inner, 1, RING_SEGMENTS),
      this.meshMaterial(color, 0.8)
    );
    const { x, y } = racer;
    const level = this.levelOf(racer);
    let drape: Drape | undefined;
    if (this.relief && !this.surface?.poseAt(x, y, this.surfaceLevel(level))) {
      drape = { x, y, level, inner };
      ring.position.set(x, -y, 0);
      // (its points move: never culled by the sphere of its first shape)
      ring.frustumCulled = false;
      this.drape(ring, drape, radius * 0.2);
    } else {
      this.put(ring, x, y, 1, true, 0, level);
    }
    this.scene.add(ring);
    this.things.push({
      kind: "flash",
      at: now,
      life: 450,
      object: ring,
      grow: radius,
      drape,
    });
  }

  /**
   * A ring of radius `size` laid on the relief round its centre: each of its points
   * on the ground under it (its level's), a little over it
   */
  private drape(ring: Mesh, centre: Drape, size: number) {
    const position = ring.geometry.getAttribute("position") as BufferAttribute;
    const row = RING_SEGMENTS + 1;
    for (let i = 0; i < row; i++) {
      const angle = (i / RING_SEGMENTS) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let j = 0; j < 2; j++) {
        const r = size * (j === 0 ? centre.inner : 1);
        // (world y is the map's -y)
        position.setXYZ(
          j * row + i,
          cos * r,
          sin * r,
          this.ground(centre.x + cos * r, centre.y - sin * r, centre.level) +
            RELIEF_LIFT
        );
      }
    }
    position.needsUpdate = true;
  }

  /** The explosions (made with the scene's first), where the next one goes off */
  private readonly blasts = new Blasts(
    this.scene,
    () => this.host.eye?.() ?? null
  );
  private readonly blastSpot = new Object3D();
  /** The thrown items: their shapes, their one material, their trails */
  private readonly itemShapes = new Map<ItemModel, BufferGeometry>();
  private itemLook: MeshToonMaterial | null = null;
  private starLook: MeshBasicMaterial | null = null;
  private readonly itemTurn = new Euler();
  private readonly trails = new ItemTrails(this.scene);
  /** The bubbles coming up in the puddles */
  private readonly drops = new ItemTrails(this.scene);
  /** What surrounds the karts; where one is, its axes (x right, y up, z behind) */
  private readonly auras = new Auras(
    this.scene,
    () => this.host.eye?.() ?? null,
    this.options.water
  );
  /** The snatches' grapples; the objects they bring back (their icons) */
  private readonly lassos = new Lassos(this.scene, () => ({
    claw: this.itemLooks().item,
    rope: this.auras.glow,
  }));
  /** The lightning's clouds and bolts */
  private readonly storms = new Storms(
    this.scene,
    () => this.host.eye?.() ?? null,
    () => ({ cloud: this.itemLooks().item, ring: this.auras.glow })
  );
  private readonly loots = new Map<PowerId, SpriteMaterial>();
  private readonly preySpot = new Object3D();
  private readonly auraSpot = new Object3D();
  private readonly auraPose: AuraPose = {
    position: this.auraSpot.position,
    quaternion: this.auraSpot.quaternion,
    size: 1,
  };

  /** The prey of the last lightning used; the one the host told (a guest's replay) */
  protected struck: Racer | null = null;
  protected givenPrey: Racer | null = null;

  /** The lightning's mark: its two materials (made once) */
  private strikeParts: {
    mark: MeshBasicMaterial;
    timer: MeshBasicMaterial;
  } | null = null;
  /** The drawings of its own (disposed with it) */
  private readonly drawings: Texture[] = [];

  /** A stand-in of each thrower where its shot is (what stops a kart there: blocked) */
  private readonly probes = new Map<Racer, Racer>();

  // ---- The track's levels ----

  /** The level a kart is on (its height); NaN: a map without levels */
  private levelOf(racer: Racer): number {
    return this.levels === null ? Number.NaN : racer.h;
  }

  /**
   * `level` for the surfaces (SurfacePlacer.poseAt): none on a map without levels
   * (every section holds what is there, as before)
   */
  private surfaceLevel(level: number): number | undefined {
    return Number.isNaN(level) ? undefined : level;
  }

  /** The ground at (x, y) for what is on `level` (NaN: the only ground) */
  private ground(x: number, y: number, level: number): number {
    if (this.water && !Number.isNaN(level)) {
      return level;
    }
    return Number.isNaN(level)
      ? this.host.heightAt(x, y)
      : this.host.heightAt(x, y, level);
  }

  private isWall(x: number, y: number, level: number): boolean {
    return Number.isNaN(level)
      ? this.host.isWall(x, y)
      : this.host.isWall(x, y, level);
  }

  /** The level of what has moved to (x, y) from `level`: its ground there */
  private follow(x: number, y: number, level: number): number {
    if (Number.isNaN(level)) {
      return level;
    }
    const h = this.host.heightAt(x, y, level);
    // (in the water: from where it was thrown, smoothly to the track's height)
    return this.water ? level + (h - level) * WATER_FOLLOW : h;
  }

  /**
   * Is the kart on `level`: the ground it is on is the one found where it is from
   * that level (not the other tunnel's, over or under it)
   */
  private onLevel(racer: Racer, level: number): boolean {
    if (this.levels === null || Number.isNaN(level) || Number.isNaN(racer.h)) {
      return true;
    }
    if (this.water) {
      return Math.abs(racer.h - level) <= WATER_REACH;
    }
    return (
      Math.abs(
        this.host.heightAt(racer.x, racer.y, level) -
          this.host.heightAt(racer.x, racer.y, racer.h)
      ) <= this.levels
    );
  }

  /** The karts on the level of `racer` (every kart on a map without levels) */
  private beside(racer: Racer): (other: Racer) => boolean {
    const level = this.levelOf(racer);
    return (other) => this.onLevel(other, level);
  }

  /** Where a throw `way` starts, its speed (the kart's ahead, its own that way) */
  private throwStart(
    racer: Racer,
    way: { x: number; y: number },
    speed: number,
    reach: number
  ) {
    const f = forward(racer);
    const ahead = Math.max(0, racer.speed);
    const own = speed * lobShare(reach);
    return {
      x: racer.x + way.x * 6,
      y: racer.y + way.y * 6,
      vx: f.x * ahead + way.x * own,
      vy: f.y * ahead + way.y * own,
    };
  }

  /** The kart the lightning strikes aimed `way`: the nearest that way, if any */
  private lockTarget(racer: Racer, way: { x: number; y: number }) {
    return nearestAhead(
      racer,
      this.racers,
      LIGHTNING_RANGE,
      LIGHTNING_CONE,
      this.beside(racer),
      way
    );
  }

  /**
   * What the sight of the kart's object aimed so shows (null: no object, or one that
   * takes no aim): a shot's line, a lob's arc and where it lands, a lock's target
   */
  sightOf(racer: Racer, aim: PowerAim): PowerSight | null {
    const power = racer.power;
    const kind = power ? POWERS[power].aim : "none";
    if (!power || kind === "none") {
      return null;
    }
    const aimed = aimFor(power, aim);
    const way = aimWay(racer.angle, aimed);
    const points: PowerSight["points"] = [];
    switch (kind) {
      case "line": {
        const length = SIGHT_LINE[power] ?? 80;
        for (let i = 0; i < SIGHT_DOTS; i++) {
          const d = 8 + ((length - 8) * i) / (SIGHT_DOTS - 1);
          points.push({ x: racer.x + way.x * d, y: racer.y + way.y * d, z: 1 });
        }
        return { kind, points, spot: null, target: null };
      }
      case "lob": {
        const f = forward(racer);
        if (power === "potion" && aimed.y < 0) {
          // (dropped behind: where it lies)
          const spot = {
            x: racer.x - f.x * DROP_BEHIND,
            y: racer.y - f.y * DROP_BEHIND,
            radius: PUDDLE_RADIUS,
          };
          return { kind, points, spot, target: null };
        }
        const rock = power === "rock";
        const flight = rock ? ROCK_FLIGHT : POTION_FLIGHT;
        const start = this.throwStart(
          racer,
          way,
          rock ? ROCK_SPEED : POTION_SPEED,
          aimed.reach
        );
        for (let i = 1; i <= SIGHT_DOTS; i++) {
          const ticks = (flight * i) / SIGHT_DOTS;
          const t = ticks / flight;
          points.push({
            x: start.x + start.vx * ticks,
            y: start.y + start.vy * ticks,
            z: 3 + 14 * t * (1 - t),
          });
        }
        const end = points.at(-1) as { x: number; y: number };
        const spot = {
          x: end.x,
          y: end.y,
          radius: rock
            ? ROCK_BLAST * this.boostOf(racer).rockBlast
            : PUDDLE_RADIUS,
        };
        return { kind, points, spot, target: null };
      }
      case "lock": {
        // (a missile: the kart it will go for, wherever the aim)
        const missile = power === "missile" || power === "tripleMissile";
        const target = missile
          ? this.missileTarget(racer)
          : this.lockTarget(racer, way);
        const reach = LIGHTNING_RANGE * 0.5;
        const spot = target
          ? null
          : {
              x: racer.x + way.x * reach,
              y: racer.y + way.y * reach,
              radius: 6,
            };
        return { kind, points, spot, target };
      }
    }
  }

  /**
   * The player's sight while it holds its object's key (null: none): the dots of the
   * way, the mark where it lands, the target over a kart
   */
  sight(racer: Racer, aim: PowerAim | null, now = 0) {
    const shown = aim ? this.sightOf(racer, aim) : null;
    if (!shown && !this.sightParts) {
      return;
    }
    const parts = this.sightParts ?? this.makeSight();
    const color = shown ? SIGHT_COLOR[shown.kind] : 0xff_ff_ff;
    const level = this.levelOf(racer);
    parts.dots.forEach((dot, i) => {
      const point = shown?.points[i];
      dot.visible = !!point;
      if (point) {
        this.place(dot, point.x, point.y, point.z, level);
      }
    });
    (parts.dots[0].material as SpriteMaterial).color.setHex(color);
    const spot = shown?.spot;
    parts.ring.visible = !!spot;
    if (spot) {
      (parts.ring.material as MeshBasicMaterial).color.setHex(color);
      parts.ring.scale.set(spot.radius, spot.radius, 1);
      this.put(parts.ring, spot.x, spot.y, 0.3, true, 0, level);
    }
    const target = shown?.target;
    parts.lock.visible = !!target;
    if (target) {
      const pulse = 1 + 0.12 * Math.sin(now / 90);
      parts.lock.scale.set(SIGHT_LOCK * pulse, SIGHT_LOCK * pulse, 1);
      parts.lock.material.rotation = now / 400;
      this.place(
        parts.lock,
        target.x,
        target.y,
        SIGHT_LOCK_LIFT,
        this.levelOf(target)
      );
    }
  }

  /** The sight's parts, made the first time it shows (hidden) */
  private makeSight() {
    const material = this.sightMaterial();
    const dots = Array.from({ length: SIGHT_DOTS }, () => {
      const dot = new Sprite(material);
      dot.scale.set(SIGHT_DOT, SIGHT_DOT, 1);
      dot.renderOrder = 10;
      this.scene.add(dot);
      return dot;
    });
    const ring = new Mesh(
      new RingGeometry(0.82, 1, 32),
      this.meshMaterial(0xff_ff_ff, 0.85)
    );
    this.scene.add(ring);
    const lock = this.sprite(IMG + "aim-lock.svg", SIGHT_LOCK, SIGHT_LOCK);
    lock.material.depthTest = false;
    lock.renderOrder = 11;
    this.sightParts = { dots, ring, lock };
    return this.sightParts;
  }

  /** The nearest kart in the snatch's ring holding an object (drawn), if any */
  private snatchTarget(racer: Racer, now: number): Racer | null {
    let best: Racer | null = null;
    let bestDist = SNATCH_RADIUS;
    for (const other of this.racers) {
      const dist = Math.hypot(other.x - racer.x, other.y - racer.y);
      if (
        other !== racer &&
        other.power !== null &&
        now >= other.powerRollUntil &&
        dist < bestDist &&
        this.onLevel(other, this.levelOf(racer))
      ) {
        best = other;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * Thrown in an arc `way` (the kart's speed ahead, its own that way: as far as
   * `reach` takes it, 1 its longest)
   */
  private throw(
    racer: Racer,
    payload: "rock" | "potion",
    speed: number,
    flight: number,
    way: { x: number; y: number },
    reach: number
  ) {
    const { x, y, vx, vy } = this.throwStart(racer, way, speed, reach);
    this.host.itemSound?.("throw", racer.x, racer.y, [racer]);
    this.things.push({
      kind: "thrown",
      payload,
      x,
      y,
      vx,
      vy,
      level: this.levelOf(racer),
      owner: racer,
      ticks: 0,
      flight,
      model: this.itemMesh(payload),
    });
  }

  /** The lightning's mark under its prey */
  private markStrike(owner: Racer, target: Racer, now: number) {
    const { mark, timer } = this.strikeMeshes();
    this.scene.add(mark, timer);
    const thing: Extract<Thing, { kind: "strike" }> = {
      kind: "strike",
      x: target.x,
      y: target.y,
      level: this.levelOf(target),
      owner,
      target,
      at: now,
      lastX: target.x,
      lastY: target.y,
      spot: null,
      mark,
      timer,
    };
    this.placeStrike(thing, 0);
    this.things.push(thing);
    const storm = this.storms.gather(thing, now, now + STRIKE.time);
    this.placeStorm(storm, target.x, target.y, thing.level);
    this.host.itemSound?.("strikeWarning", target.x, target.y, [target]);
  }

  /** The mark and the ring closing in on it (two materials for all, a shape each) */
  private strikeMeshes(): { mark: Mesh; timer: Mesh } {
    this.strikeParts ??= {
      mark: this.drawnMaterial(strikeMark()),
      timer: this.drawnMaterial(strikeTimer()),
    };
    const square = (material: MeshBasicMaterial, order: number) => {
      const mesh = new Mesh(
        new PlaneGeometry(2, 2, STRIKE_CELLS, STRIKE_CELLS),
        material
      );
      mesh.renderOrder = order;
      // (its points move: never culled by the sphere of its first shape)
      mesh.frustumCulled = false;
      return mesh;
    };
    return {
      mark: square(this.strikeParts.mark, 1),
      timer: square(this.strikeParts.timer, 2),
    };
  }

  /**
   * A square drawing of half side `size` on the ground: on a relief each of its points
   * laid on the ground under it, else flat (an anti-gravity section: on its surface)
   */
  private lay(
    mesh: Mesh,
    x: number,
    y: number,
    level: number,
    size: number,
    lift: number
  ) {
    const draped =
      this.relief && !this.surface?.poseAt(x, y, this.surfaceLevel(level));
    if (draped) {
      mesh.position.set(x, -y, 0);
      mesh.quaternion.identity();
    } else {
      this.put(mesh, x, y, lift, true, 0, level);
    }
    const position = mesh.geometry.getAttribute("position") as BufferAttribute;
    const row = STRIKE_CELLS + 1;
    for (let j = 0; j < row; j++) {
      for (let i = 0; i < row; i++) {
        const px = ((i / STRIKE_CELLS) * 2 - 1) * size;
        const py = (1 - (j / STRIKE_CELLS) * 2) * size;
        position.setXYZ(
          j * row + i,
          px,
          py,
          draped ? this.ground(x + px, y - py, level) + RELIEF_LIFT + lift : 0
        );
      }
    }
    position.needsUpdate = true;
  }

  /** A puddle's mesh, its drawing turned its own way (`turn`: a share of a turn) */
  private slickMesh(kind: "oil" | "potion", turn = 0): Mesh {
    if (!this.slicks) {
      const look = (one: "oil" | "potion") => {
        const map = slickTexture(one);
        map.center.set(0.5, 0.5);
        return this.drawnMaterial(map);
      };
      this.slicks = { oil: look("oil"), potion: look("potion") };
    }
    const shape = new PlaneGeometry(2, 2, STRIKE_CELLS, STRIKE_CELLS);
    const uv = shape.getAttribute("uv");
    const cos = Math.cos(turn * Math.PI * 2);
    const sin = Math.sin(turn * Math.PI * 2);
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) - 0.5;
      const v = uv.getY(i) - 0.5;
      uv.setXY(i, 0.5 + u * cos - v * sin, 0.5 + u * sin + v * cos);
    }
    const mesh = new Mesh(shape, this.slicks[kind]);
    // (its points laid on the ground: never culled by its first shape's sphere)
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Every screen frame: the puddles' curls turn slowly (all at once: their drawings) */
  private turnSlicks(now: number) {
    if (this.slicks) {
      const { oil, potion } = this.slicks;
      (oil.map as Texture).rotation = ((now / 1000) * 0.25) % (Math.PI * 2);
      (potion.map as Texture).rotation = ((now / 1000) * 0.4) % (Math.PI * 2);
    }
  }

  /** A bubble now and then somewhere in the puddle (its step: once every so many) */
  private bubbleUp(
    thing: Extract<Thing, { kind: "oil" | "puddle" }>,
    now: number
  ) {
    const every = thing.kind === "oil" ? 36 : 12;
    const own = Math.floor(Math.abs(thing.x * 7 + thing.y * 3));
    const k = this.ticks + own;
    if (this.water || k % every !== 0) {
      return;
    }
    const angle = scatter(k % 9973) * Math.PI * 2;
    const out = scatter((k % 9973) + 3) * 5;
    const spot = this.auraSpot;
    this.place(
      spot,
      thing.x + Math.cos(angle) * out,
      thing.y + Math.sin(angle) * out,
      RELIEF_LIFT + 0.6,
      thing.level
    );
    const kind = thing.kind === "oil" ? "oilDrop" : "potionDrop";
    this.drops.add(now, kind, spot.position);
  }

  /** What lies on the road with a drawing of its own (item-art.ts) */
  private drawnMaterial(map: Texture): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      map,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      side: DoubleSide,
      ...this.reliefOffset(),
    });
    this.materials.push(material);
    this.drawings.push(map);
    return material;
  }

  /** A storm's cloud over this spot, its foot on the ground */
  private placeStorm(storm: Object3D, x: number, y: number, level: number) {
    this.poseItem(storm, x, y, 0, 0, this.itemTurn.set(0, 0, 0), level);
  }

  /** The lightning falls there, from the cloud of `key` or from a new one */
  private bolt(
    now: number,
    x: number,
    y: number,
    level: number,
    key: object = {}
  ) {
    const storm = this.storms.rootOf(key) ?? this.storms.gather(key, now, now);
    this.placeStorm(storm, x, y, level);
    this.storms.strike(key, now);
    this.blast(now, STRUCK, x, y, level);
    const { x: cx, y: cy, z: cz } = storm.position;
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.4;
      const reach = 4 + 5 * scatter(i);
      this.trails.add(now, "star", {
        x: cx + Math.cos(angle) * reach,
        y: cy + Math.sin(angle) * reach,
        z: cz + 2 + 6 * scatter(i + 20),
      });
    }
  }

  private placeStrike(
    thing: Extract<Thing, { kind: "strike" }>,
    /** 0: told .. 1: falling */
    share: number
  ) {
    const { x, y, level } = thing;
    this.lay(thing.mark, x, y, level, STRIKE.radius, 0.1);
    this.lay(
      thing.timer,
      x,
      y,
      level,
      STRIKE.radius * (2.2 - 1.2 * share),
      0.2
    );
  }

  /**
   * The lightning's step: under its prey, then ahead of it where it will be by then;
   * the bolt at its time, on the karts in its mark but its thrower. Its prey fallen: none
   */
  private updateStrike(
    thing: Extract<Thing, { kind: "strike" }>,
    now: number
  ): boolean {
    const { target } = thing;
    if (target.fallStart >= 0) {
      this.storms.drop(thing);
      return false;
    }
    const age = now - thing.at;
    const vx = target.x - thing.lastX;
    const vy = target.y - thing.lastY;
    thing.lastX = target.x;
    thing.lastY = target.y;
    if (!thing.spot && age >= STRIKE.time - STRIKE.still) {
      const ticks =
        Math.hypot(vx, vy) > STRIKE_LEAP ? 0 : (STRIKE.time - age) / TICK;
      thing.spot = { x: target.x + vx * ticks, y: target.y + vy * ticks };
    }
    if (thing.spot) {
      // (gliding there, not in one leap)
      thing.x += (thing.spot.x - thing.x) * 0.35;
      thing.y += (thing.spot.y - thing.y) * 0.35;
      thing.level = this.follow(thing.x, thing.y, thing.level);
    } else {
      thing.x = target.x;
      thing.y = target.y;
      thing.level = this.levelOf(target);
    }
    this.placeStrike(thing, Math.min(1, age / STRIKE.time));
    const storm = this.storms.rootOf(thing);
    if (storm) {
      this.placeStorm(storm, thing.x, thing.y, thing.level);
    }
    if (age < STRIKE.time) {
      return true;
    }
    const { x, y } = thing.spot ?? thing;
    const struck = this.racers.filter(
      (racer) =>
        racer !== thing.owner &&
        racer.fallStart < 0 &&
        Math.hypot(racer.x - x, racer.y - y) < STRIKE.radius &&
        this.onLevel(racer, thing.level)
    );
    this.bolt(now, x, y, thing.level, thing);
    // (heard where it falls: full by its thrower, its prey and the karts struck)
    this.host.itemSound?.("lightning", x, y, [thing.owner, target, ...struck]);
    for (const racer of struck) {
      // (Captain Bolt: struck, to no effect)
      if (!lightningProof(racer)) {
        this.hit(racer, now, SPIN_HIT, thing.owner);
      }
    }
    return false;
  }

  /**
   * What is about to hit this kart out of its sight, behind it or beside it (threats.ts):
   * the missile, the UFO and the lightning after it, a shot or a lob on its way to it, a
   * comet or an elek ball coming up
   */
  threatsTo(me: Racer, now: number): Threat[] {
    const threats: Threat[] = [];
    if (me.fallStart >= 0) {
      return threats;
    }
    const mx = me.x - me.prevX;
    const my = me.y - me.prevY;
    const tell = (power: PowerId, x: number, y: number, ticks: number) => {
      const eta = ticks * TICK;
      const side =
        eta <= THREAT_AHEAD ? sideOf(me.angle, x - me.x, y - me.y) : null;
      if (side !== null) {
        threats.push({ power, side, eta });
      }
    };
    for (const thing of this.things) {
      switch (thing.kind) {
        case "strike": {
          if (thing.target === me) {
            threats.push({
              power: "lightning",
              side: 0,
              eta: Math.max(0, thing.at + STRIKE.time - now),
            });
          }
          break;
        }
        case "missile": {
          if (thing.target === me) {
            const gap = Math.hypot(thing.x - me.x, thing.y - me.y);
            const closing = Math.hypot(thing.vx, thing.vy) - Math.hypot(mx, my);
            tell("missile", thing.x, thing.y, gap / Math.max(0.5, closing));
          }
          break;
        }
        case "ufo": {
          if (thing.target === me && thing.phase !== "leave") {
            const gap = Math.hypot(thing.x - me.x, thing.y - me.y);
            threats.push({
              power: "ufo",
              side: sideOf(me.angle, thing.x - me.x, thing.y - me.y) ?? 0,
              eta:
                thing.phase === "beam"
                  ? 0
                  : (gap / UFO.speed) * TICK * UFO_TOLD,
            });
          }
          break;
        }
        case "star":
        case "shuriken":
        case "hat": {
          if (
            (thing.owner !== me || (thing.kind === "star" && thing.bounced)) &&
            this.onLevel(me, thing.level)
          ) {
            tell(
              SHOT_POWER[thing.kind],
              thing.x,
              thing.y,
              timeToHit(
                thing.x - me.x,
                thing.y - me.y,
                thing.vx - mx,
                thing.vy - my,
                SHOT_TOLD
              )
            );
          }
          break;
        }
        case "thrown": {
          const left = thing.flight - thing.ticks;
          const x = thing.x + thing.vx * left;
          const y = thing.y + thing.vy * left;
          const near = thing.payload === "rock" ? ROCK_BLAST : PUDDLE_TOLD;
          if (
            thing.owner !== me &&
            left > 0 &&
            Math.hypot(x - me.x - mx * left, y - me.y - my * left) < near
          ) {
            tell(thing.payload, thing.x, thing.y, left);
          }
          break;
        }
      }
    }
    for (const racer of this.racers) {
      const power =
        racer.cometUntil > now
          ? "comet"
          : racer.elekUntil > now
            ? "elekBall"
            : null;
      if (power && racer !== me && this.onLevel(me, this.levelOf(racer))) {
        tell(
          power,
          racer.x,
          racer.y,
          timeToHit(
            racer.x - me.x,
            racer.y - me.y,
            racer.x - racer.prevX - mx,
            racer.y - racer.prevY - my,
            RUSH_TOLD
          )
        );
      }
    }
    return threats;
  }

  /** The potion broken: a green puddle on the road, laid as a slick is */
  private dropPuddle(
    owner: Racer,
    x: number,
    y: number,
    now: number,
    level: number
  ) {
    if (this.water) {
      const mesh = this.floating("potion", x, y, level, 1);
      this.things.push({ kind: "puddle", x, y, level, owner, at: now, mesh });
      return;
    }
    const mesh = this.slickMesh("potion", Math.random());
    this.lay(mesh, x, y, level, OIL_SIZE / 2, 0.1);
    this.scene.add(mesh);
    this.things.push({ kind: "puddle", x, y, level, owner, at: now, mesh });
    this.potionCloud(now, x, y, level);
  }

  /** The potion breaking: a green cloud */
  private potionCloud(now: number, x: number, y: number, level: number) {
    const puff = this.flash(now, IMG + "puff.png", x, y, 11, 11, 400, level);
    puff.material.color.setHex(POTION_PUFF);
  }

  private shockwave(racer: Racer, now: number) {
    this.ring(racer, now, 0xfb_f8_f0, SHOCK_RADIUS, 0.95);
    this.blast(now, WAVE, racer.x, racer.y, this.levelOf(racer));
    for (const other of this.racers) {
      const dx = other.x - racer.x;
      const dy = other.y - racer.y;
      const dist = Math.hypot(dx, dy);
      if (
        other === racer ||
        dist > SHOCK_RADIUS ||
        other.fallStart >= 0 ||
        !this.onLevel(other, this.levelOf(racer))
      ) {
        continue;
      }
      if (other.elekUntil > now) {
        continue;
      }
      if (other.shieldUntil > now) {
        this.hit(other, now, 0);
        continue;
      }
      const push =
        (SHOCK_PUSH * (1 - dist / SHOCK_RADIUS) + 1) * shockTaken(other);
      other.knockX += (dx / (dist || 1)) * push;
      other.knockY += (dy / (dist || 1)) * push;
      other.accelerationLevel *= shockSpeed(other);
    }
  }

  private dropOil(racer: Racer, now: number) {
    const f = forward(racer);
    const x = racer.x - f.x * OIL_BEHIND;
    const y = racer.y - f.y * OIL_BEHIND;
    if (this.water) {
      const size = this.boostOf(racer).oilSize;
      const level = this.levelOf(racer);
      this.things.push({
        kind: "oil",
        x,
        y,
        level,
        owner: racer,
        at: now,
        mesh: this.floating("ink", x, y, level, size),
        radius: BUBBLE.touch * size,
      });
      return;
    }
    const mesh = this.slickMesh("oil", Math.random());
    // (a permit: a wider slick, drawn as wide)
    const size = this.boostOf(racer).oilSize;
    const level = this.levelOf(racer);
    this.lay(mesh, x, y, level, (OIL_SIZE / 2) * size, 0.08);
    if (this.surface?.poseAt(x, y, this.surfaceLevel(level))) {
      this.addSheen(mesh);
    }
    this.scene.add(mesh);
    this.things.push({
      kind: "oil",
      x,
      y,
      level,
      owner: racer,
      at: now,
      mesh,
      radius: OIL_RADIUS * size,
    });
  }

  /** A bubble under the water: its colour, lit from above, a glow round it */
  private bubble(kind: "ink" | "potion"): Mesh {
    if (!this.bubbles) {
      const ball = new SphereGeometry(1, 14, 10);
      const normals = ball.getAttribute("normal");
      const colors = new Float32Array(normals.count * 3);
      for (let i = 0; i < normals.count; i++) {
        // (z: the world's up; a white glint up on its side)
        const up = normals.getZ(i) * 0.5 + 0.5;
        const glint =
          normals.getX(i) * 0.5 +
          normals.getY(i) * -0.5 +
          normals.getZ(i) * 0.7;
        colors.fill(glint > 0.93 ? 2.6 : 0.4 + up * 0.8, i * 3, i * 3 + 3);
      }
      ball.setAttribute("color", new BufferAttribute(colors, 3));
      const inside = (color: number) => {
        const material = new MeshBasicMaterial({
          color,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
        });
        this.materials.push(material);
        return material;
      };
      this.bubbles = {
        ball,
        ink: inside(BUBBLE_INK),
        potion: inside(BUBBLE_POTION),
        shell: this.meshMaterial(OIL_GLINT_COLOR, 0.22),
      };
    }
    const { ball, shell, [kind]: inside } = this.bubbles;
    const mesh = new Mesh(ball, inside);
    const skin = new Mesh(ball, shell);
    skin.scale.setScalar(1.12);
    mesh.add(skin);
    return mesh;
  }

  /** A bubble left floating at (x, y), at the height of the kart it comes from */
  private floating(
    kind: "ink" | "potion",
    x: number,
    y: number,
    level: number,
    size: number
  ): Mesh {
    const mesh = this.bubble(kind);
    mesh.position.set(x, -y, level + 3);
    mesh.scale.setScalar(0.01);
    mesh.userData["size"] = BUBBLE.radius * size;
    this.scene.add(mesh);
    return mesh;
  }

  /** Every screen frame: the bubbles swell, bob, and shrink away at their end */
  private renderBubbles(now: number) {
    for (const thing of this.things) {
      if (thing.kind !== "oil" && thing.kind !== "puddle") {
        continue;
      }
      const age = now - thing.at;
      const left = (thing.kind === "oil" ? OIL_LIFE : PUDDLE_LIFE) - age;
      const swell = Math.min(1, age / BUBBLE.swell, left / 600);
      const { mesh } = thing;
      const wave = Math.sin(age / 420);
      const size = Math.max(0.01, swell) * (mesh.userData["size"] as number);
      mesh.scale.set(
        size * (1 + wave * 0.05),
        size * (1 + wave * 0.05),
        size * (1 - wave * 0.07)
      );
      mesh.position.z = thing.level + 3 + Math.sin(age / 560) * BUBBLE.bob;
    }
  }

  /** The bubble a kart runs into: burst, in a cloud of its colour */
  private burstBubble(
    thing: Extract<Thing, { kind: "oil" | "puddle" }>,
    now: number
  ) {
    const { x, y, level } = thing;
    const cloud = IMG + "puff.png";
    const puff = this.flash(now, cloud, x, y, 26, 20, 700, level, 4);
    if (thing.kind === "oil") {
      puff.material.color.setHex(INK_PUFF);
    } else {
      puff.material.color.setHex(POTION_PUFF);
    }
  }

  /**
   * A slick on a section: its rim and glint (light added: seen on a dark wall), in
   * its own plane, a hair over it
   */
  private addSheen(slick: Mesh) {
    if (!this.sheen) {
      const rim = new Mesh(
        new RingGeometry(OIL_SIZE * OIL_RIM[0], OIL_SIZE * OIL_RIM[1], 28),
        this.meshMaterial(OIL_SHEEN_COLOR, 0.6)
      );
      const glint = new Mesh(
        new RingGeometry(
          OIL_SIZE * OIL_GLINT[0],
          OIL_SIZE * OIL_GLINT[1],
          10,
          1,
          0.5,
          1.3
        ),
        this.meshMaterial(OIL_GLINT_COLOR, 0.55)
      );
      this.sheen = { rim, glint };
    }
    for (const mesh of [this.sheen.rim, this.sheen.glint]) {
      const copy = new Mesh(mesh.geometry, mesh.material);
      copy.position.z = 0.05;
      slick.add(copy);
    }
  }

  private updateThings(now: number) {
    const kept: Thing[] = [];
    for (const thing of this.things) {
      if (this.updateThing(thing, now)) {
        kept.push(thing);
      } else {
        this.removeThing(thing);
      }
    }
    this.things = kept;
  }

  /** False: gone */
  private updateThing(thing: Thing, now: number): boolean {
    switch (thing.kind) {
      case "oil": {
        this.bubbleUp(thing, now);
        if (now - thing.at > OIL_LIFE) {
          return false;
        }
        for (const racer of this.touching(
          thing.x,
          thing.y,
          thing.radius,
          thing.level
        )) {
          if (racer !== thing.owner || now - thing.at > OWNER_SAFE) {
            this.hit(racer, now, SPIN_SLIP, thing.owner);
            if (this.water) {
              this.burstBubble(thing, now);
              return false;
            }
          }
        }
        return true;
      }
      case "puddle": {
        const age = now - thing.at;
        if (age > PUDDLE_LIFE) {
          return false;
        }
        // (shrinking away its last half second; a bubble: renderBubbles)
        if (!this.water) {
          this.bubbleUp(thing, now);
          const left = Math.min(1, Math.max(0.02, (PUDDLE_LIFE - age) / 500));
          thing.mesh.scale.set(left, left, 1);
        }
        for (const racer of this.touching(
          thing.x,
          thing.y,
          this.water ? BUBBLE.touch : PUDDLE_RADIUS,
          thing.level
        )) {
          if (
            (racer !== thing.owner || age > OWNER_SAFE) &&
            !this.host.puddle?.(racer, thing.owner, now)
          ) {
            this.sicken(racer, now);
            if (this.water) {
              this.burstBubble(thing, now);
              return false;
            }
          }
        }
        return true;
      }
      case "shuriken": {
        if (thing.gone) {
          return false;
        }
        const ended = ++thing.ticks > SHURIKEN_LIFE || !!this.advance(thing);
        this.placeShot(thing, now);
        if (ended) {
          return false;
        }
        this.clash(thing, now);
        const target = this.touched(thing, 5).find(
          (racer) => racer !== thing.owner
        );
        if (target) {
          this.hit(target, now, SPIN_HIT, thing.owner, { from: thing });
          return false;
        }
        return true;
      }
      case "star": {
        return this.updateStar(thing, now);
      }
      case "strike": {
        return this.updateStrike(thing, now);
      }
      case "missile": {
        return this.updateMissile(thing, now);
      }
      case "ufo": {
        return this.updateUfo(thing, now);
      }
      case "thrown": {
        thing.ticks++;
        const nx = thing.x + thing.vx;
        const ny = thing.y + thing.vy;
        // (against a wall: it stays there, still coming down)
        const open =
          !this.isWall(nx, ny, thing.level) ||
          (!!thing.fall && !!this.host.clears?.(nx, ny, thing.level));
        this.fly(thing, open ? nx : thing.x, open ? ny : thing.y);
        // An arc, then where it lands: a rock explodes (hitting all, its thrower
        // too), a potion stays
        const t = thing.ticks / thing.flight;
        const lift = this.liftOf(thing);
        const height = 3 + 14 * Math.max(0, t * (1 - t)) + lift;
        this.poseThrown(thing, thing.payload, height, now);
        // (a rock flying into the foe's body, out of the sand: it bursts on it)
        const intoFoe =
          thing.payload === "rock" &&
          (this.foe?.struck?.(thing.x, thing.y, height, ROCK_SIZE) ?? false);
        // (over a gap: on until it comes down)
        if (
          (thing.ticks < thing.flight ||
            (lift > 0 && thing.ticks < thing.flight + FLY_MAX)) &&
          !intoFoe
        ) {
          return true;
        }
        if (thing.payload === "rock") {
          this.explode(
            thing.x,
            thing.y,
            now,
            thing.owner,
            thing.level,
            intoFoe ? height : 0
          );
          this.host.itemSound?.("rock", thing.x, thing.y);
        } else {
          this.dropPuddle(thing.owner, thing.x, thing.y, now, thing.level);
          this.host.itemSound?.("potion", thing.x, thing.y);
        }
        return false;
      }
      case "hat": {
        if (thing.gone) {
          return false;
        }
        thing.ticks++;
        // Out ahead, then back to its thrower (a boomerang)
        if (thing.ticks > HAT_OUT_TICKS) {
          const dx = thing.owner.x - thing.x;
          const dy = thing.owner.y - thing.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 6 || thing.ticks > HAT_LIFE) {
            return false;
          }
          const speed = Math.max(HAT_SPEED, thing.owner.speed + 1.5);
          thing.vx = (dx / dist) * speed;
          thing.vy = (dy / dist) * speed;
        }
        // (a barrier ahead: it turns back at once)
        if (
          thing.ticks <= HAT_OUT_TICKS &&
          this.host.barrier?.(thing.x + thing.vx, thing.y + thing.vy)
        ) {
          thing.ticks = HAT_OUT_TICKS;
          thing.vx = 0;
          thing.vy = 0;
        }
        this.fly(thing, thing.x + thing.vx, thing.y + thing.vy);
        this.placeShot(thing, now);
        if (this.clash(thing, now)) {
          return false;
        }
        const target = this.touched(thing, 5).find(
          (racer) => racer !== thing.owner && racer.safeUntil <= now
        );
        // (what it holds behind it, its stars round it: the hat broken there)
        if (target && this.guard(target, now, thing, thing.owner)) {
          return false;
        }
        if (target) {
          for (const racer of [thing.owner, target]) {
            this.blast(now, MAGIC, racer.x, racer.y, this.levelOf(racer));
          }
          this.host.swap(thing.owner, target);
          return false;
        }
        return true;
      }
      case "flash": {
        const age = (now - thing.at) / thing.life;
        if (age > 1) {
          return false;
        }
        const material = thing.object.material as
          SpriteMaterial | MeshBasicMaterial;
        material.opacity = 1 - age * age;
        if (thing.grow) {
          const size = thing.grow * (0.2 + 0.8 * age);
          if (thing.drape) {
            this.drape(thing.object as Mesh, thing.drape, size);
          } else {
            thing.object.scale.set(size, size, 1);
          }
        }
        return true;
      }
    }
  }

  /**
   * A shooting star's step: straight on, off a wall or an obstacle (its way mirrored
   * about the surface's normal, Pong-like), gone after its last bounce;
   * the first kart it touches slides out (its thrower too once it came back). False:
   * gone.
   */
  private updateStar(thing: Extract<Thing, { kind: "star" }>, now: number) {
    if (thing.gone || ++thing.ticks > STAR.life) {
      return false;
    }
    const hit = this.advance(thing);
    if (hit) {
      if (thing.bounces <= 0) {
        this.blast(now, POOF, thing.x, thing.y, thing.level);
        return false;
      }
      thing.bounces--;
      thing.bounced = true;
      this.host.itemSound?.("starBounce", hit.x, hit.y);
      // (as a Pong ball: mirrored about the wall's or obstacle's normal, world/bounce.ts)
      this.blast(now, POOF, thing.x, thing.y, thing.level, 4);
      const way = bounceOff(hit.x, hit.y, thing.vx, thing.vy, (x, y) =>
        this.blocked(thing, x, y)
      );
      thing.vx = way.vx;
      thing.vy = way.vy;
    }
    this.placeShot(thing, now);
    if (this.clash(thing, now)) {
      return false;
    }
    const target = this.touched(thing, STAR.radius).find(
      (racer) => racer !== thing.owner || thing.bounced
    );
    if (target) {
      this.hit(target, now, SPIN_SLIP, thing.owner, { from: thing });
      return false;
    }
    return true;
  }

  /**
   * A star or a shuriken on by its speed, a little at a time: where it meets something
   * (blocked), it stays just before it. Null: nothing met
   */
  private advance(
    thing: Extract<Thing, { kind: "star" | "shuriken" }>
  ): { x: number; y: number } | null {
    const steps = Math.ceil(Math.hypot(thing.vx, thing.vy) / SHOT_STEP) || 1;
    for (let k = 0; k < steps; k++) {
      const x = thing.x + thing.vx / steps;
      const y = thing.y + thing.vy / steps;
      if (this.blocked(thing, x, y)) {
        return { x, y };
      }
      this.fly(thing, x, y);
    }
    return null;
  }

  /**
   * What a star bounces off at (x, y), a shuriken ends on: a wall (not one it flies
   * over), the dome, an obstacle (as a kart where the shot is would meet it), a cliff
   */
  private blocked(
    thing: Extract<Thing, { kind: "star" | "shuriken" }>,
    x: number,
    y: number
  ): boolean {
    if (
      !!this.host.barrier?.(x, y) ||
      (this.isWall(x, y, thing.level) &&
        !(thing.fall && this.host.clears?.(x, y, thing.level)))
    ) {
      return true;
    }
    if (this.host.obstacle) {
      let probe = this.probes.get(thing.owner);
      if (!probe) {
        probe = Object.create(thing.owner) as Racer;
        probe.airborne = false;
        this.probes.set(thing.owner, probe);
      }
      probe.x = thing.x;
      probe.y = thing.y;
      probe.h = Number.isNaN(thing.level) ? thing.owner.h : thing.level;
      if (this.host.obstacle(probe, x, y)) {
        return true;
      }
    }
    return this.cliff(thing, x, y);
  }

  /** From where the shot is to (x, y): a face too steep to go up, met head on enough */
  private cliff(
    thing: { x: number; y: number; level: number },
    x: number,
    y: number
  ): boolean {
    const dx = x - thing.x;
    const dy = y - thing.y;
    const dist = Math.hypot(dx, dy);
    if (this.water || dist === 0) {
      return false;
    }
    const { level } = thing;
    const from = Number.isNaN(level)
      ? this.ground(thing.x, thing.y, level)
      : level;
    const to = this.ground(x, y, level);
    const grade = (to - from) / dist;
    if (!(grade > CLIFF_GRADE * CLIFF_FACING)) {
      return false;
    }
    // (an anti-gravity section, a wall's own road: no cliff)
    if (this.surface?.poseAt(x, y, this.surfaceLevel(to))) {
      return false;
    }
    const gx = this.ground(x + 1, y, level) - this.ground(x - 1, y, level);
    const gy = this.ground(x, y + 1, level) - this.ground(x, y - 1, level);
    const steep = Math.max(grade, Math.hypot(gx, gy) / 2);
    return steep > CLIFF_GRADE && grade > CLIFF_FACING * steep;
  }

  /**
   * What is thrown moved to (x, y): along the ground, or off an edge (a jump, a deck's
   * side, thrown from a kart in the air) on through the air, falling as a kart does
   */
  private fly(
    thing: Extract<Thing, { kind: "star" | "shuriken" | "hat" | "thrown" }>,
    x: number,
    y: number
  ) {
    const step = Math.hypot(x - thing.x, y - thing.y);
    thing.x = x;
    thing.y = y;
    const { level } = thing;
    const ground = this.follow(x, y, level);
    if (this.water || Number.isNaN(level)) {
      thing.level = ground;
      return;
    }
    const drop = level - ground;
    if (
      (!thing.fall && drop <= step * FLY_SLOPE + TAKE_OFF_GAP) ||
      this.surface?.poseAt(x, y, this.surfaceLevel(ground))
    ) {
      thing.level = ground;
      thing.fall = 0;
      return;
    }
    // (GRAVITY a tick: its share of this step)
    const share =
      step > 0 ? Math.min(1, step / (Math.hypot(thing.vx, thing.vy) || 1)) : 1;
    thing.fall = (thing.fall ?? 0) + GRAVITY * share;
    thing.level = level - thing.fall * share;
    if (thing.level <= ground) {
      thing.level = ground;
      thing.fall = 0;
    }
  }

  /** How high what is thrown is over the ground under it (0: along it) */
  private liftOf(thing: {
    x: number;
    y: number;
    level: number;
    fall?: number;
  }): number {
    return thing.fall
      ? Math.max(0, thing.level - this.ground(thing.x, thing.y, thing.level))
      : 0;
  }

  /** A shot's model where it is */
  private placeShot(thing: Shot, now: number) {
    this.poseThrown(thing, thing.kind, 4 + this.liftOf(thing), now);
  }

  /**
   * A thrown item's model where it is, `z` over its ground, turning its own way (the
   * star and the shuriken lying flat, spinning; the hat as a top; the rock and the
   * potion tumbling ahead), its trail behind it
   */
  private poseThrown(
    thing: Shot | Extract<Thing, { kind: "thrown" }>,
    item: ItemModel,
    z: number,
    now: number
  ) {
    const turn = this.itemTurn;
    const { ticks, model } = thing;
    switch (item) {
      case "star":
      case "shuriken": {
        turn.set(0, -FLAT_LEAN, ticks * (item === "star" ? 0.3 : 0.6), "YXZ");
        break;
      }
      case "hat": {
        turn.set(0.18 * Math.sin(ticks * 0.12), 0, ticks * 0.35, "XYZ");
        break;
      }
      default: {
        turn.set(0, ticks * 0.16, 0);
      }
    }
    // (world y is the map's -y)
    const heading = Math.atan2(-thing.vy, thing.vx);
    this.poseItem(model, thing.x, thing.y, z, heading, turn, thing.level);
    if (ticks % TRAIL_EVERY === 0) {
      this.trails.add(now, item, model.position);
    }
  }

  /** A model of an item `z` over the ground at (x, y), headed there, then turned */
  private poseItem(
    model: Object3D,
    x: number,
    y: number,
    z: number,
    heading: number,
    turn: Euler,
    level: number
  ) {
    const ground = this.ground(x, y, level);
    if (!this.surface?.place(model, x, y, ground, z, true, heading)) {
      model.position.set(x, -y, ground + z);
      model.quaternion.setFromAxisAngle(UP, heading);
    }
    model.quaternion.multiply(this.spin.setFromEuler(turn));
  }

  /** The items' two materials (made once) */
  private itemLooks() {
    if (!this.itemLook || !this.starLook) {
      this.itemLook = itemMaterial();
      this.starLook = starMaterial();
      this.materials.push(this.itemLook, this.starLook);
    }
    return { item: this.itemLook, star: this.starLook };
  }

  /** An item's model in the scene, this big (its radius, px) */
  private itemMesh(item: ItemModel, size = MODEL_SIZE[item]): Mesh {
    let shape = this.itemShapes.get(item);
    if (!shape) {
      shape = itemGeometry(item);
      this.itemShapes.set(item, shape);
    }
    const looks = this.itemLooks();
    const model = new Mesh(shape, item === "star" ? looks.star : looks.item);
    model.scale.setScalar(size);
    model.renderOrder = ITEM_ORDER;
    this.scene.add(model);
    return model;
  }

  /** The karts a shot touches: in flight, those at its height only */
  private touched(thing: Shot, radius: number): Racer[] {
    const karts = this.touching(thing.x, thing.y, radius, thing.level);
    return thing.fall
      ? karts.filter((racer) => Math.abs(racer.h - thing.level) <= FLY_TOUCH)
      : karts;
  }

  /** Two karts at the same height, one of them in the air (a jump over the other) */
  private abreast(racer: Racer, other: Racer): boolean {
    return !racer.airborne || !(Math.abs(racer.h - other.h) > FLY_TOUCH);
  }

  /**
   * A shot meets another one's (another kart's): what breaks (PowerInfo.breakable:
   * the stars, the hat; never the shuriken) is gone, both when both do. True: this
   * one is gone.
   */
  private clash(shot: Shot, now: number): boolean {
    const breaks = POWERS[SHOT_POWER[shot.kind]].breakable;
    for (const other of this.things) {
      if (
        other === shot ||
        !isShot(other) ||
        other.gone ||
        other.owner === shot.owner ||
        Math.hypot(other.x - shot.x, other.y - shot.y) >= CLASH_RADIUS ||
        !(
          Number.isNaN(shot.level) ||
          Number.isNaN(other.level) ||
          Math.abs(shot.level - other.level) <= (this.levels ?? Infinity)
        )
      ) {
        continue;
      }
      const otherBreaks = POWERS[SHOT_POWER[other.kind]].breakable;
      if (!breaks && !otherBreaks) {
        continue;
      }
      this.blast(
        now,
        POOF,
        (shot.x + other.x) / 2,
        (shot.y + other.y) / 2,
        shot.level
      );
      if (otherBreaks) {
        other.gone = true;
      }
      if (breaks) {
        shot.gone = true;
        return true;
      }
    }
    return false;
  }

  /** An explosion, an effect only (a kart knocked out) */
  burst(x: number, y: number, now: number) {
    this.blast(now, KNOCK_OUT, x, y);
  }

  private explode(
    x: number,
    y: number,
    now: number,
    owner: Racer,
    level: number,
    z = 0
  ) {
    // (a permit: a wider blast, its flash as wide)
    const blast = ROCK_BLAST * this.boostOf(owner).rockBlast;
    const size = (15 * blast) / ROCK_BLAST;
    this.blast(now, { word: "KA-BOOM", size, reach: blast }, x, y, level, z);
    // (what flies through the blast and breaks: gone)
    for (const thing of this.things) {
      if (
        isShot(thing) &&
        POWERS[SHOT_POWER[thing.kind]].breakable &&
        Math.hypot(thing.x - x, thing.y - y) < blast &&
        !(Math.abs(thing.level - level) > (this.levels ?? Infinity))
      ) {
        thing.gone = true;
      }
    }
    // (a foe out of reach under the sand: nothing)
    if (this.foe?.reached(x, y, blast)) {
      this.foe.hit("rock", owner, now);
    }
    for (const racer of this.touching(x, y, blast, level)) {
      if (
        this.hit(racer, now, SPIN_HIT, owner, { from: { x, y }, heavy: true })
      ) {
        const dx = racer.x - x;
        const dy = racer.y - y;
        const dist = Math.hypot(dx, dy) || 1;
        racer.knockX += (dx / dist) * 2;
        racer.knockY += (dy / dist) * 2;
      }
    }
  }

  /** The karts (on the ground, not fallen) within `radius`, on `level` */
  private touching(
    x: number,
    y: number,
    radius: number,
    level: number
  ): Racer[] {
    return this.racers.filter(
      (racer) =>
        racer.fallStart < 0 &&
        !racer.airborne &&
        Math.hypot(racer.x - x, racer.y - y) < radius &&
        this.onLevel(racer, level)
    );
  }

  // ---- Rendering ----

  /** Every screen frame: the boxes spin, the shields follow their karts */
  render(now: number) {
    const turn = crateTurn(now);
    if (this.sheen) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 320);
      (this.sheen.rim.material as MeshBasicMaterial).opacity =
        0.45 + 0.3 * pulse;
      (this.sheen.glint.material as MeshBasicMaterial).opacity =
        0.3 + 0.4 * (1 - pulse);
    }
    for (const box of this.boxes) {
      const { crate } = box;
      const back = now - box.takenAt - this.boxRespawn;
      crate.visible = back >= 0;
      if (!crate.visible) {
        continue;
      }
      // (back again: it swells up from nothing)
      crate.scale.setScalar(Math.min(1, 0.05 + back / BOX_POP));
      if (box.foot === undefined) {
        this.putCrate(crate, box.x, box.y, now);
        continue;
      }
      crate.rotation.z = turn;
      crate.position.z =
        box.foot +
        (this.boxLift?.(box.x, box.y) ?? 0) +
        Math.sin(now / 420 + box.x) * BOX_BOB;
    }
    this.turnSlicks(now);
    if (this.water) {
      this.renderBubbles(now);
    }
    this.renderHeld(now);
    this.renderAuras(now);
    this.renderLassos(now);
    this.storms.update(now);
  }

  /** What surrounds the kart, if anything: the strongest first */
  private auraOf(racer: Racer, now: number): AuraKind | null {
    if (racer.fallStart < 0) {
      if (racer.elekUntil > now) {
        return "elek";
      }
      if (racer.cometUntil > now) {
        return "comet";
      }
      if (racer.rainbowUntil > now && !this.shields.has(racer)) {
        return "rainbow";
      }
    }
    return this.shields.has(racer) ? "shield" : null;
  }

  /** What surrounds the karts (world/item-auras.ts), turned and placed as them */
  private renderAuras(now: number) {
    for (const racer of this.racers) {
      const kind = this.auraOf(racer, now);
      if (!kind) {
        continue;
      }
      this.poseKart(this.auraSpot, racer);
      this.auraPose.size = racer.size ?? 1;
      this.auras.show(racer, kind, now, this.auraPose);
    }
    this.auras.end();
  }

  /** Where the kart is, its axes: x its right, y its up, z behind it */
  private poseKart(spot: Object3D, racer: Racer) {
    const level = this.levelOf(racer);
    const lift = racer.h - this.ground(racer.x, racer.y, level);
    const { x: fx, y: fy } = forward(racer);
    this.poseItem(
      spot,
      racer.x,
      racer.y,
      Number.isFinite(lift) ? lift : 0,
      Math.atan2(-fy, fx),
      KART_FRAME,
      level
    );
  }

  /** The snatches' grapples turning round their karts, then coming back */
  private renderLassos(now: number) {
    for (const racer of this.racers) {
      const prey = this.lassos.preyOf(racer);
      if (prey === undefined) {
        continue;
      }
      this.poseKart(this.auraSpot, racer);
      if (prey) {
        this.poseKart(this.preySpot, prey as Racer);
      }
      const step = this.lassos.show(
        racer,
        now,
        this.auraPose,
        prey ? this.preySpot.position : null
      );
      if (step?.smokes) {
        this.trails.add(now, this.water ? "foam" : "shuriken", step.spot);
      }
      if (step?.catches) {
        const { x, y } = prey as Racer;
        this.blast(now, POOF, x, y, this.levelOf(prey as Racer), LASSO.low);
      }
    }
  }

  /** An object's icon, brought back by a grapple */
  private lootLook(power: PowerId): SpriteMaterial {
    let look = this.loots.get(power);
    if (!look) {
      look = this.spriteMaterial(powerIcon(power, 1));
      this.loots.set(power, look);
    }
    return look;
  }

  /**
   * The objects held behind their karts (a model there, swaying), the stars turning
   * round them: made, moved, taken away as the karts' objects go
   */
  private renderHeld(now: number) {
    for (const racer of this.racers) {
      const power = racer.power;
      let sprite = this.held.get(racer);
      if (racer.holding && power) {
        if (!sprite || sprite.userData["power"] !== power) {
          this.dropSprite(sprite);
          sprite = this.itemMesh(HELD_MODEL[power] ?? "star", HELD_SIZE);
          sprite.userData["power"] = power;
          this.held.set(racer, sprite);
        }
        const { x, y } = this.heldAt(racer);
        // (upright behind the kart, its front to who looks at it from there)
        const star = power === "shootingStar";
        this.itemTurn.set(
          star ? 0.15 * Math.sin(now / 200) : 0,
          star ? -Math.PI / 2 : HELD_LEAN,
          0,
          "XYZ"
        );
        const { x: fx, y: fy } = forward(racer);
        this.poseItem(
          sprite,
          x,
          y,
          this.riseOf(racer) + 2.2 + 0.3 * Math.sin(now / 120),
          Math.atan2(-fy, fx),
          this.itemTurn,
          this.levelOf(racer)
        );
      } else if (sprite) {
        this.dropSprite(sprite);
        this.held.delete(racer);
      }
      let stars = this.orbits.get(racer);
      const count = this.orbiting(racer, now) ? racer.powerUses : 0;
      if ((stars?.length ?? 0) !== count) {
        for (const star of stars ?? []) {
          this.dropSprite(star);
        }
        stars = Array.from({ length: count }, () =>
          this.itemMesh("star", ORBIT.size)
        );
        this.orbits.set(racer, stars);
      }
      if (!stars) {
        continue;
      }
      const level = this.levelOf(racer);
      const lift = this.riseOf(racer) + 3;
      const turn = (now / ORBIT.turn) * Math.PI * 2;
      for (const [i, star] of stars.entries()) {
        const angle = turn + (i * Math.PI * 2) / stars.length;
        // (upright, their face outwards)
        this.itemTurn.set(0, -Math.PI / 2, 0);
        this.poseItem(
          star,
          racer.x + Math.cos(angle) * ORBIT.radius,
          racer.y + Math.sin(angle) * ORBIT.radius,
          lift,
          Math.PI - angle,
          this.itemTurn,
          level
        );
        // (passing just before the camera: small, the road ahead in sight)
        const eye = this.host.eye?.();
        const far = eye ? star.position.distanceTo(eye) : Infinity;
        const share = Math.min(1, Math.max(0.3, (far - 3) / ORBIT_NEAR));
        star.scale.setScalar(ORBIT.size * share);
      }
    }
  }

  /** How high the kart is over its ground (a jump, a ramp's flight) */
  private riseOf(racer: Racer): number {
    const rise = racer.h - this.ground(racer.x, racer.y, this.levelOf(racer));
    return Number.isFinite(rise) ? Math.max(0, rise) : 0;
  }

  /** A held item's model taken off the scene (its shape, its material the powers') */
  private dropSprite(sprite: Mesh | undefined) {
    if (sprite) {
      this.scene.remove(sprite);
    }
  }

  private addShield(racer: Racer) {
    this.shields.add(racer);
  }

  /** A shield gone in a shock: heard */
  protected shieldBroken(racer: Racer) {
    this.host.itemSound?.("shieldBreak", racer.x, racer.y, [racer]);
  }

  private removeShield(racer: Racer) {
    this.shields.delete(racer);
  }

  /**
   * An explosion (blasts.ts) on the ground at (x, y), or `z` over it. Under the water:
   * a burst of foam, as the bubbles'
   */
  private blast(
    now: number,
    blast: Blast,
    x: number,
    y: number,
    level = Number.NaN,
    z = 0
  ) {
    if (this.water) {
      if (blast.wave) {
        return;
      }
      const size = blast.size * 2;
      const url = IMG + "puff.png";
      this.flash(now, url, x, y, size, size, 500, level, z);
      return;
    }
    const probe = this.blastSpot;
    const floor = this.ground(x, y, level);
    const held = this.surface?.place(probe, x, y, floor, z, true, 0) ?? false;
    if (!held) {
      probe.position.set(x, -y, floor + z);
      probe.quaternion.identity();
    }
    const way = (vx: number, vy: number, vz: number) =>
      new Vector3(vx, vy, vz).applyQuaternion(probe.quaternion);
    this.blasts.add(now, blast, {
      x: probe.position.x,
      y: probe.position.y,
      z: probe.position.z,
      along: way(1, 0, 0),
      across: way(0, 1, 0),
      up: way(0, 0, 1),
      // (in the air: a flat ring; world y is the map's -y)
      rise: (along, across) =>
        held || z > 0 ? 0 : this.ground(x + along, y - across, level) - floor,
    });
  }

  private flash(
    now: number,
    url: string,
    x: number,
    y: number,
    width: number,
    height: number,
    life: number,
    level = Number.NaN,
    /** Its middle's height over the ground (px), in the air; none: on the ground */
    z = 0
  ): Sprite {
    const sprite = this.sprite(url, width, height);
    if (this.water && url.endsWith("puff.png")) {
      sprite.material.color.setHex(FOAM);
    }
    this.place(sprite, x, y, this.water ? z : Math.max(height / 2, z), level);
    this.things.push({ kind: "flash", at: now, life, object: sprite, grow: 0 });
    return sprite;
  }

  /** A sprite of its own (its own opacity, rotation) */
  private sprite(url: string, width: number, height: number): Sprite {
    const material = this.spriteMaterial(url).clone();
    this.materials.push(material);
    const sprite = new Sprite(material);
    sprite.scale.set(width, height, 1);
    this.scene.add(sprite);
    return sprite;
  }

  private place(
    sprite: Object3D,
    x: number,
    y: number,
    z: number,
    level = Number.NaN
  ) {
    this.put(sprite, x, y, z, false, 0, level);
  }

  /**
   * An object `z` above the ground over the map position (x, y): on an anti-gravity
   * section, on its surface (`orient`: a mesh lying on the road turned to its normal,
   * `spin` its own turn round it); `level`: the ground it is on, on a track of
   * several levels
   */
  private put(
    object: Object3D,
    x: number,
    y: number,
    z: number,
    orient = false,
    spin = 0,
    level = Number.NaN,
    ground = this.ground(x, y, level)
  ) {
    if (this.surface?.place(object, x, y, ground, z, orient, spin)) {
      return;
    }
    object.position.set(x, -y, ground + z);
    if (orient && this.relief) {
      // (the slope: the heights a little each way; world y is the map's -y)
      const at = (px: number, py: number) => this.ground(px, py, level);
      const r = RELIEF_REACH;
      this.normal
        .set(
          (at(x - r, y) - at(x + r, y)) / (2 * r),
          (at(x, y + r) - at(x, y - r)) / (2 * r),
          1
        )
        .normalize();
      object.quaternion
        .setFromUnitVectors(UP, this.normal)
        .multiply(this.spin.setFromAxisAngle(UP, spin));
      object.position.addScaledVector(this.normal, RELIEF_LIFT);
    }
  }

  private removeThing(thing: Thing) {
    let objects: (Sprite | Mesh)[];
    switch (thing.kind) {
      case "oil":
      case "puddle": {
        if (this.water) {
          // (the bubbles' shape: shared, kept)
          this.scene.remove(thing.mesh);
          return;
        }
        objects = [thing.mesh];
        break;
      }
      case "flash": {
        objects = [thing.object];
        break;
      }
      case "missile":
      case "ufo": {
        // (their shapes, their colours shared: kept)
        this.scene.remove(thing.model);
        return;
      }
      case "strike": {
        objects = [thing.mark, thing.timer];
        break;
      }
      default: {
        // (its shape, its colours shared: kept)
        this.scene.remove(thing.model);
        return;
      }
    }
    for (const object of objects) {
      this.scene.remove(object);
      if (object instanceof Mesh) {
        object.geometry.dispose();
      }
    }
  }

  private texture(url: string): Texture {
    let texture = this.textures.get(url);
    if (!texture) {
      texture = new TextureLoader().load(url);
      texture.colorSpace = SRGBColorSpace;
      this.textures.set(url, texture);
    }
    return texture;
  }

  /** The sight's dots: drawn over everything, no image */
  private sightMaterial(): SpriteMaterial {
    const material = new SpriteMaterial({
      color: 0xff_ff_ff,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.materials.push(material);
    return material;
  }

  private spriteMaterial(url: string): SpriteMaterial {
    const material = new SpriteMaterial({
      map: this.texture(url),
      transparent: true,
      alphaTest: 0.05,
    });
    this.materials.push(material);
    return material;
  }

  private planeMaterial(url: string): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      map: this.texture(url),
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      side: DoubleSide,
      ...this.reliefOffset(),
    });
    this.materials.push(material);
    return material;
  }

  /** On a relief: what lies on the ground drawn over it (its low-poly faces) */
  private reliefOffset() {
    return this.relief
      ? { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }
      : {};
  }

  private meshMaterial(color: number, opacity: number): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      ...this.reliefOffset(),
    });
    this.materials.push(material);
    return material;
  }

  dispose() {
    for (const thing of this.things) {
      this.removeThing(thing);
    }
    this.things = [];
    for (const box of this.boxes) {
      this.scene.remove(box.crate);
    }
    this.crates?.geometry.dispose();
    this.crates = null;
    this.strikeParts = null;
    this.blasts.dispose();
    this.trails.dispose();
    for (const shape of this.itemShapes.values()) {
      shape.dispose();
    }
    this.itemShapes.clear();
    this.itemLook = null;
    this.starLook = null;
    this.drawings.forEach((drawing) => drawing.dispose());
    this.drawings.length = 0;
    this.shields.clear();
    this.auras.dispose();
    this.lassos.dispose();
    this.storms.dispose();
    this.loots.clear();
    this.drops.dispose();
    this.slicks = null;
    if (this.shapes) {
      for (const shape of Object.values(this.shapes)) {
        shape.dispose();
      }
      this.shapes = null;
    }
    for (const sprite of this.held.values()) {
      this.dropSprite(sprite);
    }
    this.held.clear();
    for (const stars of this.orbits.values()) {
      stars.forEach((star) => this.dropSprite(star));
    }
    this.orbits.clear();
    if (this.sightParts) {
      const { dots, ring, lock } = this.sightParts;
      this.scene.remove(...dots, ring, lock);
      ring.geometry.dispose();
      this.sightParts = null;
    }
    if (this.sheen) {
      this.sheen.rim.geometry.dispose();
      this.sheen.glint.geometry.dispose();
      this.sheen = null;
    }
    for (const material of this.materials) {
      material.dispose();
    }
    for (const texture of this.textures.values()) {
      texture.dispose();
    }
  }
}
