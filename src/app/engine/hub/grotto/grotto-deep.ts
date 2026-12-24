/**
 * LE BOYAU DE LA GROTTE ENGLOUTIE, au grand fond (deep/deep-layout.ts), dans la falaise
 * de son coin nord-est, coupé du reste : une salle claire sous les remous, un puits où
 * l'eau remonte (il faut piquer pour le descendre), un coude sous la roche, une salle
 * aux lueurs et sa colonne de bulles. Pur ; repère (u, v) du fond.
 */

type Spot = readonly [u: number, v: number];

/** La salle d'entrée : un couloir large autour de cette ligne */
export const HALL: { line: readonly Spot[]; r: number; floor: number } = {
  line: [
    [2770, 290],
    [2930, 330],
  ],
  r: 88,
  floor: -130,
};
/** Le puits, dans son sol ; l'eau y remonte plus fort qu'un kart ne se laisse couler */
export const WELL = {
  u: 2950,
  v: 332,
  r: 46,
  floor: -330,
  rise: 0.42,
} as const;
/** Le coude, sous la roche : son milieu, sa hauteur au bout */
export const ELBOW: readonly Spot[] = [
  [2950, 332],
  [3000, 432],
  [3110, 468],
  [3215, 412],
  [3320, 290],
];
/** La salle aux lueurs, sous la caverne */
export const GLOW_HALL = { u: 3330, v: 280, r: 92, floor: -286 } as const;

/** Les deux passages : au pied du rocher, en mer ; le bassin de la caverne */
export const GROTTO_GATES = [
  {
    id: "grotte",
    zone: "boyau",
    sea: { x: 9915, y: 1085 },
    u: 2745,
    v: 283,
    way: 76,
    floor: HALL.floor,
  },
  {
    id: "caverne",
    zone: "boyau",
    sea: { x: 9828, y: 838 },
    u: 3350,
    v: 262,
    way: 225,
    floor: GLOW_HALL.floor,
    // (il ressort face à la plage, la lumière reste sous la voûte)
    out: 270,
    beam: 0.24,
  },
] as const;

/** Son trésor à lui, au plus creux du coude */
export const ELBOW_CHEST = {
  id: "boyau-coude",
  u: 3112,
  v: 480,
  up: 0,
  turn: 1.6,
  coins: 80,
} as const;
