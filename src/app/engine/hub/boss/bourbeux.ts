import { Point } from "../../models/point";
import type { BossPuddle } from "./boss-catalog";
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
import { GroundWave, LATE } from "./ground-wave";
import { keepInside } from "./sand-serpent";
import {
  MEDIUM_WAVE,
  pieceLift,
  pieceSize,
  SlimePiece,
  SlimeSwarm,
} from "./slime-swarm";
import { SwampFlood, WHIRL_REACH } from "./swamp-flood";

/**
 * Le Grand Bourbeux (le boss du marais), pur : aucun dessin (bourbeux-view.ts dessine
 * ce qu'il dit), testé dans bourbeux.spec.ts.
 *
 * Un gros slime glouton, sur le sol. Phase 1, « il a faim » : il bondit là où sera le
 * kart (son ombre l'annonce), et sa chute lance une onde au sol à sauter ; il aspire
 * tout devant lui, la bouche grande ouverte ; il gonfle, et s'il n'est pas percé à
 * temps il éclate en gouttes dont les cercles s'annoncent au sol. Phase 2, « il
 * plonge » : il fond dans une flaque et ressort d'une autre — les grosses bulles
 * disent laquelle, les petites mentent — puis rampe vers le kart en laissant une bave
 * qui glisse. Phase 3, « il se divise » (slime-swarm.ts) : deux moyens à percer, leurs
 * petits à écraser avant qu'ils ne se recollent. Phase 4, « le marais déborde »
 * (swamp-flood.ts) : il boit ses flaques, devient énorme et sombre, l'eau monte et le
 * kart flotte ; il frappe l'eau (des vagues à sauter), ouvre un tourbillon ; son
 * dernier gonflement, géant, est le seul à pouvoir le finir.
 *
 * Il ne se blesse que la bouche ouverte (l'objet avalé lui saute dans le ventre) et
 * gonflé (percé, il file en se dégonflant) ; sinon il absorbe tout. Un coup ne fait
 * jamais franchir plus d'un cran.
 *
 * Distances en px de la carte, temps en ms, hauteurs en px au-dessus du sol.
 */

export const BOURBEUX_HP = 12;
/** Ses crans : 3, 3, 4 et 2 points de vie par phase */
export const BOURBEUX_NOTCHES: readonly number[] = [9 / 12, 6 / 12, 2 / 12];
/** Ce que retire un objet : un missile ; un rocher explosif avalé, le double */
export const POP_DAMAGE = 1;
export const SWALLOWED_ROCK_DAMAGE = 2;

/** Son corps au repos : son rayon et sa hauteur ; gonflé à bloc, tant de fois plus */
export const BODY_RADIUS = 15;
export const BODY_HEIGHT = 20;
export const SWELL_SCALE = 1.6;

/** Ses bonds : leur vol (ms), leur sommet, leur portée ; dessous à la chute : un coup */
export const HOP_FLIGHT = 850;
export const HOP_TOP = 44;
export const HOP_REACH = 170;
export const LAND_RADIUS = 17;
/** L'onde de sa chute : sa vitesse (px par ms), jusqu'où (ground-wave.ts la juge) */
export const WAVE_SPEED = 0.13;
export const WAVE_REACH = 150;
/** Ses vagues sur l'eau : jusqu'où, l'écart entre deux (ms : le temps de ressauter) */
export const SURGE_REACH = 230;
export const SURGE_EVERY = 1250;
export const SURGE_WARN = 800;

/** Il aspire : jusqu'où, la moitié de son cône (rad), sa force au plus près (px par tick) */
export const GULP_REACH = 115;
export const GULP_REACH_HUGE = 160;
export const GULP_CONE = 0.75;
export const GULP_PULL = 1.05;
/** Un objet qui passe devant sa bouche ouverte est happé de plus loin (px) */
export const GULP_SNATCH = 22;
/** La bouche s'ouvre avant d'aspirer (ms) */
export const GULP_OPEN = 450;
/** Avalé, puis recraché aussi loin (px) */
export const SPIT_BACK = 40;

/** Percé, il file en se dégonflant (ms, px par ms) */
export const FIZZ_TIME = 1600;
export const FIZZ_SPEED = 0.17;

/** Ses gouttes : leur vol (ms : le temps d'annonce), leur rayon, leur sommet */
export const DROP_FLIGHT = 1350;
export const DROP_RADIUS = 13;
export const DROP_TOP = 60;
/** Leur portée depuis lui ; l'écart gardé entre deux cercles (passer entre) */
export const DROP_REACH: readonly [number, number] = [38, 150];
export const DROP_APART = DROP_RADIUS * 2 + 12;

/** Il fond dans la flaque, reste dessous, bouillonne là où il va sortir, sort (ms) */
export const MELT_TIME = 650;
export const UNDER_TIME = 700;
export const BUBBLE_TIME = 1500;
export const RISE_TIME = 450;
/** Pas de sortie si près du kart (px) : toujours le temps de s'écarter */
export const EXIT_AWAY = 40;
/** Il rampe en bavant (ms, px par ms) ; une tache tous les tant de px, une sur quatre omise */
export const CRAWL_TIME = 2100;
export const CRAWL_SPEED = 0.05;
export const DROOL_STEP = 13;
export const DROOL_GAP = 4;
export const DROOL_RADIUS = 9;
export const DROOL_TIME = 8000;
export const DROOL_MAX = 18;

/** Il déborde : l'eau monte tout ce temps, sans une attaque ; énorme, tant de fois plus */
export const FLOOD_TIME = 4200;
export const HUGE = 1.8;
/** Son dernier gonflement */
export const GIANT_SCALE = 1.9;
/** Sur l'eau, il glisse vers le kart (px par ms), sans quitter le milieu (px) */
const DRIFT_SPEED = 0.018;
const DRIFT_AWAY = 70;
/** Il ouvre un tourbillon (ms) */
const STIR_TIME = 900;
/** Mort : il explose, l'eau redescend, un tout petit s'enfuit (px par ms) */
export const DEATH_TIME = 1300;
const DRAIN_TIME = 3000;
const FLEE_SPEED = 0.055;

/** Touché, ses autres coups ne comptent pas tout de suite (ms) ; un cran franchi (ms) */
const SAFE_TIME = 500;
export const PHASE_PAUSE = 1500;
const CHOKE_TIME = 1100;
const RECOVER_TIME = 900;
const FIRST_MOVE = 1400;
const BUBBLE_SHOWN = 2800;
const TICK = 1000 / 60;

export type BourbeuxMove =
  "hop" | "gulp" | "swell" | "dive" | "surge" | "whirl";

export interface BourbeuxPhase {
  /** L'annonce d'un bond (ms), la pause entre deux coups */
  warn: number;
  wait: number;
  gulp: number;
  /** Le temps pour le percer avant qu'il n'éclate */
  swell: number;
  drops: number;
  /** Les flaques qui mentent */
  decoys: number;
  cycle: readonly BourbeuxMove[];
}

/** (la 3 : ses morceaux ont leurs propres coups, slime-swarm.ts) */
export const BOURBEUX_PHASES: readonly BourbeuxPhase[] = [
  {
    warn: 850,
    wait: 900,
    gulp: 3000,
    swell: 4000,
    drops: 5,
    decoys: 0,
    cycle: ["hop", "gulp", "hop", "swell"],
  },
  {
    warn: 750,
    wait: 800,
    gulp: 2800,
    swell: 3600,
    drops: 6,
    decoys: 1,
    cycle: ["dive", "swell", "hop", "gulp"],
  },
  {
    warn: 0,
    wait: 600,
    gulp: 0,
    swell: 0,
    drops: 0,
    decoys: 0,
    cycle: [],
  },
  {
    warn: 0,
    wait: 900,
    gulp: 3000,
    swell: 3600,
    drops: 8,
    decoys: 0,
    cycle: ["surge", "whirl", "gulp", "surge", "swell"],
  },
];
/** Son dernier point : ses coups, le temps de percer son gonflement géant */
const LAST_CYCLE: readonly BourbeuxMove[] = ["surge", "whirl", "swell"];
const GIANT_TIME = 5000;

export type BourbeuxState =
  | "wait"
  | "crouch"
  | "hop"
  | "gulp"
  | "choke"
  | "swell"
  | "fizz"
  | "recover"
  | "melt"
  | "under"
  | "bubble"
  | "rise"
  | "crawl"
  | "phase"
  | "pieces"
  | "flood"
  | "surge"
  | "stir"
  | "dead";

/** L'onde d'une chute, qui s'élargit */
export interface SlimeWave extends Point {
  at: number;
  /** Jusqu'où elle va */
  reach: number;
  front: GroundWave;
}

/** Une goutte : d'où, où elle tombe et quand */
export interface SlimeDrop extends Point {
  x0: number;
  y0: number;
  from: number;
  at: number;
}

/** Une tache de bave, jusqu'à quand elle glisse */
export interface SlimeDrool extends Point {
  at: number;
  until: number;
}

/** Les bulles d'une flaque : les grosses (il va en sortir) ou les petites (non) */
export interface SlimeBubbles extends BossPuddle {
  real: boolean;
}

export interface BourbeuxEvents extends BossEvents {
  crouched: boolean;
  landed: boolean;
  gulping: boolean;
  swelling: boolean;
  burst: boolean;
  splashed: boolean;
  melted: boolean;
  bubbling: boolean;
  rose: boolean;
  phaseUp: boolean;
  /** Il se divise, un moyen se divise ; un petit écrasé ; deux se recollent : où */
  split: Point | null;
  squashed: Point | null;
  merged: Point | null;
  /** Un moyen retombe */
  thud: Point | null;
  /** L'eau commence à monter ; une vague ; un tourbillon annoncé */
  flooding: boolean;
  surged: boolean;
  stirred: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.slime.<id>) */
export const SLIME_BUBBLES = {
  wave: "Il va bondir : saute par-dessus l'onde !",
  gulp: "Il aspire tout : tire-lui dans la bouche !",
  swell: "Il gonfle : perce-le avant qu'il n'éclate !",
  absorb: "Absorbé ! Vise sa bouche ouverte, ou perce-le gonflé",
  dive: "Il plonge ! Il sort là où sont les GROSSES bulles",
  drool: "Sa bave glisse : contourne-la !",
  split: "Perce les deux gros : ils se divisent encore !",
  floats: "Tes bouées se gonflent : tu flottes !",
  surge: "Il frappe l'eau : saute les vagues !",
  whirl: "Tourbillon ! Sors-en au turbo ou en sautant",
  giant: "Dernier gonflement : perce-le !",
} as const;

/** Le minuteur des petits (sa clé : hud.boss.slime.merge, {n}) */
export const MERGE_BUBBLE = /^Ils se recollent dans (\d+) s$/;
export function mergeBubble(seconds: number): string {
  return `Ils se recollent dans ${seconds} s`;
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

const ease = (t: number) => t * t * (3 - 2 * t);
const share = (t: number) => Math.min(1, Math.max(0, t));

export class Bourbeux implements BossFoe {
  hp = BOURBEUX_HP;
  readonly maxHp = BOURBEUX_HP;
  readonly phases = BOURBEUX_PHASES.length;
  readonly notches = BOURBEUX_NOTCHES;
  state: BourbeuxState = "wait";
  x: number;
  y: number;
  /** Où il regarde (rad : vers (sin, cos)) */
  facing: number;
  since: number;
  until: number;
  /** Son bond : d'où, où (son ombre) */
  from: Point;
  to: Point;
  readonly waves: SlimeWave[] = [];
  readonly drops: SlimeDrop[] = [];
  readonly drools: SlimeDrool[] = [];
  /** Les flaques qui bouillonnent */
  bubbles: SlimeBubbles[] = [];
  readonly puddles: readonly BossPuddle[];
  /** Quand il a été blessé, quand il a absorbé un objet (la vue) */
  hurtAt = -Infinity;
  absorbedAt = -Infinity;

  /** Ses morceaux (phase 3), l'eau de l'arène (phase 4) */
  readonly swarm: SlimeSwarm;
  readonly flood: SwampFlood;

  private surges = 0;
  private step = 0;
  private shownPhase = 0;
  /** Son bond l'emmène dans une flaque (il plonge) */
  private diving: BossPuddle | null = null;
  private safeUntil = -Infinity;
  private crawled = 0;
  /** Un objet a percé un moyen, éclaté un petit : dit au prochain pas */
  private divided: Point | null = null;
  private popped: Point | null = null;
  private prey: Point;
  private spots = 0;
  private fizzWay = 0;
  private last = -1;
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & {
      radius: number;
      puddles?: readonly BossPuddle[];
    },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.x = arena.x;
    this.y = arena.y;
    this.from = { x: arena.x, y: arena.y };
    this.to = { x: arena.x, y: arena.y };
    this.prey = { x: arena.x, y: arena.y };
    this.facing = 0;
    this.since = start;
    this.until = start + FIRST_MOVE;
    this.swarm = new SlimeSwarm(arena, random);
    this.flood = new SwampFlood(arena);
    this.puddles = arena.puddles?.length
      ? arena.puddles
      : fallbackPuddles(arena);
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  get phaseInfo(): BourbeuxPhase {
    return BOURBEUX_PHASES[this.phase];
  }

  /** Dans une flaque, ou divisé : lui n'est plus là */
  get hidden(): boolean {
    return (
      this.state === "under" ||
      this.state === "bubble" ||
      this.state === "pieces"
    );
  }

  /** Le marais déborde, ou va déborder */
  private get wet(): boolean {
    return this.shownPhase >= 3;
  }

  /** Le dernier point : son prochain gonflement est géant */
  get lastBreath(): boolean {
    return this.wet && this.hp === 1;
  }

  /** Énorme à la fin (1 : sa taille de toujours) */
  bulk(now: number): number {
    if (!this.wet) {
      return 1;
    }
    return this.state === "flood"
      ? 0.5 + (HUGE - 0.5) * ease(this.progress(now))
      : HUGE;
  }

  /** De combien il est sombre et furieux (0..1) */
  fury(now: number): number {
    if (!this.wet || this.state === "dead") {
      return 0;
    }
    return this.state === "flood" ? this.progress(now) : 1;
  }

  /** Jusqu'où il aspire */
  get gulpReach(): number {
    return this.wet ? GULP_REACH_HUGE : GULP_REACH;
  }

  /** L'heure de son dernier pas */
  get clock(): number {
    return this.last;
  }

  /** Où en est son état (0..1) */
  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** Sa hauteur au-dessus du sol (en l'air pendant un bond) */
  z(now: number): number {
    if (this.state !== "hop") {
      return 0;
    }
    const t = this.progress(now);
    return 4 * HOP_TOP * t * (1 - t);
  }

  /** De combien il est gonflé (1 : au repos, SWELL_SCALE : prêt à éclater) */
  swollen(now: number): number {
    if (this.state === "swell") {
      const full = this.lastBreath ? GIANT_SCALE : SWELL_SCALE;
      return 1 + (full - 1) * ease(this.progress(now));
    }
    if (this.state === "fizz") {
      return SWELL_SCALE - (SWELL_SCALE - 0.8) * this.progress(now);
    }
    if (this.state === "recover") {
      return 0.75 + 0.25 * this.progress(now);
    }
    return 1;
  }

  /** De combien il est fondu (0 : debout, 1 : une flaque) */
  melted(now: number): number {
    if (this.state === "melt") {
      return ease(this.progress(now));
    }
    if (this.state === "flood") {
      return 1 - ease(share(this.progress(now) * 2));
    }
    if (this.state === "rise") {
      return 1 - ease(this.progress(now));
    }
    return this.hidden ? 1 : 0;
  }

  radius(now: number): number {
    return BODY_RADIUS * this.swollen(now) * this.bulk(now);
  }

  height(now: number): number {
    return (
      BODY_HEIGHT * this.swollen(now) * this.bulk(now) * (1 - this.melted(now))
    );
  }

  /** La bouche ouverte, ou gonflé : un objet le blesse */
  weak(now: number): boolean {
    if (this.state === "pieces") {
      return this.swarm.mediums.length > 0;
    }
    return (
      this.hp > 0 &&
      now >= this.safeUntil &&
      (this.state === "swell" ||
        (this.state === "gulp" && now - this.since >= GULP_OPEN))
    );
  }

  target(from?: BossAimer): BossTarget | null {
    if (this.state === "pieces") {
      const piece = this.swarm.target(from);
      return piece && this.pieceTarget(piece);
    }
    if (this.hidden || this.hp <= 0) {
      return null;
    }
    const now = this.last < 0 ? this.since : this.last;
    const height = this.height(now);
    return {
      x: this.x,
      y: this.y,
      z: this.z(now) + height * 0.5,
      radius: this.radius(now),
    };
  }

  private pieceTarget(piece: SlimePiece): BossTarget {
    const [radius, height] = pieceSize(piece);
    const z = pieceLift(piece, this.last) + height * 0.5;
    return { x: piece.x, y: piece.y, z, radius };
  }

  /** « Touchable » : lui, ou chacun de ses moyens */
  weakTargets(now: number): BossTarget[] {
    if (this.state === "pieces") {
      return this.swarm.mediums.map((one) => this.pieceTarget(one));
    }
    const own = this.weak(now) ? this.target() : null;
    return own ? [own] : [];
  }

  /** « Fonce dedans ! » : le petit le plus proche du kart */
  tag(): BossTag | null {
    const near = this.nearSmall();
    return near ? { x: near.x, y: near.y, z: 0, text: "squash" } : null;
  }

  private nearSmall(): SlimePiece | null {
    const smalls = this.state === "pieces" ? this.swarm.smalls : [];
    const { prey } = this;
    return smalls.length === 0
      ? null
      : smalls.reduce((a, b) =>
          Math.hypot(b.x - prey.x, b.y - prey.y) <
          Math.hypot(a.x - prey.x, a.y - prey.y)
            ? b
            : a
        );
  }

  reached(x: number, y: number, radius: number): boolean {
    const now = Math.max(this.last, this.since);
    if (this.state === "pieces") {
      return this.swarm.find(x, y, null, radius, now);
    }
    return (
      !this.hidden &&
      this.z(now) < radius &&
      Math.hypot(this.x - x, this.y - y) <
        radius + this.radius(now) + this.mouth(x, y, now)
    );
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    if (this.state === "pieces") {
      return this.swarm.find(x, y, z, radius, this.last);
    }
    if (this.hidden) {
      return false;
    }
    const now = Math.max(this.last, this.since);
    const low = this.z(now);
    return (
      z > low - radius &&
      z < low + this.height(now) + radius &&
      Math.hypot(this.x - x, this.y - y) <
        this.radius(now) + radius + this.mouth(x, y, now)
    );
  }

  /** La bouche ouverte, il happe de plus loin ce qui passe devant lui (px) */
  private mouth(x: number, y: number, now: number): number {
    if (this.state !== "gulp" || now - this.since < GULP_OPEN) {
      return 0;
    }
    const off = wrap(Math.atan2(x - this.x, y - this.y) - this.facing);
    return Math.abs(off) < GULP_CONE ? GULP_SNATCH : 0;
  }

  struckBy(kind: "missile" | "rock", now: number): boolean {
    if (this.state === "pieces") {
      const at = this.swarm.strike(now);
      if (!at) {
        return false;
      }
      this.hurtAt = now;
      // (dit au prochain pas : la vue, les sons)
      if (at.small) {
        this.popped = at;
      } else {
        this.divided = at;
      }
      this.countPieces();
      return true;
    }
    if (this.hp <= 0 || this.hidden || now < this.safeUntil) {
      return false;
    }
    if (!this.weak(now)) {
      this.absorbedAt = now;
      this.tell("absorb", now);
      return false;
    }
    const swallowed = this.state === "gulp";
    const damage =
      swallowed && kind === "rock" ? SWALLOWED_ROCK_DAMAGE : POP_DAMAGE;
    // (jamais au-delà du cran suivant)
    const notch = this.notches[this.phase];
    // (le dernier point : à son gonflement géant seulement)
    const lastFloor = this.hp > 1 ? 1 : 0;
    const floor =
      notch === undefined ? lastFloor : Math.round(notch * this.maxHp);
    this.hp = Math.max(floor, this.hp - damage);
    this.hurtAt = now;
    this.safeUntil = now + SAFE_TIME;
    if (swallowed) {
      this.enter("choke", now, CHOKE_TIME);
    } else {
      this.fizzWay = this.random() * Math.PI * 2;
      this.enter("fizz", now, FIZZ_TIME);
    }
    return true;
  }

  anchor(): (Point & { z: number }) | null {
    if (this.state === "pieces") {
      // (le minuteur, sur le petit à rattraper)
      const piece = this.nearSmall() ?? this.swarm.target();
      return piece && { x: piece.x, y: piece.y, z: 17 };
    }
    return {
      x: this.x,
      y: this.y,
      z: this.hidden
        ? 12
        : BODY_HEIGHT * this.swollen(this.last) * this.bulk(this.last) + 8,
    };
  }

  bubble(now: number): string | null {
    const { mergeAt } = this.swarm;
    if (this.state === "pieces" && mergeAt !== null) {
      return mergeBubble(Math.max(1, Math.ceil((mergeAt - now) / 1000)));
    }
    return this.help && now < this.help.until ? this.help.text : null;
  }

  /** Ciblé : ses morceaux, leur milieu ; en flaques, rien ne dit où il est */
  gaze(): Point | undefined {
    return this.state === "pieces"
      ? middleOf(this.swarm.pieces)
      : (this.radarMarks().body ?? this.arena);
  }

  radarMarks(): BossRadarMarks {
    if (this.state === "pieces") {
      const [first, ...others] = this.swarm.pieces;
      return { body: first ?? null, warning: null, others };
    }
    const real = this.bubbles.find((one) => one.real);
    let warning: Point | null = null;
    if (this.state === "crouch" || this.state === "hop") {
      warning = this.to;
    } else if (this.flood.whirl) {
      warning = this.flood.whirl;
    } else if (real && this.bubbles.length === 1) {
      // (une flaque ment : le radar ne dit pas laquelle)
      warning = real;
    }
    return {
      body: this.hidden ? null : { x: this.x, y: this.y },
      warning,
    };
  }

  shift(waited: number) {
    this.swarm.shift(waited);
    this.flood.shift(waited);
    this.since += waited;
    this.until += waited;
    this.safeUntil += waited;
    this.hurtAt += waited;
    this.absorbedAt += waited;
    if (this.last >= 0) {
      this.last += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
    for (const wave of this.waves) {
      wave.at += waited;
      wave.front.shift(waited);
    }
    for (const drop of this.drops) {
      drop.from += waited;
      drop.at += waited;
    }
    for (const spot of this.drools) {
      spot.at += waited;
      spot.until += waited;
    }
  }

  tick(now: number, prey: BossPrey): BourbeuxEvents {
    const events: BourbeuxEvents = {
      heavy: false,
      rock: false,
      died: false,
      knock: null,
      push: null,
      slip: false,
      jump: false,
      crouched: false,
      landed: false,
      gulping: false,
      swelling: false,
      burst: false,
      splashed: false,
      melted: false,
      bubbling: false,
      rose: false,
      phaseUp: false,
      split: this.divided,
      squashed: this.popped,
      merged: null,
      thud: null,
      flooding: false,
      surged: false,
      stirred: false,
    };
    this.divided = null;
    this.popped = null;
    this.prey = prey;
    const dt = this.last < 0 ? TICK : Math.min(100, now - this.last);
    this.last = now;
    this.flood.tick(now, dt);
    if (this.state === "dead") {
      this.runAway(now, dt, prey);
      return events;
    }
    if (this.hp <= 0) {
      this.enter("dead", now, DEATH_TIME);
      this.flood.whirl = null;
      this.waves.length = this.drops.length = this.drools.length = 0;
      this.bubbles = [];
      events.died = true;
      return events;
    }
    this.stepWaves(now, dt, prey, events);
    this.stepDrops(now, prey, events);
    this.stepDrools(now, prey, events);
    this.stepWhirl(now, dt, prey, events);
    const done = now >= this.until;
    switch (this.state) {
      case "wait": {
        this.face(prey, dt, 0.005);
        this.drift(dt, prey);
        if (done) {
          this.next(now, prey, events);
        }
        break;
      }
      case "crouch": {
        this.look(this.to, dt, 0.012);
        if (done) {
          this.from = { x: this.x, y: this.y };
          this.enter("hop", now, HOP_FLIGHT);
        }
        break;
      }
      case "hop": {
        const t = this.progress(now);
        this.x = this.from.x + (this.to.x - this.from.x) * t;
        this.y = this.from.y + (this.to.y - this.from.y) * t;
        if (done) {
          this.land(now, prey, events);
        }
        break;
      }
      case "gulp": {
        this.gulp(now, dt, prey, events);
        if (this.state === "gulp" && done) {
          this.rest(now);
        }
        break;
      }
      case "swell": {
        this.face(prey, dt, 0.002);
        if (done) {
          events.burst = true;
          this.throwDrops(now, prey);
          this.enter("recover", now, RECOVER_TIME);
        }
        break;
      }
      case "fizz": {
        this.fizz(now, dt);
        if (done) {
          this.settle(now, events);
        }
        break;
      }
      case "choke": {
        if (done) {
          this.settle(now, events);
        }
        break;
      }
      case "recover":
      case "phase": {
        if (done && this.state === "phase" && this.shownPhase === 2) {
          this.divide(now, prey, events);
        } else if (done) {
          this.rest(now);
        }
        break;
      }
      case "pieces": {
        this.stepPieces(now, prey, events);
        break;
      }
      case "flood": {
        this.flood.level = ease(share(this.progress(now) * 1.25));
        this.face(prey, dt, 0.003);
        if (done) {
          this.flood.level = 1;
          this.rest(now);
        }
        break;
      }
      case "surge": {
        this.face(prey, dt, 0.003);
        this.surge(now, events);
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "stir": {
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "melt": {
        if (done) {
          this.enter("under", now, UNDER_TIME);
        }
        break;
      }
      case "under": {
        if (done) {
          this.choosePuddles(prey);
          this.enter("bubble", now, BUBBLE_TIME);
          events.bubbling = true;
        }
        break;
      }
      case "bubble": {
        if (done) {
          this.rise(now, prey, events);
        }
        break;
      }
      case "rise": {
        this.face(prey, dt, 0.01);
        if (done) {
          this.crawled = 0;
          this.enter("crawl", now, CRAWL_TIME);
          this.tell("drool", now);
        }
        break;
      }
      case "crawl": {
        this.crawl(now, dt, prey);
        if (done) {
          this.rest(now);
        }
        break;
      }
    }
    this.lean(now, prey, events);
    return events;
  }

  // ---- Ses coups ----

  private enter(state: BourbeuxState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  private rest(now: number) {
    this.enter("wait", now, this.phaseInfo.wait);
  }

  /** Remis d'un coup : un cran franchi, il gronde ; sinon il reprend */
  private settle(now: number, events: BourbeuxEvents) {
    if (this.phase > this.shownPhase) {
      this.shownPhase = this.phase;
      this.step = 0;
      events.phaseUp = true;
      if (this.wet) {
        this.overflow(now, events);
        return;
      }
      this.enter("phase", now, PHASE_PAUSE);
    } else {
      this.rest(now);
    }
  }

  private next(now: number, prey: BossPrey, events: BourbeuxEvents) {
    // (la phase avancée par le débogage : son cycle repris du début)
    if (this.phase > this.shownPhase) {
      this.settle(now, events);
      return;
    }
    const { cycle: all, warn, gulp, swell } = this.phaseInfo;
    // (au dernier point, plus de bouche ouverte : son gonflement géant)
    const cycle = this.lastBreath ? LAST_CYCLE : all;
    const move = cycle[this.step++ % cycle.length];
    switch (move) {
      case "hop": {
        this.diving = null;
        this.to = this.leapTo(prey, warn + HOP_FLIGHT);
        this.enter("crouch", now, warn);
        this.tell("wave", now);
        events.crouched = true;
        break;
      }
      case "gulp": {
        this.enter("gulp", now, gulp);
        this.tell("gulp", now);
        events.gulping = true;
        break;
      }
      case "swell": {
        this.enter("swell", now, this.lastBreath ? GIANT_TIME : swell);
        this.tell(this.lastBreath ? "giant" : "swell", now);
        events.swelling = true;
        break;
      }
      case "surge": {
        const count = this.lastBreath ? 3 : 2;
        this.surges = 0;
        this.enter("surge", now, SURGE_WARN + (count - 1) * SURGE_EVERY + 250);
        this.tell("surge", now);
        events.crouched = true;
        break;
      }
      case "whirl": {
        this.flood.stir(this.whirlSpot(prey), now);
        this.enter("stir", now, STIR_TIME);
        this.tell("whirl", now);
        events.stirred = true;
        break;
      }
      case "dive": {
        // (la flaque la plus proche de lui)
        const puddle = this.puddles.reduce((best, one) =>
          Math.hypot(one.x - this.x, one.y - this.y) <
          Math.hypot(best.x - this.x, best.y - this.y)
            ? one
            : best
        );
        this.diving = puddle;
        this.to = { x: puddle.x, y: puddle.y };
        this.enter("crouch", now, warn);
        this.tell("dive", now);
        events.crouched = true;
        break;
      }
    }
  }

  /** Où sera le kart dans `time` ms (à peine moins loin), à portée, dans l'arène */
  private leapTo(prey: BossPrey, time: number): Point {
    const ticks = (time / TICK) * 0.95;
    const aim = this.inside(
      { x: prey.x + prey.vx * ticks, y: prey.y + prey.vy * ticks },
      BODY_RADIUS + 12
    );
    const dx = aim.x - this.x;
    const dy = aim.y - this.y;
    const far = Math.hypot(dx, dy);
    const k = far > HOP_REACH ? HOP_REACH / far : 1;
    return { x: this.x + dx * k, y: this.y + dy * k };
  }

  private inside(point: Point, keep: number): Point {
    return keepInside(point, this.arena, keep);
  }

  private land(now: number, prey: BossPrey, events: BourbeuxEvents) {
    events.landed = true;
    if (
      !prey.airborne &&
      Math.hypot(prey.x - this.x, prey.y - this.y) < LAND_RADIUS
    ) {
      events.heavy = true;
    }
    if (this.diving) {
      this.diving = null;
      events.melted = true;
      this.enter("melt", now, MELT_TIME);
      return;
    }
    this.startWave(now);
    this.rest(now);
  }

  private startWave(now: number, { x, y }: Point = this, reach = WAVE_REACH) {
    const front = new GroundWave(x, y, WAVE_SPEED, reach);
    this.waves.push({ x, y, at: now, reach, front });
  }

  // ---- Phase 3 : il se divise ----

  private divide(now: number, prey: BossPrey, events: BourbeuxEvents) {
    this.drools.length = 0;
    this.swarm.split(this, prey, now);
    this.enter("pieces", now, 0);
    this.tell("split", now);
    events.split = { x: this.x, y: this.y };
  }

  /** Les points de vie : le cran de la phase, et ce que portent les morceaux */
  private countPieces() {
    this.hp = Math.round(this.notches[2] * this.maxHp) + this.swarm.units;
  }

  private stepPieces(now: number, prey: BossPrey, events: BourbeuxEvents) {
    // (la phase avancée par le débogage)
    if (this.phase > 2) {
      this.swarm.clear();
    }
    const step = this.swarm.tick(now, prey);
    events.crouched = step.crouched;
    events.squashed ??= step.squashed;
    events.merged = step.merged;
    events.thud = step.landed;
    events.rock ||= step.hit;
    if (step.landed) {
      this.startWave(now, step.landed, MEDIUM_WAVE);
    }
    if (step.push) {
      this.addPush(events, step.push);
    }
    this.countPieces();
    if (this.swarm.pieces.length === 0) {
      this.settle(now, events);
    }
  }

  // ---- Phase 4 : le marais déborde ----

  /** Il se reforme au milieu, boit ses flaques ; l'eau monte, sans une attaque */
  private overflow(now: number, events: BourbeuxEvents) {
    this.x = this.arena.x;
    this.y = this.arena.y;
    this.bubbles = [];
    this.waves.length = this.drops.length = this.drools.length = 0;
    this.swarm.clear();
    this.enter("flood", now, FLOOD_TIME);
    this.tell("floats", now, FLOOD_TIME);
    events.flooding = true;
  }

  /** Énorme, il glisse sur l'eau vers le kart, autour du milieu */
  private drift(dt: number, prey: BossPrey) {
    if (!this.wet) {
      return;
    }
    const dx = prey.x - this.arena.x;
    const dy = prey.y - this.arena.y;
    const far = Math.hypot(dx, dy) || 1;
    const k = Math.min(DRIFT_AWAY, far * 0.5) / far;
    const gx = this.arena.x + dx * k - this.x;
    const gy = this.arena.y + dy * k - this.y;
    const way = Math.hypot(gx, gy);
    const go = Math.min(way, DRIFT_SPEED * dt);
    if (way > 1) {
      this.x += (gx / way) * go;
      this.y += (gy / way) * go;
    }
  }

  /** Il frappe l'eau : une vague, puis une autre, le temps de ressauter entre deux */
  private surge(now: number, events: BourbeuxEvents) {
    const next = this.since + SURGE_WARN + this.surges * SURGE_EVERY;
    if (now >= next && next < this.until) {
      this.surges++;
      this.startWave(now, this, SURGE_REACH);
      events.surged = true;
    }
  }

  /** Le tourbillon : devant le kart, pas sur lui, pas sous Bourbeux */
  private whirlSpot(prey: BossPrey): Point {
    const way =
      Math.hypot(prey.vx, prey.vy) > 0.2
        ? Math.atan2(prey.vx, prey.vy)
        : this.random() * Math.PI * 2;
    const spot = this.inside(
      { x: prey.x + Math.sin(way) * 90, y: prey.y + Math.cos(way) * 90 },
      WHIRL_REACH * 0.6
    );
    const dx = spot.x - this.x;
    const dy = spot.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const clear = this.radius(this.last) + 30;
    return d < clear
      ? this.inside(
          { x: this.x + (dx / d) * clear, y: this.y + (dy / d) * clear },
          WHIRL_REACH * 0.6
        )
      : spot;
  }

  /** Le tourbillon attire le kart (pas en l'air) ; dans son œil : un coup, recraché */
  private stepWhirl(
    now: number,
    dt: number,
    prey: BossPrey,
    events: BourbeuxEvents
  ) {
    const whirl = this.flood.whirl;
    if (!whirl || prey.airborne || prey.hopping) {
      return;
    }
    const { push, eye } = this.flood.pull(prey, dt);
    if (push) {
      this.addPush(events, push);
    }
    if (eye) {
      const dx = prey.x - whirl.x;
      const dy = prey.y - whirl.y;
      const d = Math.hypot(dx, dy) || 1;
      events.rock = true;
      events.knock = { x: (dx / d) * SPIT_BACK, y: (dy / d) * SPIT_BACK };
      whirl.until = now;
    }
  }

  private addPush(events: BourbeuxEvents, push: Point) {
    events.push = {
      x: (events.push?.x ?? 0) + push.x,
      y: (events.push?.y ?? 0) + push.y,
    };
  }

  /** Battu : l'eau redescend, un tout petit slime à couronne s'enfuit */
  private runAway(now: number, dt: number, prey: BossPrey) {
    const age = now - this.since;
    this.flood.level = Math.min(
      this.flood.level,
      1 - ease(share(age / DRAIN_TIME))
    );
    if (age < DEATH_TIME * 0.4) {
      return;
    }
    this.look({ x: this.x * 2 - prey.x, y: this.y * 2 - prey.y }, dt, 0.01);
    const to = {
      x: this.x + Math.sin(this.facing) * FLEE_SPEED * dt,
      y: this.y + Math.cos(this.facing) * FLEE_SPEED * dt,
    };
    const kept = this.inside(to, 14);
    this.x = kept.x;
    this.y = kept.y;
  }

  /** L'onde passe sous le kart : un coup, sauf s'il saute (ground-wave.ts) */
  private stepWaves(
    now: number,
    dt: number,
    prey: BossPrey,
    events: BourbeuxEvents
  ) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i];
      const r = (now - wave.at) * WAVE_SPEED;
      if (r > wave.reach + WAVE_SPEED * LATE) {
        this.waves.splice(i, 1);
        continue;
      }
      const { hit, cue } = wave.front.step(now, dt, r, prey);
      events.rock ||= hit;
      events.jump ||= cue;
    }
  }

  /** La bouche ouverte vers le kart : il est tiré ; tout contre, mâché et recraché */
  private gulp(
    now: number,
    dt: number,
    prey: BossPrey,
    events: BourbeuxEvents
  ) {
    this.face(prey, dt, 0.0011);
    if (now - this.since < GULP_OPEN || prey.airborne) {
      return;
    }
    const dx = this.x - prey.x;
    const dy = this.y - prey.y;
    const d = Math.hypot(dx, dy) || 1;
    const off = Math.abs(wrap(Math.atan2(-dx, -dy) - this.facing));
    const reach = this.gulpReach;
    if (d > reach || off > GULP_CONE) {
      return;
    }
    if (d < this.radius(now) + 5) {
      events.rock = true;
      events.knock = { x: (-dx / d) * SPIT_BACK, y: (-dy / d) * SPIT_BACK };
      this.rest(now);
      return;
    }
    const pull = GULP_PULL * (1 - (0.65 * d) / reach) * (dt / TICK);
    this.addPush(events, { x: (dx / d) * pull, y: (dy / d) * pull });
  }

  /** Un ballon percé : il file, tourne, rebondit au bord */
  private fizz(now: number, dt: number) {
    const fade = 1 - 0.7 * this.progress(now);
    this.fizzWay += Math.sin(now / 130) * 0.006 * dt;
    const to = {
      x: this.x + Math.sin(this.fizzWay) * FIZZ_SPEED * fade * dt,
      y: this.y + Math.cos(this.fizzWay) * FIZZ_SPEED * fade * dt,
    };
    const kept = this.inside(to, BODY_RADIUS + 12);
    if (kept !== to) {
      this.fizzWay = Math.atan2(this.arena.x - to.x, this.arena.y - to.y);
    }
    this.x = kept.x;
    this.y = kept.y;
    this.facing = wrap(this.facing + 0.012 * dt);
  }

  /** Il éclate : une goutte là où sera le kart, les autres autour de lui, espacées */
  private throwDrops(now: number, prey: BossPrey) {
    const ticks = DROP_FLIGHT / TICK;
    const spots: Point[] = [
      this.inside(
        { x: prey.x + prey.vx * ticks, y: prey.y + prey.vy * ticks },
        DROP_RADIUS + 6
      ),
    ];
    const { drops } = this.phaseInfo;
    for (let tries = 0; spots.length < drops && tries < 60; tries++) {
      const a = this.random() * Math.PI * 2;
      const away =
        DROP_REACH[0] + this.random() * (DROP_REACH[1] - DROP_REACH[0]);
      const spot = this.inside(
        { x: this.x + Math.sin(a) * away, y: this.y + Math.cos(a) * away },
        DROP_RADIUS + 6
      );
      if (
        spots.every((s) => Math.hypot(s.x - spot.x, s.y - spot.y) >= DROP_APART)
      ) {
        spots.push(spot);
      }
    }
    for (const spot of spots) {
      this.drops.push({
        ...spot,
        x0: this.x,
        y0: this.y,
        from: now,
        at: now + DROP_FLIGHT,
      });
    }
  }

  /** Une goutte maintenant : où, à quelle hauteur */
  dropAt(drop: SlimeDrop, now: number): Point & { z: number } {
    const t = share((now - drop.from) / (drop.at - drop.from));
    return {
      x: drop.x0 + (drop.x - drop.x0) * t,
      y: drop.y0 + (drop.y - drop.y0) * t,
      z: 12 * (1 - t) + 4 * DROP_TOP * t * (1 - t),
    };
  }

  private stepDrops(now: number, prey: BossPrey, events: BourbeuxEvents) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      if (now < drop.at) {
        continue;
      }
      events.splashed = true;
      if (
        !prey.airborne &&
        Math.hypot(prey.x - drop.x, prey.y - drop.y) < DROP_RADIUS
      ) {
        events.rock = true;
      }
      this.drops.splice(i, 1);
    }
  }

  /** La vraie flaque : proche du kart mais jamais sous lui ; les autres mentent */
  private choosePuddles(prey: BossPrey) {
    const ticks = BUBBLE_TIME / TICK / 2;
    const ahead = { x: prey.x + prey.vx * ticks, y: prey.y + prey.vy * ticks };
    const away = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
    const free = this.puddles.filter((one) => away(one, prey) >= EXIT_AWAY);
    const order = [...(free.length > 0 ? free : this.puddles)].sort(
      (p, q) => away(p, ahead) - away(q, ahead)
    );
    const real = order[Math.floor(this.random() * Math.min(3, order.length))];
    const others = this.puddles.filter((one) => one !== real);
    this.bubbles = [{ ...real, real: true }];
    for (let k = 0; k < this.phaseInfo.decoys && others.length > 0; k++) {
      const [decoy] = others.splice(
        Math.floor(this.random() * others.length),
        1
      );
      this.bubbles.push({ ...decoy, real: false });
    }
  }

  private rise(now: number, prey: BossPrey, events: BourbeuxEvents) {
    const real = this.bubbles.find((one) => one.real) ?? this.puddles[0];
    this.x = real.x;
    this.y = real.y;
    this.facing = Math.atan2(prey.x - this.x, prey.y - this.y);
    this.bubbles = [];
    events.rose = true;
    if (
      !prey.airborne &&
      Math.hypot(prey.x - real.x, prey.y - real.y) < real.r
    ) {
      events.heavy = true;
    }
    // (il jaillit : une onde, comme à la chute d'un bond)
    this.startWave(now);
    this.enter("rise", now, RISE_TIME);
  }

  /** Il rampe vers le kart ; une tache sur quatre omise : un passage dans la traînée */
  private crawl(now: number, dt: number, prey: BossPrey) {
    this.face(prey, dt, 0.0014);
    const to = this.inside(
      {
        x: this.x + Math.sin(this.facing) * CRAWL_SPEED * dt,
        y: this.y + Math.cos(this.facing) * CRAWL_SPEED * dt,
      },
      BODY_RADIUS + 12
    );
    this.crawled += Math.hypot(to.x - this.x, to.y - this.y);
    this.x = to.x;
    this.y = to.y;
    if (this.crawled >= DROOL_STEP) {
      this.crawled = 0;
      this.spots++;
      if (this.spots % DROOL_GAP !== 0) {
        this.drools.push({
          x: this.x,
          y: this.y,
          at: now,
          until: now + DROOL_TIME,
        });
        if (this.drools.length > DROOL_MAX) {
          this.drools.shift();
        }
      }
    }
  }

  private stepDrools(now: number, prey: BossPrey, events: BourbeuxEvents) {
    while (this.drools.length > 0 && now >= this.drools[0].until) {
      this.drools.shift();
    }
    events.slip =
      !prey.airborne &&
      this.drools.some(
        (spot) =>
          Math.hypot(prey.x - spot.x, prey.y - spot.y) < DROOL_RADIUS + 2
      );
  }

  /** Contre lui : de la gelée, le kart est repoussé (sans mal) */
  private lean(now: number, prey: BossPrey, events: BourbeuxEvents) {
    if (this.hidden || prey.airborne || this.z(now) > 6 || events.knock) {
      return;
    }
    const dx = prey.x - this.x;
    const dy = prey.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const inside = this.radius(now) * (1 - this.melted(now)) + 3 - d;
    if (inside > 0 && this.state !== "gulp") {
      const out = Math.min(3.2, inside * 0.5 + 0.8);
      this.addPush(events, { x: (dx / d) * out, y: (dy / d) * out });
    }
  }

  private face(prey: Point, dt: number, speed: number) {
    this.look(prey, dt, speed);
  }

  private look(at: Point, dt: number, speed: number) {
    const turn = wrap(Math.atan2(at.x - this.x, at.y - this.y) - this.facing);
    const max = speed * dt;
    this.facing = wrap(this.facing + Math.max(-max, Math.min(max, turn)));
  }

  private tell(
    key: keyof typeof SLIME_BUBBLES,
    now: number,
    time = BUBBLE_SHOWN
  ) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.help = { text: SLIME_BUBBLES[key], until: now + time };
  }
}

/** Les flaques d'une arène qui n'en a pas (celle du débogage) */
export function fallbackPuddles(
  arena: Point & { radius: number }
): BossPuddle[] {
  return Array.from({ length: 6 }, (_, k) => {
    const a = ((k + 0.5) / 6) * Math.PI * 2;
    return {
      x: arena.x + Math.cos(a) * arena.radius * 0.53,
      y: arena.y + Math.sin(a) * arena.radius * 0.53,
      r: 25,
    };
  });
}
