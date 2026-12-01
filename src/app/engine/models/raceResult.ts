import { GameMode } from "./rules";
import { ChallengeStats } from "./challenge";

export interface Standing {
  position: number;
  name: string;
  driverId: string;
  isPlayer: boolean;
  /** Race time in ms, null: had not finished when the player did */
  time: number | null;
}

export interface RaceResult {
  mode: GameMode;
  /** Player's position, from 1 */
  position: number;
  /** Total race time in ms */
  raceTime: number;
  /** Each lap's time in ms */
  lapTimes: number[];
  standings: Standing[];
  /** Points from the collected items */
  points: number;
  itemNb: number;
  /** A challenge: what the player did and the stars won */
  challenge?: {
    stats: ChallengeStats;
    stars: number;
    /** Stopped before the end: the first star could not be won anymore */
    failed: boolean;
  };
}
