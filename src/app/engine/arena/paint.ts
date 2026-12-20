import { Object3D } from "three";
import { Point } from "../models/point";
import { PowerId } from "../models/power";
import { Racer } from "../models/racer";
import { ArenaFacts } from "../models/raceResult";
import type { PowerThingKind } from "../world/powers";
import { PaintHud } from "./arena-hud";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  KartRings,
  MinimapPaint,
  TEAM_COLORS,
} from "./arena-mode";
import { PaintGrid } from "./paint-grid";
import { PaintLayer } from "./paint-layer";
import { ArenaTeams, TEAM_NAMES } from "./teams";

/*
 * The Peinture (the player asked, after Splatoon's turf war): two teams, 4 against 4
 * (teams.ts: the player blue), each kart painting the floor of its team's colour
 * behind it, each object used splashing it too (a rock's blast: a big splat, a missile:
 * a trail then a splat where it bursts, a kart hit: a splat of its striker's colour on
 * it...). On its team's colour a kart is faster, on the rivals' slower. At the time
 * limit (2 min by default), the team that painted the most of the floor wins.
 *
 * The floor is a low grid (paint-grid.ts: counted as painted), drawn by one texture
 * on a sheet over the floor (paint-layer.ts).
 *
 * Online, the host paints for everybody (its karts, the guests' where it sees them,
 * the objects); its grid's cells go to the guests (hub/race/hub-online-arena.ts:
 * the cells changed, a band now and then), who paint nothing themselves: their own
 * kart's speed only, read on the floor as the host painted it.
 */

/** The kart's trail: its radius (map px), behind its middle by (map px) */
export const KART_TRAIL = 6;
const TRAIL_BACK = 5;
/** Boosted (a carrot, a burger, the rainbow, the comet, the elek ball): wider */
const BOOST_TRAIL = 1.6;
/** Painting from this speed (px a tick) */
const PAINT_SPEED = 0.35;
/** The floor read this far ahead of the kart's middle (its fresh trail not under it) */
const PROBE = 6;
/** On its team's colour, on the rivals' (top speed factors), eased by this a tick */
export const OWN_SPEED = 1.15;
/** ...on a slippery floor (the rink's ice), its team's colour: only this much faster */
const OWN_SPEED_ICE = 1.06;
export const RIVAL_SPEED = 0.78;
const SPEED_EASE = 0.12;

/** An object used at once: the splash round its kart (map px) */
const USE_SPLASH: Partial<Record<PowerId, number>> = {
  shockwave: 44,
  shield: 16,
  carrot: 13,
  burger: 13,
  rainbow: 16,
  comet: 16,
  elekBall: 16,
  lightning: 12,
  snatch: 12,
};
/** An object on the ground or flying: its trail (map px), its splash when it goes */
const THING_TRAIL: Record<PowerThingKind, number> = {
  oil: 0,
  puddle: 0,
  shuriken: 4,
  star: 4.5,
  rock: 0,
  potion: 0,
  hat: 4,
  missile: 5,
  ufo: 5,
};
const THING_SPLASH: Record<PowerThingKind, number> = {
  oil: 0,
  puddle: 0,
  shuriken: 12,
  star: 13,
  // (the bomb of the objects: a big splat where it blows)
  rock: 34,
  potion: 15,
  hat: 10,
  missile: 26,
  ufo: 18,
};
/** Laid on the ground: a splash where it lies, at once */
const THING_LAID: Record<PowerThingKind, number> = {
  oil: 17,
  puddle: 19,
  shuriken: 0,
  star: 0,
  rock: 0,
  potion: 0,
  hat: 0,
  missile: 0,
  ufo: 0,
};
/** A kart hit by an object: a splash of its striker's colour on it */
const HIT_SPLASH = 14;

/** The AIs: a goal sought this far, so many places weighed, kept at most this long */
const GOAL_NEAR = 50;
const GOAL_FAR = 190;
const GOAL_TRIES = 18;
const GOAL_TIME = 3200;
const GOAL_REACHED = 16;
/** ...the cells looked at round a place (half a square, cells) */
const GOAL_LOOK = 4;
/** ...off the rivals' paint after this long on it (ms) */
const RIVAL_TIME = 800;
/** ...a box this close when empty-handed (map px), reached this close */
const BOX_RANGE = 150;
const BOX_REACHED = 5;
/** ...its teammates' goals kept this far apart (map px) */
const MATES_APART = 55;
/** ...no closer by this (map px) for so long (ms): another one, all round */
const PROGRESS = 10;
const NO_PROGRESS = 1500;
/** ...against a wall this many steps in a row: backs up so many */
const WALL_TICKS = 30;
const BACK_UP_TICKS = 30;
/** ...within this of a place (map px) for so long (ms): cornered */
const ANCHOR_RADIUS = 22;
const ANCHOR_TIME = 2500;
/** ...cornered so many times in a row: carried back */
const CORNERED_MOST = 3;
/** ...given up twice in a row: the battle's own way this long (ms) */
const HAND_OFF = 2500;
/** ...a way out of a corner: a place this far at least (map px) */
const ESCAPE_NEAR = 45;
/** ...its goal this far from the floor's edges at least (map px) */
const EDGE_ROOM = 16;
const EDGE_ROOM_ICE = 26;
const D = Math.SQRT1_2;
const ROOM_WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [D, D],
  [D, -D],
  [-D, D],
  [-D, -D],
];

/** A splash every so many ticks along a flying object's way */
interface Tracked {
  key: object | null;
  kind: PowerThingKind;
  x: number;
  y: number;
  team: number;
  slot: number;
  stamp: number;
}

interface AiState {
  goal: Point | null;
  until: number;
  /** On the rivals' paint since (-1: not) */
  rivalSince: number;
  /** Going for a box */
  box: boolean;
  /** Its closest to the goal, when */
  best: number;
  bestAt: number;
  /** Goals given up in a row; the battle's own way until (ms) */
  blocked: number;
  handOff: number;
  /** Steps in a row against a wall */
  wall: number;
  /** Where it was, since when (hardly moved from there: cornered) */
  anchorX: number;
  anchorY: number;
  anchorAt: number;
  /** Seen cornered so many times in a row */
  cornered: number;
}

export class PaintMode implements ArenaMode {
  private readonly teams: ArenaTeams;
  readonly grid: PaintGrid;
  private readonly layer: PaintLayer;
  private readonly rings: KartRings;
  private readonly slots = new Map<Racer, number>();
  private readonly ai = new Map<Racer, AiState>();
  /** Each kart's object at the last step (used: its splash) */
  private readonly lastPower = new Map<Racer, PowerId | null>();
  private readonly lastUses = new Map<Racer, number>();
  /** The objects followed (a pool: none made a step) */
  private readonly tracked: Tracked[] = [];
  private stamp = 0;
  private readonly ownSpeed: number;
  private readonly slippery: boolean;
  /** The AIs' goals this far from the floor's edges (map px; more on the ice) */
  private readonly room: number;
  private now = 0;
  private readonly visit = (
    kind: PowerThingKind,
    x: number,
    y: number,
    owner: Racer | null,
    key: object
  ) => this.track(kind, x, y, owner, key);

  constructor(private readonly host: ArenaHost) {
    // (online: the grid's order, the same teams and slots on every side)
    const order = host.order ?? host.racers;
    this.teams = new ArenaTeams(host.racers, order);
    const slippery = (host.grip ?? 1) < 1;
    this.slippery = slippery;
    this.ownSpeed = slippery ? OWN_SPEED_ICE : OWN_SPEED;
    this.room = slippery ? EDGE_ROOM_ICE : EDGE_ROOM;
    this.rings = new KartRings(
      host.scene,
      host.heightAt,
      host.surface,
      host.player
    );
    this.teams.paint(this.rings);
    for (const [i, racer] of order.entries()) {
      this.slots.set(racer, i);
    }
    for (const racer of host.racers) {
      racer.paint = 1;
      if (racer.ai) {
        this.aiState(racer);
      }
    }
    const { x, y, radius } = host.arena;
    // (the dome's box, the floor in it: the karts' open ground within the arena)
    const reach = radius * 1.32;
    this.grid = new PaintGrid(
      [x - reach, y - reach, x + reach, y + reach],
      (px, py) => host.open(px, py),
      host.racers.length,
      undefined,
      // (the floor the karts reach from their starts and the boxes' places)
      [...host.spots, ...host.racers]
    );
    this.layer = new PaintLayer(host.scene, this.grid, host.heightAt);
  }

  private teamOf(racer: Racer): number {
    return this.teams.teamOf(racer);
  }

  /** An AI's goals (made the first time: a guest's kart an AI drives, online) */
  private aiState(racer: Racer): AiState {
    let state = this.ai.get(racer);
    if (!state) {
      state = {
        goal: null,
        until: 0,
        rivalSince: -1,
        box: false,
        best: Infinity,
        bestAt: 0,
        blocked: 0,
        handOff: 0,
        wall: 0,
        anchorX: racer.x,
        anchorY: racer.y,
        anchorAt: 0,
        cornered: 0,
      };
      this.ai.set(racer, state);
    }
    return state;
  }

  tick(now: number) {
    this.now = now;
    if (this.host.elapsed(now) <= 0) {
      return;
    }
    if (this.host.follower) {
      // (a guest: the host paints; its own kart's speed read on the floor)
      const player = this.host.player;
      if (player.outAt < 0) {
        this.drive(player, now, false);
      }
      return;
    }
    for (const racer of this.host.active()) {
      this.drive(racer, now);
      this.used(racer);
    }
    this.followThings();
  }

  /** A kart's trail behind it (`paint`), the floor ahead of it: its speed */
  private drive(racer: Racer, now: number, paint = true) {
    const team = this.teamOf(racer);
    const sin = Math.sin(racer.angle);
    const cos = Math.cos(racer.angle);
    const grounded =
      !racer.airborne && racer.fallStart < 0 && racer.outAt < 0;
    if (paint && grounded && Math.abs(racer.speed) > PAINT_SPEED) {
      const boosted =
        racer.turboUntil > now ||
        racer.rainbowUntil > now ||
        racer.cometUntil > now ||
        racer.elekUntil > now;
      this.grid.splat(
        racer.x - sin * TRAIL_BACK,
        racer.y - cos * TRAIL_BACK,
        KART_TRAIL * (boosted ? BOOST_TRAIL : 1),
        team,
        this.slots.get(racer) ?? 0
      );
    }
    const under = this.grid.teamAt(racer.x + sin * PROBE, racer.y + cos * PROBE);
    let target = 1;
    if (grounded && under >= 0) {
      target = under === team ? this.ownSpeed : RIVAL_SPEED;
    }
    const was = racer.paint ?? 1;
    racer.paint = was + (target - was) * SPEED_EASE;
    // (an AI's: online, a guest's kart driven by it a while, or given back)
    const state = racer.ai ? this.aiState(racer) : undefined;
    if (state && racer.ai) {
      // (pressed on a wall, bouncing on it: never slow enough for the AI's own
      // backing up; it backs up, another goal)
      state.wall = racer.againstWall ? state.wall + 1 : 0;
      if (state.wall > WALL_TICKS && racer.ai.recoverTicks === 0) {
        state.wall = 0;
        state.goal = null;
        racer.ai.recoverTicks = BACK_UP_TICKS;
      }
      // (hardly moved for a while, whatever the reason: backs up, the battle's own
      // way a moment, then another goal)
      if (
        Math.hypot(racer.x - state.anchorX, racer.y - state.anchorY) >
          ANCHOR_RADIUS ||
        racer.spinUntil > now
      ) {
        state.anchorX = racer.x;
        state.anchorY = racer.y;
        state.anchorAt = now;
        state.cornered = 0;
      } else if (now - state.anchorAt > ANCHOR_TIME) {
        state.anchorAt = now;
        state.goal = null;
        state.handOff = now + HAND_OFF;
        racer.ai.recoverTicks = BACK_UP_TICKS;
        state.cornered++;
        if (state.cornered >= CORNERED_MOST) {
          // (still there: carried back onto the arena's ring, as a wedged kart)
          state.cornered = 0;
          this.host.rescue?.(racer, now);
        }
      }
      if (under >= 0 && under !== team) {
        if (state.rivalSince < 0) {
          state.rivalSince = now;
        }
      } else {
        state.rivalSince = -1;
      }
    }
  }

  /** An object used since the last step: its splash round the kart */
  private used(racer: Racer) {
    const before = this.lastPower.get(racer) ?? null;
    const uses = this.lastUses.get(racer) ?? 0;
    if (
      before &&
      (racer.power !== before || racer.powerUses < uses) &&
      racer.spinUntil < this.now
    ) {
      const radius = USE_SPLASH[before] ?? 0;
      if (radius > 0) {
        this.splash(racer.x, racer.y, radius, racer);
      }
    }
    this.lastPower.set(racer, racer.power);
    this.lastUses.set(racer, racer.powerUses);
  }

  private splash(x: number, y: number, radius: number, by: Racer) {
    this.grid.splat(x, y, radius, this.teamOf(by), this.slots.get(by) ?? 0);
  }

  /** The objects on the ground and flying: their trails, their splashes as they go */
  private followThings() {
    const host = this.host;
    if (!host.things) {
      return;
    }
    this.stamp++;
    host.things(this.visit);
    for (const entry of this.tracked) {
      if (entry.key && entry.stamp !== this.stamp) {
        // (gone: burst, landed, broken, faded)
        const radius = THING_SPLASH[entry.kind];
        if (radius > 0) {
          this.grid.splat(entry.x, entry.y, radius, entry.team, entry.slot);
        }
        entry.key = null;
      }
    }
  }

  private track(
    kind: PowerThingKind,
    x: number,
    y: number,
    owner: Racer | null,
    key: object
  ) {
    let entry: Tracked | null = null;
    let free: Tracked | null = null;
    for (const tracked of this.tracked) {
      if (tracked.key === key) {
        entry = tracked;
        break;
      }
      if (!tracked.key && !free) {
        free = tracked;
      }
    }
    if (!entry) {
      if (!owner) {
        return;
      }
      entry = free ?? {
        key: null,
        kind,
        x,
        y,
        team: 0,
        slot: 0,
        stamp: 0,
      };
      if (!free) {
        this.tracked.push(entry);
      }
      entry.key = key;
      entry.kind = kind;
      entry.team = this.teamOf(owner);
      entry.slot = this.slots.get(owner) ?? 0;
      const laid = THING_LAID[kind];
      if (laid > 0) {
        this.grid.splat(x, y, laid, entry.team, entry.slot);
      }
    }
    entry.kind = kind;
    entry.x = x;
    entry.y = y;
    entry.stamp = this.stamp;
    const trail = THING_TRAIL[kind];
    if (trail > 0) {
      this.grid.splat(x, y, trail, entry.team, entry.slot);
    }
  }

  /** Hit by an object: a splash of its striker's colour on it */
  hit(racer: Racer, by: Racer | null) {
    if (by && by !== racer && !this.host.follower) {
      this.splash(racer.x, racer.y, HIT_SPLASH, by);
    }
  }

  render(now: number) {
    this.layer.render(now);
    this.rings.render(now);
  }

  // ---- The AIs ----

  /**
   * Empty-handed, a box close by first; else a place near it, ahead, with the most
   * floor not its team's round it (the rivals' a little more), away from its mates'
   * goals; a new one when reached, after a while, or when it has been on the rivals'
   * paint too long (off it, the shortest way: a new goal)
   */
  aiTarget(racer: Racer, now: number): Point | null {
    const state = racer.ai ? this.aiState(racer) : undefined;
    if (!state) {
      return null;
    }
    if (now < state.handOff) {
      // (cornered: the battle's own way a moment, its detours, its backing up)
      return null;
    }
    const goal = state.goal;
    const dist = goal
      ? Math.hypot(goal.x - racer.x, goal.y - racer.y)
      : Infinity;
    if (dist < state.best - PROGRESS) {
      state.best = dist;
      state.bestAt = now;
    }
    // (a box: driven over, not round)
    const reached = dist < (state.box ? BOX_REACHED : GOAL_REACHED);
    const blocked = !!goal && now - state.bestAt > NO_PROGRESS;
    const stuckOnRival =
      state.rivalSince >= 0 &&
      now - state.rivalSince > RIVAL_TIME &&
      !state.box;
    if (!goal || reached || now >= state.until || stuckOnRival || blocked) {
      state.rivalSince = stuckOnRival ? now : state.rivalSince;
      state.blocked = blocked ? state.blocked + 1 : 0;
      if (state.blocked >= 2) {
        state.blocked = 0;
        state.handOff = now + HAND_OFF;
        state.goal = null;
        return null;
      }
      // (not a box again after one: it was taken, or it can't be)
      const box = blocked || state.box ? null : this.boxFor(racer, now);
      // (not getting closer: off to a place of the arena first, a box's or a start)
      const next = box ?? (blocked ? this.escape(racer) : this.paintGoal(racer));
      state.goal = next;
      state.box = !!box;
      state.until = now + GOAL_TIME;
      state.best = Math.hypot(next.x - racer.x, next.y - racer.y);
      state.bestAt = now;
    }
    return state.goal;
  }

  /** Empty-handed: the nearest box within reach, null: none */
  private boxFor(racer: Racer, now: number): Point | null {
    // (on the ice: no detour for a box, taken on the way only; the rink's fences
    // round its boxes catch the sliding karts)
    if (
      this.slippery ||
      racer.power !== null ||
      racer.powerRollUntil > now ||
      !this.host.boxes
    ) {
      return null;
    }
    let best: Point | null = null;
    let bestDist = BOX_RANGE;
    for (const box of this.host.boxes(now)) {
      const dist = Math.hypot(box.x - racer.x, box.y - racer.y);
      if (dist < bestDist && this.roomy(box.x, box.y)) {
        best = box;
        bestDist = dist;
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  /**
   * Floor all round, away from its edges and its thin walls (no slide into the
   * water, off the roof, against a fence)
   */
  private roomy(x: number, y: number): boolean {
    const grid = this.grid;
    if (!grid.floorAt(x, y)) {
      return false;
    }
    // (8 ways, at the room's whole and half reach: a thin fence across seen too)
    for (const share of [0.5, 1]) {
      const r = this.room * share;
      for (const [dx, dy] of ROOM_WAYS) {
        if (!grid.floorAt(x + dx * r, y + dy * r)) {
          return false;
        }
      }
    }
    return true;
  }

  /** Out of a corner: the nearest place of the arena (a box's, a start) not too close */
  private escape(racer: Racer): Point {
    let best: Point | null = null;
    let bestDist = Infinity;
    for (const spot of this.host.spots) {
      const dist = Math.hypot(spot.x - racer.x, spot.y - racer.y);
      if (
        dist > ESCAPE_NEAR &&
        dist < bestDist &&
        this.roomy(spot.x, spot.y)
      ) {
        best = spot;
        bestDist = dist;
      }
    }
    return best ? { x: best.x, y: best.y } : { ...this.host.arena };
  }

  private paintGoal(racer: Racer): Point {
    const team = this.teamOf(racer);
    const grid = this.grid;
    let best: Point | null = null;
    let bestScore = -Infinity;
    for (let k = 0; k < GOAL_TRIES; k++) {
      // (most of them ahead, some all round)
      const spread = k < GOAL_TRIES * 0.7 ? 1.9 : Math.PI;
      const a = racer.angle + (Math.random() * 2 - 1) * spread;
      const d = GOAL_NEAR + Math.random() * (GOAL_FAR - GOAL_NEAR);
      const x = racer.x + Math.sin(a) * d;
      const y = racer.y + Math.cos(a) * d;
      if (!this.roomy(x, y)) {
        continue;
      }
      let score = grid.notOurs(x, y, team, GOAL_LOOK) + Math.random() * 2;
      for (const [mate, state] of this.ai) {
        if (
          mate !== racer &&
          state.goal &&
          this.teamOf(mate) === team &&
          Math.hypot(state.goal.x - x, state.goal.y - y) < MATES_APART
        ) {
          score -= 8;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    if (best) {
      return best;
    }
    const spots = this.host.spots;
    const spot = spots[Math.floor(Math.random() * spots.length)];
    return spot ? { x: spot.x, y: spot.y } : { ...this.host.arena };
  }

  // ---- What it shows ----

  minimapColor(racer: Racer): string {
    return TEAM_COLORS[this.teamOf(racer)];
  }

  teamColor(racer: Racer): string {
    return TEAM_COLORS[this.teamOf(racer)];
  }

  minimapPaint(): MinimapPaint {
    const { grid } = this;
    return {
      owner: grid.owner,
      size: grid.size,
      x0: grid.x0,
      y0: grid.y0,
      cell: grid.cell,
      version: grid.version,
    };
  }

  /** A kart's share (%) of its team's paint now */
  private shareOf(racer: Racer): number {
    const team = this.grid.teamCells[this.teamOf(racer)];
    const held = this.grid.held[this.slots.get(racer) ?? 0];
    return team > 0 ? Math.round((held / team) * 100) : 0;
  }

  /** The paint a kart laid in all (m²) */
  private laidOf(racer: Racer): number {
    return Math.round(
      this.grid.laid[this.slots.get(racer) ?? 0] * this.grid.cellArea
    );
  }

  hud(): PaintHud {
    const player = this.host.player;
    const team = this.teamOf(player);
    const under = player.outAt < 0 ? this.groundUnder(player) : -1;
    const held = this.grid.held[this.slots.get(player) ?? 0];
    const shares = this.grid.shares();
    return {
      game: "paint",
      shares: team === 0 ? shares : [shares[1], shares[0]],
      ground: under < 0 ? null : under === team ? "own" : "rival",
      mine: this.grid.paintable
        ? Math.round((held / this.grid.paintable) * 100)
        : 0,
    };
  }

  private groundUnder(racer: Racer): number {
    return this.grid.teamAt(
      racer.x + Math.sin(racer.angle) * PROBE,
      racer.y + Math.cos(racer.angle) * PROBE
    );
  }

  status(): string {
    const [blues, reds] = this.grid.shares();
    return `Bleus ${blues} % – ${reds} % Rouges`;
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: `${this.shareOf(racer)} %`,
      color: TEAM_COLORS[this.teamOf(racer)],
    }));
  }

  /** The time decides (the host's limit) */
  over(): boolean {
    return false;
  }

  /** The team with the most paint first, each by its share of it */
  private ranking(): Racer[] {
    const [blues, reds] = this.grid.teamCells;
    const winner = blues >= reds ? 0 : 1;
    return [...this.host.racers].sort(
      (a, b) =>
        Number(this.teamOf(b) === winner) - Number(this.teamOf(a) === winner) ||
        this.grid.held[this.slots.get(b) ?? 0] -
          this.grid.held[this.slots.get(a) ?? 0]
    );
  }

  outcome(): ArenaOutcome {
    const mine = this.teamOf(this.host.player);
    const [blues, reds] = this.grid.teamCells;
    const shares = this.grid.shares();
    let title = "Égalité";
    if (blues !== reds) {
      const winner = blues > reds ? 0 : 1;
      title =
        winner === mine
          ? `Victoire des ${TEAM_NAMES[winner]} !`
          : `Les ${TEAM_NAMES[winner]} gagnent`;
    }
    const scores = new Map(
      this.host.racers.map((racer) => [
        racer,
        `${TEAM_NAMES[this.teamOf(racer)]} · ${this.shareOf(racer)} %`,
      ])
    );
    const facts = new Map<Racer, ArenaFacts>(
      this.host.racers.map((racer) => [
        racer,
        {
          team: this.teamOf(racer),
          share: this.shareOf(racer),
          painted: this.laidOf(racer),
        },
      ])
    );
    return {
      title,
      ranking: this.ranking(),
      scores,
      facts,
      stat: this.laidOf(this.host.player),
      teams: shares,
    };
  }

  /** The floor painted (0..1: the bench) */
  coverage(): number {
    return this.grid.coverage();
  }

  shift(_pausedAt: number, waited: number) {
    for (const state of this.ai.values()) {
      state.until += waited;
      state.bestAt += waited;
      state.handOff += waited;
      state.anchorAt += waited;
      if (state.rivalSince >= 0) {
        state.rivalSince += waited;
      }
    }
  }

  /** The sheet and the rings are in the scene (compiled with the race's) */
  samples(): Object3D[] {
    return [];
  }

  dispose() {
    for (const racer of this.host.racers) {
      racer.paint = undefined;
    }
    this.layer.dispose();
    this.rings.dispose();
  }
}
