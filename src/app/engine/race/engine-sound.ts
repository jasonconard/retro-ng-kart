import { Racer, RacerStatus } from "../models/racer";
import { MAX_SPEED_BASE } from "../services/driver.service";

/** The engine's note (its fundamental, Hz): idling, at the top of the last gear, never above the cap */
export const ENGINE_IDLE_HZ = 52;
export const ENGINE_TOP_HZ = 150;
export const ENGINE_CAP_HZ = 175;

/**
 * The gears: the share of the top speed where each one ends (the last one at 1).
 * Each gear's top rpm (0 to 1), a little higher gear after gear, and the rpm a gear
 * starts at once shifted into (the drop heard at each shift)
 */
export const ENGINE_GEARS = [0.26, 0.5, 0.75, 1];
export const ENGINE_GEAR_TOP = [0.78, 0.86, 0.93, 1];
export const ENGINE_SHIFT_RPM = 0.5;
/** Shifting down only this far under the gear's start (no hunting between two gears) */
export const ENGINE_SHIFT_DOWN_MARGIN = 0.04;
/** The shift's short cut: its length (s) and how much of the volume is left meanwhile */
export const ENGINE_SHIFT_TIME = 0.12;
export const ENGINE_SHIFT_DIP = 0.45;

/** The volume (0 to 1, times the effects' one): idling, coasting, full throttle */
export const ENGINE_VOLUME_IDLE = 0.035;
export const ENGINE_VOLUME_COAST = 0.05;
export const ENGINE_VOLUME_LOAD = 0.11;
/** How fast the load follows the pedal (per second) */
export const ENGINE_LOAD_RATE = 6;

/** The low pass taking the edge off the saw wave (Hz): idling, at full rpm, never above */
export const ENGINE_CUTOFF_IDLE = 300;
export const ENGINE_CUTOFF_TOP = 750;
export const ENGINE_CUTOFF_CAP = 1000;
/** The breath (filtered noise) share, idling and under full load */
export const ENGINE_BREATH_IDLE = 0.06;
export const ENGINE_BREATH_LOAD = 0.16;

/** The light effects: note, volume and cutoff factors (the cap still holds) */
export const ENGINE_BOOST = { pitch: 1.05, volume: 1.25, cutoff: 1.35 };
export const ENGINE_DRIFT = { pitch: 1.03, volume: 0.92, cutoff: 1 };
export const ENGINE_AIR = { pitch: 1.06, volume: 0.8, cutoff: 0.9 };
export const ENGINE_WATER = { pitch: 0.97, volume: 0.8, cutoff: 0.6 };

/** Per driver: the note's spread (±) and the timbre's one (the cutoff, ±) */
export const ENGINE_VARIANT_PITCH = 0.1;
export const ENGINE_VARIANT_TIMBRE = 0.15;

/** The slow wobble of a real engine: vibrato rate (Hz) and depth (cents), and a slower drift */
export const ENGINE_VIBRATO_HZ = 5.3;
export const ENGINE_VIBRATO_CENTS = 9;
export const ENGINE_WANDER_HZ = 0.6;
export const ENGINE_WANDER_CENTS = 14;

/** What the synthesized engine plays at a moment */
export interface EngineTone {
  frequency: number;
  volume: number;
  cutoff: number;
  breath: number;
}

/** A driver's own engine: its note and timbre factors (stable per name, ±10 % / ±15 %) */
export function engineVariant(name: string): { pitch: number; timbre: number } {
  let h = 2_166_136_261;
  for (let i = 0; i < name.length; i++) {
    h = Math.imul(h ^ name.charCodeAt(i), 16_777_619);
  }
  const a = ((h >>> 0) % 1000) / 999;
  const b = ((h >>> 10) % 1000) / 999;
  return {
    pitch: 1 + (a * 2 - 1) * ENGINE_VARIANT_PITCH,
    timbre: 1 + (b * 2 - 1) * ENGINE_VARIANT_TIMBRE,
  };
}

/** The rpm (0 to 1) in a gear at a share of the top speed */
export function gearRpm(share: number, gear: number): number {
  const low = gear === 0 ? 0 : ENGINE_GEARS[gear - 1];
  const high = ENGINE_GEARS[gear];
  const t = Math.min(1, Math.max(0, (share - low) / (high - low)));
  const start = gear === 0 ? 0 : ENGINE_SHIFT_RPM;
  return (start + (1 - start) * t) * ENGINE_GEAR_TOP[gear];
}

/** The note at an rpm (times a factor: the driver, an effect), capped */
export function engineFrequency(rpm: number, pitch = 1): number {
  const f = (ENGINE_IDLE_HZ + (ENGINE_TOP_HZ - ENGINE_IDLE_HZ) * rpm) * pitch;
  return Math.min(ENGINE_CAP_HZ, f);
}

/** The volume by the load (0 coasting, 1 full throttle); a soft purr when idling */
export function engineVolume(load: number, rpm: number, idle: boolean): number {
  if (idle) {
    return (
      ENGINE_VOLUME_IDLE + (ENGINE_VOLUME_COAST - ENGINE_VOLUME_IDLE) * load
    );
  }
  const base =
    ENGINE_VOLUME_COAST + (ENGINE_VOLUME_LOAD - ENGINE_VOLUME_COAST) * load;
  return base * (0.8 + 0.2 * rpm);
}

/**
 * The player's engine from frame to frame: the gear (shifted up at each gear's end,
 * down a bit under its start), the load (the pedal, read from the engine level
 * rising or falling) and the shift's short cut. No audio here: `step` gives the tone.
 */
export class EngineState {
  gear = 0;
  load = 0;
  private shift = 0;
  private level: number | null = null;

  reset() {
    this.gear = 0;
    this.load = 0;
    this.shift = 0;
    this.level = null;
  }

  /** One frame (`dt` seconds) of the racer: the tone to play */
  step(racer: Racer, dt: number): EngineTone {
    const level = Math.abs(racer.accelerationLevel ?? 0);
    const share = Math.min(1, level / MAX_SPEED_BASE);
    const rise = this.level === null ? 0 : level - this.level;
    this.level = level;
    // (rising: full throttle; falling: lifted off; held at the top: still pressed)
    let pedal = share > 0.9 ? 0.85 : 0.35;
    if (rise > 0.05) {
      pedal = 1;
    } else if (rise < -0.05) {
      pedal = 0;
    }
    const k = Math.min(1, ENGINE_LOAD_RATE * dt);
    this.load += (pedal - this.load) * k;

    const last = ENGINE_GEARS.length - 1;
    if (this.gear < last && share > ENGINE_GEARS[this.gear]) {
      this.gear++;
      this.shift = ENGINE_SHIFT_TIME;
    } else if (
      this.gear > 0 &&
      share < ENGINE_GEARS[this.gear - 1] - ENGINE_SHIFT_DOWN_MARGIN
    ) {
      this.gear--;
    }
    this.shift = Math.max(0, this.shift - dt);

    const rpm = gearRpm(share, this.gear);
    const idle = share < 0.02;
    const variant = engineVariant(racer.driver?.name ?? racer.name ?? "");
    const effect = { pitch: variant.pitch, volume: 1, cutoff: variant.timbre };
    const apply = (e: { pitch: number; volume: number; cutoff: number }) => {
      effect.pitch *= e.pitch;
      effect.volume *= e.volume;
      effect.cutoff *= e.cutoff;
    };
    if ((racer.bonus ?? 1) > 1) {
      apply(ENGINE_BOOST);
    }
    if (racer.status === RacerStatus.drifting) {
      apply(ENGINE_DRIFT);
    }
    if (racer.airborne || racer.jumpStart >= 0) {
      apply(ENGINE_AIR);
    }
    if ((racer.sunk ?? 0) > 0) {
      apply(ENGINE_WATER);
    }

    const dip = this.shift > 0 ? ENGINE_SHIFT_DIP : 1;
    return {
      frequency: engineFrequency(rpm, effect.pitch),
      volume: engineVolume(this.load, rpm, idle) * effect.volume * dip,
      cutoff: Math.min(
        ENGINE_CUTOFF_CAP,
        (ENGINE_CUTOFF_IDLE + (ENGINE_CUTOFF_TOP - ENGINE_CUTOFF_IDLE) * rpm) *
          effect.cutoff
      ),
      breath:
        ENGINE_BREATH_IDLE +
        (ENGINE_BREATH_LOAD - ENGINE_BREATH_IDLE) * this.load,
    };
  }
}

/** The synthesized engine's nodes: `tune` sets its tone, `stop` ends it */
export interface EngineVoice {
  tune(tone: EngineTone): void;
  stop(): void;
}

/**
 * A low engine rumble, synthesized: a saw wave at the note and a square an octave
 * under it, pulsed at half the note (the firing), with a little band-passed noise
 * (the breath), all through a low pass; a slow vibrato and wander keep it alive.
 * Built on the context into `out`.
 */
export function playEngine(ctx: BaseAudioContext, out: AudioNode): EngineVoice {
  const time = () => ctx.currentTime;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = ENGINE_CUTOFF_IDLE;
  lowpass.Q.value = 1.1;
  lowpass.connect(out);

  // (the firing pulse: the tone's level swaying at half the note)
  const pulse = ctx.createGain();
  pulse.gain.value = 0.7;
  pulse.connect(lowpass);
  const firing = ctx.createOscillator();
  firing.frequency.value = ENGINE_IDLE_HZ / 2;
  const firingDepth = ctx.createGain();
  firingDepth.gain.value = 0.3;
  firing.connect(firingDepth).connect(pulse.gain);

  const saw = ctx.createOscillator();
  saw.type = "sawtooth";
  saw.frequency.value = ENGINE_IDLE_HZ;
  saw.connect(pulse);
  const sub = ctx.createOscillator();
  sub.type = "square";
  sub.frequency.value = ENGINE_IDLE_HZ / 2;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.45;
  sub.connect(subGain).connect(pulse);

  // (vibrato and wander, in cents on all the tones)
  const wobbles: OscillatorNode[] = [];
  for (const [rate, cents] of [
    [ENGINE_VIBRATO_HZ, ENGINE_VIBRATO_CENTS],
    [ENGINE_WANDER_HZ, ENGINE_WANDER_CENTS],
  ]) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = cents;
    lfo.connect(depth);
    depth.connect(saw.detune);
    depth.connect(sub.detune);
    depth.connect(firing.detune);
    wobbles.push(lfo);
  }

  // (the breath: noise through a band pass following the note)
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = ENGINE_IDLE_HZ * 3;
  band.Q.value = 0.8;
  const breath = ctx.createGain();
  breath.gain.value = ENGINE_BREATH_IDLE;
  noise.connect(band).connect(breath).connect(lowpass);

  const sources = [saw, sub, firing, noise, ...wobbles];
  sources.forEach((s) => s.start());
  return {
    tune: (tone) => {
      const now = time();
      saw.frequency.setTargetAtTime(tone.frequency, now, 0.05);
      sub.frequency.setTargetAtTime(tone.frequency / 2, now, 0.05);
      firing.frequency.setTargetAtTime(tone.frequency / 2, now, 0.05);
      band.frequency.setTargetAtTime(tone.frequency * 3, now, 0.08);
      lowpass.frequency.setTargetAtTime(tone.cutoff, now, 0.08);
      breath.gain.setTargetAtTime(tone.breath, now, 0.1);
    },
    stop: () => sources.forEach((s) => s.stop()),
  };
}
