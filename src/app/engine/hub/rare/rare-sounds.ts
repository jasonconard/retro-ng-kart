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
    case "pigeon-dore": {
      // (un roucoulement offusqué, puis les ailes qui claquent)
      const gain = envelope(ctx, out, 0.22 * volume, 0.03, 0.6);
      tone(ctx, gain, "triangle", 330, 420, 0.16);
      tone(ctx, gain, "triangle", 420, 300, 0.24, 0.18);
      for (let k = 0; k < 6; k++) {
        const wing = envelope(ctx, out, 0.09 * volume, 0.005, 0.5 + k * 0.09);
        tone(ctx, wing, "square", 160, 90, 0.03, 0.45 + k * 0.09);
      }
      break;
    }
    case "dragon-bambou": {
      // (deux tiges creuses qui s'entrechoquent, une troisième)
      for (const [k, note] of [523, 659, 392].entries()) {
        const gain = envelope(ctx, out, 0.26 * volume, 0.004, 0.25 + k * 0.13);
        tone(ctx, gain, "triangle", note, note * 0.92, 0.09, k * 0.13);
      }
      break;
    }
    case "cerf-spores": {
      // (des clochettes qui montent et s'éparpillent)
      for (const [k, note] of [784, 988, 1175, 1568, 1976].entries()) {
        const gain = envelope(ctx, out, 0.1 * volume, 0.01, 0.7 + k * 0.12);
        tone(ctx, gain, "sine", note, note, 0.6, k * 0.11);
      }
      break;
    }
    case "ours-moussu": {
      // (un long soupir grave)
      const gain = envelope(ctx, out, 0.3 * volume, 0.2, 1.3);
      tone(ctx, gain, "triangle", 150, 82, 1.1);
      sweptNoise(
        ctx,
        envelope(ctx, out, 0.08 * volume, 0.3, 1.3),
        "lowpass",
        700,
        220,
        0.7,
        1.3
      );
      break;
    }
    case "mammouth-fantome": {
      // (un barrissement très loin, dans le vent)
      const gain = envelope(ctx, out, 0.13 * volume, 0.25, 1.6);
      tone(ctx, gain, "sawtooth", 180, 270, 0.5);
      tone(ctx, gain, "sawtooth", 270, 150, 1, 0.5);
      sweptNoise(
        ctx,
        envelope(ctx, out, 0.16 * volume, 0.6, 2.6),
        "bandpass",
        900,
        380,
        1.2,
        2.8
      );
      break;
    }
    case "phenix-cendre": {
      // (il s'embrase ; surpris, le feu retombe)
      const up = kind === "call";
      sweptNoise(
        ctx,
        envelope(ctx, out, 0.24 * volume, up ? 0.35 : 0.03, 1.2),
        "bandpass",
        up ? 260 : 1500,
        up ? 1900 : 240,
        0.8,
        1.4
      );
      if (up) {
        const gain = envelope(ctx, out, 0.12 * volume, 0.05, 1.3);
        tone(ctx, gain, "triangle", 880, 1480, 0.35, 0.4);
        tone(ctx, gain, "triangle", 1480, 1175, 0.4, 0.78);
      }
      break;
    }
    case "dragon-cascade": {
      // (la gerbe)
      sweptNoise(
        ctx,
        envelope(ctx, out, 0.3 * volume, 0.05, 1.7),
        "lowpass",
        3400,
        320,
        0.6,
        1.9
      );
      break;
    }
    case "singe-musicien": {
      // (un air de flûte, cinq notes ; dérangé : ses trois dernières, un salut)
      const tune =
        kind === "call"
          ? [
              [587, 0, 0.5],
              [698, 0.5, 0.25],
              [784, 0.75, 0.75],
              [880, 1.5, 0.5],
              [784, 2, 0.25],
              [698, 2.25, 0.25],
              [587, 2.5, 1.1],
            ]
          : [
              [784, 0, 0.25],
              [698, 0.25, 0.25],
              [587, 0.5, 0.8],
            ];
      for (const [note, at, long] of tune) {
        const gain = envelope(ctx, out, 0.15 * volume, 0.04, at + long + 0.1);
        tone(ctx, gain, "sine", note * 0.985, note, long, at);
        const breath = envelope(ctx, out, 0.03 * volume, 0.04, at + long);
        tone(ctx, breath, "triangle", note * 2, note * 2, long, at);
      }
      break;
    }
    case "axolotl-lanterne": {
      // (une bulle qui gonfle, trois petites qui éclatent)
      const gain = envelope(ctx, out, 0.24 * volume, 0.08, 1.2);
      tone(ctx, gain, "sine", 180, 520, 0.9);
      for (const k of [0, 1, 2]) {
        const pop = envelope(ctx, out, 0.16 * volume, 0.005, 1.5 + k * 0.16);
        tone(
          ctx,
          pop,
          "sine",
          520 + k * 160,
          1100 + k * 200,
          0.07,
          1.3 + k * 0.16
        );
      }
      break;
    }
    case "baleine-etoiles": {
      // (un chant long, qui descend et remonte)
      const gain = envelope(ctx, out, 0.24 * volume, 0.3, 2.8);
      tone(ctx, gain, "sine", 290, 170, 1.2);
      tone(ctx, gain, "sine", 170, 390, 1.4, 1.2);
      break;
    }
    case "bernard-kart": {
      // (de la tôle qui claque, deux fois)
      for (const k of [0, 1]) {
        const gain = envelope(ctx, out, 0.13 * volume, 0.003, 0.2 + k * 0.16);
        tone(ctx, gain, "square", 210 - k * 50, 120, 0.09, k * 0.16);
        tone(ctx, gain, "triangle", 1240, 900, 0.06, k * 0.16);
      }
      break;
    }
    case "tortue-ile": {
      // (elle s'éveille : un « hmm ? » énorme ; elle plonge : un remous)
      if (kind === "call") {
        const gain = envelope(ctx, out, 0.34 * volume, 0.12, 1);
        tone(ctx, gain, "triangle", 92, 84, 0.45);
        tone(ctx, gain, "triangle", 84, 128, 0.45, 0.45);
      } else {
        sweptNoise(
          ctx,
          envelope(ctx, out, 0.24 * volume, 0.3, 2),
          "lowpass",
          1400,
          240,
          0.6,
          2.2
        );
      }
      break;
    }
    case "perroquet-fantome": {
      if (kind === "call") {
        // (« vroum », mais au bec : le moteur, une octave et demie trop haut)
        const gain = envelope(ctx, out, 0.12 * volume, 0.04, 1);
        tone(ctx, gain, "sawtooth", 260, 520, 0.35);
        tone(ctx, gain, "sawtooth", 390, 700, 0.3, 0.35);
        tone(ctx, gain, "sawtooth", 700, 340, 0.3, 0.65);
      } else {
        // (il rit)
        for (let k = 0; k < 6; k++) {
          const gain = envelope(ctx, out, 0.13 * volume, 0.01, 0.12 + k * 0.15);
          tone(ctx, gain, "square", 880 - k * 55, 620 - k * 45, 0.09, k * 0.15);
        }
      }
      break;
    }
  }
}
