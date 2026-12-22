import { CastleSound, isCastleSound, playCastleSound } from "./castle-sounds";

/** The traps' sounds, synthesized (no file): a zap, a slam, a charging blip */
export type TrapSound = "zap" | "slam" | "charge" | "boing" | CastleSound;

/** Plays a trap's sound on `out` (volume 0..1) */
export function playTrapSound(
  ctx: BaseAudioContext,
  out: AudioNode,
  kind: TrapSound,
  volume: number
) {
  if (isCastleSound(kind)) {
    playCastleSound(ctx, out, kind, volume);
    return;
  }
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.connect(out);
  switch (kind) {
    case "zap": {
      // A buzzing saw falling in pitch, with a crackle
      const saw = ctx.createOscillator();
      saw.type = "sawtooth";
      saw.frequency.setValueAtTime(1400, now);
      saw.frequency.exponentialRampToValueAtTime(90, now + 0.35);
      const buzz = ctx.createOscillator();
      buzz.type = "square";
      buzz.frequency.setValueAtTime(55, now);
      const mod = ctx.createGain();
      mod.gain.value = 600;
      buzz.connect(mod).connect(saw.frequency);
      gain.gain.setValueAtTime(0.35 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      saw.connect(gain);
      saw.start(now);
      buzz.start(now);
      saw.stop(now + 0.4);
      buzz.stop(now + 0.4);
      break;
    }
    case "slam": {
      // A low thump and a burst of noise
      const thump = ctx.createOscillator();
      thump.type = "sine";
      thump.frequency.setValueAtTime(120, now);
      thump.frequency.exponentialRampToValueAtTime(35, now + 0.3);
      gain.gain.setValueAtTime(0.6 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      thump.connect(gain);
      thump.start(now);
      thump.stop(now + 0.45);
      const length = Math.floor(ctx.sampleRate * 0.25);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.5 * volume;
      noise.connect(filter).connect(noiseGain).connect(out);
      noise.start(now);
      break;
    }
    case "charge": {
      // A short rising blip
      const blip = ctx.createOscillator();
      blip.type = "square";
      blip.frequency.setValueAtTime(500, now);
      blip.frequency.exponentialRampToValueAtTime(1500, now + 0.08);
      gain.gain.setValueAtTime(0.08 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      blip.connect(gain);
      blip.start(now);
      blip.stop(now + 0.1);
      break;
    }
    case "boing": {
      // A bounce mushroom (la Forêt des Champignons) : a soft rising wobble
      const tone = ctx.createOscillator();
      tone.type = "sine";
      tone.frequency.setValueAtTime(160, now);
      tone.frequency.exponentialRampToValueAtTime(520, now + 0.22);
      const wobble = ctx.createOscillator();
      wobble.frequency.value = 18;
      const depth = ctx.createGain();
      depth.gain.value = 40;
      wobble.connect(depth).connect(tone.frequency);
      gain.gain.setValueAtTime(0.3 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      tone.connect(gain);
      tone.start(now);
      wobble.start(now);
      tone.stop(now + 0.32);
      wobble.stop(now + 0.32);
      break;
    }
  }
}
