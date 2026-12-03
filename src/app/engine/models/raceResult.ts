import { GameMode } from "./rules";
import { ChallengeStats } from "./challenge";

export interface Standing {
  position: number;
  name: string;
  driverId: string;
  isPlayer: boolean;
  /** Race time in ms, null: had not finished when the player did */
  time: number | null;
  /** A battle: hearts left; another arena game: its score */
  hearts?: number;
  score?: string;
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
  /** A battle: the player was knocked out, or the time ran out with karts left */
  battle?: {
    knockedOut: boolean;
    timeUp: boolean;
    /** Another arena game: its own title */
    title?: string;
  };
}
