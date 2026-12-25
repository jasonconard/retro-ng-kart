import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import {
  CLAW_MARK,
  jitter,
  lowPoly,
  pick,
  quad,
  slashes,
} from "../progression/climb-models";
import { TINY_WORLD } from "../progression/shrink";
import { carve } from "../tiny/hollow";
import {
  ALTAR,
  type BlockMass,
  COLUMNS,
  DOOR,
  HEART,
  HEART_HOLLOW,
  KEEPER,
  MASSES,
  MOUTH,
  type Mass,
  type MassKind,
  NAVE,
  PADS,
  PARTITIONS,
  type PadId,
  type RoundMass,
  SEALS,
  SHRINE,
  TOWER,
  Z,
  massDepth,
  massTop,
} from "./sanctuary";

/**
 * Le sanctuaire dessiné (sanctuary.ts : ses masses mêmes, pierre par pierre), dans son
 * repère : x vers la droite de qui entre (−u), y vers le fond, z au-dessus de `base`.
 * Low-poly, une couleur par facette, dans la matière des îlots. Chaque salle montre son
 * pouvoir sans un mot : des vagues, des griffures, des ailes, des karts qui rapetissent.
 */

const TURN = Math.PI * 2;
export const at = (u: number, v: number, z = 0): Vec => [-u, v, z];

const STONE = [
  "#c2b48c",
  "#b3a681",
  "#cebf98",
  "#a79b79",
  "#bbad88",
  "#b0a486",
];
/** La pierre que la mousse gagne */
const GREENED = ["#94a06c", "#87965f", "#9fa877", "#7f8d5c"];
const DAMP = ["#7d8472", "#727a69", "#888d79", "#6a7263"];
const SUNK = ["#4d7d85", "#447079", "#588b91", "#3d666f"];
const PAVE = ["#c8c1a8", "#b9b39b", "#d2cbb3", "#aeaa93"];
const MOSS = ["#7f9a55", "#73904c", "#8aa35f", "#6a8547"];
const LEAF = ["#3f7f45", "#4d9150", "#357039", "#62a656"];
const BAND = ["#55504f", "#625c59", "#4a4646", "#6e6763"];
const GOLD = "#e0b64c";
const PALE = "#fff1cf";
const DARK = "#4b4a45";
/** La couleur de chaque sceau (l'ordre de SEALS) */
export const SEAL_TINTS = ["#4fc8ff", "#ff9a2e", "#e9f6ff", "#8df07a"] as const;
/** Sous le relief : les murs descendent jusque-là */
const ROOT = -14;
const TILE = 15;

// ---- La maçonnerie ----

const GRAVE: ReadonlySet<MassKind> = new Set([
  "colonne",
  "stele",
  "brasero",
  "gardien",
  "fanal",
]);
const BUILT = MASSES.filter((mass) => !GRAVE.has(mass.kind));

/** Un point pris dans une autre masse : la facette qui le regarde ne se voit pas */
const buried = (own: Mass, u: number, v: number, z: number): boolean =>
  BUILT.some(
    (mass) =>
      mass !== own &&
      massDepth(mass, u, v) > 0 &&
      massTop(mass, v) > z &&
      (mass.z0 ?? -Infinity) < z
  );

const inNave = (u: number, v: number) =>
  Math.abs(u - NAVE.u) <= NAVE.half + 0.7 && v > NAVE.v0 && v < NAVE.v1;

/** La mousse vient par grandes taches, jamais une pierre seule au hasard */
const mossy = (a: number, c: number, from: number) =>
  Math.sin(a * 0.037 + 1.7) * Math.sin(c * 0.043 + 0.6) +
    Math.sin(a * 0.091 + c * 0.067) * 0.35 >
  from;

function stoneColor(u: number, v: number, z: number, k: number): string {
  if (z < Z.water - 1 && inNave(u, v)) {
    return pick(SUNK, k);
  }
  const wet = jitter(k, 7, 3);
  if (z < 14 + wet * 14) {
    return pick(DAMP, k);
  }
  return mossy(u, v + z, 0.62 + wet * 0.25) ? pick(GREENED, k) : pick(STONE, k);
}

/** Un pan de mur en pierres, leurs joints décalés d'un rang à l'autre */
function masonry(
  b: LowPolyBuilder,
  own: Mass,
  line: {
    from: readonly [number, number];
    to: readonly [number, number];
    /** Vers l'extérieur */
    out: readonly [number, number];
  },
  seed: number,
  tile = TILE
) {
  const [[u0, v0], [u1, v1]] = [line.from, line.to];
  const long = Math.hypot(u1 - u0, v1 - v0);
  const spot = (t: number) => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t] as const;
  const low = own.z0 ?? ROOT;
  const high = Math.max(massTop(own, v0), massTop(own, v1));
  const rows = Math.max(1, Math.round((high - low) / (tile * 0.8)));
  const count = Math.max(1, Math.round(long / tile));
  let k = seed * 13;
  for (let row = 0; row < rows; row++) {
    const z0 = low + ((high - low) * row) / rows;
    const z1 = low + ((high - low) * (row + 1)) / rows;
    const cuts = [0];
    for (let i = 0; i <= count; i++) {
      const cut =
        (i + (row % 2 ? 0.5 : 0) + jitter(i, row, seed) * 0.22) / count;
      if (cut > cuts.at(-1)! + 0.3 / count && cut < 1 - 0.3 / count) {
        cuts.push(cut);
      }
    }
    cuts.push(1);
    for (let i = 0; i + 1 < cuts.length; i++) {
      k++;
      const [a, c] = [spot(cuts[i]), spot(cuts[i + 1])];
      const [ta, tc] = [massTop(own, a[1]), massTop(own, c[1])];
      if (z0 >= Math.max(ta, tc)) {
        continue;
      }
      const mid = spot((cuts[i] + cuts[i + 1]) / 2);
      const eye = [mid[0] + line.out[0] * 0.6, mid[1] + line.out[1] * 0.6];
      const middle = (z0 + Math.min(z1, Math.max(ta, tc))) / 2;
      // (cachée de haut en bas seulement : sinon un bout manquerait)
      if (
        buried(own, eye[0], eye[1], z0 + 0.3) &&
        buried(own, eye[0], eye[1], middle) &&
        buried(own, eye[0], eye[1], z1 - 0.3)
      ) {
        continue;
      }
      quad(
        b,
        [
          at(a[0], a[1], Math.min(z0, ta)),
          at(c[0], c[1], Math.min(z0, tc)),
          at(c[0], c[1], Math.min(z1, tc)),
          at(a[0], a[1], Math.min(z1, ta)),
        ],
        stoneColor(eye[0], eye[1], middle, Math.floor(k * 1.7))
      );
    }
  }
}

function blockFaces(b: LowPolyBuilder, mass: BlockMass, seed: number) {
  const { u0, u1, v0, v1 } = mass;
  const sides = [
    { from: [u1, v0], to: [u0, v0], out: [0, -1] },
    { from: [u0, v1], to: [u1, v1], out: [0, 1] },
    { from: [u0, v0], to: [u0, v1], out: [-1, 0] },
    { from: [u1, v1], to: [u1, v0], out: [1, 0] },
  ] as const;
  for (const [k, side] of sides.entries()) {
    masonry(b, mass, side, seed + k);
  }
  paving(b, mass, seed);
  if (mass.z0 !== undefined) {
    quad(
      b,
      [
        at(u0, v0, mass.z0),
        at(u0, v1, mass.z0),
        at(u1, v1, mass.z0),
        at(u1, v0, mass.z0),
      ],
      DAMP[0]
    );
  }
}

/** Le dessus d'un bloc : de grandes dalles, la mousse par plaques */
function paving(b: LowPolyBuilder, mass: BlockMass, seed: number) {
  const { u0, u1, v0, v1 } = mass;
  const cuts = new Set<number>([v0, v1]);
  if (typeof mass.top !== "number") {
    for (const [v] of mass.top) {
      if (v > v0 && v < v1) {
        cuts.add(v);
      }
    }
  }
  const knots = [...cuts].sort((a, c) => a - c);
  const rows: number[] = [];
  for (let k = 0; k + 1 < knots.length; k++) {
    const n = Math.max(1, Math.round((knots[k + 1] - knots[k]) / 16));
    for (let i = 0; i < n; i++) {
      rows.push(knots[k] + ((knots[k + 1] - knots[k]) * i) / n);
    }
  }
  rows.push(v1);
  const cols = Math.max(1, Math.round((u1 - u0) / 16));
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i < cols; i++) {
      const edge = (n: number, row: number) =>
        u0 +
        ((u1 - u0) *
          (n + (n > 0 && n < cols ? jitter(n, row, seed) * 0.2 : 0))) /
          cols;
      const [a, c] = [edge(i, j), edge(i + 1, j)];
      const [va, vc] = [rows[j], rows[j + 1]];
      const [mu, mv] = [(a + c) / 2, (va + vc) / 2];
      const z = massTop(mass, mv);
      if (buried(mass, mu, mv, z + 0.5)) {
        continue;
      }
      const k = Math.floor(j * 5 + i * 3 + jitter(i, j, seed) * 6);
      const green = mossy(
        mu,
        mv,
        (mass.kind === "sol" ? -0.35 : 0.45) + jitter(i, j, seed + 4) * 0.3
      );
      const color =
        z < Z.water && inNave(mu, mv)
          ? pick(SUNK, k)
          : green
            ? pick(MOSS, k)
            : pick(PAVE, k);
      quad(
        b,
        [
          at(a, va, massTop(mass, va)),
          at(c, va, massTop(mass, va)),
          at(c, vc, massTop(mass, vc)),
          at(a, vc, massTop(mass, vc)),
        ],
        color
      );
    }
  }
}

/** Un quartier du dessus de la tour, du bord au petit temple (dessous : son sol à lui) */
function towerTop(
  b: LowPolyBuilder,
  p: readonly [number, number],
  q: readonly [number, number],
  i: number
) {
  const rings = 4;
  const between = ([u, v]: readonly [number, number], k: number): Vec => {
    const [du, dv] = [u - SHRINE.u, v - SHRINE.v];
    const long = Math.hypot(du, dv);
    const inner = SHRINE.r - 0.4;
    const r = inner + ((long - inner) * k) / rings;
    return at(SHRINE.u + (du / long) * r, SHRINE.v + (dv / long) * r, Z.tower);
  };
  for (let k = 0; k < rings; k++) {
    const [a, c] = [between(p, k), between(q, k)];
    // (contre le mur sud, le bord est tout près : une bande suffit)
    const [d, e] = [between(p, k + 1), between(q, k + 1)];
    const middle = [-(a[0] + e[0]) / 2, (a[1] + e[1]) / 2] as const;
    // (la pierre nue sous la cible et les petits karts peints)
    const clear = Math.abs(middle[0] - SHRINE.u) > 20 || middle[1] < SHRINE.v;
    quad(
      b,
      [a, c, e, d],
      pick(
        clear && mossy(...middle, 0.45) ? MOSS : PAVE,
        i * 3 + k * 5 + Math.floor(jitter(i, k, 3) * 3)
      )
    );
  }
}

function roundFaces(
  b: LowPolyBuilder,
  mass: RoundMass,
  sides: number,
  seed: number,
  tile = TILE
) {
  const { u, v, r } = mass;
  const top = mass.top as number;
  const spot = (i: number, out = r) => {
    const a = (i / sides) * TURN;
    return [u + Math.sin(a) * out, v + Math.cos(a) * out] as const;
  };
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * TURN;
    masonry(
      b,
      mass,
      {
        from: spot(i),
        to: spot(i + 1),
        out: [Math.sin(a), Math.cos(a)],
      },
      seed + i,
      tile
    );
    if (mass.kind === "tour") {
      towerTop(b, spot(i), spot(i + 1), i);
      continue;
    }
    const [p, q] = [spot(i), spot(i + 1)];
    const [pi, qi] = [spot(i, r * 0.55), spot(i + 1, r * 0.55)];
    quad(
      b,
      [at(...p, top), at(...q, top), at(...qi, top), at(...pi, top)],
      pick(
        mossy(...spot(i, r * 0.8), 0.45) ? MOSS : PAVE,
        i * 3 + seed + Math.floor(jitter(i, 3, seed) * 3)
      )
    );
    b.tri(at(...pi, top), at(...qi, top), at(u, v, top), pick(PAVE, i * 3));
  }
}

// ---- Les quatre signes ----

type Flat = (x: number, y: number) => Vec;

const lozenge = (
  b: LowPolyBuilder,
  on: Flat,
  [ax, ay]: readonly [number, number],
  [bx, by]: readonly [number, number],
  wide: number,
  color: string,
  bright: boolean
) => {
  const long = Math.hypot(bx - ax, by - ay);
  const [nx, ny] = [(-(by - ay) / long) * wide, ((bx - ax) / long) * wide];
  const [mx, my] = [ax * 0.6 + bx * 0.4, ay * 0.6 + by * 0.4];
  b.tri(on(ax, ay), on(mx + nx, my + ny), on(bx, by), color, true, bright);
  b.tri(on(ax, ay), on(bx, by), on(mx - nx, my - ny), color, true, bright);
};

/** Un kart de profil, large de 2·s */
function kartSign(
  b: LowPolyBuilder,
  on: Flat,
  s: number,
  color: string,
  bright: boolean
) {
  const p = (x: number, y: number) => on(x * s, y * s);
  const flat = (...c: readonly [number, number][]) => {
    for (let k = 1; k + 1 < c.length; k++) {
      b.tri(p(...c[0]), p(...c[k]), p(...c[k + 1]), color, true, bright);
    }
  };
  flat([-1, -0.25], [1, -0.25], [0.8, 0.05], [-1, 0.2]);
  flat([-0.45, 0.22], [0.1, 0.2], [0, 0.7], [-0.35, 0.75]);
  for (const x of [-0.6, 0.6]) {
    flat(
      ...[0, 1, 2, 3, 4, 5].map((k): [number, number] => [
        x + Math.cos((k / 6) * TURN) * 0.3,
        -0.35 + Math.sin((k / 6) * TURN) * 0.3,
      ])
    );
  }
}

/** Le signe d'un pouvoir, dans un disque de rayon 1 */
export function sealSign(
  b: LowPolyBuilder,
  seal: number,
  on: Flat,
  color: string,
  bright: boolean
) {
  switch (SEALS[seal]) {
    case "plongee":
      for (const [y, long] of [
        [0.42, 0.62],
        [0, 0.8],
        [-0.42, 0.62],
      ]) {
        const n = 8;
        const p = (k: number, side: number) => {
          const x = -long + (2 * long * k) / n;
          return on(x, y + Math.sin(x * 6.5) * 0.12 + side * 0.09);
        };
        for (let k = 0; k < n; k++) {
          b.tri(p(k, -1), p(k + 1, -1), p(k + 1, 1), color, true, bright);
          b.tri(p(k, -1), p(k + 1, 1), p(k, 1), color, true, bright);
        }
      }
      break;
    case "grimpeur":
      for (const k of [-1, 0, 1]) {
        const long = k ? 0.6 : 0.75;
        lozenge(
          b,
          on,
          [k * 0.42 + long * 0.35, long],
          [k * 0.42 - long * 0.35, -long],
          0.13,
          color,
          bright
        );
      }
      break;
    case "planeur":
      for (const side of [-1, 1]) {
        for (const [x, y] of [
          [0.86, 0.5],
          [0.8, 0.08],
          [0.55, -0.3],
        ]) {
          lozenge(
            b,
            on,
            [side * 0.06, -0.42],
            [side * x, y],
            0.13,
            color,
            bright
          );
        }
      }
      break;
    case "rapetisser":
      kartSign(b, on, 0.36, color, bright);
      for (const [x, y] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        const p = (out: number, side: number) =>
          on(x * (out + side * 0.13), y * (out - side * 0.13));
        b.tri(p(0.48, 0), p(0.7, 1), p(0.7, -1), color, true, bright);
      }
      break;
  }
}

/** Un disque et son anneau : le fond d'un signe */
function disc(
  b: LowPolyBuilder,
  on: Flat,
  color: string,
  rim: string,
  bright = false
) {
  const n = 14;
  const p = (k: number, r: number) =>
    on(Math.cos((k / n) * TURN) * r, Math.sin((k / n) * TURN) * r);
  for (let k = 0; k < n; k++) {
    if (color) {
      b.tri(on(0, 0), p(k, 1), p(k + 1, 1), color, true);
    }
    b.tri(p(k, 1), p(k + 1, 1), p(k + 1, 1.16), rim, true, bright);
    b.tri(p(k, 1), p(k + 1, 1.16), p(k, 1.16), rim, true, bright);
  }
}

/** Une image à plat sur un sol, le haut vers `turn` (degrés : 0 vers le fond) */
const ground =
  (u: number, v: number, z: number, r: number, turn = 0): Flat =>
  (x, y) => {
    const a = (turn * Math.PI) / 180;
    return at(
      u + (y * Math.sin(a) - x * Math.cos(a)) * r,
      v + (y * Math.cos(a) + x * Math.sin(a)) * r,
      z
    );
  };
/** … ou debout, face à qui arrive (−v) */
const upright =
  (u: number, v: number, z: number, r: number): Flat =>
  (x, y) =>
    at(u - x * r, v, z + y * r);

// ---- Les détails ----

function vine(
  b: LowPolyBuilder,
  u: number,
  v: number,
  z: number,
  long: number,
  out: readonly [number, number]
) {
  const n = Math.max(2, Math.round(long / 9));
  for (let k = 0; k < n; k++) {
    const drop = (long * k) / n;
    const side = jitter(k, u, 5) * 4.4;
    const [du, dv] = [-out[1], out[0]];
    const spot = (s: number, low: number, o: number) =>
      at(
        u + du * (side + s) + out[0] * o,
        v + dv * (side + s) + out[1] * o,
        z - drop - low
      );
    const wide = (2.6 + jitter(k, u + v, 6)) * (1 - k / n) + 1.1;
    b.tri(
      spot(-wide, 0, 0.5),
      spot(wide, 1, 0.6),
      spot(jitter(k, v, 2) * 2, 13, 1.3),
      pick(LEAF, k + Math.round(u)),
      true
    );
  }
}

function fern(
  b: LowPolyBuilder,
  u: number,
  v: number,
  z: number,
  size: number,
  k: number
) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN + k;
    const [c, s] = [Math.cos(a) * size, Math.sin(a) * size];
    const mid = at(u + c * 0.55, v + s * 0.55, z + size * 0.62);
    b.tri(
      at(u, v, z),
      at(u + c * 0.5 - s * 0.16, v + s * 0.5 + c * 0.16, z + size * 0.5),
      mid,
      pick(LEAF, i + k),
      true
    );
    b.tri(
      at(u, v, z),
      mid,
      at(u + c * 0.5 + s * 0.16, v + s * 0.5 - c * 0.16, z + size * 0.5),
      pick(LEAF, i + k + 1),
      true
    );
    b.tri(
      at(u + c * 0.5 - s * 0.16, v + s * 0.5 + c * 0.16, z + size * 0.5),
      at(u + c * 0.5 + s * 0.16, v + s * 0.5 - c * 0.16, z + size * 0.5),
      at(u + c, v + s, z + size * 0.36),
      pick(LEAF, i + k + 2),
      true
    );
  }
}

/** Les pierres de couronnement, inégales, quelques-unes tombées */
function coping(b: LowPolyBuilder, mass: BlockMass, seed: number) {
  const top = mass.top as number;
  const along = mass.v1 - mass.v0 > mass.u1 - mass.u0;
  const long = along ? mass.v1 - mass.v0 : mass.u1 - mass.u0;
  const wide = along ? mass.u1 - mass.u0 : mass.v1 - mass.v0;
  const n = Math.max(1, Math.round(long / 13));
  for (let k = 0; k < n; k++) {
    const tall = 1.2 + jitter(k, 2, seed) * 1.6;
    if (tall < 0.4) {
      continue;
    }
    const mid = (k + 0.5) / n;
    const u = along ? (mass.u0 + mass.u1) / 2 : mass.u0 + long * mid;
    const v = along ? mass.v0 + long * mid : (mass.v0 + mass.v1) / 2;
    if (buried(mass, u, v, top + 0.5)) {
      continue;
    }
    const size = (long / n) * 0.9;
    b.box(
      at(u, v, top - 0.2),
      along ? wide * 1.05 : size,
      along ? size : wide * 1.05,
      tall,
      jitter(k, 5, seed) * 0.05,
      pick(STONE, k + seed)
    );
  }
}

function column(
  b: LowPolyBuilder,
  u: number,
  v: number,
  tall: number,
  k: number
) {
  const n = 9;
  b.box(at(u, v, ROOT), 13, 13, -ROOT + 2.6, 0.03 * k, pick(DAMP, k));
  let z = 2.6;
  for (let i = 0; z < tall; i++) {
    const next = Math.min(tall, z + 11 + jitter(i, k, 4) * 3);
    b.prism(
      at(u + jitter(i, k, 1) * 0.35, v + jitter(i, k, 2) * 0.35, z),
      at(u, v, next),
      5.4,
      5.1,
      n,
      pick(STONE, i * 2 + k),
      pick(PAVE, i)
    );
    z = next;
  }
  if (tall > 45) {
    b.box(at(u, v, tall - 2.5), 13, 13, 2.5, 0.05, pick(STONE, k + 2));
  } else {
    // (son tronçon tombé, à côté)
    const side = u < NAVE.u ? -1 : 1;
    b.prism(
      at(u + side * 15, v - 9, 4.4),
      at(u + side * 24, v + 3, 4.6),
      5.2,
      5.2,
      n,
      pick(STONE, k + 1),
      pick(PAVE, k)
    );
    fern(b, u + side * 11, v + 5, 0, 7, k);
  }
}

/** Le gardien : une statue assise, la tête penchée, de la mousse sur les épaules */
function keeper(b: LowPolyBuilder) {
  const from = b.vertexCount;
  const at0 = (x: number, y: number, z: number): Vec => [x, y, z];
  b.box(at0(0, 0, 0), 11, 11, 3, 0, STONE[3]);
  b.box(at0(0, 0.4, 3), 7.4, 5.4, 6.4, 0.04, STONE[1]);
  for (const s of [-1, 1]) {
    b.box(at0(s * 2.2, 3.6, 3), 2.7, 4.8, 2.6, 0, STONE[4]);
    b.box(at0(s * 4.4, 1.2, 4), 2.1, 3, 5, s * 0.1, STONE[0]);
    b.box(at0(s * 1.35, 2.85, 13), 1.1, 0.5, 0.8, 0, SEAL_TINTS[0]);
  }
  b.box(at0(0, 0.6, 9.6), 6, 4.6, 5.6, 0.12, STONE[2]);
  b.box(at0(0, 3, 11.4), 1.3, 1, 2, 0.12, STONE[3]);
  b.box(at0(0, 0.5, 15.2), 6.8, 5.4, 1.3, 0.12, STONE[1]);
  b.pyramid([0, 0.5, 16.5], 4, 1.8, 0.4, MOSS[0]);
  b.blob([-3.6, 0.3, 9.3], 1.9, 0.9, MOSS[1], 0.2);
  b.blob([3, -0.8, 9.6], 1.5, 0.7, MOSS[2], 0.2);
  // (il regarde qui monte la rampe)
  b.turn(from, [0, 0, 0], Math.PI - ((KEEPER.turn - 180) * Math.PI) / 180);
  const [x, y] = at(KEEPER.u, KEEPER.v);
  b.shift(from, x, y);
  b.lift(from, Z.deck);
}

function claws(b: LowPolyBuilder) {
  // (une bande sombre et ses griffures, du sol à la corniche)
  for (const [k, wall] of [
    { half: 23, z0: Z.deck, z1: Z.first },
    { half: 19, z0: Z.first, z1: Z.second },
  ].entries()) {
    const from = b.vertexCount;
    const { half, z0, z1 } = wall;
    const rows = Math.round((z1 - z0) / 8);
    for (let j = 0; j < rows; j++) {
      const [low, high] = [
        z0 + ((z1 - z0) * j) / rows,
        z0 + ((z1 - z0) * (j + 1)) / rows,
      ];
      const [l, r] = [
        half + jitter(j, k, 6) * 1.6,
        half + jitter(j, k, 8) * 1.6,
      ];
      const cut = jitter(j, k, 7) * half * 0.5;
      for (const [x0, x1, n] of [
        [-l, cut, 0],
        [cut, r, 1],
      ]) {
        quad(
          b,
          [
            [x0, -0.3, low],
            [x1, -0.3, low],
            [x1, -0.3, high],
            [x0, -0.3, high],
          ],
          pick(BAND, j * 3 + n)
        );
      }
    }
    for (let z = z0 + 15, n = 0; z < z1 - 8; z += 24, n++) {
      slashes(b, (n % 2 ? 1 : -1) * half * 0.32, z, 15);
    }
    if (k === 1) {
      b.turn(from, [0, 0, 0], Math.PI / 2);
    }
    const [x, y] = k ? at(-20, 226) : at(-60, 196);
    b.shift(from, x, y);
  }
}

/** Les peintures des sols : ce qu'il faut faire, sans un mot */
function paintings(b: LowPolyBuilder) {
  const lift = 0.25;
  // La nef : les vagues, à l'entrée de l'eau
  sealSign(b, 0, ground(NAVE.u, -112, Z.deck + lift, 9), SEAL_TINTS[0], false);
  // (sous l'eau : des mosaïques qui luisent, par le trou de chaque cloison)
  for (const { v, low } of PARTITIONS) {
    for (const side of [-1, 1]) {
      const u = NAVE.u + side * 15;
      const z = low ? Z.deep + 1 : 15.8;
      for (const dv of [-8, 8]) {
        b.pyramid(
          at(u, v + dv, low ? Z.deep : Z.deep),
          3,
          low ? 3 : 2.4,
          0.7,
          SEAL_TINTS[0]
        );
      }
      if (!low) {
        b.tri(
          at(u - 4, v - 3.2, z),
          at(u + 4, v - 3.2, z),
          at(u, v - 3.2, z - 6),
          SEAL_TINTS[0],
          true,
          true
        );
      }
    }
    // (une flèche claire vers le passage)
    const z = low ? 25 : 8;
    const tip = low ? -5 : 5;
    b.tri(
      at(NAVE.u - 7, v - 3.3, z),
      at(NAVE.u + 7, v - 3.3, z),
      at(NAVE.u, v - 3.3, z + tip),
      "#9fe6ff",
      true,
      true
    );
  }
  for (const v of [-9, 25, 58]) {
    for (const side of [-1, 1]) {
      b.box(
        at(NAVE.u + side * (NAVE.half - 0.4), v, 18),
        1,
        5,
        5,
        0,
        "#3a5d66"
      );
      const u = NAVE.u + side * (NAVE.half - 1.1);
      b.tri(
        at(u, v - 1.6, 19),
        at(u, v + 1.6, 19),
        at(u, v, 22.4),
        "#8fe9ff",
        true,
        true
      );
    }
  }
  // La cour : les griffes, tournées vers la paroi
  sealSign(b, 1, ground(NAVE.u, 168, Z.deck + lift, 11), CLAW_MARK, false);
  // La terrasse haute : les ailes, vers le vide
  sealSign(
    b,
    2,
    ground(20, 222, Z.second + lift, 14, 180),
    SEAL_TINTS[2],
    false
  );
  for (const k of [0, 1, 2]) {
    const v = 207 - k * 3.6;
    const w = 12 - k * 3;
    for (const s of [-1, 1]) {
      b.tri(
        at(20, v - 5, Z.second + lift),
        at(20 + s * w, v, Z.second + lift),
        at(20 + s * w, v + 2.4, Z.second + lift),
        SEAL_TINTS[2],
        true
      );
    }
  }
  // La tour : la cible où se poser, puis des karts de plus en plus petits
  disc(b, ground(TOWER.u, -30, Z.tower + lift, 15), "", SEAL_TINTS[2]);
  disc(b, ground(TOWER.u, -30, Z.tower + lift, 9), "", SEAL_TINTS[2]);
  for (const [v, size] of [
    [-41, 4.6],
    [-49, 2.9],
    [-55, 1.7],
    [-58.6, 0.9],
  ]) {
    kartSign(
      b,
      ground(TOWER.u, v, Z.tower + lift + 0.1, size, 180),
      1,
      SEAL_TINTS[3],
      false
    );
  }
}

/** La tour : ses cordons de pierre, et de grandes ailes face à qui va s'élancer */
function tower(b: LowPolyBuilder) {
  const { u, v, r } = TOWER;
  const round = (a: number, out: number, z: number) =>
    at(u + Math.sin(a) * out, v + Math.cos(a) * out, z);
  const sides = 28;
  for (const [low, high, out] of [
    [Z.tower - 7, Z.tower - 2.5, 1.5],
    [50, 53, 1.1],
  ]) {
    for (let i = 0; i < sides; i++) {
      const [a, c] = [(i / sides) * TURN, ((i + 1) / sides) * TURN];
      const color = pick(PAVE, i * 3 + Math.round(low));
      quad(
        b,
        [
          round(a, r + out, low),
          round(c, r + out, low),
          round(c, r + out, high),
          round(a, r + out, high),
        ],
        color
      );
      for (const z of [low, high]) {
        quad(
          b,
          [
            round(a, r - 0.3, z),
            round(c, r - 0.3, z),
            round(c, r + out, z),
            round(a, r + out, z),
          ],
          z === low ? DAMP[1] : color
        );
      }
    }
  }
  const wall =
    (out: number): Flat =>
    (x, y) =>
      round((-x * 22) / r, r + out, 95 + y * 22);
  disc(b, wall(0.9), "", "#8f876c");
  sealSign(b, 2, wall(1.1), SEAL_TINTS[2], false);
}

function pads(b: LowPolyBuilder) {
  for (const id of Object.keys(PADS) as PadId[]) {
    const { u, v, z, r } = PADS[id];
    b.prism(
      at(u, v, z - 2),
      at(u, v, z + 0.45),
      r,
      r * 0.94,
      14,
      DARK,
      "#5d5b55"
    );
    const on = ground(u, v, z + 0.6, r * 0.8);
    disc(b, on, "", id === "sablier" ? GOLD : "#9fe6ff", true);
    if (id === "sablier") {
      for (const s of [-1, 1]) {
        b.tri(
          on(0, 0),
          on(-0.45, s * 0.7),
          on(0.45, s * 0.7),
          GOLD,
          true,
          true
        );
      }
      lozenge(b, on, [-0.55, 0.74], [0.55, 0.74], 0.08, PALE, true);
      lozenge(b, on, [-0.55, -0.74], [0.55, -0.74], 0.08, PALE, true);
    } else {
      // (une flèche qui revient sur elle-même)
      const n = 9;
      const p = (k: number, rr: number): Vec => {
        const a = 0.6 + (k / n) * 4.7;
        return on(Math.cos(a) * rr, Math.sin(a) * rr);
      };
      for (let k = 0; k < n; k++) {
        b.tri(
          p(k, 0.42),
          p(k + 1, 0.42),
          p(k + 1, 0.62),
          "#9fe6ff",
          true,
          true
        );
        b.tri(p(k, 0.42), p(k + 1, 0.62), p(k, 0.62), "#9fe6ff", true, true);
      }
      b.tri(p(n, 0.24), p(n, 0.8), p(n + 1.5, 0.52), "#9fe6ff", true, true);
    }
  }
}

/** Le petit temple : sa coque, le trou de sa petite porte, son toit */
function shrine(b: LowPolyBuilder, full: boolean) {
  const { u, v, r } = SHRINE;
  const sides = full ? 24 : 12;
  const [low, high] = [Z.tower, Z.shrine];
  const spot = (i: number, z: number, out: number = r): Vec => {
    const a = ((i - 0.5) / sides) * TURN;
    return at(u + Math.sin(a) * out, v + Math.cos(a) * out, z);
  };
  const rows = full ? 5 : 1;
  for (let i = 0; i < sides; i++) {
    for (let j = 0; j < rows; j++) {
      if (full && i === 0 && j === 0) {
        continue;
      }
      const [z0, z1] = [
        low + ((high - low) * j) / rows,
        low + ((high - low) * (j + 1)) / rows,
      ];
      quad(
        b,
        [spot(i, z0), spot(i + 1, z0), spot(i + 1, z1), spot(i, z1)],
        pick(
          j === rows - 1 && full ? PAVE : STONE,
          i * 3 + j * 5 + Math.floor(jitter(i, j, 2) * 3)
        )
      );
    }
    b.tri(
      spot(i, high),
      spot(i + 1, high),
      at(u, v, high),
      pick(i > sides * 0.3 && i < sides * 0.62 ? MOSS : PAVE, i * 3)
    );
    if (full) {
      // (des demi-colonnes, puis la corniche)
      if (i % 3 === 0 && i > 0) {
        const a = ((i - 0.5) / sides) * TURN;
        const [cu, cv] = [
          u + Math.sin(a) * (r + 0.2),
          v + Math.cos(a) * (r + 0.2),
        ];
        b.prism(
          at(cu, cv, low),
          at(cu, cv, high - 2),
          1.7,
          1.4,
          6,
          pick(STONE, i + 1)
        );
      }
      quad(
        b,
        [
          spot(i, high - 2.4, r + 1.4),
          spot(i + 1, high - 2.4, r + 1.4),
          spot(i + 1, high + 0.4, r + 1.2),
          spot(i, high + 0.4, r + 1.2),
        ],
        pick(PAVE, i * 5)
      );
      quad(
        b,
        [
          spot(i, high + 0.4, r + 1.2),
          spot(i + 1, high + 0.4, r + 1.2),
          spot(i + 1, high + 0.4, r - 1.4),
          spot(i, high + 0.4, r - 1.4),
        ],
        pick(PAVE, i * 7 + 1)
      );
      quad(
        b,
        [
          spot(i, high - 2.4, r + 1.4),
          spot(i + 1, high - 2.4, r + 1.4),
          spot(i + 1, high - 2.4, r - 0.2),
          spot(i, high - 2.4, r - 0.2),
        ],
        DAMP[1]
      );
    }
  }
  // Le fanal, d'où part la lumière
  b.prism(at(u, v, high), at(u, v, high + 7), 5, 3.6, 8, STONE[1], PAVE[0]);
  b.prism(at(u, v, high + 7), at(u, v, high + 11), 2.6, 0.6, 6, PALE);
  if (!full) {
    return;
  }
  b.blob(at(u, v, high + 8.5), 2.6, 3, PALE, 0.05, true);
  // La petite porte dans son pan de mur
  const half = (MOUTH.half + 0.6) * TINY_WORLD;
  const tall = (MOUTH.tall + 0.4) * TINY_WORLD;
  const face = v + r * Math.cos(Math.PI / sides);
  const side = r * Math.sin(Math.PI / sides);
  const roof = low + (high - low) / rows;
  const panel = (u0: number, u1: number, z0: number, z1: number, k: number) =>
    quad(
      b,
      [
        at(u + u0, face, z0),
        at(u + u1, face, z0),
        at(u + u1, face, z1),
        at(u + u0, face, z1),
      ],
      pick(STONE, k)
    );
  panel(-side, -half, low, roof, 1);
  panel(half, side, low, roof, 4);
  panel(-half, half, low + tall, roof, 2);
  for (const s of [-1, 1]) {
    b.box(
      at(u + s * (half + 0.5), face + 0.3, low),
      0.9,
      1.1,
      tall + 0.2,
      0,
      PAVE[2]
    );
    b.pyramid(
      at(u + s * (half + 0.5), face + 0.3, low + tall + 1),
      1,
      0.8,
      0.78,
      SEAL_TINTS[3]
    );
  }
  b.box(at(u, face + 0.3, low + tall), half * 2 + 2.6, 1.3, 1, 0, PAVE[0]);
}

/** Le dehors et les salles, sans ce qui bouge ni le dedans du petit temple */
export function sanctuaryShell(): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, mass] of MASSES.entries()) {
      if (GRAVE.has(mass.kind)) {
        continue;
      }
      if ("r" in mass) {
        roundFaces(b, mass, 28, k * 7);
      } else {
        blockFaces(b, mass, k * 7);
        if (mass.kind === "mur" || mass.kind === "arche") {
          coping(b, mass, k);
        }
      }
    }
    for (const [k, { u, v, tall }] of COLUMNS.entries()) {
      column(b, u, v, tall, k);
    }
    claws(b);
    paintings(b);
    pads(b);
    tower(b);
    keeper(b);
    shrine(b, true);
    // La grande porte : son cadre, l'œil au-dessus
    for (const s of [-1, 1]) {
      const u = NAVE.u + s * (DOOR.half + 3);
      b.box(
        at(u, DOOR.v - 4.6, Z.deck),
        6,
        2.4,
        DOOR.top - Z.deck + 3,
        0,
        STONE[2]
      );
      b.box(at(u, DOOR.v - 5.4, DOOR.top - 5), 7, 2, 3, 0, GOLD);
    }
    b.box(
      at(NAVE.u, DOOR.v - 4.8, DOOR.top),
      DOOR.half * 2 + 16,
      2.8,
      6,
      0,
      STONE[0]
    );
    b.pyramid(at(NAVE.u, DOOR.v, DOOR.wall), 15, 11, Math.PI / 4, STONE[2]);
    const eye = upright(NAVE.u, DOOR.v - 4.4, 81, 4.6);
    disc(b, eye, DARK, GOLD);
    lozenge(
      b,
      upright(NAVE.u, DOOR.v - 4.8, 81, 4.6),
      [-0.8, 0],
      [0.8, 0],
      0.42,
      PALE,
      true
    );
    // Les braseros éteints
    for (const { u, v, top } of MASSES.filter(
      (mass): mass is RoundMass => mass.kind === "brasero"
    )) {
      const z = top as number;
      b.prism(at(u, v, z - 8), at(u, v, z - 3), 1.6, 1.2, 6, DARK);
      b.prism(at(u, v, z - 3), at(u, v, z), 1.4, 3.6, 8, "#6d5b43", "#2d2620");
    }
    // Le portique tombé : ses pierres au fond de l'eau et sur le mur
    for (const [u, v, z, r] of [
      [-72, -10, 2, 0.4],
      [-46, -15, 2, 1.1],
      [-52, 22, 2, 0.2],
    ]) {
      b.box(at(u, v, z), 8, 6, 3, r, pick(SUNK, Math.round(u)));
    }
    greenery(b);
  }, 41);
}

/** Les lianes, les fougères : elles ont pris les murs, pas les chemins */
function greenery(b: LowPolyBuilder) {
  for (const [u, v, z, long, du, dv] of [
    [-105, -140, 88, 44, 0, -1],
    [-88, -140, 88, 24, 0, -1],
    [-24, -140, 88, 52, 0, -1],
    [-12, -140, 88, 33, 0, -1],
    [-100, -60, 56, 38, -1, 0],
    [-100, 20, 56, 52, -1, 0],
    [-100, 90, 56, 30, -1, 0],
    [-84, -50, 56, 20, 1, 0],
    [-36, 30, 56, 18, -1, 0],
    [-100, 215, 144, 85, -1, 0],
    [-100, 240, 144, 60, -1, 0],
    [-91, 196, 131, 40, 0, -1],
    [-29, 196, 131, 55, 0, -1],
    [-5, 196, 206, 70, 0, -1],
    [48, 196, 206, 95, 0, -1],
    [60, 215, 219, 110, 1, 0],
    [60, 240, 219, 70, 1, 0],
    [-60, 256, 144, 70, 0, 1],
    [30, 256, 219, 90, 0, 1],
  ]) {
    for (const s of [-1, 0, 1]) {
      vine(
        b,
        u + dv * s * 4,
        v + du * s * 4,
        z + 0.4,
        long * (1 - Math.abs(s) * 0.35),
        [du, dv]
      );
    }
  }
  for (let k = 0; k < 7; k++) {
    // (des lianes sur la tour, jamais devant la cible)
    const a = 1.1 + k * 0.62;
    const [du, dv] = [Math.sin(a), Math.cos(a)];
    vine(
      b,
      TOWER.u + du * TOWER.r,
      TOWER.v + dv * TOWER.r,
      Z.tower + 0.4,
      40 + (k % 3) * 24,
      [du, dv]
    );
  }
  for (const [k, [u, v, z, size]] of [
    [-116, -200, 0, 11],
    [-4, -196, 0, 9],
    [-94, -262, 0, 8],
    [-24, -236, 0, 8],
    [-106, -120, 0, 12],
    [-107, 60, 0, 14],
    [-106, 150, 0, 10],
    [-88, 188, 36, 7],
    [-33, 122, 36, 6],
    [140, -120, 3, 12],
    [5, -100, 3, 10],
    [-8, 90, 3, 9],
    [140, 60, 3, 13],
    [10, 186, 3, 9],
    [-88, 242, 131, 6],
    [132, -92, 138, 5],
    [30, -40, 138, 5],
  ].entries()) {
    fern(b, u, v, z, size, k);
  }
}

/** De loin : les mêmes masses, unies */
export function sanctuaryFar(): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, mass] of MASSES.entries()) {
      if (mass.kind === "brasero" || mass.kind === "bassin") {
        continue;
      }
      const low = mass.z0 ?? ROOT;
      const color = pick(STONE, k);
      if ("r" in mass) {
        const top = mass.top as number;
        const sides = mass.kind === "tour" ? 12 : 5;
        b.prism(
          at(mass.u, mass.v, low),
          at(mass.u, mass.v, top),
          mass.r,
          mass.r,
          sides,
          color,
          PAVE[1]
        );
        continue;
      }
      const { u0, u1, v0, v1 } = mass;
      const [a, c] = [massTop(mass, v0), massTop(mass, v1)];
      const s = [
        at(u0, v0, low),
        at(u1, v0, low),
        at(u1, v1, low),
        at(u0, v1, low),
      ] as const;
      const t = [
        at(u0, v0, a),
        at(u1, v0, a),
        at(u1, v1, c),
        at(u0, v1, c),
      ] as const;
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        quad(b, [s[i], s[j], t[j], t[i]], color);
      }
      quad(
        b,
        [t[0], t[1], t[2], t[3]],
        mass.kind === "sol" ? MOSS[1] : PAVE[k % 3]
      );
    }
    shrine(b, false);
    quad(
      b,
      [
        at(-84, -96, Z.water),
        at(-36, -96, Z.water),
        at(-36, 104, Z.water),
        at(-84, 104, Z.water),
      ],
      "#5fa9ad"
    );
    for (const [wall, z0, z1] of [
      [0, Z.deck, Z.first],
      [1, Z.first, Z.second],
    ]) {
      const p = (s: number, z: number) =>
        wall ? at(-20.6, 226 + s, z) : at(-60 + s, 195.4, z);
      quad(b, [p(-20, z0), p(20, z0), p(20, z1), p(-20, z1)], BAND[1]);
      for (const s of [-9, 0, 9]) {
        b.tri(
          p(s - 5, z0 + 16),
          p(s + 1, z0 + 34),
          p(s + 6, z1 - 14),
          CLAW_MARK,
          true
        );
      }
    }
  }, 42);
}

// ---- Ce qui bouge ----

/** Une stèle et son signe : gravé, ou allumé */
export function steleModel(seal: number, lit: boolean): BufferGeometry {
  return lowPoly((b) => {
    b.box([0, 0, 0], 11, 6, 2.2, 0, STONE[3]);
    b.box([0, 0, 2.2], 9.4, 4.2, 18.4, 0, STONE[seal]);
    b.box([0, 0, 20.6], 10.6, 5, 2.2, 0, STONE[(seal + 2) % 5]);
    b.pyramid(
      [0, 0, 22.8],
      7,
      3.4,
      Math.PI / 4,
      lit ? SEAL_TINTS[seal] : STONE[1]
    );
    b.blob([4, 0.5, 1.6], 2.4, 1.5, MOSS[seal], 0.25);
    const on: Flat = (x, y) => [x * 3.9, -2.4, 12.4 + y * 3.9];
    disc(
      b,
      on,
      lit ? "#2c3138" : "#8b8776",
      lit ? SEAL_TINTS[seal] : "#77735f",
      lit
    );
    const front: Flat = (x, y) => {
      const [a, , c] = on(x, y);
      return [a, -2.65, c];
    };
    sealSign(b, seal, front, lit ? SEAL_TINTS[seal] : "#67634f", lit);
  }, seed(seal));
}
const seed = (k: number) => 60 + k;

/** Le vantail de la grande porte, et les quatre signes gravés dessus */
export function doorModel(): BufferGeometry {
  return lowPoly((b) => {
    const tall = DOOR.top - Z.deck;
    const rows = 4;
    for (let j = 0; j < rows; j++) {
      b.box(
        [0, 0, (tall * j) / rows],
        DOOR.half * 2,
        4.4,
        tall / rows,
        0,
        pick(DAMP, j + 1)
      );
    }
    for (const [k] of SEALS.entries()) {
      const [x, z] = [(k % 2 ? 1 : -1) * 6.2, k < 2 ? 22.6 : 9.6];
      const on =
        (y: number): Flat =>
        (px, py) => [x + px * 4.3, y, z + py * 4.3];
      disc(b, on(-2.4), DARK, GOLD);
      sealSign(b, k, on(-2.7), SEAL_TINTS[k], false);
    }
  }, 71);
}

/** Le vantail de la petite porte (unités du petit monde) */
export function gateModel(): BufferGeometry {
  return lowPoly((b) => {
    b.box([0, 0, 0], MOUTH.half * 2 + 1.6, 2, MOUTH.tall + 0.6, 0, DAMP[2]);
    for (const x of [-3.6, 0, 3.6]) {
      b.box([x, 1.2, 0.6], 0.9, 0.6, MOUTH.tall - 0.8, 0, "#6d5b43");
    }
    const on: Flat = (x, y) => [-x * 2.8, 1.8, 5.4 + y * 2.8];
    disc(b, on, DARK, GOLD);
    sealSign(
      b,
      3,
      (x, y) => [-x * 2.6, 2, 5.4 + y * 2.6],
      SEAL_TINTS[3],
      false
    );
  }, 72);
}

/** La lampe d'un sceau au-dessus de la petite porte */
export function lampModel(seal: number, lit: boolean): BufferGeometry {
  return lowPoly((b) => {
    const on: Flat = (x, y) => [-x * 1.9, 0.5, y * 1.9];
    disc(
      b,
      on,
      lit ? "#2c3138" : "#8b8776",
      lit ? SEAL_TINTS[seal] : "#77735f",
      lit
    );
    sealSign(
      b,
      seal,
      (x, y) => [-x * 1.8, 0.7, y * 1.8],
      lit ? SEAL_TINTS[seal] : "#67634f",
      lit
    );
  }, 73);
}

/** La flamme d'un brasero, à la couleur de son sceau */
export function flameModel(seal: number): BufferGeometry {
  return lowPoly((b) => {
    b.blob([0, 0, 0], 2.8, 1, SEAL_TINTS[seal], 0.1, true);
    b.prism([0, 0, 0.4], [0.3, 0.2, 7.6], 2.3, 0.1, 5, SEAL_TINTS[seal]);
    b.blob([0, 0, 2], 1.5, 2.6, PALE, 0.1, true);
    for (const [k, [x, y]] of [
      [1.4, 0.6],
      [-1.3, 0.8],
      [0.2, -1.5],
    ].entries()) {
      b.tri(
        [x - 0.8, y, 0.6],
        [x + 0.8, y, 0.6],
        [x * 1.4, y * 1.4, 5 - k * 0.7],
        SEAL_TINTS[seal],
        true,
        true
      );
    }
  }, 74 + seal);
}

/** Entre la porte carrée du mur et la voûte ronde du couloir : son pan de pierre */
function mouthFrame(b: LowPolyBuilder) {
  const [t, wide, tall] = [-118.4, MOUTH.half + 1.2, MOUTH.tall + 1.4];
  const N = 14;
  const spots = Array.from({ length: N + 1 }, (_, k) => {
    // (en éventail depuis le milieu du sol, d'un pied de la porte à l'autre)
    const a = (k / N) * Math.PI;
    const [ds, dz] = [Math.cos(a), Math.sin(a)];
    const far = Math.min(
      wide / Math.max(1e-6, Math.abs(ds)),
      tall / Math.max(1e-6, dz)
    );
    let near = 0;
    while (
      near < far &&
      HEART_HOLLOW.clear(ds * near, t, dz * near + 0.4) > 0
    ) {
      near += 0.1;
    }
    return [near - 0.3, far].map((r): Vec => [ds * r, t, dz * r]);
  });
  for (let k = 0; k < N; k++) {
    const [[a, c], [d, e]] = [spots[k], spots[k + 1]];
    quad(b, [a, c, e, d], pick(STONE, k));
  }
}

/** Le dedans du petit temple (unités du petit monde, l'entrée vers −y) */
export function heartInside(): BufferGeometry {
  const place = (s: number, t: number, z: number): Vec => [s, t, z];
  const NIGHT = ["#3c4462", "#353c58", "#454e70", "#2f3650"];
  const paint = (s: number, t: number, z: number, up: number, k: number) => {
    const heart = Math.hypot(s - HEART.u, t - HEART.v) < HEART.r + 2;
    if (up > 0.7) {
      return pick(
        heart ? PAVE : STONE,
        Math.floor(s / 9) + Math.floor(t / 9) * 3
      );
    }
    // (la voûte du cœur : une nuit étoilée)
    return heart && z > 11 ? pick(NIGHT, k) : pick(z < 4 ? DAMP : STONE, k);
  };
  const geometry = lowPoly((b) => {
    carve(
      b,
      HEART_HOLLOW,
      { from: [-86, -111, -5], to: [106, 96, 54] },
      5,
      // (la première rangée de la grille ne se dessine pas ; le couloir est plus bas)
      (s, t, z, up, k) => (t < -92 && s < 34 ? null : paint(s, t, z, up, k)),
      place
    );
    carve(
      b,
      HEART_HOLLOW,
      // (le petit couloir, et le bout arrondi de la galerie où il débouche : elle est
      // deux fois plus large et plus haute que lui)
      { from: [-19, -122, -3.3], to: [40, -80, 24] },
      2.2,
      (s, t, z, up, k) =>
        t < -118.6 || t > -85 ? null : paint(s, t, z, up, k),
      place
    );
    mouthFrame(b);
    // Des lampes le long de la galerie, aux couleurs des sceaux
    for (const [k, [s, t]] of [
      [20, -98.4],
      [59, -76.7],
      [88.4, -32.8],
      [87.3, 22],
      [58, 65.7],
      [12.8, 70.3],
    ].entries()) {
      const tint = SEAL_TINTS[k % 4];
      b.prism([s, t, 0], [s, t, 5], 1.5, 1.1, 5, DARK);
      b.blob([s, t, 6.4], 1.5, 1.9, tint, 0.1, true);
    }
    // Le cœur : les quatre signes autour de l'autel, les étoiles
    for (const [k] of SEALS.entries()) {
      const a = 0.4 + (k / 4) * TURN;
      const [s, t] = [HEART.u + Math.cos(a) * 29, HEART.v + Math.sin(a) * 29];
      const on =
        (z: number): Flat =>
        (x, y) => [s + x * 7, t + y * 7, z];
      disc(b, on(0.4), "#5d6172", SEAL_TINTS[k], true);
      sealSign(b, k, on(0.7), SEAL_TINTS[k], true);
    }
    for (let k = 0; k < 34; k++) {
      const a = k * 2.399;
      const r = 9 + (k % 9) * 4.6;
      const z = Math.sqrt(1 - (r / HEART.r) ** 2) * HEART.tall - 2.4;
      const [s, t] = [HEART.u + Math.cos(a) * r, HEART.v + Math.sin(a) * r];
      b.pyramid([s, t, z], k % 5 ? 0.9 : 1.6, -1.2, k, PALE);
      b.tri(
        [s - 0.6, t, z],
        [s + 0.6, t, z],
        [s, t + 0.9, z - 0.6],
        PALE,
        true,
        true
      );
    }
    // La rune qui ramène dehors
    disc(
      b,
      (x, y) => [HEART.u - 34 + x * 5.6, HEART.v + y * 5.6, 0.7],
      DARK,
      "#9fe6ff",
      true
    );
    kartSign(
      b,
      (x, y) => [HEART.u - 34 + x * 3.4, HEART.v + y * 3.4, 1],
      1,
      "#9fe6ff",
      true
    );
    // L'autel
    b.prism(
      [ALTAR.u, ALTAR.v, 0],
      [ALTAR.u, ALTAR.v, 2],
      ALTAR.r + 1,
      ALTAR.r,
      12,
      STONE[1],
      PAVE[1]
    );
    b.prism(
      [ALTAR.u, ALTAR.v, 2],
      [ALTAR.u, ALTAR.v, 6],
      ALTAR.r * 0.8,
      ALTAR.r * 0.9,
      12,
      STONE[0],
      MOSS[1]
    );
  }, 75);
  // (son repère compte `t` vers le devant du sanctuaire)
  geometry.scale(1, -1, 1);
  return geometry;
}

/** L'anneau des quatre sceaux, qui tourne au-dessus de l'autel */
export function crownModel(): BufferGeometry {
  return lowPoly((b) => {
    const n = 20;
    const p = (k: number, r: number, z: number): Vec => [
      Math.cos((k / n) * TURN) * r,
      Math.sin((k / n) * TURN) * r,
      z,
    ];
    for (let k = 0; k < n; k++) {
      quad(
        b,
        [p(k, 5, -0.6), p(k + 1, 5, -0.6), p(k + 1, 5, 0.6), p(k, 5, 0.6)],
        GOLD
      );
      quad(
        b,
        [p(k, 5, 0.6), p(k + 1, 5, 0.6), p(k + 1, 4, 0), p(k, 4, 0)],
        GOLD
      );
    }
    for (const [k, tint] of SEAL_TINTS.entries()) {
      const a = (k / 4) * TURN;
      b.blob([Math.cos(a) * 5, Math.sin(a) * 5, 0], 1.3, 1.3, tint, 0.05, true);
    }
  }, 76);
}

// ---- L'eau et la lumière (leur transparence dans la couleur des sommets) ----

function veil(
  faces: readonly (readonly [readonly Vec[], string, readonly number[]])[]
): BufferGeometry {
  const spots: number[] = [];
  const tints: number[] = [];
  const color = new Color();
  for (const [corners, tint, alphas] of faces) {
    color.set(tint);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      spots.push(...corners[k]);
      tints.push(color.r, color.g, color.b, alphas[k]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 4));
  return geometry;
}

/** La surface de la nef, plus claire vers ses rives */
export function waterModel(): BufferGeometry {
  const faces: [Vec[], string, number[]][] = [];
  const [cols, rows] = [4, 16];
  const [v0, v1] = [-100, 108];
  const TONES = ["#2f9fae", "#3bb0b8", "#2890a4", "#56c3c4"];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [ua, ub] = [i, i + 1].map(
        (k) => NAVE.u - NAVE.half + (NAVE.half * 2 * k) / cols
      );
      const [va, vb] = [j, j + 1].map((k) => v0 + ((v1 - v0) * k) / rows);
      const deep = (v: number) =>
        0.34 + 0.28 * Math.min(1, Math.min(v - v0, v1 - v) / 50);
      faces.push([
        [
          at(ua, va, Z.water),
          at(ub, va, Z.water),
          at(ub, vb, Z.water),
          at(ua, vb, Z.water),
        ],
        TONES[Math.abs(Math.floor(i + j * 2 + jitter(i, j, 9) * 3)) % 4],
        [deep(va), deep(va), deep(vb), deep(vb)],
      ]);
    }
  }
  return veil(faces);
}

/** La lumière du fanal, qu'on voit de loin au-dessus de la jungle */
export function beamModel(tall: number, wide: number): BufferGeometry {
  const faces: [Vec[], string, number[]][] = [];
  const sides = 8;
  for (const [r, alpha] of [
    [wide, 0.12],
    [wide * 0.4, 0.26],
  ]) {
    for (let k = 0; k < sides; k++) {
      const p = (i: number, z: number): Vec => {
        const a = (i / sides) * TURN;
        const out = r * (0.5 + (0.7 * z) / tall);
        const [x, y] = at(SHRINE.u, SHRINE.v);
        return [x + Math.cos(a) * out, y + Math.sin(a) * out, Z.shrine + 9 + z];
      };
      faces.push([
        [p(k, 0), p(k + 1, 0), p(k + 1, tall), p(k, tall)],
        "#ffe9b0",
        [alpha, alpha, 0, 0],
      ]);
    }
  }
  return veil(faces);
}
