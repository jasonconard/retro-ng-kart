import type { Racer } from "../../models/racer";
import { BLACK_BOX } from "../eastcoast/cargo-layout";
import { HOARD } from "../canopy/canopy-layout";
import { HARE } from "../orrery/orrery-layout";
import { LARDER } from "../dam/dam-layout";
import { SHELL } from "../beach/beach-layout";
import { CASE } from "../frogs/frogs-layout";
import { HOWLER } from "../ixcalune/ixcalune-layout";
import { LETTERBOX, onMap as onRelay, wayOf } from "../relay/relay-layout";
import { SHRINK_FITS, TINY_WORLD as S } from "./shrink";

/**
 * LES PASSAGES DU KART RAPETISSÉ (shrink.ts) : terriers et trous de souris, un trésor au
 * fond ; tuyaux, d'un bout à l'autre. En données posées sur l'île, sans la régénérer.
 *
 * Un passage est un bloc à demi enterré (`half` de demi-largeur, `long` de profondeur,
 * `tall` de haut) percé d'une galerie. Son repère : `u` en travers, `v` vers le fond,
 * depuis sa bouche (x, y), posé sur l'île à l'échelle TINY_WORLD (shrink.ts) ; `way` (degrés) est le cap de qui entre. Le sol reste celui de
 * l'île (`base` à la bouche, penché de `tilt`, mesurés sur elle) : seuls ses murs
 * s'ajoutent, et son dessus, où un kart qui saute se pose.
 */

/** Une section de la galerie : son milieu, sa demi-largeur, sa hauteur, à `v` */
export interface NookStation {
  v: number;
  u: number;
  half: number;
  height: number;
}

export type NookLook =
  "terre" | "sable" | "neige" | "bois" | "brique" | "tuyau";

export interface Nook {
  id: string;
  name: string;
  nameEn: string;
  look: NookLook;
  /** Le biome où il est posé (vérifié par les tests) */
  biome: string;
  x: number;
  y: number;
  way: number;
  base: number;
  tilt: readonly [number, number];
  half: number;
  long: number;
  tall: number;
  path: readonly NookStation[];
  /** Son trésor, au fond (repère du passage) */
  treasure?: { u: number; v: number; coins: number; name: string };
  /** Un tuyau : celui où il ressort */
  to?: string;
}

/** La galerie d'un terrier : elle serpente un peu, puis sa chambre */
const burrow = (bend: number): readonly NookStation[] => [
  { v: 0, u: 0, half: 3.6, height: 5.6 },
  { v: 14, u: bend * 0.5, half: 3.5, height: 5.4 },
  { v: 28, u: bend, half: 3.6, height: 5.6 },
  { v: 35, u: bend * 0.6, half: 9, height: 9 },
  { v: 50, u: 0, half: 10, height: 10 },
  { v: 57, u: 0, half: 6, height: 7 },
];
/** Un trou de souris : droit, sa chambre plus petite */
const hole: readonly NookStation[] = [
  { v: 0, u: 0, half: 3.5, height: 5.6 },
  { v: 24, u: 0, half: 3.5, height: 5.4 },
  { v: 29, u: 0, half: 8, height: 8.5 },
  { v: 46, u: 0, half: 8, height: 8.5 },
  { v: 50, u: 0, half: 6, height: 7 },
];
/** Un tuyau : à mi-longueur (PIPE_SWAP), on ressort de l'autre */
const pipe: readonly NookStation[] = [
  { v: 0, u: 0, half: 3.8, height: 6.4 },
  { v: 50, u: 0, half: 3.8, height: 6.4 },
];

const BURROW = { half: 22, long: 62, tall: 17 };
const HOLE = { half: 12, long: 55, tall: 16, path: hole };
const PIPE = {
  look: "tuyau",
  half: 9,
  long: 54,
  tall: 13,
  path: pipe,
} as const;

/** Au-delà de cette profondeur, on ressort de l'autre tuyau */
export const PIPE_SWAP = 38;

export const NOOKS: readonly Nook[] = [
  {
    ...BURROW,
    id: "terrier-foret",
    name: "Le terrier du blaireau",
    nameEn: "The Badger's Burrow",
    look: "terre",
    biome: "forest",
    x: 10_462,
    y: 8084,
    way: 270,
    base: 79.4,
    tilt: [0, 0],
    path: burrow(6),
    treasure: { u: 0, v: 51, coins: 80, name: "Les économies du blaireau" },
  },
  {
    ...BURROW,
    id: "terrier-prairie",
    name: "Le terrier aux carottes",
    nameEn: "The Carrot Burrow",
    look: "terre",
    biome: "meadow",
    x: 9853,
    y: 12_047,
    way: 0,
    base: 66.8,
    tilt: [-0.0376, 0.0012],
    path: burrow(-6),
    treasure: { u: 0, v: 51, coins: 80, name: "La réserve de carottes en or" },
  },
  {
    ...BURROW,
    id: "terrier-dunes",
    name: "Le terrier du fennec",
    nameEn: "The Fennec's Burrow",
    look: "sable",
    biome: "desert",
    x: 17_086,
    y: 17_404,
    way: 270,
    base: 82.57,
    tilt: [0.0006, -0.0026],
    path: burrow(6),
    treasure: { u: 0, v: 51, coins: 100, name: "Le trésor du fennec" },
  },
  {
    ...BURROW,
    id: "terrier-sapins",
    name: "Le terrier de la marmotte",
    nameEn: "The Marmot's Burrow",
    look: "neige",
    biome: "taiga",
    x: 10_124,
    y: 2806,
    way: 180,
    base: 56.76,
    tilt: [-0.0233, -0.0365],
    path: burrow(-6),
    treasure: { u: 0, v: 51, coins: 100, name: "Les noisettes d'hiver" },
  },
  {
    ...HOLE,
    id: "souris-village",
    name: "Le trou de la souris des champs",
    nameEn: "The Field Mouse's Hole",
    look: "bois",
    biome: "meadow",
    x: 10_933,
    y: 11_537,
    way: 270,
    base: 74.8,
    tilt: [0, 0],
    treasure: { u: 0, v: 45, coins: 60, name: "Le fromage en or" },
  },
  {
    ...HOLE,
    id: "souris-port",
    name: "Le trou de la souris des villes",
    nameEn: "The Town Mouse's Hole",
    look: "brique",
    biome: "city",
    x: 2731,
    y: 8396,
    way: 180,
    base: 5,
    tilt: [0, 0],
    treasure: { u: 0, v: 45, coins: 80, name: "La tirelire de la souris" },
  },
  {
    ...PIPE,
    id: "tuyau-ville",
    name: "Tuyau de Retro City",
    nameEn: "Retro City Pipe",
    biome: "city",
    x: 3598,
    y: 11_974,
    way: 180,
    base: 13.5,
    tilt: [0, 0],
    to: "tuyau-port",
  },
  {
    ...PIPE,
    id: "tuyau-port",
    name: "Tuyau de Neon Harbour",
    nameEn: "Neon Harbour Pipe",
    biome: "city",
    x: 3001,
    y: 9608,
    way: 0,
    base: 8.23,
    tilt: [0.0222, -0.0145],
    to: "tuyau-ville",
  },
  {
    ...PIPE,
    id: "tuyau-usine",
    name: "Tuyau nord de l'usine",
    nameEn: "Factory North Pipe",
    biome: "meadow",
    x: 5856,
    y: 15_512,
    way: 270,
    base: 58.79,
    tilt: [-0.0282, -0.0199],
    to: "tuyau-friche",
  },
  {
    ...PIPE,
    id: "tuyau-friche",
    name: "Tuyau sud de l'usine",
    nameEn: "Factory South Pipe",
    biome: "wasteland",
    x: 6140,
    y: 16_427,
    way: 240,
    base: 78.3,
    tilt: [0, 0],
    to: "tuyau-usine",
  },
  // Le septième trou du Golf des Géants (golf/), derrière la dernière coupe
  {
    ...BURROW,
    id: "terrier-golf",
    name: "Le trou de la taupe",
    nameEn: "The Mole's Hole",
    look: "terre",
    biome: "meadow",
    x: 7282,
    y: 9806,
    way: 285,
    base: 61,
    tilt: [0, 0],
    path: burrow(6),
    treasure: { u: 0, v: 51, coins: 80, name: "La balle en or de la taupe" },
  },
  // (entre les dents de la grande tête de pierre d'Ixcalune, ixcalune/ixcalune-layout.ts)
  {
    ...HOLE,
    ...HOWLER,
    id: "trou-hurleur",
    name: "La bouche du Dieu Hurleur",
    nameEn: "The Howling God's Mouth",
    look: "brique",
    biome: "jungle",
    tilt: [0, 0],
    treasure: { u: 0, v: 44, coins: 80, name: "Le secret du Dieu Hurleur" },
  },
  // (devant le bec de l'avion-cargo, eastcoast/cargo-layout.ts)
  {
    ...BURROW,
    id: "terrier-cargo",
    name: "Le trou du crabe",
    nameEn: "The Crab's Hole",
    look: "sable",
    biome: "beach",
    x: BLACK_BOX[0],
    y: BLACK_BOX[1],
    way: 296,
    base: 52,
    tilt: [0, 0],
    path: burrow(6),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "La boîte noire (elle est orange)",
    },
  },
  // Au pied de la première bosse du Grand Dormeur (sandworm/)
  {
    ...BURROW,
    id: "terrier-dormeur",
    name: "Le terrier de la gerboise",
    nameEn: "The Jerboa's Burrow",
    look: "sable",
    biome: "desert",
    x: 17_215,
    y: 13_620,
    way: 20,
    base: 89.1,
    tilt: [0, 0],
    path: burrow(-6),
    treasure: { u: 0, v: 51, coins: 80, name: "Le butin de la gerboise" },
  },
  // (derrière la spirale de Hautebranche, canopy/canopy-layout.ts)
  {
    ...BURROW,
    id: "terrier-perche",
    name: "Le grenier de l'écureuil",
    nameEn: "The Squirrel's Larder",
    look: "terre",
    biome: "forest",
    x: HOARD.x,
    y: HOARD.y,
    way: HOARD.way,
    base: HOARD.base,
    tilt: [0, 0],
    path: burrow(-6),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "Les noisettes en or de l'écureuil",
    },
  },
  // Sous la boîte aux lettres du Relais des Quatre Vents (relay/)
  {
    ...BURROW,
    id: "terrier-relais",
    name: "Le tri du petit facteur",
    nameEn: "The Tiny Postman's Sorting Room",
    look: "terre",
    biome: "meadow",
    x: onRelay(...LETTERBOX)[0],
    y: onRelay(...LETTERBOX)[1],
    way: wayOf(0, 1),
    base: 74,
    tilt: [0, 0],
    path: burrow(6),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "Une carte postale de chaque lieu",
    },
  },
  // (sous le bord de la terrasse du Grand Planétaire, orrery/orrery-layout.ts)
  {
    ...BURROW,
    id: "terrier-planetaire",
    name: "Le trou du lièvre de Lune",
    nameEn: "The Moon Hare's Hole",
    look: "terre",
    biome: "rock",
    x: HARE.x,
    y: HARE.y,
    way: HARE.way,
    base: HARE.base,
    tilt: [0, 0],
    path: burrow(6),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "Un morceau de Lune (au lait cru)",
    },
  },
  // (dans la berge de l'étang du Grand Barrage, dam/dam-layout.ts)
  {
    ...BURROW,
    id: "terrier-barrage",
    name: "Le garde-manger des castors",
    nameEn: "The Beavers' Larder",
    look: "terre",
    biome: "forest",
    x: LARDER.x,
    y: LARDER.y,
    way: LARDER.way,
    base: LARDER.base,
    tilt: [0, 0],
    path: burrow(6),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "Le tout premier crayon de Maître Quenotte",
    },
  },
  // (dans le grand coquillage de la Plage du Château de sable, beach/beach-layout.ts)
  {
    ...BURROW,
    id: "terrier-plage",
    name: "La loge du bernard-l'ermite",
    nameEn: "The Hermit Crab's Lodge",
    look: "sable",
    biome: "beach",
    x: SHELL.x,
    y: SHELL.y,
    way: SHELL.way,
    base: SHELL.base,
    tilt: [0, 0],
    path: burrow(-6),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "Les trois cornets impayés du bernard-l'ermite",
    },
  },
  // (dans l'étui de la contrebasse du Grand Orchestre, frogs/frogs-layout.ts)
  {
    ...BURROW,
    id: "terrier-orchestre",
    name: "L'étui de la contrebasse",
    nameEn: "The Double Bass Case",
    look: "bois",
    biome: "swamp",
    x: CASE.x,
    y: CASE.y,
    way: CASE.way,
    base: CASE.base,
    tilt: [0, 0],
    path: burrow(5),
    treasure: {
      u: 0,
      v: 51,
      coins: 80,
      name: "Les clés de la contrebassiste",
    },
  },
  // Les cachettes de deux trésors légendaires (treasures/), et deux terriers pour rien
  {
    ...HOLE,
    id: "cachette-ville",
    name: "La boîte de nuit de la souris",
    nameEn: "The Mouse's Nightclub",
    look: "brique",
    biome: "city",
    x: 1520,
    y: 8498,
    way: 270,
    base: 5,
    tilt: [0, 0],
  },
  {
    ...BURROW,
    id: "cachette-bambou",
    name: "Le terrier qui regarde la mer",
    nameEn: "The Burrow Facing the Sea",
    look: "terre",
    biome: "bamboo",
    x: 2188,
    y: 6116,
    way: 90,
    base: 12.25,
    tilt: [0.0064, 0.0312],
    path: burrow(6),
  },
  {
    ...BURROW,
    id: "terrier-vide-1",
    name: "Un terrier à louer",
    nameEn: "A Burrow to Let",
    look: "terre",
    biome: "bamboo",
    x: 4240,
    y: 5320,
    way: 270,
    base: 112.1,
    tilt: [0, 0],
    path: burrow(-6),
  },
  {
    ...BURROW,
    id: "terrier-vide-2",
    name: "Un terrier plein de courants d'air",
    nameEn: "A Very Draughty Burrow",
    look: "terre",
    biome: "bamboo",
    x: 4240,
    y: 6800,
    way: 270,
    base: 56,
    tilt: [0, 0],
    path: burrow(6),
  },
];

export const nookOf = (id: string): Nook | undefined =>
  NOOKS.find((one) => one.id === id);

/** Un point de l'île dans le repère d'un passage */
export function inNook(nook: Nook, x: number, y: number) {
  const a = (nook.way * Math.PI) / 180;
  const dx = (x - nook.x) / S;
  const dy = (y - nook.y) / S;
  return {
    u: dx * Math.cos(a) - dy * Math.sin(a),
    v: dx * Math.sin(a) + dy * Math.cos(a),
  };
}

/** L'inverse : un point d'un passage sur l'île */
export function fromNook(nook: Nook, u: number, v: number) {
  const a = (nook.way * Math.PI) / 180;
  return {
    x: nook.x + (u * Math.cos(a) + v * Math.sin(a)) * S,
    y: nook.y + (v * Math.cos(a) - u * Math.sin(a)) * S,
  };
}

/** Son sol, dans son repère (0 : à la bouche) */
export const nookSlope = (nook: Nook, u: number, v: number): number =>
  nook.tilt[0] * u + nook.tilt[1] * v;

/** Son sol sur l'île */
export const nookFloor = (nook: Nook, u: number, v: number): number =>
  nook.base + nookSlope(nook, u, v) * S;

/** Son dessus : plat */
export const nookTop = (nook: Nook): number => nook.base + nook.tall * S;

/** La galerie à `v` (devant la bouche : comme à la bouche) */
export function sectionAt(nook: Nook, v: number): Omit<NookStation, "v"> {
  const { path } = nook;
  let k = 1;
  while (k < path.length - 1 && v > path[k].v) {
    k++;
  }
  const a = path[k - 1];
  const b = path[k];
  const t = Math.min(1, Math.max(0, (v - a.v) / (b.v - a.v)));
  return {
    u: a.u + (b.u - a.u) * t,
    half: a.half + (b.half - a.half) * t,
    height: a.height + (b.height - a.height) * t,
  };
}

/** Dans la galerie, à `inset` de ses murs */
export function inGallery(
  nook: Nook,
  u: number,
  v: number,
  inset: number
): boolean {
  if (v > nook.path.at(-1)!.v - inset) {
    return false;
  }
  const { u: middle, half } = sectionAt(nook, v);
  return Math.abs(u - middle) <= half - inset;
}

/** De combien (u, v) est dans le bloc gonflé de `margin` (négatif : dehors) */
export const bodyDepth = (nook: Nook, u: number, v: number, margin: number) =>
  Math.min(
    nook.half + margin - Math.abs(u),
    v + margin,
    nook.long + margin - v
  );

/** Un kart un peu sous le dessus s'y pose encore (px) */
const TOP_CATCH = 3 * S;
/** Le gabarit du kart (à l'échelle 1) devant un mur, dans le repère du passage */
const KART_SPAN = 2.5 / S;
/** Le petit kart, lui, frôle les murs de la galerie */
const GALLERY_INSET = 1.2;
/** Pour regrandir : dehors d'autant */
const ROOM = 3 / S;
const NEAR = 90;

/** L'aide à l'entrée : devant la bouche, vers son axe */
const AIM = { ahead: 18, wide: 8, pull: 0.45 };

export class Nooks {
  constructor(readonly all: readonly Nook[] = NOOKS) {}

  /** Le passage dont le bloc est par là (jamais deux proches) */
  near(x: number, y: number): Nook | null {
    // (par indice : demandé des dizaines de fois par image, sans itérateur)

    for (let k = 0; k < this.all.length; k++) {
      const nook = this.all[k];
      if (Math.abs(x - nook.x) < NEAR && Math.abs(y - nook.y) < NEAR) {
        return nook;
      }
    }
    return null;
  }

  /** Le dessus d'un bloc, pour qui est à sa hauteur (NaN : le sol de l'île) */
  at(x: number, y: number, level: number): number {
    const nook = this.near(x, y);
    if (!nook || !(level >= nookTop(nook) - TOP_CATCH)) {
      return Number.NaN;
    }
    const { u, v } = inNook(nook, x, y);
    return bodyDepth(nook, u, v, 0) >= 0 ? nookTop(nook) : Number.NaN;
  }

  /** Le kart ne peut pas aller là : le bloc, sauf sa galerie pour un petit */
  blocks(racer: Racer, x: number, y: number): boolean {
    const nook = this.near(x, y);
    if (!nook || racer.h >= nookTop(nook) - TOP_CATCH) {
      return false;
    }
    const size = racer.size ?? 1;
    const margin = KART_SPAN * size;
    const to = inNook(nook, x, y);
    const deep = bodyDepth(nook, to.u, to.v, margin);
    if (deep <= 0) {
      return false;
    }
    const from = inNook(nook, racer.x, racer.y);
    const within =
      from.v > 0 && inGallery(nook, from.u, from.v, GALLERY_INSET - 0.01);
    if (
      (size <= SHRINK_FITS || within) &&
      inGallery(nook, to.u, to.v, GALLERY_INSET)
    ) {
      return false;
    }
    if (within) {
      return true;
    }
    // (déjà dedans, posé là ou regrandi contre lui : il en sort toujours)
    const was = bodyDepth(nook, from.u, from.v, margin);
    return was <= 0 || deep > was;
  }

  /** Sous le bloc, dans sa galerie */
  inside(x: number, y: number, h: number): Nook | null {
    const nook = this.near(x, y);
    if (!nook || h >= nookTop(nook) - TOP_CATCH) {
      return null;
    }
    const { u, v } = inNook(nook, x, y);
    return v >= 1 && inGallery(nook, u, v, 0) ? nook : null;
  }

  /** La place de regrandir */
  room(x: number, y: number, h: number): boolean {
    const nook = this.near(x, y);
    if (!nook || h >= nookTop(nook) - TOP_CATCH) {
      return true;
    }
    const { u, v } = inNook(nook, x, y);
    return bodyDepth(nook, u, v, ROOM) <= 0;
  }

  /** Devant une bouche, trop grand pour entrer */
  refused(racer: Racer): Nook | null {
    const nook = this.near(racer.x, racer.y);
    if (!nook || racer.airborne || (racer.size ?? 1) <= SHRINK_FITS) {
      return null;
    }
    const { u, v } = inNook(nook, racer.x, racer.y);
    return v > -10 / S &&
      v < 0 &&
      Math.abs(u) < 5 / S &&
      racer.h < nookTop(nook) - 6 * S
      ? nook
      : null;
  }

  /** Le petit kart qui vise une bouche, doucement ramené dans son axe (px, sur l'île) */
  aim(racer: Racer): { dx: number; dy: number } | null {
    const nook = this.near(racer.x, racer.y);
    if (!nook || (racer.size ?? 1) > SHRINK_FITS || racer.speed <= 0) {
      return null;
    }
    const { u, v } = inNook(nook, racer.x, racer.y);
    if (v < -AIM.ahead || v > 4 || Math.abs(u) > AIM.wide) {
      return null;
    }
    if (Math.cos(((racer.rotation - nook.way) * Math.PI) / 180) < 0.7) {
      return null;
    }
    const push = Math.max(-AIM.pull, Math.min(AIM.pull, -u)) * S;
    const a = (nook.way * Math.PI) / 180;
    return { dx: push * Math.cos(a), dy: -push * Math.sin(a) };
  }

  /** Au fond d'un tuyau, vers l'autre bout : où il en ressort (null : non) */
  crossing(racer: Racer) {
    const nook = this.inside(racer.x, racer.y, racer.h);
    const out = nook?.to ? nookOf(nook.to) : undefined;
    if (!nook || !out) {
      return null;
    }
    const { u, v } = inNook(nook, racer.x, racer.y);
    const turn = racer.rotation - nook.way;
    if (v < PIPE_SWAP || Math.cos((turn * Math.PI) / 180) <= 0) {
      return null;
    }
    // (demi-tour : ce qui était à sa droite l'est encore)
    const at = fromNook(out, -u, PIPE_SWAP);
    return {
      out,
      ...at,
      rotation: (((out.way + 180 + turn) % 360) + 360) % 360,
      h: nookFloor(out, -u, PIPE_SWAP),
    };
  }

  /** Le trésor à portée */
  treasureAt(racer: Racer): Nook | null {
    const nook = this.inside(racer.x, racer.y, racer.h);
    if (!nook?.treasure) {
      return null;
    }
    const { u, v } = inNook(nook, racer.x, racer.y);
    const { treasure } = nook;
    return Math.hypot(u - treasure.u, v - treasure.v) < 7 ? nook : null;
  }

  /**
   * La caméra (`eye`, dans la scène : y vers le nord) ramenée vers le kart, jamais dans
   * un bloc ni au-dessus de la voûte de sa galerie
   */
  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    const nook = this.near(kart.x, kart.y);
    if (!nook || kart.h >= nookTop(nook) - TOP_CATCH) {
      return;
    }
    const a = inNook(nook, kart.x, kart.y);
    const b = inNook(nook, eye.x, -eye.y);
    const top = nookTop(nook) + S;
    const free = (u: number, v: number) =>
      bodyDepth(nook, u, v, 1) <= 0 || inGallery(nook, u, v, 0.8);
    if (eye.z < top || inGallery(nook, a.u, a.v, 0)) {
      let t = 0;
      while (
        t < 1 &&
        free(a.u + (b.u - a.u) * (t + 0.1), a.v + (b.v - a.v) * (t + 0.1))
      ) {
        t += 0.1;
      }
      t = Math.min(1, t);
      const at = fromNook(nook, a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t);
      eye.x = at.x;
      eye.y = -at.y;
    }
    const e = inNook(nook, eye.x, -eye.y);
    if (e.v > 0 && inGallery(nook, e.u, e.v, 0)) {
      eye.z = Math.min(
        eye.z,
        nookFloor(nook, e.u, e.v) + (sectionAt(nook, e.v).height - 0.4) * S
      );
    }
  }
}

/** Les emprises où l'herbe ne pousse pas (x0, y0, x1, y1) */
export function nookClearings(
  nooks: readonly Nook[] = NOOKS
): [number, number, number, number][] {
  return nooks.map((nook) => {
    const corners = [
      fromNook(nook, -nook.half, -10),
      fromNook(nook, nook.half, -10),
      fromNook(nook, -nook.half, nook.long),
      fromNook(nook, nook.half, nook.long),
    ];
    return [
      Math.min(...corners.map((c) => c.x)),
      Math.min(...corners.map((c) => c.y)),
      Math.max(...corners.map((c) => c.x)),
      Math.max(...corners.map((c) => c.y)),
    ];
  });
}
