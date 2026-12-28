import { ChallengeRules } from "./challenge";
import { CircuitWeather } from "./circuit";

export enum GameMode {
  race = "race",
  /** A cup: 4 circuits in a row, points by position */
  cup = "cup",
  challenge = "challenge",
  sandbox = "sandbox",
  /** Battles in an arena */
  arena = "arena",
  /** The island: driven freely, the races' entrances on it */
  hub = "hub",
}

/** Kart speed class: divides the karts' speed (the higher, the slower). */
export enum Difficulty {
  cc50 = 180,
  cc100 = 150,
  cc150 = 130,
  cc200 = 80,
}

/**
 * La cylindrée de l'île hors course : la balade, les défis, les examens d'armes, les
 * boss, seul ou en ligne. Les autres ne se choisissent qu'au départ d'une course.
 */
export const ROAM_CLASS = Difficulty.cc200;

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
  /** L'île le temps de la course : son heure, sa météo (null : les siennes) */
  sky?: { hour: number | null; weather: string | null };
  /** A challenge: stars, coins, gates */
  challenge?: ChallengeRules;
  /** Item boxes on the circuit, their objects (races and cups) */
  items?: boolean;
  /** A battle in an arena: each kart's hearts, the last one standing wins */
  battle?: BattleRules;
}

/**
 * The games of the arena: battle (hearts), survival (meteors), bomb (hot potato),
 * virus (tag), zone (king of the hill), flag (capture the flag), paint (Splatoon's
 * turf war: two teams paint the floor)
 */
export type ArenaGame =
  | "battle"
  | "survival"
  | "bomb"
  | "virus"
  | "zone"
  | "flag"
  | "paint"
  | "destruction";

/** A game in the arena (the name: the first one, the battle) */
export interface BattleRules {
  game: ArenaGame;
  /** Hearts of each kart (battle): a hit by an object takes one, none left: out */
  hearts: number;
  /** Time limit (ms), 0: none. Then the best score wins */
  duration: number;
  /** "Crazy" objects: only attacks, the boxes come back sooner */
  crazy: boolean;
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
