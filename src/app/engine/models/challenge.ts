import { Difficulty } from "./rules";

/** What the player must do to succeed (to be extended with the challenges). */
export enum ChallengeGoal {
  /** Finish the laps before `target` ms */
  beatTime = "beatTime",
  /** Collect at least `target` points before the end */
  collectPoints = "collectPoints",
}

/** A challenge (not playable yet: the "Défis" mode is coming). */
export interface Challenge {
  id: string;
  name: string;
  description: string;
  circuitId: string;
  laps: number;
  difficulty: Difficulty;
  goal: ChallengeGoal;
  target: number;
}
