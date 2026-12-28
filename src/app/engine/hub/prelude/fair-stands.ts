import type { Point } from "../../models/point";
import { POWERS, type PowerId } from "../../models/power";
import type { BossArena } from "../boss/boss-catalog";
import type { HubRaceCourse } from "../race/hub-race-data";
import {
  type BossAimer,
  type BossEvents,
  type BossFoe,
  type BossPrey,
  type BossRadarMarks,
  type BossTarget,
  phaseOfShare,
} from "../boss/boss-foe";

/**
 * Les trois stands de la kermesse qui apprennent les objets : des combats (hub-boss.ts)
 * sans boss.
 *
 * - LE CASSE-BOÎTES : cinq piles de boîtes à faire tomber au missile ou au rocher ;
 * - LE CANON À TOMATES : une tomate tombe du ciel (le bouclier l'arrête), puis une autre
 *   roule derrière le kart (un objet tenu derrière soi l'arrête) ;
 * - LA LOTERIE DES OBJETS : deux minutes au milieu des voisins, chaque boîte donne un
 *   objet jamais essayé.
 *
 * Purs (fair-stands.spec.ts) ; dessinés par stands-view.ts.
 */

const CANS_ARENA = {
  name: "Kermesse",
  zone: "prelude",
  x: 10_560,
  y: 20_905,
  radius: 150,
  direction: 90,
};
/** Leurs arènes (les disques sablés de tools/hub/kermesse.py) */
export const STAND_ARENAS: readonly BossArena[] = [
  { ...CANS_ARENA, id: "casse-boites" },
  { ...CANS_ARENA, id: "loterie" },
  { ...CANS_ARENA, id: "canon-tomates", x: 10_960, y: 20_880 },
];

/** Les arènes de l'île, celles de la kermesse avec */
export const withStands = (arenas: BossArena[]): BossArena[] => [
  ...arenas,
  ...STAND_ARENAS,
];

/** Ce que disent les bulles (en français : boss-hud.component.ts les traduit) */
export const STAND_BUBBLES = {
  cans: "Prends une boîte, vise une pile de conserves et tire !",
  shield: "Prends une boîte : elle donne un bouclier",
  ripe: "Une tomate arrive : active ton bouclier !",
  hold: "Prends une boîte, puis garde le bouton d'objet appuyé",
  chased: "Une tomate te suit : tiens ton objet derrière toi !",
  raffle: "Prends une boîte : l'objet dedans est toujours nouveau",
} as const;
/** La bulle d'un objet de la Loterie : ce préfixe, puis son identifiant */
export const ITEM_BUBBLE = "objet:";

const quiet = (): StandEvents => ({
  heavy: false,
  rock: false,
  died: false,
  toppled: false,
  fired: false,
  landed: false,
});

export interface StandEvents extends BossEvents {
  /** Une pile vient de tomber */
  toppled: boolean;
  /** Une tomate tirée, éclatée */
  fired: boolean;
  landed: boolean;
}

/** Un point de l'arène : à cette part du rayon, tourné de `turn` depuis le fond */
function deep(arena: BossArena, share: number, turn: number): Point {
  const a = (arena.direction * Math.PI) / 180 + turn;
  return {
    x: arena.x + Math.sin(a) * arena.radius * share,
    y: arena.y + Math.cos(a) * arena.radius * share,
  };
}

// ---- Le Casse-boîtes ----

export interface CanStack extends Point {
  /** Tombée depuis (ms ; -1 : debout) */
  downAt: number;
}

/** Les piles : leur part du rayon, leur angle depuis le fond (rad) */
const STACKS: readonly (readonly [number, number])[] = [
  [0.5, -0.95],
  [0.74, -0.45],
  [0.52, 0],
  [0.74, 0.45],
  [0.5, 0.95],
];
export const STACK_RADIUS = 9;
export const STACK_HEIGHT = 15;
/** Une pile de côté compte comme plus loin (px par radian d'écart au cap) */
const TURN_COST = 70;

export class CanAlley implements BossFoe {
  hp = STACKS.length;
  readonly maxHp = STACKS.length;
  readonly phase = 0;
  readonly phases = 1;
  readonly notches = [] as const;
  readonly stacks: CanStack[];
  /** La pile que l'objet vient d'atteindre (struckBy la fait tomber) */
  private touched: CanStack | null = null;
  private toppled = false;
  private eye: BossAimer | null = null;

  constructor(readonly arena: BossArena) {
    this.stacks = STACKS.map(([share, turn]) => ({
      ...deep(arena, share, turn),
      downAt: -1,
    }));
  }

  get standing(): CanStack[] {
    return this.stacks.filter((one) => one.downAt < 0);
  }

  tick(_now: number, prey: BossPrey): StandEvents {
    const heading = prey.heading ?? 0;
    this.eye = {
      x: prey.x,
      y: prey.y,
      vx: Math.sin(heading),
      vy: Math.cos(heading),
    };
    const events = quiet();
    events.toppled = this.toppled;
    this.toppled = false;
    return events;
  }

  /** La pile visée d'ici : la plus proche, celles devant d'abord */
  aimed(from: BossAimer | null = this.eye): CanStack | null {
    let best: CanStack | null = null;
    let least = Infinity;
    for (const one of this.stacks) {
      if (one.downAt >= 0) {
        continue;
      }
      let cost = 0;
      if (from) {
        const [dx, dy] = [one.x - from.x, one.y - from.y];
        const [vx, vy] = [from.vx ?? 0, from.vy ?? 0];
        cost = Math.hypot(dx, dy);
        if (vx || vy) {
          const turn = Math.atan2(dx * vy - dy * vx, dx * vx + dy * vy);
          cost += Math.abs(turn) * TURN_COST;
        }
      }
      if (cost < least) {
        least = cost;
        best = one;
      }
    }
    return best;
  }

  shift(waited: number) {
    for (const one of this.stacks) {
      if (one.downAt >= 0) {
        one.downAt += waited;
      }
    }
  }

  struckBy(_kind: "missile" | "rock", now: number): boolean {
    const hit = this.touched ?? this.aimed();
    this.touched = null;
    if (!hit || hit.downAt >= 0) {
      return false;
    }
    hit.downAt = now;
    this.toppled = true;
    this.hp = this.standing.length;
    return true;
  }

  target(from?: BossAimer): BossTarget | null {
    const one = this.aimed(from);
    return one ? sight(one) : null;
  }

  weakTargets(): BossTarget[] {
    // (le HUD n'a que trois viseurs : la pile visée)
    const one = this.aimed();
    return one ? [sight(one)] : [];
  }

  reached(x: number, y: number, radius: number): boolean {
    this.touched =
      this.standing.find(
        (one) => Math.hypot(x - one.x, y - one.y) < radius + STACK_RADIUS
      ) ?? null;
    return !!this.touched;
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    return z < STACK_HEIGHT + radius && this.reached(x, y, radius);
  }

  weak(): boolean {
    return this.hp > 0;
  }

  anchor(): Point & { z: number } {
    const { x, y } = this.aimed() ?? this.arena;
    return { x, y, z: STACK_HEIGHT + 14 };
  }

  bubble(): string | null {
    return this.hp === this.maxHp ? STAND_BUBBLES.cans : null;
  }

  radarMarks(): BossRadarMarks {
    const one = this.aimed();
    return {
      body: one && { x: one.x, y: one.y },
      warning: null,
      others: this.standing.filter((other) => other !== one),
    };
  }

  powers() {
    return [
      { power: "missile", weight: 3 },
      { power: "rock", weight: 2 },
    ] as const;
  }
}

const sight = ({ x, y }: Point): BossTarget => ({
  x,
  y,
  z: STACK_HEIGHT * 0.5,
  radius: STACK_RADIUS,
});

// ---- Le Canon à tomates ----

export const SHIELDED = 2;
export const HELD = 2;
/** La tomate en l'air, celle qui roule (ms) ; ce qu'elles touchent (px) */
export const TOMATO_FLIGHT = 1700;
export const TOMATO_CHASE = 2600;
export const TOMATO_RADIUS = 28;
/** Elle part si loin derrière le kart (px), et finit à son pare-chocs */
const CHASE_FROM = 150;
const BUMPER = 12;
/** Le canon laisse prendre l'objet en main (ms), mais n'attend pas toujours */
const ARMED_FOR = 1500;
const PATIENCE = 9000;
const REST = 1600;

export interface Tomato extends Point {
  /** Elle roule derrière le kart ; sinon elle tombe du ciel, en (x, y) */
  chasing: boolean;
  firedAt: number;
  at: number;
}

export class TomatoCannon implements BossFoe {
  readonly lockless = true;
  hp = SHIELDED + HELD;
  readonly maxHp = SHIELDED + HELD;
  readonly phases = 2;
  readonly notches = [HELD / (SHIELDED + HELD)] as const;
  readonly cannon: Point;
  tomato: Tomato | null = null;
  /** La dernière éclatée (où, quand), pour la dessiner */
  splat: (Point & { at: number }) | null = null;
  /** Le canon tourné vers le kart (rad : vers (sin, cos)) */
  aim: number;
  private readyAt: number;
  private armedAt = -1;
  /** Le geste de cette phase est fait en ce moment */
  private guarded = false;
  private clock: number;

  constructor(
    readonly arena: BossArena,
    start: number
  ) {
    this.cannon = deep(arena, 0.84, 0);
    this.aim = (arena.direction * Math.PI) / 180 + Math.PI;
    this.readyAt = this.clock = start;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  tick(now: number, prey: BossPrey): StandEvents {
    const events = quiet();
    this.clock = now;
    if (this.hp <= 0) {
      this.tomato = null;
      return events;
    }
    this.aim = Math.atan2(prey.x - this.cannon.x, prey.y - this.cannon.y);
    this.guarded = !!prey.shielded || (this.phase === 1 && !!prey.holding);
    const armed = !!prey.armed || !!prey.shielded;
    this.armedAt = armed ? (this.armedAt < 0 ? now : this.armedAt) : -1;
    if (!this.tomato) {
      const ready = this.armedAt >= 0 && now - this.armedAt >= ARMED_FOR;
      if (
        now >= this.readyAt + REST &&
        (ready || now >= this.readyAt + PATIENCE)
      ) {
        this.tomato = this.fire(now, prey);
        events.fired = true;
      }
      return events;
    }
    const tomato = this.tomato;
    if (tomato.chasing) {
      // (elle rattrape l'arrière du kart, où qu'il tourne)
      const a = prey.heading ?? 0;
      const goal = {
        x: prey.x - Math.sin(a) * BUMPER,
        y: prey.y - Math.cos(a) * BUMPER,
      };
      const left = Math.max(1, (tomato.at - now) / (1000 / 60));
      tomato.x += (goal.x - tomato.x) / left;
      tomato.y += (goal.y - tomato.y) / left;
    }
    if (!tomato.chasing && prey.shielded) {
      // (bouclier levé : elle vient dessus, le bon geste compte même en roulant)
      const left = Math.max(1, (tomato.at - now) / (1000 / 60));
      tomato.x += (prey.x - tomato.x) / left;
      tomato.y += (prey.y - tomato.y) / left;
    }
    if (now < tomato.at) {
      return events;
    }
    this.tomato = null;
    this.readyAt = now;
    events.landed = true;
    this.splat = { x: tomato.x, y: tomato.y, at: now };
    const near = Math.hypot(prey.x - tomato.x, prey.y - tomato.y);
    if (!prey.airborne && near < TOMATO_RADIUS) {
      events.rock = true;
      events.from = tomato.chasing ? { x: tomato.x, y: tomato.y } : null;
    }
    return events;
  }

  private fire(now: number, prey: BossPrey): Tomato {
    if (this.phase === 0) {
      // (là où le kart sera à peu près : la moitié de sa vitesse sur le vol)
      const lead = (TOMATO_FLIGHT / 1000) * 60 * 0.5;
      return {
        x: prey.x + prey.vx * lead,
        y: prey.y + prey.vy * lead,
        chasing: false,
        firedAt: now,
        at: now + TOMATO_FLIGHT,
      };
    }
    const a = prey.heading ?? 0;
    return {
      x: prey.x - Math.sin(a) * CHASE_FROM,
      y: prey.y - Math.cos(a) * CHASE_FROM,
      chasing: true,
      firedAt: now,
      at: now + TOMATO_CHASE,
    };
  }

  /** Arrêtée : une de moins, si c'est bien le geste de la leçon */
  parried(): boolean {
    if (!this.guarded || this.hp <= 0) {
      return false;
    }
    this.hp--;
    return true;
  }

  shift(waited: number) {
    this.readyAt += waited;
    if (this.armedAt >= 0) {
      this.armedAt += waited;
    }
    if (this.tomato) {
      this.tomato.firedAt += waited;
      this.tomato.at += waited;
    }
    if (this.splat) {
      this.splat.at += waited;
    }
  }

  struckBy(): boolean {
    return false;
  }
  target(): null {
    return null;
  }
  reached(): boolean {
    return false;
  }
  struck(): boolean {
    return false;
  }
  weak(): boolean {
    return false;
  }

  anchor(): Point & { z: number } {
    return { ...this.cannon, z: 34 };
  }

  bubble(): string {
    if (this.phase === 0) {
      return this.tomato ? STAND_BUBBLES.ripe : STAND_BUBBLES.shield;
    }
    return this.tomato ? STAND_BUBBLES.chased : STAND_BUBBLES.hold;
  }

  /** (le canon ne se vise pas : la caméra reste derrière le kart) */
  gaze(): null {
    return null;
  }

  radarMarks(): BossRadarMarks {
    const { tomato } = this;
    return {
      body: this.cannon,
      warning: tomato && { x: tomato.x, y: tomato.y },
    };
  }

  powers() {
    return this.phase === 0
      ? ([{ power: "shield", weight: 1 }] as const)
      : ([
          { power: "shootingStar", weight: 2 },
          { power: "magicHat", weight: 1 },
        ] as const);
  }
}

// ---- La Loterie des objets ----

export const RAFFLE_ITEMS = Object.keys(POWERS) as PowerId[];
/** Sa durée (ms), ce qu'il faut essayer pour la gagner */
export const RAFFLE_TIME = 120_000;
export const RAFFLE_GOAL = 5;
export const RAFFLE_NEIGHBOURS = 3;

export class ItemRaffle implements BossFoe {
  readonly lockless = true;
  readonly maxHp = RAFFLE_ITEMS.length;
  readonly phase = 0;
  readonly phases = 1;
  readonly notches = [] as const;
  /** Personne n'y perd de cœur */
  readonly gentle = true;
  readonly tried = new Set<PowerId>();
  private held: PowerId | null = null;
  private uses = 0;
  private endAt: number;
  private clock: number;

  constructor(
    readonly arena: BossArena,
    start: number
  ) {
    this.endAt = start + RAFFLE_TIME;
    this.clock = start;
  }

  get hp(): number {
    return this.maxHp - this.tried.size;
  }

  tick(now: number, prey: BossPrey): StandEvents {
    this.clock = now;
    const power = prey.power ?? null;
    const uses = prey.uses ?? 0;
    if (this.held && (power !== this.held || uses < this.uses)) {
      this.tried.add(this.held);
    }
    this.held = power;
    this.uses = uses;
    return quiet();
  }

  /** Le temps écoulé : gagnée avec assez d'objets */
  ended(now: number): "won" | "lost" | null {
    if (now < this.endAt) {
      return null;
    }
    return this.tried.size >= RAFFLE_GOAL ? "won" : "lost";
  }

  /** Ce qu'il reste (s) */
  left(): number {
    return Math.max(0, Math.ceil((this.endAt - this.clock) / 1000));
  }

  shift(waited: number) {
    this.endAt += waited;
    this.clock += waited;
  }

  struckBy(): boolean {
    return false;
  }
  target(): null {
    return null;
  }
  reached(): boolean {
    return false;
  }
  struck(): boolean {
    return false;
  }
  weak(): boolean {
    return false;
  }
  gaze(): null {
    return null;
  }

  anchor(): Point & { z: number } {
    return { x: this.arena.x, y: this.arena.y, z: 30 };
  }

  bubble(): string {
    return this.held ? ITEM_BUBBLE + this.held : STAND_BUBBLES.raffle;
  }

  radarMarks(): BossRadarMarks {
    return { body: null, warning: null };
  }

  /** Les objets jamais essayés, celui en main compris */
  powers() {
    const left = RAFFLE_ITEMS.filter((id) => !this.tried.has(id));
    return left.map((power) => ({ power, weight: 1 }));
  }
}

/** Les voisins de la Loterie au départ : répartis sur l'anneau de l'arène */
export function neighbourGrid(
  { racingLine: { points } }: Pick<HubRaceCourse, "racingLine">,
  count: number
): (Point & { direction?: number })[] {
  const n = points.length;
  return Array.from({ length: count }, (_, k) => {
    const i = Math.round(((k + 0.5) * n) / count) % n;
    const [a, b] = [points[i], points[(i + 1) % n]];
    return {
      x: a.x,
      y: a.y,
      direction: (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI,
    };
  });
}

export type FairStand = CanAlley | TomatoCannon | ItemRaffle;
export const isStand = (foe: unknown): foe is FairStand =>
  foe instanceof CanAlley ||
  foe instanceof TomatoCannon ||
  foe instanceof ItemRaffle;
