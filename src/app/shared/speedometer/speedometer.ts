import { Racer } from "../../engine/models/racer";
import {
  MAX_SPEED_BASE,
  MAX_SPEED_PER_STAT,
} from "../../engine/services/driver.service";
import { DIFFICULTIES } from "../../menu/catalog";

/*
 * The speedometer's numbers. The karts move in map pixels per physics tick (60 ticks a
 * second); one map pixel is taken as a third of a metre, so a speed of 1 px/tick is
 * 60 / 3 = 20 m/s = 72 km/h. A kart's top speed on the road then reads about 84 km/h
 * in 50cc, 100 in 100cc, 116 in 150cc and 189 in 200cc (a boost goes up to 1.5 times
 * more).
 */

/** One map pixel in metres (the speedometer's scale) */
export const METRES_PER_PX = 1 / 3;
/** km/h for a speed of 1 map px per tick (1 px = 1/3 m, 60 ticks a second) */
export const KMH_PER_SPEED = 72;

/**
 * A distance on the map (px) as the player reads it, on the speedometer's scale:
 * « 650 m » (by 10 m) under a kilometre, « 3,4 km » after
 */
export function distanceText(px: number): string {
  const metres = Math.max(0, px) * METRES_PER_PX;
  if (metres < 995) {
    return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  }
  const km = metres / 1000;
  const text = km < 9.95 ? km.toFixed(1) : String(Math.round(km));
  return `${text.replace(".", ",")} km`;
}
/** The dial goes on past the top speed (the boosts), in steps of 10 km/h */
export const DIAL_OVER_TOP = 1.2;
/** The red zone starts near the top speed (a share of it) */
export const RED_FROM_TOP = 0.9;
/** The needle's sweep: from -120° (0) to +120° (the dial's max), 0° pointing up */
export const SWEEP = 240;

/** What the speedometer shows of a kart */
export interface SpeedReading {
  /** Its speed (km/h, never negative) */
  kmh: number;
  /** Its top speed on the road at full throttle (km/h) */
  topKmh: number;
  /** A boost (turbo, mini-turbo, trick, mushroom) going on */
  boost: boolean;
  /** Its cylinder class ("150cc") */
  cc: string;
}

/** The dial of a top speed: its max and where its red zone starts (0..1 of it) */
export interface DialScale {
  max: number;
  redFrom: number;
}

/** A speed (map px per tick) in km/h */
export function toKmh(speed: number): number {
  return Math.round(Math.abs(speed) * KMH_PER_SPEED);
}

/** The cylinder class's label from its divider (rules.difficulty) */
export function ccLabel(difficulty: number): string {
  return DIFFICULTIES.find((info) => info.value === difficulty)?.label ?? "";
}

/** The kart's speed, top speed (as in the races: divided by the class), boost */
export function speedReading(racer: Racer): SpeedReading {
  const top =
    (MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) /
    racer.difficulty;
  return {
    kmh: toKmh(racer.speed),
    topKmh: toKmh(top),
    boost: racer.bonus > 1,
    cc: ccLabel(racer.difficulty),
  };
}

/** The dial for a top speed: a fifth more (rounded up to 10 km/h), red near the top */
export function dialScale(topKmh: number): DialScale {
  const max = Math.max(10, Math.ceil((topKmh * DIAL_OVER_TOP) / 10) * 10);
  return { max, redFrom: Math.min(1, (topKmh * RED_FROM_TOP) / max) };
}

/** The needle's angle (degrees, 0 up, clockwise) for a speed on a dial */
export function needleAngle(kmh: number, max: number): number {
  const share = Math.min(1, Math.max(0, kmh / max));
  return -SWEEP / 2 + SWEEP * share;
}

/** A point of the dial (viewBox 0 0 144 144, centre 72,72) at a radius and angle */
function at(radius: number, degrees: number): string {
  const a = (degrees * Math.PI) / 180;
  const x = 72 + radius * Math.sin(a);
  const y = 72 - radius * Math.cos(a);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** An arc of the dial between two shares (0..1) of the sweep */
export function dialArc(radius: number, from: number, to: number): string {
  if (to <= from) {
    return "";
  }
  const a = -SWEEP / 2 + SWEEP * from;
  const b = -SWEEP / 2 + SWEEP * to;
  const large = b - a > 180 ? 1 : 0;
  return `M${at(radius, a)} A${radius} ${radius} 0 ${large} 1 ${at(radius, b)}`;
}

/** The graduations (16 steps, the long ones every other), white and red ones */
export function dialTicks(redFrom: number): { white: string; red: string } {
  let white = "";
  let red = "";
  for (let i = 0; i <= 16; i++) {
    const share = i / 16;
    const angle = -SWEEP / 2 + SWEEP * share;
    const tick = `M${at(i % 2 === 0 ? 44 : 48, angle)} L${at(53, angle)} `;
    if (share >= redFrom - 0.001) {
      red += tick;
    } else {
      white += tick;
    }
  }
  return { white: white.trim(), red: red.trim() };
}
