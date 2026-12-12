import { Actions, findLineIndex, getAiActions } from "../../ai/ai-driver";
import {
  RespawnPoint,
  Stall,
  lineProgress,
  missedCheckpoint,
  respawnPoint,
  stalled,
} from "../../ai/respawn";
import { Checkpoint } from "../../models/checkpoint";
import { RaceResult, Standing } from "../../models/raceResult";
import {
  FALL_SINK_TIME,
  MoveAction,
  Racer,
  shiftRacerClocks,
} from "../../models/racer";
import { Rules } from "../../models/rules";
import { bumpKarts } from "../../race/kart-bumps";
import {
  PowerKey,
  RaceItems,
  clearItems,
  poisonAi,
  rankShare,
  swapKarts,
  topSpeed,
} from "../../race/kart-items";
import { slipstreamGauge, updateSlipstream } from "../../race/slipstream";
import { PowerId } from "../../models/power";
import { CARRY_RELEASE, CarryPath, carryPose } from "../../world/magnets";
import { HubRaceCourse, crosses, insidePolygon } from "./hub-race-data";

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
 * back to the last checkpoint it validated, by the magnet, as a kart off the road.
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
/**
 * The player well past its next checkpoint on the line only counts as having missed it
 * within this distance of the line (px): further, it is off the road (carried back by
 * that rule), its nearest point of the line means nothing
 */
export const MISSED_NEAR = 70;
/** Carried back to the last checkpoint validated: this many points of the line past it */
const VALIDATED_PAST = 2;
/** Why a kart was carried back (the player's: shown on the HUD) this long (ms) */
export const NOTICE_TIME = 2600;
/**
 * Two karts this far apart in height (px) are on two levels of the track, one over
 * the other (Valhalla's two tunnels crossing in its peak): they don't bump, none is
 * in the other's slipstream; the objects keep to their level too (world/powers.ts,
 * its `levels`)
 */
export const LEVELS_APART = 40;
const levelsApart = (a: Racer, b: Racer) => Math.abs(a.h - b.h) > LEVELS_APART;

/** Hit (a trap): spinning, no control; the race over: the kart let go */
const SPIN_ACTIONS: Actions = {
  [MoveAction.no_move]: true,
  [MoveAction.no_turn]: true,
};

export type HubRaceNotice = "missed" | "offroad" | "dome";

/** What the race needs from the hub: the karts' physics on the island */
export interface HubRaceHost {
  /** The kart's keys applied (RacerService: move, rotate, jump, drift) */
  applyActions(racer: Racer, actions: Actions): void;
  /** The kart's height for this tick (the ground, a jump, a fall) */
  updateHeight(racer: Racer, now: number): void;
  /** The kart put on the ground where it is */
  resetHeight(racer: Racer): void;
  cancelDrift(racer: Racer): void;
  /** The kart moved by a bump (never into a wall; the checkpoints it goes through count) */
  push(racer: Racer, dx: number, dy: number): void;
  /** The player's keys now */
  playerActions(): Actions;
  heightAt(x: number, y: number): number;
  /** The ground's speed factor (<= 0.05: a wall) */
  ground(x: number, y: number): number;
  isWater(x: number, y: number): boolean;
  /** On one of the island's roads (the circuit's track) */
  isRoad(x: number, y: number): boolean;
  /** After a kart's move: the island's own rules (an anti-gravity wall's top) */
  settle?(racer: Racer): void;
  /** A kart's boost (the slipstream's) */
  setBonus?(racer: Racer, amount: number, duration: number): void;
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
  power: PowerId | null;
  powerUses: number;
  powerRolling: boolean;
  poisoned: boolean;
}

interface Carry extends CarryPath {
  start: number;
  rotationFrom: number;
  rotationTo: number;
  /** Where the kart is put down (the line's point) */
  target: RespawnPoint;
}

/**
 * The index of a line (`gates`) the step from (fromX, fromY) to (toX, toY) drives
 * through that is neither the kart's next checkpoint (`next`) nor the one before it
 * (the last one validated, crossed again backing up), -1 when none: the kart cut the
 * track across or drives the wrong way
 */
export function wrongGate(
  gates: readonly Checkpoint[],
  next: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): number {
  const count = gates.length;
  if (count < 3 || next < 0 || (fromX === toX && fromY === toY)) {
    return -1;
  }
  const previous = (next + count - 1) % count;
  for (let i = 0; i < count; i++) {
    if (
      i !== next &&
      i !== previous &&
      crosses(fromX, fromY, toX, toY, gates[i].a, gates[i].b)
    ) {
      return i;
    }
  }
  return -1;
}

export class HubRace {
  readonly player: Racer;
  /** The player's race over: its result */
  result: RaceResult | null = null;
  startTime: number;
  private readonly gates: Checkpoint[];
  private readonly laps: number;
  private ticks = 0;
  private ranking: Racer[];
  private lapTimes: number[] = [];
  private lapStart: number;
  private lastTurn = 0;
  private position: number;
  private readonly carries = new Map<Racer, Carry>();
  private readonly offroad = new Map<Racer, number>();
  private readonly stalls = new Map<Racer, Stall>();
  private readonly wedged = new Map<
    Racer,
    { x: number; y: number; ticks: number }
  >();
  /** Each kart's point of the racing line (the AIs keep theirs in `ai.lineIndex`) */
  private playerLine = 0;
  private notice: HubRaceNotice | null = null;
  private noticeUntil = -1;
  private hudCache: HubRaceHud | null = null;
  private hudKey = "";
  /** The item boxes and their objects (null: a race without) */
  items: RaceItems | null = null;
  private readonly powerKey = new PowerKey();
  /** The player's slipstream gauge (0..1), the time of its last boost (0: none) */
  draft = 0;
  draftBoostAt = 0;

  constructor(
    readonly course: HubRaceCourse,
    readonly rules: Rules,
    /** Every kart, the player first */
    readonly racers: Racer[],
    private readonly host: HubRaceHost,
    now: number
  ) {
    this.player = racers[0];
    this.gates = course.racingLine.sealedCheckpoints ?? course.checkpoints;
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
    this.playerLine = this.nearestIndex(this.player);
  }

  /** Before the start: the karts wait on the grid */
  started(now: number): boolean {
    return now >= this.startTime;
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

  /** The pause over: every clock moved on by the time waited */
  shift(pausedAt: number, waited: number) {
    this.startTime += waited;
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
      return;
    }
    for (const racer of this.racers) {
      if (this.carries.has(racer)) {
        this.updateCarry(racer, now);
        continue;
      }
      if (racer.fallStart >= 0) {
        this.updateFall(racer, now);
        continue;
      }
      const next = this.nextIndex(racer);
      this.drive(racer, now);
      this.host.settle?.(racer);
      this.host.updateHeight(racer, now);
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
      levelsApart
    );
    this.items?.update(now);
    this.updateSlipstream(now);
    this.countLaps(now);
    if (this.ticks % STANDINGS_TICKS === 0) {
      this.updateRanking();
    }
  }

  /** A kart falls (a trapdoor, the water): put back on the road after a while */
  startFall(racer: Racer, now: number) {
    if (racer.fallStart >= 0 || this.carries.has(racer)) {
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

  /** The HUD now (the same object while nothing it shows has changed) */
  hud(now: number): HubRaceHud {
    let countdown: number | null = null;
    if (now < this.startTime) {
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
    const key = [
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
          isPlayer: !racer.ai,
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
      };
    }
    return this.hudCache;
  }

  // ---- Driving ----

  /** A kart's step: its keys (hit: spinning, no control), its object */
  private drive(racer: Racer, now: number) {
    const spinning = racer.spinUntil > now;
    if (racer.ai) {
      this.host.applyActions(
        racer,
        spinning
          ? SPIN_ACTIONS
          : poisonAi(
              racer,
              getAiActions(racer, this.course.racingLine, topSpeed(racer)),
              now
            )
      );
      this.items?.updateAi(racer, now);
      return;
    }
    // (its race over: the kart let go, it slows down)
    if (this.result) {
      this.host.applyActions(racer, SPIN_ACTIONS);
      return;
    }
    const input = this.host.playerActions();
    this.host.applyActions(racer, spinning ? SPIN_ACTIONS : input);
    this.powerKey.press(this.items, racer, input, now);
  }

  // ---- The objects, the slipstream ----

  /** A kart's place for the draw of its object: 0 the first .. 1 the last */
  rankOf(racer: Racer): number {
    return rankShare(this.ranking, racer);
  }

  /** Two karts swap their places (the magic hat): each finds its line again */
  swap(a: Racer, b: Racer) {
    if (this.carries.has(a) || this.carries.has(b)) {
      return;
    }
    swapKarts(a, b);
    for (const racer of [a, b]) {
      this.offroad.set(racer, 0);
      this.stalls.delete(racer);
      this.wedged.delete(racer);
      if (racer.ai) {
        racer.ai.lineIndex = this.nearestIndex(racer);
      } else {
        this.playerLine = this.nearestIndex(racer);
      }
      // (on the ground of its new place: on two levels, the one it now heads along)
      this.host.resetHeight(racer);
    }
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
        if (!racer.ai && !this.result) {
          this.draftBoostAt = now;
        }
      },
      levelsApart
    );
    // (the player's race over: no wind on the results)
    this.draft = this.result ? 0 : slipstreamGauge(this.player);
  }

  /** A kart moved by a bump or an object (never into a wall) */
  push(racer: Racer, dx: number, dy: number) {
    // (never through the dome)
    if (!this.outside(racer.x + dx, racer.y + dy)) {
      this.host.push(racer, dx, dy);
    }
  }

  private static savePrevious(racer: Racer) {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevRotation = racer.rotation;
  }

  // ---- The water ----

  /** In the water (not flying over it): falls in; else the dry ground remembered */
  private checkWater(racer: Racer, now: number): boolean {
    if (racer.jumpStart >= 0 || racer.airborne) {
      return false;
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

  private updateFall(racer: Racer, now: number) {
    const t = now - racer.fallStart;
    if (!racer.respawned && t >= FALL_SINK_TIME + FALL_RESPAWN_PAUSE) {
      this.respawn(racer, this.nearestRespawn(racer));
    }
    if (t >= RACE_RESPAWN_DELAY) {
      racer.fallStart = -1;
      racer.respawned = false;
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
  private nearestIndex(racer: Racer): number {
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
    if (this.missed(racer, before)) {
      this.startCarry(racer, now, "missed");
      return;
    }
    const off = !this.host.isRoad(racer.x, racer.y);
    const ticks = off ? (this.offroad.get(racer) ?? 0) + 1 : 0;
    this.offroad.set(racer, ticks);
    if (ticks >= OFFROAD_TICKS) {
      this.startCarry(racer, now, "offroad");
    } else if (racer.ai && (this.isWedged(racer) || this.isStalled(racer))) {
      this.startCarry(racer, now, "offroad");
    }
  }

  /**
   * Has the kart missed its next checkpoint: it has just driven through another line
   * (not the last one it validated), or it is well past it on the racing line
   */
  private missed(racer: Racer, before: number): boolean {
    const line = this.course.racingLine;
    const next = this.nextIndex(racer);
    if (next < 0) {
      return false;
    }
    // (a checkpoint validated by this move: its lines are the new ones)
    if (
      next === before &&
      wrongGate(this.gates, next, racer.prevX, racer.prevY, racer.x, racer.y) >=
        0
    ) {
      return true;
    }
    if (racer.ai) {
      return missedCheckpoint(line, racer.ai.lineIndex, next);
    }
    this.playerLine = findLineIndex(racer, line, this.playerLine);
    const point = line.points[this.playerLine];
    return (
      Math.hypot(point.x - racer.x, point.y - racer.y) <= MISSED_NEAR &&
      missedCheckpoint(line, this.playerLine, next)
    );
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
  private isWedged(racer: Racer): boolean {
    const spot = this.wedged.get(racer);
    if (
      !spot ||
      Math.hypot(racer.x - spot.x, racer.y - spot.y) > STUCK_RADIUS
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
    const line = this.course.racingLine;
    const indexes = line.checkpointIndexes;
    const next = this.nextIndex(racer);
    if (next < 0 || !indexes?.length) {
      return this.nearestRespawn(racer);
    }
    const count = indexes.length;
    const previous = indexes[(next + count - 1) % count];
    const at = line.points[(previous + VALIDATED_PAST) % line.points.length];
    return respawnPoint(line, at, next);
  }

  private startCarry(racer: Racer, now: number, why: HubRaceNotice) {
    this.offroad.set(racer, 0);
    this.wedged.delete(racer);
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    const target =
      why === "missed"
        ? this.validatedRespawn(racer)
        : this.nearestRespawn(racer);
    const heightAt = (x: number, y: number) => this.host.heightAt(x, y);
    // (the highest ground on the way: the kart is carried over it)
    let top = -Infinity;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      top = Math.max(
        top,
        heightAt(
          racer.x + (target.x - racer.x) * t,
          racer.y + (target.y - racer.y) * t
        )
      );
    }
    this.carries.set(racer, {
      from: { x: racer.x, y: racer.y, z: heightAt(racer.x, racer.y) },
      to: { x: target.x, y: target.y, z: heightAt(target.x, target.y) },
      top,
      start: now,
      rotationFrom: racer.rotation,
      rotationTo: target.rotation,
      target,
    });
    racer.speed = 0;
    racer.accelerationLevel = 0;
    racer.trick = false;
    this.host.cancelDrift(racer);
    if (!racer.ai) {
      this.notice = why;
      this.noticeUntil = now + NOTICE_TIME;
    }
    this.host.carried?.(racer, now, why);
  }

  private updateCarry(racer: Racer, now: number) {
    const carry = this.carries.get(racer);
    const t = now - carry.start;
    if (t >= CARRY_RELEASE) {
      this.carries.delete(racer);
      this.respawn(racer, carry.target);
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
    if (racer.ai) {
      racer.ai.lineIndex = point.index;
      racer.ai.stuckTicks = 0;
      racer.ai.recoverTicks = 0;
    } else {
      this.playerLine = point.index;
    }
    this.host.resetHeight(racer);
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
      if (racer.finishTime === null && racer.turn >= this.laps) {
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
      this.racers.map((racer) => [racer, this.progress(racer)])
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
    this.position = this.ranking.indexOf(this.player) + 1;
  }

  private progress(racer: Racer): number {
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
    return racer.nbCheckpoint + Math.min(1, Math.max(0, 1 - left / segment));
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
    const standings: Standing[] = this.ranking.map((racer, i) => ({
      position: i + 1,
      name: racer.name,
      driverId: racer.driver.id,
      isPlayer: !racer.ai,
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
