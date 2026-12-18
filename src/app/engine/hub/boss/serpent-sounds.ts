import { envelope, noise, sweptNoise, tone } from "../../world/item-sounds";

/**
 * The Sand Serpent's sounds, synthesised (AudioService.synth, the objects' own bricks:
 * world/item-sounds.ts): its rumble under the sand as a warning shows, its burst out,
 * its dive back, its bite on the kart, its rocks clattering down.
 */
export type SerpentSoundKind = "rumble" | "emerge" | "dive" | "bite" | "rocks";

/** A short gain from `start` (s from now): up at once, faded out `length` later */
function later(
  ctx: BaseAudioContext,
  out: AudioNode,
  peak: number,
  start: number,
  length: number
): GainNode {
  const at = ctx.currentTime + start;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(out);
  return gain;
}

export function playSerpentSound(
  kind: SerpentSoundKind,
  ctx: BaseAudioContext,
  out: AudioNode,
  volume: number
) {
  switch (kind) {
    case "rumble": {
      // (a low growl swelling under the sand, a slow tremolo)
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.55 * volume + 0.0002, now + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      gain.connect(out);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 160;
      filter.Q.value = 2;
      filter.connect(gain);
      const source = noise(ctx, 1.15);
      source.connect(filter);
      source.start(now);
      tone(ctx, gain, "sawtooth", 38, 52, 1.05);
      break;
    }
    case "emerge": {
      // (sand bursting: a thump, a hiss of grains, a hiss rising)
      const thump = envelope(ctx, out, 0.8 * volume, 0.01, 0.7);
      tone(ctx, thump, "sine", 110, 36, 0.5);
      sweptNoise(ctx, thump, "lowpass", 900, 120, 0.6, 0.8);
      const hiss = envelope(ctx, out, 0.35 * volume, 0.05, 0.9);
      sweptNoise(ctx, hiss, "bandpass", 1800, 4200, 0.85, 0.9);
      break;
    }
    case "dive": {
      // (a swoosh down into the sand, a muffled thud)
      const swoosh = envelope(ctx, out, 0.45 * volume, 0.04, 0.55);
      sweptNoise(ctx, swoosh, "bandpass", 3200, 400, 0.55, 1.2);
      const thud = envelope(ctx, out, 0.5 * volume, 0.01, 0.4);
      tone(ctx, thud, "sine", 80, 40, 0.35);
      break;
    }
    case "bite": {
      // (two snaps of its jaws, a low crunch)
      for (const at of [0, 0.11]) {
        const snap = later(ctx, out, 0.5 * volume, at, 0.08);
        tone(ctx, snap, "square", 900, 300, 0.06, at);
      }
      const crunch = envelope(ctx, out, 0.5 * volume, 0.01, 0.35);
      sweptNoise(ctx, crunch, "lowpass", 2200, 200, 0.35, 1);
      break;
    }
    case "rocks": {
      // (stones clattering down here and there)
      for (let i = 0; i < 5; i++) {
        const at = 0.25 + i * 0.09 + Math.random() * 0.05;
        const knock = later(ctx, out, 0.22 * volume, at, 0.09);
        tone(ctx, knock, "triangle", 260 + Math.random() * 220, 120, 0.08, at);
      }
      break;
    }
  }
}
