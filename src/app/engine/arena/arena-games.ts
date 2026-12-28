import { BattleRules } from "../models/rules";
import { ArenaHost, ArenaMode } from "./arena-mode";
import { BombMode } from "./bomb";
import { DestructionMode } from "./destruction";
import { FlagMode } from "./flag";
import { PaintMode } from "./paint";
import { SurvivalMode } from "./survival";
import { VirusMode } from "./virus";
import { ZoneMode } from "./zone";

/** The arena's game (null: the battle, run by the game itself: hearts) */
export function createArenaMode(
  rules: BattleRules,
  host: ArenaHost
): ArenaMode | null {
  switch (rules.game) {
    case "survival": {
      return new SurvivalMode(host, rules.duration);
    }
    case "bomb": {
      return new BombMode(host);
    }
    case "virus": {
      return new VirusMode(host);
    }
    case "zone": {
      return new ZoneMode(host);
    }
    case "flag": {
      return new FlagMode(host);
    }
    case "paint": {
      return new PaintMode(host);
    }
    case "destruction": {
      return new DestructionMode(host);
    }
    default: {
      return null;
    }
  }
}

/** Games where the karts are knocked out: the player out or one left, it's over */
export function isElimination(rules: BattleRules): boolean {
  return rules.game === "battle" || rules.game === "survival";
}
