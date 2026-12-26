import type { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import {
  aboard,
  CASTLE_Z,
  DECK_END,
  DECK_Z,
  fromFrame,
  HELM,
  HULL_HALF,
  inGate,
  keelWay,
  onShip,
  PORTS,
  PORT_Z,
  shipPoint,
} from "./ghost-ship";
import { CAPITAINE_BUBBLES, CapitaineLine } from "./capitaine-lines";

/**
 * Le Capitaine fantôme (le boss du littoral), pur : aucun dessin (capitaine-view.ts dessine
 * ce qu'il dit), testé dans capitaine.spec.ts ; son navire : ghost-ship.ts.
 *
 * Phase 1, « la bordée » : ses canons tirent des rangées d'impacts annoncés, avec toujours
 * un trou entre deux ; il jette des barils à mèche. Foncer dans un baril en regardant le
 * navire le renvoie dans la batterie. Phase 2, « l'équipage » : des squelettes sortent du
 * sable ; les boutefeux portent un baril, qu'on leur reprend de la même façon. Deux barils
 * rendus le font tomber sur le pont : la grille s'ouvre, à l'abordage par la rampe.
 * Phase 3, « l'ancre » : il saute sur la plage, fait tourner son ancre au bout de sa chaîne
 * (on saute la chaîne), puis la lance droit devant : plantée, il tire dessus, sans défense.
 * Phase 4, « le duel » : sur le pont, son sabre balaie deux couloirs sur trois, il charge
 * et plante sa lame au bout du pont, il roule des barils qu'on lui renvoie.
 *
 * Tout est réglé pour un kart en 200cc (environ 2,3 px par pas). Distances en px de la
 * carte, temps en ms, hauteurs au-dessus du sable, caps en rad (sin, cos).
 */

export { CAPITAINE_ID } from "./ghost-ship";
export const CAPITAINE_HP = 18;
export const CAPITAINE_NOTCHES: readonly number[] = [14 / 18, 10 / 18, 6 / 18];

export const CAPITAINE_RADIUS = 14;
export const CAPITAINE_TALL = 62;

/** Une rangée d'impacts : combien, leur rayon, leur écart (du milieu au milieu) */
export const IMPACTS = 4;
export const IMPACT_RADIUS = 21;
export const IMPACT_GAP = 86;
export const ORDER_TIME = 1150;
/** (1260, pas 1150 : la bordée était ce qui coûtait le plus de cœurs) */
export const BALL_FLIGHT = 1260;
const BALL_EVERY = 90;
const RAKE_EVERY = 760;

/** Un baril : son vol, sa mèche, son souffle ; à quelle distance on le pousse */
export const BARREL_FLIGHT = 1100;
export const FUSE = 10_500;
export const BLAST_RADIUS = 44;
export const BARREL_REACH = 22;
/** On le renvoie si l'on regarde un sabord à tant près (rad) ; il y vole si vite */
export const AIM_CONE = 0.9;
const HOME_SPEED = 0.42;
const LOOSE_SPEED = 0.22;
const LOOSE_TIME = 900;
/** Il faut rouler pour le pousser (px par pas) */
const PUSH_SPEED = 0.7;

/** L'équipage */
export const CREW_MOST = 6;
export const RISE_TIME = 1000;
const CREW_SPEED = 0.045;
const BEARER_SPEED = 0.078;
export const SLASH_TIME = 720;
export const SLASH_REACH = 27;
const CREW_REACH = 16;
const CREW_DOWN = 9000;
/** Un boutefeu contre le kart : sa mèche s'emballe */
export const FLARE_TIME = 850;

/** L'abordage : tant de barils rendus ; il reste étourdi */
export const LOADS = 2;
export const DAZED_TIME = 12_500;
export const RAM_REACH = 23;
export const SHUT_TIME = 1150;
/** Entre deux parades (ms) */
export const PARRY_PAUSE = 1300;
export const HITS_A_FALL = 2;
const LAST_CHANCE = 700;
/** Son souffle repousse le kart vers la rampe (px par pas) */
const GUST = 3.1;
const GUST_MOST = 5200;

/** Ses bonds : leur durée, le cercle où il retombe */
export const LEAP_TIME = 1500;
export const LEAP_RADIUS = 44;

/** L'ancre qui tourne : son élan, un tour, combien, sa longueur de chaîne */
export const WHIRL_WARN = 1050;
export const WHIRL_TURN = 1650;
export const WHIRLS = 3;
export const CHAIN = 142;
const CHAIN_IN = 20;
const ANCHOR_HALF = 13;
/** « SAUTE ! » si longtemps avant ; un saut compte de si tôt à si tard */
export const JUMP_CUE = 460;
const JUMP_LATE = 200;
const WHIRL_WALK = 0.022;

/** L'ancre lancée : son annonce, son couloir, sa vitesse, plantée si longtemps */
export const FLING_WARN = 1350;
const FLING_LOCK = 560;
export const FLING_HALF = 15;
export const FLING_LONG = 265;
export const FLING_SPEED = 0.52;
export const PLANTED_TIME = 4300;
export const YANK_TIME = 750;

/** Le duel, sur le pont : trois couloirs, son sabre en balaie deux */
export const LANE = 37;
/**
 * L'annonce du sabre : le temps de lire le couloir vert, puis d'y aller (à 1600, un pilote
 * correct y laissait un cœur par combat : il n'arrivait pas à temps)
 */
export const SABRE_WARN = 1850;
export const SABRE_SPEED = 0.3;
const SABRE_HALF = LANE / 2;
export const DASH_WARN = 1700;
/** Sa charge ne suit plus le kart si longtemps avant de partir : on change de couloir */
const DASH_LOCK = 1250;
export const DASH_HALF = 17;
export const DASH_SPEED = 0.42;
export const LODGED_TIME = 2700;
export const ROLL_SPEED = 0.115;
export const STUNNED_TIME = 3000;
export const BLINK_TIME = 620;
/** Ses deux bouts du pont ; trop près du kart, il change de bout */
export const ENDS = { stern: 352, waist: 172 } as const;
const TOO_NEAR = 95;

export const DEATH_TIME = 3800;
const PHASE_PAUSE = 1900;
const FIRST_MOVE = 1500;
const BUBBLE_SHOWN = 3800;
const TICK = 1000 / 60;
const TURN_MOST = 0.03;

export type CapitaineMove =
  "order" | "kick" | "call" | "whirl" | "fling" | "sabre" | "dash" | "roll";

interface CapitainePhase {
  wait: number;
  /** Les rangées d'une bordée, les barils d'un coup, l'équipage debout au plus */
  rakes: number;
  barrels: number;
  crew: number;
  cycle: readonly CapitaineMove[];
}

export const CAPITAINE_PHASES: readonly CapitainePhase[] = [
  {
    wait: 850,
    rakes: 1,
    barrels: 2,
    crew: 0,
    cycle: ["order", "kick", "order", "order"],
  },
  {
    wait: 900,
    rakes: 1,
    barrels: 0,
    crew: 4,
    cycle: ["call", "order", "call", "order"],
  },
  {
    wait: 800,
    rakes: 2,
    barrels: 0,
    crew: 2,
    cycle: ["whirl", "fling", "call", "order", "fling"],
  },
  {
    wait: 620,
    rakes: 1,
    barrels: 1,
    crew: 0,
    cycle: ["sabre", "dash", "roll", "sabre", "roll", "dash"],
  },
];

/** Ses caisses : elles aident, aucune n'est nécessaire */
export const CAPITAINE_POWERS: readonly { power: PowerId; weight: number }[] = [
  { power: "shield", weight: 45 },
  { power: "carrot", weight: 35 },
  { power: "missile", weight: 20 },
];

export type CapitaineState =
  | "wait"
  | "order"
  | "kick"
  | "call"
  | "tumble"
  | "dazed"
  | "gust"
  | "leap"
  | "whirl"
  | "fling"
  | "flung"
  | "planted"
  | "yank"
  | "sabre"
  | "dash"
  | "charge"
  | "lodged"
  | "roll"
  | "stunned"
  | "blink"
  | "phase"
  | "dead";

/** Un boulet : son canon, là où il tombe ; `at` : il part, `lands` : il tombe */
export interface Shot {
  port: number;
  to: Point;
  from: number;
  at: number;
  lands: number;
  gone: boolean;
}

export type BarrelState = "fly" | "sit" | "home" | "loose" | "roll" | "back";

export interface Barrel extends Point {
  state: BarrelState;
  z: number;
  /** Son trajet en cours : d'où, jusqu'où, de quand à quand */
  from: Point & { z: number };
  to: Point & { z: number };
  since: number;
  until: number;
  /** Il saute à cette heure */
  fuse: number;
  way: number;
  /** Renvoyé par le Capitaine : tant de fois encore */
  rallies: number;
}

export type SailorState = "rise" | "walk" | "slash" | "flare" | "down";

export interface Sailor extends Point {
  state: SailorState;
  since: number;
  until: number;
  facing: number;
  bearer: boolean;
  walked: number;
}

export interface Iron extends Point {
  z: number;
  way: number;
  /** Plantée, à cette distance de lui */
  long: number;
}

export interface CapitaineEvents extends BossEvents {
  ordered: boolean;
  /** Un canon tire (son sabord) ; un boulet tombe, là */
  fired: number | null;
  splashed: Point | null;
  /** Un baril jeté, posé, poussé, dans la batterie, sauté pour rien */
  kicked: boolean;
  thudded: Point | null;
  sent: Point | null;
  hulled: (Point & { z: number }) | null;
  blasted: (Point & { z: number }) | null;
  /** Un squelette sort, frappe, tombe en morceaux */
  raised: Point | null;
  slashed: Point | null;
  boned: Point | null;
  fizzed: Point | null;
  tumbled: boolean;
  gateOpened: boolean;
  gateShut: boolean;
  hurt: (Point & { z: number }) | null;
  /** Touché quand il se garde : sa lame pare, là */
  parried: (Point & { z: number }) | null;
  gusted: boolean;
  leapt: boolean;
  landed: Point | null;
  whirled: boolean;
  /** L'ancre passe (un tour) */
  whooshed: boolean;
  aimed: boolean;
  flung: boolean;
  planted: Point | null;
  yanked: boolean;
  sabred: boolean;
  charged: boolean;
  lodged: Point | null;
  rolled: boolean;
  rallied: Point | null;
  blinked: Point | null;
  phaseUp: boolean;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const share = (t: number) => Math.min(1, Math.max(0, t));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.y - a.y);

export class Capitaine implements BossFoe {
  hp = CAPITAINE_HP;
  readonly maxHp = CAPITAINE_HP;
  readonly phases = CAPITAINE_PHASES.length;
  readonly notches = CAPITAINE_NOTCHES;
  state: CapitaineState = "wait";
  since: number;
  until: number;
  x = 0;
  y = 0;
  /** Au-dessus du sable */
  z = CASTLE_Z;
  facing = 0;
  readonly shots: Shot[] = [];
  readonly barrels: Barrel[] = [];
  readonly crew: Sailor[] = [];
  /** Son ancre (au bout de sa chaîne) */
  readonly iron: Iron = { x: 0, y: 0, z: 0, way: 0, long: 0 };
  /** L'ancre est au bout de sa chaîne tendue, son angle (rad), sa longueur (px) */
  chain = 0;
  chainWay = 0;
  /** La grille de la rampe fermée */
  shut = true;
  shutSince = -Infinity;
  /** Son sabre : le couloir épargné (-1, 0, 1), où en est la lame (s), vers où */
  readonly sabre = { free: 0, from: 0, to: 0, on: false };
  /** Sa charge sur le pont : son couloir (t), d'où à où (s) */
  readonly run = { t: 0, from: 0, to: 0 };
  hurtAt = -Infinity;
  /** Un coup vient de compter, pas encore dit (un missile frappe entre deux pas) */
  private stung = false;
  private parriedAt = -Infinity;
  /** Les barils rendus depuis le dernier abordage */
  loads = 0;
  walked = 0;

  private readonly from = { x: 0, y: 0, z: 0 };
  private readonly to = { x: 0, y: 0, z: 0 };
  private after: "phase" | "wait" = "wait";
  private shownPhase = 0;
  private step = 0;
  private rams = 0;
  private struckNow = false;
  private last = -1;
  private nextCrew = 0;
  private lastFree = 9;
  private liftedAt = -Infinity;
  private crossedAt = -Infinity;
  private readonly recoil = { x: 0, y: 0 };
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & {
      radius: number;
      direction?: number;
      floor?: number;
    },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.stand(HELM.s, HELM.t, CASTLE_Z);
    this.facing = toward(this, arena);
    this.since = start;
    this.until = start + FIRST_MOVE;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'il joue encore : le coup qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  get phaseInfo(): CapitainePhase {
    return CAPITAINE_PHASES[this.shownPhase];
  }

  get clock(): number {
    return this.last;
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** Sans défense : étourdi, l'ancre plantée, la lame plantée */
  get helpless(): boolean {
    return (
      this.state === "dazed" ||
      this.state === "planted" ||
      this.state === "lodged" ||
      this.state === "stunned"
    );
  }

  open(now: number): boolean {
    return (
      this.hp > 0 &&
      this.helpless &&
      this.hitsLeft() &&
      now >= this.hurtAt + SHUT_TIME &&
      now >= this.since + 250
    );
  }

  weak(now: number): boolean {
    return this.open(now);
  }

  /** Le long du navire */
  get deck(): { s: number; t: number } {
    return onShip(this.arena, this.x, this.y);
  }

  // ---- Ce que les objets en voient ----

  target(): BossTarget | null {
    return this.open(this.last)
      ? { x: this.x, y: this.y, z: this.z + 26, radius: 15 }
      : null;
  }

  weakTargets(now: number): BossTarget[] {
    const at = this.open(now) ? this.target() : null;
    return at ? [{ ...at, z: at.z + 12 }] : [];
  }

  reached(x: number, y: number, radius: number): boolean {
    return Math.hypot(x - this.x, y - this.y) < radius + CAPITAINE_RADIUS;
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    return (
      z > this.z - radius &&
      z < this.z + CAPITAINE_TALL + radius &&
      Math.hypot(x - this.x, y - this.y) < CAPITAINE_RADIUS + radius
    );
  }

  struckBy(_kind: "missile" | "rock", now: number): boolean {
    if (!this.open(now)) {
      return false;
    }
    this.wound(now);
    return true;
  }

  powers() {
    return CAPITAINE_POWERS;
  }

  /** Sa bulle suit sa tête */
  anchor(): Point & { z: number } {
    return { x: this.x, y: this.y, z: this.z + CAPITAINE_TALL + 12 };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  radarMarks(): BossRadarMarks {
    return {
      body: { x: this.x, y: this.y },
      warning: this.shots[0]?.to ?? null,
      others: this.barrels
        .filter((one) => one.state === "sit" || one.state === "roll")
        .map(({ x, y }) => ({ x, y })),
    };
  }

  /** La grille : elle ne prend jamais personne dedans */
  solid(x: number, y: number, from?: Point): boolean {
    return (
      this.shut &&
      inGate(this.arena, x, y) &&
      (!from || !inGate(this.arena, from.x, from.y))
    );
  }

  restart() {
    const now = Math.max(this.last, this.since);
    this.clearAir();
    this.crew.length = 0;
    this.enter("wait", now, 0);
  }

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.hurtAt += waited;
    this.parriedAt += waited;
    this.shutSince += waited;
    this.nextCrew += waited;
    this.liftedAt += waited;
    this.crossedAt += waited;
    if (this.last >= 0) {
      this.last += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
    for (const shot of this.shots) {
      shot.from += waited;
      shot.at += waited;
      shot.lands += waited;
    }
    for (const one of this.barrels) {
      one.since += waited;
      one.until += waited;
      one.fuse += waited;
    }
    for (const one of this.crew) {
      one.since += waited;
      one.until += waited;
    }
  }

  // ---- Un pas ----

  tick(now: number, prey: BossPrey): CapitaineEvents {
    const events: CapitaineEvents = {
      heavy: false,
      rock: false,
      died: false,
      push: null,
      knock: null,
      jump: false,
      scored: false,
      ordered: false,
      fired: null,
      splashed: null,
      kicked: false,
      thudded: null,
      sent: null,
      hulled: null,
      blasted: null,
      raised: null,
      slashed: null,
      boned: null,
      fizzed: null,
      tumbled: false,
      gateOpened: false,
      gateShut: false,
      hurt: null,
      parried: null,
      gusted: false,
      leapt: false,
      landed: null,
      whirled: false,
      whooshed: false,
      aimed: false,
      flung: false,
      planted: null,
      yanked: false,
      sabred: false,
      charged: false,
      lodged: null,
      rolled: false,
      rallied: null,
      blinked: null,
      phaseUp: false,
    };
    const dt = this.last < 0 ? TICK : Math.min(100, now - this.last);
    this.last = now;
    if (prey.airborne || prey.hopping) {
      this.liftedAt = now;
    }
    if (this.state === "dead") {
      return events;
    }
    if (this.hp <= 0) {
      this.die(now, events);
      return events;
    }
    const at = this.onDeck(prey);
    this.fire(now, prey, at !== null, events);
    this.act(now, dt, prey, at, events);
    this.cast(now, dt, prey, at, events);
    this.muster(now, dt, prey, at, events);
    this.ram(now, prey, events);
    this.lean(prey, at, events);
    return events;
  }

  /** Le kart est sur la rampe ou le pont (sa hauteur : celle de l'arène dessous) */
  private onDeck(prey: BossPrey): { s: number; t: number } | null {
    const floor = this.arena.floor ?? 0;
    return aboard(this.arena, prey.x, prey.y, (prey.h ?? floor) - floor);
  }

  private act(
    now: number,
    dt: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    const done = now >= this.until;
    switch (this.state) {
      case "wait": {
        this.look(prey, dt, 0.004);
        if (done) {
          this.next(now, prey, at, events);
        }
        break;
      }
      case "order":
      case "kick":
      case "call":
      case "roll": {
        this.look(prey, dt, 0.004);
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "tumble": {
        this.soar(now, 18);
        if (done) {
          this.enter("dazed", now, DAZED_TIME);
          this.rams = 0;
          this.shut = false;
          this.shutSince = now;
          events.gateOpened = true;
          this.tell("board", now);
        }
        break;
      }
      case "dazed": {
        const near = at !== null && at.s > 60 && now < this.until + 3500;
        if (this.rams >= HITS_A_FALL || this.phase !== this.shownPhase) {
          if (now >= this.hurtAt + 700) {
            this.gust(now, events);
          }
        } else if (done && !near) {
          this.gust(now, events);
        }
        break;
      }
      case "gust": {
        this.look(prey, dt, 0.008);
        this.blow(now, at, events);
        break;
      }
      case "leap": {
        this.soar(now, 74);
        if (done) {
          this.land(now, prey, at, events);
        }
        break;
      }
      case "whirl": {
        this.whirl(now, dt, prey, at, events);
        break;
      }
      case "fling": {
        if (this.until - now > FLING_LOCK) {
          this.look(prey, dt, 0.0058);
          this.aimAnchor();
        }
        if (done) {
          events.flung = true;
          this.struckNow = false;
          this.enter("flung", now, this.iron.long / FLING_SPEED);
        }
        break;
      }
      case "flung": {
        this.reel(this.progress(now), prey, at, events, true);
        if (done) {
          events.planted = { x: this.iron.x, y: this.iron.y };
          this.enter("planted", now, PLANTED_TIME);
          this.rams = 0;
          this.tell("planted", now);
        }
        break;
      }
      case "planted": {
        const near = apart(prey, this) < 70 && now < this.until + LAST_CHANCE;
        if (
          this.rams >= HITS_A_FALL || this.phase !== this.shownPhase
            ? now >= this.hurtAt + 600
            : done && !near
        ) {
          this.struckNow = false;
          this.enter("yank", now, YANK_TIME);
        }
        break;
      }
      case "yank": {
        // (il tire : la chaîne se tend, puis l'ancre revient par le même chemin)
        const t = share((this.progress(now) - 0.45) / 0.55);
        if (t > 0) {
          this.reel(1 - t, prey, at, events, false);
        }
        if (done) {
          this.chain = 0;
          events.yanked = true;
          this.rest(now);
        }
        break;
      }
      case "sabre": {
        this.sweep(now, prey, at, events);
        break;
      }
      case "dash": {
        if (this.until - now > DASH_LOCK) {
          this.run.t = Math.max(-LANE, Math.min(LANE, at?.t ?? 0));
          this.slide(dt);
        }
        if (done) {
          events.charged = true;
          this.struckNow = false;
          const long = Math.abs(this.run.to - this.run.from);
          this.enter("charge", now, long / DASH_SPEED);
        }
        break;
      }
      case "charge": {
        this.charge(now, prey, at, events);
        break;
      }
      case "lodged":
      case "stunned": {
        const near = apart(prey, this) < 60 && now < this.until + LAST_CHANCE;
        if (this.rams > 0 ? now >= this.hurtAt + 550 : done && !near) {
          this.rest(now);
        }
        break;
      }
      case "blink": {
        if (now - this.since > BLINK_TIME / 2 && this.to.z < 0) {
          this.to.z = 0;
          this.x = this.to.x;
          this.y = this.to.y;
          this.facing = toward(this, prey);
          events.blinked = { x: this.x, y: this.y };
        }
        if (done) {
          this.enter("wait", now, 160);
        }
        break;
      }
      case "phase": {
        this.look(prey, dt, 0.004);
        if (done) {
          this.rest(now);
        }
        break;
      }
    }
  }

  private enter(state: CapitaineState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  private rest(now: number) {
    this.enter("wait", now, this.phaseInfo.wait);
  }

  private next(
    now: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
      return;
    }
    const { cycle } = this.phaseInfo;
    // (le duel : le kart encore sur la plage, les canons l'invitent à monter)
    if (this.shownPhase === 3) {
      const near = apart(prey, this) < TOO_NEAR;
      if (at === null || at.s < RAMP_TOP) {
        this.tell("duel", now);
        this.order(now, prey, events);
        return;
      }
      if (near) {
        this.blink(now, prey, events);
        return;
      }
    }
    switch (cycle[this.step++ % cycle.length]) {
      case "order": {
        this.order(now, prey, events);
        break;
      }
      case "kick": {
        this.enter("kick", now, 900);
        this.kick(now, prey, events);
        this.tell("barrels", now);
        break;
      }
      case "call": {
        this.enter("call", now, 1100);
        this.nextCrew = now;
        this.tell(this.shownPhase === 1 ? "crew" : "chain", now);
        break;
      }
      case "whirl": {
        this.enter("whirl", now, WHIRL_WARN + WHIRL_TURN * WHIRLS);
        this.chainWay = this.facing - 0.6;
        this.crossedAt = -Infinity;
        events.whirled = true;
        this.tell("whirl", now);
        break;
      }
      case "fling": {
        this.enter("fling", now, FLING_WARN);
        this.aimAnchor();
        events.aimed = true;
        this.tell("fling", now);
        break;
      }
      case "sabre": {
        this.startSabre(now, at!, events);
        break;
      }
      case "dash": {
        const { s } = this.deck;
        const stern = s > (ENDS.stern + ENDS.waist) / 2;
        this.run.from = stern ? ENDS.stern : ENDS.waist;
        this.run.to = stern ? ENDS.waist : ENDS.stern;
        this.run.t = Math.max(-LANE, Math.min(LANE, at!.t));
        this.facing = this.keel(stern ? -1 : 1);
        this.enter("dash", now, DASH_WARN);
        events.aimed = true;
        this.tell("dash", now);
        break;
      }
      case "roll": {
        this.enter("roll", now, 800);
        this.rollOut(now, at!, 1);
        events.rolled = true;
        this.tell("roll", now);
        break;
      }
    }
  }

  // ---- La bordée ----

  private order(now: number, prey: BossPrey, events: CapitaineEvents) {
    this.enter("order", now, ORDER_TIME + 500);
    events.ordered = true;
    this.tell("volley", now);
    for (let k = 0; k < this.phaseInfo.rakes; k++) {
      this.rake(now + k * RAKE_EVERY, prey, k);
    }
  }

  /** Une rangée en travers de sa route : le premier là où il sera, un trou entre deux */
  private rake(now: number, prey: BossPrey, k: number) {
    const lands = ORDER_TIME + BALL_FLIGHT;
    const first = this.onBeach(this.ahead(prey, (lands / TICK) * 0.96), 0);
    const speed = Math.hypot(prey.vx, prey.vy);
    const way =
      (speed > 0.3 ? Math.atan2(prey.vx, prey.vy) : toward(first, this.arena)) +
      Math.PI / 2 +
      (this.random() - 0.5) * 0.7 +
      k * 0.9;
    for (let i = 0; i < IMPACTS; i++) {
      // (0, 1, -1, 2, -2 : du milieu vers les bouts)
      const n = i % 2 ? (i + 1) / 2 : -i / 2;
      const to = {
        x: first.x + Math.sin(way) * n * IMPACT_GAP,
        y: first.y + Math.cos(way) * n * IMPACT_GAP,
      };
      const off = Math.hypot(to.x - this.arena.x, to.y - this.arena.y);
      const ship = onShip(this.arena, to.x, to.y);
      // (ni hors de l'arène, ni dans sa propre coque)
      if (
        off > this.arena.radius - 8 ||
        (ship.t < HULL_HALF + 14 && ship.s > -30)
      ) {
        continue;
      }
      const at = now + ORDER_TIME + i * BALL_EVERY;
      this.shots.push({
        port: Math.floor(this.random() * PORTS.length),
        to,
        from: now,
        at,
        lands: at + BALL_FLIGHT,
        gone: false,
      });
    }
  }

  private fire(
    now: number,
    prey: BossPrey,
    onDeck: boolean,
    events: CapitaineEvents
  ) {
    for (let k = this.shots.length - 1; k >= 0; k--) {
      const shot = this.shots[k];
      if (now >= shot.at && !shot.gone) {
        shot.gone = true;
        events.fired = shot.port;
      }
      if (now < shot.lands) {
        continue;
      }
      this.shots.splice(k, 1);
      events.splashed = shot.to;
      if (!prey.airborne && !onDeck && apart(prey, shot.to) < IMPACT_RADIUS) {
        events.rock = true;
      }
    }
  }

  // ---- Les barils ----

  private kick(now: number, prey: BossPrey, events: CapitaineEvents) {
    events.kicked = true;
    for (let k = 0; k < this.phaseInfo.barrels; k++) {
      if (this.barrels.length >= BARRELS_MOST) {
        return;
      }
      this.barrels.push(
        this.thrown(now + k * 260, this.barrelSpot(prey), BARREL_FLIGHT)
      );
    }
  }

  /** Un baril tombe sur la plage : pas sur le kart, avec la place de le contourner */
  private barrelSpot(prey: BossPrey): Point {
    let best: Point = fromFrame(this.arena, 40, -90);
    let most = -Infinity;
    for (let tries = 0; tries < 14; tries++) {
      const spot = fromFrame(
        this.arena,
        -150 + this.random() * 360,
        -190 + this.random() * 170
      );
      const { t } = onShip(this.arena, spot.x, spot.y);
      if (t < HULL_HALF + 70) {
        continue;
      }
      const room = Math.min(
        110,
        apart(spot, prey),
        ...this.barrels.map((one) => apart(spot, one.to))
      );
      // (de préférence entre le kart et la coque : on le pousse sans faire le tour)
      const port = shipPoint(
        this.arena,
        PORTS[Math.floor(PORTS.length / 2)],
        HULL_HALF
      );
      const bend = Math.abs(wrap(toward(spot, port) - toward(prey, spot)));
      const from = room - 60 * Math.max(0, bend - 0.4);
      if (from > most) {
        most = from;
        best = spot;
      }
    }
    return best;
  }

  private thrown(now: number, to: Point, time: number): Barrel {
    return {
      x: this.x,
      y: this.y,
      z: this.z + 20,
      state: "fly",
      from: { x: this.x, y: this.y, z: this.z + 30 },
      to: { ...to, z: 0 },
      since: now,
      until: now + time,
      fuse: now + time + FUSE,
      way: 0,
      rallies: 0,
    };
  }

  /** Roulé sur le pont, vers le kart */
  private rollOut(now: number, at: { s: number; t: number }, rallies: number) {
    const { s } = this.deck;
    const end = at.s < s ? RAMP_TOP - 20 : DECK_END - 12;
    const t = Math.max(-LANE, Math.min(LANE, at.t));
    const start = s + Math.sign(end - s) * 20;
    const from = shipPoint(this.arena, start, this.deck.t);
    const to = shipPoint(this.arena, end, t);
    const time = apart(from, to) / ROLL_SPEED;
    this.barrels.push({
      ...from,
      z: DECK_Z,
      state: "roll",
      from: { ...from, z: DECK_Z },
      to: { ...to, z: DECK_Z },
      since: now + 350,
      until: now + 350 + time,
      fuse: Infinity,
      way: toward(from, to),
      rallies,
    });
  }

  /** Les barils : en vol, posés, poussés */
  private cast(
    now: number,
    dt: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    for (let k = this.barrels.length - 1; k >= 0; k--) {
      const one = this.barrels[k];
      const t = share((now - one.since) / Math.max(1, one.until - one.since));
      if (one.state === "sit") {
        if (now >= one.fuse) {
          this.barrels.splice(k, 1);
          this.blast(one, prey, at !== null, events);
        } else if (
          !prey.airborne &&
          at === null &&
          apart(prey, one) < BARREL_REACH &&
          Math.hypot(prey.vx, prey.vy) > PUSH_SPEED
        ) {
          this.send(one, now, prey, events);
        }
        continue;
      }
      one.x = one.from.x + (one.to.x - one.from.x) * t;
      one.y = one.from.y + (one.to.y - one.from.y) * t;
      const arc =
        one.state === "fly"
          ? 62
          : one.state === "home"
            ? 34
            : one.state === "back"
              ? 6
              : 0;
      one.z = one.from.z + (one.to.z - one.from.z) * t + arc * 4 * t * (1 - t);
      if (
        one.state === "roll" &&
        at !== null &&
        !prey.airborne &&
        apart(prey, one) < BARREL_REACH
      ) {
        this.meet(one, now, prey, events);
        if (one.state === "roll") {
          this.barrels.splice(k, 1);
        }
        continue;
      }
      if (t < 1) {
        continue;
      }
      switch (one.state) {
        case "fly": {
          one.state = "sit";
          one.z = 0;
          events.thudded = { x: one.x, y: one.y };
          break;
        }
        case "home": {
          this.barrels.splice(k, 1);
          this.hull(one, now, events);
          break;
        }
        case "back": {
          this.returned(one, k, now, prey, events);
          break;
        }
        default: {
          this.barrels.splice(k, 1);
          this.blast(one, prey, at !== null, events);
        }
      }
    }
  }

  /** Le sabord que l'on regarde, d'ici ; null : aucun à portée du regard */
  aimedPort(from: Point, way: number): number | null {
    let best: number | null = null;
    let least = AIM_CONE;
    for (const [k, s] of PORTS.entries()) {
      const port = shipPoint(this.arena, s, HULL_HALF);
      const off = Math.abs(wrap(toward(from, port) - way));
      if (off < least) {
        least = off;
        best = k;
      }
    }
    return best;
  }

  private heading(prey: BossPrey): number {
    return Math.hypot(prey.vx, prey.vy) > 0.3
      ? Math.atan2(prey.vx, prey.vy)
      : (prey.heading ?? 0);
  }

  /** Poussé par le kart : dans la batterie s'il la regarde, sinon il roule et saute */
  private send(
    one: Barrel,
    now: number,
    prey: BossPrey,
    events: CapitaineEvents
  ) {
    const way = this.heading(prey);
    const port = this.aimedPort(one, way);
    one.from = { x: one.x, y: one.y, z: one.z };
    one.since = now;
    one.fuse = Infinity;
    events.sent = { x: one.x, y: one.y };
    if (port === null) {
      const far = LOOSE_SPEED * LOOSE_TIME;
      one.state = "loose";
      one.way = way;
      one.to = {
        x: one.x + Math.sin(way) * far,
        y: one.y + Math.cos(way) * far,
        z: 0,
      };
      one.until = now + LOOSE_TIME;
      this.tell("missed", now);
      return;
    }
    one.state = "home";
    one.to = { ...shipPoint(this.arena, PORTS[port], HULL_HALF), z: PORT_Z };
    one.way = toward(one.from, one.to);
    one.until = now + Math.max(320, apart(one.from, one.to) / HOME_SPEED);
  }

  /** Dans la coque : la batterie saute */
  private hull(one: Barrel, now: number, events: CapitaineEvents) {
    events.hulled = { ...one.to };
    if (!this.takesBarrels()) {
      return;
    }
    this.hp--;
    this.hurtAt = now;
    events.scored = true;
    if (this.shownPhase === 1 && ++this.loads >= LOADS && this.phase === 1) {
      this.loads = 0;
      this.tumble(now, events);
    }
  }

  private takesBarrels(): boolean {
    return (
      this.phase === this.shownPhase && this.shownPhase < 2 && !this.helpless
    );
  }

  private blast(
    one: Point & { z: number },
    prey: BossPrey,
    onDeck: boolean,
    events: CapitaineEvents
  ) {
    events.blasted = { x: one.x, y: one.y, z: one.z };
    if (
      apart(prey, one) < BLAST_RADIUS &&
      !prey.airborne &&
      onDeck === one.z > DECK_Z / 2
    ) {
      events.rock = true;
    }
  }

  // ---- L'équipage ----

  private muster(
    now: number,
    dt: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    const most = this.phaseInfo.crew;
    const calm = this.state === "tumble" || this.state === "dazed";
    if (most > 0 && !calm && now >= this.nextCrew && this.step > 0) {
      const up = this.crew.filter((one) => one.state !== "down");
      const bearer = up.some((one) => one.bearer);
      if (up.length < most && this.crew.length < CREW_MOST) {
        this.raise(now, prey, this.shownPhase === 1 && !bearer, events);
      }
      this.nextCrew = now + (this.shownPhase === 1 ? 1500 : 5200);
    }
    for (let k = this.crew.length - 1; k >= 0; k--) {
      const one = this.crew[k];
      if (this.sailor(one, now, dt, prey, at !== null, events)) {
        this.crew.splice(k, 1);
      }
    }
  }

  private raise(
    now: number,
    prey: BossPrey,
    bearer: boolean,
    events: CapitaineEvents
  ) {
    // (devant le kart mais pas sous ses roues ; un boutefeu, plus près du navire)
    const a = this.heading(prey) + (this.random() - 0.5) * 2.4;
    const away = 105 + this.random() * 60;
    const spot = this.onBeach(
      bearer
        ? fromFrame(this.arena, -40 + this.random() * 220, -60 * this.random())
        : { x: prey.x + Math.sin(a) * away, y: prey.y + Math.cos(a) * away },
      bearer ? 50 : 24
    );
    if (
      apart(spot, prey) < 60 ||
      this.crew.some((one) => apart(one, spot) < 26)
    ) {
      return;
    }
    this.crew.push({
      ...spot,
      state: "rise",
      since: now,
      until: now + RISE_TIME,
      facing: toward(spot, prey),
      bearer,
      walked: 0,
    });
    events.raised = spot;
    if (bearer) {
      this.tell("bearer", now);
    }
  }

  /** Un marin, un pas ; vrai : il n'est plus là */
  private sailor(
    one: Sailor,
    now: number,
    dt: number,
    prey: BossPrey,
    onDeck: boolean,
    events: CapitaineEvents
  ): boolean {
    if (one.state === "down") {
      return now >= one.until;
    }
    const d = apart(prey, one);
    if (one.state === "rise") {
      if (now >= one.until) {
        one.state = "walk";
      }
      return false;
    }
    const speed = Math.hypot(prey.vx, prey.vy);
    if (d < CREW_REACH && !onDeck && !prey.airborne && speed > PUSH_SPEED) {
      this.bowl(one, now, prey, events);
      return false;
    }
    switch (one.state) {
      case "walk": {
        const turn = wrap(toward(one, prey) - one.facing);
        const most = 0.005 * dt;
        one.facing = wrap(one.facing + Math.max(-most, Math.min(most, turn)));
        if (onDeck) {
          return false;
        }
        const go = (one.bearer ? BEARER_SPEED : CREW_SPEED) * dt;
        const to = this.onBeach(
          {
            x: one.x + Math.sin(one.facing) * go,
            y: one.y + Math.cos(one.facing) * go,
          },
          12
        );
        one.walked += go;
        one.x = to.x;
        one.y = to.y;
        // (il sabre un kart qui traîne ; un boutefeu allume sa mèche)
        if (d < (one.bearer ? 40 : SLASH_REACH + 4)) {
          one.state = one.bearer ? "flare" : "slash";
          one.since = now;
          one.until = now + (one.bearer ? FLARE_TIME : SLASH_TIME);
          if (one.bearer) {
            events.fizzed = { x: one.x, y: one.y };
          }
        }
        break;
      }
      case "slash": {
        if (now >= one.until) {
          events.slashed = { x: one.x, y: one.y };
          if (d < SLASH_REACH && !onDeck && !prey.airborne) {
            events.rock = true;
          }
          one.state = "walk";
        }
        break;
      }
      case "flare": {
        if (now >= one.until) {
          this.blast({ x: one.x, y: one.y, z: 6 }, prey, onDeck, events);
          this.fell(one, now);
        }
        break;
      }
    }
    return false;
  }

  private fell(one: Sailor, now: number) {
    one.state = "down";
    one.since = now;
    one.until = now + CREW_DOWN;
  }

  /** Le kart fonce dedans : en morceaux ; son baril part dans le sens du kart */
  private bowl(
    one: Sailor,
    now: number,
    prey: BossPrey,
    events: CapitaineEvents
  ) {
    events.boned = { x: one.x, y: one.y };
    this.fell(one, now);
    if (!one.bearer) {
      return;
    }
    const barrel = this.thrown(now, one, 0);
    barrel.x = one.x;
    barrel.y = one.y;
    barrel.z = 10;
    this.barrels.push(barrel);
    this.send(barrel, now, prey, events);
  }

  // ---- L'abordage ----

  private tumble(now: number, events: CapitaineEvents) {
    this.clearAir();
    events.tumbled = true;
    // (son équipage s'écroule avec lui)
    for (const one of this.crew) {
      if (one.state !== "down") {
        this.fell(one, now);
      }
    }
    this.fly(shipPoint(this.arena, 300, 0), DECK_Z);
    this.enter("tumble", now, 900);
  }

  private gust(now: number, events: CapitaineEvents) {
    events.gusted = true;
    this.enter("gust", now, 900);
    this.tell("gust", now);
  }

  /** Il souffle le kart jusqu'au bas de la rampe, puis referme sa grille */
  private blow(
    now: number,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    const keel = this.keel(-1);
    if (at !== null && now < this.since + GUST_MOST) {
      this.shove(events, Math.sin(keel) * GUST, Math.cos(keel) * GUST);
      return;
    }
    if (now < this.until || at !== null) {
      return;
    }
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
      return;
    }
    this.close(now, events);
    this.leap(now, HELM, CASTLE_Z, "wait", events);
  }

  private close(now: number, events: CapitaineEvents) {
    if (!this.shut) {
      this.shut = true;
      this.shutSince = now;
      events.gateShut = true;
    }
  }

  // ---- Ses bonds ----

  private fly(to: Point, z: number) {
    this.from.x = this.x;
    this.from.y = this.y;
    this.from.z = this.z;
    this.to.x = to.x;
    this.to.y = to.y;
    this.to.z = z;
  }

  private soar(now: number, arc: number) {
    const t = this.progress(now);
    this.x = this.from.x + (this.to.x - this.from.x) * t;
    this.y = this.from.y + (this.to.y - this.from.y) * t;
    this.z =
      this.from.z + (this.to.z - this.from.z) * t + arc * 4 * t * (1 - t);
  }

  private leap(
    now: number,
    ship: { s: number; t: number } | Point,
    z: number,
    after: "phase" | "wait",
    events: CapitaineEvents
  ) {
    const to = "s" in ship ? shipPoint(this.arena, ship.s, ship.t) : ship;
    this.fly(to, z);
    this.after = after;
    this.facing = toward(this, to);
    events.leapt = true;
    this.enter("leap", now, LEAP_TIME);
  }

  /** Là où il va retomber (null : il ne saute pas, ou sur son navire) */
  landing(): Point | null {
    return this.state === "leap" && this.to.z < 1 ? this.to : null;
  }

  private land(
    now: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    this.x = this.to.x;
    this.y = this.to.y;
    this.z = this.to.z;
    events.landed = { x: this.x, y: this.y };
    if (
      this.z < 1 &&
      at === null &&
      !prey.airborne &&
      apart(prey, this) < LEAP_RADIUS
    ) {
      events.heavy = true;
      events.knock = this.away(prey, 42);
    }
    if (this.after === "phase") {
      this.enter("phase", now, 900);
    } else {
      this.rest(now);
    }
  }

  // ---- L'ancre ----

  /** Elle tourne : sa chaîne balaie le sable, on la saute */
  private whirl(
    now: number,
    dt: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    const age = now - this.since;
    const grown = share(age / WHIRL_WARN);
    this.chain = CHAIN_IN + (CHAIN - CHAIN_IN) * grown;
    const rate = (Math.PI * 2 * (0.35 + 0.65 * grown)) / WHIRL_TURN;
    const before = this.chainWay;
    this.chainWay = before + rate * dt;
    this.iron.x = this.x + Math.sin(this.chainWay) * this.chain;
    this.iron.y = this.y + Math.cos(this.chainWay) * this.chain;
    this.iron.z = 7;
    this.iron.way = this.chainWay;
    if (
      Math.floor(this.chainWay / (Math.PI * 2)) !==
      Math.floor(before / (Math.PI * 2))
    ) {
      events.whooshed = true;
    }
    if (now >= this.until) {
      this.chain = 0;
      this.rest(now);
      return;
    }
    // (il avance vers le kart, sans se presser)
    const way = toward(this, prey);
    if (grown >= 1 && apart(prey, this) > 60) {
      const to = this.onBeach(
        {
          x: this.x + Math.sin(way) * WHIRL_WALK * dt,
          y: this.y + Math.cos(way) * WHIRL_WALK * dt,
        },
        60
      );
      this.x = to.x;
      this.y = to.y;
    }
    this.facing = this.chainWay - 0.5;
    if (grown < 1) {
      return;
    }
    const d = apart(prey, this);
    const inside = at === null && d > CHAIN_IN && d < this.chain + ANCHOR_HALF;
    // (l'angle que la chaîne doit encore parcourir jusqu'au kart)
    let left = (way - this.chainWay) % (Math.PI * 2);
    left = left < 0 ? left + Math.PI * 2 : left;
    const swept = rate * dt;
    if (inside && Math.PI * 2 - left <= swept + 1e-9) {
      this.crossedAt = now;
    }
    if (this.crossedAt > -Infinity) {
      if (this.liftedAt >= this.crossedAt - JUMP_CUE) {
        this.crossedAt = -Infinity;
      } else if (now - this.crossedAt >= JUMP_LATE) {
        this.crossedAt = -Infinity;
        events.rock = true;
        const side = this.chainWay + Math.PI / 2;
        events.knock = { x: Math.sin(side) * 26, y: Math.cos(side) * 26 };
      } else {
        events.jump = true;
      }
      return;
    }
    const time = left / rate;
    events.jump =
      inside && time < JUMP_CUE && this.liftedAt < now + time - JUMP_CUE;
  }

  /** Son couloir : droit devant lui, jusqu'au bord de l'arène ou à sa coque */
  private aimAnchor() {
    const sin = Math.sin(this.facing);
    const cos = Math.cos(this.facing);
    let long = 60;
    while (long < FLING_LONG) {
      const x = this.x + sin * (long + 6);
      const y = this.y + cos * (long + 6);
      const { s, t } = onShip(this.arena, x, y);
      if (
        Math.hypot(x - this.arena.x, y - this.arena.y) >
          this.arena.radius - 12 ||
        (t < HULL_HALF + 12 && t > -HULL_HALF && s > 0)
      ) {
        break;
      }
      long += 6;
    }
    this.iron.long = long;
    this.iron.way = this.facing;
    this.iron.x = this.x + sin * 22;
    this.iron.y = this.y + cos * 22;
    this.iron.z = 30;
  }

  /** L'ancre à cette part de son couloir : elle fauche ce qui s'y trouve */
  private reel(
    t: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents,
    out: boolean
  ) {
    const { iron } = this;
    const sin = Math.sin(iron.way);
    const cos = Math.cos(iron.way);
    this.chain = Math.max(8, iron.long * t);
    this.chainWay = iron.way;
    iron.x = this.x + sin * this.chain;
    iron.y = this.y + cos * this.chain;
    iron.z = out ? 30 * (1 - t) ** 2 + 12 * Math.sin(t * Math.PI) : 4;
    if (this.struckNow || at !== null || prey.airborne) {
      return;
    }
    if (apart(prey, iron) < FLING_HALF + 7) {
      this.struckNow = true;
      events.heavy = out;
      events.rock = !out;
      const side = (prey.x - this.x) * cos - (prey.y - this.y) * sin;
      const s = side >= 0 ? 1 : -1;
      events.knock = { x: cos * s * 36, y: -sin * s * 36 };
    }
  }

  // ---- Le duel ----

  private startSabre(
    now: number,
    at: { s: number; t: number },
    events: CapitaineEvents
  ) {
    const own = Math.round(Math.max(-1, Math.min(1, at.t / LANE)));
    // (le couloir libre : rarement celui où il est, jamais trois fois le même)
    let free = own;
    if (this.random() < 0.8) {
      free = own === 0 ? (this.random() < 0.5 ? -1 : 1) : 0;
    }
    if (free === this.lastFree && this.random() < 0.6) {
      free = free === 0 ? own || 1 : 0;
    }
    this.lastFree = free;
    const { s } = this.deck;
    const down = at.s < s;
    this.sabre.free = free;
    this.sabre.from = s + (down ? -12 : 12);
    this.sabre.to = down ? RAMP_TOP - 12 : DECK_END - 4;
    this.sabre.on = false;
    this.struckNow = false;
    this.facing = this.keel(down ? -1 : 1);
    const long = Math.abs(this.sabre.to - this.sabre.from);
    this.enter("sabre", now, SABRE_WARN + long / SABRE_SPEED);
    events.aimed = true;
    this.tell("sabre", now);
  }

  /** Où en est la lame verte (s) ; null : pas encore partie */
  bladeAt(now: number): number | null {
    const gone = now - this.since - SABRE_WARN;
    if (this.state !== "sabre" || gone < 0) {
      return null;
    }
    const { from, to } = this.sabre;
    return from + Math.sign(to - from) * gone * SABRE_SPEED;
  }

  private sweep(
    now: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    const blade = this.bladeAt(now);
    if (blade !== null) {
      if (!this.sabre.on) {
        this.sabre.on = true;
        events.sabred = true;
      }
      if (
        !this.struckNow &&
        at !== null &&
        !prey.airborne &&
        Math.abs(at.s - blade) < 9 &&
        Math.abs(at.t - this.sabre.free * LANE) > SABRE_HALF + 3
      ) {
        this.struckNow = true;
        events.rock = true;
      }
    }
    if (now >= this.until) {
      this.rest(now);
    }
  }

  /** Il se décale sur le pont, face au couloir du kart */
  private slide(dt: number) {
    const { s, t } = this.deck;
    const most = 0.09 * dt;
    const to = t + Math.max(-most, Math.min(most, this.run.t - t));
    const end = s + Math.max(-most, Math.min(most, this.run.from - s));
    this.stand(end, to, DECK_Z);
  }

  private charge(
    now: number,
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    const { from, to, t } = this.run;
    const s = from + (to - from) * this.progress(now);
    this.walked += Math.abs(s - this.deck.s);
    this.stand(s, t, DECK_Z);
    if (
      !this.struckNow &&
      at !== null &&
      !prey.airborne &&
      apart(prey, this) < DASH_HALF + 5
    ) {
      this.struckNow = true;
      events.rock = true;
      const side = at.t >= t ? 1 : -1;
      const a = this.keel(1) - (side * Math.PI) / 2;
      events.knock = { x: Math.sin(a) * 34, y: Math.cos(a) * 34 };
    }
    if (now >= this.until) {
      events.lodged = { x: this.x, y: this.y };
      this.enter("lodged", now, LODGED_TIME);
      this.rams = 0;
      this.tell("lodged", now);
    }
  }

  /** Le baril roulé rencontre le kart : renvoyé s'il fait face, sinon il saute */
  private meet(
    one: Barrel,
    now: number,
    prey: BossPrey,
    events: CapitaineEvents
  ) {
    const speed = Math.hypot(prey.vx, prey.vy);
    const off = Math.abs(wrap(toward(prey, this) - this.heading(prey)));
    if (speed < PUSH_SPEED * 0.6 || off > 1.15) {
      this.blast({ x: prey.x, y: prey.y, z: DECK_Z }, prey, true, events);
      return;
    }
    events.sent = { x: one.x, y: one.y };
    one.state = "back";
    one.from = { x: one.x, y: one.y, z: DECK_Z };
    one.to = { x: this.x, y: this.y, z: DECK_Z };
    one.since = now;
    one.until = now + Math.max(260, apart(one.from, one.to) / HOME_SPEED);
    one.way = toward(one.from, one.to);
  }

  /** Renvoyé jusqu'à lui : il le frappe de son sabre, ou il le prend de plein fouet */
  private returned(
    one: Barrel,
    k: number,
    now: number,
    prey: BossPrey,
    events: CapitaineEvents
  ) {
    const ready =
      this.state === "wait" || this.state === "roll" || this.state === "sabre";
    if (one.rallies > 0 && ready && apart(prey, this) > TOO_NEAR) {
      const at = this.onDeck(prey);
      if (at) {
        const speed = ROLL_SPEED * 1.45;
        const t = Math.max(-LANE, Math.min(LANE, at.t));
        const down = at.s < this.deck.s;
        const to = shipPoint(
          this.arena,
          down ? RAMP_TOP - 20 : DECK_END - 12,
          t
        );
        one.state = "roll";
        one.rallies--;
        one.from = { x: this.x, y: this.y, z: DECK_Z };
        one.to = { ...to, z: DECK_Z };
        one.since = now;
        one.until = now + apart(one.from, to) / speed;
        one.way = toward(one.from, to);
        events.rallied = { x: this.x, y: this.y };
        this.enter("roll", now, 600);
        this.facing = toward(this, prey);
        this.tell("rally", now);
        return;
      }
    }
    this.barrels.splice(k, 1);
    events.blasted = { x: this.x, y: this.y, z: DECK_Z };
    if (this.shownPhase === 3 && !this.helpless && this.state !== "charge") {
      this.hp--;
      this.hurtAt = now;
      this.stung = true;
      events.scored = true;
      this.rams = 0;
      this.enter("stunned", now, STUNNED_TIME);
      this.tell("lodged", now);
    }
  }

  /** Dans une flamme verte, à l'autre bout du pont : jamais collé au kart */
  private blink(now: number, prey: BossPrey, events: CapitaineEvents) {
    const kart = onShip(this.arena, prey.x, prey.y).s;
    const s =
      Math.abs(ENDS.stern - kart) > Math.abs(ENDS.waist - kart)
        ? ENDS.stern
        : ENDS.waist;
    const { x, y } = shipPoint(this.arena, s, 0);
    events.blinked = { x: this.x, y: this.y };
    this.to.x = x;
    this.to.y = y;
    // (z < 0 : pas encore passé de l'autre côté)
    this.to.z = -1;
    this.enter("blink", now, BLINK_TIME);
  }

  /** À quel point on le voit (0..1) : il s'efface dans sa flamme */
  shown(now: number): number {
    if (this.state !== "blink") {
      return 1;
    }
    return Math.abs(this.progress(now) * 2 - 1);
  }

  // ---- On le blesse ----

  private ram(now: number, prey: BossPrey, events: CapitaineEvents) {
    if (
      this.open(now) &&
      !prey.airborne &&
      this.level(prey) &&
      apart(prey, this) < RAM_REACH
    ) {
      this.wound(now);
      events.scored = true;
      const d = apart(prey, this) || 1;
      this.recoil.x = ((prey.x - this.x) / d) * 6;
      this.recoil.y = ((prey.y - this.y) / d) * 6;
    }
    if (this.stung) {
      this.stung = false;
      events.hurt = { x: this.x, y: this.y, z: this.z };
    } else if (this.guards(now) && !prey.airborne && this.level(prey)) {
      const rolling = Math.hypot(prey.vx, prey.vy) > PUSH_SPEED * 0.6;
      const struck = events.rock || events.heavy;
      if (rolling && !struck && apart(prey, this) < RAM_REACH) {
        this.parriedAt = now;
        events.parried = { x: this.x, y: this.y, z: this.z };
      }
    }
    if (Math.abs(this.recoil.x) + Math.abs(this.recoil.y) > 0.2) {
      this.shove(events, this.recoil.x, this.recoil.y);
      this.recoil.x *= 0.87;
      this.recoil.y *= 0.87;
    }
  }

  /** Debout et en garde : un kart qui le percute est paré (une fois de temps en temps) */
  private guards(now: number): boolean {
    return (
      this.hp > 0 &&
      !this.helpless &&
      !["tumble", "leap", "blink", "phase", "gust"].includes(this.state) &&
      now >= this.hurtAt + SHUT_TIME &&
      now >= this.parriedAt + PARRY_PAUSE
    );
  }

  /** Le kart est à sa hauteur (tous deux sur le pont, ou sur la plage) */
  private level(prey: BossPrey): boolean {
    return (this.onDeck(prey) !== null) === this.z > DECK_Z / 2;
  }

  private hitsLeft(): boolean {
    return (
      this.phase === this.shownPhase &&
      this.rams < (this.shownPhase === 3 ? 1 : HITS_A_FALL)
    );
  }

  private wound(now: number) {
    if (this.hitsLeft()) {
      this.hp--;
      this.rams++;
      this.hurtAt = now;
      this.stung = true;
    }
  }

  // ---- Ses phases ----

  private changePhase(now: number, events: CapitaineEvents) {
    this.shownPhase = this.phase;
    this.step = 0;
    this.loads = 0;
    this.clearAir();
    for (const one of this.crew) {
      this.fell(one, now);
    }
    events.phaseUp = true;
    switch (this.shownPhase) {
      case 2: {
        this.close(now, events);
        this.leap(now, fromFrame(this.arena, 50, -95), 0, "phase", events);
        this.tell("anchor", now);
        break;
      }
      case 3: {
        this.shut = false;
        this.shutSince = now;
        events.gateOpened = true;
        this.leap(now, { s: ENDS.stern, t: 0 }, DECK_Z, "phase", events);
        this.tell("duel", now);
        break;
      }
      default: {
        this.enter("phase", now, PHASE_PAUSE);
      }
    }
  }

  private clearAir() {
    this.shots.length = 0;
    this.barrels.length = 0;
    this.chain = 0;
    this.crossedAt = -Infinity;
    this.sabre.on = false;
  }

  private die(now: number, events: CapitaineEvents) {
    this.enter("dead", now, DEATH_TIME);
    this.clearAir();
    for (const one of this.crew) {
      this.fell(one, now);
    }
    this.shut = false;
    this.shutSince = now;
    events.died = true;
  }

  // ---- Le reste ----

  /** Contre lui : repoussé doucement, sans mal */
  private lean(
    prey: BossPrey,
    at: { s: number; t: number } | null,
    events: CapitaineEvents
  ) {
    if (
      prey.airborne ||
      this.state === "charge" ||
      this.state === "leap" ||
      this.state === "blink" ||
      (at !== null) !== this.z > DECK_Z / 2
    ) {
      return;
    }
    const d = apart(prey, this) || 1;
    const inside = CAPITAINE_RADIUS + 2 - d;
    if (inside > 0) {
      const out = Math.min(3, inside * 0.5 + 0.6);
      this.shove(
        events,
        ((prey.x - this.x) / d) * out,
        ((prey.y - this.y) / d) * out
      );
    }
  }

  private shove(events: CapitaineEvents, x: number, y: number) {
    events.push = {
      x: (events.push?.x ?? 0) + x,
      y: (events.push?.y ?? 0) + y,
    };
  }

  private away(prey: BossPrey, far: number): Point {
    const d = apart(prey, this) || 1;
    return {
      x: ((prey.x - this.x) / d) * far,
      y: ((prey.y - this.y) / d) * far,
    };
  }

  /** Un point ramené sur la plage : dans l'arène, `out` px devant la coque */
  private onBeach(at: Point, out: number): Point {
    let { x, y } = at;
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    const most = this.arena.radius - 16;
    const d = Math.hypot(dx, dy);
    if (d > most) {
      x = this.arena.x + (dx / d) * most;
      y = this.arena.y + (dy / d) * most;
    }
    const { s, t } = onShip(this.arena, x, y);
    const least = HULL_HALF + 8 + out;
    return s > -20 && t < least ? shipPoint(this.arena, s, least) : { x, y };
  }

  private stand(s: number, t: number, z: number) {
    const { x, y } = shipPoint(this.arena, s, t);
    this.x = x;
    this.y = y;
    this.z = z;
  }

  /** Le cap le long du pont (1 : vers la poupe, -1 : vers la rampe) */
  private keel(sense: number): number {
    return wrap(keelWay(this.arena) + (sense > 0 ? 0 : Math.PI));
  }

  /** Où sera le kart dans `ticks` pas, sa vitesse et son virage gardés */
  private ahead(prey: BossPrey, ticks: number): Point {
    const turn = Math.max(-TURN_MOST, Math.min(TURN_MOST, prey.turn ?? 0));
    const speed = Math.hypot(prey.vx, prey.vy);
    const way = Math.atan2(prey.vx, prey.vy);
    if (Math.abs(turn) < 0.001) {
      return { x: prey.x + prey.vx * ticks, y: prey.y + prey.vy * ticks };
    }
    const end = way + turn * ticks;
    return {
      x: prey.x + (speed / turn) * (Math.cos(way) - Math.cos(end)),
      y: prey.y + (speed / turn) * (Math.sin(end) - Math.sin(way)),
    };
  }

  private look(at: Point, dt: number, speed: number) {
    const turn = wrap(toward(this, at) - this.facing);
    const max = speed * dt;
    this.facing = wrap(this.facing + Math.max(-max, Math.min(max, turn)));
  }

  private tell(key: CapitaineLine, now: number) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.help = { text: CAPITAINE_BUBBLES[key], until: now + BUBBLE_SHOWN };
  }
}

/** Le haut de la rampe : au-delà, on est dans le duel (s) */
export const RAMP_TOP = 128;
/** Des barils sur la plage, au plus */
export const BARRELS_MOST = 5;
