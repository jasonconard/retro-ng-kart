import { ChallengeRules } from "./challenge";
import { CircuitWeather } from "./circuit";

export enum GameMode {
  race = "race",
  /** A cup: 4 circuits in a row, points by position */
  cup = "cup",
  challenge = "challenge",
  sandbox = "sandbox",
  /** Balloon battle in an arena (not playable yet) */
  arena = "arena",
}

/** Kart speed class: divides the karts' speed (the higher, the slower). */
export enum Difficulty {
  cc50 = 180,
  cc100 = 150,
  cc150 = 130,
  cc200 = 80,
}

export interface Rules {
  mode: GameMode;
  /** Laps to finish the race, null: free driving, the race never ends (sandbox) */
  laps: number | null;
  difficulty: Difficulty;
  /** AI karts racing against the player */
  opponents: number;
  /** 3, 2, 1, GO! before the start */
  countdown: boolean;
  /** The opponents' drivers (a duel), default: picked at random */
  opponentIds?: string[];
  /** Skill of all the AIs (1: the best usual one, a boss goes above) */
  aiSkill?: number;
  /** Replaces the circuit's weather (a storm), null: dry */
  weather?: CircuitWeather | null;
  /** A challenge: stars, coins, gates */
  challenge?: ChallengeRules;
  /** Item boxes on the circuit, their objects (races and cups) */
  items?: boolean;
}

export const SANDBOX_RULES: Rules = {
  mode: GameMode.sandbox,
  laps: null,
  difficulty: Difficulty.cc50,
  opponents: 0,
  countdown: false,
};

export const RACE_RULES: Rules = {
  mode: GameMode.race,
  items: true,
  laps: 3,
  difficulty: Difficulty.cc100,
  opponents: 7,
  countdown: true,
};
