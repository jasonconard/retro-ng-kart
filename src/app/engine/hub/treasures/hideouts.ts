import type { Clearing } from "../boss/mushroom-glade";
import type { ClimbWall, Crag } from "../progression/climber";
import type { GhostPost, GhostWay } from "../progression/spectral-places";

/**
 * Le sol des cachettes (treasures.ts), en données posées sur l'île sans la régénérer : les
 * pitons où l'on ne monte pas, les parois, la passerelle de la lanterne. Chacune s'ajoute à
 * la liste de sa capacité (climb-places.ts, spectral-places.ts), qui fait le reste. Les
 * terriers sont avec les autres (nooks.ts), la table de glace aussi (frost-runs.ts). Pur.
 */

export type PillarLook = "gres" | "cime" | "sakura";

/** Un piton rond, son dessus plat et roulant */
export interface Pillar {
  id: string;
  x: number;
  y: number;
  r: number;
  top: number;
  /** Le sol le plus bas à son pied */
  foot: number;
  look: PillarLook;
}

export const PILLARS: readonly Pillar[] = [
  // (dans la gorge de l'ouest : la falaise du nord est à 190 px, trop loin pour un saut)
  {
    id: "gres",
    x: 24_120,
    y: 20_320,
    r: 46,
    top: 158,
    foot: 74,
    look: "gres",
  },
  // (sous le virage de la route gelée)
  {
    id: "montagne",
    x: 17_790,
    y: 6090,
    r: 46,
    top: 294,
    foot: 212,
    look: "cime",
  },
  // (au milieu des cerisiers : son escalier ne se voit qu'à la lanterne)
  {
    id: "sakura",
    x: 6100,
    y: 7360,
    r: 34,
    top: 146,
    foot: 76,
    look: "sakura",
  },
];

/** Leur sol, posé sur l'île (KartClimb.crags) */
export const pillarCrags = (): Crag[] =>
  PILLARS.map(({ x, y, r, top }) => ({ kind: "round", x, y, r, top }));

/** Les deux pierres levées où l'on monte aux griffes */
export const TREASURE_WALLS: readonly ClimbWall[] = [
  {
    id: "pierre-scarabee",
    x: 16_760,
    y: 14_440,
    way: 180,
    base: 89.1,
    height: 104,
    width: 46,
    rock: 92,
    depth: 80,
    look: "roche",
    stone: "ocre",
  },
  {
    id: "rocher-orgue",
    x: 27_660,
    y: 11_060,
    way: 180,
    base: 95,
    height: 92,
    width: 46,
    rock: 96,
    depth: 84,
    look: "roche",
  },
];

export const PETAL_WAY: GhostWay = {
  id: "petales",
  name: "L'Escalier de pétales",
  line: [
    [6334, 7396, 72.4],
    [6290, 7386, 82],
    [6240, 7374, 101],
    [6190, 7365, 121],
    [6148, 7360, 139],
    [6122, 7360, 146],
  ],
};
export const PETAL_POSTS: readonly GhostPost[] = [
  { place: "petales", x: 6338, y: 7364, z: 72.4 },
  { place: "petales", x: 6330, y: 7430, z: 72.4 },
];

/** Rien ne pousse sous les pitons, ni là où se pose un objet */
export const PILLAR_CLEARINGS: readonly Clearing[] = PILLARS.map(
  ({ x, y, r }) => ({ x, y, r: r + 16 })
);
