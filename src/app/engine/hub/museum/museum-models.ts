import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { lowPoly, pick, quad } from "../progression/climb-models";
import {
  MUSEUM,
  MUSEUM_DOORS,
  PLINTH,
  PLINTHS,
  PORCH,
  TROPHY,
} from "./museum-layout";

/**
 * Le Musée des Trésors, modelé (museum-layout.ts), dans son repère : x vers l'est, y vers le
 * nord, z au-dessus de son sol. `far` : sa silhouette de loin.
 */

const { cos, sin, PI, asin } = Math;
const TAU = PI * 2;
const WALL = ["#f1e4c6", "#e9dab8", "#f6ecd4"];
const INSIDE = ["#7f3f4c", "#76394a", "#884653"];
const TRIM = ["#d9c49a", "#cbb488"];
const COPPER = ["#4aa99a", "#3f9a8c", "#57b8a8", "#368a7d"];
const GOLD = ["#f2bb35", "#ffd257", "#dfa325"];
const FLOOR = ["#e4d2ae", "#d8c49c", "#efe0c2"];
const RED = ["#a83d47", "#9a343f"];
const LAMP = "#ffe3a0";
const DARK = "#4f3423";

const { inner, outer, wall, dome, lintel, half, terrace } = MUSEUM;

const on = (a: number, r: number, z: number): Vec => [
  cos(a) * r,
  sin(a) * r,
  z,
];

/** Les bouts du mur entre deux portes : quarante pans, coupés net aux embrasures */
function spans(count: number): [number, number][] {
  const out: [number, number][] = [];
  const cut = asin(half / inner);
  for (const from of [0, PI]) {
    const [a, z] = [from + cut, from + PI - cut];
    for (let k = 0; k < count; k++) {
      out.push([a + ((z - a) * k) / count, a + ((z - a) * (k + 1)) / count]);
    }
  }
  return out;
}

const ringQuad = (
  b: LowPolyBuilder,
  [a, c]: readonly [number, number],
  [r0, z0]: readonly [number, number],
  [r1, z1]: readonly [number, number],
  color: string,
  other = color
) =>
  quad(
    b,
    [on(a, r0, z0), on(c, r0, z0), on(c, r1, z1), on(a, r1, z1)],
    color,
    other
  );

const whole = (count: number): [number, number][] =>
  Array.from({ length: count }, (_, k) => [
    (k / count) * TAU,
    ((k + 1) / count) * TAU,
  ]);

/** Le profil du dôme : du haut du mur à sa lanterne */
const DOME: readonly (readonly [number, number])[] = Array.from(
  { length: 6 },
  (_, k) => {
    const t = (k / 5) * PI * 0.45;
    return [outer * 1.01 * cos(t), wall + 3 + (dome - wall - 3) * sin(t)];
  }
);

function shell(b: LowPolyBuilder, far: boolean) {
  const cuts = far ? 7 : 16;
  for (const [n, span] of spans(cuts).entries()) {
    ringQuad(
      b,
      span,
      [outer, -4],
      [outer, wall],
      pick(WALL, n),
      pick(WALL, n + 1)
    );
    if (far) {
      continue;
    }
    ringQuad(b, span, [outer + 1.2, -4], [outer + 1.2, 5], TRIM[n % 2]);
    ringQuad(b, span, [outer + 1.2, 5], [outer, 5], TRIM[1]);
    // (dedans : une tenture bordeaux, sa plinthe, une frise d'or)
    ringQuad(b, [span[1], span[0]], [inner, 0], [inner, wall], pick(INSIDE, n));
    ringQuad(b, [span[1], span[0]], [inner - 0.6, 0], [inner - 0.6, 3], DARK);
    ringQuad(
      b,
      [span[1], span[0]],
      [inner - 0.5, 33],
      [inner - 0.5, 35],
      GOLD[n % 2]
    );
    // (un pilastre une fois sur deux, une fenêtre ronde éclairée entre eux)
    const mid = (span[0] + span[1]) / 2;
    if (n % 2 === 0) {
      const p = on(span[1], outer + 0.8, -3);
      b.box(p, 4, 5, wall + 3, span[1], TRIM[0]);
    } else {
      const c = on(mid, outer + 0.2, 25);
      const o = on(mid, outer + 1, 25);
      b.prism(c, o, 5.4, 5.4, 10, GOLD[2], GOLD[0], true);
      const q = on(mid, outer + 1.3, 25);
      b.prism(o, q, 3.9, 3.9, 10, LAMP, "#6fc3d6", true);
    }
  }
  // L'embrasure et le linteau de chaque porte
  for (const [side, door] of MUSEUM_DOORS.entries()) {
    const s = cos(door);
    const x0 = s * (inner - 2.5);
    const x1 = s * (outer + 1.6);
    for (const k of [-1, 1]) {
      quad(
        b,
        [
          [x0, k * half, 0],
          [x1, k * half, -4],
          [x1, k * half, lintel],
          [x0, k * half, lintel],
        ],
        TRIM[0]
      );
    }
    quad(
      b,
      [
        [x0, -half, lintel],
        [x1, -half, lintel],
        [x1, half, lintel],
        [x0, half, lintel],
      ],
      TRIM[1]
    );
    quad(
      b,
      [
        [x1, -half, lintel],
        [x1, half, lintel],
        [x1, half, wall],
        [x1, -half, wall],
      ],
      WALL[2]
    );
    quad(
      b,
      [
        [x0, half, lintel],
        [x0, -half, lintel],
        [x0, -half, wall],
        [x0, half, wall],
      ],
      INSIDE[side]
    );
  }
  // La corniche, puis le dôme de cuivre, ses nervures d'or
  const sides = far ? 12 : 32;
  for (const [n, span] of whole(sides).entries()) {
    if (!far) {
      ringQuad(b, span, [outer, wall - 1], [outer + 4, wall + 1], TRIM[0]);
      ringQuad(
        b,
        span,
        [outer + 4, wall + 1],
        [outer + 4, wall + 3.4],
        GOLD[2]
      );
      ringQuad(
        b,
        span,
        [outer + 4, wall + 3.4],
        [outer - 1, wall + 4],
        TRIM[1]
      );
    }
    for (let k = 0; k + 1 < DOME.length; k++) {
      const rib = !far && n % 4 === 0;
      ringQuad(
        b,
        span,
        DOME[k],
        DOME[k + 1],
        rib ? GOLD[k % 2] : pick(COPPER, n * 3 + k),
        rib ? GOLD[k % 2] : pick(COPPER, n + k * 3)
      );
    }
  }
  // La lanterne et l'étoile du sommet
  const [r, z] = DOME.at(-1)!;
  b.prism([0, 0, z - 2], [0, 0, z + 9], r, r * 0.9, 8, LAMP, GOLD[0]);
  b.prism([0, 0, z + 9], [0, 0, z + 17], r * 1.15, 0.6, 8, COPPER[1]);
  star(b, [0, 0, z + 23], 7, 2);
}

/** Une étoile à cinq branches debout, face à l'ouest et à l'est */
function star(b: LowPolyBuilder, [x, y, z]: Vec, r: number, thick: number) {
  for (let k = 0; k < 10; k++) {
    const p = (n: number): Vec => {
      const a = PI / 2 + (n / 10) * TAU;
      const out = n % 2 ? r * 0.44 : r;
      return [x, y + cos(a) * out, z + sin(a) * out];
    };
    for (const s of [-1, 1]) {
      b.tri(p(k), p(k + 1), [x + s * thick, y, z], pick(GOLD, k), true);
    }
  }
}

function terraceModel(b: LowPolyBuilder) {
  for (const [n, span] of whole(28).entries()) {
    ringQuad(b, span, [terrace, -9], [terrace, 0], TRIM[n % 2]);
    ringQuad(b, span, [terrace, 0], [inner, 0], pick(FLOOR, n));
  }
  // L'allée jusqu'au sentier, à ras de l'herbe
  for (let k = 0; k < 4; k++) {
    const x = -terrace - 6 - k * 13;
    b.prism(
      [x, (k % 2) * 6 - 3, -4],
      [x, (k % 2) * 6 - 3, 0.1 - k * 0.3],
      9,
      9,
      7,
      FLOOR[1],
      pick(FLOOR, k)
    );
  }
  for (const [n, [u, v]] of PORCH.entries()) {
    b.prism([u, -v, -3], [u, -v, 2.4], 4.6, 4.2, 8, TRIM[0], TRIM[1]);
    b.prism([u, -v, 2.4], [u, -v, 34], 3.2, 2.7, 8, pick(WALL, n));
    b.prism([u, -v, 34], [u, -v, 37], 3.2, 4.4, 8, GOLD[0], TRIM[0]);
    // (une lanterne à chaque colonne)
    const s = Math.sign(u);
    b.box([u + s * 4, -v, 21], 2.6, 2.6, 3.8, 0, LAMP);
    b.box([u + s * 4, -v, 24.8], 3.4, 3.4, 0.8, 0, DARK, true);
  }
  for (const door of MUSEUM_DOORS) {
    const s = cos(door);
    // Un fronton sur les colonnes, un trésor doré en son milieu
    b.box([s * 104, 0, 37], 13, 72, 4, 0, TRIM[0], true);
    const x = s * 110.6;
    b.tri([x, -36, 41], [x, 36, 41], [x, 0, 55], WALL[0], true);
    b.tri(
      [x - s * 13, -36, 41],
      [x - s * 13, 36, 41],
      [x - s * 13, 0, 55],
      WALL[1],
      true
    );
    for (const k of [-1, 1]) {
      quad(
        b,
        [
          [x + s, k * 37.6, 40.6],
          [x - s * 14, k * 37.6, 40.6],
          [x - s * 14, 0, 55.8],
          [x + s, 0, 55.8],
        ],
        COPPER[k + 1]
      );
    }
    star(b, [x + s * 0.6, 0, 46], 5, 1.2);
    // (deux bannières le long de la porte)
    for (const k of [-1, 1]) {
      const y = k * (half + 11);
      const at = s * (outer - 1);
      quad(
        b,
        [
          [at, y - 5, 34],
          [at, y + 5, 34],
          [at, y + 5, 12],
          [at, y - 5, 12],
        ],
        RED[0],
        RED[1]
      );
      b.tri([at, y - 5, 12], [at, y + 5, 12], [at, y, 7], RED[1], true);
      b.prism([at, y - 6, 34.4], [at, y + 6, 34.4], 0.7, 0.7, 5, GOLD[0]);
    }
  }
}

export const shellModel = (): BufferGeometry =>
  lowPoly((b) => {
    shell(b, false);
    terraceModel(b);
  }, 53);

export const farModel = (): BufferGeometry =>
  lowPoly((b) => {
    shell(b, true);
    for (const span of whole(14)) {
      ringQuad(b, span, [terrace, -8], [terrace, 0], TRIM[0]);
      ringQuad(b, span, [terrace, 0], [outer, 0], FLOOR[1]);
    }
    for (const door of MUSEUM_DOORS) {
      const s = cos(door);
      b.box([s * 104, 0, 37], 13, 72, 4, 0, TRIM[0]);
      b.tri(
        [s * 110, -36, 41],
        [s * 110, 36, 41],
        [s * 110, 0, 55],
        WALL[0],
        true
      );
      for (const v of [-31, 31]) {
        b.prism([s * 107, v, 0], [s * 107, v, 37], 3, 3, 4, WALL[1]);
      }
    }
  }, 59);

/** Dedans : le sol et son étoile, les socles et leurs plaques, les lampes, le trophée */
export const hallModel = (): BufferGeometry =>
  lowPoly((b) => {
    const rings = [
      [inner, FLOOR],
      [68, RED],
      [32, FLOOR],
    ] as const;
    for (const [n, span] of whole(32).entries()) {
      for (const [k, [r, colors]] of rings.entries()) {
        const next = rings[k + 1]?.[0] ?? 0;
        ringQuad(b, span, [r, 0.12], [next, 0.12], pick(colors, n));
      }
      ringQuad(b, span, [69, 0.2], [67, 0.2], GOLD[0]);
      ringQuad(b, span, [33, 0.2], [31, 0.2], GOLD[0]);
    }
    // (une rose à treize pointes sous le trophée)
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * TAU;
      b.tri(
        on(a, 28, 0.3),
        on(a - 0.2, 12, 0.3),
        on(a + 0.2, 12, 0.3),
        GOLD[2],
        true
      );
    }
    for (const [n, { a, u, v }] of PLINTHS.entries()) {
      const from = b.vertexCount;
      const { r, tall } = PLINTH;
      b.prism([0, 0, 0], [0, 0, 1.6], r + 0.6, r, 8, DARK, TRIM[1]);
      b.prism(
        [0, 0, 1.6],
        [0, 0, tall - 1.6],
        r - 1.4,
        r - 1.7,
        8,
        pick(WALL, n),
        TRIM[0]
      );
      b.prism(
        [0, 0, tall - 1.6],
        [0, 0, tall],
        r - 0.8,
        r - 0.3,
        8,
        TRIM[0],
        "#7a2f3b"
      );
      // (la plaque où l'indice est gravé, tournée vers le milieu)
      b.box([0, -r + 0.6, 2.4], 7.4, 1, 6, 0, GOLD[0], true);
      for (const [k, w] of [2.9, 2.3, 2.7].entries()) {
        b.box([0, -r - 0.02, 6.6 - k * 1.5], w * 2, 0.3, 0.5, 0, DARK);
      }
      // (scène : y au nord ; il regarde le milieu)
      b.turn(from, [0, 0, 0], -a - PI / 2);
      b.shift(from, u, -v);
      // Une applique au mur derrière lui
      const back = on(-a, inner - 2.4, 27);
      b.prism(
        [back[0], back[1], 24],
        [back[0], back[1], 27],
        0.8,
        2,
        6,
        GOLD[2]
      );
      b.blob([back[0], back[1], 28.6], 1.9, 2.3, LAMP, 0.05, true);
    }
    // Le trophée : son socle ; un lustre au-dessus
    b.prism([0, 0, 0], [0, 0, 2.4], TROPHY.r + 1, TROPHY.r, 13, DARK, TRIM[1]);
    b.prism(
      [0, 0, 2.4],
      [0, 0, TROPHY.tall],
      TROPHY.r - 2,
      TROPHY.r - 2.6,
      13,
      WALL[0],
      "#7a2f3b"
    );
    b.prism([0, 0, 56], [0, 0, 84], 0.5, 0.5, 4, GOLD[2]);
    for (const [n, span] of whole(13).entries()) {
      ringQuad(b, span, [16, 54], [16, 56.4], GOLD[n % 2]);
      b.prism(on(span[0], 16, 55), [0, 0, 62], 0.4, 0.4, 4, GOLD[2]);
      b.blob(on(span[0], 16, 58), 1.3, 1.9, LAMP, 0.05, true);
    }
  }, 61);

/** Une gemme du trophée : elle s'allume à chaque trésor rapporté */
export const gemModel = (lit: boolean): BufferGeometry =>
  lowPoly((b) => {
    const color = lit ? "#7fe6ff" : "#5d5560";
    b.pyramid([0, 0, 0], 2.6, 1.9, PI / 4, color);
    b.pyramid([0, 0, 0], 2.6, -1.2, PI / 4, color);
    if (lit) {
      b.blob([0, 0, 0.5], 0.9, 1, "#e6fbff", 0.05, true);
    }
  }, 67);

/** La récompense de la salle : un kart d'or, lauriers autour, qui tourne sur son socle */
export const trophyModel = (): BufferGeometry =>
  lowPoly((b) => {
    const from = b.vertexCount;
    b.box([0, 0, 1.4], 12, 5.4, 2, 0, GOLD[0], true);
    b.box([4.6, 0, 1.8], 4.4, 4.2, 1.4, 0, GOLD[1], true);
    b.prism([5, 0, 2.4], [8, 0, 1.8], 2, 0.9, 6, GOLD[1], GOLD[0], true);
    b.box([-3.4, 0, 3.4], 2.2, 4.6, 3.6, 0, GOLD[2], true);
    b.box([-5.6, 0, 5.2], 1.6, 7.4, 0.8, 0, GOLD[1], true);
    for (const y of [-2.4, 2.4]) {
      b.prism([-5.6, y, 3], [-5.6, y, 5.4], 0.5, 0.5, 4, GOLD[2]);
    }
    for (const [x, r] of [
      [-4.2, 2.1],
      [4.2, 1.8],
    ]) {
      for (const y of [-3.6, 3.6]) {
        b.prism(
          [x, y - 0.9, r],
          [x, y + 0.9, r],
          r,
          r,
          9,
          "#b97f1c",
          GOLD[1],
          true
        );
      }
    }
    // (son pilote : une étoile casquée)
    b.prism([-0.8, 0, 3], [-0.8, 0, 6.4], 1.8, 1.4, 7, GOLD[0]);
    b.blob([-0.8, 0, 8], 2, 1.9, GOLD[1], 0.04);
    b.box([0.8, 0, 7.4], 1, 2.6, 1, 0, "#7fe6ff");
    b.lift(from, 1);
    for (let k = 0; k < 11; k++) {
      for (const s of [-1, 1]) {
        const a = s * (0.35 + k * 0.23) - PI / 2;
        const z = 1 + k * 0.62;
        const p = on(a, 9.6, z);
        const q = on(a + s * 0.3, 10.4, z + 1.9);
        const w = on(a + s * 0.1, 11, z + 0.6);
        b.tri(p, w, q, pick(["#6fae55", "#8cc76c", GOLD[1]], k), true);
      }
    }
  }, 71);
