import type { BoostPad } from "../hub-boost";
import type { IslandStrip } from "../hub-platforms";

/**
 * LES PLAISIRS DES COURSES, circuit par circuit : mini-tremplins, planches de vitesse et
 * pièces. Toujours d'un côté de la route, jamais sur toute sa largeur : on les prend ou on
 * les évite. Les tremplins et les planches restent en balade, les pièces ne sortent qu'en
 * course. Leurs places sont relevées une fois pour toutes sur la ligne du circuit et le
 * sol de l'île (px, hauteurs absolues) : rien n'est calculé ici.
 *
 * Deux circuits témoins pour l'instant (28 décembre 2026) : le dosage validé, les autres.
 */

/** La hauteur du bord d'un mini-tremplin, comme ceux du palais (gala-hops.ts) */
export const HOP_RISE = 4;

export interface RaceTreats {
  /** La pente du sol du kart (hub-platforms.ts) : elle finit net, il décolle */
  hops: readonly IslandStrip[];
  pads: readonly BoostPad[];
  /** x, y, la hauteur où elle flotte : au-dessus de la route, ou sur la courbe d'un saut */
  coins: readonly (readonly [number, number, number])[];
}

export const RACE_TREATS: Readonly<Record<string, RaceTreats>> = {
  city: {
    hops: [
      { a: [3142.9, 12_420, 22.4], b: [3118.9, 12_420, 26], half: 11 },
      { a: [3321.2, 13_248, 51.7], b: [3345.2, 13_248, 56.1], half: 11 },
    ],
    pads: [[2991.1, 13_278, 0, 45.8, 46.6]],
    coins: [
      [3100.9, 12_420, 31.2],
      [3083.9, 12_420, 32.3],
      [3066.9, 12_420, 32.4],
      [3049.9, 12_420, 31.6],
      [3032.9, 12_420, 29.9],
      [3363.2, 13_248, 61.9],
      [3380.2, 13_248, 63.5],
      [3397.2, 13_248, 64.2],
      [3414.2, 13_248, 64],
      [3431.2, 13_248, 62.8],
      [3700, 13_100.3, 57.8],
      [3700, 13_086.3, 57.3],
      [3700.1, 13_072.3, 56.9],
      [3700.1, 13_058.3, 56.4],
      [3700.1, 13_044.3, 56],
      [3442.6, 12_663.9, 39.4],
      [3443.7, 12_649.9, 39],
      [3444.8, 12_636, 38.6],
      [3445.9, 12_622, 38.1],
      [3447, 12_608, 37.7],
    ],
  },
  "soup-forest": {
    hops: [
      { a: [9756.5, 7236.8, 88.8], b: [9752.5, 7260.4, 93.3], half: 11 },
      { a: [9805.7, 6866.7, 86.6], b: [9803.3, 6890.6, 91], half: 11 },
    ],
    pads: [[9156, 7488.5, 159.5, 118.8, 124.3]],
    coins: [
      [9749.5, 7278.2, 99.1],
      [9746.7, 7295, 100.9],
      [9743.9, 7311.7, 101.6],
      [9741.1, 7328.5, 101.5],
      [9738.3, 7345.3, 100.4],
      [9398.6, 7556.4, 114.9],
      [9386.1, 7550.1, 115.1],
      [9373.6, 7543.9, 115.3],
      [9361, 7537.7, 115.5],
      [9348.5, 7531.4, 115.9],
      [9007.7, 6948.2, 91.1],
      [9000.2, 6936.3, 88.8],
      [8992.8, 6924.5, 86.7],
      [8985.4, 6912.6, 85],
      [8978, 6900.7, 83.4],
      [9801.6, 6908.5, 96.8],
      [9799.9, 6925.4, 98.4],
      [9798.3, 6942.3, 99.1],
      [9796.6, 6959.3, 98.9],
      [9794.9, 6976.2, 97.7],
    ],
  },
};

export const treatStrips = (): IslandStrip[] =>
  Object.values(RACE_TREATS).flatMap(({ hops }) => [...hops]);

export const treatPads = (): BoostPad[] =>
  Object.values(RACE_TREATS).flatMap(({ pads }) => [...pads]);
