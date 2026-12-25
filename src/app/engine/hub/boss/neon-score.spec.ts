import { DjNeon, NEON_PHASES } from "./dj-neon";
import { sequence } from "./dj-neon-sim";
import { NeonMusic } from "./neon-music";
import { NEON_TUNES, neonNotes, STEPS } from "./neon-score";
import { NEON_ARENA } from "./neon-stage";

const voices = (phase: number, state: Parameters<typeof neonNotes>[2]) => {
  const all = new Set<string>();
  let count = 0;
  for (let step = 0; step < STEPS; step++) {
    for (const note of neonNotes(step, phase, state)) {
      all.add(note.voice);
      count++;
      // (rien d'aigu : pas une note au-dessus de deux octaves du do central)
      expect(note.midi).toBeLessThan(84);
      expect(note.velocity).toBeLessThanOrEqual(1);
    }
  }
  return { all, count };
};

describe("la musique de DJ Néon", () => {
  it("une couche de plus à chaque phase, la caisse sur chaque temps", () => {
    let before = 0;
    for (const phase of NEON_PHASES.keys()) {
      const { all, count } = voices(phase, "show");
      expect(count).toBeGreaterThan(before);
      before = count;
      expect(all.has("arp")).toBe(phase > 0);
      expect(all.has("clap")).toBe(phase > 1);
      expect(all.has("lead")).toBe(phase > 2);
      for (let beat = 0; beat < STEPS; beat += 4) {
        const kick = neonNotes(beat, phase, "show").some(
          (note) => note.voice === "kick"
        );
        expect(kick).toBe(true);
      }
    }
    expect([...voices(3, "blur").all].sort()).toEqual(["kick", "pad"]);
    expect(voices(3, "cut").count).toBeLessThan(voices(3, "show").count * 0.6);
    expect(voices(3, "dead").count).toBe(0);
  });

  it("trois morceaux complets, à quatre mesures, sans note aiguë", () => {
    for (const tune of Object.values(NEON_TUNES)) {
      expect(tune.chords).toHaveLength(4);
      expect(tune.arp).toHaveLength(8);
      for (let step = 0; step < STEPS; step++) {
        for (const note of neonNotes(step, 3, "show", tune)) {
          expect(note.midi).not.toBeNaN();
          expect(note.midi).toBeLessThan(84);
        }
      }
    }
  });

  it("chaque note posée une fois, sur l'horloge du combat, une pause comprise", () => {
    const started: number[] = [];
    const param = () => ({
      value: 0,
      setValueAtTime: () => undefined,
      linearRampToValueAtTime: () => undefined,
      exponentialRampToValueAtTime: () => undefined,
      setTargetAtTime: () => undefined,
    });
    const plain = () => ({
      gain: param(),
      frequency: param(),
      detune: param(),
      Q: param(),
      connect: () => undefined,
      disconnect: () => undefined,
      stop: () => undefined,
      start: (at: number) => void started.push(at),
    });
    const ctx = {
      currentTime: 0,
      sampleRate: 800,
      createGain: plain,
      createBiquadFilter: plain,
      createOscillator: plain,
      createBufferSource: plain,
      createBuffer: () => ({ getChannelData: () => new Float32Array(200) }),
    };
    const foe = new DjNeon(NEON_ARENA, 0, sequence(4));
    const music = new NeonMusic(
      ctx as unknown as BaseAudioContext,
      {} as AudioNode
    );
    const { x, y } = NEON_ARENA;
    let now = 0;
    for (let k = 0; k < 60 * 6; k++) {
      if (k === 200) {
        // (une pause : l'audio avance, pas le jeu)
        now += 4000;
        ctx.currentTime += 4;
        foe.shift(4000);
      }
      now += 1000 / 60;
      ctx.currentTime += 1 / 60;
      foe.tick(now, { x: x + 170, y, vx: 0, vy: 0, airborne: false });
      music.tick(foe, now);
    }
    expect(started.length).toBeGreaterThan(40);
    const quarter = foe.beat.beat / 4000;
    const times = [...new Set(started.map((at) => at.toFixed(3)))].map(Number);
    for (const [n, at] of times.entries()) {
      const gap = at - (times[n - 1] ?? at);
      // (toujours un nombre entier de quarts de temps, sauf à travers la pause)
      if (n > 0 && gap < 3) {
        expect(gap / quarter).toBeCloseTo(Math.round(gap / quarter), 1);
        expect(gap).toBeGreaterThan(quarter * 0.9);
      }
    }
    music.stop();
  });
});
