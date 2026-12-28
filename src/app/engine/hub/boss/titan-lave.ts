import type { Point } from "../../models/point";
import { GRAVITY } from "../../models/racer";
import type { PowerId } from "../../models/power";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import { CapRing, launchTo } from "./cap-ring";
import {
  FOOT,
  GEYSERS,
  LAKE_DEPTH,
  LEDGE_LONG,
  LEDGE_MIDDLE,
  MOUNDS,
  PADS,
  PAD_RADIUS,
  angleOf,
  craterZ,
  inLake,
  ledgeAngle,
  ledgeSpot,
  ledgeWay,
  ledgeZ,
  onLedge,
  spotAt,
} from "./titan-crater";

/**
 * Le Titan de lave (le boss du Volcan), pur : aucun dessin (titan-lave-view.ts dessine ce
 * qu'il dit), testé dans titan-lave.spec.ts et titan-lave-sim.spec.ts.
 *
 * À moitié sorti de son lac, il abat ses poings. Un poing seul est dur comme la roche :
 * il faut l'attirer sur un geyser (rester dessus jusqu'à ce que le cercle se fige, puis
 * filer). La vapeur le refroidit, il devient cassant : on lui fonce dedans.
 *
 * 1. « Les poings » : un cercle suit le kart, se fige, le poing tombe ; cinq fissures en
 *    étoile éclatent, avec des couloirs sûrs entre elles.
 * 2. « La marée » : la lave monte sur tout le fond ; les tertres de basalte restent au sec.
 * 3. « La pluie » : des braises tombent (cercles), laissent des flaques ; des dalles à
 *    ressort font sauter par-dessus. Tombé de haut sur un poing cassant : deux coups.
 * 4. « La fuite » : la lave monte pour de bon. La corniche s'ouvre et s'effondre derrière
 *    le kart ; le Titan le suit et brise la moitié du chemin. Au bout, on saute sur son
 *    front fendu.
 *
 * Distances en px comptées depuis le milieu de l'arène (titan-crater.ts), temps en ms.
 */

export const TITAN_HP = 16;
export const TITAN_NOTCHES: readonly number[] = [11 / 16, 6 / 16, 1 / 16];

/** Où il se tient, d'où ses poings partent (de chaque côté) */
export const TITAN_AT: Point = { x: 0, y: -238 };
export const REACH = 352;
/** Un poing : son rayon (px), son cercle ; en plein dessous (part du cercle) */
export const FIST = 23;
export const SLAM_RADIUS = 31;
const SQUARELY = 0.62;
/** Le poing tombe (ms), reste planté (raté), remonte */
export const SLAM_TIME = 230;
export const STUCK_TIME = 1000;
export const LIFT_TIME = 650;
/** Le cercle suit le kart au plus à cette allure (px par pas) */
const FOLLOW = 2.9;
/** Un geyser attire le poing à moins de tant (px) ; il se repose après (ms) */
export const GEYSER_PULL = 58;
export const GEYSER_REST = 6500;
/** Cassant pendant (ms) ; on le touche à moins de tant (px) */
export const BRITTLE_TIME = 6500;
export const BRITTLE_REACH = FIST + 11;
/** Brisé : un poing repousse (ms) */
export const REGROW_TIME = 1900;
/** De plus haut que ça (px), le coup compte double (la pluie) */
export const HIGH_BLOW = 9;

/** Les fissures : combien, leur longueur, leur demi-largeur (px) */
export const CRACKS = 5;
export const CRACK_LONG = 128;
export const CRACK_HALF = 7;
/** Elles courent, puis brûlent (ms) */
export const CRACK_RUN = 420;
export const CRACK_BURN = 1000;

/** Les bombes de lave et les braises : leur cercle, leur annonce, leur flaque */
export const EMBER_RADIUS = 21;
export const EMBER_WARN = 1150;
export const EMBER_POOL = 2300;
export const POOL_RADIUS = 16;
/** Entre deux flaques, de quoi passer (px) */
const EMBER_GAP = 34;

/** La marée : annoncée, elle monte, reste, redescend (ms) ; son niveau (px) */
export const TIDE_WARN = 3600;
export const TIDE_RISE = 1200;
export const TIDE_STAY = 3000;
export const TIDE_FALL = 1200;
export const TIDE_LEVEL = 14;
/** Son signal : des vagues de lumière parties du lac, la dernière arrive quand elle monte */
export const TIDE_WAVES = 3;
/** Le niveau du lac au repos */
export const CALM = -LAKE_DEPTH + 3;

/** La fuite : il se dresse (ms), on a jusque-là pour prendre la corniche */
export const BREAK_TIME = 2600;
export const GRACE_TIME = 7500;
/** Le front de lave : à cette distance derrière le kart (px), ses allures (px par pas) */
const FRONT_FAR = 260;
const FRONT_NEAR = 120;
const FRONT_PACE = 1.55;
const FRONT_SLOW = 1.1;
const FRONT_FIRST = -170;
/** Le poing sur la corniche : annoncé (ms), son cercle, tous les tant (ms) */
export const SMASH_WARN = 1250;
export const SMASH_RADIUS = 19;
export const SMASH_SIDE = 18;
const SMASH_EVERY = 2700;
/** Il se dresse au bout, là où l'on saute (px avant la fin de la corniche) */
export const LAST_STAND = 420;
export const LEAP_AT = LEDGE_LONG - 26;
/** Son front, au bout */
export const LAST_AT: Point = { x: 6, y: 318 };
export const BROW = 126;
const LEAP_OVER = 36;

/** Brûlé par la lave : pas deux fois de suite (ms) */
const BURN_PAUSE = 2300;
const PHASE_PAUSE = 1500;
const FIRST_MOVE = 1700;
export const DEATH_TIME = 2200;
const BUBBLE_SHOWN = 4200;
const TICK = 1000 / 60;

export type TitanMove = "fist" | "tide" | "bombs";

export interface TitanPhase {
  /** Le poing levé suit le kart, se fige (ms), la pause après */
  follow: number;
  lock: number;
  wait: number;
  cycle: readonly TitanMove[];
}

export const TITAN_PHASES: readonly TitanPhase[] = [
  { follow: 2000, lock: 850, wait: 750, cycle: ["fist"] },
  {
    follow: 1850,
    lock: 800,
    wait: 650,
    cycle: ["fist", "fist", "fist", "tide"],
  },
  { follow: 1750, lock: 760, wait: 600, cycle: ["fist"] },
  { follow: 0, lock: 0, wait: 0, cycle: [] },
];

/** La pluie (phase 3) : elle dure, s'arrête (ms), une salve tous les tant */
const RAIN_ON = 8000;
const RAIN_OFF = 4500;
const RAIN_EVERY = 1500;
const RAIN_COUNT = 4;

/** Ses caisses : des objets courants, jamais nécessaires */
export const TITAN_POWERS: readonly { power: PowerId; weight: number }[] = [
  { power: "missile", weight: 28 },
  { power: "rock", weight: 14 },
  { power: "shield", weight: 34 },
  { power: "carrot", weight: 24 },
];

/** Ce que fait un poing */
export type FistState =
  | "rest"
  | "raised"
  | "locked"
  | "slam"
  | "stuck"
  | "brittle"
  | "broken"
  | "lift";

export interface TitanFist extends Point {
  /** -1 : le sien de droite (à l'ouest) ; 1 : l'autre */
  side: -1 | 1;
  state: FistState;
  since: number;
  until: number;
  /** Où il tombe ; le geyser qui l'attire (-1 : aucun) ; ses fissures (rad) */
  geyser: number;
  star: number;
}

export interface Ember extends Point {
  /** Elle tombe, sa flaque s'éteint */
  at: number;
  until: number;
  seen: boolean;
}

export interface Smash extends Point {
  /** Où sur la corniche, de quel côté */
  s: number;
  side: -1 | 1;
  since: number;
  at: number;
  done: boolean;
  z: number;
}

export type TitanState =
  | "wait"
  | "fist"
  | "tide"
  | "phase"
  /** La fuite : il se dresse, on court, il barre la route, on lui saute dessus */
  | "break"
  | "chase"
  | "leap"
  | "dead";

export interface TitanEvents extends BossEvents {
  raised: boolean;
  locked: boolean;
  /** Un poing tombe : où ; sur un geyser ; il se fige, il est brisé */
  slammed: Point | null;
  steamed: Point | null;
  shattered: Point | null;
  /** Les fissures éclatent */
  cracked: boolean;
  tideWarned: boolean;
  tideUp: boolean;
  tideDown: boolean;
  rained: boolean;
  /** Une braise tombe : où */
  ember: Point | null;
  padded: boolean;
  phaseUp: boolean;
  /** Il rugit : la fuite commence, il barre le bout */
  roared: boolean;
  opened: boolean;
  /** Un morceau de corniche brisé : où */
  smashed: (Point & { z: number }) | null;
  crumbled: boolean;
  burned: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.titan.<id>) */
export const TITAN_BUBBLES = {
  fist: "Attire son poing sur un geyser, puis file !",
  blue: "Cercle bleu : dégage, le geyser va le figer !",
  brittle: "Poing cassant : fonce dedans !",
  hard: "Trop dur ! Il faut un geyser dessous",
  cracks: "Les fissures éclatent : reste entre deux branches !",
  tide: "La lave monte : grimpe sur un tertre !",
  rain: "Pluie de braises : évite les cercles, saute avec les dalles !",
  high: "Retombe sur son poing gelé : le coup compte double !",
  run: "Tout s'effondre : prends la corniche, à droite de la sortie !",
  smash: "Il brise la moitié du chemin : passe de l'autre côté !",
  last: "Son front est fendu : fonce, saute dessus !",
} as const;

const share = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class TitanLave implements BossFoe {
  hp = TITAN_HP;
  readonly maxHp = TITAN_HP;
  readonly phases = TITAN_PHASES.length;
  readonly notches = TITAN_NOTCHES;
  readonly needsHeight = true;
  state: TitanState = "wait";
  since: number;
  until: number;
  readonly fists: readonly [TitanFist, TitanFist];
  /** Quand chaque geyser souffle de nouveau */
  readonly geysers: number[] = GEYSERS.map(() => 0);
  readonly embers: Ember[] = [];
  readonly smashes: Smash[] = [];
  /** La dalle qui vient de lancer, quand (la vue l'écrase) */
  pressed = { pad: -1, at: -Infinity };
  hurtAt = -Infinity;
  /** Le front de lave sur la corniche (px après son pied) */
  front = FRONT_FIRST;
  /** Où il est (il se déplace pendant la fuite) */
  readonly at: Point = { ...TITAN_AT };

  private shownPhase = 0;
  private step = 0;
  private hand = 0;
  private clock = 0;
  private burnt = -Infinity;
  private rainFrom = 0;
  private nextSalvo = 0;
  private nextSmash = 0;
  private along = 0;
  private entered = false;
  private standing = false;
  private readonly flight = new CapRing();
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;
  /** Ce qu'il reste à dire au premier pas (la marée déjà annoncée…) */
  private tideStep = 0;
  private prey: BossPrey = { x: 0, y: 0, vx: 0, vy: 0, airborne: false };

  constructor(
    readonly arena: Point & { radius: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.since = start;
    this.until = start + FIRST_MOVE;
    this.clock = start;
    this.fists = [this.fist(-1, start), this.fist(1, start)];
  }

  private fist(side: -1 | 1, now: number): TitanFist {
    return {
      x: TITAN_AT.x + side * 92,
      y: TITAN_AT.y + 26,
      side,
      state: "rest",
      since: now,
      until: now,
      geyser: -1,
      star: 0,
    };
  }

  // ---- Ce qu'on en voit ----

  get clockNow(): number {
    return this.clock;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'il joue encore : le coup qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** La lave de l'arène : son niveau (px au-dessus du fond) */
  level(now: number): number {
    if (this.state === "tide") {
      const t = now - this.since;
      const up = smooth(share((t - TIDE_WARN) / TIDE_RISE));
      const down = smooth(
        share((t - TIDE_WARN - TIDE_RISE - TIDE_STAY) / TIDE_FALL)
      );
      // (annoncée : elle gonfle dans le lac)
      const swell = 3 * share(t / TIDE_WARN);
      return (
        CALM + swell + (TIDE_LEVEL - CALM - 3) * up - (TIDE_LEVEL - CALM) * down
      );
    }
    if (this.state === "chase" || this.state === "leap") {
      return Math.max(CALM, this.frontLevel());
    }
    if (this.state === "dead" && this.shownPhase === 3) {
      const t = share((now - this.since) / DEATH_TIME);
      return this.deadLevel + (CALM - this.deadLevel) * smooth(t);
    }
    return CALM;
  }

  /**
   * Le signal de la marée : où en est la vague de lumière qui part du lac (0 … 1) ;
   * -1, aucune
   */
  tideWave(now: number): number {
    const t = now - this.since;
    return this.state === "tide" && t >= 0 && t < TIDE_WARN
      ? ((t * TIDE_WAVES) / TIDE_WARN) % 1
      : -1;
  }

  /** Les tertres sont montrés : de l'annonce à la lave haute */
  tideRefuge(now: number): boolean {
    return this.state === "tide" && now - this.since < TIDE_WARN + TIDE_RISE;
  }

  private deadLevel = CALM;

  /** Le niveau qui touche la corniche au front : le fond d'abord, puis la pente */
  private frontLevel(): number {
    return this.front < 0
      ? CALM + (0.5 - CALM) * share(1 - this.front / FRONT_FIRST)
      : ledgeZ(this.front) + 0.5;
  }

  /** La marée est au plus haut, ou elle y va (0..1) */
  flooding(now: number): number {
    return share((this.level(now) - CALM) / (TIDE_LEVEL - CALM));
  }

  /** La corniche est ouverte : ses éboulis ont sauté, la brèche est fermée */
  get open(): boolean {
    return (
      this.state === "chase" ||
      this.state === "leap" ||
      (this.state === "dead" && this.shownPhase === 3)
    );
  }

  /** L'avancée du kart sur la corniche (px) */
  get run(): number {
    return this.along;
  }

  /** Il barre le bout de la corniche */
  get barring(): boolean {
    return this.standing;
  }

  /** Il pleut des braises */
  raining(now: number): boolean {
    return (
      this.shownPhase === 2 &&
      this.state !== "phase" &&
      this.rainFrom > 0 &&
      now >= this.rainFrom &&
      now < this.rainFrom + RAIN_ON
    );
  }

  /** Les dalles à ressort sont sorties */
  get padsOut(): boolean {
    return this.shownPhase === 2;
  }

  geyserReady(k: number, now: number): boolean {
    return now >= this.geysers[k];
  }

  /** Une branche de fissure (rad, le sens des karts) */
  crackWay(fist: TitanFist, k: number): number {
    return fist.star + (k / CRACKS) * Math.PI * 2;
  }

  /** Jusqu'où les fissures ont couru (0..1), et si elles brûlent */
  crackRun(fist: TitanFist, now: number): number {
    return fist.state === "stuck" ? share((now - fist.since) / CRACK_RUN) : 0;
  }

  cracksBurn(fist: TitanFist, now: number): boolean {
    const t = now - fist.since;
    return fist.state === "stuck" && t >= CRACK_RUN * 0.6 && t < CRACK_BURN;
  }

  // ---- Les objets ----

  private get brittle(): TitanFist | null {
    return this.fists.find((one) => one.state === "brittle") ?? null;
  }

  private world(at: Point): Point {
    return { x: this.arena.x + at.x, y: this.arena.y + at.y };
  }

  target(): BossTarget | null {
    const fist = this.brittle;
    return fist ? { ...this.world(fist), z: 16, radius: FIST } : null;
  }

  weakTargets(): BossTarget[] {
    if (this.state === "chase" && this.standing) {
      return [
        { ...this.world(this.at), z: BROW + 14, radius: 20, floor: this.floor },
      ];
    }
    const fist = this.brittle;
    return fist ? [{ ...this.world(fist), z: 34, radius: FIST }] : [];
  }

  /** Le fond du cratère sur la carte : l'orchestre du combat le donne */
  floor?: number;

  weak(): boolean {
    return (
      this.hp > 0 &&
      (this.brittle !== null || (this.state === "chase" && this.standing))
    );
  }

  reached(x: number, y: number, radius: number): boolean {
    const fist = this.brittle;
    return !!fist && apart(this.world(fist), { x, y }) < FIST + radius;
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    const fist = this.brittle;
    return (
      !!fist &&
      Math.hypot(this.arena.x + fist.x - x, this.arena.y + fist.y - y, z - 16) <
        FIST + radius
    );
  }

  struckBy(_kind: "missile" | "rock", now: number): boolean {
    const fist = this.brittle;
    if (!fist || this.hp <= 0) {
      return false;
    }
    this.byObject = true;
    this.shatter(fist, 1, now);
    return true;
  }

  private byObject = false;

  powers() {
    return TITAN_POWERS;
  }

  /** Les éboulis : devant la corniche jusqu'à la fuite, dans la brèche ensuite */
  solid(x: number, y: number, from?: Point): boolean {
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    const wall = (px: number, py: number) => {
      const r = Math.hypot(px, py);
      if (r < FOOT - 4 || py < 0) {
        return false;
      }
      const phi = angleOf(px, py);
      return this.open ? phi > 344 || phi < 4 : phi > 340 || phi < 48;
    };
    if (wall(dx, dy)) {
      return !(from && wall(from.x - this.arena.x, from.y - this.arena.y));
    }
    // (un poing planté : un rocher ; cassant, on le brise ; dessous, on en sort)
    for (const fist of this.fists) {
      if (fist.state !== "stuck" && fist.state !== "slam") {
        continue;
      }
      const d = Math.hypot(dx - fist.x, dy - fist.y);
      const before = from
        ? Math.hypot(
            from.x - this.arena.x - fist.x,
            from.y - this.arena.y - fist.y
          )
        : Infinity;
      if (fist.state === "stuck" && d < FIST && d < before) {
        return true;
      }
    }
    return false;
  }

  anchor(): (Point & { z: number; floor?: number }) | null {
    if (this.hp <= 0) {
      return null;
    }
    return { ...this.world(this.at), z: 150, floor: this.floor };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  /** Ciblé : lui ; pas quand il poursuit le kart, qui doit voir sa route */
  gaze(): Point | null {
    return this.state === "chase" || this.state === "leap"
      ? null
      : this.world(this.at);
  }

  radarMarks(): BossRadarMarks {
    const fist = this.fists.find(
      (one) =>
        one.state === "raised" ||
        one.state === "locked" ||
        one.state === "brittle"
    );
    const smash = this.smashes.find((one) => !one.done);
    const mark = fist ?? smash;
    return {
      body: this.world(this.at),
      warning: mark ? this.world(mark) : null,
    };
  }

  private tell(id: keyof typeof TITAN_BUBBLES, now: number) {
    if (this.told.has(id)) {
      return;
    }
    this.told.add(id);
    this.help = { text: TITAN_BUBBLES[id], until: now + BUBBLE_SHOWN };
  }

  // ---- Un pas ----

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.clock += waited;
    this.burnt += waited;
    this.hurtAt += waited;
    this.rainFrom += this.rainFrom > 0 ? waited : 0;
    this.nextSalvo += waited;
    this.nextSmash += waited;
    this.pressed.at += waited;
    this.flight.shift(waited);
    for (const fist of this.fists) {
      fist.since += waited;
      fist.until += waited;
    }
    for (let k = 0; k < this.geysers.length; k++) {
      this.geysers[k] += waited;
    }
    for (const ember of this.embers) {
      ember.at += waited;
      ember.until += waited;
    }
    for (const smash of this.smashes) {
      smash.since += waited;
      smash.at += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
  }

  /** hubDebug : la phase recommencée proprement (sa vie posée par l'appelant) */
  restart(now = this.clock) {
    this.embers.length = 0;
    this.smashes.length = 0;
    this.flight.clear();
    for (const fist of this.fists) {
      this.rest(fist, now);
    }
    this.shownPhase = Math.min(this.phase, this.phases - 1);
    this.told.clear();
    this.begin(now);
  }

  /** Le début d'une phase */
  private begin(now: number) {
    this.step = 0;
    this.rainFrom = 0;
    this.standing = false;
    this.entered = false;
    this.front = FRONT_FIRST;
    this.along = 0;
    if (this.shownPhase === 3) {
      this.embers.length = 0;
      for (const fist of this.fists) {
        this.rest(fist, now);
      }
      this.enter("break", now, BREAK_TIME);
      return;
    }
    if (this.shownPhase === 2) {
      this.rainFrom = now + 1200;
      this.nextSalvo = this.rainFrom;
    }
    // (la marée d'abord : c'est la nouveauté de la phase)
    this.step = this.shownPhase === 1 ? 3 : 0;
    this.enter("wait", now, 700);
  }

  private enter(state: TitanState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  tick(now: number, mapPrey: BossPrey): TitanEvents {
    const prey: BossPrey = {
      ...mapPrey,
      x: mapPrey.x - this.arena.x,
      y: mapPrey.y - this.arena.y,
    };
    this.prey = prey;
    this.clock = now;
    const events: TitanEvents = {
      heavy: false,
      rock: false,
      died: false,
      raised: false,
      locked: false,
      slammed: null,
      steamed: null,
      shattered: null,
      cracked: false,
      tideWarned: false,
      tideUp: false,
      tideDown: false,
      rained: false,
      ember: null,
      padded: false,
      phaseUp: false,
      roared: false,
      opened: false,
      smashed: null,
      crumbled: false,
      burned: false,
    };
    if (this.byObject) {
      // (brisé par un objet, entre deux pas)
      this.byObject = false;
      const fist = this.fists.find((one) => one.state === "broken");
      events.shattered = fist ? { x: fist.x, y: fist.y } : null;
    }
    this.fly(prey, events);
    if (this.state === "dead") {
      return events;
    }
    for (const fist of this.fists) {
      this.fistStep(fist, now, prey, events);
    }
    this.fall(now, prey, events);
    if (this.hp <= 0) {
      return events;
    }
    switch (this.state) {
      case "wait": {
        if (now >= this.until) {
          this.next(now, prey, events);
        }
        break;
      }
      case "fist": {
        if (
          this.fists.every(
            (one) =>
              one.state === "rest" ||
              one.state === "lift" ||
              one.state === "broken"
          )
        ) {
          this.enter("wait", now, TITAN_PHASES[this.shownPhase].wait);
        }
        break;
      }
      case "tide": {
        this.tide(now, events);
        break;
      }
      case "phase": {
        if (now >= this.until) {
          this.shownPhase = this.phase;
          this.begin(now);
          events.phaseUp = true;
          events.roared = this.shownPhase === 3;
        }
        break;
      }
      case "break": {
        this.breaking(now, events);
        break;
      }
      case "chase":
      case "leap": {
        this.chase(now, prey, events);
        break;
      }
    }
    if (this.shownPhase === 2 && this.state !== "phase") {
      this.rain(now, prey, events);
      this.pads(now, prey, events);
    }
    this.lava(now, prey, events);
    // (le coup qui finit la phase : elle change une fois le poing retiré)
    if (
      this.state !== "phase" &&
      this.shownPhase < 3 &&
      this.phase > this.shownPhase
    ) {
      this.enter("phase", now, PHASE_PAUSE);
      for (const fist of this.fists) {
        if (fist.state !== "broken") {
          this.lift(fist, now);
        }
      }
    }
    return events;
  }

  /** Le coup suivant : un poing si le kart est à portée, sinon une bombe de lave */
  private next(now: number, prey: BossPrey, events: TitanEvents) {
    const phase = TITAN_PHASES[this.shownPhase];
    const move = phase.cycle[this.step % phase.cycle.length];
    if (move === "tide") {
      this.step++;
      this.tideStep = 0;
      this.enter("tide", now, TIDE_WARN + TIDE_RISE + TIDE_STAY + TIDE_FALL);
      events.tideWarned = true;
      this.tell("tide", now);
      return;
    }
    if (apart(prey, TITAN_AT) > REACH + 20) {
      // (hors de portée : il ne laisse pas tranquille pour autant)
      this.drop(
        { x: prey.x + prey.vx * 30, y: prey.y + prey.vy * 30 },
        now,
        true
      );
      events.rained = true;
      this.enter("wait", now, 1500);
      return;
    }
    this.step++;
    // (la main de son côté ; droit devant, l'une puis l'autre)
    this.hand = Math.abs(prey.x) < 30 ? 1 - this.hand : prey.x < 0 ? 0 : 1;
    const other = this.fists[1 - this.hand];
    const own = this.fists[this.hand];
    const fist = own.state === "rest" ? own : other;
    if (fist.state !== "rest") {
      this.enter("wait", now, 250);
      return;
    }
    this.enter("fist", now, 0);
    fist.state = "raised";
    fist.since = now;
    fist.until = now + phase.follow;
    fist.geyser = -1;
    const at = this.within(prey);
    fist.x = at.x;
    fist.y = at.y;
    fist.star = this.random() * Math.PI * 2;
    events.raised = true;
    this.tell("fist", now);
  }

  /** Ramené là où un poing peut tomber : à sa portée, pas dans le lac ni la paroi */
  private within(spot: Point): Point {
    let { x, y } = spot;
    const from = Math.hypot(x, y);
    const most = FOOT - 34;
    if (from > most) {
      x *= most / from;
      y *= most / from;
    }
    const dx = x - TITAN_AT.x;
    const dy = y - TITAN_AT.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(REACH, Math.max(128, d)) / d;
    return { x: TITAN_AT.x + dx * k, y: TITAN_AT.y + dy * k };
  }

  private rest(fist: TitanFist, now: number) {
    fist.state = "rest";
    fist.since = now;
    fist.until = now;
    fist.geyser = -1;
  }

  private lift(fist: TitanFist, now: number) {
    if (fist.state === "rest" || fist.state === "lift") {
      return;
    }
    fist.state = "lift";
    fist.since = now;
    fist.until = now + LIFT_TIME;
  }

  private fistStep(
    fist: TitanFist,
    now: number,
    prey: BossPrey,
    events: TitanEvents
  ) {
    switch (fist.state) {
      case "raised": {
        const to = this.within(prey);
        const dx = to.x - fist.x;
        const dy = to.y - fist.y;
        const d = Math.hypot(dx, dy);
        const k = d > FOLLOW ? FOLLOW / d : 1;
        fist.x += dx * k;
        fist.y += dy * k;
        if (now >= fist.until) {
          this.lock(fist, now, events);
        }
        break;
      }
      case "locked": {
        if (now >= fist.until) {
          fist.state = "slam";
          fist.since = now;
          fist.until = now + SLAM_TIME;
        }
        break;
      }
      case "slam": {
        if (now >= fist.until) {
          this.slam(fist, now, prey, events);
        }
        break;
      }
      case "stuck": {
        this.cracks(fist, now, prey, events);
        this.shove(fist, prey, events);
        if (now >= fist.until) {
          this.lift(fist, now);
        }
        break;
      }
      case "brittle": {
        if (apart(fist, prey) < BRITTLE_REACH && (prey.z ?? 0) < 52) {
          const high = this.shownPhase === 2 && (prey.z ?? 0) > HIGH_BLOW;
          this.rammed(fist, prey, high ? 2 : 1, now, events);
        } else if (now >= fist.until) {
          this.lift(fist, now);
        }
        break;
      }
      case "broken":
      case "lift": {
        if (now >= fist.until) {
          this.rest(fist, now);
        }
        break;
      }
    }
  }

  /** Le cercle se fige ; un geyser prêt tout près attire le poing */
  private lock(fist: TitanFist, now: number, events: TitanEvents) {
    fist.state = "locked";
    fist.since = now;
    fist.until = now + TITAN_PHASES[this.shownPhase].lock;
    let least = GEYSER_PULL;
    for (const [k, spot] of GEYSERS.entries()) {
      const d = apart(fist, spot);
      if (d < least && this.geyserReady(k, now)) {
        least = d;
        fist.geyser = k;
      }
    }
    if (fist.geyser >= 0) {
      fist.x = GEYSERS[fist.geyser].x;
      fist.y = GEYSERS[fist.geyser].y;
      this.tell("blue", now);
    } else {
      this.tell("cracks", now);
    }
    events.locked = true;
  }

  private slam(
    fist: TitanFist,
    now: number,
    prey: BossPrey,
    events: TitanEvents
  ) {
    const d = apart(fist, prey);
    events.slammed = { x: fist.x, y: fist.y };
    if (d < SLAM_RADIUS && (prey.z ?? 0) < 40) {
      if (d < SLAM_RADIUS * SQUARELY) {
        events.heavy = true;
      } else {
        events.rock = true;
      }
      events.knock = this.away(fist, prey, 46);
    }
    fist.since = now;
    if (fist.geyser >= 0) {
      fist.state = "brittle";
      fist.until = now + BRITTLE_TIME;
      this.geysers[fist.geyser] = now + BRITTLE_TIME + GEYSER_REST;
      events.steamed = { x: fist.x, y: fist.y };
      this.tell("brittle", now);
      if (this.shownPhase === 2) {
        this.tell("high", now);
      }
    } else {
      fist.state = "stuck";
      fist.until = now + STUCK_TIME;
      events.cracked = true;
    }
  }

  private away(from: Point, to: Point, far: number): Point {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = Math.hypot(dx, dy);
    return d < 0.5
      ? { x: 0, y: far }
      : { x: (dx / d) * far, y: (dy / d) * far };
  }

  /** Les cinq branches : elles courent depuis le poing, puis brûlent */
  private cracks(
    fist: TitanFist,
    now: number,
    prey: BossPrey,
    events: TitanEvents
  ) {
    if (!this.cracksBurn(fist, now) || prey.airborne || prey.hopping) {
      return;
    }
    if (this.onCrack(fist, prey, this.crackRun(fist, now), 1)) {
      events.rock = true;
    }
  }

  /** (x, y) sur une branche, à `past` px près */
  onCrack(fist: TitanFist, at: Point, run: number, past: number): boolean {
    const dx = at.x - fist.x;
    const dy = at.y - fist.y;
    const d = Math.hypot(dx, dy);
    if (d < FIST || d > CRACK_LONG * run) {
      return false;
    }
    const way = Math.atan2(dx, dy);
    for (let k = 0; k < CRACKS; k++) {
      const off = wrap(way - this.crackWay(fist, k));
      if (
        Math.abs(off) < 1 &&
        Math.abs(Math.sin(off)) * d < CRACK_HALF + past
      ) {
        return true;
      }
    }
    return false;
  }

  /** Le kart contre un poing planté : poussé dehors, et prévenu */
  private shove(fist: TitanFist, prey: BossPrey, events: TitanEvents) {
    const d = apart(fist, prey);
    if (d < FIST + 5 && !prey.airborne) {
      this.tell("hard", this.clock);
      const out = this.away(fist, prey, Math.min(2, FIST + 5 - d));
      events.push = out;
    }
  }

  /** Brisé par le kart : il rebondit */
  private rammed(
    fist: TitanFist,
    prey: BossPrey,
    blow: number,
    now: number,
    events: TitanEvents
  ) {
    this.shatter(fist, blow, now);
    events.scored = true;
    events.shattered = { x: fist.x, y: fist.y };
    // (lancé par-dessus : il se pose plus loin, au large des flaques)
    const way = Math.atan2(prey.vx, prey.vy);
    const to = this.dry({
      x: fist.x + Math.sin(way) * 66,
      y: fist.y + Math.cos(way) * 66,
    });
    this.throwTo(prey, to, 15, events);
  }

  private shatter(fist: TitanFist, blow: number, now: number) {
    // (un cran jamais franchi d'un coup)
    const least = Math.round((this.notches[this.shownPhase] ?? 0) * this.maxHp);
    this.hp = Math.max(least, this.hp - blow);
    this.hurtAt = now;
    fist.state = "broken";
    fist.since = now;
    fist.until = now + REGROW_TIME;
  }

  /** Un point du fond, sorti du lac et de la paroi */
  private dry(spot: Point): Point {
    let { x, y } = spot;
    const r = Math.hypot(x, y);
    if (r > FOOT - 26) {
      x *= (FOOT - 26) / r;
      y *= (FOOT - 26) / r;
    }
    const d = apart({ x, y }, TITAN_AT);
    if (d < 134) {
      y = TITAN_AT.y + Math.max(1, y - TITAN_AT.y) * (134 / Math.max(1, d));
    }
    return { x, y };
  }

  /** Le kart lancé vers `to`, à `apex` px au moins (son vol mené) */
  private throwTo(
    prey: BossPrey,
    to: Point,
    apex: number,
    events: TitanEvents
  ) {
    const rise = craterZ(to.x, to.y) - this.height(prey);
    const far = apart(prey, to);
    // (assez longtemps en l'air pour y aller à moins de 4 px par pas)
    const long = Math.max(far / 3.6, 24);
    const vz = Math.max(
      launchTo(Math.max(apex, rise + 10)),
      (GRAVITY * long) / 2 + rise / long
    );
    this.flight.start(to, vz, rise, false);
    events.launch = vz;
    events.push = null;
  }

  /** La hauteur du kart au-dessus du fond */
  private height(prey: BossPrey): number {
    return craterZ(prey.x, prey.y) + Math.max(0, prey.z ?? 0);
  }

  private fly(prey: BossPrey, events: TitanEvents) {
    const step = this.flight.fly(prey);
    if (step?.push) {
      events.push = step.push;
    }
    // (sur la corniche : reposé dans le sens de la montée)
    if (step && this.open && prey.heading !== undefined && !this.leaping) {
      const off = wrap(
        (ledgeWay(Math.max(0, this.along) + 60) * Math.PI) / 180 - prey.heading
      );
      events.turn = Math.max(-0.07, Math.min(0.07, off));
    }
  }

  // ---- La marée ----

  private tide(now: number, events: TitanEvents) {
    const t = now - this.since;
    if (this.tideStep === 0 && t >= TIDE_WARN) {
      this.tideStep = 1;
      events.tideUp = true;
    } else if (this.tideStep === 1 && t >= TIDE_WARN + TIDE_RISE + TIDE_STAY) {
      this.tideStep = 2;
      events.tideDown = true;
    } else if (now >= this.until) {
      this.enter("wait", now, TITAN_PHASES[this.shownPhase].wait);
    }
  }

  /** La lave touche le kart : un cœur, il jaillit vers le sec le plus proche */
  private lava(now: number, prey: BossPrey, events: TitanEvents) {
    if (this.state === "phase" || now - this.burnt < BURN_PAUSE) {
      return;
    }
    if (inLake(prey.x, prey.y) && !prey.airborne) {
      // (tombé dans son lac : la course repêche le kart, un cœur tout de même)
      this.burnt = now;
      events.burn = events.burned = true;
      return;
    }
    const level = this.level(now);
    if (level < 0 || prey.airborne || this.height(prey) >= level - 0.5) {
      return;
    }
    this.burnt = now;
    events.burn = events.burned = true;
    if (this.open) {
      const s = Math.max(60, Math.max(this.front, this.along) + 175);
      const to = ledgeSpot(Math.min(s, LEAP_AT - 60));
      this.along = Math.min(s, LEAP_AT - 60);
      // (un répit : le front attend)
      this.front = Math.min(this.front, s - FRONT_FAR);
      this.throwTo(prey, to, 34, events);
      return;
    }
    let to = MOUNDS[0];
    for (const mound of MOUNDS) {
      if (apart(mound, prey) < apart(to, prey)) {
        to = mound;
      }
    }
    this.throwTo(prey, to, 30, events);
  }

  // ---- Les braises ----

  private rain(now: number, prey: BossPrey, events: TitanEvents) {
    if (now >= this.rainFrom + RAIN_ON + RAIN_OFF) {
      this.rainFrom = now;
      this.nextSalvo = now;
    }
    if (!this.raining(now) || now < this.nextSalvo) {
      return;
    }
    this.nextSalvo = now + RAIN_EVERY;
    events.rained = true;
    this.tell("rain", now);
    // (une là où sera le kart, les autres autour, un passage entre deux)
    this.drop(
      { x: prey.x + prey.vx * 55, y: prey.y + prey.vy * 55 },
      now,
      false
    );
    for (let k = 1, tries = 0; k < RAIN_COUNT && tries < 24; tries++) {
      const a = this.random() * Math.PI * 2;
      const away = 50 + this.random() * 130;
      const spot = {
        x: prey.x + Math.sin(a) * away,
        y: prey.y + Math.cos(a) * away,
      };
      k += this.drop(spot, now + this.random() * 420, false) ? 1 : 0;
    }
  }

  /** Une braise annoncée là, si elle laisse passer ; `alone` : la bombe du lointain */
  private drop(spot: Point, now: number, alone: boolean): boolean {
    const r = Math.hypot(spot.x, spot.y);
    const most = FOOT - 24;
    const at =
      r > most
        ? { x: (spot.x * most) / r, y: (spot.y * most) / r }
        : { x: spot.x, y: spot.y };
    if (
      inLake(at.x, at.y) ||
      this.embers.some(
        (one) => apart(one, at) < EMBER_RADIUS * 2 + (alone ? 0 : EMBER_GAP)
      ) ||
      (!alone &&
        PADS.some((pad) => apart(pad, at) < PAD_RADIUS + EMBER_RADIUS + 6))
    ) {
      return false;
    }
    this.embers.push({
      ...at,
      at: now + EMBER_WARN,
      until: now + EMBER_WARN + EMBER_POOL,
      seen: false,
    });
    return true;
  }

  private fall(now: number, prey: BossPrey, events: TitanEvents) {
    for (let k = this.embers.length - 1; k >= 0; k--) {
      const one = this.embers[k];
      const d = apart(one, prey);
      if (!one.seen && now >= one.at) {
        one.seen = true;
        events.ember = { x: one.x, y: one.y };
        if (d < EMBER_RADIUS && (prey.z ?? 0) < 24) {
          events.rock = true;
          // (le temps de sortir de sa flaque)
          this.burnt = now;
        }
      } else if (now >= one.until) {
        this.embers.splice(k, 1);
      } else if (
        one.seen &&
        d < POOL_RADIUS &&
        !prey.airborne &&
        !prey.hopping &&
        now - this.burnt >= BURN_PAUSE
      ) {
        this.burnt = now;
        events.burn = events.burned = true;
      }
    }
  }

  /** Une dalle à ressort : au-dessus des flaques, ou sur un poing cassant */
  private pads(now: number, prey: BossPrey, events: TitanEvents) {
    if (prey.airborne || this.flight.flight) {
      return;
    }
    const k = PADS.findIndex((pad) => apart(pad, prey) < PAD_RADIUS);
    if (k < 0) {
      return;
    }
    this.pressed = { pad: k, at: now };
    events.padded = true;
    const way =
      prey.heading ??
      (Math.hypot(prey.vx, prey.vy) > 0.05 ? Math.atan2(prey.vx, prey.vy) : 0);
    const fist = this.brittle;
    if (fist) {
      const off = wrap(Math.atan2(fist.x - prey.x, fist.y - prey.y) - way);
      const far = apart(fist, prey);
      if (Math.abs(off) < 0.9 && far < 230 && far > 34) {
        const long = Math.max(56, far / 3.4);
        const vz = (GRAVITY * long) / 2 + 26 / long;
        this.flight.start(fist, vz, 26, false);
        events.launch = vz;
        return;
      }
    }
    const to = this.dry({
      x: prey.x + Math.sin(way) * 132,
      y: prey.y + Math.cos(way) * 132,
    });
    this.throwTo(prey, to, 34, events);
  }

  // ---- La fuite ----

  private breaking(now: number, events: TitanEvents) {
    this.tell("run", now);
    if (now >= this.until) {
      this.enter("chase", now, GRACE_TIME);
      this.nextSmash = now + 2600;
      events.opened = true;
    }
  }

  /** La saute finale est en cours */
  private get leaping(): boolean {
    return this.state === "leap";
  }

  private chase(now: number, prey: BossPrey, events: TitanEvents) {
    const s = onLedge(prey.x, prey.y, 10);
    if (
      s !== null &&
      !this.leaping &&
      !(s > LEDGE_LONG * 0.8 && this.along < 300)
    ) {
      this.along = Math.max(this.along, s);
      this.entered ||= s > 20;
    }
    this.advance(now);
    this.wade(now, events);
    if (this.leaping) {
      this.land(now, prey, events);
      return;
    }
    this.smash(now, prey, events);
    if (this.standing && s !== null && s >= LEAP_AT && !prey.airborne) {
      // (le bout du chemin : on s'élance sur son front)
      const rise = BROW - this.height(prey);
      const vz = launchTo(Math.max(12, rise + LEAP_OVER));
      this.flight.start(this.at, vz, rise, false);
      events.launch = vz;
      events.push = null;
      this.enter("leap", now, 2600);
    }
  }

  /** Le front de lave : jamais loin derrière, jamais injuste */
  private advance(now: number) {
    if (!this.entered && now < this.until) {
      // (le temps d'atteindre la corniche : la lave monte sur le fond, sans y être)
      this.front = FRONT_FIRST * (1 - 0.6 * this.progress(now));
      return;
    }
    if (this.leaping) {
      return;
    }
    const gap = this.along - this.front;
    const pace =
      gap > FRONT_FAR
        ? Math.min(4, FRONT_PACE + (gap - FRONT_FAR) * 0.05)
        : gap < FRONT_NEAR
          ? FRONT_SLOW
          : FRONT_PACE;
    this.front = Math.min(this.front + pace, LEDGE_LONG - 60);
  }

  /** Il patauge devant le kart, du côté de la corniche ; au bout, il barre la brèche */
  private wade(now: number, events: TitanEvents) {
    let to: Point;
    if (this.along > LEDGE_LONG - LAST_STAND - 260 || this.standing) {
      to = LAST_AT;
      if (!this.standing && this.along > LEDGE_LONG - LAST_STAND) {
        this.standing = true;
        events.roared = true;
        this.tell("last", now);
      }
    } else {
      to = spotAt(
        ledgeAngle(this.along + 300),
        this.along > 0 || this.entered ? 205 : 235
      );
    }
    const dx = to.x - this.at.x;
    const dy = to.y - this.at.y;
    const d = Math.hypot(dx, dy);
    const pace = Math.min(d, this.standing ? 7 : 2.4 + d * 0.006);
    if (d > 0.01) {
      this.at.x += (dx / d) * pace;
      this.at.y += (dy / d) * pace;
    }
  }

  /** Un poing sur la corniche, devant : la moitié du chemin, l'autre reste */
  private smash(now: number, prey: BossPrey, events: TitanEvents) {
    for (const one of this.smashes) {
      if (one.done || now < one.at) {
        continue;
      }
      one.done = true;
      events.smashed = { x: one.x, y: one.y, z: one.z };
      if (
        apart(one, prey) < SMASH_RADIUS &&
        Math.abs(this.height(prey) - one.z) < 26
      ) {
        events.rock = true;
      }
    }
    if (
      !this.entered ||
      this.standing ||
      now < this.nextSmash ||
      this.along > LEDGE_LONG - LAST_STAND - 220
    ) {
      return;
    }
    this.nextSmash = now + SMASH_EVERY;
    const pace = Math.min(3, Math.max(1, Math.hypot(prey.vx, prey.vy)));
    const s = this.along + (pace * SMASH_WARN) / TICK;
    // (du côté où roule le kart : il doit changer de bord)
    const side = Math.hypot(prey.x, prey.y) < LEDGE_MIDDLE ? -1 : 1;
    this.smashes.push({
      ...ledgeSpot(s, side * SMASH_SIDE),
      s,
      side,
      since: now,
      at: now + SMASH_WARN,
      done: false,
    });
    events.raised = true;
    this.tell("smash", now);
  }

  /** Le saut sur son front : le dernier coup */
  private land(now: number, prey: BossPrey, events: TitanEvents) {
    const high = this.height(prey);
    if (apart(prey, this.at) < 26 && high > BROW - 26) {
      this.deadLevel = this.level(now);
      this.hp = 0;
      this.hurtAt = now;
      events.scored = true;
      events.died = true;
      events.shattered = { x: this.at.x, y: this.at.y };
      this.flight.clear();
      events.launch = launchTo(30);
      this.enter("dead", now, DEATH_TIME);
      return;
    }
    if (now >= this.until || (now - this.since > 400 && !prey.airborne)) {
      // (manqué : reposé sur la corniche, il recommence)
      const to = ledgeSpot(LEAP_AT - 150);
      this.throwTo(prey, to, 34, events);
      this.enter("chase", now, 0);
    }
  }
}
