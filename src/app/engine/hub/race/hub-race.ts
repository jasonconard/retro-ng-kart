import { Actions, getAiActions } from "../../ai/ai-driver";
import {
  StartGauge,
  greenCalm,
  StartHud,
  aiStart,
  applyStart,
} from "../../race/start-gauge";
import {
  RespawnPoint,
  Stall,
  lineProgress,
  respawnPoint,
  stalled,
} from "../../ai/respawn";
import { RacingLine } from "../../ai/racing-line";
import { Checkpoint } from "../../models/checkpoint";
import { RaceResult, Standing } from "../../models/raceResult";
import {
  AiState,
  FALL_SINK_TIME,
  MoveAction,
  Racer,
  shiftRacerClocks,
} from "../../models/racer";
import { ArenaGame, Rules } from "../../models/rules";
import type { ArenaHudState } from "../../arena/arena-hud";
import { ISLAND_KART_SIZE, bumpKarts } from "../../race/kart-bumps";
import { Honker } from "../../race/honk-sound";
import {
  PowerKey,
  RaceItems,
  clearItems,
  poisonAi,
  rankShare,
  swapKarts,
  topSpeed,
} from "../../race/kart-items";
import { railStep } from "../../race/rail";
import { splashBoost, stepTalents } from "../../race/talents";
import { stretchAis } from "../../ai/top-class";
import { MissedCheckpoints } from "../../race/missed-checkpoint";
import { slipstreamGauge, updateSlipstream } from "../../race/slipstream";
import { PowerAim, PowerId } from "../../models/power";
import { CARRY_RELEASE, CarryPath, carryPose } from "../../world/magnets";
import {
  HubRaceCourse,
  OtherWay,
  insidePolygon,
  lineLevel,
  sheetLevel,
} from "./hub-race-data";

import { type WaveHud, WaveBuoys } from "../waves/wave-course";
import type { HubBossHud } from "../boss/hub-boss";

export { MISSED_NEAR, wrongGate } from "../../race/missed-checkpoint";

/**
 * A race run on the island itself (the player asked: « Courses directement sur l'île,
 * sans carte à part »): the circuit laid into the island raced where it lies, on the
 * island's relief and against its obstacles, under a dome nobody drives out of. The
 * hub hosts it (HubService): its loop, its terrain and its scene stay the island's;
 * this class is the race's rules, with the races' own parts (the AI's driving along the
 * racing line, the respawns, the karts' bumps, the starting grid, the item boxes'
 * objects, the slipstream), no drawing.
 *
 * Every physics step (`tick`): the karts wait on the grid until the start, then each
 * drives (the player by its keys, the AIs along the course's line), falls in the water
 * and is put back, is carried back by the magnet when it leaves the road too long,
 * misses a checkpoint or gets out of the dome; they bump each other; the laps and the
 * standings are counted. When the player has done its laps, `result` is set.
 *
 * The objects (`items`: world/powers.ts, given by the hub once the race is made, when
 * its rules have them): the player uses its own by its key, the AIs when it makes
 * sense; a poisoned AI zigzags; two karts touching: a shield shocks. The slipstream
 * (race/slipstream.ts): its boost, the player's gauge (`draft`, `draftBoostAt`).
 *
 * A missed checkpoint (the player's request): a kart that drives through a line that
 * is neither its next checkpoint's nor the last one it validated (it cut the track
 * across, or drives the wrong way), or that is well past its next checkpoint on the
 * racing line without having driven through it (it went round its end), is carried
 * back to the last checkpoint it validated, by the magnet, as a kart off the road:
 * the races' one rule, on their maps too (race/missed-checkpoint.ts).
 *
 * A track on levels (Gorge rouage's « Cité rouage »: lacets on trestles over the
 * gorge's floor, a wall's sheet under the plateau): its checkpoints have a height, a
 * kart drives through those of its level only; its line too, a kart is followed
 * among its level's points. A fall costs there (`fallsToCheckpoint`): a kart put
 * back from a ground well off the line's (FALL_DROP) goes to the last checkpoint it
 * validated, by the same rule's respawn; merely off the road, to the nearest point.
 * A kart down off the road FALL_GAP px under the line's ground (Lava Works' jump
 * missed onto the ravine's bank, a deck's edge left) has fallen: carried back at once.
 * Lava Works' rising lava (hub-lava-rise.ts, the host's `flooded`): a kart on the low
 * lane it covers falls in, put back at the last checkpoint it validated (dry: the
 * ribbons' entry); the AIs take the dry lane (the course's `dryLine`) when the lava
 * would cover the low one before they are through it (`lineOf`).
 */

/** The start: 3, 2, 1 (ms), then "GO !" shown this long */
export const COUNTDOWN_DURATION = 3000;
export const GO_DURATION = 800;
/** Fallen in the water: put back on the road after this (ms: the races' default) */
export const RACE_RESPAWN_DELAY = 2000;
const FALL_RESPAWN_PAUSE = 150;
/** Off the island's road this long (ticks: 3.5 s, as the races): carried back */
export const OFFROAD_TICKS = 210;
/** An AI still within STUCK_RADIUS px of where it was STUCK_TICKS ago: carried back */
const STUCK_TICKS = 300;
const STUCK_RADIUS = 12;
/** The standings are sorted every this many ticks */
const STANDINGS_TICKS = 6;
/** The AIs far ahead of the player ease off, the ones far behind push */
const PACE_GAP = 2;
const PACE_AHEAD = 0.95;
const PACE_BEHIND = 1.04;
/** Ground under this value is a wall */
const WALL = 0.05;
/** Why a kart was carried back (the player's: shown on the HUD) this long (ms) */
export const NOTICE_TIME = 2600;
/**
 * Two karts this far apart in height (px) are on two levels of the track, one over
 * the other (Valhalla's two tunnels crossing in its peak): they don't bump, none is
 * in the other's slipstream; the objects keep to their level too (world/powers.ts,
 * its `levels`)
 */
export const LEVELS_APART = 40;
/**
 * On a course whose falls cost (`fallsToCheckpoint`): a kart put back from a ground
 * this far (px) under or over the line's there has fallen off the track
 */
export const FALL_DROP = 12;
/**
 * On such a course: a kart on the ground, off the road, this far (px) under the line's
 * ground at its nearest point has fallen off the track (a jump missed onto the bank
 * under its landing, off a deck onto the floor under it): carried back to its last
 * checkpoint at once, not after OFFROAD_TICKS (the levels' room, DECK_CLEAR)
 */
export const FALL_GAP = 40;
const levelsApart = (a: Racer, b: Racer) => Math.abs(a.h - b.h) > LEVELS_APART;
/**
 * The dry line (a course's `dryLine`): an AI chooses its lane from this many points
 * of the line before it (and again at each step until it is on it, then keeps it);
 * the low lane when the lava stays low for the time it takes to drive through it,
 * at its speed (at least DRY_SPEED px a tick), DRY_MARGIN times over, DRY_SPARE ms
 * more
 */
const DRY_LOOK = 60;
/** An AI this far (px) from the way it took at a fork, nearer the other: on the other */
const WAY_LOST = 70;
const DRY_SPEED = 2;
const DRY_MARGIN = 1.4;
const DRY_SPARE = 1500;

/** The player's race over: its kart driven on at this share of its top speed */
export const AUTOPILOT_PACE = 0.7;

/** Hit (a trap): spinning, no control; the race over: the kart let go */
export const SPIN_ACTIONS: Actions = {
  [MoveAction.no_move]: true,
  [MoveAction.no_turn]: true,
};

export type HubRaceNotice = "missed" | "offroad" | "dome" | "water" | "fall";

/** What the race needs from the hub: the karts' physics on the island */
export interface HubRaceHost {
  /** The kart's keys applied (RacerService: move, rotate, jump, drift) */
  applyActions(racer: Racer, actions: Actions): void;
  /** The kart's height for this tick (the ground, a jump, a fall) */
  updateHeight(racer: Racer, now: number): void;
  /**
   * The kart put on the ground where it is; `level`: on the ground at that height
   * there (the line's point is on a sheet under driven ground: Gorge rouage's wall)
   */
  resetHeight(racer: Racer, level?: number): void;
  /**
   * After a kart's move: across a seam of the island (the top of Gorge rouage's
   * wall, hub-climb.ts), moved on the map and put on its ground there; true when it
   * was
   */
  seam?(racer: Racer): boolean;
  /**
   * Where a kart is DRAWN when it is not where the physics has it (up Gorge
   * rouage's wall: on its face, its sheet lying under the plateau): its map point,
   * its height. The magnet carries it from there. Null: where it is
   */
  drawn?(racer: Racer): { x: number; y: number; z: number } | null;
  /**
   * The kart is in the air on a guided bounce's arc (la Forêt des Champignons :
   * hub-features.ts, world/bouncers.ts): moved by it, not driven
   */
  flying?(racer: Racer): boolean;
  cancelDrift(racer: Racer): void;
  /** Another kart bumped the player hard: a short honk (not too often: Honker) */
  honk?(): void;
  /** Two karts coming into each other, with the impulse (bumpKarts): heard */
  bumped?(a: Racer, b: Racer, impulse: number): void;
  /** The player stalled at GO (too much throttle: start-gauge.ts) */
  stalled?(): void;
  /** The kart moved by a bump (never into a wall; the checkpoints it goes through count) */
  push(racer: Racer, dx: number, dy: number): void;
  /** The player's keys now */
  playerActions(): Actions;
  /** The player's aim now: a touch slid on the object's button, the right stick */
  playerAim?(): PowerAim | null;
  heightAt(x: number, y: number): number;
  /** The ground's speed factor (<= 0.05: a wall) */
  ground(x: number, y: number): number;
  /** Where a kart falls at once (the lava, a gulf's bottom; not the water) */
  isWater(x: number, y: number): boolean;
  /**
   * One tick of a kart in the water (RacerService.sink): true when it has sunk under
   * (it falls in); none: the water is `isWater`'s
   */
  sink?(racer: Racer): boolean;
  /**
   * Under the rising lava at the race's time `t` (ms since its start; Lava Works'
   * low lane, hub-lava-rise.ts): a kart there falls in, put back at the last
   * checkpoint it validated
   */
  flooded?(x: number, y: number, t: number): boolean;
  /** ms before the rising lava covers its lane (0: covered now) at the race's time `t` */
  dryFor?(t: number): number;
  /** On one of the island's roads (the circuit's track) */
  isRoad(x: number, y: number): boolean;
  /** After a kart's move: the island's own rules (an anti-gravity wall's top) */
  settle?(racer: Racer): void;
  /** A kart's boost (the slipstream's, a good start's) */
  setBonus?(racer: Racer, amount: number, duration: number): void;
  /** The player's accelerator held (the start gauge: start-gauge.ts) */
  startThrottle?(): boolean;
  /**
   * An AI's keys with the circuit's traps (it waits before one firing when it gets
   * there: traps.ts aiActions); none: as they are
   */
  aiActions?(racer: Racer, actions: Actions): Actions;
  /** Luna Star's talent: is it night, or a place without sun, where the kart is */
  starlit?(racer: Racer): boolean;
  /** A kart taken by the magnet (its view), a kart fallen in the water */
  carried?(racer: Racer, now: number, why: HubRaceNotice): void;
  splashed?(racer: Racer, now: number): void;
}

/** The race's HUD (the page's signals follow it) */
export interface HubRaceHud {
  id: string;
  name: string;
  lap: number;
  laps: number;
  position: number;
  count: number;
  standings: { name: string; isPlayer: boolean }[];
  /** 3, 2, 1, 0 ("GO !"), null once started */
  countdown: number | null;
  /** The race's time (s) */
  time: number;
  lapTimes: number[];
  /** Why the player has just been carried back, null otherwise */
  notice: HubRaceNotice | null;
  finished: boolean;
  /** Item boxes in this race: the player's object, its uses, still drawn; poisoned */
  items: boolean;
  /** Les pièces ramassées ; absent : ce circuit n'en a pas */
  coins?: number;
  power: PowerId | null;
  powerUses: number;
  powerRolling: boolean;
  poisoned: boolean;
  /** A race together: the karts loaded, the others awaited (no countdown yet) */
  waiting: boolean;
  /** The start gauge during the countdown, then the start's label */
  start: StartHud | null;
  /** La course des vagues : la jauge du joueur, la prochaine bouée */
  waves?: WaveHud;
  /** A battle in an arena of the island (hub-battle.ts): its hearts, its time left */
  battle?: HubBattleHud;
  /** A boss fight (boss/hub-boss.ts): its health, the player's, its outcome */
  boss?: HubBossHud;
}

/** A battle's HUD (hub-battle.ts) */
export interface HubBattleHud {
  /** The player's hearts left (0: knocked out) */
  hearts: number;
  /** Seconds left (null: no time limit) */
  timeLeft: number | null;
  /** The karts still in play */
  left: number;
  /** The battle's hearts, the player's hits given (the arena's HUD) */
  maxHearts?: number;
  hitsGiven?: number;
  /** The game played (absent: the Bataille) */
  gameId?: ArenaGame;
  /**
   * Another arena game's HUD (survival, bomb, épidémie, zone, flag: the mode's own,
   * hub-arena-game.ts); absent: the Bataille's, from the hearts
   */
  game?: ArenaHudState;
  /** Every kart by hearts left, then the ones out (the last out first) */
  standings: {
    name: string;
    isPlayer: boolean;
    hearts: number;
    out: boolean;
    /** Its driver (its portrait) */
    driverId?: string;
  }[];
}

/**
 * A kart of a race together driven elsewhere (another player's, the host's AIs on a
 * guest's side): its state comes from the network, its progress with it
 */
export interface RemoteRace {
  /** Checkpoints crossed and the way to the next (HubRace.progressOf) */
  progress: number;
  /** Its finish (ms after the start), null: still racing */
  finish: number | null;
}

/** How far a kart is from a line between a way's two ends (px, squared) */
function farFrom(line: RacingLine, { from, to }: OtherWay, kart: Racer) {
  let best = Infinity;
  for (let i = from; i <= to; i++) {
    const { x, y } = line.points[i];
    best = Math.min(best, (x - kart.x) ** 2 + (y - kart.y) ** 2);
  }
  return best;
}

interface Carry extends CarryPath {
  start: number;
  rotationFrom: number;
  rotationTo: number;
  /** Where the kart is put down (the line's point) */
  target: RespawnPoint;
  /** After a fall (the water, the void), not merely off the road */
  fallen: boolean;
}

export class HubRace {
  readonly player: Racer;
  /** Another kart bumping the player: a honk, not too often */
  private readonly honker = new Honker();
  /** The player's race over: its result */
  result: RaceResult | null = null;
  /** The karts in the result's order (their times filled in as they finish) */
  private resultRacers: Racer[] = [];
  /** The player driven by the autopilot from the start (hubDebug.autopilot) */
  selfDriven = false;
  /** The player's AI state once its race is over (autopilotActions) */
  private autopilot: AiState | null = null;
  startTime: number;
  /** Le plan d'une course de coupe, avant le décompte : jusqu'ici (−1 : aucun) */
  introUntil = -1;
  readonly laps: number;
  protected ticks = 0;
  private ranking: Racer[];
  private lapTimes: number[] = [];
  private lapStart: number;
  private lastTurn = 0;
  private position: number;
  protected readonly carries = new Map<Racer, Carry>();
  protected readonly offroad = new Map<Racer, number>();
  private readonly stalls = new Map<Racer, Stall>();
  protected readonly wedged = new Map<
    Racer,
    { x: number; y: number; ticks: number }
  >();
  /** A checkpoint missed: the races' rule (it follows the player along the line) */
  private readonly rule: MissedCheckpoints;
  /** The karts fallen in the rising lava, until put back (at their last checkpoint) */
  private readonly flooded = new Set<Racer>();
  /** Each AI's lane before and along the dry line's stretch: true the dry one */
  private readonly dryLane = new Map<object, boolean>();
  /** The way each AI took at a fork (`ways`), kept until it is through it */
  private readonly forkWay = new Map<
    Racer,
    { way: OtherWay; taken: boolean }
  >();
  private forkChoices = 0;
  /** The line's mean step (px), for the dry line's choice */
  private lineStep = 0;
  protected notice: HubRaceNotice | null = null;
  protected noticeUntil = -1;
  private hudCache: HubRaceHud | null = null;
  private hudKey = "";
  /** The item boxes and their objects (null: a race without) */
  items: RaceItems | null = null;
  /** Les pièces ramassées par le joueur (null : aucune sur ce circuit) */
  coins: number | null = null;
  /** La course des vagues : la règle de ses bouées (null : une autre course) */
  waves: WaveBuoys | null = null;
  protected readonly powerKey = new PowerKey();
  /** The player's slipstream gauge (0..1), the time of its last boost (0: none) */
  draft = 0;
  draftBoostAt = 0;
  /**
   * The player's start gauge (a countdown's): each side its own player's, the host
   * its AIs' drawn; a boost or a stall then travels as the kart's state does
   */
  readonly gauge: StartGauge;
  /** The AIs' starts' draw (0..1; the tests set theirs) */
  startRandom: () => number = Math.random;
  /**
   * A race together: the karts driven elsewhere (their state set by the hub each
   * step, their progress from the network), none in a race alone
   */
  readonly remotes = new Map<Racer, RemoteRace>();

  constructor(
    readonly course: HubRaceCourse,
    readonly rules: Rules,
    /** Every kart, the player first */
    readonly racers: Racer[],
    protected readonly host: HubRaceHost,
    now: number
  ) {
    this.player = racers[0];
    this.gauge = new StartGauge(greenCalm(this.player.driver?.id));
    this.rule = new MissedCheckpoints(course.racingLine, course.checkpoints);
    this.laps = rules.laps ?? 3;
    this.startTime = now + (rules.countdown ? COUNTDOWN_DURATION : 0);
    this.lapStart = this.startTime;
    this.ranking = [...racers.slice(1), this.player];
    this.position = racers.length;
    for (const racer of racers) {
      racer.lastDryX = racer.x;
      racer.lastDryY = racer.y;
      if (racer.ai) {
        racer.ai.lineIndex = this.nearestIndex(racer);
      }
    }
    this.rule.placed(this.player, this.nearestIndex(this.player));
  }

  /**
   * A race together: the karts wait on the grid until the start is given (`go`),
   * its countdown then
   */
  waitStart() {
    this.startTime = Infinity;
    this.lapStart = Infinity;
  }

  /** The start given: at `at` (the 3, 2, 1 before it) */
  go(at: number) {
    this.startTime = at;
    this.lapStart = at;
  }

  /** Une course de coupe : `time` ms de plan de caméra, le décompte ensuite */
  introduce(now: number, time: number) {
    this.introUntil = now + time;
    this.go(this.introUntil + COUNTDOWN_DURATION);
  }

  /** Le plan passé : le décompte tout de suite */
  skipIntro(now: number) {
    if (now < this.introUntil) {
      this.introduce(now, 0);
    }
  }

  /** Waiting for the start to be given */
  get waiting(): boolean {
    return !Number.isFinite(this.startTime);
  }

  /**
   * A kart of the race leaves it (a player gone back to the island, the party over):
   * no longer drawn, ranked nor bumped
   */
  drop(racer: Racer) {
    const index = this.racers.indexOf(racer);
    if (index <= 0) {
      return;
    }
    this.racers.splice(index, 1);
    this.ranking = this.ranking.filter((other) => other !== racer);
    this.remotes.delete(racer);
    this.carries.delete(racer);
    this.offroad.delete(racer);
    this.stalls.delete(racer);
    this.wedged.delete(racer);
    this.position = this.ranking.indexOf(this.player) + 1;
  }

  /**
   * A remote kart driven here from now on (a guest lost: the host's AI takes its
   * kart where it was, at its progress)
   */
  takeOver(racer: Racer, ai: NonNullable<Racer["ai"]>) {
    const remote = this.remotes.get(racer);
    if (!remote) {
      return;
    }
    this.remotes.delete(racer);
    this.setCrossed(racer, Math.floor(remote.progress));
    racer.finishTime = remote.finish;
    racer.ai = ai;
    racer.fallStart = -1;
    racer.speed = 0;
    racer.accelerationLevel = 0;
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    ai.lineIndex = this.nearestIndex(racer);
    this.host.resetHeight(racer, lineLevel(this.course, ai.lineIndex));
    HubRace.savePrevious(racer);
  }

  /** A kart's checkpoints crossed: its next one, its laps */
  private setCrossed(racer: Racer, crossed: number) {
    const checkpoints = this.course.checkpoints;
    const count = checkpoints.length;
    racer.nbCheckpoint = crossed;
    racer.checkpoint = checkpoints[((crossed % count) + count) % count];
    racer.turn = Math.floor(crossed / count);
  }

  /**
   * A race together: the player's kart put where the host's swap (the magic hat)
   * took it: its place, its way, its progress there
   */
  placeAt(racer: Racer, [x, y, h, rotation, crossed]: readonly number[]) {
    if (this.carries.has(racer) || this.remotes.has(racer)) {
      return;
    }
    racer.x = racer.prevX = racer.lastDryX = x;
    racer.y = racer.prevY = racer.lastDryY = y;
    racer.h = racer.prevH = h;
    racer.rotation = racer.prevRotation = rotation;
    racer.heading = rotation;
    racer.angle = (rotation * Math.PI) / 180;
    this.setCrossed(racer, crossed);
    this.replaced(racer);
  }

  /**
   * A race together, a guest back: its kart put where the host's AI left it (its
   * place, its way, its speed, its checkpoints crossed, its laps, its finish), out
   * of the magnet's hold or a fall; the laps the AI drove counted (their time shared
   * out). Its race already over here: nothing changes
   */
  resume(
    racer: Racer,
    [x, y, rotation, speed]: readonly number[],
    [progress, finish]: readonly number[],
    now: number
  ) {
    if (this.remotes.has(racer) || (racer === this.player && this.result)) {
      return;
    }
    this.carries.delete(racer);
    racer.fallStart = -1;
    racer.x = racer.prevX = racer.lastDryX = x;
    racer.y = racer.prevY = racer.lastDryY = y;
    racer.rotation = racer.prevRotation = rotation;
    racer.heading = rotation;
    racer.angle = (rotation * Math.PI) / 180;
    racer.speed = racer.accelerationLevel = speed;
    this.setCrossed(racer, Math.floor(progress));
    racer.finishTime = finish >= 0 ? finish : null;
    if (racer === this.player) {
      this.lapsResumed(progress, now);
    }
    this.replaced(racer);
    racer.prevH = racer.h;
  }

  /**
   * The player's laps after a resume: those the AI drove timed by an even share of
   * the time since the lap's start (the current lap's part counted); fewer: forgotten
   */
  private lapsResumed(progress: number, now: number) {
    const turn = this.player.turn;
    const gained = turn - this.lastTurn;
    if (gained < 0) {
      this.lapTimes = this.lapTimes.slice(0, Math.max(0, turn));
      this.lastTurn = turn;
      return;
    }
    if (gained === 0 || !Number.isFinite(this.lapStart)) {
      this.lastTurn = turn;
      return;
    }
    const count = this.course.checkpoints.length;
    const share = Math.max(0, progress / count - turn);
    const each = Math.max(0, now - this.lapStart) / (gained + share);
    this.lapTimes = [
      ...this.lapTimes,
      ...Array.from({ length: gained }, () => each),
    ];
    this.lapStart = now - share * each;
    this.lastTurn = turn;
  }

  /** A kart driven elsewhere again (the guest back: its own kart, its progress) */
  giveBack(racer: Racer) {
    if (this.remotes.has(racer) || racer === this.player) {
      return;
    }
    this.remotes.set(racer, {
      progress: this.progressOf(racer),
      finish: racer.finishTime,
    });
    racer.ai = null;
    this.carries.delete(racer);
  }

  /** Before the start: the karts wait on the grid */
  started(now: number): boolean {
    return now >= this.startTime;
  }

  /**
   * A kart down at the end of its guided bounces (la Forêt des Champignons): on its
   * ground, its line found again further on (no checkpoint under the arcs)
   */
  landed(racer: Racer) {
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    this.replaced(racer);
    // (the player's autopilot: its own line's point, hubDebug.autopilot)
    if (!racer.ai && this.autopilot) {
      this.autopilot.lineIndex = this.nearestIndex(racer);
    }
  }

  /** Is the kart in the magnet's hold */
  carrying(racer: Racer): boolean {
    return this.carries.has(racer);
  }

  /** Out of the dome: nobody drives there */
  outside(x: number, y: number): boolean {
    return !insidePolygon(this.course.dome, x, y);
  }

  /** The dome's wall: a kart inside it can't go out */
  blocks(_racer: Racer, x: number, y: number): boolean {
    return this.outside(x, y);
  }

  /**
   * The game paused: the player's object aimed or held kept, neither thrown nor held
   * (the key must be pressed again)
   */
  pauseKeys(now: number) {
    this.powerKey.cancel(this.items, this.player, now);
  }

  /** The pause over: every clock moved on by the time waited */
  shift(pausedAt: number, waited: number) {
    this.startTime += waited;
    this.introUntil += waited;
    this.gauge.shift(waited);
    this.lapStart += waited;
    if (this.noticeUntil > pausedAt) {
      this.noticeUntil += waited;
    }
    for (const carry of this.carries.values()) {
      carry.start += waited;
    }
    for (const racer of this.racers) {
      shiftRacerClocks(racer, pausedAt, waited);
    }
  }

  /** A physics step (60 a second) */
  tick(now: number) {
    this.ticks++;
    for (const racer of this.racers) {
      HubRace.savePrevious(racer);
    }
    if (now < this.startTime) {
      // (the countdown: the player's start gauge filled while it accelerates)
      if (this.rules.countdown && !this.waiting && now >= this.introUntil) {
        this.gauge.step(this.host.startThrottle?.() ?? false, 1000 / 60);
        this.player.rev = this.gauge.level;
      }
      return;
    }
    if (this.rules.countdown) {
      this.giveStarts(now);
    }
    this.stepTalents(this.racers);
    for (const racer of this.racers) {
      // (driven elsewhere: its state is the network's)
      if (this.remotes.has(racer)) {
        continue;
      }
      if (this.carries.has(racer)) {
        this.updateCarry(racer, now);
        continue;
      }
      if (racer.fallStart >= 0) {
        this.updateFall(racer, now);
        continue;
      }
      // (on a guided bounce's arc: moved by it, hub-features.ts; `landed` after)
      if (this.host.flying?.(racer)) {
        continue;
      }
      const next = this.nextIndex(racer);
      this.drive(racer, now);
      this.host.settle?.(racer);
      this.host.updateHeight(racer, now);
      // (out of the wall's sheet at its top: on the plateau, drawn where it was)
      this.host.seam?.(racer);
      if (this.checkWater(racer, now)) {
        continue;
      }
      this.checkCourse(racer, now, next);
    }
    bumpKarts(
      this.racers,
      (racer) => this.carries.has(racer),
      (racer, dx, dy) => this.push(racer, dx, dy),
      (a, b) => this.items?.contact(a, b, now),
      (a, b) => this.apart(a, b),
      (a, b, impulse) => {
        this.host.bumped?.(a, b, impulse);
        if (this.honker.bumped(this.player, a, b, impulse, now)) {
          this.host.honk?.();
        }
      },
      ISLAND_KART_SIZE
    );
    this.items?.update(now);
    // (les karts conduits ici ; un kart d'ailleurs a sa jauge chez lui)
    this.waves?.tick(
      this.racers.filter(
        (racer) => !this.remotes.has(racer) && !this.carries.has(racer)
      ),
      now
    );
    this.updateSlipstream(now);
    this.countLaps(now);
    if (this.ticks % STANDINGS_TICKS === 0) {
      this.updateRanking();
    }
  }

  /**
   * The pace the pilots' talents give each kart (race/talents.ts: Luna Star's stars,
   * Dark Bald's shade), the same on every side online: read from the drivers alone
   */
  protected stepTalents(racers: readonly Racer[]) {
    stepTalents(racers, this.starlit, this.offLevel);
  }

  private readonly starlit = (racer: Racer) =>
    this.host.starlit?.(racer) ?? false;
  private readonly offLevel = (a: Racer, b: Racer) => this.apart(a, b);

  /** Back on the road after a fall: Tooney's spring (race/talents.ts) */
  private splash(racer: Racer) {
    const spring = splashBoost(racer);
    if (spring) {
      this.host.setBonus?.(racer, spring.boost, spring.time);
    }
  }

  /** A kart falls (a trapdoor, the water): put back on the road after a while */
  startFall(racer: Racer, now: number) {
    // (a kart driven elsewhere falls on its own side)
    if (
      racer.fallStart >= 0 ||
      this.carries.has(racer) ||
      this.remotes.has(racer)
    ) {
      return;
    }
    racer.fallStart = now;
    racer.falls++;
    racer.trick = false;
    racer.respawned = false;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    this.host.cancelDrift(racer);
  }

  /**
   * At GO, once: the player's start from its gauge, the AIs driven here drawn by
   * the class (a drift's boost, or stalled); the karts driven elsewhere start on
   * their own side
   */
  private giveStarts(now: number) {
    const result = this.gauge.resolve(now);
    this.player.rev = 0;
    if (result === null) {
      return;
    }
    const setBonus = (racer: Racer, amount: number, duration: number) =>
      this.host.setBonus?.(racer, amount, duration);
    applyStart(this.player, result, now, setBonus);
    if (result === "stall") {
      this.host.stalled?.();
    }
    for (const racer of this.racers) {
      if (racer.ai && !this.remotes.has(racer)) {
        applyStart(
          racer,
          aiStart(this.rules.difficulty, this.startRandom()),
          now,
          setBonus
        );
      }
    }
  }

  /** The HUD now (the same object while nothing it shows has changed) */
  hud(now: number): HubRaceHud {
    let countdown: number | null = null;
    const waiting = this.waiting;
    const intro = now < this.introUntil;
    if (waiting || intro) {
      countdown = null;
    } else if (now < this.startTime) {
      countdown = Math.ceil((this.startTime - now) / 1000);
    } else if (now < this.startTime + GO_DURATION) {
      countdown = 0;
    }
    const time = Math.floor(Math.max(0, now - this.startTime) / 1000);
    const lap = Math.max(1, Math.min(this.player.turn + 1, this.laps));
    const notice = now < this.noticeUntil ? this.notice : null;
    const finished = this.result !== null;
    const names = this.ranking.map((racer) => racer.name).join("|");
    const player = this.player;
    const rolling = player.powerRollUntil > now;
    // (its race over: no veil left behind the results)
    const poisoned = !finished && player.poisonUntil > now;
    const start = this.rules.countdown
      ? this.gauge.hud(now, !waiting && !intro && now < this.startTime)
      : null;
    const level =
      start?.level == null ? null : Math.round(start.level * 100) / 100;
    const waves = this.waves?.hud(player, now);
    const key = [
      waves?.power,
      waves?.side,
      waves?.last,
      level,
      start?.result,
      lap,
      this.position,
      countdown,
      time,
      this.lapTimes.length,
      notice,
      finished,
      player.power,
      player.powerUses,
      rolling,
      poisoned,
      waiting,
      this.coins,
      names,
    ].join(";");
    if (!this.hudCache || key !== this.hudKey) {
      this.hudKey = key;
      this.hudCache = {
        id: this.course.id,
        name: this.course.name,
        lap,
        laps: this.laps,
        position: this.position,
        count: this.racers.length,
        standings: this.ranking.map((racer) => ({
          name: racer.name,
          isPlayer: racer === player,
        })),
        countdown,
        time,
        lapTimes: [...this.lapTimes],
        notice,
        finished,
        items: this.items !== null,
        power: player.power,
        powerUses: player.powerUses,
        powerRolling: rolling,
        poisoned,
        waiting,
        start: start ? { level, result: start.result } : null,
        ...(waves && !finished ? { waves } : {}),
        ...(this.coins === null ? {} : { coins: this.coins }),
      };
    }
    return this.hudCache;
  }

  /** Two karts on two levels of the track: they don't touch */
  protected apart(a: Racer, b: Racer): boolean {
    return levelsApart(a, b);
  }

  // ---- Driving ----

  /**
   * An AI's keys: its line, careful before the circuit's traps (as the races': one
   * wedged waiting there carried back, the races' isWedged)
   */
  protected aiActions(racer: Racer, now = this.startTime): Actions {
    const actions = getAiActions(
      racer,
      this.lineOf(racer, now),
      topSpeed(racer)
    );
    return this.host.aiActions?.(racer, actions) ?? actions;
  }

  /** Its keys given to the kart (an arena's game may hold some back) */
  protected apply(racer: Racer, actions: Actions) {
    this.host.applyActions(racer, actions);
  }

  /** A kart's step: its keys (hit: spinning, no control), its object */
  protected drive(racer: Racer, now: number) {
    const spinning = racer.spinUntil > now;
    // (the comet, the elek ball: the kart rides the middle of the road as on a
    // rail, its stats aside; a battle has no line, the kart keeps its wheels)
    const railed =
      !!this.items &&
      !this.rules.battle &&
      !this.result &&
      railStep(racer, this.lineOf(racer, now), now, (dx, dy) =>
        this.push(racer, dx, dy)
      );
    if (racer.ai) {
      if (railed) {
        this.items?.updateAi(racer, now);
        return;
      }
      this.apply(
        racer,
        spinning
          ? SPIN_ACTIONS
          : poisonAi(racer, this.aiActions(racer, now), now)
      );
      this.items?.updateAi(racer, now);
      return;
    }
    // (its race over: the kart drives on by itself along the AIs' line, calmer,
    // under the results' cinema camera; or all along, the debug's autopilot)
    if (this.result || this.selfDriven) {
      this.apply(
        racer,
        spinning ? SPIN_ACTIONS : this.autopilotActions(racer, now)
      );
      return;
    }
    const input = this.host.playerActions();
    if (!railed) {
      this.apply(racer, spinning ? SPIN_ACTIONS : input);
    }
    this.powerKey.press(
      this.items,
      racer,
      input,
      now,
      this.host.playerAim?.() ?? null
    );
  }

  /**
   * The line a kart follows (an AI's, the rail's, the autopilot's): the racing line,
   * or the course's dry line when the rising lava would cover its low lane before
   * the kart is through it (chosen until the kart is on the stretch, then kept)
   */
  protected lineOf(racer: Racer, now: number): RacingLine {
    const main = this.course.racingLine;
    if (this.course.ways) {
      return this.wayOf(racer)?.line ?? main;
    }
    const dry = this.course.dryLine;
    if (!dry || !this.host.dryFor) {
      return main;
    }
    const count = main.points.length;
    const index = racer.ai ? racer.ai.lineIndex : this.nearestIndex(racer);
    const on = index >= dry.from && index <= dry.to;
    if (!on && (dry.from - index + count) % count > DRY_LOOK) {
      this.dryLane.delete(racer);
      return main;
    }
    let choice = this.dryLane.get(racer);
    if (choice === undefined || !on) {
      if (this.lineStep === 0) {
        this.lineStep = meanStep(main);
      }
      const left = ((dry.to - index + count) % count) * this.lineStep;
      const ticks = left / Math.max(Math.abs(racer.speed), DRY_SPEED);
      const time = ((ticks * 1000) / 60) * DRY_MARGIN + DRY_SPARE;
      choice = this.host.dryFor(now - this.startTime) < time;
      this.dryLane.set(racer, choice);
    }
    return choice ? dry.line : main;
  }

  /**
   * The other way of a fork a kart is on, or an AI takes (null: the racing line's):
   * chosen once as it comes near, every other AI's in turn; a kart pushed onto the
   * other one goes on along it
   */
  private wayOf(racer: Racer): OtherWay | null {
    const { ways, racingLine: main } = this.course;
    const count = main.points.length;
    const index = racer.ai ? racer.ai.lineIndex : this.nearestIndex(racer);
    const way = ways.find(
      ({ from, to }) =>
        (index >= from && index <= to) ||
        (from - index + count) % count <= DRY_LOOK
    );
    if (!way) {
      this.forkWay.delete(racer);
      return null;
    }
    let choice = this.forkWay.get(racer);
    if (choice?.way !== way) {
      choice = { way, taken: this.forkChoices++ % 2 === 1 };
      this.forkWay.set(racer, choice);
    }
    if (index >= way.from && index <= way.to) {
      const mine = choice.taken ? way.line : main;
      const { x, y } = mine.points[index];
      // (the player's: where it is; an AI's: its own, unless it is well off it)
      const lost = (x - racer.x) ** 2 + (y - racer.y) ** 2 > WAY_LOST ** 2;
      if (!racer.ai || lost) {
        const other = choice.taken ? main : way.line;
        if (farFrom(other, way, racer) < farFrom(mine, way, racer)) {
          choice.taken = !choice.taken;
        }
      }
    } else if (!racer.ai) {
      return null;
    }
    return choice.taken ? way : null;
  }

  /**
   * The player's kart once its race is over: driven as an AI on the racing line, at
   * AUTOPILOT_PACE of its top speed (its own AI state, set on it only for the call:
   * elsewhere `racer.ai` still tells the AIs from the humans)
   */
  private autopilotActions(racer: Racer, now: number): Actions {
    this.autopilot ??= {
      lineIndex: this.nearestIndex(racer),
      offset: 0,
      skill: 1,
      stuckTicks: 0,
      recoverTicks: 0,
    };
    racer.ai = this.autopilot;
    try {
      return this.autopilotWay(racer, now);
    } finally {
      racer.ai = null;
    }
  }

  /** Where the autopilot drives: along the racing line (a battle: HubBattle's own) */
  protected autopilotWay(racer: Racer, now: number): Actions {
    return getAiActions(
      racer,
      this.lineOf(racer, now),
      topSpeed(racer) * AUTOPILOT_PACE
    );
  }

  /**
   * The debug's finish (hubDebug.finish): the player over the line now, `place - 1`
   * AIs just before it, its laps' times made up if it had none
   */
  debugFinish(now: number, place: number) {
    const time = now - this.startTime;
    const others = this.racers.filter((racer) => racer !== this.player);
    others.slice(0, Math.max(0, place - 1)).forEach((racer, i, ahead) => {
      racer.finishTime = time - (ahead.length - i) * 1500;
    });
    this.player.finishTime = time;
    if (this.lapTimes.length < this.laps) {
      this.lapTimes = Array.from(
        { length: this.laps },
        (_, i) => time / this.laps + (i - 1) * 700
      );
    }
    this.finish();
  }

  /**
   * After the player's finish: the other karts' times as they cross the line, in
   * its results (true: one more time known, `result` is a new object)
   */
  refreshResult(): boolean {
    const result = this.result;
    if (!result) {
      return false;
    }
    let changed = false;
    const standings = result.standings.map((standing, i) => {
      const time = this.resultRacers[i]?.finishTime ?? null;
      if (standing.time === null && time !== null) {
        changed = true;
        return { ...standing, time };
      }
      return standing;
    });
    if (changed) {
      this.result = { ...result, standings };
    }
    return changed;
  }

  // ---- The objects, the slipstream ----

  /** A kart's place in the race (1: the first; its pilot's tag) */
  placeOf(racer: Racer): number {
    return this.ranking.indexOf(racer) + 1;
  }

  /** A kart's place for the draw of its object: 0 the first .. 1 the last */
  rankOf(racer: Racer): number {
    return rankShare(this.ranking, racer);
  }

  /** Two karts swap their places (the magic hat): each finds its line again */
  swap(a: Racer, b: Racer) {
    if (this.carries.has(a) || this.carries.has(b)) {
      return;
    }
    // (a kart driven elsewhere: its checkpoints as the network says, the other
    // takes them)
    for (const racer of [a, b]) {
      const remote = this.remotes.get(racer);
      if (remote) {
        this.setCrossed(racer, Math.max(-1, Math.floor(remote.progress)));
      }
    }
    swapKarts(a, b);
    for (const racer of [a, b]) {
      this.replaced(racer);
    }
  }

  /** A kart put elsewhere at once (a swap): it finds its line, its ground again */
  protected replaced(racer: Racer) {
    this.offroad.set(racer, 0);
    this.stalls.delete(racer);
    this.wedged.delete(racer);
    if (racer.ai) {
      racer.ai.lineIndex = this.nearestIndex(racer);
    } else {
      this.rule.placed(racer, this.nearestIndex(racer));
    }
    // (on the ground of its new place: on two levels, the one it now heads along;
    // on a sheet under driven ground, the sheet's)
    this.host.resetHeight(
      racer,
      lineLevel(this.course, this.nearestIndex(racer))
    );
  }

  private updateSlipstream(now: number) {
    if (!this.host.setBonus) {
      return;
    }
    updateSlipstream(
      this.racers,
      topSpeed,
      (racer, amount, duration) =>
        this.host.setBonus?.(racer, amount, duration),
      (racer) => {
        if (racer === this.player && !this.result) {
          this.draftBoostAt = now;
        }
      },
      (a, b) => this.apart(a, b)
    );
    // (the player's race over: no wind on the results)
    this.draft = this.result ? 0 : slipstreamGauge(this.player);
  }

  /** A kart moved by a bump or an object (never into a wall) */
  push(racer: Racer, dx: number, dy: number) {
    // (never through the dome; a kart driven elsewhere: pushed on its own side, the
    // bump soft, each player's own)
    if (!this.remotes.has(racer) && !this.outside(racer.x + dx, racer.y + dy)) {
      this.host.push(racer, dx, dy);
    }
  }

  protected static savePrevious(racer: Racer) {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevRotation = racer.rotation;
  }

  // ---- The water ----

  /** In the water (not flying over it): falls in; else the dry ground remembered */
  protected checkWater(racer: Racer, now: number): boolean {
    // (sinking into the water, slower the faster it goes; up out of it in the air)
    const drowned = this.host.sink?.(racer) ?? false;
    if (racer.jumpStart >= 0 || racer.airborne) {
      return false;
    }
    // (drowned: the magnet takes it out of the water, back onto the road)
    if (drowned) {
      this.startCarry(racer, now, "water");
      this.host.splashed?.(racer, now);
      return true;
    }
    // (under the rising lava: back at the last checkpoint, never on the covered lane)
    if (this.host.flooded?.(racer.x, racer.y, now - this.startTime)) {
      this.startFall(racer, now);
      this.flooded.add(racer);
      this.host.splashed?.(racer, now);
      return true;
    }
    if (this.host.isWater(racer.x, racer.y)) {
      this.startFall(racer, now);
      this.host.splashed?.(racer, now);
      return true;
    }
    if (this.host.ground(racer.x, racer.y) > WALL) {
      racer.lastDryX = racer.x;
      racer.lastDryY = racer.y;
    }
    return false;
  }

  protected updateFall(racer: Racer, now: number) {
    const t = now - racer.fallStart;
    if (!racer.respawned && t >= FALL_SINK_TIME + FALL_RESPAWN_PAUSE) {
      this.respawn(
        racer,
        this.flooded.delete(racer)
          ? this.validatedRespawn(racer)
          : this.backPoint(racer)
      );
    }
    if (t >= RACE_RESPAWN_DELAY) {
      racer.fallStart = -1;
      racer.respawned = false;
      this.splash(racer);
    }
  }

  // ---- Off the road, a checkpoint missed, out of the dome: the magnet ----

  /** The index of the kart's next checkpoint (-1: none) */
  private nextIndex(racer: Racer): number {
    return racer.checkpoint
      ? this.course.checkpoints.indexOf(racer.checkpoint)
      : -1;
  }

  /**
   * The line's point nearest the kart, on its way from the last checkpoint it
   * validated to its next one (where the line crosses itself, one stretch over the
   * other: its own stretch's); without its checkpoints, on the whole line
   */
  protected nearestIndex(racer: Racer): number {
    const points = this.course.racingLine.points;
    const count = points.length;
    const indexes = this.course.racingLine.checkpointIndexes;
    const next = this.nextIndex(racer);
    let start = 0;
    let length = count;
    if (indexes?.length && next >= 0) {
      const n = indexes.length;
      start = indexes[(next + n - 1) % n];
      length = (indexes[next] - start + count) % count || count;
    }
    let best = start;
    let bestDist = Infinity;
    for (let i = 0; i <= length; i++) {
      const index = (start + i) % count;
      const point = points[index];
      const dist = (point.x - racer.x) ** 2 + (point.y - racer.y) ** 2;
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    }
    // (on a fork's other way: its own points, their indexes the line's)
    for (const { from, to, line } of this.course.ways ?? []) {
      for (let index = from; index <= to; index++) {
        const point = line.points[index];
        const dist = (point.x - racer.x) ** 2 + (point.y - racer.y) ** 2;
        if (dist < bestDist && (index - start + count) % count <= length) {
          best = index;
          bestDist = dist;
        }
      }
    }
    return best;
  }

  /**
   * After a kart's move (`before`: its next checkpoint's index before it): out of the
   * dome, a checkpoint missed, too long off the road, an AI lost: carried back
   */
  private checkCourse(racer: Racer, now: number, before: number) {
    if (racer.airborne) {
      return;
    }
    if (this.outside(racer.x, racer.y)) {
      this.startCarry(racer, now, "dome");
      return;
    }
    if (racer.finishTime !== null && !racer.ai) {
      return;
    }
    if (this.rule.missed(racer, before)) {
      this.startCarry(racer, now, "missed");
      return;
    }
    const off = !this.host.isRoad(racer.x, racer.y);
    if (off && this.dropped(racer)) {
      this.startCarry(racer, now, "fall");
      return;
    }
    const ticks = off ? (this.offroad.get(racer) ?? 0) + 1 : 0;
    this.offroad.set(racer, ticks);
    if (ticks >= OFFROAD_TICKS) {
      this.startCarry(racer, now, "offroad");
    } else if (racer.ai && (this.isWedged(racer) || this.isStalled(racer))) {
      this.startCarry(racer, now, "offroad");
    }
  }

  /**
   * On a course whose falls cost: a kart on the ground FALL_GAP px and more under the
   * line's ground at its nearest point (off the road: the caller's), fallen off the
   * track
   */
  private dropped(racer: Racer): boolean {
    if (
      !this.course.fallsToCheckpoint ||
      racer.jumpStart >= 0 ||
      Number.isNaN(racer.h)
    ) {
      return false;
    }
    const level = lineLevel(this.course, this.nearestIndex(racer));
    return level !== undefined && level - racer.h > FALL_GAP;
  }

  /** An AI no further along the line than STALL_TICKS ago */
  private isStalled(racer: Racer): boolean {
    let stall = this.stalls.get(racer);
    if (!stall) {
      stall = { best: -Infinity, ticks: 0 };
      this.stalls.set(racer, stall);
    }
    return stalled(
      stall,
      lineProgress(
        this.course.racingLine,
        racer.ai.lineIndex,
        racer.nbCheckpoint,
        this.nextIndex(racer)
      )
    );
  }

  /** An AI still about the place it was STUCK_TICKS ago */
  protected isWedged(racer: Racer): boolean {
    const spot = this.wedged.get(racer);
    if (
      !spot ||
      Math.hypot(racer.x - spot.x, racer.y - spot.y) >
        STUCK_RADIUS * (this.course.racingLine.grown?.unit ?? 1)
    ) {
      this.wedged.set(racer, { x: racer.x, y: racer.y, ticks: 0 });
      return false;
    }
    spot.ticks++;
    return spot.ticks >= STUCK_TICKS;
  }

  /** The line's point nearest to where the kart left the road, before its next checkpoint */
  private nearestRespawn(racer: Racer): RespawnPoint {
    const next = this.nextIndex(racer);
    return respawnPoint(
      this.course.racingLine,
      { x: racer.lastDryX, y: racer.lastDryY },
      next >= 0 ? next : null
    );
  }

  /** The line's point just past the last checkpoint the kart validated */
  validatedRespawn(racer: Racer): RespawnPoint {
    return this.rule.respawn(racer) ?? this.nearestRespawn(racer);
  }

  /**
   * Where a kart fallen or carried back off the road is put: the line's nearest
   * point before its next checkpoint. On a course whose falls cost (Gorge rouage),
   * a kart FALLEN, on a ground more than FALL_DROP px off the line's there (the
   * gorge's floor under the lacets, the water under the shortcut's planks), is put
   * back at the last checkpoint it validated; so is one that would be put on a
   * sheet under driven ground (the wall: the magnet carries on the map)
   */
  private backPoint(racer: Racer): RespawnPoint {
    const nearest = this.nearestRespawn(racer);
    if (!this.course.fallsToCheckpoint) {
      return nearest;
    }
    const level = lineLevel(this.course, nearest.index);
    const fallen =
      level !== undefined &&
      !Number.isNaN(racer.h) &&
      Math.abs(racer.h - level) > FALL_DROP;
    return fallen || sheetLevel(this.course, nearest.index) !== undefined
      ? this.validatedRespawn(racer)
      : nearest;
  }

  protected startCarry(racer: Racer, now: number, why: HubRaceNotice) {
    this.offroad.set(racer, 0);
    this.wedged.delete(racer);
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    const target =
      why === "missed" ? this.validatedRespawn(racer) : this.backPoint(racer);
    const heightAt = (x: number, y: number) => this.host.heightAt(x, y);
    // (from the kart's own ground to the line's: a deck's roadway, not the ground
    // under it; the island's where the course does not tell)
    const level = lineLevel(this.course, target.index);
    // (taken from where it is drawn: off the face of the gorge's wall, not from
    // its sheet under the plateau, where it would be carried through the rock)
    const seen = this.host.drawn?.(racer) ?? null;
    const from = seen ?? {
      x: racer.x,
      y: racer.y,
      z:
        level === undefined || Number.isNaN(racer.h)
          ? heightAt(racer.x, racer.y)
          : racer.h,
    };
    const fromZ = from.z;
    const toZ = level ?? heightAt(target.x, target.y);
    // (the highest ground on the way: the kart is carried over it)
    let top = level === undefined ? -Infinity : Math.max(fromZ, toZ);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      top = Math.max(
        top,
        heightAt(
          from.x + (target.x - from.x) * t,
          from.y + (target.y - from.y) * t
        )
      );
    }
    this.carries.set(racer, {
      from,
      to: { x: target.x, y: target.y, z: toZ },
      top,
      start: now,
      rotationFrom: racer.rotation,
      rotationTo: target.rotation,
      target,
      fallen: why === "water" || why === "fall",
    });
    racer.speed = 0;
    racer.accelerationLevel = 0;
    racer.trick = false;
    // (out of the water as it is lifted)
    racer.sunk = 0;
    this.host.cancelDrift(racer);
    if (!racer.ai) {
      this.notice = why;
      this.noticeUntil = now + NOTICE_TIME;
    }
    this.host.carried?.(racer, now, why);
  }

  protected updateCarry(racer: Racer, now: number) {
    const carry = this.carries.get(racer);
    const t = now - carry.start;
    if (t >= CARRY_RELEASE) {
      this.carries.delete(racer);
      this.respawn(racer, carry.target);
      if (carry.fallen) {
        this.splash(racer);
      }
      return;
    }
    const pose = carryPose(carry, t);
    racer.prevH = Number.isNaN(racer.h) ? pose.z : racer.h;
    racer.x = pose.x;
    racer.y = pose.y;
    racer.h = pose.z;
    racer.airborne = true;
    racer.vz = 0;
    racer.speed = 0;
    // Turned the way of the race on the way
    const turn =
      ((((carry.rotationTo - carry.rotationFrom) % 360) + 540) % 360) - 180;
    racer.rotation = (carry.rotationFrom + turn * pose.progress + 360) % 360;
    racer.heading = racer.rotation;
  }

  /** Back on the racing line at `point`, facing the way of the race */
  private respawn(racer: Racer, point: RespawnPoint) {
    racer.respawned = true;
    this.stalls.delete(racer);
    this.wedged.delete(racer);
    this.offroad.set(racer, 0);
    racer.x = point.x;
    racer.y = point.y;
    racer.lastDryX = point.x;
    racer.lastDryY = point.y;
    racer.rotation = point.rotation;
    racer.heading = racer.rotation;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    racer.knockX = 0;
    racer.knockY = 0;
    racer.sunk = 0;
    if (racer.ai) {
      racer.ai.lineIndex = point.index;
      racer.ai.stuckTicks = 0;
      racer.ai.recoverTicks = 0;
    } else {
      this.rule.placed(racer, point.index);
    }
    this.host.resetHeight(racer, lineLevel(this.course, point.index));
    HubRace.savePrevious(racer);
  }

  // ---- The laps, the standings, the end ----

  private countLaps(now: number) {
    const player = this.player;
    if (player.turn > this.lastTurn) {
      this.lastTurn = player.turn;
      this.lapTimes = [...this.lapTimes, now - this.lapStart];
      this.lapStart = now;
    }
    for (const racer of this.racers) {
      const remote = this.remotes.get(racer);
      if (remote) {
        racer.finishTime = remote.finish;
      } else if (racer.finishTime === null && racer.turn >= this.laps) {
        racer.finishTime = now - this.startTime;
      }
    }
    if (player.finishTime !== null && !this.result) {
      this.finish();
    }
  }

  /**
   * Finished karts first (by time), then by distance done: checkpoints crossed and how
   * close the next one is
   */
  private updateRanking() {
    const progress = new Map(
      this.racers.map((racer) => [racer, this.progressOf(racer)])
    );
    this.ranking = [...this.racers].sort((a, b) => {
      if (a.finishTime !== null || b.finishTime !== null) {
        return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
      }
      return progress.get(b) - progress.get(a);
    });
    const player = progress.get(this.player);
    for (const racer of this.racers) {
      if (racer.ai) {
        const gap = progress.get(racer) - player;
        racer.ai.pace = 1;
        if (gap > PACE_GAP) {
          racer.ai.pace = PACE_AHEAD;
        } else if (gap < -PACE_GAP) {
          racer.ai.pace = PACE_BEHIND;
        }
      }
    }
    // (200cc: the AIs behind the player pulled on, ai/top-class.ts)
    if (!this.rules.battle) {
      stretchAis(this.racers, this.player, (racer) => progress.get(racer));
    }
    this.position = this.ranking.indexOf(this.player) + 1;
  }

  /**
   * How far a kart is: the checkpoints it crossed and its way to the next one (a
   * kart driven elsewhere: as the network says)
   */
  progressOf(racer: Racer): number {
    const remote = this.remotes.get(racer);
    if (remote) {
      return remote.progress;
    }
    const checkpoints = this.course.checkpoints;
    const count = checkpoints.length;
    const next = racer.checkpoint;
    if (!next) {
      return racer.nbCheckpoint;
    }
    const previous =
      checkpoints[(((racer.nbCheckpoint - 1) % count) + count) % count];
    const middle = (c: Checkpoint) => ({
      x: (c.a.x + c.b.x) / 2,
      y: (c.a.y + c.b.y) / 2,
    });
    const to = middle(next);
    const from = middle(previous);
    const segment = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const left = Math.hypot(to.x - racer.x, to.y - racer.y);
    // (never a whole one more: its floor is the checkpoints crossed)
    return (
      racer.nbCheckpoint + Math.min(0.999, Math.max(0, 1 - left / segment))
    );
  }

  /**
   * The player's race is over: the effects it was under end with it (the poison's
   * veil, the slipstream's wind and burst: nothing left over the view behind the
   * results), its object is let go
   */
  private finish() {
    clearItems(this.player);
    this.draft = 0;
    this.draftBoostAt = 0;
    this.updateRanking();
    this.resultRacers = [...this.ranking];
    const standings: Standing[] = this.ranking.map((racer, i) => ({
      position: i + 1,
      name: racer.name,
      driverId: racer.driver.id,
      isPlayer: racer === this.player,
      time: racer.finishTime,
    }));
    this.result = {
      mode: this.rules.mode,
      position: this.position,
      raceTime: this.player.finishTime,
      lapTimes: [...this.lapTimes],
      standings,
      points: this.player.points,
      itemNb: this.player.totalItems.length,
    };
  }
}

/** A line's mean step between two points (px; its seams' moves left out) */
function meanStep(line: RacingLine): number {
  const points = line.points;
  let sum = 0;
  let n = 0;
  for (let i = 1; i < points.length; i++) {
    const step = Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y
    );
    if (step < 30) {
      sum += step;
      n++;
    }
  }
  return n > 0 ? sum / n : 6;
}
