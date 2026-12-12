import { AntiGravityFold } from "../../world/antigravity";

/**
 * Gorge rouage's west wall as tools/hub/gorge_wall.py lays it (the tests' own copy:
 * the same numbers, the same lane): the cliff's foot at x 19 280 (50 px high), its
 * rim at x 19 264 (270 px), the fold's edge 16 px out from the foot; its sheet
 * unfolded under the plateau, west of the edge; its lane in at y 18 327, out at
 * y 17 987.
 */
export const WALL = {
  edge: 19_296,
  north: 17_915,
  south: 18_399,
  radius: 16,
  before: 40,
  after: 32,
  base: 50,
  rise: 220,
  half: 52,
  entry: 18_327,
  exit: 17_987,
  bend: 80,
  bendFrom: 4,
  bendUnder: 2,
};

/** The sheet's length past its edge: its pipe, the wall, its bend, its flat end */
export const WALL_DEPTH =
  Math.PI * WALL.radius + WALL.rise - 2 * WALL.radius + WALL.after;
/** How far east a kart at the sheet's end is moved onto the plateau */
export const WALL_SEAM = WALL_DEPTH - WALL.after - 2 * WALL.radius;

/** The lane's centre line in the sheet's frame: [t, d] every `step` px or so */
export function wallLane(step = 6): [number, number][] {
  const tIn = WALL.entry - WALL.north;
  const tOut = WALL.exit - WALL.north;
  const d1 = WALL.bendFrom;
  const d2 = WALL_DEPTH - WALL.after - WALL.bendUnder;
  const theta = (WALL.bend * Math.PI) / 180;
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const r =
    ((tIn - tOut) * cos - (d2 - d1) * sin) /
    (2 * (1 - cos) * cos - 2 * sin * sin);
  const corners: [number, number][] = [
    [tIn, -WALL.before],
    [tIn, d1],
  ];
  const n = Math.max(2, Math.floor((r * theta) / 2));
  for (let k = 1; k <= n; k++) {
    const phi = (theta * k) / n;
    corners.push([tIn - r * (1 - Math.cos(phi)), d1 + r * Math.sin(phi)]);
  }
  for (let k = 1; k <= n; k++) {
    const phi = theta * (1 - k / n);
    corners.push([tOut + r * (1 - Math.cos(phi)), d2 - r * Math.sin(phi)]);
  }
  corners.push([tOut, WALL_DEPTH]);
  // (a point every `step` px along it)
  const points: [number, number][] = [corners[0]];
  let left = step;
  for (let k = 0; k < corners.length - 1; k++) {
    const [at, ad] = corners[k];
    const [bt, bd] = corners[k + 1];
    const length = Math.hypot(bt - at, bd - ad);
    let done = 0;
    while (length - done >= left) {
      done += left;
      points.push([
        at + ((bt - at) * done) / length,
        ad + ((bd - ad) * done) / length,
      ]);
      left = step;
    }
    left -= length - done;
  }
  const last = corners.at(-1);
  const end = points.at(-1);
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > 0.01) {
    points.push(last);
  }
  return points;
}

/** The wall's fold (features.json's) */
export function gorgeWall(): AntiGravityFold {
  return {
    kind: "fold",
    from: [WALL.edge, WALL.north],
    to: [WALL.edge, WALL.south],
    radius: WALL.radius,
    depth: WALL_DEPTH,
    angle: -90,
    rise: WALL.rise,
    before: WALL.before,
    shift: [0, 0],
    base: WALL.base,
    under: true,
    lane: { half: WALL.half, points: wallLane() },
  };
}

/** A point of the sheet (t along the edge, d past it) on the map: the physics' place */
export function wallPoint(t: number, d: number): [number, number] {
  return [WALL.edge - d, WALL.north + t];
}
