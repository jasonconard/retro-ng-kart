import type { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import { CLIMB_SPEED, ClimbWall } from "../progression/climber";
import type {
  BossAimer,
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
} from "./boss-foe";
import { phaseOfShare } from "./boss-foe";
import {
  CARPE_LONG,
  DRINK_SPOTS,
  DrinkSpot,
  inPool,
  onFall,
  POOL,
  shoreSpot,
  SKY_FALL,
  SKY_FOOT,
  SKY_PACE,
  skyWall,
  SOURCE_DEEP,
  SOURCE_WIDE,
  underFall,
} from "./carpe-falls";
import { CARPE_BUBBLES, CarpeLine } from "./carpe-lines";
import { GroundWave } from "./ground-wave";

/**
 * La Carpe céleste : une carpe koï géante qui nage dans le ciel et dans la terre comme dans
 * l'eau. Son ombre suit le kart, se fige, et elle plonge là. Puis elle a soif : allongée sur
 * la rive du bassin, elle boit, et ses écailles d'or se laissent arracher par un kart qui la
 * longe. C'est la seule façon de la blesser.
 *
 * 1. L'ombre : des plongeons, puis elle boit.
 * 2. Les bulles : des bulles prison en plus (quelques appuis en sortent).
 * 3. Les bonds : elle ressort plus loin et retombe, sa chute fait une vague à sauter ;
 *    sa queue frappe pendant qu'elle boit.
 * 4. La montée : une cascade tombe du ciel, le kart la remonte à la griffe ; des vagues
 *    percées, ses descentes, ses haltes pour boire ; la dernière écaille est à la Source.
 *
 * Tout est compté depuis le milieu de l'arène (carpe-falls.ts), les temps en ms sur son
 * horloge à elle (la pause n'y compte pas). Pur : ni dessin (carpe-view.ts) ni son.
 */

export const CARPE_HP = 15;
export const CARPE_NOTCHES = [12 / 15, 8 / 15, 4 / 15] as const;

type Move = "dive" | "blow" | "leap";

export interface CarpePhase {
  moves: readonly Move[];
  /** Son ombre suit le kart, puis se fige (ms) */
  follow: number;
  lock: number;
  /** Tant de bulles d'un souffle */
  bubbles: number;
  /** Elle boit si longtemps ; elle s'en va après tant d'écailles perdues */
  drink: number;
  most: number;
  slaps: boolean;
}

export const CARPE_PHASES: readonly CarpePhase[] = [
  {
    moves: ["dive", "dive", "dive"],
    follow: 1500,
    lock: 1000,
    bubbles: 0,
    drink: 8500,
    most: 2,
    slaps: false,
  },
  {
    moves: ["dive", "blow", "dive", "blow", "dive"],
    follow: 1300,
    lock: 900,
    bubbles: 2,
    drink: 8500,
    most: 2,
    slaps: false,
  },
  {
    moves: ["dive", "leap", "blow", "leap"],
    follow: 1200,
    lock: 820,
    bubbles: 2,
    drink: 8500,
    most: 2,
    slaps: true,
  },
  {
    moves: [],
    follow: 1200,
    lock: 1000,
    bubbles: 2,
    drink: 6500,
    most: 1,
    slaps: false,
  },
];

/** Elle nage à cette hauteur ; son plongeon touche à moins de tant du cercle rouge */
export const CARPE_HIGH = 112;
export const DIVE_R = 44;
/** Elle tombe de là, touche le sol, est entrée tout entière (ms) */
const DIVE_TOP = 205;
export const DIVE_FALL = 280;
const DIVE_TIME = 470;
const DIVE_HITS = 180;
/** Là où il va : cette part du chemin qu'il fera d'ici là */
const LEAD = 0.9;
/** Sous la terre, avant de ressortir */
const UNDER = 620;
/** Un bond : annoncé, puis en l'air ; sa vague à la chute (px par ms, px) */
export const LEAP_WARN = 1100;
export const LEAP_TIME = 950;
export const WAVE_PACE = 0.2;
export const WAVE_REACH = 190;
/** Elle vient se poser : du bassin à la rive, puis le long de la rive */
const LAND_FLY = 1350;
const LAND_LIE = 900;
export const THIRST = LAND_FLY + LAND_LIE;
const LIE_Z = 12;
/** Ses écailles d'or : le long de son corps, sur son flanc ; à moins de tant du kart */
export const SCALES = [58, 102, 146] as const;
export const SCALE_OUT = 13;
export const SCALE_REACH = 23;
/** Une à la fois : elle sursaute (ms) */
const FLINCH = 650;
/** Son corps repousse doucement le kart (demi-largeur, px) */
const BODY_HALF = 16;
/** Sa queue frappe : tous les, annoncée, rayon */
const SLAP_EVERY = 2700;
export const SLAP_WARN = 850;
export const SLAP_R = 40;
const SLAP_TIME = 170;
/** Les bulles prison */
export const BUBBLE_R = 17;
export const BUBBLE_FALL = 1200;
const BUBBLE_PACE = 0.036;
const BUBBLE_LIFE = 10_000;
const BUBBLE_MOST = 4;
const BLOW_TIME = 1100;
/** Prisonnier : tant d'appuis, ou ce temps ; libre, à l'abri d'une autre si longtemps */
export const PRESSES = 3;
export const TRAP_TIME = 2600;
const TRAP_FREE = 1600;
/** Un kart pris : elle prend son temps avant de plonger dessus */
const TRAP_LOCK = 1700;
/** À peine pris, la bulle éclate à sa place */
const TRAP_GUARD = 900;
/** Entre deux phases ; la cascade annoncée, tombée */
const RAGE = 2200;
export const CALL_TIME = 3000;
export const CALL_FALL = 2300;
export const CARPE_DEATH = 2800;
const INTRO = 1300;
const BUBBLE_SHOWN = 4000;

// La cascade
/** Le kart, plein gaz, y monte de tant par pas, le courant non compté (climber.ts) */
export const SKY_CLIMB = CLIMB_SPEED * SKY_PACE;
export const CREST_PACE = 0.05;
const CREST_FROM = 245;
export const CREST_GAP = 27;
const CREST_GAPS = 40;
export const LANE_HALF = 24;
export const LANE_WARN = 1450;
const LANE_TIME = 620;
const LANE_FROM = 340;
const STATION_X = 42;
const STATION_UP = 105;
const STATION_COME = 900;
const STATION_SCALE = 42;
/** Au sol trop longtemps, elle replonge sur le kart (ms) */
const GROUND_EASY = 3500;
/** À la Source : où elle s'allonge, sa vague */
export const SUMMIT_Y = SKY_FOOT - 146;
const SUMMIT_COME = 1700;
const SUMMIT_WARN = 1200;
const SUMMIT_REACH = 210;
const SUMMIT_PACE = 0.15;
const SKY_STEPS = [
  "crest",
  "crest",
  "station",
  "lane",
  "crest",
  "station",
  "lane",
  "bubbles",
  "crest",
  "station",
] as const;
/** Il lui reste des écailles : elle reprend à ce pas-là */
const SKY_AGAIN = 3;

export const CARPE_POWERS: readonly { power: PowerId; weight: number }[] = [
  { power: "shield", weight: 45 },
  { power: "carrot", weight: 38 },
  { power: "missile", weight: 17 },
];

export type CarpeState =
  | "stalk"
  | "lock"
  | "plunge"
  | "under"
  | "out"
  | "blow"
  | "warn"
  | "leap"
  | "thirst"
  | "drink"
  | "sink"
  | "rage"
  | "call"
  | "sky"
  | "dead";

export type SkyStep =
  | "wait"
  | "crest"
  | "lane"
  | "bubbles"
  | "station"
  | "plunge"
  | "arrive"
  | "slap"
  | "drink";

export type Spot3 = Point & { z: number };

interface Path {
  from: number;
  time: number;
  a: Spot3;
  va: Spot3;
  b: Spot3;
  vb: Spot3;
}

export interface CarpeBubble extends Spot3 {
  /** D'où elle part, où elle se pose (la cascade : elle y descend) */
  from: Spot3;
  to: Point;
  born: number;
  fall: boolean;
}

export interface CarpeScale extends Spot3 {
  k: number;
}

export interface CarpeEvents extends BossEvents {
  /** Son ombre se fige ; elle entre dans la terre, en ressort : où */
  locked: boolean;
  plunged: Point | null;
  surfaced: Point | null;
  leapWarned: boolean;
  landed: Point | null;
  thirsty: boolean;
  drinking: boolean;
  late: boolean;
  /** Une écaille d'or arrachée : où */
  scale: Spot3 | null;
  blew: boolean;
  trapped: boolean;
  /** Une bulle a crevé : où ; `freed` : celle du kart */
  popped: Spot3 | null;
  freed: boolean;
  slapWarned: boolean;
  slapped: Point | null;
  phaseUp: boolean;
  called: boolean;
  poured: boolean;
  crest: boolean;
  laneWarned: boolean;
  dashed: boolean;
  station: boolean;
  summit: boolean;
}

const quiet = (): CarpeEvents => ({
  heavy: false,
  rock: false,
  died: false,
  locked: false,
  plunged: null,
  surfaced: null,
  leapWarned: false,
  landed: null,
  thirsty: false,
  drinking: false,
  late: false,
  scale: null,
  blew: false,
  trapped: false,
  popped: null,
  freed: false,
  slapWarned: false,
  slapped: null,
  phaseUp: false,
  called: false,
  poured: false,
  crest: false,
  laneWarned: false,
  dashed: false,
  station: false,
  summit: false,
});

const clamp = (v: number, low: number, high: number) =>
  Math.min(high, Math.max(low, v));
const spot = (x: number, y: number, z: number): Spot3 => ({ x, y, z });

/** Une courbe d'un point à un autre, ses vitesses aux deux bouts données */
function along(path: Path, now: number, out: Spot3): void {
  const t = clamp((now - path.from) / path.time, 0, 1);
  const s = 1 - t;
  const h0 = s * s * (1 + 2 * t);
  const h1 = t * t * (3 - 2 * t);
  const g0 = t * s * s;
  const g1 = -t * t * s;
  const { a, va, b, vb } = path;
  out.x = a.x * h0 + b.x * h1 + va.x * g0 + vb.x * g1;
  out.y = a.y * h0 + b.y * h1 + va.y * g0 + vb.y * g1;
  out.z = a.z * h0 + b.z * h1 + va.z * g0 + vb.z * g1;
}

export class Carpe implements BossFoe {
  hp = CARPE_HP;
  readonly maxHp = CARPE_HP;
  readonly phases = CARPE_PHASES.length;
  readonly notches = CARPE_NOTCHES;
  state: CarpeState = "out";
  /** Le début, la fin de cet état (son horloge) */
  since = 0;
  until = INTRO;
  /** Sa tête : son corps la suit, là où elle est passée (carpe-body.ts) */
  readonly head: Spot3 = spot(0, POOL.y, 60);
  /** Change quand elle reparaît ailleurs : son corps ne la suit pas d'un lieu à l'autre */
  swims = 0;
  /** Le cercle rouge : où elle tombera ; depuis quand, à quel moment elle touche */
  mark: (Point & { from: number; at: number }) | null = null;
  /** Le cercle d'écume : d'où elle ressortira */
  foam: (Point & { from: number; at: number }) | null = null;
  wave: { x: number; y: number; from: number; front: GroundWave } | null = null;
  waveReach = WAVE_REACH;
  wavePace = WAVE_PACE;
  spot: DrinkSpot = DRINK_SPOTS[0];
  /** Ses écailles d'or à prendre maintenant (vide : aucune) */
  readonly scales: CarpeScale[] = [];
  scaleAt = -Infinity;
  slap: (Point & { from: number; at: number; done: boolean }) | null = null;
  readonly bubbles: CarpeBubble[] = [];
  trap: { at: number; presses: number } | null = null;

  // La cascade
  step: SkyStep = "wait";
  stepFrom = 0;
  stepUntil = 0;
  crest: { z: number; gap: number } | null = null;
  lane: { x: number; at: number } | null = null;

  private shownPhase = 0;
  private clock: number;
  private waited = 0;
  private path: Path | null = null;
  private readonly speed: Point = { x: 0, y: 0 };
  private moves: Move[] = [];
  private taken = 0;
  private next: "moves" | "drink" | "rage" | "call" = "moves";
  private spots = 0;
  private landing: Point = { x: 0, y: 0 };
  private freeUntil = -Infinity;
  private skyAt = 0;
  private groundSince = 0;
  private laneHit = false;
  private high = false;
  private deadAt = 0;
  private prey: BossPrey = { x: 0, y: 0, vx: 0, vy: 0, airborne: false };
  /** Le kart depuis le milieu de l'arène, sa hauteur au-dessus de la prairie */
  private readonly kart: Spot3 = spot(0, 225, 0);
  private readonly told = new Set<CarpeLine>();
  private help: { text: string; until: number } | null = null;
  private readonly fall: ClimbWall;

  constructor(
    readonly arena: Point & { radius: number; floor?: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.clock = start;
    this.fall = skyWall({
      id: "carpe-celeste",
      name: "",
      zone: "sakura",
      direction: 180,
      ...arena,
    });
    this.begin(start);
  }

  private begin(now: number) {
    this.moves = [...this.plan.moves];
    this.emerge(now, INTRO);
  }

  // ---- Ce qu'on en voit ----

  /** Son horloge, à l'heure `now` */
  time(now: number): number {
    return now - this.waited;
  }

  get clockNow(): number {
    return this.clock;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'elle joue : l'écaille qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  get plan(): CarpePhase {
    return CARPE_PHASES[this.shownPhase];
  }

  /** Le kart est pris dans une bulle : sa conduite attend (hub-boss.ts) */
  get holds(): boolean {
    return this.trap !== null && this.hp > 0;
  }

  /** La cascade du ciel est là */
  get pouring(): boolean {
    return (
      this.state === "sky" || (this.state === "dead" && this.shownPhase === 3)
    );
  }

  /** Le mur d'eau à remonter, null : la cascade n'est pas là */
  get wall(): ClimbWall | null {
    return this.pouring ? this.fall : null;
  }

  /** Elle prête ses griffes : de l'appel de la cascade à la fin */
  get lendsClaws(): boolean {
    return this.state === "call" || this.pouring;
  }

  deadFor(now: number): number {
    return this.state === "dead" ? this.time(now) - this.deadAt : 0;
  }

  /** Le kart est à la Source */
  get atSource(): boolean {
    return this.high;
  }

  /** Le rayon de sa vague maintenant (0 : aucune) */
  get waveRadius(): number {
    return this.wave
      ? Math.max(0, this.clock - this.wave.from) * this.wavePace
      : 0;
  }

  // ---- Les objets ----

  private sight(at: Spot3, radius: number): BossTarget {
    return {
      x: this.arena.x + at.x,
      y: this.arena.y + at.y,
      z: at.z,
      radius,
      floor: this.arena.floor,
    };
  }

  private open(): boolean {
    return (
      this.hp > 0 &&
      this.scales.length > 0 &&
      this.clock >= this.scaleAt + FLINCH
    );
  }

  target(from?: BossAimer): BossTarget | null {
    if (!this.open()) {
      return null;
    }
    let best = this.scales[0];
    let least = Infinity;
    for (const one of this.scales) {
      const away = from
        ? Math.hypot(
            this.arena.x + one.x - from.x,
            this.arena.y + one.y - from.y
          )
        : one.k;
      if (away < least) {
        least = away;
        best = one;
      }
    }
    return this.sight(best, 10);
  }

  weakTargets(): BossTarget[] {
    return this.open() ? this.scales.map((one) => this.sight(one, 11)) : [];
  }

  weak(): boolean {
    return this.open();
  }

  private near(x: number, y: number, radius: number): number {
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    return this.scales.findIndex(
      (one) => Math.hypot(one.x - dx, one.y - dy) < radius + 12
    );
  }

  private struckAt = -1;

  reached(x: number, y: number, radius: number): boolean {
    this.struckAt = this.open() ? this.near(x, y, radius) : -1;
    return this.struckAt >= 0;
  }

  struck(x: number, y: number, _z: number, radius: number): boolean {
    return this.reached(x, y, radius);
  }

  struckBy(): boolean {
    if (!this.open()) {
      return false;
    }
    this.pulled = this.scales[Math.max(0, this.struckAt)] ?? this.scales[0];
    this.struckAt = -1;
    return this.pull(this.pulled);
  }

  /** L'écaille qu'un objet vient de prendre : dite au pas suivant */
  private pulled: CarpeScale | null = null;

  /** Une écaille arrachée */
  private pull(scale: CarpeScale): boolean {
    const k = this.scales.indexOf(scale);
    if (k < 0) {
      return false;
    }
    this.scales.splice(k, 1);
    this.scaleAt = this.clock;
    this.taken++;
    this.hp--;
    return true;
  }

  /** À la Source, un bourrelet de nuages ferme les côtés et le fond */
  solid(x: number, y: number, from?: Point): boolean {
    if (!this.high) {
      return false;
    }
    const past = (px: number, py: number) =>
      Math.max(
        Math.abs(px - this.arena.x) - SOURCE_WIDE / 2 + 13,
        SKY_FOOT - SOURCE_DEEP + 13 - (py - this.arena.y),
        // (sitôt monté, un bourrelet de nuages ferme le bord d'où l'on vient)
        py - this.arena.y - (SKY_FOOT - 6),
        0
      );
    const over = past(x, y);
    return over > 0 && (!from || over > past(from.x, from.y));
  }

  anchor(): (Point & { z: number; floor?: number }) | null {
    return {
      x: this.arena.x + this.head.x,
      y: this.arena.y + this.head.y,
      z: Math.max(24, this.head.z + 30),
      floor: this.arena.floor,
    };
  }

  bubble(now: number): string | null {
    return this.help && this.time(now) < this.help.until
      ? this.help.text
      : null;
  }

  radarMarks(): BossRadarMarks {
    const at = (p: Point | null) =>
      p && { x: this.arena.x + p.x, y: this.arena.y + p.y };
    return {
      body: this.head.z > -30 ? at(this.head) : null,
      warning: at(this.mark ?? this.foam),
      others: this.bubbles.map((one) => at(one)!),
    };
  }

  powers() {
    return CARPE_POWERS;
  }

  shift(waited: number) {
    this.waited += waited;
  }

  // ---- Les commandes d'essai ----

  /** Repris au début de la phase où en est sa vie (hubDebug.carpe) */
  restart(now = this.clock) {
    this.clock = this.time(now);
    this.shownPhase = this.phase;
    this.clear();
    this.trap = null;
    this.bubbles.length = 0;
    if (this.shownPhase === 3) {
      this.enter("sink", 700);
      this.next = "call";
      this.fly(this.clock, 700, this.under(POOL), spot(0, 0, -300));
    } else {
      this.begin(this.clock);
    }
  }

  // ---- Le combat ----

  private clear() {
    this.mark = this.foam = this.slap = this.crest = this.lane = null;
    this.scales.length = 0;
    this.wave = null;
  }

  private enter(state: CarpeState, time: number) {
    this.state = state;
    this.since = this.clock;
    this.until = this.clock + time;
  }

  private tell(line: CarpeLine, again = false) {
    if (again || !this.told.has(line)) {
      this.told.add(line);
      this.help = {
        text: CARPE_BUBBLES[line],
        until: this.clock + BUBBLE_SHOWN,
      };
    }
  }

  /** Une courbe de là où est sa tête, à sa vitesse d'à présent */
  private fly(
    from: number,
    time: number,
    to: Spot3,
    end: Spot3,
    start = spot(this.speed.x * time, this.speed.y * time, 0)
  ) {
    this.path = { from, time, a: { ...this.head }, va: start, b: to, vb: end };
  }

  /** Reparue ailleurs : son corps ne traverse pas l'arène */
  private appear(at: Spot3) {
    Object.assign(this.head, at);
    this.speed.x = this.speed.y = 0;
    this.swims++;
  }

  private readonly under = (at: Point): Spot3 => spot(at.x, at.y, -235);

  /** Hors du bassin, vers le haut de la prairie */
  private emerge(now: number, time: number) {
    this.appear(spot(POOL.x, POOL.y, -40));
    this.enter("out", time);
    const side = this.random() < 0.5 ? -1 : 1;
    const to = spot(side * (60 + 60 * this.random()), -10, CARPE_HIGH);
    this.fly(now, time, to, spot(side * 90, 140, 0), spot(0, 60, 420));
  }

  tick(now: number, prey: BossPrey): CarpeEvents {
    const events = quiet();
    const t = this.time(now);
    const dt = clamp(t - this.clock, 0, 100);
    this.clock = t;
    this.bend += ((prey.turn ?? this.turned(prey)) - this.bend) * 0.06;
    this.prey = prey;
    const { kart } = this;
    kart.x = prey.x - this.arena.x;
    kart.y = prey.y - this.arena.y;
    kart.z =
      prey.h === undefined || Number.isNaN(prey.h)
        ? 0
        : prey.h - (this.arena.floor ?? prey.h);
    this.high =
      this.pouring && kart.z > SKY_FALL - 25 && underFall(kart.x, kart.y, 3);
    if (this.pulled) {
      events.scale = { ...this.pulled };
      this.pulled = null;
    }
    if (this.hp > 0) {
      this.act(events, dt);
      this.holdOff(events);
      this.moveBubbles(events, dt);
      this.held(events);
      this.runWave(events, dt);
      this.touchScales(events);
    } else if (this.state !== "dead") {
      this.soothe();
      events.died = true;
    }
    const { x, y } = this.head;
    if (this.path) {
      along(this.path, t, this.head);
      if (dt > 0) {
        this.speed.x = (this.head.x - x) / dt;
        this.speed.y = (this.head.y - y) / dt;
      }
    }
    return events;
  }

  /** Son virage depuis le pas d'avant, vu à sa course */
  private turned(prey: BossPrey): number {
    const last = this.prey;
    if (
      Math.hypot(prey.vx, prey.vy) < 0.3 ||
      Math.hypot(last.vx, last.vy) < 0.3
    ) {
      return 0;
    }
    const by = Math.atan2(prey.vx, prey.vy) - Math.atan2(last.vx, last.vy);
    return Math.atan2(Math.sin(by), Math.cos(by));
  }

  /** Apaisée : elle remonte dans le ciel */
  private soothe() {
    this.clear();
    this.trap = null;
    this.bubbles.length = 0;
    this.deadAt = this.clock;
    this.enter("dead", CARPE_DEATH);
    const top = this.head.z + 420;
    this.fly(
      this.clock,
      CARPE_DEATH,
      spot(0, -60, top),
      spot(-260, -160, 500),
      spot(200, 260, 300)
    );
  }

  private act(events: CarpeEvents, dt: number) {
    const now = this.clock;
    switch (this.state) {
      case "stalk": {
        this.stalk(dt);
        if (now >= this.until) {
          this.lockOn(events);
        }
        break;
      }
      case "lock": {
        if (now >= this.until) {
          this.enter("plunge", DIVE_TIME);
          this.splashed = false;
          const { x, y } = this.mark!;
          this.path = null;
          Object.assign(this.head, spot(x, y, DIVE_TOP));
        }
        break;
      }
      case "plunge": {
        this.plunge(events, now - this.since);
        if (now >= this.until) {
          this.mark = null;
          this.enter("under", UNDER);
        }
        break;
      }
      case "under": {
        if (now >= this.until) {
          this.nextMove(events, true);
        }
        break;
      }
      case "out": {
        if (now >= this.until) {
          this.nextMove(events, false);
        }
        break;
      }
      case "blow": {
        this.blow(events);
        break;
      }
      case "warn": {
        if (now >= this.until) {
          this.leap(events);
        }
        break;
      }
      case "leap": {
        this.flyOver(events);
        break;
      }
      case "thirst": {
        this.comeDrink(events);
        break;
      }
      case "drink": {
        this.drink(events);
        break;
      }
      case "sink": {
        if (now >= this.until) {
          this.sunk(events);
        }
        break;
      }
      case "rage": {
        if (now >= this.until) {
          this.nextMove(events, false);
        }
        break;
      }
      case "call": {
        this.call(events);
        break;
      }
      case "sky": {
        this.sky(events, dt);
        break;
      }
      case "dead": {
        break;
      }
    }
  }

  /** Son ombre suit le kart */
  private stalk(dt: number) {
    const { head, kart, speed, prey } = this;
    this.path = null;
    const dx = kart.x + prey.vx * 10 - head.x;
    const dy = kart.y + prey.vy * 10 - head.y;
    const away = Math.hypot(dx, dy);
    const pace = Math.min(0.2, away * 0.0045);
    const k = 1 - Math.exp(-dt / 170);
    speed.x += ((dx / (away || 1)) * pace - speed.x) * k;
    speed.y += ((dy / (away || 1)) * pace - speed.y) * k;
    head.x += speed.x * dt;
    head.y += speed.y * dt;
    head.z += (CARPE_HIGH - head.z) * k;
  }

  private lockOn(events: CarpeEvents) {
    const { lock } = this.plan;
    const time = this.trap ? Math.max(lock, TRAP_LOCK) : lock;
    // (une fois sur deux là où est le kart : rouler droit devant soi suffit à en sortir ;
    // l'autre, là où il va : à lui de tourner, ou de freiner)
    const leads = !this.trap && this.dives++ % 2 === 1;
    const at = this.ahead(leads ? (time + DIVE_FALL) * LEAD : 220);
    this.enter("lock", time);
    this.mark = { ...at, from: this.clock, at: this.clock + time + DIVE_FALL };
    this.fly(
      this.clock,
      time,
      spot(at.x, at.y, DIVE_TOP),
      spot(0, 0, -0.35 * time),
      spot(this.speed.x * time * 1.4, this.speed.y * time * 1.4, 60)
    );
    events.locked = true;
    this.tell("shadow");
  }

  private dives = 0;
  /** Ce que le kart tourne (rad par pas), lissé */
  private bend = 0;

  /** Où sera le kart dans `ms` s'il continue ainsi */
  private ahead(ms: number): Point {
    const { prey, kart } = this;
    const steps = ms / (1000 / 60);
    const pace = Math.hypot(prey.vx, prey.vy);
    const way = Math.atan2(prey.vx, prey.vy);
    const bend = clamp(this.bend, -0.03, 0.03);
    let { x, y } = kart;
    for (let k = 0; k < 6; k++) {
      const a = way + (bend * steps * (k + 0.5)) / 6;
      x += (Math.sin(a) * pace * steps) / 6;
      y += (Math.cos(a) * pace * steps) / 6;
    }
    return this.inside(x, y, 282);
  }

  private inside(x: number, y: number, most: number): Point {
    const r = Math.hypot(x, y);
    const k = r > most ? most / r : 1;
    return { x: x * k, y: y * k };
  }

  /** Tout droit dans la terre, comme dans l'eau */
  private plunge(events: CarpeEvents, t: number, from = DIVE_TOP) {
    const mark = this.mark!;
    const fall = (from - 0.35 * DIVE_FALL) / (DIVE_FALL * DIVE_FALL);
    this.head.z = from - 0.35 * t - fall * t * t;
    if (t >= DIVE_FALL && !this.splashed) {
      this.splashed = true;
      events.plunged = { x: mark.x, y: mark.y };
    }
    if (t >= DIVE_FALL && t < DIVE_FALL + DIVE_HITS) {
      this.strikeRound(events, mark, DIVE_R);
    }
  }

  private splashed = false;

  /** Le kart au sol dans ce cercle : touché, repoussé */
  private strikeRound(events: CarpeEvents, at: Point, radius: number) {
    const { kart, prey } = this;
    const dx = kart.x - at.x;
    const dy = kart.y - at.y;
    const away = Math.hypot(dx, dy);
    if (prey.airborne || away > radius || kart.z > 60) {
      return;
    }
    if (this.trap) {
      // (à peine pris, ou sur le point d'en sortir : la bulle éclate à sa place)
      const guarded = this.clock - this.trap.at < TRAP_GUARD;
      this.free(events);
      if (guarded) {
        return;
      }
    }
    events.rock = true;
    const k = 46 / Math.max(away, 1);
    events.knock = away > 1 ? { x: dx * k, y: dy * k } : { x: 0, y: 46 };
  }

  /** La figure suivante ; `below` : elle est sous la terre */
  private nextMove(events: CarpeEvents, below: boolean) {
    const now = this.clock;
    const move = this.moves[0];
    if (move === "leap") {
      if (!below) {
        this.sink("moves");
        return;
      }
      this.moves.shift();
      this.warnLeap(events);
      return;
    }
    if (move === undefined) {
      if (!below) {
        this.sink("drink");
        return;
      }
      this.thirst(events);
      return;
    }
    if (below) {
      events.surfaced = { x: POOL.x, y: POOL.y };
      this.emerge(now, 1000);
      return;
    }
    this.moves.shift();
    if (move === "blow") {
      this.enter("blow", BLOW_TIME + 700);
      this.blown = 0;
      this.fly(now, 700, spot(this.head.x * 0.4, -95, 74), spot(0, 90, -20));
    } else {
      this.enter("stalk", this.plan.follow);
    }
  }

  private blown = 0;

  /** Elle souffle ses bulles vers le kart */
  private blow(events: CarpeEvents) {
    const t = this.clock - this.since - 700;
    const count = this.plan.bubbles;
    if (this.blown < count && t >= (this.blown * BLOW_TIME) / count) {
      events.blew ||= this.blown === 0;
      this.tell("bubble");
      const turn = (this.blown - (count - 1) / 2) * 1.5 + this.random() - 0.5;
      const way = Math.atan2(this.prey.vx, this.prey.vy) + turn;
      const away = 78 + 40 * this.random();
      let to = this.inside(
        this.kart.x + Math.sin(way) * away,
        this.kart.y + Math.cos(way) * away,
        262
      );
      if (inPool(to.x, to.y)) {
        to = { x: to.x, y: POOL.y + 150 };
      }
      this.addBubble({ ...this.head }, to, false);
      this.blown++;
    }
    if (this.clock >= this.until) {
      this.nextMove(events, false);
    }
  }

  private addBubble(from: Spot3, to: Point, fall: boolean) {
    if (this.bubbles.length >= BUBBLE_MOST) {
      this.bubbles.shift();
    }
    this.bubbles.push({ ...from, from, to, born: this.clock, fall });
  }

  // ---- Les bonds ----

  private warnLeap(events: CarpeEvents) {
    const { kart, prey } = this;
    const pace = Math.hypot(prey.vx, prey.vy);
    const way =
      pace > 0.3
        ? Math.atan2(prey.vx, prey.vy)
        : (prey.heading ?? Math.PI) + 0.6;
    let at = this.inside(
      kart.x + Math.sin(way) * 105,
      kart.y + Math.cos(way) * 105,
      250
    );
    if (Math.hypot(at.x - POOL.x, at.y - POOL.y) < POOL.r + 24) {
      at = { x: at.x, y: POOL.y + POOL.r + 60 };
    }
    this.enter("warn", LEAP_WARN);
    this.foam = { ...at, from: this.clock, at: this.clock + LEAP_WARN };
    events.leapWarned = true;
    this.tell("leap");
  }

  private leap(events: CarpeEvents) {
    const from = this.foam!;
    const { kart, prey } = this;
    this.appear(spot(from.x, from.y, -30));
    let x = kart.x + clamp(prey.vx * 16, -36, 36) - from.x;
    let y = kart.y + clamp(prey.vy * 16, -36, 36) - from.y;
    const away = Math.hypot(x, y) || 1;
    const long = clamp(away, 80, 190);
    x = from.x + (x / away) * long;
    y = from.y + (y / away) * long;
    const to = this.inside(x, y, 270);
    this.enter("leap", LEAP_TIME + 330);
    this.mark = { ...to, from: this.clock, at: this.clock + LEAP_TIME };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    this.fly(
      this.clock,
      LEAP_TIME,
      spot(to.x, to.y, 0),
      spot(dx * 0.7, dy * 0.7, -560),
      spot(dx * 0.7, dy * 0.7, 560)
    );
    events.surfaced = { x: from.x, y: from.y };
  }

  private flyOver(events: CarpeEvents) {
    const t = this.clock - this.since;
    if (this.foam && t < 170) {
      this.strikeRound(events, this.foam, DIVE_R - 4);
    } else {
      this.foam = null;
    }
    const mark = this.mark!;
    if (t < LEAP_TIME) {
      return;
    }
    if (this.path) {
      // (elle rentre dans la terre, sa vague part de là)
      this.path = null;
      events.landed = { x: mark.x, y: mark.y };
      this.throwWave(mark, WAVE_PACE, WAVE_REACH);
      this.strikeRound(events, mark, DIVE_R);
    }
    this.head.z = -(t - LEAP_TIME) * 0.7;
    if (this.clock >= this.until) {
      this.mark = null;
      this.enter("under", UNDER);
    }
  }

  private throwWave(at: Point, pace: number, reach: number) {
    this.wavePace = pace;
    this.waveReach = reach;
    this.wave = {
      x: at.x,
      y: at.y,
      from: this.clock,
      front: new GroundWave(at.x, at.y, pace, reach),
    };
  }

  private runWave(events: CarpeEvents, dt: number) {
    const { wave } = this;
    if (!wave) {
      return;
    }
    const radius = this.waveRadius;
    // (à la Source, elle ne touche que là-haut ; au sol, que le sol)
    const level = this.state === "sky" ? this.high : this.kart.z < 60;
    if (level) {
      const step = wave.front.step(
        this.clock,
        dt,
        Math.min(radius, this.waveReach),
        {
          ...this.prey,
          x: this.kart.x,
          y: this.kart.y,
        }
      );
      events.jump = step.cue;
      if (step.hit) {
        events.rock = true;
      }
    }
    if (radius > this.waveReach + 60) {
      this.wave = null;
    }
  }

  // ---- Elle boit ----

  private thirst(events: CarpeEvents) {
    const now = this.clock;
    this.enter("thirst", THIRST);
    // (à l'autre bout de la rive, jamais deux fois de suite la même place)
    this.spot = DRINK_SPOTS[this.spots++ % DRINK_SPOTS.length];
    this.appear(spot(POOL.x, POOL.y, -40));
    this.lain = false;
    const tail = shoreSpot(this.spot, CARPE_LONG + 15);
    const next = shoreSpot(this.spot, CARPE_LONG);
    const dx = (next.x - tail.x) / 15;
    const dy = (next.y - tail.y) / 15;
    this.fly(
      now,
      LAND_FLY,
      spot(tail.x, tail.y, LIE_Z),
      spot(dx * 330, dy * 330, -40),
      spot((tail.x - POOL.x) * 1.4, (tail.y - POOL.y) * 1.4, 480)
    );
    events.thirsty = true;
    events.surfaced = { x: POOL.x, y: POOL.y };
    this.tell("drink", this.shownPhase === 0);
  }

  private lain = false;

  private comeDrink(events: CarpeEvents) {
    const t = this.clock - this.since - LAND_FLY;
    if (t >= 0) {
      this.path = null;
      const k = clamp(t / LAND_LIE, 0, 1);
      const s = (CARPE_LONG + 15) * (1 - k) * (1 - k);
      const at = shoreSpot(this.spot, s);
      this.head.x = at.x;
      this.head.y = at.y;
      this.head.z = LIE_Z - 7 * k * k;
    }
    if (this.clock < this.until) {
      return;
    }
    this.enter("drink", this.plan.drink);
    this.taken = 0;
    const left = this.phaseLeft();
    for (const [k, s] of SCALES.entries()) {
      if (this.scales.length < Math.min(left, SCALES.length)) {
        const at = shoreSpot(this.spot, s, SCALE_OUT);
        this.scales.push({ k, x: at.x, y: at.y, z: 14 });
      }
    }
    this.slapAt = this.clock + 1200;
    events.drinking = true;
  }

  private slapAt = 0;

  /** Ce qu'il lui reste d'écailles avant la phase suivante */
  private phaseLeft(): number {
    const end = Math.round(
      (this.notches[this.shownPhase as 0 | 1 | 2] ?? 0) * this.maxHp
    );
    return this.hp - end;
  }

  private drink(events: CarpeEvents) {
    if (this.plan.slaps) {
      this.slaps(events);
    }
    const left = this.phaseLeft();
    if (this.taken < this.plan.most && left > 0 && this.clock < this.until) {
      return;
    }
    if (this.taken > 0 && this.clock < this.scaleAt + 450) {
      return;
    }
    if (left <= 0) {
      this.sink(this.shownPhase === 2 ? "call" : "rage");
      return;
    }
    if (this.taken === 0) {
      events.late = true;
      this.tell("late");
    }
    // (une reprise plus courte)
    this.moves = this.plan.moves.slice(this.plan.moves.length > 3 ? 2 : 1);
    this.sink("moves");
  }

  private slaps(events: CarpeEvents) {
    const now = this.clock;
    if (this.slap) {
      const { at, done } = this.slap;
      if (!done && now >= at) {
        this.slap.done = true;
        events.slapped = { x: this.slap.x, y: this.slap.y };
      }
      if (now >= at && now < at + SLAP_TIME) {
        this.strikeRound(events, this.slap, SLAP_R);
      }
      if (now >= at + 500) {
        this.slap = null;
      }
    } else if (now >= this.slapAt && now < this.until - SLAP_WARN) {
      const at = shoreSpot(this.spot, CARPE_LONG - 8, 24);
      this.slap = {
        x: at.x,
        y: at.y,
        from: now,
        at: now + SLAP_WARN,
        done: false,
      };
      this.slapAt = now + SLAP_EVERY;
      events.slapWarned = true;
      this.tell("slap");
    }
  }

  /** Dans le bassin, tout entière */
  private sink(next: Carpe["next"]) {
    this.clear();
    this.enter("sink", 950);
    this.next = next;
    const { head } = this;
    const dx = POOL.x - head.x;
    const dy = POOL.y - head.y;
    this.fly(
      this.clock,
      950,
      this.under(POOL),
      spot(0, 0, -420),
      spot(dx * 1.6, dy * 1.6, head.z > 40 ? 160 : 30)
    );
  }

  private sunk(events: CarpeEvents) {
    this.path = null;
    if (this.next === "rage") {
      this.shownPhase = this.phase;
      this.moves = [...this.plan.moves];
      this.enter("rage", RAGE);
      this.appear(spot(POOL.x, POOL.y, -40));
      this.fly(
        this.clock,
        RAGE,
        spot(0, 20, CARPE_HIGH + 20),
        spot(320, -120, -160),
        spot(-420, 120, 760)
      );
      events.phaseUp = true;
      events.surfaced = { x: POOL.x, y: POOL.y };
    } else if (this.next === "call") {
      this.shownPhase = 3;
      this.enter("call", CALL_TIME);
      this.poured = false;
      events.phaseUp = true;
      events.called = true;
      this.tell("rise", true);
    } else {
      this.nextMove(events, true);
    }
  }

  // ---- La montée ----

  private poured = false;

  private call(events: CarpeEvents) {
    const { kart } = this;
    // (un souffle pousse le kart hors de là où l'eau va tomber)
    if (underFall(kart.x, kart.y, 16) && !this.prey.airborne) {
      events.push = { x: 0, y: 2.2 };
    }
    if (!this.poured && this.clock - this.since >= CALL_FALL) {
      this.poured = true;
      events.poured = true;
    }
    if (this.clock >= this.until) {
      this.enter("sky", Infinity);
      this.appear(spot(0, SKY_FOOT - 40, -100));
      this.skyAt = 0;
      this.groundSince = this.clock;
      this.stepTo("wait", 500);
      this.tell("climb", true);
    }
  }

  private stepTo(step: SkyStep, time: number) {
    this.step = step;
    this.stepFrom = this.clock;
    this.stepUntil = this.clock + time;
  }

  private hide() {
    if (this.head.z > -200) {
      this.path = null;
      this.appear(spot(0, SKY_FOOT, -240));
    }
  }

  private sky(events: CarpeEvents, dt: number) {
    const { kart, clock: now } = this;
    const climbing = onFall(kart.x, kart.y, kart.z) && !this.high;
    if (climbing || this.high || this.prey.airborne) {
      this.groundSince = now;
    }
    const above =
      this.step === "arrive" || this.step === "slap" || this.step === "drink";
    if (this.high && !above) {
      this.crest = this.lane = null;
      this.scales.length = 0;
      this.mark = null;
      this.comeSource(events);
      return;
    }
    if (above && kart.z < SKY_FALL - 120) {
      this.scales.length = 0;
      this.wave = null;
      this.hide();
      this.stepTo("wait", 900);
    }
    switch (this.step) {
      case "wait": {
        if (now < this.stepUntil) {
          break;
        }
        if (climbing) {
          this.nextStep(events);
        } else if (!this.high && now - this.groundSince > GROUND_EASY) {
          this.stepTo("plunge", 1000 + DIVE_TIME + 300);
          this.splashed = false;
          const at = this.inside(kart.x, kart.y, 282);
          this.appear(spot(at.x, at.y, 520));
          this.mark = { ...at, from: now, at: now + 1000 + DIVE_FALL };
          events.locked = true;
        }
        break;
      }
      case "plunge": {
        const t = now - this.stepFrom - 1000;
        if (t >= 0 && t < DIVE_TIME) {
          this.plunge(events, t, 520);
        }
        if (now >= this.stepUntil) {
          this.mark = null;
          this.groundSince = now;
          this.stepTo("wait", 200);
        }
        break;
      }
      case "crest": {
        this.runCrest(events, dt, climbing);
        break;
      }
      case "lane": {
        this.runLane(events, climbing);
        break;
      }
      case "bubbles": {
        if (now >= this.stepUntil) {
          this.stepTo("wait", 200);
        }
        break;
      }
      case "station": {
        this.runStation();
        break;
      }
      case "arrive":
      case "slap":
      case "drink": {
        this.runSource(events);
        break;
      }
    }
  }

  private nextStep(events: CarpeEvents) {
    const { kart, clock: now } = this;
    if (this.skyAt >= SKY_STEPS.length) {
      this.skyAt = SKY_AGAIN;
    }
    const step = SKY_STEPS[this.skyAt++];
    // (tout près du bord, plus rien : la Source est là)
    if (kart.z > SKY_FALL - 110) {
      this.stepTo("wait", 300);
      return;
    }
    switch (step) {
      case "crest": {
        this.stepTo("crest", Infinity);
        let gap = (this.random() * 2 - 1) * CREST_GAPS;
        if (Math.abs(gap - kart.x) < 26) {
          gap = kart.x > 0 ? kart.x - 42 : kart.x + 42;
        }
        this.crest = {
          z: Math.min(kart.z + CREST_FROM, SKY_FALL),
          gap: clamp(gap, -CREST_GAPS, CREST_GAPS),
        };
        events.crest = true;
        this.tell("gap");

        break;
      }
      case "lane": {
        this.stepTo("lane", LANE_WARN + LANE_TIME);
        this.lane = { x: clamp(kart.x, -40, 40), at: now + LANE_WARN };
        this.laneHit = false;
        this.appear(spot(this.lane.x, SKY_FOOT + 6, kart.z + LANE_FROM + 200));
        events.laneWarned = true;
        this.tell("lane");

        break;
      }
      case "bubbles": {
        this.stepTo("bubbles", 1500);
        const side = kart.x > 0 ? -1 : 1;
        for (const [x, up] of [
          [side * 40, 170],
          [-side * 26, 235],
        ]) {
          const from = spot(x, SKY_FOOT + 6, kart.z + up);
          this.addBubble(from, { x, y: SKY_FOOT + 5 }, true);
        }
        events.blew = true;

        break;
      }
      default: {
        if (this.hp <= 1 || kart.z + STATION_UP > SKY_FALL - 40) {
          this.stepTo("wait", 200);
          return;
        }
        this.stepTo("station", STATION_COME + this.plan.drink);
        this.offered = false;
        const side = kart.x > 0 ? -1 : 1;
        const z = kart.z + STATION_UP;
        this.appear(spot(side * STATION_X, SKY_FOOT + 6, z - 330));
        this.fly(
          now,
          STATION_COME,
          spot(side * STATION_X, SKY_FOOT + 6, z),
          spot(0, 0, 60),
          spot(side * 60, 90, 420)
        );
        events.station = true;
        this.tell("station");
      }
    }
  }

  private runCrest(events: CarpeEvents, dt: number, climbing: boolean) {
    const crest = this.crest!;
    const { kart } = this;
    const before = crest.z;
    crest.z -= CREST_PACE * dt;
    const crossed = before >= kart.z - 3 && crest.z < kart.z + 5;
    if (climbing && crossed) {
      if (Math.abs(kart.x - crest.gap) > CREST_GAP - 4) {
        events.rock = true;
      }
      crest.z = kart.z - 5;
    }
    if (crest.z < kart.z - 90 || crest.z < 0) {
      this.crest = null;
      this.stepTo("wait", 250);
    }
  }

  private runLane(events: CarpeEvents, climbing: boolean) {
    const lane = this.lane!;
    const { kart, clock: now } = this;
    const t = now - lane.at;
    if (t >= 0) {
      if (!this.path) {
        this.appear(spot(lane.x, SKY_FOOT + 6, kart.z + LANE_FROM));
        events.dashed = true;
        this.fly(
          now,
          LANE_TIME,
          spot(lane.x, SKY_FOOT + 6, kart.z - 420),
          spot(0, 0, -900),
          spot(0, 0, -700)
        );
      }
      const passes =
        this.head.z < kart.z + 8 && this.head.z > kart.z - CARPE_LONG;
      if (
        climbing &&
        passes &&
        !this.laneHit &&
        Math.abs(kart.x - lane.x) < LANE_HALF + 3
      ) {
        this.laneHit = true;
        events.rock = true;
      }
    }
    if (now >= this.stepUntil) {
      this.lane = null;
      this.hide();
      this.stepTo("wait", 350);
    }
  }

  private offered = false;

  private runStation() {
    const { clock: now, kart } = this;
    const t = now - this.stepFrom;
    if (t >= STATION_COME && !this.offered) {
      const side = this.head.x > 0 ? 1 : -1;
      this.scales.push({
        k: 0,
        x: this.head.x - side * SCALE_OUT,
        y: SKY_FOOT + 10,
        z: this.head.z - STATION_SCALE,
      });
      // (une seule par halte)
      this.offered = true;
    }
    const done = this.offered && this.scales.length === 0;
    if (
      (done && now > this.scaleAt + 400) ||
      now >= this.stepUntil ||
      (t >= STATION_COME && kart.z > this.head.z + 70)
    ) {
      this.scales.length = 0;
      this.hide();
      this.stepTo("wait", 400);
    }
  }

  private comeSource(events: CarpeEvents) {
    this.stepTo("arrive", SUMMIT_COME);
    this.appear(spot(-150, SUMMIT_Y - 30, SKY_FALL - 60));
    this.fly(
      this.clock,
      SUMMIT_COME,
      spot(CARPE_LONG / 2, SUMMIT_Y, SKY_FALL + 5),
      spot(420, 0, -60),
      spot(-120, 60, 420)
    );
    events.summit = true;
    this.tell("summit", true);
  }

  private runSource(events: CarpeEvents) {
    const { clock: now } = this;
    if (this.step === "drink") {
      if (this.scales.length === 0 || now >= this.stepUntil) {
        this.scales.length = 0;
        if (now >= this.scaleAt + 500) {
          this.stepTo("slap", SUMMIT_WARN + 900);
          this.slap = {
            x: 0,
            y: SUMMIT_Y,
            from: now,
            at: now + SUMMIT_WARN,
            done: false,
          };
          events.slapWarned = true;
        }
      }
      return;
    }
    if (this.step === "slap") {
      if (this.slap && !this.slap.done && now >= this.slap.at) {
        this.slap.done = true;
        events.slapped = { x: 0, y: SUMMIT_Y };
        this.throwWave(this.slap, SUMMIT_PACE, SUMMIT_REACH);
      }
      if (now < this.stepUntil) {
        return;
      }
      this.slap = null;
      this.stepTo("drink", this.plan.drink);
      // (son écaille, chaque fois ailleurs sur son flanc)
      const x = [34, -34, 0][this.hp % 3];
      this.scales.push({
        k: 0,
        x,
        y: SUMMIT_Y + SCALE_OUT,
        z: SKY_FALL + 12,
      });
      events.drinking = true;
      return;
    }
    if (now >= this.stepUntil) {
      this.path = null;
      this.stepTo("slap", SUMMIT_WARN + 900);
      this.slap = {
        x: 0,
        y: SUMMIT_Y,
        from: now,
        at: now + SUMMIT_WARN,
        done: false,
      };
      events.slapWarned = true;
    }
  }

  // ---- Ses écailles, son corps, ses bulles ----

  private touchScales(events: CarpeEvents) {
    if (!this.open()) {
      return;
    }
    const { kart } = this;
    const fall = this.state === "sky" && !this.high;
    for (const one of this.scales) {
      const near = fall
        ? Math.abs(one.x - kart.x) < 20 && Math.abs(one.z - kart.z - 5) < 20
        : Math.abs(one.z - kart.z) < 40 &&
          Math.hypot(one.x - kart.x, one.y - kart.y) < SCALE_REACH;
      if (near) {
        this.pull(one);
        events.scale = { x: one.x, y: one.y, z: one.z };
        events.scored = true;
        return;
      }
    }
  }

  /** Allongée, elle repousse doucement le kart hors d'elle */
  private holdOff(events: CarpeEvents) {
    const { kart } = this;
    const lying =
      this.state === "drink" ||
      (this.state === "thirst" && this.clock - this.since > LAND_FLY + 300);
    if (lying) {
      for (let s = 6; s < CARPE_LONG - 25; s += 12) {
        const at = shoreSpot(this.spot, s);
        const dx = kart.x - at.x;
        const dy = kart.y - at.y;
        if (Math.hypot(dx, dy) < BODY_HALF) {
          const side = dx * at.nx + dy * at.ny > -6 ? 1.3 : -1.3;
          events.push = { x: at.nx * side, y: at.ny * side };
          return;
        }
      }
    } else if (
      this.high &&
      (this.step === "slap" || this.step === "drink") &&
      Math.abs(kart.y - SUMMIT_Y) < BODY_HALF
    ) {
      events.push = { x: 0, y: kart.y > SUMMIT_Y - 6 ? 1.3 : -1.3 };
    }
  }

  private moveBubbles(events: CarpeEvents, dt: number) {
    const { kart, clock: now, prey } = this;
    for (let k = this.bubbles.length - 1; k >= 0; k--) {
      const one = this.bubbles[k];
      const age = now - one.born;
      if (one.fall) {
        one.z -= 0.05 * dt;
        one.x = one.from.x + Math.sin(age / 700) * 8;
      } else if (age < BUBBLE_FALL) {
        const t = age / BUBBLE_FALL;
        one.x = one.from.x + (one.to.x - one.from.x) * t;
        one.y = one.from.y + (one.to.y - one.from.y) * t;
        one.z = one.from.z + (BUBBLE_R - 3 - one.from.z) * t + 60 * t * (1 - t);
      } else {
        const dx = kart.x - one.x;
        const dy = kart.y - one.y;
        const away = Math.hypot(dx, dy) || 1;
        const pace = Math.min(away, BUBBLE_PACE * dt) / away;
        one.x += dx * pace;
        one.y += dy * pace;
        one.z = BUBBLE_R - 3;
      }
      const touched = one.fall
        ? Math.hypot(one.x - kart.x, one.z - kart.z - 5) < BUBBLE_R + 3
        : age >= BUBBLE_FALL &&
          kart.z < 40 &&
          Math.hypot(one.x - kart.x, one.y - kart.y) < BUBBLE_R + 3;
      if (touched && !this.trap && now >= this.freeUntil && !prey.airborne) {
        this.bubbles.splice(k, 1);
        this.trap = { at: now, presses: 0 };
        events.trapped = true;
        this.tell("trapped", true);
      } else if (age > BUBBLE_LIFE || (one.fall && one.z < kart.z - 120)) {
        this.bubbles.splice(k, 1);
        events.popped = { x: one.x, y: one.y, z: one.z };
      }
    }
  }

  private held(events: CarpeEvents) {
    const { trap } = this;
    if (!trap) {
      return;
    }
    if (this.prey.pressed) {
      trap.presses++;
    }
    if (trap.presses >= PRESSES || this.clock - trap.at >= TRAP_TIME) {
      this.free(events);
    }
  }

  private free(events: CarpeEvents) {
    this.trap = null;
    this.freeUntil = this.clock + TRAP_FREE;
    events.freed = true;
    events.popped = { ...this.kart, z: this.kart.z + 8 };
    if (this.help?.text === CARPE_BUBBLES.trapped) {
      this.help = null;
    }
  }
}
