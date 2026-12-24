import { Point } from "../../models/point";
import type { DiveWater } from "../progression/dive";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import { CUE_TIME, EARLY, GroundWave, LATE } from "./ground-wave";
import { around } from "./kraken-cove";
import {
  DEEP_EDGE,
  KrakenSea,
  RAMP_TIP,
  Ramp,
  SURGE_SPEED,
  Surge,
  surgeRadius,
  surgeShare,
} from "./kraken-sea";
import { keepInside } from "./sand-serpent";

/**
 * Le Kraken (le boss de la côte de basalte), pur : aucun dessin (kraken-view.ts dessine
 * ce qu'il dit), testé dans kraken.spec.ts et kraken-sim.spec.ts. Son eau : kraken-sea.ts.
 *
 * Il tient le milieu de l'arène, en pleine mer ; le kart flotte (bouées prêtées).
 * Phase 1, « les bras » : des bulles dessinent une bande, le tentacule se dresse puis
 * s'abat ; couché, il sert de RAMPE. Phase 2, « l'encre » : des jets annoncés, qui
 * aveuglent et laissent des flaques glissantes, et des tonneaux lancés. Phase 3, « la
 * houle » : des vagues géantes à sauter (ou à prendre par leur ouverture) et des
 * épaves. Phase 4 : le grand TOURBILLON, deux bras qui le balaient. Phase 5, « sous la
 * mer » : il entraîne le kart au fond (plongée prêtée, de l'air dans les cheminées de
 * bulles) ; des bras jaillissent du sable, son encre dérive, il charge et s'assomme.
 *
 * Il ne se blesse qu'à l'ŒIL, quand il l'ouvre : un objet, ou un saut depuis un
 * tentacule qui passe dessus (le double). Un coup ne fait jamais franchir plus d'un cran.
 *
 * Distances en px de la carte, temps en ms, hauteurs en px au-dessus de l'eau (du fond
 * sous la mer). Angles en rad, vers (sin, cos).
 */

export const KRAKEN_HP = 16;
/** Ses crans : 4, 3, 3, 3 et 3 points de vie par phase */
export const KRAKEN_NOTCHES: readonly number[] = [12, 9, 6, 3].map(
  (hp) => hp / KRAKEN_HP
);
export const EYE_DAMAGE = 1;
export const ROCK_DAMAGE = 2;
export const STOMP_DAMAGE = 2;
/** Un saut qui passe à cette distance de son œil ouvert le frappe (px) */
export const STOMP_REACH = 44;

/** Sa tête : son rayon, sa hauteur hors de l'eau, la hauteur de son œil */
export const HEAD_RADIUS = 30;
export const HEAD_HEIGHT = 46;
export const EYE_Z = 23;
/** Il guette, la tête à demi sortie (part de sa hauteur) */
const HEAD_LOW = 0.42;

// ---- Ses tentacules ----

/** La bande où il s'abat : sa demi-largeur (px), du milieu (px) */
export const SLAM_HALF = 12;
export const SLAM_FROM = 46;
export const SLAM_TO = RAMP_TIP + 12;
/** Il s'abat en ce temps, reste couché, replonge (ms) */
export const SLAM_FALL = 190;
export const SLAM_LIE = 7200;
export const SLAM_SINK = 900;
/** L'écart entre deux tentacules d'une même frappe : toujours de quoi passer (rad) */
export const SLAM_APART = 1.15;
export const ARMS = 8;

export interface KrakenArm {
  angle: number;
  /** Annoncé (les bulles), il s'abat, il replonge */
  from: number;
  slam: number;
  until: number;
  landed: boolean;
}

// ---- Son œil ----

export const EYE_RISE = 800;
/** Deux objets au plus par ouverture */
const EYE_HITS = 2;

// ---- L'encre ----

export const JET_HALF = 11;
export const JET_FROM = HEAD_RADIUS + 8;
/** Le jet dure ce temps (ms) ; l'écart entre deux jets d'une salve (ms, rad) */
export const JET_TIME = 420;
const JET_EVERY = 420;
export const JET_APART = 0.52;
/** L'encre sur l'écran (ms) ; ses flaques : leur rayon, leur durée, leur place */
export const INK_TIME = 3200;
export const POOL_RADIUS = 14;
export const POOL_TIME = 7500;
export const POOL_MAX = 18;
const POOLS_AT = [95, 150, 222] as const;

export interface KrakenJet {
  angle: number;
  from: number;
  at: number;
  done: boolean;
}

export interface KrakenPool extends Point {
  at: number;
  until: number;
}

// ---- Les épaves et les tonneaux ----

export const THROW_FLIGHT = 1500;
export const THROW_TOP = 85;
export const BARREL_RADIUS = 13;
export const WRECK_RADIUS = 27;
/** Entre deux cercles, un kart passe toujours (px) */
export const THROW_APART = 14;
export const THROWS_MAX = 7;

export interface KrakenThrow extends Point {
  from: number;
  at: number;
  r: number;
  wreck: boolean;
}

// ---- La houle, le tourbillon ----

export const SURGE_WARN = 1100;
export const SURGE_EVERY = 2300;
export const WHIRL_WARN = 2200;
export const WHIRL_TIME = 11_500;
const WHIRL_CLOSE = 1100;
/** Dans le tourbillon, l'œil s'ouvre après ce temps, et pour ce temps (ms) */
export const WHIRL_EYE_AT = 4200;
/** Avalé : trop près du milieu (px), recraché (px) */
export const SWALLOW = HEAD_RADIUS + 9;
export const SPIT_BACK = 60;
/** Ses deux bras qui balaient : de/jusqu'où (px), leur demi-épaisseur, leur allure (rad/ms) */
export const SWEEP_FROM = 45;
export const SWEEP_TO = 200;
export const SWEEP_HALF = 7;
export const SWEEP_SPEED = 0.000_55;
export const SWEEPS = 2;

// ---- Sous la mer ----

/** Il l'entraîne : tout ce temps, l'écran voilé quand le kart passe dessous (ms) */
export const PLUNGE_TIME = 3000;
export const PLUNGE_AT = 1600;
export const SPIKE_WARN = 1250;
export const SPIKE_TIME = 1900;
export const SPIKE_RADIUS = 15;
const SPIKES = 5;
export const CLOUD_TIME = 6500;
export const CLOUD_RADIUS = 27;
const CLOUDS = 3;
const CLOUD_SPEED = 0.024;
/** Sa charge : l'annonce, son allure (px par ms), sa demi-largeur, sa hauteur (px) */
export const DASH_WARN = 1350;
export const DASH_SPEED = 0.25;
export const DASH_HALF = 25;
export const DASH_TOP = 52;
/** Assommé contre le bord, l'œil ouvert ; il revient au milieu */
export const STUN_TIME = 5000;
const BACK_SPEED = 0.085;
/** Le bord où il s'assomme (px en deçà de l'arène) */
const DASH_EDGE = DEEP_EDGE + HEAD_RADIUS;
/** L'air : ce que dure une réserve pleine, ce qu'il faut pour la refaire, à vide un cœur tous les */
export const AIR_TIME = 36_000;
export const AIR_REFILL = 1200;
export const AIR_BURN = 4000;
/** La jauge clignote et la bulle le dit sous cette part */
const AIR_LOW = 0.3;

export const DEATH_TIME = 2600;
const SAFE_TIME = 650;
const FIRST_MOVE = 1500;
const PHASE_PAUSE = 1900;
const BUBBLE_SHOWN = 3000;
const TICK = 1000 / 60;

export type KrakenMove =
  | "slam"
  | "eye"
  | "ink"
  | "throw"
  | "surge"
  | "whirl"
  | "spikes"
  | "cloud"
  | "dash";

export interface KrakenPhase {
  /** L'annonce d'un tentacule, d'un jet (ms), la pause entre deux coups */
  warn: number;
  wait: number;
  /** Ses tentacules, ses jets, ses tonneaux par coup ; une épave avec eux */
  arms: number;
  jets: number;
  barrels: number;
  wreck: boolean;
  /** L'œil reste ouvert (ms) */
  eye: number;
  cycle: readonly KrakenMove[];
}

export const KRAKEN_PHASES: readonly KrakenPhase[] = [
  {
    warn: 1500,
    wait: 900,
    arms: 2,
    jets: 0,
    barrels: 0,
    wreck: false,
    eye: 5200,
    cycle: ["slam", "eye"],
  },
  {
    warn: 1350,
    wait: 800,
    arms: 2,
    jets: 3,
    barrels: 4,
    wreck: false,
    eye: 4800,
    cycle: ["ink", "eye", "slam", "throw", "eye"],
  },
  {
    warn: 1250,
    wait: 800,
    arms: 3,
    jets: 3,
    barrels: 3,
    wreck: true,
    eye: 4600,
    cycle: ["surge", "eye", "slam", "throw", "eye"],
  },
  {
    warn: 1200,
    wait: 900,
    arms: 3,
    jets: 3,
    barrels: 4,
    wreck: true,
    eye: 4400,
    cycle: ["whirl", "slam", "eye", "throw"],
  },
  {
    warn: 1200,
    wait: 900,
    arms: 0,
    jets: 0,
    barrels: 0,
    wreck: false,
    eye: 0,
    cycle: ["spikes", "dash", "cloud", "dash"],
  },
];

export type KrakenState =
  | "wait"
  | "slam"
  | "eye"
  | "ink"
  | "throw"
  | "surge"
  | "whirl"
  | "phase"
  | "plunge"
  | "spikes"
  | "cloud"
  | "aim"
  | "dash"
  | "stunned"
  | "back"
  | "dead";

export interface KrakenSpike extends Point {
  from: number;
  at: number;
  until: number;
  done: boolean;
}

export interface KrakenCloud extends Point {
  from: number;
  until: number;
  vx: number;
  vy: number;
}

export interface KrakenEvents extends BossEvents {
  /** Des bulles annoncent un tentacule ; il s'abat (où) */
  bubbling: boolean;
  slammed: Point | null;
  /** Son œil s'ouvre ; un saut le frappe ; il est touché ; un objet ricoche */
  eyed: boolean;
  stomped: boolean;
  hurt: boolean;
  parried: boolean;
  /** Il vise à l'encre ; un jet part ; le kart est aveuglé */
  inking: boolean;
  squirted: boolean;
  blinded: boolean;
  thrown: boolean;
  splashed: Point | null;
  /** Une vague part, le tourbillon s'ouvre */
  surged: boolean;
  whirled: boolean;
  phaseUp: boolean;
  /** Il entraîne le kart ; le kart passe sous l'eau */
  plunging: boolean;
  dived: boolean;
  spiked: boolean;
  aimed: boolean;
  dashed: boolean;
  crashed: boolean;
  breathed: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.sea.<id>) */
export const SEA_BUBBLES = {
  floats: "Bouées prêtées : tu flottes !",
  slam: "Des bulles en ligne : un tentacule va s'abattre !",
  ramp: "Tentacule couché = rampe ! Saute sur son œil",
  eye: "Il ouvre l'œil : tire !",
  parry: "Sa peau est trop dure : vise son œil ouvert",
  ink: "Jets d'encre : sors des bandes noires !",
  throw: "Ombres sur l'eau : ça va tomber !",
  surge: "Vague géante : saute, ou passe par l'ouverture !",
  whirl: "Le tourbillon ! Reste au large et saute ses bras",
  plunge: "Il t'entraîne sous la mer…",
  dive: "Plongée prêtée : SAUT gardé pour monter",
  spikes: "Le sable bouillonne : des bras vont jaillir !",
  dash: "Il va charger : écarte-toi, il s'assommera !",
  air: "Plus d'air ! Passe dans une colonne de bulles",
} as const;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const share = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => t * t * (3 - 2 * t);

export class Kraken implements BossFoe {
  hp = KRAKEN_HP;
  readonly maxHp = KRAKEN_HP;
  readonly phases = KRAKEN_PHASES.length;
  readonly notches = KRAKEN_NOTCHES;
  state: KrakenState = "wait";
  x: number;
  y: number;
  /** Où il regarde */
  facing: number;
  since: number;
  until: number;
  /** De combien sa tête est sortie, son œil ouvert (0..1) */
  head = 0;
  lid = 0;
  readonly arms: KrakenArm[] = [];
  readonly jets: KrakenJet[] = [];
  readonly pools: KrakenPool[] = [];
  readonly throws: KrakenThrow[] = [];
  readonly spikes: KrakenSpike[] = [];
  readonly clouds: KrakenCloud[] = [];
  /** Le tourbillon : l'angle de son premier bras */
  sweep = 0;
  /** Sa charge : d'où, où il s'assomme */
  dashFrom: Point;
  dashTo: Point;
  /** L'air du kart (0..1) ; aveuglé jusqu'à */
  air = 1;
  inkedUntil = -Infinity;
  hurtAt = -Infinity;
  parriedAt = -Infinity;
  readonly sea: KrakenSea;

  private readonly fronts = new Map<Surge, GroundWave>();
  private surgesLeft = 0;
  private step = 0;
  private shownPhase = 0;
  private hits = 0;
  private safeUntil = -Infinity;
  private struckNow = false;
  private parriedNow = false;
  private stompDone = false;
  private sweptUntil = -Infinity;
  private burnAt = Infinity;
  /** Le kart hors de l'eau pour la dernière fois ; les bras du tourbillon près de lui */
  private liftedAt = -Infinity;
  private readonly sweeps = Array.from({ length: SWEEPS }, () => ({
    across: Number.NaN,
    crossedAt: -1,
  }));
  private last = -1;
  /** Vers où va le kart (rad), son virage */
  private heading = Number.NaN;
  private turning = 0;
  private breathing = false;
  /** La cheminée de bulles la plus proche du kart */
  private vent: Point;
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & { radius: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.x = arena.x;
    this.y = arena.y;
    this.dashFrom = { x: arena.x, y: arena.y };
    this.dashTo = { x: arena.x, y: arena.y };
    this.facing = 0;
    this.since = start;
    this.until = start + FIRST_MOVE;
    this.sea = new KrakenSea(arena);
    this.vent = this.sea.vents[0];
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  private get info(): KrakenPhase {
    return KRAKEN_PHASES[this.shownPhase];
  }

  /** Le kart est sous l'eau : l'eau où il plonge (null : en surface) */
  get deep(): DiveWater | null {
    return this.sea.deep ? this.sea.water : null;
  }

  get clock(): number {
    return this.last;
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** L'encre couvre l'écran */
  inked(now: number): boolean {
    return now < this.inkedUntil;
  }

  /** Il entraîne le kart : le voile de la descente */
  get plunging(): boolean {
    return this.state === "plunge";
  }

  /** De combien un tentacule est dressé (0..1), abattu (0..1), replongé (0..1) */
  armPose(
    arm: KrakenArm,
    now: number
  ): [up: number, down: number, sunk: number] {
    return [
      ease(share((now - arm.from) / (arm.slam - arm.from) / 0.8 - 0.25)),
      share((now - arm.slam) / SLAM_FALL),
      ease(share((now - arm.until) / SLAM_SINK)),
    ];
  }

  /** Un tonneau, une épave maintenant : où, à quelle hauteur */
  throwAt(one: KrakenThrow, now: number): Point & { z: number } {
    const t = share((now - one.from) / (one.at - one.from));
    return {
      x: this.arena.x + (one.x - this.arena.x) * t,
      y: this.arena.y + (one.y - this.arena.y) * t,
      z: 34 * (1 - t) + 4 * THROW_TOP * t * (1 - t),
    };
  }

  // ---- Ce que les objets voient (BossFoe) ----

  weak(now: number): boolean {
    if (this.hp <= 0 || now < this.safeUntil || this.hits >= EYE_HITS) {
      return false;
    }
    if (this.state === "eye") {
      return now - this.since >= EYE_RISE;
    }
    if (this.state === "whirl") {
      const age = now - this.since;
      return age >= WHIRL_EYE_AT && now < this.until - WHIRL_CLOSE;
    }
    return this.state === "stunned";
  }

  private eyeAt(): Point & { z: number } {
    const out = around(this, this.facing, HEAD_RADIUS * 0.75);
    return {
      ...out,
      z: EYE_Z * (this.sea.deep ? 1 : Math.max(0.3, this.head)),
    };
  }

  target(): BossTarget | null {
    if (this.hp <= 0 || this.plunging) {
      return null;
    }
    return { ...this.eyeAt(), radius: 13 };
  }

  reached(x: number, y: number, radius: number): boolean {
    return (
      !this.plunging &&
      Math.hypot(this.x - x, this.y - y) < radius + HEAD_RADIUS
    );
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    const top = HEAD_HEIGHT * (this.sea.deep ? 1 : this.head);
    return (
      !this.plunging &&
      z < top + radius &&
      Math.hypot(this.x - x, this.y - y) < HEAD_RADIUS + radius
    );
  }

  struckBy(kind: "missile" | "rock", now: number): boolean {
    if (this.hp <= 0 || now < this.safeUntil) {
      return false;
    }
    if (!this.weak(now)) {
      this.parriedAt = now;
      this.parriedNow = true;
      this.tell("parry", now);
      return false;
    }
    this.wound(kind === "rock" ? ROCK_DAMAGE : EYE_DAMAGE, now);
    return true;
  }

  /** Touché à l'œil : jamais au-delà du cran suivant */
  private wound(damage: number, now: number) {
    const notch = this.notches[this.phase];
    const floor = notch === undefined ? 0 : Math.round(notch * this.maxHp);
    this.hp = Math.max(floor, this.hp - damage);
    this.hurtAt = now;
    this.safeUntil = now + SAFE_TIME;
    this.hits++;
    this.struckNow = true;
    // (le cran franchi, ou ses deux coups pris : il referme l'œil)
    if (this.hp === floor || this.hits >= EYE_HITS) {
      this.until = Math.min(
        this.until,
        now + (this.state === "whirl" ? WHIRL_CLOSE : 350)
      );
    }
  }

  anchor(): (Point & { z: number }) | null {
    return {
      x: this.x,
      y: this.y,
      z: HEAD_HEIGHT * (this.sea.deep ? 1 : Math.max(0.5, this.head)) + 10,
    };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  radarMarks(now: number): BossRadarMarks {
    let warning: Point | null = null;
    const arm = this.arms.find((one) => now < one.slam);
    const one = this.throws.find((thrown) => thrown.wreck) ?? this.throws[0];
    if (arm) {
      warning = around(this.arena, arm.angle, (SLAM_FROM + SLAM_TO) / 2);
    } else if (one) {
      warning = one;
    } else if (this.state === "aim") {
      warning = this.dashTo;
    } else if (this.sea.deep && this.air < AIR_LOW) {
      // (à court d'air : la cheminée la plus proche)
      warning = this.vent;
    }
    return { body: { x: this.x, y: this.y }, warning };
  }

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.safeUntil += waited;
    this.hurtAt += waited;
    this.parriedAt += waited;
    this.inkedUntil += waited;
    this.sweptUntil += waited;
    this.burnAt += waited;
    this.liftedAt += waited;
    for (const sweep of this.sweeps) {
      if (sweep.crossedAt >= 0) {
        sweep.crossedAt += waited;
      }
    }
    if (this.last >= 0) {
      this.last += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
    this.sea.shift(waited);
    for (const front of this.fronts.values()) {
      front.shift(waited);
    }
    for (const arm of this.arms) {
      arm.from += waited;
      arm.slam += waited;
      arm.until += waited;
    }
    for (const one of [...this.jets, ...this.throws]) {
      one.from += waited;
      one.at += waited;
    }
    for (const pool of this.pools) {
      pool.at += waited;
      pool.until += waited;
    }
    for (const spike of this.spikes) {
      spike.from += waited;
      spike.at += waited;
      spike.until += waited;
    }
    for (const cloud of this.clouds) {
      cloud.from += waited;
      cloud.until += waited;
    }
  }

  // ---- Un pas ----

  tick(now: number, prey: BossPrey): KrakenEvents {
    const events: KrakenEvents = {
      heavy: false,
      rock: false,
      died: false,
      knock: null,
      push: null,
      slip: false,
      jump: false,
      burn: false,
      bubbling: false,
      slammed: null,
      eyed: false,
      stomped: false,
      hurt: false,
      parried: this.parriedNow,
      inking: false,
      squirted: false,
      blinded: false,
      thrown: false,
      splashed: null,
      surged: false,
      whirled: false,
      phaseUp: false,
      plunging: false,
      dived: false,
      spiked: false,
      aimed: false,
      dashed: false,
      crashed: false,
      breathed: false,
    };
    this.parriedNow = false;
    const dt = this.last < 0 ? TICK : Math.min(100, now - this.last);
    this.last = now;
    this.sea.tick(now);
    this.pose(now, dt);
    this.follow(prey);
    if (this.state === "dead") {
      this.sea.whirl = Math.max(0, this.sea.whirl - dt / 900);
      this.stepArms(now, prey, events);
      return events;
    }
    if (this.hp <= 0) {
      this.clear(now);
      this.enter("dead", now, DEATH_TIME);
      events.died = true;
      return events;
    }
    this.stomp(now, prey);
    events.stomped = this.stompDone && this.struckNow;
    events.hurt = this.struckNow;
    this.struckNow = false;
    this.stepArms(now, prey, events);
    this.stepJets(now, prey, events);
    this.stepPools(now, prey, events);
    this.stepThrows(now, prey, events);
    this.stepSurges(now, dt, prey, events);
    this.stepSpikes(now, prey, events);
    this.stepClouds(now, dt, prey, events);
    this.stepAir(now, dt, prey, events);
    this.stepState(now, dt, prey, events);
    this.lean(prey, events);
    return events;
  }

  private stepState(
    now: number,
    dt: number,
    prey: BossPrey,
    events: KrakenEvents
  ) {
    const done = now >= this.until;
    switch (this.state) {
      case "wait": {
        this.look(prey, dt, 0.0024);
        if (done) {
          this.next(now, prey, events);
        }
        return;
      }
      case "eye": {
        this.look(prey, dt, 0.0018);
        break;
      }
      case "surge": {
        this.look(prey, dt, 0.0016);
        this.launchSurges(now, events);
        break;
      }
      case "whirl": {
        this.look(prey, dt, 0.0013);
        this.stepWhirl(now, dt, prey, events);
        break;
      }
      case "plunge": {
        this.stepPlunge(now, events);
        break;
      }
      case "aim": {
        this.look(this.dashTo, dt, 0.006);
        if (done) {
          const far = Math.hypot(
            this.dashTo.x - this.x,
            this.dashTo.y - this.y
          );
          this.dashFrom = { x: this.x, y: this.y };
          this.enter("dash", now, Math.max(200, far / DASH_SPEED));
          events.dashed = true;
          return;
        }
        break;
      }
      case "dash": {
        this.dash(now, prey, events);
        if (done) {
          this.hits = 0;
          this.enter("stunned", now, STUN_TIME);
          events.crashed = true;
          events.eyed = true;
          this.tell("eye", now);
          return;
        }
        break;
      }
      case "stunned": {
        this.look(prey, dt, 0.004);
        break;
      }
      case "back": {
        this.look(this.arena, dt, 0.004);
        const dx = this.arena.x - this.x;
        const dy = this.arena.y - this.y;
        const far = Math.hypot(dx, dy) || 1;
        const go = Math.min(far, BACK_SPEED * dt);
        this.x += (dx / far) * go;
        this.y += (dy / far) * go;
        break;
      }
      default: {
        this.look(prey, dt, 0.0018);
      }
    }
    if (done) {
      this.settle(now, prey, events);
    }
  }

  private enter(state: KrakenState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  /** Un coup fini : un cran franchi, il gronde ; sinon il souffle */
  private settle(now: number, prey: BossPrey, events: KrakenEvents) {
    if (this.phase > this.shownPhase) {
      this.shownPhase = this.phase;
      this.step = 0;
      this.hits = 0;
      this.clear(now);
      events.phaseUp = true;
      if (this.shownPhase === 4) {
        this.enter("plunge", now, PLUNGE_TIME);
        this.tell("plunge", now);
        events.plunging = true;
      } else {
        this.enter("phase", now, PHASE_PAUSE);
      }
      return;
    }
    if (this.state === "stunned") {
      this.enter("back", now, 0);
      const far = Math.hypot(this.arena.x - this.x, this.arena.y - this.y);
      this.until = now + far / BACK_SPEED;
      return;
    }
    // (l'œil vient aussitôt après les tentacules : ils sont encore couchés)
    const next = this.info.cycle[this.step % this.info.cycle.length];
    if (next === "eye" && this.state === "slam") {
      this.next(now, prey, events);
      return;
    }
    this.enter("wait", now, this.info.wait);
  }

  private next(now: number, prey: BossPrey, events: KrakenEvents) {
    // (la phase avancée par le débogage : son cycle repris du début)
    if (this.phase > this.shownPhase) {
      this.settle(now, prey, events);
      return;
    }
    const { cycle, warn, arms, jets, eye, wait } = this.info;
    const move = cycle[this.step++ % cycle.length];
    switch (move) {
      case "slam": {
        this.callArms(now, prey, arms, warn);
        this.enter("slam", now, warn + SLAM_FALL + 250);
        this.tell("slam", now);
        events.bubbling = true;
        break;
      }
      case "eye": {
        this.hits = 0;
        this.enter("eye", now, EYE_RISE + eye);
        this.tell(this.arms.length > 0 ? "ramp" : "eye", now);
        events.eyed = true;
        break;
      }
      case "ink": {
        this.callJets(now, prey, jets, warn);
        this.enter("ink", now, warn + jets * JET_EVERY + JET_TIME);
        this.tell("ink", now);
        events.inking = true;
        break;
      }
      case "throw": {
        this.callThrows(now, prey);
        this.enter("throw", now, THROW_FLIGHT + 300);
        this.tell("throw", now);
        events.thrown = true;
        break;
      }
      case "surge": {
        this.surgesLeft = 2;
        this.enter("surge", now, SURGE_WARN + SURGE_EVERY * 2);
        this.tell("surge", now);
        break;
      }
      case "whirl": {
        this.hits = 0;
        this.sweep = this.angleOf(prey) + Math.PI / 2;
        this.enter("whirl", now, WHIRL_WARN + WHIRL_TIME);
        this.tell("whirl", now);
        events.whirled = true;
        break;
      }
      case "spikes": {
        this.callSpikes(now, prey);
        this.enter("spikes", now, SPIKE_WARN + 700);
        this.tell("spikes", now);
        events.bubbling = true;
        break;
      }
      case "cloud": {
        this.callClouds(now, prey);
        this.enter("cloud", now, 900);
        events.squirted = true;
        break;
      }
      case "dash": {
        this.aim(prey);
        this.enter("aim", now, DASH_WARN);
        this.tell("dash", now);
        events.aimed = true;
        break;
      }
      default: {
        this.enter("wait", now, wait);
      }
    }
  }

  /** Ses coups en cours retirés ; ses tentacules replongent */
  private clear(now: number) {
    for (const arm of this.arms) {
      arm.until = Math.min(arm.until, now);
      arm.landed = true;
    }
    this.jets.length = this.throws.length = this.pools.length = 0;
    this.spikes.length = this.clouds.length = 0;
    this.sea.surges.length = 0;
    this.fronts.clear();
    this.surgesLeft = 0;
  }

  // ---- Sa tête, son œil ----

  private pose(now: number, dt: number) {
    const open = this.weak(now) || (this.hurtAt > now - 220 && this.hp > 0);
    let head = HEAD_LOW;
    switch (this.state) {
      case "eye":
      case "phase":
      case "ink":
      case "throw":
      case "surge": {
        head = 1;
        break;
      }
      case "whirl": {
        head = now - this.since > WHIRL_EYE_AT - 900 ? 1 : 0.55;
        break;
      }
      case "plunge": {
        head = this.sea.deep ? 1 : 0;
        break;
      }
      case "dead": {
        head = 0;
        break;
      }
      default: {
        head = this.sea.deep ? 1 : HEAD_LOW;
      }
    }
    this.head += (head - this.head) * (1 - Math.exp(-dt / 260));
    this.lid += ((open ? 1 : 0) - this.lid) * (1 - Math.exp(-dt / 90));
  }

  /** Un saut (d'une rampe, d'une crête) qui passe sur son œil ouvert */
  private stomp(now: number, prey: BossPrey) {
    if (!prey.airborne) {
      this.stompDone = false;
      return;
    }
    if (
      !this.stompDone &&
      !this.sea.deep &&
      this.weak(now) &&
      Math.hypot(prey.x - this.x, prey.y - this.y) < STOMP_REACH
    ) {
      this.stompDone = true;
      this.wound(STOMP_DAMAGE, now);
    }
  }

  // ---- Les tentacules ----

  private angleOf(point: Point): number {
    return Math.atan2(point.x - this.arena.x, point.y - this.arena.y);
  }

  /** Où sera le kart dans `time` ms (sa vitesse et son virage gardés), dans l'arène */
  private ahead(prey: BossPrey, time: number, keep = 20): Point {
    const ticks = time / TICK;
    const speed = Math.hypot(prey.vx, prey.vy);
    if (speed < 0.05) {
      return keepInside({ x: prey.x, y: prey.y }, this.arena, keep);
    }
    // (l'arc : sa corde, tournée de la moitié de son virage)
    const turn = Math.max(-2, Math.min(2, this.turning * ticks)) / 2;
    const chord =
      speed * ticks * (Math.abs(turn) < 1e-3 ? 1 : Math.sin(turn) / turn);
    const way = Math.atan2(prey.vx, prey.vy) + turn;
    return keepInside(
      {
        x: prey.x + Math.sin(way) * chord,
        y: prey.y + Math.cos(way) * chord,
      },
      this.arena,
      keep
    );
  }

  /** Son virage, lissé (rad par pas) : il vise là où la courbe le mène */
  private follow(prey: BossPrey) {
    const speed = Math.hypot(prey.vx, prey.vy);
    const way = speed > 0.3 ? Math.atan2(prey.vx, prey.vy) : Number.NaN;
    const turn = wrap(way - this.heading);
    this.turning +=
      ((Number.isFinite(turn) ? Math.max(-0.06, Math.min(0.06, turn)) : 0) -
        this.turning) *
      0.08;
    this.heading = way;
  }

  /** Le premier là où sera le kart, les autres à côté, toujours écartés */
  private callArms(now: number, prey: BossPrey, count: number, warn: number) {
    const first = this.angleOf(this.ahead(prey, warn));
    const side = this.random() < 0.5 ? -1 : 1;
    for (let k = 0; k < count && this.arms.length < ARMS; k++) {
      const off = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * side;
      const slam = now + warn + k * 160;
      this.arms.push({
        angle: wrap(first + off * (SLAM_APART + this.random() * 0.25)),
        from: now,
        slam,
        until: slam + SLAM_LIE,
        landed: false,
      });
    }
  }

  private stepArms(now: number, prey: BossPrey, events: KrakenEvents) {
    for (let i = this.arms.length - 1; i >= 0; i--) {
      const arm = this.arms[i];
      if (now >= arm.until + SLAM_SINK) {
        this.arms.splice(i, 1);
        continue;
      }
      if (arm.landed || now < arm.slam + SLAM_FALL * 0.7) {
        continue;
      }
      arm.landed = true;
      events.slammed = around(this.arena, arm.angle, SLAM_TO * 0.75);
      const [along, across] = this.onLine(arm.angle, prey);
      if (
        !prey.airborne &&
        along > SLAM_FROM &&
        along < SLAM_TO &&
        Math.abs(across) < SLAM_HALF
      ) {
        // (dessous : un coup, chassé sur le côté)
        const way = across < 0 ? -1 : 1;
        const out = SLAM_HALF + 16 - Math.abs(across);
        events.rock = true;
        events.knock = {
          x: Math.cos(arm.angle) * way * out,
          y: -Math.sin(arm.angle) * way * out,
        };
      }
    }
    // Ses rampes : les tentacules couchés
    const { ramps } = this.sea;
    let count = 0;
    for (const arm of this.arms) {
      if (now < arm.slam + SLAM_FALL || this.sea.deep) {
        continue;
      }
      const ramp: Ramp = (ramps[count] ??= { angle: 0, lift: 0 });
      ramp.angle = arm.angle;
      ramp.lift = 1 - this.armPose(arm, now)[2];
      count++;
    }
    ramps.length = count;
  }

  /** Un point dans le repère d'une ligne partie du milieu : le long, en travers */
  private onLine(angle: number, at: Point): [along: number, across: number] {
    const dx = at.x - this.arena.x;
    const dy = at.y - this.arena.y;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return [dx * sin + dy * cos, dx * cos - dy * sin];
  }

  // ---- L'encre ----

  private callJets(now: number, prey: BossPrey, count: number, warn: number) {
    const first = this.angleOf(this.ahead(prey, warn));
    const side = this.random() < 0.5 ? -1 : 1;
    for (let k = 0; k < count; k++) {
      const off = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * side;
      this.jets.push({
        angle: wrap(first + off * JET_APART),
        from: now + k * JET_EVERY * 0.5,
        at: now + warn + k * JET_EVERY,
        done: false,
      });
    }
  }

  private stepJets(now: number, prey: BossPrey, events: KrakenEvents) {
    for (let i = this.jets.length - 1; i >= 0; i--) {
      const jet = this.jets[i];
      if (now >= jet.at + JET_TIME) {
        this.jets.splice(i, 1);
        continue;
      }
      if (now < jet.at) {
        continue;
      }
      if (!jet.done) {
        jet.done = true;
        events.squirted = true;
        for (const away of POOLS_AT) {
          const spot = around(this.arena, jet.angle, away);
          this.pools.push({ ...spot, at: now, until: now + POOL_TIME });
        }
        this.pools.splice(0, Math.max(0, this.pools.length - POOL_MAX));
      }
      const [along, across] = this.onLine(jet.angle, prey);
      if (
        !prey.airborne &&
        along > JET_FROM &&
        Math.abs(across) < JET_HALF &&
        !this.inked(now)
      ) {
        this.blind(now, events);
      }
    }
  }

  private blind(now: number, events: KrakenEvents) {
    this.inkedUntil = now + INK_TIME;
    events.blinded = true;
  }

  private stepPools(now: number, prey: BossPrey, events: KrakenEvents) {
    while (this.pools.length > 0 && now >= this.pools[0].until) {
      this.pools.shift();
    }
    events.slip =
      !prey.airborne &&
      this.pools.some(
        (pool) => Math.hypot(prey.x - pool.x, prey.y - pool.y) < POOL_RADIUS
      );
  }

  // ---- Les épaves et les tonneaux ----

  private callThrows(now: number, prey: BossPrey) {
    const { barrels, wreck } = this.info;
    const add = (at: Point, r: number, big: boolean) =>
      this.throws.push({
        x: at.x,
        y: at.y,
        from: now,
        at: now + THROW_FLIGHT + (this.throws.length % 3) * 130,
        r,
        wreck: big,
      });
    const first = wreck ? WRECK_RADIUS : BARREL_RADIUS;
    add(this.ahead(prey, THROW_FLIGHT, first + 8), first, wreck);
    for (
      let tries = 0;
      this.throws.length < barrels + (wreck ? 1 : 0) && tries < 60;
      tries++
    ) {
      const angle = this.angleOf(prey) + (this.random() - 0.5) * 2.6;
      const away = 80 + this.random() * (this.arena.radius - 105);
      const spot = around(this.arena, angle, away);
      const free = this.throws.every(
        (one) =>
          Math.hypot(one.x - spot.x, one.y - spot.y) >=
          one.r + BARREL_RADIUS + THROW_APART
      );
      if (free) {
        add(spot, BARREL_RADIUS, false);
      }
    }
  }

  private stepThrows(now: number, prey: BossPrey, events: KrakenEvents) {
    for (let i = this.throws.length - 1; i >= 0; i--) {
      const one = this.throws[i];
      if (now < one.at) {
        continue;
      }
      this.throws.splice(i, 1);
      events.splashed = { x: one.x, y: one.y };
      if (
        !prey.airborne &&
        Math.hypot(prey.x - one.x, prey.y - one.y) < one.r
      ) {
        if (one.wreck) {
          events.heavy = true;
        } else {
          events.rock = true;
        }
      }
    }
  }

  // ---- Les vagues géantes ----

  private launchSurges(now: number, events: KrakenEvents) {
    const next = this.since + SURGE_WARN + (2 - this.surgesLeft) * SURGE_EVERY;
    if (this.surgesLeft === 0 || now < next) {
      return;
    }
    this.surgesLeft--;
    const surge: Surge = { at: now, gap: this.nextGap };
    this.nextGap = wrap(this.nextGap + 1.4 + this.random() * 2);
    this.sea.surges.push(surge);
    this.fronts.set(
      surge,
      new GroundWave(
        this.arena.x,
        this.arena.y,
        SURGE_SPEED,
        this.arena.radius + 30
      )
    );
    events.surged = true;
  }

  /** L'ouverture de la prochaine vague (montrée avant qu'elle ne parte) */
  nextGap = 0;

  private stepSurges(
    now: number,
    dt: number,
    prey: BossPrey,
    events: KrakenEvents
  ) {
    for (const [surge, front] of this.fronts) {
      const r = surgeRadius(surge, now);
      if (r > this.arena.radius + 30 + SURGE_SPEED * LATE) {
        this.fronts.delete(surge);
        continue;
      }
      const { hit, cue } = front.step(now, dt, r, prey);
      // (dans son ouverture : rien à sauter)
      if (surgeShare(surge, this.angleOf(prey)) > 0.5) {
        events.rock ||= hit;
        events.jump ||= cue;
      }
    }
  }

  // ---- Le grand tourbillon ----

  /** Un bras du tourbillon : son angle maintenant */
  sweepAngle(k: number): number {
    return wrap(this.sweep + (k / SWEEPS) * Math.PI * 2);
  }

  private stepWhirl(
    now: number,
    dt: number,
    prey: BossPrey,
    events: KrakenEvents
  ) {
    const age = now - this.since;
    this.sea.whirl = Math.min(
      ease(share(age / WHIRL_WARN)),
      ease(share((this.until - now) / WHIRL_CLOSE))
    );
    if (age < WHIRL_WARN) {
      return;
    }
    if (age - dt < WHIRL_EYE_AT && age >= WHIRL_EYE_AT) {
      events.eyed = true;
      this.tell("eye", now);
    }
    this.sweep = wrap(this.sweep + SWEEP_SPEED * dt * this.sea.whirl);
    if (prey.airborne || prey.hopping) {
      this.liftedAt = now;
    }
    const push = prey.airborne ? null : this.sea.pull(prey.x, prey.y);
    if (push) {
      const k = dt / TICK;
      this.addPush(events, { x: push.x * k, y: push.y * k });
    }
    const dx = prey.x - this.x;
    const dy = prey.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < SWALLOW && !prey.airborne && now >= this.sweptUntil) {
      this.sweptUntil = now + 1200;
      events.rock = true;
      events.knock = { x: (dx / d) * SPIT_BACK, y: (dy / d) * SPIT_BACK };
      return;
    }
    if (this.sea.whirl < 0.9) {
      return;
    }
    for (let k = 0; k < SWEEPS; k++) {
      this.stepSweep(k, now, prey, events);
    }
  }

  /**
   * Un bras du tourbillon passe sur le kart : comme pour une onde (ground-wave.ts), un
   * saut un peu avant ou un peu après son passage compte
   */
  private stepSweep(
    k: number,
    now: number,
    prey: BossPrey,
    events: KrakenEvents
  ) {
    const sweep = this.sweeps[k];
    const [along, across] = this.onLine(this.sweepAngle(k), prey);
    const inside = along > SWEEP_FROM && along < SWEEP_TO;
    const before = sweep.across;
    sweep.across = inside ? across : Number.NaN;
    if (sweep.crossedAt >= 0) {
      if (this.liftedAt >= sweep.crossedAt - EARLY) {
        sweep.crossedAt = -1;
      } else if (now - sweep.crossedAt >= LATE) {
        sweep.crossedAt = -1;
        events.rock = true;
      } else {
        events.jump = true;
      }
      return;
    }
    if (!inside) {
      return;
    }
    if (before > SWEEP_HALF && across <= SWEEP_HALF) {
      sweep.crossedAt = now;
      return;
    }
    // (il arrive : l'écart se referme quand le bras avance)
    const gap = across - SWEEP_HALF;
    events.jump ||=
      gap > 0 &&
      gap < along * SWEEP_SPEED * CUE_TIME &&
      this.liftedAt < now - EARLY / 2;
  }

  // ---- Sous la mer ----

  private stepPlunge(now: number, events: KrakenEvents) {
    const age = now - this.since;
    if (!this.sea.deep) {
      this.sea.whirl = ease(share(age / PLUNGE_AT));
      if (age >= PLUNGE_AT) {
        this.sea.whirl = 0;
        this.sea.deep = true;
        this.sea.ramps.length = 0;
        this.arms.length = 0;
        this.air = 1;
        this.burnAt = Infinity;
        events.dived = true;
        this.tell("dive", now, 5000);
      }
    }
  }

  private callSpikes(now: number, prey: BossPrey) {
    const spots: Point[] = [this.ahead(prey, SPIKE_WARN, 26)];
    for (let tries = 0; spots.length < SPIKES && tries < 60; tries++) {
      const spot = keepInside(
        around(prey, this.random() * Math.PI * 2, 45 + this.random() * 80),
        this.arena,
        26
      );
      if (
        spots.every(
          (one) =>
            Math.hypot(one.x - spot.x, one.y - spot.y) >=
            SPIKE_RADIUS * 2 + THROW_APART
        )
      ) {
        spots.push(spot);
      }
    }
    for (const [k, spot] of spots.entries()) {
      const at = now + SPIKE_WARN + k * 90;
      this.spikes.push({
        ...spot,
        from: now,
        at,
        until: at + SPIKE_TIME,
        done: false,
      });
    }
  }

  private stepSpikes(now: number, prey: BossPrey, events: KrakenEvents) {
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const spike = this.spikes[i];
      if (now >= spike.until) {
        this.spikes.splice(i, 1);
      } else if (!spike.done && now >= spike.at) {
        spike.done = true;
        events.spiked = true;
        const dx = prey.x - spike.x;
        const dy = prey.y - spike.y;
        const d = Math.hypot(dx, dy);
        if (d < SPIKE_RADIUS) {
          events.rock = true;
          events.knock = {
            x: (d ? dx / d : 1) * SPIKE_RADIUS,
            y: (d ? dy / d : 0) * SPIKE_RADIUS,
          };
        }
      }
    }
  }

  /** Son encre dérive en nuages vers le kart, de part et d'autre */
  private callClouds(now: number, prey: BossPrey) {
    const first = Math.atan2(prey.x - this.x, prey.y - this.y);
    for (let k = 0; k < CLOUDS; k++) {
      const a = first + (k - (CLOUDS - 1) / 2) * 0.75;
      const at = around(this, a, HEAD_RADIUS);
      this.clouds.push({
        ...at,
        from: now,
        until: now + CLOUD_TIME,
        vx: Math.sin(a) * CLOUD_SPEED,
        vy: Math.cos(a) * CLOUD_SPEED,
      });
    }
  }

  cloudRadius(cloud: KrakenCloud, now: number): number {
    return (
      CLOUD_RADIUS * (0.35 + 0.65 * ease(share((now - cloud.from) / 1600)))
    );
  }

  private stepClouds(
    now: number,
    dt: number,
    prey: BossPrey,
    events: KrakenEvents
  ) {
    while (this.clouds.length > 0 && now >= this.clouds[0].until) {
      this.clouds.shift();
    }
    for (const cloud of this.clouds) {
      cloud.x += cloud.vx * dt;
      cloud.y += cloud.vy * dt;
      if (
        !this.inked(now) &&
        Math.hypot(prey.x - cloud.x, prey.y - cloud.y) <
          this.cloudRadius(cloud, now)
      ) {
        this.blind(now, events);
      }
    }
  }

  /** Sa charge : par là où sera le kart, jusqu'au bord */
  private aim(prey: BossPrey) {
    const at = this.ahead(prey, DASH_WARN + 300, DASH_EDGE);
    const angle = Math.atan2(at.x - this.x, at.y - this.y);
    const edge = this.arena.radius - DASH_EDGE;
    // (du kart au bord, tout droit : la corde)
    const ox = this.x - this.arena.x;
    const oy = this.y - this.arena.y;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const along = ox * sin + oy * cos;
    const far =
      -along +
      Math.sqrt(Math.max(0, along * along - (ox * ox + oy * oy) + edge * edge));
    this.dashTo = around(this, angle, far);
  }

  private dash(now: number, prey: BossPrey, events: KrakenEvents) {
    const t = this.progress(now);
    this.x = this.dashFrom.x + (this.dashTo.x - this.dashFrom.x) * t;
    this.y = this.dashFrom.y + (this.dashTo.y - this.dashFrom.y) * t;
    this.facing = Math.atan2(
      this.dashTo.x - this.dashFrom.x,
      this.dashTo.y - this.dashFrom.y
    );
    const dx = prey.x - this.x;
    const dy = prey.y - this.y;
    const d = Math.hypot(dx, dy);
    if (
      d < DASH_HALF + 4 &&
      (prey.z ?? 0) < DASH_TOP &&
      now >= this.sweptUntil
    ) {
      this.sweptUntil = now + 1500;
      events.heavy = true;
      // (chassé hors de sa route)
      const side =
        dx * Math.cos(this.facing) - dy * Math.sin(this.facing) < 0 ? -1 : 1;
      events.knock = {
        x: Math.cos(this.facing) * side * 34,
        y: -Math.sin(this.facing) * side * 34,
      };
    }
  }

  private stepAir(
    now: number,
    dt: number,
    prey: BossPrey,
    events: KrakenEvents
  ) {
    if (!this.sea.deep) {
      return;
    }
    const inside = this.sea.inVent(prey.x, prey.y);
    events.breathed = inside && !this.breathing && this.air < 0.9;
    this.breathing = inside;
    if (inside) {
      this.air = Math.min(1, this.air + dt / AIR_REFILL);
      this.burnAt = Infinity;
      return;
    }
    for (const vent of this.sea.vents) {
      if (
        Math.hypot(vent.x - prey.x, vent.y - prey.y) <
        Math.hypot(this.vent.x - prey.x, this.vent.y - prey.y)
      ) {
        this.vent = vent;
      }
    }
    const before = this.air;
    this.air = Math.max(0, this.air - dt / AIR_TIME);
    if (this.air < AIR_LOW && before >= AIR_LOW) {
      this.told.delete("air");
      this.tell("air", now, 4000);
    }
    if (this.air === 0) {
      if (this.burnAt === Infinity) {
        this.burnAt = now + 1500;
      }
      if (now >= this.burnAt) {
        this.burnAt = now + AIR_BURN;
        events.burn = true;
      }
    }
  }

  // ---- Le kart contre lui ----

  private addPush(events: KrakenEvents, push: Point) {
    events.push = {
      x: (events.push?.x ?? 0) + push.x,
      y: (events.push?.y ?? 0) + push.y,
    };
  }

  /** Contre sa tête : le kart glisse autour (sans mal) */
  private lean(prey: BossPrey, events: KrakenEvents) {
    if (
      prey.airborne ||
      events.knock ||
      this.plunging ||
      this.state === "dash" ||
      (this.sea.deep && (prey.z ?? 0) > DASH_TOP)
    ) {
      return;
    }
    const dx = prey.x - this.x;
    const dy = prey.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const inside = HEAD_RADIUS + 4 - d;
    if (inside > 0) {
      const out = Math.min(3.4, inside * 0.5 + 0.8);
      this.addPush(events, { x: (dx / d) * out, y: (dy / d) * out });
    }
  }

  private look(at: Point, dt: number, speed: number) {
    const turn = wrap(Math.atan2(at.x - this.x, at.y - this.y) - this.facing);
    const max = speed * dt;
    this.facing = wrap(this.facing + Math.max(-max, Math.min(max, turn)));
  }

  private tell(
    key: keyof typeof SEA_BUBBLES,
    now: number,
    time = BUBBLE_SHOWN
  ) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.help = { text: SEA_BUBBLES[key], until: now + time };
  }
}
