import type { ClimbWall } from "./climber";
import { CANYON_WALLS } from "../canyon/canyon-layout";
import { FROG_ROCK } from "../brumevase/brumevase-layout";
import { STAR_TOWER } from "../ixcalune/ixcalune-layout";
import { SACRED_ROCK } from "../torii/torii-layout";
import { GROTTO_WALLS } from "../grotto/grotto-layout";
import { TREASURE_WALLS } from "../treasures/hideouts";
import { CLIMB_SITES, siteWalls } from "./climb-sites";

/**
 * Où l'on grimpe sur la grande île : les parois marquées et leurs trésors. De simples
 * données (px de la carte, hauteurs en px au-dessus de la mer) : une ligne de plus ici
 * suffit, tout le reste suit (la conduite : climber.ts ; le sol et les murs du rocher :
 * hub-tunnels.ts `crags` ; le dessin : climb-view.ts ; la trouvaille : climb.service.ts).
 *
 * Pour placer une paroi : (x, y) est le milieu de son PIED, `way` le cap d'un kart qui
 * fonce droit dedans (degrés : 0 vers le sud, 90 vers l'est, 180 vers le nord, 270 vers
 * l'ouest), `base` le sol à cet endroit, `height` sa hauteur (60 à 220). Son rocher
 * commence au pied et s'étend de `depth` px derrière elle, `rock` px de large (au moins
 * 24 de plus que la bande) : son dessus est plat et on y roule, ses autres côtés sont des
 * murs. Devant le pied : 40 px à peu près plats, sans arbre ni route. Du dessus on peut
 * toujours redescendre (par la paroi, ou en sautant : on retombe sans dommage) : ne pas
 * coller deux rochers à moins de 30 px l'un de l'autre, ni au bord de la lave.
 *
 * Les lieux entiers qu'on n'atteint qu'en grimpant (plusieurs replats, un abri, des
 * habitants) sont dans climb-sites.ts : leurs parois s'ajoutent ici.
 */
export const CLIMB_WALLS: readonly ClimbWall[] = [
  // (sous la tour de guet des Cimes, au bord du sentier : la première)
  {
    id: "griffes-cimes",
    x: 20_820,
    y: 4550,
    way: 270,
    base: 217.6,
    height: 96,
    width: 46,
    rock: 96,
    depth: 84,
    look: "glace",
    treasure: { coins: 80, name: "Le nid tombé" },
  },
  ...CLIMB_SITES.flatMap(siteWalls),
  ...CANYON_WALLS,
  ...GROTTO_WALLS,
  FROG_ROCK,
  STAR_TOWER,
  SACRED_ROCK,
  ...TREASURE_WALLS,
];
