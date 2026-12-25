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
  limbsOf,
  ownerOf,
  pathOf,
  startOf,
  variantsOf,
} from "./pieces";
import { type Coast, shoreDistance } from "./plot-shape";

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
/** Un raccord : sa longueur (px), son virage le plus serré, sa pente */
export const LINK = { min: 64, max: 640, radius: 120, slope: 0.2 };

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

/** Un raccourci : le plus court des deux chemins d'une fourche à celle qui le réunit */
export interface ShortCut {
  parts: LoopPart[];
  /** Ce qu'il remplace dans la boucle : `count` pièces à partir de `from` */
  from: number;
  count: number;
}

export interface Loop {
  /** Une fourche y est l'un de ses deux chemins (pieces.ts `limbsOf`) */
  parts: LoopPart[];
  length: number;
  shorts: ShortCut[];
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

/** Tout ce que couvre une pièce : son tracé ; d'une fourche, ses deux chemins */
export function footprint(piece: Piece): readonly PathPoint[] {
  const [whole, branch] = limbsOf(piece);
  return branch
    ? [...trackPath(whole), ...trackPath(branch)]
    : trackPath(whole);
}

const around = (pose: Pose): Pose => ({
  ...pose,
  dir: degrees(pose.dir + 180),
});

const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

const ends = new WeakMap<Piece, readonly [TrackEnd, TrackEnd]>();

/** Les deux bouts d'un chemin (pieces.ts `limbsOf`), toujours les mêmes objets */
function endsOf(limb: Piece): readonly [TrackEnd, TrackEnd] {
  let found = ends.get(limb);
  if (!found) {
    found = [
      { piece: limb, at: "start", pose: around(startOf(limb)) },
      { piece: limb, at: "end", pose: endOf(limb) },
    ];
    ends.set(limb, found);
  }
  return found;
}

/** Le départ du virage d'une fourche : dans son tronc, rien ne s'y attache */
const isHeld = (end: TrackEnd) =>
  end.piece.kind === "branch" && end.at === "start";

/** Les bouts où une pièce s'attache : deux ; d'une fourche, trois */
const openEnds = (piece: Piece): TrackEnd[] =>
  limbsOf(piece)
    .flatMap((limb) => endsOf(limb))
    .filter((end) => !isHeld(end));

function touch(a: Pose, b: Pose): boolean {
  return (
    Math.hypot(a.x - b.x, a.y - b.y) <= TOUCH.distance &&
    Math.abs(a.level - b.level) <= TOUCH.level &&
    gap(a.dir, b.dir + 180) <= TOUCH.angle
  );
}

function mateOf(pieces: readonly Piece[], end: TrackEnd): TrackEnd | null {
  if (isHeld(end)) {
    return null;
  }
  for (const piece of pieces) {
    for (const other of openEnds(piece)) {
      if (other !== end && touch(end.pose, other.pose)) {
        return other;
      }
    }
  }
  return null;
}

type Mates = ReadonlyMap<TrackEnd, TrackEnd | null>;
const mated = new WeakMap<readonly Piece[], Mates>();

/** Ce qui s'attache à chaque bout de la piste (gardé : la liste ne change jamais) */
function matesOf(pieces: readonly Piece[]): Mates {
  let found = mated.get(pieces);
  if (!found) {
    const all = pieces.flatMap((piece) => openEnds(piece));
    found = new Map(
      all.map((end) => [
        end,
        all.find((other) => other !== end && touch(end.pose, other.pose)) ??
          null,
      ])
    );
    mated.set(pieces, found);
  }
  return found;
}

/** Les bouts où rien n'est encore attaché */
export function freeEnds(pieces: readonly Piece[]): TrackEnd[] {
  return [...matesOf(pieces)]
    .filter(([, mate]) => mate === null)
    .map(([end]) => ({ ...end, piece: ownerOf(end.piece) }));
}

const otherEnd = (end: TrackEnd): TrackEnd =>
  endsOf(end.piece)[end.at === "start" ? 1 : 0];

/** Une pièce au bout d'une autre ; montante au dernier niveau, elle redescend */
function attached(want: Want, pose: Pose, id: number): Piece {
  const { kind, side, half, flip } = want;
  const rises = kind === "climb" || kind === "climbTurn";
  const level = pose.level + want.rise;
  const rise =
    rises && (level < 0 || level > LEVEL_TOP)
      ? (-want.rise as 1 | -1)
      : want.rise;
  const piece = { id, kind, side, rise, ...(half ? { half } : {}), ...pose };
  return flip ? turnedAbout(piece) : piece;
}

/** Une fourche sur la même droite, son tronc à l'autre bout */
export const turnedAbout = (piece: Piece): Piece => {
  const { x, y, dir, level } = around(endOf(piece));
  return { ...piece, x, y, dir, level };
};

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
    for (const point of footprint(piece)) {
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
  const seen = new Set<Piece>();
  const mates = matesOf(pieces);
  const follow = (from: TrackEnd): Run => {
    const parts: LoopPart[] = [];
    // (`from` : le bout par où l'on entre dans la première pièce)
    let entry: TrackEnd | null = from;
    while (entry && !seen.has(entry.piece)) {
      seen.add(entry.piece);
      parts.push({ piece: entry.piece, back: entry.at === "end" });
      entry = mates.get(otherEnd(entry)) ?? null;
    }
    return { parts, closed: entry !== null };
  };
  const runs: Run[] = [];
  const limbs = pieces.flatMap((piece) => limbsOf(piece));
  const all = limbs.flatMap((limb) => endsOf(limb));
  // (d'abord ce qui a un bout : la piste ouverte, le virage d'une fourche)
  for (const end of [
    ...all.filter((one) => mates.get(one) === null),
    ...all.filter((one) => isHeld(one)),
    ...limbs.map((limb) => endsOf(limb)[0]),
  ]) {
    if (!seen.has(end.piece)) {
      runs.push(follow(end));
    }
  }
  return runs;
}

const runLength = (parts: readonly LoopPart[]) =>
  parts.reduce((sum, part) => sum + lengthOf(part.piece), 0);

/** Une suite de pièces sans choix, et ce qui l'arrête */
interface Strand {
  parts: LoopPart[];
  stop:
    /** Rien au bout */
    | { at: "dead" }
    /** Revenue au bout voulu */
    | { at: "home" }
    /** Au tronc d'une fourche : deux chemins */
    | { at: "split"; fork: Piece }
    /** Sortie d'une fourche par son tronc : deux chemins réunis */
    | { at: "merge"; fork: Piece };
}

/** De ce bout au prochain choix, au bout de la piste, ou jusqu'à `home` */
function strandOf(
  mates: Mates,
  from: TrackEnd | null,
  home: TrackEnd,
  /** Le tour a commencé avant ce bout */
  begun = true
): Strand {
  const parts: LoopPart[] = [];
  let entry = from;
  while (entry && parts.length <= mates.size) {
    if (entry === home && (begun || parts.length > 0)) {
      return { parts, stop: { at: "home" } };
    }
    const { piece, at } = entry;
    const fork = piece.kind === "fork" || piece.kind === "branch";
    if (fork && at === "start" && piece.kind === "fork") {
      return { parts, stop: { at: "split", fork: piece } };
    }
    parts.push({ piece, back: at === "end" });
    if (fork && at === "end") {
      return { parts, stop: { at: "merge", fork: ownerOf(piece) } };
    }
    entry = mates.get(otherEnd(entry)) ?? null;
  }
  return { parts, stop: { at: "dead" } };
}

/** Un tour depuis ce bout ; null : il n'y revient pas, ou deux chemins se perdent */
function tourFrom(mates: Mates, home: TrackEnd): Loop | null {
  const loop: Loop = { parts: [], length: 0, shorts: [] };
  let entry: TrackEnd | null = home;
  const trunkOf = (fork: Piece) => mates.get(endsOf(fork)[0]) ?? null;
  const add = (parts: readonly LoopPart[]) => {
    loop.parts.push(...parts);
    loop.length += runLength(parts);
  };
  for (let guard = 0; guard <= mates.size; guard++) {
    const begun = loop.parts.length > 0;
    const { parts, stop } = strandOf(mates, entry, home, begun);
    add(parts);
    if (stop.at === "home") {
      return loop;
    }
    if (stop.at === "dead") {
      return null;
    }
    if (stop.at === "merge") {
      entry = trunkOf(stop.fork);
      continue;
    }
    // (les deux chemins, leur première pièce : l'un des deux de la fourche)
    const ways = limbsOf(stop.fork).map((piece) => {
      const way = strandOf(mates, mates.get(endsOf(piece)[1]) ?? null, home);
      return { ...way, parts: [{ piece, back: false }, ...way.parts] };
    });
    const alive = ways.filter((way) => way.stop.at !== "dead");
    if (alive.length === 0) {
      return null;
    }
    alive.sort((a, b) => runLength(b.parts) - runLength(a.parts));
    const [way, short] = alive;
    if (short) {
      // (deux chemins ouverts : ils se rejoignent à la même fourche, ou l'on s'y perd)
      if (
        way.stop.at !== "merge" ||
        short.stop.at !== "merge" ||
        way.stop.fork !== short.stop.fork
      ) {
        return null;
      }
      loop.shorts.push({
        parts: short.parts,
        from: loop.parts.length,
        count: way.parts.length,
      });
    }
    add(way.parts);
    if (way.stop.at === "home") {
      return loop;
    }
    if (way.stop.at === "merge") {
      entry = trunkOf(way.stop.fork);
    } else {
      // (une autre fourche au bout)
      entry = way.stop.at === "split" ? endsOf(way.stop.fork)[0] : null;
    }
    if (!entry) {
      return null;
    }
  }
  return null;
}

/** La boucle fermée de la piste (la plus longue s'il y en a plusieurs) */
export function loopOf(pieces: readonly Piece[]): Loop | null {
  const mates = matesOf(pieces);
  const seen = new Set<Piece>();
  let best: Loop | null = null;
  for (const piece of pieces) {
    if (seen.has(piece)) {
      continue;
    }
    seen.add(piece);
    const loop = loopFrom(mates, piece);
    for (const part of loop?.parts ?? []) {
      seen.add(ownerOf(part.piece));
    }
    if (loop && loop.length > (best?.length ?? 0)) {
      best = loop;
    }
  }
  return best;
}

/** La boucle où est cette pièce, dans son sens ; null : elle n'en a pas */
function loopFrom(mates: Mates, piece: Piece): Loop | null {
  // (prise dans un des deux chemins, le tour se compte depuis une réunion)
  const merge = firstMerge(mates, endsOf(piece)[0]);
  const home = merge ? mates.get(endsOf(merge)[0]) : endsOf(piece)[0];
  return home ? tourFrom(mates, home) : null;
}

/** La première fourche dont on sort par le tronc, en suivant un chemin ou l'autre */
function firstMerge(mates: Mates, home: TrackEnd): Piece | null {
  const tried = new Set<Piece>();
  const search = (from: TrackEnd | null, begun: boolean): Piece | null => {
    const { stop } = strandOf(mates, from, home, begun);
    if (stop.at === "merge") {
      return stop.fork;
    }
    if (stop.at !== "split" || tried.has(stop.fork)) {
      return null;
    }
    tried.add(stop.fork);
    for (const limb of limbsOf(stop.fork)) {
      const found = search(mates.get(endsOf(limb)[1]) ?? null, true);
      if (found) {
        return found;
      }
    }
    return null;
  };
  return search(home, false);
}

interface Near {
  mine: "start" | "end";
  theirs: "start" | "end";
  far: number;
}

/** Par où l'on entre dans la suite en sortant par ce bout (deux chemins : deux) */
function nextOf(pieces: readonly Piece[], end: TrackEnd): TrackEnd[] {
  const [trunk, branch] = limbsOf(ownerOf(end.piece)).map(
    (limb) => endsOf(limb)[0]
  );
  const into = (entry: TrackEnd | null): TrackEnd[] =>
    entry
      ? entry.at === "start"
        ? limbsOf(entry.piece).map((limb) => endsOf(limb)[0])
        : [entry]
      : [];
  if (branch && end.at === "start") {
    // (par le tronc : dehors, ou dans l'autre chemin)
    return [
      ...into(mateOf(pieces, trunk)),
      end.piece === trunk.piece ? branch : trunk,
    ];
  }
  return into(mateOf(pieces, end));
}

/**
 * À quelle distance le long de la piste se trouvent les pièces voisines d'un chemin
 * (px, jusqu'à FOLLOW) : par quel bout de lui, par quel bout du voisin
 */
function neighbours(pieces: readonly Piece[], limb: Piece): Map<Piece, Near[]> {
  const found = new Map<Piece, Near[]>();
  for (const mine of endsOf(limb)) {
    const ahead = nextOf(pieces, mine).map((entry) => ({ entry, far: 0 }));
    for (const { entry, far } of ahead) {
      const { piece, at } = entry;
      const list = found.get(piece) ?? [];
      const known = list.some(
        (one) => one.mine === mine.at && one.theirs === at && one.far <= far
      );
      if (far >= FOLLOW || piece === limb || known) {
        continue;
      }
      list.push({ mine: mine.at, theirs: at, far });
      found.set(piece, list);
      ahead.push(
        ...nextOf(pieces, otherEnd(entry)).map((next) => ({
          entry: next,
          far: far + lengthOf(piece),
        }))
      );
    }
  }
  return found;
}

/** Les niveaux entre deux points de la piste, l'un au-dessus de l'autre (0 : mêlés) */
const levelsApart = (a: PathPoint, b: PathPoint) =>
  Math.max(0, a.level - (b.top ?? b.level), b.level - (a.top ?? a.level));

/** Pourquoi la pièce ne se pose pas là, null : elle s'y pose (`coast` : sur cette île) */
export function placeFault(
  pieces: readonly Piece[],
  piece: Piece,
  coast: Coast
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
  const edge = TRACK_HALF + TRACK_RIM + SHORE_MARGIN;
  if (footprint(piece).some((p) => shoreDistance(coast, p.x, p.y) < edge)) {
    return "sea";
  }
  const limbs = others.flatMap((other) => limbsOf(other));
  let fault: PlaceFault | null = null;
  for (const limb of limbsOf(piece)) {
    const near = neighbours([...others, piece], limb);
    for (const other of limbs) {
      const found = clash(limb, other, near.get(other) ?? []);
      if (found === "overlap") {
        return found;
      }
      fault ??= found;
    }
  }
  return fault;
}

/** Deux chemins trop près l'un de l'autre, hors de ce qui se suit (`links`) */
function clash(
  limb: Piece,
  other: Piece,
  links: readonly Near[]
): "overlap" | "low" | null {
  const path = trackPath(limb);
  const theirs = trackPath(other);
  const step = lengthOf(limb) / (path.length - 1);
  const theirStep = lengthOf(other) / (theirs.length - 1);
  let fault: "low" | null = null;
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
            (link.theirs === "start" ? j : theirs.length - 1 - j) * theirStep <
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
 * Les deux bouts à relier : ceux de la plus longue piste ouverte ; la boucle fermée,
 * ceux qui restent d'un raccourci commencé par ses deux fourches. null : rien de tel
 */
function holeOf(pieces: readonly Piece[]): [Pose, Pose] | null {
  const mates = matesOf(pieces);
  const loose: TrackEnd[] = [];
  let run: Run | null = null;
  for (const one of runsOf(pieces)) {
    if (one.closed) {
      continue;
    }
    const [first, last] = [one.parts[0], one.parts.at(-1)];
    const both = [
      endsOf(last.piece)[last.back ? 0 : 1],
      endsOf(first.piece)[first.back ? 1 : 0],
    ];
    const free = both.filter((end) => mates.get(end) === null);
    if (free.length === 1) {
      loose.push(free[0]);
    }
    if (
      free.length === 2 &&
      one.parts.length > 1 &&
      runLength(one.parts) > runLength(run?.parts ?? [])
    ) {
      run = one;
      loose.unshift(...free);
    }
  }
  if (run || loose.length === 2) {
    return [loose[0].pose, loose[1].pose];
  }
  return null;
}

/**
 * La pièce qui ferme la piste entre ses deux bouts libres quand ils sont assez
 * proches : une pièce du tiroir si l'une tombe juste, sinon un raccord ; ce qui
 * l'empêche ; null : rien à fermer encore
 */
export function linkFor(
  pieces: readonly Piece[],
  id: number,
  coast: Coast
): { piece: Piece } | { fault: LinkFault } | null {
  const gapEnds = holeOf(pieces);
  if (!gapEnds) {
    return null;
  }
  const [from, to] = [gapEnds[0], around(gapEnds[1])];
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
      if (
        touch(endOf(piece), around(to)) &&
        !placeFault(pieces, piece, coast)
      ) {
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
  return placeFault(pieces, best, coast)
    ? { fault: "blocked" }
    : { piece: best };
}

/**
 * L'empreinte d'un tracé : la même pour les mêmes pièces aux mêmes places, quels que
 * soient leur numéro et leur ordre (posée puis annulée : rien n'a changé)
 */
export function trackKey(pieces: readonly Piece[]): string {
  const near = (n: number) => Math.round(n * 10) / 10;
  const words = pieces.map(
    ({ kind, x, y, dir, level, side, rise, half, link }) =>
      [
        kind,
        ...[x, y, dir, level, side, rise, half ? 1 : 0].map((n) => near(n)),
        ...(link
          ? [link.x, link.y, link.dir, link.level, link.pull].map((n) =>
              near(n)
            )
          : []),
      ].join(",")
  );
  let hash = 0x81_1c_9d_c5;
  for (const char of words.sort().join(";")) {
    hash = Math.imul(hash ^ char.codePointAt(0), 0x01_00_01_93);
  }
  return `${pieces.length}-${(hash >>> 0).toString(36)}`;
}
