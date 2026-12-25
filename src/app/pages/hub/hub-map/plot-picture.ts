import type { Decor } from "../../../engine/hub/archipel/decor";
import {
  DecorFamily,
  decorInfo,
} from "../../../engine/hub/archipel/decor-catalog";
import {
  LIQUID,
  Land,
  heightOf,
  shoreOf,
} from "../../../engine/hub/archipel/land";
import { PAINTS, Paint, gridAt } from "../../../engine/hub/archipel/paint";
import { PLOT_SIZE } from "../../../engine/hub/archipel/plot-shape";

/**
 * L'île construite vue du ciel, pour les cartes : ses biomes, ses reliefs ombrés (la
 * lumière vient du nord-ouest, comme sur la carte peinte), ses lacs et ses rivières ; la
 * mer transparente. Une image par terrain, faite quand une carte la demande.
 */

/** Un pixel de l'image : autant de px de la carte */
const STEP = 8;
const SIDE = PLOT_SIZE / STEP;

type Rgb = readonly [number, number, number];
/** Les couleurs de la carte peinte (tools/hub/painted_map.py), un ton plus doux */
const COLORS: Record<Paint, Rgb> = {
  meadow: [143, 181, 82],
  sakura: [231, 160, 190],
  snow: [240, 245, 250],
  desert: [238, 192, 116],
  mushroom: [96, 92, 140],
  bamboo: [98, 148, 92],
  redcanyon: [184, 112, 86],
  forest: [74, 134, 70],
  volcano: [112, 90, 82],
  swamp: [108, 126, 78],
  beach: [236, 217, 160],
  taiga: [78, 116, 98],
  tundra: [170, 158, 114],
  rock: [146, 138, 126],
  jungle: [56, 138, 78],
  gorge: [140, 164, 94],
  crystalwaste: [120, 106, 146],
  wasteland: [186, 174, 142],
  forgevalley: [96, 78, 80],
  basalt: [104, 114, 98],
  blacksand: [82, 78, 82],
  sandstone: [130, 164, 86],
  city: [164, 156, 172],
};
const WATER: Rgb = [86, 178, 212];
const LAVA: Rgb = [255, 118, 40];
/** L'ombre d'une pente : autant de clarté pour un px de haut sur un px de long */
const SHADE = 0.55;

/** Les décors vus du ciel : un rond de cette couleur, par famille ; les petits, rien */
const DECOR: Record<DecorFamily, string | null> = {
  trees: "#3f7f3c",
  rocks: "#8b877f",
  houses: "#b4503c",
  flowers: null,
  party: "#e0ab45",
  trackside: null,
  big: "#7d6a63",
};
/** Certains arbres ont leur couleur à eux */
const OWN: Record<string, string> = {
  sakura: "#e58fb4",
  snowPine: "#8fb0a6",
  autumnTree: "#c9722f",
  ghostTree: "#a9bccb",
  deadTree: "#6d6058",
  toadstool: "#cf4436",
  giantShroom: "#7a58d8",
  dwarfBirch: "#b3622f",
};
const DECOR_SHADOW = "rgba(20, 35, 30, 0.35)";
/** Un petit arbre reste un point (pixels de l'image) */
const LEAST_DOT = 1.3;

/** La dernière image faite d'un terrain, et les décors qu'elle montre */
const pictures = new WeakMap<
  Land,
  { decor: readonly Decor[]; canvas: HTMLCanvasElement }
>();

export function plotPicture(
  land: Land,
  decor: readonly Decor[] = []
): HTMLCanvasElement | null {
  const known = pictures.get(land);
  if (known?.decor === decor) {
    return known.canvas;
  }
  const canvas =
    typeof document === "undefined" ? null : document.createElement("canvas");
  const context = canvas?.getContext("2d");
  if (!canvas || !context) {
    return null;
  }
  canvas.width = canvas.height = SIDE;
  const image = context.createImageData(SIDE, SIDE);
  for (let k = 0; k < SIDE * SIDE; k++) {
    const x = ((k % SIDE) + 0.5) * STEP - PLOT_SIZE / 2;
    const y = (Math.floor(k / SIDE) + 0.5) * STEP - PLOT_SIZE / 2;
    const color = colorAt(land, x, y);
    if (color) {
      image.data.set([...color, 255], k * 4);
    }
  }
  context.putImageData(image, 0, 0);
  const dots = dotsOf(decor);
  for (const shadow of [true, false]) {
    for (const { x, y, r, color } of dots) {
      context.beginPath();
      // (la lumière vient du nord-ouest)
      const away = shadow ? r * 0.45 : 0;
      context.arc(x + away, y + away, r, 0, 2 * Math.PI);
      context.fillStyle = shadow ? DECOR_SHADOW : color;
      context.fill();
    }
  }
  pictures.set(land, { decor, canvas });
  return canvas;
}

/** Les décors qui se voient d'aussi haut (pixels de l'image), les petits d'abord */
export const dotsOf = (decor: readonly Decor[]) =>
  decor
    .flatMap((one) => {
      const { family, reach } = decorInfo(one.kind);
      const color = OWN[one.kind] ?? DECOR[family];
      return color
        ? [
            {
              x: (one.x + PLOT_SIZE / 2) / STEP,
              y: (one.y + PLOT_SIZE / 2) / STEP,
              r: Math.max(LEAST_DOT, (reach * one.scale * 0.8) / STEP),
              color,
            },
          ]
        : [];
    })
    .sort((a, b) => a.r - b.r);

/** La couleur de l'île à cet endroit (px depuis son milieu) ; null : la mer */
export function colorAt(land: Land, x: number, y: number): Rgb | null {
  const k = gridAt(x, y);
  const liquid = land.liquid[k];
  const wet = shoreOf(land, x, y) < 0;
  if (liquid === LIQUID.lava) {
    return LAVA;
  }
  if (wet) {
    return freshNear(land, x, y) ? WATER : null;
  }
  const biome = land.biomes[k] || nearBiome(land, x, y);
  const rgb = COLORS[PAINTS[biome - 1] ?? "beach"];
  const slope =
    (heightOf(land, x + STEP, y + STEP) - heightOf(land, x - STEP, y - STEP)) /
    (2 * STEP);
  const light = Math.max(0.6, Math.min(1.25, 1 + slope * SHADE));
  return rgb.map((value) => Math.min(255, value * light)) as unknown as Rgb;
}

const AROUND = [
  [0, 0],
  [16, 0],
  [-16, 0],
  [0, 16],
  [0, -16],
] as const;

/** Une eau douce, ou la mer ? (au bord, le point le plus proche peut être à terre) */
const freshNear = (land: Land, x: number, y: number) =>
  AROUND.some(
    ([dx, dy]) => land.liquid[gridAt(x + dx, y + dy)] === LIQUID.fresh
  );

const nearBiome = (land: Land, x: number, y: number) =>
  AROUND.map(([dx, dy]) => land.biomes[gridAt(x + dx, y + dy)]).find(
    (biome) => biome > 0
  ) ?? 0;
