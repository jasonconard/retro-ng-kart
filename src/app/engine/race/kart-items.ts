import { Actions, getAiActions } from "../ai/ai-driver";
import { RacingLine } from "../ai/racing-line";
import { AiState, MoveAction, Racer } from "../models/racer";
import { AIM_BACK, AIM_FORWARD, POWERS, PowerAim } from "../models/power";
import { keyAim } from "../world/power-aim";
import { SoundKey } from "../models/sound";
import { MAX_SPEED_BASE, MAX_SPEED_PER_STAT } from "../services/driver.service";
import type { Powers } from "../world/powers";

/**
 * The item boxes' objects in a race, what the races share round world/powers.ts (on
 * their maps: GameService; on the island: hub/race/hub-race.ts): the player's key, a
 * poisoned AI's driving, two karts swapped (the magic hat), a kart's place for the
 * draw, its top speed (the slipstream's, the AI's).
 */

/** What a race's rules call of the objects (world/powers.ts Powers) */
export type RaceItems = Pick<
  Powers,
  "update" | "updateAi" | "use" | "contact" | "sight" | "hold"
>;

/**
 * The player's object key: an object that takes no aim used as it is pressed; an
 * aimed one (models/power.ts PowerInfo.aim) aimed while it is held (its sight shown),
 * used as it is let go. The aim: a touch slid on the object's button or the pad's
 * right stick (`pointer`), else the keys (Down: behind; the time held: the reach).
 *
 * An object that is held (PowerInfo.hold: the shooting star, the hat, the rock, the
 * potion) hangs behind the kart as long as its key is held, whatever the aim: seen
 * there, it guards the kart's back; let go, it goes where the aim says. A tap:
 * thrown ahead at once, as before.
 */
export class PowerKey {
  private held = false;
  /** Aiming since (ms; -1: not aiming) */
  private since = -1;
  private aim: PowerAim = AIM_FORWARD;

  /**
   * `input`: the player's keys of this step; `pointer`: the aim of a slide or a stick
   * this step (null: none, the keys aim)
   */
  press(
    items: Pick<Powers, "use" | "sight" | "hold"> | null,
    racer: Racer,
    input: Actions,
    now: number,
    pointer: PowerAim | null = null
  ) {
    const pressed = !!input[MoveAction.object];
    const back = !!input[MoveAction.go_backward];
    const kind = racer.power ? POWERS[racer.power].aim : "none";
    if (pressed && !this.held) {
      if (kind === "none") {
        items?.use(racer, now, back ? AIM_BACK : AIM_FORWARD);
      } else {
        this.since = now;
        items?.hold(racer, now, true);
      }
    }
    if (this.since >= 0) {
      if (kind === "none") {
        // (its object gone meanwhile: stolen, broken, or none left)
        this.since = -1;
        items?.sight(racer, null, now);
        items?.hold(racer, now, false);
      } else if (pressed) {
        // (drawn or back from a spin while the key is held: held from then)
        if (!racer.holding) {
          items?.hold(racer, now, true);
        }
        this.aim = pointer ?? keyAim(back, now - this.since);
        items?.sight(racer, this.aim, now);
      } else {
        // (let go: the aim held last)
        this.since = -1;
        items?.sight(racer, null, now);
        items?.use(racer, now, this.aim);
      }
    }
    this.held = pressed;
  }

  /** The aim being held (null: not aiming) */
  get aiming(): PowerAim | null {
    return this.since >= 0 ? this.aim : null;
  }

  /** A new race: the key as never pressed */
  release() {
    this.held = false;
    this.since = -1;
  }

  /**
   * The game paused: the aim given up, the object kept (not held, not used); the key
   * must be pressed again (a key still down or let go meanwhile does nothing)
   */
  cancel(
    items: Pick<Powers, "sight" | "hold"> | null,
    racer: Racer,
    now: number
  ) {
    if (this.since >= 0) {
      items?.sight(racer, null, now);
      items?.hold(racer, now, false);
    }
    this.since = -1;
    this.held = true;
  }
}

/** The player's kart driven by the elek ball: its line's state (as an AI's) */
const AUTOPILOTS = new WeakMap<Racer, AiState>();

/**
 * The elek ball (world/powers.ts): the player's kart drives itself along the racing
 * line, as an AI does (its keys while the ball lasts; null: not now, or no line to
 * follow — a battle, where the player keeps its kart). The AIs follow their line
 * anyway.
 */
export function autopilot(
  racer: Racer,
  line: RacingLine | null | undefined,
  now: number
): Actions | null {
  if (racer.ai || !line || racer.elekUntil <= now) {
    return null;
  }
  let ai = AUTOPILOTS.get(racer);
  if (!ai) {
    // (its index found on the whole line at its first step: far from point 0)
    ai = { lineIndex: 0, offset: 0, skill: 1, stuckTicks: 0, recoverTicks: 0 };
    AUTOPILOTS.set(racer, ai);
  }
  racer.ai = ai;
  try {
    return getAiActions(racer, line, topSpeed(racer));
  } finally {
    racer.ai = null;
  }
}

/** A poisoned AI can't see well: it zigzags */
export function poisonAi(racer: Racer, actions: Actions, now: number): Actions {
  if (racer.poisonUntil <= now) {
    return actions;
  }
  const left = Math.floor(now / 260) % 2 === 0;
  return {
    ...actions,
    [MoveAction.turn_left]: left,
    [MoveAction.turn_right]: !left,
    [MoveAction.no_turn]: false,
  };
}

const SWAPPED = [
  "x",
  "y",
  "prevX",
  "prevY",
  "rotation",
  "prevRotation",
  "heading",
  "angle",
  "nbCheckpoint",
  "checkpoint",
  "turn",
  "lastDryX",
  "lastDryY",
  "h",
  "prevH",
  "vz",
  "airborne",
] as const;

/** Two karts swap their places: where they are, where they head, their progress */
export function swapKarts(a: Racer, b: Racer) {
  for (const key of SWAPPED) {
    const value = a[key];
    (a as unknown as Record<string, unknown>)[key] = b[key];
    (b as unknown as Record<string, unknown>)[key] = value;
  }
}

/** A kart's place in the standings for the draw: 0 the first .. 1 the last */
export function rankShare(ranking: readonly Racer[], racer: Racer): number {
  const index = ranking.indexOf(racer);
  const count = ranking.length;
  return index < 0 || count < 2 ? 0.5 : index / (count - 1);
}

/** Speed of a kart at full throttle on the road (its pace for an AI) */
export function topSpeed(racer: Racer): number {
  return (
    ((MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) *
      (racer.ai?.pace ?? 1)) /
    racer.difficulty
  );
}

/** The sound of the player's object taken or used (a hit has none) */
export function powerSound(kind: "pickup" | "use" | "hit"): SoundKey | null {
  if (kind === "hit") {
    return null;
  }
  return kind === "pickup" ? SoundKey.bonus : SoundKey.superbonus;
}

/** A kart let go of its race: no object held, no shield, no poison, no slipstream */
export function clearItems(racer: Racer) {
  racer.power = null;
  racer.powerUses = 0;
  racer.powerRollUntil = -1;
  racer.powerUseAt = -1;
  racer.shieldUntil = -1;
  racer.poisonUntil = -1;
  racer.holding = false;
  racer.slowUntil = -1;
  racer.rainbowUntil = -1;
  racer.cometUntil = -1;
  racer.elekUntil = -1;
  racer.draftTicks = 0;
}
