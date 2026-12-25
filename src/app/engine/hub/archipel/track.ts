/**
 * La piste d'une île construite : ses pièces posées, sans ordre ni sens. Ce qui se
 * touche se déduit de leurs poses (deux bouts au même point, face à face, au même
 * niveau) : retirer une pièce ouvre la boucle, la remettre la referme.
 */
import {
  LEVEL_HEIGHT,
  LEVEL_TOP,
  PLAIN_FAMILIES,
  PathPoint,
  Piece,
  PieceKind,
  Pose,
  CATALOG,
  TRACK_HALF,
  TRACK_RIM,
  Variant,
  degrees,
  endOf,
  lengthOf,
  pathOf,
  startOf,
  variantsOf,
} from "./pieces";
import { shoreDistance } from "./plot-shape";

export const MAX_PIECES = 120;
/** Un bout libre attire une pièce d'aussi loin (px) */
export const SNAP_REACH = 110;
/** Une pièce posée à l'écart : sur cette grille (px), à ces caps (degrés) */
const GRID = 64;
const TURN_STEP = 45;
/** Deux bouts se touchent à cela près (px, degrés, niveaux) */
const TOUCH = { distance: 1, angle: 1, level: 0.01 };
/** Deux pistes au même niveau : de milieu à milieu, au moins (px) */
const APART = 2 * TRACK_HALF + TRACK_RIM;
/** Des pièces qui se suivent : rien à comparer si près le long de la piste (px) */
const FOLLOW = 240;
/** Ce qu'il faut d'écart entre deux niveaux, l'un sur l'autre */
const CLEAR_LEVELS = 0.9;
/** De la rambarde à la côte, au moins (px) */
const SHORE_MARGIN = 20;
const LINK = { min: 64, max: 640, radius: 120, slope: 0.2 };

/** Le cap et la place d'un bout, tourné vers l'extérieur de sa pièce */
export interface TrackEnd {
  piece: Piece;
  at: "start" | "end";
  pose: Pose;
}

export interface LoopPart {
  piece: Piece;
  /** Prise à l'envers, de son arrivée à son départ */
  back: boolean;
}

export interface Loop {
  parts: LoopPart[];
  length: number;
}

export type PlaceFault =
  | "full"
  | "sea"
  | "level"
  /** Un pont posé au sol */
  | "ground"
  /** Une autre piste au même niveau */
  | "overlap"
  /** Trop peu de hauteur entre les deux */
  | "low";

export type LinkFault =
  /** Pas assez de longueur pour rattraper la hauteur */
  | "height"
  /** Un tournant trop serré */
  | "tight"
  /** Une piste ou la mer sur son chemin */
  | "blocked";

export interface Want extends Variant {
  kind: PieceKind;
  /** Posée à l'écart : son cap, son niveau */
  dir: number;
  level: number;
}

const paths = new WeakMap<Piece, PathPoint[]>();

/** Le tracé d'une pièce, gardé (les pièces ne changent jamais sur place) */
export function trackPath(piece: Piece): PathPoint[] {
  let path = paths.get(piece);
  if (!path) {
    path = pathOf(piece);
    paths.set(piece, path);
  }
  return path;
}

const around = (pose: Pose): Pose => ({
  ...pose,
  dir: degrees(pose.dir + 180),
});

const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

function endsOf(piece: Piece): [TrackEnd, TrackEnd] {
  return [
    { piece, at: "start", pose: around(startOf(piece)) },
    { piece, at: "end", pose: endOf(piece) },
  ];
}

function touch(a: Pose, b: Pose): boolean {
  return (
    Math.hypot(a.x - b.x, a.y - b.y) <= TOUCH.distance &&
    Math.abs(a.level - b.level) <= TOUCH.level &&
    gap(a.dir, b.dir + 180) <= TOUCH.angle
  );
}

function mateOf(pieces: readonly Piece[], end: TrackEnd): TrackEnd | null {
  for (const piece of pieces) {
    for (const other of endsOf(piece)) {
      if (
        (piece.id !== end.piece.id || other.at !== end.at) &&
        touch(end.pose, other.pose)
      ) {
        return other;
      }
    }
  }
  return null;
}

/** Les bouts où rien n'est encore attaché */
export function freeEnds(pieces: readonly Piece[]): TrackEnd[] {
  return pieces
    .flatMap((piece) => endsOf(piece))
    .filter((end) => mateOf(pieces, end) === null);
}

const otherEnd = (end: TrackEnd): TrackEnd =>
  endsOf(end.piece)[end.at === "start" ? 1 : 0];

/** Une pièce au bout d'une autre ; montante au dernier niveau, elle redescend */
function attached(want: Want, pose: Pose, id: number): Piece {
  const { kind, side, half } = want;
  const rises = kind === "climb" || kind === "climbTurn";
  const level = pose.level + want.rise;
  const rise =
    rises && (level < 0 || level > LEVEL_TOP)
      ? (-want.rise as 1 | -1)
      : want.rise;
  return { id, kind, side, rise, ...(half ? { half } : {}), ...pose };
}

/** Ce que vise le pointeur à un niveau (px depuis le milieu de l'île), null : le ciel */
export type Aim = (level: number) => { x: number; y: number } | null;

const away = (pose: Pose, aim: Aim): number => {
  const at = aim(pose.level);
  return at ? Math.hypot(pose.x - at.x, pose.y - at.y) : Infinity;
};

/**
 * La pièce voulue sous le pointeur : aimantée au bout libre le plus proche, dont elle
 * prend le cap et le niveau, sinon posée à l'écart ; null : le ciel
 */
export function snap(
  pieces: readonly Piece[],
  want: Want,
  aim: Aim,
  id: number
): { piece: Piece; to: TrackEnd | null } | null {
  let best = SNAP_REACH;
  let found: { piece: Piece; to: TrackEnd } | null = null;
  for (const to of freeEnds(pieces)) {
    const piece = attached(want, to.pose, id);
    const path = trackPath(piece);
    const distance = Math.min(
      away(to.pose, aim),
      away(path[path.length >> 1], aim)
    );
    if (distance <= best) {
      best = distance;
      found = { piece, to };
    }
  }
  if (found) {
    return found;
  }
  const at = aim(want.level);
  if (!at) {
    return null;
  }
  // (son milieu sous le pointeur, son départ sur la grille)
  const loose = attached(
    want,
    {
      x: 0,
      y: 0,
      dir: degrees(Math.round(want.dir / TURN_STEP) * TURN_STEP),
      level: want.level,
    },
    id
  );
  const path = trackPath(loose);
  const middle = path[path.length >> 1];
  return {
    piece: {
      ...loose,
      x: Math.round((at.x - middle.x) / GRID) * GRID,
      y: Math.round((at.y - middle.y) / GRID) * GRID,
    },
    to: null,
  };
}

/** La pièce sous le pointeur (celle du dessus d'un croisement), null : aucune */
export function pieceAt(pieces: readonly Piece[], aim: Aim): Piece | null {
  let found: Piece | null = null;
  let top = -1;
  for (const piece of pieces) {
    for (const point of trackPath(piece)) {
      if (point.level > top && away(point, aim) < TRACK_HALF) {
        found = piece;
        top = point.level;
      }
    }
  }
  return found;
}

/** Une suite de pièces attachées, d'un bout libre à l'autre, ou une boucle */
export interface Run {
  parts: LoopPart[];
  closed: boolean;
}

export function runsOf(pieces: readonly Piece[]): Run[] {
  const seen = new Set<number>();
  const follow = (from: TrackEnd): Run => {
    const parts: LoopPart[] = [];
    // (`from` : le bout par où l'on entre dans la première pièce)
    let entry: TrackEnd | null = from;
    while (entry && !seen.has(entry.piece.id)) {
      seen.add(entry.piece.id);
      parts.push({ piece: entry.piece, back: entry.at === "end" });
      entry = mateOf(pieces, otherEnd(entry));
    }
    return { parts, closed: entry !== null };
  };
  const runs: Run[] = [];
  for (const end of freeEnds(pieces)) {
    if (!seen.has(end.piece.id)) {
      runs.push(follow(end));
    }
  }
  for (const piece of pieces) {
    if (!seen.has(piece.id)) {
      runs.push(follow(endsOf(piece)[0]));
    }
  }
  return runs;
}

const runLength = (parts: readonly LoopPart[]) =>
  parts.reduce((sum, part) => sum + lengthOf(part.piece), 0);

/** La boucle fermée de la piste (la plus longue s'il y en a plusieurs) */
export function loopOf(pieces: readonly Piece[]): Loop | null {
  let best: Loop | null = null;
  for (const run of runsOf(pieces)) {
    const length = runLength(run.parts);
    if (run.closed && length > (best?.length ?? 0)) {
      best = { parts: run.parts, length };
    }
  }
  return best;
}

/**
 * À quelle distance le long de la piste se trouvent les pièces voisines de `piece`
 * (px, jusqu'à FOLLOW) : par quel bout de `piece`, par quel bout de la voisine
 */
function neighbours(
  pieces: readonly Piece[],
  piece: Piece
): Map<
  number,
  { mine: "start" | "end"; theirs: "start" | "end"; far: number }[]
> {
  const found = new Map<
    number,
    { mine: "start" | "end"; theirs: "start" | "end"; far: number }[]
  >();
  for (const mine of endsOf(piece)) {
    let far = 0;
    let entry = mateOf(pieces, mine);
    while (entry && far < FOLLOW && entry.piece.id !== piece.id) {
      const list = found.get(entry.piece.id) ?? [];
      list.push({ mine: mine.at, theirs: entry.at, far });
      found.set(entry.piece.id, list);
      far += lengthOf(entry.piece);
      entry = mateOf(pieces, otherEnd(entry));
    }
  }
  return found;
}

/** Les niveaux entre deux points de la piste, l'un au-dessus de l'autre (0 : mêlés) */
const levelsApart = (a: PathPoint, b: PathPoint) =>
  Math.max(0, a.level - (b.top ?? b.level), b.level - (a.top ?? a.level));

/** Pourquoi la pièce ne se pose pas là, null : elle s'y pose */
export function placeFault(
  pieces: readonly Piece[],
  piece: Piece
): PlaceFault | null {
  const others = pieces.filter((other) => other.id !== piece.id);
  if (others.length >= MAX_PIECES) {
    return "full";
  }
  const levels = [piece.level, endOf(piece).level];
  if (Math.min(...levels) < 0 || Math.max(...levels) > LEVEL_TOP) {
    return "level";
  }
  if (piece.kind === "bridge" && piece.level < 1) {
    return "ground";
  }
  const path = trackPath(piece);
  const edge = TRACK_HALF + TRACK_RIM + SHORE_MARGIN;
  if (path.some((point) => shoreDistance(point.x, point.y) < edge)) {
    return "sea";
  }
  const near = neighbours(others, piece);
  const step = lengthOf(piece) / (path.length - 1);
  let fault: PlaceFault | null = null;
  for (const other of others) {
    const theirs = trackPath(other);
    const theirStep = lengthOf(other) / (theirs.length - 1);
    const links = near.get(other.id) ?? [];
    for (const [i, a] of path.entries()) {
      for (const [j, b] of theirs.entries()) {
        const rise = levelsApart(a, b);
        if (rise >= CLEAR_LEVELS || Math.hypot(a.x - b.x, a.y - b.y) >= APART) {
          continue;
        }
        const follows = links.some(
          (link) =>
            (link.mine === "start" ? i : path.length - 1 - i) * step +
              link.far +
              (link.theirs === "start" ? j : theirs.length - 1 - j) *
                theirStep <
            FOLLOW
        );
        if (follows) {
          continue;
        }
        if (rise < 0.5) {
          return "overlap";
        }
        fault = "low";
      }
    }
  }
  return fault;
}

/** Le plus petit rayon d'un tracé (px) */
function tightest(path: readonly PathPoint[]): number {
  let radius = Infinity;
  for (let k = 1; k < path.length; k++) {
    const turn = (gap(path[k].dir, path[k - 1].dir) * Math.PI) / 180;
    const step = Math.hypot(
      path[k].x - path[k - 1].x,
      path[k].y - path[k - 1].y
    );
    radius = Math.min(radius, step / Math.max(turn, 1e-9));
  }
  return radius;
}

/**
 * La pièce qui ferme la piste entre ses deux bouts libres quand ils sont assez
 * proches : une pièce du tiroir si l'une tombe juste, sinon un raccord ; ce qui
 * l'empêche ; null : rien à fermer encore
 */
export function linkFor(
  pieces: readonly Piece[],
  id: number
): { piece: Piece } | { fault: LinkFault } | null {
  let run: Run | null = null;
  for (const one of runsOf(pieces)) {
    if (
      !one.closed &&
      one.parts.length > 1 &&
      runLength(one.parts) > runLength(run?.parts ?? [])
    ) {
      run = one;
    }
  }
  if (!run) {
    return null;
  }
  const last = run.parts.at(-1);
  const from = endsOf(last.piece)[last.back ? 0 : 1].pose;
  const first = run.parts[0];
  // (on arrive dans la première pièce par le bout où la suite commence)
  const to = around(endsOf(first.piece)[first.back ? 1 : 0].pose);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance > LINK.max) {
    return null;
  }
  for (const { kind, family } of CATALOG) {
    if (!PLAIN_FAMILIES.includes(family)) {
      continue;
    }
    for (const variant of variantsOf(kind)) {
      const piece: Piece = { id, kind, ...variant, ...from };
      if (touch(endOf(piece), around(to)) && !placeFault(pieces, piece)) {
        return { piece };
      }
    }
  }
  let best: Piece | null = null;
  let radius = 0;
  for (let share = 0.25; share <= 1.6; share += 0.05) {
    const pull = distance * share;
    const piece: Piece = {
      id,
      kind: "link",
      side: 1,
      rise: 1,
      ...from,
      link: { ...to, pull },
    };
    const length = lengthOf(piece);
    const round = tightest(trackPath(piece));
    if (length >= LINK.min && length <= LINK.max && round > radius) {
      best = piece;
      radius = round;
    }
  }
  if (!best || radius < LINK.radius) {
    // (les deux bouts ne se regardent pas encore : la piste n'a qu'à continuer)
    const facing = (pose: Pose) => {
      const angle = (pose.dir * Math.PI) / 180;
      return (
        Math.sin(angle) * (to.x - from.x) + Math.cos(angle) * (to.y - from.y) >
        0
      );
    };
    return facing(from) && facing(to) ? { fault: "tight" } : null;
  }
  // (la plus forte pente d'une montée en douceur : une fois et demie la moyenne)
  const climb = Math.abs(to.level - from.level) * LEVEL_HEIGHT * 1.5;
  if (climb / lengthOf(best) > LINK.slope) {
    return { fault: "height" };
  }
  return placeFault(pieces, best) ? { fault: "blocked" } : { piece: best };
}
