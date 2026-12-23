import { Racer, RacerStatus } from "../models/racer";
import { nearEngines, speedShare } from "../race/engine-loops";
import { MusicState } from "./music-mood";

/** La hauteur (px) des plus hauts cols : l'altitude 1 */
const SUMMITS = 700;

/** Où est le kart, et le temps qu'il y fait */
export interface MusicPlace {
  biome: string | null;
  night: number;
  cave: boolean;
  /** La hauteur du sol (px) */
  height: number;
  weather: { rain: number; drizzle: number };
}

/** Ce que la musique entend du jeu : la conduite du joueur, son lieu, ses voisins */
export function musicStateOf(
  player: Racer,
  place: MusicPlace,
  others: readonly Racer[]
): MusicState {
  const { rain, drizzle } = place.weather;
  return {
    speed: Math.min(1, Math.max(0, speedShare(player))),
    drifting: player.status === RacerStatus.drifting,
    boosting: (player.bonus ?? 1) > 1,
    airborne: !!player.airborne,
    near: nearEngines(player, others)[0]?.hear ?? 0,
    biome: place.biome,
    night: place.night,
    rain: Math.min(1, Math.max(rain, drizzle * 0.6)),
    altitude: Math.min(1, Math.max(0, place.height / SUMMITS)),
    cave: place.cave,
  };
}
