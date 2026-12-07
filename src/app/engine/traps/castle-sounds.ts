/** Dédale Ninja's trap sounds, synthesized: a blade's whoosh, a hatch's clank, a
 * shuriken's throw, a jet of fire */
export type CastleSound = "whoosh" | "clank" | "throw" | "fire";

const CASTLE_SOUNDS = new Set<string>(["whoosh", "clank", "throw", "fire"]);

export function isCastleSound(kind: string): kind is CastleSound {
  return CASTLE_SOUNDS.has(kind);
}

/** A burst of noise through a filter, its gain falling */
function noise(
  ctx: BaseAudioContext,
  out: AudioNode,
  seconds: number,
  type: BiquadFilterType,
  frequency: number,
  volume: number,
  sweepTo?: number
) {
  const now = ctx.currentTime;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const p = i / length;
    // (swells, then fades)
    data[i] =
      (Math.random() * 2 - 1) * Math.sin(Math.PI * Math.min(1, p * 1.6));
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, now);
  if (sweepTo) {
    filter.frequency.exponentialRampToValueAtTime(sweepTo, now + seconds);
  }
  filter.Q.value = 1.2;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(out);
  source.start(now);
}

export function playCastleSound(
  ctx: BaseAudioContext,
  out: AudioNode,
  kind: CastleSound,
  volume: number
) {
  const now = ctx.currentTime;
  switch (kind) {
    case "whoosh": {
      noise(ctx, out, 0.32, "bandpass", 500, 0.5 * volume, 1800);
      break;
    }
    case "clank": {
      // Two knocks of wood and iron
      for (const [delay, pitch] of [
        [0, 180],
        [0.09, 140],
      ]) {
        const knock = ctx.createOscillator();
        knock.type = "triangle";
        knock.frequency.setValueAtTime(pitch, now + delay);
        knock.frequency.exponentialRampToValueAtTime(60, now + delay + 0.12);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.4 * volume, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.14);
        knock.connect(gain).connect(out);
        knock.start(now + delay);
        knock.stop(now + delay + 0.15);
      }
      break;
    }
    case "throw": {
      // A thin whistle falling
      const whistle = ctx.createOscillator();
      whistle.type = "sine";
      whistle.frequency.setValueAtTime(2400, now);
      whistle.frequency.exponentialRampToValueAtTime(900, now + 0.18);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      whistle.connect(gain).connect(out);
      whistle.start(now);
      whistle.stop(now + 0.2);
      break;
    }
    case "fire": {
      noise(ctx, out, 0.6, "lowpass", 700, 0.6 * volume, 300);
      break;
    }
  }
}
