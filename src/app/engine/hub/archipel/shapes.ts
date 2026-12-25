/**
 * Les formes de relief d'une île construite : une colline, une montagne, un lac… On
 * les pose, on les tourne, on les règle ; land.ts en fait le sol. Repères : px depuis
 * le milieu de l'île, y vers le sud, caps en degrés comme les pièces (0 au sud, 90 à
 * l'est) ; 3 px = 1 m.
 */
import { type Coast, PLOT_SIZE, shoreDistance } from "./plot-shape";

export const PX_PER_METRE = 3;

export type ShapeKind =
  | "hill"
  | "mountain"
  | "plateau"
  | "ramp"
  | "cliff"
  | "volcano"
  | "valley"
  | "lake"
  | "river"
  | "cove";

/** Un bossu, un creux, une entaille de la côte (les familles du tiroir) */
export type ShapeFamily = "high" | "low" | "coast";

export interface Shape {
  id: number;
  kind: ShapeKind;
  x: number;
  y: number;
  dir: number;
  /** D'un bord à l'autre ; une rampe, une vallée, une rivière : sa longueur (px) */
  size: number;
  /** Sa hauteur, son fond ; une rivière : sa largeur ; une crique : son avancée (px) */
  height: number;
  /** De 0 à 1 : ses bords, sa pointe, son cratère, ses méandres */
  round: number;
}

/** Un réglage : au moins, au plus, à la pose (px) */
export type Range = readonly [number, number, number];

export interface ShapeInfo {
  kind: ShapeKind;
  family: ShapeFamily;
  size: Range;
  /** Null : sans hauteur (un lac se met seul au niveau du sol) */
  height: Range | null;
  round: number;
}

const m = (min: number, max: number, first: number): Range => [
  min * PX_PER_METRE,
  max * PX_PER_METRE,
  first * PX_PER_METRE,
];

/** Les formes du tiroir, dans l'ordre */
export const SHAPES: readonly ShapeInfo[] = [
  shape("hill", "high", m(40, 260, 120), m(4, 50, 24), 0.8),
  shape("mountain", "high", m(90, 320, 200), m(25, 110, 70), 0.25),
  shape("plateau", "high", m(50, 300, 140), m(4, 40, 14), 0.6),
  shape("ramp", "high", m(30, 180, 80), m(3, 30, 10), 0.3),
  shape("cliff", "high", m(30, 200, 90), m(5, 50, 18), 0.5),
  shape("volcano", "high", m(100, 300, 190), m(20, 90, 50), 0.4),
  shape("valley", "low", m(60, 360, 180), m(3, 60, 20), 0.5),
  shape("lake", "low", m(30, 220, 90), null, 0.6),
  shape("river", "low", m(60, 500, 260), m(16, 45, 24), 0.5),
  shape("cove", "coast", m(40, 220, 110), m(20, 140, 70), 0.7),
];

function shape(
  kind: ShapeKind,
  family: ShapeFamily,
  size: Range,
  height: Range | null,
  round: number
): ShapeInfo {
  return { kind, family, size, height, round };
}

export const MAX_SHAPES = 40;
/** Un lac n'a pas de hauteur : cette valeur, pour l'enregistrement */
const NO_HEIGHT = 0;

export const infoOf = (kind: ShapeKind): ShapeInfo =>
  SHAPES.find((one) => one.kind === kind);

const within = (value: number, [min, max]: Range) =>
  Math.max(min, Math.min(max, value));

/** Une forme remise dans ses bornes */
export function clampShape(shape: Shape): Shape {
  const { size, height } = infoOf(shape.kind);
  const reach = PLOT_SIZE / 2;
  return {
    ...shape,
    x: Math.max(-reach, Math.min(reach, shape.x)),
    y: Math.max(-reach, Math.min(reach, shape.y)),
    dir: ((shape.dir % 360) + 360) % 360,
    size: within(shape.size, size),
    height: height ? within(shape.height, height) : NO_HEIGHT,
    round: Math.max(0, Math.min(1, shape.round)),
  };
}

/** Une forme neuve, à ses réglages de départ */
export function newShape(
  kind: ShapeKind,
  x: number,
  y: number,
  id: number
): Shape {
  const { size, height, round } = infoOf(kind);
  return {
    id,
    kind,
    x,
    y,
    // (une crique, une rampe : vers le milieu de l'île)
    dir: (Math.round((Math.atan2(-x, -y) * 180) / Math.PI) + 360) % 360,
    size: size[2],
    height: height?.[2] ?? NO_HEIGHT,
    round,
  };
}

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Une rampe, une vallée : sa largeur pour sa longueur */
const RAMP_WIDE = 0.7;
const VALLEY_WIDE = 0.55;
/** Les crêtes d'une vallée : à cette part de sa demi-largeur ; son fond, sous l'herbe */
const CREST = 0.62;
const VALLEY_DIG = 9;
/** Un à-pic : une case (px) */
const SHEER = 16;
/** Les bords d'un plateau montent d'autant, pour un px à plat */
const PLATEAU_SLOPE = 0.9;
/** Le cratère d'un volcan : son rayon sur celui du volcan, sa lave sous le bord */
const CRATER = [0.16, 0.36] as const;
const LAVA_SHARE = 0.72;
const LAVA_DROP = 0.2;
/** Les crêtes d'une montagne */
const RIDGES = 0.2;

/** Le point (x, y) vu de la forme : vers son cap, vers sa gauche (px) */
export function local(shape: Shape, x: number, y: number): [number, number] {
  const angle = (shape.dir * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const [dx, dy] = [x - shape.x, y - shape.y];
  return [dx * sin + dy * cos, dx * cos - dy * sin];
}

/** L'inverse de `local` */
export function fromLocal(
  shape: Shape,
  along: number,
  left: number
): { x: number; y: number } {
  const angle = (shape.dir * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return {
    x: shape.x + along * sin + left * cos,
    y: shape.y + along * cos - left * sin,
  };
}

/**
 * La distance au bord d'un carré plus ou moins arrondi, tourné (px, négative dedans) :
 * `round` à 1, un cercle
 */
function blockDistance(shape: Shape, u: number, v: number): number {
  const half = shape.size / 2;
  const corner = half * mix(0.12, 1, shape.round);
  const qx = Math.abs(u) - half + corner;
  const qy = Math.abs(v) - half + corner;
  return (
    Math.hypot(Math.max(0, qx), Math.max(0, qy)) +
    Math.min(0, Math.max(qx, qy)) -
    corner
  );
}

/** Le rayon du cratère d'un volcan, celui de sa lave (px) */
export function craterOf(shape: Shape): { rim: number; lava: number } {
  const rim = (shape.size / 2) * mix(CRATER[0], CRATER[1], shape.round);
  return { rim, lava: rim * LAVA_SHARE };
}

/**
 * Ce qu'une forme ajoute au sol à cet endroit (px ; le fond d'une vallée : négatif).
 * L'eau (lac, rivière, crique) n'ajoute rien : waterDistance
 */
export function liftOf(shape: Shape, x: number, y: number): number {
  const [u, v] = local(shape, x, y);
  const half = shape.size / 2;
  const r = Math.hypot(u, v) / half;
  const { height, round } = shape;
  switch (shape.kind) {
    case "hill": {
      return r < 1 ? height * mix((1 - r) ** 1.5, smooth(1 - r), round) : 0;
    }
    case "mountain": {
      if (r >= 1) {
        return 0;
      }
      const angle = Math.atan2(v, u);
      const ridge =
        Math.sin(angle * 5 + 1) * 0.6 + Math.sin(angle * 9 + 4) * 0.4;
      const rough = 1 + RIDGES * (1 - round) * ridge * 4 * r * (1 - r);
      return height * mix((1 - r) ** 1.15, smooth(1 - r), round) * rough;
    }
    case "plateau": {
      const edge = Math.min(
        half * 0.8,
        Math.max(SHEER, height / PLATEAU_SLOPE)
      );
      return height * smooth(-blockDistance(shape, u, v) / edge);
    }
    case "cliff": {
      return (
        height * Math.max(0, Math.min(1, -blockDistance(shape, u, v) / SHEER))
      );
    }
    case "ramp": {
      const t = (u + half) / shape.size;
      const side = (half * RAMP_WIDE - Math.abs(v)) / SHEER;
      if (t <= 0 || side <= 0 || u >= half) {
        return 0;
      }
      return (
        height *
        t ** (1 + round) *
        Math.min(1, side) *
        Math.min(1, (half - u) / SHEER)
      );
    }
    case "volcano": {
      if (r >= 1) {
        return 0;
      }
      const { rim, lava } = craterOf(shape);
      const c = rim / half;
      if (r >= c) {
        return height * ((1 - r) / (1 - c)) ** 1.2;
      }
      const down = Math.min(1, (c - r) / Math.max(0.01, c - lava / half));
      return height * (1 - LAVA_DROP * down);
    }
    case "valley": {
      const s = Math.abs(v) / (half * VALLEY_WIDE);
      const ridge =
        s < CREST ? 1 - valleyFloor(shape, s) : smooth((1 - s) / (1 - CREST));
      const dig = VALLEY_DIG * valleyFloor(shape, s);
      return (Math.max(0, height - VALLEY_DIG) * ridge - dig) * along(shape, u);
    }
    default: {
      return 0;
    }
  }
}

/** Le creux d'une vallée : 1 au fond, 0 dès ses crêtes */
function valleyFloor({ round }: Shape, s: number): number {
  const flat = 0.12 + round * 0.24;
  return smooth((CREST - s) / (CREST - flat));
}

/** Les deux bouts d'une vallée s'ouvrent */
const along = ({ size }: Shape, u: number) =>
  smooth((size / 2 - Math.abs(u)) / (size * 0.18));

/** Une vallée coupe ce qui s'élève là : de 0 (rien) à 1 (jusqu'à l'herbe) */
export function cutOf(shape: Shape, x: number, y: number): number {
  if (shape.kind !== "valley") {
    return 0;
  }
  const [u, v] = local(shape, x, y);
  const s = Math.abs(v) / ((shape.size / 2) * VALLEY_WIDE);
  return valleyFloor(shape, s) * along(shape, u);
}

/** Le milieu d'une rivière à cette distance le long de son cap : son écart (px) */
function meander(shape: Shape, u: number): number {
  const waves = Math.max(1, Math.round(shape.size / 420));
  return (
    shape.round *
    Math.min(150, shape.size * 0.13) *
    Math.sin((u / shape.size) * waves * 2 * Math.PI)
  );
}

/** Le milieu d'une rivière, de l'amont à l'aval, un point tous les 16 px au plus */
export function riverLine(shape: Shape): { x: number; y: number }[] {
  const steps = Math.max(2, Math.ceil(shape.size / 12));
  return Array.from({ length: steps + 1 }, (_, k) => {
    const u = (k / steps - 0.5) * shape.size;
    return fromLocal(shape, u, meander(shape, u));
  });
}

/** La distance au bord de l'eau d'un lac ou d'une crique (px, négative dedans) */
export function waterDistance(shape: Shape, x: number, y: number): number {
  const [u, v] = local(shape, x, y);
  const half = shape.size / 2;
  if (shape.kind === "lake") {
    const angle = Math.atan2(v, u);
    const uneven =
      Math.sin(2 * angle + 0.7) * 0.5 +
      Math.sin(3 * angle + 2.1) * 0.35 +
      Math.sin(5 * angle) * 0.15;
    return Math.hypot(u, v) - half * (1 + 0.32 * (1 - shape.round) * uneven);
  }
  if (shape.kind === "cove") {
    // (un ovale : son avancée vers son cap ; moins rond, plus carré)
    const power = mix(4, 2, shape.round);
    const [a, b] = [shape.height, half];
    const k =
      (Math.abs(u / a) ** power + Math.abs(v / b) ** power) ** (1 / power);
    return (k - 1) * Math.min(a, b);
  }
  return Infinity;
}

/** Jusqu'où une forme change le sol, depuis son milieu (px) */
export function reachOf(shape: Shape): number {
  switch (shape.kind) {
    case "lake": {
      return shape.size * 0.66;
    }
    case "river": {
      return shape.size / 2 + 150 + shape.height;
    }
    case "cove": {
      return Math.max(shape.size / 2, shape.height) * 1.2;
    }
    case "valley": {
      return shape.size * 0.6;
    }
    case "plateau":
    case "cliff":
    case "ramp": {
      return shape.size * 0.72;
    }
    default: {
      return shape.size / 2;
    }
  }
}

const OUTLINE = 64;

/** Son contour, pour le montrer : des points tout autour (fermé) */
export function outlineOf(shape: Shape): { x: number; y: number }[] {
  const half = shape.size / 2;
  if (shape.kind === "river") {
    const line = riverLine(shape);
    const side = (way: 1 | -1) =>
      line.map((point, k) => {
        const next = line[Math.min(line.length - 1, k + 1)];
        const last = line[Math.max(0, k - 1)];
        const long = Math.hypot(next.x - last.x, next.y - last.y) || 1;
        const off = (way * shape.height) / 2 / long;
        return {
          x: point.x + (next.y - last.y) * off,
          y: point.y - (next.x - last.x) * off,
        };
      });
    return [...side(1), ...side(-1).reverse()];
  }
  return Array.from({ length: OUTLINE }, (_, k) => {
    const angle = (k / OUTLINE) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    // (le bord cherché le long du rayon, du milieu vers le large)
    const edge = (long: number, wide: number, power: number) =>
      1 /
      (Math.abs(cos / long) ** power + Math.abs(sin / wide) ** power) **
        (1 / power);
    let reach = half;
    switch (shape.kind) {
      case "ramp": {
        reach = edge(half, half * RAMP_WIDE, 12);

        break;
      }
      case "valley": {
        reach = edge(half, half * VALLEY_WIDE, 4);

        break;
      }
      case "plateau":
      case "cliff": {
        reach = edge(half, half, mix(12, 2, shape.round));

        break;
      }
      case "cove": {
        reach = edge(shape.height, half, mix(4, 2, shape.round));

        break;
      }
      case "lake": {
        const at = fromLocal(shape, cos * half, sin * half);
        reach = half - waterDistance(shape, at.x, at.y);

        break;
      }
      // No default
    }
    return fromLocal(shape, cos * reach, sin * reach);
  });
}

/** Une forme sous ce point : la plus petite, si plusieurs s'y trouvent */
export function shapeAt(
  shapes: readonly Shape[],
  x: number,
  y: number
): Shape | null {
  let best: Shape | null = null;
  for (const one of shapes) {
    if (holds(one, x, y) && (!best || one.size < best.size)) {
      best = one;
    }
  }
  return best;
}

/** Une rivière se vise un peu à côté (px) */
const RIVER_REACH = 18;

function holds(shape: Shape, x: number, y: number): boolean {
  const [u, v] = local(shape, x, y);
  const half = shape.size / 2;
  switch (shape.kind) {
    case "lake":
    case "cove": {
      return waterDistance(shape, x, y) < 0;
    }
    case "river": {
      return (
        Math.abs(u) < half &&
        Math.abs(v - meander(shape, u)) < shape.height / 2 + RIVER_REACH
      );
    }
    case "ramp": {
      return Math.abs(u) < half && Math.abs(v) < half * RAMP_WIDE;
    }
    case "valley": {
      return Math.abs(u) < half && Math.abs(v) < half * VALLEY_WIDE;
    }
    case "plateau":
    case "cliff": {
      return blockDistance(shape, u, v) < 0;
    }
    default: {
      return Math.hypot(u, v) < half;
    }
  }
}

/** Pourquoi une forme ne se pose pas là ; null : elle y va */
export type ShapeFault = "sea" | "inland" | "full";

/** Le milieu d'une forme reste à terre ; une crique, elle, entame la côte */
export function shapeFault(
  shapes: readonly Shape[],
  one: Shape,
  coast: Coast
): ShapeFault | null {
  if (
    shapes.length >= MAX_SHAPES &&
    !shapes.some((other) => other.id === one.id)
  ) {
    return "full";
  }
  const inland = shoreDistance(coast, one.x, one.y);
  if (one.kind === "cove") {
    return inland > one.height * 0.8 ? "inland" : null;
  }
  return inland < 0 ? "sea" : null;
}
