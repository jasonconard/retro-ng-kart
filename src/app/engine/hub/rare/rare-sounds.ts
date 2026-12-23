import { envelope, sweptNoise, tone } from "../../world/item-sounds";

/** Les petites voix des animaux rares, synthétisées (AudioService.synth) */
export type RareSoundKind = "call" | "leave" | "coin";

export function playRareSound(
  ctx: BaseAudioContext,
  out: AudioNode,
  species: string,
  kind: RareSoundKind,
  volume = 1
) {
  if (kind === "coin") {
    for (const [k, note] of [988, 1319].entries()) {
      const gain = envelope(ctx, out, 0.2 * volume, 0.005, 0.35 + k * 0.2);
      tone(ctx, gain, "square", note, note, 0.08 + k * 0.25, k * 0.08);
    }
    return;
  }
  switch (species) {
    case "mouton-nuage": {
      // (un bêlement vexé, qui chevrote et retombe ; un souffle, il s'en va)
      const gain = envelope(ctx, out, 0.12 * volume, 0.03, 0.75);
      for (let k = 0; k < 6; k++) {
        tone(ctx, gain, "sawtooth", 470 - k * 14, 430 - k * 16, 0.1, k * 0.11);
      }
      sweptNoise(
        ctx,
        envelope(ctx, out, 0.12 * volume, 0.9, 1.6),
        "bandpass",
        400,
        1500,
        0.8,
        2.2
      );
      break;
    }
    case "yeti-timide": {
      // (« ouh ! » : grave, surpris)
      const gain = envelope(ctx, out, 0.34 * volume, 0.03, 0.55);
      tone(ctx, gain, "triangle", 190, 330, 0.16);
      tone(ctx, gain, "triangle", 330, 210, 0.3, 0.16);
      break;
    }
    case "macareux-pirate": {
      // (un râle de vieux loup de mer, puis les ailes)
      const gain = envelope(ctx, out, 0.14 * volume, 0.02, 0.5);
      tone(ctx, gain, "sawtooth", 210, 150, 0.2);
      tone(ctx, gain, "sawtooth", 250, 160, 0.22, 0.22);
      break;
    }
    case "bebe-dinosaure": {
      if (kind === "call") {
        // (« maman ? » : deux petits cris qui montent)
        const gain = envelope(ctx, out, 0.18 * volume, 0.02, 0.6);
        tone(ctx, gain, "triangle", 620, 900, 0.14);
        tone(ctx, gain, "triangle", 700, 1250, 0.24, 0.2);
      } else {
        const gain = envelope(ctx, out, 0.14 * volume, 0.05, 0.6);
        tone(ctx, gain, "triangle", 900, 420, 0.5);
      }
      break;
    }
  }
}
