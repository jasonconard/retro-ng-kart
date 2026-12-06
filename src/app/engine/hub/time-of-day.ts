import { Color, MathUtils, Vector3 } from "three";

/**
 * The hub's hours: the daylight, the dawn and dusk colors, where the sun and the moon
 * are, the light and the sky at an hour (0..24). The dawn / dusk hours and tints come
 * from pk-project's weather (time-of-day.ts).
 */

/** The light goes from night to day between these hours (dawn), and back (dusk) */
export const DAWN: readonly [number, number] = [6, 8];
export const DUSK: readonly [number, number] = [18, 20];

const wrap = (hour: number) => ((hour % 24) + 24) % 24;

/** 0 at night, 1 by day, in between at dawn and dusk */
export function daylightAt(hour: number): number {
  const h = wrap(hour);
  if (h < DAWN[0] || h >= DUSK[1]) {
    return 0;
  }
  if (h < DAWN[1]) {
    return MathUtils.smoothstep(h, DAWN[0], DAWN[1]);
  }
  if (h < DUSK[0]) {
    return 1;
  }
  return 1 - MathUtils.smoothstep(h, DUSK[0], DUSK[1]);
}

/** The dawn / dusk colors' strength (0..1, the highest mid-dawn and mid-dusk) */
export function twilightAt(hour: number): { amount: number; dusk: boolean } {
  const h = wrap(hour);
  const bell = (from: number, to: number) =>
    h > from && h < to ? Math.sin((Math.PI * (h - from)) / (to - from)) : 0;
  const dawn = bell(DAWN[0] - 0.5, DAWN[1] + 0.5);
  const dusk = bell(DUSK[0] - 0.5, DUSK[1] + 0.5);
  return dusk > dawn
    ? { amount: dusk, dusk: true }
    : { amount: dawn, dusk: false };
}

/** "07:30" */
export function formatHour(hour: number): string {
  const minutes = Math.floor(wrap(hour) * 60) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * The sun's direction (world: x east, y north, z up): it rises in the east a little
 * before the dawn ends, goes high in the south at noon, sets in the west during the
 * dusk; under the horizon at night.
 */
export function sunDirection(hour: number, out: Vector3): Vector3 {
  const rise = DAWN[0] + 0.4;
  const set = DUSK[1] - 0.6;
  const a = (Math.PI * (wrap(hour) - rise)) / (set - rise);
  // (east at a = 0, the south's high point at a = π/2, west at π; below the horizon
  // the rest of the turn)
  return out
    .set(Math.cos(a), -0.45 * Math.sin(a), 0.9 * Math.sin(a))
    .normalize();
}

/** The moon: across the sky at night (rises at dusk in the east, sets at dawn) */
export function moonDirection(hour: number, out: Vector3): Vector3 {
  const rise = DUSK[0] + 0.5;
  const night = 24 - (rise - (DAWN[1] - 0.5));
  const a = (Math.PI * wrap(wrap(hour) - rise)) / night;
  return out
    .set(Math.cos(a), -0.3 * Math.sin(a), 0.85 * Math.sin(a))
    .normalize();
}

/** The light and the sky at an hour (colors as the textures: written as they are) */
export interface SkyState {
  sunDir: Vector3;
  moonDir: Vector3;
  /** The sun's light (0 at night), the moon's (0 by day), the ambient light */
  sun: Color;
  moon: Color;
  ambient: Color;
  skyTop: Color;
  skyHorizon: Color;
  sea: Color;
  /** The sun's / moon's disc color and visibility (0..1), the stars' */
  sunDisc: Color;
  sunVisible: number;
  moonVisible: number;
  stars: number;
  /** 0..1: the night (lamps lit, lava glowing) */
  night: number;
}

const DAY = {
  ambient: new Color(0.55, 0.56, 0.6),
  sun: new Color(0.62, 0.6, 0.54),
  skyTop: new Color(0.32, 0.56, 0.86),
  skyHorizon: new Color(0.72, 0.84, 0.95),
  sea: new Color(0.16, 0.42, 0.66),
};
const NIGHT = {
  ambient: new Color(0.13, 0.15, 0.26),
  moon: new Color(0.16, 0.19, 0.3),
  skyTop: new Color(0.02, 0.03, 0.09),
  skyHorizon: new Color(0.08, 0.11, 0.22),
  sea: new Color(0.03, 0.07, 0.16),
};
const DAWN_TINT = {
  sun: new Color(0xff_a0_70),
  ambient: new Color(0xe0_b0_c0),
  horizon: new Color(0xff_b8_a0),
  top: new Color(0x6a_7a_c0),
};
const DUSK_TINT = {
  sun: new Color(0xff_7a_28),
  ambient: new Color(0xd0_90_7a),
  horizon: new Color(0xf6_8a_50),
  top: new Color(0x4a_4a_9a),
};
const SUN_DISC = new Color(1, 0.96, 0.82);
const SUN_DISC_LOW = new Color(1, 0.55, 0.25);
/** At the height of the dawn / dusk the twilight colors take this much */
const TWILIGHT_STRENGTH = 0.75;

export function createSkyState(): SkyState {
  return {
    sunDir: new Vector3(),
    moonDir: new Vector3(),
    sun: new Color(),
    moon: new Color(),
    ambient: new Color(),
    skyTop: new Color(),
    skyHorizon: new Color(),
    sea: new Color(),
    sunDisc: new Color(),
    sunVisible: 0,
    moonVisible: 0,
    stars: 0,
    night: 0,
  };
}

/** The light and the sky at an hour, written into `out` */
export function skyAt(hour: number, out: SkyState): SkyState {
  const day = daylightAt(hour);
  const night = 1 - day;
  const { amount, dusk } = twilightAt(hour);
  const tint = dusk ? DUSK_TINT : DAWN_TINT;
  const t = amount * TWILIGHT_STRENGTH;
  sunDirection(hour, out.sunDir);
  moonDirection(hour, out.moonDir);

  // The sun's light: full by day, warm and low at the twilights, fading as it sets
  const sunUp = MathUtils.smoothstep(out.sunDir.z, -0.05, 0.25);
  out.sun.copy(DAY.sun).lerp(tint.sun, t).multiplyScalar(sunUp);
  const moonUp = MathUtils.smoothstep(out.moonDir.z, -0.05, 0.25);
  out.moon.copy(NIGHT.moon).multiplyScalar(moonUp * night);
  out.ambient
    .copy(NIGHT.ambient)
    .lerp(DAY.ambient, day)
    .lerp(tint.ambient.clone().multiplyScalar(0.55), t * 0.6);

  out.skyTop
    .copy(NIGHT.skyTop)
    .lerp(DAY.skyTop, day)
    .lerp(tint.top, t * 0.5);
  out.skyHorizon
    .copy(NIGHT.skyHorizon)
    .lerp(DAY.skyHorizon, day)
    .lerp(tint.horizon, t);
  out.sea
    .copy(NIGHT.sea)
    .lerp(DAY.sea, day)
    .lerp(tint.horizon, t * 0.25);

  out.sunDisc
    .copy(SUN_DISC)
    .lerp(SUN_DISC_LOW, 1 - MathUtils.smoothstep(out.sunDir.z, 0, 0.35));
  out.sunVisible = MathUtils.smoothstep(out.sunDir.z, -0.08, 0.04);
  out.moonVisible =
    MathUtils.smoothstep(out.moonDir.z, -0.08, 0.04) * (0.35 + 0.65 * night);
  out.stars = MathUtils.smoothstep(night, 0.55, 1);
  out.night = MathUtils.smoothstep(night, 0.3, 0.9);
  return out;
}
