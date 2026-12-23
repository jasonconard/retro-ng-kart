import { envelope, sweptNoise, tone } from "../../world/item-sounds";

/** Les bruits des îlots, synthétisés (AudioService.synth) */
export type IsletSoundKind = "bounce" | "eye" | "chest" | "light";

export function playIsletSound(
  ctx: BaseAudioContext,
  out: AudioNode,
  kind: IsletSoundKind,
  volume = 1
) {
  switch (kind) {
    case "bounce": {
      // (un ressort rond : « boïng »)
      const gain = envelope(ctx, out, 0.4 * volume, 0.006, 0.5);
      tone(ctx, gain, "sine", 130, 520, 0.16);
      tone(ctx, gain, "triangle", 420, 250, 0.3, 0.15);
      break;
    }
    case "eye": {
      // (le chant de la tortue : grave, long, il monte puis retombe)
      const gain = envelope(ctx, out, 0.42 * volume, 0.5, 3.4);
      tone(ctx, gain, "sine", 82, 138, 1.4);
      tone(ctx, gain, "sine", 138, 70, 1.8, 1.4);
      const over = envelope(ctx, out, 0.1 * volume, 0.7, 3);
      tone(ctx, over, "sine", 248, 414, 1.4);
      tone(ctx, over, "sine", 414, 210, 1.5, 1.4);
      break;
    }
    case "chest": {
      const creak = envelope(ctx, out, 0.12 * volume, 0.05, 0.5);
      tone(ctx, creak, "sawtooth", 170, 330, 0.45);
      for (const [k, note] of [784, 988, 1175, 1568].entries()) {
        const gain = envelope(ctx, out, 0.16 * volume, 0.01, 1.3 + k * 0.1);
        tone(ctx, gain, "sine", note, note * 1.001, 0.5, 0.35 + k * 0.1);
      }
      break;
    }
    case "light": {
      // (le gaz qui prend, puis une cloche de brume, douce)
      const whoosh = envelope(ctx, out, 0.3 * volume, 0.25, 1);
      sweptNoise(ctx, whoosh, "bandpass", 260, 1700, 0.9, 1.1);
      const bell = envelope(ctx, out, 0.24 * volume, 0.02, 3.2);
      tone(ctx, bell, "sine", 392, 391, 2.8, 0.1);
      tone(ctx, bell, "sine", 587, 586, 1.8, 0.1);
      break;
    }
  }
}
