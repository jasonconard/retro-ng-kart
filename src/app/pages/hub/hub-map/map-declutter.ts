import { MapPoi, PoiKind, PoiRank } from "./map-poi";

/**
 * Which points of interest the map shows at a zoom, and which of them are named, so
 * that nothing piles up when it is zoomed out: the circuits and the big landmarks
 * (rank 1) always there, the villages and the like (rank 2) from a medium zoom, the
 * small places (rank 3) only zoomed in; the wide areas' names (forests, deserts...)
 * from a little zoom. Laid greedily, the most important first: a lesser icon falling
 * on one already laid is left out (never a rank 1's), a name overlapping another name
 * or an icon is not written. The points aimed at (or ringed) always shown and named.
 * Icons closer than GROUP_DIST on screen (design/roam-riders.pen, « 3 · Carte ·
 * Options d'écartement ») gathered in a bubble with their count at their middle (a
 * tap on it opens their list, the zoom unchanged); zoomed in to the full, fanned out
 * instead in an arc above their real point, a line to it, each one named. Plain
 * numbers, no DOM: ~100 points, a few thousand box tests a frame.
 */

/** The zoom from which a rank's icons show */
export const ICON_ZOOM: Record<PoiRank, number> = { 1: 1, 2: 1.8, 3: 3.5 };
/** ... the challenges' from there: the whole island in the frame, its zones' names */
const CHALLENGE_ZOOM = 1.4;
const iconZoom = ({ kind, rank }: MapPoi) =>
  Math.max(
    ICON_ZOOM[rank],
    kind === "todo" || kind === "won" ? CHALLENGE_ZOOM : 1
  );
/** The zoom from which a rank's names show (where they fit); before, the zones' */
export const NAME_ZOOM: Record<PoiRank, number> = { 1: 1.5, 2: 2.4, 3: 5 };
/** The zoom from which the wide areas' names show */
export const AREA_ZOOM = 2;

/** The kinds by importance, at an equal rank */
const KIND_ORDER: readonly PoiKind[] = [
  "circuit",
  "arena",
  "boss",
  "town",
  "place",
  "museum",
  "port",
  "sky",
  "deep",
  "nature",
  "bridge",
];

/** The big places: named even in a group's bubble */
const MAIN_KINDS: ReadonlySet<PoiKind> = new Set(["circuit", "arena", "town"]);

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
 * Two icons (or groups) closer than this on screen (CSS px, their centres) are
 * gathered (validated by the player: « repères à moins de 24 px à l'écran »)
 */
export const GROUP_DIST = 24;
/** A group's bubble's half size (CSS px): 32 px across */
export const GROUP_HALF = 16;
/**
 * A fan's spread (CSS px): two icons 26 px either side of their real point and 34
 * above it (the design's), more on a wider arc, their centres 52 px apart
 */
const FAN_DX = 26;
const FAN_DY = 34;
/** A fan's widest arc (radians), wider groups on a bigger circle */
const FAN_ARC = (160 * Math.PI) / 180;

export interface ShownPoi {
  poi: MapPoi;
  /** On screen (CSS px) */
  sx: number;
  sy: number;
  /** Its name written */
  named: boolean;
  /**
   * A group of points too close to tell apart (`poi` the most important of them, sx,
   * sy their middle): its members, the most important first
   */
  group?: readonly MapPoi[];
  /**
   * Fanned out (zoomed in to the full, too close to its neighbours): its real point on
   * screen (sx, sy where its icon is drawn, a line from there), the side of its name
   */
  anchor?: { sx: number; sy: number };
  side?: FanSide;
}

export type FanSide = "left" | "right" | "top";

/**
 * Where a fan of `count` icons stands from their real point (CSS px), left to right:
 * on an arc above it, their centres FAN_DX * 2 apart, the name of each written on
 * its outer side (above for the middle one)
 */
export function fanOut(
  count: number
): { dx: number; dy: number; side: FanSide }[] {
  const radius0 = Math.hypot(FAN_DX, FAN_DY);
  const step0 = 2 * Math.asin(FAN_DX / radius0);
  const step = count > 1 ? Math.min(step0, FAN_ARC / (count - 1)) : 0;
  const radius = count > 1 ? FAN_DX / Math.sin(step / 2) : radius0;
  return Array.from({ length: count }, (_, i) => {
    const angle = (i - (count - 1) / 2) * step;
    const dx = Math.sin(angle) * radius;
    const dy = -Math.cos(angle) * radius;
    let side: FanSide = "top";
    if (dx < -1) {
      side = "left";
    } else if (dx > 1) {
      side = "right";
    }
    return { dx, dy, side };
  });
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
  forced: ReadonlySet<string> = new Set(),
  fan = false,
  /** On screen, where no name goes (the zones' names: map-zones.ts) */
  taken: readonly Box[] = []
): ShownPoi[] {
  const candidates: (ShownPoi & { order: number })[] = [];
  for (const [index, poi] of pois.entries()) {
    const must = forced.has(poi.id);
    if (!must && zoom < (poi.area ? AREA_ZOOM : iconZoom(poi))) {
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
  // (fanned out: the points aimed at with the others, all apart)
  const groups = gather(candidates, fan ? new Set() : forced);

  const laid: Box[] = [];
  const free = (box: Box) =>
    !laid.some((other) => overlaps(box, other)) &&
    !taken.some((other) => overlaps(box, other));
  const shown: ShownPoi[] = [];
  for (const { poi, sx, sy } of candidates) {
    const group = groups.get(poi);
    if (group === null) {
      continue;
    }
    if (group && fan) {
      // (fanned out: each icon on the arc, named, a line to their real point)
      const anchor = { sx: group.sx, sy: group.sy };
      const spots = fanOut(group.members.length);
      for (const [i, member] of group.members.entries()) {
        const { dx, dy, side } = spots[i];
        const half = iconHalf(member.rank);
        const x = anchor.sx + dx;
        const y = anchor.sy + dy;
        laid.push([x - half, y - half, x + half, y + half]);
        shown.push({ poi: member, sx: x, sy: y, named: true, anchor, side });
      }
      continue;
    }
    if (group) {
      // (a group: its bubble at its members' middle, their count on it)
      const half = GROUP_HALF;
      laid.push([
        group.sx - half,
        group.sy - half,
        group.sx + half,
        group.sy + half,
      ]);
      // (its first one's name when it is a big place, where it fits)
      const left = group.sx + half + NAME_GAP;
      const label: Box = [
        left,
        group.sy - NAME_HEIGHT / 2,
        left + nameWidth(poi.name),
        group.sy + NAME_HEIGHT / 2,
      ];
      const named =
        MAIN_KINDS.has(poi.kind) &&
        poi.rank === 1 &&
        zoom >= NAME_ZOOM[1] &&
        free(label);
      if (named) {
        laid.push(label);
      }
      shown.push({
        poi,
        sx: group.sx,
        sy: group.sy,
        named,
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
    if (!must && poi.rank > 1 && laid.some((o) => overlaps(icon, o))) {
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
 * The icons gathered: the two nearest groups (a lone icon a group of one) merged
 * while their middles are closer than GROUP_DIST on screen, so that no two shown are.
 * Per point: its group (laid at its first, most important member), null for the
 * other members (not laid), nothing when alone. The points `apart` (aimed at) never
 * gathered. A few dozen icons in sight: a few thousand distance tests at most.
 */
function gather(
  candidates: readonly ShownPoi[],
  apart: ReadonlySet<string>
): Map<MapPoi, { sx: number; sy: number; members: MapPoi[] } | null> {
  const groups = candidates
    .filter(({ poi }) => !poi.area && !apart.has(poi.id))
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
