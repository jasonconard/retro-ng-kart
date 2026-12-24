import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import {
  BALCONY,
  BREACH,
  CLIFF_X,
  CRYSTALS,
  POOL,
  SHAFT,
  WRECK,
  caveFloor,
  caveRim,
  domeTop,
  poolRim,
  rockRim,
  sandAt,
  vaultAt,
} from "./grotto-layout";

/**
 * La Grotte engloutie, modelée d'après son plan (grotto-layout.ts). Origine : le milieu
 * du rocher, la mer à z = 0 ; x vers l'est, y vers le NORD (l'inverse du plan).
 */

const STONE = ["#6f7c86", "#64717c", "#7b8891", "#5a6671", "#808c92"];
const WET = ["#3f4d57", "#475661", "#384650"];
const MOSS = ["#6f9a5b", "#7ea865", "#618b52", "#8ab070"];
const DARK = ["#465a68", "#3d505e", "#506675", "#384a57", "#45606a"];
const VAULT = ["#34454f", "#2d3d47", "#3b4e58"];
const SAND = ["#e6d3a0", "#dcc792", "#efddb0"];
const SAND_WET = "#b9a578";
const WATER = "#8fe3f2";
const FOAM = "#e4fbff";
const WOOD = ["#8a5f3f", "#7a5236", "#966a48"];
const WOOD_DARK = "#553723";
const SAIL = "#e9dfc6";
/** Les cristaux : turquoise, violet, ambre (le corps, la pointe) */
const GEMS = [
  ["#46c8dc", "#a8f4ff"],
  ["#8f74e8", "#d3c2ff"],
  ["#e8a24a", "#ffe0a0"],
] as const;

/** Les dents du dôme : (x, y), leur pied, leur hauteur */
const SPIRES = [
  [-168, 12, 30, 74],
  [-60, -118, 24, 46],
  [168, -56, 27, 58],
  [44, 118, 17, 30],
] as const;

const TAU = Math.PI * 2;
/** Du plan (y au sud) au modèle (y au nord) */
const at = (x: number, y: number, z: number): Vec => [x, -y, z];

/** Les angles d'un contour, les deux bords de la brèche dessus ; `gap` : entre eux */
function anglesOf(n: number, radius: (a: number) => number) {
  const edge = (x: number) => {
    // (le bord à l'aplomb de `x`, au sud : cherché par moitiés)
    let [low, high] = [Math.PI / 2, Math.PI];
    for (let k = 0; k < 30; k++) {
      const mid = (low + high) / 2;
      if (Math.cos(mid) * radius(mid) > x) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return low;
  };
  const from = edge(BREACH.x + BREACH.half);
  const to = edge(BREACH.x - BREACH.half);
  const angles = Array.from({ length: n }, (_, k) => (k / n) * TAU).filter(
    (a) => a < from - 0.05 || a > to + 0.05
  );
  angles.push(from, to);
  angles.sort((a, b) => a - b);
  return { angles, gap: angles.indexOf(from) };
}

const on = (radius: (a: number) => number, a: number, more = 0) =>
  [Math.cos(a) * (radius(a) + more), Math.sin(a) * (radius(a) + more)] as const;

/** Une nappe entre le bord du puits et un contour : le dôme (`up`) ou la voûte */
function shell(
  b: LowPolyBuilder,
  angles: readonly number[],
  radius: (a: number) => number,
  height: (x: number, y: number) => number,
  rows: number,
  tone: (k: number, j: number) => string,
  rough: number
) {
  const spot = (k: number, j: number): Vec => {
    const i = k % angles.length;
    const a = angles[i];
    const t = j / rows;
    const [rx, ry] = on(radius, a);
    const x = (SHAFT.x + Math.cos(a) * SHAFT.r) * (1 - t) + rx * t;
    const y = (SHAFT.y + Math.sin(a) * SHAFT.r) * (1 - t) + ry * t;
    const bump = j === rows ? 0 : rough * jitter(i, j, 6);
    return at(x, y, height(x, y) + bump);
  };
  for (let k = 0; k < angles.length; k++) {
    for (let j = 0; j < rows; j++) {
      quad(
        b,
        [spot(k, j), spot(k + 1, j), spot(k + 1, j + 1), spot(k, j + 1)],
        tone(k, j),
        tone(k + 1, j + 2)
      );
    }
  }
}

/** Un mur le long d'un contour ; ouvert à la brèche entre deux de ses rangées */
function flank(
  b: LowPolyBuilder,
  { angles, gap }: ReturnType<typeof anglesOf>,
  radius: (a: number) => number,
  rows: readonly number[],
  out: (k: number, j: number) => number,
  tone: (k: number, j: number, z: number) => string,
  skip: (x: number, j: number) => boolean = () => false,
  shift: (k: number, j: number) => number = () => 0
) {
  const n = angles.length;
  const top = rows.length - 1;
  const spot = (k: number, j: number): Vec => {
    const i = k % n;
    const [x, y] = on(radius, angles[i], j === top ? 0 : out(i, j));
    return at(x, y, rows[j] + (j === top ? 0 : shift(i, j)));
  };
  for (let k = 0; k < n; k++) {
    const x = Math.cos(angles[k]) * radius(angles[k]);
    for (let j = 0; j < top; j++) {
      if ((k === gap && rows[j] === BALCONY) || skip(x, j)) {
        continue;
      }
      quad(
        b,
        [spot(k, j), spot(k + 1, j), spot(k + 1, j + 1), spot(k, j + 1)],
        tone(k, j, rows[j]),
        tone(k + 1, j + 1, rows[j])
      );
    }
  }
}

/** Un éclat de cristal, lumineux : son pied, sa pointe */
function shard(
  b: LowPolyBuilder,
  foot: Vec,
  tip: Vec,
  r: number,
  [body, light]: readonly [string, string]
) {
  const mid = foot.map((p, n) => p + (tip[n] - p) * 0.7) as Vec;
  const ring = (c: Vec, wide: number, k: number): Vec => [
    c[0] + Math.cos((k / 5) * TAU) * wide,
    c[1] + Math.sin((k / 5) * TAU) * wide,
    c[2],
  ];
  for (let k = 0; k < 5; k++) {
    const [p, q] = [ring(foot, r * 0.7, k), ring(foot, r * 0.7, k + 1)];
    const [s, t] = [ring(mid, r, k), ring(mid, r, k + 1)];
    const color = k % 2 ? body : light;
    b.tri(p, q, t, body, true, k % 2 === 0);
    b.tri(p, t, s, body, true, k % 2 === 0);
    b.tri(s, t, tip, color, true, true);
  }
}

function cluster(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  size: number,
  gem: number
) {
  for (let k = 0; k < 4; k++) {
    const a = k * 2.1 + x;
    const lean = k === 0 ? 1.5 : 7;
    const tall = (k === 0 ? 24 : 12 + 4 * jitter(k, x, 2)) * size;
    shard(
      b,
      at(x + Math.cos(a) * k * size, y + Math.sin(a) * k * size, z - 2),
      at(
        x + Math.cos(a) * lean * size,
        y + Math.sin(a) * lean * size,
        z + tall
      ),
      (k === 0 ? 3.6 : 2.3) * size,
      GEMS[gem]
    );
  }
}

/** Le sol au pied d'un décor */
const footing = (x: number, y: number) => {
  const h = caveFloor(x, y);
  return Number.isNaN(h) ? -2 : h;
};

/** Le rocher du dehors : ses flancs, son dôme moussu, la bouche de sa cascade */
export function rockModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const ring = anglesOf(far ? 13 : 32, rockRim);
    const rows = far
      ? [-20, BALCONY, BALCONY + BREACH.high, 150]
      : [-30, 5, 50, BALCONY, BALCONY + BREACH.high, 150];
    const near = (k: number) => k === ring.gap || k === ring.gap + 1;
    // (des contreforts et des creux : jamais au-delà du bord où l'on bute, à l'eau)
    const lump = (k: number) => 0.5 + 0.5 * jitter(k, 9, 3);
    flank(
      b,
      ring,
      rockRim,
      rows,
      (k, j) => {
        if (near(k)) {
          return 0;
        }
        const high = j / (rows.length - 1);
        return far
          ? 4 - 14 * high * lump(k)
          : 5 - 26 * high * lump(k) + 5 * jitter(k, j, 3);
      },
      (k, j, z) =>
        z < 0
          ? pick(WET, k)
          : z > 100 && lump(k) > 0.62
            ? pick(MOSS, k)
            : pick(STONE, j * 2 + (jitter(k, j, 7) > 0.5 ? 1 : 0)),
      () => false,
      (k, j) => (near(k) || j < 2 ? 0 : 13 * jitter(k, j, 11))
    );
    if (far) {
      const n = ring.angles.length;
      for (let k = 0; k < n; k++) {
        const [p, q] = [ring.angles[k], ring.angles[(k + 1) % n]].map((a) =>
          on(rockRim, a)
        );
        const crown = (s: readonly [number, number]): Vec =>
          at(s[0] * 0.5, s[1] * 0.5, domeTop(s[0] * 0.5, s[1] * 0.5));
        quad(
          b,
          [at(...p, 150), at(...q, 150), crown(q), crown(p)],
          pick(MOSS, k)
        );
        b.tri(crown(p), crown(q), at(0, 0, 204), pick(MOSS, k + 2));
      }
      for (const [x, y, r, tall] of SPIRES) {
        const z = domeTop(x, y);
        b.prism(
          at(x, y, z - 26),
          at(x + r * 0.5, y - r * 0.3, z + tall),
          r,
          r * 0.34,
          5,
          STONE[1],
          MOSS[0]
        );
      }
      // (la bouche, noire, et sa cascade : le repère de loin)
      const [x0, x1] = [BREACH.x - BREACH.half, BREACH.x + BREACH.half];
      const y = BREACH.to - 6;
      quad(
        b,
        [
          at(x0, y, BALCONY),
          at(x1, y, BALCONY),
          at(x1, y, BALCONY + BREACH.high),
          at(x0, y, BALCONY + BREACH.high),
        ],
        "#0d151b"
      );
      quad(
        b,
        [
          at(BREACH.x - 13, BREACH.to, BALCONY),
          at(BREACH.x + 13, BREACH.to, BALCONY),
          at(BREACH.x + 15, BREACH.to + 14, 0),
          at(BREACH.x - 15, BREACH.to + 14, 0),
        ],
        "#d3f3fa"
      );
      return;
    }
    shell(
      b,
      ring.angles,
      rockRim,
      domeTop,
      3,
      (k, j) => pick(j === 0 && k % 3 === 0 ? STONE : MOSS, k * 3 + j),
      5
    );
    // Trois pins tordus par le vent, sur le dôme
    for (const [x, y, size] of [
      [92, -40, 1.25],
      [118, 14, 0.9],
      [-112, -60, 1.05],
    ]) {
      const z = domeTop(x, y);
      const tip = at(x + 16 * size, y + 5 * size, z + 40 * size);
      b.prism(at(x, y, z - 6), tip, 2.6 * size, 1.2 * size, 5, WOOD_DARK);
      for (const [n, wide] of [
        [0.55, 15],
        [0.78, 12],
        [1, 8.5],
      ]) {
        const foot = at(x + 16 * n * size, y + 5 * n * size, z + 40 * n * size);
        b.prism(
          foot,
          [foot[0] + 5 * size, foot[1], foot[2] + 9 * size],
          wide * size,
          1,
          6,
          n === 0.78 ? "#3f7a52" : "#356c49"
        );
      }
    }
    // Des dents de pierre : le rocher se reconnaît de loin
    for (const [x, y, r, tall] of SPIRES) {
      const z = domeTop(x, y);
      const tip = at(x + r * 0.5, y - r * 0.3, z + tall);
      b.prism(at(x, y, z - 26), tip, r, r * 0.34, 6, STONE[1], MOSS[0]);
      b.prism(
        at(x + r, y + r * 0.6, z - 24),
        at(x + r, y + r * 0.4, z + tall * 0.45),
        r * 0.7,
        r * 0.3,
        5,
        STONE[3],
        MOSS[2]
      );
    }
    // (des éclats turquoise à la ligne d'eau, du côté des remous : par là)
    for (const [a, size] of [
      [0.42, 1.5],
      [0.62, 2],
      [0.85, 1.6],
      [1.08, 1.2],
    ]) {
      const [x, y] = on(rockRim, a, 1);
      cluster(b, x, y, -3, size, 0);
    }
    // Des écueils à son pied
    for (let k = 0; k < 9; k++) {
      const a = 0.25 + k * 0.7;
      const [x, y] = on(rockRim, a, 9 + 6 * jitter(k, 1, 4));
      if (Math.abs(x - BREACH.x) < 44 && y > 0) {
        continue;
      }
      b.prism(
        at(x, y, -16),
        at(x * 1.01, y * 1.01, 9 + 7 * jitter(k, 2, 4)),
        12 + 3 * jitter(k, 3, 4),
        4,
        6,
        pick(WET, k),
        pick(STONE, k)
      );
    }
  }, 41);
}

/** La caverne : ses murs, sa voûte percée, la plage, la falaise et son balcon, l'épave */
export function caveModel(): BufferGeometry {
  return lowPoly((b) => {
    const ring = anglesOf(36, caveRim);
    const { angles } = ring;
    const high = BALCONY + BREACH.high;
    // (les murs s'arrêtent à la voûte : même hauteur contre eux)
    flank(
      b,
      ring,
      caveRim,
      [-14, 6, 48, BALCONY, high],
      (k, j) =>
        k === ring.gap || k === ring.gap + 1 ? 0 : 3 + 4 * jitter(k, j, 8),
      (k, j) => pick(DARK, k * 3 + j * 2),
      (x, j) => x < CLIFF_X - 30 && j < 3
    );
    shell(b, angles, caveRim, vaultAt, 3, (k, j) => pick(VAULT, k * 2 + j), -4);
    // Le puits de lumière, de la voûte au dôme
    for (let k = 0; k < 14; k++) {
      const [p, q] = [k, k + 1].map((n) => {
        const a = (n / 14) * TAU;
        return [
          SHAFT.x + Math.cos(a) * SHAFT.r,
          SHAFT.y + Math.sin(a) * SHAFT.r,
        ] as const;
      });
      quad(
        b,
        [
          at(...p, vaultAt(...p) - 3),
          at(...q, vaultAt(...q) - 3),
          at(...q, domeTop(...q) + 2),
          at(...p, domeTop(...p) + 2),
        ],
        pick(k % 3 ? DARK : MOSS, k)
      );
    }
    beach(b, angles);
    cliff(b);
    breach(b);
    for (const [x, y, size, gem] of CRYSTALS) {
      cluster(b, x, y, footing(x, y), size, gem);
    }
    // Des stalactites ; au-dessus du balcon, courtes (on y passe)
    for (let k = 0; k < 20; k++) {
      const a = k * 2.399;
      const r = 40 + ((k * 37) % 100);
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r * 0.74];
      if (Math.hypot(x - SHAFT.x, y - SHAFT.y) < SHAFT.r + 10) {
        continue;
      }
      const long = x < CLIFF_X + 14 ? 7 : 16 + 14 * Math.abs(jitter(k, 1, 9));
      const z = vaultAt(x, y);
      b.prism(at(x, y, z + 3), at(x, y, z - long), 5.5, 0.4, 5, pick(DARK, k));
    }
    wreck(b);
  }, 43);
}

/** Le sable, du bord de l'eau aux murs (la falaise l'arrête à l'ouest) */
function beach(b: LowPolyBuilder, angles: readonly number[]) {
  const parts = [0, 0.12, 0.5, 1];
  const spot = (k: number, j: number): Vec => {
    const a = angles[k % angles.length];
    // (le mur, vu du milieu du bassin)
    let far = 20;
    while (
      far < 300 &&
      Math.hypot(POOL.x + Math.cos(a) * far, POOL.y + Math.sin(a) * far) <
        caveRim(
          Math.atan2(POOL.y + Math.sin(a) * far, POOL.x + Math.cos(a) * far)
        ) +
          4
    ) {
      far += 4;
    }
    const near = poolRim(a);
    const r = near + (far - near) * parts[j];
    const x = Math.max(CLIFF_X - 1, POOL.x + Math.cos(a) * r);
    const y = POOL.y + Math.sin(a) * r;
    return at(x, y, sandAt(r - near));
  };
  for (let k = 0; k < angles.length; k++) {
    const [p, q] = [spot(k, 0), spot(k + 1, 0)];
    quad(b, [[p[0], p[1], -16], [q[0], q[1], -16], q, p], SAND_WET);
    for (let j = 0; j + 1 < parts.length; j++) {
      quad(
        b,
        [spot(k, j), spot(k + 1, j), spot(k + 1, j + 1), spot(k, j + 1)],
        j === 0 ? SAND_WET : pick(SAND, k * 2 + j),
        j === 0 ? SAND_WET : pick(SAND, k + j * 2)
      );
    }
  }
}

/** La moitié de la largeur de la caverne à l'aplomb de `x`, et son mur ouest à `y` */
function westWall(y: number): number {
  let x = CLIFF_X;
  while (x > -230 && Math.hypot(x, y) < caveRim(Math.atan2(y, x)) + 4) {
    x -= 3;
  }
  return x;
}

function cliff(b: LowPolyBuilder) {
  const rows = [-4, 26, 58, BALCONY];
  const n = 11;
  const y = (k: number) => -122 + (244 * k) / n;
  const face = (k: number, j: number): Vec => [
    CLIFF_X - (j === 3 ? 0 : 2.5 + 2.5 * jitter(k, j, 5)),
    -y(k),
    rows[j],
  ];
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 3; j++) {
      quad(
        b,
        [face(k, j), face(k + 1, j), face(k + 1, j + 1), face(k, j + 1)],
        pick(DARK, k * 2 + j),
        pick(DARK, k + j * 3)
      );
    }
    const [p, q] = [westWall(y(k)), westWall(y(k + 1))];
    quad(
      b,
      [
        // (juste sous le dessus de la paroi à griffes, posée dedans)
        at(CLIFF_X, y(k), BALCONY - 0.5),
        at(CLIFF_X, y(k + 1), BALCONY - 0.5),
        at(q, y(k + 1), BALCONY - 0.5),
        at(p, y(k), BALCONY - 0.5),
      ],
      pick(STONE, k),
      pick(STONE, k + 2)
    );
  }
  // Le ruisseau : il sort du mur, traverse le balcon, prend la brèche
  const line: readonly [number, number, number][] = [
    [-166, -24, 3],
    [-150, -4, 5],
    [-152, 26, 6],
    [-136, 54, 8],
    [-128, 84, 11],
    [-128, BREACH.to, 13],
  ];
  for (let k = 0; k + 1 < line.length; k++) {
    const side = (i: number, s: number): Vec =>
      at(line[i][0] + s * line[i][2], line[i][1] - s * 2, BALCONY + 0.5);
    quad(
      b,
      [side(k, -1), side(k + 1, -1), side(k + 1, 1), side(k, 1)],
      WATER,
      "#a6ecf7"
    );
  }
  quad(
    b,
    [
      at(-170, -29, BALCONY),
      at(-163, -21, BALCONY),
      at(-168, -20, BALCONY + 20),
      at(-172, -25, BALCONY + 20),
    ],
    FOAM
  );
}

/** Le couloir de la brèche, jusqu'à sa lèvre */
function breach(b: LowPolyBuilder) {
  const { to, half } = BREACH;
  const roof = BALCONY + BREACH.high;
  const [cave, rock] = [anglesOf(36, caveRim), anglesOf(32, rockRim)];
  for (const [side, s] of [1, -1].entries()) {
    const x = BREACH.x + s * half;
    // (du mur de la caverne au flanc du rocher, bord à bord)
    const [from, end] = [
      on(caveRim, cave.angles[cave.gap + side])[1],
      on(rockRim, rock.angles[rock.gap + side])[1],
    ];
    const mid = (from + end) / 2;
    const wall = (y: number, z: number) =>
      at(x + (z > BALCONY && y === mid ? s * 3 : 0), y, z);
    for (const [p, q] of [
      [from - 2, mid],
      [mid, end + 1],
    ]) {
      quad(
        b,
        [
          wall(p, BALCONY - 1),
          wall(q, BALCONY - 1),
          wall(q, roof),
          wall(p, roof),
        ],
        pick(DARK, s + 2),
        pick(DARK, p)
      );
    }
    // (sa voûte, en ogive)
    quad(
      b,
      [
        at(x, from - 8, roof),
        at(x, end + 1, roof),
        at(BREACH.x, end + 1, roof + 4),
        at(BREACH.x, from - 8, roof + 4),
      ],
      pick(VAULT, s + 1)
    );
  }
  b.box(
    at(BREACH.x, (70 + to) / 2, BALCONY - 7.4),
    half * 2,
    to - 70,
    7,
    0,
    STONE[1]
  );
}

/** La chaloupe couchée : ses côtes, son bordé percé, son mât cassé, sa voile */
function wreck(b: LowPolyBuilder) {
  const from = b.vertexCount;
  const n = 7;
  const rib = (k: number, s: number, t: number): Vec => {
    const x = -30 + (60 * k) / n;
    const full = Math.sqrt(Math.max(0.02, 1 - ((x - 3) / 34) ** 2));
    // (couchée sur son flanc sud)
    const wide = s * full * (3 + 9 * t);
    const z = 1 + 13 * t ** 1.4 + 4 * (1 - full);
    return [x, wide + z * 0.18, z - wide * 0.32 - 1];
  };
  for (let k = 0; k < n; k++) {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        if (s === 1 && j > 0 && (k === 3 || (k === 4 && j === 2))) {
          continue;
        }
        const [p, q] = [j / 3, (j + 1) / 3];
        quad(
          b,
          [rib(k, s, p), rib(k + 1, s, p), rib(k + 1, s, q), rib(k, s, q)],
          pick(WOOD, k + j * 2)
        );
      }
    }
    b.prism(rib(k, -1, 1.08), rib(k, -1, 0.3), 1, 1, 4, WOOD_DARK);
    b.prism(rib(k, 1, 1.12), rib(k, 1, 0.3), 1, 1, 4, WOOD_DARK);
  }
  b.box([4, 1, 8], 5, 20, 1.6, 0, WOOD[2]);
  b.box([-14, 1, 8], 5, 17, 1.6, 0, WOOD[0]);
  b.prism([8, 0, 2], [14, 9, 34], 1.8, 1.3, 6, WOOD_DARK);
  b.prism([13, 8, 29], [34, 2, 7], 1.2, 0.9, 5, WOOD_DARK);
  b.tri([14, 9, 32], [33, 2, 9], [17, -7, 6], SAIL, true);
  b.tri([14, 9, 32], [17, -7, 6], [9, 1, 12], "#d8cdb0", true);
  b.turn(from, [0, 0, 0], -WRECK.turn);
  b.shift(from, WRECK.x, -WRECK.y);
  b.lift(from, footing(WRECK.x, WRECK.y));
  // Son fanal, encore allumé : personne n'a osé demander pourquoi
  const [x, y] = [WRECK.x - 40, WRECK.y - 4];
  const z = footing(x, y);
  b.prism(at(x, y, z - 1), at(x, y, z + 11), 1, 0.8, 5, WOOD_DARK);
  shard(b, at(x, y, z + 11), at(x, y, z + 17), 2.2, ["#ffb84a", "#ffe9a8"]);
}

/** Un triton-lanterne, le nez vers +x */
export function newtModel(): BufferGeometry {
  return lowPoly((b) => {
    const skin = "#f3cfd3";
    b.prism([-3, 0, 1.3], [4, 0, 1.6], 1.5, 1.7, 6, skin);
    b.prism([4, 0, 1.6], [7, 0, 1.5], 2, 1, 6, "#f8dde0");
    b.prism([-3, 0, 1.2], [-11, 1.6, 0.5], 1.3, 0.2, 5, skin);
    for (const s of [-1, 1]) {
      for (const x of [-2, 3]) {
        b.prism([x, s, 1], [x + 1, s * 3.6, 0.1], 0.5, 0.4, 4, "#e6b4bb");
      }
      // (ses branchies en plumet)
      b.tri(
        [4, s * 1.4, 2.4],
        [2, s * 4.6, 5],
        [1.6, s * 1.4, 2.6],
        "#ff7f9a",
        true
      );
      b.tri(
        [4, s * 1.4, 2],
        [0.6, s * 5.2, 2.6],
        [1.6, s * 1.4, 1.6],
        "#ff97ab",
        true
      );
      b.box([6, s * 1.1, 2.1], 0.7, 0.6, 0.7, 0, "#2b2230");
    }
    shard(b, [5, 0, 0.8], [5, 0, -0.4], 1.5, ["#8ff7ff", "#e2ffff"]);
    shard(b, [5, 0, 2.6], [5.6, 0, 5.4], 0.8, ["#8ff7ff", "#e2ffff"]);
  }, 47);
}

/** Des nappes transparentes (la matière de l'air : draft-view.ts) */
function sheet(
  strips: readonly {
    points: readonly (readonly [Vec, Vec])[];
    color: string;
    alphas: readonly number[];
  }[]
): BufferGeometry {
  const spots: number[] = [];
  const tints: number[] = [];
  const color = new Color();
  for (const { points, color: hex, alphas } of strips) {
    color.set(hex);
    for (let k = 0; k + 1 < points.length; k++) {
      const [[a, c], [d, e]] = [points[k], points[k + 1]];
      for (const [p, i] of [
        [a, k],
        [c, k],
        [e, k + 1],
        [a, k],
        [e, k + 1],
        [d, k + 1],
      ] as const) {
        spots.push(...p);
        tints.push(color.r, color.g, color.b, alphas[i]);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 4));
  return geometry;
}

/** La cascade tombe de la lèvre (z = BALCONY) à la mer : où elle est à la part `t` */
export const fallAt = (t: number): readonly [y: number, z: number] => [
  BREACH.to + 1 + 19 * Math.sqrt(t),
  BALCONY + 0.4 - (BALCONY + 0.4) * t,
];

/** La cascade et son écume, le rayon du puits */
export function airModel(): BufferGeometry {
  const steps = [0, 0.06, 0.2, 0.45, 0.72, 1];
  const veil = (wide: number, out: number) =>
    steps.map((t): readonly [Vec, Vec] => {
      const [y, z] = fallAt(t);
      const half = wide * (1 + 0.18 * t);
      return [at(BREACH.x - half, y + out, z), at(BREACH.x + half, y + out, z)];
    });
  const beam = (n: number) => {
    const a = (n / 16) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [
      at(SHAFT.x + c * 38, SHAFT.y + s * 38, 196),
      at(SHAFT.x + 10 + c * 50, SHAFT.y + 14 + s * 46, 4),
    ] as const;
  };
  return sheet([
    {
      points: veil(13, 0),
      color: "#9fe6f4",
      alphas: [0.9, 0.85, 0.75, 0.68, 0.6, 0.5],
    },
    {
      points: veil(7, 1.6),
      color: "#ffffff",
      alphas: [0.2, 0.5, 0.6, 0.55, 0.6, 0.75],
    },
    ...Array.from({ length: 16 }, (_, n) => {
      const [[p, q], [r, s]] = [beam(n), beam(n + 1)];
      return {
        points: [
          [p, r],
          [q, s],
        ] as const,
        color: "#fff4cf",
        alphas: [0.2, 0.03],
      };
    }),
    // L'écume, à plat au pied de la cascade
    ...[9, 17, 26].map((r, k) => ({
      points: Array.from({ length: 15 }, (_, n): readonly [Vec, Vec] => {
        const a = (n / 14) * TAU;
        const [y] = fallAt(1);
        const ring = (more: number) =>
          at(
            BREACH.x + Math.cos(a) * (r + more) * 1.2,
            y + Math.sin(a) * (r + more) * 0.8,
            1.6
          );
        return [ring(0), ring(4)];
      }),
      color: "#ffffff",
      alphas: Array.from({ length: 15 }, () => 0.6 - k * 0.17),
    })),
  ]);
}
