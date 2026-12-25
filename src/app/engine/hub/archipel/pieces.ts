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
  /** À gauche (1) ou à droite (-1) */
  side: 1 | -1;
  /** Elle monte (1) ou descend (-1) */
  rise: 1 | -1;
  /** Un virage de 45° au lieu de 90° */
  half?: boolean;
}

export interface Piece extends Pose, Variant {
  id: number;
  kind: PieceKind;
  /** Un raccord : sa pose d'arrivée, la force de ses deux tangentes (px) */
  link?: Pose & { pull: number };
}

export type PathPoint = Pose;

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
/** Les morceaux d'une courbe libre mesurés pour l'avancer d'un pas régulier */
const CURVE_PARTS = 96;

export type PieceFamily = "straight" | "turn" | "height";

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
];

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
    case "tight": {
      return TURNS;
    }
    case "chicane": {
      return SIDES;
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
    case "turn": {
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

/** Une pièce libre : la chicane et le raccord, en courbe de Bézier */
function curveOf(piece: Piece): { to: Pose; pull: number } | null {
  if (piece.kind === "link") {
    return { to: piece.link, pull: piece.link.pull };
  }
  if (piece.kind !== "chicane") {
    return null;
  }
  const { sin, cos } = way(piece.dir);
  const shift = CHICANE.shift * piece.side;
  return {
    to: {
      x: piece.x + sin * CHICANE.length + cos * shift,
      y: piece.y + cos * CHICANE.length - sin * shift,
      dir: piece.dir,
      level: piece.level,
    },
    pull: CHICANE.length / 2,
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

/** Le tracé de la pièce, de son départ à son arrivée, par pas réguliers */
export function pathOf(piece: Piece, step = PATH_STEP): PathPoint[] {
  const curve = curveOf(piece);
  const line = curve ? bezier(piece, curve.to, curve.pull) : null;
  const walked = line ? walk(line) : null;
  const length = walked?.length ?? lengthOf(piece);
  const arc = arcOf(piece);
  const climb = climbOf(piece);
  const { sin, cos } = way(piece.dir);
  const count = Math.max(1, Math.ceil(length / step - 1e-9));
  const points: PathPoint[] = [];
  for (let k = 0; k <= count; k++) {
    const t = k / count;
    const level = piece.level + climb * smooth(t);
    if (k === count) {
      // (le bout exact : la pièce suivante y commence)
      points.push(endOf(piece));
    } else if (line) {
      points.push({ ...line.at(walked.share(t)), level });
    } else if (arc) {
      points.push({ ...onArc(piece, arc, t), level });
    } else {
      points.push({
        x: piece.x + sin * length * t,
        y: piece.y + cos * length * t,
        dir: degrees(piece.dir),
        level,
      });
    }
  }
  return points;
}
