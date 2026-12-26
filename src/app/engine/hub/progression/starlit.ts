import { STAR_NIGHT } from "../../race/talents";
import { underVault } from "../grotto/grotto-layout";

/**
 * Le talent de Luna Star (race/talents.ts) : est-elle sous les étoiles ? La nuit de
 * l'île, et toujours là où le soleil n'entre pas : un tunnel, une halle (la Mine de
 * cristaux, l'usine, le labo), la grotte, le vaisseau mère, la station, le grand fond.
 * Rien d'alloué : lu à chaque pas de la physique, pour elle seule.
 */
export interface StarlitPlaces {
  /** La nuit de l'île (0..1) */
  night: number;
  /** Au grand fond */
  deep: boolean;
  /** Les tubes des tunnels, à la hauteur demandée (TunnelTerrain) */
  terrain: {
    attend(h: number): void;
    sheltered(x: number, y: number): boolean;
  } | null;
  /** Le vaisseau mère, la station : des volumes en l'air */
  ship: { inside(x: number, y: number, h: number): boolean } | null;
  station: { inside(x: number, y: number, h: number): boolean } | null;
  /** Les grandes halles (island.json `halls`) : x0, y0, x1, y1 */
  halls: readonly (readonly number[])[];
}

export function starlit(
  kart: { x: number; y: number; h: number },
  places: StarlitPlaces
): boolean {
  const { x, y, h } = kart;
  if (places.night > STAR_NIGHT || places.deep) {
    return true;
  }
  if (places.ship?.inside(x, y, h) || places.station?.inside(x, y, h)) {
    return true;
  }
  for (const [x0, y0, x1, y1] of places.halls) {
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
      return true;
    }
  }
  if (underVault(x, y, h)) {
    return true;
  }
  places.terrain?.attend(h);
  return places.terrain?.sheltered(x, y) ?? false;
}
