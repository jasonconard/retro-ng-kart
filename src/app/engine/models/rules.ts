export enum GameMode {
  race = "race",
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
  laps: 3,
  difficulty: Difficulty.cc100,
  opponents: 7,
  countdown: true,
};
