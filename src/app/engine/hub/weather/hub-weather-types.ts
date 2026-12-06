import { Color } from "three";

/**
 * The hub's weathers: only numbers (blended between two weathers, between two biomes,
 * eased over time). Adapted from pk-project's weather (`WeatherParams`): the knobs our
 * unlit low-poly renderer can show. 0 = off for every density.
 */

/** When a weather can be drawn (its slot's middle hour) */
export type WeatherWhen = "any" | "day" | "night" | "morning";

/** C common, U uncommon, R rare */
export type WeatherRarity = "C" | "U" | "R";

export interface HubWeatherParams {
  /** The sun's (and the moon's) light, 1 = as the hour gives it */
  sun: number;
  /** The ambient light, 1 = as the hour gives it */
  ambient: number;
  /** Multiplies the light (a warm, cold, sick... cast; white = none) */
  tint: Color;
  /** 0..1: clouds hiding the sky (greyer sky, sun and stars hidden, softer light) */
  clouds: number;
  /** The clouds' color by day (darkened at night) */
  cloudColor: Color;
  /** 0..1: fog (the view closes in), and its color by day */
  fog: number;
  fogColor: Color;
  /** 0..1: the wind (carries the particles, slants the rain) */
  wind: number;

  // --- Falling / floating particles (densities 0..1)
  rain: number;
  drizzle: number;
  hail: number;
  /** Green acid drops */
  acidRain: number;
  /** Purple poison drops */
  poisonRain: number;
  /** Golden backlit drops (sun shower) */
  sunRain: number;
  /** Snowflakes (1 = snow, more with the wind = blizzard) */
  snow: number;
  /** Blown sand (sandstorm) */
  sand: number;
  /** Sand blown low over the ground, in streaks (the desert's, more with the wind) */
  drift: number;
  /** Grey ash flakes */
  ash: number;
  /** Autumn leaves */
  leaves: number;
  /** Cherry petals */
  petals: number;
  /** Fireflies (night) */
  fireflies: number;
  /** Floating glowing spores */
  spores: number;
  /** Golden pollen motes (day) */
  pollen: number;
  /** Rising red / orange embers */
  embers: number;
  /** Glowing blue sparkles falling */
  magicSnow: number;
  /** Golden / violet motes */
  stardust: number;
  /** Floating ice crystals glinting */
  crystals: number;
  /** Slow red dust (Mars) */
  marsDust: number;
  /** Rising steam puffs (geysers, hot ground) */
  steam: number;
  /** Teal sparks rising from the ground */
  energy: number;
  /** Bioluminescent plankton glowing low over the ground (night) */
  plankton: number;
  /** Pink fairy lights */
  fairy: number;
  /** Colored rockets bursting in the sky (night) */
  fireworks: number;

  // --- Sky
  /** 0..1: lightning flashes frequency */
  lightning: number;
  lightningColor: Color;
  /** 0..1: aurora curtains (night) */
  aurora: number;
  /** 0 = green / purple aurora, 1 = red (solar storm) */
  auroraRed: number;
  /** 0..1: extra bright stars (starry night) */
  stars: number;
  /** 0..1: the moon turned red (blood moon) */
  bloodMoon: number;

  // --- The ground (per biome, eased slowly: it builds up while it lasts)
  /** 0..1: the ground gets wet (darker) */
  wet: number;
  /** 0..1: a layer (snow, sand, ash, frost, ice) on the faces looking up */
  cover: number;
  coverColor: Color;

  // --- Gameplay
  /** 0..1: earthquakes (the camera shakes, more and more often) */
  quake: number;
  /** 0..1: the kart's grip (1 = dry road) */
  grip: number;
  /** Air temperature shown (°C) by day, at night */
  temperature: number;
  nightTemperature: number;
}

export interface HubWeather {
  id: string;
  /** French name shown in the HUD */
  name: string;
  when: WeatherWhen;
  params: HubWeatherParams;
}

/** No weather: a plain day (every other weather starts from it) */
export const BASE_WEATHER: Readonly<HubWeatherParams> = {
  sun: 1,
  ambient: 1,
  tint: new Color(1, 1, 1),
  clouds: 0,
  cloudColor: new Color(0.78, 0.8, 0.84),
  fog: 0,
  fogColor: new Color(0.75, 0.78, 0.82),
  wind: 0.2,
  rain: 0,
  drizzle: 0,
  hail: 0,
  acidRain: 0,
  poisonRain: 0,
  sunRain: 0,
  snow: 0,
  sand: 0,
  drift: 0,
  ash: 0,
  leaves: 0,
  petals: 0,
  fireflies: 0,
  spores: 0,
  pollen: 0,
  embers: 0,
  magicSnow: 0,
  stardust: 0,
  crystals: 0,
  marsDust: 0,
  steam: 0,
  energy: 0,
  plankton: 0,
  fairy: 0,
  fireworks: 0,
  lightning: 0,
  lightningColor: new Color(0.85, 0.9, 1),
  aurora: 0,
  auroraRed: 0,
  stars: 0,
  bloodMoon: 0,
  wet: 0,
  cover: 0,
  coverColor: new Color(0.95, 0.97, 1),
  quake: 0,
  grip: 1,
  temperature: 18,
  nightTemperature: 12,
};

/** Every number key / color key of the params (blended automatically) */
export const NUMBER_KEYS = (
  Object.keys(BASE_WEATHER) as (keyof HubWeatherParams)[]
).filter((key) => typeof BASE_WEATHER[key] === "number") as {
  [K in keyof HubWeatherParams]: HubWeatherParams[K] extends number ? K : never;
}[keyof HubWeatherParams][];
export const COLOR_KEYS = (
  Object.keys(BASE_WEATHER) as (keyof HubWeatherParams)[]
).filter((key) => BASE_WEATHER[key] instanceof Color) as {
  [K in keyof HubWeatherParams]: HubWeatherParams[K] extends Color ? K : never;
}[keyof HubWeatherParams][];

/** A weather's params: the base, changed by some values */
export function weather(
  overrides: Partial<Record<keyof HubWeatherParams, number | Color>>
): HubWeatherParams {
  const params = cloneParams(BASE_WEATHER);
  Object.assign(params, overrides);
  return params;
}

export function cloneParams(
  from: Readonly<HubWeatherParams>
): HubWeatherParams {
  const params = { ...from } as HubWeatherParams;
  for (const key of COLOR_KEYS) {
    params[key] = from[key].clone();
  }
  return params;
}

/** out = a + (b - a) * t, every number and color */
export function lerpParams(
  out: HubWeatherParams,
  a: Readonly<HubWeatherParams>,
  b: Readonly<HubWeatherParams>,
  t: number
): HubWeatherParams {
  for (const key of NUMBER_KEYS) {
    out[key] = a[key] + (b[key] - a[key]) * t;
  }
  for (const key of COLOR_KEYS) {
    out[key].copy(a[key]).lerp(b[key], t);
  }
  return out;
}

/** out += from * weight (out zeroed first by the caller: see zeroParams) */
export function addParams(
  out: HubWeatherParams,
  from: Readonly<HubWeatherParams>,
  weight: number
) {
  for (const key of NUMBER_KEYS) {
    out[key] += from[key] * weight;
  }
  for (const key of COLOR_KEYS) {
    out[key].r += from[key].r * weight;
    out[key].g += from[key].g * weight;
    out[key].b += from[key].b * weight;
  }
}

export function zeroParams(out: HubWeatherParams) {
  for (const key of NUMBER_KEYS) {
    out[key] = 0;
  }
  for (const key of COLOR_KEYS) {
    out[key].setRGB(0, 0, 0);
  }
}
