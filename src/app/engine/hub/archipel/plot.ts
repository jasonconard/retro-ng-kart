/**
 * Une île de l'archipel posée dans la mer : son milieu, n'importe où au large, son
 * terrain fabriqué sur l'appareil au même format que les régions exportées (posé
 * par-dessus : Island.setPatch), son rivage pour les vagues (hub-water.ts). Ce qu'il y
 * a dessus : land.ts.
 */
import {
  ATTR_LAVA,
  ATTR_WATER,
  type IslandInfo,
  type LocalRegion,
  WADE_SHIFT,
} from "../island";
import { type Decor, decorProps, toDecor } from "./decor";
import { GRASS, LIQUID, Land, bareOf, landOf, shoreOf } from "./land";
import { PAINTS, gridAt, paintIndex } from "./paint";
import { type Coast, PLOT_SIZE, offShore, shoreDistance } from "./plot-shape";
import type { PlotBase } from "./track-line";

export { GRASS };

export interface Plot {
  id: string;
  /** Son milieu (px de la carte), sur un point de la grille (16 px) */
  x: number;
  y: number;
  /** Sa côte à elle : son rang (plot-shape.ts) */
  coast: Coast;
  /** Payé une fois, en pièces ; 0 : offert */
  price: number;
}

/** Où est une île, sa côte */
type Spot = Readonly<Pick<Plot, "x" | "y" | "coast">>;

/**
 * Les emplacements, dans l'ordre où ils s'ouvrent : un anneau autour de l'île du prélude
 * (11 040, 21 260), de l'est à l'ouest par le sud ; au nord, le détroit est trop étroit.
 * 200 px de mer au moins autour de chacun ; à l'ouest, l'îlot de la tortue (6976, 21 700)
 */
export const PLOTS: readonly Plot[] = [
  { id: "archipel-1", x: 14_352, y: 21_008, coast: 0, price: 0 },
  { id: "archipel-2", x: 13_344, y: 23_296, coast: 1, price: 3000 },
  { id: "archipel-3", x: 11_104, y: 23_840, coast: 2, price: 6000 },
  { id: "archipel-4", x: 8752, y: 23_264, coast: 3, price: 10_000 },
  { id: "archipel-5", x: 7952, y: 20_480, coast: 4, price: 15_000 },
];

/** Une course sur une île construite (son id), pas sur un circuit de l'île */
export const isPlot = (id: string) => PLOTS.some((plot) => plot.id === id);

/** La pente du rivage lissé (par case), sur les côtes exportées */
const SHORE_SLOPE = 0.55;
/** Un palmier garde ses pieds sur la plage, hors de l'eau (px) */
const PALM_DRY = 6;

/** Un décor posé contre un palmier de la plage le remplace (px) */
const PALM_CLEAR = 6;

/** Les palmiers de la plage : leur direction, leur recul depuis l'eau (px) */
const PALMS: readonly (readonly [number, number])[] = [
  [0.35, 16],
  [0.42, 13],
  [1.2, 15],
  [2.05, 14],
  [2.13, 17],
  [2.9, 15],
  [3.7, 13],
  [4.3, 16],
  [4.38, 14],
  [5.2, 15],
  [5.85, 14],
];

/** Le milieu d'un emplacement (px de la carte), par son rang */
export const plotMiddle = (at: number): Spot => PLOTS[at];

/** Le coin nord-ouest de son terrain (points de la grille) */
export const plotCorner = (
  info: Pick<IslandInfo, "region" | "cell">,
  { x, y }: Spot
): { i: number; j: number } => ({
  i: x / info.cell - info.region / 2,
  j: y / info.cell - info.region / 2,
});

/**
 * L'île la plus proche de ce point (px de la carte) parmi les `count` premières, à
 * moins de `reach` px de sa côte ; -1 : aucune
 */
export function plotNear(
  x: number,
  y: number,
  count: number,
  reach: number
): number {
  let best = -1;
  let ashore = -reach;
  for (let k = 0; k < Math.min(count, PLOTS.length); k++) {
    const dx = x - PLOTS[k].x;
    const dy = y - PLOTS[k].y;
    if (Math.abs(dx) < PLOT_SIZE && Math.abs(dy) < PLOT_SIZE) {
      const distance = shoreDistance(k, dx, dy);
      if (distance > ashore) {
        best = k;
        ashore = distance;
      }
    }
  }
  return best;
}

/** Le milieu d'un emplacement (px de la carte), son herbe */
export const plotBase = ({ x, y, coast }: Spot): PlotBase => ({
  x,
  y,
  h: GRASS,
  coast,
});

/** Le terrain d'une île et ses décors, au format d'une région */
export function plotRegion(
  info: Pick<
    IslandInfo,
    "region" | "cell" | "heightUnit" | "biomes" | "propTypes"
  >,
  plot: Spot,
  land: Land = landOf(bareOf(plot.coast)),
  decor: readonly Decor[] = []
): LocalRegion {
  const count = land.heights.length;
  const heights = new Int16Array(count);
  const attrs = new Uint16Array(count);
  const shore = new Int8Array(count);
  const biome = (id: string) =>
    Math.max(
      0,
      info.biomes.findIndex((one) => one.id === id)
    );
  // (0 : la mer ; ensuite les biomes peints, dans leur ordre)
  const biomes = [biome("sea"), ...PAINTS.map((paint) => biome(paint))];
  for (let k = 0; k < count; k++) {
    const liquid = land.liquid[k];
    const wet = liquid === LIQUID.sea || liquid === LIQUID.fresh;
    const cells = land.shore[k] / info.cell;
    const slope = Math.round(-128.5 * Math.tanh(cells * SHORE_SLOPE));
    shore[k] = wet
      ? Math.max(1, Math.min(127, slope))
      : Math.min(-1, Math.max(-127, slope));
    heights[k] = Math.round(land.heights[k] / info.heightUnit);
    attrs[k] = biomes[land.biomes[k]];
    if (wet) {
      // (trois cases de hauts-fonds, de moins en moins, puis le large)
      const wade = Math.max(0, 3 - Math.floor(-cells));
      attrs[k] |= ATTR_WATER | (wade << WADE_SHIFT);
    } else if (liquid === LIQUID.lava) {
      attrs[k] |= ATTR_LAVA;
    }
  }
  const props = [
    ...palms(info, plot, land, decor),
    ...decorProps(info, plotBase(plot), decor),
  ];
  return { heights, attrs, shore, props };
}

/** Tout son terrain (px de la carte) */
export const plotBox = ({ x, y }: Spot): [number, number, number, number] => {
  const half = PLOT_SIZE / 2;
  return [x - half, y - half, x + half, y + half];
};

/** Un morceau du sol lit ses voisins jusqu'à cette distance (cases) */
const READ_AROUND = 6;

type Points = Pick<LocalRegion, "heights" | "attrs" | "shore">;

/** Où deux terrains d'une île diffèrent (px de la carte, un peu au large) ; null : nulle part */
export function changedBox(
  info: Pick<IslandInfo, "region" | "cell">,
  plot: Spot,
  was: Points,
  now: Points
): [number, number, number, number] | null {
  const side = info.region + 1;
  let [i0, j0, i1, j1] = [side, side, -1, -1];
  for (let k = 0; k < now.heights.length; k++) {
    if (
      was.heights[k] !== now.heights[k] ||
      was.attrs[k] !== now.attrs[k] ||
      was.shore?.[k] !== now.shore?.[k]
    ) {
      const [i, j] = [k % side, Math.floor(k / side)];
      i0 = Math.min(i0, i);
      i1 = Math.max(i1, i);
      j0 = Math.min(j0, j);
      j1 = Math.max(j1, j);
    }
  }
  const corner = plotCorner(info, plot);
  return i1 < 0
    ? null
    : [
        (corner.i + i0 - READ_AROUND) * info.cell,
        (corner.j + j0 - READ_AROUND) * info.cell,
        (corner.i + i1 + READ_AROUND) * info.cell,
        (corner.j + j1 + READ_AROUND) * info.cell,
      ];
}

/** Les palmiers, là où la plage est encore une plage, sans décor dessus */
function palms(
  info: Pick<IslandInfo, "region" | "cell" | "propTypes">,
  plot: Spot,
  land: Land,
  decor: readonly Decor[]
): number[][] {
  const palm = info.propTypes.indexOf("palm");
  if (palm < 0) {
    return [];
  }
  const base = plotBase(plot);
  return PALMS.flatMap(([angle, back], k) => {
    const at = offShore(plot.coast, angle, -back);
    const here = gridAt(at.x, at.y);
    return land.shore[here] > PALM_DRY &&
      land.biomes[here] === paintIndex("beach") &&
      land.heights[here] < GRASS &&
      !decor.some((one) => toDecor(one, at.x, at.y) < PALM_CLEAR)
      ? [
          [
            palm,
            Math.round(base.x + at.x),
            Math.round(base.y + at.y),
            90 + ((k * 37) % 40),
            (k * 97) % 360,
            0,
          ],
        ]
      : [];
  });
}

/** La mer s'assombrit jusqu'à 300 px des côtes (hub-water.ts) : tant autour du terrain */
const SHORE_AROUND = 256;

/** Où l'image des vagues suit un emplacement : ses environs (px de la carte) */
export function plotSea(
  info: Pick<IslandInfo, "region" | "cell">,
  { x, y }: Spot
): ShorePatch["box"] {
  const reach = (info.region * info.cell) / 2 + SHORE_AROUND;
  return [x - reach, y - reach, x + reach, y + reach];
}

/** Les rives d'un emplacement pour les vagues : ses environs, la distance à la terre */
export function plotShore(
  info: Pick<IslandInfo, "region" | "cell">,
  plot: Spot,
  land: Land = landOf(bareOf(plot.coast))
): ShorePatch {
  const base = plotBase(plot);
  const half = (info.region * info.cell) / 2;
  return {
    box: plotSea(info, plot),
    distance: (x, y) => {
      const [dx, dy] = [x - base.x, y - base.y];
      // (hors du terrain, plus que la mer : la côte de l'île telle quelle)
      return Math.max(Math.abs(dx), Math.abs(dy)) > half
        ? -shoreDistance(plot.coast, dx, dy)
        : -shoreOf(land, dx, dy);
    },
  };
}

/** Un morceau du rivage refait : sa boîte (px), la distance à la côte (+ en mer) */
export interface ShorePatch {
  box: readonly [number, number, number, number];
  distance: (x: number, y: number) => number;
}
