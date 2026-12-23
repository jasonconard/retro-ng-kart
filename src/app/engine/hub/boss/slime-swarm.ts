import { Point } from "../../models/point";
import type { BossAimer, BossPrey } from "./boss-foe";
import { keepInside } from "./sand-serpent";

/**
 * Bourbeux divisé (sa phase 3), pur : deux moyens, puis quatre petits. Chaque morceau
 * porte ses points de vie (`worth` : un petit 1, un moyen 2 ou plus), leur somme est ce
 * qu'il reste à prendre dans la phase.
 *
 * - Un moyen bondit sur le kart (son ombre, puis son onde) ; un objet le perce : il se
 *   divise en petits, sans perdre de point.
 * - Un petit s'enfuit par sauts de puce ; on l'éclate en lui fonçant dedans.
 * - Dès qu'il y a des petits, un minuteur : à zéro, les deux plus proches se
 *   recollent (un petit seul regonfle) et il regagne 1 point, jamais plus qu'au début
 *   de la phase.
 */

export const SWARM_UNITS = 4;
/** Le temps avant qu'ils se recollent */
export const MERGE_TIME = 12_000;
/** Un moyen, un petit : rayon et hauteur (px) */
export const MEDIUM_SIZE: readonly [number, number] = [10.5, 14];
export const SMALL_SIZE: readonly [number, number] = [5.5, 7.5];
/** On les éclate à cette vitesse au moins (px par tick : la moitié du kart à fond) */
export const SQUASH_SPEED = 0.7;
/** Le kart, pour ce contact : son rayon */
const KART_RADIUS = 7;
/** Projetés à la division (ms), à l'abri pendant ce vol */
export const FLY_TIME = 650;
/** Les bonds d'un moyen : annonce, vol, repos, portée ; son coup, son onde */
export const MEDIUM_WARN = 800;
export const MEDIUM_FLIGHT = 800;
export const MEDIUM_REST = 1900;
export const MEDIUM_REACH = 130;
export const MEDIUM_LAND = 12;
export const MEDIUM_WAVE = 95;
/** Les sauts d'un petit : repos, vol, longueur ; il fuit un kart plus près que ça */
const SMALL_REST = 260;
const SMALL_FLIGHT = 420;
const SMALL_HOP = 25;
const SMALL_FEAR = 120;
const TICK = 1000 / 60;

export type PieceState = "fly" | "idle" | "crouch" | "hop";

export interface SlimePiece extends Point {
  id: number;
  worth: number;
  facing: number;
  state: PieceState;
  since: number;
  until: number;
  from: Point;
  to: Point;
}

/** Ce qui vient de leur arriver, et où (la vue, les sons) */
export interface SwarmStep {
  landed: Point | null;
  squashed: Point | null;
  merged: Point | null;
  crouched: boolean;
  /** Le kart écrasé dessous, repoussé */
  hit: boolean;
  push: Point | null;
}

const away = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

export function isSmall(piece: SlimePiece): boolean {
  return piece.worth === 1;
}

export function pieceSize(piece: SlimePiece): readonly [number, number] {
  return isSmall(piece) ? SMALL_SIZE : MEDIUM_SIZE;
}

/** Où en est son état (0..1) */
export function pieceProgress(piece: SlimePiece, now: number): number {
  const time = piece.until - piece.since;
  return Math.min(1, Math.max(0, (now - piece.since) / time));
}

/** Sa hauteur au-dessus du sol */
export function pieceLift(piece: SlimePiece, now: number): number {
  if (piece.state !== "hop" && piece.state !== "fly") {
    return 0;
  }
  const t = pieceProgress(piece, now);
  let top = 6;
  if (piece.state === "fly") {
    top = 30;
  } else if (!isSmall(piece)) {
    top = 36;
  }
  return 4 * top * t * (1 - t);
}

export class SlimeSwarm {
  readonly pieces: SlimePiece[] = [];
  /** Quand les petits se recollent (null : aucun petit) */
  mergeAt: number | null = null;
  private ids = 0;
  /** Le dernier morceau touché par un objet (struck, reached) */
  private touched: SlimePiece | null = null;

  constructor(
    private readonly arena: Point & { radius: number },
    private readonly random: () => number
  ) {}

  /** Les points de vie qu'ils portent */
  get units(): number {
    return this.pieces.reduce((sum, one) => sum + one.worth, 0);
  }

  get mediums(): SlimePiece[] {
    return this.pieces.filter((one) => !isSmall(one));
  }

  get smalls(): SlimePiece[] {
    return this.pieces.filter(isSmall);
  }

  clear() {
    this.pieces.length = 0;
    this.mergeAt = null;
    this.touched = null;
  }

  /** Il se divise en deux moyens, de part et d'autre de la ligne vers le kart */
  split(at: Point, prey: Point, now: number) {
    this.clear();
    const way = Math.atan2(prey.x - at.x, prey.y - at.y);
    for (const side of [1, -1]) {
      const piece = this.add(at, way + (side * Math.PI) / 2, 72, 2, now);
      // (jamais les deux en même temps)
      if (side < 0) {
        piece.until += 200;
      }
    }
  }

  private add(
    at: Point,
    way: number,
    far: number,
    worth: number,
    now: number
  ): SlimePiece {
    const to = this.inside({
      x: at.x + Math.sin(way) * far,
      y: at.y + Math.cos(way) * far,
    });
    const piece: SlimePiece = {
      id: this.ids++,
      x: at.x,
      y: at.y,
      worth,
      facing: way,
      state: "fly",
      since: now,
      until: now + FLY_TIME,
      from: { x: at.x, y: at.y },
      to,
    };
    this.pieces.push(piece);
    return piece;
  }

  private inside(point: Point): Point {
    return keepInside(point, this.arena, 16);
  }

  private enter(
    piece: SlimePiece,
    state: PieceState,
    now: number,
    time: number
  ) {
    piece.state = state;
    piece.since = now;
    piece.until = now + time;
  }

  tick(now: number, prey: BossPrey): SwarmStep {
    const step: SwarmStep = {
      landed: null,
      squashed: null,
      merged: null,
      crouched: false,
      hit: false,
      push: null,
    };
    for (const piece of this.pieces) {
      this.move(piece, now, prey, step);
      this.touch(piece, now, prey, step);
    }
    this.countDown(now, step);
    return step;
  }

  private move(
    piece: SlimePiece,
    now: number,
    prey: BossPrey,
    step: SwarmStep
  ) {
    const done = now >= piece.until;
    const small = isSmall(piece);
    switch (piece.state) {
      case "fly":
      case "hop": {
        const t = pieceProgress(piece, now);
        piece.x = piece.from.x + (piece.to.x - piece.from.x) * t;
        piece.y = piece.from.y + (piece.to.y - piece.from.y) * t;
        if (!done) {
          return;
        }
        if (piece.state === "hop" && !small) {
          step.landed = { x: piece.x, y: piece.y };
          step.hit ||= !prey.airborne && away(piece, prey) < MEDIUM_LAND;
        }
        this.enter(piece, "idle", now, small ? SMALL_REST : MEDIUM_REST);
        return;
      }
      case "idle": {
        if (!small) {
          piece.facing = Math.atan2(prey.x - piece.x, prey.y - piece.y);
        }
        if (!done) {
          return;
        }
        if (small) {
          this.flee(piece, now, prey);
        } else if (
          // (un seul moyen en l'air à la fois : une onde à la fois)
          !this.pieces.some(
            (one) =>
              one !== piece &&
              !isSmall(one) &&
              (one.state === "crouch" || one.state === "hop")
          )
        ) {
          piece.to = this.aim(piece, prey);
          this.enter(piece, "crouch", now, MEDIUM_WARN);
          step.crouched = true;
        }
        return;
      }
      case "crouch": {
        if (done) {
          piece.from = { x: piece.x, y: piece.y };
          this.enter(piece, "hop", now, MEDIUM_FLIGHT);
        }
      }
    }
  }

  /** Où sera le kart à sa chute, à portée */
  private aim(piece: SlimePiece, prey: BossPrey): Point {
    const ticks = ((MEDIUM_WARN + MEDIUM_FLIGHT) / TICK) * 0.95;
    const at = this.inside({
      x: prey.x + prey.vx * ticks,
      y: prey.y + prey.vy * ticks,
    });
    const far = away(at, piece);
    const k = far > MEDIUM_REACH ? MEDIUM_REACH / far : 1;
    return {
      x: piece.x + (at.x - piece.x) * k,
      y: piece.y + (at.y - piece.y) * k,
    };
  }

  /** Un petit saute là où le kart est le plus loin (au hasard s'il est tranquille) */
  private flee(piece: SlimePiece, now: number, prey: BossPrey) {
    const scared = away(piece, prey) < SMALL_FEAR;
    let best = piece as Point;
    let score = -Infinity;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6 + this.random() / 6) * Math.PI * 2;
      const at = this.inside({
        x: piece.x + Math.sin(a) * SMALL_HOP,
        y: piece.y + Math.cos(a) * SMALL_HOP,
      });
      const good = scared ? away(at, prey) : this.random() * 10;
      if (good > score) {
        best = at;
        score = good;
      }
    }
    piece.from = { x: piece.x, y: piece.y };
    piece.to = { x: best.x, y: best.y };
    piece.facing = Math.atan2(best.x - piece.x, best.y - piece.y);
    this.enter(piece, "hop", now, SMALL_FLIGHT);
  }

  /** Contre le kart : un petit éclate s'il fonce ; un moyen le repousse */
  private touch(
    piece: SlimePiece,
    now: number,
    prey: BossPrey,
    step: SwarmStep
  ) {
    if (
      piece.state === "fly" ||
      prey.airborne ||
      pieceLift(piece, now) > 8 ||
      !this.pieces.includes(piece)
    ) {
      return;
    }
    const dx = prey.x - piece.x;
    const dy = prey.y - piece.y;
    const d = Math.hypot(dx, dy) || 1;
    const inside = pieceSize(piece)[0] + KART_RADIUS - d;
    if (inside <= 0) {
      return;
    }
    if (isSmall(piece)) {
      if (Math.hypot(prey.vx, prey.vy) >= SQUASH_SPEED) {
        step.squashed = { x: piece.x, y: piece.y };
        this.remove(piece);
      }
      return;
    }
    const out = Math.min(2.4, inside * 0.4 + 0.5);
    step.push = { x: (dx / d) * out, y: (dy / d) * out };
  }

  private remove(piece: SlimePiece) {
    this.pieces.splice(this.pieces.indexOf(piece), 1);
    if (this.smalls.length === 0) {
      this.mergeAt = null;
    }
  }

  private countDown(now: number, step: SwarmStep) {
    const smalls = this.smalls;
    if (smalls.length === 0) {
      this.mergeAt = null;
      return;
    }
    this.mergeAt ??= now + MERGE_TIME;
    if (now < this.mergeAt) {
      return;
    }
    this.mergeAt = null;
    const more = this.units < SWARM_UNITS ? 1 : 0;
    if (smalls.length === 1) {
      smalls[0].worth += more;
      if (more > 0) {
        this.enter(smalls[0], "idle", now, MEDIUM_REST);
        step.merged = { x: smalls[0].x, y: smalls[0].y };
      }
      return;
    }
    let pair: [SlimePiece, SlimePiece] = [smalls[0], smalls[1]];
    for (const [i, a] of smalls.entries()) {
      for (const b of smalls.slice(i + 1)) {
        if (away(a, b) < away(pair[0], pair[1])) {
          pair = [a, b];
        }
      }
    }
    const [a, b] = pair;
    a.worth += b.worth + more;
    a.from = { x: a.x, y: a.y };
    a.to = this.inside({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    this.enter(a, "fly", now, FLY_TIME);
    this.pieces.splice(this.pieces.indexOf(b), 1);
    step.merged = { x: b.x, y: b.y };
  }

  // ---- Les objets ----

  /** Le morceau qu'un missile suit : un moyen d'abord, le plus proche de lui */
  target(from?: BossAimer): SlimePiece | null {
    const mediums = this.mediums.filter((one) => one.state !== "fly");
    const free = this.pieces.filter((one) => one.state !== "fly");
    const best = mediums.length > 0 ? mediums : free;
    if (best.length === 0) {
      return null;
    }
    return from
      ? best.reduce((a, b) => (away(b, from) < away(a, from) ? b : a))
      : best[0];
  }

  /** Un morceau touché en (x, y), à `z` du sol (null : une explosion), retenu */
  find(x: number, y: number, z: number | null, radius: number, now: number) {
    const hit = this.pieces.find((one) => {
      const [wide, tall] = pieceSize(one);
      const low = pieceLift(one, now);
      return (
        one.state !== "fly" &&
        Math.hypot(one.x - x, one.y - y) < wide + radius &&
        (z === null
          ? low < radius
          : z > low - radius && z < low + tall + radius)
      );
    });
    this.touched = hit ?? this.touched;
    return hit !== undefined;
  }

  /**
   * Un objet sur le morceau touché : un moyen se divise, un petit éclate ; où, null :
   * aucun
   */
  strike(now: number): (Point & { small: boolean }) | null {
    const piece = this.touched;
    this.touched = null;
    if (!piece || !this.pieces.includes(piece) || piece.state === "fly") {
      return null;
    }
    const at = { x: piece.x, y: piece.y, small: isSmall(piece) };
    this.remove(piece);
    if (!at.small) {
      const turn = this.random() * Math.PI * 2;
      for (let k = 0; k < piece.worth; k++) {
        const way = turn + (k / piece.worth) * Math.PI * 2;
        this.add(at, way, 34 + this.random() * 14, 1, now);
      }
    }
    return at;
  }

  shift(waited: number) {
    if (this.mergeAt !== null) {
      this.mergeAt += waited;
    }
    for (const piece of this.pieces) {
      piece.since += waited;
      piece.until += waited;
    }
  }
}
