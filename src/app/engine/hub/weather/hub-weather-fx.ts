import { Color, MathUtils } from "three";
import { SkyState } from "../time-of-day";
import { HubWeatherParams } from "./hub-weather-types";

/**
 * What the weather does to the hour's sky and light (clouds, fog, tint, lightning), the
 * lightning flashes and the earthquakes' shaking over time.
 */

/** The fog's distances (px): clear, and the thickest fog */
export const FOG_CLEAR: readonly [number, number] = [1500, 30_000];
const FOG_THICK: readonly [number, number] = [20, 1300];

const cloud = new Color();
const fog = new Color();

/** The hour's sky and light changed by the weather around the kart (in place) */
export function applyWeather(
  sky: SkyState,
  weather: HubWeatherParams,
  /** 0..1: the daylight */
  day: number,
  /** 0..1: a lightning flash now */
  flash: number,
  /** 0..1: the rain there or coming (hub-weather.ts) */
  front = 0
) {
  const clouds = MathUtils.clamp(weather.clouds, 0, 1);
  const fogAmount = MathUtils.clamp(weather.fog, 0, 1);
  // The clouds: a grey sky (dark at night), the sun and the stars hidden
  cloud.copy(weather.cloudColor).multiplyScalar(0.1 + 0.9 * day);
  sky.skyTop.lerp(cloud.clone().multiplyScalar(0.82), clouds * 0.92);
  sky.skyHorizon.lerp(cloud, clouds * 0.85);
  // The fog: the horizon (and less the top) toward its color
  fog.copy(weather.fogColor).multiplyScalar(0.08 + 0.92 * day);
  sky.skyHorizon.lerp(fog, fogAmount * 0.85);
  sky.skyTop.lerp(fog, fogAmount * 0.5);
  sky.sea.lerp(sky.skyHorizon.clone().multiplyScalar(0.55), clouds * 0.5);

  sky.sun
    .multiplyScalar(weather.sun * (1 - 0.82 * clouds))
    .multiply(weather.tint);
  sky.moon.multiplyScalar(1 - 0.8 * clouds).multiply(weather.tint);
  sky.ambient
    .multiplyScalar(weather.ambient * (1 + 0.18 * clouds * day))
    .multiply(weather.tint);
  sky.sunVisible *= 1 - clouds;
  sky.moonVisible *= 1 - clouds * 0.9;
  // (no star through a drizzle's clouds, nor the ones bringing the rain)
  sky.stars =
    Math.min(1, sky.stars * (1 + weather.stars)) *
    (1 - MathUtils.smoothstep(Math.max(clouds, front * 0.8), 0.1, 0.6));
  sky.sunDisc.lerp(fog, fogAmount * 0.5);

  if (flash > 0) {
    const c = weather.lightningColor;
    sky.ambient.r += c.r * flash * 0.9;
    sky.ambient.g += c.g * flash * 0.9;
    sky.ambient.b += c.b * flash * 0.9;
    sky.skyTop.lerp(c, flash * 0.55);
    sky.skyHorizon.lerp(c, flash * 0.45);
  }
}

/**
 * The fog's near and far distances (px) for a fog amount; `clear`: its far one by clear
 * weather (the profile's: a small device's horizon melts sooner)
 */
export function fogRange(
  amount: number,
  clear = FOG_CLEAR[1]
): [number, number] {
  const t = MathUtils.clamp(amount, 0, 1);
  const far = Math.pow(t, 0.6);
  return [
    MathUtils.lerp(FOG_CLEAR[0], FOG_THICK[0], t),
    MathUtils.lerp(clear, FOG_THICK[1], far),
  ];
}

/** Lightning flashes and earthquakes over time */
export class WeatherEvents {
  /** 0..1 now: the flash, the shaking */
  flash = 0;
  shake = 0;
  /** Set for one frame when a flash starts (a thunder to play) */
  struck = false;
  private flashTimer = 5;
  private flashAge = Number.POSITIVE_INFINITY;
  private quakeTimer = 10;
  private quakeAge = Number.POSITIVE_INFINITY;
  private quakeLength = 2;

  update(dt: number, lightning: number, quake: number) {
    this.struck = false;
    // Lightning: more often the stronger, a double flicker
    if (lightning > 0.02) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flashTimer =
          MathUtils.lerp(16, 2.5, lightning) * (0.5 + Math.random());
        this.flashAge = 0;
        this.struck = true;
      }
    }
    this.flashAge += dt;
    const a = this.flashAge;
    if (a < 0.08) {
      this.flash = 1;
    } else if (a < 0.16) {
      this.flash = 0.25;
    } else if (a < 0.24) {
      this.flash = 0.8;
    } else {
      this.flash = Math.max(0, 0.8 * (1 - (a - 0.24) / 0.5));
    }

    // Earthquakes: a few seconds of shaking now and then
    if (quake > 0.02) {
      this.quakeTimer -= dt;
      if (this.quakeTimer <= 0) {
        this.quakeTimer =
          MathUtils.lerp(40, 7, quake) * (0.6 + Math.random() * 0.8);
        this.quakeAge = 0;
        this.quakeLength = 1.5 + Math.random() * 2;
      }
    }
    this.quakeAge += dt;
    const q = this.quakeAge / this.quakeLength;
    this.shake = q < 1 ? Math.sin(Math.PI * q) * Math.min(1, quake * 1.5) : 0;
  }
}
