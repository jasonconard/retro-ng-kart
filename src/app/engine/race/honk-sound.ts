import { Racer } from "../models/racer";

/** The least bump that honks (the impulse of bumpKarts), and the time between honks */
export const HONK_IMPULSE = 0.4;
export const HONK_GAP = 2500;

/**
 * A short two-tone kart horn (two square waves a third apart, softened by a low
 * pass, a quick double beep), synthesized (no file)
 */
export function playHonkSound(ctx: BaseAudioContext, out: AudioNode) {
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1800;
  filter.connect(out);
  for (const [start, length] of [
    [0, 0.09],
    [0.13, 0.16],
  ]) {
    const gain = ctx.createGain();
    gain.connect(filter);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.09, now + start + 0.015);
    gain.gain.setValueAtTime(0.09, now + start + length - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + length);
    for (const frequency of [415, 523]) {
      const tone = ctx.createOscillator();
      tone.type = "square";
      tone.frequency.value = frequency;
      tone.connect(gain);
      tone.start(now + start);
      tone.stop(now + start + length);
    }
  }
}

/**
 * When another kart bumps the player hard enough: a honk, not too often. True: honk
 * now (and the next one waits HONK_GAP)
 */
export class Honker {
  private last = -Infinity;

  bumped(
    player: Racer,
    a: Racer,
    b: Racer,
    impulse: number,
    now: number
  ): boolean {
    if (
      (a !== player && b !== player) ||
      impulse < HONK_IMPULSE ||
      now - this.last < HONK_GAP
    ) {
      return false;
    }
    this.last = now;
    return true;
  }
}
