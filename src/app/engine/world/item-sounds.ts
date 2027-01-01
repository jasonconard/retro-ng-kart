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
  | "ufoLaser"
  | "missile"
  | "missileBlast"
  | "missileAlarm"
  | "strikeWarning"
  | "incoming"
  | "shieldBreak"
  | "starBounce"
  | "throw"
  | "elekBall"
  | "comet"
  | "pickup"
  | "roulette"
  | "spin"
  | "flip";

const ITEMS = "assets/sfx/items/";
/** The player's choices by ear (tools/sfx/item-alerts.py) */
const CHOSEN = "assets/sfx/jeu/";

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
  ufo: { url: CHOSEN + "ovni-lance.mp3", volume: 0.8 },
  ufoLaser: { url: ITEMS + "ufo-laser.mp3", volume: 0.8 },
  missile: { url: ITEMS + "missile.mp3", volume: 0.7 },
  // (the rock's blast, smaller)
  missileBlast: { url: ITEMS + "rock.mp3", volume: 0.6 },
  // What comes at the player (threats.ts), the shocks that were silent
  missileAlarm: { url: CHOSEN + "alerte-missile.mp3", volume: 0.8 },
  strikeWarning: { url: CHOSEN + "alerte-eclair.mp3", volume: 0.8 },
  incoming: { url: CHOSEN + "alerte-objet.mp3", volume: 0.7 },
  shieldBreak: { url: CHOSEN + "bouclier-brise.mp3", volume: 0.7 },
  starBounce: { url: CHOSEN + "etoile-rebond.mp3", volume: 0.4 },
  throw: { url: CHOSEN + "lancer.mp3", volume: 0.5 },
  elekBall: { url: ITEMS + "elek-ball.mp3", volume: 0.7 },
  comet: { url: ITEMS + "comet.mp3", volume: 0.8 },
  // A box taken, its roulette (the player's: 1,1 s, its ticks slowing down), a kart
  // hit spinning out, a heavy hit's somersault (louder files: their volumes lower)
  pickup: { url: ITEMS + "pickup.mp3", volume: 0.45 },
  roulette: { url: ITEMS + "roulette.mp3", volume: 0.4 },
  spin: { url: ITEMS + "spin.mp3", volume: 0.55 },
  flip: { url: ITEMS + "flip.mp3", volume: 0.5 },
};

/** The ones that must sound at once: loaded as the island opens */
export const ITEM_ALERTS: readonly ItemSoundKind[] = [
  "missileAlarm",
  "strikeWarning",
  "incoming",
  "ufo",
];

/**
 * The items heard as long as they last: the stars round a kart, the rainbow boost, the
 * UFO after its prey
 */
export type ItemLoopKind = "tripleStar" | "rainbow" | "ufo";

/** An item heard now: its kart's, or from its own place (`at`: the UFO, `racer` its prey) */
export interface ItemLoop {
  racer: Racer;
  kind: ItemLoopKind;
  at?: { x: number; y: number };
}

/** Each loop's file and volume (low: the user asked for both quieter) */
export const ITEM_LOOPS: Record<ItemLoopKind, { url: string; volume: number }> =
  {
    tripleStar: { url: ITEMS + "triple-star-loop.mp3", volume: 0.25 },
    rainbow: { url: ITEMS + "rainbow-loop.mp3", volume: 0.3 },
    ufo: { url: CHOSEN + "ovni-approche.mp3", volume: 0.7 },
  };

/** The UFO's prey hears it from this far (px), this loud (share) at the least */
const UFO_HEARD = 700;
const UFO_LEAST = 0.25;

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

/** The UFO for its prey: always heard, louder as it comes */
function ufoShare(distance: number): number {
  const near = 1 - Math.min(1, distance / UFO_HEARD);
  return UFO_LEAST + (1 - UFO_LEAST) * near * near;
}

/**
 * The item loops to play for the player (keyed by kart and kind): its own at their
 * volume, the others' by their distance; those out of earshot left out
 */
export function itemLoopsHeard(
  loops: readonly ItemLoop[],
  player: { x: number; y: number }
): Map<string, { url: string; volume: number }> {
  const heard = new Map<string, { url: string; volume: number }>();
  for (const { racer, kind, at } of loops) {
    const share = at
      ? racer === player
        ? ufoShare(Math.hypot(at.x - player.x, at.y - player.y))
        : itemHeard(at.x, at.y, player)
      : itemHeard(racer.x, racer.y, player, [racer]);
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

/** The distance (px) under which the alarm beeps its fastest, over which its slowest */
const ALARM_NEAR = 20;
const ALARM_FAR = 400;

/** The missile alarm (a missile after the player): the gap, far and close (ms) */
export const ALARM_SLOW = 520;
export const ALARM_FAST = 140;

/** What the items give the alarm: a missile, a UFO, and their prey */
export interface HomingThing {
  kind: "missile" | "ufo";
  x: number;
  y: number;
  target: Racer | null;
}

/** The volume (0 to 1) of a sound this far from the player: none far away */
export function itemVolume(dx: number, dy: number): number {
  const share = 1 - Math.hypot(dx, dy) / ITEM_HEAR_RANGE;
  return share <= 0 ? 0 : share * share;
}

/**
 * The missile alarm: a beep (`missileAlarm`) while a missile goes for the player, faster
 * as it closes in. The UFO hums (ITEM_LOOPS), the lightning crackles (`strikeWarning`)
 */
export class MissileAlarm {
  private last = -Infinity;

  /** A beep is due now */
  update(now: number, player: Racer, homing: readonly HomingThing[]): boolean {
    let chaser = Infinity;
    for (const { kind, x, y, target } of homing) {
      if (kind === "missile" && target === player) {
        chaser = Math.min(chaser, Math.hypot(x - player.x, y - player.y));
      }
    }
    if (chaser === Infinity) {
      return false;
    }
    const far = Math.min(
      1,
      Math.max(0, (chaser - ALARM_NEAR) / (ALARM_FAR - ALARM_NEAR))
    );
    if (now - this.last < ALARM_FAST + (ALARM_SLOW - ALARM_FAST) * far) {
      return false;
    }
    this.last = now;
    return true;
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
