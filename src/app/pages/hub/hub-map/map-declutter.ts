import { MapPoi, PoiKind, PoiRank } from "./map-poi";

/**
 * Which points of interest the map shows at a zoom, and which of them are named, so
 * that nothing piles up when it is zoomed out: the circuits and the big landmarks
 * (rank 1) always there, the villages and the like (rank 2) from a medium zoom, the
 * small places (rank 3) only zoomed in; the wide areas' names (forests, deserts...)
 * from a little zoom. Laid greedily, the most important first: a lesser icon falling
 * on one already laid is left out (never a rank 1's), a name overlapping another name
 * or an icon is not written. The points aimed at (or ringed) always shown and named.
 * The rank 1 too close on screen to stand apart (zoomed out on a phone) gathered in a
 * group, one icon and their count at their middle, which parts as the map zooms in (a
 * tap on it zooms in on it: groupFocus). Plain numbers, no DOM: ~100 points, a few
 * thousand box tests a frame.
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
/**
 * Two rank 1 icons (or groups) closer than this on screen (CSS px, their centres) are
 * gathered: their icons (26 px, a group's 30 and its count) would touch, too close
 * to tell apart under a finger
 */
export const GROUP_DIST = 38;
/** A group's icon's half size (CSS px): a little bigger, its count on it */
export const GROUP_HALF = 15;

export interface ShownPoi {
  poi: MapPoi;
  /** On screen (CSS px) */
  sx: number;
  sy: number;
  /** Its name written */
  named: boolean;
  /**
   * A group of rank 1 points too close to tell apart (`poi` the most important of
   * them, sx, sy their middle): its members, the most important first
   */
  group?: readonly MapPoi[];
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
  const groups = gather(candidates, forced);

  const laid: Box[] = [];
  const free = (box: Box) => !laid.some((other) => overlaps(box, other));
  const shown: ShownPoi[] = [];
  for (const { poi, sx, sy } of candidates) {
    const group = groups.get(poi);
    if (group === null) {
      continue;
    }
    if (group) {
      // (a group: its icon at its members' middle, its count on it, no name)
      const half = GROUP_HALF;
      laid.push([
        group.sx - half,
        group.sy - half,
        group.sx + half,
        group.sy + half,
      ]);
      shown.push({
        poi,
        sx: group.sx,
        sy: group.sy,
        named: false,
        group: group.members,
      });
      continue;
    }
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

/**
 * The rank 1 icons gathered: the two nearest groups (a lone icon a group of one)
 * merged while their middles are closer than GROUP_DIST on screen, so that no two
 * shown are. Per point: its group (laid at its first, most important member), null
 * for the other members (not laid), nothing when alone. The points aimed at never
 * gathered. A few dozen rank 1: a few thousand distance tests at most.
 */
function gather(
  candidates: readonly ShownPoi[],
  forced: ReadonlySet<string>
): Map<MapPoi, { sx: number; sy: number; members: MapPoi[] } | null> {
  const groups = candidates
    .filter(({ poi }) => poi.rank === 1 && !poi.area && !forced.has(poi.id))
    .map(({ poi, sx, sy }) => ({ sx, sy, members: [{ poi, sx, sy }] }));
  for (;;) {
    let best: [number, number] | null = null;
    let nearest = GROUP_DIST;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = Math.hypot(
          groups[i].sx - groups[j].sx,
          groups[i].sy - groups[j].sy
        );
        if (d < nearest) {
          nearest = d;
          best = [i, j];
        }
      }
    }
    if (!best) {
      break;
    }
    const [i, j] = best;
    const members = [...groups[i].members, ...groups[j].members];
    groups[i] = {
      sx: members.reduce((sum, m) => sum + m.sx, 0) / members.length,
      sy: members.reduce((sum, m) => sum + m.sy, 0) / members.length,
      members,
    };
    groups.splice(j, 1);
  }
  const out = new Map<
    MapPoi,
    { sx: number; sy: number; members: MapPoi[] } | null
  >();
  // (in the candidates' order: the most important first, the group laid there)
  const order = candidates.map((c) => c.poi);
  for (const { sx, sy, members } of groups) {
    if (members.length < 2) {
      continue;
    }
    const sorted = members
      .map((m) => m.poi)
      .sort((a, b) => order.indexOf(a) - order.indexOf(b));
    out.set(sorted[0], { sx, sy, members: sorted });
    for (const other of sorted.slice(1)) {
      out.set(other, null);
    }
  }
  return out;
}

/** Kept clear round a group's points when zoomed in on it (CSS px): their names */
const FIT_MARGIN = 60;

/**
 * Where to zoom for a group to part (a tap on it): the middle of its members' box (map
 * px), the zoom at which its two nearest members stand GROUP_DIST apart with room to
 * spare, as long as all of them stay in the frame (`width`, `height`, CSS px; else the
 * zoom showing them all: a group left there opened in turn); `zoom`: the current one,
 * `project`: map px to CSS px at it; at least `minFactor` times the current one,
 * `maxZoom` at most
 */
export function groupFocus(
  group: readonly MapPoi[],
  zoom: number,
  project: (x: number, y: number) => [number, number],
  width: number,
  height: number,
  minFactor: number,
  maxZoom: number
): { x: number; y: number; zoom: number } {
  const xs = group.map((p) => p.x);
  const ys = group.map((p) => p.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const at = group.map((p) => project(p.x, p.y));
  let closest = Infinity;
  for (let i = 0; i < at.length; i++) {
    for (let j = i + 1; j < at.length; j++) {
      closest = Math.min(
        closest,
        Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1])
      );
    }
  }
  const spanX =
    Math.max(...at.map((a) => a[0])) - Math.min(...at.map((a) => a[0]));
  const spanY =
    Math.max(...at.map((a) => a[1])) - Math.min(...at.map((a) => a[1]));
  const fit = Math.min(
    Math.max(1, width - 2 * FIT_MARGIN) / Math.max(spanX, 1),
    Math.max(1, height - 2 * FIT_MARGIN) / Math.max(spanY, 1)
  );
  const part = (GROUP_DIST * 1.4) / Math.max(closest, 1);
  const factor = Math.max(minFactor, Math.min(part, fit));
  return { x, y, zoom: Math.min(maxZoom, zoom * factor) };
}
