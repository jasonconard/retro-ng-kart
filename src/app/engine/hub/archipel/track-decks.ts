/**
 * La piste construite en tabliers (hub-platforms.ts, hub-decks.ts) : les mêmes que
 * ceux de l'île, donc le même sol, le même dessin, les mêmes matériaux (rien à
 * compiler). Un tablier par suite de pièces ; ses rambardes dès qu'il quitte le sol,
 * ses piliers posés seuls, jamais sur une piste qui passe dessous.
 */
import type { IslandDeck } from "../hub-platforms";
import { PathPoint, Piece, TRACK_HALF, TRACK_RIM } from "./pieces";
import { Run, footprint, runsOf } from "./track";
import {
  PlotBase,
  TRACK_LIFT,
  fromStraight,
  levelHeight,
  lineOf,
} from "./track-line";

/** Ce que porte l'identifiant d'un tablier construit (hub-decks.ts : ses couleurs) */
export const TRACK_DECK = "archipel-";

export const TRACK_STYLES = ["wood", "earth", "road", "snow", "neon"] as const;
export type TrackStyle = (typeof TRACK_STYLES)[number];

/** La ligne d'arrivée : où elle passe (px de la carte, hauteur) */
export interface Finish {
  x: number;
  y: number;
  h: number;
}

/** Une rambarde dès que la piste est à cette hauteur au-dessus du sol (px) */
const RAIL_FROM = 7;
/** Un pilier dès cette hauteur (px), un tous les tant de points (16 px chacun) */
const PIER_FROM = 20;
const PIER_EVERY = 10;
/** Au-dessus de l'eau, un pilier descend d'autant sous elle (px) */
export const PIER_DIP = 24;

/** Le sol sous la piste (px depuis le milieu de l'île) : sa hauteur ; le fond, dans l'eau */
export type Floor = (x: number, y: number) => number;
/** Le pied d'un pilier : à cette distance de l'axe (px) */
const FOOT = TRACK_HALF + TRACK_RIM - 2;
/** De l'axe d'une piste au pilier d'une autre, au moins (px) */
const PIER_CLEAR = TRACK_HALF + TRACK_RIM + 10;

/** Les pièces dont la piste passe assez bas pour qu'un pilier la gêne */
function lowerPoints(pieces: readonly Piece[]): PathPoint[] {
  return pieces.flatMap((piece) => footprint(piece));
}

/** Les suites de segments aux mêmes côtés (1 : la gauche, 2 : la droite) */
function sidesOf(
  line: readonly PathPoint[],
  sides: (a: PathPoint, b: PathPoint) => number
): [number, number, number][] {
  const runs: [number, number, number][] = [];
  for (let k = 0; k < line.length - 1; k++) {
    const side = sides(line[k], line[k + 1]);
    const last = runs.at(-1);
    if (last && last[1] === k && last[2] === side) {
      last[1] = k + 1;
    } else if (side > 0) {
      runs.push([k, k + 1, side]);
    }
  }
  return runs;
}

/** Les côtés d'un segment ouverts sur l'autre chemin d'une fourche */
function openSides(a: PathPoint, b: PathPoint): number {
  // (un bout commun à deux pièces : seul le segment entier compte)
  const open = a.open === b.open ? a.open : undefined;
  if (!open) {
    return 0;
  }
  return open > 0 ? 1 : 2;
}

/** Le pied gauche, le milieu, le pied droit d'un pilier sous ce point */
function feetOf(point: PathPoint): { x: number; y: number }[] {
  const angle = (point.dir * Math.PI) / 180;
  const left = { x: Math.cos(angle), y: -Math.sin(angle) };
  return [FOOT, FOOT / 2, 0, -FOOT / 2, -FOOT].map((off) => ({
    x: point.x + left.x * off,
    y: point.y + left.y * off,
  }));
}

function piersOf(
  line: readonly PathPoint[],
  others: readonly PathPoint[],
  base: PlotBase,
  floor: Floor
): number[][] {
  const clear = (point: PathPoint) =>
    feetOf(point).every((foot) =>
      others.every(
        (other) =>
          other.level > point.level - 0.5 ||
          Math.hypot(other.x - foot.x, other.y - foot.y) > PIER_CLEAR
      )
    );
  const piers: number[][] = [];
  let last = -PIER_EVERY;
  for (const [k, point] of line.entries()) {
    const height = levelHeight(base, point.level);
    if (
      point.bent ||
      k - last < PIER_EVERY ||
      height - floor(point.x, point.y) < PIER_FROM ||
      !clear(point)
    ) {
      continue;
    }
    last = k;
    const feet = feetOf(point);
    const at = (p: { x: number; y: number }) => [base.x + p.x, base.y + p.y];
    piers.push([
      ...at(point),
      height,
      ...at(feet[0]),
      floor(feet[0].x, feet[0].y),
      ...at(feet[4]),
      floor(feet[4].x, feet[4].y),
    ]);
  }
  return piers;
}

function deckOf(
  run: Run,
  index: number,
  others: readonly PathPoint[],
  base: PlotBase,
  style: TrackStyle,
  floor: Floor
): IslandDeck {
  const line = lineOf(run.closed ? fromStraight(run.parts) : run.parts);
  const high = (point: PathPoint) =>
    !!point.bent ||
    levelHeight(base, point.level) - floor(point.x, point.y) > RAIL_FROM;
  const open = sidesOf(line, openSides);
  return {
    id: `${TRACK_DECK}${style}-${index}`,
    style: "trestle",
    half: TRACK_HALF,
    rim: TRACK_RIM,
    flush: true,
    line: line.map((point) => [
      base.x + point.x,
      base.y + point.y,
      levelHeight(base, point.level),
    ]),
    // (sur ce qui s'enroule, des deux côtés partout : on n'en tombe jamais)
    rails: sidesOf(line, (a, b) =>
      high(a) || high(b) ? 3 & ~openSides(a, b) : 0
    ),
    ...(open.length > 0 ? { open } : {}),
    piers: piersOf(line, others, base, floor),
  };
}

/** Le segment d'un tablier où passe l'arrivée ; rien : elle est ailleurs */
function finishSegment(
  line: IslandDeck["line"],
  finish: Finish
): number | undefined {
  const k = line.findIndex(
    ([x, y, h], i) =>
      i < line.length - 1 &&
      Math.abs(h - finish.h) < 1 &&
      // (des points tous les 16 px : le plus proche est à 8 px au plus)
      Math.hypot(x - finish.x, y - finish.y) < 9
  );
  return k < 0 ? undefined : k;
}

/** `finish` : l'arrivée de la boucle, dessinée sur son tablier */
export function trackDecks(
  pieces: readonly Piece[],
  base: PlotBase,
  style: TrackStyle,
  finish: Finish | null = null,
  floor: Floor = () => base.h
): IslandDeck[] {
  const others = lowerPoints(pieces);
  return runsOf(pieces).map((run, k) => {
    const deck = deckOf(run, k, others, base, style, floor);
    if (finish) {
      const at = finishSegment(deck.line, finish);
      if (at !== undefined) {
        deck.finish = at;
      }
    }
    return deck;
  });
}

export { TRACK_LIFT };
