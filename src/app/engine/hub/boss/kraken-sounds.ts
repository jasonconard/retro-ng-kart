import { envelope, sweptNoise, tone } from "../../world/item-sounds";
import { type GameShot, gameSound } from "../sounds/game-sounds";
import type { KrakenEvents } from "./kraken";

/**
 * Les bruits du Kraken : les grands sont de vraies prises (Freesound, CC0 :
 * tools/sfx/kraken-sounds.py), chargées seulement pour son combat ; les petits signes
 * (l'œil qui s'ouvre, des bulles, une parade) restent synthétisés, comme ceux de Bourbeux.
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

/** Ses vraies prises : laquelle, sa part de volume, sa vitesse */
const TAKES = {
  roar: { id: "kraken-cri" },
  death: { id: "kraken-cri", rate: 0.76 },
  hurt: { id: "kraken-mal" },
  slam: { id: "kraken-claque" },
  crash: { id: "kraken-claque", rate: 0.8 },
  squirt: { id: "kraken-encre" },
  surge: { id: "kraken-vague" },
  whirl: { id: "kraken-tourbillon" },
  splash: { id: "kraken-gerbe" },
  // (la prise des remous, plus lourde : déjà chargée avec l'île)
  plunge: { id: "fond-plonge", rate: 0.82 },
} satisfies Partial<Record<KrakenSoundKind, GameShot>>;

/** Sa vraie prise ; null : un petit signe synthétisé (playKrakenSound) */
export function krakenTake(kind: KrakenSoundKind): GameShot | null {
  return (TAKES as Partial<Record<KrakenSoundKind, GameShot>>)[kind] ?? null;
}

/** Ses fichiers, à charger pendant que son combat se prépare */
export function krakenSoundFiles(): string[] {
  return [
    ...new Set(
      Object.values(TAKES).flatMap(({ id }) => gameSound(id)?.url ?? [])
    ),
  ];
}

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

/** Un de ses petits signes, synthétisé (rien pour ce qui a sa vraie prise) */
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
    case "throw": {
      sweptNoise(ctx, gain(0.3, 0.12, 0.7), "bandpass", 380, 1300, 0.6, 1.8);
      break;
    }
    case "parry": {
      tone(ctx, gain(0.3, 0.005, 0.16), "sine", 210, 120, 0.13);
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
    default: {
      break;
    }
  }
}
