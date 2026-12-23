import { envelope, sweptNoise, tone } from "../../world/item-sounds";

/**
 * Les bruits du Grand Bourbeux, synthétisés (AudioService.synth, les briques des
 * objets : world/item-sounds.ts) : mous, mouillés, un peu ridicules.
 */
export type SlimeSoundKind =
  | "crouch"
  | "land"
  | "gulp"
  | "swell"
  | "burst"
  | "splash"
  | "melt"
  | "bubbles"
  | "rise"
  | "absorb"
  | "hurt"
  | "roar"
  | "squish"
  | "flood"
  | "surge"
  | "whirl";

export function playSlimeSound(
  kind: SlimeSoundKind,
  ctx: BaseAudioContext,
  out: AudioNode,
  volume: number
) {
  switch (kind) {
    case "crouch": {
      // (un ressort de gelée qui se tasse)
      const gain = envelope(ctx, out, 0.3 * volume, 0.05, 0.4);
      tone(ctx, gain, "sine", 260, 120, 0.35);
      break;
    }
    case "land": {
      // (un gros « flatch »)
      const thump = envelope(ctx, out, 0.8 * volume, 0.01, 0.5);
      tone(ctx, thump, "sine", 130, 38, 0.4);
      const flat = envelope(ctx, out, 0.4 * volume, 0.01, 0.35);
      sweptNoise(ctx, flat, "lowpass", 2400, 260, 0.32, 1);
      break;
    }
    case "gulp": {
      // (il aspire : un souffle qui monte)
      const gain = envelope(ctx, out, 0.4 * volume, 0.6, 2.4);
      sweptNoise(ctx, gain, "bandpass", 300, 1500, 2.4, 2.5);
      break;
    }
    case "swell": {
      // (une baudruche qui se tend)
      const gain = envelope(ctx, out, 0.22 * volume, 0.8, 3);
      tone(ctx, gain, "triangle", 90, 330, 3);
      break;
    }
    case "burst": {
      const pop = envelope(ctx, out, 0.8 * volume, 0.005, 0.3);
      tone(ctx, pop, "square", 420, 60, 0.18);
      const wet = envelope(ctx, out, 0.5 * volume, 0.01, 0.6);
      sweptNoise(ctx, wet, "bandpass", 2600, 400, 0.6, 0.9);
      break;
    }
    case "splash": {
      const gain = envelope(ctx, out, 0.35 * volume, 0.01, 0.3);
      sweptNoise(ctx, gain, "bandpass", 1700, 380, 0.28, 1.4);
      break;
    }
    case "melt": {
      const gain = envelope(ctx, out, 0.4 * volume, 0.05, 0.7);
      tone(ctx, gain, "sine", 300, 60, 0.6);
      sweptNoise(ctx, gain, "lowpass", 1200, 180, 0.65, 1.5);
      break;
    }
    case "bubbles": {
      // (des bulles qui crèvent, de plus en plus vite)
      let at = 0;
      for (let k = 0; k < 9; k++) {
        const gain = envelope(ctx, out, 0.2 * volume, at + 0.02, at + 0.12);
        const base = 170 + ((k * 73) % 140);
        tone(ctx, gain, "sine", base, base * 2.4, 0.09, at);
        at += 0.24 - k * 0.018;
      }
      break;
    }
    case "rise": {
      const gain = envelope(ctx, out, 0.7 * volume, 0.02, 0.6);
      tone(ctx, gain, "sine", 60, 210, 0.35);
      sweptNoise(ctx, gain, "bandpass", 500, 2600, 0.5, 1);
      break;
    }
    case "absorb": {
      const gain = envelope(ctx, out, 0.35 * volume, 0.01, 0.25);
      tone(ctx, gain, "sine", 190, 90, 0.2);
      break;
    }
    case "hurt": {
      // (percé : l'air qui s'échappe en couinant)
      const gain = envelope(ctx, out, 0.3 * volume, 0.02, 1.3);
      tone(ctx, gain, "sawtooth", 720, 190, 1.25);
      sweptNoise(ctx, gain, "highpass", 3200, 1100, 1.25, 0.7);
      break;
    }
    case "squish": {
      // (un petit écrasé : un « plop » joyeux)
      const pop = envelope(ctx, out, 0.5 * volume, 0.005, 0.2);
      tone(ctx, pop, "sine", 320, 1100, 0.12);
      const wet = envelope(ctx, out, 0.3 * volume, 0.01, 0.25);
      sweptNoise(ctx, wet, "bandpass", 2200, 700, 0.22, 1.2);
      break;
    }
    case "flood": {
      // (l'eau qui monte, longue, grave)
      const gain = envelope(ctx, out, 0.5 * volume, 1.4, 4);
      sweptNoise(ctx, gain, "lowpass", 260, 1300, 4, 1.2);
      tone(ctx, gain, "sine", 48, 78, 4);
      break;
    }
    case "surge": {
      const slap = envelope(ctx, out, 0.7 * volume, 0.01, 0.35);
      tone(ctx, slap, "sine", 150, 42, 0.3);
      const wash = envelope(ctx, out, 0.45 * volume, 0.12, 1.1);
      sweptNoise(ctx, wash, "bandpass", 1900, 420, 1.1, 0.8);
      break;
    }
    case "whirl": {
      // (l'eau qui tourne : un souffle qui monte et descend)
      const gain = envelope(ctx, out, 0.4 * volume, 0.7, 2.4);
      sweptNoise(ctx, gain, "bandpass", 320, 1100, 1.2, 3);
      tone(ctx, gain, "sine", 70, 130, 2.2);
      break;
    }
    case "roar": {
      const gain = envelope(ctx, out, 0.6 * volume, 0.12, 1.2);
      tone(ctx, gain, "sawtooth", 95, 52, 1.1);
      sweptNoise(ctx, gain, "lowpass", 700, 160, 1.1, 3);
      break;
    }
  }
}
