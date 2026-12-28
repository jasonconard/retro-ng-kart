import { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import { LENT_SCALE } from "../progression/shrink";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
  middleOf,
} from "./boss-foe";
import { CAP_RADIUS, CapRing, launchTo } from "./cap-ring";
import { FOREST_RADIUS, GrassForest } from "./grass-forest";
import { GroundWave, LATE } from "./ground-wave";
import { keepInside } from "./sand-serpent";
import { SPORE_GAP, SPORE_RADIUS, SporeClouds } from "./spore-clouds";

/**
 * Le Roi champignon (le boss des Forêts du nord), pur : aucun dessin
 * (roi-champignon-view.ts dessine ce qu'il dit), testé dans roi-champignon.spec.ts.
 *
 * Aucun objet ne le blesse : il faut lui retomber sur la couronne, lancé par un chapeau
 * de sa ronde (cap-ring.ts). Phase 1, « la ronde » : il bondit (cercle rouge), puis les
 * chapeaux sortent autour de lui et il souffle ses spores (spore-clouds.ts). Phase 2,
 * « les faux rois » : trois rois identiques, le vrai est le seul à avoir une ombre ; un
 * faux éclate en spores. Phase 3, « le géant » : ses pas font des ondes à sauter
 * (ground-wave.ts), les chapeaux lancent plus haut. Phase 4, « minuscule » : ses spores
 * rapetissent le kart (prêté : `lendsShrink`), l'herbe devient une forêt
 * (grass-forest.ts) ; revenu à sa vraie taille, tout petit, il détale : on lui fonce
 * dedans.
 *
 * Distances en px de la carte, temps en ms, hauteurs en px au-dessus du sol.
 */

export const KING_HP = 12;
export const KING_NOTCHES: readonly number[] = [9 / 12, 6 / 12, 3 / 12];

/** Son corps, le dessus de sa couronne, de combien on peut la manquer (px, taille 1) */
export const KING_RADIUS = 14;
export const CROWN_HEIGHT = 32;
export const CROWN_REACH = 20;
/** Géant, tant de fois plus */
export const GIANT = 2.1;

/** Ses bonds : leur vol, leur sommet ; dessous à la chute, un coup */
export const HOP_FLIGHT = 850;
export const HOP_TOP = 40;
export const LAND_RADIUS = 19;
/** En plein dessous (part du cercle) */
const SQUARELY = 0.5;
/** Géant : un pas, son pied, l'onde (px par ms), jusqu'où */
export const STEP_WARN = 850;
export const STEP_FLIGHT = 420;
export const STEP_LONG = 46;
export const STEP_RADIUS = 34;
export const STEP_TOP = 13;
export const KING_WAVE_SPEED = 0.13;
export const KING_WAVE_REACH = 245;

/** La ronde : ses chapeaux, son rayon ; autour du géant ; autour des trois rois */
export const RONDE = { count: 7, r: 92 } as const;
export const GIANT_RONDE = { count: 7, r: 118 } as const;
export const TRIO_RONDE = { count: 8, r: 132 } as const;
/** Les trois rois autour du milieu */
export const TRIO_AWAY = 62;

/** Il a pris un coup : le kart repart d'aussi haut, se pose aussi loin (px) */
const TOSS_HEIGHT = 16;
const TOSS_FAR = 62;
export const STUN_TIME = 1500;
/** Un vol qui passe au-dessus de la couronne compte à ceci près sous elle (px) */
const CROWN_UNDER = 12;

/** Grandir ; rapetisser le kart, l'herbe monte (ms) */
export const GROW_TIME = 2600;
export const SHRINK_SHOW = 3200;
/** Il disparaît dans ses spores, reparaît (ms) */
export const POOF_OUT = 450;
export const POOF_IN = 550;

/** Minuscule : il détale à cette part de la vitesse du kart, puis trébuche (ms) */
export const FLEE_PACE = 0.84;
export const FLEE_TIME = 4200;
export const TRIP_TIME = 1900;
/** On le touche à moins de tant (px, taille 1 : les deux rapetissés avec leur échelle) */
export const CATCH_REACH = 32;
/** Ses bouffées derrière lui (ms), une sur trois omise */
const PUFF_EVERY = 620;
const PUFF_RADIUS = 26;
const PUFF_WARN = 480;
const PUFF_STAY = 1500;
const FLEE_FIRST = 900;
/** Sa vitesse tant qu'on ne sait pas celle du kart (px par pas) */
const FLEE_GUESS = 0.9;

export const DEATH_TIME = 1500;
const FLEE_SPEED = 0.03;
const PHASE_PAUSE = 1300;
const FIRST_MOVE = 1500;
const BUBBLE_SHOWN = 3400;
const TICK = 1000 / 60;
/** Un nuage vise le kart dans tant de pas ; son virage compte jusque-là (rad par pas) */
const AHEAD = 62;
const TURN_MOST = 0.03;

export type KingMove = "hop" | "home" | "ronde" | "walk";

export interface KingPhase {
  /** L'annonce d'un bond, la pause entre deux coups */
  warn: number;
  wait: number;
  /** La ronde reste sortie ; les nuages d'une salve, le temps entre deux */
  ronde: number;
  clouds: number;
  every: number;
  cycle: readonly KingMove[];
}

export const KING_PHASES: readonly KingPhase[] = [
  {
    warn: 900,
    wait: 700,
    ronde: 9500,
    clouds: 3,
    every: 3600,
    cycle: ["hop", "hop", "home", "ronde"],
  },
  {
    warn: 950,
    wait: 700,
    ronde: 16_000,
    clouds: 2,
    every: 4200,
    cycle: ["ronde"],
  },
  {
    warn: STEP_WARN,
    wait: 800,
    ronde: 10_500,
    clouds: 0,
    every: 3000,
    cycle: ["walk", "ronde"],
  },
  { warn: 0, wait: 700, ronde: 0, clouds: 0, every: 0, cycle: [] },
];

/** Ce que donnent ses caisses : rien ne le blesse, elles aident à tenir et à filer */
export const KING_POWERS: readonly { power: PowerId; weight: number }[] = [
  { power: "shield", weight: 50 },
  { power: "carrot", weight: 50 },
];

export type KingState =
  | "wait"
  | "crouch"
  | "hop"
  | "ronde"
  | "stunned"
  | "phase"
  | "vanish"
  | "appear"
  | "grow"
  | "shrink"
  | "flee"
  | "trip"
  | "dead";

/** Un des rois : le vrai, ou un faux (phase 2) */
export interface King extends Point {
  facing: number;
  real: boolean;
  /** Debout, prêt à bondir, en l'air ; éclaté */
  pose: "stand" | "crouch" | "hop" | "gone";
  since: number;
  until: number;
  from: Point;
  to: Point;
}

export interface KingWave extends Point {
  at: number;
  reach: number;
  front: GroundWave;
}

export interface KingEvents extends BossEvents {
  crouched: boolean;
  landed: boolean;
  /** Un pas du géant */
  stomped: boolean;
  spores: boolean;
  /** La ronde sort, rentre */
  capsUp: boolean;
  capsDown: boolean;
  bounced: boolean;
  /** Une couronne touchée, un faux éclaté : où */
  crowned: Point | null;
  popped: Point | null;
  vanished: boolean;
  appeared: boolean;
  phaseUp: boolean;
  growing: boolean;
  shrinking: boolean;
  tripped: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.king.<id>) */
export const KING_BUBBLES = {
  hop: "Il bondit : sors du cercle rouge !",
  ronde: "Roule sur un chapeau, retombe sur sa couronne !",
  trio: "Trois rois, une seule ombre : c'est le vrai !",
  fake: "Un faux ! Il n'avait pas d'ombre",
  giant: "Ses pas font des ondes : saute !",
  high: "Les chapeaux te lancent plus haut : à toi !",
  small: "Tu rapetisses ! Rattrape-le entre les brins d'herbe",
  trip: "Il a trébuché : fonce-lui dedans !",
} as const;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = (t: number) => t * t * (3 - 2 * t);
const share = (t: number) => Math.min(1, Math.max(0, t));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class RoiChampignon implements BossFoe {
  hp = KING_HP;
  readonly maxHp = KING_HP;
  readonly phases = KING_PHASES.length;
  readonly notches = KING_NOTCHES;
  /** Il lui faut la hauteur du kart au-dessus du sol (BossPrey.z) */
  readonly needsHeight = true;
  state: KingState = "wait";
  since: number;
  until: number;
  readonly kings: King[] = [];
  readonly waves: KingWave[] = [];
  readonly clouds = new SporeClouds();
  readonly caps = new CapRing();
  readonly forest: GrassForest;
  hurtAt = -Infinity;

  private shownPhase = 0;
  private step = 0;
  private steps = 0;
  private nextAct = 0;
  private acts = 0;
  /** Le géant frappe du pied sur place pendant sa ronde */
  private last = -1;
  private prey: BossPrey;
  /** La vitesse du kart (px par pas), pour détaler à sa mesure */
  private pace = FLEE_GUESS;
  private puffs = 0;
  private nextPuff = 0;
  private closed = false;
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & { radius: number },
    start: number,
    private readonly random: () => number = Math.random,
    /** La taille du kart rapetissé (progression/shrink.ts), et la sienne alors */
    readonly small = LENT_SCALE
  ) {
    this.since = start;
    this.until = start + FIRST_MOVE;
    this.forest = new GrassForest(arena);
    this.kings = [this.king(arena, true, start)];
    this.prey = { x: arena.x, y: arena.y, vx: 0, vy: 0, airborne: false };
  }

  private king(at: Point, real: boolean, now: number): King {
    return {
      x: at.x,
      y: at.y,
      facing: 0,
      real,
      pose: "stand",
      since: now,
      until: now,
      from: { x: at.x, y: at.y },
      to: { x: at.x, y: at.y },
    };
  }

  /** Le vrai */
  get real(): King {
    return this.kings.find((one) => one.real) ?? this.kings[0];
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'il joue encore : le coup qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  get phaseInfo(): KingPhase {
    return KING_PHASES[this.shownPhase];
  }

  get clock(): number {
    return this.last;
  }

  /** Ses spores rapetissent le kart : prêté jusqu'à la fin du combat */
  get lendsShrink(): boolean {
    return this.shownPhase === 3 && this.state !== "dead";
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** Sa taille (1 : la sienne) */
  scale(now: number): number {
    if (this.state === "grow") {
      return 1 + (GIANT - 1) * ease(this.progress(now));
    }
    if (this.state === "shrink") {
      return (
        GIANT + (this.small - GIANT) * ease(share(this.progress(now) * 1.6))
      );
    }
    if (this.shownPhase === 2) {
      return GIANT;
    }
    return this.shownPhase === 3 ? this.small : 1;
  }

  /** L'herbe est devenue une forêt (0..1) */
  grown(now: number): number {
    if (this.shownPhase < 3) {
      return 0;
    }
    if (this.state === "shrink") {
      return ease(share(this.progress(now) * 1.5 - 0.5));
    }
    return this.state === "dead"
      ? 1 - ease(share((now - this.since) / DEATH_TIME))
      : 1;
  }

  /** Cachés dans leurs spores (0 : là, 1 : disparus) */
  hidden(now: number): number {
    if (this.state === "vanish") {
      return ease(this.progress(now));
    }
    return this.state === "appear" ? 1 - ease(this.progress(now)) : 0;
  }

  /** La hauteur d'un roi au-dessus du sol (en l'air pendant un bond, un pas) */
  lift(king: King, now: number): number {
    if (king.pose !== "hop") {
      return 0;
    }
    const time = king.until - king.since;
    const t = time > 0 ? share((now - king.since) / time) : 1;
    const top = this.shownPhase === 2 ? STEP_TOP : HOP_TOP;
    return 4 * top * t * (1 - t);
  }

  /** Une ombre au sol ? Le vrai seulement */
  shaded(king: King): boolean {
    return king.real && king.pose !== "gone";
  }

  crownHeight(now: number): number {
    return CROWN_HEIGHT * this.scale(now);
  }

  crownReach(now: number): number {
    return 8 + (CROWN_REACH - 8 + 6) * this.scale(now);
  }

  /** Sa couronne peut être touchée : la ronde est sortie, ou il a trébuché */
  weak(now: number): boolean {
    if (this.hp <= 0) {
      return false;
    }
    if (this.state === "ronde") {
      return this.caps.ready(now) || this.caps.flight !== null;
    }
    return this.state === "trip";
  }

  /** Les rois debout (rien n'y dit lequel est le vrai) */
  private standing(): King[] {
    return this.kings.filter((one) => one.pose === "stand");
  }

  // ---- Ce que les objets en voient : rien ne le blesse ----

  target(): BossTarget | null {
    return null;
  }

  reached(): boolean {
    return false;
  }

  struck(): boolean {
    return false;
  }

  struckBy(): boolean {
    return false;
  }

  powers() {
    return KING_POWERS;
  }

  weakTargets(now: number): BossTarget[] {
    if (!this.weak(now)) {
      return [];
    }
    const z = this.crownHeight(now) + 4;
    return this.kings
      .filter((one) => one.pose !== "gone")
      .map((one) => ({ x: one.x, y: one.y, z, radius: CROWN_REACH }));
  }

  anchor(): (Point & { z: number }) | null {
    const now = Math.max(this.last, this.since);
    // (trois rois : au milieu, elle ne dit pas lequel parle)
    if (this.kings.length > 1) {
      return { x: this.arena.x, y: this.arena.y, z: CROWN_HEIGHT + 18 };
    }
    const { x, y } = this.real;
    return { x, y, z: this.crownHeight(now) + 9 };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  /** Ciblé : le milieu des rois, sans dire lequel est le vrai */
  gaze(): Point | undefined {
    return middleOf(this.kings.filter((one) => one.pose !== "gone"));
  }

  radarMarks(): BossRadarMarks {
    if (this.state === "vanish" || this.state === "appear") {
      return { body: null, warning: null };
    }
    const [first, ...others] = this.kings.filter((one) => one.pose !== "gone");
    const leaping = this.kings.find(
      (one) => one.pose === "crouch" || one.pose === "hop"
    );
    return { body: first ?? null, warning: leaping?.to ?? null, others };
  }

  /** La phase de sa vie d'à présent, tout de suite (hubDebug.bossPhase) */
  restart() {
    this.caps.flight = null;
    this.enter("wait", Math.max(this.last, this.since), 0);
  }

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.hurtAt += waited;
    this.nextAct += waited;
    this.nextPuff += waited;
    if (this.last >= 0) {
      this.last += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
    for (const king of this.kings) {
      king.since += waited;
      king.until += waited;
    }
    for (const wave of this.waves) {
      wave.at += waited;
      wave.front.shift(waited);
    }
    this.clouds.shift(waited);
    this.caps.shift(waited);
  }

  // ---- Un pas ----

  tick(now: number, prey: BossPrey): KingEvents {
    const events: KingEvents = {
      heavy: false,
      rock: false,
      died: false,
      push: null,
      jump: false,
      launch: 0,
      turn: 0,
      scored: false,
      crouched: false,
      landed: false,
      stomped: false,
      spores: false,
      capsUp: false,
      capsDown: false,
      bounced: false,
      crowned: null,
      popped: null,
      vanished: false,
      appeared: false,
      phaseUp: false,
      growing: false,
      shrinking: false,
      tripped: false,
    };
    const dt = this.last < 0 ? TICK : Math.min(100, now - this.last);
    this.last = now;
    this.prey = prey;
    if (this.state === "dead") {
      this.runAway(now, dt, prey);
      return events;
    }
    if (this.hp <= 0) {
      this.die(now, events);
      return events;
    }
    this.fly(now, prey, events);
    this.stepWaves(now, dt, prey, events);
    const deep = this.lendsShrink ? 4 : undefined;
    if (this.clouds.tick(now, dt, prey, deep)) {
      events.rock = true;
    }
    this.bounce(now, prey, events);
    for (const king of this.kings) {
      this.moveKing(king, now, dt, prey, events);
    }
    this.act(now, dt, prey, events);
    this.lean(now, prey, events);
    this.brush(now, prey, events);
    return events;
  }

  private act(now: number, dt: number, prey: BossPrey, events: KingEvents) {
    const done = now >= this.until;
    switch (this.state) {
      case "wait": {
        if (done) {
          this.next(now, prey, events);
        }
        break;
      }
      case "crouch":
      case "hop": {
        // (ses bonds, ses pas : moveKing ; ici, la suite)
        if (this.real.pose === "stand") {
          this.after(now, prey, events);
        }
        break;
      }
      case "ronde": {
        this.ronde(now, prey, events);
        break;
      }
      case "stunned":
      case "phase": {
        if (done) {
          this.recover(now, events);
        }
        break;
      }
      case "vanish": {
        if (done) {
          this.shuffle(now, prey);
          this.enter("appear", now, POOF_IN);
          events.appeared = true;
        }
        break;
      }
      case "appear": {
        if (done && this.shownPhase === 1) {
          this.openRonde(now, prey, events);
        } else if (done) {
          this.startFlee(now);
        }
        break;
      }
      case "grow": {
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "shrink": {
        if (done) {
          this.startFlee(now);
        }
        break;
      }
      case "flee": {
        this.flee(now, dt, prey);
        this.touch(now, prey, events);
        if (this.state === "flee" && done) {
          this.enter("trip", now, TRIP_TIME);
          this.tell("trip", now);
          events.tripped = true;
        }
        break;
      }
      case "trip": {
        this.touch(now, prey, events);
        if (this.state === "trip" && done) {
          this.startFlee(now);
        }
        break;
      }
    }
  }

  private enter(state: KingState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  private rest(now: number) {
    this.enter("wait", now, this.phaseInfo.wait);
  }

  private next(now: number, prey: BossPrey, events: KingEvents) {
    // (la phase changée par le débogage)
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
      return;
    }
    const { cycle } = this.phaseInfo;
    const move = cycle[this.step++ % Math.max(1, cycle.length)];
    switch (move) {
      case "hop":
      case "home": {
        this.leap(this.real, this.leapSpot(prey, move === "home"), now, events);
        this.enter("crouch", now, 0);
        this.tell("hop", now);
        break;
      }
      case "walk": {
        this.steps = 3;
        this.tell("giant", now);
        this.stride(now, prey, events);
        break;
      }
      case "ronde": {
        if (this.shownPhase === 1) {
          this.vanish(now, events);
        } else {
          this.openRonde(now, prey, events);
        }
        break;
      }
      default: {
        this.startFlee(now);
      }
    }
  }

  /** Un bond ou un pas vient de finir */
  private after(now: number, prey: BossPrey, events: KingEvents) {
    if (this.shownPhase === 2 && --this.steps > 0) {
      this.stride(now, prey, events);
      return;
    }
    this.rest(now);
  }

  // ---- Ses bonds, ses pas ----

  private leap(king: King, to: Point, now: number, events: KingEvents) {
    king.to = to;
    king.pose = "crouch";
    king.since = now;
    king.until = now + this.phaseInfo.warn;
    events.crouched = true;
  }

  /** Là où sera le kart, à peine moins loin ; ou vers le milieu, pour sa ronde */
  private leapSpot(prey: BossPrey, home: boolean): Point {
    const ticks = ((this.phaseInfo.warn + HOP_FLIGHT) / TICK) * 0.88;
    const spot = this.inside(this.ahead(prey, ticks), KING_RADIUS + 14);
    const most = home ? this.arena.radius - RONDE.r - 24 : Infinity;
    return this.within(spot, most);
  }

  /** Où sera le kart dans `ticks` pas, sa vitesse et son virage gardés */
  private ahead(prey: BossPrey, ticks: number): Point {
    const turn = Math.max(-TURN_MOST, Math.min(TURN_MOST, prey.turn ?? 0));
    const speed = Math.hypot(prey.vx, prey.vy);
    const way = Math.atan2(prey.vx, prey.vy);
    if (Math.abs(turn) < 0.001) {
      return { x: prey.x + prey.vx * ticks, y: prey.y + prey.vy * ticks };
    }
    // (l'arc : le cap tourne de `turn` à chaque pas)
    const end = way + turn * ticks;
    return {
      x: prey.x + (speed / turn) * (Math.cos(way) - Math.cos(end)),
      y: prey.y + (speed / turn) * (Math.sin(end) - Math.sin(way)),
    };
  }

  private stride(now: number, prey: BossPrey, events: KingEvents) {
    const king = this.real;
    const dx = prey.x - king.x;
    const dy = prey.y - king.y;
    const far = Math.hypot(dx, dy) || 1;
    // (jamais jusque sur le kart : ses ondes suffisent)
    const long = Math.max(0, Math.min(STEP_LONG, far - STEP_RADIUS));
    const most = this.arena.radius - GIANT_RONDE.r - 20;
    const to = this.within(
      { x: king.x + (dx / far) * long, y: king.y + (dy / far) * long },
      most
    );
    this.leap(king, to, now, events);
    this.enter("crouch", now, 0);
  }

  private moveKing(
    king: King,
    now: number,
    dt: number,
    prey: BossPrey,
    events: KingEvents
  ) {
    const speed = this.shownPhase === 2 ? 0.0016 : 0.0035;
    if (king.pose === "stand") {
      if (this.state !== "stunned" && this.shownPhase < 3) {
        this.look(king, prey, dt, speed);
      }
      return;
    }
    if (king.pose === "crouch") {
      if (apart(king, king.to) > 4) {
        this.look(king, king.to, dt, 0.008);
      }
      if (now >= king.until) {
        king.from = { x: king.x, y: king.y };
        king.pose = "hop";
        king.since = now;
        king.until = now + (this.shownPhase === 2 ? STEP_FLIGHT : HOP_FLIGHT);
      }
      return;
    }
    if (king.pose === "hop") {
      const t = share((now - king.since) / (king.until - king.since));
      king.x = king.from.x + (king.to.x - king.from.x) * t;
      king.y = king.from.y + (king.to.y - king.from.y) * t;
      if (now >= king.until) {
        king.pose = "stand";
        this.land(king, now, prey, events);
      }
    }
  }

  private land(king: King, now: number, prey: BossPrey, events: KingEvents) {
    const giant = this.shownPhase === 2;
    events.landed = !giant;
    events.stomped = giant;
    const under = giant ? STEP_RADIUS : LAND_RADIUS;
    // (en plein dessous : un coup lourd ; pris par le bord : un cœur)
    const off = prey.airborne ? Infinity : apart(prey, king);
    if (off < under * SQUARELY) {
      events.heavy = true;
    } else if (off < under) {
      events.rock = true;
    }
    if (giant) {
      this.waves.push({
        x: king.x,
        y: king.y,
        at: now,
        reach: KING_WAVE_REACH,
        front: new GroundWave(king.x, king.y, KING_WAVE_SPEED, KING_WAVE_REACH),
      });
    }
  }

  private stepWaves(
    now: number,
    dt: number,
    prey: BossPrey,
    events: KingEvents
  ) {
    for (let k = this.waves.length - 1; k >= 0; k--) {
      const wave = this.waves[k];
      const r = (now - wave.at) * KING_WAVE_SPEED;
      if (r > wave.reach + KING_WAVE_SPEED * LATE) {
        this.waves.splice(k, 1);
        continue;
      }
      const { hit, cue } = wave.front.step(now, dt, r, prey);
      events.rock ||= hit;
      events.jump ||= cue;
    }
  }

  // ---- La ronde ----

  private openRonde(now: number, prey: BossPrey, events: KingEvents) {
    const { ronde } = this.phaseInfo;
    const kind = [RONDE, TRIO_RONDE, GIANT_RONDE][this.shownPhase] ?? RONDE;
    const middle = this.shownPhase === 1 ? this.arena : this.real;
    // (jamais sous le kart : il tournerait sur place)
    const way = Math.atan2(prey.y - middle.y, prey.x - middle.x);
    this.caps.open(middle, kind.r, kind.count, way + Math.PI / kind.count, now);
    this.enter("ronde", now, ronde);
    this.nextAct = now + (this.shownPhase === 2 ? 1700 : 500);
    this.acts = 0;
    this.closed = false;
    this.tell(["ronde", "trio", "high"][this.shownPhase] as "ronde", now);
    events.capsUp = true;
  }

  private ronde(now: number, prey: BossPrey, events: KingEvents) {
    const { every, clouds, wait } = this.phaseInfo;
    const left = this.until - now;
    if (left <= 0) {
      // (un kart encore en vol : il a le droit de retomber dessus)
      if (this.caps.flight?.attack) {
        return;
      }
      this.closeRonde(now, events);
      this.enter("wait", now, wait);
      return;
    }
    // (les derniers instants : les chapeaux rentrent, plus d'attaque)
    if (left < 900 && !this.closed) {
      this.closeRonde(now, events);
    }
    if (now < this.nextAct || left < 2600) {
      return;
    }
    this.nextAct = now + every;
    this.acts++;
    if (this.shownPhase === 2) {
      // (il frappe du pied, sur place)
      const { x, y } = this.real;
      if (!this.caps.flight) {
        this.leap(this.real, { x, y }, now, events);
      }
      return;
    }
    if (this.shownPhase === 1 && this.acts % 2 === 0 && !this.caps.flight) {
      this.trioLeap(now, prey, events);
      return;
    }
    this.blow(now, prey, clouds, events);
  }

  private closeRonde(now: number, events: KingEvents) {
    if (!this.closed) {
      this.closed = true;
      this.caps.close(now);
      events.capsDown = true;
    }
  }

  /** Un des trois bondit vers le kart, sans se poser contre un autre */
  private trioLeap(now: number, prey: BossPrey, events: KingEvents) {
    const ready = this.standing();
    const king = ready[Math.floor(this.random() * ready.length)];
    if (!king) {
      return;
    }
    const to = this.within(this.leapSpot(prey, false), TRIO_RONDE.r - 34);
    const others = this.kings.filter((one) => one !== king);
    if (
      others.some((one) => one.pose !== "gone" && apart(one, to) < 44) ||
      this.caps.near(to.x, to.y, KING_RADIUS)
    ) {
      this.blow(now, prey, this.phaseInfo.clouds, events);
      return;
    }
    this.leap(king, to, now, events);
  }

  /** Une salve de spores : un nuage là où sera le kart, les autres espacés */
  private blow(now: number, prey: BossPrey, count: number, events: KingEvents) {
    const spots: Point[] = [];
    const fits = (spot: Point) =>
      this.kings.every(
        (one) => one.pose === "gone" || apart(one, spot) > SPORE_RADIUS + 16
      ) && !this.clouds.covers(spot.x, spot.y, SPORE_RADIUS + SPORE_GAP);
    const first = this.inside(this.ahead(prey, AHEAD), SPORE_RADIUS);
    if (fits(first)) {
      spots.push(first);
      this.clouds.add(first, now);
    }
    const { x, y, r } = this.caps;
    for (let tries = 0; spots.length < count && tries < 40; tries++) {
      // (sur la ronde : le chemin des chapeaux, jamais fermé)
      const a = this.random() * Math.PI * 2;
      const away = r - 10 + this.random() * 40;
      const spot = this.inside(
        { x: x + Math.cos(a) * away, y: y + Math.sin(a) * away },
        SPORE_RADIUS
      );
      if (fits(spot)) {
        spots.push(spot);
        this.clouds.add(spot, now);
      }
    }
    events.spores = spots.length > 0;
  }

  /** Le kart sur un chapeau : lancé */
  private bounce(now: number, prey: BossPrey, events: KingEvents) {
    const vz = this.caps.tick(
      now,
      prey,
      this.standing(),
      this.crownHeight(now)
    );
    if (vz > 0) {
      events.launch = vz;
      events.bounced = true;
    }
  }

  /** Son vol : mené vers la couronne visée ; il y retombe, ou non */
  private fly(now: number, prey: BossPrey, events: KingEvents) {
    const step = this.caps.fly(prey);
    if (!step) {
      return;
    }
    if (step.push) {
      events.push = step.push;
    }
    events.turn = step.turn;
    const { flight } = this.caps;
    const z = prey.z ?? Infinity;
    if (!flight?.attack || this.state !== "ronde") {
      return;
    }
    const top = this.crownHeight(now);
    // (en redescendant : passé le sommet de son vol)
    if (flight.step < flight.ticks * 0.6 || z > top + 3) {
      return;
    }
    if (z < top - CROWN_UNDER * this.scale(now)) {
      return;
    }
    const reach = this.crownReach(now);
    const king = this.standing().find((one) => apart(one, prey) < reach);
    if (!king) {
      return;
    }
    this.toss(king, prey, top, events);
    if (king.real) {
      this.crowned(king, now, events);
    } else {
      this.burst(king, now, events);
    }
  }

  /** Renvoyé de la couronne : il se pose plus loin, là où rien ne l'attend */
  private toss(king: King, prey: BossPrey, top: number, events: KingEvents) {
    const way = Math.atan2(prey.vx, prey.vy);
    const far = TOSS_FAR + KING_RADIUS * this.scale(this.last);
    let to: Point | null = null;
    for (let k = 0; k < 12 && !to; k++) {
      const a = way + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
      const spot = {
        x: king.x + Math.sin(a) * far,
        y: king.y + Math.cos(a) * far,
      };
      const free =
        apart(spot, this.arena) < this.arena.radius - 16 &&
        !this.clouds.covers(spot.x, spot.y, 10) &&
        this.kings.every(
          (one) => one.pose === "gone" || apart(one, spot) > KING_RADIUS + 16
        );
      to = free ? spot : null;
    }
    to ??= this.inside({ x: king.x, y: king.y + far }, 16);
    const vz = launchTo(TOSS_HEIGHT);
    this.caps.start(to, vz, -top, false);
    events.launch = vz;
    events.push = null;
  }

  /** Touché : un point, un cran jamais franchi d'un coup */
  private crowned(king: King, now: number, events: KingEvents) {
    this.hp--;
    this.hurtAt = now;
    events.scored = true;
    events.crowned = { x: king.x, y: king.y };
    this.waves.length = 0;
    this.closeRonde(now, events);
    for (const one of this.kings) {
      if (!one.real) {
        one.pose = "gone";
      }
    }
    this.enter("stunned", now, STUN_TIME);
  }

  /** Un faux : il éclate, ses spores restent là */
  private burst(king: King, now: number, events: KingEvents) {
    king.pose = "gone";
    king.since = now;
    events.popped = { x: king.x, y: king.y };
    this.clouds.add(king, now, SPORE_RADIUS, 500);
    this.tell("fake", now, true);
  }

  // ---- D'une phase à l'autre ----

  private recover(now: number, events: KingEvents) {
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
    } else if (this.shownPhase === 1) {
      this.vanish(now, events);
    } else {
      this.rest(now);
    }
  }

  private changePhase(now: number, events: KingEvents) {
    this.shownPhase = this.phase;
    this.step = 0;
    this.clouds.clear();
    this.caps.close(now);
    this.waves.length = 0;
    const { x, y } = this.real;
    this.kings.splice(0, this.kings.length, this.king({ x, y }, true, now));
    events.phaseUp = true;
    switch (this.shownPhase) {
      case 1: {
        this.vanish(now, events);
        break;
      }
      case 2: {
        this.enter("grow", now, GROW_TIME);
        events.growing = true;
        break;
      }
      case 3: {
        this.enter("shrink", now, SHRINK_SHOW);
        this.pace = FLEE_GUESS;
        this.tell("small", now);
        events.shrinking = true;
        break;
      }
      default: {
        this.enter("phase", now, PHASE_PAUSE);
      }
    }
  }

  private vanish(now: number, events: KingEvents) {
    this.enter("vanish", now, POOF_OUT);
    events.vanished = true;
  }

  /** Ils reparaissent : trois en triangle, le vrai au hasard ; ou lui seul, plus loin */
  private shuffle(now: number, prey: BossPrey) {
    if (this.shownPhase === 1) {
      const a = this.random() * Math.PI * 2;
      const real = Math.floor(this.random() * 3);
      this.kings.splice(0, this.kings.length);
      for (let k = 0; k < 3; k++) {
        const way = a + (k * Math.PI * 2) / 3;
        const king = this.king(
          {
            x: this.arena.x + Math.cos(way) * TRIO_AWAY,
            y: this.arena.y + Math.sin(way) * TRIO_AWAY,
          },
          k === real,
          now
        );
        king.facing = Math.atan2(prey.x - king.x, prey.y - king.y);
        this.kings.push(king);
      }
      return;
    }
    // (minuscule : derrière une tige, ni trop près ni trop loin)
    const king = this.real;
    for (let tries = 0; tries < 30; tries++) {
      const a = this.random() * Math.PI * 2;
      const away = 48 + this.random() * 26;
      const spot = {
        x: prey.x + Math.sin(a) * away,
        y: prey.y + Math.cos(a) * away,
      };
      if (
        apart(spot, this.arena) < FOREST_RADIUS - 30 &&
        !this.forest.blocked(spot.x, spot.y, 5)
      ) {
        king.x = spot.x;
        king.y = spot.y;
        king.facing = a;
        return;
      }
    }
    king.x = this.arena.x;
    king.y = this.arena.y;
  }

  // ---- Minuscule : il détale ----

  private startFlee(now: number) {
    this.enter("flee", now, FLEE_TIME);
    this.nextPuff = now + FLEE_FIRST;
  }

  private flee(now: number, dt: number, prey: BossPrey) {
    const king = this.real;
    const speed = Math.hypot(prey.vx, prey.vy);
    // (à la mesure du kart : sa vitesse de croisière, vite apprise, lente à oublier)
    this.pace += (speed - this.pace) * (speed > this.pace ? 0.04 : 0.004);
    const pace = Math.min(1.8, Math.max(0.35, this.pace)) * FLEE_PACE;
    const away = Math.atan2(king.x - prey.x, king.y - prey.y);
    const ox = this.arena.x - king.x;
    const oy = this.arena.y - king.y;
    const out = Math.hypot(ox, oy) / (FOREST_RADIUS - 34);
    // (près du bord, il revire : le long du bord, du côté où il allait)
    let want = away + Math.sin((now - this.since) / 700) * 0.7;
    if (out > 0.72) {
      const home = Math.atan2(ox, oy);
      const side = wrap(king.facing - home) >= 0 ? 1 : -1;
      want = home + side * (1.35 - Math.min(1.1, (out - 0.72) * 4));
    }
    const way = this.forest.steer(king, king.facing, want, 3.4);
    const turn = wrap(way - king.facing);
    const most = 0.0075 * dt;
    king.facing = wrap(king.facing + Math.max(-most, Math.min(most, turn)));
    const go = (pace * dt) / TICK;
    const kept = this.within(
      {
        x: king.x + Math.sin(king.facing) * go,
        y: king.y + Math.cos(king.facing) * go,
      },
      FOREST_RADIUS - 22
    );
    king.x = kept.x;
    king.y = kept.y;
    if (now >= this.nextPuff && this.until - now > 700) {
      this.nextPuff = now + PUFF_EVERY;
      this.puffs++;
      if (this.puffs % 3 !== 0) {
        this.clouds.add(
          king,
          now,
          PUFF_RADIUS * this.small,
          PUFF_WARN,
          PUFF_STAY
        );
      }
    }
  }

  /** Le kart l'a rattrapé */
  private touch(now: number, prey: BossPrey, events: KingEvents) {
    const king = this.real;
    if (apart(king, prey) >= CATCH_REACH * this.small) {
      return;
    }
    this.hp--;
    this.hurtAt = now;
    this.clouds.clear();
    events.scored = true;
    events.crowned = { x: king.x, y: king.y };
    if (this.hp > 0) {
      this.vanish(now, events);
    }
  }

  // ---- Battu ----

  private die(now: number, events: KingEvents) {
    this.enter("dead", now, DEATH_TIME);
    this.waves.length = 0;
    this.clouds.clear();
    this.caps.clear();
    const { x, y } = this.real;
    this.kings.splice(0, this.kings.length, this.king({ x, y }, true, now));
    events.died = true;
  }

  /** Sa couronne trop grande sur les yeux, il s'enfuit */
  private runAway(now: number, dt: number, prey: BossPrey) {
    if (now - this.since < DEATH_TIME * 0.6) {
      return;
    }
    const king = this.real;
    this.look(
      king,
      { x: king.x * 2 - prey.x, y: king.y * 2 - prey.y },
      dt,
      0.01
    );
    const way = king.facing + Math.sin((now - this.since) / 140) * 0.5;
    const kept = this.within(
      {
        x: king.x + Math.sin(way) * FLEE_SPEED * dt,
        y: king.y + Math.cos(way) * FLEE_SPEED * dt,
      },
      this.arena.radius - 12
    );
    king.x = kept.x;
    king.y = kept.y;
  }

  // ---- Le reste ----

  /** Contre une tige : le petit kart glisse autour, il n'y reste jamais planté */
  private brush(now: number, prey: BossPrey, events: KingEvents) {
    if (this.grown(now) < 0.9) {
      return;
    }
    const out = this.forest.around(prey, 5 * this.small);
    if (out) {
      events.push = {
        x: (events.push?.x ?? 0) + out.x,
        y: (events.push?.y ?? 0) + out.y,
      };
    }
  }

  /** Contre un roi debout : repoussé doucement, sans mal */
  private lean(now: number, prey: BossPrey, events: KingEvents) {
    if (this.shownPhase === 3 || this.hidden(now) > 0.5) {
      return;
    }
    const scale = this.scale(now);
    if (
      prey.airborne &&
      (this.caps.flight || (prey.z ?? Infinity) > CROWN_HEIGHT * scale)
    ) {
      return;
    }
    for (const king of this.kings) {
      if (king.pose === "gone" || this.lift(king, now) > 6) {
        continue;
      }
      const dx = prey.x - king.x;
      const dy = prey.y - king.y;
      const d = Math.hypot(dx, dy) || 1;
      const inside = KING_RADIUS * scale + 3 - d;
      if (inside > 0) {
        const out = Math.min(3.2, inside * 0.5 + 0.8);
        events.push = {
          x: (events.push?.x ?? 0) + (dx / d) * out,
          y: (events.push?.y ?? 0) + (dy / d) * out,
        };
      }
    }
  }

  private inside(point: Point, keep: number): Point {
    return keepInside(point, this.arena, keep);
  }

  /** À `most` px du milieu, au plus */
  private within(point: Point, most: number): Point {
    const d = apart(point, this.arena);
    return d <= most
      ? point
      : {
          x: this.arena.x + ((point.x - this.arena.x) / d) * most,
          y: this.arena.y + ((point.y - this.arena.y) / d) * most,
        };
  }

  private look(king: King, at: Point, dt: number, speed: number) {
    const turn = wrap(Math.atan2(at.x - king.x, at.y - king.y) - king.facing);
    const max = speed * dt;
    king.facing = wrap(king.facing + Math.max(-max, Math.min(max, turn)));
  }

  private tell(key: keyof typeof KING_BUBBLES, now: number, again = false) {
    if (this.told.has(key) && !again) {
      return;
    }
    this.told.add(key);
    this.help = { text: KING_BUBBLES[key], until: now + BUBBLE_SHOWN };
  }
}

/** Le bord d'un chapeau de la ronde ne touche jamais un roi (px, pour les essais) */
export const RONDE_ROOM = RONDE.r - CAP_RADIUS - KING_RADIUS;
