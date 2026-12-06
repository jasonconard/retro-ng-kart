import { HubWeatherParams } from "./weather/hub-weather-types";

/**
 * The HUD's weather and wind indicators: an icon for the weather around the kart, the
 * wind's speed (km/h, a word, 0-5 bars) and its direction on screen.
 */

/** The weather's icon, from what it shows (the strongest feature wins) */
export function weatherIcon(weather: HubWeatherParams, night: number): string {
  if (weather.lightning > 0.15) {
    return "⛈️";
  }
  if (weather.snow > 0.3) {
    return "❄️";
  }
  if (weather.sand > 0.3) {
    return "🌪️";
  }
  if (weather.ash > 0.3 || weather.embers > 0.4) {
    return "🌋";
  }
  if (
    weather.rain + weather.drizzle + weather.acidRain + weather.poisonRain >
    0.2
  ) {
    return "🌧️";
  }
  if (weather.fog > 0.4) {
    return "🌫️";
  }
  if (weather.clouds > 0.55) {
    return "☁️";
  }
  if (weather.clouds > 0.25) {
    return night > 0.5 ? "☁️" : "⛅";
  }
  return night > 0.5 ? "🌙" : "☀️";
}

/** km/h at a wind strength of 1 (HubWind: 0.18 calm .. ~1.8 storm) */
const KMH = 40;
const WORDS: [number, string][] = [
  [10, "Calme"],
  [20, "Brise légère"],
  [32, "Brise"],
  [48, "Vent fort"],
  [62, "Coup de vent"],
  [Number.POSITIVE_INFINITY, "Tempête"],
];

export interface WindInfo {
  kmh: number;
  /** "Brise", "Vent fort"... */
  word: string;
  /** 1..5 */
  bars: number;
}

export function windInfo(strength: number): WindInfo {
  const kmh = Math.round(Math.max(0, strength) * KMH);
  const index = WORDS.findIndex(([below]) => kmh < below);
  return { kmh, word: WORDS[index][1], bars: Math.min(5, index + 1) };
}

/**
 * The wind's direction on screen (degrees clockwise from up: where it blows to), seen
 * from the chase camera behind the kart: the wind's world angle (rad, 0 east, π/2
 * north), the kart's rotation (degrees, 0 = map +y, south; 90 east), the previous value
 * (unwrapped: never a turn the long way round)
 */
export function windOnScreen(
  windAngle: number,
  kartRotation: number,
  previous: number
): number {
  const r = (kartRotation * Math.PI) / 180;
  // (the kart's forward, world: map +y is world -y)
  const forward = Math.atan2(-Math.cos(r), Math.sin(r));
  const relative = windAngle - forward;
  let degrees = (-relative * 180) / Math.PI;
  degrees += Math.round((previous - degrees) / 360) * 360;
  return degrees;
}
