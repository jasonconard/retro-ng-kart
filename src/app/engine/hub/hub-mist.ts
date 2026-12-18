import { Color, MathUtils, Vector4 } from "three";
import { HUB_WIND } from "./hub-wind";

/**
 * The island's mist, drawn by the shaders (tsl/hub-mist.tsl.ts, in every lit
 * material: ground, water, grass, props, fauna, the far island): no mesh of its own.
 * Patchy banks (pk-project docs/meteo/concepts/05, section 2):
 *   color = mix(color, mistColor, min(f, 0.92))
 *   f = F × (0.35 + 0.65·smoothstep(NEAR, FAR, camera distance))
 *         × mix(0.45, 1.25, noise) × (1 − 0.35·smoothstep(LOW, HIGH, height))
 * the noise two layers of value noise drifting opposite ways with the hub's wind
 * (the offsets integrated here: no jump when the wind turns). F is the weather's
 * fog plus Gorge rouage's morning mist (gorgeMistAt), the latter only in the gorge's
 * box and low over its floor. The scene's linear fog keeps the far haze only.
 */
export const MIST = {
  /** The camera distance where the banks reach their full share (px) */
  near: 24,
  far: 900,
  /** The banks thin with height (world z, px) */
  low: 40,
  high: 320,
  /** The most a pixel is covered */
  cap: 0.92,
  /** The noise layers' cell size (px), their drift (px/s at strength 0 / 1) */
  scales: [480, 170] as const,
  drift: [
    [4, 18],
    [2.5, 11],
  ] as const,
  /** The noise repeats over this many cells (the offsets wrapped by it: no jump) */
  period: 256,
  /** The scene fog's share of the weather's fog (the rest is the banks) */
  sceneShare: 0.55,
  /** The weather's mist eased toward its target (1/s) */
  ease: 0.6,
} as const;

/** Gorge rouage's box (map px), its edge's softness, the mist's top over z (px) */
export const GORGE_MIST = {
  box: [17_152, 16_128, 22_272, 19_200] as const,
  edge: 384,
  /**
   * The canyon's floor's height (px: the ground under the camera, kept within
   * these, its floors under 150), the mist's top over it fading over `soft`
   */
  floor: [40, 140] as const,
  soft: 40,
  /** gorgeMistAt's amount at most, the amount giving the full mist */
  most: 3,
  full: 1,
  /**
   * The gorge's mist over the weather's: a ground mist, seen from inside it, so
   * thicker (gain) and barely thinner near the camera (its share at 0 px)
   */
  gain: 1.7,
  nearShare: 0.75,
} as const;

/** The mist's uniforms (the shaders read them: tsl/hub-uniforms.tsl.ts) */
export const HUB_MIST = {
  /** x the weather's F (0..1), y the gorge's F (0..1), z its top (px), w two layers (1) or one (0) */
  uMist: { value: new Vector4(0, 0, 0, 1) },
  /** The mist's color (linear, as the output) */
  uMistColor: { value: new Color(0.8, 0.82, 0.85) },
  /** The two layers' offsets (px: xy the first, zw the second) */
  uMistDrift: { value: new Vector4() },
};

const smooth = (x: number, a: number, b: number) =>
  MathUtils.smoothstep(x, a, b);

/** f for an intensity, a camera distance, a noise (0..1) and a height: the shader's own */
export function mistCover(
  amount: number,
  distance: number,
  noise: number,
  height: number
): number {
  const f =
    amount *
    (0.35 + 0.65 * smooth(distance, MIST.near, MIST.far)) *
    MathUtils.lerp(0.45, 1.25, noise) *
    (1 - 0.35 * smooth(height, MIST.low, MIST.high));
  return MathUtils.clamp(f, 0, MIST.cap);
}

/** The drift offsets moved by a frame's wind (in place), wrapped on the noise's period */
export function driftMist(
  drift: Vector4,
  dt: number,
  dirX: number,
  dirY: number,
  strength: number
): Vector4 {
  const s = MathUtils.clamp(strength, 0, 1.6);
  const a = (MIST.drift[0][0] + (MIST.drift[0][1] - MIST.drift[0][0]) * s) * dt;
  const b = (MIST.drift[1][0] + (MIST.drift[1][1] - MIST.drift[1][0]) * s) * dt;
  const wrapA = MIST.period * MIST.scales[0];
  const wrapB = MIST.period * MIST.scales[1];
  const wrap = (v: number, w: number) => ((v % w) + w) % w;
  // (the first layer with the wind, the second against it)
  drift.set(
    wrap(drift.x + dirX * a, wrapA),
    wrap(drift.y + dirY * a, wrapA),
    wrap(drift.z - dirX * b, wrapB),
    wrap(drift.w - dirY * b, wrapB)
  );
  return drift;
}
/** The mist at an hour, in a weather: how thick, how high, how deep */
export interface MistState {
  /** 0..GORGE_MIST.most: its strength (0: none, the mesh hidden) */
  amount: number;
  /** Its bottom over the canyon's floor (px) */
  lift: number;
  /** From its bottom to its top (px) */
  thick: number;
}

/** The weather's knobs the mist reads */
export interface MistWeather {
  clouds: number;
  fog: number;
  rain: number;
  drizzle: number;
  wind: number;
}

const bell = (h: number, from: number, to: number) =>
  h > from && h < to ? Math.sin((Math.PI * (h - from)) / (to - from)) : 0;

/**
 * The mist of the hour (0..24): it gathers before dawn (thick from 5 to 7), rises and
 * thins after 7 and is gone by 10 (later in rain or fog); a thin layer at dusk.
 * Denser in fog, rain and under clouds, lighter under a clear sky and in the wind.
 */
export function gorgeMistAt(
  hour: number,
  weather: MistWeather,
  out: MistState = { amount: 0, lift: 0, thick: 0 }
): MistState {
  const h = ((hour % 24) + 24) % 24;
  const wet = MathUtils.clamp(
    Math.max(weather.fog, weather.rain, weather.drizzle),
    0,
    1
  );
  // (the morning: in from 3:30, full at 5, lingering longer when wet)
  const end = 10 + wet * 1.2;
  const morning =
    MathUtils.smoothstep(h, 3.5, 5) * (1 - MathUtils.smoothstep(h, 7.6, end));
  const rise = MathUtils.smoothstep(h, 6.4, end);
  // (the dusk: low and thin)
  const dusk = bell(h, 18.6, 22.4) * 0.38;
  const time = Math.max(morning, dusk);
  const sky =
    0.8 +
    0.25 * MathUtils.clamp(weather.clouds, 0, 1) +
    0.5 * wet -
    0.35 * MathUtils.smoothstep(weather.wind, 0.5, 1.3);
  out.amount =
    time > 0.005
      ? Math.min(GORGE_MIST.most, time * Math.max(0.2, sky) * 2.2)
      : 0;
  out.lift = morning >= dusk ? 95 * rise : 6;
  out.thick = morning >= dusk ? 72 + 60 * rise : 46;
  return out;
}

/** The sky's colors the mist reads */
export interface MistSky {
  skyHorizon: Color;
  night: number;
}

const DAY_MIST = new Color(0.78, 0.8, 0.83);
const NIGHT_MIST = new Color(0.05, 0.07, 0.11);

/** Sets HUB_MIST each frame: the weather's and the gorge's mist, its color, its drift */
export class HubMist {
  readonly state: MistState = { amount: 0, lift: 0, thick: 0 };
  /** The weather's mist, eased (no jump between weathers) */
  private weather = 0;

  constructor(
    /** false: no mist at all (the weather's effects off) */
    private readonly enabled: boolean,
    /** false: one noise layer (the low profiles) */
    detail: boolean
  ) {
    HUB_MIST.uMist.value.set(0, 0, 0, detail ? 1 : 0);
  }

  update(
    dt: number,
    hour: number,
    weather: MistWeather,
    sky: MistSky,
    /** Under the rock (the mine): no mist */
    under = false,
    /** The ground's height under the camera (px) */
    ground = 0
  ) {
    const u = HUB_MIST.uMist.value;
    if (!this.enabled || under) {
      u.x = 0;
      u.y = 0;
      return;
    }
    const target = MathUtils.clamp(weather.fog, 0, 1);
    // (paused, a debug view: at once)
    this.weather +=
      dt > 0
        ? (target - this.weather) * (1 - Math.exp(-MIST.ease * dt))
        : target - this.weather;
    gorgeMistAt(hour, weather, this.state);
    u.x = this.weather < 0.002 ? 0 : this.weather;
    u.y = Math.min(1, this.state.amount / GORGE_MIST.full);
    u.z =
      MathUtils.clamp(ground, GORGE_MIST.floor[0], GORGE_MIST.floor[1]) +
      this.state.lift +
      this.state.thick;
    const wind = HUB_WIND;
    driftMist(
      HUB_MIST.uMistDrift.value,
      dt,
      wind.uWindDir.value.x,
      wind.uWindDir.value.y,
      wind.uWindStrength.value
    );
    // (the horizon's color, paler by day, dark blue at night)
    HUB_MIST.uMistColor.value
      .copy(DAY_MIST)
      .lerp(NIGHT_MIST, MathUtils.clamp(sky.night, 0, 1))
      .lerp(sky.skyHorizon, 0.4);
  }

  dispose() {
    HUB_MIST.uMist.value.x = 0;
    HUB_MIST.uMist.value.y = 0;
  }
}
