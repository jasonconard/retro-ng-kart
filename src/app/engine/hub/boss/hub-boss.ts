import { Point } from "../../models/point";
import { JUMP_DURATION, Racer } from "../../models/racer";
import { Rules } from "../../models/rules";
import { BOSS_MUSIC } from "../../music/library/music-catalog";
import { HubRaceCourse } from "../race/hub-race-data";
import {
  GO_DURATION,
  HubRace,
  HubRaceHost,
  HubRaceHud,
  SPIN_ACTIONS,
} from "../race/hub-race";
import { ISLAND_KART_SIZE, bumpKarts } from "../../race/kart-bumps";
import { PowersFoe } from "../../world/powers";
import { Guardian } from "../prelude/guardian";
import { CanAlley, ItemRaffle, TomatoCannon } from "../prelude/fair-stands";
import {
  BossArena,
  FightId,
  FightInfo,
  HEAVY_DAMAGE,
  HIT_DAMAGE,
} from "./boss-catalog";
import { BossEvents, BossFoe, BossPrey } from "./boss-foe";
import {
  DiveWater,
  diveKeys,
  diveMotion,
  diveStep,
  noDiveKeys,
  stopDive,
} from "../progression/dive";
import { SandSerpent } from "./sand-serpent";
import { Wukong } from "./wukong";
import { Bourbeux } from "./bourbeux";
import { Kraken } from "./kraken";
import { AzureDragon } from "./azure-dragon";
import type { BossRide } from "./boss-foe";
import type { RideInput } from "./cloud-rails";
import { MoveAction } from "../../models/racer";
import { Aigle } from "./aigle";
import { RoiChampignon } from "./roi-champignon";
import { aerieBoxes } from "./aerie";
import { Colosse } from "./colosse";
import { TITAN_DOME, TITAN_ID, titanBoxes } from "./titan-crater";
import { TitanLave } from "./titan-lave";
import { BEACH, CAPITAINE_ID, fromFrame, ghostBoxes } from "./ghost-ship";
import { Capitaine } from "./capitaine";
import { NEON_ID, neonBoxes } from "./neon-stage";
import { DjNeon } from "./dj-neon";
import { Moissonneuse } from "./moissonneuse";
import { CARPE_ID, carpeBoxes, MEADOW } from "./carpe-falls";
import { Carpe } from "./carpe";

/**
 * A boss fight on the island (the Sand Serpent in its desert arena, Wukong in his
 * bamboo glade; each boss's moves its own, behind the common BossFoe: boss-foe.ts): run
 * as a race of the island (hub-race.ts: its dome, its countdown, its magnet carrying
 * the kart back inside, its item boxes through world/powers.ts), the player alone
 * against the boss, no AI. The boss has health points, the player too
 * (boss-catalog.ts playerBossHp: its weight, its accessory, its talent): an object
 * or a rock hitting the kart takes HIT_DAMAGE, a heavy hit HEAVY_DAMAGE; the boss's
 * own taken by the objects (sand-serpent.ts, wukong.ts). The boss at 0: won; the player at 0:
 * lost; BOSS_END_DELAY later the outcome shows (retry, or back to the island).
 *
 * No drawing here (serpent-view.ts, wukong-view.ts, the hub's), no result screen of the races: the
 * outcome is the boss HUD's (pages/hub/boss-hud).
 */

/** The outcome shows this long after the last hit (ms) */
export const BOSS_END_DELAY = 1400;
/** The dome this far beyond the arena's floor (px), its outline's points */
const DOME_MARGIN = 26;
const DOME_POINTS = 48;
/** The ring the kart is carried back onto (px from the middle, share of the floor) */
const RING_SHARE = 0.55;
const RING_POINTS = 64;
/** (the eagle's: inside its rocks) */
const AERIE_RING_SHARE = 0.28;
/** The kart's start: this share of the floor from the middle, facing it */
const START_SHARE = 0.75;
/** A blow's throw back fades this much a tick (its whole: its first step / (1 - this)) */
const KNOCK_FADE = 0.8;
/** The aerie's rocks: a step up as high is a wall, grazed or not (px) */
const ROCK_STEP = 8;
/** On rails: a step higher than this (px) is no move, the kart just brought up there */
const RIDE_STEP = 100;
/** The grip left on a boss's slime (Racer.slick) */
const SLIME_GRIP = 0.12;

export type BossOutcome = "won" | "lost";

/** The boss HUD's (pages/hub/boss-hud) */
export interface HubBossHud {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  /** Its phase (0 first), their count, their notches on its gauge (shares) */
  phase: number;
  phases: number;
  notches: readonly number[];
  /** It can be hurt now (its weakness window: the « Touchable » sight) */
  weak: boolean;
  /** Its help bubble (« Bâton levé : il va frapper en arc ! »), null: none */
  bubble: string | null;
  /** A wave about to reach the kart: « SAUTE ! » */
  jump: boolean;
  playerHp: number;
  playerMaxHp: number;
  outcome: BossOutcome | null;
  /** Beaten, known at once (its reward given then: left before the outcome shows, kept) */
  won?: boolean;
  /** Le temps qu'il reste (s ; la Loterie des objets) */
  left?: number;
  /** On rails (the Azure Dragon's): its gong in hand, how far charged (0..1); else null */
  gong: { ready: boolean; charge: number } | null;
  /** The objects that touched it; the fight's time (ms, stopped at its end) */
  hits: number;
  time: number;
  /** The arena's radar (the HUD's mini-map), each in -1..1 of the dome's radius */
  radar: BossRadar;
  /** Le Kraken : l'encre sur l'écran, la descente, l'air sous la mer (0..1) */
  sea?: { inked: boolean; plunging: boolean; air: number | null } | null;
}

/**
 * The arena's mini-map: the kart (its heading, deg), the boss where it shows
 * (`serpent`: named after the first, the serpent out, Wukong), its warning
 */
export interface BossRadar {
  player: { x: number; y: number; direction: number };
  serpent: { x: number; y: number } | null;
  warning: { x: number; y: number } | null;
  /** Its other bodies (Wukong's clones, marked as he is) */
  others: { x: number; y: number }[];
}

/** The radar's step (share of the radius): the HUD remade only when it moves that much */
const RADAR_STEP = 0.04;

/** The air's step in the HUD (share) */
const AIR_STEP = 0.02;
/** Le kart entraîné sous la mer : à cette hauteur sous la surface (px) */
export const DIVE_FROM = 45;

/** What the fight needs from the hub beyond a race's */
export interface HubBossHost extends HubRaceHost {
  /**
   * The kart hit by the boss (`heavy`: a somersault): through the objects' rules (a
   * shield, the time safe after a hit: world/powers.ts hit). True: hit (its health
   * then taken by `playerHit`, as an object's)
   */
  strike?(
    racer: Racer,
    now: number,
    heavy: boolean,
    from?: Point | null
  ): boolean;
  /** The boss's moves (its sounds, its bursts: each boss's own events) */
  bossEvents?(events: BossEvents, now: number): void;
  /** « SAUTE ! » begins: its sound */
  jumpCue?(): void;
  /**
   * Le combat rapetisse le kart (vrai), le rend (faux) : la fin du Roi champignon
   * (progression/shrink.ts lend). Dit à chaque changement ; toujours rendu à la sortie
   */
  lendShrink?(on: boolean): void;
  /** Des pneus à crampons prêtés le temps du combat (le Colosse de givre), ou repris */
  lendStuds?(on: boolean): void;
  /** The island's ground there (a fight on rails, high over it) */
  groundAt?(x: number, y: number): number;
}

/** The boss of that id in its arena, its moves from `start` */
export function makeBossFoe(
  id: FightId,
  arena: BossArena,
  start: number,
  random: () => number = Math.random
): BossFoe {
  switch (id) {
    case "gardien": {
      return new Guardian(arena, start, random);
    }
    case "casse-boites": {
      return new CanAlley(arena);
    }
    case "canon-tomates": {
      return new TomatoCannon(arena, start);
    }
    case "loterie": {
      return new ItemRaffle(arena, start);
    }
    case "wukong": {
      return new Wukong(arena, start, random);
    }
    case "bourbeux": {
      return new Bourbeux(arena, start, random);
    }
    case "kraken": {
      return new Kraken(arena, start, random);
    }
    case "dragon-azur": {
      return new AzureDragon(arena, start, random);
    }
    case "aigle": {
      return new Aigle(arena, start, random);
    }
    case "roi-champignon": {
      return new RoiChampignon(arena, start, random);
    }
    case "colosse": {
      return new Colosse(arena, start, random);
    }
    case "moissonneuse": {
      return new Moissonneuse(arena, start, random);
    }
    case "titan-lave": {
      const titan = new TitanLave(arena, start, random);
      titan.floor = arena.floor;
      return titan;
    }
    case "capitaine": {
      return new Capitaine(arena, start, random);
    }
    case "dj-neon": {
      return new DjNeon(arena, start, random);
    }
    case "carpe-celeste": {
      return new Carpe(arena, start, random);
    }
    case "sand-serpent": {
      return new SandSerpent(
        { x: arena.x, y: arena.y, radius: arena.radius },
        start,
        random
      );
    }
  }
}

/** (on rails the boss knows where the kart is: it carries it) */
const RIDER: BossPrey = { x: 0, y: 0, vx: 0, vy: 0, airborne: false };
const NO_RIDE: RideInput = {
  left: false,
  right: false,
  jump: false,
  fire: false,
};

/** The dome's radius (the Titan's: his crater's ledge in it, the way out at the end) */
const domeRadius = (arena: BossArena): number =>
  arena.id === TITAN_ID ? TITAN_DOME : arena.radius + DOME_MARGIN;

/** Where the kart is carried back, off the arena's middle (`beach`: its radius) */
function carryRing(arena: BossArena): { beach: number; middle: Point } {
  if (arena.id === CAPITAINE_ID) {
    return { beach: BEACH.r, middle: fromFrame(arena, BEACH.u, BEACH.v) };
  }
  if (arena.id === CARPE_ID) {
    return {
      beach: MEADOW.r,
      middle: { x: arena.x + MEADOW.x, y: arena.y + MEADOW.y },
    };
  }
  return { beach: 0, middle: arena };
}

/** A boss's arena as a race of the island: its dome, its ring, its start */
export function bossCourse(arena: BossArena): HubRaceCourse {
  const at = (share: number, count: number): Point[] =>
    Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      return {
        x: arena.x + Math.cos(a) * arena.radius * share,
        y: arena.y + Math.sin(a) * arena.radius * share,
      };
    });
  const wide = domeRadius(arena);
  const dome = at(wide / arena.radius, DOME_POINTS);
  // (the Titan's: between his geysers and his mounds)
  const share =
    arena.id === "aigle" || arena.id === TITAN_ID
      ? AERIE_RING_SHARE
      : RING_SHARE;
  // (the Captain's: on the beach, never against his ship)
  // (the Carp's: in the meadow, never in her basin)
  const { beach, middle } = carryRing(arena);
  const ring = beach
    ? at(beach / arena.radius, RING_POINTS).map(({ x, y }) => ({
        x: x - arena.x + middle.x,
        y: y - arena.y + middle.y,
      }))
    : at(share, RING_POINTS);
  const start = bossStart(arena);
  const box: [number, number, number, number] = [
    Math.floor(arena.x - wide),
    Math.floor(arena.y - wide),
    Math.ceil(arena.x + wide),
    Math.ceil(arena.y + wide),
  ];
  return {
    id: arena.id,
    name: arena.name,
    start,
    grid: [{ x: start.x, y: start.y }],
    checkpoints: [],
    racingLine: {
      points: ring,
      clearance: ring.map(() => (beach ? 60 : arena.radius * (1 - share))),
    },
    // (the dragon's rails: its own crates)
    boxes: arena.id === "dragon-azur" ? [] : bossBoxes(arena),
    // (« Marche », then « Galop » in its last phases: hub.service.ts, bossMusic)
    // (DJ Neon's own, on the fight's clock, neon-music.ts)
    music: arena.id === NEON_ID ? "" : BOSS_MUSIC,
    musicVolume: 0.58,
    dome,
    box,
    over: [],
    mapLine: dome,
  };
}

/** The kart's start: on its way in (`direction`), facing the middle */
export function bossStart(arena: BossArena): Point & { direction: number } {
  const a = (arena.direction * Math.PI) / 180;
  // (the karts head to (sin, cos) of their angle: from the middle back along it)
  const x = arena.x - Math.sin(a) * arena.radius * START_SHARE;
  const y = arena.y - Math.cos(a) * arena.radius * START_SHARE;
  return { x, y, direction: arena.direction };
}

/** The item boxes: two rings round the middle */
export function bossBoxes(arena: BossArena): Point[] {
  if (arena.id === "aigle") {
    return aerieBoxes(arena);
  }
  if (arena.id === TITAN_ID) {
    return titanBoxes(arena);
  }
  if (arena.id === CAPITAINE_ID) {
    return ghostBoxes(arena);
  }
  if (arena.id === NEON_ID) {
    return neonBoxes(arena);
  }
  if (arena.id === CARPE_ID) {
    return carpeBoxes(arena);
  }
  const boxes: Point[] = [];
  for (const [share, count, turn] of [
    [0.35, 4, 0.4],
    [0.7, 8, 0],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * Math.PI * 2;
      boxes.push({
        x: arena.x + Math.cos(a) * arena.radius * share,
        y: arena.y + Math.sin(a) * arena.radius * share,
      });
    }
  }
  return boxes;
}

/** A turn between two rotations (degrees), the short way */
function turnOf(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

export class HubBossFight extends HubRace {
  /** The boss's moves (its health, its phases, its blows) */
  readonly foe: BossFoe;
  playerHp: number;
  outcome: BossOutcome | null = null;
  /** The objects that touched the boss */
  hits = 0;
  /** When it ended (the fight's time stops), 0: still on */
  private endedAt = 0;
  /** When the outcome shows (0: still on), shown */
  private overAt = 0;
  private shown = false;
  private bossHudCache: HubRaceHud | null = null;
  /** A blow's throw back still going (px a tick, fading) */
  private readonly knock = { x: 0, y: 0 };
  private bossHudKey = "";
  /** Under the sea (the Kraken's last phase): how the kart dives (progression/dive.ts) */
  readonly motion = diveMotion();
  private readonly keys = noDiveKeys();
  private diving = false;

  constructor(
    readonly arena: BossArena,
    readonly boss: FightInfo,
    rules: Rules,
    player: Racer,
    private readonly bossHost: HubBossHost,
    now: number,
    readonly playerMaxHp: number,
    random: () => number = Math.random,
    /** Les voisins qui y roulent aussi (la Loterie des objets) */
    neighbours: readonly Racer[] = []
  ) {
    super(bossCourse(arena), rules, [player, ...neighbours], bossHost, now);
    this.playerHp = playerMaxHp;
    this.foe = makeBossFoe(boss.id, arena, this.startTime, random);
  }

  /** The Sand Serpent's fight's serpent (another boss's: an error) */
  get serpent(): SandSerpent {
    if (!(this.foe instanceof SandSerpent)) {
      throw new TypeError(`${this.boss.id} is no serpent`);
    }
    return this.foe;
  }

  /** Wukong's fight's Wukong, null: another boss */
  get wukong(): Wukong | null {
    return this.foe instanceof Wukong ? this.foe : null;
  }

  /**
   * The boss as the objects see it (world/powers.ts): the missiles home in on its
   * target, burst on its body in 3D, the rocks' blasts reach it; a hit counted by the
   * boss (`onHit`: told when it took health)
   */
  powersFoe(onHit?: (now: number) => void): PowersFoe | null {
    const foe = this.foe;
    // (rien à viser que les voisins)
    if (foe.gentle) {
      return null;
    }
    return {
      target: (from) => (this.outcome ? null : foe.target(from)),
      reached: (x, y, r) => foe.reached(x, y, r),
      struck: (x, y, z, r) => foe.struck(x, y, z, r),
      hit: (kind, _by, at) => {
        if (this.bossHit(kind, at)) {
          onHit?.(at);
        }
      },
    };
  }

  override pauseKeys(now: number) {
    super.pauseKeys(now);
    this.foe.ride?.letGo();
  }

  /** The outcome shown (won or lost, its delay past) */
  get over(): boolean {
    return this.shown;
  }

  override shift(pausedAt: number, waited: number) {
    super.shift(pausedAt, waited);
    this.foe.shift(waited);
    if (this.overAt > 0) {
      this.overAt += waited;
    }
    if (this.endedAt > 0) {
      this.endedAt += waited;
    }
  }

  override tick(now: number) {
    this.ticks++;
    const player = this.player;
    for (const racer of this.racers) {
      HubRace.savePrevious(racer);
    }
    if (this.overAt > 0 && now >= this.overAt) {
      this.shown = true;
    }
    if (this.foe.ride) {
      this.rideTick(this.foe.ride, now);
      return;
    }
    if (now < this.startTime) {
      return;
    }
    this.stepTalents(this.racers);
    if (this.carries.has(player)) {
      this.updateCarry(player, now);
    } else if (player.fallStart >= 0) {
      this.updateFall(player, now);
    } else if (this.deep) {
      this.dive(player, this.deep, now);
    } else {
      this.drive(player, now);
      this.host.settle?.(player);
      this.host.updateHeight(player, now);
      if (
        !this.checkWater(player, now) &&
        !player.airborne &&
        this.outside(player.x, player.y)
      ) {
        this.startCarry(player, now, "dome");
      }
    }
    this.neighbours(now);
    this.items?.update(now);
    if (this.overAt === 0) {
      const events = this.foe.tick(now, {
        x: player.x,
        y: player.y,
        vx: player.x - player.prevX,
        vy: player.y - player.prevY,
        z: this.deep
          ? player.h - this.deep.floorAt(player.x, player.y)
          : this.foe.needsHeight
            ? player.h - this.host.heightAt(player.x, player.y)
            : undefined,
        airborne: player.airborne || this.carries.has(player),
        hopping: this.racerHops(player, now),
        // (where the chase camera looks, its turn this tick: where it comes out)
        heading: (player.rotation * Math.PI) / 180,
        turn: (turnOf(player.prevRotation, player.rotation) * Math.PI) / 180,
        h: player.h,
        pressed: this.pressed,
        power: player.power,
        uses: player.powerUses,
        armed: player.power !== null && player.powerRollUntil <= now,
        shielded: player.shieldUntil > now,
        holding: player.holding,
      });
      if (events.jump && !this.jumpCue) {
        this.bossHost.jumpCue?.();
      }
      this.jumpCue = !!events.jump;
      this.bossHost.bossEvents?.(events, now);
      let struck = false;
      // (sucked in, pushed off its jelly; its slime under the wheels)
      if (events.push) {
        this.push(player, events.push.x, events.push.y);
      }
      player.slick = events.slip ? (events.grip ?? SLIME_GRIP) : 1;
      this.lift(player, events);
      this.lendShrink(!!this.foe.lendsShrink && this.foe.hp > 0);
      this.lendStuds(!!this.foe.lendsStuds && this.foe.hp > 0);
      if (events.scored) {
        this.hits++;
      }
      // (the embers: a heart, no spin, no shield)
      if (events.burn) {
        this.playerHit(now, false);
      }
      if (events.heavy) {
        struck = this.strike(now, true);
      } else if (events.rock) {
        struck = this.strike(now, false, events.from);
        // (a shield took it: the tomato cannon counts it)
        if (!struck) {
          this.foe.parried?.(now);
        }
      }
      // (the staff's blow throws it back, over a few ticks)
      if (struck && events.knock) {
        this.knock.x = events.knock.x * (1 - KNOCK_FADE);
        this.knock.y = events.knock.y * (1 - KNOCK_FADE);
      }
      if (Math.abs(this.knock.x) + Math.abs(this.knock.y) > 0.01) {
        this.push(player, this.knock.x, this.knock.y);
        this.knock.x *= KNOCK_FADE;
        this.knock.y *= KNOCK_FADE;
      }
      const ended = this.foe.hp <= 0 ? "won" : this.foe.ended?.(now);
      if (ended) {
        this.end(ended, now);
      }
    } else {
      player.slick = 1;
      this.lendShrink(false);
      this.lendStuds(false);
      // (its body falls back on the ground)
      this.foe.tick(now, {
        x: player.x,
        y: player.y,
        vx: 0,
        vy: 0,
        airborne: true,
      });
    }
  }

  /** The fight left, at any time: nothing of the boss's stays on the kart */
  release() {
    // (its slime, its ink still under the wheels: the island would slip for good)
    this.player.slick = 1;
    this.player.sunk = 0;
    this.lendShrink(false);
    this.lendStuds(false);
  }

  /** Un chapeau à rebonds l'a lancé ; son vol le tourne un peu vers la couronne */
  private lift(player: Racer, events: BossEvents) {
    if (events.launch) {
      this.host.cancelDrift(player);
      player.jumpStart = -1;
      player.airborne = true;
      player.airTicks = 0;
      player.vz = events.launch;
    }
    if (events.turn) {
      player.rotation += (events.turn * 180) / Math.PI;
    }
  }

  private studsLent = false;

  private lendStuds(on: boolean) {
    if (on !== this.studsLent) {
      this.studsLent = on;
      this.bossHost.lendStuds?.(on);
    }
  }

  private shrinkLent = false;

  private lendShrink(on: boolean) {
    if (on !== this.shrinkLent) {
      this.shrinkLent = on;
      this.bossHost.lendShrink?.(on);
    }
  }

  /** The water the kart dives in now (the Kraken's), null: on the ground, on the sea */
  get deep(): DiveWater | null {
    return this.foe instanceof Kraken ? this.foe.deep : null;
  }

  /** One tick under the sea: the diving lent for the fight, its keys, its objects */
  private dive(player: Racer, water: DiveWater, now: number) {
    const { keys, motion } = this;
    if (!this.diving) {
      // (dragged under: its run lost, sinking from the surface)
      this.diving = true;
      this.host.cancelDrift(player);
      stopDive(motion);
      player.airborne = false;
      player.vz = 0;
      player.sunk = 0;
      player.accelerationLevel = 0;
      player.h = player.prevH = water.surface - DIVE_FROM;
    }
    const input = this.host.playerActions();
    diveKeys(this.outcome || player.spinUntil > now ? {} : input, keys);
    diveStep(player, motion, keys, water);
    if (!this.outcome) {
      this.powerKey.press(
        this.items,
        player,
        input,
        now,
        this.host.playerAim?.() ?? null
      );
    }
  }

  /** The Kraken's own marks on the HUD (null: another boss) */
  private seaHud(now: number): HubBossHud["sea"] {
    const foe = this.foe;
    if (!(foe instanceof Kraken)) {
      return null;
    }
    return {
      inked: !this.outcome && foe.inked(now),
      plunging: foe.plunging,
      air: foe.deep ? Math.round(foe.air / AIR_STEP) * AIR_STEP : null,
    };
  }

  /** On rails: its keys to the boss, its blows, the kart where it carries it */
  private rideTick(ride: BossRide, now: number) {
    const player = this.player;
    if (this.started(now)) {
      if (this.outcome) {
        ride.drive(NO_RIDE);
      } else if (this.selfDriven) {
        ride.drive(ride.autopilot(now));
      } else {
        const keys = this.bossHost.playerActions();
        this.rideKeys.left = !!keys[MoveAction.turn_left];
        this.rideKeys.right = !!keys[MoveAction.turn_right];
        this.rideKeys.jump = !!keys[MoveAction.jump];
        this.rideKeys.fire = !!keys[MoveAction.object];
        ride.drive(this.rideKeys);
      }
      const { hp } = this.foe;
      const events = this.foe.tick(now, RIDER);
      if (events.jump && !this.jumpCue) {
        this.bossHost.jumpCue?.();
      }
      this.jumpCue = !!events.jump;
      this.bossHost.bossEvents?.(events, now);
      if (events.burn) {
        this.playerHit(now, false);
      } else if (events.rock) {
        this.strike(now, false);
      }
      if (events.heal && !this.outcome) {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 1);
      }
      if (this.foe.hp < hp) {
        this.hits++;
      }
      if (this.foe.hp <= 0) {
        this.end("won", now);
      }
    }
    const pose = ride.pose(now);
    const at = this.bossHost.groundAt?.(this.arena.x, this.arena.y) ?? 0;
    player.x = pose.x;
    player.y = pose.y;
    // (its height of the last tick too, drawn between the two: else far under the rails)
    const h = at + pose.z;
    player.prevH = Math.abs(player.h - h) < RIDE_STEP ? player.h : h;
    player.h = h;
    player.rotation = this.arena.direction;
    player.safeUntil = ride.safeUntil(now);
    player.airborne = false;
    player.speed = player.accelerationLevel = 0;
  }

  private readonly rideKeys: RideInput = {
    left: false,
    right: false,
    jump: false,
    fire: false,
  };

  /** A wave about to reach the kart: its « SAUTE ! » shown (ground-wave.ts) */
  private jumpCue = false;

  /** Its jump button's hop, on now */
  private racerHops(player: Racer, now: number): boolean {
    return player.jumpStart >= 0 && now - player.jumpStart < JUMP_DURATION;
  }

  /** The boss hits the kart: through the objects' rules, else at once */
  private strike(now: number, heavy: boolean, from?: Point | null): boolean {
    const struck = this.bossHost.strike;
    if (struck) {
      return struck(this.player, now, heavy, from);
    }
    this.playerHit(now, heavy);
    return true;
  }

  /** The kart hit (an object, a rock, the serpent): its health taken */
  playerHit(now: number, heavy: boolean) {
    // (the boss down this very tick: won, whatever hits the kart then)
    if (
      this.outcome ||
      this.foe.gentle ||
      !this.started(now) ||
      this.foe.hp <= 0
    ) {
      return;
    }
    this.playerHp = Math.max(
      0,
      this.playerHp - (heavy ? HEAVY_DAMAGE : HIT_DAMAGE)
    );
    if (this.playerHp === 0) {
      this.end("lost", now);
    }
  }

  /** The boss hit by an object (world/powers.ts PowersFoe) */
  bossHit(kind: "missile" | "rock", now: number): boolean {
    if (this.outcome) {
      return false;
    }
    const hit = this.foe.struckBy(kind, now);
    if (hit) {
      this.hits++;
    }
    return hit;
  }

  private end(outcome: BossOutcome, now: number) {
    if (this.outcome) {
      return;
    }
    this.outcome = outcome;
    this.endedAt = now;
    this.overAt = now + BOSS_END_DELAY;
    if (outcome === "won") {
      // (lost: nothing taken, its object kept)
      const player = this.player;
      player.power = null;
      player.powerUses = 0;
    } else {
      this.foe.ride?.calm();
    }
  }

  /**
   * Où est le boss pour la caméra qui le cible ; undefined : hors de vue (plongé, enfoui),
   * elle reste où elle est ; null : la vue normale
   */
  gaze(now: number): Point | null | undefined {
    if (this.foe.gaze) {
      return this.foe.gaze(now);
    }
    const { body, warning } = this.foe.radarMarks(now);
    return body ?? warning ?? undefined;
  }

  /** The arena's radar now (rounded to RADAR_STEP: the HUD's key) */
  radar(now: number): BossRadar {
    const { x, y } = this.arena;
    const scale = domeRadius(this.arena);
    const at = (px: number, py: number) => ({
      x: Math.round((px - x) / scale / RADAR_STEP) * RADAR_STEP,
      y: Math.round((py - y) / scale / RADAR_STEP) * RADAR_STEP,
    });
    const { body, warning, others } = this.foe.radarMarks(now);
    return {
      player: {
        ...at(this.player.x, this.player.y),
        direction: Math.round(this.player.rotation / 15) * 15,
      },
      serpent: body ? at(body.x, body.y) : null,
      warning: warning ? at(warning.x, warning.y) : null,
      others: (others ?? []).map((other) => at(other.x, other.y)),
    };
  }

  /** The dome's wall, the boss's own (Wukong's rock spikes: a kart in them drives out) */
  override blocks(racer: Racer, x: number, y: number): boolean {
    return (
      super.blocks(racer, x, y) ||
      (this.foe.solid?.(x, y, { x: racer.x, y: racer.y }) ?? false) ||
      this.intoRock(racer, x, y)
    );
  }

  /**
   * (x, y) is in one of the aerie's rocks, higher than the kart: a side only grazed is
   * no cliff for RacerService (it would go in, then stand on top at once). A kart in
   * one already drives out
   */
  private intoRock(racer: Racer, x: number, y: number): boolean {
    if (!this.arena.aerie) {
      return false;
    }
    const over = racer.h + ROCK_STEP;
    return (
      this.host.heightAt(x, y) > over &&
      this.host.heightAt(racer.x, racer.y) <= over
    );
  }

  /** Pushed (the wind, a blow): never into a rock either */
  override push(racer: Racer, dx: number, dy: number) {
    if (!this.intoRock(racer, racer.x + dx, racer.y + dy)) {
      super.push(racer, dx, dy);
    }
  }

  /** Its result over: the kart let go */
  protected override drive(racer: Racer, now: number) {
    if (this.outcome) {
      this.host.applyActions(racer, SPIN_ACTIONS);
      return;
    }
    this.pressed = false;
    if (this.foe.holds) {
      this.hold(racer);
      return;
    }
    this.gripped = true;
    super.drive(racer, now);
  }

  /** Une touche vient d'être enfoncée, pris dans une bulle (BossPrey.pressed) */
  private pressed = false;
  /** Les touches tenues au pas d'avant (saut, gauche, droite), un bit chacune */
  private heldKeys = 0;
  private gripped = false;

  /** Dans une bulle prison : le kart n'obéit plus, chaque appui la secoue */
  private hold(racer: Racer) {
    const keys = this.host.playerActions();
    const held =
      (keys[MoveAction.jump] ? 1 : 0) +
      (keys[MoveAction.turn_left] ? 2 : 0) +
      (keys[MoveAction.turn_right] ? 4 : 0);
    if (this.gripped) {
      // (les touches déjà tenues en y entrant ne comptent pas)
      this.gripped = false;
      this.host.cancelDrift(racer);
    } else {
      this.pressed = (held & ~this.heldKeys) !== 0;
    }
    this.heldKeys = held;
    racer.accelerationLevel *= 0.6;
    this.host.applyActions(racer, SPIN_ACTIONS);
  }

  /** The draw's place: the boss's own boxes (the hub's draw) */
  override rankOf(racer?: Racer): number {
    // (la Loterie : les voisins devant, l'O.V.N.I du joueur a quelqu'un à viser)
    const k = racer && this.foe.gentle ? this.racers.indexOf(racer) : -1;
    return k > 0 ? (k - 1) / this.racers.length : 0.5;
  }

  /** Les voisins : ils tournent dans l'arène, prennent des boîtes, s'en servent */
  private neighbours(now: number) {
    if (this.racers.length < 2) {
      return;
    }
    for (const racer of this.racers) {
      if (racer === this.player) {
        continue;
      }
      if (this.carries.has(racer)) {
        this.updateCarry(racer, now);
      } else if (racer.fallStart >= 0) {
        this.updateFall(racer, now);
      } else {
        super.drive(racer, now);
        this.host.settle?.(racer);
        this.host.updateHeight(racer, now);
        if (!racer.airborne && this.outside(racer.x, racer.y)) {
          this.startCarry(racer, now, "dome");
        }
      }
    }
    bumpKarts(
      this.racers,
      (racer) => this.carries.has(racer),
      (racer, dx, dy) => this.push(racer, dx, dy),
      (a, b) => this.items?.contact(a, b, now),
      (a, b) => this.apart(a, b),
      undefined,
      ISLAND_KART_SIZE
    );
  }

  override hud(now: number): HubRaceHud {
    const player = this.player;
    let countdown: number | null = null;
    if (now < this.startTime) {
      countdown = Math.ceil((this.startTime - now) / 1000);
    } else if (now < this.startTime + GO_DURATION) {
      countdown = 0;
    }
    const outcome = this.over ? this.outcome : null;
    const notice = now < this.noticeUntil ? this.notice : null;
    const rolling = player.powerRollUntil > now;
    const poisoned = player.poisonUntil > now;
    const radar = this.radar(now);
    const foe = this.foe;
    const weak = !this.outcome && foe.weak(now);
    const bubble = this.outcome ? null : foe.bubble(now);
    const jump = !this.outcome && this.jumpCue;
    const sea = this.seaHud(now);
    const ammo = foe.ride?.ammo() ?? null;
    const gong = ammo
      ? { ready: ammo.gong, charge: Math.round(ammo.charge * 10) / 10 }
      : null;
    const key = [
      sea ? `${sea.inked} ${sea.plunging} ${sea.air}` : "",
      this.outcome,
      weak,
      bubble,
      jump,
      JSON.stringify(radar),
      this.hits,
      countdown,
      notice,
      outcome,
      player.power,
      player.powerUses,
      ammo?.rockets,
      gong?.ready,
      gong?.charge,
      rolling,
      poisoned,
      foe.hp,
      foe.left?.(),
      this.playerHp,
    ].join(";");
    if (this.bossHudCache && key === this.bossHudKey) {
      return this.bossHudCache;
    }
    this.bossHudKey = key;
    const elapsed = Math.max(0, now - this.startTime);
    this.bossHudCache = {
      id: this.arena.id,
      name: this.boss.name,
      lap: 1,
      laps: 1,
      position: 1,
      count: 1,
      standings: [],
      countdown,
      start: null,
      time: Math.floor(elapsed / 1000),
      lapTimes: [],
      notice,
      finished: outcome !== null,
      // (on rails: its rockets shown as an object)
      items: this.items !== null || ammo !== null,
      power: ammo && ammo.rockets > 0 ? "missile" : player.power,
      powerUses: ammo?.rockets ?? player.powerUses,
      powerRolling: rolling,
      poisoned,
      waiting: false,
      boss: {
        id: this.boss.id,
        name: this.boss.name,
        hp: foe.hp,
        maxHp: foe.maxHp,
        phase: foe.phase,
        phases: foe.phases,
        notches: foe.notches,
        weak,
        bubble,
        jump,
        playerHp: this.playerHp,
        playerMaxHp: this.playerMaxHp,
        outcome,
        won: this.outcome === "won",
        gong,
        left: foe.left?.(),
        hits: this.hits,
        time: Math.max(0, (this.endedAt || now) - this.startTime),
        radar,
        sea,
      },
    };
    return this.bossHudCache;
  }
}
