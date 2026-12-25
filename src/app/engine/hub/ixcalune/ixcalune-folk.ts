import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT } from "../village/village-folk";
import { IXCALUNE, TABLE, WELL } from "./ixcalune-layout";

/** Les archéologues d'Ixcalune ; leur professeure seule parle (hub-talk.ts) */
export interface Digger {
  x: number;
  y: number;
  /** Où il regarde (rad, monde : 0 vers le nord, + vers l'ouest) */
  turn: number;
  size: number;
  look: VillagerLook;
}

const look = (
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string
): VillagerLook => ({ tunic, tunicDark, hat, hatDark });

/** La professeure Truelle, à sa table, le temple dans le dos de ses visiteurs */
export const PROFESSOR = {
  id: "professeure-truelle",
  name: "Professeure Truelle",
  nameEn: "Professor Trowel",
  x: TABLE.x + 2,
  y: TABLE.y + 13,
  turn: 0.25,
  size: ADULT,
  look: look("#c9a86a", "#9a7d48", "#e8dcc0", "#b8a886"),
  lines: [
    "Bienvenue à Ixcalune ! Mille ans d'oubli, et la première visite arrive en kart. Je note tout.",
    "Les rampes tournent toujours dans le même sens. Les anciens détestaient les demi-tours.",
    "Tout en haut, un tremplin de pierre plein sud. Le texte dit : « Qui freine n'est pas digne du Soleil. »",
    "Le Disque du Soleil, au sud ? Personne n'a jamais sauté assez loin. Personne n'avait de kart, remarquez.",
    "La grande tête à l'ouest a la bouche ouverte. J'y ai perdu ma plus petite truelle. Il faudrait être minuscule.",
    "La Tour des Astres se grimpe à la griffe. Mon assistant a essayé à l'ongle. Il va mieux.",
    "Le puits sacré exauce les vœux. J'ai demandé des subventions. J'ai eu une grenouille.",
  ],
  linesEn: [
    "Welcome to Ixcalune! Lost for a thousand years, and the first visitor comes by kart. I'm writing this down.",
    "The ramps always turn the same way. The ancients hated U-turns.",
    'At the very top, a stone ramp points due south. The text says: "Who brakes is not worthy of the Sun."',
    "The Sun Disc, to the south? Nobody ever jumped that far. Mind you, nobody had a kart.",
    "The big head to the west has its mouth open. I lost my smallest trowel in there. You'd have to be tiny.",
    "The Tower of Stars takes claws to climb. My assistant tried fingernails. He's recovering.",
    "The sacred well grants wishes. I asked for funding. I got a frog.",
  ],
} as const;

export const DIGGERS: readonly Digger[] = [
  PROFESSOR,
  // (un carré de fouille chacun)
  {
    x: 20_522,
    y: 10_577,
    turn: Math.PI,
    size: ADULT,
    look: look("#5d7f6a", "#43604f", "#d8c07a", "#a8904e"),
  },
  {
    x: 20_519,
    y: 10_722,
    turn: 1.3,
    size: ADULT * 1.05,
    look: look("#a65a43", "#7c4131", "#e8dcc0", "#b8a886"),
  },
  // (celui qui attend son vœu, au bord du puits)
  {
    x: WELL.x + 112,
    y: WELL.y + 26,
    turn: 1.35,
    size: ADULT,
    look: look("#4f6f94", "#38506c", "#d8c07a", "#a8904e"),
  },
  // (il mesure la première marche)
  {
    x: IXCALUNE.x + 40,
    y: IXCALUNE.y - 392,
    turn: Math.PI - 0.3,
    size: ADULT * 0.95,
    look: look("#7a5a86", "#5b4265", "#5d6b70", "#434e52"),
  },
];

/** Avec les autres personnages de l'île */
export function ixcaluneNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = PROFESSOR;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x + 12, y - 32],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
