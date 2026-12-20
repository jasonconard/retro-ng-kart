import { METRES_PER_PX } from "../../shared/speedometer/speedometer";

/**
 * The Épidémie's Geiger counter (asked by the player: « le vrai sel du mode ») : the
 * player still healthy, a contaminated kart within GEIGER_RANGE metres makes it click,
 * at random (an exponential law, like a real one), faster and a bit louder as it
 * comes: about 1 click a second at 40 m, about 30 at 3 m (a square curve). Its clicks:
 * assets/sfx/arena/geiger-1..4 (« Geiger qui s'affole », ElevenLabs, chosen by the
 * player; tools/sfx/extract-clicks.py), each a little higher or lower at random. The
 * player's own sound: no fading by distance, at the items' gain (GEIGER_GAIN), the
 * engines lowered by 2 dB at most when it races past 15 clicks a second.
 */
export const GEIGER_RANGE = 40;
export const GEIGER_NEAR = 3;
/** Clicks a second at the range, at GEIGER_NEAR and closer */
export const GEIGER_SLOW = 1;
export const GEIGER_FAST = 30;

export const GEIGER_CLICKS = [1, 2, 3, 4].map(
  (n) => `assets/sfx/arena/geiger-${n}.mp3`
);

/** How close (0 at the range, 1 at GEIGER_NEAR and closer), metres away */
function closeness(metres: number): number {
  return Math.min(
    1,
    Math.max(0, (GEIGER_RANGE - metres) / (GEIGER_RANGE - GEIGER_NEAR))
  );
}

/** Clicks a second, `metres` from the nearest contaminated kart (0: out of range) */
export function geigerRate(metres: number | null): number {
  if (metres === null || metres >= GEIGER_RANGE) {
    return 0;
  }
  const t = closeness(metres);
  return GEIGER_SLOW + (GEIGER_FAST - GEIGER_SLOW) * t * t;
}

/**
 * THE Geiger's gain (times the effects' volume, like the player's item sounds,
 * world/item-sounds.ts ITEM_SOUNDS: 0.4 to 1): the one number to tune. Its files are
 * already at the items' level, their highs lifted to cut through the engines.
 */
export const GEIGER_GAIN = 0.7;

/**
 * A click's volume (times the effects' one), `metres` away: the player's own sound, no
 * fading by distance; just a little louder very close
 */
export function geigerVolume(metres: number): number {
  return GEIGER_GAIN * (0.9 + 0.1 * closeness(metres));
}

/** The volume to give playFile: 0 when muted (`master` 0) or the effects off */
export function geigerLevel(
  volume: number,
  effects: number,
  master: number
): number {
  return master <= 0 || effects <= 0 ? 0 : volume;
}

/** The engines lowered when it races: -2 dB at most, from 15 clicks a second to 20 */
export const GEIGER_DUCK = 10 ** (-2 / 20);
const DUCK_FROM = 15;
const DUCK_FULL = 20;

/** The engines' factor (1: as they are) at `rate` clicks a second */
export function geigerDuck(rate: number): number {
  const t = Math.min(
    1,
    Math.max(0, (rate - DUCK_FROM) / (DUCK_FULL - DUCK_FROM))
  );
  return 1 + (GEIGER_DUCK - 1) * t;
}

/** The time to the next click (ms): exponential, `rate` a second; `u` in [0, 1) */
export function geigerGap(rate: number, u: number): number {
  return (Math.log(1 / (1 - u)) / rate) * 1000;
}

/** A click due this long ago (ms): the counter was stopped (a pause), started again */
const LATE = 250;

/** A click to play: its file, its volume, its speed (pitch), its delay (s) */
export interface GeigerClick {
  url: string;
  volume: number;
  rate: number;
  delay: number;
}

/**
 * The counter: `update` each physics step gives the clicks falling in the step ahead
 * (none when out of range: it stops at once). No allocation but the clicks played.
 */
export class GeigerCounter {
  private nextAt = -1;
  /** Its rate now (clicks a second, 0: silent): the engines' ducking */
  rate = 0;

  constructor(private readonly random: () => number = Math.random) {}

  /**
   * `px`: the nearest contaminated kart (map pixels; null: none, or the player
   * contaminated); `ahead`: the step's length (ms)
   */
  update(
    now: number,
    px: number | null,
    ahead: number,
    play: (click: GeigerClick) => void
  ) {
    const metres = px === null ? null : px * METRES_PER_PX;
    const rate = geigerRate(metres);
    this.rate = rate;
    if (metres === null || rate <= 0) {
      this.nextAt = -1;
      return;
    }
    // (none yet, or left behind by a pause: from now, no burst of clicks)
    if (this.nextAt < 0 || this.nextAt < now - LATE) {
      this.nextAt = now + geigerGap(rate, this.random());
    }
    // (closer meanwhile: the next click not left far away)
    this.nextAt = Math.min(this.nextAt, now + geigerGap(rate, 0.999));
    while (this.nextAt < now + ahead) {
      play({
        url: GEIGER_CLICKS[Math.floor(this.random() * GEIGER_CLICKS.length)],
        volume: geigerVolume(metres),
        rate: 0.92 + this.random() * 0.16,
        delay: Math.max(0, this.nextAt - now) / 1000,
      });
      this.nextAt += geigerGap(rate, this.random());
    }
  }

  reset() {
    this.nextAt = -1;
    this.rate = 0;
  }
}
