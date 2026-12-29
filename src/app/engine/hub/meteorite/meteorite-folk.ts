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
];

/** Les deux hôtes des défis (star-catalog.ts), chacun à côté de son départ */
export const HOSTS = [
  {
    id: "gontran-vertige",
    x: 23_522,
    y: 2584,
    // (tourné vers son départ)
    turn: -1.4,
    size: ADULT,
    look: NIGHT,
    name: "Gontran Vertige, guide d'altitude",
    nameEn: "Gontran Vertige, mountain guide",
    lines: [
      "Je connais chaque rocher par cœur. D'en bas.",
      "Le record est à ma grand-mère. Elle montait chercher du pain. Elle n'est jamais redescendue.",
      "Saute, puis resaute en l'air : tu passes par-dessus un rocher sur deux. Il paraît. Je ferme toujours les yeux.",
    ],
    linesEn: [
      "I know every single rock by heart. From down here.",
      "The record is my grandmother's. She went up for bread. She never came back down.",
      "Jump, then jump again in the air: you clear every other rock. So they say. I always shut my eyes.",
    ],
  },
  {
    id: "zelie-passoire",
    x: 23_440,
    y: 3022,
    turn: -2.2,
    size: CHILD,
    look: ROSE,
    name: "Zélie Passoire, cueilleuse d'éclats",
    nameEn: "Zélie Passoire, shard picker",
    lines: [
      "Je récolte les éclats avec une passoire. Le plus long, c'est d'attendre.",
      "Hier, un éclat m'est tombé dessus. J'ai eu le temps de goûter, puis de me pousser.",
      "Attrape-les en l'air, plusieurs d'un coup : ils valent plus. Par terre, ils boudent.",
    ],
    linesEn: [
      "I pick shards with a colander. The slow part is the waiting.",
      "A shard fell on me yesterday. I had time to eat my snack, then step aside.",
      "Catch them in the air, several in one go: they're worth more. On the ground, they sulk.",
    ],
  },
] as const;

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
export const meteoriteNpcs = (): IslandNpc[] => [
  BINOCLE_NPC,
  ...HOSTS.map(({ id, name, nameEn, x, y, size, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    head: 9.6 * size,
    view: [x - 20, y - 36] as [number, number],
    lines: [...lines],
    linesEn: [...linesEn],
  })),
];
