import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { onMap } from "./cargo-layout";

/** L'équipage du Pélican : tout le monde va bien ; la commandante parle (hub-talk.ts) */
interface Hand {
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
const at = (u: number, v: number) => {
  const [x, y] = onMap(u, v);
  return { x, y };
};

export const CAPTAIN = {
  id: "commandante-hublot",
  ...at(82, -92),
  turn: -1.2,
  size: ADULT,
  look: look("#2f4d7a", "#213757", "#f2efe2", "#cfc9b4"),
  name: "Commandante Hublot",
  nameEn: "Captain Hublot",
  lines: [
    "Bienvenue à bord ! Enfin, à côté. Tout le monde va bien : nous transportions quarante tonnes d'oreillers.",
    "Ce n'est pas un accident, c'est un atterrissage avec beaucoup de caractère.",
    "Entrez par la cassure, traversez la soute, sortez par la porte arrière. L'embarquement est permanent.",
    "Six colis sont tombés avant nous. Ils pendent aux arbres sous leurs parachutes, et la nuit leur lampe clignote.",
    "Le sixième flotte au bout de l'aile couchée. Il faut la prendre de la pointe, avec de l'élan. Beaucoup d'élan.",
    "La boîte noire ? Un crabe l'a emportée dans son trou, près du nez. Il faudrait être minuscule pour la lui reprendre.",
  ],
  linesEn: [
    "Welcome aboard! Well, beside it. Everyone is fine: we were carrying forty tonnes of pillows.",
    "This wasn't a crash. It was a landing with a great deal of character.",
    "Go in through the break, cross the hold, leave by the rear door. Boarding is permanent.",
    "Six parcels fell out before we did. They hang from the trees under their parachutes, and their lamps blink at night.",
    "The sixth one floats off the end of the fallen wing. Take it from the tip, with a run-up. A long run-up.",
    "The black box? A crab dragged it down its hole, by the nose. You would have to be tiny to get it back.",
  ],
} as const;

export const CREW: readonly Hand[] = [
  CAPTAIN,
  // Le copilote et le mécanicien au feu, la chargeuse qui compte ses caisses, le mousse
  {
    ...at(52, -126),
    turn: 2.4,
    size: ADULT,
    look: look("#e67d20", "#b45c12", "#363d44", "#22282d"),
  },
  {
    ...at(36, -106),
    turn: -1.7,
    size: ADULT,
    look: look("#7d8f63", "#5f6f49", "#f1c234", "#c79a1e"),
  },
  {
    ...at(-104, 48),
    turn: 0.4,
    size: ADULT,
    look: look("#c94f4a", "#96352f", "#f2efe2", "#cfc9b4"),
  },
  {
    ...at(-22, -188),
    turn: 0.6,
    size: CHILD,
    look: look("#4c8fc4", "#35698f", "#e67d20", "#b45c12"),
  },
];

/** Avec les autres personnages de l'île */
export function cargoNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = CAPTAIN;
  const [vx, vy] = onMap(112, -84);
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [vx, vy],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
