export enum GameMode {
  race = "race",
  challenge = "challenge",
  sandbox = "sandbox",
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
}

export const SANDBOX_RULES: Rules = {
  mode: GameMode.sandbox,
  laps: null,
  difficulty: Difficulty.cc50,
};
