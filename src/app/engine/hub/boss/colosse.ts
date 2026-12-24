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
import { FrostFloor } from "./frost-floor";
import { keepInside } from "./sand-serpent";

/**
 * Le Colosse de givre (le boss de la toundra), pur : aucun dessin (colosse-view.ts
 * dessine ce qu'il dit), testé dans colosse.spec.ts.
 *
 * Son armure de glace arrête tout. Il faut le faire CHARGER DANS UN ROCHER de l'arène :
 * il s'écroule, son cœur roule au sol, on fonce dedans (deux fois au plus) avant qu'il ne
 * se reconstruise. Phase 1, « les rochers » : blocs de glace lancés, charges. Phase 2,
 * « le verglas » : il frappe le sol, des plaques prennent (frost-floor.ts) ; blocs glissés
 * dans un couloir ; deux charges d'affilée. Phase 3, « le blizzard » : les quatre feux
 * soufflés, on ne voit plus que de près, et la lueur de son cœur ; trois feux rallumés,
 * le ciel se dégage. Phase 4, « le cœur s'enfuit » : écroulé, son cœur détale sur la
 * glace ; des crampons prêtés (`lendsStuds`) tiennent dessus pour le rattraper.
 *
 * Tout est réglé pour un kart en 200cc (environ 2,3 px par pas). Distances en px de la
 * carte, temps en ms, hauteurs en px au-dessus du sol, caps en rad (sin, cos).
 */

export const COLOSSE_ID = "colosse";
export const COLOSSE_HP = 16;
export const COLOSSE_NOTCHES: readonly number[] = [12 / 16, 8 / 16, 4 / 16];

/** Son corps au sol, sa hauteur, celle de son cœur debout */
export const COLOSSE_RADIUS = 25;
export const COLOSSE_TALL = 122;
export const HEART_HEIGHT = 72;

/** Ses rochers : leur nombre, leur cercle, leur rayon ; repoussés après (ms) */
export const ROCKS = 6;
export const ROCK_RING = 172;
export const ROCK_RADIUS = 17;
export const ROCK_AGAIN = 11_000;
/** Il y a toujours tant de rochers debout */
const ROCKS_LEFT = 4;

/** Les blocs lancés : leur vol, leur sommet, le cercle touché, la plaque laissée */
export const BLOCK_FLIGHT = 1150;
export const BLOCK_TOP = 74;
export const BLOCK_RADIUS = 24;
const LIFT_TIME = 750;
const THROW_REST = 650;
const BLOCK_FROST = 27;

/** Le bloc glissé : son annonce, sa vitesse (px par ms), sa demi-largeur */
export const SLIDE_WARN = 1000;
export const SLIDE_SPEED = 0.34;
export const SLIDE_HALF = 14;
const SLIDE_LOCK = 420;
/** Deux couloirs voisins s'écartent d'autant (rad) */
const SLIDE_FAN = 0.44;

/** Il frappe le sol : il lève les poings, la zone sous eux, le givre s'annonce */
export const POUND_TIME = 1150;
export const POUND_RADIUS = 48;
export const FROST_WARN = 1100;

/** Sa charge : sa vitesse (px par ms), sa demi-largeur, le cap figé avant de partir */
export const CHARGE_SPEED = 0.36;
export const CHARGE_HALF = 27;
export const CHARGE_LOCK = 520;
/** Un rocher à moins de tant du milieu du couloir l'arrête */
export const CRASH_SIDE = ROCK_RADIUS + 10;
const EDGE_STOP = 40;
const SKID_TIME = 900;

/** Écroulé : son cœur au sol, à cette distance derrière lui ; on le touche d'aussi près */
export const FALL_SHOW = 700;
export const HEART_BACK = 40;
export const HEART_REACH = 21;
/** Touché, il se referme un instant ; tant de coups par écroulement */
export const HEART_SHUT = 1250;
export const HITS_A_FALL = 2;
/** Un peu de répit quand le kart revient dessus juste à la fin (ms) */
const LAST_CHANCE = 600;

/** Il se reconstruit ; le souffle à la fin écarte le kart, sans mal */
export const REBUILD_TIME = 2500;
const GUST_REACH = 78;

/** Ses quatre feux ; on en rallume un en passant tout près ; tant suffisent */
export const FIRES = 4;
export const FIRE_RING = 226;
export const FIRE_REACH = 27;
export const FIRES_NEEDED = 3;
/** Le blizzard : on voit d'aussi loin, un peu plus à chaque feu (px) */
export const STORM_SIGHT = 132;
const FIRE_SIGHT = 40;
export const HOWL_TIME = 2100;

/** Phase 4 : son cœur détale, à cette part de la vitesse du kart, et s'essouffle */
export const FLEE_TIME = 10_500;
export const FLEE_PACE = 0.92;
export const FLEE_TIRED = 0.55;
const TRAIL_EVERY = 330;
const TRAIL_RADIUS = 19;
const TRAIL_STAY = 3000;
const FLEE_GUESS = 1.9;

export const DEATH_TIME = 3200;
const PHASE_PAUSE = 1900;
const FIRST_MOVE = 1700;
const BUBBLE_SHOWN = 3600;
/** L'adhérence sur ses plaques (la glace de l'île : island.ts ICE_GRIP) */
export const FROST_GRIP = 0.28;
const WALK_SPEED = 0.05;
const WALK_TIME = 1500;
const TICK = 1000 / 60;
const TURN_MOST = 0.03;

export type ColosseMove = "walk" | "throw" | "slide" | "pound" | "charge";

export interface ColossePhase {
  /** L'annonce d'une charge ; charges d'affilée ; la pause entre deux coups */
  aim: number;
  chain: number;
  wait: number;
  /** Les blocs d'un lancer, ceux glissés, les plaques d'un coup de poing */
  blocks: number;
  slides: number;
  plates: number;
  /** Une plaque reste ; il reste écroulé */
  stay: number;
  fallen: number;
  cycle: readonly ColosseMove[];
}

export const COLOSSE_PHASES: readonly ColossePhase[] = [
  {
    aim: 1500,
    chain: 1,
    wait: 900,
    blocks: 3,
    slides: 0,
    plates: 0,
    stay: 7000,
    fallen: 8200,
    cycle: ["throw", "charge", "walk", "throw", "charge", "charge"],
  },
  {
    aim: 1350,
    chain: 2,
    wait: 850,
    blocks: 3,
    slides: 1,
    plates: 6,
    stay: 15_000,
    fallen: 7600,
    cycle: ["pound", "slide", "charge", "walk", "throw", "charge"],
  },
  {
    // (dans le blizzard : son cœur seul le trahit, il prend plus de temps)
    aim: 1700,
    chain: 1,
    wait: 950,
    blocks: 3,
    slides: 1,
    plates: 0,
    stay: 8000,
    fallen: 7600,
    cycle: ["throw", "walk", "charge", "slide", "charge"],
  },
  {
    aim: 1250,
    chain: 2,
    wait: 750,
    blocks: 4,
    slides: 3,
    plates: 9,
    stay: 20_000,
    fallen: 0,
    cycle: ["pound", "charge", "slide", "charge", "throw", "charge"],
  },
];

/** Ses caisses : elles aident ; un missile touche son cœur au sol, comme le kart */
export const COLOSSE_POWERS: readonly { power: PowerId; weight: number }[] = [
  { power: "shield", weight: 40 },
  { power: "carrot", weight: 35 },
  { power: "missile", weight: 25 },
];

export type ColosseState =
  | "wait"
  | "walk"
  | "lift"
  | "throw"
  | "slide"
  | "pound"
  | "aim"
  | "charge"
  | "skid"
  | "fallen"
  | "flee"
  | "rebuild"
  | "howl"
  | "phase"
  | "dead";

/** Un bloc en l'air : d'où, vers où, quand */
export interface IceBlock {
  from: Point;
  to: Point;
  at: number;
  lands: number;
}

/** Un bloc glissé : son couloir annoncé, puis le bloc, à `gone` px de son départ */
export interface SlidBlock extends Point {
  way: number;
  long: number;
  from: number;
  at: number;
  gone: number;
  /** Déjà passé sur le kart */
  spent: boolean;
}

export interface ColosseRock extends Point {
  /** Brisé : il repousse à cette heure (0 : debout) */
  back: number;
  /** Repoussé à cette heure (le dessin le fait monter) */
  up: number;
}

export interface ColosseFire extends Point {
  lit: boolean;
  /** Allumé, soufflé à cette heure */
  since: number;
}

export interface ColosseEvents extends BossEvents {
  /** Un pas, un bloc levé, lancé ; un bloc s'écrase, là */
  stepped: boolean;
  lifted: boolean;
  threw: boolean;
  smashed: Point | null;
  /** Un bloc part en glissade ; il se brise, là */
  slid: boolean;
  shattered: Point | null;
  /** Les poings au sol ; le givre prend */
  pounded: boolean;
  /** Il vise, part, dérape au bord ; brisé contre ce rocher */
  aimed: boolean;
  charged: boolean;
  skidded: boolean;
  crashed: Point | null;
  /** Son cœur touché, là ; il se reconstruit ; le voilà debout */
  hurt: Point | null;
  rebuilding: boolean;
  rebuilt: boolean;
  /** Il hurle : le blizzard ; un feu rallumé, là ; le ciel se dégage */
  howled: boolean;
  lit: Point | null;
  cleared: boolean;
  fled: boolean;
  regrown: Point | null;
  phaseUp: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.colosse.<id>) */
export const COLOSSE_BUBBLES = {
  blocks: "Il lance des blocs : sors des cercles !",
  charge: "Il va charger : mets un rocher entre lui et toi !",
  missed: "Raté ! Cache-toi derrière un rocher, il foncera dedans",
  heart: "Son armure est brisée : fonce dans son cœur !",
  frost: "Le verglas prend : contourne les plaques",
  slide: "Un bloc glisse droit devant : quitte le couloir !",
  storm: "Le blizzard ! Suis la lueur de son cœur, rallume trois feux",
  clear: "Tu y vois ! Attire-le dans un rocher",
  studs: "Des crampons ! Tu tiens sur la glace, toi aussi",
  flee: "Son cœur s'enfuit : rattrape-le !",
} as const;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = (t: number) => t * t * (3 - 2 * t);
const share = (t: number) => Math.min(1, Math.max(0, t));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Sa course en charge : d'où, quel cap, jusqu'où, contre quel rocher */
export interface Run extends Point {
  way: number;
  long: number;
  rock: ColosseRock | null;
}

/** La charge partie d'ici dans ce sens : jusqu'au premier rocher debout, ou au bord */
export function chargeRun(
  from: Point,
  way: number,
  rocks: readonly ColosseRock[],
  arena: Point & { radius: number }
): Run {
  const sin = Math.sin(way);
  const cos = Math.cos(way);
  const dx = from.x - arena.x;
  const dy = from.y - arena.y;
  const along = dx * sin + dy * cos;
  const most = arena.radius - EDGE_STOP;
  const left = along * along - (dx * dx + dy * dy - most * most);
  let long = Math.max(0, -along + Math.sqrt(Math.max(0, left)));
  let hit: ColosseRock | null = null;
  for (const rock of rocks) {
    if (rock.back > 0) {
      continue;
    }
    const rx = rock.x - from.x;
    const ry = rock.y - from.y;
    const ahead = rx * sin + ry * cos;
    const side = Math.abs(rx * cos - ry * sin);
    const stop = Math.max(0, ahead - ROCK_RADIUS - 10);
    if (ahead > 0 && side < CRASH_SIDE && stop < long) {
      long = stop;
      hit = rock;
    }
  }
  return { x: from.x, y: from.y, way, long, rock: hit };
}

export class Colosse implements BossFoe {
  hp = COLOSSE_HP;
  readonly maxHp = COLOSSE_HP;
  readonly phases = COLOSSE_PHASES.length;
  readonly notches = COLOSSE_NOTCHES;
  state: ColosseState = "wait";
  since: number;
  until: number;
  x: number;
  y: number;
  facing: number;
  /** Son cœur au sol (écroulé, en fuite, rappelé) */
  readonly heart: Point & { facing: number };
  readonly rocks: ColosseRock[];
  readonly fires: ColosseFire[];
  readonly frost: FrostFloor;
  readonly blocks: IceBlock[] = [];
  readonly slides: SlidBlock[] = [];
  /** Sa charge, à partir du moment où son cap est figé */
  run: Run | null = null;
  /** Où ses morceaux sont tombés, le cap de sa chute */
  readonly fell = { x: 0, y: 0, way: 0 };
  /** Le blizzard (0..1) */
  storm = 0;
  hurtAt = -Infinity;
  /** Son dernier pas, d'où il est parti (px parcourus : ses jambes) */
  walked = 0;

  private stormy = false;
  private shownPhase = 0;
  private step = 0;
  private chain = 0;
  private aims = 0;
  private falls = 0;
  private struckThisRun = false;
  private last = -1;
  private pace = FLEE_GUESS;
  private nextTrail = 0;
  private strides = 0;
  private readonly recoil = { x: 0, y: 0 };
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & { radius: number; direction?: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    // (devant le kart qui entre, tourné vers lui)
    const way = ((arena.direction ?? 0) * Math.PI) / 180;
    this.x = arena.x + Math.sin(way) * arena.radius * 0.2;
    this.y = arena.y + Math.cos(way) * arena.radius * 0.2;
    this.facing = wrap(way + Math.PI);
    this.heart = { x: this.x, y: this.y, facing: this.facing };
    this.since = start;
    this.until = start + FIRST_MOVE;
    this.frost = new FrostFloor(arena);
    // (les rochers et les feux : jamais dans l'axe de l'entrée)
    const ring = (count: number, r: number, turn: number) =>
      Array.from({ length: count }, (_, k) => {
        const a = way + ((k + turn) / count) * Math.PI * 2;
        return {
          x: arena.x + Math.sin(a) * r,
          y: arena.y + Math.cos(a) * r,
        };
      });
    this.rocks = ring(ROCKS, ROCK_RING, 0.5).map((spot, k) => {
      // (jamais un cercle parfait)
      const out = 1 + [0.06, -0.09, 0.02, 0.1, -0.05, -0.02][k % 6];
      return {
        x: arena.x + (spot.x - arena.x) * out,
        y: arena.y + (spot.y - arena.y) * out,
        back: 0,
        up: -Infinity,
      };
    });
    this.fires = ring(FIRES, FIRE_RING, 0.5).map((spot) => ({
      ...spot,
      lit: true,
      since: -Infinity,
    }));
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'il joue encore : le coup qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  get phaseInfo(): ColossePhase {
    return COLOSSE_PHASES[this.shownPhase];
  }

  get clock(): number {
    return this.last;
  }

  /** Des crampons prêtés au kart, jusqu'à la fin du combat */
  get lendsStuds(): boolean {
    return this.shownPhase === 3 && this.state !== "dead";
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return time > 0 ? share((now - this.since) / time) : 1;
  }

  /** En morceaux (0 : debout … 1 : écroulé) */
  broken(now: number): number {
    switch (this.state) {
      case "fallen":
      case "flee": {
        return 1;
      }
      case "rebuild": {
        return 1 - ease(share(this.progress(now) * 1.12));
      }
      case "dead": {
        return 1;
      }
      default: {
        return 0;
      }
    }
  }

  /** Son cœur est hors de lui, au sol */
  get bare(): boolean {
    return (
      this.state === "fallen" || this.state === "flee" || this.state === "dead"
    );
  }

  /** On peut toucher son cœur, là, maintenant */
  open(now: number): boolean {
    return (
      this.hp > 0 &&
      (this.state === "fallen" || this.state === "flee") &&
      now >= this.hurtAt + HEART_SHUT &&
      now >= this.since + FALL_SHOW * 0.4
    );
  }

  weak(now: number): boolean {
    return this.open(now);
  }

  /** On voit d'aussi loin autour du kart (px) ; Infinity : ciel clair */
  sight(): number {
    if (this.storm < 0.02) {
      return Infinity;
    }
    return (STORM_SIGHT + this.litFires() * FIRE_SIGHT) / this.storm ** 1.6;
  }

  /** La lueur de son cœur (0..1) : à travers l'armure, elle enfle quand il vise */
  glow(now: number): number {
    if (this.bare) {
      return this.open(now) ? 1 : 0.45;
    }
    if (this.state === "aim") {
      return 0.45 + 0.55 * this.progress(now);
    }
    return this.state === "charge" ? 1 : 0.35;
  }

  // ---- Ce que les objets en voient ----

  target(): BossTarget | null {
    const now = this.last;
    return this.open(now)
      ? { x: this.heart.x, y: this.heart.y, z: 11, radius: 12 }
      : null;
  }

  weakTargets(now: number): BossTarget[] {
    const at = this.open(now) ? this.target() : null;
    return at ? [{ ...at, z: 20 }] : [];
  }

  reached(x: number, y: number, radius: number): boolean {
    const at = this.bare ? this.heart : this;
    const r = this.bare ? 11 : COLOSSE_RADIUS;
    return Math.hypot(x - at.x, y - at.y) < radius + r;
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    if (this.bare) {
      return (
        Math.hypot(x - this.heart.x, y - this.heart.y, z - 11) < 11 + radius
      );
    }
    return (
      z < COLOSSE_TALL + radius &&
      Math.hypot(x - this.x, y - this.y) < COLOSSE_RADIUS + radius
    );
  }

  /** Un objet : sur son cœur au sol seulement */
  struckBy(_kind: "missile" | "rock", now: number): boolean {
    if (!this.open(now)) {
      return false;
    }
    this.wound(now);
    return true;
  }

  powers() {
    return COLOSSE_POWERS;
  }

  anchor(): (Point & { z: number }) | null {
    return this.bare
      ? { x: this.heart.x, y: this.heart.y, z: 34 }
      : { x: this.x, y: this.y, z: COLOSSE_TALL + 10 };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  radarMarks(): BossRadarMarks {
    const at = this.bare ? this.heart : this;
    return {
      body: { x: at.x, y: at.y },
      warning: this.blocks[0]?.to ?? null,
      // (dans le blizzard : les feux à rallumer)
      others: this.stormy
        ? this.fires.filter((one) => !one.lit).map(({ x, y }) => ({ x, y }))
        : [],
    };
  }

  /** Ses rochers arrêtent le kart ; pris dedans, il en sort */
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
    this.nextTrail += waited;
    if (this.last >= 0) {
      this.last += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
    for (const block of this.blocks) {
      block.at += waited;
      block.lands += waited;
    }
    for (const slide of this.slides) {
      slide.from += waited;
      slide.at += waited;
    }
    for (const rock of this.rocks) {
      rock.back += rock.back > 0 ? waited : 0;
      rock.up += waited;
    }
    for (const fire of this.fires) {
      fire.since += waited;
    }
    this.frost.shift(waited);
  }

  // ---- Un pas ----

  tick(now: number, prey: BossPrey): ColosseEvents {
    const events: ColosseEvents = {
      heavy: false,
      rock: false,
      died: false,
      push: null,
      knock: null,
      slip: false,
      scored: false,
      stepped: false,
      lifted: false,
      threw: false,
      smashed: null,
      slid: false,
      shattered: null,
      pounded: false,
      aimed: false,
      charged: false,
      skidded: false,
      crashed: null,
      hurt: null,
      rebuilding: false,
      rebuilt: false,
      howled: false,
      lit: null,
      cleared: false,
      fled: false,
      regrown: null,
      phaseUp: false,
    };
    const dt = this.last < 0 ? TICK : Math.min(100, now - this.last);
    this.last = now;
    this.easeStorm(dt);
    this.frost.tick(now);
    if (this.state === "dead") {
      return events;
    }
    if (this.hp <= 0) {
      this.die(now, events);
      return events;
    }
    const speed = Math.hypot(prey.vx, prey.vy);
    this.pace += (speed - this.pace) * (speed > this.pace ? 0.04 : 0.004);
    this.fall(now, prey, events);
    this.skate(now, dt, prey, events);
    this.kindle(now, prey, events);
    this.regrow(now, prey, events);
    this.act(now, dt, prey, events);
    this.ram(now, prey, events);
    this.lean(now, prey, events);
    events.slip =
      !this.lendsStuds &&
      !prey.airborne &&
      this.frost.icy(prey.x, prey.y, now);
    events.grip = FROST_GRIP;
    return events;
  }

  private act(now: number, dt: number, prey: BossPrey, events: ColosseEvents) {
    const done = now >= this.until;
    const info = this.phaseInfo;
    switch (this.state) {
      case "wait": {
        this.look(prey, dt, 0.0028);
        if (done) {
          this.next(now, prey, events);
        }
        break;
      }
      case "walk": {
        this.walk(dt, prey, events);
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "lift": {
        this.look(prey, dt, 0.0034);
        if (done) {
          this.launch(now, prey, info.blocks);
          events.threw = true;
          this.enter("throw", now, THROW_REST);
        }
        break;
      }
      case "throw": {
        if (done) {
          this.rest(now);
        }
        break;
      }
      case "slide": {
        // (il vise, puis son cap est figé ; le couloir ne bouge plus)
        const left = this.until - now;
        if (left > SLIDE_LOCK) {
          this.look(prey, dt, 0.005);
          for (const [k, slide] of this.slides.entries()) {
            this.lane(slide, k);
          }
        }
        if (done) {
          events.slid = true;
          this.rest(now);
        }
        break;
      }
      case "pound": {
        if (this.progress(now) < 0.6) {
          this.look(prey, dt, 0.003);
        }
        if (done) {
          this.pound(now, prey, events);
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
      case "skid": {
        if (done) {
          if (--this.chain > 0) {
            this.startAim(now, info.aim * 0.86, events);
          } else {
            this.rest(now);
          }
        }
        break;
      }
      case "fallen": {
        const near = apart(prey, this.heart) < 90 && this.open(now);
        if (this.falls >= HITS_A_FALL || this.phase !== this.shownPhase) {
          if (now >= this.hurtAt + 700) {
            this.rebuild(now, events);
          }
        } else if (done && !(near && now < this.until + LAST_CHANCE)) {
          this.rebuild(now, events);
        }
        break;
      }
      case "flee": {
        this.flee(now, dt, prey);
        if (this.falls > 0 ? now >= this.hurtAt + 500 : done) {
          this.rebuild(now, events);
        }
        break;
      }
      case "rebuild": {
        if (done) {
          this.stand(now, prey, events);
        }
        break;
      }
      case "howl":
      case "phase": {
        this.look(prey, dt, 0.002);
        if (done) {
          this.rest(now);
        }
        break;
      }
    }
  }

  private enter(state: ColosseState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
  }

  private rest(now: number) {
    this.enter("wait", now, this.phaseInfo.wait);
  }

  private next(now: number, prey: BossPrey, events: ColosseEvents) {
    // (la phase changée par le débogage)
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
      return;
    }
    const { cycle, slides, aim, chain } = this.phaseInfo;
    switch (cycle[this.step++ % cycle.length]) {
      case "walk": {
        this.enter("walk", now, WALK_TIME);
        break;
      }
      case "throw": {
        this.enter("lift", now, LIFT_TIME);
        this.tell("blocks", now);
        events.lifted = true;
        break;
      }
      case "slide": {
        this.enter("slide", now, SLIDE_WARN);
        this.slides.length = 0;
        for (let k = 0; k < slides; k++) {
          const slide: SlidBlock = {
            x: this.x,
            y: this.y,
            way: this.facing,
            long: 0,
            from: now,
            at: now + SLIDE_WARN,
            gone: 0,
            spent: false,
          };
          this.slides.push(slide);
          this.lane(slide, k);
        }
        this.tell("slide", now);
        events.lifted = true;
        break;
      }
      case "pound": {
        this.enter("pound", now, POUND_TIME);
        this.tell("frost", now);
        break;
      }
      case "charge": {
        // (loin du kart collé à lui : il recule d'abord un peu en marchant)
        this.chain = chain;
        this.startAim(now, aim, events);
        break;
      }
    }
  }

  // ---- Ses pas ----

  private walk(dt: number, prey: BossPrey, events: ColosseEvents) {
    this.look(prey, dt, 0.0024);
    if (apart(prey, this) < 95) {
      return;
    }
    const go = WALK_SPEED * dt;
    this.x += Math.sin(this.facing) * go;
    this.y += Math.cos(this.facing) * go;
    this.walked += go;
    this.keepClear();
    if (Math.floor(this.walked / 24) !== this.strides) {
      this.strides = Math.floor(this.walked / 24);
      events.stepped = true;
    }
  }

  /** Jamais dans un rocher debout, ni contre le bord */
  private keepClear() {
    for (const rock of this.rocks) {
      const d = apart(this, rock);
      const least = ROCK_RADIUS + COLOSSE_RADIUS + 6;
      if (rock.back === 0 && d < least) {
        const k = least / Math.max(d, 0.01);
        this.x = rock.x + (this.x - rock.x) * k;
        this.y = rock.y + (this.y - rock.y) * k;
      }
    }
    const kept = keepInside(this, this.arena, 60);
    this.x = kept.x;
    this.y = kept.y;
  }

  // ---- Les blocs lancés ----

  /** Le premier là où sera le kart, les autres autour, assez loin pour passer entre */
  private launch(now: number, prey: BossPrey, count: number) {
    const first = keepInside(
      this.ahead(prey, (BLOCK_FLIGHT / TICK) * 0.94),
      this.arena,
      BLOCK_RADIUS
    );
    const spots: Point[] = [first];
    for (let tries = 0; spots.length < count && tries < 40; tries++) {
      const a = this.random() * Math.PI * 2;
      const away = 2 * BLOCK_RADIUS + 28 + this.random() * 60;
      const spot = keepInside(
        { x: first.x + Math.sin(a) * away, y: first.y + Math.cos(a) * away },
        this.arena,
        BLOCK_RADIUS
      );
      if (spots.every((one) => apart(one, spot) > 2 * BLOCK_RADIUS + 26)) {
        spots.push(spot);
      }
    }
    for (const [k, to] of spots.entries()) {
      const at = now + k * 90;
      this.blocks.push({
        from: { x: this.x, y: this.y },
        to,
        at,
        lands: at + BLOCK_FLIGHT,
      });
    }
  }

  private fall(now: number, prey: BossPrey, events: ColosseEvents) {
    for (let k = this.blocks.length - 1; k >= 0; k--) {
      const { to, lands } = this.blocks[k];
      if (now < lands) {
        continue;
      }
      this.blocks.splice(k, 1);
      events.smashed = to;
      if (!prey.airborne && apart(prey, to) < BLOCK_RADIUS) {
        events.rock = true;
      }
      if (this.shownPhase !== 2) {
        this.frost.add(to, BLOCK_FROST, now, 180, this.phaseInfo.stay);
      }
    }
  }

  // ---- Les blocs glissés ----

  /** Le couloir du k-ième bloc : devant lui, en éventail, jusqu'au bord ou un rocher */
  private lane(slide: SlidBlock, k: number) {
    const turn = k === 0 ? 0 : k % 2 ? SLIDE_FAN : -SLIDE_FAN;
    slide.way = wrap(this.facing + turn);
    const reach = COLOSSE_RADIUS + 8;
    slide.x = this.x + Math.sin(slide.way) * reach;
    slide.y = this.y + Math.cos(slide.way) * reach;
    const sin = Math.sin(slide.way);
    const cos = Math.cos(slide.way);
    const dx = slide.x - this.arena.x;
    const dy = slide.y - this.arena.y;
    const along = dx * sin + dy * cos;
    const most = this.arena.radius - 10;
    slide.long = Math.max(
      0,
      -along +
        Math.sqrt(
          Math.max(0, along * along - (dx * dx + dy * dy - most * most))
        )
    );
    for (const rock of this.rocks) {
      const ahead = (rock.x - slide.x) * sin + (rock.y - slide.y) * cos;
      const side = Math.abs((rock.x - slide.x) * cos - (rock.y - slide.y) * sin);
      if (rock.back === 0 && ahead > 0 && side < ROCK_RADIUS + SLIDE_HALF - 3) {
        slide.long = Math.min(slide.long, Math.max(0, ahead - ROCK_RADIUS - 6));
      }
    }
  }

  private skate(
    now: number,
    dt: number,
    prey: BossPrey,
    events: ColosseEvents
  ) {
    for (let k = this.slides.length - 1; k >= 0; k--) {
      const slide = this.slides[k];
      if (now < slide.at) {
        continue;
      }
      const before = slide.gone;
      slide.gone = Math.min(slide.long, before + SLIDE_SPEED * dt);
      const sin = Math.sin(slide.way);
      const cos = Math.cos(slide.way);
      const rx = prey.x - slide.x;
      const ry = prey.y - slide.y;
      const ahead = rx * sin + ry * cos;
      if (
        !slide.spent &&
        !prey.airborne &&
        ahead > before - SLIDE_HALF &&
        ahead < slide.gone + SLIDE_HALF &&
        Math.abs(rx * cos - ry * sin) < SLIDE_HALF + 3
      ) {
        slide.spent = true;
        events.rock = true;
        events.knock = { x: sin * 26, y: cos * 26 };
      }
      if (slide.gone >= slide.long) {
        const at = {
          x: slide.x + sin * slide.long,
          y: slide.y + cos * slide.long,
        };
        events.shattered = at;
        this.slides.splice(k, 1);
        this.frost.add(
          keepInside(at, this.arena, 34),
          22,
          now,
          150,
          this.phaseInfo.stay * 0.6
        );
      }
    }
  }

  // ---- Les poings au sol, le verglas ----

  private pound(now: number, prey: BossPrey, events: ColosseEvents) {
    events.pounded = true;
    const front = this.fists();
    if (!prey.airborne && apart(prey, front) < POUND_RADIUS) {
      events.heavy = true;
      const d = apart(prey, this) || 1;
      events.knock = {
        x: ((prey.x - this.x) / d) * 40,
        y: ((prey.y - this.y) / d) * 40,
      };
    }
    const { plates, stay } = this.phaseInfo;
    let laid = 0;
    // (une devant le kart, les autres au hasard, des grandes aux petites)
    const first = this.ahead(prey, 70);
    if (this.frost.add(first, 44, now, FROST_WARN, stay)) {
      laid++;
    }
    for (let tries = 0; laid < plates && tries < 90; tries++) {
      const a = this.random() * Math.PI * 2;
      const away = Math.sqrt(this.random()) * (this.arena.radius - 50);
      const r = 62 - 26 * (tries / 90) - 10 * this.random();
      const spot = {
        x: this.arena.x + Math.sin(a) * away,
        y: this.arena.y + Math.cos(a) * away,
      };
      if (this.frost.add(spot, r, now, FROST_WARN + laid * 70, stay)) {
        laid++;
      }
    }
  }

  /** Où ses poings s'abattent */
  fists(): Point {
    return {
      x: this.x + Math.sin(this.facing) * 34,
      y: this.y + Math.cos(this.facing) * 34,
    };
  }

  // ---- Sa charge ----

  private startAim(now: number, time: number, events: ColosseEvents) {
    this.enter("aim", now, time);
    this.run = null;
    this.aims++;
    events.aimed = true;
    this.tell(this.aims > 3 && this.falls === 0 ? "missed" : "charge", now);
  }

  private aim(now: number, dt: number, prey: BossPrey, events: ColosseEvents) {
    if (this.until - now > CHARGE_LOCK) {
      this.look(prey, dt, 0.0075);
      return;
    }
    this.run ??= chargeRun(this, this.facing, this.rocks, this.arena);
    if (now >= this.until) {
      this.struckThisRun = false;
      this.enter("charge", now, this.run.long / CHARGE_SPEED);
      events.charged = true;
    }
  }

  /** Où ira sa charge s'il partait maintenant (le couloir au sol) */
  course(): Run {
    return (
      this.run ?? chargeRun(this, this.facing, this.rocks, this.arena)
    );
  }

  private charge(now: number, prey: BossPrey, events: ColosseEvents) {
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
    if (Math.floor(this.walked / 40) !== this.strides) {
      this.strides = Math.floor(this.walked / 40);
      events.stepped = true;
    }
    if (
      !this.struckThisRun &&
      !prey.airborne &&
      apart(prey, this) < CHARGE_HALF + 3
    ) {
      this.struckThisRun = true;
      events.heavy = true;
      // (jeté de côté, hors de son chemin)
      const side =
        (prey.x - this.x) * Math.cos(run.way) -
          (prey.y - this.y) * Math.sin(run.way) >=
        0
          ? 1
          : -1;
      events.knock = {
        x: Math.cos(run.way) * side * 46 + Math.sin(run.way) * 16,
        y: -Math.sin(run.way) * side * 46 + Math.cos(run.way) * 16,
      };
    }
    if (gone < run.long) {
      return;
    }
    this.run = null;
    if (run.rock) {
      this.crash(run, run.rock, now, events);
      return;
    }
    events.skidded = true;
    this.enter("skid", now, SKID_TIME);
  }

  /** Dans le rocher : son armure éclate, il s'écroule, son cœur roule derrière lui */
  private crash(
    run: Run,
    rock: ColosseRock,
    now: number,
    events: ColosseEvents
  ) {
    rock.back = now + ROCK_AGAIN;
    events.crashed = { x: rock.x, y: rock.y };
    this.fell.x = this.x;
    this.fell.y = this.y;
    this.fell.way = run.way;
    const at = keepInside(
      {
        x: this.x - Math.sin(run.way) * HEART_BACK,
        y: this.y - Math.cos(run.way) * HEART_BACK,
      },
      this.arena,
      40
    );
    this.heart.x = at.x;
    this.heart.y = at.y;
    this.falls = 0;
    this.chain = 0;
    this.slides.length = 0;
    this.hurtAt = -Infinity;
    if (this.shownPhase === 3) {
      this.heart.facing = wrap(run.way + Math.PI);
      this.enter("flee", now, FLEE_TIME);
      this.nextTrail = now + 200;
      this.tell("flee", now);
      events.fled = true;
    } else {
      this.enter("fallen", now, this.phaseInfo.fallen);
      this.tell("heart", now);
    }
  }

  // ---- Son cœur ----

  /** Le kart fonce dans son cœur */
  private ram(now: number, prey: BossPrey, events: ColosseEvents) {
    if (
      this.open(now) &&
      !prey.airborne &&
      this.hitsLeft() &&
      apart(prey, this.heart) < HEART_REACH
    ) {
      this.wound(now);
      events.scored = true;
      const d = apart(prey, this.heart) || 1;
      // (il rebondit dessus)
      this.recoil.x = ((prey.x - this.heart.x) / d) * 6.4;
      this.recoil.y = ((prey.y - this.heart.y) / d) * 6.4;
    }
    if (this.hurtAt === now) {
      events.hurt = { x: this.heart.x, y: this.heart.y };
    }
    if (Math.abs(this.recoil.x) + Math.abs(this.recoil.y) > 0.2) {
      this.shove(events, this.recoil.x, this.recoil.y);
      this.recoil.x *= 0.88;
      this.recoil.y *= 0.88;
    }
  }

  private hitsLeft(): boolean {
    return (
      this.phase === this.shownPhase &&
      this.falls < (this.shownPhase === 3 ? 1 : HITS_A_FALL)
    );
  }

  private wound(now: number) {
    if (!this.hitsLeft()) {
      return;
    }
    this.hp--;
    this.falls++;
    this.hurtAt = now;
  }

  /** Il file loin du kart, sur sa propre glace, et s'essouffle */
  private flee(now: number, dt: number, prey: BossPrey) {
    const { heart, arena } = this;
    if (this.falls > 0) {
      return;
    }
    const t = this.progress(now);
    const pace =
      Math.min(2.8, Math.max(1.1, this.pace)) *
      (FLEE_PACE + (FLEE_TIRED - FLEE_PACE) * share(t * 1.25 - 0.15)) *
      share((now - this.since) / 600);
    let want =
      Math.atan2(heart.x - prey.x, heart.y - prey.y) +
      Math.sin((now - this.since) / 620) * 0.6;
    const ox = arena.x - heart.x;
    const oy = arena.y - heart.y;
    const out = Math.hypot(ox, oy) / (arena.radius - 30);
    // (près du bord, il revire : le long du bord, du côté où il allait)
    if (out > 0.68) {
      const home = Math.atan2(ox, oy);
      const side = wrap(heart.facing - home) >= 0 ? 1 : -1;
      want = home + side * (1.4 - Math.min(1.15, (out - 0.68) * 4));
    }
    // (il contourne les rochers)
    for (const rock of this.rocks) {
      const d = apart(rock, heart);
      if (rock.back > 0 || d > 80) {
        continue;
      }
      const to = Math.atan2(rock.x - heart.x, rock.y - heart.y);
      const off = wrap(want - to);
      const wide = Math.asin(Math.min(1, (ROCK_RADIUS + 12) / Math.max(d, 1)));
      if (Math.abs(off) < wide) {
        want = to + (off >= 0 ? wide : -wide);
      }
    }
    const most = 0.0062 * dt;
    const turn = wrap(want - heart.facing);
    heart.facing = wrap(
      heart.facing + Math.max(-most, Math.min(most, turn))
    );
    const go = (pace * dt) / TICK;
    heart.x += Math.sin(heart.facing) * go;
    heart.y += Math.cos(heart.facing) * go;
    this.heartClear();
    if (now >= this.nextTrail) {
      this.nextTrail = now + TRAIL_EVERY;
      this.frost.add(
        { x: heart.x, y: heart.y },
        TRAIL_RADIUS,
        now,
        120,
        TRAIL_STAY,
        -14
      );
    }
  }

  private heartClear() {
    const { heart } = this;
    for (const rock of this.rocks) {
      const d = apart(heart, rock);
      const least = ROCK_RADIUS + 10;
      if (rock.back === 0 && d < least) {
        const k = least / Math.max(d, 0.01);
        heart.x = rock.x + (heart.x - rock.x) * k;
        heart.y = rock.y + (heart.y - rock.y) * k;
      }
    }
    const kept = keepInside(heart, this.arena, 26);
    heart.x = kept.x;
    heart.y = kept.y;
  }

  // ---- Il se reconstruit ----

  private rebuild(now: number, events: ColosseEvents) {
    this.enter("rebuild", now, REBUILD_TIME);
    // (ses morceaux reviennent à son cœur : il se relève là)
    this.x = this.heart.x;
    this.y = this.heart.y;
    this.keepClear();
    this.facing = wrap(this.fell.way + Math.PI);
    events.rebuilding = true;
  }

  private stand(now: number, prey: BossPrey, events: ColosseEvents) {
    events.rebuilt = true;
    const d = apart(prey, this) || 1;
    if (d < GUST_REACH) {
      this.recoil.x = ((prey.x - this.x) / d) * 7;
      this.recoil.y = ((prey.y - this.y) / d) * 7;
    }
    if (this.phase !== this.shownPhase) {
      this.changePhase(now, events);
    } else if (this.shownPhase === 2) {
      this.howl(now, events);
    } else {
      this.rest(now);
    }
  }

  private changePhase(now: number, events: ColosseEvents) {
    this.shownPhase = this.phase;
    this.step = 0;
    this.aims = 0;
    this.clearAir();
    events.phaseUp = true;
    this.stormy = false;
    if (this.shownPhase === 2) {
      this.frost.melt(now, 1200);
      this.howl(now, events);
      return;
    }
    this.enter("phase", now, PHASE_PAUSE);
    for (const fire of this.fires) {
      if (!fire.lit) {
        fire.lit = true;
        fire.since = now;
      }
    }
    if (this.shownPhase === 3) {
      this.tell("studs", now);
    }
  }

  private clearAir() {
    this.blocks.length = 0;
    this.slides.length = 0;
    this.run = null;
    this.chain = 0;
  }

  // ---- Le blizzard, les feux ----

  private howl(now: number, events: ColosseEvents) {
    this.enter("howl", now, HOWL_TIME);
    this.stormy = true;
    events.howled = true;
    for (const fire of this.fires) {
      fire.lit = false;
      fire.since = now;
    }
    this.tell("storm", now);
  }

  /** Combien de feux brûlent */
  litFires(): number {
    let lit = 0;
    for (const fire of this.fires) {
      lit += fire.lit ? 1 : 0;
    }
    return lit;
  }

  private easeStorm(dt: number) {
    const goal = this.stormy && this.hp > 0 ? 1 : 0;
    // (il se lève en deux secondes, retombe en une)
    const most = dt / (goal ? 2000 : 1000);
    this.storm += Math.max(-most, Math.min(most, goal - this.storm));
  }

  /** Le kart passe tout près d'un feu mort : il repart */
  private kindle(now: number, prey: BossPrey, events: ColosseEvents) {
    if (!this.stormy) {
      return;
    }
    for (const fire of this.fires) {
      if (
        !fire.lit &&
        now > fire.since + HOWL_TIME * 0.5 &&
        apart(prey, fire) < FIRE_REACH
      ) {
        fire.lit = true;
        fire.since = now;
        events.lit = { x: fire.x, y: fire.y };
      }
    }
    if (this.litFires() >= FIRES_NEEDED) {
      this.stormy = false;
      events.cleared = true;
      this.tell("clear", now);
    }
  }

  // ---- Ses rochers ----

  private regrow(now: number, prey: BossPrey, events: ColosseEvents) {
    let up = 0;
    for (const rock of this.rocks) {
      up += rock.back === 0 ? 1 : 0;
    }
    for (const rock of this.rocks) {
      if (rock.back === 0) {
        continue;
      }
      const due =
        now >= rock.back || (up < ROCKS_LEFT && now > rock.back - 7000);
      // (jamais sous le kart, ni sous lui, ni sur son cœur)
      if (
        due &&
        apart(prey, rock) > 58 &&
        apart(this, rock) > ROCK_RADIUS + COLOSSE_RADIUS + 12 &&
        !(this.bare && apart(this.heart, rock) < 60) &&
        this.state !== "aim" &&
        this.state !== "charge"
      ) {
        rock.back = 0;
        rock.up = now;
        events.regrown = { x: rock.x, y: rock.y };
        return;
      }
    }
  }

  // ---- Battu ----

  private die(now: number, events: ColosseEvents) {
    this.enter("dead", now, DEATH_TIME);
    this.clearAir();
    this.stormy = false;
    this.frost.melt(now, 1500);
    for (const fire of this.fires) {
      fire.lit = true;
    }
    events.died = true;
  }

  // ---- Le reste ----

  /** Contre lui : repoussé doucement, sans mal */
  private lean(now: number, prey: BossPrey, events: ColosseEvents) {
    if (this.bare || prey.airborne || this.state === "charge") {
      return;
    }
    // (il se relève : la place prise peu à peu)
    const wide =
      (this.state === "rebuild" ? this.progress(now) : 1) * COLOSSE_RADIUS;
    const d = apart(prey, this) || 1;
    const inside = wide + 4 - d;
    if (inside > 0) {
      const out = Math.min(3.4, inside * 0.5 + 0.8);
      this.shove(
        events,
        ((prey.x - this.x) / d) * out,
        ((prey.y - this.y) / d) * out
      );
    }
  }

  private shove(events: ColosseEvents, x: number, y: number) {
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

  private tell(key: keyof typeof COLOSSE_BUBBLES, now: number) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.help = { text: COLOSSE_BUBBLES[key], until: now + BUBBLE_SHOWN };
  }
}
