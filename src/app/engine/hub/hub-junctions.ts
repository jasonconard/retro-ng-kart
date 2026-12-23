/**
 * Where the island's roads meet (chunks.ts draws them as ribbons, one per road, laid
 * over each other): the ribbons' dark edges are left out where they lie on another
 * road (the joined roads read as one surface, no rim across a road), and each crossing
 * or branching gets a round junction (a disc of the road's colour, no rim, a little
 * above the ribbons: no notch in its corners, one height for every road meeting
 * there). Found once from the roads' samples (no island data of its own: the roads
 * are where they were); the dirt trails neither cover nor make junctions (drawn
 * under the roads); a trail joining a wider one, or one listed before it, ends under
 * it (`onTrail`: the houses' paths, tools/hub/house_paths.py).
 */

/** A road sampled along its centreline (chunks.ts RoadSamples) */
export interface JunctionRoad {
  /** Half its width (map px) */
  half: number;
  trail: boolean;
  x: Float64Array;
  y: Float64Array;
  /** Unit directions */
  dx: Float64Array;
  dy: Float64Array;
}

/** A junction: its centre (map px) and its disc's radius */
export interface Junction {
  x: number;
  y: number;
  r: number;
}

/** The samples in buckets of this size (map px: at least the widest road's half) */
const BUCKET = 64;
/** Two centrelines closer than this share of the narrower road's half meet there */
const MEET = 1;
/** Samples of a meeting this far apart (samples) are two separate meetings */
const RUN_GAP = 3;
/**
 * Roads meeting at a smaller angle (degrees) run side by side (a merge: no disc, their
 * edges left out where they overlap is enough)
 */
const MIN_ANGLE = 20;
/** A junction's radius: this many halves of its widest road, over sin(angle)... */
const DISC = 1.5;
/** ...at most this many */
const DISC_MAX = 2.2;
/** A road's samples this close to its first or last (samples) are at its end */
const ENDS = 2;
/** A vertex this far inside another road's half (px) is on it (its rim left out) */
const COVER_MARGIN = 2;

export class RoadJunctions {
  /** The roads' samples by bucket: road, sample, road, sample... */
  private readonly grid = new Map<number, number[]>();
  /** The trails' samples, likewise */
  private readonly trailGrid = new Map<number, number[]>();
  readonly junctions: Junction[];

  constructor(private readonly roads: JunctionRoad[]) {
    roads.forEach((road, r) => {
      const grid = road.trail ? this.trailGrid : this.grid;
      for (let k = 0; k < road.x.length; k++) {
        const key = RoadJunctions.key(
          Math.floor(road.x[k] / BUCKET),
          Math.floor(road.y[k] / BUCKET)
        );
        let list = grid.get(key);
        if (!list) {
          list = [];
          grid.set(key, list);
        }
        list.push(r, k);
      }
    });
    this.junctions = RoadJunctions.merge(this.find());
  }

  private static key(bx: number, by: number): number {
    return (by + 1) * 65_536 + bx + 1;
  }

  /**
   * The roads' samples within a bucket of (x, y): `visit(road, sample, distance)` for
   * each, until it answers true (then true)
   */
  private around(
    x: number,
    y: number,
    visit: (road: number, sample: number, d: number) => boolean,
    grid = this.grid
  ): boolean {
    const bx = Math.floor(x / BUCKET);
    const by = Math.floor(y / BUCKET);
    for (let j = by - 1; j <= by + 1; j++) {
      for (let i = bx - 1; i <= bx + 1; i++) {
        const list = grid.get(RoadJunctions.key(i, j));
        if (!list) {
          continue;
        }
        for (let n = 0; n < list.length; n += 2) {
          const road = this.roads[list[n]];
          const k = list[n + 1];
          const d = Math.hypot(road.x[k] - x, road.y[k] - y);
          if (visit(list[n], k, d)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /**
   * Is (x, y) on another road than `self` (inside its half, less COVER_MARGIN): a
   * ribbon's rim there is left out
   */
  covered(x: number, y: number, self: number): boolean {
    return this.around(
      x,
      y,
      (r, _k, d) => r !== self && d < this.roads[r].half - COVER_MARGIN
    );
  }

  /**
   * Is (x, y), a point of the trail `self`, on a trail drawn over it: a wider one, or
   * as wide and listed before it (two trails crossing: only one of them drawn there)
   */
  onTrail(x: number, y: number, self: number): boolean {
    const half = this.roads[self].half;
    return this.around(
      x,
      y,
      (r, _k, d) => {
        const other = this.roads[r].half;
        return (
          r !== self &&
          (other > half || (other === half && r < self)) &&
          d < other - Math.min(COVER_MARGIN, other * 0.2)
        );
      },
      this.trailGrid
    );
  }

  /** Le point de route (route, relevé) le plus proche, à un seau près ; null sinon */
  nearest(x: number, y: number): [number, number] | null {
    let best = Infinity;
    let found: [number, number] | null = null;
    this.around(x, y, (r, k, d) => {
      const gap = d - this.roads[r].half;
      if (gap < best) {
        best = gap;
        found = [r, k];
      }
      return false;
    });
    return found;
  }

  /** The junctions whose centre is in a square (map px: its corner and size) */
  within(x0: number, y0: number, size: number): Junction[] {
    return this.junctions.filter(
      (j) => j.x >= x0 && j.x < x0 + size && j.y >= y0 && j.y < y0 + size
    );
  }

  /** Every pair of roads' meetings: the closest point of each run of near samples */
  private find(): Junction[] {
    const found: Junction[] = [];
    this.roads.forEach((a, ra) => {
      if (a.trail) {
        return;
      }
      // (per other road: its runs of near samples, the closest of each)
      const runs = new Map<
        number,
        { last: number; best: number; k: number; j: number }[]
      >();
      for (let k = 0; k < a.x.length; k++) {
        const nearest = new Map<number, [number, number]>();
        this.around(a.x[k], a.y[k], (rb, j, d) => {
          const b = this.roads[rb];
          if (rb <= ra || d >= MEET * Math.min(a.half, b.half)) {
            return false;
          }
          const seen = nearest.get(rb);
          if (!seen || d < seen[1]) {
            nearest.set(rb, [j, d]);
          }
          return false;
        });
        for (const [rb, [j, d]] of nearest) {
          let list = runs.get(rb);
          if (!list) {
            list = [];
            runs.set(rb, list);
          }
          const run = list.at(-1);
          if (run && k - run.last <= RUN_GAP) {
            run.last = k;
            if (d < run.best) {
              Object.assign(run, { best: d, k, j });
            }
          } else {
            list.push({ last: k, best: d, k, j });
          }
        }
      }
      for (const [rb, list] of runs) {
        const b = this.roads[rb];
        for (const { k, j } of list) {
          const cos = Math.abs(a.dx[k] * b.dx[j] + a.dy[k] * b.dy[j]);
          const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
          if (sin < Math.sin((MIN_ANGLE * Math.PI) / 180)) {
            continue;
          }
          const half = Math.max(a.half, b.half);
          // (two roads ending there, one going on from the other: no crossing to
          // cover, the plain disc; wider, it bulged past the bend's outer edge)
          const on = RoadJunctions.outward(a, k) * RoadJunctions.outward(b, j);
          const going =
            on !== 0 && on * (a.dx[k] * b.dx[j] + a.dy[k] * b.dy[j]) < 0;
          found.push({
            x: (a.x[k] + b.x[j]) / 2,
            y: (a.y[k] + b.y[j]) / 2,
            r: half * (going ? DISC : Math.min(DISC_MAX, DISC / sin)),
          });
        }
      }
      // (its ends beside another road, short of its centreline: the gap filled)
      for (const k of [0, a.x.length - 1]) {
        let best: [number, number, number] | null = null;
        this.around(a.x[k], a.y[k], (rb, j, d) => {
          const b = this.roads[rb];
          if (rb !== ra && d < a.half + b.half && (!best || d < best[2])) {
            best = [rb, j, d];
          }
          return false;
        });
        if (best) {
          const [rb, j, d] = best;
          const b = this.roads[rb];
          const half = Math.max(a.half, b.half);
          found.push({
            x: (a.x[k] + b.x[j]) / 2,
            y: (a.y[k] + b.y[j]) / 2,
            r: Math.max(DISC * half, d / 2 + half),
          });
        }
      }
    });
    return found;
  }

  /**
   * A road's sample at one of its ends: 1 at its start, -1 at its end (its direction
   * times this points away from the end, along the road), 0 elsewhere
   */
  private static outward(road: JunctionRoad, k: number): number {
    if (k <= ENDS) {
      return 1;
    }
    return k >= road.x.length - 1 - ENDS ? -1 : 0;
  }

  /** The junctions overlapping (a site where 3 roads meet) as one, wider */
  private static merge(junctions: Junction[]): Junction[] {
    const out = junctions.map((j) => ({ ...j }));
    for (let merged = true; merged;) {
      merged = false;
      for (let a = 0; a < out.length && !merged; a++) {
        for (let b = a + 1; b < out.length; b++) {
          const p = out[a];
          const q = out[b];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < Math.max(p.r, q.r)) {
            p.x = (p.x + q.x) / 2;
            p.y = (p.y + q.y) / 2;
            p.r = Math.max(p.r, q.r) + d / 2;
            out.splice(b, 1);
            merged = true;
            break;
          }
        }
      }
    }
    return out;
  }
}
