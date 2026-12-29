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
  x: 23_439,
  y: 2690,
  turn: 0.6,
  size: ADULT,
  look: LILAC,
  name: "Barnabé Binocle, compteur d'étoiles",
  nameEn: "Barnabé Binocle, star counter",
  lines: [
    "Quatre mille deux cent... Ah, un visiteur. Je recommence. Une.",
    "Elle est tombée un mardi. Depuis, autour d'elle, plus rien ne pèse grand-chose.",
    "Saute : tu verras. En l'air, ton volant et tes pédales marchent encore. Freine pour te poser, et resaute si tu tombes.",
    "De rocher en rocher, on monte jusqu'au dernier, tout en haut. Arrête-toi dessus, lâche tout : elle te crache dans les étoiles.",
    "Ma soupe a quitté l'assiette lundi. Elle devrait repasser vers vingt heures.",
  ],
  linesEn: [
    "Four thousand two hundred and... Oh, a visitor. Starting again. One.",
    "It fell on a Tuesday. Nothing around it has weighed much since.",
    "Jump and you'll see. Up there your wheel and pedals still work. Brake to land, and jump again if you fall.",
    "Climb rock by rock to the very top one. Stop on it, let go of everything, and it spits you up to the stars.",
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

/** Un seul, partagé : quand il s'envole avec sa soupe, sa bulle le suit (meteorite.ts) */
export const BINOCLE_NPC: IslandNpc = {
  id: BINOCLE.id,
  name: BINOCLE.name,
  nameEn: BINOCLE.nameEn,
  x: BINOCLE.x,
  y: BINOCLE.y,
  head: 9.6 * BINOCLE.size,
  view: [BINOCLE.x - 20, BINOCLE.y - 36],
  lines: [...BINOCLE.lines],
  linesEn: [...BINOCLE.linesEn],
};
export const meteoriteNpcs = (): IslandNpc[] => [BINOCLE_NPC];
