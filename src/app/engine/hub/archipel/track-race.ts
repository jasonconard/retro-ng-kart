/**
 * Une boucle fermée en course de l'île (race/hub-race-data.ts) : le départ, la
 * grille, les points de passage, la ligne des adversaires, les boîtes et le dôme sont
 * placés seuls, au même format que les circuits de races.json.
 */
import { RACE_THEMES, RACE_VOLUME } from "../../music/library/music-catalog";
import { HubRaceCourse, HubRaceEntry, decodeRace } from "../race/hub-race-data";
import { PathPoint, TRACK_HALF, degrees } from "./pieces";
import { offShore } from "./plot-shape";
import { Loop } from "./track";
import type { Finish } from "./track-decks";
import { PlotBase, levelHeight, lineOf } from "./track-line";

/** Le pas de la ligne des adversaires (px) */
const LINE_STEP = 6;
/** Ils s'écartent de l'axe d'autant au plus (px) */
const LINE_SHIFT = 24;
const FREE_LANE = [-LINE_SHIFT, LINE_SHIFT] as const;
/** D'un point de passage à l'autre, à peu près (px) */
const GATE_EVERY = 400;
/** Un point de passage dépasse la piste d'autant ; franchi jusque plus loin (px) */
const GATE_PAST = 2;
const SEAL_PAST = 6;
/** La grille : devant elle, la ligne d'arrivée ; ses rangs, ses colonnes (px) */
const GRID = { places: 8, finish: 50, row: 20, column: 10, side: 22, tail: 75 };
/** Les rangs de boîtes : leur part du tour, leurs places en travers (px) */
const BOX_ROWS = [0.2, 0.45, 0.7, 0.9];
const BOX_PLACES = [-30, -10, 10, 30];
const DOME_POINTS = 40;
/** Le dôme passe en mer, à cette distance de la côte (px) */
const DOME_PAST = 60;

const lengthAlong = (line: readonly PathPoint[]) =>
  line.reduce(
    (sum, { x, y }, k) =>
      k === 0 ? 0 : sum + Math.hypot(x - line[k - 1].x, y - line[k - 1].y),
    0
  );

/** Les points d'une ligne à ces parts de sa longueur (croissantes) */
function pointsAt(
  line: readonly PathPoint[],
  shares: readonly number[]
): PathPoint[] {
  const along = [0];
  for (let k = 1; k < line.length; k++) {
    along.push(
      along[k - 1] +
        Math.hypot(line[k].x - line[k - 1].x, line[k].y - line[k - 1].y)
    );
  }
  const length = along.at(-1);
  let k = 1;
  return shares.map((share) => {
    const s = share * length;
    while (k < line.length - 1 && along[k] < s) {
      k++;
    }
    const t = (s - along[k - 1]) / (along[k] - along[k - 1] || 1);
    const [a, b] = [line[k - 1], line[k]];
    const turn = ((b.dir - a.dir + 540) % 360) - 180;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      dir: degrees(a.dir + turn * t),
      level: a.level + (b.level - a.level) * t,
      ...(a.busy || b.busy ? { busy: true } : {}),
      ...(a.lane || b.lane ? { lane: a.lane ?? b.lane } : {}),
    };
  });
}

/** La ligne du milieu, à pas réguliers, sans répéter son premier point */
function resample(line: readonly PathPoint[]): {
  points: PathPoint[];
  step: number;
} {
  const length = lengthAlong(line);
  const count = Math.max(20, Math.round(length / LINE_STEP));
  const shares = Array.from({ length: count }, (_, i) => i / count);
  return { points: pointsAt(line, shares), step: length / count };
}

/** La gauche d'un point de la ligne (px de la carte) */
function left(point: PathPoint): { x: number; y: number } {
  const angle = (point.dir * Math.PI) / 180;
  return { x: Math.cos(angle), y: -Math.sin(angle) };
}

function beside(point: PathPoint, off: number): { x: number; y: number } {
  const side = left(point);
  return { x: point.x + side.x * off, y: point.y + side.y * off };
}

/** Le départ ou l'arrivée sur une pièce spéciale : seulement faute de mieux */
const BUSY_COST = 1000;

/**
 * Le point où passe l'arrivée : au bout d'une ligne droite à plat, la plus longue,
 * jamais entre deux fourches (tous les karts n'y passent pas) ; -1 : aucune place
 */
function finishIndex(
  points: readonly PathPoint[],
  step: number,
  splits: readonly Split[]
): number {
  const count = points.length;
  const at = (i: number) => points[((i % count) + count) % count];
  const need = Math.ceil((GRID.finish + GRID.tail) / step);
  // (ce que tourne et monte la piste sous la grille et jusqu'à l'arrivée)
  let best = -1;
  let least = Infinity;
  let straight = 0;
  for (let i = 0; i < count; i++) {
    if (splits.some(({ from, to }) => i >= from && i <= to)) {
      continue;
    }
    let bend = 0;
    for (let k = i - need; k < i; k++) {
      const [a, b] = [at(k), at(k + 1)];
      bend +=
        Math.abs(((b.dir - a.dir + 540) % 360) - 180) +
        Math.abs(b.level - a.level) * 400 +
        (b.busy ? BUSY_COST : 0);
    }
    // (à égalité : le plus de ligne droite derrière la grille, au sol d'abord)
    let run = 0;
    while (run < 80 && Math.abs(at(i - need - run).dir - at(i).dir) < 0.01) {
      run++;
    }
    const cost = bend + at(i).level * 2;
    if (cost < least - 1e-6 || (cost < least + 1e-6 && run > straight)) {
      best = i;
      least = cost;
      straight = run;
    }
  }
  return best;
}

/**
 * L'écart à l'axe des adversaires : tendu comme un fil dans la largeur permise ;
 * `closed` : un tour entier, sinon un morceau de ligne, ses bouts tenus
 */
function racingOffsets(points: readonly PathPoint[], closed = true): number[] {
  const count = points.length;
  const sides = points.map((point) => left(point));
  const offs = Array.from({ length: count }, () => 0);
  const wrap = (i: number) =>
    closed
      ? ((i % count) + count) % count
      : Math.max(0, Math.min(count - 1, i));
  for (const [reach, passes] of [
    [12, 120],
    [5, 120],
    [2, 40],
  ]) {
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < count; i++) {
        const [a, b] = [wrap(i - reach), wrap(i + reach)];
        const x =
          (points[a].x +
            sides[a].x * offs[a] +
            points[b].x +
            sides[b].x * offs[b]) /
          2;
        const y =
          (points[a].y +
            sides[a].y * offs[a] +
            points[b].y +
            sides[b].y * offs[b]) /
          2;
        const want =
          (x - points[i].x) * sides[i].x + (y - points[i].y) * sides[i].y;
        const next = offs[i] + (want - offs[i]) * 0.5;
        const [low, high] = points[i].lane ?? FREE_LANE;
        offs[i] = Math.max(low, Math.min(high, next));
      }
    }
  }
  return offs;
}

/** Les tronçons qui passent au-dessus d'un autre */
function overOf(points: readonly PathPoint[]): [number, number][] {
  const over: [number, number][] = [];
  for (const [i, a] of points.entries()) {
    const above =
      a.level > 0.8 &&
      points.some(
        (b) =>
          a.level - b.level > 0.8 &&
          Math.hypot(a.x - b.x, a.y - b.y) < TRACK_HALF * 1.5
      );
    if (!above) {
      continue;
    }
    const last = over.at(-1);
    if (last && last[1] === i - 1) {
      last[1] = i;
    } else {
      over.push([i, i]);
    }
  }
  return over;
}

/** Le contour du dôme, en mer autour de l'île (px de la carte) */
function domeOf(base: PlotBase): { x: number; y: number }[] {
  return Array.from({ length: DOME_POINTS }, (_, k) => {
    const at = offShore(base.coast, (k / DOME_POINTS) * Math.PI * 2, DOME_PAST);
    return { x: base.x + at.x, y: base.y + at.y };
  });
}

/** Où passe la ligne d'arrivée d'une course construite (px de la carte, hauteur) */
export function finishOf(course: HubRaceCourse): Finish {
  const { x, y, direction } = course.start;
  const angle = (direction * Math.PI) / 180;
  return {
    x: x + Math.sin(angle) * GRID.finish,
    y: y + Math.cos(angle) * GRID.finish,
    h: course.heights[0],
  };
}

/** Un raccourci sur la ligne à pas réguliers : ses points y vont de `from` à `to` */
interface Split {
  from: number;
  to: number;
  /** Sa propre ligne, ses mêmes points répartis de bout en bout */
  points: PathPoint[];
}

function splitsOf(loop: Loop, step: number, count: number): Split[] {
  return loop.shorts.map(({ parts, from: first, count: replaced }) => {
    const before =
      first > 0 ? lengthAlong(lineOf(loop.parts.slice(0, first))) : 0;
    const long = lengthAlong(lineOf(loop.parts.slice(first, first + replaced)));
    const from = Math.ceil(before / step);
    const to = Math.min(count - 1, Math.floor((before + long) / step));
    const line = lineOf(parts);
    const share = (i: number) =>
      Math.min(1, Math.max(0, (i * step - before) / long));
    return {
      from,
      to,
      points: pointsAt(
        line,
        Array.from({ length: to - from + 1 }, (_, k) => share(from + k))
      ),
    };
  });
}

/** Le raccourci compté depuis l'arrivée, l'écart à l'axe de ses adversaires */
function wayOf(
  { from: start, to: end, points: own }: Split,
  points: readonly PathPoint[],
  finish: number,
  step: number
) {
  const count = points.length;
  const from = (start - finish + count) % count;
  const to = from + end - start;
  // (le tour entier par ce chemin, à pas égaux : la même ligne tendue)
  const around = Math.ceil((LINE_SHIFT * 8) / step);
  const lap = [
    ...points.slice(Math.max(0, from - around), from),
    ...own,
    ...points.slice(to + 1, to + 1 + around),
  ];
  const lead = Math.min(from, around);
  const offs = racingOffsets(lap, false).slice(lead, lead + own.length);
  return { from, to, points: own, offs };
}

/** D'un point de passage au suivant, au moins (px) */
const GATE_APART = 48;

/**
 * Les points de passage à intervalles à peu près égaux, le dernier à l'arrivée (le
 * premier point de la ligne) ; aucun entre deux fourches : un kart n'y passe pas
 * forcément
 */
function gateIndexes(
  count: number,
  step: number,
  ways: readonly { from: number; to: number }[]
): number[] {
  const free = Array.from({ length: count - 1 }, (_, k) => k + 1).filter((i) =>
    ways.every(({ from, to }) => i < from || i > to)
  );
  const wanted = Math.max(3, Math.round((count * step) / GATE_EVERY));
  const apart = GATE_APART / step;
  const spread = (targets: number[]) => {
    const found: number[] = [];
    for (const target of targets) {
      const near = free.reduce(
        (best, i) =>
          Math.abs(i - target) < Math.abs(best - target) ? i : best,
        free[0]
      );
      if (near - (found.at(-1) ?? 0) >= apart && count - near >= apart) {
        found.push(near);
      }
    }
    return found;
  };
  let found = spread(
    Array.from({ length: wanted - 1 }, (_, k) =>
      Math.round(((k + 1) / wanted) * count)
    )
  );
  if (found.length < 2) {
    found = spread([1, 2].map((k) => free[Math.floor((k * free.length) / 3)]));
  }
  return [...found, 0];
}

export function trackRace(
  id: string,
  name: string,
  loop: Loop,
  base: PlotBase
): HubRaceCourse | null {
  const { points: raw, step } = resample(lineOf(loop.parts));
  const splits = splitsOf(loop, step, raw.length);
  for (const { from, to } of splits) {
    for (let i = from; i <= to; i++) {
      raw[i] = { ...raw[i], busy: true };
    }
  }
  const finish = finishIndex(raw, step, splits);
  if (finish < 0) {
    return null;
  }
  const points = [...raw.slice(finish), ...raw.slice(0, finish)];
  const count = points.length;
  const at = (s: number) => {
    const i = Math.round(s / step);
    return points[((i % count) + count) % count];
  };
  const placed = (p: { x: number; y: number }): [number, number] => [
    base.x + p.x,
    base.y + p.y,
  ];
  const offs = racingOffsets(points);
  const ways = splits.map((split) => wayOf(split, points, finish, step));
  const indexes = gateIndexes(count, step, ways);
  // (deux points de passage et l'arrivée : sans eux, on tournerait en rond)
  if (indexes.length < 3) {
    return null;
  }
  const lines = (past: number) =>
    indexes.map((index) => [
      ...placed(beside(points[index], TRACK_HALF + past)),
      ...placed(beside(points[index], -TRACK_HALF - past)),
    ]);
  const start = at(-GRID.finish);
  const [startX, startY] = placed(start);
  const rows = BOX_ROWS.map((share) => flatNear(points, share * count));
  const dome = domeOf(base);
  const xs = dome.map((p) => p.x);
  const ys = dome.map((p) => p.y);
  const entry: HubRaceEntry = {
    id,
    name,
    start: { x: startX, y: startY, direction: start.dir },
    grid: Array.from({ length: GRID.places }, (_, k) => {
      const back = Math.floor(k / 2) * GRID.row + (k % 2) * GRID.column;
      const side = k % 2 ? -GRID.side : GRID.side;
      return placed(beside(at(-GRID.finish - back), side));
    }),
    checkpoints: lines(GATE_PAST),
    gates: lines(SEAL_PAST),
    levels: indexes.map((index) => levelHeight(base, points[index].level)),
    line: points.flatMap((point, i) => placed(beside(point, offs[i]))),
    heights: points.map((point) => levelHeight(base, point.level)),
    clearance: offs.map((off) => TRACK_HALF - Math.abs(off)),
    checkpointIndexes: indexes,
    boxes: rows.flatMap((index) =>
      BOX_PLACES.map((off) => placed(beside(points[index], off)))
    ),
    boxLevels: rows.flatMap((index) =>
      BOX_PLACES.map(() => levelHeight(base, points[index].level))
    ),
    falls: "checkpoint",
    ...(ways.length > 0
      ? {
          ways: ways.map((way) => ({
            from: way.from,
            to: way.to,
            line: way.points.flatMap((point, k) =>
              placed(beside(point, way.offs[k]))
            ),
            heights: way.points.map((point) => levelHeight(base, point.level)),
          })),
        }
      : {}),
    music: RACE_THEMES.coeur,
    musicVolume: RACE_VOLUME,
    over: overOf(points),
    dome: dome.flatMap((p) => [p.x, p.y]),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
  return decodeRace(entry);
}

/** L'index à plat le plus proche, hors des pièces spéciales, pour un rang de boîtes */
function flatNear(points: readonly PathPoint[], index: number): number {
  const count = points.length;
  const wrap = (i: number) => ((Math.round(i) % count) + count) % count;
  for (let away = 0; away < count / 8; away++) {
    for (const i of [wrap(index + away), wrap(index - away)]) {
      const { level, busy } = points[i];
      if (!busy && Math.abs(level - Math.round(level)) < 0.02) {
        return i;
      }
    }
  }
  return wrap(index);
}
