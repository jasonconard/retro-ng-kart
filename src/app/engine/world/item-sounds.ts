import { Racer } from "../models/racer";

/** The items' one-off sounds (synthesized, no file) */
export type ItemSoundKind = "launch" | "boom" | "shatter" | "wind" | "splash";

/** Beyond this (px from the player): nothing heard */
export const ITEM_HEAR_RANGE = 260;

/** The UFO's beeps: the gap between two, far from its prey and over it (ms) */
export const UFO_BEEP_SLOW = 750;
export const UFO_BEEP_FAST = 110;
/** The distance (px) under which the UFO beeps its fastest, over which its slowest */
export const UFO_BEEP_NEAR = 20;
export const UFO_BEEP_FAR = 400;

/** The missile alarm (a missile after the player): the gap, far and close (ms) */
export const ALARM_SLOW = 520;
export const ALARM_FAST = 140;

/** What the items give the beeps: a missile, a UFO, and their prey */
export interface HomingThing {
  kind: "missile" | "ufo";
  x: number;
  y: number;
  target: Racer | null;
  /** A UFO's: "leave" (away into the sky): no beeps */
  phase?: string;
}

/** A beep to play now: the UFO's, the missile alarm, with its volume (0 to 1) */
export interface ItemBeep {
  kind: "ufo" | "alarm";
  volume: number;
}

/** The volume (0 to 1) of a sound this far from the player: none far away */
export function itemVolume(dx: number, dy: number): number {
  const share = 1 - Math.hypot(dx, dy) / ITEM_HEAR_RANGE;
  return share <= 0 ? 0 : share * share;
}

/** The gap between two beeps at this distance (`near`..`far` mapped to fast..slow) */
function gap(distance: number, fast: number, slow: number): number {
  const t = Math.min(
    1,
    Math.max(0, (distance - UFO_BEEP_NEAR) / (UFO_BEEP_FAR - UFO_BEEP_NEAR))
  );
  return fast + (slow - fast) * t;
}

/**
 * The homing items' beeps, step after step: a UFO beeps faster as it nears its prey
 * (loud for the prey, else by its distance to the player); a missile after the player
 * sounds the alarm (the player only), faster as it closes in
 */
export class ItemBeeps {
  private readonly last = new WeakMap<object, number>();
  private lastAlarm = -Infinity;

  update(now: number, player: Racer, homing: HomingThing[]): ItemBeep[] {
    const beeps: ItemBeep[] = [];
    let chaser = Infinity;
    for (const thing of homing) {
      const target = thing.target;
      if (!target) {
        continue;
      }
      const distance = Math.hypot(thing.x - target.x, thing.y - target.y);
      if (thing.kind === "missile") {
        if (target === player) {
          chaser = Math.min(chaser, distance);
        }
        continue;
      }
      if (thing.phase === "leave") {
        continue;
      }
      const volume =
        target === player
          ? 1
          : 0.6 * itemVolume(thing.x - player.x, thing.y - player.y);
      const last = this.last.get(thing) ?? -Infinity;
      if (
        volume > 0 &&
        now - last >= gap(distance, UFO_BEEP_FAST, UFO_BEEP_SLOW)
      ) {
        this.last.set(thing, now);
        beeps.push({ kind: "ufo", volume });
      }
    }
    if (
      chaser < Infinity &&
      now - this.lastAlarm >= gap(chaser, ALARM_FAST, ALARM_SLOW)
    ) {
      this.lastAlarm = now;
      beeps.push({ kind: "alarm", volume: 0.8 });
    }
    return beeps;
  }
}

/** A white noise buffer (`seconds` long) */
export function noise(
  ctx: BaseAudioContext,
  seconds: number
): AudioBufferSourceNode {
  const length = Math.ceil(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  return source;
}

/** A gain rising quickly to `peak`, then fading out by `end` (s from now) */
export function envelope(
  ctx: BaseAudioContext,
  out: AudioNode,
  peak: number,
  attack: number,
  end: number
): GainNode {
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + end);
  gain.connect(out);
  return gain;
}

/** A tone (oscillator) from `from` to `to` Hz over `length` s, into `into` */
export function tone(
  ctx: BaseAudioContext,
  into: AudioNode,
  type: OscillatorType,
  from: number,
  to: number,
  length: number,
  start = 0
) {
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(to, now + length);
  osc.connect(into);
  osc.start(now);
  osc.stop(now + length + 0.02);
}

/** A noise burst through a filter swept from `from` to `to` Hz over `length` s */
export function sweptNoise(
  ctx: BaseAudioContext,
  into: AudioNode,
  type: BiquadFilterType,
  from: number,
  to: number,
  length: number,
  q = 1
) {
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, now);
  filter.frequency.exponentialRampToValueAtTime(to, now + length);
  filter.connect(into);
  const source = noise(ctx, length + 0.05);
  source.connect(filter);
  source.start(now);
}

/**
 * An item's one-off sound at `volume` (0 to 1): the missile's launch (a woosh), the
 * rock's explosion, the potion's glass shattering, the hat's gust, the oil's splash
 */
export function playItemSound(
  kind: ItemSoundKind,
  ctx: BaseAudioContext,
  out: AudioNode,
  volume: number
) {
  switch (kind) {
    case "launch": {
      const gain = envelope(ctx, out, 0.5 * volume, 0.06, 0.45);
      sweptNoise(ctx, gain, "bandpass", 350, 2600, 0.45, 1.4);
      break;
    }
    case "boom": {
      const gain = envelope(ctx, out, 0.9 * volume, 0.01, 0.9);
      sweptNoise(ctx, gain, "lowpass", 1400, 90, 0.9, 0.7);
      tone(ctx, gain, "sine", 90, 32, 0.6);
      break;
    }
    case "shatter": {
      const gain = envelope(ctx, out, 0.35 * volume, 0.004, 0.35);
      sweptNoise(ctx, gain, "highpass", 5000, 2500, 0.2, 0.8);
      for (let i = 0; i < 5; i++) {
        const ping = envelope(ctx, out, 0.12 * volume, 0.003, 0.18 + i * 0.04);
        tone(
          ctx,
          ping,
          "sine",
          2600 + Math.random() * 2600,
          2400 + Math.random() * 2000,
          0.2,
          i * 0.025
        );
      }
      break;
    }
    case "wind": {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.4 * volume + 0.0002, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      gain.connect(out);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 1.8;
      filter.frequency.setValueAtTime(400, now);
      filter.frequency.exponentialRampToValueAtTime(1300, now + 0.3);
      filter.frequency.exponentialRampToValueAtTime(500, now + 0.8);
      filter.connect(gain);
      const source = noise(ctx, 0.85);
      source.connect(filter);
      source.start(now);
      break;
    }
    case "splash": {
      const gain = envelope(ctx, out, 0.4 * volume, 0.01, 0.3);
      sweptNoise(ctx, gain, "bandpass", 1100, 280, 0.3, 1.2);
      const bloop = envelope(ctx, out, 0.12 * volume, 0.01, 0.12);
      tone(ctx, bloop, "sine", 260, 720, 0.12);
      break;
    }
  }
}

/**
 * A beep: the UFO's "bip" (a high sine blip), the missile alarm (two square tones,
 * high then low, softened)
 */
export function playItemBeep(
  beep: ItemBeep,
  ctx: BaseAudioContext,
  out: AudioNode
) {
  if (beep.kind === "ufo") {
    const gain = envelope(ctx, out, 0.16 * beep.volume, 0.005, 0.07);
    tone(ctx, gain, "sine", 1320, 1360, 0.07);
    return;
  }
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 2200;
  filter.connect(out);
  const high = envelope(ctx, filter, 0.07 * beep.volume, 0.005, 0.07);
  tone(ctx, high, "square", 980, 980, 0.07);
  const low = envelope(ctx, filter, 0.07 * beep.volume, 0.005, 0.07);
  // (the low tone right after the high)
  low.gain.cancelScheduledValues(ctx.currentTime);
  low.gain.setValueAtTime(0.0001, ctx.currentTime);
  low.gain.setValueAtTime(0.0001, ctx.currentTime + 0.07);
  low.gain.exponentialRampToValueAtTime(
    0.07 * beep.volume + 0.0002,
    ctx.currentTime + 0.075
  );
  low.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
  tone(ctx, low, "square", 740, 740, 0.07, 0.07);
}
