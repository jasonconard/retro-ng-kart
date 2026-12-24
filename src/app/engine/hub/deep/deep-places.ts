import { RUIN_MODELS } from "./deep-ruins";
import { VILLAGE_MODELS } from "./deep-village";
import { WRECK_MODELS } from "./deep-wrecks";
import { DETAIL_MODELS } from "./deep-details";
import { FOLK_MODELS } from "./deep-folk";
import { DeepModel, LIFE_MODELS } from "./deep-models";
import { DeepGround } from "./deep-ground";
import type { DeepDecor } from "./deep-scatter";
import { CITY_MODELS } from "./city/city-models";
import { cityBuilt } from "./city/city-places";

/** Ce qui est bâti au fond, à la main : ruines, épaves, village (u, v : deep-layout.ts) */

export const DEEP_MODELS: Record<string, DeepModel> = {
  ...LIFE_MODELS,
  ...RUIN_MODELS,
  ...WRECK_MODELS,
  ...VILLAGE_MODELS,
  ...FOLK_MODELS,
  ...DETAIL_MODELS,
  ...CITY_MODELS,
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
  ["puits", 2318, 712, 0],
  ["amphore", 1890, 700, 0],
  ["amphore", 1896, 712, 70],
  ["amphore", 2072, 790, 0],
  ["amphore", 2310, 655, 30],
  ["amphore", 1745, 745, 200],
  // (la stèle dit : descends dans la fosse, au sud)
  ["stele", 1912, 790, 6],
  // Le chantier de la professeure ; la main du Dormeur, un peu plus loin que lui
  ["fouille", 1842, 908, 90],
  ["main", 1722, 912, 300],
  // LES ALGUES : la cloche du scaphandrier, son potager
  ["cloche", 985, 1000, 322],
  ["potager", 1028, 1046, 20],
  // LE CARREFOUR : le poteau aux cinq planches (posé vers l'est : elles visent leur
  // chemin), une stèle vers la fosse
  ["poteau", 1742, 1572, 90],
  ["stele", 1812, 1690, 19, 1.2],
  ["colonne-brisee", 1690, 1560, 0],
  ["statue", 1742, 1748, 180, 1.2],
  // LES ÉPAVES
  ["galion", 2780, 1310, 60],
  ["sous-marin", 3060, 1560, 250],
  ["avion", 2640, 1640, 140],
  ["barque", 2560, 1330, 30],
  ["barque", 3110, 1330, 200],
  ["barque", 2900, 1700, 100],
  ["ancre", 2752, 1562, 40, 1.6],
  ["ancre", 3010, 1240, 160, 1.2],
  ["conteneur", 3230, 1440, 20],
  ["conteneur", 3222, 1476, 75],
  ["conteneur", 2590, 1190, 110],
  ["vieux-kart", 2800, 1610, 30, 1.2],
  ["etal", 2708, 1514, 330],
  ["piano", 2742, 1392, 250],
  ["vaisselle", 2772, 1372, 30],
  ["vaisselle", 2806, 1340, 70],
  ["cartes", 3012, 1604, 0],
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
  // LA FOSSE : la baleine, la tête vers le passage caché ; devant elle, les seules
  // lueurs roses du fond, une piste jusqu'au rideau
  ["baleine", 1960, 2590, 90],
  ["stele", 2316, 2478, 48, 1.2],
  ["lueur-rose", 2142, 2602, 0, 1.1],
  ["lueur-rose", 2204, 2586, 0, 1.1],
  ["lueur-rose", 2264, 2600, 0, 1.2],
  ["lueur-rose", 2324, 2582, 0, 1.3],
  ["lueur-rose", 2402, 2542, 0, 1.5],
  ["lueur-rose", 2378, 2606, 0, 1.4],
  // (un rideau d'algues cache l'entrée du passage, des lueurs la trahissent)
  ["ruban-rouge", 2452, 2578, 0, 1.5],
  ["ruban-rouge", 2444, 2598, 0, 1.7],
  ["ruban-rouge", 2436, 2616, 0, 1.5],
  ["lueur-rose", 2482, 2616, 0, 0.8],
  ["lueur-rose", 2560, 2640, 0, 0.7],
  ["lueur-rose", 2690, 2668, 0, 0.7],
  ["lueur-rose", 2792, 2704, 0, 0.7],
  ["lueur-rose", 2890, 2816, 0, 0.7],
  // LE VILLAGE : la porte, la perle, les maisons en rond
  ["portail", 3016, 2838, 77],
  ["perle", 3130, 2862, 0],
  ["cuisine", 3190, 2750, 332],
  ["garage", 3218, 2900, 247],
  ["estrade", 3130, 2975, 180],
  ["conque", 3085, 2735, 20],
  ["conque", 3262, 2820, 288, 1.1],
  ["conque", 3035, 2975, 140, 0.9],
  ["eventaille", 3018, 2750, 45, 0.9],
  ["eventaille", 3205, 2990, 210],
  ["eventaille", 3075, 3050, 164, 0.8],
  ["conque", 3140, 2680, 357, 0.75],
  ["guirlande", 3090, 2800, 60],
  ["guirlande", 3185, 2820, 130],
  ["guirlande", 3060, 2945, 60],
  // (la terrasse de la cuisine, le linge du chef)
  ["terrasse", 3143, 2808, 0],
  ["terrasse", 3166, 2824, 40],
  ["terrasse", 3187, 2846, 90],
  ["linge", 3240, 2768, 310],
  ["lampion", 3050, 2805, 100],
  ["lampion", 3050, 2870, 80],
  ["lampion", 3165, 2915, 200],
  ["lampion", 3160, 2790, 320],
  // LE BOYAU de la grotte (grotto/) : une barque et une stèle avant le puits, puis des
  // lueurs jusqu'à la salle du fond
  ["barque", 2832, 248, 70],
  ["ancre", 2806, 362, 30, 1.2],
  ["stele", 2866, 372, 60, 1.2],
  ["lueur", 2896, 292, 0, 1.3],
  ["lueur", 2890, 356, 0, 1.1],
  ["lueur-rose", 2966, 344, 0, 1.4],
  ["lueur-rose", 3010, 452, 0, 0.9],
  ["lueur-rose", 3060, 440, 0, 0.8],
  ["lueur-rose", 3168, 452, 0, 0.9],
  ["lueur-rose", 3236, 412, 0, 1],
  ["lueur", 3282, 250, 0, 1.4],
  ["lueur", 3390, 318, 0, 1.2],
  ["lueur-rose", 3300, 222, 0, 1.5],
  ["lueur-rose", 3386, 232, 0, 1.2],
  ["corail", 3270, 300, 0, 1.4],
  ["cierge", 3400, 282, 0, 1.5],
  ["anemone", 3316, 340, 0, 1.5],
  ["amphore", 3372, 336, 40, 1.2],
];

/** Tout ce qui est bâti, posé sur le fond */
export function deepBuilt(ground: DeepGround): DeepDecor[] {
  const here = BUILT.map(([kind, u, v, way, scale = 1, up = 0]) => ({
    kind,
    u,
    v,
    z: ground.floorAt(u, v) + up,
    turn: wayTurn(way),
    scale,
    // (sa place, pas son rang : un voisin ajouté ne le repeint pas)
    seed: Math.round(u * 7 + v * 13),
  }));
  // (la Cité engloutie, tout autour du temple : city/city-places.ts)
  return [...here, ...cityBuilt(ground)];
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
