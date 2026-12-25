/**
 * Les pièces de piste de l'archipel (docs : cadrage du 2026-12-25), comme celles
 * d'un train en bois : chacune part d'une pose (un point, un cap, un niveau) et
 * arrive à une autre, où la suivante s'aimante. Des données et de la géométrie
 * seulement : ni dessin ni sol ici (track-decks.ts, track-race.ts).
 *
 * Repères : px, depuis le milieu de l'île construite (une île se déplace d'un
 * emplacement à l'autre sans rien changer) ; caps en degrés comme les karts
 * (sin, cos) : 0 au sud, 90 à l'est, un virage à gauche l'augmente.
 */

export type PieceKind =
  | "straight"
  | "short"
  | "turn"
  | "tight"
  | "chicane"
  | "climb"
  | "climbTurn"
  | "bridge"
  /** Une droite, une plaque de vitesse à gauche, au milieu ou à droite */
  | "boost"
  /** Une bosse : on en décolle en vitesse, on la franchit au ralenti */
  | "ramp"
  | "loop"
  /** Un virage relevé, presque un mur */
  | "wall"
  /** Un piège sur une moitié de la piste : des piques, une presse, une plaque électrique */
  | "spikes"
  | "press"
  | "shock"
  /** Une fourche : tout droit, et un virage qui part du même tronc (`limbsOf`) */
  | "fork"
  /** ...ce virage, comme une pièce à lui (jamais posé ni enregistré seul) */
  | "branch"
  /** Le raccord proposé pour fermer la boucle (track.ts) : une courbe libre */
  | "link";

export interface Pose {
  x: number;
  y: number;
  dir: number;
  level: number;
}

/** Ce qui change d'une variante à l'autre d'une même pièce */
export interface Variant {
  /** À gauche (1), à droite (-1) ; au milieu (0) : ce qui se pose sur la piste */
  side: 1 | 0 | -1;
  /** Elle monte (1) ou descend (-1) */
  rise: 1 | -1;
  /** Un virage de 45° au lieu de 90° */
  half?: boolean;
  /** Une fourche posée par son arrivée : deux chemins qui se rejoignent */
  flip?: boolean;
}

export interface Piece extends Pose, Variant {
  id: number;
  kind: PieceKind;
  /** Un raccord : sa pose d'arrivée, la force de ses deux tangentes (px) */
  link?: Pose & { pull: number };
}

export interface PathPoint extends Pose {
  /** Sur une pièce spéciale : ni départ, ni boîtes d'objets là */
  busy?: boolean;
  /** Le côté (1 : à gauche) sans bord ni rambarde : l'autre chemin d'une fourche */
  open?: 1 | -1;
  /** La piste s'enroule là : des rambardes des deux côtés, aucun pilier dessous */
  bent?: boolean;
  /** Où passent les adversaires : de cet écart à celui-là, à gauche de l'axe (px) */
  lane?: readonly [number, number];
  /** Ce que la pièce occupe au-dessus de sa piste, jusqu'à ce niveau (un looping) */
  top?: number;
}

/** Un niveau (px) : un kart et sa caméra passent dessous */
export const LEVEL_HEIGHT = 48;
export const LEVEL_TOP = 4;
/** Demi-largeur roulée, largeur des rambardes au-delà (px) */
export const TRACK_HALF = 48;
export const TRACK_RIM = 8;
/** Le pas du tracé d'une pièce, au plus (px) */
export const PATH_STEP = 16;

const STRAIGHT = 256;
const SHORT = 128;
const TURN_RADIUS = 256;
const TIGHT_RADIUS = 144;
const CLIMB = 384;
const CHICANE = { length: 384, shift: 128 };
/** Un tremplin, grand ou petit : son sommet (px), le creux de sa montée (1 : droite) */
const RAMP = { high: 36, low: 20, hollow: 1.5 };
/** Une plaque ou un piège : son milieu à cette distance de l'axe (px) */
export const ASIDE = 26;
/** Les adversaires : au milieu de la plaque à ça près, du côté libre d'un piège (px) */
const PAD_LANE = 5;
const TRAP_LANE = [16, 30];
/** De part et d'autre du milieu de la pièce, leur couloir (px) */
const LANE_LONG = 48;
/**
 * Un looping : sa piste avance de `length` et se décale de `shift`, assez pour que ses
 * deux bouts se croisent côte à côte ; son rayon (px)
 */
export const LOOP = { length: 512, shift: 192, radius: 116 };
/** Une paroi : son inclinaison au plus fort (degrés), la part du virage pour y venir */
export const WALL = { angle: 68, ease: 0.3 };
/** Le tracé d'une piste qui s'enroule : un pas plus fin (px) */
const FINE_STEP = 8;
/** Les morceaux d'une courbe libre mesurés pour l'avancer d'un pas régulier */
const CURVE_PARTS = 96;

export type PieceFamily =
  "straight" | "turn" | "height" | "speed" | "loop" | "fork" | "trap";

/** Les pièces simples : celles qu'on propose pour fermer la boucle */
export const PLAIN_FAMILIES: readonly PieceFamily[] = [
  "straight",
  "turn",
  "height",
];

/** Les pièces du tiroir, dans l'ordre */
export const CATALOG: readonly { kind: PieceKind; family: PieceFamily }[] = [
  { kind: "straight", family: "straight" },
  { kind: "short", family: "straight" },
  { kind: "turn", family: "turn" },
  { kind: "tight", family: "turn" },
  { kind: "chicane", family: "turn" },
  { kind: "climb", family: "height" },
  { kind: "climbTurn", family: "height" },
  { kind: "bridge", family: "height" },
  { kind: "boost", family: "speed" },
  { kind: "ramp", family: "speed" },
  { kind: "loop", family: "loop" },
  { kind: "wall", family: "loop" },
  { kind: "fork", family: "fork" },
  { kind: "spikes", family: "trap" },
  { kind: "press", family: "trap" },
  { kind: "shock", family: "trap" },
];
const TRAPS = new Set<PieceKind>(
  CATALOG.filter(({ family }) => family === "trap").map(({ kind }) => kind)
);
export const isTrap = (kind: PieceKind) => TRAPS.has(kind);
const SPECIAL = new Set<PieceKind>(
  CATALOG.filter(({ family }) => !PLAIN_FAMILIES.includes(family)).map(
    ({ kind }) => kind
  )
);
export const isSpecial = (kind: PieceKind) => SPECIAL.has(kind);
/** Une pièce dont la piste s'enroule (track-extras.ts en fait un ruban) */
export const isBent = (kind: PieceKind) => kind === "loop" || kind === "wall";

const LEFT: Variant = { side: 1, rise: 1 };
const RIGHT: Variant = { side: -1, rise: 1 };
const PLAIN: readonly Variant[] = [LEFT];
const SIDES: readonly Variant[] = [LEFT, RIGHT];
const TURNS: readonly Variant[] = [
  LEFT,
  RIGHT,
  { ...LEFT, half: true },
  { ...RIGHT, half: true },
];
/** Ce qui se pose sur la piste : au milieu, à gauche, à droite */
const PLACES: readonly Variant[] = [{ side: 0, rise: 1 }, LEFT, RIGHT];
/** Une fourche : à gauche, à droite ; puis par son arrivée, les chemins réunis */
const FORKS: readonly Variant[] = [
  LEFT,
  RIGHT,
  { ...LEFT, flip: true },
  { ...RIGHT, flip: true },
];
/** Un grand tremplin, un petit */
const RAMPS: readonly Variant[] = [LEFT, { ...LEFT, half: true }];
const RISES: readonly Variant[] = [LEFT, { side: 1, rise: -1 }];
const RISING_TURNS: readonly Variant[] = [
  LEFT,
  RIGHT,
  { side: 1, rise: -1 },
  { side: -1, rise: -1 },
];

/** Les variantes d'une pièce, dans l'ordre où « Tourner » les fait défiler */
export function variantsOf(kind: PieceKind): readonly Variant[] {
  switch (kind) {
    case "turn":
    case "tight":
    case "wall": {
      return TURNS;
    }
    case "chicane":
    case "loop":
    case "spikes":
    case "press":
    case "shock": {
      return SIDES;
    }
    case "ramp": {
      return RAMPS;
    }
    case "fork": {
      return FORKS;
    }
    case "boost": {
      return PLACES;
    }
    case "climb": {
      return RISES;
    }
    case "climbTurn": {
      return RISING_TURNS;
    }
    default: {
      return PLAIN;
    }
  }
}

export function degrees(dir: number): number {
  return ((dir % 360) + 360) % 360;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Le changement de niveau d'une pièce, d'un bout à l'autre */
function climbOf(piece: Piece): number {
  if (piece.kind === "link") {
    return piece.link.level - piece.level;
  }
  return piece.kind === "climb" || piece.kind === "climbTurn" ? piece.rise : 0;
}

/** Une pièce en arc : son rayon, son angle (degrés, signé) ; null : pas un arc */
function arcOf(piece: Piece): { radius: number; angle: number } | null {
  const angle = piece.side * (piece.half ? 45 : 90);
  switch (piece.kind) {
    case "turn":
    case "wall":
    case "branch": {
      return { radius: TURN_RADIUS, angle };
    }
    case "tight": {
      return { radius: TIGHT_RADIUS, angle };
    }
    case "climbTurn": {
      return { radius: TURN_RADIUS, angle: piece.side * 90 };
    }
    default: {
      return null;
    }
  }
}

/** Le sinus et le cosinus d'un cap (degrés), exacts aux quarts de tour */
function way(dir: number): { sin: number; cos: number } {
  const turn = degrees(dir);
  if (turn % 90 === 0) {
    const quarter = turn / 90;
    return { sin: [0, 1, 0, -1][quarter], cos: [1, 0, -1, 0][quarter] };
  }
  const angle = (turn * Math.PI) / 180;
  return { sin: Math.sin(angle), cos: Math.cos(angle) };
}

/** Une pièce libre : la chicane, le looping, le raccord, en courbe de Bézier */
function curveOf(piece: Piece): { to: Pose; pull: number } | null {
  if (piece.kind === "link") {
    return { to: piece.link, pull: piece.link.pull };
  }
  if (piece.kind !== "chicane" && piece.kind !== "loop") {
    return null;
  }
  const { sin, cos } = way(piece.dir);
  const { length, shift: aside } = piece.kind === "loop" ? LOOP : CHICANE;
  const shift = aside * piece.side;
  return {
    to: {
      x: piece.x + sin * length + cos * shift,
      y: piece.y + cos * length - sin * shift,
      dir: piece.dir,
      level: piece.level,
    },
    pull: length / 2,
  };
}

interface Curve {
  at: (t: number) => { x: number; y: number; dir: number };
}

function bezier(from: Pose, to: Pose, pull: number): Curve {
  const a = way(from.dir);
  const b = way(to.dir);
  const p1 = { x: from.x + a.sin * pull, y: from.y + a.cos * pull };
  const p2 = { x: to.x - b.sin * pull, y: to.y - b.cos * pull };
  return {
    at: (t) => {
      const u = 1 - t;
      const mix = (k: "x" | "y") =>
        u * u * u * from[k] +
        3 * u * u * t * p1[k] +
        3 * u * t * t * p2[k] +
        t * t * t * to[k];
      const slope = (k: "x" | "y") =>
        u * u * (p1[k] - from[k]) +
        2 * u * t * (p2[k] - p1[k]) +
        t * t * (to[k] - p2[k]);
      return {
        x: mix("x"),
        y: mix("y"),
        dir: degrees((Math.atan2(slope("x"), slope("y")) * 180) / Math.PI),
      };
    },
  };
}

/** Une courbe avancée d'un pas régulier : ses points, sa longueur */
function walk(curve: Curve): { length: number; share: (s: number) => number } {
  const lengths = [0];
  let last = curve.at(0);
  for (let k = 1; k <= CURVE_PARTS; k++) {
    const next = curve.at(k / CURVE_PARTS);
    lengths.push(lengths[k - 1] + Math.hypot(next.x - last.x, next.y - last.y));
    last = next;
  }
  const length = lengths[CURVE_PARTS];
  return {
    length,
    share: (s) => {
      const want = s * length;
      let k = 1;
      while (k < CURVE_PARTS && lengths[k] < want) {
        k++;
      }
      const span = lengths[k] - lengths[k - 1] || 1;
      return (k - 1 + (want - lengths[k - 1]) / span) / CURVE_PARTS;
    },
  };
}

export function startOf(piece: Piece): Pose {
  return { x: piece.x, y: piece.y, dir: piece.dir, level: piece.level };
}

/** Où la pièce arrive, son cap, son niveau */
export function endOf(piece: Piece): Pose {
  const level = piece.level + climbOf(piece);
  const curve = curveOf(piece);
  if (curve) {
    return { x: curve.to.x, y: curve.to.y, dir: degrees(curve.to.dir), level };
  }
  const arc = arcOf(piece);
  if (arc) {
    return { ...onArc(piece, arc, 1), level };
  }
  const { sin, cos } = way(piece.dir);
  const length = lengthOf(piece);
  return {
    x: piece.x + sin * length,
    y: piece.y + cos * length,
    dir: degrees(piece.dir),
    level,
  };
}

function onArc(
  from: Pose,
  { radius, angle }: { radius: number; angle: number },
  t: number
): { x: number; y: number; dir: number } {
  const dir = from.dir + angle * t;
  const a = way(from.dir);
  const b = way(dir);
  // (la gauche d'un cap : (cos, -sin) ; le centre, à un rayon du côté du virage)
  const r = Math.sign(angle) * radius;
  return {
    x: from.x + r * (a.cos - b.cos),
    y: from.y - r * (a.sin - b.sin),
    dir: degrees(dir),
  };
}

export function lengthOf(piece: Piece): number {
  const curve = curveOf(piece);
  if (curve) {
    return walk(bezier(piece, curve.to, curve.pull)).length;
  }
  const arc = arcOf(piece);
  if (arc) {
    return (arc.radius * Math.abs(arc.angle) * Math.PI) / 180;
  }
  switch (piece.kind) {
    case "short": {
      return SHORT;
    }
    case "climb": {
      return CLIMB;
    }
    default: {
      return STRAIGHT;
    }
  }
}

/** Les parts du tracé : régulières ; un tremplin, son arête entre deux points serrés */
function sharesOf(piece: Piece, count: number, length: number): number[] {
  const shares = Array.from({ length: count + 1 }, (_, k) => k / count);
  if (piece.kind === "ramp") {
    const crest = shares.indexOf(0.5);
    shares.splice(crest, 0, 0.5 - RAMP_CREST / length);
    shares.splice(crest + 2, 0, 0.5 + RAMP_CREST / length);
  }
  return shares;
}
/** De l'arête d'un tremplin aux points qui la gardent vive (px) */
const RAMP_CREST = 2;

/** Le dessus d'un tremplin (en niveaux) : creux, de plus en plus raide vers l'arête */
const rampAt = ({ half }: Piece, t: number) =>
  ((half ? RAMP.low : RAMP.high) / LEVEL_HEIGHT) *
  (1 - Math.abs(2 * t - 1)) ** RAMP.hollow;

/** Le couloir des adversaires au milieu d'une pièce spéciale ; undefined : libre */
function laneOf(piece: Piece): PathPoint["lane"] {
  const { kind, side } = piece;
  if (kind === "boost") {
    return [side * ASIDE - PAD_LANE, side * ASIDE + PAD_LANE];
  }
  if (!isTrap(kind)) {
    return undefined;
  }
  const [near, far] = TRAP_LANE;
  return side > 0 ? [-far, -near] : [near, far];
}

/**
 * Les deux chemins d'une fourche partent l'un sur l'autre : le virage un rien plus
 * bas (en niveaux), jusqu'à ce qu'il sorte de la droite (part du virage)
 */
const BRANCH = { sink: 0.012, apart: 50 / 90 };

/** Jusqu'où monte ce que la pièce porte (en niveaux) ; undefined : rien à compter */
function topOf({ kind, level }: Piece): number | undefined {
  switch (kind) {
    case "loop": {
      return level + (2 * LOOP.radius) / LEVEL_HEIGHT;
    }
    case "wall": {
      return level + (2 * TRACK_HALF) / LEVEL_HEIGHT;
    }
    case "press": {
      return level + 1;
    }
    default: {
      return undefined;
    }
  }
}

/** Le tracé de la pièce, de son départ à son arrivée, par pas réguliers */
export function pathOf(
  piece: Piece,
  step = isBent(piece.kind) ? FINE_STEP : PATH_STEP
): PathPoint[] {
  const curve = curveOf(piece);
  const line = curve ? bezier(piece, curve.to, curve.pull) : null;
  const walked = line ? walk(line) : null;
  const length = walked?.length ?? lengthOf(piece);
  const arc = arcOf(piece);
  const climb = climbOf(piece);
  const { sin, cos } = way(piece.dir);
  const count = Math.max(1, Math.ceil(length / step - 1e-9));
  const points: PathPoint[] = [];
  const more: Partial<PathPoint> = {
    ...(isSpecial(piece.kind) ? { busy: true } : {}),
    ...(isBent(piece.kind) ? { bent: true } : {}),
    ...(piece.kind === "fork" ? { open: piece.side < 0 ? -1 : 1 } : {}),
  };
  const top = topOf(piece);
  if (top !== undefined) {
    more.top = top;
  }
  const lane = laneOf(piece);
  for (const t of sharesOf(piece, count, length)) {
    if (lane) {
      const inside = Math.abs(t - 0.5) * length <= LANE_LONG;
      more.lane = inside ? lane : undefined;
    }
    let bump = piece.kind === "ramp" ? rampAt(piece, t) : 0;
    if (piece.kind === "branch") {
      more.open = t < BRANCH.apart ? (piece.side < 0 ? 1 : -1) : undefined;
      bump = -BRANCH.sink * (1 - smooth(t));
    }
    const level = piece.level + climb * smooth(t) + bump;
    if (t === 1) {
      // (le bout exact : la pièce suivante y commence)
      points.push({ ...more, ...endOf(piece) });
    } else if (line) {
      points.push({ ...more, ...line.at(walked.share(t)), level });
    } else if (arc) {
      points.push({ ...more, ...onArc(piece, arc, t), level });
    } else {
      points.push({
        ...more,
        x: piece.x + sin * length * t,
        y: piece.y + cos * length * t,
        dir: degrees(piece.dir),
        level,
      });
    }
  }
  return points;
}

const limbs = new WeakMap<Piece, readonly Piece[]>();
const owners = new WeakMap<Piece, Piece>();

/** Les chemins d'une pièce : elle seule ; d'une fourche, la droite puis son virage */
export function limbsOf(piece: Piece): readonly Piece[] {
  let found = limbs.get(piece);
  if (!found) {
    if (piece.kind === "fork") {
      const branch: Piece = { ...piece, kind: "branch" };
      owners.set(branch, piece);
      found = [piece, branch];
    } else {
      found = [piece];
    }
    limbs.set(piece, found);
  }
  return found;
}

/** La pièce posée à qui appartient ce chemin */
export const ownerOf = (limb: Piece): Piece => owners.get(limb) ?? limb;
