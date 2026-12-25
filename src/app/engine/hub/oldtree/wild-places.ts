import { HUB_DEBUG_EXTRAS } from "../hub-debug-views";

/** Un départ d'essai : sa place, sa hauteur, son cap (degrés) */
export interface WildSpot {
  x: number;
  y: number;
  h: number;
  way: number;
}

type Command = ((id?: string, where?: string) => unknown) & {
  /** Celle qu'elle a remplacée */
  before?: Command;
};

/**
 * `hubDebug.lieu(id, départ)` pour les lieux d'ici (le premier départ par défaut) ; un
 * autre nom va à la commande `lieu` déjà installée, s'il y en a une
 */
export function wildPlaces(
  places: Readonly<Record<string, Record<string, WildSpot> | undefined>>,
  go: (spot: WildSpot) => Promise<boolean>
): Command {
  const last = HUB_DEBUG_EXTRAS.lieu as Command | undefined;
  // (le jeu rouvert : pas la sienne d'avant)
  const before = last && "before" in last ? last.before : last;
  const command: Command = async (id = "", where) => {
    const place = places[id];
    if (!place) {
      const more = before ? ` ; ${String(await before(id, where))}` : "";
      return `lieux : ${Object.keys(places).join(", ")}${more}`;
    }
    const spot = place[where ?? Object.keys(place)[0]];
    if (!spot) {
      return `${id} : ${Object.keys(place).join(", ")}`;
    }
    return (await go(spot))
      ? `${id} (${Math.round(spot.x)}, ${Math.round(spot.y)}, haut ${Math.round(spot.h)}), capacités prêtées ; départs : ${Object.keys(place).join(", ")}`
      : "Pas possible ici (une course en cours ?)";
  };
  command.before = before;
  return command;
}
