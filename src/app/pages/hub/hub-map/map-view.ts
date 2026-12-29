/**
 * The island's map seen through its frame: which map point (map px) is at its centre,
 * how much it is zoomed in (1: the whole island fits), the frame's size (CSS px). Plain
 * numbers, no DOM: the conversions screen <-> map, the zoom about a point, the pan,
 * all bounded (the map never pushed out of the frame beyond a margin).
 */

/** The zoom's bounds (1: the whole island in the frame) */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 16;
/** How far beyond its edges the map can be pushed (a share of the frame's smaller side) */
const EDGE_MARGIN = 0.3;

export interface MapView {
  /** The map point at the frame's centre (map px) */
  cx: number;
  cy: number;
  zoom: number;
  /** The frame (CSS px) */
  width: number;
  height: number;
}

/** The island (map px) */
export interface MapSize {
  width: number;
  height: number;
}

/** CSS px per map px */
export function viewScale(view: MapView, map: MapSize): number {
  const fit = Math.min(view.width / map.width, view.height / map.height);
  return fit * view.zoom;
}

/** A map point (map px) in the frame (CSS px from its top-left corner) */
export function toScreen(
  view: MapView,
  map: MapSize,
  x: number,
  y: number
): [number, number] {
  const s = viewScale(view, map);
  return [
    (x - view.cx) * s + view.width / 2,
    (y - view.cy) * s + view.height / 2,
  ];
}

/** A point of the frame (CSS px) on the map (map px) */
export function toMap(
  view: MapView,
  map: MapSize,
  sx: number,
  sy: number
): [number, number] {
  const s = viewScale(view, map);
  return [
    view.cx + (sx - view.width / 2) / s,
    view.cy + (sy - view.height / 2) / s,
  ];
}

/** The view kept on the map: the zoom in its bounds, the centre so the map fills it */
export function clampView(view: MapView, map: MapSize): MapView {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom));
  const next = { ...view, zoom };
  const s = viewScale(next, map);
  const margin = (Math.min(view.width, view.height) * EDGE_MARGIN) / s;
  const axis = (c: number, half: number, size: number) => {
    if (size + 2 * margin <= 2 * half) {
      return size / 2;
    }
    return Math.min(Math.max(c, half - margin), size - half + margin);
  };
  next.cx = axis(view.cx, view.width / 2 / s, map.width);
  next.cy = axis(view.cy, view.height / 2 / s, map.height);
  return next;
}

/**
 * Zoomed to `zoom` about a point of the frame (CSS px: the pointer, the pinch's
 * middle, the centre): the map point under it stays under it
 */
export function zoomAt(
  view: MapView,
  map: MapSize,
  zoom: number,
  sx = view.width / 2,
  sy = view.height / 2
): MapView {
  const [mx, my] = toMap(view, map, sx, sy);
  const bounded = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const next = { ...view, zoom: bounded };
  const s = viewScale(next, map);
  next.cx = mx - (sx - view.width / 2) / s;
  next.cy = my - (sy - view.height / 2) / s;
  return clampView(next, map);
}

/** Moved by (dx, dy) CSS px (a drag: the map follows the finger) */
export function panBy(
  view: MapView,
  map: MapSize,
  dx: number,
  dy: number
): MapView {
  const s = viewScale(view, map);
  return clampView(
    { ...view, cx: view.cx - dx / s, cy: view.cy - dy / s },
    map
  );
}

/** Centred on a map point (map px), at that zoom */
export function centreOn(
  view: MapView,
  map: MapSize,
  x: number,
  y: number,
  zoom = view.zoom
): MapView {
  return clampView({ ...view, cx: x, cy: y, zoom }, map);
}

/** The pad's cursor stays this far inside the frame (CSS px) */
const CURSOR_EDGE = 16;

/**
 * The pad's cursor moved by (dx, dy) CSS px: it stays at the frame's centre, the map
 * gliding under it, until the map is at its edge; then the cursor itself goes on, to
 * the frame's edge (and first comes back to the centre on the way back). `offset`: the
 * cursor's place from the centre (CSS px)
 */
export function moveCursor(
  view: MapView,
  map: MapSize,
  offset: readonly [number, number],
  dx: number,
  dy: number
): { view: MapView; offset: [number, number] } {
  // (the part of the move bringing it back to the centre, on each axis)
  const back = (at: number, by: number) =>
    at * by < 0 ? Math.sign(by) * Math.min(Math.abs(at), Math.abs(by)) : 0;
  const bx = back(offset[0], dx);
  const by = back(offset[1], dy);
  const s = viewScale(view, map);
  const next = panBy(view, map, bx - dx, by - dy);
  // (what the map could not give, the cursor takes)
  const rest = (at: number, whole: number, moved: number, size: number) => {
    const half = Math.max(0, size / 2 - CURSOR_EDGE);
    return Math.min(half, Math.max(-half, at + whole - moved));
  };
  return {
    view: next,
    offset: [
      rest(offset[0], dx, (next.cx - view.cx) * s, view.width),
      rest(offset[1], dy, (next.cy - view.cy) * s, view.height),
    ],
  };
}
