import { MapPoi, PoiKind, PoiRank } from "./map-poi";

/**
 * Which points of interest the map shows at a zoom, and which of them are named, so
 * that nothing piles up when it is zoomed out: the circuits and the big landmarks
 * (rank 1) always there, the villages and the like (rank 2) from a medium zoom, the
 * small places (rank 3) only zoomed in; the wide areas' names (forests, deserts...)
 * from a little zoom. Laid greedily, the most important first: a lesser icon falling
 * on one already laid is left out (never a rank 1's), a name overlapping another name
 * or an icon is not written. The points aimed at (or ringed) always shown and named.
 * Plain numbers, no DOM: ~100 points, a few thousand box tests a frame.
 */

/** The zoom from which a rank's icons show */
export const ICON_ZOOM: Record<PoiRank, number> = { 1: 1, 2: 1.8, 3: 3.5 };
/** The zoom from which a rank's names show (where they fit) */
export const NAME_ZOOM: Record<PoiRank, number> = { 1: 1, 2: 2.4, 3: 5 };
/** The zoom from which the wide areas' names show */
export const AREA_ZOOM = 1.5;

/** The kinds by importance, at an equal rank */
const KIND_ORDER: readonly PoiKind[] = [
  "circuit",
  "arena",
  "town",
  "place",
  "port",
  "nature",
  "bridge",
];

/** An icon's half size (CSS px): rank 3's smaller */
export const iconHalf = (rank: PoiRank) => (rank === 3 ? 10 : 13);
/** A name's box: the gap from its icon, its height, a letter's width, its padding */
const NAME_GAP = 6;
const NAME_HEIGHT = 20;
const LETTER = 6.4;
const NAME_PAD = 14;
/** Kept this far outside the frame (CSS px): half in sight */
const MARGIN = 40;

export interface ShownPoi {
  poi: MapPoi;
  /** On screen (CSS px) */
  sx: number;
  sy: number;
  /** Its name written */
  named: boolean;
}

type Box = [number, number, number, number];

const overlaps = (a: Box, b: Box) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** A name's width on screen (CSS px), estimated from its letters */
export const nameWidth = (name: string) => name.length * LETTER + NAME_PAD;

/**
 * The points shown at `zoom`, where (`project`: map px to the frame's CSS px), named
 * or not; `forced`: the ids always shown and named (aimed at). Returned the least
 * important first (drawn under the others).
 */
export function declutter(
  pois: readonly MapPoi[],
  zoom: number,
  project: (x: number, y: number) => [number, number],
  width: number,
  height: number,
  forced: ReadonlySet<string> = new Set()
): ShownPoi[] {
  const candidates: (ShownPoi & { order: number })[] = [];
  for (const [index, poi] of pois.entries()) {
    const must = forced.has(poi.id);
    if (!must && zoom < (poi.area ? AREA_ZOOM : ICON_ZOOM[poi.rank])) {
      continue;
    }
    const [sx, sy] = project(poi.x, poi.y);
    if (
      sx < -MARGIN ||
      sy < -MARGIN ||
      sx > width + MARGIN ||
      sy > height + MARGIN
    ) {
      continue;
    }
    const order =
      (must ? 0 : poi.rank * 100) +
      KIND_ORDER.indexOf(poi.kind) * 10 +
      index / pois.length;
    candidates.push({ poi, sx, sy, named: false, order });
  }
  candidates.sort((a, b) => a.order - b.order);

  const laid: Box[] = [];
  const free = (box: Box) => !laid.some((other) => overlaps(box, other));
  const shown: ShownPoi[] = [];
  for (const { poi, sx, sy } of candidates) {
    const must = forced.has(poi.id);
    const w = nameWidth(poi.name);
    if (poi.area) {
      // (a wide area: its name alone, centred, where it fits)
      const box: Box = [
        sx - w / 2,
        sy - NAME_HEIGHT / 2,
        sx + w / 2,
        sy + NAME_HEIGHT / 2,
      ];
      if (must || free(box)) {
        laid.push(box);
        shown.push({ poi, sx, sy, named: true });
      }
      continue;
    }
    const half = iconHalf(poi.rank);
    const icon: Box = [sx - half, sy - half, sx + half, sy + half];
    if (!must && poi.rank > 1 && !free(icon)) {
      continue;
    }
    laid.push(icon);
    const left = sx + half + NAME_GAP;
    const label: Box = [
      left,
      sy - NAME_HEIGHT / 2,
      left + w,
      sy + NAME_HEIGHT / 2,
    ];
    const named = must || (zoom >= NAME_ZOOM[poi.rank] && free(label));
    if (named) {
      laid.push(label);
    }
    shown.push({ poi, sx, sy, named });
  }
  return shown.reverse();
}
