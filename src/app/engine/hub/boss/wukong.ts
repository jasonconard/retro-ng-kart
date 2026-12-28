import { Point } from "../../models/point";
import type { BossPerch } from "./boss-catalog";
import {
  BossAimer,
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTag,
  BossTarget,
  phaseOfShare,
  middleOf,
} from "./boss-foe";
import { exitAim, keepInside } from "./sand-serpent";

/**
 * Wukong's moves (the second boss: the bamboo glade, hub-boss.ts), pure: no drawing
 * (wukong-view.ts draws what it tells), tested in wukong.spec.ts. The Pencil mock-ups
 * « 12 · Boss Wukong » (its indicators' board, its rules).
 *
 * He flies on his cloud over the arena, out of reach (`roam`), and between two flights
 * does his phase's moves in turn (WUKONG_PHASES `pattern`):
 *
 * - « cast » (phase 1 on): 2 or 3 yellow circles on the ground, one ahead of the kart
 *   where it will be (as the serpent's exit: exitAim, always in the chase camera's
 *   view), their ring closing in for BOLT_WARN, then the bolt falls (a normal hit on a
 *   kart in it);
 * - « staff » (phase 2 on): he swoops down to the kart's height near it, raises his
 *   staff (`ready`, STAFF_READY: no mark on the ground, his posture and a golden glint
 *   are the warning; a help bubble the first time) keeping close and turning to it,
 *   then sweeps it (`swing`): a STAFF_ARC arc in front of him, STAFF_REACH long, a
 *   normal hit and a knock back; then, out of breath, he can be hurt (`recover`);
 * - « perch » (phases 1-2): he lands on a high bamboo of the arena (its `perches`) and
 *   stays PERCH_TIME: he can be hurt;
 * - « burn » (phase 3 on): embers on the ground on the kart's likely way (BURN_WARN
 *   smouldering, then BURN_TIME burning, a timer over them): a kart in one loses a
 *   heart a second (BURN_FIRST in, then every BURN_EVERY);
 * - « spikes » (phase 3 on): a cracked brown circle ahead of the kart (the bolts'
 *   aim) for SPIKE_WARN, then SPIKE_COUNT rock spikes burst out of it (a kart in it:
 *   hit and thrown out) and stand SPIKE_STAND as a solid obstacle;
 * - « land » (phases 3-4): after a salvo he lands on the ground in front of the kart
 *   and stays GROUND_TIME: he can be hurt (his ground's TOUCHABLE ring);
 * - « boulders » (phase 4): a shadow growing in a red circle for BOULDER_WARN, then
 *   the boulder falls and bursts (a normal hit in BOULDER_RADIUS).
 *
 * The ground's dangers never shut the kart in: the lasting ones (embers, spikes) keep
 * PASSAGE_GAP between them and from the arena's edge (the free ground stays one
 * piece: there is always a way through), none is put on the kart, and no more than
 * DANGER_CAP warnings and zones lie on the ground at once.
 *
 * Phase 4: three Wukong (`bodies`: the true one and two clones, the same in every
 * way, the true one's place among them drawn at random), each choosing his own moves
 * from all of the above (`pool`), none waiting for the others (only one staff at a
 * time), faster; between two moves one may vanish in smoke and show up elsewhere
 * (`teleport`) or swap places with another (`swap`). Each lands in turn: an object on
 * a clone in his window makes him vanish CLONE_GONE (violet smoke, « CLONE · disparaît
 * 10 s »), only the true one loses health.
 *
 * He is hurt by the objects only in those weakness windows (perched, after his staff's
 * blow, on the ground); out of them he parries with his staff (the missile bursts on
 * it: « Paré ! »). His health falls notch by notch: a hit never takes him past the next
 * notch (2, 4, 4, 2 points a phase); crossing one, he flies up a moment (`phase`) and his next
 * phase begins.
 *
 * Distances in map px, times in ms, heights in px over the ground (his feet's).
 */

/** His health points (phases 1 to 4: 2, 4, 4, 2, see WUKONG_NOTCHES) */
export const WUKONG_HP = 12;
/** What an object takes: a missile, a rock's blast */
export const WUKONG_MISSILE_DAMAGE = 1;
export const WUKONG_ROCK_DAMAGE = 2;
/** Hit, he cannot be hit again so soon (ms: one blast counted once) */
export const WUKONG_SAFE = 450;
/**
 * The phases' notches (shares of his health), as the player chose: phase 1 short (2
 * points, two hits), phases 2 and 3 4 points each, phase 4 2 points
 */
export const WUKONG_NOTCHES: readonly number[] = [10 / 12, 6 / 12, 2 / 12];

/** A move between two flights ("any": one of his phase's `pool`, at random) */
export type WukongMove =
  "cast" | "staff" | "perch" | "burn" | "spikes" | "land" | "boulders";

/** How he goes about: on his cloud (phases 1-2), levitating, fierce (phases 3-4) */
export type WukongForm = "cloud" | "levitate";

export interface WukongPhase {
  /** From this share of his health down (the first phase: 1) */
  from: number;
  form: WukongForm;
  /** His flight between two moves (ms) */
  roam: number;
  /** The bolts of a cast */
  bolts: number;
  /** His moves in turn, over and over ("any": one of `pool`) */
  pattern: readonly (WukongMove | "any")[];
  /** What "any" chooses from */
  pool?: readonly WukongMove[];
  /** His flights' speed (times ROAM_SPEED, FLY_SPEED, SWOOP_SPEED) */
  speed: number;
  /** How many of him (the true one and his clones) */
  bodies: number;
}

export const WUKONG_PHASES: readonly WukongPhase[] = [
  {
    from: 1,
    form: "cloud",
    roam: 1100,
    bolts: 2,
    pattern: ["cast", "perch"],
    speed: 1,
    bodies: 1,
  },
  {
    from: WUKONG_NOTCHES[0],
    form: "cloud",
    roam: 1200,
    bolts: 3,
    pattern: ["cast", "perch", "staff"],
    speed: 1,
    bodies: 1,
  },
  {
    from: WUKONG_NOTCHES[1],
    form: "levitate",
    roam: 1100,
    bolts: 3,
    pattern: [
      "burn",
      "spikes",
      "cast",
      "land",
      "staff",
      "spikes",
      "burn",
      "cast",
      "land",
    ],
    speed: 1.15,
    bodies: 1,
  },
  {
    from: WUKONG_NOTCHES[2],
    form: "levitate",
    roam: 900,
    bolts: 2,
    pattern: ["any", "any", "land"],
    pool: ["cast", "staff", "burn", "spikes", "boulders"],
    speed: 1.5,
    bodies: 3,
  },
];

/** His phase (0..3) for his health left */
export function wukongPhase(hp: number, max = WUKONG_HP): number {
  return phaseOfShare(max > 0 ? hp / max : 0, WUKONG_NOTCHES);
}

// ---- His body ----

/** His height (px: ~5 m, a kart ~4 px), his body's thickness (px) */
export const WUKONG_HEIGHT = 14;
export const WUKONG_RADIUS = 4.5;
/** His feet's height on the cloud, levitating, standing low near the kart (px) */
export const CLOUD_Z = 26;
export const LEVITATE_Z = 20;
export const GROUND_Z = 2;
/** His cloud's size under him (px: its radius) */
export const CLOUD_RADIUS = 6;

// ---- His flights ----

/** His speeds (px a ms): roaming, to a perch, swooping down to the kart */
export const ROAM_SPEED = 0.1;
export const FLY_SPEED = 0.2;
export const SWOOP_SPEED = 0.3;
/** His climb and descent (px a ms) */
export const Z_SPEED = 0.06;
/** His turn (rad a ms) */
export const TURN_SPEED = 0.006;
/** Where he roams: this far ahead of the kart (px, between), this far off its heading */
export const ROAM_REACH: readonly [number, number] = [70, 130];
export const ROAM_CONE = 0.9;
/** The clones roam this far aside of the true one's way (rad, each his own side) */
export const BODY_SPREAD = 0.85;
/** His flights kept this far inside the arena's edge (px) */
export const ROAM_KEEP = 30;
/** His first move after the start (ms); the clones' first ones, this much apart */
export const FIRST_MOVE = 1500;
export const CLONE_STAGGER = 900;
/** A flight cut short past this (ms): he is there */
export const FLIGHT_MAX = 2600;

// ---- His moves ----

/** The bolts: their warning (ms), their radius (px), the light's time (ms) */
export const BOLT_WARN = 1200;
export const BOLT_RADIUS = 14;
export const BOLT_SHOW = 350;
/** The one ahead of the kart: this far beyond where it will be (px, under the radius) */
export const BOLT_AHEAD = 8;
/** The others: this far from the kart (px), this far off its heading, apart (px) */
export const BOLT_SPREAD: readonly [number, number] = [45, 110];
export const BOLT_CONE = (70 * Math.PI) / 180;
export const BOLT_GAP = BOLT_RADIUS * 2.2;
/** He holds his cast this long after the bolts fell (ms) */
export const CAST_AFTER = 350;
/** He holds his other spells (embers, spikes, boulders) this long (ms) */
export const SPELL_TIME = 900;

/** His staff: raised (ms: the posture's warning), its sweep (ms), its blow in it */
export const STAFF_READY = 800;
export const STAFF_SWING = 550;
export const STAFF_HIT = 220;
/** The sweep: its arc in front of him (rad), its reach from his middle (px) */
export const STAFF_ARC = (120 * Math.PI) / 180;
export const STAFF_REACH = 28;
/** Raised, he keeps this close to the kart (px), at this speed at most (px a ms) */
export const STAFF_STAND = 16;
export const READY_SPEED = 0.15;
/** Raised, his turn to the kart (rad a ms): slower, getting round him is a way out */
export const READY_TURN = 0.0025;
/** Swooping down: to this far ahead of the kart (px), at most this long (ms) */
export const SWOOP_AHEAD = 40;
export const SWOOP_MAX = 1200;
/** The knock back of his blow (px) */
export const STAFF_KNOCK = 22;
/** After his blow, out of breath: he can be hurt (ms) */
export const RECOVER_TIME = 1500;

/** On a perch: he can be hurt (ms) */
export const PERCH_TIME = 3000;
/** On the ground (phases 3-4): he can be hurt (ms); where he lands, ahead (px) */
export const GROUND_TIME = 2500;
export const LAND_REACH: readonly [number, number] = [55, 85];
/** A notch crossed: he flies up, out of reach (ms) */
export const PHASE_PAUSE = 1500;
/** Hurt: his « hit » reaction (ms) */
export const HURT_TIME = 450;

/** The embers: their radius (px), smouldering (ms: no harm yet), burning (ms) */
export const BURN_RADIUS = 16;
export const BURN_WARN = 700;
export const BURN_TIME = 10_000;
/** A kart in them: its first heart lost this long in (ms), then one every BURN_EVERY */
export const BURN_FIRST = 300;
export const BURN_EVERY = 1000;
/** Embers a cast, at most on the ground at once */
export const BURN_COUNT = 2;
export const BURN_MAX = 4;

/** The rock spikes: their circle (px), its warning (ms), standing (ms), their count */
export const SPIKE_RADIUS = 13;
export const SPIKE_WARN = 1000;
export const SPIKE_STAND = 2000;
export const SPIKE_COUNT = 5;
/** Standing, a wall this far from their middle (px) */
export const SPIKE_BLOCK = 10;
/** Rising under a kart, it is thrown out (px) */
export const SPIKE_KNOCK = 22;
/** Their sinking back (ms, drawn: no obstacle any more) */
export const SPIKE_SINK = 300;

/** The exploding boulders: their blast (px), warning (ms), fall (ms), burst shown (ms) */
export const BOULDER_RADIUS = 16;
export const BOULDER_WARN = 1500;
export const BOULDER_FALL = 400;
export const BOULDER_SHOW = 450;
export const BOULDER_COUNT = 2;

/**
 * The ground's lasting dangers (embers, spikes) keep this much free ground between
 * them and from the arena's edge (px: a kart ~4 px wide drives through)
 */
export const PASSAGE_GAP = 14;
/** Never put on the kart: this much room round it (px) */
export const KART_ROOM = 6;
/** The ground's dangers at once at most (warnings and zones: bolts, embers, spikes, boulders) */
export const DANGER_CAP = 7;

/** Phase 4: a clone touched vanishes this long (ms); a smoke puff's time (ms) */
export const CLONE_GONE = 10_000;
export const PUFF_TIME = 700;
/** Between two moves: a teleport's chance, a swap's (phase 4) */
export const TELEPORT_CHANCE = 0.25;
export const SWAP_CHANCE = 0.2;
/** The clone's tag over where it vanished (ms) */
export const TAG_TIME = 2000;

/** His help bubbles (the mock-up's) */
export const BUBBLES = {
  staff: "Bâton levé : il va frapper en arc !",
  perch: "Il se pose : TOUCHABLE !",
  parry: "Paré ! Vise-le quand il est TOUCHABLE",
  parried: "Paré !",
  burn: "Braises : 1 cœur par seconde dedans !",
  spikes: "Cercle brun : des pics vont jaillir !",
  land: "Il se pose au sol : TOUCHABLE !",
  boulders: "Ombre + cercle rouge : un rocher va tomber !",
  clones: "3 Wukong ! Un seul est le vrai",
  clone: "CLONE · disparaît 10 s",
} as const;

export type WukongState =
  | "roam"
  | "cast"
  | "perch-fly"
  | "perched"
  | "descend"
  | "ready"
  | "swing"
  | "recover"
  | "land-fly"
  | "grounded"
  | "phase"
  | "gone"
  | "dead";

/** What a cast throws (its posture the same) */
export type WukongSpell = "bolts" | "burn" | "spikes" | "boulders";

/** A bolt: where it falls, when; fallen (its light shown BOLT_SHOW) */
export interface WukongBolt {
  x: number;
  y: number;
  at: number;
  fallen: boolean;
}

/** Embers: where, when they catch (BURN_WARN after their cast), when they go out */
export interface WukongBurn {
  x: number;
  y: number;
  at: number;
  until: number;
}

/** Rock spikes: where, when they burst out, when they are down again */
export interface WukongSpikes {
  x: number;
  y: number;
  at: number;
  until: number;
  risen: boolean;
}

/** An exploding boulder: where it falls, when; burst (shown BOULDER_SHOW) */
export interface WukongBoulder {
  x: number;
  y: number;
  at: number;
  fallen: boolean;
}

/** A smoke puff (a teleport, a swap, a clone vanishing: violet) */
export interface WukongPuff {
  x: number;
  y: number;
  z: number;
  at: number;
  violet: boolean;
}

/** A disc on the ground (a danger) */
export type GroundDisc = Point & { r: number };

/** What happened in a step (the fight's, the view's, the sounds' hooks) */
export interface WukongEvents extends BossEvents {
  /** A cast began (its bolts' warnings shown) */
  cast: boolean;
  /** Bolts fell (where) */
  bolts: Point[];
  /** His staff raised (the posture), swept */
  ready: boolean;
  swing: boolean;
  /** He landed on a perch */
  perched: boolean;
  /** A notch crossed: his next phase */
  phase: boolean;
  /** Embers caught (where); the kart burnt this step (a heart: no spin) */
  burns: Point[];
  burn: boolean;
  /** Rock spikes burst out (where) */
  spikes: Point[];
  /** Boulders fell and burst (where) */
  boulders: Point[];
  /** One of him landed on the ground (phases 3-4) */
  landed: boolean;
  /** Phase 4: the clones appeared; one vanished and showed up elsewhere, two swapped */
  split: boolean;
  teleport: boolean;
  swap: boolean;
  /** A clone touched vanished (since the last step) */
  vanish: boolean;
}

/** Perches made round an arena that has none (the debug's, the tests'): 6 high bamboos */
export function fallbackPerches(
  arena: Point & { radius: number }
): BossPerch[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = 0.3 + (i / 6) * Math.PI * 2;
    return {
      x: Math.round(arena.x + Math.cos(a) * arena.radius * 0.8),
      y: Math.round(arena.y + Math.sin(a) * arena.radius * 0.8),
      h: 34 + (i % 2) * 8,
    };
  });
}

/** An angle (rad) brought into -π..π */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** The kart's heading (rad: it heads to (sin, cos)) */
function headingOf(prey: BossPrey): number {
  const speed = Math.hypot(prey.vx, prey.vy);
  return prey.heading ?? (speed > 0 ? Math.atan2(prey.vx, prey.vy) : 0);
}

/**
 * Where a cast's `count` bolts fall: the first ahead of the kart where it will be as
 * it falls (exitAim: in the chase camera's view), the others round the kart in front
 * of it (BOLT_SPREAD away, at most BOLT_CONE off its heading), BOLT_GAP apart at
 * least, all inside the arena
 */
export function boltTargets(
  prey: BossPrey,
  count: number,
  arena: Point & { radius: number },
  random: () => number = Math.random
): Point[] {
  const first = exitAim(
    prey,
    { warn: BOLT_WARN, ahead: BOLT_AHEAD },
    arena,
    random
  );
  const targets: Point[] = [first];
  const heading = headingOf(prey);
  for (let tries = 0; targets.length < count && tries < 40; tries++) {
    const a = heading + (random() * 2 - 1) * BOLT_CONE;
    const dist = BOLT_SPREAD[0] + random() * (BOLT_SPREAD[1] - BOLT_SPREAD[0]);
    const at = keepInside(
      { x: prey.x + Math.sin(a) * dist, y: prey.y + Math.cos(a) * dist },
      arena,
      ROAM_KEEP
    );
    if (
      targets.every(
        (other) => Math.hypot(other.x - at.x, other.y - at.y) >= BOLT_GAP
      )
    ) {
      targets.push(at);
    }
  }
  return targets.slice(0, count);
}

/**
 * A lasting danger of radius `r` at `at` keeps the way open: PASSAGE_GAP from the
 * arena's edge and from the others (`lasting`), KART_ROOM off the kart
 */
export function keepsPassage(
  at: Point,
  r: number,
  lasting: readonly GroundDisc[],
  arena: Point & { radius: number },
  prey: Point
): boolean {
  if (
    Math.hypot(at.x - arena.x, at.y - arena.y) >
    arena.radius - r - PASSAGE_GAP + 1e-6
  ) {
    return false;
  }
  if (Math.hypot(at.x - prey.x, at.y - prey.y) < r + KART_ROOM) {
    return false;
  }
  return lasting.every(
    (other) =>
      Math.hypot(other.x - at.x, other.y - at.y) >=
      other.r + r + PASSAGE_GAP - 1e-6
  );
}

/**
 * Where `count` embers go: on the kart's likely way (where it will be in 0.9 s, 1.5 s…:
 * exitAim, in the chase camera's view), each a little aside, keeping the way open
 * (keepsPassage: none on the kart, never shutting it in); fewer if they cannot
 */
export function burnTargets(
  prey: BossPrey,
  count: number,
  lasting: readonly GroundDisc[],
  arena: Point & { radius: number },
  random: () => number = Math.random
): Point[] {
  const placed: GroundDisc[] = [];
  const heading = headingOf(prey);
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < 10; tries++) {
      const base = exitAim(
        prey,
        { warn: 900 + i * 600 + tries * 80, ahead: 6 },
        arena,
        random
      );
      // (the second one, the tries: further aside, left or right)
      const side =
        (i % 2 === 0 ? 1 : -1) *
        (i === 0 && tries === 0 ? 0 : (random() * 0.6 + 0.4) * BURN_RADIUS) *
        (1 + tries * 0.25);
      const at = keepInside(
        {
          x: base.x + Math.cos(heading) * side,
          y: base.y - Math.sin(heading) * side,
        },
        arena,
        BURN_RADIUS + PASSAGE_GAP
      );
      if (keepsPassage(at, BURN_RADIUS, [...lasting, ...placed], arena, prey)) {
        placed.push({ ...at, r: BURN_RADIUS });
        break;
      }
    }
  }
  return placed.map(({ x, y }) => ({ x, y }));
}

/**
 * Where the rock spikes burst out: ahead of the kart (the bolts' aim, exitAim over
 * SPIKE_WARN), keeping the way open; null: nowhere fits
 */
export function spikeTarget(
  prey: BossPrey,
  lasting: readonly GroundDisc[],
  arena: Point & { radius: number },
  random: () => number = Math.random
): Point | null {
  const heading = headingOf(prey);
  for (let tries = 0; tries < 10; tries++) {
    const base = exitAim(prey, { warn: SPIKE_WARN, ahead: 4 }, arena, random);
    const side = tries === 0 ? 0 : (random() * 2 - 1) * 10 * tries;
    const at = keepInside(
      {
        x: base.x + Math.cos(heading) * side,
        y: base.y - Math.sin(heading) * side,
      },
      arena,
      SPIKE_RADIUS + PASSAGE_GAP
    );
    if (keepsPassage(at, SPIKE_RADIUS, lasting, arena, prey)) {
      return at;
    }
  }
  return null;
}

/** The spikes of a circle: one in its middle, the others round it (px) */
export function spikePoints(spikes: Point): Point[] {
  const points: Point[] = [{ x: spikes.x, y: spikes.y }];
  for (let i = 1; i < SPIKE_COUNT; i++) {
    const a = (i / (SPIKE_COUNT - 1)) * Math.PI * 2 + 0.4;
    points.push({
      x: spikes.x + Math.sin(a) * SPIKE_RADIUS * 0.55,
      y: spikes.y + Math.cos(a) * SPIKE_RADIUS * 0.55,
    });
  }
  return points;
}

/** Where `count` boulders fall: one where the kart will be, the others round it ahead */
export function boulderTargets(
  prey: BossPrey,
  count: number,
  arena: Point & { radius: number },
  random: () => number = Math.random
): Point[] {
  const targets = [
    exitAim(prey, { warn: BOULDER_WARN, ahead: 6 }, arena, random),
  ];
  const heading = headingOf(prey);
  for (let tries = 0; targets.length < count && tries < 30; tries++) {
    const a = heading + (random() * 2 - 1) * BOLT_CONE;
    const dist = 50 + random() * 60;
    const at = keepInside(
      { x: prey.x + Math.sin(a) * dist, y: prey.y + Math.cos(a) * dist },
      arena,
      ROAM_KEEP
    );
    if (
      targets.every(
        (other) =>
          Math.hypot(other.x - at.x, other.y - at.y) >= BOULDER_RADIUS * 2.2
      )
    ) {
      targets.push(at);
    }
  }
  return targets.slice(0, count);
}

/**
 * His staff's sweep reaches the kart at `kart`: he at `at` facing `facing` (rad: to
 * (sin, cos)), within STAFF_REACH and STAFF_ARC / 2 of his facing either side
 */
export function inStaffArc(at: Point, facing: number, kart: Point): boolean {
  const dx = kart.x - at.x;
  const dy = kart.y - at.y;
  const dist = Math.hypot(dx, dy);
  if (dist > STAFF_REACH) {
    return false;
  }
  if (dist < 1e-6) {
    return true;
  }
  return Math.abs(wrap(Math.atan2(dx, dy) - facing)) <= STAFF_ARC / 2 + 1e-9;
}

/**
 * One of him: the true Wukong, or (phase 4) one of his clones, the same in every
 * way to the eye (`real` is never drawn nor told)
 */
export class WukongBody {
  state: WukongState = "roam";
  /** Where he is, his feet's height over the ground, his facing (rad: to (sin, cos)) */
  x: number;
  y: number;
  z = CLOUD_Z;
  facing = 0;
  /** When his state began, when it ends (0: when he gets there) */
  since: number;
  until: number;
  /** The perch he flies to or stands on */
  perch: BossPerch | null = null;
  /** His cast's spell (its posture the same for all) */
  spell: WukongSpell = "bolts";
  /** Where he lands (phases 3-4) */
  spot: Point | null = null;
  /** When he was hurt last (his « hit »), parried last */
  hurtAt = -Infinity;
  parriedAt = -Infinity;
  /** His roaming's goal (null: a new one) */
  goal: Point | null = null;
  /** His next move in his phase's pattern */
  move = 0;
  /** His swing's blow dealt */
  swung = false;
  /** Hurt (the true one, phase 4): he shuffles with another as he flies off */
  shuffle = false;

  constructor(
    /** His place among them (his side as they roam) */
    public index: number,
    readonly real: boolean,
    x: number,
    y: number,
    start: number,
    until: number
  ) {
    this.x = x;
    this.y = y;
    this.since = start;
    this.until = until;
  }

  /** In the arena now (a clone vanished: not; dead: still there, fallen) */
  get present(): boolean {
    return this.state !== "gone";
  }

  /** He can be hurt now: perched, out of breath after his blow, on the ground */
  weak(): boolean {
    return (
      this.state === "perched" ||
      this.state === "recover" ||
      this.state === "grounded"
    );
  }

  /** The weakness window's share left (1..0), null: none */
  weakLeft(now: number): number | null {
    if (!this.weak()) {
      return null;
    }
    const totals: Partial<Record<WukongState, number>> = {
      perched: PERCH_TIME,
      grounded: GROUND_TIME,
    };
    const total = totals[this.state] ?? RECOVER_TIME;
    return Math.max(0, Math.min(1, (this.until - now) / total));
  }

  /** His raised staff's warning (0..1 to the sweep), null: not raised */
  readyWarning(now: number): number | null {
    return this.state === "ready"
      ? Math.min(1, (now - this.since) / STAFF_READY)
      : null;
  }

  /** His staff in his hand (always on his cloud; levitating, only to strike) */
  get staffInHand(): boolean {
    return (
      this.state === "descend" ||
      this.state === "ready" ||
      this.state === "swing" ||
      this.state === "recover"
    );
  }

  /** Busy with his staff (phase 4: one at a time) */
  get striking(): boolean {
    return (
      this.state === "descend" ||
      this.state === "ready" ||
      this.state === "swing"
    );
  }
}

export class Wukong implements BossFoe {
  hp = WUKONG_HP;
  /** Him (and his clones in phase 4, the true one somewhere among them) */
  readonly bodies: WukongBody[];
  readonly perches: readonly BossPerch[];
  readonly bolts: WukongBolt[] = [];
  readonly burns: WukongBurn[] = [];
  readonly spikes: WukongSpikes[] = [];
  readonly boulders: WukongBoulder[] = [];
  readonly puffs: WukongPuff[] = [];
  /** The phase his moves were last chosen for (a notch crossed: changed) */
  private phaseShown = 0;
  private safeUntil = -1;
  private lastTick: number;
  private bubbleText: string | null = null;
  private bubbleUntil = -1;
  private bubbleBody: WukongBody;
  /** The help bubbles already shown (each once) */
  private readonly told = new Set<string>();
  private parries = 0;
  /** The body an object touched last (struck, reached): the one its hit is for */
  private touched: WukongBody | null = null;
  /** The kart's time in the embers (ms, its next heart at BURN_EVERY) */
  private burnClock = 0;
  /** A clone vanished since the last step */
  private vanished = false;
  /** The clone's tag: where, until when */
  private tagAt: (Point & { z: number }) | null = null;
  private tagUntil = -1;

  constructor(
    /** His arena's middle, floor's radius, its perches (none: fallbackPerches) */
    readonly arena: Point & { radius: number; perches?: BossPerch[] },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.perches =
      arena.perches && arena.perches.length > 0
        ? arena.perches
        : fallbackPerches(arena);
    const real = new WukongBody(
      0,
      true,
      arena.x,
      arena.y,
      start,
      start + FIRST_MOVE
    );
    this.bodies = [real];
    this.bubbleBody = real;
    this.lastTick = start;
  }

  get maxHp(): number {
    return WUKONG_HP;
  }

  get phase(): number {
    return wukongPhase(this.hp);
  }

  get phases(): number {
    return WUKONG_PHASES.length;
  }

  get notches(): readonly number[] {
    return WUKONG_NOTCHES;
  }

  get phaseInfo(): WukongPhase {
    return WUKONG_PHASES[this.phase];
  }

  /** The true one */
  get real(): WukongBody {
    return this.bodies.find((body) => body.real)!;
  }

  // (the true one's, as before his clones)
  get state(): WukongState {
    return this.real.state;
  }
  get x(): number {
    return this.real.x;
  }
  get y(): number {
    return this.real.y;
  }
  get z(): number {
    return this.real.z;
  }
  get facing(): number {
    return this.real.facing;
  }
  get since(): number {
    return this.real.since;
  }
  get perch(): BossPerch | null {
    return this.real.perch;
  }
  get hurtAt(): number {
    return this.real.hurtAt;
  }
  get parriedAt(): number {
    return this.real.parriedAt;
  }

  /** Those in the arena now (a clone vanished: not) */
  present(): WukongBody[] {
    return this.bodies.filter((body) => body.present);
  }

  /** On his cloud (not perched, not levitating, alive) */
  get onCloud(): boolean {
    return this.cloudUnder(this.real);
  }

  cloudUnder(body: WukongBody): boolean {
    return (
      this.phaseInfo.form === "cloud" &&
      body.state !== "perched" &&
      body.state !== "dead" &&
      body.state !== "gone"
    );
  }

  /** One of him can be hurt now (phase 4: the clones' windows too, none told apart) */
  weak(): boolean {
    return this.hp > 0 && this.bodies.some((body) => body.weak());
  }

  /** The weakness window's share left (1..0), null: none (the true one's) */
  weakLeft(now: number): number | null {
    return this.hp > 0 ? this.real.weakLeft(now) : null;
  }

  /** His raised staff's warning (0..1 to the sweep), null: not raised */
  readyWarning(now: number): number | null {
    return this.real.readyWarning(now);
  }

  /** A body's two balls (legs, chest and head): middle height (px), radius */
  private balls(body: WukongBody): { z: number; radius: number }[] {
    const balls = [
      { z: body.z + WUKONG_HEIGHT * 0.3, radius: WUKONG_RADIUS },
      { z: body.z + WUKONG_HEIGHT * 0.7, radius: WUKONG_RADIUS },
    ];
    if (this.cloudUnder(body)) {
      balls.push({ z: body.z - 1, radius: CLOUD_RADIUS });
    }
    return balls;
  }

  private chest(body: WukongBody): BossTarget {
    return {
      x: body.x,
      y: body.y,
      z: body.z + WUKONG_HEIGHT * 0.5,
      radius: WUKONG_RADIUS + 1,
    };
  }

  /**
   * Where a missile goes: a chest, always (out of his windows, he parries it). Phase
   * 4, of the three: the one the missile (`from`) heads to the most, the nearest
   */
  target(from?: BossAimer): BossTarget | null {
    if (this.real.state === "dead") {
      return null;
    }
    const bodies = this.present();
    if (bodies.length === 1 || !from) {
      return this.chest(bodies.length === 1 ? bodies[0] : this.real);
    }
    const way = Math.atan2(from.vx ?? 0, from.vy ?? 0);
    const moving = Math.hypot(from.vx ?? 0, from.vy ?? 0) > 1e-6;
    let best = bodies[0];
    let bestScore = Infinity;
    for (const body of bodies) {
      const dx = body.x - from.x;
      const dy = body.y - from.y;
      const off = moving ? Math.abs(wrap(Math.atan2(dx, dy) - way)) : 0;
      const score = off * 120 + Math.hypot(dx, dy) * 0.3;
      if (score < bestScore) {
        bestScore = score;
        best = body;
      }
    }
    return this.chest(best);
  }

  /** The chests of those who can be hurt now (the HUD's « Touchable » sights) */
  weakTargets(): BossTarget[] {
    if (this.hp <= 0) {
      return [];
    }
    return this.bodies
      .filter((body) => body.weak())
      .map((body) => this.chest(body));
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    for (const body of this.bodies) {
      if (body.state === "dead" || !body.present) {
        continue;
      }
      const flat = Math.hypot(body.x - x, body.y - y);
      const hit = this.balls(body).some((ball) => {
        const reach = ball.radius + radius;
        const dz = ball.z - z;
        return flat * flat + dz * dz < reach * reach;
      });
      if (hit) {
        this.touched = body;
        return true;
      }
    }
    return false;
  }

  /** A blast on the ground reaches one of him low only (near the kart, a low perch) */
  reached(x: number, y: number, radius: number): boolean {
    for (const body of this.bodies) {
      if (
        body.state !== "dead" &&
        body.present &&
        body.z < WUKONG_HEIGHT &&
        Math.hypot(body.x - x, body.y - y) < radius + WUKONG_RADIUS
      ) {
        this.touched = body;
        return true;
      }
    }
    return false;
  }

  struckBy(kind: "missile" | "rock", now: number): boolean {
    return this.hit(
      kind === "missile" ? WUKONG_MISSILE_DAMAGE : WUKONG_ROCK_DAMAGE,
      now
    );
  }

  /**
   * Hit by an object (on the one it touched last: struck, reached; none, the true
   * one): his health taken in his weakness windows only (never past his phase's
   * notch), else parried (« Paré ! »); a clone in his window vanishes. True: hurt
   */
  hit(damage: number, now: number): boolean {
    const body = this.touched ?? this.real;
    this.touched = null;
    return this.hitBody(body, damage, now);
  }

  /** One of him hit by an object. True: the true one hurt */
  hitBody(body: WukongBody, damage: number, now: number): boolean {
    if (this.hp <= 0 || !body.present || body.state === "dead") {
      return false;
    }
    if (!body.weak()) {
      body.parriedAt = now;
      this.parries++;
      this.say(
        this.parries === 1 ? BUBBLES.parry : BUBBLES.parried,
        now,
        this.parries === 1 ? 2200 : 900,
        body
      );
      return false;
    }
    if (!body.real) {
      this.vanish(body, now);
      return false;
    }
    if (now < this.safeUntil) {
      return false;
    }
    const phase = this.phase;
    const floor =
      phase < WUKONG_NOTCHES.length
        ? Math.round(WUKONG_NOTCHES[phase] * WUKONG_HP)
        : 0;
    this.hp = Math.max(floor, this.hp - damage);
    this.safeUntil = now + WUKONG_SAFE;
    body.hurtAt = now;
    if (this.bodies.length > 1) {
      body.shuffle = true;
    }
    return true;
  }

  /** A clone touched: gone CLONE_GONE in violet smoke, his tag where he was */
  private vanish(body: WukongBody, now: number) {
    this.puff(body, now, true);
    // (under his feet: the mock-up's, clear of the help bubble over the heads)
    this.tagAt = { x: body.x, y: body.y, z: Math.max(0, body.z - 1) };
    this.tagUntil = now + TAG_TIME;
    body.state = "gone";
    body.since = now;
    body.until = now + CLONE_GONE;
    body.goal = null;
    this.vanished = true;
  }

  private puff(body: Point & { z: number }, now: number, violet = false) {
    this.puffs.push({ x: body.x, y: body.y, z: body.z, at: now, violet });
  }

  anchor(): (Point & { z: number }) | null {
    const body = this.bubbleBody;
    return this.real.state === "dead" || !body.present
      ? null
      : { x: body.x, y: body.y, z: body.z + WUKONG_HEIGHT + 3 };
  }

  bubble(now: number): string | null {
    return now < this.bubbleUntil ? this.bubbleText : null;
  }

  /** The clone's tag over where he vanished (« CLONE · disparaît 10 s »), null: none */
  tag(now: number): BossTag | null {
    return this.tagAt && now < this.tagUntil
      ? { ...this.tagAt, text: BUBBLES.clone }
      : null;
  }

  /** Ciblé : le milieu de lui et de ses clones, sans dire lequel est le vrai */
  gaze(): Point | undefined {
    return middleOf(this.present().filter((body) => body.state !== "dead"));
  }

  radarMarks(now: number): BossRadarMarks {
    const waiting = [
      ...this.bolts.filter((bolt) => !bolt.fallen),
      ...this.boulders.filter((boulder) => !boulder.fallen),
      ...this.spikes.filter((one) => !one.risen),
    ];
    let warning: Point | null =
      waiting.length > 0 ? { x: waiting[0].x, y: waiting[0].y } : null;
    if (!warning) {
      const raised = this.bodies.find(
        (body) => body.readyWarning(now) !== null
      );
      if (raised) {
        warning = { x: raised.x, y: raised.y };
      }
    }
    const present = this.present().filter((body) => body.state !== "dead");
    const first = present.at(0);
    return {
      body: first ? { x: first.x, y: first.y } : null,
      warning,
      others: present.slice(1).map((body) => ({ x: body.x, y: body.y })),
    };
  }

  shift(waited: number) {
    for (const body of this.bodies) {
      body.since += waited;
      body.until += waited;
      body.hurtAt += waited;
      body.parriedAt += waited;
    }
    this.lastTick += waited;
    for (const list of [this.bolts, this.boulders, this.puffs] as readonly {
      at: number;
    }[][]) {
      for (const one of list) {
        one.at += waited;
      }
    }
    for (const one of [...this.burns, ...this.spikes]) {
      one.at += waited;
      one.until += waited;
    }
    for (const key of ["safeUntil", "bubbleUntil", "tagUntil"] as const) {
      if (this[key] > 0) {
        this[key] += waited;
      }
    }
  }

  /** A bolt's warning (0..1 to its fall), null: fallen */
  boltWarning(bolt: WukongBolt, now: number): number | null {
    if (bolt.fallen) {
      return null;
    }
    return Math.max(0, Math.min(1, 1 - (bolt.at - now) / BOLT_WARN));
  }

  /** The ground's dangers now: warnings and zones (bolts, embers, spikes, boulders) */
  dangers(): number {
    return (
      this.bolts.filter((bolt) => !bolt.fallen).length +
      this.burns.length +
      this.spikes.length +
      this.boulders.filter((boulder) => !boulder.fallen).length
    );
  }

  /** The ground's lasting dangers (embers, spikes standing or to come) */
  lasting(): GroundDisc[] {
    return [
      ...this.burns.map((burn) => ({ x: burn.x, y: burn.y, r: BURN_RADIUS })),
      ...this.spikes.map((one) => ({ x: one.x, y: one.y, r: SPIKE_RADIUS })),
    ];
  }

  /**
   * (x, y) is in rock spikes standing (a wall); a kart already in them (at `from`)
   * drives out
   */
  solid(x: number, y: number, from?: Point): boolean {
    for (const one of this.spikes) {
      if (!one.risen || this.lastTick >= one.until - SPIKE_SINK) {
        continue;
      }
      if (Math.hypot(x - one.x, y - one.y) < SPIKE_BLOCK) {
        if (from && Math.hypot(from.x - one.x, from.y - one.y) < SPIKE_BLOCK) {
          continue;
        }
        return true;
      }
    }
    return false;
  }

  tick(now: number, prey: BossPrey): WukongEvents {
    const events: WukongEvents = {
      heavy: false,
      rock: false,
      died: false,
      knock: null,
      cast: false,
      bolts: [],
      ready: false,
      swing: false,
      perched: false,
      phase: false,
      burns: [],
      burn: false,
      spikes: [],
      boulders: [],
      landed: false,
      split: false,
      teleport: false,
      swap: false,
      vanish: this.vanished,
    };
    this.vanished = false;
    const dt = Math.max(0, Math.min(50, now - this.lastTick));
    this.lastTick = now;
    this.updateBolts(now, prey, events);
    this.updateGround(now, dt, prey, events);
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      if (now - this.puffs[i].at >= PUFF_TIME) {
        this.puffs.splice(i, 1);
      }
    }
    const real = this.real;
    if (real.state === "dead") {
      real.z = Math.max(0, real.z - Z_SPEED * 2 * dt);
      return events;
    }
    if (this.hp <= 0) {
      this.enter(real, "dead", now, 0);
      events.died = true;
      // (his clones gone in smoke with him)
      for (const body of this.bodies) {
        if (!body.real && body.present) {
          this.puff(body, now, true);
          this.enter(body, "gone", now, Infinity);
        }
      }
      return events;
    }
    // (a notch crossed: up, out of reach, his next phase's moves from the first)
    if (this.phase !== this.phaseShown) {
      this.phaseShown = this.phase;
      for (const body of this.bodies) {
        body.move = 0;
        body.perch = null;
        this.enter(body, "phase", now, PHASE_PAUSE);
      }
      events.phase = true;
      if (this.phaseInfo.bodies > this.bodies.length) {
        this.split(now);
        events.split = true;
      }
    }
    for (const body of this.bodies) {
      this.step(body, now, dt, prey, events);
    }
    return events;
  }

  /** Phase 4: his clones out of him in smoke, the true one's place among them drawn */
  private split(now: number) {
    const real = this.real;
    const count = this.phaseInfo.bodies;
    const at = Math.floor(this.random() * count);
    const bodies: WukongBody[] = [];
    for (let i = 0; i < count; i++) {
      const body =
        i === at
          ? real
          : new WukongBody(i, false, real.x, real.y, now, now + PHASE_PAUSE);
      body.index = i;
      body.z = real.z;
      body.facing = real.facing;
      // (their first moves apart)
      this.enter(body, "phase", now, PHASE_PAUSE + i * CLONE_STAGGER);
      bodies.push(body);
    }
    this.bodies.splice(0, this.bodies.length, ...bodies);
    this.puff(real, now);
    this.tell("clones", BUBBLES.clones, now, 2400, real);
  }

  /** A step of one of him */
  private step(
    body: WukongBody,
    now: number,
    dt: number,
    prey: BossPrey,
    events: WukongEvents
  ) {
    const info = this.phaseInfo;
    const high = info.form === "cloud" ? CLOUD_Z : LEVITATE_Z;
    switch (body.state) {
      case "gone": {
        if (now >= body.until) {
          // (back elsewhere, in smoke)
          const at = this.roamGoal(body, prey);
          body.x = at.x;
          body.y = at.y;
          body.z = high;
          this.puff(body, now);
          this.roam(body, now);
        }
        break;
      }
      case "roam":
      case "phase": {
        if (
          !body.goal ||
          Math.hypot(body.goal.x - body.x, body.goal.y - body.y) < 4
        ) {
          body.goal = this.roamGoal(body, prey);
        }
        this.fly(body, dt, body.goal, high, ROAM_SPEED * info.speed);
        this.face(body, prey, dt);
        if (now >= body.until) {
          this.nextMove(body, now, prey, events);
        }
        break;
      }
      case "cast": {
        this.face(body, prey, dt);
        if (now >= body.until) {
          this.roam(body, now);
        }
        break;
      }
      case "perch-fly": {
        const perch = body.perch!;
        this.fly(body, dt, perch, perch.h, FLY_SPEED * info.speed);
        if (
          (Math.hypot(perch.x - body.x, perch.y - body.y) < 0.5 &&
            Math.abs(perch.h - body.z) < 0.5) ||
          now - body.since > FLIGHT_MAX
        ) {
          body.x = perch.x;
          body.y = perch.y;
          body.z = perch.h;
          this.enter(body, "perched", now, PERCH_TIME);
          events.perched = true;
          this.tell("perch", BUBBLES.perch, now, 1600, body);
        }
        break;
      }
      case "perched": {
        this.face(body, prey, dt);
        if (now >= body.until) {
          this.roam(body, now);
        }
        break;
      }
      case "land-fly": {
        const spot = body.spot!;
        this.fly(body, dt, spot, GROUND_Z, FLY_SPEED * info.speed, 3);
        this.face(body, prey, dt);
        if (
          (Math.hypot(spot.x - body.x, spot.y - body.y) < 0.5 &&
            body.z - GROUND_Z < 0.5) ||
          now - body.since > FLIGHT_MAX
        ) {
          body.z = GROUND_Z;
          this.enter(body, "grounded", now, GROUND_TIME);
          events.landed = true;
          this.tell("land", BUBBLES.land, now, 1600, body);
        }
        break;
      }
      case "grounded": {
        this.face(body, prey, dt);
        if (now >= body.until) {
          this.roam(body, now);
        }
        break;
      }
      case "descend": {
        const heading = headingOf(prey);
        const goal = keepInside(
          {
            x: prey.x + Math.sin(heading) * SWOOP_AHEAD,
            y: prey.y + Math.cos(heading) * SWOOP_AHEAD,
          },
          this.arena,
          ROAM_KEEP
        );
        this.fly(body, dt, goal, GROUND_Z, SWOOP_SPEED * info.speed, 3);
        this.face(body, prey, dt);
        const near =
          Math.hypot(goal.x - body.x, goal.y - body.y) < 6 &&
          body.z - GROUND_Z < 1;
        if (near || now - body.since >= SWOOP_MAX) {
          this.enter(body, "ready", now, STAFF_READY);
          events.ready = true;
          this.tell(
            "staff",
            BUBBLES.staff,
            now,
            STAFF_READY + STAFF_SWING,
            body
          );
        }
        break;
      }
      case "ready": {
        // (raised, keeping close, turning to it)
        const dx = body.x - prey.x;
        const dy = body.y - prey.y;
        const dist = Math.hypot(dx, dy) || 1;
        this.fly(
          body,
          dt,
          {
            x: prey.x + (dx / dist) * STAFF_STAND,
            y: prey.y + (dy / dist) * STAFF_STAND,
          },
          GROUND_Z,
          READY_SPEED,
          3
        );
        this.face(body, prey, dt, READY_TURN);
        if (now >= body.until) {
          this.enter(body, "swing", now, STAFF_SWING);
          body.swung = false;
          events.swing = true;
        }
        break;
      }
      case "swing": {
        if (!body.swung && now - body.since >= STAFF_HIT) {
          body.swung = true;
          if (!prey.airborne && inStaffArc(body, body.facing, prey)) {
            events.rock = true;
            const dx = prey.x - body.x;
            const dy = prey.y - body.y;
            const dist = Math.hypot(dx, dy) || 1;
            events.knock = {
              x: (dx / dist) * STAFF_KNOCK,
              y: (dy / dist) * STAFF_KNOCK,
            };
          }
        }
        if (now >= body.until) {
          this.enter(body, "recover", now, RECOVER_TIME);
        }
        break;
      }
      case "recover": {
        if (now >= body.until) {
          this.roam(body, now);
        }
        break;
      }
    }
    // (phase 4, flying off: a teleport, a swap now and then; hurt, always)
    if (body.state === "roam" && body.since === now && this.bodies.length > 1) {
      this.shuffle(body, now, prey, events);
    }
  }

  private enter(
    body: WukongBody,
    state: WukongState,
    now: number,
    time: number
  ) {
    body.state = state;
    body.goal = null;
    body.since = now;
    body.until = now + time;
  }

  private roam(body: WukongBody, now: number) {
    this.enter(body, "roam", now, this.phaseInfo.roam);
  }

  /** Phase 4, between two moves: a teleport, or a swap with another flying about */
  private shuffle(
    body: WukongBody,
    now: number,
    prey: BossPrey,
    events: WukongEvents
  ) {
    const forced = body.shuffle;
    body.shuffle = false;
    const roll = this.random();
    const others = this.bodies.filter(
      (other) =>
        other !== body && (other.state === "roam" || other.state === "phase")
    );
    if (others.length > 0 && (forced || roll < SWAP_CHANCE)) {
      const other = others[Math.floor(this.random() * others.length)];
      this.puff(body, now);
      this.puff(other, now);
      for (const key of ["x", "y", "z", "facing"] as const) {
        const value = body[key];
        body[key] = other[key];
        other[key] = value;
      }
      body.goal = other.goal = null;
      events.swap = true;
    } else if (forced || roll < SWAP_CHANCE + TELEPORT_CHANCE) {
      this.puff(body, now);
      const at = this.roamGoal(body, prey);
      body.x = at.x;
      body.y = at.y;
      body.goal = null;
      this.puff(body, now);
      events.teleport = true;
    }
  }

  /** His phase's next move ("any": one of its pool he can do now) */
  private nextMove(
    body: WukongBody,
    now: number,
    prey: BossPrey,
    events: WukongEvents
  ) {
    const info = this.phaseInfo;
    const pattern = info.pattern;
    let move = pattern[body.move % pattern.length];
    body.move = (body.move + 1) % pattern.length;
    if (move === "any") {
      move = this.choose(body, info.pool ?? ["cast"]);
    }
    // (another one striking: not two staffs at once)
    if (
      move === "staff" &&
      this.bodies.some((other) => other !== body && other.striking)
    ) {
      move = "cast";
    }
    switch (move) {
      case "cast":
      case "burn":
      case "spikes":
      case "boulders": {
        const spell: WukongSpell = move === "cast" ? "bolts" : move;
        if (this.spell(spell, now, prey)) {
          body.spell = spell;
          this.enter(
            body,
            "cast",
            now,
            spell === "bolts" ? BOLT_WARN + CAST_AFTER : SPELL_TIME
          );
          events.cast = true;
          if (spell !== "bolts") {
            this.tell(spell, BUBBLES[spell], now, 2000, body);
          }
        } else {
          // (too much on the ground already: a little more flight)
          this.enter(body, "roam", now, info.roam / 2);
        }
        break;
      }
      case "staff": {
        this.enter(body, "descend", now, SWOOP_MAX);
        break;
      }
      case "perch": {
        body.perch = this.choosePerch(body, prey);
        this.enter(body, "perch-fly", now, FLIGHT_MAX);
        break;
      }
      case "land": {
        body.spot = this.landSpot(body, prey);
        this.enter(body, "land-fly", now, FLIGHT_MAX);
        break;
      }
    }
  }

  /** A move of the pool: not his last one, one with room on the ground */
  private choose(body: WukongBody, pool: readonly WukongMove[]): WukongMove {
    const room = DANGER_CAP - this.dangers();
    const can = pool.filter(
      (move) =>
        move !== body.spell &&
        (move === "staff"
          ? !this.bodies.some((other) => other !== body && other.striking)
          : room > 0)
    );
    const from = can.length > 0 ? can : pool;
    return from[Math.floor(this.random() * from.length) % from.length];
  }

  /** A spell's warnings put on the ground, as many as there is room for. False: none */
  private spell(spell: WukongSpell, now: number, prey: BossPrey): boolean {
    const room = DANGER_CAP - this.dangers();
    if (room <= 0) {
      return false;
    }
    switch (spell) {
      case "bolts": {
        const targets = boltTargets(
          prey,
          Math.min(room, this.phaseInfo.bolts),
          this.arena,
          this.random
        );
        for (const at of targets) {
          this.bolts.push({ ...at, at: now + BOLT_WARN, fallen: false });
        }
        return targets.length > 0;
      }
      case "burn": {
        const count = Math.min(room, BURN_COUNT, BURN_MAX - this.burns.length);
        if (count <= 0) {
          return false;
        }
        const targets = burnTargets(
          prey,
          count,
          this.lasting(),
          this.arena,
          this.random
        );
        for (const at of targets) {
          this.burns.push({
            ...at,
            at: now + BURN_WARN,
            until: now + BURN_WARN + BURN_TIME,
          });
        }
        return targets.length > 0;
      }
      case "spikes": {
        const at = spikeTarget(prey, this.lasting(), this.arena, this.random);
        if (!at) {
          return false;
        }
        this.spikes.push({
          ...at,
          at: now + SPIKE_WARN,
          until: now + SPIKE_WARN + SPIKE_STAND,
          risen: false,
        });
        return true;
      }
      case "boulders": {
        const targets = boulderTargets(
          prey,
          Math.min(room, BOULDER_COUNT),
          this.arena,
          this.random
        );
        for (const at of targets) {
          this.boulders.push({ ...at, at: now + BOULDER_WARN, fallen: false });
        }
        return targets.length > 0;
      }
    }
  }

  /** Where he lands: in front of the kart, in its view, off the ground's dangers */
  private landSpot(body: WukongBody, prey: BossPrey): Point {
    const heading = headingOf(prey);
    const side = this.bodies.length > 1 ? (body.index - 1) * 0.6 : 0;
    let best: Point | null = null;
    for (let tries = 0; tries < 8; tries++) {
      const a = heading + side + (this.random() * 2 - 1) * 0.5;
      const dist =
        LAND_REACH[0] + this.random() * (LAND_REACH[1] - LAND_REACH[0]);
      const at = keepInside(
        { x: prey.x + Math.sin(a) * dist, y: prey.y + Math.cos(a) * dist },
        this.arena,
        ROAM_KEEP
      );
      best ??= at;
      if (
        this.lasting().every(
          (disc) => Math.hypot(disc.x - at.x, disc.y - at.y) > disc.r + 6
        )
      ) {
        return at;
      }
    }
    return best!;
  }

  /** The perch in front of the kart, not too near nor too far (not the last one) */
  private choosePerch(body: WukongBody, prey: BossPrey): BossPerch {
    const heading = headingOf(prey);
    let best = this.perches[0];
    let bestScore = Infinity;
    for (const perch of this.perches) {
      const dx = perch.x - prey.x;
      const dy = perch.y - prey.y;
      const off = Math.abs(wrap(Math.atan2(dx, dy) - heading));
      const score =
        off * 60 +
        Math.abs(Math.hypot(dx, dy) - 140) * 0.3 +
        (perch === body.perch ? 200 : 0) +
        this.random() * 10;
      if (score < bestScore) {
        bestScore = score;
        best = perch;
      }
    }
    return best;
  }

  /**
   * Where he roams: in front of the kart, in its camera's view, inside the arena (his
   * clones each on his own side)
   */
  private roamGoal(body: WukongBody, prey: BossPrey): Point {
    const side = this.bodies.length > 1 ? (body.index - 1) * BODY_SPREAD : 0;
    const a = headingOf(prey) + side + (this.random() * 2 - 1) * ROAM_CONE;
    const dist =
      ROAM_REACH[0] + this.random() * (ROAM_REACH[1] - ROAM_REACH[0]);
    return keepInside(
      { x: prey.x + Math.sin(a) * dist, y: prey.y + Math.cos(a) * dist },
      this.arena,
      ROAM_KEEP
    );
  }

  /** A step of his flight to `goal`, `z` (`climb`: his height's speed times this) */
  private fly(
    body: WukongBody,
    dt: number,
    goal: Point,
    z: number,
    speed: number,
    climb = 1
  ) {
    const dx = goal.x - body.x;
    const dy = goal.y - body.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= step) {
      body.x = goal.x;
      body.y = goal.y;
    } else {
      body.x += (dx / dist) * step;
      body.y += (dy / dist) * step;
    }
    const rise = Z_SPEED * climb * dt;
    body.z += Math.max(-rise, Math.min(rise, z - body.z));
  }

  /** He turns to the kart, not at once */
  private face(
    body: WukongBody,
    prey: BossPrey,
    dt: number,
    speed = TURN_SPEED
  ) {
    const want = Math.atan2(prey.x - body.x, prey.y - body.y);
    const turn = wrap(want - body.facing);
    const max = speed * dt;
    body.facing = wrap(body.facing + Math.max(-max, Math.min(max, turn)));
  }

  /** A help bubble, once (`key`) */
  private tell(
    key: string,
    text: string,
    now: number,
    time: number,
    body: WukongBody
  ) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.say(text, now, time, body);
  }

  private say(text: string, now: number, time: number, body: WukongBody) {
    this.bubbleText = text;
    this.bubbleUntil = now + time;
    this.bubbleBody = body;
  }

  /** The bolts fall at their time (a kart in one: a normal hit); their light, gone */
  private updateBolts(now: number, prey: BossPrey, events: WukongEvents) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      if (!bolt.fallen && now >= bolt.at) {
        bolt.fallen = true;
        events.bolts.push({ x: bolt.x, y: bolt.y });
        if (
          !prey.airborne &&
          Math.hypot(prey.x - bolt.x, prey.y - bolt.y) < BOLT_RADIUS
        ) {
          events.rock = true;
        }
      }
      if (bolt.fallen && now - bolt.at >= BOLT_SHOW) {
        this.bolts.splice(i, 1);
      }
    }
  }

  /**
   * The embers (a kart in them: a heart a second), the spikes (out under a kart: hit,
   * thrown out), the boulders (bursting on it)
   */
  private updateGround(
    now: number,
    dt: number,
    prey: BossPrey,
    events: WukongEvents
  ) {
    let burning = false;
    for (let i = this.burns.length - 1; i >= 0; i--) {
      const burn = this.burns[i];
      if (now >= burn.until) {
        this.burns.splice(i, 1);
        continue;
      }
      if (now >= burn.at && now - dt < burn.at) {
        events.burns.push({ x: burn.x, y: burn.y });
      }
      if (
        now >= burn.at &&
        !prey.airborne &&
        Math.hypot(prey.x - burn.x, prey.y - burn.y) < BURN_RADIUS
      ) {
        burning = true;
      }
    }
    if (burning) {
      // (in: its first heart BURN_FIRST in, then one a second)
      this.burnClock =
        (this.burnClock || BURN_EVERY - BURN_FIRST) + Math.max(dt, 1e-3);
      if (this.burnClock >= BURN_EVERY) {
        this.burnClock -= BURN_EVERY;
        events.burn = true;
      }
    } else {
      this.burnClock = 0;
    }
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const one = this.spikes[i];
      if (now >= one.until) {
        this.spikes.splice(i, 1);
        continue;
      }
      if (!one.risen && now >= one.at) {
        one.risen = true;
        events.spikes.push({ x: one.x, y: one.y });
        const dx = prey.x - one.x;
        const dy = prey.y - one.y;
        const dist = Math.hypot(dx, dy);
        if (!prey.airborne && dist < SPIKE_RADIUS) {
          events.rock = true;
          // (thrown out of them, its way back if in the very middle)
          const way =
            dist > 1e-3
              ? { x: dx / dist, y: dy / dist }
              : {
                  x: -Math.sin(headingOf(prey)),
                  y: -Math.cos(headingOf(prey)),
                };
          events.knock = { x: way.x * SPIKE_KNOCK, y: way.y * SPIKE_KNOCK };
        }
      }
    }
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const boulder = this.boulders[i];
      if (!boulder.fallen && now >= boulder.at) {
        boulder.fallen = true;
        events.boulders.push({ x: boulder.x, y: boulder.y });
        if (
          !prey.airborne &&
          Math.hypot(prey.x - boulder.x, prey.y - boulder.y) < BOULDER_RADIUS
        ) {
          events.rock = true;
        }
      }
      if (boulder.fallen && now - boulder.at >= BOULDER_SHOW) {
        this.boulders.splice(i, 1);
      }
    }
  }
}
