import type { Point } from "../../models/point";
import type { Racer } from "../../models/racer";
import { type Post, Solids } from "../eastcoast/solids";
import { ISLET, LAKE, TITAN_ARENA } from "../boss/titan-crater";

/**
 * Où les roues d'obsidienne (obsidian.ts) servent : trois passages balisés (des bornes de
 * basalte aux veines qui luisent), hors des domaines de course, et le trésor de l'îlot du
 * Titan. Le premier s'essaie d'un bond, le deuxième est une descente, le troisième finit
 * sur l'îlot. On en ressort toujours sans la capacité : repêché, on revient sur la
 * dernière berge, JAMAIS sur l'îlot (`lavaBound`). Pur.
 */
/** Une borne : x, y, le sol sous elle (px) */
export type LavaPost = readonly [x: number, y: number, z: number];

export interface LavaPassage {
  id: string;
  name: string;
  /** Le chemin sur la lave (px de la carte), d'une berge à l'autre */
  path: readonly (readonly [number, number])[];
  /**
   * Ses bornes, sur les berges (x, y, le sol sous elles) : écrites ici, l'île n'étant pas
   * toute chargée quand on les pose ; obsidian-places.spec.ts les compare à l'île
   */
  gates: readonly LavaPost[];
  /** De petits piquets le long du chemin */
  stakes: readonly LavaPost[];
  /** D'où l'essayer (hubDebug.obsidienne) : là, tourné vers le chemin */
  from: readonly [number, number];
}

const at = (dx: number, dy: number): readonly [number, number] => [
  TITAN_ARENA.x + dx,
  TITAN_ARENA.y + dy,
];

export const LAVA_PASSAGES: readonly LavaPassage[] = [
  {
    id: "gue",
    name: "Le Gué des Forges",
    path: [
      [25_351, 7197],
      [25_379, 7113],
    ],
    gates: [
      [25_312, 7212, 71],
      [25_372, 7232, 71],
      [25_363, 7086, 69],
      [25_410, 7132, 69],
    ],
    stakes: [],
    from: [25_325, 7275],
  },
  {
    id: "coulee",
    name: "La Coulée",
    path: [
      [24_690, 7225],
      [24_712, 7165],
      [24_800, 7150],
      [24_928, 7162],
      [25_010, 7090],
      [25_072, 7020],
      [25_190, 7012],
      [25_250, 6938],
      [25_285, 6892],
      [25_330, 6862],
      [25_440, 6860],
      [25_490, 6815],
      [25_540, 6790],
    ],
    gates: [
      [24_650, 7228, 109],
      [24_733, 7233, 101],
      [25_500, 6860, 52],
      [25_590, 6860, 50],
    ],
    stakes: [
      [24_861, 7188, 70],
      [24_945, 7093, 70],
      [25_069, 7080, 71],
      [25_122, 6978, 70],
      [25_251, 6993, 69],
      [25_249, 6867, 70],
      [25_377, 6894, 63],
      [25_448, 6800, 55],
    ],
    from: [24_672, 7345],
  },
  {
    id: "lac",
    name: "Le lac du Titan",
    // (le Titan dort au milieu : on le contourne)
    path: [
      at(-84, -148),
      at(-88, -218),
      at(-68, -272),
      at(ISLET.x - ISLET.r, ISLET.y + 2),
    ],
    gates: [
      [22_792, 8118, 40],
      [22_862, 8144, 40],
    ],
    stakes: [],
    from: at(-88, -96),
  },
];

export interface LavaTreasure extends Point {
  /** Le dessus de l'îlot (px) */
  z: number;
  id: string;
  name: string;
  coins: number;
}

/** Le coffre au milieu de l'îlot, derrière le Titan */
export const LAVA_TREASURE: LavaTreasure = {
  id: "ilot-titan",
  name: "L'or fondu du Titan",
  coins: 120,
  x: TITAN_ARENA.x + ISLET.x,
  y: TITAN_ARENA.y + ISLET.y,
  z: 43,
};
/** Le trésor à portée du kart (px) */
const TREASURE_REACH = 15;

export const lavaTreasureAt = (x: number, y: number): LavaTreasure | null =>
  Math.hypot(x - LAVA_TREASURE.x, y - LAVA_TREASURE.y) < TREASURE_REACH
    ? LAVA_TREASURE
    : null;

/**
 * Une terre entourée de lave (l'îlot) : on n'y revient pas d'une chute, on y serait
 * prisonnier sans la capacité
 */
export function lavaBound(x: number, y: number): boolean {
  const { x: cx, y: cy } = TITAN_ARENA;
  return (
    Math.hypot(x - cx - LAKE.x, y - cy - LAKE.y) < LAKE.r + 2 ||
    Math.hypot(x - LAVA_TREASURE.x, y - LAVA_TREASURE.y) < ISLET.r + 30
  );
}

/** Les bornes arrêtent le kart : la grande et ses deux petites (obsidian-view.ts lavaMarks) */
export const LAVA_POSTS: readonly Post[] = LAVA_PASSAGES.flatMap(({ gates }) =>
  gates.flatMap(([x, y, z], k): Post[] => [
    { x, y, r: 5, over: z + 30 },
    ...[0, 1].map((n): Post => {
      const a = k * 1.9 + n * 2.3;
      return {
        x: x + Math.cos(a) * 6,
        y: y - Math.sin(a) * 6,
        r: 3.4,
        over: z + 9 + n * 5,
      };
    }),
  ])
);
const posts = new Solids([], LAVA_POSTS);
export const lavaPostBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean => posts.blocks(racer, x, y);
