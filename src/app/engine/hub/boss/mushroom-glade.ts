import { TREE_CLEARING } from "../oldtree/old-tree";
import { SANCTUARY_CLEARINGS } from "../sanctuary/sanctuary";
import { TINY_CLEARINGS } from "../tiny/tiny-ground";
import { FROST_CLEARINGS } from "../progression/frost-runs";
import { MUSEUM_CLEARING } from "../museum/museum-layout";
import { WING_CLEARING } from "../museum/cup-wing";
import { TREASURE_CLEARINGS } from "../treasures/treasures";
import type { BossArena } from "./boss-catalog";

/**
 * La clairière du Roi champignon, au cœur de la Forêt des champignons (« Forêts du
 * nord ») : un rond presque plat de l'île (4 px d'écart sur 460), loin des routes, des
 * défis et du circuit, posé par le jeu. Rien n'en est dans island.json : seuls les
 * champignons qui y poussaient sont retirés à la lecture de l'île (Island.clearings).
 */

export const MUSHROOM_KING_ID = "roi-champignon";

export const MUSHROOM_GLADE: BossArena = {
  id: MUSHROOM_KING_ID,
  name: "Le Roi champignon",
  zone: "nord",
  x: 14_064,
  y: 7584,
  radius: 230,
  // (le kart arrive du sud-ouest, du côté du sentier)
  direction: 135,
};

/** Rien ne pousse jusque-là au-delà du sol de l'arène (px : le chapeau d'un géant) */
const CLEAR_PAST = 34;

/** Un rond de l'île où rien ne pousse */
export interface Clearing {
  x: number;
  y: number;
  r: number;
}

/** Les ronds de cette île vidés de leur décor par le jeu */
export function islandClearings(id: string): readonly Clearing[] {
  const { x, y, radius } = MUSHROOM_GLADE;
  return id === "island1"
    ? [
        { x, y, r: radius + CLEAR_PAST },
        ...TINY_CLEARINGS,
        ...FROST_CLEARINGS,
        TREE_CLEARING,
        ...SANCTUARY_CLEARINGS,
        ...TREASURE_CLEARINGS,
        MUSEUM_CLEARING,
        WING_CLEARING,
      ]
    : [];
}

/** Les arènes de l'île, la clairière du roi comprise */
export function withMushroomGlade(arenas: readonly BossArena[]): BossArena[] {
  return arenas.some((arena) => arena.id === MUSHROOM_KING_ID)
    ? [...arenas]
    : [...arenas, MUSHROOM_GLADE];
}
