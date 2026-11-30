import { Racer } from "./racer";
import { Circuit } from "./circuit";
import { Rules } from "./rules";
import { RaceResult } from "./raceResult";

export interface Race {
  player: Racer;
  /** Every kart, the player included */
  racers: Racer[];
  circuit: Circuit;
  rules: Rules;
  result: RaceResult;

  fps: number;
  /** Race time in ms */
  time: number;
}
