import { ArenaMarker, OVER_KART, VirusHud } from "./arena-hud";
import { Color, Object3D } from "three";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  ArenaSyncLink,
  KartRings,
  VIRUS_COLOR,
  ahead,
  fleePoint,
  randomPoint,
  shiftWander,
} from "./arena-mode";
import {
  isNumber,
  readCounts,
  readKart,
  sentCounts,
  sentKart,
  stateOf,
} from "./arena-sync";
import { Puffs } from "./fx";
import { formatTime } from "./format";
import { AIM_BACK, AIM_FORWARD, PowerAim, PowerId } from "../models/power";
import { potionAimAt } from "../world/powers";

/**
 * The infected AIs go a bit faster alone (they would never catch anyone), a little
 * less with each one more (a pack: the last healthy hold on a while)
 */
const INFECTED_PACE = 1.06;
const PACE_LESS = 0.06;
const PACE_LEAST = 0.85;
/**
 * The healthy AIs flee an infected kart closer than this (map pixels); farther, they
 * go on with what they do (all fleeing the nearest, they only ever turned round the
 * floor the same way: the player's report, the Toit Néon)
 */
const PANIC = 200;
/**
 * The infected karts it minds (map px): it flees from all of them in this reach (the
 * nearest the most), it turns back (at most every TURN_BACK ms) when one is ahead on
 * its way round
 */
const WARY = 220;
const TURN_BACK = 1500;
/**
 * An infected's puddle ahead of a healthy AI (closer than PUDDLE_SEEN, within its
 * way's PUDDLE_WIDE px): it steers PUDDLE_DODGE px aside of it
 */
const PUDDLE_SEEN = 45;
const PUDDLE_WIDE = 14;
const PUDDLE_DODGE = 30;
const WANDER_TIME = 2500;
/**
 * Each AI's ways, changed every few seconds (its own rhythm: RHYTHM_MIN..MAX, each
 * way 0.6 to 1.4 of it; its own tastes, drawn once): the healthy turn round the floor
 * one way or the other (at ORBIT_IN..OUT of its radius, aiming ORBIT_STEP ahead),
 * roam here and there (WANDER_TIME a goal),
 * cut across it (to the point opposite, CROSS_OUT of the radius from the middle,
 * reached within CROSS_REACHED), go for a box; the infected hunt together (the
 * roles below), go after another healthy kart, go for a box
 */
const RHYTHM_MIN = 2500;
const RHYTHM_MAX = 6000;
const ORBIT_IN = 0.4;
const ORBIT_OUT = 0.7;
const ORBIT_STEP = 0.6;
const CROSS_OUT = 0.6;
const CROSS_REACHED = 25;
/** The share of the healthy's other ways spent here and there rather than round */
const ROAM_SHARE = 0.65;
/** A box not taken this soon (ms: sliding round it on the ice): another way */
const BOX_MOST = 4000;
/**
 * An AI within ANCHOR_RADIUS px of a place for ANCHOR_TIME ms is cornered (against a
 * rock, round a box on the ice): another way; CORNERED_MOST times in a row, it is
 * carried back onto the arena's ring (the host's rescue)
 */
const ANCHOR_RADIUS = 22;
const ANCHOR_TIME = 3000;
const CORNERED_MOST = 2;
/**
 * Its boxes come back this late (ms; 2.5 s elsewhere): a potion now and then, not
 * one in every infected kart's hands all the time
 */
export const VIRUS_BOX_RESPAWN = 10_000;
/**
 * The objects: a healthy AI boosts off when an infected kart is this close and not
 * ahead of it; an infected one lobs its potion at a healthy kart this close at most
 * (where it will be when the potion breaks: POTION_LEAD ticks on, give or take
 * POTION_SCATTER px), drops it behind for one this close behind
 */
const BOOST_DANGER = 100;
const POTION_RANGE = 65;
const POTION_LEAD = 22;
const POTION_SCATTER = 18;
const POTION_BEHIND = 25;
/** ...one in front of it only (cosine), looked for this often (ms: its reflexes) */
const POTION_CONE = 0.7;
const POTION_LOOK = 300;
/** Slime drips off the infected karts this often (ms) */
const DRIP_EVERY = 260;
/**
 * A contact dodged (the scores' stat, read only): a contaminated kart came this close
 * to the healthy player (map px), then went this far without touching it
 */
const BRUSH = 12;
const CLEAR = 30;
/**
 * The hunt (aiTarget): the infected after one prey share the roles, nearest first:
 * the first chases it (aimed a little ahead), the second cuts its way (aimed where it
 * will be when it gets there, looking this many ticks ahead at most), the third comes
 * from the floor's middle (the prey pushed toward the dome's wall), the others from
 * its sides (this far out); closer than STRIKE, each goes straight for it
 */
const LEAD = 14;
const CUT_MOST = 80;
const HERD = 55;
const FLANK = 45;
const STRIKE = 40;

/** What an AI does now (its way, its side when chosen, its until), its own tastes */
interface Mind {
  way: "orbit" | "roam" | "cross" | "box" | "hunt" | "other";
  infected: boolean;
  until: number;
  /** Which way it turns (orbit) */
  dir: 1 | -1;
  /** The point across the floor (cross) */
  goal: Point;
  /** The healthy kart it goes after (other) */
  prey: Racer | null;
  /** Its way round turned back not before (ms) */
  turnAt: number;
  /** Where it was, since when (hardly moved from there: cornered), how many times */
  anchorX: number;
  anchorY: number;
  anchorAt: number;
  cornered: number;
  /** Its rhythm (ms), its taste for cutting across, for the boxes (0..1) */
  rhythm: number;
  daring: number;
  greed: number;
}

/**
 * Virus: one kart is infected at the start; it infects the karts it touches, who play
 * with it. Everyone infected: the infected win; the time up with karts still healthy:
 * the survivors win. Online, the host contaminates; the guests follow.
 */
export class VirusMode implements ArenaMode {
  /** When each kart was infected (ms of the game) */
  private readonly infected = new Map<Racer, number>();
  private readonly rings: KartRings;
  private readonly puffs: Puffs;
  private readonly wander = new Map<Racer, { point: Point; until: number }>();
  private readonly green = new Color(0.55, 1, 0.5);
  private dripAt = 0;
  /** Patient zero, the karts each one contaminated (the scores, read only) */
  private first: Racer | null = null;
  private readonly spread = new Map<Racer, number>();
  /** The contaminated karts brushing past the player, the contacts it dodged */
  private readonly brushing = new Set<Racer>();
  private dodged = 0;
  /** The hunt's plan (made once a tick: each infected AI's prey, its role's rank) */
  private planAt = -1;
  private readonly hunters: Racer[] = [];
  private readonly preyOf = new Map<Racer, Racer | null>();
  private readonly rankOf = new Map<Racer, number>();
  /** Each AI's way now (its object kept: nothing allocated as it changes) */
  private readonly minds = new Map<Racer, Mind>();
  /** The infected's puddle a healthy AI looks out for (its visit made once) */
  private looking: Racer | null = null;
  private puddleSide = 0;
  private puddleAhead = Infinity;
  private readonly puddleSeen = (
    kind: string,
    x: number,
    y: number,
    owner: Racer | null
  ) => {
    const racer = this.looking;
    if (kind !== "puddle" || !racer || !owner || !this.infected.has(owner)) {
      return;
    }
    const dx = x - racer.x;
    const dy = y - racer.y;
    const sin = Math.sin(racer.angle);
    const cos = Math.cos(racer.angle);
    const ahead = dx * sin + dy * cos;
    // (its right: (-cos, sin))
    const side = -dx * cos + dy * sin;
    if (
      ahead > 0 &&
      ahead < PUDDLE_SEEN &&
      Math.abs(side) < PUDDLE_WIDE &&
      ahead < this.puddleAhead
    ) {
      this.puddleAhead = ahead;
      this.puddleSide = side;
    }
  };
  /** Where a healthy kart flees from (made once) */
  private readonly fleeFrom: Point = { x: 0, y: 0 };
  /** The boxes there, read once a tick when an AI goes for one */
  private boxesAt = -1;
  private boxList: Point[] = [];
  /** The karts contaminated by a potion's puddle, each one's contaminations so */
  private readonly byPotion = new Set<Racer>();
  private readonly potions = new Map<Racer, number>();
  /** The slime over the infected's puddles (its visit made once) */
  private slimeAt = 0;
  private readonly slimeOver = (
    kind: string,
    x: number,
    y: number,
    owner: Racer | null
  ) => {
    if (kind === "puddle" && owner && this.infected.has(owner)) {
      this.puffs.puff(
        this.slimeAt,
        "slime",
        [
          x + (Math.random() - 0.5) * 8,
          -y + (Math.random() - 0.5) * 8,
          this.host.heightAt(x, y) + 0.3,
        ],
        [0, 0, 0.003],
        0.5,
        0.0005,
        600
      );
    }
  };

  constructor(private readonly host: ArenaHost) {
    this.rings = new KartRings(
      host.scene,
      host.heightAt,
      host.surface,
      host.player
    );
    this.puffs = new Puffs(host.scene);
  }

  private healthy(): Racer[] {
    return this.host.active().filter((racer) => !this.infected.has(racer));
  }

  tick(now: number) {
    if (this.infected.size === 0 && !this.host.follower) {
      // Patient zero: one of the AIs (the player starts healthy)
      const ais = this.host.racers.filter((racer) => racer.ai);
      const first = ais[Math.floor(Math.random() * ais.length)];
      if (first) {
        this.first = first;
        this.infect(first, now);
      }
    }
    this.watchContacts();
  }

  /** The contacts the healthy player dodged (counted only: no rule) */
  private watchContacts() {
    const player = this.host.player;
    if (this.infected.has(player) || player.outAt >= 0) {
      this.brushing.clear();
      return;
    }
    for (const racer of this.infected.keys()) {
      const d = Math.hypot(racer.x - player.x, racer.y - player.y);
      if (d < BRUSH) {
        this.brushing.add(racer);
      } else if (d > CLEAR && this.brushing.delete(racer)) {
        this.dodged++;
      }
    }
  }

  /** The nearest contaminated kart in play (map px), the player healthy; else null */
  danger(): number | null {
    const player = this.host.player;
    if (this.infected.size === 0 || this.infected.has(player)) {
      return null;
    }
    let best = Infinity;
    for (const racer of this.host.active()) {
      if (racer !== player && this.infected.has(racer)) {
        best = Math.min(
          best,
          Math.hypot(racer.x - player.x, racer.y - player.y)
        );
      }
    }
    return best === Infinity ? null : best;
  }

  private infect(
    racer: Racer,
    now: number,
    by: Racer | null = null,
    potion = false
  ) {
    if (by) {
      this.spread.set(by, (this.spread.get(by) ?? 0) + 1);
    }
    if (by && potion) {
      this.potions.set(by, (this.potions.get(by) ?? 0) + 1);
      this.byPotion.add(racer);
    }
    this.infected.set(racer, this.host.elapsed(now));
    this.shown(racer, now);
  }

  /** Contaminated: its ring, its slime, its pace, a sound */
  private shown(racer: Racer, now: number) {
    this.rings.set(racer, VIRUS_COLOR);
    const pace = Math.max(
      PACE_LEAST,
      INFECTED_PACE - PACE_LESS * (this.infected.size - 1)
    );
    for (const kart of this.infected.keys()) {
      if (kart.ai) {
        kart.ai.pace = pace;
      }
    }
    this.puffs.blast(
      now,
      racer.x,
      racer.y,
      this.host.heightAt(racer.x, racer.y),
      "slime",
      0.6
    );
    if (racer === this.host.player) {
      this.host.sound("bad");
    }
  }

  contact(a: Racer, b: Racer, now: number) {
    if (this.host.follower) {
      return;
    }
    const ia = this.infected.has(a);
    const ib = this.infected.has(b);
    if (ia !== ib) {
      this.infect(ia ? b : a, now, ia ? a : b);
    }
  }

  /**
   * A kart in a potion's puddle: an infected's contaminates a healthy kart (not
   * sickened then), spares the infected; a guest's side: the host's word
   */
  puddle(racer: Racer, owner: Racer, now: number): boolean {
    if (!this.infected.has(owner)) {
      return false;
    }
    if (
      !this.infected.has(racer) &&
      !this.host.follower &&
      racer.outAt < 0 &&
      this.host.active().includes(racer)
    ) {
      this.infect(racer, now, owner, true);
    }
    return true;
  }

  /** A box's object: a boost for the healthy (carrot, burger), the potion for the infected */
  draw(racer: Racer): PowerId {
    if (this.infected.has(racer)) {
      return "potion";
    }
    return Math.random() < 0.5 ? "carrot" : "burger";
  }

  /**
   * An AI's object: a healthy one boosts off when an infected kart comes close (not
   * ahead of it); an infected one lobs its potion where a healthy kart will be,
   * drops it behind for one on its heels; else kept
   */
  aiItem(racer: Racer, now: number): PowerAim | null | undefined {
    const power = racer.power;
    if (power === "carrot" || power === "burger") {
      if (this.infected.has(racer)) {
        return AIM_FORWARD;
      }
      const threat = this.nearest(racer, true);
      if (!threat) {
        return null;
      }
      const dx = threat.x - racer.x;
      const dy = threat.y - racer.y;
      const dist = Math.hypot(dx, dy);
      const ahead =
        (dx * Math.sin(racer.angle) + dy * Math.cos(racer.angle)) / (dist || 1);
      return dist < BOOST_DANGER && ahead < 0.5 ? AIM_FORWARD : null;
    }
    if (power !== "potion" || !this.infected.has(racer)) {
      return undefined;
    }
    let best: PowerAim | null = null;
    let bestDist = Infinity;
    for (const other of this.host.active()) {
      if (other === racer || this.infected.has(other)) {
        continue;
      }
      const dx = other.x - racer.x;
      const dy = other.y - racer.y;
      const dist = Math.hypot(dx, dy);
      if (dist > POTION_RANGE || dist >= bestDist) {
        continue;
      }
      const ahead =
        (dx * Math.sin(racer.angle) + dy * Math.cos(racer.angle)) / (dist || 1);
      if (dist < POTION_BEHIND && ahead < -0.5) {
        best = AIM_BACK;
        bestDist = dist;
        continue;
      }
      if (ahead < POTION_CONE) {
        continue;
      }
      // (where it will be when the potion breaks: across its way)
      const lead = Math.max(0, other.speed) * POTION_LEAD;
      const aim = potionAimAt(racer, {
        x:
          other.x +
          Math.sin(other.angle) * lead +
          (Math.random() - 0.5) * 2 * POTION_SCATTER,
        y:
          other.y +
          Math.cos(other.angle) * lead +
          (Math.random() - 0.5) * 2 * POTION_SCATTER,
      });
      if (aim) {
        best = aim;
        bestDist = dist;
      }
    }
    if (!best) {
      racer.powerUseAt = now + POTION_LOOK;
    }
    return best;
  }

  render(now: number) {
    // The infected karts are green, slime drips off them
    for (const racer of this.infected.keys()) {
      racer.design?.material.color.copy(this.green);
    }
    if (now - this.dripAt > DRIP_EVERY) {
      this.dripAt = now;
      // (and off their potions' puddles: the ones that contaminate)
      this.slimeAt = now;
      this.host.things?.(this.slimeOver);
      for (const racer of this.infected.keys()) {
        const obj = racer.design?.obj;
        if (obj?.visible) {
          this.puffs.puff(
            now,
            "slime",
            [
              obj.position.x + (Math.random() - 0.5) * 3,
              obj.position.y + (Math.random() - 0.5) * 3,
              obj.position.z + 3,
            ],
            [0, 0, 0.004],
            0.8,
            0.001,
            700
          );
        }
      }
    }
    this.rings.render(now);
    this.puffs.render(now);
  }

  /**
   * Where an AI drives, by its way now (changed every few seconds, Mind): the
   * infected hunt the nearest healthy kart together, surrounding it (the hunt's
   * roles: LEAD, CUT_MOST, HERD, FLANK), or go after another one, or for a box; the
   * healthy turn round the floor one way or the other, cut across it, go for a box,
   * and flee an infected kart too close
   */
  aiTarget(racer: Racer, now: number): Point {
    const infected = this.infected.has(racer);
    const mind = this.mindOf(racer, now, infected);
    this.watch(racer, mind, now);
    if (infected) {
      this.plan(now);
      const prey = this.preyOf.get(racer) ?? null;
      // (a healthy kart right there: straight for it, whatever its way)
      if (prey && Math.hypot(prey.x - racer.x, prey.y - racer.y) < STRIKE) {
        return ahead(prey, LEAD);
      }
      if (mind.way === "other" && mind.prey && this.chaseable(mind.prey)) {
        return this.cut(racer, mind.prey);
      }
      if (mind.way === "box") {
        const box = this.boxFor(racer, now);
        if (box) {
          return box;
        }
      }
      return prey
        ? this.hunt(racer, prey, this.rankOf.get(racer) ?? 0)
        : this.roam(racer, now);
    }
    return this.dodge(racer, this.healthyTarget(racer, mind, now));
  }

  /** Where a healthy AI goes (aiTarget), before an infected's puddle is dodged */
  private healthyTarget(racer: Racer, mind: Mind, now: number): Point {
    const threat = this.nearest(racer, true);
    const close = threat
      ? Math.hypot(threat.x - racer.x, threat.y - racer.y)
      : Infinity;
    if (threat && close < PANIC) {
      // (away from them all, the nearest the most: not into another one)
      this.away(racer);
      return fleePoint(racer, this.fleeFrom, this.host.arena);
    }
    if (mind.way === "cross") {
      if (
        Math.hypot(mind.goal.x - racer.x, mind.goal.y - racer.y) > CROSS_REACHED
      ) {
        return mind.goal;
      }
      mind.way = "orbit";
    }
    if (mind.way === "box") {
      const box = this.boxFor(racer, now);
      if (box) {
        return box;
      }
    }
    if (mind.way === "roam") {
      return this.roam(racer, now);
    }
    // (an infected kart ahead on its way round: it turns back, now and then)
    if (threat && close < WARY && now >= mind.turnAt) {
      const a = Math.atan2(
        racer.y - this.host.arena.y,
        racer.x - this.host.arena.x
      );
      const tx = -Math.sin(a) * mind.dir;
      const ty = Math.cos(a) * mind.dir;
      if ((threat.x - racer.x) * tx + (threat.y - racer.y) * ty > close * 0.5) {
        mind.dir = mind.dir === 1 ? -1 : 1;
        mind.turnAt = now + TURN_BACK;
      }
    }
    return this.orbit(racer, mind.dir);
  }

  /**
   * An infected's puddle right ahead of a healthy AI: its goal moved aside of it (to
   * the side it already is on); none: the goal as it is
   */
  private dodge(racer: Racer, goal: Point): Point {
    if (!this.host.things) {
      return goal;
    }
    this.looking = racer;
    this.puddleAhead = Infinity;
    this.host.things(this.puddleSeen);
    this.looking = null;
    if (this.puddleAhead === Infinity) {
      return goal;
    }
    // (aside: away from the side the puddle is on)
    const away = this.puddleSide > 0 ? -1 : 1;
    const sin = Math.sin(racer.angle);
    const cos = Math.cos(racer.angle);
    return {
      x: racer.x + sin * PUDDLE_SEEN - cos * PUDDLE_DODGE * away,
      y: racer.y + cos * PUDDLE_SEEN + sin * PUDDLE_DODGE * away,
    };
  }

  /**
   * The point a healthy kart flees (`fleeFrom`, fleePoint's threat): behind it, away
   * from every infected kart in WARY's reach, the nearest weighing the most
   */
  private away(racer: Racer) {
    let vx = 0;
    let vy = 0;
    for (const other of this.host.active()) {
      if (other === racer || !this.infected.has(other)) {
        continue;
      }
      const dx = racer.x - other.x;
      const dy = racer.y - other.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < WARY) {
        const w = (WARY - d) / WARY / d;
        vx += dx * w;
        vy += dy * w;
      }
    }
    const length = Math.hypot(vx, vy) || 1;
    this.fleeFrom.x = racer.x - (vx / length) * 10;
    this.fleeFrom.y = racer.y - (vy / length) * 10;
  }

  /**
   * An AI's way now: a new one when its time is up or its side changed (drawn from
   * its own tastes; nothing allocated once it has one)
   */
  private mindOf(racer: Racer, now: number, infected: boolean): Mind {
    let mind = this.minds.get(racer);
    if (!mind) {
      mind = {
        way: "orbit",
        infected,
        until: -1,
        dir: Math.random() < 0.5 ? 1 : -1,
        goal: { x: 0, y: 0 },
        prey: null,
        turnAt: 0,
        anchorX: racer.x,
        anchorY: racer.y,
        anchorAt: now,
        cornered: 0,
        rhythm: RHYTHM_MIN + Math.random() * (RHYTHM_MAX - RHYTHM_MIN),
        daring: Math.random(),
        greed: Math.random(),
      };
      this.minds.set(racer, mind);
    }
    if (now < mind.until && mind.infected === infected) {
      return mind;
    }
    mind.infected = infected;
    mind.until = now + mind.rhythm * (0.6 + Math.random() * 0.8);
    mind.prey = null;
    const armed = racer.power !== null || racer.powerRollUntil > now;
    const roll = Math.random();
    if (infected) {
      // (hunting together mostly; another prey, a box for its potion now and then)
      const box = armed ? 0 : 0.05 + 0.15 * mind.greed;
      const other = 0.1 + 0.15 * mind.daring;
      if (roll < box) {
        mind.way = "box";
        mind.until = Math.min(mind.until, now + BOX_MOST);
        mind.until = Math.min(mind.until, now + BOX_MOST);
      } else if (roll < box + other) {
        mind.way = "other";
        mind.prey = this.otherPrey(racer);
        if (!mind.prey) {
          mind.way = "hunt";
        }
      } else {
        mind.way = "hunt";
      }
      return mind;
    }
    const box = armed ? 0 : 0.05 + 0.15 * mind.greed;
    const cross = 0.03 + 0.1 * mind.daring;
    if (roll < box) {
      mind.way = "box";
      mind.until = Math.min(mind.until, now + BOX_MOST);
    } else if (roll < box + cross) {
      // (to the point opposite, across the floor's middle)
      const { arena } = this.host;
      const dx = arena.x - racer.x;
      const dy = arena.y - racer.y;
      const length = Math.hypot(dx, dy) || 1;
      mind.way = "cross";
      mind.goal.x = arena.x + (dx / length) * arena.radius * CROSS_OUT;
      mind.goal.y = arena.y + (dy / length) * arena.radius * CROSS_OUT;
    } else if (Math.random() < ROAM_SHARE) {
      // (here and there on the floor)
      mind.way = "roam";
    } else {
      // (turning round the floor: one way or the other, as it likes)
      mind.way = "orbit";
      mind.dir = Math.random() < 0.5 ? 1 : -1;
    }
    return mind;
  }

  /** An AI hardly moving for long: another way, then carried back (ANCHOR_...) */
  private watch(racer: Racer, mind: Mind, now: number) {
    if (
      Math.hypot(racer.x - mind.anchorX, racer.y - mind.anchorY) > ANCHOR_RADIUS
    ) {
      mind.anchorX = racer.x;
      mind.anchorY = racer.y;
      mind.anchorAt = now;
      mind.cornered = 0;
      return;
    }
    if (now - mind.anchorAt < ANCHOR_TIME) {
      return;
    }
    mind.anchorAt = now;
    mind.until = now;
    mind.cornered++;
    if (mind.cornered >= CORNERED_MOST) {
      mind.cornered = 0;
      this.host.rescue?.(racer, now);
    }
  }

  /** A healthy kart in play */
  private chaseable(racer: Racer): boolean {
    return (
      racer.outAt < 0 &&
      !this.infected.has(racer) &&
      this.host.active().includes(racer)
    );
  }

  /** Another healthy kart than the nearest, drawn at random (none: null) */
  private otherPrey(racer: Racer): Racer | null {
    const nearest = this.nearest(racer, false);
    let count = 0;
    for (const other of this.host.active()) {
      if (other !== racer && other !== nearest && this.chaseable(other)) {
        count++;
      }
    }
    let pick = Math.floor(Math.random() * count);
    for (const other of this.host.active()) {
      if (
        other !== racer &&
        other !== nearest &&
        this.chaseable(other) &&
        pick-- === 0
      ) {
        return other;
      }
    }
    return null;
  }

  /** Where a prey will be when this one gets there: its way cut */
  private cut(racer: Racer, prey: Racer): Point {
    const dist = Math.hypot(prey.x - racer.x, prey.y - racer.y);
    const ticks = Math.min(CUT_MOST, dist / Math.max(0.5, racer.speed));
    return ahead(prey, ticks);
  }

  /** Round the floor's middle one way (dir) or the other, a little ahead */
  private orbit(racer: Racer, dir: 1 | -1): Point {
    const { arena } = this.host;
    const dx = racer.x - arena.x;
    const dy = racer.y - arena.y;
    const r = Math.min(
      arena.radius * ORBIT_OUT,
      Math.max(arena.radius * ORBIT_IN, Math.hypot(dx, dy))
    );
    const a = Math.atan2(dy, dx) + dir * ORBIT_STEP;
    return { x: arena.x + Math.cos(a) * r, y: arena.y + Math.sin(a) * r };
  }

  /**
   * The nearest box there for a kart with nothing in hand (none, or its hands full:
   * null); the boxes read once a tick
   */
  private boxFor(racer: Racer, now: number): Point | null {
    if (racer.power !== null || racer.powerRollUntil > now) {
      return null;
    }
    if (now !== this.boxesAt) {
      this.boxesAt = now;
      this.boxList = this.host.boxes?.(now) ?? [];
    }
    let best: Point | null = null;
    let bestDist = Infinity;
    for (const box of this.boxList) {
      const dist = Math.hypot(box.x - racer.x, box.y - racer.y);
      if (dist < bestDist) {
        best = box;
        bestDist = dist;
      }
    }
    return best;
  }

  /** The nearest kart in play infected (or healthy), none: null (nothing allocated) */
  private nearest(from: Racer, infected: boolean): Racer | null {
    let best: Racer | null = null;
    let bestDist = Infinity;
    for (const racer of this.host.active()) {
      if (racer === from || this.infected.has(racer) !== infected) {
        continue;
      }
      const dist = Math.hypot(racer.x - from.x, racer.y - from.y);
      if (dist < bestDist) {
        best = racer;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * The hunt's plan, once a tick: each infected AI's prey (the nearest healthy kart),
   * its rank among those after the same prey (the nearest first; the karts' order
   * between equals: the same on every run)
   */
  private plan(now: number) {
    if (now === this.planAt) {
      return;
    }
    this.planAt = now;
    const hunters = this.hunters;
    hunters.length = 0;
    for (const racer of this.host.active()) {
      if (racer.ai && this.infected.has(racer)) {
        hunters.push(racer);
        this.preyOf.set(racer, this.nearest(racer, false));
        // (its way now: only the ones hunting together share the roles)
        this.mindOf(racer, now, true);
      }
    }
    // (index loops: nothing allocated a tick)
    for (let i = 0; i < hunters.length; i++) {
      const hunter = hunters[i];
      const prey = this.preyOf.get(hunter);
      let rank = 0;
      if (prey) {
        const dist = Math.hypot(hunter.x - prey.x, hunter.y - prey.y);
        // eslint-disable-next-line unicorn/no-for-loop
        for (let j = 0; j < hunters.length; j++) {
          const other = hunters[j];
          if (
            j === i ||
            this.preyOf.get(other) !== prey ||
            this.minds.get(other)?.way !== "hunt"
          ) {
            continue;
          }
          const d = Math.hypot(other.x - prey.x, other.y - prey.y);
          if (d < dist || (d === dist && j < i)) {
            rank++;
          }
        }
      }
      this.rankOf.set(hunter, rank);
    }
  }

  /** Where a hunter of this rank goes after its prey (see LEAD...STRIKE) */
  private hunt(racer: Racer, prey: Racer, rank: number): Point {
    const dist = Math.hypot(prey.x - racer.x, prey.y - racer.y);
    if (rank === 0 || dist < STRIKE) {
      return ahead(prey, LEAD);
    }
    if (rank === 1) {
      return this.cut(racer, prey);
    }
    if (rank === 2) {
      // (from the middle's side: the prey pushed toward the dome's wall)
      const { arena } = this.host;
      const dx = arena.x - prey.x;
      const dy = arena.y - prey.y;
      const length = Math.hypot(dx, dy);
      if (length > HERD) {
        return {
          x: prey.x + (dx / length) * HERD,
          y: prey.y + (dy / length) * HERD,
        };
      }
      return ahead(prey, LEAD);
    }
    // (from its sides, the one then the other, a little ahead of it)
    const side = rank % 2 === 0 ? 1 : -1;
    const sin = Math.sin(prey.angle);
    const cos = Math.cos(prey.angle);
    return {
      x: prey.x + sin * LEAD + cos * FLANK * side,
      y: prey.y + cos * LEAD - sin * FLANK * side,
    };
  }

  private roam(racer: Racer, now: number): Point {
    let wander = this.wander.get(racer);
    if (
      !wander ||
      now > wander.until ||
      Math.hypot(wander.point.x - racer.x, wander.point.y - racer.y) < 12
    ) {
      wander = {
        point: randomPoint(this.host.arena, 0.75),
        until: now + WANDER_TIME,
      };
      this.wander.set(racer, wander);
    }
    return wander.point;
  }

  minimapColor(racer: Racer): string | null {
    return this.infected.has(racer) ? VIRUS_COLOR : null;
  }

  status(): string | null {
    const left = this.healthy().length;
    if (this.infected.has(this.host.player)) {
      return `Contaminé ! Plus que ${left} survivant${left > 1 ? "s" : ""}`;
    }
    return `${left} survivant${left > 1 ? "s" : ""} · évite le vert !`;
  }

  hud(now: number): VirusHud {
    return {
      game: "virus",
      infected: this.infected.has(this.host.player),
      healthy: this.healthy().length,
      total: this.host.racers.length,
      byPotion: this.byPotion.has(this.host.player),
      potion:
        this.infected.has(this.host.player) &&
        this.host.player.power === "potion" &&
        this.host.player.powerRollUntil <= now,
    };
  }

  /** A bubble over the infected karts in play (not the player's) */
  markers(): ArenaMarker[] {
    return this.host
      .active()
      .filter((racer) => racer !== this.host.player && this.infected.has(racer))
      .map((racer) => ({
        kind: "virus" as const,
        x: racer.x,
        y: racer.y,
        z: OVER_KART,
        label: "",
      }));
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: this.infected.has(racer) ? "contaminé" : "sain",
      color: this.infected.has(racer) ? VIRUS_COLOR : undefined,
    }));
  }

  /** Everyone infected */
  over(): boolean {
    return this.infected.size > 0 && this.healthy().length === 0;
  }

  /** The healthy first, then the last infected first */
  private ranking(): Racer[] {
    return [...this.host.racers].sort(
      (a, b) =>
        (this.infected.get(b) ?? Infinity) - (this.infected.get(a) ?? Infinity)
    );
  }

  outcome(timeUp: boolean): ArenaOutcome {
    const playerInfected = this.infected.has(this.host.player);
    let title = "Contaminé…";
    if (!timeUp || this.healthy().length === 0) {
      title = "Victoire des contaminés !";
    } else if (playerInfected) {
      title = "Les survivants l'emportent";
    } else {
      title = "Tu as survécu !";
    }
    const scores = new Map(
      this.host.racers.map((racer) => {
        const at = this.infected.get(racer);
        return [racer, at === undefined ? "Sain" : formatTime(at)];
      })
    );
    const facts = new Map(
      this.host.racers.map((racer) => [
        racer,
        {
          infectedAt: this.infected.get(racer),
          patientZero: racer === this.first,
          infections: this.spread.get(racer) ?? 0,
          ...(this.potions.has(racer)
            ? { potions: this.potions.get(racer) }
            : {}),
          ...(this.byPotion.has(racer) ? { byPotion: true } : {}),
        },
      ])
    );
    return {
      title,
      ranking: this.ranking(),
      scores,
      facts,
      stat: this.dodged,
    };
  }

  /**
   * The contaminated (when: ms of the game), patient zero, each one's contaminations,
   * those by its potions; the karts contaminated by a potion
   */
  snapshot(link: ArenaSyncLink): unknown {
    const potion = new Map<Racer, number>();
    for (const racer of this.byPotion) {
      potion.set(racer, 1);
    }
    return {
      i: sentCounts(link, this.infected),
      z: sentKart(link, this.first),
      s: sentCounts(link, this.spread),
      p: sentCounts(link, this.potions),
      b: sentCounts(link, potion),
    };
  }

  follow(value: unknown, link: ArenaSyncLink, now: number) {
    const state = stateOf(value);
    const infected = readCounts(link, state?.["i"]);
    const spread = readCounts(link, state?.["s"]);
    if (!state || !infected || !spread) {
      return;
    }
    for (const [racer, at] of infected) {
      if (isNumber(at) && !this.infected.has(racer)) {
        this.infected.set(racer, at);
        this.shown(racer, now);
      }
    }
    this.first = readKart(link, state["z"]);
    this.spread.clear();
    for (const [racer, count] of spread) {
      this.spread.set(racer, count);
    }
    // (the potions': none from a host without)
    const potions = readCounts(link, state["p"]);
    const byPotion = readCounts(link, state["b"]);
    if (potions && byPotion) {
      this.potions.clear();
      for (const [racer, count] of potions) {
        this.potions.set(racer, count);
      }
      for (const racer of byPotion.keys()) {
        this.byPotion.add(racer);
      }
    }
  }

  shift(_pausedAt: number, waited: number) {
    this.dripAt += waited;
    this.planAt = -1;
    this.boxesAt = -1;
    for (const mind of this.minds.values()) {
      mind.until += waited;
      mind.turnAt += waited;
      mind.anchorAt += waited;
    }
    shiftWander(this.wander, waited);
    this.puffs.shift(waited);
  }

  /** The green ring under the contaminated, their slime */
  samples(): Object3D[] {
    return [this.rings.sample(), ...this.puffs.samples()];
  }

  dispose() {
    this.rings.dispose();
    this.puffs.dispose();
  }
}
