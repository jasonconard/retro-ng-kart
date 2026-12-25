import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";

/** Les nomades : le villageois de l'île, en étoffes du désert ; une seule parle (hub-talk.ts) */
export interface Nomad {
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

const INDIGO = look("#2f4f8f", "#223a6c", "#3f66ad", "#2a477f");
const SAFFRON = look("#d98a2b", "#a8661c", "#f0e2c0", "#cdb98c");
const ROSE = look("#b8476a", "#86304b", "#e9c26a", "#b8923f");
const CREAM = look("#e9dcc0", "#c4b28c", "#8f3b34", "#6c2a25");

/** Zohra, la veilleuse du dormeur, à côté du feu, sur la piste */
export const ZOHRA = {
  id: "veilleuse-zohra",
  x: 17_566,
  y: 13_838,
  turn: Math.PI,
  size: ADULT,
  look: ROSE,
  name: "Zohra la Veilleuse",
  nameEn: "Zohra the Watcher",
  lines: [
    "Moins fort. Il dort depuis mille ans, et il est grognon le matin.",
    "Tu peux rouler sur son dos : prends-le par la queue ou par le museau. Il croit que ce sont des puces.",
    "La ligne des caravanes, au sud : cinq dunes, cinq sauts entre les fanions, vers l'est, sans en manquer un. Fais-la d'affilée et il ouvrira un œil.",
    "Les lanternes sur ses flancs, c'est nous. Avant, on lui rentrait dedans la nuit.",
    "Il souffle par le nez. Le sable part, le sable revient. Mon thé aussi, malheureusement.",
    "Ma gerboise a creusé son terrier au pied de sa première bosse. Elle y range ce qui tombe des caravanes. Il faut être minuscule pour y entrer.",
  ],
  linesEn: [
    "Quieter. He's been asleep for a thousand years, and he's grumpy in the morning.",
    "You can drive on his back: take him by the tail or by the snout. He thinks it's fleas.",
    "The caravan line, to the south: five dunes, five jumps between the pennants, heading east, without missing one. Do it in one go and he'll open an eye.",
    "The lanterns on his sides are ours. Before that, we kept bumping into him at night.",
    "He breathes through his nose. The sand goes out, the sand comes back. So does my tea, sadly.",
    "My jerboa dug her burrow at the foot of his first hump. She keeps what falls off the caravans in it. You have to be tiny to get in.",
  ],
} as const;

/** Ceux du campement, ceux qui regardent sauter les karts */
export const NOMADS: readonly Nomad[] = [
  { x: 17_610, y: 13_834, turn: 0.6, size: ADULT, look: INDIGO },
  { x: 17_576, y: 13_790, turn: 2.8, size: ADULT, look: SAFFRON },
  { x: 17_620, y: 13_790, turn: -2.3, size: CHILD, look: CREAM },
  { x: 17_646, y: 13_828, turn: 1.4, size: ADULT, look: CREAM },
  { x: 17_706, y: 13_872, turn: -1.1, size: ADULT, look: INDIGO },
  { x: 17_521, y: 14_268, turn: Math.PI, size: ADULT, look: SAFFRON },
  { x: 17_535, y: 14_272, turn: Math.PI - 0.3, size: CHILD, look: ROSE },
  { x: 17_751, y: 14_476, turn: 0.2, size: ADULT, look: INDIGO },
];

/** Avec les autres personnages de l'île */
export function sandwormNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = ZOHRA;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x - 16, y + 36],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
