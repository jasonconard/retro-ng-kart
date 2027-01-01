import { Racer } from "../models/racer";

/**
 * The items' sounds (recorded with ElevenLabs, tools/sfx): one when an object is
 * used, or where it lands or strikes (the rock, the potion, the UFO's beam)
 */
export type ItemSoundKind =
  | "shockwave"
  | "lightning"
  | "carrot"
  | "burger"
  | "magicHat"
  | "oil"
  | "shield"
  | "potion"
  | "rock"
  | "shuriken"
  | "shootingStar"
  | "snatch"
  | "ufo"
  | "ufoApproach"
  | "ufoLaser"
  | "missile"
  | "missileBlast"
  | "elekBall"
  | "comet"
  | "pickup"
  | "roulette"
  | "spin"
  | "flip";

const ITEMS = "assets/sfx/items/";

/** Each item sound's file and volume (0 to 1, times the effects' one) */
export const ITEM_SOUNDS: Record<
  ItemSoundKind,
  { url: string; volume: number }
> = {
  // (louder: the user found it hard to hear)
  shockwave: { url: ITEMS + "shockwave.mp3", volume: 1 },
  lightning: { url: ITEMS + "lightning.mp3", volume: 0.7 },
  carrot: { url: ITEMS + "carrot.mp3", volume: 0.7 },
  burger: { url: ITEMS + "burger.mp3", volume: 0.7 },
  magicHat: { url: ITEMS + "magic-hat.mp3", volume: 0.6 },
  // (louder: the user found it hard to hear)
  oil: { url: ITEMS + "oil.mp3", volume: 1 },
  shield: { url: ITEMS + "shield.mp3", volume: 0.6 },
  potion: { url: ITEMS + "potion.mp3", volume: 0.7 },
  rock: { url: ITEMS + "rock.mp3", volume: 0.8 },
  shuriken: { url: ITEMS + "shuriken.mp3", volume: 0.6 },
  shootingStar: { url: ITEMS + "shooting-star.mp3", volume: 0.6 },
  snatch: { url: ITEMS + "snatch.mp3", volume: 0.7 },
  ufo: { url: ITEMS + "ufo.mp3", volume: 0.6 },
  // (a very quiet file, -34 dB: under the engines before)
  ufoApproach: { url: ITEMS + "ufo-approach.mp3", volume: 3.5 },
  ufoLaser: { url: ITEMS + "ufo-laser.mp3", volume: 0.8 },
  missile: { url: ITEMS + "missile.mp3", volume: 0.7 },
  // (the rock's blast, smaller)
  missileBlast: { url: ITEMS + "rock.mp3", volume: 0.6 },
  elekBall: { url: ITEMS + "elek-ball.mp3", volume: 0.7 },
  comet: { url: ITEMS + "comet.mp3", volume: 0.8 },
  // A box taken, its roulette (the player's: 1,1 s, its ticks slowing down), a kart
  // hit spinning out, a heavy hit's somersault (louder files: their volumes lower)
  pickup: { url: ITEMS + "pickup.mp3", volume: 0.45 },
  roulette: { url: ITEMS + "roulette.mp3", volume: 0.4 },
  spin: { url: ITEMS + "spin.mp3", volume: 0.55 },
  flip: { url: ITEMS + "flip.mp3", volume: 0.5 },
};

/** The items heard as long as they last: the stars round a kart, the rainbow boost */
export type ItemLoopKind = "tripleStar" | "rainbow";

/** Each loop's file and volume (low: the user asked for both quieter) */
export const ITEM_LOOPS: Record<ItemLoopKind, { url: string; volume: number }> =
  {
    tripleStar: { url: ITEMS + "triple-star-loop.mp3", volume: 0.25 },
    rainbow: { url: ITEMS + "rainbow-loop.mp3", volume: 0.3 },
  };

/** The UFO's approach is heard from this far from its prey (px): it passes over at the end */
export const UFO_WARN_DISTANCE = 300;

/**
 * How loud an item's sound is for the player: full when it is the player's own (or
 * strikes the player: one of `heardBy`), else by its distance
 */
export function itemHeard(
  x: number,
  y: number,
  player: { x: number; y: number },
  heardBy: readonly (Racer | null)[] = []
): number {
  return heardBy.includes(player as Racer)
    ? 1
    : itemVolume(x - player.x, y - player.y);
}

/**
 * The item loops to play for the player (keyed by kart and kind): its own at their
 * volume, the others' by their distance; those out of earshot left out
 */
export function itemLoopsHeard(
  loops: readonly { racer: Racer; kind: ItemLoopKind }[],
  player: { x: number; y: number }
): Map<string, { url: string; volume: number }> {
  const heard = new Map<string, { url: string; volume: number }>();
  for (const { racer, kind } of loops) {
    const share = itemHeard(racer.x, racer.y, player, [racer]);
    if (share > 0) {
      const loop = ITEM_LOOPS[kind];
      heard.set(`${kind}:${racer.name}`, {
        url: loop.url,
        volume: loop.volume * share,
      });
    }
  }
  return heard;
}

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

/** The lightning is told this long before it falls (ms) */
const STRIKE_TOLD = 1500;
/** The alarm's peak (heard over the engines and the music) */
const ALARM_PEAK = 0.24;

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

  update(
    now: number,
    player: Racer,
    homing: HomingThing[],
    /** The lightning about to fall on the player: the time left (ms), its alarm too */
    strike = Infinity
  ): ItemBeep[] {
    const beeps: ItemBeep[] = [];
    let chaser = (strike / STRIKE_TOLD) * UFO_BEEP_FAR;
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
 * A beep: the UFO's "bip" (a high sine blip), the missile alarm (two square tones,
 * high then low, softened)
 */
export function playItemBeep(
  beep: ItemBeep,
  ctx: BaseAudioContext,
  out: AudioNode
) {
  if (beep.kind === "ufo") {
    const gain = envelope(ctx, out, 0.4 * beep.volume, 0.01, 0.13);
    tone(ctx, gain, "sine", 1320, 1360, 0.13);
    return;
  }
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 2200;
  filter.connect(out);
  const high = envelope(ctx, filter, ALARM_PEAK * beep.volume, 0.005, 0.09);
  tone(ctx, high, "square", 980, 980, 0.09);
  const low = envelope(ctx, filter, ALARM_PEAK * beep.volume, 0.005, 0.09);
  // (the low tone right after the high)
  low.gain.cancelScheduledValues(ctx.currentTime);
  low.gain.setValueAtTime(0.0001, ctx.currentTime);
  low.gain.setValueAtTime(0.0001, ctx.currentTime + 0.07);
  low.gain.exponentialRampToValueAtTime(
    ALARM_PEAK * beep.volume + 0.0002,
    ctx.currentTime + 0.075
  );
  low.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
  tone(ctx, low, "square", 740, 740, 0.07, 0.07);
}
