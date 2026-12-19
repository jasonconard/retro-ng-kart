// (types only: three/webgpu comes from the renderer's factory, loaded on demand)
import type * as ThreeWebGPU from "three/webgpu";
import type { Settings } from "../../shared/services/settings.service";

/*
 * The heat haze over the lava (the Quality and Ultra profiles, the setting « Flou de
 * chaleur »): the frame drawn into a target (the motion blur's, render/motion-blur.ts),
 * then onto the screen by a quad reading it a little off, the offset a few sines
 * rising up the screen (a ripple, not a blur), strong at the screen's bottom, faint
 * at its top. Its strength: how near the lava the camera is, and how low over it
 * (lavaHeat, sampled on the island's points). Only while it shows: else the frame
 * goes to the screen as before (nothing paid). One pass with the motion blur: the
 * blur's quad reads its samples through the same offset.
 */

/** The offset at full strength (a share of the screen's height) */
export const HAZE_AMPLITUDE = 0.0042;
/** The ripples' waves up the screen (per screen height) and across it */
export const HAZE_FREQ = 38;
export const HAZE_FREQ_X = 11;
/** How fast the ripples rise (screen heights per second) */
export const HAZE_RISE = 0.07;
/** The screen's band where the haze grows (0 top, 1 bottom): none above HAZE_TOP */
export const HAZE_TOP = 0.18;
export const HAZE_BOTTOM = 0.85;
/** Under this strength nothing is drawn through the target */
export const HAZE_MIN = 0.01;

/** Full haze up to HEAT_NEAR from the lava (world units; a cell is 6), none past HEAT_REACH */
export const HEAT_NEAR = 18;
export const HEAT_REACH = 120;
/** Full haze up to HEAT_LOW over the lava, none past HEAT_HIGH (world units) */
export const HEAT_LOW = 18;
export const HEAT_HIGH = 90;
/** The rings looked at round the camera (in the island's cells), nearest first */
export const HEAT_RINGS = [0, 1, 2, 3, 5, 7, 10, 13, 16, 20] as const;
/** The directions looked at on each ring (more on the far ones) */
export const HEAT_DIRECTIONS_NEAR = 8;
export const HEAT_DIRECTIONS_FAR = 16;
/** The heat looked at again every this many frames (smoothed between) */
export const HEAT_EVERY = 4;
/** How fast the haze follows the heat (ms) */
export const HEAT_SMOOTHING = 450;

/** The island as the heat reads it: its points' lava and heights */
export interface HeatMap {
  /** The points' spacing (world units) */
  readonly cell: number;
  /** Is the point (i, j) lava */
  lava(i: number, j: number): boolean;
  /** The point's height (world units) */
  height(i: number, j: number): number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** The heat from a distance to the lava and a height over it (0..1) */
export function heatOf(distance: number, above: number): number {
  return (
    (1 - smoothstep(HEAT_NEAR, HEAT_REACH, distance)) *
    (1 - smoothstep(HEAT_LOW, HEAT_HIGH, above))
  );
}

/**
 * The heat at a camera (x, y on the island, z its height): the nearest lava point
 * found on rings round it (HEAT_RINGS), its distance and the camera's height over it.
 * ~130 points read at most, every HEAT_EVERY frames: a few µs
 */
export function lavaHeat(
  map: HeatMap,
  x: number,
  y: number,
  z: number
): number {
  const cell = map.cell;
  const ci = x / cell;
  const cj = y / cell;
  for (const ring of HEAT_RINGS) {
    let count = ring < 7 ? HEAT_DIRECTIONS_NEAR : HEAT_DIRECTIONS_FAR;
    if (ring === 0) {
      count = 1;
    }
    let best = 0;
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * Math.PI * 2;
      const i = Math.round(ci + Math.cos(angle) * ring);
      const j = Math.round(cj + Math.sin(angle) * ring);
      if (!map.lava(i, j)) {
        continue;
      }
      const distance = Math.hypot(i * cell - x, j * cell - y);
      best = Math.max(best, heatOf(distance, z - map.height(i, j)));
    }
    // (the nearest ring with lava: the farther ones are cooler)
    if (best > 0) {
      return best;
    }
  }
  return 0;
}

/** The heat at a circuit's volcano: near its lava lake's rim (map pixels) */
export function craterHeat(
  volcano: { x: number; y: number; craterRadius: number },
  x: number,
  y: number
): number {
  const out = Math.hypot(x - volcano.x, y - volcano.y) - volcano.craterRadius;
  return (
    1 - smoothstep(volcano.craterRadius * 0.2, volcano.craterRadius * 2, out)
  );
}

/**
 * The haze's strength this frame: the heat, the setting on, not on a modest phone
 * (the phone profile), motion not reduced
 */
export function heatHazeAmount(
  settings: Pick<Settings, "heatHaze">,
  heat: number,
  phone: boolean,
  reduced: boolean
): number {
  return settings.heatHaze && !phone && !reduced ? heat : 0;
}

/** Is the frame drawn through the haze */
export function hazeDrawn(amount: number): boolean {
  return amount >= HAZE_MIN;
}

/** The heat followed smoothly (the haze never pops) */
export class HeatFollower {
  value = 0;
  private frames = 0;
  private target = 0;

  /** The heat read again every HEAT_EVERY frames (`read`), then smoothed */
  update(delta: number, read: () => number): number {
    if (this.frames++ % HEAT_EVERY === 0) {
      this.target = read();
    }
    this.value +=
      (this.target - this.value) * (1 - Math.exp(-delta / HEAT_SMOOTHING));
    if (this.value < HAZE_MIN / 4 && this.target === 0) {
      this.value = 0;
    }
    return this.value;
  }

  reset() {
    this.value = 0;
    this.target = 0;
    this.frames = 0;
  }
}

type TSLApi = typeof ThreeWebGPU.TSL;
type Vec2Node = ThreeWebGPU.Node<"vec2">;
type FloatUniform = ThreeWebGPU.UniformNode<"float", number>;

/**
 * The screen's point `st` (0..1, y down) moved by the haze: a few sines rising up the
 * screen, across it a slower one, stronger toward the bottom
 */
export function hazeUv(
  TSL: TSLApi,
  st: Vec2Node,
  strength: FloatUniform,
  time: FloatUniform,
  aspect: FloatUniform
): Vec2Node {
  const mask = TSL.smoothstep(HAZE_TOP, HAZE_BOTTOM, st.y);
  const across = st.x.mul(aspect);
  // (y down: the pattern climbing as time goes)
  const rise = st.y.add(time.mul(HAZE_RISE));
  const wobble = TSL.sin(across.mul(HAZE_FREQ_X).add(time.mul(1.3))).mul(1.6);
  const wx = TSL.sin(rise.mul(HAZE_FREQ).add(wobble)).add(
    TSL.sin(
      rise
        .mul(HAZE_FREQ * 2.3)
        .sub(across.mul(HAZE_FREQ_X * 1.7))
        .add(time.mul(0.7))
    ).mul(0.45)
  );
  const wy = TSL.sin(
    rise.mul(HAZE_FREQ * 1.4).add(across.mul(HAZE_FREQ_X * 1.3))
  ).mul(0.5);
  const amount = strength.mul(mask).mul(HAZE_AMPLITUDE);
  // (x in the screen's widths: the ripple as wide one way as the other)
  return st.add(TSL.vec2(wx.div(aspect), wy).mul(amount)) as Vec2Node;
}
