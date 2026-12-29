import { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import { keepInside } from "./sand-serpent";

/**
 * La Moissonneuse (le boss de la campagne), pure : aucun dessin (moissonneuse-view.ts
 * dessine ce qu'elle dit), testée dans moissonneuse.spec.ts.
 *
 * Une moissonneuse-batteuse vivante, grande comme une grange, qui charge comme un
 * taureau. Rien ne l'entame, sauf les ROCS de son clos : on l'attire, elle fonce dedans.
 * Phase 1, « les lames » : deux chocs, et sa barre est nue. Phase 2, « le
 * moteur » : le choc ouvre son capot, elle cale, on fonce dans son moteur, à l'arrière
 * (deux coups au plus). Phase 3, « emballée » : charges d'affilée ; un roc déjà fendu ne
 * l'arrête plus, il en faut un entier. Phase 4, « en feu » : ses bottes brûlent et
 * laissent des flammes. Entre les charges, des bottes de paille : lancées par sa vis
 * (des cercles), ou roulées dans son dos quand elle se retourne (des couloirs).
 *
 * Tout est réglé pour un kart en 200cc (environ 2,3 px par pas). Distances en px de la
 * carte, temps en ms, hauteurs en px au-dessus du sol, caps en rad (sin, cos).
 */

export const MOISSONNEUSE_ID = "moissonneuse";
export const MOISSONNEUSE_HP = 13;
/** Ses lames : deux chocs ; puis son moteur : 4, 4 et 3 coups */
export const BLADES = 2;
export const MOISSONNEUSE_NOTCHES: readonly number[] = [
  11 / 13,
  7 / 13,
  3 / 13,
];

/** Son corps vu du dessus, dans son repère (devant : +) : sa caisse, puis sa barre */
export const TAIL = -44;
export const NOSE = 60;
export const BODY_HALF = 23;
export const HEADER_FROM = 34;
export const HEADER_HALF = 34;
export const MOISSONNEUSE_TALL = 84;
/** Son moteur, à l'arrière : où, à quelle hauteur, d'aussi près on le touche */
export const ENGINE_BACK = 50;
export const ENGINE_HEIGHT = 30;
export const ENGINE_REACH = 26;

/** Ses rocs : leur nombre, leur cercle, leur rayon ; un neuf sort de terre après (ms) */
export const ROCKS = 6;
export const ROCK_RING = 178;
export const ROCK_RADIUS = 19;
export const ROCK_AGAIN = 11_000;
/** Il y a toujours tant de rocs qui l'arrêtent (ou ils arrivent) */
export const ROCKS_LEFT = 4;
const ROCK_SOON = 1800;

/** Les bottes lancées : leur vol, leur sommet, le cercle touché */
export const LOB_FLIGHT = 1300;
export const LOB_TOP = 78;
export const LOB_RADIUS = 22;
const LOAD_TIME = 800;
const SPIT_REST = 650;

/** Les bottes roulées : leur annonce, leur vitesse (px par ms), leur demi-largeur */
export const ROLL_WARN = 1150;
export const ROLL_SPEED = 0.31;
export const ROLL_HALF = 15;
const ROLL_LOCK = 440;
const ROLL_FAN = 0.46;

/** Les flammes que laisse une botte en feu : leur rayon, leur durée, combien au plus */
export const FIRE_RADIUS = 23;
export const FIRE_TIME = 6500;
export const FIRES_MOST = 8;
const FIRE_TAKES = 350;
const FIRE_AGAIN = 1500;

/** Sa charge : sa vitesse (px par ms), sa demi-largeur, le cap figé avant de partir */
export const CHARGE_SPEED = 0.37;
export const CHARGE_HALF = HEADER_HALF;
export const CHARGE_LOCK = 600;
/** Un roc à moins de tant du milieu du couloir l'arrête ; plus loin, elle l'écorne */
export const CRASH_SIDE = 33;
const GRAZE_SIDE = CHARGE_HALF + ROCK_RADIUS - 4;
const EDGE_STOP = 70;
const BRAKE_TIME = 950;
/** Trop près d'un roc ou du bord pour s'élancer : elle recule d'abord vers le milieu */
const CRAMPED = 96;
const BACK_TIME = 1100;
const BACK_SPEED = 0.11;

/** Phase 1 : le nez dans le roc, ses lames volent ; elle repart après */
export const JAMMED_TIME = 2700;
/** Calée : son capot s'ouvre en tant ; touché, son moteur se referme un instant */
export const HOOD_TIME = 500;
export const ENGINE_SHUT = 1250;
export const HITS_A_STALL = 2;
/** Un peu de répit quand le kart revient dessus juste à la fin (ms) */
const LAST_CHANCE = 600;
/** Elle redémarre, en marche arrière */
export const RESTART_TIME = 1700;
const RESTART_BACK = 62;

export const DEATH_TIME = 3400;
const PHASE_PAUSE = 1900;
const FIRST_MOVE = 1700;
const BUBBLE_SHOWN = 3600;
const DRIVE_SPEED = 0.055;
const DRIVE_TIME = 1500;
const TICK = 1000 / 60;
const TURN_MOST = 0.03;

export type MoissonneuseMove = "drive" | "lob" | "roll" | "charge";

export interface MoissonneusePhase {
  /** L'annonce d'une charge ; charges d'affilée ; la pause entre deux coups */
  aim: number;
  /** Elle vise où sera le kart à cette part de sa course (0 : où il est) */
  lead: number;
  chain: number;
  wait: number;
  /** Les bottes lancées d'un coup, celles roulées */
  lobs: number;
  rolls: number;
  /** Elle reste calée */
  stalled: number;
  cycle: readonly MoissonneuseMove[];
}

export const MOISSONNEUSE_PHASES: readonly MoissonneusePhase[] = [
  {
    aim: 1550,
    lead: 0.3,
    chain: 1,
    wait: 950,
    lobs: 3,
    rolls: 2,
    stalled: 0,
    cycle: ["charge", "lob", "charge", "drive", "roll", "charge"],
  },
  {
    aim: 1480,
    lead: 0.4,
    chain: 1,
    wait: 900,
    lobs: 3,
    rolls: 3,
    stalled: 7800,
    cycle: ["roll", "charge", "lob", "charge", "drive", "charge"],
  },
  {
    aim: 1500,
    lead: 0.45,
    chain: 3,
    wait: 900,
    lobs: 4,
    rolls: 3,
    stalled: 7400,
    cycle: ["charge", "lob", "roll"],
  },
  {
    aim: 1480,
    lead: 0.45,
    chain: 2,
    wait: 850,
    lobs: 4,
    rolls: 3,
    stalled: 7000,
    cycle: ["lob", "charge", "roll", "charge"],
  },
];

/** Ses caisses : elles aident ; un missile touche son moteur à nu, comme le kart */
export const MOISSONNEUSE_POWERS: readonly {
  power: PowerId;
  weight: number;
}[] = [
  { power: "shield", weight: 40 },
  { power: "carrot", weight: 35 },
  { power: "missile", weight: 25 },
];

export type MoissonneuseState =
  | "wait"
  | "drive"
  | "back"
  | "load"
  | "spit"
  | "roll"
  | "aim"
  | "charge"
  | "brake"
  | "jammed"
  | "stalled"
  | "restart"
  | "phase"
  | "dead";

/** Une botte en l'air : d'où, vers où, quand */
export interface LobbedBale {
  from: Point;
  to: Point;
  at: number;
  lands: number;
  burning: boolean;
}

/** Une botte roulée : son couloir annoncé, puis elle, à `gone` px de son départ */
export interface RolledBale extends Point {
  way: number;
  long: number;
  from: number;
  at: number;
  gone: number;
  burning: boolean;
  /** Déjà passée sur le kart */
  spent: boolean;
}

/** Des flammes au sol : elles prennent de `from` à `at`, brûlent jusqu'à `until` */
export interface FieldFire extends Point {
  r: number;
  from: number;
  at: number;
  until: number;
}

export interface FieldRock extends Point {
  /** Entier, il l'arrête toujours ; fendu, en phases 1 et 2 seulement */
  cracked: boolean;
  /** En miettes : un neuf sort de terre à cette heure (0 : debout) */
  back: number;
  /** Sorti à cette heure (le dessin le fait monter) */
  up: number;
}

export interface MoissonneuseEvents extends BossEvents {
  /** Elle charge ses bottes, les lance ; l'une tombe, là */
  loaded: boolean;
  lobbed: boolean;
  landed: Point | null;
  /** Elle se retourne ; ses bottes roulent ; l'une éclate, là */
  turned: boolean;
  rolled: boolean;
  burst: Point | null;
  /** Des flammes prennent, là */
  lit: Point | null;
  /** Elle vise, part, freine au bord ; un roc écorné, là ; elle s'écrase contre lui */
  aimed: boolean;
  charged: boolean;
  braked: boolean;
  grazed: Point | null;
  crashed: Point | null;
  /** Des lames cassent (le premier choc : 0, le second : 1), -1 : non ; elle cale, son capot s'ouvre */
  blade: number;
  stalled: boolean;
  /** Son moteur touché, là ; elle redémarre */
  hurt: Point | null;
  restarted: boolean;
  regrown: Point | null;
  phaseUp: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.moisson.<id>) */
export const MOISSONNEUSE_BUBBLES = {
  charge: "Elle va charger : mets un roc entre elle et toi !",
  missed: "Raté ! Attends derrière un roc, elle foncera dedans",
  blades: "Ses lames cassent : encore un roc !",
  lob: "Des bottes de paille ! Sors des cercles",
  roll: "Elle te tourne le dos : ses bottes vont rouler, quitte les couloirs !",
  engine: "Elle a calé : fonce dans son moteur, à l'arrière !",
  cracked: "Un roc fendu ne l'arrête plus : prends-en un entier !",
  fire: "Ses bottes brûlent : contourne les flammes",
} as const;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const share = (t: number) => Math.min(1, Math.max(0, t));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Sa course en charge : d'où, quel cap, jusqu'où, contre quel roc */
export interface HarvestRun extends Point {
  way: number;
  long: number;
  rock: FieldRock | null;
}

/** Elle s'arrête contre ce roc (`strong` : phases 3 et 4, un roc fendu ne suffit plus) */
export const stopsHer = (rock: FieldRock, strong: boolean): boolean =>
  rock.back === 0 && !(strong && rock.cracked);

/** La charge partie d'ici dans ce sens : jusqu'au premier roc qui l'arrête, ou au bord */
export function harvestRun(
  from: Point,
  way: number,
  rocks: readonly FieldRock[],
  arena: Point & { radius: number },
  strong: boolean
): HarvestRun {
  const sin = Math.sin(way);
  const cos = Math.cos(way);
  const dx = from.x - arena.x;
  const dy = from.y - arena.y;
  const along = dx * sin + dy * cos;
  const most = arena.radius - EDGE_STOP;
  const left = along * along - (dx * dx + dy * dy - most * most);
  let long = Math.max(0, -along + Math.sqrt(Math.max(0, left)));
  let hit: FieldRock | null = null;
  for (const rock of rocks) {
    if (!stopsHer(rock, strong)) {
      continue;
    }
    const rx = rock.x - from.x;
    const ry = rock.y - from.y;
    const ahead = rx * sin + ry * cos;
    const side = Math.abs(rx * cos - ry * sin);
    // (son nez au contact ; un roc près du bord l'arrête aussi)
    const stop = Math.max(0, ahead - ROCK_RADIUS - NOSE + 6);
    if (
      ahead > 0 &&
      side < CRASH_SIDE &&
      (hit ? stop < long : stop <= long + 26)
    ) {
      long = stop;
      hit = rock;
    }
  }
  return { x: from.x, y: from.y, way, long, rock: hit };
}

export class Moissonneuse implements BossFoe {
  hp = MOISSONNEUSE_HP;
  readonly maxHp = MOISSONNEUSE_HP;
  readonly phases = MOISSONNEUSE_PHASES.length;
  readonly notches = MOISSONNEUSE_NOTCHES;
  state: MoissonneuseState = "wait";
  since: number;
  until: number;
  x: number;
  y: number;
  facing: number;
  readonly rocks: FieldRock[];
  readonly lobs: LobbedBale[] = [];
  readonly rolls: RolledBale[] = [];
  readonly fires: FieldFire[] = [];
  /** Sa charge, à partir du moment où son cap est figé */
  run: HarvestRun | null = null;
  hurtAt = -Infinity;
  /** Les px parcourus (ses roues), en arrière : moins */
  walked = 0;

  private shownPhase = 0;
  private step = 0;
  private chain = 0;
  private aims = 0;
  private crashes = 0;
  private hits = 0;
  private wounded = false;
  private struckThisRun = false;
  private last = -1;
  private nextBurn = 0;
  private restartFrom: Point = { x: 0, y: 0 };
  private readonly recoil = { x: 0, y: 0 };
  /** Les rocs déjà touchés par cette charge */
  private readonly grazed = new Set<FieldRock>();
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & { radius: number; direction?: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    // (devant le kart qui entre, tournée vers lui)
    const way = ((arena.direction ?? 0) * Math.PI) / 180;
    this.x = arena.x + Math.sin(way) * arena.radius * 0.18;
    this.y = arena.y + Math.cos(way) * arena.radius * 0.18;
    this.facing = wrap(way + Math.PI);
    this.since = start;
    this.until = start + FIRST_MOVE;
    // (jamais dans l'axe de l'entrée, jamais un cercle parfait)
    this.rocks = Array.from({ length: ROCKS }, (_, k) => {
      const a =
        way +
        ((k + 0.5 + [0.07, -0.1, 0.04, -0.05, 0.1, -0.06][k % 6]) / ROCKS) *
          Math.PI *
          2;
      const r = ROCK_RING * (1 + [0.05, -0.08, 0.03, 0.08, -0.06, 0][k % 6]);
      return {
        x: arena.x + Math.sin(a) * r,
        y: arena.y + Math.cos(a) * r,
        cracked: false,
        back: 0,
        up: -Infinity,
      };
    });
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'elle joue encore : le coup qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  get phaseInfo(): MoissonneusePhase {
    return MOISSONNEUSE_PHASES[this.shownPhase];
  }

  get clock(): number {
    return this.last;
  }

  /** Les chocs que ses lames ont pris (0 à 2) */
  get bladesLost(): number {
    return Math.min(BLADES, this.maxHp - this.hp);
  }

  /** Emballée : un roc fendu ne l'arrête plus */
  get strong(): boolean {
    return this.shownPhase >= 2;
  }

  /** Ses bottes brûlent */
  get ablaze(): boolean {
    return this.shownPhase === 3 && this.state !== "dead";
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** Son capot (0 : fermé … 1 : ouvert) */
  hood(now: number): number {
    switch (this.state) {
      case "stalled": {
        return share((now - this.since) / HOOD_TIME);
      }
      case "restart": {
        return this.shownPhase > 0 ? 1 - share(this.progress(now) * 2) : 0;
      }
      case "dead": {
        return 1;
      }
      default: {
        return 0;
      }
    }
  }

  /** On peut toucher son moteur, là, maintenant */
  open(now: number): boolean {
    return (
      this.hp > 0 &&
      this.state === "stalled" &&
      now >= this.hurtAt + ENGINE_SHUT &&
      now >= this.since + HOOD_TIME &&
      this.hitsLeft()
    );
  }

  weak(now: number): boolean {
    return this.open(now);
  }

  /** Où est son moteur, au sol */
  engine(): Point {
    return this.spot(-ENGINE_BACK, 0);
  }

  /** Un point de son repère (devant elle, à sa droite vue du dessus) sur la carte */
  spot(ahead: number, side: number): Point {
    const sin = Math.sin(this.facing);
    const cos = Math.cos(this.facing);
    return {
      x: this.x + sin * ahead + cos * side,
      y: this.y + cos * ahead - sin * side,
    };
  }

  /** Un point de la carte dans son repère */
  private local(x: number, y: number): { ahead: number; side: number } {
    const sin = Math.sin(this.facing);
    const cos = Math.cos(this.facing);
    const dx = x - this.x;
    const dy = y - this.y;
    return { ahead: dx * sin + dy * cos, side: dx * cos - dy * sin };
  }

  /** De combien (x, y) est hors de son corps vu du dessus (px ; négatif : dedans) */
  gap(x: number, y: number): number {
    const { ahead, side } = this.local(x, y);
    const off = Math.abs(side);
    const outOf = (a: number, b: number, half: number) => {
      const da = Math.max(a - ahead, ahead - b);
      const ds = off - half;
      return da > 0 && ds > 0 ? Math.hypot(da, ds) : Math.max(da, ds);
    };
    return Math.min(
      outOf(TAIL, HEADER_FROM, BODY_HALF),
      outOf(HEADER_FROM, NOSE, HEADER_HALF)
    );
  }

  // ---- Ce que les objets en voient ----

  target(): BossTarget | null {
    if (!this.open(this.last)) {
      return null;
    }
    return { ...this.engine(), z: ENGINE_HEIGHT * 0.6, radius: 14 };
  }

  weakTargets(now: number): BossTarget[] {
    const at = this.open(now) ? this.target() : null;
    return at ? [{ ...at, z: ENGINE_HEIGHT + 6 }] : [];
  }

  reached(x: number, y: number, radius: number): boolean {
    const at = this.engine();
    return (
      this.gap(x, y) < radius || Math.hypot(x - at.x, y - at.y) < radius + 10
    );
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    return z < MOISSONNEUSE_TALL + radius && this.gap(x, y) < radius;
  }

  /** Un objet : sur son moteur à nu seulement */
  struckBy(_kind: "missile" | "rock", now: number): boolean {
    if (!this.open(now)) {
      return false;
    }
    this.wound(now);
    return true;
  }

  powers() {
    return MOISSONNEUSE_POWERS;
  }

  anchor(): (Point & { z: number }) | null {
    return { x: this.x, y: this.y, z: MOISSONNEUSE_TALL + 26 };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  radarMarks(): BossRadarMarks {
    return {
      body: { x: this.x, y: this.y },
      warning: this.lobs[0]?.to ?? null,
    };
  }

  /** Ses rocs arrêtent le kart ; pris dedans, il en sort */
  solid(x: number, y: number, from?: Point): boolean {
    for (const rock of this.rocks) {
      if (rock.back === 0 && Math.hypot(x - rock.x, y - rock.y) < ROCK_RADIUS) {
        return !from || apart(from, rock) >= ROCK_RADIUS;
      }
    }
    return false;
  }

  /** La phase de sa vie d'à présent, tout de suite (hubDebug.bossPhase) */
  restart() {
    const now = Math.max(this.last, this.since);
    this.clearAir();
    this.enter("wait", now, 0);
  }

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.hurtAt += waited;
    this.nextBurn += waited;
    if (this.last >= 0) {
      this.last += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
    for (const lob of this.lobs) {
      lob.at += waited;
      lob.lands += waited;
    }
    for (const roll of this.rolls) {
      roll.from += waited;
      roll.at += waited;
    }
    for (const fire of this.fires) {
      fire.from += waited;
      fire.at += waited;
      fire.until += waited;
    }
    for (const rock of this.rocks) {
      rock.back += rock.back > 0 ? waited : 0;
      rock.up += waited;
    }
  }

  // ---- Un pas ----

  tick(now: number, prey: BossPrey): MoissonneuseEvents {
    const events: MoissonneuseEvents = {
      heavy: false,
      rock: false,
      died: false,
      push: null,
      knock: null,
      scored: false,
      loaded: false,
      lobbed: false,
      landed: null,
      turned: false,
      rolled: false,
      burst: null,
      lit: null,
      aimed: false,
      charged: false,
      braked: false,
      grazed: null,
      crashed: null,
      blade: -1,
      stalled: false,
      hurt: null,
      restarted: false,
      regrown: null,
      phaseUp: false,
    };
    const dt = this.last < 0 ? TICK : Math.min(100, now - this.last);
    this.last = now;
    if (this.state === "dead") {
      return events;
    }
    if (this.hp <= 0) {
      this.die(now, events);
      return events;
    }
    this.fall(now, prey, events);
    this.roll(now, dt, prey, events);
    this.burn(now, prey, events);
    this.regrow(now, prey, events);
    this.act(now, dt, prey, events);
    this.ram(now, prey, events);
    this.lean(prey, events);
    return events;
  }

  private act(
    now: number,
    dt: number,
    prey: BossPrey,
    events: MoissonneuseEvents
  ) {
    const done = now >= this.until;
    const info = this.phaseInfo;
    switch (this.state) {
      case "wait": {
        this.look(prey, dt, 0.0026);
        if (done) {
          this.next(now, events);
        }
        break;
      }
      case "drive": {
        this.drive(dt, prey);
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "back": {
        this.withdraw(dt, prey);
        if (done || !this.cramped()) {
          this.startAim(now, info.aim, events);
        }
        break;
      }
      case "load": {
        this.look(prey, dt, 0.003);
        if (done) {
          this.launch(now, prey, info.lobs);
          events.lobbed = true;
          this.enter("spit", now, SPIT_REST);
        }
        break;
      }
      case "spit": {
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "roll": {
        // (elle lui tourne le dos, puis son cap est figé ; les couloirs ne bougent plus)
        if (this.until - now > ROLL_LOCK) {
          this.look(
            { x: 2 * this.x - prey.x, y: 2 * this.y - prey.y },
            dt,
            0.0062
          );
          for (const [k, one] of this.rolls.entries()) {
            this.lane(one, k);
          }
        }
        if (done) {
          events.rolled = true;
          this.rest(now);
        }
        break;
      }
      case "aim": {
        this.aim(now, dt, prey, events);
        break;
      }
      case "charge": {
        this.charge(now, prey, events);
        break;
      }
      case "brake": {
        this.look(prey, dt, 0.0036);
        if (done) {
          if (--this.chain > 0) {
            this.startAim(now, info.aim * 0.84, events);
          } else {
            this.rest(now);
          }
        }
        break;
      }
      case "jammed": {
        if (done) {
          this.reverse(now, events);
        }
        break;
      }
      case "stalled": {
        const near = apart(prey, this.engine()) < 95 && this.open(now);
        if (this.hitsLeft()) {
          if (done && !(near && now < this.until + LAST_CHANCE)) {
            this.reverse(now, events);
          }
        } else if (now >= this.hurtAt + 700) {
          this.reverse(now, events);
        }
        break;
      }
      case "restart": {
        this.backOut(now);
        if (done) {
          if (this.phase === this.shownPhase) {
            this.rest(now);
          } else {
            this.changePhase(now, events);
          }
        }
        break;
      }
      case "phase": {
        this.look(prey, dt, 0.002);
        if (done) {
          this.rest(now);
        }
        break;
      }
    }
  }

  private enter(state: MoissonneuseState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  private rest(now: number) {
    this.enter("wait", now, this.phaseInfo.wait);
  }

  private next(now: number, events: MoissonneuseEvents) {
    // (la phase changée par le débogage)
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
      return;
    }
    const { cycle, rolls, aim, chain } = this.phaseInfo;
    switch (cycle[this.step++ % cycle.length]) {
      case "drive": {
        this.enter("drive", now, DRIVE_TIME);
        break;
      }
      case "lob": {
        this.enter("load", now, LOAD_TIME);
        this.tell(this.ablaze ? "fire" : "lob", now);
        events.loaded = true;
        break;
      }
      case "roll": {
        this.enter("roll", now, ROLL_WARN);
        for (let k = 0; k < rolls; k++) {
          const one: RolledBale = {
            x: this.x,
            y: this.y,
            way: this.facing,
            long: 0,
            from: now,
            at: now + ROLL_WARN,
            gone: 0,
            burning: this.ablaze,
            spent: false,
          };
          this.rolls.push(one);
          this.lane(one, k);
        }
        this.tell("roll", now);
        events.turned = true;
        break;
      }
      case "charge": {
        this.chain = chain;
        if (this.cramped()) {
          this.enter("back", now, BACK_TIME);
        } else {
          this.startAim(now, aim, events);
        }
        break;
      }
    }
  }

  // ---- Ses roues ----

  private drive(dt: number, prey: BossPrey) {
    this.look(prey, dt, 0.0022);
    if (apart(prey, this) < 120) {
      return;
    }
    this.move(DRIVE_SPEED * dt, this.facing);
  }

  /** Elle avance de `go` px dans ce sens (ses roues suivent son cap) */
  private move(go: number, way: number) {
    this.x += Math.sin(way) * go;
    this.y += Math.cos(way) * go;
    this.walked += go * Math.cos(wrap(way - this.facing));
    this.keepClear();
  }

  /** Un roc sous le nez, ou le bord : pas la place de s'élancer */
  private cramped(): boolean {
    return (
      apart(this, this.arena) > this.arena.radius - CRAMPED ||
      this.rocks.some(
        (rock) => rock.back === 0 && apart(this, rock) < CRAMPED - 8
      )
    );
  }

  private withdraw(dt: number, prey: BossPrey) {
    this.look(prey, dt, 0.0022);
    const { arena } = this;
    if (apart(this, arena) > 6) {
      this.move(
        BACK_SPEED * dt,
        Math.atan2(arena.x - this.x, arena.y - this.y)
      );
    }
  }

  /** Jamais dans un roc debout, ni contre le bord */
  private keepClear() {
    for (const rock of this.rocks) {
      const d = apart(this, rock);
      const least = ROCK_RADIUS + BODY_HALF + 8;
      if (rock.back === 0 && d < least) {
        const k = least / Math.max(d, 0.01);
        this.x = rock.x + (this.x - rock.x) * k;
        this.y = rock.y + (this.y - rock.y) * k;
      }
    }
    const kept = keepInside(this, this.arena, EDGE_STOP);
    this.x = kept.x;
    this.y = kept.y;
  }

  // ---- Ses bottes lancées ----

  /** La première là où sera le kart, les autres autour, assez loin pour passer entre */
  private launch(now: number, prey: BossPrey, count: number) {
    const first = keepInside(
      this.ahead(prey, (LOB_FLIGHT / TICK) * 0.94),
      this.arena,
      LOB_RADIUS
    );
    const spots: Point[] = [first];
    for (let tries = 0; spots.length < count && tries < 40; tries++) {
      const a = this.random() * Math.PI * 2;
      const away = 2 * LOB_RADIUS + 30 + this.random() * 64;
      const spot = keepInside(
        { x: first.x + Math.sin(a) * away, y: first.y + Math.cos(a) * away },
        this.arena,
        LOB_RADIUS
      );
      if (spots.every((one) => apart(one, spot) > 2 * LOB_RADIUS + 28)) {
        spots.push(spot);
      }
    }
    for (const [k, to] of spots.entries()) {
      const at = now + k * 100;
      this.lobs.push({
        from: this.spot(TAIL + 12, 0),
        to,
        at,
        lands: at + LOB_FLIGHT,
        burning: this.ablaze,
      });
    }
  }

  private fall(now: number, prey: BossPrey, events: MoissonneuseEvents) {
    for (let k = this.lobs.length - 1; k >= 0; k--) {
      const { to, lands, burning } = this.lobs[k];
      if (now < lands) {
        continue;
      }
      this.lobs.splice(k, 1);
      events.landed = to;
      if (!prey.airborne && apart(prey, to) < LOB_RADIUS) {
        events.rock = true;
      }
      if (burning) {
        this.light(to, now, events);
      }
    }
  }

  // ---- Ses bottes roulées ----

  /** Le couloir de la k-ième botte : derrière elle, en éventail, jusqu'au bord ou un roc */
  private lane(one: RolledBale, k: number) {
    const count = this.phaseInfo.rolls;
    const turn = (k - (count - 1) / 2) * ROLL_FAN;
    one.way = wrap(this.facing + Math.PI + turn);
    const sin = Math.sin(one.way);
    const cos = Math.cos(one.way);
    const back = this.spot(TAIL + 6, 0);
    one.x = back.x + sin * 14;
    one.y = back.y + cos * 14;
    const dx = one.x - this.arena.x;
    const dy = one.y - this.arena.y;
    const along = dx * sin + dy * cos;
    const most = this.arena.radius - 12;
    one.long = Math.max(
      0,
      -along +
        Math.sqrt(
          Math.max(0, along * along - (dx * dx + dy * dy - most * most))
        )
    );
    for (const rock of this.rocks) {
      const ahead = (rock.x - one.x) * sin + (rock.y - one.y) * cos;
      const side = Math.abs((rock.x - one.x) * cos - (rock.y - one.y) * sin);
      if (rock.back === 0 && ahead > 0 && side < ROCK_RADIUS + ROLL_HALF - 3) {
        one.long = Math.min(one.long, Math.max(0, ahead - ROCK_RADIUS - 8));
      }
    }
  }

  private roll(
    now: number,
    dt: number,
    prey: BossPrey,
    events: MoissonneuseEvents
  ) {
    for (let k = this.rolls.length - 1; k >= 0; k--) {
      const one = this.rolls[k];
      if (now < one.at) {
        continue;
      }
      const before = one.gone;
      one.gone = Math.min(one.long, before + ROLL_SPEED * dt);
      const sin = Math.sin(one.way);
      const cos = Math.cos(one.way);
      const rx = prey.x - one.x;
      const ry = prey.y - one.y;
      const ahead = rx * sin + ry * cos;
      if (
        !one.spent &&
        !prey.airborne &&
        ahead > before - ROLL_HALF &&
        ahead < one.gone + ROLL_HALF &&
        Math.abs(rx * cos - ry * sin) < ROLL_HALF + 3
      ) {
        one.spent = true;
        events.rock = true;
        events.knock = { x: sin * 26, y: cos * 26 };
      }
      if (one.gone >= one.long) {
        const at = { x: one.x + sin * one.long, y: one.y + cos * one.long };
        events.burst = at;
        this.rolls.splice(k, 1);
        if (one.burning) {
          this.light(at, now, events);
        }
      }
    }
  }

  // ---- Les flammes ----

  private light(at: Point, now: number, events: MoissonneuseEvents) {
    // (jamais deux l'une contre l'autre : on passe toujours entre)
    const free = this.fires.every(
      (one) => apart(one, at) > 2 * FIRE_RADIUS + 22
    );
    if (!free) {
      return;
    }
    if (this.fires.length >= FIRES_MOST) {
      this.fires.shift();
    }
    this.fires.push({
      ...keepInside(at, this.arena, 30),
      r: FIRE_RADIUS,
      from: now,
      at: now + FIRE_TAKES,
      until: now + FIRE_TIME,
    });
    events.lit = { x: at.x, y: at.y };
  }

  private burn(now: number, prey: BossPrey, events: MoissonneuseEvents) {
    for (let k = this.fires.length - 1; k >= 0; k--) {
      const fire = this.fires[k];
      if (now >= fire.until) {
        this.fires.splice(k, 1);
      } else if (
        !prey.airborne &&
        now >= fire.at &&
        now >= this.nextBurn &&
        now < fire.until - 500 &&
        apart(prey, fire) < fire.r - 3
      ) {
        this.nextBurn = now + FIRE_AGAIN;
        events.rock = true;
      }
    }
  }

  // ---- Sa charge ----

  private startAim(now: number, time: number, events: MoissonneuseEvents) {
    this.enter("aim", now, time);
    this.run = null;
    this.aims++;
    events.aimed = true;
    if (
      this.strong &&
      this.rocks.some((one) => one.back === 0 && one.cracked)
    ) {
      this.tell("cracked", now);
    } else {
      this.tell(this.aims > 3 && this.crashes === 0 ? "missed" : "charge", now);
    }
  }

  private aim(
    now: number,
    dt: number,
    prey: BossPrey,
    events: MoissonneuseEvents
  ) {
    if (this.until - now > CHARGE_LOCK) {
      // (un peu devant un kart lancé : à lui de changer d'allure une fois le cap figé)
      const run = CHARGE_LOCK + apart(prey, this) / CHARGE_SPEED;
      this.look(
        this.ahead(prey, (run / TICK) * this.phaseInfo.lead),
        dt,
        0.007
      );
      return;
    }
    this.run ??= this.course();
    if (now >= this.until) {
      this.struckThisRun = false;
      this.grazed.clear();
      this.enter("charge", now, this.run.long / CHARGE_SPEED);
      events.charged = true;
    }
  }

  /** Où irait sa charge si elle partait maintenant (le couloir au sol) */
  course(): HarvestRun {
    return (
      this.run ??
      harvestRun(this, this.facing, this.rocks, this.arena, this.strong)
    );
  }

  private charge(now: number, prey: BossPrey, events: MoissonneuseEvents) {
    const run = this.run;
    if (!run) {
      this.rest(now);
      return;
    }
    const gone = Math.min(run.long, (now - this.since) * CHARGE_SPEED);
    this.walked += Math.max(
      0,
      gone - Math.hypot(this.x - run.x, this.y - run.y)
    );
    this.x = run.x + Math.sin(run.way) * gone;
    this.y = run.y + Math.cos(run.way) * gone;
    this.plough(run, now, events);
    if (!this.struckThisRun && !prey.airborne) {
      const { ahead, side } = this.local(prey.x, prey.y);
      const half = ahead > HEADER_FROM - 6 ? CHARGE_HALF : BODY_HALF;
      if (ahead > TAIL && ahead < NOSE + 2 && Math.abs(side) < half + 3) {
        this.struckThisRun = true;
        events.heavy = true;
        // (jeté de côté, hors de son chemin)
        const to = side >= 0 ? 1 : -1;
        const sin = Math.sin(run.way);
        const cos = Math.cos(run.way);
        events.knock = {
          x: cos * to * 50 + sin * 16,
          y: -sin * to * 50 + cos * 16,
        };
      }
    }
    if (gone < run.long) {
      return;
    }
    this.run = null;
    if (run.rock) {
      this.crash(run.rock, now, events);
      return;
    }
    events.braked = true;
    this.enter("brake", now, BRAKE_TIME);
  }

  /** Les rocs qu'elle écorne en passant ; les fendus, emballée, elle les traverse */
  private plough(run: HarvestRun, now: number, events: MoissonneuseEvents) {
    for (const rock of this.rocks) {
      if (rock.back > 0 || rock === run.rock || this.grazed.has(rock)) {
        continue;
      }
      const { ahead, side } = this.local(rock.x, rock.y);
      if (Math.abs(ahead - NOSE + 8) < 14 && Math.abs(side) < GRAZE_SIDE) {
        if (rock.cracked) {
          this.shatter(rock, now);
        } else {
          rock.cracked = true;
        }
        this.grazed.add(rock);
        events.grazed = { x: rock.x, y: rock.y };
      }
    }
  }

  private shatter(rock: FieldRock, now: number) {
    rock.cracked = false;
    rock.back = now + ROCK_AGAIN;
  }

  /** Dans le roc : ses lames cassent (phase 1), ou elle cale, son capot ouvert */
  private crash(rock: FieldRock, now: number, events: MoissonneuseEvents) {
    events.crashed = { x: rock.x, y: rock.y };
    this.crashes++;
    if (rock.cracked || this.strong) {
      this.shatter(rock, now);
    } else {
      rock.cracked = true;
    }
    this.chain = 0;
    this.hits = 0;
    this.hurtAt = -Infinity;
    if (this.shownPhase === 0) {
      events.blade = this.bladesLost;
      this.hp--;
      this.enter("jammed", now, JAMMED_TIME);
      if (this.hp > this.maxHp - BLADES) {
        this.tell("blades", now);
      }
    } else {
      events.stalled = true;
      this.enter("stalled", now, this.phaseInfo.stalled);
      this.tell("engine", now);
    }
  }

  // ---- Son moteur ----

  /** Le kart fonce dans son moteur */
  private ram(now: number, prey: BossPrey, events: MoissonneuseEvents) {
    const at = this.engine();
    if (
      this.open(now) &&
      !prey.airborne &&
      apart(prey, at) < ENGINE_REACH &&
      this.local(prey.x, prey.y).ahead < TAIL + 6
    ) {
      this.wound(now);
      events.scored = true;
      const d = apart(prey, this) || 1;
      // (il rebondit dessus)
      this.recoil.x = ((prey.x - this.x) / d) * 6.4;
      this.recoil.y = ((prey.y - this.y) / d) * 6.4;
    }
    if (this.wounded) {
      // (par le kart, ou par un missile depuis le pas d'avant)
      this.wounded = false;
      events.hurt = at;
    }
    if (Math.abs(this.recoil.x) + Math.abs(this.recoil.y) > 0.2) {
      this.shove(events, this.recoil.x, this.recoil.y);
      this.recoil.x *= 0.88;
      this.recoil.y *= 0.88;
    }
  }

  private hitsLeft(): boolean {
    return this.phase === this.shownPhase && this.hits < HITS_A_STALL;
  }

  private wound(now: number) {
    this.hp--;
    this.hits++;
    this.hurtAt = now;
    this.wounded = true;
  }

  // ---- Elle redémarre ----

  private reverse(now: number, events: MoissonneuseEvents) {
    this.enter("restart", now, RESTART_TIME);
    this.restartFrom = { x: this.x, y: this.y };
    events.restarted = true;
  }

  /** En marche arrière, loin du roc */
  private backOut(now: number) {
    const t = share(this.progress(now) * 1.6 - 0.6);
    const before = apart(this, this.restartFrom);
    const at = RESTART_BACK * t * t * (3 - 2 * t);
    this.x = this.restartFrom.x - Math.sin(this.facing) * at;
    this.y = this.restartFrom.y - Math.cos(this.facing) * at;
    this.keepClear();
    this.walked -= Math.max(0, apart(this, this.restartFrom) - before);
  }

  private changePhase(now: number, events: MoissonneuseEvents) {
    this.shownPhase = this.phase;
    this.step = 0;
    this.aims = 0;
    this.crashes = 0;
    this.clearAir();
    events.phaseUp = true;
    this.enter("phase", now, PHASE_PAUSE);
  }

  private clearAir() {
    this.lobs.length = 0;
    this.rolls.length = 0;
    this.fires.length = 0;
    this.run = null;
    this.chain = 0;
  }

  // ---- Ses rocs ----

  private regrow(now: number, prey: BossPrey, events: MoissonneuseEvents) {
    let stops = 0;
    for (const rock of this.rocks) {
      stops += stopsHer(rock, this.strong) ? 1 : 0;
    }
    const busy = this.state === "aim" || this.state === "charge";
    const short = stops < ROCKS_LEFT;
    // (emballée, trop peu de rocs entiers : un fendu s'effondre, un neuf sortira)
    if (short && this.strong && !busy) {
      const coming = this.rocks.filter((one) => one.back > 0).length;
      const old = this.rocks.find((one) => one.back === 0 && one.cracked);
      if (old && stops + coming < ROCKS_LEFT) {
        this.shatter(old, now);
        events.grazed = { x: old.x, y: old.y };
      }
    }
    for (const rock of this.rocks) {
      if (rock.back === 0) {
        continue;
      }
      const due =
        now >= rock.back || (short && now > rock.back - ROCK_AGAIN + ROCK_SOON);
      // (jamais sous le kart, ni sous elle, ni entre lui et son moteur)
      if (
        due &&
        !busy &&
        apart(prey, rock) > 60 &&
        this.gap(rock.x, rock.y) > ROCK_RADIUS + 14 &&
        !(this.state === "stalled" && apart(this.engine(), rock) < 80)
      ) {
        rock.back = 0;
        rock.up = now;
        events.regrown = { x: rock.x, y: rock.y };
        return;
      }
    }
  }

  // ---- Battue ----

  private die(now: number, events: MoissonneuseEvents) {
    this.enter("dead", now, DEATH_TIME);
    this.clearAir();
    events.died = true;
  }

  // ---- Le reste ----

  /** Contre elle : repoussé doucement par le plus court, sans mal */
  private lean(prey: BossPrey, events: MoissonneuseEvents) {
    if (prey.airborne || this.state === "charge") {
      return;
    }
    const { ahead, side } = this.local(prey.x, prey.y);
    const front = ahead > HEADER_FROM;
    const half = (front ? HEADER_HALF : BODY_HALF) + 4;
    const inSide = half - Math.abs(side);
    const inBack = ahead - TAIL + 4;
    const inFront = NOSE + 4 - ahead;
    if (inSide <= 0 || inBack <= 0 || inFront <= 0) {
      return;
    }
    const least = Math.min(inSide, inBack, inFront);
    const out = Math.min(3.4, least * 0.5 + 0.8);
    const sin = Math.sin(this.facing);
    const cos = Math.cos(this.facing);
    if (least === inSide) {
      const to = side >= 0 ? out : -out;
      this.shove(events, cos * to, -sin * to);
    } else {
      const to = least === inFront ? out : -out;
      this.shove(events, sin * to, cos * to);
    }
  }

  private shove(events: MoissonneuseEvents, x: number, y: number) {
    events.push = {
      x: (events.push?.x ?? 0) + x,
      y: (events.push?.y ?? 0) + y,
    };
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
    const turn = wrap(Math.atan2(at.x - this.x, at.y - this.y) - this.facing);
    const max = speed * dt;
    this.facing = wrap(this.facing + Math.max(-max, Math.min(max, turn)));
  }

  private tell(key: keyof typeof MOISSONNEUSE_BUBBLES, now: number) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.help = { text: MOISSONNEUSE_BUBBLES[key], until: now + BUBBLE_SHOWN };
  }
}
