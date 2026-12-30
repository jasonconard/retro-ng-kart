import { Racer } from "../models/racer";
import { METRES_PER_PX } from "../../shared/speedometer/speedometer";

/**
 * What an arena's game shows in its HUD (the Pencil mock-up « 13 · Arènes »): read
 * from the game's state, nothing computed for the HUD alone changes its rules.
 */

/** A kart as the HUD shows it: its name, its driver (its portrait) */
export interface ArenaHudKart {
  name: string;
  driverId: string;
  isPlayer: boolean;
}

export interface BattleHud {
  game: "battle";
  /** The player's hearts left, of the battle's */
  hearts: number;
  maxHearts: number;
  /** The karts still in play */
  left: number;
  /** The player's rivals, in their order: knocked out or not */
  rivals: (ArenaHudKart & { out: boolean })[];
  /** The last kart knocked out (its name), the player's own hits given */
  lastOut: string | null;
  hitsGiven: number;
}

export interface SurvivalHud {
  game: "survival";
  left: number;
  /** The player out of the safe zone (the meteors aim at it), knocked out */
  outside: boolean;
  out: boolean;
  /** The safe zone still shrinking */
  shrinking: boolean;
  rivals: (ArenaHudKart & { out: boolean })[];
}

export interface BombHud {
  game: "bomb";
  /** Who has it (null: not given yet, or gone off) */
  holder: ArenaHudKart | null;
  /** ms before it goes off, of its fuse */
  fuseLeft: number;
  fuse: number;
  /** Who it went off on */
  exploded: string | null;
  /** Everyone's time with it, the least first (the one it went off on last) */
  times: (ArenaHudKart & { ms: number; holds: boolean })[];
}

export interface VirusHud {
  game: "virus";
  infected: boolean;
  healthy: number;
  total: number;
  /** The player contaminated by a potion's puddle; holding the potion (infected) */
  byPotion?: boolean;
  potion?: boolean;
}

export interface ZoneHud {
  game: "zone";
  /** Points to win */
  target: number;
  /** The zone open (to take), its distance from the player (map px) */
  open: boolean;
  distance: number | null;
  /** Who has just taken it (null: open, or none yet) */
  takenBy: ArenaHudKart | null;
  /** Everyone's points, the best first */
  scores: (ArenaHudKart & { points: number })[];
}

export interface FlagHud {
  game: "flag";
  /** Blues (the player's team), reds */
  scores: [number, number];
  target: number;
  /** The player carries the reds' flag; the blues' flag taken by a red */
  carrying: boolean;
  stolen: boolean;
  /** The blues' flag lying away from its base */
  dropped: boolean;
  /** The player carries the reds' flag, its own away: it can't score yet */
  blocked: boolean;
  /** The player's base: its distance (map px) */
  baseDistance: number;
  /** Reds near the player while it carries the flag */
  chasers: number;
}

export interface PaintHud {
  game: "paint";
  /** Blues (the player's team), reds: their shares of the paint (%, making 100) */
  shares: [number, number];
  /** The floor under the player: its team's paint, the rivals', none */
  ground: "own" | "rival" | null;
  /** The floor painted by the player and still its team's (% of the arena) */
  mine: number;
}

/** Ce que le joueur vient de gagner : un choc, un tête-à-queue, une épave, la manche */
export interface DestructionGain {
  /** Un nouveau gain, un nouveau numéro */
  id: number;
  kind: "hit" | 90 | 180 | 360 | "wreck" | "round";
  points: number;
}

export interface DestructionHud {
  game: "destruction";
  round: number;
  rounds: number;
  /** Les karts en place (`countdown`), la manche, son résultat (`winner`) */
  phase: "ready" | "fight" | "end";
  countdown: number | null;
  /** s avant que la zone se resserre (0 : elle se resserre) */
  timeLeft: number | null;
  /** Le joueur hors de la zone : son moteur chauffe */
  outside: boolean;
  /** Les karts qui roulent encore */
  left: number;
  points: number;
  /** Les zones de son kart, de 0 (neuve) à 1 (finie) ; sa surchauffe, à 1 l'abandon */
  wear: Record<"front" | "back" | "left" | "right", number>;
  heat: number;
  wrecked: boolean;
  /** La dernière épave de la manche */
  lastWreck: string | null;
  gain: DestructionGain | null;
  winner: ArenaHudKart | null;
  /** Hors course : le kart que la caméra suit, s'il y en a d'autres à suivre */
  watched: string | null;
  others: boolean;
  /** La manche peut être terminée (il ne reste que des karts de l'ordinateur) */
  skip: boolean;
  /** Tous aux points, le premier d'abord */
  scores: (ArenaHudKart & { points: number; out: boolean })[];
}

export type ArenaHudState =
  | BattleHud
  | SurvivalHud
  | BombHud
  | VirusHud
  | ZoneHud
  | FlagHud
  | PaintHud
  | DestructionHud;

/**
 * A mark in the arena, over a kart or on the ground (map px; `z` over the ground):
 * the bomb and its fuse, the infected, a meteor's impact, the zone, the bases
 */
export interface ArenaMarker {
  kind: "bomb" | "virus" | "meteor" | "zone" | "base" | "flag" | "heat";
  x: number;
  y: number;
  z: number;
  /** "6,2", "1,2 s", "64 m", "Ta base · 85 m" */
  label: string;
  /** The player's own (its bomb: a white edge) */
  mine?: boolean;
  /** Kept on the screen's edge when out of view (an arrow toward it) */
  edge?: boolean;
  /** A ground mark's width (map px) */
  radius?: number;
}

/** Over a kart's head (map px over the ground) */
export const OVER_KART = 9;

export function hudKart(racer: Racer, player: Racer): ArenaHudKart {
  return {
    name: racer.name,
    driverId: racer.driver.id,
    isPlayer: racer === player,
  };
}

/** A distance on the map as metres, to the metre: « 64 m » */
export function metres(px: number): string {
  return `${Math.max(0, Math.round(px * METRES_PER_PX))} m`;
}

/** Seconds with a decimal comma: « 6,2 » */
export function seconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1).replace(".", ",");
}
