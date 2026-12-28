import { ArenaGame, GameMode } from "./rules";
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
  /** An arena's game: what it did (the scores' screen, pages/scores) */
  facts?: ArenaFacts;
}

/**
 * What a kart did in an arena's game, read from the game (nothing counted for the
 * scores alone changes its rules): times are ms of the game
 */
export interface ArenaFacts {
  /** Battle, survival: when it was knocked out (absent: still in at the end) */
  outAt?: number;
  /** Battle: the karts it knocked out */
  kos?: number;
  /** Bomb: its time with the bomb, the bomb went off on it */
  heldMs?: number;
  exploded?: boolean;
  /** Épidémie: when it was contaminated (absent: healthy), the first one, its own */
  infectedAt?: number;
  patientZero?: boolean;
  infections?: number;
  /** ...its contaminations by its potions' puddles, contaminated by one itself */
  potions?: number;
  byPotion?: boolean;
  /** Zone, Destruction: its points */
  points?: number;
  /** Flag, Peinture: its team (0 blues, 1 reds); Flag: the flags it brought home */
  team?: number;
  captures?: number;
  /**
   * Peinture: its share (%) of its team's surface at the end, the paint it laid in
   * all (m², what was painted over again counted)
   */
  share?: number;
  painted?: number;
  /** Destruction : ses manches gagnées, ses tête-à-queue provoqués, ses épaves */
  rounds?: number;
  spins?: number;
  wrecks?: number;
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
    /** The game played (absent: the battle), its time limit (ms, 0: none) */
    game?: ArenaGame;
    duration?: number;
    /**
     * The player's stat of the game (battle: hits given, survival: meteors dodged,
     * bomb: bombs passed, épidémie: contacts dodged, zone: zones taken, flag: own
     * flags returned); absent: not counted
     */
    stat?: number;
    /** Flag: the blues' and the reds' captures; Peinture: their shares (%) of the paint */
    teams?: [number, number];
  };
}
