import { envelope, sweptNoise, tone } from "../../world/item-sounds";
import type { KrakenEvents } from "./kraken";

/**
 * Les bruits du Kraken, synthétisés comme ceux de Bourbeux (bourbeux-sounds.ts) :
 * graves, mouillés, courts. Aucun fichier : rien à charger ni à créditer.
 */
export type KrakenSoundKind =
  | "bubbles"
  | "slam"
  | "eye"
  | "charge"
  | "squirt"
  | "throw"
  | "splash"
  | "surge"
  | "whirl"
  | "hurt"
  | "parry"
  | "roar"
  | "plunge"
  | "spike"
  | "dash"
  | "crash"
  | "breath"
  | "death";

/** Ce qu'on entend de ce pas (au plus quelques-uns à la fois) */
export function krakenSoundsOf(events: KrakenEvents): KrakenSoundKind[] {
  const heard: KrakenSoundKind[] = [];
  const add = (on: unknown, kind: KrakenSoundKind) => {
    if (on) {
      heard.push(kind);
    }
  };
  add(events.died, "death");
  add(events.hurt && !events.died, "hurt");
  add(events.parried, "parry");
  add(events.phaseUp, "roar");
  add(events.plunging, "plunge");
  add(events.bubbling, "bubbles");
  add(events.slammed, "slam");
  add(events.eyed && !events.crashed, "eye");
  add(events.inking || events.aimed, "charge");
  add(events.squirted, "squirt");
  add(events.thrown, "throw");
  add(events.splashed, "splash");
  add(events.surged, "surge");
  add(events.whirled, "whirl");
  add(events.spiked, "spike");
  add(events.dashed, "dash");
  add(events.crashed, "crash");
  add(events.breathed, "breath");
  return heard;
}

export function playKrakenSound(
  kind: KrakenSoundKind,
  ctx: BaseAudioContext,
  out: AudioNode,
  volume: number
) {
  const gain = (level: number, attack: number, end: number) =>
    envelope(ctx, out, level * volume, attack, end);
  switch (kind) {
    case "bubbles": {
      // (des bulles qui crèvent, de plus en plus serrées)
      let at = 0;
      for (let k = 0; k < 8; k++) {
        const pop = gain(0.18, at + 0.02, at + 0.12);
        const base = 130 + ((k * 61) % 120);
        tone(ctx, pop, "sine", base, base * 2.2, 0.09, at);
        at += 0.2 - k * 0.014;
      }
      break;
    }
    case "slam": {
      // (une claque sur l'eau : le choc, puis la gerbe)
      tone(ctx, gain(0.75, 0.008, 0.4), "sine", 120, 34, 0.34);
      sweptNoise(ctx, gain(0.42, 0.02, 0.7), "bandpass", 2300, 420, 0.65, 0.8);
      break;
    }
    case "eye": {
      const open = gain(0.24, 0.06, 0.6);
      tone(ctx, open, "triangle", 180, 420, 0.4);
      sweptNoise(ctx, gain(0.12, 0.03, 0.3), "bandpass", 900, 1900, 0.28, 2);
      break;
    }
    case "charge": {
      tone(ctx, gain(0.3, 0.5, 1.1), "sawtooth", 58, 104, 1.05);
      break;
    }
    case "squirt": {
      sweptNoise(ctx, gain(0.45, 0.02, 0.5), "bandpass", 700, 2600, 0.45, 1.6);
      tone(ctx, gain(0.25, 0.01, 0.25), "sine", 260, 90, 0.22);
      break;
    }
    case "throw": {
      sweptNoise(ctx, gain(0.3, 0.12, 0.7), "bandpass", 380, 1300, 0.6, 1.8);
      break;
    }
    case "splash": {
      tone(ctx, gain(0.35, 0.008, 0.22), "sine", 170, 55, 0.2);
      sweptNoise(ctx, gain(0.32, 0.01, 0.4), "bandpass", 1900, 460, 0.36, 1.1);
      break;
    }
    case "surge": {
      tone(ctx, gain(0.5, 0.05, 0.7), "sine", 88, 36, 0.6);
      sweptNoise(ctx, gain(0.42, 0.25, 1.5), "bandpass", 420, 1500, 1.4, 0.8);
      break;
    }
    case "whirl": {
      const spin = gain(0.42, 1, 3.4);
      sweptNoise(ctx, spin, "bandpass", 240, 1000, 3.2, 2.4);
      tone(ctx, spin, "sine", 46, 92, 3.2);
      break;
    }
    case "hurt": {
      tone(ctx, gain(0.45, 0.02, 0.8), "sawtooth", 310, 92, 0.75);
      sweptNoise(ctx, gain(0.2, 0.02, 0.4), "bandpass", 1500, 500, 0.35, 1.2);
      break;
    }
    case "parry": {
      tone(ctx, gain(0.3, 0.005, 0.16), "sine", 210, 120, 0.13);
      break;
    }
    case "roar": {
      const roar = gain(0.6, 0.15, 1.6);
      tone(ctx, roar, "sawtooth", 82, 40, 1.5);
      sweptNoise(ctx, roar, "lowpass", 620, 150, 1.5, 2.5);
      break;
    }
    case "plunge": {
      sweptNoise(ctx, gain(0.55, 1.2, 3), "lowpass", 1500, 170, 2.9, 1.4);
      tone(ctx, gain(0.4, 0.8, 2.8), "sine", 120, 38, 2.7);
      break;
    }
    case "spike": {
      tone(ctx, gain(0.45, 0.01, 0.35), "sine", 62, 190, 0.26);
      sweptNoise(ctx, gain(0.26, 0.01, 0.4), "lowpass", 900, 240, 0.36, 1);
      break;
    }
    case "dash": {
      sweptNoise(ctx, gain(0.5, 0.08, 1), "bandpass", 260, 950, 0.95, 1.6);
      break;
    }
    case "crash": {
      tone(ctx, gain(0.7, 0.006, 0.5), "sine", 105, 30, 0.45);
      sweptNoise(ctx, gain(0.4, 0.01, 0.6), "lowpass", 1300, 170, 0.55, 1);
      break;
    }
    case "breath": {
      for (let k = 0; k < 4; k++) {
        const at = k * 0.06;
        tone(
          ctx,
          gain(0.16, at + 0.01, at + 0.1),
          "sine",
          380 + k * 130,
          620 + k * 160,
          0.08,
          at
        );
      }
      break;
    }
    case "death": {
      const last = gain(0.65, 0.05, 2.4);
      tone(ctx, last, "sawtooth", 210, 28, 2.3);
      sweptNoise(ctx, gain(0.4, 0.4, 2.4), "bandpass", 1500, 260, 2.3, 1);
      break;
    }
  }
}
