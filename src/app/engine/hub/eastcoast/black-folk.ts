import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { HUTS } from "./black-layout";

/** Les gens de la Côte noire : la gardienne du phare parle (hub-talk.ts), les autres pêchent */
interface Hand {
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

export const KEEPER = {
  id: "escarbille",
  x: 26_494,
  y: 4722,
  z: 10,
  turn: 1.75,
  size: ADULT,
  look: look("#b5452c", "#82301e", "#3a3636", "#242222"),
  name: "Escarbille",
  nameEn: "Cinder",
  lines: [
    "Le Phare de Suie n'a jamais eu besoin d'huile : la lave monte toute seule. Il suffit de lui dire bonsoir.",
    "On me demande souvent si le sable est propre. Il est noir. Ça ne répond pas à la question, mais il est noir.",
    "Les geysers préviennent toujours : ils font des bulles, puis ils ronflent. Après, c'est vous qui volez.",
    "Posez-vous sur celui du sentier, le nez vers l'Orgue, et attendez. En haut, quelqu'un a oublié un magot.",
    "Les bassins ? Trente-neuf degrés toute l'année. Les phoques ont demandé un abonnement.",
    "Le sentier fait le tour du volcan : Roc-Vigie au sud, les pêcheurs du nord de l'autre côté.",
  ],
  linesEn: [
    "The Soot Lighthouse never needed oil: the lava comes up by itself. You just have to wish it good evening.",
    "People often ask me if the sand is clean. It is black. That doesn't answer the question, but it is black.",
    "The geysers always warn you: they bubble, then they snore. After that, you are the one flying.",
    "Settle on the one by the trail, nose toward the Organ, and wait. Someone left a hoard up there.",
    "The pools? Thirty-nine degrees all year round. The seals have asked for a season ticket.",
    "The trail goes round the volcano: Roc-Vigie to the south, the northern fishermen on the other side.",
  ],
} as const;

const [north, middle] = HUTS;
export const FISHERS: readonly Hand[] = [
  KEEPER,
  {
    x: north[0] + 24,
    y: north[1] + 4,
    z: north[2],
    turn: -1.5,
    size: ADULT,
    look: look("#4c6f8f", "#34506a", "#d8c07a", "#a8904e"),
  },
  {
    x: middle[0] + 22,
    y: middle[1] - 8,
    z: middle[2],
    turn: -2.2,
    size: CHILD,
    look: look("#e8b63f", "#b0852a", "#4c6f8f", "#34506a"),
  },
];

/** Avec les autres personnages de l'île */
export function blackNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = KEEPER;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x - 26, y + 12],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
