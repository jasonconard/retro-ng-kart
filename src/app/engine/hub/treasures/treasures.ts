import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { Clearing } from "../boss/mushroom-glade";
import { GROTTO, caveFloor } from "../grotto/grotto-layout";
import type { AbilityId } from "../progression/abilities";
import { fromNook, nookFloor, nookOf } from "../progression/nooks";
import { TINY_WORLD } from "../progression/shrink";
import { PILLARS, PILLAR_CLEARINGS } from "./hideouts";

/**
 * LES TRÉSORS LÉGENDAIRES : un par zone de l'île. Un indice posé dans la zone (une stèle, une
 * affiche, un bout de carte, un habitant) dit où regarder ; la cachette demande une capacité,
 * et parfois une petite épreuve : des lampions à toucher, tous, avant qu'ils ne s'éteignent.
 * Trouvé, l'objet part au musée (museum/). De simples données (px de la carte, hauteurs en
 * px) ; la chasse : treasure-hunt.ts, les objets : treasure-models.ts. Pur.
 */

export type ClueKind = "stele" | "affiche" | "carte" | "habitant";

export interface Clue {
  kind: ClueKind;
  x: number;
  y: number;
  /** Le sol dessous (treasures.spec.ts le compare à l'île) */
  z: number;
  /** Il regarde de ce côté (degrés, comme un kart) */
  way: number;
  /** Qui parle, ou ce qu'on lit */
  from: string;
  fromEn: string;
}

/** Une épreuve : tous les lampions touchés en `time` s, dans l'ordre qu'on veut */
export interface Lights {
  look: "lampion" | "bouee" | "luciole";
  time: number;
  at: readonly (readonly [number, number, number])[];
}

export interface Treasure {
  id: CarnetRegionId;
  name: string;
  nameEn: string;
  needs: AbilityId;
  /** L'indice, le même sur place, au musée et dans le menu Progression */
  clueText: string;
  clueTextEn: string;
  clue: Clue;
  x: number;
  y: number;
  z: number;
  /** Le kart le prend d'aussi près, à cette hauteur près (px) */
  reach: number;
  tall: number;
  /** La taille de l'objet là-bas (1 : au musée) */
  size: number;
  /** Il n'existe qu'à la lumière de la lanterne spectrale */
  ghost?: true;
  lights?: Lights;
  /** Sous l'objet */
  stand: "socle" | "radeau" | "rien";
}

/** Des lampions en rond autour de l'objet */
const ring = (
  [x, y, z]: readonly [number, number, number],
  r: number,
  count: number,
  from: number
): [number, number, number][] =>
  Array.from({ length: count }, (_, k) => {
    const a = from + (k / count) * Math.PI * 2;
    return [
      Math.round(x + Math.cos(a) * r),
      Math.round(y + Math.sin(a) * r),
      z,
    ];
  });

/** Au fond d'un terrier, à l'échelle du kart rapetissé */
function inBurrow(id: string) {
  const nook = nookOf(id)!;
  const v = nook.path.at(-2)!.v - 1;
  const { x, y } = fromNook(nook, 0, v);
  return {
    x,
    y,
    z: nookFloor(nook, 0, v),
    reach: 7 * TINY_WORLD,
    tall: 8 * TINY_WORLD,
    size: 0.62 * TINY_WORLD,
    stand: "socle",
  } as const;
}

const onPillar = (id: string, away = 0) => {
  const { x, y, top } = PILLARS.find((one) => one.id === id)!;
  return { x: x - away, y, z: top, ...HAND } as const;
};
const HAND = { reach: 15, tall: 12, size: 1, stand: "socle" } as const;
const AFLOAT = { reach: 16, tall: 24, size: 1.15, stand: "radeau" } as const;

const LAKE = [8300, 13_508, 63.2] as const;
const OFFSHORE = [17_150, 19_440, 0] as const;
const GLADE = [9360, 16_320, 15] as const;
/** Derrière la chaloupe de la Grotte engloutie */
const COVE = [-32, 112] as const;

export const TREASURES: readonly Treasure[] = [
  {
    id: "ville",
    name: "La Cassette arc-en-ciel",
    nameEn: "The Rainbow Cassette",
    needs: "rapetisser",
    clueText:
      "Soirée secrète chez la Souris DJ ! Au pied des grues, tout à l'ouest des quais. Entrée réservée aux karts plus petits qu'une carotte.",
    clueTextEn:
      "Secret party at DJ Mouse's! At the foot of the cranes, at the west end of the docks. Only karts smaller than a carrot get in.",
    clue: {
      kind: "affiche",
      x: 1680,
      y: 8558,
      z: 5,
      way: 90,
      from: "Une affiche au coin décollé",
      fromEn: "A poster with a peeling corner",
    },
    ...inBurrow("cachette-ville"),
  },
  {
    id: "campagne",
    name: "La Gerbe de midi",
    nameEn: "The Noon Sheaf",
    needs: "amphibie",
    clueText:
      "Ma grand-mère a posé sa plus belle gerbe au milieu du lac. Trois lampions la gardent : touche-les tous avant qu'ils ne s'éteignent, et la cloche se lève.",
    clueTextEn:
      "My grandmother left her finest sheaf in the middle of the lake. Three lanterns guard it: touch them all before they go out, and the bell lifts.",
    clue: {
      kind: "habitant",
      x: 7848,
      y: 13_788,
      z: 68.5,
      way: 270,
      from: "Philémon Labarque",
      fromEn: "Philemon Rowe",
    },
    x: LAKE[0],
    y: LAKE[1],
    z: LAKE[2],
    ...AFLOAT,
    lights: { look: "lampion", time: 22, at: ring(LAKE, 120, 3, -0.5) },
  },
  {
    id: "sakura",
    name: "L'Éventail des mille pétales",
    nameEn: "The Fan of a Thousand Petals",
    needs: "lanterne",
    clueText:
      "Entre le ruisseau et les cerisiers, un rocher seul. Le jour, personne n'y monte. La nuit, une lumière pâle lui dessine un escalier.",
    clueTextEn:
      "Between the stream and the cherry trees, a rock stands alone. By day, nobody climbs it. By night, a pale light draws its stairs.",
    clue: {
      kind: "stele",
      x: 6418,
      y: 7828,
      z: 76.2,
      way: 45,
      from: "Une stèle sous les pétales",
      fromEn: "A stele under the petals",
    },
    ...onPillar("sakura", 12),
  },
  {
    id: "bambou",
    name: "La Flûte de jade",
    nameEn: "The Jade Flute",
    needs: "rapetisser",
    clueText:
      "Trois terriers dans la bambouseraie. Deux tournent le dos à la mer. Le panda qui joue de la flûte aime la regarder, en tout petit.",
    clueTextEn:
      "Three burrows in the bamboo grove. Two turn their backs to the sea. The panda who plays the flute likes to watch it, very small.",
    clue: {
      kind: "stele",
      x: 4008,
      y: 5219,
      z: 132,
      way: 0,
      from: "Une stèle au bord du sentier",
      fromEn: "A stele by the path",
    },
    ...inBurrow("cachette-bambou"),
  },
  {
    id: "nord",
    name: "Le Cor du premier hiver",
    nameEn: "The Horn of the First Winter",
    needs: "plongee",
    clueText:
      "Au large d'ici, un rocher crache une cascade sans avoir de rivière. Il est creux. On y entre par-dessous, et mon cor dort derrière la chaloupe.",
    clueTextEn:
      "Out at sea, a rock spits a waterfall without owning a river. It is hollow. You go in from below, and my horn sleeps behind the rowing boat.",
    clue: {
      kind: "habitant",
      x: 10_488,
      y: 1808,
      z: 23.3,
      way: 0,
      from: "Vieux Ragnar, ancien sonneur",
      fromEn: "Old Ragnar, retired horn blower",
    },
    x: GROTTO.x + COVE[0],
    y: GROTTO.y + COVE[1],
    z: caveFloor(...COVE),
    ...HAND,
  },
  {
    id: "toundra",
    name: "L'Œuf d'aurore",
    nameEn: "The Aurora Egg",
    needs: "crampons",
    clueText:
      "À l'est du cercle de pierres, une table de glace. Une langue gelée y monte. Tout le monde glisse dessus, sauf ce qui a des dents aux pneus.",
    clueTextEn:
      "East of the stone circle, a table of ice. A frozen tongue leads up to it. Everyone slides off, except tyres with teeth.",
    clue: {
      kind: "carte",
      x: 13_028,
      y: 5228,
      z: 110.8,
      way: 0,
      from: "Un bout de carte gelé",
      fromEn: "A frozen scrap of map",
    },
    x: 13_510,
    y: 5110,
    z: 205.7,
    ...HAND,
  },
  {
    id: "montagne",
    name: "La Couronne des cimes",
    nameEn: "The Crown of the Peaks",
    needs: "planeur",
    clueText:
      "Grand concours de vol ! Départ : le virage de la route gelée. Arrivée : le piton, droit au sud. Interdit de toucher le sol. Le gagnant garde la couronne.",
    clueTextEn:
      "Great flying contest! Start: the bend in the frozen road. Finish: the rock spire, due south. No touching the ground. The winner keeps the crown.",
    clue: {
      kind: "affiche",
      x: 17_744,
      y: 5560,
      z: 374.7,
      way: 90,
      from: "L'affiche d'un vieux concours",
      fromEn: "The poster of an old contest",
    },
    ...onPillar("montagne"),
  },
  {
    id: "volcan",
    name: "Le Cœur de braise",
    nameEn: "The Ember Heart",
    needs: "obsidienne",
    clueText:
      "La coulée se partage en deux. Un bras a des bornes et des visiteurs. L'autre n'a rien, et c'est là, où il s'arrête, que bat son cœur.",
    clueTextEn:
      "The lava flow splits in two. One arm has markers and visitors. The other has nothing, and there, where it ends, beats its heart.",
    clue: {
      kind: "stele",
      x: 24_974,
      y: 7504,
      z: 69.4,
      way: 225,
      from: "Une stèle tiède",
      fromEn: "A lukewarm stele",
    },
    x: 25_776,
    y: 7104,
    z: 44.8,
    ...HAND,
    tall: 16,
  },
  {
    id: "basalte",
    name: "L'Orgue des marées",
    nameEn: "The Tide Organ",
    needs: "grimpeur",
    clueText:
      "Sur la lande, un seul rocher se tient debout face à la mer. Quand le vent tourne, il joue de l'orgue. Le musicien est au sommet, et l'échelle est griffue.",
    clueTextEn:
      "On the heath, a single rock stands facing the sea. When the wind turns, it plays the organ. The musician is at the top, and the ladder takes claws.",
    clue: {
      kind: "stele",
      x: 27_542,
      y: 10_798,
      z: 86.2,
      way: 180,
      from: "Une stèle à six côtés",
      fromEn: "A six-sided stele",
    },
    x: 27_660,
    y: 11_012,
    z: 187,
    ...HAND,
  },
  {
    id: "gres",
    name: "Le Sablier des vents",
    nameEn: "The Hourglass of the Winds",
    needs: "planeur",
    clueText:
      "Dans la gorge de l'ouest, un pilier s'est séparé des autres. Trop loin pour sauter, trop lisse pour grimper. Mais le vent, lui, y passe tous les jours.",
    clueTextEn:
      "In the western gorge, one pillar left the others. Too far to jump, too smooth to climb. But the wind stops by every day.",
    clue: {
      kind: "carte",
      x: 24_398,
      y: 19_848,
      z: 215.4,
      way: 90,
      from: "Un bout de carte coincé sous une pierre",
      fromEn: "A scrap of map held under a stone",
    },
    ...onPillar("gres"),
  },
  {
    id: "desert",
    name: "Le Scarabée du zénith",
    nameEn: "The Zenith Scarab",
    needs: "grimpeur",
    clueText:
      "Entre le ver qui ronfle et le grand cratère, une pierre est restée debout, seule. Un scarabée y prend le soleil. Moi, je n'ai pas de griffes.",
    clueTextEn:
      "Between the snoring worm and the great crater, one stone stayed standing, alone. A scarab sunbathes up there. Me, I have no claws.",
    clue: {
      kind: "habitant",
      x: 16_948,
      y: 13_798,
      z: 89.1,
      way: 180,
      from: "Ziad, caravanier",
      fromEn: "Ziad, caravanner",
    },
    x: 16_760,
    y: 14_394,
    z: 193.1,
    ...HAND,
  },
  {
    id: "sud",
    name: "Le Bocal aux lucioles",
    nameEn: "The Firefly Jar",
    needs: "lanterne",
    clueText:
      "Perdu : quatre lucioles, au bord du sentier, à l'ouest de la cabane. Elles ne sortent que la nuit, pour qui porte la lanterne. Attrape-les vite : le bocal est au milieu.",
    clueTextEn:
      "Lost: four fireflies, by the path, west of the hut. They only come out at night, for whoever carries the lantern. Catch them quickly: the jar is in the middle.",
    clue: {
      kind: "affiche",
      x: 9718,
      y: 16_158,
      z: 15.3,
      way: 315,
      from: "Une petite annonce mouillée",
      fromEn: "A soggy small ad",
    },
    x: GLADE[0],
    y: GLADE[1],
    z: GLADE[2],
    ...HAND,
    ghost: true,
    lights: { look: "luciole", time: 18, at: ring(GLADE, 86, 4, 0.5) },
  },
  {
    id: "cote",
    name: "La Boussole du large",
    nameEn: "The Open Sea Compass",
    needs: "amphibie",
    clueText:
      "Droit au sud du château de sable, trois bouées font la ronde. Fais-les tinter toutes les trois sans traîner, et la mer te rendra sa boussole.",
    clueTextEn:
      "Due south of the sand castle, three buoys stand in a ring. Chime all three without dawdling, and the sea will give back its compass.",
    clue: {
      kind: "carte",
      x: 16_978,
      y: 18_588,
      z: 10.8,
      way: 0,
      from: "Un bout de carte dans une bouteille",
      fromEn: "A scrap of map in a bottle",
    },
    x: OFFSHORE[0],
    y: OFFSHORE[1],
    z: OFFSHORE[2],
    ...AFLOAT,
    lights: { look: "bouee", time: 26, at: ring(OFFSHORE, 140, 3, 0.52) },
  },
];

export const treasureOf = (id: string): Treasure | undefined =>
  TREASURES.find((one) => one.id === id);

/** Son indice, tel qu'on le lit (jamais « : » ou « ! » seul au début d'une ligne) */
export const clueOf = (one: Treasure, english: boolean): string =>
  (english ? one.clueTextEn : one.clueText).replace(/ ([!:;?])/g, "\u00A0$1");

/** Ce que rapporte un trésor ; puis la collection entière, au musée */
export const TREASURE_COINS = 150;
export const COLLECTION_COINS = 1500;
/** Le nom de la collection dans la sauvegarde, une fois la fête faite */
export const COLLECTION = "collection";

/** Les objets et les indices posés là : ni arbre ni herbe dessus */
export const TREASURE_CLEARINGS: readonly Clearing[] = [
  ...PILLAR_CLEARINGS,
  ...TREASURES.map(({ clue }) => ({ x: clue.x, y: clue.y, r: 13 })),
  { x: GLADE[0], y: GLADE[1], r: 26 },
];
const box = ({ x, y, r }: Clearing) =>
  [x - r, y - r, x + r, y + r] as [number, number, number, number];
export const TREASURE_GRASSLESS = TREASURE_CLEARINGS.map(box);
