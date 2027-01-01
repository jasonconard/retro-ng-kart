import {
  NEON_LOOP,
  NEON_TRACK_MUSIC,
  trackOfFile,
} from "../../music/library/music-catalog";
import { NEON_PHASES } from "./dj-neon";
import { NeonBeat } from "./neon-beat";
import type { NeonScene } from "./neon-music";
import { NeonTrack, TRACK_BPM, trackAt } from "./neon-track";

/** Un son sans navigateur : les sources lancées, leur vitesse, leur arrêt */
function setup(file: object | null = {}) {
  const sources: { at: number; rate: number; stopped: boolean }[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const filters: ReturnType<typeof param>[] = [];
  const oscillators = vi.fn();
  const node = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    gain: param(),
    frequency: param(),
    Q: param(),
    detune: param(),
    start: vi.fn(),
    stop: vi.fn(),
  });
  const ctx = {
    state: "running",
    currentTime: 50,
    sampleRate: 800,
    createGain: node,
    createBiquadFilter: () => {
      const filter = node();
      filters.push(filter.frequency);
      return filter;
    },
    createOscillator: () => {
      oscillators();
      return node();
    },
    createBuffer: () => ({ getChannelData: () => new Float32Array(200) }),
    createBufferSource: () => {
      const rate = param();
      const one = { at: 0, rate: 0, stopped: false };
      return {
        ...node(),
        playbackRate: rate,
        start: (_: number, at: number) => {
          one.at = at;
          one.rate = rate.value;
          sources.push(one);
        },
        stop: () => (one.stopped = true),
      };
    },
  };
  const track = new NeonTrack(
    ctx as never,
    {} as never,
    Promise.resolve(file as AudioBuffer | null),
    0.8,
    NEON_LOOP
  );
  const scene = (bpm: number, from = 0) => ({
    beat: new NeonBeat(from, bpm),
    state: "show" as NeonScene["state"],
    phaseShown: 0,
    speakers: [] as { mute: boolean }[],
  });
  /** `seconds` d'images, l'audio et le combat ensemble */
  let now = 0;
  const run = (foe: object, seconds: number, audio = true) => {
    for (let k = 0; k < seconds * 60; k++) {
      now += 1000 / 60;
      ctx.currentTime += audio ? 1 / 60 : 0;
      track.tick(foe as NeonScene, now);
    }
  };
  return { track, sources, filters, oscillators, scene, run, at: () => now };
}

describe("la musique enregistrée de DJ Néon", () => {
  it("chaque phase a sa place, sur une mesure du fichier ; la boucle fait des mesures", () => {
    const bar = 240 / TRACK_BPM;
    const starts = NEON_PHASES.map(({ bpm }) => trackAt(bpm, 0));
    expect(new Set(starts).size).toBe(4);
    for (const start of starts) {
      expect(start).toBeLessThan(NEON_LOOP.end);
      expect((start - starts[0]) / bar).toBeCloseTo(
        Math.round((start - starts[0]) / bar),
        6
      );
    }
    expect((NEON_LOOP.end - NEON_LOOP.start) / bar).toBeCloseTo(40, 2);
    expect(trackOfFile(NEON_TRACK_MUSIC)?.id).toBe("dj-neon");
  });

  it("une seule source par phase, à sa vitesse, calée sur le combat", async () => {
    const { sources, scene, run, at } = setup();
    await Promise.resolve();
    const foe = scene(100);
    run(foe, 90);
    expect(sources).toHaveLength(1);
    expect(sources[0].rate).toBeCloseTo(100 / TRACK_BPM, 6);
    expect(sources[0].at).toBeCloseTo(trackAt(100, 1 / 36), 2);
    foe.beat.change(at(), 132);
    run(foe, 60);
    expect(sources).toHaveLength(2);
    expect(sources[0].stopped).toBe(true);
    expect(sources[1].rate).toBeCloseTo(132 / TRACK_BPM, 6);
    expect(sources[1].at).toBeCloseTo(trackAt(132, 0), 1);
  });

  it("la pause la tait, elle repart où en est le combat ; décalée, elle se recale", async () => {
    const { track, sources, scene, run } = setup();
    await Promise.resolve();
    const foe = scene(112);
    run(foe, 5);
    track.hold();
    expect(sources[0].stopped).toBe(true);
    run(foe, 5);
    expect(sources).toHaveLength(2);
    expect(sources[1].at).toBeCloseTo(trackAt(112, (5 * 112) / 60), 1);
    // (le son bloqué un moment, pas le combat)
    run(foe, 0.5, false);
    run(foe, 2);
    expect(sources.length).toBeGreaterThan(2);
    const last = sources.length;
    run(foe, 5);
    expect(sources).toHaveLength(last);
  });

  it("s'étouffe à chaque enceinte débranchée, brouillé encore plus", async () => {
    const { filters, scene, run } = setup();
    await Promise.resolve();
    const foe = scene(100);
    const open = () => filters[0].setTargetAtTime.mock.lastCall![0] as number;
    run(foe, 0.1);
    const whole = open();
    foe.speakers = [{ mute: true }, { mute: false }];
    run(foe, 0.1);
    const one = open();
    foe.speakers = [{ mute: true }, { mute: true }];
    run(foe, 0.1);
    const two = open();
    foe.state = "blur";
    run(foe, 0.1);
    expect(one).toBeLessThan(whole);
    expect(two).toBeLessThan(one);
    expect(open()).toBeLessThan(two);
  });

  it("le fichier ne vient pas : la musique d'avant ; fini : plus rien", async () => {
    const { track, sources, oscillators, scene, run } = setup(null);
    await Promise.resolve();
    const foe = scene(100);
    run(foe, 2);
    expect(sources.every((one) => one.at === 0 || !one.at)).toBe(true);
    expect(oscillators).toHaveBeenCalled();
    track.stop();
    oscillators.mockClear();
    run(foe, 2);
    expect(oscillators).not.toHaveBeenCalled();
  });
});
