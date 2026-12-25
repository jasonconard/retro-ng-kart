import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { HOUSES } from "./brumevase-layout";

/** Les habitants : le villageois des îlots, à leurs couleurs ; un seul parle (hub-talk.ts) */
export interface Fisher {
  x: number;
  y: number;
  z: number;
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

const STALL = HOUSES.find((house) => house.id === "etal")!;

/** Mémé Vasouille, derrière son étal, au bord de la place */
export const FISHWIFE = {
  id: "meme-vasouille",
  x: STALL.x + 5,
  y: STALL.y + 3,
  z: STALL.floor,
  turn: 0,
  size: 1.3,
  look: look("#b5503c", "#8a3a2c", "#d8c07a", "#a8904e"),
  name: "Mémé Vasouille",
  nameEn: "Granny Siltwick",
  lines: [
    "Bienvenue à Brumevase. Ici, on ne perd jamais ses clés : on les pêche.",
    "Mon anguille est fraîche du matin. Je n'ai pas dit lequel.",
    "Le raccourci du sud ? Deux sauts, plein gaz. Les hésitants finissent en soupe.",
    "Le héron cache tout ce qui brille sur son îlot. Il faut flotter pour y aller. Lui, il s'en moque, il a des jambes.",
    "Le Grand Croâ, sur son rocher ? Une statue. Enfin, elle n'a pas bougé depuis hier.",
    "La lanterne verte guide les barques. On n'a jamais su où, mais elles y vont.",
  ],
  linesEn: [
    "Welcome to Brumevase. Nobody loses their keys here: we fish them out.",
    "My eel is fresh from this morning. I didn't say which one.",
    "The southern shortcut? Two jumps, full throttle. Ditherers end up in the soup.",
    "The heron hides anything shiny on its islet. You need to float to get there. The heron has legs.",
    "The Great Croak, up on his rock? A statue. Well, it hasn't moved since yesterday.",
    "The green lantern guides the boats. We never learned where, but off they go.",
  ],
} as const;

/** Les autres : ils pêchent, ils attendent, ils regardent passer les karts */
export const FISHERS: readonly Fisher[] = [
  // (sur le perron du passeur, puis devant la criée, à la fenêtre du nord, au levant)
  {
    x: 8035,
    y: 18_631,
    z: 29,
    turn: -2.2,
    size: 1.25,
    look: look("#3f6f8f", "#2d5069", "#8a6a3a", "#5f4726"),
  },
  {
    x: 8246,
    y: 18_710,
    z: 32,
    turn: 0.3,
    size: 1.35,
    look: look("#5d7a45", "#445a33", "#d8c07a", "#a8904e"),
  },
  {
    x: 8284,
    y: 18_556,
    z: 33,
    turn: -2.4,
    size: 0.85,
    look: look("#d9a53a", "#a87c26", "#b5503c", "#8a3a2c"),
  },
  {
    x: 8838,
    y: 18_621,
    z: 29,
    turn: 0.2,
    size: 1.25,
    look: look("#7a5a86", "#5b4265", "#5d6b70", "#434e52"),
  },
];

/** Avec les autres personnages de l'île */
export function brumevaseNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = FISHWIFE;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x + 24, y - 30],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
