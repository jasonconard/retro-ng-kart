import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import type { VillagerLook } from "../hub-props";

/**
 * Les PEUPLES de l'île (2026-12-29) : chaque zone a le sien, à la place des vieux en
 * chapeau pointu. Un corps commun, habillé aux couleurs de chacun (`VillagerLook`), et ce
 * qui fait l'espèce : la tête, les pattes, la queue. Devant +y, en unités du modèle
 * (VILLAGER.top de haut, comme le villageois) ; `far` : la silhouette seule, pour ceux
 * qu'on voit de loin (hub-village.ts, hub-theme-courses.ts).
 */
export const FOLK_SPECIES = [
  "human",
  "robot",
  "pig",
  "hen",
  "fox",
  "monkey",
  "bear",
  "hedgehog",
  "walrus",
  "penguin",
  "ibex",
  "salamander",
  "crab",
  "otter",
  "crane",
  "goldmonkey",
  "fennec",
  "camel",
  "frog",
  "crocodile",
  "gull",
  "pelican",
] as const;
export type FolkSpecies = (typeof FOLK_SPECIES)[number];

const DARK = "#2a2030";
const WHITE = "#f6f2ea";
const LEATHER = "#7a5230";

interface Skin {
  /** Le pelage, son ventre et son museau, ses pattes (les oreilles, le bec) */
  fur: string;
  pale: string;
  limb: string;
  /** Sa carrure (1 : le villageois) */
  wide?: number;
}

const SKINS: Record<FolkSpecies, Skin> = {
  human: { fur: "#f1c9a5", pale: "#f1c9a5", limb: "#5a3a26" },
  robot: { fur: "#c4ccd6", pale: "#24303e", limb: "#7f8a98", wide: 1.05 },
  pig: { fur: "#f0a0a8", pale: "#f7c0c4", limb: "#d87f8a", wide: 1.2 },
  hen: { fur: "#f4ecdc", pale: "#e8483a", limb: "#f0a030", wide: 1.1 },
  fox: { fur: "#e0702a", pale: "#f8ead8", limb: "#3a2620" },
  monkey: { fur: "#8a5634", pale: "#ecc49c", limb: "#6e4228" },
  bear: { fur: "#7a4e30", pale: "#c89a6c", limb: "#5e3a22", wide: 1.35 },
  hedgehog: { fur: "#e4c49a", pale: "#f2dcbc", limb: "#5a4434", wide: 1.1 },
  walrus: { fur: "#9a705a", pale: "#c49a80", limb: "#7a5442", wide: 1.4 },
  penguin: { fur: "#26304a", pale: "#f8f6f0", limb: "#f0a030", wide: 1.15 },
  ibex: { fur: "#a88a68", pale: "#e4d4b8", limb: "#5c4632" },
  salamander: { fur: "#f08a24", pale: "#fcd060", limb: "#2c2228" },
  crab: { fur: "#e0503a", pale: "#f48a68", limb: "#b83a2a", wide: 1.35 },
  otter: { fur: "#7c5a42", pale: "#dcc0a0", limb: "#5e4230" },
  crane: { fur: "#f8f6f2", pale: "#e03a3a", limb: "#2c2c36", wide: 0.9 },
  goldmonkey: { fur: "#eca42c", pale: "#a8c4e4", limb: "#c07c1c" },
  fennec: { fur: "#ecc88c", pale: "#fbeed8", limb: "#c89a5c" },
  camel: { fur: "#c89a60", pale: "#e4c494", limb: "#9a7040", wide: 1.1 },
  frog: { fur: "#5cb04a", pale: "#d4e89a", limb: "#418a36", wide: 1.15 },
  crocodile: { fur: "#4e8a4c", pale: "#c8d894", limb: "#38683a", wide: 1.15 },
  gull: { fur: "#fafaf8", pale: "#f4b830", limb: "#8c98a8" },
  pelican: { fur: "#f4efe6", pale: "#f4a038", limb: "#d8cfc2", wide: 1.1 },
};

/** Le menton, le milieu de la tête (hauteur, avancée) */
const HEAD = { z: 6.9, y: 0.35 } as const;

/** Un habitant de ce peuple, à ses couleurs, debout, devant +y */
export function folkModel(
  b: LowPolyBuilder,
  species: FolkSpecies,
  look: VillagerLook,
  far = false
) {
  const skin = SKINS[species];
  const wide = skin.wide ?? 1;
  const sides = far ? 4 : 8;
  if (species === "crab") {
    crab(b, skin, look, far);
    return;
  }
  // Les jambes, les pieds
  if (!far) {
    const foot = species === "human" ? LEATHER : skin.limb;
    for (const x of [-0.62 * wide, 0.62 * wide]) {
      b.box([x, 0.3, 0], 0.95, 1.5, 0.45, 0, foot);
      b.prism([x, 0, 0.3], [x, 0, 1.8], 0.36, 0.4, 5, foot);
    }
  }
  // Le vêtement : évasé en bas, un ourlet, une ceinture, le ventre en salopette
  const r = 1.55 * wide;
  up(b, [0, 0], far ? 0.1 : 1.3, 3.6, r * 1.1, r, sides, look.tunic);
  up(b, [0, 0], 3.6, 5.3, r, r * 0.68, sides, look.tunic);
  if (!far) {
    up(b, [0, 0], 1.2, 1.65, r * 1.15, r * 1.12, sides, look.tunicDark);
    up(b, [0, 0], 3.35, 3.75, r * 1.05, r * 1.03, sides, look.tunicDark);
    costume(b, species, skin, look, r);
  }
  // (le cou)
  up(
    b,
    [0, 0.2],
    4.9,
    6.4,
    0.85,
    0.75,
    far ? 4 : 6,
    species === "crane" ? skin.limb : skin.fur
  );
  arms(b, species, skin, look, r, far);
  tail(b, species, skin, far);
  head(b, species, skin, look, far);
}

function up(
  b: LowPolyBuilder,
  [x, y]: readonly [number, number],
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  sides: number,
  color: string
) {
  b.prism([x, y, z0], [x, y, z1], r0, r1, sides, color);
}

function costume(
  b: LowPolyBuilder,
  species: FolkSpecies,
  skin: Skin,
  look: VillagerLook,
  r: number
) {
  switch (species) {
    case "pig":
    case "hen":
      // (une salopette : la bavette, ses deux bretelles, deux boutons)
      b.box([0, r * 0.82, 3.5], 1.7, 0.5, 1.3, 0, look.tunicDark);
      for (const x of [-0.65, 0.65]) {
        b.box([x, r * 0.72, 4.6], 0.36, 0.5, 0.9, 0, look.tunicDark);
        b.box([x, r * 0.82 + 0.28, 4.4], 0.26, 0.12, 0.26, 0, "#ffd23a");
      }
      break;
    case "fox":
    case "crane":
    case "goldmonkey":
      // (un kimono, une robe : le col croisé, le nœud dans le dos)
      b.prism(
        [-0.8, r * 0.62, 5.3],
        [0.35, r + 0.05, 3.8],
        0.22,
        0.22,
        4,
        WHITE
      );
      b.prism(
        [0.8, r * 0.62, 5.3],
        [-0.35, r + 0.05, 3.8],
        0.22,
        0.22,
        4,
        WHITE
      );
      b.box([0, -r - 0.15, 3], 1.7, 0.6, 1.3, 0, look.hat);
      break;
    case "penguin":
    case "gull":
    case "pelican":
      // (le plastron clair)
      b.blob(
        [0, r * 0.62, 3.3],
        r * 0.78,
        2,
        skin.fur === "#26304a" ? skin.pale : WHITE,
        0.02
      );
      break;
    default:
      // (une rangée de boutons)
      for (const z of [2.4, 4.3]) {
        b.box([0, r * 0.97, z], 0.3, 0.3, 0.3, 0, look.hat);
      }
  }
}

function arms(
  b: LowPolyBuilder,
  species: FolkSpecies,
  skin: Skin,
  look: VillagerLook,
  r: number,
  far: boolean
) {
  const wing = ["hen", "gull", "pelican", "penguin", "crane"].includes(species);
  for (const side of [-1, 1]) {
    const shoulder: Vec = [side * r * 0.62, 0.05, 5];
    const hand: Vec = [side * (r + 0.75), 0.55, 3];
    if (wing) {
      // (une aile, large et plate)
      b.prism(
        shoulder,
        hand,
        0.45,
        0.62,
        4,
        species === "penguin" ? skin.fur : look.tunic
      );
      b.prism(hand, [hand[0] + side * 0.35, 0.2, 2], 0.62, 0.08, 4, skin.fur);
      continue;
    }
    b.prism(
      shoulder,
      hand,
      0.45,
      species === "fox" ? 0.75 : 0.42,
      far ? 3 : 5,
      look.tunic
    );
    if (!far) {
      const mitt = species === "walrus" || species === "bear";
      b.blob(
        [hand[0] + side * 0.08, 0.7, 2.75],
        mitt ? 0.62 : 0.46,
        mitt ? 0.62 : 0.46,
        species === "walrus"
          ? look.hat
          : species === "human"
            ? skin.fur
            : skin.limb,
        0.05
      );
    }
  }
}

function tail(
  b: LowPolyBuilder,
  species: FolkSpecies,
  skin: Skin,
  far: boolean
) {
  const n = far ? 3 : 6;
  switch (species) {
    case "fox":
    case "fennec":
      b.prism([0, -1.2, 2], [0, -2.9, 2.9], 0.3, 0.95, n, skin.fur);
      b.prism([0, -2.9, 2.9], [0, -3.7, 4.5], 0.95, 0.06, n, skin.pale);
      break;
    case "monkey":
    case "goldmonkey":
      b.prism([0, -1.2, 2], [0.5, -2.8, 1.7], 0.26, 0.24, 4, skin.fur);
      b.prism([0.5, -2.8, 1.7], [0.9, -3.3, 3.6], 0.24, 0.22, 4, skin.fur);
      b.prism([0.9, -3.3, 3.6], [0.3, -2.7, 4.5], 0.22, 0.16, 4, skin.fur);
      break;
    case "salamander":
    case "crocodile":
    case "otter":
      b.prism([0, -0.9, 2.2], [0, -2.7, 0.8], 0.95, 0.6, n, skin.fur);
      b.prism([0, -2.7, 0.8], [0.6, -4.6, 0.35], 0.6, 0.08, n, skin.fur);
      break;
    case "pig":
      if (!far) {
        b.prism([0, -1.8, 2.5], [0.35, -2.4, 2.9], 0.18, 0.14, 4, skin.limb);
        b.prism([0.35, -2.4, 2.9], [-0.1, -2.5, 3.3], 0.14, 0.08, 4, skin.limb);
      }
      break;
    case "hen":
      b.prism([0, -1.3, 2.6], [0, -2.9, 4.4], 0.75, 0.15, 4, skin.fur);
      break;
    case "crane":
      b.prism([0, -1, 2.4], [0, -2.6, 1.3], 0.7, 0.1, 4, skin.limb);
      break;
    default:
  }
}

/** Deux yeux ronds, noirs, un éclat blanc */
function eyes(
  b: LowPolyBuilder,
  apart: number,
  y: number,
  z: number,
  size = 0.3
) {
  for (const x of [-apart, apart]) {
    b.box([x, y, z], size, 0.2, size * 1.45, 0, DARK);
    b.box(
      [x + size * 0.18, y + 0.1, z + size * 0.85],
      size * 0.4,
      0.06,
      size * 0.4,
      0,
      WHITE
    );
  }
}

/** Deux oreilles pointues, l'intérieur clair */
function pointed(
  b: LowPolyBuilder,
  skin: Skin,
  far: boolean,
  { x, z, r, tall, lean }: Record<"x" | "z" | "r" | "tall" | "lean", number>
) {
  for (const s of [-1, 1]) {
    const y = HEAD.y - 0.1;
    b.prism([s * x, y, z], [s * (x + lean), y, z + tall], r, 0.05, 4, skin.fur);
    if (!far) {
      b.prism(
        [s * (x + 0.03), y + r * 0.45, z + 0.1],
        [s * (x + lean * 0.85), y + 0.15, z + tall * 0.78],
        r * 0.55,
        0.04,
        3,
        skin.pale
      );
    }
  }
}

function ball(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  color: string
) {
  b.blob([x, y, z], r, h, color, 0.02);
}

/** Un petit chapeau rond, une casquette : sa visière devant */
function cap(b: LowPolyBuilder, look: VillagerLook, z: number, r: number) {
  up(b, [0, HEAD.y - 0.1], z, z + 0.7, r, r * 0.72, 7, look.hat);
  b.box([0, HEAD.y + r * 0.95, z], r * 1.3, r * 0.9, 0.2, 0, look.hatDark);
}

/** Un bonnet, son revers, son pompon */
function beanie(b: LowPolyBuilder, look: VillagerLook, z: number, r: number) {
  up(b, [0, HEAD.y - 0.1], z, z + 0.45, r * 1.06, r * 1.06, 8, look.hatDark);
  up(b, [0, HEAD.y - 0.1], z + 0.45, z + 1.25, r, r * 0.45, 8, look.hat);
  ball(b, 0, HEAD.y - 0.1, z + 1.45, 0.36, 0.36, WHITE);
}

/** Un casque de chantier : la coque, le bord, la lampe */
function hardHat(b: LowPolyBuilder, look: VillagerLook, z: number, r: number) {
  up(b, [0, HEAD.y - 0.1], z, z + 0.22, r * 1.28, r * 1.22, 8, look.hatDark);
  up(b, [0, HEAD.y - 0.1], z + 0.2, z + 1.05, r, r * 0.6, 8, look.hat);
  b.box([0, HEAD.y + r * 0.8, z + 0.3], 0.55, 0.4, 0.5, 0, "#fff0a0");
}

function scarf(b: LowPolyBuilder, look: VillagerLook) {
  up(b, [0, 0.15], 5.1, 5.7, 1.25, 1.1, 7, look.hat);
  b.box([0.55, 1.15, 3.9], 0.55, 0.25, 1.4, 0, look.hat);
}

/** La tête : ce qui dit l'espèce, même à trois pixels */
function head(
  b: LowPolyBuilder,
  species: FolkSpecies,
  skin: Skin,
  look: VillagerLook,
  far: boolean
) {
  const { y, z } = HEAD;
  const { fur, pale, limb } = skin;
  switch (species) {
    case "human":
      ball(b, 0, y, z, 1.35, 1.45, fur);
      // (les cheveux, dans la nuque ; une casquette)
      ball(b, 0, y - 0.42, z + 0.25, 1.4, 1.35, limb);
      if (!far) {
        eyes(b, 0.45, y + 1.12, z - 0.05);
        ball(b, 0, y + 1.32, z - 0.25, 0.2, 0.2, "#e4b08c");
        scarf(b, look);
      }
      cap(b, look, z + 0.7, 1.52);
      break;
    case "robot":
      b.box([0, y, z - 1.15], 2.7, 2.2, 2.2, 0, fur);
      b.box([0, y + 1.08, z - 0.75], 2.1, 0.2, 1.3, 0, pale);
      for (const x of [-0.5, 0.5]) {
        b.blob([x, y + 1.2, z - 0.1], 0.32, 0.36, "#6af0ff", 0, true);
      }
      if (!far) {
        for (const x of [-1.5, 1.5]) {
          b.box([x, y, z - 0.5], 0.35, 0.9, 0.9, 0, look.hat);
        }
        b.box([0, 1.55, 3.9], 1.1, 0.2, 0.8, 0, look.hat);
      }
      b.prism([0, y, z + 1.05], [0, y, z + 2], 0.12, 0.1, 4, limb);
      b.blob([0, y, z + 2.2], 0.36, 0.36, look.hat, 0, true);
      break;
    case "pig":
      ball(b, 0, y, z, 1.6, 1.45, fur);
      b.prism(
        [0, y + 1.1, z - 0.25],
        [0, y + 2, z - 0.25],
        0.72,
        0.66,
        8,
        limb
      );
      for (const s of [-1, 1]) {
        b.prism(
          [s * 0.85, y, z + 0.95],
          [s * 1.35, y + 0.75, z + 1.55],
          0.55,
          0.06,
          3,
          limb
        );
      }
      if (!far) {
        for (const x of [-0.24, 0.24]) {
          b.box([x, y + 2, z - 0.42], 0.2, 0.08, 0.36, 0, "#8a3c48");
        }
        eyes(b, 0.72, y + 1.3, z + 0.18);
        // (un chapeau de paille, petit, de travers)
        up(b, [0.1, y - 0.2], z + 1.2, z + 1.35, 1.35, 1.3, 8, look.hatDark);
        up(b, [0.1, y - 0.2], z + 1.35, z + 2, 0.8, 0.65, 8, look.hat);
      }
      break;
    case "hen":
      ball(b, 0, y, z, 1.15, 1.5, fur);
      b.prism([0, y + 0.95, z], [0, y + 1.95, z - 0.2], 0.4, 0.05, 4, limb);
      // (la crête, trois dents ; les barbillons)
      for (const [dy, h] of [
        [0.55, 0.75],
        [0, 1.05],
        [-0.55, 0.8],
      ]) {
        b.prism(
          [0, y + dy, z + 1.15],
          [0, y + dy - 0.1, z + 1.35 + h],
          0.4,
          0.14,
          4,
          pale
        );
      }
      ball(b, 0, y + 1.15, z - 0.75, 0.32, 0.48, pale);
      if (!far) {
        eyes(b, 0.5, y + 0.92, z + 0.22);
        scarf(b, look);
      }
      break;
    case "fox":
    case "fennec": {
      const big = species === "fennec";
      ball(b, 0, y, z, 1.45, 1.25, fur);
      ball(b, 0, y + 0.55, z - 0.45, 1.12, 0.8, pale);
      b.prism([0, y + 1, z - 0.2], [0, y + 2.2, z - 0.4], 0.62, 0.14, 5, fur);
      ball(b, 0, y + 2.2, z - 0.36, 0.22, 0.2, DARK);
      pointed(
        b,
        skin,
        far,
        big
          ? { x: 0.9, z: z + 0.5, r: 0.78, tall: 2.3, lean: 0.95 }
          : { x: 0.8, z: z + 0.7, r: 0.6, tall: 1.5, lean: 0.25 }
      );
      if (!far) {
        eyes(b, 0.62, y + 1.15, z + 0.05);
        if (big) {
          scarf(b, look);
        }
      }
      break;
    }
    case "monkey":
    case "goldmonkey": {
      const gold = species === "goldmonkey";
      ball(b, 0, y, z, gold ? 1.65 : 1.45, gold ? 1.6 : 1.4, fur);
      // (la face en cœur, le museau, les oreilles rondes)
      ball(b, 0, y + 0.55, z + 0.05, 1.05, 1, pale);
      ball(b, 0, y + 0.95, z - 0.55, 0.8, 0.55, gold ? "#e8ecf4" : pale);
      for (const s of [-1, 1]) {
        ball(
          b,
          s * (gold ? 1.5 : 1.55),
          y - 0.1,
          z + 0.1,
          0.55,
          0.6,
          gold ? fur : pale
        );
      }
      if (gold) {
        b.prism(
          [0, y - 0.2, z + 1.3],
          [0, y - 0.5, z + 2.5],
          0.7,
          0.05,
          5,
          fur
        );
      }
      if (!far) {
        eyes(b, 0.42, y + 1.42, z + 0.12);
        b.box([0, y + 1.66, z - 0.72], 0.8, 0.1, 0.13, 0, "#7a3428");
        if (!gold) {
          // (un bandeau noué)
          up(b, [0, y], z + 0.62, z + 1.1, 1.5, 1.32, 8, look.hat);
          b.prism(
            [0.5, y - 1.1, z + 0.9],
            [1, y - 1.9, z + 0.3],
            0.24,
            0.1,
            3,
            look.hat
          );
        }
      }
      break;
    }
    case "bear":
      ball(b, 0, y, z, 1.6, 1.45, fur);
      ball(b, 0, y + 1.1, z - 0.4, 0.82, 0.66, pale);
      ball(b, 0, y + 1.85, z - 0.1, 0.32, 0.26, DARK);
      for (const s of [-1, 1]) {
        ball(b, s * 1.15, y - 0.1, z + 1.15, 0.56, 0.56, fur);
      }
      if (!far) {
        eyes(b, 0.62, y + 1.3, z + 0.2);
        beanie(b, look, z + 0.95, 1.05);
        scarf(b, look);
      }
      break;
    case "hedgehog":
      // (les piquants : une brosse vers l'arrière)
      for (const [x, dz, dy] of [
        [0, 1.2, -0.3],
        [-0.9, 0.8, -0.4],
        [0.9, 0.8, -0.4],
        [0, 0.3, -0.9],
        ...(far
          ? []
          : [
              [-0.8, -0.2, -0.8],
              [0.8, -0.2, -0.8],
              [-0.45, 1.05, -0.8],
              [0.45, 1.05, -0.8],
            ]),
      ]) {
        b.prism(
          [x * 0.6, y + dy * 0.4, z + dz * 0.4],
          [x * 1.9, y + dy * 2.3, z + dz * 1.75],
          0.8,
          0.04,
          4,
          limb
        );
      }
      ball(b, 0, y + 0.25, z, 1.25, 1.2, fur);
      b.prism(
        [0, y + 1.1, z - 0.2],
        [0, y + 2.05, z - 0.1],
        0.6,
        0.18,
        6,
        pale
      );
      ball(b, 0, y + 2.1, z - 0.05, 0.27, 0.27, DARK);
      if (!far) {
        eyes(b, 0.55, y + 1.3, z + 0.12);
        scarf(b, look);
      }
      break;
    case "walrus":
      ball(b, 0, y, z, 1.6, 1.4, fur);
      for (const s of [-1, 1]) {
        ball(b, s * 0.55, y + 1.15, z - 0.4, 0.75, 0.6, pale);
        b.prism(
          [s * 0.6, y + 1.45, z - 0.7],
          [s * 0.72, y + 1.65, z - 2.5],
          0.26,
          0.06,
          5,
          WHITE
        );
      }
      ball(b, 0, y + 1.75, z - 0.05, 0.34, 0.24, DARK);
      if (!far) {
        eyes(b, 0.7, y + 1.3, z + 0.3);
        beanie(b, look, z + 1, 1.15);
      }
      break;
    case "penguin":
      ball(b, 0, y - 0.1, z, 1.4, 1.45, fur);
      for (const s of [-1, 1]) {
        ball(b, s * 0.5, y + 0.6, z, 0.72, 0.85, pale);
      }
      b.prism(
        [0, y + 1.1, z - 0.15],
        [0, y + 2, z - 0.35],
        0.42,
        0.06,
        4,
        limb
      );
      if (!far) {
        eyes(b, 0.5, y + 1.26, z + 0.1);
        beanie(b, look, z + 0.95, 1.05);
        scarf(b, look);
      }
      break;
    case "ibex":
      ball(b, 0, y, z, 1.2, 1.35, fur);
      b.prism([0, y + 0.7, z - 0.1], [0, y + 1.9, z - 0.8], 0.75, 0.5, 6, pale);
      b.prism(
        [0, y + 1.3, z - 1.1],
        [0, y + 1.2, z - 2.1],
        0.35,
        0.05,
        4,
        WHITE
      );
      for (const s of [-1, 1]) {
        // (les cornes, recourbées vers l'arrière)
        b.prism(
          [s * 0.5, y + 0.2, z + 1],
          [s * 0.85, y - 0.4, z + 2.4],
          0.36,
          0.28,
          5,
          limb
        );
        b.prism(
          [s * 0.85, y - 0.4, z + 2.4],
          [s * 1.2, y - 1.9, z + 2.6],
          0.28,
          0.06,
          5,
          limb
        );
        if (!far) {
          b.prism(
            [s * 0.95, y, z + 0.4],
            [s * 1.95, y, z + 0.1],
            0.32,
            0.05,
            3,
            fur
          );
        }
      }
      if (!far) {
        eyes(b, 0.62, y + 0.98, z + 0.2);
        b.box([0, y + 1.95, z - 0.75], 0.5, 0.1, 0.22, 0, DARK);
        scarf(b, look);
      }
      break;
    case "salamander":
      ball(b, 0, y, z, 1.5, 1.15, fur);
      ball(b, 0, y + 0.8, z - 0.4, 1.35, 0.6, pale);
      for (const s of [-1, 1]) {
        ball(b, s * 0.95, y + 0.55, z + 0.55, 0.48, 0.48, WHITE);
        if (!far) {
          b.box([s * 0.98, y + 1, z + 0.38], 0.26, 0.12, 0.4, 0, DARK);
          ball(b, s * 1.05, y - 0.6, z + 0.2, 0.45, 0.45, limb);
        }
      }
      hardHat(b, look, z + 0.75, 1.02);
      break;
    case "otter":
      ball(b, 0, y, z, 1.4, 1.25, fur);
      ball(b, 0, y + 0.85, z - 0.35, 0.95, 0.65, pale);
      ball(b, 0, y + 1.7, z - 0.05, 0.32, 0.24, DARK);
      for (const s of [-1, 1]) {
        ball(b, s * 1.2, y - 0.2, z + 0.7, 0.36, 0.36, limb);
        if (!far) {
          b.prism(
            [s * 0.55, y + 1.6, z - 0.35],
            [s * 1.7, y + 1.7, z - 0.2],
            0.05,
            0.03,
            3,
            WHITE
          );
        }
      }
      if (!far) {
        eyes(b, 0.56, y + 1.2, z + 0.2);
      }
      // (un suroît : le bord plus long dans la nuque)
      up(b, [0, y - 0.35], z + 0.85, z + 1.02, 1.6, 1.45, 8, look.hatDark);
      up(b, [0, y - 0.15], z + 1, z + 1.8, 1.05, 0.65, 8, look.hat);
      break;
    case "crane":
      // (le long cou, la calotte rouge, le bec)
      b.prism([0, 0, 5.1], [0, y, z + 0.6], 0.55, 0.4, 6, limb);
      ball(b, 0, y + 0.15, z + 1, 0.85, 0.8, fur);
      ball(b, 0, y + 0.05, z + 1.5, 0.6, 0.45, pale);
      b.prism(
        [0, y + 0.8, z + 0.95],
        [0, y + 2.8, z + 0.6],
        0.3,
        0.04,
        4,
        "#d8b04a"
      );
      if (!far) {
        eyes(b, 0.46, y + 0.86, z + 0.95, 0.24);
      }
      break;
    case "camel":
      b.prism([0, 0, 5], [0, y + 0.1, z + 0.2], 0.85, 0.7, 6, fur);
      ball(b, 0, y + 0.2, z + 0.6, 1.1, 1.05, fur);
      b.prism(
        [0, y + 0.8, z + 0.5],
        [0, y + 2.2, z + 0.05],
        0.75,
        0.62,
        6,
        pale
      );
      // (la bosse, dans le dos)
      ball(b, 0, -1.5, 4.6, 1.15, 1.25, limb);
      for (const s of [-1, 1]) {
        b.prism(
          [s * 0.75, y, z + 1.2],
          [s * 1.25, y - 0.1, z + 1.9],
          0.3,
          0.08,
          4,
          limb
        );
      }
      if (!far) {
        for (const x of [-0.65, 0.65]) {
          // (les paupières lourdes)
          b.box([x, y + 1.12, z + 0.72], 0.32, 0.2, 0.32, 0, DARK);
          b.box([x, y + 1.15, z + 1.02], 0.5, 0.3, 0.18, 0, limb);
        }
        b.box([0, y + 2.22, z - 0.18], 0.75, 0.08, 0.14, 0, "#6a4028");
        up(b, [0, y], z + 1.45, z + 2, 0.72, 0.6, 8, look.hat);
        scarf(b, look);
      }
      break;
    case "frog":
      ball(b, 0, y, z - 0.1, 1.75, 1.1, fur);
      ball(b, 0, y + 0.45, z - 0.55, 1.5, 0.7, pale);
      for (const s of [-1, 1]) {
        ball(b, s * 0.9, y + 0.25, z + 1, 0.66, 0.7, fur);
        ball(b, s * 0.94, y + 0.6, z + 1.05, 0.46, 0.5, WHITE);
        if (!far) {
          b.box([s * 0.94, y + 1.02, z + 0.88], 0.28, 0.12, 0.42, 0, DARK);
        }
      }
      if (!far) {
        b.box([0, y + 1.76, z - 0.35], 1.5, 0.1, 0.14, 0, "#2c5c24");
        scarf(b, look);
      }
      break;
    case "crocodile":
      ball(b, 0, y, z, 1.35, 1.1, fur);
      // (la longue gueule, ses dents)
      b.box([0, y + 1.75, z - 0.35], 1.5, 2.5, 0.6, 0, fur, true);
      b.box([0, y + 1.6, z - 0.8], 1.35, 2.2, 0.4, 0, pale, true);
      for (const s of [-1, 1]) {
        ball(b, s * 0.62, y + 0.45, z + 0.95, 0.46, 0.5, fur);
        ball(b, s * 0.64, y + 0.72, z + 1, 0.32, 0.36, "#ffe08a");
        if (!far) {
          b.box([s * 0.64, y + 1, z + 0.8], 0.16, 0.1, 0.4, 0, DARK);
          for (const dy of [1, 1.9, 2.7]) {
            b.pyramid([s * 0.72, y + dy, z - 0.32], 0.3, -0.42, 0, WHITE);
          }
          b.box([s * 0.32, y + 2.8, z + 0.25], 0.26, 0.26, 0.18, 0, limb);
        }
      }
      if (!far) {
        for (const [dy, dz] of [
          [-0.9, 0.9],
          [-1.35, 0],
        ]) {
          b.pyramid([0, y + dy, z + dz], 0.8, 0.8, 0, limb);
        }
        scarf(b, look);
      }
      break;
    case "gull":
    case "pelican": {
      const big = species === "pelican";
      ball(b, 0, y, z, 1.2, 1.25, fur);
      if (big) {
        // (le long bec, sa poche)
        b.prism(
          [0, y + 0.8, z + 0.1],
          [0, y + 3.5, z - 0.5],
          0.5,
          0.12,
          4,
          pale
        );
        b.prism(
          [0, y + 0.8, z - 0.5],
          [0, y + 3.1, z - 0.72],
          0.85,
          0.12,
          5,
          "#f7c46a"
        );
      } else {
        b.prism(
          [0, y + 0.95, z - 0.1],
          [0, y + 2.2, z - 0.3],
          0.42,
          0.1,
          4,
          pale
        );
      }
      if (!far) {
        eyes(b, 0.52, y + 0.96, z + 0.22);
        scarf(b, look);
      }
      // (le béret, la casquette de marin)
      up(b, [0, y - 0.1], z + 0.9, z + 1.2, 1, 1.02, 8, WHITE);
      up(b, [0, y - 0.1], z + 1.2, z + 1.6, 1.25, 1.1, 8, look.hat);
      break;
    }
    default:
  }
}

/**
 * Assis dans un kart (champion-karts.ts) : son buste, ses cuisses, ses bras jusqu'au volant
 * (`reach` : devant, au-dessus du siège). Le siège à l'origine ; sa tête à part
 */
export function folkDriver(
  b: LowPolyBuilder,
  species: FolkSpecies,
  look: VillagerLook,
  [ahead, above]: readonly [number, number]
) {
  const skin = SKINS[species];
  const r = 1.4 * Math.min(1.2, skin.wide ?? 1);
  up(b, [0, 0], 0, 1.4, r * 0.95, r, 8, look.tunic);
  up(b, [0, 0], 1.4, 3, r, r * 0.62, 8, look.tunic);
  up(b, [0, 0], 2.75, 3.15, r * 0.72, r * 0.6, 8, look.tunicDark);
  for (const side of [-1, 1]) {
    b.prism(
      [side * 0.7, 0.2, 0.5],
      [side * 0.75, 2.6, 0.7],
      0.6,
      0.45,
      5,
      look.tunicDark
    );
    const shoulder: Vec = [side * r * 0.72, 0.1, 2.45];
    const elbow: Vec = [side * (r + 0.25), ahead * 0.45, above * 0.55 + 0.35];
    const hand: Vec = [side * 0.95, ahead - 0.2, above + 0.1];
    b.prism(shoulder, elbow, 0.5, 0.42, 5, look.tunic);
    b.prism(elbow, hand, 0.42, 0.34, 5, look.tunic);
    b.blob(hand, 0.5, 0.5, skin.limb, 0.05);
  }
}

/** ...et sa tête, le cou à l'origine */
export function folkDriverHead(
  b: LowPolyBuilder,
  species: FolkSpecies,
  look: VillagerLook
) {
  const from = b.vertexCount;
  if (species === "crab") {
    crab(b, SKINS.crab, look, true);
  } else {
    head(b, species, SKINS[species], look, false);
  }
  b.lift(from, species === "crab" ? 0 : -5.3);
}

/** Le crabe : pas de cou, une carapace large, deux pinces levées, six pattes */
function crab(b: LowPolyBuilder, skin: Skin, look: VillagerLook, far: boolean) {
  const { fur, pale, limb } = skin;
  if (!far) {
    for (const s of [-1, 1]) {
      for (const y of [-0.8, 0, 0.8]) {
        b.prism(
          [s * 1.5, y, 2.4],
          [s * 2.7, y * 1.5, 2.2],
          0.28,
          0.24,
          4,
          limb
        );
        b.prism(
          [s * 2.7, y * 1.5, 2.2],
          [s * 3.1, y * 1.8, 0],
          0.24,
          0.06,
          4,
          limb
        );
      }
    }
  }
  // (un ciré sous la carapace)
  up(b, [0, 0], far ? 0.1 : 1.1, 3.2, 1.7, 2, far ? 4 : 8, look.tunic);
  ball(b, 0, 0, 4.4, 2.55, 1.9, fur);
  ball(b, 0, 0.7, 3.9, 2.05, 1.2, pale);
  for (const s of [-1, 1]) {
    b.prism([s * 2, 0.4, 4.4], [s * 3.2, 0.9, 5.4], 0.42, 0.42, 5, limb);
    // (la pince : deux mors)
    b.prism([s * 3.2, 0.9, 5.3], [s * 3.6, 1, 7.4], 0.75, 0.1, 5, fur);
    b.prism([s * 3, 0.9, 5.5], [s * 2.6, 1, 7], 0.5, 0.08, 4, fur);
    b.prism([s * 0.75, 0.9, 5.6], [s * 0.85, 1.1, 7.2], 0.2, 0.18, 4, limb);
    ball(b, s * 0.85, 1.15, 7.45, 0.5, 0.5, WHITE);
    if (!far) {
      b.box([s * 0.85, 1.6, 7.25], 0.28, 0.12, 0.42, 0, DARK);
    }
  }
  if (!far) {
    b.box([0, 2.72, 3.8], 1.1, 0.1, 0.16, 0, "#6a1c14");
    up(b, [0, -0.2], 6, 6.2, 1.25, 1.2, 8, look.hatDark);
    up(b, [0, -0.2], 6.2, 7, 0.85, 0.65, 8, look.hat);
  }
}
