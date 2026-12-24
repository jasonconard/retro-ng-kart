import { TEMPLE_TOP, RUIN_MODELS } from "./deep-ruins";
import { VILLAGE_MODELS } from "./deep-village";
import { WRECK_MODELS } from "./deep-wrecks";
import { FOLK_MODELS } from "./deep-folk";
import { DeepModel, LIFE_MODELS } from "./deep-models";
import { DeepGround } from "./deep-ground";
import type { DeepDecor } from "./deep-scatter";

/** Ce qui est bâti au fond, à la main : ruines, épaves, village (u, v : deep-layout.ts) */

export const DEEP_MODELS: Record<string, DeepModel> = {
  ...LIFE_MODELS,
  ...RUIN_MODELS,
  ...WRECK_MODELS,
  ...VILLAGE_MODELS,
  ...FOLK_MODELS,
};

/** Posé : son modèle, où, tourné vers (degrés de la carte : 0 sud, 90 est, 180 nord) */
type Built = readonly [
  kind: string,
  u: number,
  v: number,
  way: number,
  scale?: number,
  /** Au-dessus du fond, ou une hauteur à lui (`at`) */
  up?: number,
];

/** L'avant d'un modèle (+x) tourné vers un cap de la carte */
export const wayTurn = (way: number) => ((way - 90) * Math.PI) / 180;

const BUILT: readonly Built[] = [
  // LES RUINES : le temple regarde l'allée, au sud ; l'autel est au nord
  ["temple", 1980, 560, 90],
  ["mosaique", 1980, 860, 90],
  ...[700, 745, 960].flatMap((v): Built[] => [
    [v === 745 ? "colonne-brisee" : "colonne", 1930, v, 0],
    [v === 960 ? "colonne-brisee" : "colonne", 2030, v, 40],
  ]),
  ["statue", 1938, 655, 0],
  ["statue", 2022, 655, 0],
  ["statue", 1870, 830, 90],
  ["statue", 2092, 880, 270],
  ["porte", 1900, 1075, 245],
  ["porte", 2225, 800, 200],
  ["visage", 1660, 860, 100],
  ["mur", 1745, 640, 60],
  ["mur", 1800, 990, 20],
  ["mur", 2230, 545, 130],
  ["mur", 2290, 980, 160],
  ["puits", 2380, 700, 0],
  ["amphore", 1890, 700, 0],
  ["amphore", 1896, 712, 70],
  ["amphore", 2072, 790, 0],
  ["amphore", 2310, 655, 30],
  ["amphore", 1745, 745, 200],
  // (la stèle dit : descends dans la fosse, à l'est)
  ["stele", 1912, 790, 90],
  // LE CARREFOUR : une stèle vers la fosse
  ["stele", 1812, 1690, 0, 1.2],
  ["colonne-brisee", 1690, 1560, 0],
  ["statue", 1700, 1690, 45, 1.2],
  // LES ÉPAVES
  ["galion", 2780, 1310, 60],
  ["sous-marin", 3060, 1560, 250],
  ["avion", 2640, 1640, 140],
  ["barque", 2560, 1330, 30],
  ["barque", 3110, 1330, 200],
  ["barque", 2900, 1700, 100],
  ["ancre", 2700, 1480, 40, 1.6],
  ["ancre", 3010, 1240, 160, 1.2],
  ["conteneur", 3230, 1440, 20],
  ["conteneur", 3222, 1476, 75],
  ["conteneur", 2590, 1190, 110],
  ["vieux-kart", 2800, 1610, 30, 1.2],
  ["butin", 2834, 1303, 0],
  ["butin", 2846, 1284, 0, 0.7],
  ...(
    [
      [2700, 1390],
      [2712, 1398],
      [2850, 1240],
      [2990, 1500],
      [2650, 1270],
      [3150, 1600],
      [2925, 1330],
    ] as const
  ).map(([u, v], k): Built => [k % 3 ? "tonneau" : "caisse", u, v, k * 50]),
  // LA FOSSE : la baleine, la tête vers le passage caché
  ["baleine", 1960, 2590, 65],
  ["stele", 2316, 2478, 65, 1.2],
  ["lueur", 2402, 2542, 0, 1.5],
  ["lueur", 2378, 2606, 0, 1.4],
  // (un rideau d'algues cache l'entrée du passage, des lueurs la trahissent)
  ["ruban", 2452, 2578, 0, 1.5],
  ["ruban", 2444, 2598, 0, 1.7],
  ["ruban", 2436, 2616, 0, 1.5],
  ["lueur", 2560, 2640, 0, 0.7],
  ["lueur", 2690, 2668, 0, 0.7],
  ["lueur", 2792, 2704, 0, 0.7],
  ["lueur", 2890, 2816, 0, 0.7],
  // LE VILLAGE : la porte, la perle, les maisons en rond
  ["portail", 3016, 2838, 105],
  ["perle", 3130, 2862, 0],
  ["cuisine", 3190, 2750, 235],
  ["garage", 3218, 2900, 290],
  ["estrade", 3130, 2975, 185],
  ["conque", 3085, 2735, 10],
  ["conque", 3262, 2820, 280, 1.1],
  ["conque", 3035, 2975, 150, 0.9],
  ["eventaille", 3018, 2750, 40, 0.9],
  ["eventaille", 3205, 2990, 215],
  ["eventaille", 3075, 3050, 175, 0.8],
  ["conque", 3140, 2680, 0, 0.75],
  ["guirlande", 3090, 2800, 60],
  ["guirlande", 3185, 2820, 130],
  ["guirlande", 3060, 2945, 60],
  ["lampion", 3050, 2805, 100],
  ["lampion", 3050, 2870, 80],
  ["lampion", 3165, 2915, 200],
  ["lampion", 3160, 2790, 320],
];

/** Tout ce qui est bâti, posé sur le fond */
export function deepBuilt(ground: DeepGround): DeepDecor[] {
  return BUILT.map(([kind, u, v, way, scale = 1, up = 0], k) => ({
    kind,
    u,
    v,
    z: ground.floorAt(u, v) + up,
    turn: wayTurn(way),
    scale,
    seed: 5000 + k,
  }));
}

/** Pour le semis : la place que prend un bâti (px) */
export function builtRoom(kind: string): number {
  const solids = DEEP_MODELS[kind]?.solids ?? [];
  let r = 14;
  for (const one of solids) {
    r = Math.max(r, Math.hypot(one.x, one.y) + one.r * 0.8 + 6);
  }
  return kind === "mosaique" ? 86 : r;
}

/** Les décors pleins d'un modèle posé, dans le registre du fond */
export function addSolids(ground: DeepGround, decor: DeepDecor) {
  const cos = Math.cos(decor.turn);
  const sin = Math.sin(decor.turn);
  const s = decor.scale;
  for (const one of DEEP_MODELS[decor.kind]?.solids ?? []) {
    const x = (one.x * cos - one.y * sin) * s;
    const y = (one.x * sin + one.y * cos) * s;
    ground.add({
      u: decor.u + x,
      v: decor.v - y,
      r: one.r * s,
      z0: decor.z + one.z0 * s,
      z1: decor.z + one.z1 * s,
      ...(one.box
        ? { box: [one.box[0] * s, one.box[1] * s, one.box[2] + decor.turn] }
        : {}),
    });
  }
}

/** L'autel du temple : son dessus, où est son coffre */
export const ALTAR_UP = TEMPLE_TOP;
