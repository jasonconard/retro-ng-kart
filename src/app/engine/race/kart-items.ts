import { Actions } from "../ai/ai-driver";
import { MoveAction, Racer } from "../models/racer";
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
export type RaceItems = Pick<Powers, "update" | "updateAi" | "use" | "contact">;

/** The player's object key: one use per press */
export class PowerKey {
  private held = false;

  /** `input`: the player's keys of this step (held back: a potion dropped behind) */
  press(
    items: Pick<Powers, "use"> | null,
    racer: Racer,
    input: Actions,
    now: number
  ) {
    const pressed = !!input[MoveAction.object];
    if (pressed && !this.held) {
      items?.use(
        racer,
        now,
        input[MoveAction.go_backward] ? "back" : "forward"
      );
    }
    this.held = pressed;
  }

  /** A new race: the key as never pressed */
  release() {
    this.held = false;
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
  racer.draftTicks = 0;
}
