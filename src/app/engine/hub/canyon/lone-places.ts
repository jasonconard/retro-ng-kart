import { BEACH_TOP, GROTTO, GROTTO_DOOR } from "../grotto/grotto-layout";
import { IXCALUNE_PLACE } from "../ixcalune/ixcalune-layout";
import { CANYON_RIM } from "./canyon-layout";

/** Un lieu où `hubDebug.lieu` emmène : où poser le kart (x, y, hauteur, cap) */
export interface LonePlace {
  name: string;
  at: readonly [number, number, number, number];
  glide?: boolean;
  dive?: boolean;
  /** Ce qui est prêté, dit à la console */
  lent: string;
}

/** Les lieux d'essai, par leur nom court */
export const LONE_PLACES: Readonly<Record<string, LonePlace | undefined>> = {
  // (au bord du plateau, au-dessus du premier courant, le canyon devant)
  canyon: {
    name: "Le Grand Canyon des Vents",
    at: [22_700, 11_370, CANYON_RIM + 2, 207],
    glide: true,
    lent: "planeur et pneus à griffes prêtés",
  },
  // (en mer, les remous droit devant, le rocher et sa cascade derrière eux)
  grotte: {
    name: "La Grotte engloutie",
    at: [GROTTO_DOOR.sea.x + 60, GROTTO_DOOR.sea.y + 90, 0, 214],
    dive: true,
    lent: "plongée et pneus à griffes prêtés",
  },
  // (sur sa plage, sous la voûte, la paroi à griffes devant)
  caverne: {
    name: "La caverne de la Grotte engloutie",
    at: [GROTTO.x + 20, GROTTO.y + 78, BEACH_TOP + 2, 300],
    dive: true,
    lent: "plongée et pneus à griffes prêtés",
  },
  // (sur le sentier du nord, la porte et la vigie devant)
  brumevase: {
    name: "Les Pilotis de Brumevase",
    at: [8336, 18_290, 21, 5],
    lent: "pneus à griffes prêtés (hubDebug.amphibie() pour l'eau)",
  },
  // (au départ du premier trou, le plongeoir devant)
  // (à l'est de l'entrée de la piste : le ver en travers de la vue)
  dormeur: {
    name: "Le Grand Dormeur",
    at: [16_790, 14_372, 95, 90],
    lent: "hubDebug.rapetisser() pour le terrier de la gerboise",
  },
  golf: {
    name: "Le Golf des Géants",
    at: [7150, 9580, 62, 108],
    lent: "hubDebug.rapetisser() pour le trou de la taupe",
  },
  // (au bout de l'allée pavée, la première rampe de la pyramide devant)
  ixcalune: {
    name: "Ixcalune, la cité perdue",
    at: [IXCALUNE_PLACE.x - 32, IXCALUNE_PLACE.y - 16, 81, 90],
    lent: "pneus à griffes prêtés",
  },
  // (devant la cassure du nez, la passerelle de la soute dans l'axe)
  cargo: {
    name: "Le Pélican posé",
    at: [25_655, 10_710, 54, 296 - 180],
    lent: "hubDebug.rapetisser() pour le trou du crabe",
  },
  // (sur le sentier, au nord de l'arche du sud, le phare devant)
  noire: {
    name: "La Côte noire",
    at: [26_470, 4980, 20, 208],
    lent: "pneus à griffes prêtés",
  },
  // (sur le sentier, le Grand Hibou au-dessus, la spirale devant)
  perche: {
    name: "Hautebranche, le village perché",
    at: [13_420, 9426, 76, 270],
    lent: "hubDebug.rapetisser() pour le grenier de l'écureuil",
  },
  // (là où l'anneau touche terre, face au soleil ; la coupole à droite)
  planetaire: {
    name: "Le Grand Planétaire du Bout du Monde",
    at: [20_440, 1716, 112, 287],
    lent: "hubDebug.rapetisser() pour le trou du lièvre de Lune",
  },
  // (au bout du sentier du dojo, la rampe de l'ouest et le barrage devant)
  barrage: {
    name: "Le Grand Barrage des castors",
    at: [6782, 7612, 74, 108],
    lent: "hubDebug.rapetisser() pour le garde-manger de la berge",
  },
  // (au bout des sentiers, sous la pelle, la rampe devant)
  plage: {
    name: "La Plage du Château de sable",
    at: [17_080, 18_640, 10, 37],
    lent: "hubDebug.rapetisser() pour le grand coquillage",
  },
  // (au bout du sentier du nord, le chef en face)
  grenouilles: {
    name: "Le Grand Orchestre des Grenouilles",
    at: [12_640, 14_322, 20, 38],
    lent: "hubDebug.rapetisser() pour l'étui de la contrebasse",
  },
};
