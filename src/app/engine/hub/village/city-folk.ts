import type { VillagerLook } from "../hub-props";
import { ADULT, CHILD } from "./village-folk";

/**
 * Les passants de la ville (Retro City et la Visite Urbaine : retro_city.py,
 * visite_urbaine.py), en données : seuls, à deux ou un adulte et un enfant, ils vont et
 * viennent sur les trottoirs, entre la chaussée et la rangée de lampadaires et
 * d'arbres, et font le tour du lac du parc. Muets : aucune bulle au bord d'une piste.
 */

type Point = readonly [number, number];

/** Une silhouette : qui la compose (décalage en travers, taille, couleurs) */
export interface PasserGroup {
  people: readonly { aside: number; scale: number; look: VillagerLook }[];
}

const LOOKS: readonly VillagerLook[] = [
  look("#c0392b", "#8e2a20", "#2b2f3a", "#1b1e26"),
  look("#2f6fb0", "#24568a", "#e8dcc0", "#c4b48e"),
  look("#d8a531", "#ae8224", "#5a3a28", "#3f281b"),
  look("#3d8b5f", "#2d6a48", "#d9d9e2", "#a9a9b8"),
  look("#7a4fa0", "#5c3a7c", "#f0c64a", "#c09a30"),
  look("#e07a9a", "#b85a7a", "#3b4a6b", "#29354f"),
  look("#4a4f5c", "#353945", "#b33a3a", "#862a2a"),
  look("#e6e2d6", "#bdb8a8", "#4a7a8c", "#355a68"),
];

function look(
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string
): VillagerLook {
  return { tunic, tunicDark, hat, hatDark };
}

const one = (n: number): PasserGroup => ({
  people: [{ aside: 0, scale: ADULT, look: LOOKS[n] }],
});
const two = (n: number, m: number, scale = ADULT): PasserGroup => ({
  people: [
    { aside: -2, scale: ADULT, look: LOOKS[n] },
    { aside: 2, scale, look: LOOKS[m] },
  ],
});

/** Les silhouettes (un maillage chacune, partagé par tous ceux qui la portent) */
export const PASSER_GROUPS: readonly PasserGroup[] = [
  one(0),
  two(1, 5),
  one(3),
  two(2, 7, CHILD),
  one(6),
  two(4, 0),
  one(7),
  two(5, 3, CHILD),
];

/** Un passant : sa boucle à pied (px de la carte), sa vitesse (px/s), son départ (px) */
export interface Passer {
  group: number;
  path: readonly Point[];
  speed: number;
  from: number;
}

/** Un passant tous les (px de trottoir) */
const SPACING = 45;
/** L'écart entre l'aller et le retour (px) */
const LANE = 1.5;

/** Les trottoirs : le coin du quartier, ses segments (px du quartier : u0, v0, u1, v1) */
export const CITY_SIDEWALKS: readonly {
  corner: Point;
  segments: readonly (readonly [number, number, number, number])[];
}[] = [
  {
    // (Retro City : la rue du nord, Central Park South, Central Park West)
    corner: [2450, 12_250],
    segments: [
      [420, 146.5, 940, 146.5],
      [490, 234, 740, 234],
      [820, 234, 940, 234],
      [420, 966, 940, 966],
      [420, 1053.5, 860, 1053.5],
      [940, 1053.5, 1160, 1053.5],
      [286.5, 270, 286.5, 460],
      [286.5, 790, 286.5, 940],
    ],
  },
  {
    // (la Visite Urbaine : ses boulevards, son avenue, la place du restaurant)
    corner: [3400, 13_830],
    segments: [
      [240, 140.5, 1000, 140.5],
      [240, 219.5, 700, 219.5],
      [140.5, 240, 140.5, 960],
      [219.5, 240, 219.5, 500],
      [219.5, 560, 219.5, 960],
      [240, 1059.5, 510, 1059.5],
      [240, 980.5, 500, 980.5],
      [1139.5, 240, 1139.5, 510],
      [1060.5, 240, 1060.5, 460],
      [620, 604, 770, 604],
    ],
  },
];

/** Le tour du lac du parc (retro_city.py LAKE et ses allées) */
const LAKE = { x: 3210, y: 12_720, rx: 149, ry: 169, walkers: 10 };

function passers(): Passer[] {
  const all: Passer[] = [];
  const add = (path: readonly Point[], from: number) => {
    const n = all.length;
    all.push({
      group: (n * 5 + (n >> 3)) % PASSER_GROUPS.length,
      path,
      speed: 8 + ((n * 7) % 5) * 1.3,
      from,
    });
  };
  for (const { corner, segments } of CITY_SIDEWALKS) {
    for (const [u0, v0, u1, v1] of segments) {
      const length = Math.hypot(u1 - u0, v1 - v0);
      const sx = (-(v1 - v0) / length) * LANE;
      const sy = ((u1 - u0) / length) * LANE;
      const at = (u: number, v: number, side: number): Point => [
        corner[0] + u + sx * side,
        corner[1] + v + sy * side,
      ];
      const path = [
        at(u0, v0, 1),
        at(u1, v1, 1),
        at(u1, v1, -1),
        at(u0, v0, -1),
      ];
      const count = Math.max(1, Math.round(length / SPACING));
      for (let k = 0; k < count; k++) {
        // (répartis sur l'aller et le retour, pas en rang)
        add(path, ((k + 0.37 * (k % 3)) * 2 * length) / count);
      }
    }
  }
  const ring = Array.from({ length: 32 }, (_, k): Point => {
    const a = (k / 32) * Math.PI * 2;
    return [LAKE.x + Math.cos(a) * LAKE.rx, LAKE.y + Math.sin(a) * LAKE.ry];
  });
  for (let k = 0; k < LAKE.walkers; k++) {
    add(k % 2 ? ring : [...ring].reverse(), k * 97);
  }
  return all;
}

export const CITY_PASSERS: readonly Passer[] = passers();
