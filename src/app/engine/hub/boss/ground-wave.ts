import type { BossPrey } from "./boss-foe";

/**
 * A shockwave on the ground (the Guardian's slam, Bourbeux's landing): a front growing
 * round a point, that a kart on the ground jumps over. The kart's hop is short
 * (JUMP_DURATION, 171 ms) and the wave often comes from behind, so the jump need not
 * be timed to the frame:
 *
 * - « SAUTE ! » is told (`cue`) CUE_TIME before the front reaches the kart, wherever it
 *   comes from, until the kart has jumped or the wave is past;
 * - a jump anywhere from EARLY before the front to LATE after it clears it: any jump
 *   begun while the cue is on counts. The blow falls once LATE is over.
 *
 * Pure (ground-wave.spec.ts). Distances in map px, times in ms.
 */

/** The cue, this long before the front is on the kart */
export const CUE_TIME = 480;
/** Off the ground this long before the front, or this long after it: over it */
export const EARLY = 480;
export const LATE = 220;

export interface WaveStep {
  /** The kart struck (once a wave) */
  hit: boolean;
  /** To jump now */
  cue: boolean;
}

export class GroundWave {
  /** The front from the kart (px: > 0, not there yet) at the last step */
  private gap: number | null = null;
  /** When the front crossed the kart (-1: not yet); the kart's last time off the ground */
  private crossedAt = -1;
  private liftedAt = -Infinity;
  private over = false;

  constructor(
    readonly x: number,
    readonly y: number,
    /** The front's speed (px a ms), how far it goes (px) */
    private readonly speed: number,
    private readonly reach: number
  ) {}

  /** A pause: its times moved on */
  shift(waited: number) {
    if (this.crossedAt >= 0) {
      this.crossedAt += waited;
    }
    this.liftedAt += waited;
  }

  /** One step: the front `radius` px from its middle (0: not begun), `dt` ms since */
  step(now: number, dt: number, radius: number, prey: BossPrey): WaveStep {
    const step: WaveStep = { hit: false, cue: false };
    const lifted = prey.airborne || !!prey.hopping;
    if (lifted) {
      this.liftedAt = now;
    }
    if (this.over || radius <= 0) {
      return step;
    }
    if (this.crossedAt >= 0) {
      if (this.liftedAt >= this.crossedAt - EARLY) {
        this.over = true;
      } else if (now - this.crossedAt >= LATE) {
        this.over = true;
        step.hit = true;
      } else {
        step.cue = true;
      }
      return step;
    }
    const gap = Math.hypot(prey.x - this.x, prey.y - this.y) - radius;
    const before = this.gap;
    this.gap = gap;
    if (before === null) {
      // (inside its first ring: under it as it began, the landing's own blow)
      return step;
    }
    if (before > 0 && gap <= 0) {
      this.crossedAt = now;
      step.cue = !lifted && this.liftedAt < now - EARLY;
      return step;
    }
    // (how fast it closes in on the kart, driving away or toward it)
    const closing = dt > 0 ? (before - gap) / dt : 0;
    if (gap > 0 && closing > 0) {
      const time = gap / closing;
      step.cue =
        time <= CUE_TIME &&
        radius + this.speed * time <= this.reach &&
        this.liftedAt < now + time - EARLY;
    }
    return step;
  }
}
