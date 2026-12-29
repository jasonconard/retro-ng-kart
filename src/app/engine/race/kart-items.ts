import { draftPace } from "./slipstream";
import { shrunkPace } from "../hub/progression/shrink";
import { Actions } from "../ai/ai-driver";
import { MoveAction, Racer } from "../models/racer";
import { AIM_BACK, AIM_FORWARD, POWERS, PowerAim } from "../models/power";
import { keyAim } from "../world/power-aim";
import type { ItemSoundKind } from "../world/item-sounds";
import { MAX_SPEED_BASE, MAX_SPEED_PER_STAT } from "../services/driver.service";
import type { PowerSoundKind, Powers } from "../world/powers";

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
  "curb",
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

/**
 * Speed of a kart at full throttle on the road (its pace for an AI; the Peinture's
 * floor: faster on its team's colour, slower on the rivals')
 */
export function topSpeed(racer: Racer): number {
  return (
    ((MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) *
      (racer.ai?.pace ?? 1) *
      (racer.ai?.stretch ?? 1) *
      (racer.paint ?? 1) *
      (racer.surge ?? 1) *
      (racer.aura ?? 1) *
      draftPace(racer) *
      // (rapetissé : le circuit miniature)
      (racer.size === undefined ? 1 : shrunkPace(racer.size))) /
    racer.difficulty
  );
}

/**
 * The file played for the player's object sounds (item-sounds.ts ITEM_SOUNDS): a box
 * taken, its roulette, a spin-out, a heavy hit's somersault; an object used has its own
 * (PowerHost.itemSound): none here
 */
export function powerSound(kind: PowerSoundKind): ItemSoundKind | null {
  switch (kind) {
    case "pickup":
      return "pickup";
    case "roll":
      return "roulette";
    case "hit":
      return "spin";
    case "flip":
      return "flip";
    default:
      return null;
  }
}

/** A kart let go of its race: no object held, no shield, no poison, no slipstream */
export function clearItems(racer: Racer) {
  racer.power = null;
  racer.powerUses = 0;
  racer.powerKept = false;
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
