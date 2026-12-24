import { Point } from "../../models/point";
import { wallAxes, wallTop } from "../progression/climber";
import {
  Aerie,
  AerieArena,
  AeriePost,
  aerieOf,
  aerieSpot,
  atFoot,
  inNest,
  onSpire,
  sheltered,
} from "./aerie";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";

/**
 * L'Aigle des cimes (le boss des montagnes), pur : aucun dessin (aigle-view.ts dessine ce
 * qu'il dit), testé dans aigle.spec.ts et aigle-sim.spec.ts.
 *
 * Phase 1, « il chasse » : son ombre suit le kart, se fige, et il s'abat dessus ; puis il
 * se pose sur un perchoir — c'est là qu'on le blesse. Phase 2, « le vent se lève » : il
 * bat des ailes au bord de l'arène et souffle une bourrasque d'un bord à l'autre ; on
 * s'abrite derrière un rocher. Phase 3, « la tempête » : tout s'enchaîne, et il rase le
 * sol le long d'un couloir annoncé. Phase 4, « au nid » : il se retranche en haut de son
 * aiguille ; des griffes sont prêtées au kart, qui monte entre les pierres qui tombent et
 * fonce sur lui. Deux montées, la seconde avec le vent de côté.
 *
 * Rien n'emporte jamais le kart. Chaque coup s'annonce et s'évite ; tomber de l'aiguille ne
 * coûte rien. Distances en px de la carte, temps en ms, hauteurs en px au-dessus du sol.
 */

export const AIGLE_HP = 11;
/** Ses crans : 3, 3, 3 et 2 points de vie par phase */
export const AIGLE_NOTCHES: readonly number[] = [8 / 11, 5 / 11, 2 / 11];

/** Son corps posé : son rayon, sa hauteur */
export const EAGLE_RADIUS = 17;
export const EAGLE_TALL = 42;
/** Là où il plane entre deux coups (part du rayon, hauteur), son pas (rad par ms) */
const ORBIT = 0.8;
const CRUISE = 105;
const ORBIT_PACE = 0.0006;

/** Le piqué : l'ombre se fige ce temps avant la chute ; dessous : touché */
export const DIVE_TIME = 700;
export const DIVE_RADIUS = 20;
/**
 * L'ombre court après le kart (px par ms) et vise où il sera (en pas, par phase) : qui
 * file tout droit y passe presque, qui tourne ou freine quand elle se fige est sauf
 */
const SHADOW_PACE = 0.19;
const SHADOW_LEAD: readonly number[] = [22, 25, 28, 28];
export const RISE_TIME = 650;
/** Ces avances sont réglées pour la pointe du 100cc ; pas moins que celle du 50cc (px par pas) */
const LEAD_PACE = 1.4;
const LEAD_SLOWEST = 1.1;

/**
 * De combien l'ombre vise devant un kart (en pas) à cette vitesse : à 50cc, qui file tout
 * droit en sort d'un peu plus loin qu'à 100cc (à avance égale il restait dessous, et il
 * tourne moins large pour l'éviter) ; dès 100cc, rien ne change
 */
export function shadowLead(phase: number, pace: number): number {
  const most = SHADOW_LEAD[phase];
  const fall = DIVE_TIME / TICK;
  const slow = Math.max(1, LEAD_PACE / Math.max(LEAD_SLOWEST, pace));
  return fall - (fall - most) * slow * slow;
}

/** Il se pose, il repart (ms) */
export const LAND_TIME = 1100;
const LEAVE_TIME = 650;

/** La bourrasque : sa durée, sa poussée (px par pas), à découvert si longtemps : touché */
export const BLOW_TIME = 1500;
export const BLOW_PUSH = 0.34;
export const EXPOSED_TIME = 750;
const BLOW_KNOCK = 34;

/** Il rase le sol : la moitié du couloir, sa vitesse (px par ms) */
export const SKIM_HALF = 19;
export const SKIM_SPEED = 0.36;
const SKIM_HIGH = 25;

/** Les pierres du nid : la moitié d'une, leur chute (px par ms), leurs trois couloirs */
export const STONE_HALF = 7;
export const STONE_SPEED = 0.2;
export const STONE_WARN = 1150;
export const LANES = [-1, 0, 1] as const;
export const KART_HALF = 4;
/** Le vent de côté sur la paroi (px par pas) */
export const SIDE_WARN = 1000;
export const SIDE_TIME = 900;
export const SIDE_PUSH = 0.24;

/** Au nid : le kart arrivé, il écarte les ailes si longtemps, puis le souffle dehors */
export const BRACE_TIME = 3400;
export const HURL_TIME = 1000;
const HURL_PUSH = 2;
/** Foncer dedans : à cette distance (px) */
export const RAM_REACH = 19;
/** Personne au pied de l'aiguille depuis si longtemps : il redescend piquer */
const BORED_TIME = 6500;

const SCREAM_TIME = 1700;
const DEATH_TIME = 1400;
const SAFE_TIME = 500;
const FIRST_MOVE = 1600;
const BUBBLE_SHOWN = 3000;
const TICK = 1000 / 60;

export type AigleMove = "swoop" | "skim" | "gust" | "perch" | "nest";

export interface AiglePhase {
  /** L'ombre court si longtemps avant de se figer (ms) */
  stalk: number;
  /** Il reste posé */
  perched: number;
  /** L'annonce de la bourrasque, du couloir */
  gust: number;
  skim: number;
  wait: number;
  cycle: readonly AigleMove[];
}

export const AIGLE_PHASES: readonly AiglePhase[] = [
  {
    stalk: 1500,
    perched: 6000,
    gust: 0,
    skim: 0,
    wait: 900,
    cycle: ["swoop", "perch"],
  },
  {
    stalk: 1300,
    perched: 5500,
    gust: 2900,
    skim: 0,
    wait: 800,
    cycle: ["gust", "perch", "swoop", "perch"],
  },
  {
    stalk: 1100,
    perched: 5000,
    gust: 2500,
    skim: 1500,
    wait: 550,
    cycle: ["swoop", "skim", "perch", "gust", "swoop", "perch"],
  },
  {
    stalk: 1100,
    perched: 0,
    gust: 0,
    skim: 1400,
    wait: 600,
    cycle: ["nest"],
  },
];
/** Son dernier point : une colère, puis de nouveau au nid */
const LAST_CYCLE: readonly AigleMove[] = ["swoop", "skim", "nest"];

export type AigleState =
  | "wait"
  | "stalk"
  | "dive"
  | "rise"
  | "land"
  | "perched"
  | "leave"
  | "flap"
  | "blow"
  | "line"
  | "skim"
  | "phase"
  | "tonest"
  | "nest"
  | "brace"
  | "hurl"
  | "dead";

/** Une pierre : son couloir, quand elle part du haut */
export interface NestStone {
  lane: number;
  at: number;
}

export interface AigleEvents extends BossEvents {
  cried: boolean;
  /** Il s'annonce : le piqué, le couloir ; il s'abat ; ses serres au sol */
  marked: boolean;
  dove: boolean;
  slammed: boolean;
  landed: boolean;
  flapped: boolean;
  /** Le vent se lève (annonce), souffle */
  rising: boolean;
  blew: boolean;
  stoned: boolean;
  phaseUp: boolean;
  hurt: boolean;
}

/** Ses bulles d'aide, une fois chacune (leurs clés : hud.boss.eagle.<id>) */
export const EAGLE_BUBBLES = {
  shadow: "Son ombre te suit : bouge quand elle se fige !",
  perch: "Il se pose : c'est le moment, tire !",
  gust: "Le vent se lève : cache-toi derrière un rocher !",
  skim: "Il va raser le sol : sors du couloir !",
  climb: "Tes pneus ont des griffes : grimpe au nid !",
  stones: "Des pierres tombent : change de couloir !",
  side: "Vent de côté : braque contre lui !",
  ram: "Il est là : fonce-lui dedans !",
  last: "Encore une montée : c'est la dernière !",
} as const;

const share = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => t * t * (3 - 2 * t);

export class Aigle implements BossFoe {
  hp = AIGLE_HP;
  readonly maxHp = AIGLE_HP;
  readonly phases = AIGLE_PHASES.length;
  readonly notches = AIGLE_NOTCHES;
  readonly aerie: Aerie;
  state: AigleState = "wait";
  since: number;
  until: number;
  /** Où il est, sa hauteur au-dessus du sol de l'arène ; où il regarde (rad) */
  x: number;
  y: number;
  z = CRUISE;
  facing = 0;
  /** L'ombre de son piqué : là où il s'abat une fois figée */
  readonly shadow: Point;
  /** Son perchoir, où il est posé ou va se poser */
  perch: AeriePost | null = null;
  /** Le sens du vent (vecteur d'un pixel), son couloir (d'où, vers où, sa longueur) */
  wind: Point = { x: 1, y: 0 };
  lane = { x: 0, y: 0, dx: 1, dy: 0, long: 1 };
  readonly stones: NestStone[] = [];
  /** Le vent de côté sur la paroi : vers u (1 ou -1), depuis quand */
  side: { way: number; at: number; blown: boolean } | null = null;
  hurtAt = -Infinity;

  private readonly from = { x: 0, y: 0, z: 0 };
  private step = 0;
  private shownPhase = 0;
  private exposed = 0;
  private struckOnce = false;
  private nextStone = Infinity;
  private nextSide = Infinity;
  private bored = 0;
  private lastPerch = -1;
  private orbit = 0;
  private nesting = false;
  private climbs = 0;
  private last = -1;
  private hits = 0;
  private readonly told = new Set<string>();
  private help: { text: string; until: number } | null = null;
  private readonly prey: Point & { h: number };

  constructor(
    readonly arena: AerieArena & { aerie?: Aerie },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.aerie = arena.aerie ?? aerieOf(arena);
    const { nest, wall } = this.aerie;
    // (il attend dans son nid pendant le compte à rebours)
    this.x = nest.x;
    this.y = nest.y;
    this.z = wall.height;
    this.facing = Math.atan2(arena.x - nest.x, arena.y - nest.y);
    this.shadow = { x: arena.x, y: arena.y };
    this.prey = { x: arena.x, y: arena.y, h: this.aerie.floor };
    this.since = start;
    this.until = start + FIRST_MOVE;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  get phaseInfo(): AiglePhase {
    return AIGLE_PHASES[this.shownPhase];
  }

  get clock(): number {
    return this.last;
  }

  progress(now: number): number {
    const time = this.until - this.since;
    return Number.isFinite(time) && time > 0
      ? share((now - this.since) / time)
      : 1;
  }

  /**
   * Les griffes prêtées : sa dernière phase, jusqu'au bout. Soufflé hors du nid, elles
   * ne mordent plus jusqu'au sol (le gaz gardé le raccrochait aussitôt à l'arête)
   */
  get lendsClaws(): boolean {
    return (this.shownPhase === 3 && !this.thrown) || this.state === "dead";
  }

  /** Soufflé hors du nid, pas encore retombé */
  thrown = false;

  /** Sur son aiguille (son nid est son sol) */
  get nested(): boolean {
    return (
      this.nesting &&
      (this.state === "nest" ||
        this.state === "brace" ||
        this.state === "hurl" ||
        this.state === "dead")
    );
  }

  private go(state: AigleState, now: number, time: number) {
    this.state = state;
    this.since = now;
    this.until = now + time;
    this.from.x = this.x;
    this.from.y = this.y;
    this.from.z = this.z;
  }

  private tell(id: keyof typeof EAGLE_BUBBLES, now: number) {
    if (!this.told.has(id)) {
      this.told.add(id);
      this.help = { text: EAGLE_BUBBLES[id], until: now + BUBBLE_SHOWN };
    }
  }

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.hurtAt += waited;
    this.nextStone += waited;
    this.nextSide += waited;
    this.bored += waited;
    this.last += waited;
    for (const stone of this.stones) {
      stone.at += waited;
    }
    if (this.side) {
      this.side.at += waited;
    }
    if (this.help) {
      this.help.until += waited;
    }
  }

  tick(now: number, prey: BossPrey): AigleEvents {
    const events: AigleEvents = {
      heavy: false,
      rock: false,
      died: false,
      push: null,
      knock: null,
      cried: false,
      marked: false,
      dove: false,
      slammed: false,
      landed: false,
      flapped: false,
      rising: false,
      blew: false,
      stoned: false,
      phaseUp: false,
      hurt: false,
    };
    const dt = this.last < 0 ? TICK : Math.min(50, now - this.last);
    this.last = now;
    this.prey.x = prey.x;
    this.prey.y = prey.y;
    this.prey.h = prey.h ?? this.aerie.floor;
    if (
      this.thrown &&
      this.state !== "hurl" &&
      !prey.airborne &&
      this.prey.h < wallTop(this.aerie.wall) - 4
    ) {
      this.thrown = false;
    }
    // (ou sa phase changée d'ailleurs : hubDebug.bossPhase)
    if (this.hits > 0 || this.phase !== this.shownPhase) {
      events.hurt = this.hits > 0;
      this.hits = 0;
      this.wounded(now, events);
    }
    switch (this.state) {
      case "wait": {
        this.circle(now, dt);
        if (now >= this.until) {
          this.next(now, events);
        }
        break;
      }
      case "phase": {
        this.toward(this.arena.x, this.arena.y, 62, dt, 500);
        this.look(prey.x, prey.y, dt);
        if (now >= this.until) {
          this.go("wait", now, 300);
        }
        break;
      }
      case "stalk":
      case "dive":
      case "rise": {
        this.swoop(now, dt, prey, events);
        break;
      }
      case "land":
      case "perched":
      case "leave": {
        this.sit(now, dt, events);
        break;
      }
      case "flap":
      case "blow": {
        this.gust(now, dt, prey, events);
        break;
      }
      case "line":
      case "skim": {
        this.skim(now, dt, prey, events);
        break;
      }
      case "tonest":
      case "nest":
      case "brace":
      case "hurl": {
        this.nestle(now, dt, prey, events);
        break;
      }
      case "dead": {
        this.settle(now);
        break;
      }
    }
    this.hazards(now, prey, events);
    return events;
  }

  // ---- Ce qu'il fait ensuite ----

  private next(now: number, events: AigleEvents) {
    const cycle =
      this.shownPhase === 3 && this.climbs > 0 && this.hp === 1
        ? LAST_CYCLE
        : this.phaseInfo.cycle;
    const move = cycle[this.step % cycle.length];
    this.step++;
    this.move(move, now, events);
  }

  private move(move: AigleMove, now: number, events: AigleEvents) {
    const info = this.phaseInfo;
    switch (move) {
      case "swoop": {
        this.go("stalk", now, info.stalk);
        this.shadow.x = this.x;
        this.shadow.y = this.y;
        events.marked = true;
        this.tell("shadow", now);
        break;
      }
      case "perch": {
        this.perch = this.pickPerch();
        this.go("land", now, LAND_TIME);
        break;
      }
      case "gust": {
        this.pickWind();
        this.exposed = 0;
        this.struckOnce = false;
        this.go("flap", now, info.gust);
        events.rising = true;
        this.tell("gust", now);
        break;
      }
      case "skim": {
        this.pickLane();
        this.struckOnce = false;
        this.go("line", now, info.skim);
        events.marked = true;
        this.tell("skim", now);
        break;
      }
      case "nest": {
        this.go("tonest", now, 1500);
        break;
      }
    }
  }

  /** Un coup fini : le suivant après une pause (ou de retour au nid) */
  private rest(now: number) {
    this.go("wait", now, this.phaseInfo.wait);
  }

  // ---- Ses vols ----

  private circle(now: number, dt: number) {
    this.orbit += ORBIT_PACE * dt;
    const at = {
      x: this.arena.x + Math.cos(this.orbit) * this.arena.radius * ORBIT,
      y: this.arena.y + Math.sin(this.orbit) * this.arena.radius * ORBIT,
    };
    const { x, y } = this;
    this.toward(at.x, at.y, CRUISE + Math.sin(now / 700) * 5, dt, 900);
    if (Math.hypot(this.x - x, this.y - y) > 0.05) {
      this.look(this.x + (this.x - x) * 50, this.y + (this.y - y) * 50, dt);
    }
  }

  private toward(x: number, y: number, z: number, dt: number, time: number) {
    const k = 1 - Math.exp(-dt / time);
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
    this.z += (z - this.z) * k;
  }

  private look(x: number, y: number, dt: number) {
    const turn = Math.atan2(x - this.x, y - this.y) - this.facing;
    this.facing +=
      Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt / 160));
  }

  /** D'où il est parti à (x, y, z), en `t` (0..1), par un arc de `arc` px */
  private fly(x: number, y: number, z: number, t: number, arc: number) {
    const k = ease(t);
    this.x = this.from.x + (x - this.from.x) * k;
    this.y = this.from.y + (y - this.from.y) * k;
    this.z = this.from.z + (z - this.from.z) * k + Math.sin(t * Math.PI) * arc;
  }

  // ---- Le piqué ----

  private swoop(now: number, dt: number, prey: BossPrey, events: AigleEvents) {
    const { shadow } = this;
    if (this.state === "stalk") {
      const lead = shadowLead(this.shownPhase, Math.hypot(prey.vx, prey.vy));
      const goal = this.kept(prey.x + prey.vx * lead, prey.y + prey.vy * lead);
      const dx = goal.x - shadow.x;
      const dy = goal.y - shadow.y;
      const far = Math.hypot(dx, dy);
      // (loin, elle fond sur lui ; à la fin elle a toujours rattrapé un kart lent)
      const pace = Math.max(SHADOW_PACE * dt, far * 0.06);
      const k = far > pace ? pace / far : 1;
      shadow.x += dx * k;
      shadow.y += dy * k;
      this.toward(shadow.x, shadow.y, 125, dt, 260);
      this.look(prey.x, prey.y, dt);
      if (now >= this.until) {
        this.go("dive", now, DIVE_TIME);
        events.dove = true;
      }
      return;
    }
    if (this.state === "dive") {
      const t = this.progress(now);
      // (il plie les ailes, puis tombe de plus en plus vite)
      const k = t * t;
      this.x = this.from.x + (shadow.x - this.from.x) * t;
      this.y = this.from.y + (shadow.y - this.from.y) * t;
      this.z = this.from.z + (3 - this.from.z) * k;
      if (now >= this.until) {
        events.slammed = true;
        if (this.under(prey, shadow, DIVE_RADIUS)) {
          events.rock = true;
          events.knock = this.away(prey, shadow, 26);
        }
        this.go("rise", now, RISE_TIME);
      }
      return;
    }
    const t = this.progress(now);
    this.fly(
      this.from.x + Math.sin(this.facing) * 46,
      this.from.y + Math.cos(this.facing) * 46,
      85,
      t,
      0
    );
    if (now >= this.until) {
      this.rest(now);
    }
  }

  /** Le kart au sol, à portée de ses serres */
  private under(prey: BossPrey, at: Point, reach: number): boolean {
    return (
      !prey.airborne &&
      this.low(prey) &&
      Math.hypot(prey.x - at.x, prey.y - at.y) < reach
    );
  }

  /** Au sol (ni sur la paroi, ni au nid) */
  private low(prey: BossPrey): boolean {
    return (prey.h ?? 0) < this.aerie.wall.base + 30 || prey.h === undefined;
  }

  private away(prey: Point, at: Point, far: number): Point {
    const dx = prey.x - at.x;
    const dy = prey.y - at.y;
    const d = Math.hypot(dx, dy) || 1;
    return { x: (dx / d) * far, y: (dy / d) * far };
  }

  /** Dans l'arène, hors de l'aiguille */
  private kept(x: number, y: number): Point {
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    const far = Math.hypot(dx, dy);
    const k = Math.min(1, (this.arena.radius - 12) / (far || 1));
    return { x: this.arena.x + dx * k, y: this.arena.y + dy * k };
  }

  // ---- Son perchoir ----

  /** Un autre que le dernier, le plus près du kart une fois sur deux */
  private pickPerch(): AeriePost {
    const { perches } = this.aerie;
    const free = perches.map((_, i) => i).filter((i) => i !== this.lastPerch);
    const away = (i: number) =>
      Math.hypot(perches[i].x - this.prey.x, perches[i].y - this.prey.y);
    free.sort((a, b) => away(a) - away(b));
    const pick = this.random() < 0.6 ? free[0] : free.at(-1)!;
    this.lastPerch = pick;
    return perches[pick];
  }

  private sit(now: number, dt: number, events: AigleEvents) {
    const perch = this.perch!;
    const top = perch.top - perch.floor;
    if (this.state === "land") {
      this.fly(perch.x, perch.y, top, this.progress(now), 26);
      this.look(this.prey.x, this.prey.y, dt);
      if (now >= this.until) {
        this.x = perch.x;
        this.y = perch.y;
        this.z = top;
        this.go("perched", now, this.phaseInfo.perched);
        events.landed = true;
        this.tell("perch", now);
      }
      return;
    }
    if (this.state === "perched") {
      this.look(this.prey.x, this.prey.y, dt);
      if (now >= this.until) {
        this.go("leave", now, LEAVE_TIME);
        events.flapped = true;
      }
      return;
    }
    this.z = this.from.z + 55 * ease(this.progress(now));
    if (now >= this.until) {
      this.rest(now);
    }
  }

  // ---- La bourrasque ----

  /** D'où il souffle : jamais de derrière l'aiguille */
  private pickWind() {
    const turn = 60 + this.random() * 240;
    const at = aerieSpot(this.arena, turn, 0.98);
    const dx = this.arena.x - at.x;
    const dy = this.arena.y - at.y;
    const d = Math.hypot(dx, dy);
    this.wind = { x: dx / d, y: dy / d };
  }

  private gust(now: number, dt: number, prey: BossPrey, events: AigleEvents) {
    const { wind, arena } = this;
    this.toward(
      arena.x - wind.x * arena.radius * 0.98,
      arena.y - wind.y * arena.radius * 0.98,
      this.state === "blow" ? 26 : 34,
      dt,
      320
    );
    this.look(this.x + wind.x * 100, this.y + wind.y * 100, dt);
    if (this.state === "flap") {
      if (now >= this.until) {
        this.go("blow", now, BLOW_TIME);
        events.blew = true;
      }
      return;
    }
    if (
      !prey.airborne &&
      this.low(prey) &&
      !sheltered(this.aerie, prey.x, prey.y, wind.x, wind.y)
    ) {
      this.exposed += dt;
      const force = BLOW_PUSH * share(this.exposed / 250);
      events.push = { x: wind.x * force, y: wind.y * force };
      if (this.exposed >= EXPOSED_TIME && !this.struckOnce) {
        this.struckOnce = true;
        events.rock = true;
        events.knock = { x: wind.x * BLOW_KNOCK, y: wind.y * BLOW_KNOCK };
      }
    }
    if (now >= this.until) {
      this.rest(now);
    }
  }

  // ---- Le couloir ----

  /** Un couloir qui passe par le kart, le plus loin possible de l'aiguille */
  private pickLane() {
    const { arena, aerie, prey } = this;
    const at = this.kept(prey.x, prey.y);
    const turn = this.random() * Math.PI;
    const { fx, fy } = wallAxes(aerie.wall);
    const mx = aerie.wall.x + (fx * aerie.wall.depth) / 2;
    const my = aerie.wall.y + (fy * aerie.wall.depth) / 2;
    let best = -1;
    let way = 0;
    for (let k = 0; k < 8; k++) {
      const a = turn + (k * Math.PI) / 8;
      const off = Math.abs(
        (mx - at.x) * Math.cos(a) - (my - at.y) * Math.sin(a)
      );
      // (assez loin : le premier tiré)
      if (Math.min(off, 85) > best + 1e-6) {
        best = Math.min(off, 85);
        way = a;
      }
    }
    if (this.random() < 0.5) {
      way += Math.PI;
    }
    const dx = Math.sin(way);
    const dy = Math.cos(way);
    const along = (arena.x - at.x) * dx + (arena.y - at.y) * dy;
    const side = (arena.x - at.x) * dy - (arena.y - at.y) * dx;
    const half = Math.sqrt(Math.max(0, arena.radius ** 2 - side ** 2));
    this.lane = {
      x: at.x + dx * (along - half),
      y: at.y + dy * (along - half),
      dx,
      dy,
      long: half * 2,
    };
  }

  private skim(now: number, dt: number, prey: BossPrey, events: AigleEvents) {
    const { lane } = this;
    if (this.state === "line") {
      this.toward(lane.x - lane.dx * 40, lane.y - lane.dy * 40, 48, dt, 300);
      this.look(this.x + lane.dx * 100, this.y + lane.dy * 100, dt);
      if (now >= this.until) {
        this.go("skim", now, (lane.long + 90) / SKIM_SPEED);
        events.dove = true;
      }
      return;
    }
    const t = this.progress(now);
    const run = (lane.long + 90) * t - 40;
    this.x = lane.x + lane.dx * run;
    this.y = lane.y + lane.dy * run;
    this.z = this.from.z + (SKIM_HIGH - this.from.z) * share(t * 7);
    this.facing = Math.atan2(lane.dx, lane.dy);
    const px = prey.x - lane.x;
    const py = prey.y - lane.y;
    const along = px * lane.dx + py * lane.dy;
    const side = Math.abs(px * lane.dy - py * lane.dx);
    if (
      !this.struckOnce &&
      !prey.airborne &&
      this.low(prey) &&
      side < SKIM_HALF &&
      Math.abs(along - run) < 13
    ) {
      this.struckOnce = true;
      events.rock = true;
      const way = px * lane.dy - py * lane.dx >= 0 ? 1 : -1;
      events.knock = { x: lane.dy * way * 24, y: -lane.dx * way * 24 };
    }
    if (now >= this.until) {
      this.rest(now);
    }
  }

  // ---- Au nid ----

  private nestle(now: number, dt: number, prey: BossPrey, events: AigleEvents) {
    const { nest, wall } = this.aerie;
    const h = prey.h ?? this.aerie.floor;
    if (this.state === "tonest") {
      this.fly(nest.x, nest.y, wall.height, this.progress(now), 30);
      this.look(this.arena.x, this.arena.y, dt);
      if (now >= this.until) {
        this.nesting = true;
        this.go("nest", now, Infinity);
        this.bored = now;
        events.landed = true;
        events.cried = true;
        this.tell(this.climbs > 0 ? "last" : "climb", now);
      }
      return;
    }
    this.x = nest.x;
    this.y = nest.y;
    this.z = wall.height;
    this.look(prey.x, prey.y, dt);
    const up = inNest(this.aerie, prey.x, prey.y, h) && !prey.airborne;
    if (
      up &&
      this.state !== "hurl" &&
      Math.hypot(prey.x - nest.x, prey.y - nest.y) < RAM_REACH
    ) {
      this.struckBy("missile", now);
      return;
    }
    if (this.state === "nest") {
      if (up) {
        this.go("brace", now, BRACE_TIME);
        this.tell("ram", now);
        events.cried = true;
        return;
      }
      if (
        atFoot(this.aerie, prey.x, prey.y) ||
        onSpire(this.aerie, prey.x, prey.y, h)
      ) {
        this.bored = now;
      } else if (now - this.bored > BORED_TIME) {
        // (personne ne monte : il redescend piquer, puis se retranche de nouveau)
        this.nesting = false;
        this.step = 0;
        this.move("swoop", now, events);
      }
      return;
    }
    if (this.state === "brace") {
      if (!up) {
        this.go("nest", now, Infinity);
        this.bored = now;
      } else if (now >= this.until) {
        this.hurl(now, events);
      }
      return;
    }
    // (« hurl » : son souffle pousse le kart hors du nid, sans dommage)
    if (up) {
      this.thrown = true;
      const { fx, fy } = wallAxes(wall);
      events.push = { x: -fx * HURL_PUSH, y: -fy * HURL_PUSH };
    }
    if (now >= this.until && !up) {
      if (this.climbs > 0 && this.hp === 1 && this.fresh) {
        this.fresh = false;
        this.nesting = false;
        this.step = 0;
        this.rest(now);
      } else {
        this.go("nest", now, Infinity);
        this.bored = now;
      }
    }
  }

  /** Il vient d'être blessé au nid : il redescend se venger */
  private fresh = false;

  private hurl(now: number, events: AigleEvents) {
    this.go("hurl", now, HURL_TIME);
    events.blew = true;
  }

  /** Les pierres et le vent sur la paroi, tant que le kart y grimpe */
  private hazards(now: number, prey: BossPrey, events: AigleEvents) {
    const { wall } = this.aerie;
    const { stones } = this;
    const h = prey.h ?? this.aerie.floor;
    const on = onSpire(this.aerie, prey.x, prey.y, h);
    const active = this.state === "nest" && !!on;
    const fall = wall.height / STONE_SPEED;
    for (let k = stones.length - 1; k >= 0; k--) {
      const stone = stones[k];
      const at = wall.height - (now - stone.at) * STONE_SPEED;
      if (now > stone.at + fall) {
        stones.splice(k, 1);
      } else if (
        now >= stone.at &&
        on &&
        Math.abs(on.u - laneAt(stone.lane)) < STONE_HALF + KART_HALF &&
        Math.abs(on.up - at) < STONE_HALF + 3
      ) {
        events.rock = true;
        stones.splice(k, 1);
      }
    }
    if (!active) {
      this.nextStone = now + 350;
      this.nextSide = now + 1500;
      this.side = null;
      return;
    }
    const second = this.climbs > 0;
    if (now >= this.nextStone && on.up < wall.height - 45) {
      // (dans son couloir : les deux autres sont libres)
      const lane = LANES.reduce((a, b) =>
        Math.abs(on.u - laneAt(a)) <= Math.abs(on.u - laneAt(b)) ? a : b
      );
      stones.push({ lane, at: now + STONE_WARN });
      this.nextStone = now + (second ? 1500 : 1900);
      events.stoned = true;
      this.tell("stones", now);
    }
    if (second && !this.side && now >= this.nextSide) {
      this.side = {
        way: this.random() < 0.5 ? -1 : 1,
        at: now + SIDE_WARN,
        blown: false,
      };
      events.rising = true;
      this.tell("side", now);
    }
    const { side } = this;
    if (side && now >= side.at) {
      if (!side.blown) {
        side.blown = true;
        events.blew = true;
      }
      const { lx, ly } = wallAxes(wall);
      events.push = {
        x: lx * side.way * SIDE_PUSH,
        y: ly * side.way * SIDE_PUSH,
      };
      if (now >= side.at + SIDE_TIME) {
        this.side = null;
        this.nextSide = now + 1800;
      }
    }
  }

  // ---- Blessé ----

  private wounded(now: number, events: AigleEvents) {
    if (this.hp <= 0) {
      events.died = true;
      this.go("dead", now, DEATH_TIME);
      this.stones.length = 0;
      this.side = null;
      return;
    }
    if (this.phase !== this.shownPhase) {
      this.shownPhase = this.phase;
      this.step = 0;
      this.nesting = false;
      this.go("phase", now, SCREAM_TIME);
      events.phaseUp = true;
      events.cried = true;
      return;
    }
    if (this.nesting) {
      this.climbs++;
      this.fresh = true;
      this.hurl(now, events);
      events.cried = true;
      return;
    }
    if (this.state === "perched" || this.state === "land") {
      this.go("leave", now, LEAVE_TIME);
      events.flapped = true;
    }
  }

  struckBy(_kind: "missile" | "rock", now: number): boolean {
    if (!this.weak() || now - this.hurtAt < SAFE_TIME || this.hp <= 0) {
      return false;
    }
    this.hp--;
    this.hits++;
    this.hurtAt = now;
    return true;
  }

  /** Vaincu, il replie les ailes et baisse la tête, dans son nid */
  private settle(now: number) {
    const { nest, wall } = this.aerie;
    this.nesting = true;
    this.fly(nest.x, nest.y, wall.height, this.progress(now), 0);
  }

  weak(): boolean {
    if (this.hp <= 0) {
      return false;
    }
    if (this.state === "perched") {
      return true;
    }
    return (
      (this.state === "nest" || this.state === "brace") &&
      inNest(this.aerie, this.prey.x, this.prey.y, this.prey.h)
    );
  }

  /** Le sol sous lui (px de la carte) : son nid, sinon celui de l'arène */
  private get stand(): { floor: number; z: number } {
    const { wall, floor } = this.aerie;
    return this.nested
      ? { floor: wallTop(wall), z: 0 }
      : { floor: this.perch?.floor ?? floor, z: this.z };
  }

  target(): BossTarget | null {
    if (!this.weak()) {
      return null;
    }
    const { floor, z } = this.stand;
    return {
      x: this.x,
      y: this.y,
      z: z + EAGLE_TALL * 0.5,
      radius: EAGLE_RADIUS,
      floor,
    };
  }

  reached(x: number, y: number, radius: number): boolean {
    return (
      this.weak() && Math.hypot(x - this.x, y - this.y) < radius + EAGLE_RADIUS
    );
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    if (!this.weak()) {
      return false;
    }
    const low = this.stand.z;
    return (
      Math.hypot(x - this.x, y - this.y) < radius + EAGLE_RADIUS + 3 &&
      z > low - radius - 14 &&
      z < low + EAGLE_TALL + radius
    );
  }

  anchor(): (Point & { z: number; floor?: number }) | null {
    if (this.state === "dead") {
      return null;
    }
    const { floor, z } = this.stand;
    return { x: this.x, y: this.y, z: z + EAGLE_TALL + 8, floor };
  }

  bubble(now: number): string | null {
    return this.help && now < this.help.until ? this.help.text : null;
  }

  radarMarks(): BossRadarMarks {
    const danger = this.state === "stalk" || this.state === "dive";
    return {
      body: { x: this.x, y: this.y },
      warning: danger ? { x: this.shadow.x, y: this.shadow.y } : null,
    };
  }
}

/** Le milieu d'un couloir de la paroi (px en travers) */
export function laneAt(lane: number): number {
  return lane * 21;
}
