import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";

/** Les gens de l'observatoire : en manteau de nuit ; un seul parle pour l'instant */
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
    "Les anneaux tournent pour de vrai. Monte par la rampe au bout de la piste, laisse-toi emporter, et prends la rampe suivante quand elle passe.",
    "D'en haut, la descente te ramène au grand télescope. On peut aussi tomber. C'est plus court.",
    "J'ai découvert une planète à pois ! Rouge, à pois noirs. Elle marche sur ma lentille.",
    "Au bout du monde, ils ont une coupole. Nous, on a des cristaux. Et il pleut dedans pareil.",
  ],
  linesEn: [
    "Four thousand two hundred and... Oh, a visitor. Starting again. One.",
    "The rings really do turn. Take the ramp at the end of the track, let them carry you, and take the next ramp as it goes by.",
    "From the top, the way down takes you back to the big telescope. You can also fall. It's shorter.",
    "I've discovered a spotted planet! Red, with black spots. It's walking across my lens.",
    "At the end of the world they've got a dome. We've got crystals. It rains in just the same.",
  ],
} as const;

export const WATCHERS: readonly Watcher[] = [
  { x: 23_300, y: 2582, turn: -1.2, size: ADULT, look: NIGHT },
  { x: 23_306, y: 2592, turn: -0.6, size: CHILD, look: ROSE },
  { x: 23_250, y: 2600, turn: 2.4, size: ADULT, look: ROSE },
  { x: 23_326, y: 2562, turn: 0.4, size: CHILD, look: LILAC },
  { x: 23_292, y: 2774, turn: 1.4, size: ADULT, look: LILAC },
  { x: 23_926, y: 2614, turn: -1.1, size: ADULT, look: NIGHT },
  { x: 23_918, y: 2622, turn: -0.9, size: CHILD, look: ROSE },
  { x: 23_942, y: 3052, turn: -2, size: ADULT, look: ROSE },
  { x: 23_560, y: 2592, turn: 3, size: ADULT, look: NIGHT },
];

export function observatoryNpcs(): IslandNpc[] {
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
