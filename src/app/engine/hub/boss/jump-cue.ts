import { envelope, tone } from "../../world/item-sounds";

/** « SAUTE ! »: two quick rising notes, clear over the engine (ground-wave.ts' cue) */
export function playJumpCue(ctx: BaseAudioContext, out: AudioNode) {
  for (const [at, pitch] of [
    [0, 880],
    [0.09, 1320],
  ]) {
    const gain = envelope(ctx, out, 0.28, at + 0.01, at + 0.12);
    tone(ctx, gain, "triangle", pitch, pitch * 1.05, 0.1, at);
  }
}
