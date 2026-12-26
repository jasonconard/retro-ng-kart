import type { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import {
  BossAimer,
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import { NEON_BUBBLES, NeonLine } from "./dj-neon-lines";
import { CUE_TIME, EARLY, LATE } from "./ground-wave";
import { BAR, NeonBeat } from "./neon-beat";
import { Figure, drawFigure, goldTiles } from "./neon-patterns";
import {
  BOOTH,
  PLUGS,
  SIDE,
  SPEAKERS,
  SPEAKER_RADIUS,
  TILE,
  TILES,
  tileAt,
} from "./neon-stage";

/**
 * DJ Néon (le boss de Retro City), pur : aucun dessin (dj-neon-view.ts dessine ce qu'il
 * dit), testé dans dj-neon.spec.ts et dj-neon-sim.spec.ts.
 *
 * Une image de lumière derrière sa platine, au milieu de sa scène (neon-stage.ts). Tout
 * joue sur une horloge musicale (neon-beat.ts), un peu plus vite à chaque phase :
 *
 * 1. « Le morceau » : des dalles virent au rouge pendant une mesure et claquent au temps
 *    fort. Être à ce moment sur une dalle dorée lui vole le rythme.
 * 2. « La coupure » : assez de rythme volé, les prises de ses enceintes tombent sur la
 *    piste. On fonce dedans, l'une après l'autre ; trop lent, il rebranche les autres.
 * 3. « L'image brouillée » : toutes ses enceintes muettes, il quitte sa platine, haché :
 *    c'est là, et là seulement, qu'on le touche : deux coups, et la phase est finie.
 *
 * Phase 2 : des vinyles géants roulent d'un bord à l'autre (leur ligne s'allume avant).
 * Phase 3 : deux lasers tournent autour de la platine (on les saute, ou on les laisse
 * passer dans leur trou, un anneau vert au sol). Phase 4 : tout, au tempo le plus vif.
 *
 * Distances en px depuis le milieu de l'arène ; les temps en temps de musique (« beats »).
 */

/** Deux coups par phase, une seule fois brouillé (le joueur : « trois, c'est trop long ») */
export const NEON_HP = 8;
export const NEON_NOTCHES: readonly number[] = [3 / 4, 1 / 2, 1 / 4];

/** Sa taille (px), son corps pour le kart, pour les objets */
export const NEON_TALL = 62;
export const NEON_REACH = 27;
const NEON_BODY = 17;

export interface NeonPhase {
  bpm: number;
  /** Les dalles dorées à prendre avant la coupure ; combien on en propose */
  need: number;
  golds: number;
  /** Les prises à arracher, le temps qu'on a (temps de musique) */
  plugs: number;
  cut: number;
  /** Le temps où on peut le toucher */
  blur: number;
  /** Ses figures, dans l'ordre : dalles, dalles et vinyles (1 ou 2), lasers */
  cycle: readonly NeonMove[];
}

export type NeonMove = "tiles" | "vinyl" | "vinyls" | "lasers";

export const NEON_PHASES: readonly NeonPhase[] = [
  {
    bpm: 100,
    need: 3,
    golds: 2,
    plugs: 2,
    cut: 40,
    blur: 14,
    cycle: ["tiles"],
  },
  {
    bpm: 112,
    need: 3,
    golds: 2,
    plugs: 3,
    cut: 48,
    blur: 16,
    cycle: ["vinyl", "tiles", "vinyl"],
  },
  {
    bpm: 122,
    need: 4,
    golds: 1,
    plugs: 3,
    cut: 48,
    blur: 17,
    cycle: ["lasers", "tiles"],
  },
  {
    bpm: 132,
    need: 4,
    golds: 1,
    plugs: 4,
    cut: 64,
    blur: 18,
    cycle: ["vinyls", "lasers", "tiles"],
  },
];

/** Tant de dorées manquées de suite : il monte le son, un vinyle à chaque figure */
const LOUD = 3;

/**
 * Les dalles : une mesure d'annonce, puis elles claquent et brûlent presque un temps
 * entier. À un demi-temps, on les traversait sans rien éviter et on gagnait sept fois sur
 * dix : c'est là que se joue le combat, pas dans la vie du joueur
 */
export const WARN = BAR;
export const ZAP = 0.9;
/** Une dalle dorée compte à tant du temps fort, avant ou après (temps) */
export const GOLD_EASE = 0.45;
/** Le kart va jusque-là pendant l'annonce, en 200cc (px par ms), le temps de réagir */
const KART_PACE = 0.125;
const REACT = 450;

/** Un vinyle géant : son rayon, sa ligne (demi-largeur), sa traversée (temps) */
export const VINYL_RADIUS = 33;
export const VINYL_LANE = 23;
const VINYL_HIT = { along: 24, across: 20 };
export const VINYL_FROM = 356;
export const VINYL_TIME = 7;

/** Les lasers : leur hauteur, leur demi-largeur, leur tour (rad par temps) */
export const LASER_Z = 7;
const LASER_HALF = 5;
export const LASER_TURN = 0.29;
/**
 * Ils tournent si longtemps (temps) ; leur trou, le même pour les deux : un des deux
 * anneaux, vert au sol (px depuis la platine)
 */
export const LASER_TIME = 2 * BAR;
export const LASER_GAPS: readonly (readonly [number, number])[] = [
  [88, 164],
  [180, 256],
];
export const LASER_END = 304;
/** Le trou, vu d'un kart : un peu moins large (px) */
const GAP_EDGE = 4;

/** Une prise : à moins de tant (px), assez vite (px par pas) */
export const PLUG_REACH = 20;
const PLUG_PACE = 0.7;

/** Brouillé : à cette distance de la platine, loin du kart, il dérive (px par temps) */
const BLUR_AWAY = 158;
const BLUR_FLEE = 13;
/** Touché : il saute ailleurs ; il reste au moins si longtemps (temps) */
const BLUR_LEAST = 9;
const BLUR_HITS = 2;
/** Le temps qu'il lui faut pour reparaître : intouchable (temps) */
export const BLINK = 0.8;

/** Le morceau commence après tant de temps ; l'entracte entre deux phases */
const INTRO = BAR;
export const SWITCH = 2 * BAR;
export const NEON_DEATH = 2400;
const BUBBLE_SHOWN = 4000;

/** Ses caisses : des objets courants, jamais nécessaires */
export const NEON_POWERS: readonly { power: PowerId; weight: number }[] = [
  { power: "shield", weight: 45 },
  { power: "carrot", weight: 35 },
  { power: "missile", weight: 20 },
];

export type NeonState = "intro" | "show" | "cut" | "blur" | "switch" | "dead";

/** Ce qui claque au prochain temps fort */
export interface NeonFloor {
  /** Annoncées à ce temps, elles claquent à celui-là */
  from: number;
  at: number;
  red: readonly boolean[];
  gold: number[];
  /** Déjà claquées ; la dorée prise */
  done: boolean;
  taken: number;
}

export interface NeonVinyl {
  /** Il roule vers l'est ou l'ouest (« x »), ou vers le nord ou le sud (« y ») */
  axis: "x" | "y";
  way: 1 | -1;
  /** Sa ligne (px), son annonce, son départ (temps) */
  lane: number;
  from: number;
  at: number;
  rolled: boolean;
}

export interface NeonLasers {
  from: number;
  /** Ils s'allument, s'éteignent (temps) */
  at: number;
  end: number;
  /** Leur départ (rad, x vers y), leur sens */
  angle: number;
  way: 1 | -1;
  /** Leur trou (LASER_GAPS) */
  gap: number;
  lit: boolean;
}

export interface NeonSpeaker extends Point {
  /** Débranchée */
  mute: boolean;
  /** Sa prise sur la piste (null : hors d'atteinte) */
  plug: Point | null;
  /** Quand elle a changé (temps) */
  since: number;
}

export interface NeonEvents extends BossEvents {
  /** Un temps fort du morceau */
  bar: boolean;
  warned: boolean;
  zapped: boolean;
  /** Une dorée prise : où ; manquées */
  gold: Point | null;
  missed: boolean;
  /** Les prises tombent ; l'une est arrachée : où ; il rebranche tout */
  plugged: boolean;
  unplugged: Point | null;
  rewired: boolean;
  /** Il se brouille ; touché : où ; il reparaît ailleurs ; il revient à sa platine */
  blurred: boolean;
  hurt: Point | null;
  blinked: Point | null;
  healed: boolean;
  vinylWarned: boolean;
  vinyl: Point | null;
  laserWarned: boolean;
  laserOn: boolean;
  laserOff: boolean;
  phaseUp: boolean;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class DjNeon implements BossFoe {
  hp = NEON_HP;
  readonly maxHp = NEON_HP;
  readonly phases = NEON_PHASES.length;
  readonly notches = NEON_NOTCHES;
  readonly beat: NeonBeat;
  state: NeonState = "intro";
  /** Le début, la fin de cet état (temps) */
  since = 0;
  until = INTRO;
  /** Son image : à sa platine, ou là où il erre, brouillé */
  x = 0;
  y = 0;
  /** Le rythme volé */
  groove = 0;
  floor: NeonFloor | null = null;
  /** Les dalles qui viennent de claquer (elles brûlent encore) */
  burnt: { red: readonly boolean[]; at: number } | null = null;
  readonly vinyls: NeonVinyl[] = [];
  lasers: NeonLasers | null = null;
  readonly speakers: NeonSpeaker[] = SPEAKERS.map(({ x, y }) => ({
    x,
    y,
    mute: false,
    plug: null,
    since: 0,
  }));
  hurtAt = -Infinity;
  /** Quand il a reparu ailleurs (temps) */
  blinkAt = -Infinity;
  /** Mort depuis (ms) */
  private deadAt = 0;

  private shownPhase = 0;
  private clock: number;
  private need: number;
  /** La figure en cours, sa mesure ; le début de la prochaine (temps) */
  private step = 0;
  private bars = 0;
  private nextBar = 0;
  private lastFigure: Figure | null = null;
  private cuts = 0;
  /** Les dorées manquées de suite */
  private lost = 0;
  private hits = 0;
  private hunted = -1;
  private knocks: { kind: "hit" | "plug"; k: number }[] = [];
  private prey: BossPrey = { x: 200, y: 0, vx: 0, vy: 0, airborne: false };
  private readonly told = new Set<NeonLine>();
  private help: { text: string; until: number } | null = null;

  constructor(
    readonly arena: Point & { radius: number; floor?: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.clock = start;
    this.beat = new NeonBeat(start, NEON_PHASES[0].bpm);
    this.need = NEON_PHASES[0].need;
    this.nextBar = INTRO;
  }

  // ---- Ce qu'on en voit ----

  get clockNow(): number {
    return this.clock;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Celle qu'il joue : le coup qui la finit en fait partie */
  get phaseShown(): number {
    return this.shownPhase;
  }

  get plan(): NeonPhase {
    return NEON_PHASES[this.shownPhase];
  }

  /** Le rythme volé, 0 à 1 */
  get stolen(): number {
    return Math.min(1, this.groove / this.need);
  }

  get needed(): number {
    return this.need;
  }

  deadFor(now: number): number {
    return this.state === "dead" ? now - this.deadAt : 0;
  }

  /** Un vinyle, là où il est (null : pas encore parti) */
  vinylAt(vinyl: NeonVinyl, now: number): Point | null {
    const t = (this.beat.at(now) - vinyl.at) / VINYL_TIME;
    if (t < 0) {
      return null;
    }
    const along = vinyl.way * (2 * t - 1) * VINYL_FROM;
    return vinyl.axis === "x"
      ? { x: along, y: vinyl.lane }
      : { x: vinyl.lane, y: along };
  }

  /** L'angle des lasers (rad, x vers y) ; ils attendent, immobiles, avant de tourner */
  laserAngle(lasers: NeonLasers, now: number): number {
    const turned = Math.max(0, this.beat.at(now) - lasers.at);
    return lasers.angle + lasers.way * LASER_TURN * turned;
  }

  // ---- Les objets ----

  private world(at: Point): Point {
    return { x: this.arena.x + at.x, y: this.arena.y + at.y };
  }

  /** Où viser : sur la scène, pas sur le toit dessous */
  private sight(at: Point, z: number, radius: number): BossTarget {
    return { ...this.world(at), z, radius, floor: this.arena.floor };
  }

  /** On peut le toucher */
  private open(): boolean {
    return (
      this.state === "blur" &&
      this.hits < BLUR_HITS &&
      this.beat.at(this.clock) >= this.blinkAt + BLINK
    );
  }

  private plugs(): { k: number; at: Point }[] {
    return this.state === "cut"
      ? this.speakers.flatMap(({ plug }, k) => (plug ? [{ k, at: plug }] : []))
      : [];
  }

  target(from?: BossAimer): BossTarget | null {
    if (this.open()) {
      return this.sight(this, 24, NEON_BODY);
    }
    let best: Point | null = null;
    let least = Infinity;
    for (const { at } of this.plugs()) {
      const spot = this.world(at);
      const away = from ? Math.hypot(spot.x - from.x, spot.y - from.y) : 0;
      if (away < least) {
        least = away;
        best = at;
      }
    }
    return best && this.sight(best, 8, 9);
  }

  weakTargets(): BossTarget[] {
    if (this.open()) {
      return [this.sight(this, 34, NEON_BODY)];
    }
    return this.plugs().map(({ at }) => this.sight(at, 12, 10));
  }

  weak(): boolean {
    return this.hp > 0 && (this.open() || this.plugs().length > 0);
  }

  reached(x: number, y: number, radius: number): boolean {
    return this.touching(x, y, 0, radius);
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    return this.touching(x, y, z, radius);
  }

  /** Ce qu'un objet touche là : lui, ou une prise */
  private touching(x: number, y: number, z: number, radius: number): boolean {
    const px = x - this.arena.x;
    const py = y - this.arena.y;
    if (this.open()) {
      this.hunted = -1;
      return (
        z < NEON_TALL &&
        Math.hypot(px - this.x, py - this.y) < NEON_BODY + radius
      );
    }
    const plug = this.plugs().find(
      ({ at }) => z < 26 && Math.hypot(px - at.x, py - at.y) < 9 + radius
    );
    this.hunted = plug?.k ?? -1;
    return !!plug;
  }

  struckBy(): boolean {
    if (this.hp <= 0) {
      return false;
    }
    if (this.open()) {
      // (compté au pas suivant, avec ses éclats)
      this.knocks.push({ kind: "hit", k: 0 });
      return true;
    }
    if (this.hunted >= 0 && this.speakers[this.hunted].plug) {
      this.knocks.push({ kind: "plug", k: this.hunted });
      return true;
    }
    return false;
  }

  powers() {
    return NEON_POWERS;
  }

  /** La platine et les enceintes : on n'y roule pas ; pris dedans, on en sort */
  solid(x: number, y: number, from?: Point): boolean {
    const px = x - this.arena.x;
    const py = y - this.arena.y;
    const into = (at: Point, radius: number): boolean => {
      const d = Math.hypot(px - at.x, py - at.y);
      return (
        d < radius &&
        !(
          from &&
          Math.hypot(
            from.x - this.arena.x - at.x,
            from.y - this.arena.y - at.y
          ) < d
        )
      );
    };
    return (
      into({ x: 0, y: 0 }, BOOTH) ||
      SPEAKERS.some((one) => into(one, SPEAKER_RADIUS))
    );
  }

  anchor(): (Point & { z: number; floor?: number }) | null {
    return this.hp > 0
      ? { ...this.world(this), z: NEON_TALL + 26, floor: this.arena.floor }
      : null;
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  radarMarks(now: number): BossRadarMarks {
    const vinyl = this.vinyls.find((one) => !one.rolled) ?? this.vinyls[0];
    const at = vinyl ? this.vinylAt(vinyl, now) : null;
    return {
      body: this.world(this),
      warning: at ? this.world(at) : null,
      others: this.plugs().map((plug) => this.world(plug.at)),
    };
  }

  private tell(id: NeonLine, now: number) {
    if (this.told.has(id)) {
      return;
    }
    this.told.add(id);
    this.help = { text: NEON_BUBBLES[id], until: now + BUBBLE_SHOWN };
  }

  // ---- Un pas ----

  shift(waited: number) {
    this.beat.shift(waited);
    this.clock += waited;
    this.hurtAt += waited;
    this.deadAt += waited;
    this.lifted += waited;
    this.stepped += waited;
    for (const k of [0, 1]) {
      this.crossed[k] += this.crossed[k] >= 0 ? waited : 0;
    }
    if (this.help) {
      this.help.until += waited;
    }
  }

  /** hubDebug : la phase recommencée proprement (sa vie posée par l'appelant) */
  restart(now = this.clock) {
    this.shownPhase = Math.min(this.phase, this.phases - 1);
    this.told.clear();
    this.knocks = [];
    this.tempo(now);
  }

  /** Le morceau change : son tempo, ses enceintes rebranchées */
  private tempo(now: number) {
    this.quiet();
    this.beat.change(now, this.plan.bpm);
    this.state = "switch";
    this.since = 0;
    this.until = SWITCH;
    this.blinkAt = -Infinity;
    this.need = this.plan.need;
    this.groove = 0;
    this.step = 0;
    this.home();
    for (const speaker of this.speakers) {
      speaker.mute = false;
      speaker.plug = null;
      speaker.since = 0;
    }
  }

  /** Plus rien ne menace */
  private quiet() {
    this.floor = null;
    this.burnt = null;
    this.vinyls.length = 0;
    this.lasers = null;
    this.bars = 0;
  }

  private home() {
    this.x = this.y = 0;
  }

  tick(now: number, mapPrey: BossPrey): NeonEvents {
    const prey: BossPrey = {
      ...mapPrey,
      x: mapPrey.x - this.arena.x,
      y: mapPrey.y - this.arena.y,
    };
    this.prey = prey;
    const before = this.beat.at(this.clock);
    this.stepped = this.clock;
    this.clock = now;
    const at = this.beat.at(now);
    const events: NeonEvents = {
      heavy: false,
      rock: false,
      died: false,
      bar: at >= 0 && Math.floor(at / BAR) > Math.floor(before / BAR),
      warned: false,
      zapped: false,
      gold: null,
      missed: false,
      plugged: false,
      unplugged: null,
      rewired: false,
      blurred: false,
      hurt: null,
      blinked: null,
      healed: false,
      vinylWarned: false,
      vinyl: null,
      laserWarned: false,
      laserOn: false,
      laserOff: false,
      phaseUp: false,
    };
    if (this.state === "dead") {
      return events;
    }
    const knocks = this.knocks;
    this.knocks = [];
    for (const { kind, k } of knocks) {
      if (kind === "hit" && this.open()) {
        this.hit(now, at, events);
      } else if (kind === "plug") {
        this.unplug(k, now, at, events);
      }
    }
    if (this.hp <= 0) {
      return events;
    }
    switch (this.state) {
      case "intro":
      case "switch": {
        if (at >= this.until) {
          if (this.shownPhase === 3) {
            this.tell("last", now);
          }
          this.play("show", at);
        }
        break;
      }
      case "show": {
        if (this.groove >= this.need && at >= this.nextBar && !this.busy()) {
          this.cut(now, at, events);
        }
        break;
      }
      case "cut": {
        this.cutting(now, at, prey, events);
        break;
      }
      case "blur": {
        this.blurring(now, at, before, prey, events);
        break;
      }
    }
    if ((this.state === "show" || this.state === "cut") && at >= this.nextBar) {
      this.bar(now, at, events);
    }
    this.tiles(now, at, prey, events);
    this.rolling(now, at, prey, events);
    this.beams(now, at, prey, events);
    return events;
  }

  /** Le morceau reprend à la prochaine mesure */
  private play(state: "show" | "cut", at: number) {
    this.state = state;
    this.since = at;
    this.bars = 0;
    this.nextBar = Math.ceil(at / BAR - 1e-6) * BAR;
  }

  /** Une figure est en cours : on la laisse finir */
  private busy(): boolean {
    return this.bars > 0;
  }

  // ---- Les mesures ----

  /** Une mesure commence : la suite de la figure, ou la prochaine */
  private bar(now: number, at: number, events: NeonEvents) {
    const from = this.nextBar;
    this.nextBar += BAR;
    if (this.bars > 0) {
      this.bars--;
      if (this.lasers && this.bars > 0) {
        // (les lasers tournent : une autre dorée, sans dalle rouge)
        this.announce(from, false, now, events);
      }
      return;
    }
    const { cycle } = this.plan;
    let move = cycle[this.step % cycle.length];
    if (move === "tiles" && this.lost >= LOUD) {
      // (qui ne vise rien : il monte le son, deux fois)
      move = this.lost >= 2 * LOUD ? "vinyls" : "vinyl";
    }
    this.step++;
    if (move === "lasers") {
      this.bars = 2;
      this.aim(from, now, events);
      this.announce(from, false, now, events);
    } else {
      this.bars = 1;
      this.announce(from, true, now, events);
      if (move !== "tiles") {
        this.roll(from, move === "vinyls" ? 2 : 1, now, events);
      }
    }
  }

  /** Les dalles d'une mesure : les rouges, les dorées (le morceau seulement) */
  private announce(
    from: number,
    danger: boolean,
    now: number,
    events: NeonEvents
  ) {
    const { prey } = this;
    const golden = this.state === "show" && this.groove < this.need;
    const under = tileAt(prey.x + prey.vx * 12, prey.y + prey.vy * 12);
    let red: readonly boolean[] = TILES.map(() => false);
    if (danger) {
      const drawn = drawFigure(under, this.lastFigure, this.random);
      this.lastFigure = drawn.figure;
      const dry = new Set(this.plugs().map(({ at }) => tileAt(at.x, at.y)));
      red = drawn.red.map((on, k) => on && !dry.has(k));
      events.warned = true;
      this.tell("red", now);
    } else if (!golden) {
      return;
    }
    const way =
      prey.heading ?? (prey.vx || prey.vy ? Math.atan2(prey.vx, prey.vy) : 0);
    const reach = KART_PACE * (WARN * this.beat.beat - REACT);
    const kart = { x: prey.x, y: prey.y, way };
    const gold = golden
      ? goldTiles(kart, red, reach, this.plan.golds, this.random, (k) =>
          this.lasers ? this.behindBeam(k, from + WARN) : false
        )
      : [];
    this.floor = { from, at: from + WARN, red, gold, done: false, taken: -1 };
    if (
      gold.length > 0 &&
      this.told.has("red") && // (la première fois : les rouges d'abord, les dorées à la figure suivante)
      (this.step > 1 || this.shownPhase > 0)
    ) {
      this.tell("gold", now);
    }
  }

  /** Une dalle où un laser passerait pile au temps fort */
  private behindBeam(k: number, beat: number): boolean {
    const { lasers } = this;
    if (!lasers) {
      return false;
    }
    const angle =
      lasers.angle + lasers.way * LASER_TURN * Math.max(0, beat - lasers.at);
    const own = Math.atan2(TILES[k].y, TILES[k].x);
    return (
      Math.abs(wrap(own - angle)) < 0.3 ||
      Math.abs(wrap(own - angle - Math.PI)) < 0.3
    );
  }

  // ---- Les dalles ----

  private tiles(now: number, at: number, prey: BossPrey, events: NeonEvents) {
    const { floor } = this;
    const under = tileAt(prey.x, prey.y);
    if (floor) {
      if (!floor.done && at >= floor.at) {
        floor.done = true;
        if (floor.red.some(Boolean)) {
          this.burnt = { red: floor.red, at: floor.at };
          events.zapped = true;
        }
      }
      if (
        floor.taken < 0 &&
        floor.gold.length > 0 &&
        at >= floor.at - GOLD_EASE &&
        floor.gold.includes(under)
      ) {
        floor.taken = under;
        this.groove++;
        this.lost = 0;
        events.gold = { x: TILES[under].x, y: TILES[under].y };
      }
      if (at >= floor.at + GOLD_EASE) {
        if (floor.gold.length > 0 && floor.taken < 0) {
          events.missed = true;
          this.lost++;
          this.tell("missed", now);
        }
        this.floor = null;
      }
    }
    if (this.burnt) {
      if (at >= this.burnt.at + ZAP) {
        this.burnt = null;
      } else if (under >= 0 && this.burnt.red[under] && !prey.airborne) {
        events.rock = true;
      }
    }
  }

  // ---- Les vinyles ----

  private roll(from: number, count: number, now: number, events: NeonEvents) {
    const { prey } = this;
    const axis = this.random() < 0.5 ? "x" : "y";
    const across = axis === "x" ? prey.y + prey.vy * 60 : prey.x + prey.vx * 60;
    const side = across < 0 ? -1 : 1;
    // (jamais par le milieu : la platine y est)
    const rank =
      side * Math.max(1, Math.min(SIDE, Math.round(Math.abs(across) / TILE)));
    const way = this.random() < 0.5 ? 1 : -1;
    const ranks = [rank];
    if (count > 1) {
      // (l'autre de l'autre côté, à contresens : trois lignes libres au moins)
      ranks.push(-side * (1 + Math.floor(this.random() * 2)));
    }
    for (const [k, one] of ranks.entries()) {
      this.vinyls.push({
        axis,
        way: k > 0 ? (-way as 1 | -1) : way,
        lane: one * TILE,
        from,
        at: from + WARN,
        rolled: false,
      });
    }
    events.vinylWarned = true;
    this.tell("vinyl", now);
  }

  private rolling(now: number, at: number, prey: BossPrey, events: NeonEvents) {
    for (let k = this.vinyls.length - 1; k >= 0; k--) {
      const vinyl = this.vinyls[k];
      const spot = this.vinylAt(vinyl, now);
      if (!spot) {
        continue;
      }
      if (!vinyl.rolled) {
        vinyl.rolled = true;
        events.vinyl = spot;
      }
      if (at >= vinyl.at + VINYL_TIME) {
        this.vinyls.splice(k, 1);
        continue;
      }
      const dx = prey.x - spot.x;
      const dy = prey.y - spot.y;
      const along = vinyl.axis === "x" ? dx : dy;
      const across = vinyl.axis === "x" ? dy : dx;
      if (
        Math.abs(along) < VINYL_HIT.along &&
        Math.abs(across) < VINYL_HIT.across &&
        (prey.z ?? 0) < VINYL_RADIUS * 2
      ) {
        events.rock = true;
        const push = (across < 0 ? -1 : 1) * 38;
        events.knock =
          vinyl.axis === "x" ? { x: 0, y: push } : { x: push, y: 0 };
      }
    }
  }

  // ---- Les lasers ----

  private aim(from: number, now: number, events: NeonEvents) {
    const { prey } = this;
    const own = Math.atan2(prey.y, prey.x);
    const way = this.random() < 0.5 ? 1 : -1;
    // (ils partent un quart de tour avant le kart : le temps de se préparer)
    this.lasers = {
      from,
      at: from + WARN,
      end: from + WARN + LASER_TIME,
      angle: own - way * (Math.PI / 2),
      way,
      gap: this.random() < 0.5 ? 0 : 1,
      lit: false,
    };
    events.laserWarned = true;
    this.tell("laser", now);
  }

  /** Où est (x, y) d'un laser : à quel côté (px, > 0 : il y vient), dans son trou ou non */
  private beamTo(
    lasers: NeonLasers,
    angle: number,
    k: number,
    x: number,
    y: number
  ): { off: number; gap: boolean; away: number } {
    const away = Math.hypot(x, y);
    const turn = wrap(Math.atan2(y, x) - angle - k * Math.PI);
    const [from, to] = LASER_GAPS[lasers.gap];
    return {
      off:
        Math.abs(turn) < Math.PI / 2
          ? Math.sin(turn) * away * lasers.way
          : Infinity,
      gap: away > from + GAP_EDGE && away < to - GAP_EDGE,
      away,
    };
  }

  private beams(now: number, at: number, prey: BossPrey, events: NeonEvents) {
    const { lasers } = this;
    if (!lasers || at < lasers.at) {
      return;
    }
    if (!lasers.lit) {
      lasers.lit = true;
      this.beside.fill(Infinity);
      this.crossed.fill(-1);
      events.laserOn = true;
    }
    if (at >= lasers.end) {
      this.lasers = null;
      events.laserOff = true;
      return;
    }
    // (la même indulgence que pour une onde au sol, ground-wave.ts : un saut un peu tôt ou
    // un peu tard passe ; le coup ne tombe qu'une fois ce temps passé)
    if (prey.airborne || prey.hopping || (prey.z ?? 0) > LASER_Z) {
      this.lifted = now;
    }
    const angle = this.laserAngle(lasers, now);
    for (const k of [0, 1]) {
      const since = this.crossed[k];
      if (since >= 0) {
        if (this.lifted >= since - EARLY) {
          this.crossed[k] = -1;
        } else if (now - since >= LATE) {
          this.crossed[k] = -1;
          events.rock = true;
        } else {
          events.jump = true;
        }
        continue;
      }
      const { off, gap, away } = this.beamTo(lasers, angle, k, prey.x, prey.y);
      const last = this.beside[k];
      this.beside[k] = off;
      if (gap || away > LASER_END || off === Infinity) {
        continue;
      }
      if (last > 0 && last < 60 && off <= LASER_HALF) {
        this.crossed[k] = now;
        this.beside[k] = 0;
        events.jump = this.lifted < now - EARLY;
      } else if (off > 0 && last !== Infinity && last > off) {
        const dt = Math.max(1, now - this.stepped);
        const time = ((off - LASER_HALF) * dt) / (last - off);
        if (time < CUE_TIME && this.lifted < now + time - EARLY) {
          events.jump = true;
        }
      }
    }
  }

  /** Chaque laser : le kart d'un côté (px), franchi depuis (ms, -1 : non) ; son dernier saut */
  private readonly beside = [Infinity, Infinity];
  private readonly crossed = [-1, -1];
  private lifted = -Infinity;
  /** Le pas d'avant (ms) */
  private stepped = 0;

  // ---- La coupure ----

  /** Assez de rythme volé : les prises tombent sur la piste */
  private cut(now: number, at: number, events: NeonEvents) {
    this.quiet();
    this.cuts++;
    // (celles qu'il a gardées, en commençant par une autre à chaque fois)
    const muted = this.speakers.filter((one) => one.mute).length;
    let left = this.plan.plugs - muted;
    for (let n = 0; n < this.speakers.length && left > 0; n++) {
      const k = (n * 2 + (n > 1 ? 1 : 0) + this.cuts) % this.speakers.length;
      const speaker = this.speakers[k];
      if (!speaker.mute) {
        speaker.plug = { ...PLUGS[k][(this.cuts + k) % 2] };
        speaker.since = at;
        left--;
      }
    }
    this.play("cut", at);
    // (une mesure de répit, le temps de les voir)
    this.nextBar += BAR;
    this.until = at + this.plan.cut;
    events.plugged = true;
    this.tell("cut", now);
  }

  private cutting(now: number, at: number, prey: BossPrey, events: NeonEvents) {
    const pace = Math.hypot(prey.vx, prey.vy);
    for (const { k, at: plug } of this.plugs()) {
      if (
        pace > PLUG_PACE &&
        (prey.z ?? 0) < 16 &&
        Math.hypot(prey.x - plug.x, prey.y - plug.y) < PLUG_REACH
      ) {
        events.scored = true;
        this.unplug(k, now, at, events);
        if ((this.state as NeonState) !== "cut") {
          return;
        }
      }
    }
    if (at >= this.until) {
      // (trop tard : il ramasse les autres ; celles arrachées restent muettes)
      for (const speaker of this.speakers) {
        if (speaker.plug) {
          speaker.plug = null;
          speaker.since = at;
        }
      }
      this.quiet();
      this.need = 1;
      this.groove = 0;
      events.rewired = true;
      this.play("show", at);
      this.tell("late", now);
    }
  }

  private unplug(k: number, now: number, at: number, events: NeonEvents) {
    const speaker = this.speakers[k];
    if (!speaker.plug || this.state !== "cut") {
      return;
    }
    events.unplugged = speaker.plug;
    speaker.plug = null;
    speaker.mute = true;
    speaker.since = at;
    if (this.plugs().length === 0) {
      this.blur(now, at, events);
    }
  }

  // ---- L'image brouillée ----

  private blur(now: number, at: number, events: NeonEvents) {
    this.quiet();
    this.state = "blur";
    this.since = at;
    this.until = at + this.plan.blur;
    this.hits = 0;
    events.blurred = true;
    this.tell("blur", now);
    this.leap(at, events);
  }

  /** Il reparaît loin du kart, plutôt devant lui, entre la platine et les enceintes */
  private leap(at: number, events: NeonEvents) {
    const { prey } = this;
    const way = prey.heading ?? 0;
    let best = -Infinity;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const x = Math.cos(a) * BLUR_AWAY;
      const y = Math.sin(a) * BLUR_AWAY;
      const away = Math.hypot(x - prey.x, y - prey.y);
      const ahead =
        (Math.sin(way) * (x - prey.x) + Math.cos(way) * (y - prey.y)) /
        Math.max(1, away);
      // (la platine entre les deux : un détour)
      const hidden = Math.hypot((x + prey.x) / 2, (y + prey.y) / 2) < 62;
      const score =
        (away < 110 ? -4 : 0) -
        Math.abs(away - 190) / 90 +
        ahead * 1.4 -
        (hidden ? 1 : 0) +
        this.random() * 0.5;
      if (score > best) {
        best = score;
        this.x = x;
        this.y = y;
      }
    }
    this.blinkAt = at;
    events.blinked = { x: this.x, y: this.y };
  }

  private blurring(
    now: number,
    at: number,
    before: number,
    prey: BossPrey,
    events: NeonEvents
  ) {
    if (at >= this.until) {
      this.heal(at, events);
      return;
    }
    // (il recule devant le kart, lentement, en tournant autour de sa platine)
    const own = Math.atan2(this.y, this.x);
    const kart = Math.atan2(prey.y, prey.x);
    const side = wrap(own - kart) < 0 ? -1 : 1;
    const step = (BLUR_FLEE * (at - before)) / BLUR_AWAY;
    this.x = Math.cos(own + side * step) * BLUR_AWAY;
    this.y = Math.sin(own + side * step) * BLUR_AWAY;
    if (
      this.open() &&
      Math.hypot(prey.x - this.x, prey.y - this.y) < NEON_REACH &&
      (prey.z ?? 0) < NEON_TALL
    ) {
      events.scored = true;
      this.hit(now, at, events);
    }
  }

  private hit(now: number, at: number, events: NeonEvents) {
    this.hp = Math.max(0, this.hp - 1);
    this.hits++;
    this.hurtAt = now;
    events.hurt = { x: this.x, y: this.y };
    if (this.hp <= 0) {
      this.state = "dead";
      this.deadAt = now;
      this.quiet();
      events.died = true;
      return;
    }
    if (this.phase > this.shownPhase) {
      this.shownPhase = this.phase;
      events.phaseUp = true;
      events.healed = true;
      this.tempo(now);
      return;
    }
    if (this.hits >= BLUR_HITS) {
      this.heal(at, events);
      return;
    }
    this.until = Math.max(this.until, at + BLUR_LEAST);
    this.leap(at, events);
    this.tell("again", now);
  }

  /** Il retrouve sa platine, tout est rebranché */
  private heal(at: number, events: NeonEvents) {
    this.home();
    for (const speaker of this.speakers) {
      if (speaker.mute) {
        speaker.mute = false;
        speaker.since = at;
      }
    }
    this.need = this.plan.need;
    this.groove = 0;
    events.healed = true;
    this.play("show", at);
    this.nextBar += BAR;
  }
}
