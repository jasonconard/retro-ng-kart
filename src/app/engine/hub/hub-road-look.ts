/**
 * Le revêtement des routes de l'île (island.json `roadSurfaces`,
 * tools/hub/road_surfaces.py) : un nombre le long de chaque route, 1 la terre, 1,5
 * l'empierrée, 2 les pavés, 3 l'asphalte, un mélange entre deux ; 0 : dessinée comme
 * une piste (sa couleur seule). chunks.ts en fait le profil des rubans (ornières,
 * bordure) et l'attribut `hubRoad` de leurs points ; tsl/hub-road.tsl.ts, les motifs
 * au pixel. Les valeurs d'ici servent aux deux.
 */

type Rgb = [number, number, number];

export const ROAD_EARTH = 1;
export const ROAD_STONE = 2;
export const ROAD_ASPHALT = 3;
/** Le tablier d'un pont : des planches (tsl/hub-deck.tsl.ts plankLook), à sa couleur */
export const ROAD_PLANKS = 4;

/**
 * La terre battue d'un chemin selon le biome (sRGB) : le sable tassé, la neige
 * tassée, la latérite, la cendre ; les autres, la terre commune
 */
const EARTH: Record<string, Rgb> = {
  beach: [205, 178, 122],
  meadow: [158, 122, 80],
  forest: [128, 96, 64],
  sakura: [172, 134, 108],
  taiga: [112, 92, 70],
  rock: [122, 108, 94],
  snow: [196, 208, 224],
  jungle: [160, 86, 54],
  volcano: [82, 70, 68],
  desert: [205, 146, 82],
  swamp: [96, 82, 56],
  wasteland: [152, 130, 100],
  mushroom: [96, 78, 88],
  gorge: [170, 116, 78],
  redcanyon: [150, 84, 64],
  crystalwaste: [92, 78, 94],
  forgevalley: [72, 62, 64],
  helcrater: [70, 72, 84],
  bamboo: [138, 112, 72],
  tundra: [132, 114, 84],
  basalt: [84, 82, 82],
  sandstone: [176, 122, 80],
  blacksand: [92, 84, 80],
};
const EARTH_COMMON: Rgb = [146, 114, 78];
/** Les pierres d'un pavage, l'asphalte (street_kit.py ASPHALT) */
export const STONE_COLOR: Rgb = [172, 163, 147];
export const ASPHALT_COLOR: Rgb = [72, 74, 82];

/** La couleur de la terre d'un chemin dans un biome (sRGB) */
export function earthColor(biome: string | undefined): Rgb {
  return (biome !== undefined && EARTH[biome]) || EARTH_COMMON;
}

/** La part de terre d'un revêtement : 1 la terre, 0 les pavés et l'asphalte */
export function earthy(look: number): number {
  return look <= 0 ? 0 : Math.min(1, Math.max(0, (1.75 - look) / 0.75));
}

/** La couleur vue de loin (les routes peintes sur les cases des tuiles lointaines) */
export function farRoadColor(look: number, earth: Rgb): Rgb {
  const [from, to, share]: [Rgb, Rgb, number] =
    look <= ROAD_STONE
      ? [earth, STONE_COLOR, Math.max(0, look - ROAD_EARTH) * 0.8]
      : [STONE_COLOR, ASPHALT_COLOR, look - ROAD_STONE];
  return [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * share) as Rgb;
}

/** Le revêtement à une distance (px) le long d'une route, lu entre ses repères */
export function lookAt(marks: readonly [number, number][], at: number): number {
  let k = 1;
  while (k < marks.length - 1 && marks[k][0] < at) {
    k++;
  }
  const [a, la] = marks[k - 1];
  const [b, lb] = marks[Math.min(k, marks.length - 1)];
  const t = b > a ? Math.min(1, Math.max(0, (at - a) / (b - a))) : 0;
  return la + (lb - la) * t;
}

/** Où sont les ornières (px depuis l'axe) : l'écart des roues, moins sur un sentier */
export function rutAt(half: number): number {
  return Math.min(8, half * 0.5);
}

/** La bordure d'asphalte : sa largeur, sa hauteur (px) */
export const CURB_WIDTH = 3.2;
const CURB_HEIGHT = 0.8;
/** Le creux d'une ornière, le dos d'herbe entre deux, le bord qui plonge (px) */
const RUT_DEPTH = 0.55;
const CROWN = 0.4;
const EDGE_DIP = 0.75;

/**
 * Les points en travers d'un ruban (px depuis l'axe) : ses bords, la bordure ou
 * l'accotement, les ornières, l'axe ; moins sur un sentier étroit
 */
export function roadOffsets(half: number): number[] {
  const side =
    half >= 20
      ? [half, half - 1.4, half - CURB_WIDTH - 0.4, half * 0.55, rutAt(half)]
      : half >= 8
        ? [half, half * 0.8, rutAt(half)]
        : [half, half * 0.5];
  return [...side.map((o) => -o), 0, ...side.reverse()];
}

/**
 * La hauteur d'un point du ruban en plus de son écart au sol (px) : les ornières et
 * le dos d'herbe de la terre, son bord qui plonge ; la bordure de l'asphalte
 */
export function roadProfile(offset: number, half: number, look: number) {
  if (look <= 0) {
    return 0;
  }
  const d = Math.abs(offset);
  const earth = earthy(look);
  const asphalt = Math.max(0, look - ROAD_STONE);
  let z = 0;
  if (half >= 8) {
    const rut = Math.max(0, 1 - Math.abs(d - rutAt(half)) / 3);
    z -= RUT_DEPTH * rut * earth;
    z += CROWN * Math.max(0, 1 - d / 4) * earth;
  }
  if (d >= half - 0.01) {
    // (le bord : au ras du sol, sous la bordure un flanc jusqu'à terre)
    z -= EDGE_DIP + asphalt * 1.4;
  } else if (half >= 20 && d > half - CURB_WIDTH) {
    z += CURB_HEIGHT * asphalt;
  }
  return z;
}
