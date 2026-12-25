import type {
  BiomeTool,
  ReliefTool,
} from "../../../engine/hub/archipel/land-tools";
import type { Paint } from "../../../engine/hub/archipel/paint";
import {
  PX_PER_METRE,
  Range,
  ShapeFamily,
  ShapeKind,
  infoOf,
} from "../../../engine/hub/archipel/shapes";
import type { TextKey } from "../../../shared/i18n/i18n.service";
import type { ToolTile } from "./archipel-tools.component";

export const RELIEF_TOOLS: readonly ToolTile<ReliefTool>[] = [
  { id: "place", icon: "plus", label: "arch.tool.place" },
  { id: "pick", icon: "mouse-pointer-2", label: "arch.tool.pick" },
  { id: "soften", icon: "brush", label: "arch.tool.brush" },
  { id: "erase", icon: "trash-2", label: "arch.tool.erase" },
];

export const BIOME_TOOLS: readonly ToolTile<BiomeTool>[] = [
  { id: "paint", icon: "brush", label: "arch.tool.brush" },
  { id: "fill", icon: "paint-bucket", label: "arch.tool.fill" },
  { id: "sample", icon: "pipette", label: "arch.tool.sample" },
  { id: "even", icon: "spline", label: "arch.tool.even" },
];

export type ShapeFilter = "all" | ShapeFamily;
export const SHAPE_FAMILIES: readonly { id: ShapeFilter; label: TextKey }[] = [
  { id: "all", label: "arch.shapes.all" },
  { id: "high", label: "arch.shapes.high" },
  { id: "low", label: "arch.shapes.low" },
  { id: "coast", label: "arch.shapes.coast" },
];

const GRASS = "#7fc04a";
const SHADE = "#5e9e37";
const STONE = "#8d8f98";
const WATER = "#4fc3df";

/** La vignette d'une forme (120 × 56) : ses aplats, du fond vers l'avant */
export const SHAPE_ART: Record<
  ShapeKind,
  readonly { d: string; fill: string }[]
> = {
  hill: [{ d: "M0 56c25 0 35-42 60-42s35 42 60 42z", fill: GRASS }],
  mountain: [
    { d: "M0 56l60-56 60 56z", fill: STONE },
    { d: "M40 19l20-19 20 19-12 7-10-8-8 9z", fill: "#f4f8ff" },
  ],
  plateau: [
    { d: "M4 56l20-36h72l20 36z", fill: "#c08a55" },
    { d: "M24 20h72l6 10h-84z", fill: GRASS },
  ],
  ramp: [
    { d: "M0 56l112-42v42z", fill: SHADE },
    { d: "M0 56l112-42v10l-92 32z", fill: GRASS },
  ],
  cliff: [
    { d: "M34 56v-46h82v46z", fill: STONE },
    { d: "M34 10h82v10h-82z", fill: GRASS },
  ],
  volcano: [
    { d: "M0 56l44-48h32l44 48z", fill: "#5a3d3a" },
    { d: "M44 8h32l-10 16-8-6-6 10z", fill: "#ff7a2e" },
  ],
  valley: [{ d: "M0 12c30 0 36 32 60 32s30-32 60-32v44h-120z", fill: SHADE }],
  lake: [
    { d: "M0 30h120v26h-120z", fill: SHADE },
    { d: "M18 30h84c-6 18-78 18-84 0z", fill: WATER },
  ],
  river: [
    { d: "M0 24h120v32h-120z", fill: SHADE },
    { d: "M44 24h16c0 12 24 18 18 32h-28c8-12-10-18-6-32z", fill: WATER },
  ],
  cove: [
    { d: "M0 30h70c-10 8 6 18-10 26h-60z", fill: "#f3dc9c" },
    { d: "M70 34h50v22h-60c16-8 0-14 10-22z", fill: WATER },
  ],
};

/** Ce que veulent dire `height` et `size` pour ces formes-là (shapes.ts) */
const WORDS: Partial<Record<ShapeKind, { height?: TextKey; size?: TextKey }>> =
  {
    ramp: { size: "arch.length" },
    valley: { height: "arch.depth", size: "arch.length" },
    river: { height: "arch.width", size: "arch.length" },
    cove: { height: "arch.reach" },
  };

/** Un curseur d'un panneau : en mètres, ou en centièmes (sa valeur : un mot) */
export interface Dial<T extends string> {
  id: T;
  label: TextKey;
  min: number;
  max: number;
  value: number;
  /** Null : des mètres */
  word: TextKey | null;
  /** Le nombre que dit ce mot */
  n?: number | string;
}

const metres = <T extends string>(
  id: T,
  label: TextKey,
  [min, max]: Range | readonly [number, number],
  px: number
): Dial<T> => ({
  id,
  label,
  min: min / PX_PER_METRE,
  max: max / PX_PER_METRE,
  value: px / PX_PER_METRE,
  word: null,
});
const share = <T extends string>(
  id: T,
  label: TextKey,
  value: number,
  word: TextKey
): Dial<T> => ({ id, label, min: 0, max: 100, value: value * 100, word });

/** Ce que vaut un curseur, dans l'unité du moteur */
export const dialValue = ({ word }: Dial<string>, value: number) =>
  word ? value / 100 : value * PX_PER_METRE;

function roundWord(round: number): TextKey {
  if (round < 0.34) {
    return "arch.round.sharp";
  }
  return round < 0.67 ? "arch.round.medium" : "arch.round.soft";
}

/** Les curseurs d'une forme */
export function shapeDials(shape: {
  kind: ShapeKind;
  height: number;
  size: number;
  round: number;
}): Dial<"height" | "size" | "round">[] {
  const { height, size } = infoOf(shape.kind);
  const words = WORDS[shape.kind];
  return [
    ...(height
      ? [metres("height", words?.height ?? "arch.height", height, shape.height)]
      : []),
    metres("size", words?.size ?? "arch.width", size, shape.size),
    share("round", "arch.round", shape.round, roundWord(shape.round)),
  ];
}

/** Les curseurs d'un pinceau : d'un bord à l'autre, son bord */
export function brushDials(
  { radius, edge }: { radius: number; edge: number },
  [min, max]: readonly [number, number]
): Dial<"radius" | "edge">[] {
  return [
    metres("radius", "arch.size", [min * 2, max * 2], radius * 2),
    share(
      "edge",
      "arch.edge",
      edge,
      edge < 0.5 ? "arch.edge.sharp" : "arch.edge.soft"
    ),
  ];
}

/** Ce que change au pinceau l'un de ces curseurs, à cette valeur */
export function brushChange(dial: Dial<"radius" | "edge">, value: number) {
  const amount = dialValue(dial, value);
  return dial.id === "radius" ? { radius: amount / 2 } : { edge: amount };
}

/** Agrandir, réduire un pinceau d'un cran (touches, manette) */
export const BRUSH_STEP = 1.15;

/**
 * Le lieu du carnet dont la photo montre ce biome (carnet-catalog.ts) ; ses vignettes
 * en sont tirées (tools/archipel/biome_thumbs.py)
 */
export const BIOME_PLACE: Record<Paint, string> = {
  meadow: "moulins",
  sakura: "temple-sakura",
  snow: "frost-peak",
  desert: "oasis",
  mushroom: "champignons",
  bamboo: "bambou-allee",
  redcanyon: "canyon-rouge",
  forest: "foret-potage",
  volcano: "fonderie-volcan",
  swamp: "marais",
  beach: "chateau-de-sable",
  taiga: "scierie-grands-pins",
  tundra: "toundra-camp",
  rock: "telepherique",
  jungle: "ixcalune",
  gorge: "gorge-rouage",
  crystalwaste: "cristaux",
  wasteland: "usine-robots",
  forgevalley: "lava-works",
  basalt: "basalte-marches",
  blacksand: "cote-noire",
  sandstone: "gres-belvedere",
  city: "retro-city",
};

export const biomeThumb = (paint: Paint) =>
  `assets/hub/archipel/biomes/${paint}.webp`;
