/**
 * Une île de l'archipel posée dans la mer : sa case de la carte, son terrain fabriqué
 * sur l'appareil au même format que les régions exportées (island.ts), son rivage
 * pour les vagues (hub-water.ts). Ce qu'il y a dessus : land.ts.
 */
import {
  ATTR_LAVA,
  ATTR_WATER,
  type IslandInfo,
  type LocalRegion,
  WADE_SHIFT,
} from "../island";
import { type Decor, decorProps, toDecor } from "./decor";
import { BARE, GRASS, LIQUID, Land, landOf, shoreOf } from "./land";
import { PAINTS, gridAt, paintIndex } from "./paint";
import { offShore } from "./plot-shape";
import type { PlotBase } from "./track-line";

export { GRASS };

/** Les emplacements, dans l'ordre où ils s'ouvrent : leur case de la carte */
export const PLOTS: readonly { id: string; rx: number; ry: number }[] = [
  { id: "archipel-1", rx: 7, ry: 10 },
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

/** Le milieu de la case d'un emplacement (px de la carte), son herbe */
export function plotBase(
  info: Pick<IslandInfo, "region" | "cell">,
  plot: { rx: number; ry: number }
): PlotBase {
  const size = info.region * info.cell;
  return { x: (plot.rx + 0.5) * size, y: (plot.ry + 0.5) * size, h: GRASS };
}

/** Le terrain d'une île et ses décors, au format d'une région */
export function plotRegion(
  info: Pick<
    IslandInfo,
    "region" | "cell" | "heightUnit" | "biomes" | "propTypes"
  >,
  plot: { rx: number; ry: number },
  land: Land = landOf(BARE),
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
    ...decorProps(info, plotBase(info, plot), decor),
  ];
  return { heights, attrs, shore, props };
}

/** Un morceau du sol lit ses voisins jusqu'à cette distance (cases) */
const READ_AROUND = 6;

type Points = Pick<LocalRegion, "heights" | "attrs" | "shore">;

/** Où deux terrains d'une île diffèrent (px de la carte, un peu au large) ; null : nulle part */
export function changedBox(
  info: Pick<IslandInfo, "region" | "cell">,
  plot: { rx: number; ry: number },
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
  const at = (region: number, point: number) =>
    (region * info.region + point) * info.cell;
  return i1 < 0
    ? null
    : [
        at(plot.rx, i0 - READ_AROUND),
        at(plot.ry, j0 - READ_AROUND),
        at(plot.rx, i1 + READ_AROUND),
        at(plot.ry, j1 + READ_AROUND),
      ];
}

/** Les palmiers, là où la plage est encore une plage, sans décor dessus */
function palms(
  info: Pick<IslandInfo, "region" | "cell" | "propTypes">,
  plot: { rx: number; ry: number },
  land: Land,
  decor: readonly Decor[]
): number[][] {
  const palm = info.propTypes.indexOf("palm");
  if (palm < 0) {
    return [];
  }
  const base = plotBase(info, plot);
  return PALMS.flatMap(([angle, back], k) => {
    const at = offShore(angle, -back);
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

/** Les rives d'un emplacement pour les vagues : sa case, la distance à la terre */
export function plotShore(
  info: Pick<IslandInfo, "region" | "cell">,
  plot: { rx: number; ry: number },
  land: Land = landOf(BARE)
): ShorePatch {
  const base = plotBase(info, plot);
  const half = (info.region * info.cell) / 2;
  return {
    box: [base.x - half, base.y - half, base.x + half, base.y + half],
    distance: (x, y) => -shoreOf(land, x - base.x, y - base.y),
  };
}

/** Un morceau du rivage refait : sa boîte (px), la distance à la côte (+ en mer) */
export interface ShorePatch {
  box: readonly [number, number, number, number];
  distance: (x: number, y: number) => number;
}
