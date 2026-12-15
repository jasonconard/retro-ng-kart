import { Vector4 } from "three";

/**
 * The grass trampled by the kart: its recent positions (a short trail, the newest
 * first), each with the way it went and how hard it pressed (its speed then, fading
 * as the blades stand up again). Shared by everything low it drives through (the
 * grass, the farms' crops, the small flowers and tufts among the props): the shaders
 * read it from HUB_TRAMPLE (uniforms; their helper, hubTrample, in TSL:
 * hub/tsl/hub-functions.tsl.ts), all in the vertex shader (no loop over the instances
 * on the CPU).
 *
 * World coordinates: x east, y north (y = -map y), z up.
 */

/** The trail's points at most (the kart's position now, then the recent ones) */
export const TRAMPLE_MAX = 8;
/** A point laid every this long (s) while moving */
export const TRAMPLE_STEP = 0.11;
/** The blades stand up again in this long (s) */
export const TRAMPLE_RECOVER = 0.8;
/** At this speed (map px per s) and above, the kart presses the hardest */
const FULL_SPEED = 240;
/** Fully pressed within this distance of the trail (world px), nothing beyond OUTER */
export const TRAMPLE_INNER = 7;
export const TRAMPLE_OUTER = 22;
/** Further than this and a laid point is forgotten (a teleport, a respawn) */
const JUMP = 200;

export const HUB_TRAMPLE = {
  /** The trail (world x, y; the way it went times its pressure 0..1), the newest first */
  uTrample: {
    value: Array.from(
      { length: TRAMPLE_MAX },
      () => new Vector4(-1e6, -1e6, 0, 0)
    ),
  },
  /** The trail's points in use (1: the kart's push only) */
  uTrampleCount: { value: 1 },
  /** The box the trail touches (world min x, min y, max x, max y) */
  uTrampleBox: { value: new Vector4(-1e6, -1e6, -1e6, -1e6) },
};

/** One of the trail's points (map coordinates, the way it went, its pressure) */
interface TramplePoint {
  x: number;
  y: number;
  dx: number;
  dy: number;
  press: number;
  age: number;
}

/** The kart's trail through the grass (HUB_TRAMPLE), advanced each frame */
export class TrampleTrail {
  /** Laid points, the newest first */
  readonly points: TramplePoint[] = [];
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private dirX = 0;
  private dirY = 0;
  private sinceLaid = 0;
  private lastPress = 0;

  /** `length`: the trail's points besides the kart's (0: its push only, no trail) */
  constructor(private readonly length = TRAMPLE_MAX - 1) {
    this.length = Math.max(0, Math.min(TRAMPLE_MAX - 1, Math.round(length)));
  }

  /**
   * Each frame (`dt` s; 0 paused): the kart's map position, on the ground or not.
   * Writes HUB_TRAMPLE.
   */
  advance(dt: number, x: number, y: number, grounded: boolean) {
    const moved = Math.hypot(x - this.lastX, y - this.lastY);
    if (!(moved < JUMP)) {
      // (the first frame, a teleport: no trail from where it was)
      this.points.length = 0;
      this.lastX = x;
      this.lastY = y;
      this.sinceLaid = 0;
      this.lastPress = 0;
      this.write(x, y, 0);
      return;
    }
    if (dt <= 0) {
      this.write(x, y, this.lastPress);
      return;
    }
    if (moved > 0.01) {
      this.dirX = (x - this.lastX) / moved;
      this.dirY = (y - this.lastY) / moved;
    }
    const speed = moved / dt;
    const press = grounded ? Math.min(1, speed / FULL_SPEED) : 0;
    this.lastPress = press;
    this.lastX = x;
    this.lastY = y;
    for (const point of this.points) {
      point.age += dt;
    }
    while (this.points.length > 0 && this.points.at(-1).age > TRAMPLE_RECOVER) {
      this.points.pop();
    }
    this.sinceLaid += dt;
    if (this.length > 0 && this.sinceLaid >= TRAMPLE_STEP) {
      this.sinceLaid = 0;
      this.points.unshift({
        x,
        y,
        dx: this.dirX,
        dy: this.dirY,
        press,
        age: 0,
      });
      this.points.length = Math.min(this.points.length, this.length);
    }
    this.write(x, y, press);
  }

  /** A laid point's pressure now (fading as the blades stand up) */
  pressAt(k: number): number {
    const point = this.points[k];
    const t = Math.min(1, point.age / TRAMPLE_RECOVER);
    return point.press * (1 - t * t * (3 - 2 * t));
  }

  private write(x: number, y: number, press: number) {
    const uniforms = HUB_TRAMPLE.uTrample.value;
    uniforms[0].set(x, -y, this.dirX * press, -this.dirY * press);
    let minX = x;
    let maxX = x;
    let minY = y;
    let maxY = y;
    let count = 1;
    for (const [k, point] of this.points.entries()) {
      const p = this.pressAt(k);
      uniforms[count].set(point.x, -point.y, point.dx * p, -point.dy * p);
      count++;
      if (p > 0.001) {
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
      }
    }
    for (let k = count; k < TRAMPLE_MAX; k++) {
      uniforms[k].set(-1e6, -1e6, 0, 0);
    }
    HUB_TRAMPLE.uTrampleCount.value = count;
    const pad = TRAMPLE_OUTER + 8;
    HUB_TRAMPLE.uTrampleBox.value.set(
      minX - pad,
      -maxY - pad,
      maxX + pad,
      -minY + pad
    );
  }
}
