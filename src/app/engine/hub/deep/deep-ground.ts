import type { DiveFlow, DiveWater } from "../progression/dive";
import { cityFlow } from "./city/city-water";
import { ELBOW, GLOW_HALL, HALL, WELL } from "../grotto/grotto-deep";
import {
  DEEP_LIFTS,
  DEEP_PATHS,
  DEEP_SEED,
  DEEP_SIZE,
  DEEP_ZONES,
  DeepSpot,
  GATE_RADIUS,
  PASSAGE,
  PASSAGE_HALF,
  PASSAGE_HIGH,
  PATH_CLEAR,
  deepZone,
  toLine,
  toPath,
  trenchAt,
} from "./deep-layout";

/**
 * Le sol du grand fond (deep-layout.ts) : ses hauteurs sur une grille, ses décors
 * pleins, ses courants. C'est l'eau où le kart plonge (progression/dive.ts DiveWater),
 * dans le repère (u, v) du fond. Pur, sans three.js : les facettes dessinées
 * (deep-view.ts) sont celles de cette grille, le kart roule exactement dessus.
 */

/** Le côté d'une case (px) */
export const DEEP_CELL = 20;
export const DEEP_POINTS = DEEP_SIZE / DEEP_CELL + 1;
/** Les falaises du bord montent jusque-là (au-dessus de la surface) */
const RIM = 70;
/** Le dessus des crêtes entre les zones : on nage par-dessus */
const RIDGE = -78;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Un nombre 0..1 par case (le même à chaque chargement) */
function hash(i: number, j: number, lot: number): number {
  let h =
    Math.imul(i, 374_761_393) ^
    Math.imul(j, 668_265_263) ^
    (DEEP_SEED + lot * 7919);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

/** Un bruit doux (-1..1), une bosse tous les `size` px */
export function deepNoise(
  u: number,
  v: number,
  size: number,
  lot: number
): number {
  const x = u / size;
  const y = v / size;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const s = smooth(0, 1, x - i);
  const t = smooth(0, 1, y - j);
  return (
    mix(
      mix(hash(i, j, lot), hash(i + 1, j, lot), s),
      mix(hash(i, j + 1, lot), hash(i + 1, j + 1, lot), s),
      t
    ) *
      2 -
    1
  );
}

/** Une place plate : son milieu, son rayon, sa hauteur (les bâtiments posés dessus) */
export interface DeepFlat {
  u: number;
  v: number;
  r: number;
  h: number;
}

export const DEEP_FLATS: readonly DeepFlat[] = [
  // le parvis du temple, la place du carrefour, celle du village
  { u: 1980, v: 560, r: 190, h: -235 },
  { u: 1980, v: 860, r: 90, h: -235 },
  { u: 1760, v: 1620, r: 110, h: -205 },
  { u: 3110, v: 2850, r: 170, h: -430 },
  // le galion et le sous-marin
  { u: 2780, v: 1310, r: 130, h: -274 },
  { u: 3060, v: 1560, r: 80, h: -276 },
  // la cloche du scaphandrier, dans les algues
  { u: 990, v: 1022, r: 62, h: -224 },
  // la tour de l'horloge, sa spirale autour (city/city-course.ts)
  { u: 2290, v: 480, r: 165, h: -235 },
  ...DEEP_LIFTS.map((gate) => ({
    u: gate.u,
    v: gate.v,
    r: 46,
    h: gate.floor ?? deepZone(gate.zone).floor,
  })),
];

/** Le fond sans la fosse, ni le village, ni les places : les zones fondues entre elles */
function plain(u: number, v: number): number {
  let sum = 0;
  let share = 0;
  let inner = Infinity;
  let outer = Infinity;
  for (const zone of DEEP_ZONES) {
    if (zone.id === "village" || zone.id === "boyau") {
      continue;
    }
    const d = Math.hypot(u - zone.u, v - zone.v);
    // (la fosse compte ici comme son bord, à la hauteur du carrefour)
    const floor = zone.id === "fosse" ? -250 : zone.floor;
    const w = Math.exp(-2.4 * (d / zone.r) ** 2) + 0.002 * (zone.r / (d + 40));
    sum += floor * w;
    share += w;
    inner = Math.min(inner, d - zone.r);
    outer = Math.min(outer, d - zone.r - 130);
  }
  const path = toPath(u, v);
  inner = Math.min(inner, path - PATH_CLEAR);
  outer = Math.min(outer, path - PATH_CLEAR - 190);
  const rough = smooth(PATH_CLEAR * 0.3, PATH_CLEAR, path);
  let h = sum / share;
  h += deepNoise(u, v, 190, 1) * 14 * rough;
  h += deepNoise(u, v, 62, 2) * 5 * rough;
  // (les crêtes entre les zones, découpées en marches)
  const ridge = RIDGE + deepNoise(u, v, 120, 3) * 46;
  h = mix(h, Math.max(h, ridge), smooth(0, 170, inner));
  return mix(h, RIM, smooth(0, 150, outer + deepNoise(u, v, 90, 4) * 34));
}

/** La hauteur du passage caché à la part `t` de sa longueur */
export function passageFloor(t: number): number {
  return mix(deepZone("fosse").floor + 6, deepZone("village").floor, t);
}

/** La hauteur du coude à la part `t` de sa longueur */
const elbowFloor = (t: number) => mix(WELL.floor, GLOW_HALL.floor, t);

/** Le boyau de la grotte creusé dans la falaise (Infinity : pas là) */
function burrowFloor(u: number, v: number): number {
  if (u < 2580 || v > 640) {
    return Infinity;
  }
  const chip = deepNoise(u, v, 44, 11) * 13;
  const cut = (d: number, r: number, floor: number, soft = 44) =>
    floor + smooth(r, r + soft, d + chip) * 560;
  const elbow = toLine(ELBOW, u, v);
  const flat = deepNoise(u, v, 52, 12) * 4;
  return (
    Math.min(
      cut(toLine(HALL.line, u, v).d, HALL.r, HALL.floor),
      cut(Math.hypot(u - WELL.u, v - WELL.v), WELL.r, WELL.floor, 30),
      cut(
        Math.hypot(u - GLOW_HALL.u, v - GLOW_HALL.v),
        GLOW_HALL.r,
        GLOW_HALL.floor
      ),
      elbowFloor(elbow.t) +
        smooth(PASSAGE_HALF - 6, PASSAGE_HALF + 34, elbow.d) * 560
    ) + flat
  );
}

/** La hauteur du fond en (u, v), avant la grille */
export function deepFloor(u: number, v: number): number {
  let h = plain(u, v);
  const village = deepZone("village");
  const home = Math.hypot(u - village.u, v - village.v);
  // La muraille du village : elle dépasse la surface, tout autour
  const wall = smooth(village.r + 190, village.r + 110, home);
  h = mix(h, RIM, wall);
  h = mix(
    h,
    village.floor + deepNoise(u, v, 70, 5) * 5 * smooth(150, 230, home),
    smooth(village.r + 62, village.r - 6, home + deepNoise(u, v, 50, 6) * 12)
  );
  // La fosse, ses bords en terrasses
  const trench = trenchAt(u, v);
  if (trench < 1.3) {
    const t = smooth(1.12, 0.74, trench + deepNoise(u, v, 80, 7) * 0.05);
    const steps = (Math.floor(t * 4) + smooth(0.55, 1, (t * 4) % 1)) / 4;
    const deep =
      deepZone("fosse").floor +
      deepNoise(u, v, 110, 8) * 14 +
      deepNoise(u, v, 40, 9) * 4;
    h = Math.min(h, mix(h, deep, steps));
  }
  // Le passage caché, creusé dans la muraille (sa voûte : deepLid)
  const way = toLine(PASSAGE, u, v);
  if (way.d < PASSAGE_HALF + 40) {
    const cut =
      passageFloor(way.t) +
      smooth(PASSAGE_HALF - 6, PASSAGE_HALF + 34, way.d) * 560;
    h = Math.min(h, cut);
  }
  h = Math.min(h, burrowFloor(u, v));
  for (const flat of DEEP_FLATS) {
    const d = Math.hypot(u - flat.u, v - flat.v);
    if (d < flat.r * 1.4) {
      h = mix(h, flat.h, smooth(flat.r * 1.4, flat.r, d));
    }
  }
  // (au bout du monde : la falaise, toujours)
  const edge = Math.min(u, v, DEEP_SIZE - u, DEEP_SIZE - v);
  return mix(RIM, h, smooth(0, 70, edge));
}

/** La voûte du passage (sa face d'en dessous) près de (u, v) */
export function deepRoof(u: number, v: number): number {
  return (
    (v < 1000
      ? elbowFloor(toLine(ELBOW, u, v).t)
      : passageFloor(toLine(PASSAGE, u, v).t)) +
    PASSAGE_HIGH +
    deepNoise(u, v, 34, 10) * 5
  );
}

/** Le cadre d'un passage et de sa roche (px) */
const boxOf = (line: readonly DeepSpot[]) => ({
  u0: Math.min(...line.map(([u]) => u)) - 100,
  u1: Math.max(...line.map(([u]) => u)) + 100,
  v0: Math.min(...line.map(([, v]) => v)) - 100,
  v1: Math.max(...line.map(([, v]) => v)) + 100,
});
const LID_BOX = boxOf(PASSAGE);
const ELBOW_BOX = boxOf(ELBOW);
const within = (box: ReturnType<typeof boxOf>, u: number, v: number) =>
  u >= box.u0 && u <= box.u1 && v >= box.v0 && v <= box.v1;

/** Au-dessus du coude, entre le puits et la salle aux lueurs */
const overElbow = (u: number, v: number) =>
  toLine(ELBOW, u, v).d <= PASSAGE_HALF + 34 &&
  Math.hypot(u - WELL.u, v - WELL.v) > WELL.r + 26 &&
  Math.hypot(u - GLOW_HALL.u, v - GLOW_HALL.v) > GLOW_HALL.r + 24;

/**
 * La roche au-dessus du passage, par case de la grille : sa voûte et son dessus (la
 * muraille comme si rien n'y passait) ; null : pas sur le passage, ou à ciel ouvert
 * (ses deux bouts)
 */
export function deepLid(
  u: number,
  v: number
): { roof: number; top: number } | null {
  // (loin du passage : rien à chercher, à chaque pas de physique)
  const elbow = within(ELBOW_BOX, u, v);
  if (!elbow && !within(LID_BOX, u, v)) {
    return null;
  }
  const mu = (Math.floor(u / DEEP_CELL) + 0.5) * DEEP_CELL;
  const mv = (Math.floor(v / DEEP_CELL) + 0.5) * DEEP_CELL;
  if (elbow) {
    if (!overElbow(mu, mv)) {
      return null;
    }
  } else {
    const way = toLine(PASSAGE, mu, mv);
    if (way.d > PASSAGE_HALF + 34 || way.t <= 0.02 || way.t >= 0.985) {
      return null;
    }
  }
  const roof = deepRoof(u, v);
  return { roof, top: Math.max(roof + 40, lidTop(mu, mv)) };
}

/** Le dessus de cette roche */
export function lidTop(u: number, v: number): number {
  return Math.min(RIM, plain(u, v));
}

/** Un décor plein : un cylindre droit (px), de z0 à z1 */
export interface DeepSolid {
  u: number;
  v: number;
  r: number;
  z0: number;
  z1: number;
  /** Un pavé plutôt : ses demi-côtés et son angle (r : son cercle autour) */
  box?: readonly [half: number, deep: number, turn: number];
}

/** Le kart : sa demi-largeur et sa hauteur, pour les décors pleins (px) */
const KART_HALF = 4;
const KART_HIGH = 8;
/** Une case du registre des décors pleins (px) */
const BIN = 60;

export class DeepGround implements DiveWater {
  readonly surface = 0;
  readonly heights = new Float32Array(DEEP_POINTS * DEEP_POINTS);
  private readonly bins = new Map<number, DeepSolid[]>();
  /** Le temps des courants (s) */
  time = 0;

  constructor() {
    for (let j = 0; j < DEEP_POINTS; j++) {
      for (let i = 0; i < DEEP_POINTS; i++) {
        this.heights[j * DEEP_POINTS + i] = deepFloor(
          i * DEEP_CELL,
          j * DEEP_CELL
        );
      }
    }
  }

  /** La hauteur d'un point de la grille */
  point(i: number, j: number): number {
    const at = (k: number) => Math.max(0, Math.min(DEEP_POINTS - 1, k));
    return this.heights[at(j) * DEEP_POINTS + at(i)];
  }

  /** Le fond sous (u, v) : la facette dessinée (la diagonale de (i, j) à (i+1, j+1)) */
  floorAt(u: number, v: number): number {
    const x = Math.max(0, Math.min(DEEP_SIZE - 0.01, u)) / DEEP_CELL;
    const y = Math.max(0, Math.min(DEEP_SIZE - 0.01, v)) / DEEP_CELL;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const s = x - i;
    const t = y - j;
    const a = this.point(i, j);
    const d = this.point(i + 1, j + 1);
    if (s >= t) {
      const b = this.point(i + 1, j);
      return a + (b - a) * s + (d - b) * t;
    }
    const c = this.point(i, j + 1);
    return a + (d - c) * s + (c - a) * t;
  }

  add(solid: DeepSolid) {
    const reach = solid.r + KART_HALF;
    const from = (at: number) => Math.floor((at - reach) / BIN);
    const to = (at: number) => Math.floor((at + reach) / BIN);
    for (let j = from(solid.v); j <= to(solid.v); j++) {
      for (let i = from(solid.u); i <= to(solid.u); i++) {
        const key = j * 1000 + i;
        const bin = this.bins.get(key);
        if (bin) {
          bin.push(solid);
        } else {
          this.bins.set(key, [solid]);
        }
      }
    }
  }

  /** Le décor plein qui arrête un kart en (u, v) à la hauteur h (null : aucun) */
  hit(u: number, v: number, h: number): DeepSolid | null {
    const bin = this.bins.get(Math.floor(v / BIN) * 1000 + Math.floor(u / BIN));
    if (!bin) {
      return null;
    }
    for (const solid of bin) {
      if (h >= solid.z1 || h + KART_HIGH <= solid.z0) {
        continue;
      }
      const du = u - solid.u;
      const dv = v - solid.v;
      if (solid.box) {
        const [half, deep, turn] = solid.box;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        // (l'angle est celui du monde : v vers le sud, donc à l'envers ici)
        if (
          Math.abs(du * cos - dv * sin) < half + KART_HALF &&
          Math.abs(du * sin + dv * cos) < deep + KART_HALF
        ) {
          return solid;
        }
      } else if (Math.hypot(du, dv) < solid.r + KART_HALF) {
        return solid;
      }
    }
    return null;
  }

  solid(u: number, v: number, h: number): boolean {
    if (this.hit(u, v, h)) {
      return true;
    }
    const lid = deepLid(u, v);
    return lid !== null && h + KART_HIGH > lid.roof && h < lid.top;
  }

  /** La roche au-dessus de la tête (la caméra reste dessous), Infinity : l'eau libre */
  roofAt(u: number, v: number, h: number): number {
    const lid = deepLid(u, v);
    return lid && h < lid.roof ? lid.roof : Infinity;
  }

  /**
   * Les courants : au-dessus de la fosse, une spirale lente qui fait descendre au
   * milieu et remonter au bord ; au carrefour, un souffle qui pousse le long des
   * chemins, au-dessus du sol ; aux colonnes de bulles, vers le haut
   */
  current(u: number, v: number, h: number, out: DiveFlow) {
    // (sous la voûte du passage : pas de spirale, qui l'y plaquait sans retour ; l'eau
    // l'en écarte même s'il garde le saut)
    const roof = this.roofAt(u, v, h);
    if (roof < Infinity) {
      out.h -= smooth(roof - KART_HIGH - 9, roof - KART_HIGH - 1, h);
      return;
    }
    const fosse = deepZone("fosse");
    const ring = trenchAt(u, v);
    if (ring < 1.05) {
      const du = u - fosse.u;
      const dv = v - fosse.v;
      const d = Math.hypot(du, dv) || 1;
      const strong = 0.24 * Math.sin(Math.PI * Math.min(1, ring));
      out.x += (-dv / d) * strong;
      out.y += (du / d) * strong;
      out.h += ring > 0.62 ? 0.2 * smooth(0.62, 0.95, ring) : 0;
    }
    const away = h - this.floorAt(u, v);
    if (away > 14) {
      for (const path of DEEP_PATHS) {
        const way = WAY;
        if (pathWay(path, u, v, way)) {
          const pull = 0.22 * way.near * smooth(14, 40, away);
          out.x += way.x * pull;
          out.y += way.y * pull;
        }
      }
    }
    // (le puits de la grotte : l'eau y remonte, seul un piqué le descend)
    const well = Math.hypot(u - WELL.u, v - WELL.v);
    if (well < WELL.r + 24) {
      out.h +=
        WELL.rise *
        smooth(WELL.r + 24, WELL.r - 4, well) *
        smooth(WELL.floor + 26, WELL.floor + 60, h) *
        smooth(HALL.floor + 26, HALL.floor - 6, h);
    }
    cityFlow(u, v, h, out);
    for (const gate of DEEP_LIFTS) {
      const d = Math.hypot(u - gate.u, v - gate.v);
      if (d < GATE_RADIUS * 1.6) {
        out.h += 0.5 * smooth(GATE_RADIUS * 1.6, GATE_RADIUS * 0.6, d);
      }
    }
  }
}

/** (réemployé à chaque pas : rien d'alloué) */
const WAY = { x: 0, y: 0, near: 0 };

/** La direction d'un chemin près de (u, v), et à quel point on est dessus */
function pathWay(
  path: readonly (readonly [number, number])[],
  u: number,
  v: number,
  out: { x: number; y: number; near: number }
): boolean {
  const reach = 40;
  for (let k = 0; k + 1 < path.length; k++) {
    const [ax, ay] = path[k];
    const bx = path[k + 1][0] - ax;
    const by = path[k + 1][1] - ay;
    const long = Math.hypot(bx, by);
    const t = ((u - ax) * bx + (v - ay) * by) / (long * long);
    if (t < 0 || t > 1) {
      continue;
    }
    const d = Math.abs((u - ax) * by - (v - ay) * bx) / long;
    if (d < reach) {
      out.x = bx / long;
      out.y = by / long;
      out.near = 1 - d / reach;
      return true;
    }
  }
  return false;
}
