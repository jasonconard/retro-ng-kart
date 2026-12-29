import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";

/** Les gens du cratère : en manteau de nuit ; un seul parle pour l'instant */
export interface Watcher {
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
const LILAC = look("#7b5bb5", "#5c4290", "#f0d48a", "#c8a85c");
const NIGHT = look("#33407f", "#252f61", "#a8e0f0", "#7db8cb");
const ROSE = look("#b75c8e", "#8d4069", "#efe3cc", "#cbbd9f");

/** Barnabé Binocle, à l'entrée de la terrasse */
export const BINOCLE = {
  id: "astronome-binocle",
  x: 23_528,
  y: 2664,
  turn: 0.6,
  size: ADULT,
  look: LILAC,
  name: "Barnabé Binocle, compteur d'étoiles",
  nameEn: "Barnabé Binocle, star counter",
  lines: [
    "Quatre mille deux cent... Ah, un visiteur. Je recommence. Une.",
    "Elle est tombée un mardi. Depuis, autour d'elle, plus rien ne pèse grand-chose.",
    "Saute : tu verras. En l'air, ton volant et tes pédales marchent encore. Freine pour te poser, et resaute si tu tombes.",
    "De rocher en rocher, on monte jusqu'à son cœur. Tomber ne fait pas mal. On a le temps d'y penser.",
    "Ma soupe a quitté l'assiette lundi. Elle devrait repasser vers vingt heures.",
  ],
  linesEn: [
    "Four thousand two hundred and... Oh, a visitor. Starting again. One.",
    "It fell on a Tuesday. Nothing around it has weighed much since.",
    "Jump and you'll see. Up there your wheel and pedals still work. Brake to land, and jump again if you fall.",
    "Rock by rock, you can climb right up to its heart. Falling doesn't hurt. You get time to think about it.",
    "My soup left its plate on Monday. It should be back round about eight.",
  ],
} as const;

export const WATCHERS: readonly Watcher[] = [
  { x: 23_300, y: 2582, turn: -1.2, size: ADULT, look: NIGHT },
  { x: 23_306, y: 2592, turn: -0.6, size: CHILD, look: ROSE },
  { x: 23_250, y: 2600, turn: 2.4, size: ADULT, look: ROSE },
  { x: 23_326, y: 2562, turn: 0.4, size: CHILD, look: LILAC },
  { x: 23_292, y: 2774, turn: 1.4, size: ADULT, look: LILAC },
  { x: 23_560, y: 2592, turn: 3, size: ADULT, look: NIGHT },
];

export function meteoriteNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = BINOCLE;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x - 20, y - 36],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
