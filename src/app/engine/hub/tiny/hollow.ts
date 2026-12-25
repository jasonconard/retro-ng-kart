import type { LowPolyBuilder, Vec } from "../../world/lowpoly";

/**
 * UN CREUX : des galeries, des salles et des puits taillés dans un volume plein, donnés
 * par une seule fonction de distance (`clear` : > 0 dans le vide, la distance au mur ;
 * < 0 dans la matière). Les roues, la caméra et le dessin lisent la même : ce qu'on voit
 * est ce qui arrête. Pur, sauf `carve`, qui en tire les facettes. Les racines du vieil
 * arbre (oldtree/) et la dernière salle du sanctuaire (sanctuary/) en sont faites.
 *
 * Le repère est celui du lieu (u en travers, v vers le fond, z au-dessus de sa base).
 */

export type Spot = readonly [u: number, v: number];

/** Une galerie : son axe, sa demi-largeur, sa voûte (`tall` ≥ `half`), son sol */
export interface HollowLane {
  kind: "lane";
  floor: number;
  half: number;
  tall: number;
  points: readonly Spot[];
  /** Le sol à chacun de ses points (sans : `floor` partout) */
  floors?: readonly number[];
}

/** Le sol d'une pièce sous un point */
export function pieceFloor(piece: HollowPiece, u: number, v: number): number {
  if (piece.kind === "room" || !piece.floors) {
    return piece.floor;
  }
  const { k, t } = alongLine(piece.points, u, v);
  const [a, b] = [piece.floors[k], piece.floors[k + 1]];
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

/** Une salle ronde : en dôme (`tall` < `r`), ou un puits (`tall` > `r`) */
export interface HollowRoom {
  kind: "room";
  floor: number;
  u: number;
  v: number;
  r: number;
  tall: number;
  /**
   * Un pan plat (une paroi à grimper) : la matière reprend au-delà de `d` vers (nu, nv)
   * depuis son milieu, jusqu'à la hauteur `to`
   */
  cut?: { nu: number; nv: number; d: number; to: number };
}

export type HollowPiece = HollowLane | HollowRoom;

/** La distance (en plan) au plus près d'une ligne, et où (part de ce tronçon) */
export function alongLine(
  points: readonly Spot[],
  u: number,
  v: number
): { away: number; k: number; t: number } {
  let away = Infinity;
  let at = 0;
  let share = 0;
  for (let k = 0; k + 1 < points.length; k++) {
    const [au, av] = points[k];
    const [bu, bv] = points[k + 1];
    const du = bu - au;
    const dv = bv - av;
    const t = ((u - au) * du + (v - av) * dv) / (du * du + dv * dv);
    const s = Math.min(1, Math.max(0, t));
    const d = Math.hypot(u - au - du * s, v - av - dv * s);
    if (d < away) {
      away = d;
      at = k;
      share = t;
    }
  }
  return { away, k: at, t: share };
}

const lineAway = (points: readonly Spot[], u: number, v: number): number => {
  let away = Infinity;
  for (let k = 0; k + 1 < points.length; k++) {
    const [au, av] = points[k];
    const [bu, bv] = points[k + 1];
    const du = bu - au;
    const dv = bv - av;
    const t = Math.min(
      1,
      Math.max(0, ((u - au) * du + (v - av) * dv) / (du * du + dv * dv))
    );
    away = Math.min(away, Math.hypot(u - au - du * t, v - av - dv * t));
  }
  return away;
};

/** Les murs ne sont jamais tout à fait droits : d'autant (unités du lieu) */
const ROUGH = 0.9;
const rough = (u: number, v: number, z: number): number =>
  ROUGH * Math.sin(u * 0.23 + z * 0.17) * Math.sin(v * 0.21 + z * 0.11 + 1.3);

/** Le vide d'une seule pièce (son sol compris) */
export function pieceClear(
  piece: HollowPiece,
  u: number,
  v: number,
  z: number
): number {
  const up = z - pieceFloor(piece, u, v);
  const [half, away] =
    piece.kind === "lane"
      ? [piece.half, lineAway(piece.points, u, v)]
      : [piece.r, Math.hypot(u - piece.u, v - piece.v)];
  const { tall } = piece;
  let free: number;
  if (tall < half) {
    // (un dôme aplati)
    free = (1 - Math.hypot(away / half, Math.max(0, up) / tall)) * tall;
  } else {
    const over = up - (tall - half);
    free = half - (over > 0 ? Math.hypot(away, over) : away);
  }
  free += rough(u, v, z);
  if (piece.kind === "room" && piece.cut) {
    const { nu, nv, d, to } = piece.cut;
    const beyond = d - (u - piece.u) * nu - (v - piece.v) * nv;
    free = Math.min(free, Math.max(beyond, z - to));
  }
  return Math.min(free, up);
}

export class Hollow {
  constructor(readonly pieces: readonly HollowPiece[]) {}

  /** Le vide en un point : la distance au mur le plus proche (< 0 : dans la matière) */
  clear(u: number, v: number, z: number, among = this.pieces): number {
    let best = -Infinity;
    for (const piece of among) {
      const free = pieceClear(piece, u, v, z);
      if (free > best) {
        best = free;
      }
    }
    return best;
  }
}

const EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

/**
 * Les facettes d'un creux (« surface nets ») : un point par case que le mur traverse, au
 * milieu de ses arêtes coupées. `box` : ses coins ; `paint` : la couleur d'une facette
 * d'après son milieu et ce qu'elle regarde (`up` : 1 un sol, −1 une voûte), null : aucune
 */
export function carve(
  b: LowPolyBuilder,
  hollow: Hollow,
  box: {
    from: readonly [number, number, number];
    to: readonly [number, number, number];
  },
  cell: number,
  paint: (
    u: number,
    v: number,
    z: number,
    up: number,
    k: number
  ) => string | null,
  place: (u: number, v: number, z: number) => Vec
) {
  const { from, to } = box;
  const size = from.map((a, i) => Math.ceil((to[i] - a) / cell) + 1);
  const [nu, nv, nz] = size;
  const id = (i: number, j: number, k: number) => i + nu * (j + nv * k);
  const values = new Map<number, number>();
  const verts = new Map<number, [number, number, number]>();
  const at = (i: number, j: number, k: number) =>
    [from[0] + i * cell, from[1] + j * cell, from[2] + k * cell] as const;
  const B = 8;
  const far = (B * cell * Math.sqrt(3)) / 2 + ROUGH + cell;
  // (par blocs : ceux où passe un mur, et les seules pièces qui en sont proches)
  const value = (
    i: number,
    j: number,
    k: number,
    among: readonly HollowPiece[]
  ) => {
    const key = id(i, j, k);
    let found = values.get(key);
    if (found === undefined) {
      found = hollow.clear(...at(i, j, k), among);
      values.set(key, found);
    }
    return found;
  };
  for (let bk = 0; bk < nz; bk += B) {
    for (let bj = 0; bj < nv; bj += B) {
      for (let bi = 0; bi < nu; bi += B) {
        const [cu, cv, cz] = at(bi + B / 2, bj + B / 2, bk + B / 2);
        const among = hollow.pieces.filter(
          (piece) => pieceClear(piece, cu, cv, cz) > -far
        );
        if (among.length === 0 || hollow.clear(cu, cv, cz, among) > far) {
          continue;
        }
        for (let k = bk; k < Math.min(bk + B, nz - 1); k++) {
          for (let j = bj; j < Math.min(bj + B, nv - 1); j++) {
            for (let i = bi; i < Math.min(bi + B, nu - 1); i++) {
              const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) =>
                value(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2), among)
              );
              let n = 0;
              const sum: [number, number, number] = [0, 0, 0];
              for (const [a, c] of EDGES) {
                const [fa, fc] = [corners[a], corners[c]];
                if (fa > 0 === fc > 0) {
                  continue;
                }
                const t = fa / (fa - fc);
                n++;
                for (let axis = 0; axis < 3; axis++) {
                  const pa = (a >> axis) & 1;
                  const pc = (c >> axis) & 1;
                  sum[axis] += pa + (pc - pa) * t;
                }
              }
              if (n > 0) {
                const [u, v, z] = at(i, j, k);
                verts.set(id(i, j, k), [
                  u + (sum[0] / n) * cell,
                  v + (sum[1] / n) * cell,
                  z + (sum[2] / n) * cell,
                ]);
              }
            }
          }
        }
      }
    }
  }
  // Une facette par arête coupée de la grille : les quatre cases autour d'elle
  const steps = [1, nu, nu * nv];
  let count = 0;
  for (const key of verts.keys()) {
    const inside = values.get(key);
    // (au bord de la grille : la case d'avant serait celle d'une autre rangée)
    const edge = [
      key % nu,
      Math.floor(key / nu) % nv,
      Math.floor(key / (nu * nv)),
    ];
    if (inside === undefined || edge.includes(0)) {
      continue;
    }
    for (let axis = 0; axis < 3; axis++) {
      const other = values.get(key + steps[axis]);
      if (other === undefined || inside > 0 === other > 0) {
        continue;
      }
      const [p, q] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
      const four = [key, key - p, key - p - q, key - q].map((one) =>
        verts.get(one)
      );
      if (four.some((one) => !one)) {
        continue;
      }
      const c = four as [number, number, number][];
      // (elle regarde vers le vide)
      const ring = inside > 0 ? [c[3], c[2], c[1], c[0]] : c;
      for (const [x, y, z] of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const [a, d, e] = [ring[x], ring[y], ring[z]];
        const [u, v, h] = [0, 1, 2].map((i) => (a[i] + d[i] + e[i]) / 3);
        const n = [
          (d[1] - a[1]) * (e[2] - a[2]) - (d[2] - a[2]) * (e[1] - a[1]),
          (d[2] - a[2]) * (e[0] - a[0]) - (d[0] - a[0]) * (e[2] - a[2]),
          (d[0] - a[0]) * (e[1] - a[1]) - (d[1] - a[1]) * (e[0] - a[0]),
        ];
        const long = Math.hypot(...n);
        if (long === 0) {
          continue;
        }
        const color = paint(u, v, h, n[2] / long, count++);
        if (color) {
          b.tri(place(...a), place(...d), place(...e), color);
        }
      }
    }
  }
}
