import type { PowerId } from "../models/power";

/**
 * What is about to hit the player's kart from where it does not look: an object shown
 * at the bottom of the screen, on the side it comes from (pages/hub: app-threats), and
 * the alarm (item-sounds.ts). Filled by Powers.threatsTo
 */
export interface Threat {
  power: PowerId;
  /** Where it comes from: left, behind, right */
  side: -1 | 0 | 1;
  /** Time left before it hits, as far as can be told (ms) */
  eta: number;
}

/** Nothing told sooner than this before it hits (ms) */
export const THREAT_AHEAD = 1600;
/** Under this (ms), it blinks fast */
export const THREAT_CLOSE = 600;
/** The music lowered under the alarm as a threat comes (audio.service.ts: duckSound) */
export const THREAT_DUCK = { level: 0.45, down: 0.1, until: 0.9, up: 0.7 };
/** Shown together at most, the nearest first */
const THREATS_SHOWN = 2;
/** In front of the kart within this angle's cosine: seen already, not told */
const IN_SIGHT = 0.25;
/** Aside by more than this (sine): on its left or its right, else behind */
const ASIDE = 0.45;

/**
 * Which side (dx, dy) (map px, from the kart) is on for a kart facing `angle`; null: in
 * sight, ahead of it
 */
export function sideOf(
  angle: number,
  dx: number,
  dy: number
): -1 | 0 | 1 | null {
  const length = Math.hypot(dx, dy);
  if (length < 1) {
    return 0;
  }
  const fx = Math.sin(angle);
  const fy = Math.cos(angle);
  if ((dx * fx + dy * fy) / length > IN_SIGHT) {
    return null;
  }
  // (its right, on the map: -x when it heads +y)
  const right = (dy * fx - dx * fy) / length;
  return right > ASIDE ? 1 : right < -ASIDE ? -1 : 0;
}

/**
 * Time (ticks) before something at (dx, dy) from a kart, moving at (vx, vy) relative to
 * it, passes within `radius` of it; Infinity: it does not
 */
export function timeToHit(
  dx: number,
  dy: number,
  vx: number,
  vy: number,
  radius: number
): number {
  const speed = vx * vx + vy * vy;
  if (speed < 1e-6) {
    return Infinity;
  }
  const t = -(dx * vx + dy * vy) / speed;
  return t >= 0 && Math.hypot(dx + vx * t, dy + vy * t) <= radius
    ? t
    : Infinity;
}

/** The ones to show: one of each object and side, the nearest first */
export function shownThreats(all: readonly Threat[]): Threat[] {
  const shown: Threat[] = [];
  for (const threat of [...all].sort((a, b) => a.eta - b.eta)) {
    if (
      shown.length < THREATS_SHOWN &&
      threat.eta <= THREAT_AHEAD &&
      !shown.some((o) => o.power === threat.power && o.side === threat.side)
    ) {
      shown.push(threat);
    }
  }
  return shown;
}

/** The same objects again this soon after (ms): not told again */
const CUE_AGAIN = 700;
/** Those with a sound of their own (item-sounds.ts) */
const OWN_SOUND: ReadonlySet<PowerId> = new Set([
  "missile",
  "ufo",
  "lightning",
]);

/** The sound of an object coming: once as it is first told, not at each step */
export class IncomingCue {
  private readonly last = new Map<PowerId, number>();

  /** One is due now */
  update(threats: readonly Threat[], now: number): boolean {
    let due = false;
    for (const { power } of threats) {
      if (OWN_SOUND.has(power)) {
        continue;
      }
      due ||= now - (this.last.get(power) ?? -Infinity) > CUE_AGAIN;
      // (still coming: not again until it has been gone a while)
      this.last.set(power, now);
    }
    return due;
  }
}

/** What the screen shows of them: changes only when it does (a signal's equality) */
export function sameThreats(a: readonly Threat[], b: readonly Threat[]) {
  return (
    a.length === b.length &&
    a.every(
      (one, i) =>
        one.power === b[i].power &&
        one.side === b[i].side &&
        one.eta < THREAT_CLOSE === b[i].eta < THREAT_CLOSE
    )
  );
}
