import { GameMode } from "./rules";

export interface RaceResult {
  mode: GameMode;
  /** Total race time in ms */
  raceTime: number;
  /** Each lap's time in ms */
  lapTimes: number[];
  /** Points from the collected items */
  points: number;
  itemNb: number;
}
