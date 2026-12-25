import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { CABINS, CANOPY_LEVEL, type Cabin, onMap } from "./canopy-layout";

/** Les gens de Hautebranche : le sonneur parle, au pied de la spirale ; les autres au balcon */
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

const [RX, RY] = onMap(-112, 158);
export const RINGER = {
  id: "barnabe-hautebranche",
  x: RX,
  y: RY,
  z: CANOPY_LEVEL,
  turn: -0.5,
  size: ADULT,
  look: look("#4f7a4a", "#365634", "#d98f3a", "#a86a24"),
  name: "Barnabé, sonneur de Hautebranche",
  nameEn: "Barnabé, bell-ringer of Highbough",
  lines: [
    "Bienvenue à Hautebranche ! En bas, c'est la forêt. En haut, c'est la forêt aussi, mais avec des voisins.",
    "Montez par la spirale, un tour et demi. Les pressés arrivent en haut décoiffés, les autres arrivent en haut.",
    "Sept cloches pendent au-dessus des passerelles. Passez dessous : si les sept sonnent avant que la première se taise, le Grand Hibou vous doit quelque chose.",
    "Commencez où vous voulez, mais gardez le toboggan pour la fin. On n'a jamais vu personne le regretter.",
    "Le Grand Hibou a deux visages. Comme ça, il ne tourne le dos à personne. C'est de la politesse.",
    "L'écureuil a caché sa réserve derrière la spirale, au nord-ouest. L'entrée est à sa taille, pas à la vôtre.",
  ],
  linesEn: [
    "Welcome to Highbough! Down here is the forest. Up there is the forest too, but with neighbours.",
    "Go up the spiral, one turn and a half. Those in a hurry reach the top dishevelled, the others reach the top.",
    "Seven bells hang over the walkways. Drive under them: if all seven ring before the first one falls silent, the Great Owl owes you something.",
    "Start wherever you like, but keep the slide for last. Nobody has ever been seen regretting it.",
    "The Great Owl has two faces. That way it never turns its back on anyone. It is only polite.",
    "The squirrel hid its hoard behind the spiral, to the north-west. The door is its size, not yours.",
  ],
} as const;

/** Sur le balcon d'une cabane, du côté de la passerelle, à `side` px de son milieu */
const porch = (n: number, side: number, turned = 0) => {
  const { x, y, z, r, to } = CABINS[n] as Cabin;
  const out = r + 3.4;
  return {
    x: x + to[0] * out - to[1] * side,
    y: y + to[1] * out + to[0] * side,
    z,
    turn: Math.atan2(-to[0], -to[1]) + turned,
  };
};
export const VILLAGERS: readonly Hand[] = [
  RINGER,
  {
    ...porch(0, 9, 0.4),
    size: ADULT,
    look: look("#b5573a", "#823b26", "#e6d2a0", "#b89f6a"),
  },
  {
    ...porch(1, -10, -0.3),
    size: ADULT,
    look: look("#5b7fa8", "#40597a", "#7a5232", "#573a22"),
  },
  {
    ...porch(1, 8, 0.7),
    size: CHILD,
    look: look("#e6b13a", "#b3852a", "#c94f4a", "#96352f"),
  },
  {
    ...porch(3, -8, 0.2),
    size: ADULT,
    look: look("#8a5f9a", "#63436f", "#4f7a4a", "#365634"),
  },
  {
    ...porch(5, 8, -0.5),
    size: ADULT,
    look: look("#6f9c48", "#527a38", "#e6d2a0", "#b89f6a"),
  },
  {
    ...porch(6, 9, 0.3),
    size: CHILD,
    look: look("#c94f4a", "#96352f", "#5b7fa8", "#40597a"),
  },
];

/** Avec les autres personnages de l'île */
export function canopyNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = RINGER;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x + 18, y - 22],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
