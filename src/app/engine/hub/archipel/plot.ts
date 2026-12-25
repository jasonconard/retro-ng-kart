/**
 * Une île de l'archipel posée dans la mer : sa case de la carte, son terrain fabriqué
 * sur l'appareil au même format que les régions exportées (island.ts), son rivage
 * pour les vagues (hub-water.ts). Étape 1 : une île plate, sa plage, ses palmiers.
 */
import {
  ATTR_WATER,
  type IslandInfo,
  type LocalRegion,
  WADE_SHIFT,
} from "../island";
import { offShore, shoreDistance } from "./plot-shape";
import type { PlotBase } from "./track-line";

/** Les emplacements, dans l'ordre où ils s'ouvrent : leur case de la carte */
export const PLOTS: readonly { id: string; rx: number; ry: number }[] = [
  { id: "archipel-1", rx: 7, ry: 10 },
];

/** Une course sur une île construite (son id), pas sur un circuit de l'île */
export const isPlot = (id: string) => PLOTS.some((plot) => plot.id === id);

/** L'herbe à cette hauteur (px), la mer à 0 ; elle y monte sur cette distance (px) */
export const GRASS = 12;
const BEACH = 70;
/** La plage dépasse de l'eau d'autant (px), comme les côtes de l'île */
const BEACH_EDGE = 1.8;
/** Le sable s'arrête à cette distance de la côte (px) */
const SAND = 58;
/** La pente du rivage lissé (par case), sur les côtes exportées */
const SHORE_SLOPE = 0.55;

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

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Le terrain d'une île neuve, au format d'une région */
export function plotRegion(
  info: Pick<
    IslandInfo,
    "region" | "cell" | "heightUnit" | "biomes" | "propTypes"
  >,
  plot: { rx: number; ry: number }
): LocalRegion {
  const side = info.region + 1;
  const heights = new Int16Array(side * side);
  const attrs = new Uint16Array(side * side);
  const shore = new Int8Array(side * side);
  const biome = (id: string) =>
    Math.max(
      0,
      info.biomes.findIndex((one) => one.id === id)
    );
  const [sea, beach, grass] = [biome("sea"), biome("beach"), biome("meadow")];
  const middle = info.region / 2;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const k = j * side + i;
      const d = shoreDistance(
        (i - middle) * info.cell,
        (j - middle) * info.cell
      );
      const cells = d / info.cell;
      const slope = -128.5 * Math.tanh(cells * SHORE_SLOPE);
      shore[k] = Math.max(-127, Math.min(127, Math.round(slope))) || 1;
      if (d > 0) {
        const rise = smooth(Math.min(1, d / BEACH));
        heights[k] = Math.round(
          (BEACH_EDGE + (GRASS - BEACH_EDGE) * rise) / info.heightUnit
        );
        attrs[k] = d < SAND ? beach : grass;
      } else {
        // (trois cases de hauts-fonds, de moins en moins, puis le large)
        const wade = Math.max(0, 3 - Math.floor(-cells));
        attrs[k] = ATTR_WATER | (wade << WADE_SHIFT) | sea;
      }
    }
  }
  const base = plotBase(info, plot);
  const palm = info.propTypes.indexOf("palm");
  const props =
    palm < 0
      ? []
      : PALMS.map(([angle, back], k) => {
          const at = offShore(angle, -back);
          return [
            palm,
            Math.round(base.x + at.x),
            Math.round(base.y + at.y),
            90 + ((k * 37) % 40),
            (k * 97) % 360,
            0,
          ];
        });
  return { heights, attrs, shore, props };
}

/** Le rivage d'un emplacement pour les vagues : sa case, la distance à la côte */
export function plotShore(
  info: Pick<IslandInfo, "region" | "cell">,
  plot: { rx: number; ry: number }
): ShorePatch {
  const base = plotBase(info, plot);
  const half = (info.region * info.cell) / 2;
  return {
    box: [base.x - half, base.y - half, base.x + half, base.y + half],
    distance: (x, y) => -shoreDistance(x - base.x, y - base.y),
  };
}

/** Un morceau du rivage refait : sa boîte (px), la distance à la côte (+ en mer) */
export interface ShorePatch {
  box: readonly [number, number, number, number];
  distance: (x: number, y: number) => number;
}
