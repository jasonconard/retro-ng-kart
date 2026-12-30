import { Actions, driveTowards } from "../../ai/ai-driver";
import {
  BattleGoal,
  chooseGoal,
  clearPath,
  goalPoint,
  sameGoal,
} from "../../ai/battle-ai";
import { NavGrid } from "../../ai/racing-line";
import { Point } from "../../models/point";
import { Racer } from "../../models/racer";
import { Rules } from "../../models/rules";
import { battlePlace } from "../../models/power";
import { ISLAND_KART_SIZE, bumpKarts } from "../../race/kart-bumps";
import { topSpeed } from "../../race/kart-items";
import { ArenaMode, ArenaOutcome } from "../../arena/arena-mode";
import { isElimination } from "../../arena/arena-games";
import { ArenaHudState } from "../../arena/arena-hud";
import { ArenaFacts } from "../../models/raceResult";
import { HubArena } from "./hub-arena-data";
import {
  GO_DURATION,
  HubBattleHud,
  HubRace,
  HubRaceHost,
  HubRaceHud,
  LEVELS_APART,
} from "./hub-race";

/**
 * An arena's game played on the island itself (the player asked: the whole game on
 * the island, the arenas' games played where they lie): the common ground of every
 * arena game there. Without a game plugged in (`game` null) it is the Bataille: hearts,
 * below. With one (survival, bomb, épidémie, zone, flag: engine/arena's ArenaMode,
 * plugged in by hub-arena-game.ts) the game decides: an object's hit, two karts
 * touching, where an AI drives, its own end, its HUD, its scores; this class keeps the
 * karts, the dome, the boxes, the AIs' path-finding round the walls, the time limit
 * and the knock-outs. A new game (Peinture...) is one more ArenaMode.
 *
 * The Bataille: the arena laid into
 * the island, its karts on its starts, its item boxes on its places, under a dome as
 * the races of the island (hub-race.ts, whose karts' physics, falls, magnet and dome
 * it keeps). Its rules: each kart has hearts, an object's hit takes one, none left it
 * is knocked out; the player out, one kart left or the time up, it is over
 * (BATTLE_END_DELAY later: the results). Its AIs (ai/battle-ai.ts) go after a box,
 * a kart (the player first), round the walls and the cliffs along the arena's path-finding grid (arenas.json's, made
 * offline: tools/hub/arena_battles.py).
 *
 * A kart taken out of the dome or the water is put back on the arena's ring of respawn
 * points (its "racing line": no checkpoint, no lap). No drawing here: the hearts over
 * the karts, the bursts are the hub's (HubBattleHost).
 *
 * Online (hub-online-arena.ts), the host runs it as alone, the guests' karts where
 * the network puts them (`remotes`), and it is over when every player is out (not
 * the host alone), one kart left or the time up. A guest's side follows (`follower`):
 * its own kart driven, the others where the network puts them, the hearts, the
 * knock-outs, the game and its end the host's (`finishFrom`).
 */

/** The end of a game, as the scores need it (the host's, sent to the guests) */
export interface BattleEnd {
  /** The karts from the best */
  ranking: Racer[];
  /** Each one's score (another game than the Bataille), its facts */
  scores: Map<Racer, string> | null;
  facts: Map<Racer, ArenaFacts>;
  teams?: [number, number];
  /** Over at the time limit (not by its own end) */
  timeUp: boolean;
}

/** An arena game's HUD read at most this often (ms; the bomb's fuse ticking) */
const GAME_HUD_EVERY = 100;
/** A game's goal for an AI this far from the last one: its way found again (px) */
const RETARGET = 30;
/** Dans la boue : ce qui reste de son élan à chaque pas */
const MUD_DRAG = 0.972;
/** A goal in a wall: looked for this far toward the floor's middle, by these steps */
const SNAP_STEP = 6;
const SNAP_STEPS = 60;

/** The AIs choose what to go after every so many ticks; a box closer than this: done */
const GOAL_TICKS = 20;
const GOAL_REACHED = 8;
/** Along a way found: the next point aimed at is at least this far (px) */
const PATH_AHEAD = 14;
/** A goal no closer by this (px) for so long (ms) is left aside a while; a detour */
const PROGRESS = 8;
const GIVE_UP = 3000;
const GIVE_UP_TIME = 5000;
const ROAM_TIME = 1500;
/** The end is shown this long before the results (ms) */
export const BATTLE_END_DELAY = 1500;
/** "Crazy" objects: the boxes come back this soon (ms) */
export const CRAZY_BOX_RESPAWN = 1200;
/** An AI's straight path: not up a slope steeper than this */
const AI_MAX_CLIMB = 0.8;
/** Going up a cliff, from this much between two checks (px) */
const CLIFF_RISE = 1;
/** Ground under this value is a wall */
const WALL = 0.05;
const levelsApart = (a: Racer, b: Racer) => Math.abs(a.h - b.h) > LEVELS_APART;

/** What the battle needs from the hub beyond a race's: its effects */
export interface HubBattleHost extends HubRaceHost {
  /** A heart lost (its badge pops) */
  heartLost?(racer: Racer, now: number): void;
  /** Knocked out: it explodes */
  knockedOut?(racer: Racer, now: number): void;
}

/** An object in hand, or being drawn */
const armed = (racer: Racer, now: number) =>
  racer.power !== null || racer.powerRollUntil > now;

/** The nearest box not given up on, wherever it is */
function nearestBox(
  racer: Racer,
  boxes: Point[],
  skip: (goal: Exclude<BattleGoal, null>) => boolean
): BattleGoal {
  let best: BattleGoal = null;
  let bestDist = Infinity;
  for (const box of boxes) {
    const goal = { kind: "box" as const, x: box.x, y: box.y };
    const dist = Math.hypot(box.x - racer.x, box.y - racer.y);
    if (dist < bestDist && !skip(goal)) {
      best = goal;
      bestDist = dist;
    }
  }
  return best;
}

export class HubBattle extends HubRace {
  /** The karts still in play (the objects', the bumps'): the knocked out leave it */
  readonly active: Racer[];
  /** The item boxes there now (the objects', set by the hub): the AIs go after them */
  boxes: ((now: number) => Point[]) | null = null;
  private readonly nav: NavGrid;
  private readonly origin: Point;
  private readonly goals = new Map<Racer, BattleGoal>();
  private readonly goalSince = new Map<Racer, number>();
  private readonly goalBest = new Map<Racer, number>();
  private readonly goalBestAt = new Map<Racer, number>();
  private readonly givenUp = new Map<
    Racer,
    { goal: BattleGoal; until: number }[]
  >();
  private readonly paths = new Map<Racer, Point[]>();
  /**
   * The arena's game played (survival, bomb, épidémie, zone, flag), null: the
   * Bataille (hearts). Plugged in once, before the start (`play`)
   */
  game: ArenaMode | null = null;
  /** An AI's last goal given by the game, the way there found for it */
  private readonly gameTargets = new Map<Racer, Point>();
  private gameHud: ArenaHudState | null = null;
  private gameHudKey = "";
  private gameHudAt = -Infinity;
  /** When the results come (0: still on) */
  private overAt = 0;
  /**
   * Online, a guest's side: the host decides (the hits, the knock-outs, the game,
   * its end); its karts' state and the game's come from it
   */
  follower = false;
  /**
   * Online: the karts in the grid's order (the same on every side: the teams, the
   * paint's slots); null: `racers`
   */
  order: Racer[] | null = null;
  /** Online: the players' karts (all of them out: over); null: the player alone */
  humans: Set<Racer> | null = null;
  /** The end as decided (the host's: told to the guests) */
  ending: BattleEnd | null = null;
  private now = 0;
  private battleHudCache: HubRaceHud | null = null;
  private battleHudKey = "";

  constructor(
    readonly arena: HubArena,
    rules: Rules,
    racers: Racer[],
    private readonly battleHost: HubBattleHost,
    now: number
  ) {
    super(arena.course, rules, racers, battleHost, now);
    this.active = [...racers];
    this.nav = arena.nav();
    this.origin = arena.navOrigin;
    const hearts = rules.battle?.hearts ?? 3;
    for (const racer of racers) {
      racer.hearts = hearts;
      racer.outAt = -1;
      racer.hitsGiven = 0;
      racer.knockOutsGiven = 0;
    }
  }

  private readonly bumped = (a: Racer, b: Racer, impulse: number) =>
    this.host.bumped?.(a, b, impulse);

  /** The battle is over (its end shown, the results to come or come) */
  get over(): boolean {
    return this.overAt > 0;
  }

  /** The arena's game plugged in (hub-arena-game.ts), before the start */
  play(game: ArenaMode | null) {
    this.game?.dispose();
    this.game = game;
  }

  /** The player lost (its sound): knocked out, else in the lower half of the scores */
  get lost(): boolean {
    const result = this.result;
    if (!result) {
      return false;
    }
    return this.game
      ? result.position > Math.ceil(result.standings.length / 2)
      : !!result.battle?.knockedOut;
  }

  override shift(pausedAt: number, waited: number) {
    super.shift(pausedAt, waited);
    if (this.overAt > 0) {
      this.overAt += waited;
    }
    this.gameHudAt += waited;
    // (the game's own clocks: a bomb's fuse, a meteor's fall, a flag's return)
    this.game?.shift?.(pausedAt, waited);
    for (const at of [this.goalSince, this.goalBestAt]) {
      for (const [racer, time] of at) {
        at.set(racer, time + waited);
      }
    }
  }

  override tick(now: number) {
    this.now = now;
    this.ticks++;
    for (const racer of this.racers) {
      HubRace.savePrevious(racer);
    }
    if (now < this.startTime) {
      return;
    }
    this.stepTalents(this.active);
    for (const racer of this.active) {
      // (online: driven elsewhere, its state the network's)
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
      this.drive(racer, now);
      this.host.settle?.(racer);
      this.host.updateHeight(racer, now);
      if (this.checkWater(racer, now) || racer.airborne) {
        continue;
      }
      if (this.outside(racer.x, racer.y)) {
        this.startCarry(racer, now, "dome");
      } else if (
        racer.ai &&
        !this.game?.holds?.(racer) &&
        this.isWedged(racer)
      ) {
        this.startCarry(racer, now, "offroad");
      }
    }
    // (the player out: its kart let go where it is)
    if (this.player.outAt >= 0) {
      this.player.speed *= 0.9;
    }
    bumpKarts(
      this.active,
      (racer) => this.carries.has(racer),
      (racer, dx, dy) => this.push(racer, dx, dy),
      (a, b) => {
        this.items?.contact(a, b, now);
        // (the bomb passed on, a kart contaminated, a carrier's flag dropped; a
        // guest's side: the host's word)
        if (this.follower) {
          this.game?.felt?.(a, b, now);
        } else {
          this.game?.contact?.(a, b, now);
        }
      },
      levelsApart,
      this.game?.bumps ? this.bumped : undefined,
      ISLAND_KART_SIZE
    );
    this.items?.update(now);
    this.game?.tick(now);
    this.updateBattle(now);
  }

  // ---- Hearts, knock-outs, the end ----

  /** Hit by an object: a heart lost (the last one: knocked out) */
  hit(racer: Racer, by: Racer | null, now: number) {
    if (
      racer.outAt >= 0 ||
      this.overAt > 0 ||
      !this.started(now) ||
      this.follower
    ) {
      return;
    }
    if (by && by !== racer) {
      by.hitsGiven++;
    }
    if (this.game) {
      // (another game: no hearts, the game decides: a carrier drops its flag)
      this.game.hit?.(racer, by, now);
      return;
    }
    racer.hearts = Math.max(0, racer.hearts - 1);
    this.battleHost.heartLost?.(racer, now);
    if (racer.hearts === 0) {
      if (by && by !== racer) {
        by.knockOutsGiven++;
      }
      this.knockOut(racer, now);
    }
  }

  /**
   * Out of the game: it explodes (it leaves the arena after the tick); a game's too
   * (crushed by a meteor, the bomb gone off on it)
   */
  knockOut(racer: Racer, now: number) {
    if (racer.outAt >= 0) {
      return;
    }
    racer.outAt = Math.max(0, now - this.startTime);
    racer.power = null;
    racer.powerUses = 0;
    this.carries.delete(racer);
    this.battleHost.knockedOut?.(racer, now);
  }

  /** A kart out of the game (online: the party over, the others' karts gone) */
  override drop(racer: Racer) {
    super.drop(racer);
    const index = this.active.indexOf(racer);
    if (index >= 0 && racer !== this.player) {
      this.active.splice(index, 1);
    }
    this.humans?.delete(racer);
  }

  /**
   * Online, a guest: a kart as the host has it (its hearts, its knock-out: ms of the
   * game, -1 still in; its hits and knock-outs given), a heart lost or the kart out
   * shown as they come
   */
  followKart(
    racer: Racer,
    hearts: number,
    outAt: number,
    hits: number,
    kos: number,
    now: number
  ) {
    if (hearts < racer.hearts && racer.outAt < 0) {
      this.battleHost.heartLost?.(racer, now);
    }
    racer.hearts = hearts;
    racer.hitsGiven = hits;
    racer.knockOutsGiven = kos;
    if (outAt >= 0) {
      this.knockOut(racer, now);
      racer.outAt = outAt;
    }
  }

  /**
   * An AI its game saw cornered (the Peinture's: hardly moving for long): carried
   * back onto the arena's ring, as a kart wedged
   */
  rescue(racer: Racer, now: number) {
    if (
      racer.ai &&
      racer.outAt < 0 &&
      !this.carries.has(racer) &&
      racer.fallStart < 0
    ) {
      this.startCarry(racer, now, "offroad");
    }
  }

  /** Les roues dans une flaque de boue de l'arène */
  inMud(racer: Racer): boolean {
    for (const [x, y, r] of this.arena.mud) {
      if ((racer.x - x) ** 2 + (racer.y - y) ** 2 < r * r) {
        return true;
      }
    }
    return false;
  }

  /** Destruction : un kart remis à sa place de départ, arrêté (la manche suivante) */
  replace(
    racer: Racer,
    place: { x: number; y: number; h: number; rotation: number }
  ) {
    this.carries.delete(racer);
    this.host.cancelDrift(racer);
    racer.fallStart = -1;
    racer.respawned = false;
    racer.airborne = false;
    racer.vz = 0;
    racer.knockX = racer.knockY = 0;
    racer.speed = racer.accelerationLevel = 0;
    racer.x = racer.lastDryX = place.x;
    racer.y = racer.lastDryY = place.y;
    racer.rotation = racer.heading = place.rotation;
    racer.angle = (place.rotation * Math.PI) / 180;
    if (racer.ai) {
      racer.ai.recoverTicks = racer.ai.stuckTicks = 0;
    }
    this.gameTargets.delete(racer);
    this.paths.delete(racer);
    // (à son niveau : le Toit Néon, pas la ville dessous)
    racer.h = place.h;
    this.replaced(racer);
    racer.h = racer.prevH = place.h;
    HubRace.savePrevious(racer);
  }

  protected override apply(racer: Racer, actions: Actions) {
    super.apply(racer, this.game?.steer?.(racer, actions, this.now) ?? actions);
    if (!racer.airborne && this.inMud(racer)) {
      racer.accelerationLevel *= MUD_DRAG;
    }
  }

  /** The knocked out leave the game; the end (the player out, one left, the time up) */
  private updateBattle(now: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const racer = this.active[i];
      if (racer.outAt >= 0) {
        this.active.splice(i, 1);
        this.goals.delete(racer);
        this.paths.delete(racer);
        this.offroad.delete(racer);
        this.wedged.delete(racer);
        this.gameTargets.delete(racer);
      }
    }
    if (this.overAt > 0) {
      if (now >= this.overAt && !this.result) {
        this.endBattle(now);
      }
      return;
    }
    // (a guest's side: the host's end)
    if (this.follower) {
      return;
    }
    // (the Bataille, the survival: the player out (online: every player) or one kart
    // left, it is over; the other games: their own end)
    const battle = this.rules.battle;
    const humans = this.humans ?? [this.player];
    let playersOut = true;
    for (const human of humans) {
      if (human.outAt < 0) {
        playersOut = false;
        break;
      }
    }
    const eliminated =
      (!battle || isElimination(battle)) &&
      (playersOut || this.active.length <= 1);
    if (eliminated || this.timeUp(now) || !!this.game?.over(now)) {
      this.overAt = now + BATTLE_END_DELAY;
    }
  }

  private timeUp(now: number): boolean {
    const duration = this.rules.battle?.duration ?? 0;
    return duration > 0 && now - this.startTime >= duration;
  }

  /** The karts in play by hearts left, then the ones out (the last out first) */
  battleRanking(): Racer[] {
    const inPlay = this.racers
      .filter((racer) => racer.outAt < 0)
      .sort((a, b) => b.hearts - a.hearts || b.hitsGiven - a.hitsGiven);
    const out = this.racers
      .filter((racer) => racer.outAt >= 0)
      .sort((a, b) => b.outAt - a.outAt);
    return [...inPlay, ...out];
  }

  /** Fewer hearts left: better objects (models/power.ts battlePlace) */
  override rankOf(racer: Racer): number {
    return battlePlace(racer.hearts, this.rules.battle?.hearts ?? 3);
  }

  /** The Bataille's results */
  private endBattle(now: number) {
    const game = this.game;
    if (game) {
      const timeUp = this.timeUp(now - BATTLE_END_DELAY) && !game.over(now);
      const outcome = game.outcome(timeUp);
      this.ending = {
        ranking: outcome.ranking,
        scores: outcome.scores,
        facts: new Map(
          outcome.ranking.map((racer) => [
            racer,
            outcome.facts?.get(racer) ??
              (racer.outAt >= 0 ? { outAt: racer.outAt } : {}),
          ])
        ),
        timeUp,
        ...(outcome.teams ? { teams: outcome.teams } : {}),
      };
      this.endGame(now, outcome);
      return;
    }
    const ranking = this.battleRanking();
    this.ending = {
      ranking,
      scores: null,
      facts: new Map(ranking.map((racer) => [racer, this.battleFacts(racer)])),
      timeUp: this.timeUp(now - BATTLE_END_DELAY),
    };
    this.bataille(now, ranking, this.ending.facts);
  }

  /** What a kart did in the Bataille */
  private battleFacts(racer: Racer): ArenaFacts {
    return racer.outAt >= 0
      ? { outAt: racer.outAt, kos: racer.knockOutsGiven }
      : { kos: racer.knockOutsGiven };
  }

  /**
   * Online, a guest: the host's end (its ranking, its scores), the title and the
   * player's stat this side's (its own point of view)
   */
  finishFrom(end: BattleEnd, now: number) {
    if (this.result) {
      return;
    }
    // (the karts the host ranked, then any it did not know of)
    const ranking = [
      ...end.ranking,
      ...this.racers.filter((racer) => !end.ranking.includes(racer)),
    ];
    this.overAt = now;
    this.ending = end;
    const game = this.game;
    if (!game) {
      this.bataille(now, ranking, end.facts);
      return;
    }
    const own = game.outcome(end.timeUp);
    this.endGame(now, {
      title: own.title,
      ranking,
      scores: end.scores ?? own.scores,
      facts: end.facts,
      stat: own.stat,
      ...(end.teams ? { teams: end.teams } : {}),
    });
  }

  /** The Bataille's results: its ranking, what each kart did */
  private bataille(
    now: number,
    ranking: Racer[],
    facts: ReadonlyMap<Racer, ArenaFacts>
  ) {
    const player = this.player;
    player.power = null;
    player.powerUses = 0;
    this.result = {
      mode: this.rules.mode,
      position: ranking.indexOf(player) + 1,
      raceTime: Math.max(0, now - this.startTime - BATTLE_END_DELAY),
      lapTimes: [],
      standings: ranking.map((racer, i) => ({
        position: i + 1,
        name: racer.name,
        driverId: racer.driver.id,
        isPlayer: racer === player,
        time: null,
        hearts: racer.hearts,
        facts: facts.get(racer) ?? this.battleFacts(racer),
      })),
      points: 0,
      itemNb: 0,
      battle: {
        knockedOut: player.outAt >= 0,
        timeUp: player.outAt < 0 && this.active.length > 1,
        game: "battle",
        duration: this.rules.battle?.duration ?? 0,
        stat: player.hitsGiven,
      },
    };
  }

  /** Another game's results: its ranking, its scores, its title */
  private endGame(now: number, outcome: ArenaOutcome) {
    const { ranking } = outcome;
    const player = this.player;
    player.power = null;
    player.powerUses = 0;
    this.result = {
      mode: this.rules.mode,
      position: ranking.indexOf(player) + 1,
      raceTime: Math.max(0, now - this.startTime - BATTLE_END_DELAY),
      lapTimes: [],
      standings: ranking.map((racer, i) => ({
        position: i + 1,
        name: racer.name,
        driverId: racer.driver.id,
        isPlayer: racer === player,
        time: null,
        hearts: racer.hearts,
        score: outcome.scores.get(racer),
        facts:
          outcome.facts?.get(racer) ??
          (racer.outAt >= 0 ? { outAt: racer.outAt } : {}),
      })),
      points: 0,
      itemNb: 0,
      battle: {
        knockedOut: player.outAt >= 0,
        timeUp: player.outAt < 0 && this.active.length > 1,
        title: outcome.title,
        game: this.rules.battle?.game ?? "battle",
        duration: this.rules.battle?.duration ?? 0,
        stat: outcome.stat,
        teams: outcome.teams,
      },
    };
  }

  /**
   * The game's HUD (« 13 · Arènes »), read at most every GAME_HUD_EVERY ms, the same
   * object while it says the same (the HUD not redrawn for nothing)
   */
  private gameState(now: number): ArenaHudState | null {
    const game = this.game;
    if (!game?.hud) {
      return null;
    }
    if (now - this.gameHudAt < GAME_HUD_EVERY && this.gameHud) {
      return this.gameHud;
    }
    this.gameHudAt = now;
    const state = game.hud(now);
    const key = JSON.stringify(state);
    if (key !== this.gameHudKey) {
      this.gameHudKey = key;
      this.gameHud = state;
    }
    return this.gameHud;
  }

  override hud(now: number): HubRaceHud {
    const player = this.player;
    const duration = this.rules.battle?.duration ?? 0;
    const elapsed = Math.max(0, now - this.startTime);
    const timeLeft = duration
      ? Math.max(0, Math.ceil((duration - elapsed) / 1000))
      : null;
    let countdown: number | null = null;
    // (online: the start awaited, once everybody's karts are there)
    const waiting = this.waiting;
    if (waiting) {
      countdown = null;
    } else if (now < this.startTime) {
      countdown = Math.ceil((this.startTime - now) / 1000);
    } else if (now < this.startTime + GO_DURATION) {
      countdown = 0;
    }
    const notice = now < this.noticeUntil ? this.notice : null;
    const finished = this.result !== null;
    const rolling = player.powerRollUntil > now;
    const poisoned = !finished && player.poisonUntil > now;
    const ranking = this.battleRanking();
    const game = this.gameState(now);
    const key = [
      this.gameHudKey,
      waiting,
      countdown,
      timeLeft,
      Math.floor(elapsed / 1000),
      notice,
      finished,
      player.power,
      player.powerUses,
      rolling,
      poisoned,
      ranking.map((racer) => `${racer.name}:${racer.hearts}:${racer.outAt}`),
    ].join(";");
    if (this.battleHudCache && key === this.battleHudKey) {
      return this.battleHudCache;
    }
    this.battleHudKey = key;
    const battle: HubBattleHud = {
      hearts: player.hearts,
      timeLeft,
      left: this.active.length,
      maxHearts: this.rules.battle?.hearts ?? 3,
      hitsGiven: player.hitsGiven,
      gameId: this.rules.battle?.game ?? "battle",
      ...(game ? { game } : {}),
      standings: ranking.map((racer) => ({
        name: racer.name,
        isPlayer: racer === player,
        hearts: racer.hearts,
        out: racer.outAt >= 0,
        driverId: racer.driver.id,
      })),
    };
    this.battleHudCache = {
      id: this.arena.id,
      name: this.arena.name,
      lap: 1,
      laps: 1,
      position: ranking.indexOf(player) + 1,
      count: this.racers.length,
      standings: ranking.map((racer) => ({
        name: racer.name,
        isPlayer: racer === player,
      })),
      countdown,
      // (no start gauge in a battle)
      start: null,
      time: Math.floor(elapsed / 1000),
      lapTimes: [],
      notice,
      finished,
      items: this.items !== null,
      power: player.power,
      powerUses: player.powerUses,
      powerRolling: rolling,
      poisoned,
      waiting,
      battle,
    };
    return this.battleHudCache;
  }

  // ---- The AIs hunting ----

  /** An AI's keys: after a box or a kart, round the walls along the grid's ways */
  protected override aiActions(racer: Racer): Actions {
    const now = this.now;
    const top = topSpeed(racer);
    // (each AI on its own tick: the paths are spread)
    const turn = this.racers.indexOf(racer) * 3;
    // Another game: where it says (flee the bomb, chase the healthy, the zone, the
    // flag...), round the walls; nothing to say (the zone just taken): the battle's
    const custom = this.game?.aiTarget?.(racer, now) ?? null;
    if (custom) {
      return this.driveTo(racer, custom, top, turn);
    }
    this.gameTargets.delete(racer);
    let goal = this.goals.get(racer) ?? null;
    const since = this.goalSince.get(racer) ?? now;
    if (goal?.kind === "kart" && goal.racer.outAt >= 0) {
      goal = null;
    }
    const reached =
      goal &&
      goal.kind !== "kart" &&
      Math.hypot(goal.x - racer.x, goal.y - racer.y) < GOAL_REACHED;
    if (racer.ai.recoverTicks === 1) {
      // Stuck going there (it backed up): another goal, after a short detour
      this.giveUp(racer, goal, now);
      goal = this.setGoal(racer, this.roamGoal(), now);
    } else if (
      goal &&
      goal.kind !== "roam" &&
      this.noProgress(racer, goal, now)
    ) {
      // Not getting any closer (circling, a kart running away): another one
      this.giveUp(racer, goal, now);
      goal = this.pickGoal(racer, now);
    } else if (
      !goal ||
      reached ||
      (goal.kind === "roam" && now - since > ROAM_TIME) ||
      ((this.ticks + turn) % GOAL_TICKS === 0 && goal.kind !== "roam")
    ) {
      goal = this.pickGoal(racer, now);
    }
    const target = goalPoint(goal);
    // Nothing in the way: straight to it, else along the way found
    if (clearPath(racer, target, (a, b) => this.passable(a, b))) {
      return driveTowards(racer, target, top, true);
    }
    const path = this.paths.get(racer) ?? [];
    while (
      path.length > 1 &&
      Math.hypot(path[0].x - racer.x, path[0].y - racer.y) < PATH_AHEAD
    ) {
      path.shift();
    }
    return driveTowards(racer, path[0] ?? target, top, true);
  }

  /**
   * The player's autopilot (the battle over, the debug's): round the walls as the
   * AIs, not along the respawn ring, which crosses the arena's fences
   */
  protected override autopilotWay(racer: Racer): Actions {
    return this.aiActions(racer);
  }

  /**
   * To a game's goal: straight when nothing is in the way,
   * else along the grid's way, found again when the goal moved or now and then
   */
  private driveTo(
    racer: Racer,
    target: Point,
    top: number,
    turn: number
  ): Actions {
    const goal = this.reachable(target);
    if (clearPath(racer, goal, (a, b) => this.passable(a, b))) {
      this.gameTargets.delete(racer);
      return driveTowards(racer, goal, top, true);
    }
    const last = this.gameTargets.get(racer);
    if (
      !last ||
      Math.hypot(last.x - goal.x, last.y - goal.y) > RETARGET ||
      (this.ticks + turn) % GOAL_TICKS === 0
    ) {
      this.gameTargets.set(racer, goal);
      this.paths.set(racer, this.path(racer, goal));
    }
    const path = this.paths.get(racer) ?? [];
    while (
      path.length > 1 &&
      Math.hypot(path[0].x - racer.x, path[0].y - racer.y) < PATH_AHEAD
    ) {
      path.shift();
    }
    return driveTowards(racer, path[0] ?? goal, top, true);
  }

  /**
   * A game's goal where a kart can drive: in a wall, off the dome (a point to flee
   * to, a random one on the floor's circle), the nearest open ground toward the
   * floor's middle
   */
  private reachable(target: Point): Point {
    const open = (x: number, y: number) =>
      this.host.ground(x, y) > WALL && !this.outside(x, y);
    if (open(target.x, target.y)) {
      return target;
    }
    const { x, y } = this.arena.arena;
    const dx = x - target.x;
    const dy = y - target.y;
    const length = Math.hypot(dx, dy) || 1;
    for (let i = 1; i <= SNAP_STEPS; i++) {
      const d = Math.min(length, i * SNAP_STEP);
      const px = target.x + (dx / length) * d;
      const py = target.y + (dy / length) * d;
      if (open(px, py)) {
        return { x: px, y: py };
      }
      if (d >= length) {
        break;
      }
    }
    return target;
  }

  /** A new goal for the AI (a box, a kart, the player first), and the way there */
  private pickGoal(racer: Racer, now: number): BattleGoal {
    const current = this.goals.get(racer) ?? null;
    const skipped = this.givenUp.get(racer) ?? [];
    const skip = (candidate: Exclude<BattleGoal, null>) =>
      skipped.some(
        (entry) => entry.until > now && sameGoal(entry.goal, candidate)
      );
    const boxes = this.boxes?.(now) ?? [];
    let goal = chooseGoal(racer, this.active, boxes, now, skip);
    if (goal?.kind !== "box" && !armed(racer, now)) {
      // Nothing in hand: a box first, wherever it is in the arena (unarmed karts
      // chasing one another only bumped in a heap, nobody fighting)
      goal = nearestBox(racer, boxes, skip) ?? goal;
    }
    goal ??= this.roamGoal();
    // (the same goal: its progress goes on)
    return sameGoal(goal, current) ? current : this.setGoal(racer, goal, now);
  }

  private setGoal(racer: Racer, goal: BattleGoal, now: number): BattleGoal {
    this.goals.set(racer, goal);
    this.goalSince.set(racer, now);
    const target = goalPoint(goal);
    this.goalBest.set(
      racer,
      Math.hypot(target.x - racer.x, target.y - racer.y)
    );
    this.goalBestAt.set(racer, now);
    this.paths.set(racer, this.path(racer, target));
    return goal;
  }

  /** The way there, round the walls and the cliffs (the grid's frame its own) */
  private path(from: Point, to: Point): Point[] {
    const { x, y } = this.origin;
    return this.nav
      .path({ x: from.x - x, y: from.y - y }, { x: to.x - x, y: to.y - y })
      .map((point) => ({ x: point.x + x, y: point.y + y }));
  }

  /** No closer to the goal for a while */
  private noProgress(racer: Racer, goal: BattleGoal, now: number): boolean {
    const target = goalPoint(goal);
    const dist = Math.hypot(target.x - racer.x, target.y - racer.y);
    if (dist < (this.goalBest.get(racer) ?? Infinity) - PROGRESS) {
      this.goalBest.set(racer, dist);
      this.goalBestAt.set(racer, now);
      return false;
    }
    return now - (this.goalBestAt.get(racer) ?? now) > GIVE_UP;
  }

  /** Left aside a while (unreachable for now, or it keeps running away) */
  private giveUp(racer: Racer, goal: BattleGoal, now: number) {
    if (!goal || goal.kind === "roam") {
      return;
    }
    const kept = (this.givenUp.get(racer) ?? []).filter(
      (entry) => entry.until > now
    );
    kept.push({ goal, until: now + GIVE_UP_TIME });
    this.givenUp.set(racer, kept);
  }

  /** Somewhere to go with nothing better to do: a box's place, a start */
  private roamGoal(): BattleGoal {
    const spots = [...this.arena.itemSpots, ...this.arena.spawns];
    const spot = spots[Math.floor(Math.random() * spots.length)] ?? {
      x: this.arena.arena.x,
      y: this.arena.arena.y,
    };
    return { kind: "roam", x: spot.x, y: spot.y };
  }

  /** A step an AI can drive straight: no wall, not up a cliff */
  private passable(a: Point, b: Point): boolean {
    if (this.host.ground(b.x, b.y) <= WALL || this.outside(b.x, b.y)) {
      return false;
    }
    const rise = this.host.heightAt(b.x, b.y) - this.host.heightAt(a.x, a.y);
    // (up a cliff aslant: no way either, however gentle it looks along the path)
    if (
      rise > CLIFF_RISE &&
      this.nav.blockedAt(b.x - this.origin.x, b.y - this.origin.y)
    ) {
      return false;
    }
    return rise / (Math.hypot(b.x - a.x, b.y - a.y) || 1) < AI_MAX_CLIMB;
  }
}
