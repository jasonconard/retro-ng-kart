import { gameSound, readySounds } from "../sounds/game-sounds";
import type { KrakenEvents } from "./kraken";
import {
  KrakenSoundKind,
  krakenSoundFiles,
  krakenSoundsOf,
  krakenTake,
  playKrakenSound,
} from "./kraken-sounds";

/** Un contexte audio qui compte les oscillateurs et les bruits lancés */
function audio() {
  let started = 0;
  const param = () =>
    new Proxy({ value: 0 }, { get: () => () => undefined, set: () => true });
  const node = () => ({
    connect: (to: unknown) => to,
    disconnect: () => undefined,
    start: () => started++,
    stop: () => undefined,
    gain: param(),
    frequency: param(),
    detune: param(),
    playbackRate: param(),
    Q: param(),
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer: (_: number, n: number) => ({
      getChannelData: () => new Float32Array(n),
    }),
  };
  return { ctx: ctx as unknown as BaseAudioContext, count: () => started };
}

describe("les bruits du Kraken", () => {
  const BIG: KrakenSoundKind[] = [
    "roar",
    "death",
    "hurt",
    "slam",
    "crash",
    "squirt",
    "surge",
    "whirl",
    "splash",
    "plunge",
  ];
  const SMALL: KrakenSoundKind[] = [
    "bubbles",
    "eye",
    "charge",
    "throw",
    "parry",
    "spike",
    "dash",
    "breath",
  ];

  it("les grands ont leur vraie prise, discrète ; les petits signes sont synthétisés", () => {
    for (const kind of BIG) {
      const take = krakenTake(kind);
      expect(take, kind).not.toBeNull();
      const { volume } = gameSound(take!.id)!;
      expect(volume * (take!.volume ?? 1)).toBeLessThanOrEqual(0.5);
      const { ctx, count } = audio();
      playKrakenSound(kind, ctx, {} as AudioNode, 1);
      expect(count(), kind).toBe(0);
    }
    for (const kind of SMALL) {
      expect(krakenTake(kind), kind).toBeNull();
      const { ctx, count } = audio();
      playKrakenSound(kind, ctx, {} as AudioNode, 1);
      expect(count(), kind).toBeGreaterThan(0);
    }
  });

  it("ses fichiers ne se chargent que pour son combat", () => {
    const files = krakenSoundFiles();
    expect(files.length).toBe(8);
    const early = readySounds();
    expect(files.filter((url) => early.includes(url))).toEqual([
      gameSound("fond-plonge")!.url,
    ]);
  });

  it("un tentacule qui s'abat, puis sa mort : ce qu'on entend", () => {
    expect(
      krakenSoundsOf({ slammed: { x: 0, y: 0 } } as unknown as KrakenEvents)
    ).toEqual(["slam"]);
    expect(
      krakenSoundsOf({ died: true, hurt: true } as unknown as KrakenEvents)
    ).toEqual(["death"]);
  });
});
