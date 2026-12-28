import type { BufferGeometry, Material } from "three";
import { LowPolyBuilder, type Vec } from "../../world/lowpoly";
import {
  ISLE_KEEL,
  type SkyIsle,
  type SkyIsleId,
  STEP_RADIUS,
  facetCorner,
  isleFacets,
  isleRim,
  isleRise,
  isleShare,
  skyIsle,
} from "./sky-isles";
import { SKY_SOLIDS, type SkySolid } from "./sky-places";

/**
 * Les Jardins suspendus, modelés : l'herbe claire et le rocher de chaque île, puis ses
 * arbres, ses ruines de marbre blanc et or, son eau. Repère : le milieu de l'île, son
 * niveau à 0 ; x vers l'est, y vers le nord (les `v` de sky-isles.ts sont vers le sud).
 * `far` : le modèle de loin, la même silhouette sans ses détails. Tout ce qui arrête le
 * kart est dessiné à sa place de sky-places.ts ; le reste est plat, ou hors du chemin.
 */

const GRASS = ["#9fd068", "#a9d770", "#93c75e", "#b4de7c"];
const GRASS_LIP = ["#7fb54e", "#74a947"];
const ROCK = ["#cdb7a6", "#b99f92", "#a68b86", "#dcc9b4", "#937a7c"];
const MARBLE = ["#f6f1e6", "#ebe3d3", "#ded4c4"];
const GOLD = "#e9b949";
const GOLD_DARK = "#c4932f";
const WATER = "#63c9e6";
const WATER_PALE = "#a5e6f4";
const FOAM = "#eefbff";
const BARK = "#8a664d";
const BARK_DARK = "#6b4d3c";
const LINDEN = ["#5fae52", "#74bf5c", "#92d06c"];
const CYPRESS = ["#3f8a5b", "#4c9a66"];
const PEAR = ["#6cba56", "#86cb62"];
const WILLOW = ["#8cc46a", "#a4d37c"];
const CROWN = ["#e8a83a", "#f3c24f", "#ffdc7a"];
const PETALS = ["#ff9fc0", "#ffffff", "#ffd45e", "#c9a2f2", "#ff8f76"];
const VINE = ["#5a9d48", "#72b256"];
const WOOD = "#a87347";
const CURTAIN = ["#c8434a", "#a9333e"];
const CLOUD = ["#ffffff", "#f6f8ff"];

const TURN = Math.PI * 2;
const pick = (list: readonly string[], k: number) =>
  list[((Math.floor(k) % list.length) + list.length) % list.length];
/** Un tirage entre 0 et 1, toujours le même pour le même numéro */
const chance = (k: number) => {
  const v = Math.sin(k * 127.1 + 3.7) * 43_758.5453;
  return v - Math.floor(v);
};
/** Un point (u, v) à cette hauteur, dans le repère du modèle */
const p = (u: number, v: number, z: number): Vec => [u, -v, z];

/** Un maillage bâti d'un coup, à la lumière de l'île */
export function built(
  seed: number,
  build: (b: LowPolyBuilder) => void
): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  build(b);
  const mesh = b.mesh()!;
  (mesh.material as Material).dispose();
  return mesh.geometry;
}

const quad = (
  b: LowPolyBuilder,
  [a, c, d, e]: readonly [Vec, Vec, Vec, Vec],
  color: string
) => {
  b.tri(a, c, d, color, true);
  b.tri(a, d, e, color, true);
};

// ---- L'île elle-même ----

/** Les cônes de roche qui pendent sous une île : place, rayon, jusqu'où (part de `deep`) */
const FANGS: Readonly<
  Record<SkyIsleId, readonly (readonly [number, number, number, number])[]>
> = {
  seuil: [
    [38, 22, 26, 0.78],
    [-44, -16, 22, 0.62],
  ],
  jardins: [
    [150, 60, 78, 0.86],
    [-128, 92, 70, 0.98],
    [-70, -150, 62, 0.72],
    [120, -138, 54, 0.6],
    [-218, -40, 44, 0.56],
    [30, 190, 48, 0.62],
  ],
  verger: [[-36, 30, 28, 0.86]],
  source: [
    [44, -20, 30, 0.92],
    [-40, 38, 26, 0.66],
  ],
  theatre: [
    [-52, 10, 30, 0.8],
    [50, 34, 26, 0.6],
  ],
  belvedere: [[24, -18, 24, 0.74]],
  couronne: [
    [-48, 24, 30, 0.7],
    [40, 40, 26, 0.84],
    [20, -56, 24, 0.6],
  ],
};

/** Des teintes d'herbe par grandes taches douces, jamais en damier */
const meadow = (u: number, v: number, seed: number) =>
  pick(
    GRASS,
    2 +
      1.6 *
        (Math.sin(u / 47 + seed) + Math.sin(v / 39 - seed * 2 + u / 90)) *
        0.8
  );

/** Le dessus : les facettes mêmes que roule le kart (sky-isles.ts isleRise) */
function lawn(b: LowPolyBuilder, isle: SkyIsle, seed: number) {
  const { sides, shares } = isleFacets(isle);
  for (let side = 0; side < sides; side++) {
    for (let row = 0; row + 1 < shares.length; row++) {
      const [a, c, d, e] = [
        facetCorner(isle, side, shares[row]),
        facetCorner(isle, side, shares[row + 1]),
        facetCorner(isle, side + 1, shares[row + 1]),
        facetCorner(isle, side + 1, shares[row]),
      ];
      const color =
        row + 2 === shares.length
          ? GRASS[2]
          : meadow((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, seed);
      b.tri(p(...a), p(...c), p(...d), color);
      if (row > 0) {
        b.tri(p(...a), p(...d), p(...e), color);
      }
    }
  }
}

/** Le même, en gros, pour le lointain */
function farLawn(
  b: LowPolyBuilder,
  isle: SkyIsle,
  sides: number,
  rows: number
) {
  const corner = (side: number, row: number): Vec => {
    const a = (side / sides) * TURN;
    const r = (isleRim(isle, a) * row) / rows;
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
    return p(u, v, isleRise(isle, u * 0.999, v * 0.999));
  };
  for (let side = 0; side < sides; side++) {
    for (let row = 0; row < rows; row++) {
      const color = pick(GRASS, row + (side >> 2));
      const [a, c, d] = [
        corner(side, row),
        corner(side, row + 1),
        corner(side + 1, row + 1),
      ];
      b.tri(a, c, d, color);
      if (row > 0) {
        b.tri(a, d, corner(side + 1, row), color);
      }
    }
  }
}

/**
 * Le rocher : une lèvre d'herbe, des strates qui rentrent et ressortent, une pointe de
 * travers, et des cônes plus petits qui pendent autour
 */
function rock(b: LowPolyBuilder, isle: SkyIsle, seed: number, lips: number) {
  const { deep } = isle;
  const sides = lips > 40 ? lips / 2 : lips;
  const split = lips / sides;
  const rings = ISLE_KEEL.length - 1;
  const spot = (ring: number, side: number): Vec => {
    const a = ((side % sides) / sides) * TURN;
    const [share, down] = ISLE_KEEL[ring];
    const wave =
      ring === 0
        ? 0
        : 0.09 * Math.sin(a * 5 + ring * 2.1 + seed) +
          0.06 * Math.sin(a * 9 - ring * 1.3 + seed * 3);
    const r = isleRim(isle, a) * share * (1 + wave);
    // (la pointe penche un peu : aucune île n'est un cornet)
    const lean = down * down * isle.radius * 0.16;
    const drop =
      ring === 0 ? down : down * (1 + 0.12 * Math.sin(a * 4 + seed + ring));
    return p(
      Math.cos(a) * r + Math.cos(seed * 2) * lean,
      Math.sin(a) * r + Math.sin(seed * 2) * lean,
      -drop * deep
    );
  };
  const tip = p(
    Math.cos(seed * 2) * isle.radius * 0.16,
    Math.sin(seed * 2) * isle.radius * 0.16,
    -deep
  );
  // (la lèvre d'herbe : autant de côtés que le dessus, pas une fente entre les deux)
  const under = (lip: number): Vec => {
    const [near, far] = [
      spot(0, Math.floor(lip / split)),
      spot(0, Math.ceil(lip / split)),
    ];
    return near.map((v, n) => (v + far[n]) / 2) as Vec;
  };
  for (let lip = 0; lip < lips; lip++) {
    const a = (lip / lips) * TURN;
    const e = ((lip + 1) / lips) * TURN;
    const [ra, re] = [isleRim(isle, a), isleRim(isle, e)];
    const edge = (angle: number, r: number): Vec => {
      const [u, v] = [Math.cos(angle) * r, Math.sin(angle) * r];
      return p(u, v, isleRise(isle, u * 0.999, v * 0.999));
    };
    quad(
      b,
      [edge(a, ra), edge(e, re), under(lip + 1), under(lip)],
      pick(GRASS_LIP, lip)
    );
  }
  for (let side = 0; side < sides; side++) {
    const a = (side / sides) * TURN;
    for (let ring = 0; ring < rings - 1; ring++) {
      // (les strates : une teinte par couche, qui glisse d'un cran par endroits)
      const slip = Math.sin(a * 3 + seed + ring * 0.7) > 0.45 ? 1 : 0;
      quad(
        b,
        [
          spot(ring, side),
          spot(ring, side + 1),
          spot(ring + 1, side + 1),
          spot(ring + 1, side),
        ],
        pick(ROCK, ring + slip)
      );
    }
    b.tri(spot(rings - 1, side), spot(rings - 1, side + 1), tip, ROCK[4], true);
  }
  for (const [k, [u, v, r, share]] of FANGS[isle.id].entries()) {
    fang(
      b,
      isle,
      [u, v, r, share * deep],
      seed + k,
      lips < 28 ? 5 : lips > 40 ? 9 : 7
    );
  }
}

/** Un cône de roche, sa racine cachée dans l'île */
function fang(
  b: LowPolyBuilder,
  isle: SkyIsle,
  [u, v, r, down]: readonly [number, number, number, number],
  seed: number,
  sides: number
) {
  const from = -isle.deep * 0.16;
  const steps = [1, 0.86, 0.5, 0.16];
  const at = (ring: number, side: number): Vec => {
    const a = ((side % sides) / sides) * TURN + ring * 0.35;
    const w = 1 + 0.16 * Math.sin((side % sides) * 2.4 + ring + seed);
    const t = ring / (steps.length - 1);
    return p(
      u + Math.cos(a) * r * steps[ring] * w + t * t * r * 0.22,
      v + Math.sin(a) * r * steps[ring] * w,
      from + (-down - from) * t ** 0.8
    );
  };
  for (let side = 0; side < sides; side++) {
    for (let ring = 0; ring + 1 < steps.length; ring++) {
      quad(
        b,
        [
          at(ring, side),
          at(ring, side + 1),
          at(ring + 1, side + 1),
          at(ring + 1, side),
        ],
        pick(ROCK, ring + 1 + (Math.sin(side + seed) > 0.6 ? 1 : 0))
      );
    }
    const last = steps.length - 1;
    b.tri(
      at(last, side),
      at(last, side + 1),
      p(u + r * 0.24, v, -down * 1.08),
      ROCK[4],
      true
    );
  }
}

/** Des lianes en fleurs qui débordent dans le vide */
function vines(b: LowPolyBuilder, isle: SkyIsle, count: number, seed: number) {
  for (let k = 0; k < count; k++) {
    const a = ((k + chance(k + seed) * 0.7) / count) * TURN;
    const r = isleRim(isle, a) * 1.004;
    const long = isle.deep * (0.18 + 0.3 * chance(k * 3 + seed));
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
    const wide = 1.8 + 1.6 * chance(k * 5 + seed);
    const [du, dv] = [-Math.sin(a) * wide, Math.cos(a) * wide];
    const color = pick(VINE, k);
    const sway = Math.sin(k * 2.3) * 3;
    const low = p(u + du * sway * 0.4, v + dv * sway * 0.4, -long);
    const mid = (s: number) =>
      p(u * 1.012 + du * s, v * 1.012 + dv * s, -long * 0.45);
    quad(
      b,
      [p(u - du, v - dv, 0.6), p(u + du, v + dv, 0.6), mid(0.9), mid(-0.9)],
      color
    );
    b.tri(mid(-0.9), mid(0.9), low, pick(VINE, k + 1), true);
    if (k % 2 === 0) {
      for (const t of [0.3, 0.7]) {
        b.blob(
          p(u * 1.014, v * 1.014, -long * t),
          1.9 - t * 0.6,
          1.7 - t * 0.5,
          pick(PETALS, k / 2),
          0.15
        );
      }
    }
  }
}

/** De petits rochers qui dérivent autour de l'île, un peu d'herbe dessus */
function drifters(
  b: LowPolyBuilder,
  isle: SkyIsle,
  count: number,
  seed: number
) {
  for (let k = 0; k < count; k++) {
    const a = seed * 1.9 + k * 2.4;
    const r = isleRim(isle, a) * (1.1 + 0.14 * chance(k + seed));
    const size = 5 + 7 * chance(k * 7 + seed);
    const z = -isle.deep * (0.28 + 0.34 * chance(k * 11 + seed));
    const c = p(Math.cos(a) * r, Math.sin(a) * r, z);
    b.prism(
      c,
      [c[0] + 1, c[1], z - size * 1.7],
      size,
      size * 0.12,
      6,
      ROCK[k % 3]
    );
    b.prism(
      c,
      [c[0], c[1], z + size * 0.28],
      size * 1.05,
      size * 0.8,
      6,
      GRASS_LIP[0],
      GRASS[k % 3]
    );
  }
}

// ---- Les allées ----

/** Un chemin de dalles posé sur l'herbe, sans épaisseur : on roule dessus */
function paving(
  b: LowPolyBuilder,
  isle: SkyIsle,
  points: readonly (readonly [number, number])[],
  half: number,
  colors: readonly string[] = MARBLE,
  gap = 0.16,
  slab = 7
) {
  // (les dalles, au soleil toute la journée : leur teinte, sans plus)
  const { gain } = b;
  b.gain = 1;
  const lift = (u: number, v: number) =>
    p(u, v, isleRise(isle, u * 0.999, v * 0.999) + 0.45);
  let k = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [[u0, v0], [u1, v1]] = [points[i], points[i + 1]];
    const long = Math.hypot(u1 - u0, v1 - v0);
    const parts = Math.max(1, Math.round(long / slab));
    const [du, dv] = [(u1 - u0) / long, (v1 - v0) / long];
    for (let n = 0; n < parts; n++) {
      const [s, e] = [(n + gap / 2) / parts, (n + 1 - gap / 2) / parts].map(
        (t) => t * long
      );
      // (des bords un peu inégaux : une allée ancienne)
      const w0 = half * (0.86 + 0.2 * chance(k * 3 + half));
      const w1 = half * (0.86 + 0.2 * chance(k * 5 + half));
      const corner = (along: number, side: number) =>
        lift(u0 + du * along - dv * side, v0 + dv * along + du * side);
      quad(
        b,
        [corner(s, -w0), corner(e, -w0), corner(e, w1), corner(s, w1)],
        pick(colors, chance(k) * 3)
      );
      k++;
    }
  }
  b.gain = gain;
}

const arc = (
  radius: number,
  from: number,
  to: number,
  parts: number,
  [u, v]: readonly [number, number] = [0, 0]
): [number, number][] =>
  Array.from({ length: parts + 1 }, (_, k) => {
    const a = from + ((to - from) * k) / parts;
    return [u + Math.cos(a) * radius, v + Math.sin(a) * radius];
  });

/** Un disque plat sur l'herbe (une place, une mare) */
function patch(
  b: LowPolyBuilder,
  isle: SkyIsle,
  [u, v, r]: readonly [number, number, number],
  colors: readonly string[],
  lift: number,
  sides = 20,
  uneven = 0
) {
  const at = (side: number, share: number): Vec => {
    const a = ((side % sides) / sides) * TURN;
    const w = r * share * (1 + uneven * Math.sin((side % sides) * 2.3 + r));
    const [x, y] = [u + Math.cos(a) * w, v + Math.sin(a) * w];
    return p(x, y, isleRise(isle, x, y) + lift);
  };
  const rows = colors.length;
  const { gain } = b;
  b.gain = 1;
  for (let side = 0; side < sides; side++) {
    for (let row = 0; row < rows; row++) {
      const [near, far] = [row / rows, (row + 1) / rows];
      quad(
        b,
        [at(side, near), at(side, far), at(side + 1, far), at(side + 1, near)],
        colors[row]
      );
    }
  }
  b.gain = gain;
}

/** Des fleurs semées en rond, hors des allées */
function flowers(
  b: LowPolyBuilder,
  isle: SkyIsle,
  [u, v, span]: readonly [number, number, number],
  count: number,
  tints: readonly string[]
) {
  for (let k = 0; k < count; k++) {
    const a = k * 2.399;
    const r = span * Math.sqrt((k + 0.5) / count);
    const [x, y] = [u + Math.cos(a) * r, v + Math.sin(a) * r];
    if (isleShare(isle, x, y) > 0.96) {
      continue;
    }
    const z = isleRise(isle, x, y);
    const size = 1.5 + chance(k + u) * 0.9;
    b.pyramid(p(x, y, z + 2.5), size, -1.5, k, pick(tints, k));
    b.tri(
      p(x - 0.5, y, z),
      p(x + 0.5, y, z),
      p(x, y, z + 1.6),
      VINE[k % 2],
      true
    );
  }
}

/** Une lampe sur son pied, dans l'herbe */
function lamp(b: LowPolyBuilder, isle: SkyIsle, u: number, v: number) {
  const z = isleRise(isle, u, v);
  b.prism(p(u, v, z - 0.5), p(u, v, z + 0.8), 1.1, 0.7, 6, MARBLE[1]);
  b.prism(p(u, v, z + 0.6), p(u, v, z + 6.2), 0.36, 0.28, 5, GOLD_DARK);
  lantern(b, p(u, v, z + 6), 0.9);
}

/** Une lampe d'or à facettes, allumée : elle flotte à cette hauteur */
function lantern(b: LowPolyBuilder, [x, y, z]: Vec, size = 1) {
  b.pyramid([x, y, z + 2.2 * size], 3 * size, 1.8 * size, 0.6, GOLD_DARK);
  b.prism(
    [x, y, z],
    [x, y, z + 2.2 * size],
    0.7 * size,
    1.1 * size,
    5,
    "#ffe39a"
  );
  b.blob([x, y, z + 1.2 * size], 1.15 * size, 1.2 * size, "#ffd873", 0, true);
}

// ---- Ce qui se dresse ----

type Raise = (
  b: LowPolyBuilder,
  at: Vec,
  one: SkySolid,
  far: boolean,
  seed: number
) => void;

const linden: Raise = (b, [x, y, z], { tall, r }, far, seed) => {
  const s = tall / 46;
  const top = z + tall * 0.42;
  const lean = Math.sin(seed) * 3 * s;
  b.prism([x, y, z - 1], [x, y, z + 5 * s], r * 1.25, r * 0.8, 7, BARK_DARK);
  b.prism(
    [x, y, z + 4 * s],
    [x + lean, y, top],
    r * 0.82,
    r * 0.55,
    far ? 5 : 7,
    BARK
  );
  const puffs: [number, number, number, number, number][] = [
    // (de côté, au nord, en hauteur, rayon, teinte)
    [0, 0, 0.62, 15, 0],
    [11, 3, 0.58, 10.5, 0],
    [-10, 6, 0.62, 10.5, 1],
    [-3, -11, 0.58, 10, 1],
    [4, 9, 0.68, 9.5, 1],
    [1, -1, 0.84, 10.5, 2],
    [-7, -3, 0.76, 8, 2],
  ];
  for (const [k, [du, dv, up, size, tint]] of puffs.entries()) {
    if (far && k !== 0 && k !== 5) {
      continue;
    }
    b.blob(
      [x + lean + du * s, y + dv * s, z + tall * up],
      size * s * (far ? 1.3 : 1),
      size * s * 0.82,
      LINDEN[tint],
      0.16
    );
  }
  if (far) {
    return;
  }
  for (const a of [0.6, 2.7, 4.6]) {
    b.prism(
      [x + lean * 0.8, y, top - 5 * s],
      [x + lean + Math.cos(a) * 10 * s, y + Math.sin(a) * 9 * s, top + 6 * s],
      r * 0.4,
      r * 0.2,
      4,
      BARK
    );
  }
};

const pear: Raise = (b, at, one, far, seed) => {
  const [x, y, z] = at;
  const s = one.tall / 28;
  b.prism(
    [x, y, z - 1],
    [x + s, y, z + 12 * s],
    one.r,
    one.r * 0.6,
    6,
    BARK_DARK
  );
  const puffs: [number, number, number, number][] = [
    [0, 0, 17, 9.5],
    [6, 2, 15.5, 6.5],
    [-5.5, 3.5, 16.5, 6.5],
    [0.5, -5.5, 15.5, 6.5],
    [0.5, 0.5, 22.5, 6.5],
  ];
  for (const [k, [du, dv, up, size]] of puffs.entries()) {
    if (!far || k === 0 || k === 4) {
      b.blob(
        [x + du * s, y + dv * s, z + up * s],
        size * s * (far ? 1.2 : 1),
        size * s * 0.8,
        PEAR[k % 2],
        0.16
      );
    }
  }
  // (les poires d'or, pendues sous le feuillage)
  for (let k = 0; k < (far ? 0 : 8); k++) {
    const a = k * 2.4 + seed;
    const r = (6.5 + (k % 3) * 1.6) * s;
    const c: Vec = [
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      z + (12.6 + (k % 2) * 1.6) * s,
    ];
    b.blob(c, 1.35 * s, 1.6 * s, GOLD, 0.05);
    b.prism(c, [c[0], c[1], c[2] + 2.6 * s], 0.8 * s, 0.25 * s, 4, "#f4d26e");
  }
};

const cypress: Raise = (b, [x, y, z], { tall, r }, far, seed) => {
  b.prism(
    [x, y, z - 1],
    [x, y, z + tall * 0.12],
    r * 0.7,
    r * 0.6,
    5,
    BARK_DARK
  );
  const wide = tall * 0.125;
  const steps: [number, number][] = [
    [0.08, 0.55],
    [0.24, 1],
    [0.5, 0.86],
    [0.78, 0.46],
    [1, 0.04],
  ];
  const sides = far ? 4 : 8;
  for (let k = 0; k + 1 < steps.length; k++) {
    const [[h0, w0], [h1, w1]] = [steps[k], steps[k + 1]];
    b.prism(
      [x + Math.sin(seed + k) * 0.5, y, z + tall * h0],
      [x + Math.sin(seed + k + 1) * 0.5, y, z + tall * h1],
      wide * w0,
      wide * w1,
      sides,
      CYPRESS[k % 2],
      undefined,
      k === 0
    );
  }
};

const willow: Raise = (b, [x, y, z], { tall, r }, far) => {
  const top = z + tall * 0.62;
  b.prism([x, y, z - 1], [x + 4, y + 1, top], r, r * 0.6, 7, BARK);
  b.blob([x + 4, y + 1, top + 5], 14, 7.5, WILLOW[0], 0.14);
  b.blob([x + 2, y + 4, top + 9], 9, 5, WILLOW[1], 0.14);
  const strands = far ? 7 : 26;
  for (let k = 0; k < strands; k++) {
    const a = (k / strands) * TURN;
    const out = 12 + (k % 3) * 1.8;
    const w = far ? 3.4 : 1.5;
    const [cx, cy] = [x + 4 + Math.cos(a) * out, y + 1 + Math.sin(a) * out];
    const [dx, dy] = [-Math.sin(a) * w, Math.cos(a) * w];
    const low = z + 5 + (k % 4) * 1.8;
    const knee = top - 3;
    const bulge = 1.12;
    const mid = (s: number): Vec => [
      x + 4 + (cx - x - 4) * bulge + dx * s,
      y + 1 + (cy - y - 1) * bulge + dy * s,
      knee - 3,
    ];
    quad(
      b,
      [
        [cx - dx, cy - dy, top + 4],
        [cx + dx, cy + dy, top + 4],
        mid(1),
        mid(-1),
      ],
      WILLOW[k % 2]
    );
    const tip: Vec = [mid(0)[0], mid(0)[1], low];
    b.tri(mid(-1), mid(1), tip, WILLOW[(k + 1) % 2], true);
  }
};

/** Une colonne : entière, son chapiteau d'or ; brisée, son fût en biais, un tambour tombé */
function column(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  one: SkySolid,
  far: boolean,
  whole: boolean,
  seed: number
) {
  if (far && !whole) {
    return;
  }
  const { r, tall } = one;
  const sides = far ? 5 : 9;
  if (!far) {
    b.box([x, y, z - 1], r * 2.2, r * 2.2, 2.4, 0, MARBLE[2]);
  }
  const top = z + tall - (whole ? 3.2 : 0);
  b.prism(
    [x, y, z + 1.2],
    [x, y, top],
    r * 0.82,
    r * 0.7,
    sides,
    MARBLE[0],
    MARBLE[2]
  );
  if (whole) {
    b.prism(
      [x, y, top - 0.3],
      [x, y, top + 1.6],
      r * 0.72,
      r * 1.12,
      sides,
      GOLD,
      GOLD,
      !far
    );
    if (!far) {
      b.box([x, y, top + 1.6], r * 2.5, r * 2.5, 1.6, 0, MARBLE[1], true);
    }
    return;
  }
  if (far) {
    return;
  }
  // (l'éclat du haut, et un bout de fût couché dans l'herbe tout contre)
  b.tri(
    [x - r * 0.7, y, top],
    [x + r * 0.5, y - r * 0.4, top],
    [x - r * 0.3, y + r * 0.2, top + 2.4],
    MARBLE[1],
    true
  );
  const a = seed * 2.1;
  const [cx, cy] = [x + Math.cos(a) * (r + 1.4), y + Math.sin(a) * (r + 1.4)];
  b.prism(
    [cx - Math.sin(a) * 2, cy + Math.cos(a) * 2, z + 1.1],
    [cx + Math.sin(a) * 2, cy - Math.cos(a) * 2, z + 1.1],
    1.3,
    1.3,
    7,
    MARBLE[1],
    MARBLE[2],
    true
  );
}

const WHOLE = 20;

/** La grande vasque : trois coupes, une poire d'or tout en haut */
const basin: Raise = (b, [x, y, z], { r }, far) => {
  const sides = far ? 7 : 18;
  b.prism([x, y, z - 2], [x, y, z + 4.4], r, r, sides, MARBLE[1], WATER);
  if (!far) {
    // (la margelle, en anneau au-dessus de l'eau)
    for (let k = 0; k < sides; k++) {
      const [a, e] = [(k / sides) * TURN, ((k + 1) / sides) * TURN];
      const at = (angle: number, rad: number, up: number): Vec => [
        x + Math.cos(angle) * rad,
        y + Math.sin(angle) * rad,
        z + up,
      ];
      quad(
        b,
        [
          at(a, r + 0.8, 5.4),
          at(e, r + 0.8, 5.4),
          at(e, r - 2, 5.4),
          at(a, r - 2, 5.4),
        ],
        MARBLE[0]
      );
      quad(
        b,
        [
          at(a, r - 2, 5.4),
          at(e, r - 2, 5.4),
          at(e, r - 2, 4.2),
          at(a, r - 2, 4.2),
        ],
        MARBLE[2]
      );
      quad(
        b,
        [
          at(a, r + 0.8, 5.4),
          at(e, r + 0.8, 5.4),
          at(e, r + 0.8, 3.6),
          at(a, r + 0.8, 3.6),
        ],
        k % 3 ? MARBLE[0] : GOLD
      );
      quad(
        b,
        [
          at(a, r + 0.8, 3.6),
          at(e, r + 0.8, 3.6),
          at(e, r - 0.1, 3.4),
          at(a, r - 0.1, 3.4),
        ],
        MARBLE[2]
      );
    }
  }
  b.prism([x, y, z + 4], [x, y, z + 10], 2.6, 1.8, 8, MARBLE[1]);
  b.prism(
    [x, y, z + 9.4],
    [x, y, z + 12.4],
    2,
    8.6,
    far ? 6 : 14,
    MARBLE[0],
    WATER_PALE
  );
  b.prism([x, y, z + 12], [x, y, z + 16], 1.7, 1.2, 7, MARBLE[1]);
  b.prism(
    [x, y, z + 15.6],
    [x, y, z + 17.6],
    1.3,
    4.4,
    far ? 5 : 11,
    MARBLE[0],
    WATER_PALE
  );
  b.blob([x, y, z + 19.6], 2.1, 2.2, GOLD, 0);
  b.prism([x, y, z + 20.6], [x, y, z + 24], 1.5, 0.3, 6, GOLD);
};

/** La jarre géante, couchée : son ventre, son col d'or, l'eau qui en sort vers le sud */
const jar: Raise = (b, [x, y, z], { r }, far) => {
  const sides = far ? 6 : 14;
  const body: [number, number, number][] = [
    // (le long de l'axe nord-sud, rayon, hauteur de l'axe)
    [22, 4, 15],
    [18, 11, 15],
    [8, 16.4, 16],
    [-6, 14.6, 14.4],
    [-15, 8.4, 10],
    [-19, 6.6, 8],
  ];
  for (let k = 0; k + 1 < body.length; k++) {
    const [[a, ra, za], [e, re, ze]] = [body[k], body[k + 1]];
    b.prism(
      [x, y + a, z + za],
      [x, y + e, z + ze],
      ra,
      re,
      sides,
      pick(MARBLE, k),
      undefined,
      k === 0
    );
  }
  b.prism(
    [x, y - 18.4, z + 8.2],
    [x, y - 21.6, z + 7.2],
    7,
    9.4,
    sides,
    GOLD,
    WATER_PALE
  );
  if (far) {
    return;
  }
  // (une frise d'or autour du ventre, deux anses dont une cassée, des lierres)
  b.prism(
    [x, y + 5.6, z + 15.9],
    [x, y + 3, z + 15.6],
    r * 0.985,
    r * 0.98,
    sides,
    GOLD
  );
  const handle: Vec[] = [
    [x, y - 14, z + 18],
    [x, y - 18, z + 25],
    [x, y - 9, z + 31],
    [x, y - 1, z + 29],
  ];
  for (let k = 0; k + 1 < handle.length; k++) {
    b.prism(handle[k], handle[k + 1], 1.7, 1.7, 5, MARBLE[1]);
  }
  for (const [k, side] of [1, -1, 1, -1].entries()) {
    b.blob(
      [x + side * (r - 3 + (k % 2)), y + 12 - k * 7, z + 4 + k],
      5 - k * 0.5,
      3.6,
      VINE[k % 2],
      0.25
    );
  }
};

/** L'étal du marchand : un auvent rayé, une balance, des pots de peinture */
const stall: Raise = (b, [x, y, z], { r }, far) => {
  b.box([x, y, z - 0.6], r * 1.7, r * 1.15, 5, 0.3, WOOD);
  b.box([x, y, z + 4.4], r * 1.9, r * 1.35, 0.7, 0.3, MARBLE[0], true);
  const c = Math.cos(0.3);
  const s = Math.sin(0.3);
  const at = (du: number, dv: number, up: number): Vec => [
    x + du * c - dv * s,
    y + du * s + dv * c,
    z + up,
  ];
  for (const [du, dv] of [
    [-6, -4],
    [6, -4],
    [6, 4],
    [-6, 4],
  ]) {
    b.prism(at(du, dv, 0), at(du, dv, 12.6), 0.5, 0.45, 5, GOLD_DARK);
  }
  if (far) {
    return;
  }
  const stripes = 7;
  for (let k = 0; k < stripes; k++) {
    const [u0, u1] = [
      -7.4 + (k * 14.8) / stripes,
      -7.4 + ((k + 1) * 14.8) / stripes,
    ];
    const color = k % 2 ? MARBLE[0] : "#7cc7e8";
    for (const side of [-1, 1]) {
      quad(
        b,
        [
          at(u0, 0, 15),
          at(u1, 0, 15),
          at(u1, side * 5.6, 12.2),
          at(u0, side * 5.6, 12.2),
        ],
        color
      );
      b.tri(
        at(u0, side * 5.6, 12.2),
        at(u1, side * 5.6, 12.2),
        at((u0 + u1) / 2, side * 5.6, 10.6),
        color,
        true
      );
    }
  }
  if (far) {
    return;
  }
  for (const [k, tint] of [
    "#ff9fc0",
    "#ffd45e",
    "#8fd3f0",
    "#c9a2f2",
  ].entries()) {
    const o = at(-4.6 + k * 2.2, -1.6, 5.1);
    b.prism(o, [o[0], o[1], o[2] + 1.7], 0.8, 0.85, 7, "#d6d9dc", tint);
  }
  const o = at(4.4, 0.4, 5.1);
  b.prism(o, [o[0], o[1], o[2] + 3.2], 0.5, 0.25, 5, GOLD);
  b.box([o[0], o[1], o[2] + 3], 4.4, 0.3, 0.3, 0.3, GOLD, true);
};

/** L'escargot de marbre, sa couronne de laurier : le grand champion de jadis */
const snail: Raise = (b, [x, y, z], { r }, far) => {
  if (far) {
    return;
  }
  b.prism([x, y, z - 2], [x, y, z + 4], r, r * 0.92, 12, MARBLE[2], MARBLE[1]);
  const o = z + 4;
  // (le corps, la tête levée vers le sud, la coquille en spirale)
  b.prism(
    [x, y + 7.4, o + 0.8],
    [x, y - 5, o + 1.5],
    0.4,
    2,
    7,
    MARBLE[0],
    undefined,
    true
  );
  b.prism(
    [x, y - 4.6, o + 1.4],
    [x, y - 7, o + 7.4],
    1.9,
    1.4,
    7,
    MARBLE[0],
    undefined,
    true
  );
  b.blob([x, y - 7.2, o + 8], 1.8, 1.7, MARBLE[0], 0.03);
  for (const side of [-1, 1]) {
    b.prism(
      [x + side * 0.7, y - 7.4, o + 9],
      [x + side * 1.6, y - 8.2, o + 12],
      0.3,
      0.2,
      4,
      MARBLE[1]
    );
    b.blob([x + side * 1.6, y - 8.2, o + 12.2], 0.5, 0.5, GOLD, 0);
  }
  // (la coquille : un disque bombé, sa spirale d'or de chaque côté)
  const c: Vec = [x, y + 1.6, o + 7.2];
  const sides = 14;
  b.prism([x, c[1], c[2]], [x + 3.4, c[1], c[2]], 6.2, 3.6, sides, MARBLE[1]);
  b.prism([x, c[1], c[2]], [x - 3.4, c[1], c[2]], 6.2, 3.6, sides, MARBLE[1]);
  for (const side of [-1, 1]) {
    const at = (k: number): Vec => {
      const t = k / 16;
      const a = 4.2 + t * 11;
      const rad = 5.7 * (1 - t);
      const out = rad > 3.6 ? 3.4 * (1 - (rad - 3.6) / 2.6) : 3.4;
      return [
        x + side * (out + 0.25),
        c[1] + Math.cos(a) * rad,
        c[2] + Math.sin(a) * rad,
      ];
    };
    for (let k = 0; k < 16; k++) {
      b.prism(at(k), at(k + 1), 0.62 - k * 0.02, 0.6 - k * 0.02, 4, GOLD);
    }
  }
};

/** L'Arbre-Couronne : un tronc noueux, des branches en couronne, un feuillage d'or */
const crown: Raise = (b, [x, y, z], { r, tall }, far, seed) => {
  const sides = far ? 6 : 9;
  const mid: Vec = [x + 3, y + 1, z + tall * 0.34];
  b.prism(
    [x, y, z - 2],
    [x + 1, y, z + 7],
    r * 1.35,
    r * 0.78,
    sides,
    BARK_DARK
  );
  b.prism([x + 1, y, z + 6], mid, r * 0.8, r * 0.62, sides, BARK);
  for (let k = 0; k < (far ? 0 : 7); k++) {
    const a = k * 0.9 + 0.3;
    b.prism(
      [x + Math.cos(a) * 5, y + Math.sin(a) * 5, z + 5],
      [x + Math.cos(a) * 16, y + Math.sin(a) * 16, z - 1.6],
      2.4,
      0.7,
      5,
      k % 2 ? BARK : BARK_DARK
    );
  }
  // (huit branches qui montent en couronne, chacune son nuage de feuilles)
  const arms = far ? 5 : 8;
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * TURN + seed;
    const out = 25 + 7 * chance(k + 2);
    const up = tall * (0.52 + 0.12 * chance(k + 9));
    const end: Vec = [
      mid[0] + Math.cos(a) * out,
      mid[1] + Math.sin(a) * out,
      z + up,
    ];
    b.prism(mid, end, r * 0.4, r * 0.16, far ? 4 : 6, BARK);
    const size = 15 + 4 * chance(k + 5);
    b.blob(
      [end[0], end[1], end[2] + 5],
      size * (far ? 1.15 : 1),
      size * 0.62,
      CROWN[k % 2],
      0.16
    );
    if (!far) {
      b.blob(
        [
          end[0] * 0.9 + mid[0] * 0.1 - 4,
          end[1] * 0.9 + mid[1] * 0.1 + 5,
          end[2] + 12,
        ],
        size * 0.66,
        size * 0.46,
        CROWN[1 + (k % 2)],
        0.16
      );
    }
  }
  b.blob([mid[0], mid[1], z + tall * 0.76], 25, 13, CROWN[1], 0.14);
  b.blob([mid[0] + 2, mid[1] + 2, z + tall * 0.92], 14, 8, CROWN[2], 0.14);
  if (!far) {
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4;
      const out = 14 + (k % 4) * 6;
      const from: Vec = [
        mid[0] + Math.cos(a) * out,
        mid[1] + Math.sin(a) * out,
        z + tall * 0.55,
      ];
      const low = tall * (0.3 + 0.03 * (k % 3));
      b.prism([from[0], from[1], z + low + 3], from, 0.12, 0.12, 3, GOLD_DARK);
      lantern(b, [from[0], from[1], z + low], 1.2);
    }
  }
};

const boulder: Raise = (b, [x, y, z], { r, tall }, far, seed) => {
  const steps: [number, number][] = [
    [-0.06, 1.06],
    [0.36, 0.98],
    [0.7, 0.74],
    [1, 0.36],
  ];
  const sides = far ? 6 : 8;
  for (let k = 0; k + 1 < steps.length; k++) {
    const [[h0, w0], [h1, w1]] = [steps[k], steps[k + 1]];
    const off = (n: number) => Math.sin(seed * 3 + n * 2) * r * 0.1;
    b.prism(
      [x + off(k), y, z + tall * h0],
      [x + off(k + 1), y + off(k), z + tall * h1],
      r * w0,
      r * w1,
      sides,
      ROCK[(k + 3) % 4],
      k + 2 === steps.length ? GRASS[1] : ROCK[3]
    );
  }
};

/** La grande porte : ses deux piles (un arc les relie, dessiné avec l'île) */
const gate: Raise = (b, [x, y, z], { r, tall }, far) => {
  const wide = r * 1.75;
  b.box([x, y, z - 1], wide * 1.22, wide * 1.22, 4, 0, MARBLE[2]);
  b.box([x, y, z + 3], wide, wide, tall - 21, 0, MARBLE[0]);
  b.box([x, y, z + tall - 18], wide * 1.28, wide * 1.28, 2.4, 0, GOLD, true);
  if (!far) {
    for (const up of [9, 15]) {
      b.box([x, y, z + up], wide * 1.04, wide * 1.04, 0.8, 0, MARBLE[2], true);
    }
  }
};

const RAISE: Readonly<Partial<Record<SkySolid["kind"], Raise>>> = {
  linden,
  pear,
  cypress,
  willow,
  basin,
  jar,
  stall,
  snail,
  crown,
  gate,
  rock: boulder,
};

/** Un arc de pierres d'une pile à l'autre, sa clef d'or */
function archway(b: LowPolyBuilder, isle: SkyIsle, far: boolean) {
  const [left, right] = SKY_SOLIDS[isle.id].filter(
    (one) => one.kind === "gate"
  );
  const [c, half] = [(left.u + right.u) / 2, (right.u - left.u) / 2];
  const base = left.tall - 15.6;
  const stones = far ? 3 : 11;
  const at = (k: number, r: number): [number, number] => {
    const a = Math.PI - (k / stones) * Math.PI;
    return [c + Math.cos(a) * r, base + Math.sin(a) * r * 0.86];
  };
  const y = -left.v;
  for (let k = 0; k < stones; k++) {
    const key = k === (stones - 1) / 2;
    const [wide, low, high] = key
      ? [4.6, half - 5, half + 6]
      : [3.4, half - 3.4, half + 3.6];
    const [a, e, f, g] = [
      at(k, low),
      at(k + 1, low),
      at(k + 1, high),
      at(k, high),
    ];
    const color = key ? GOLD : pick(MARBLE, k);
    const v = ([x, z]: [number, number], side: number): Vec => [
      x,
      y + side * wide,
      z,
    ];
    for (const side of [-1, 1]) {
      quad(b, [v(a, side), v(e, side), v(f, side), v(g, side)], color);
    }
    quad(b, [v(a, -1), v(e, -1), v(e, 1), v(a, 1)], MARBLE[2]);
    quad(b, [v(g, -1), v(f, -1), v(f, 1), v(g, 1)], color);
    quad(b, [v(a, -1), v(g, -1), v(g, 1), v(a, 1)], color);
    quad(b, [v(e, -1), v(f, -1), v(f, 1), v(e, 1)], color);
  }
  // (un oiseau de marbre ? non : une girouette d'or en forme d'arrosoir)
  const top = base + (half + 6) * 0.86;
  b.prism([c, y, top - 1], [c, y, top + 5], 0.5, 0.4, 5, GOLD_DARK);
  b.prism(
    [c - 2, y, top + 5],
    [c - 2, y, top + 9],
    2.4,
    2,
    7,
    GOLD,
    GOLD_DARK,
    true
  );
  b.prism([c, y, top + 6], [c + 5.4, y, top + 9.4], 0.5, 0.35, 4, GOLD);
  b.prism(
    [c + 5, y, top + 9.1],
    [c + 6.6, y, top + 10.2],
    0.4,
    1.3,
    6,
    GOLD,
    undefined,
    true
  );
}

// ---- Le caractère de chaque île ----

/** Un linteau entre deux colonnes entières voisines */
function lintels(
  b: LowPolyBuilder,
  isle: SkyIsle,
  columns: readonly SkySolid[],
  closed: boolean
) {
  for (const [k, one] of columns.entries()) {
    const next = columns[(k + 1) % columns.length];
    if (
      (!closed && k + 1 === columns.length) ||
      one.tall < WHOLE ||
      next.tall !== one.tall ||
      Math.hypot(next.u - one.u, next.v - one.v) > 42
    ) {
      continue;
    }
    const z = isleRise(isle, one.u, one.v) + one.tall;
    const long = Math.hypot(next.u - one.u, next.v - one.v) + 3;
    const a = Math.atan2(-(next.v - one.v), next.u - one.u);
    const c = p((one.u + next.u) / 2, (one.v + next.v) / 2, z);
    b.box(c, long, 4.2, 2.6, a, MARBLE[0], true);
    b.box([c[0], c[1], z + 2.6], long, 5.2, 1, a, GOLD, true);
  }
}

/** Un ruisseau à fleur d'herbe, puis son écume au bord */
function stream(
  b: LowPolyBuilder,
  isle: SkyIsle,
  points: readonly (readonly [number, number])[],
  half: number,
  slab = 7
) {
  const start = b.vertexCount;
  paving(b, isle, points, half + 1.6, [FOAM, "#d8f3f8", FOAM], 0, slab);
  b.lift(start, 0.2);
  const lift = b.vertexCount;
  paving(b, isle, points, half, [WATER, WATER_PALE, WATER], 0, slab);
  b.lift(lift, 0.4);
}

type Garden = (b: LowPolyBuilder, isle: SkyIsle, far: boolean) => void;

const seuil: Garden = (b, isle, far) => {
  archway(b, isle, far);
  if (far) {
    return;
  }
  patch(b, isle, [0, -34, 26], [GOLD, MARBLE[0], MARBLE[1]], 0.45);
  paving(
    b,
    isle,
    [
      [0, -8],
      [0, 92],
    ],
    7
  );
  flowers(b, isle, [44, 28, 22], 60, PETALS);
  flowers(b, isle, [-31, 8, 13], 28, ["#ffffff", "#ffd45e"]);
  flowers(b, isle, [-62, -34, 22], 34, ["#c9a2f2", "#ffffff"]);
  // (deux bancs, hors du passage, et la valise de quelqu'un)
  for (const [u, v, a] of [
    [-36, -60, 0.5],
    [38, -58, -0.5],
  ]) {
    b.box(p(u, v, 2.2), 11, 3.4, 0.9, a, MARBLE[0], true);
    for (const s of [-4, 4]) {
      b.box(
        p(u + Math.cos(a) * s, v - Math.sin(a) * s, -0.5),
        1.4,
        2.8,
        2.8,
        a,
        MARBLE[2]
      );
    }
  }
  for (const [u, v] of [
    [-12, 64],
    [12, 64],
    [-12, 28],
    [12, 28],
  ]) {
    lamp(b, isle, u, v);
  }
};

/** Où l'eau de la jarre quitte l'île */
export const JAR_FALL = (() => {
  const isle = skyIsle("jardins");
  const a = Math.atan2(1, 0.08);
  const r = isleRim(isle, a);
  return { u: Math.cos(a) * r, v: Math.sin(a) * r, wide: 9 };
})();
/** …le canal de la fontaine, à l'est, le ruisseau de la Source */
export const CANAL_FALL = (() => {
  const isle = skyIsle("jardins");
  const a = -0.3;
  const r = isleRim(isle, a);
  return { u: Math.cos(a) * r, v: Math.sin(a) * r, wide: 5 };
})();
export const SPRING_FALL = (() => {
  const isle = skyIsle("source");
  const a = 1.25;
  const r = isleRim(isle, a);
  return { u: Math.cos(a) * r, v: Math.sin(a) * r, wide: 6.5 };
})();

const jardins: Garden = (b, isle, far) => {
  const columns = SKY_SOLIDS.jardins.filter((one) => one.kind === "column");
  lintels(b, isle, columns, true);
  const south = [JAR_FALL.u, JAR_FALL.v] as const;
  const east = [CANAL_FALL.u, CANAL_FALL.v] as const;
  stream(
    b,
    isle,
    [[22, 282], [(22 + south[0]) / 2, 292], south],
    7,
    far ? 60 : 7
  );
  stream(
    b,
    isle,
    [[15, -1], [72, -8], [130, -34], [200, -58], [262, -76], east],
    far ? 5 : 3.6,
    far ? 60 : 7
  );
  if (far) {
    patch(b, isle, [0, 0, 70], [MARBLE[0]], 0.6, 12);
    return;
  }
  // (la place de la fontaine, les allées en étoile, la promenade qui fait le tour)
  patch(
    b,
    isle,
    [0, 0, 44],
    [MARBLE[2], MARBLE[1], MARBLE[0], GOLD, MARBLE[1]],
    0.45,
    36
  );
  paving(b, isle, arc(54, 0, TURN, 36), 4.5, [MARBLE[1], "#d9cdbb", MARBLE[2]]);
  const walk = arc(152, 0, TURN, 60).map(
    ([u, v]) => [u * 1.04, v * 1.02] as const
  );
  paving(b, isle, walk, 6);
  for (const [k, a] of [
    -Math.PI / 2,
    Math.PI / 2 + 0.55,
    Math.PI,
    0.55,
    -2.4,
  ].entries()) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const end = [262, 200, 268, 244, 158][k];
    paving(
      b,
      isle,
      [
        [c * 60, s * 60],
        [c * end, s * end],
      ],
      k === 0 ? 8 : 6
    );
  }
  // (un pont de rien du tout : trois dalles d'or là où la promenade coupe le canal)
  paving(
    b,
    isle,
    [
      [152, -30],
      [156, -50],
    ],
    7,
    [GOLD, MARBLE[0], GOLD]
  );
  const beds: [number, number, number, number, readonly string[]][] = [
    [112, 14, 15, 44, ["#ff9fc0", "#ffffff"]],
    [66, 104, 18, 56, ["#ffd45e", "#ff8f76"]],
    [-54, -104, 20, 64, ["#c9a2f2", "#ffffff", "#8fd3f0"]],
    [58, -108, 18, 56, ["#ff8f76", "#ffd45e"]],
    [-112, -32, 16, 46, ["#ffffff", "#ff9fc0"]],
    [-206, 40, 24, 56, PETALS],
    [-60, 226, 30, 80, PETALS],
    [130, 196, 30, 76, ["#ffffff", "#c9a2f2"]],
    [-190, 160, 28, 66, ["#ffd45e", "#ffffff"]],
    [180, -160, 28, 66, ["#ff9fc0", "#ff8f76"]],
    [-90, -230, 24, 56, PETALS],
  ];
  for (const [u, v, span, count, tints] of beds) {
    flowers(b, isle, [u, v, span], count, tints);
  }
  // (des buis taillés en boules, aux carrefours, et des lampes)
  for (const [k, a] of [
    0.2, 0.86, 1.36, 1.84, 2.42, 2.84, 3.44, 3.62, 4.2, 4.4, 5.02, 5.4, 5.74,
    6.2,
  ].entries()) {
    const [u, v] = [Math.cos(a) * 176, Math.sin(a) * 172];
    const z = isleRise(isle, u, v);
    if (k % 2) {
      lamp(b, isle, u, v);
    } else {
      b.blob(p(u, v, z + 2.4), 3.4, 3.2, LINDEN[0], 0.06);
      b.blob(p(u, v, z + 6), 2, 1.9, LINDEN[1], 0.06);
    }
  }
};

const verger: Garden = (b, isle, far) => {
  if (far) {
    return;
  }
  patch(b, isle, [50, 0, 20], [MARBLE[1], MARBLE[0]], 0.45, 14);
  paving(
    b,
    isle,
    [
      [50, 0],
      [96, 4],
    ],
    6
  );
  paving(b, isle, arc(46, -0.2, 3.6, 18, [4, 2]), 4, [
    "#e6d3a6",
    "#d9c391",
    "#efe0ba",
  ]);
  flowers(b, isle, [-20, 12, 24], 50, ["#ffffff", "#ffd45e"]);
  flowers(b, isle, [46, -52, 18], 36, PETALS);
  // (des paniers de poires, une échelle contre le grand poirier)
  for (const [u, v] of [
    [34, 32],
    [42, 36],
    [-50, -6],
  ]) {
    const z = isleRise(isle, u, v);
    b.prism(p(u, v, z - 0.3), p(u, v, z + 2.6), 2, 2.6, 8, WOOD, GOLD_DARK);
    for (let k = 0; k < 5; k++) {
      b.blob(
        p(u + Math.cos(k * 1.3) * 1.3, v + Math.sin(k * 1.3) * 1.3, z + 3),
        0.95,
        1,
        GOLD,
        0.05
      );
    }
  }
  const [lu, lv] = [-34, -26];
  const foot = isleRise(isle, lu + 9, lv + 2);
  for (const s of [-1.2, 1.2]) {
    b.prism(
      p(lu + 9, lv + 2 + s, foot),
      p(lu + 2.4, lv + s, foot + 18),
      0.35,
      0.35,
      4,
      WOOD
    );
  }
  for (let k = 1; k < 7; k++) {
    const t = k / 7;
    b.box(
      p(lu + 9 - 6.6 * t, lv + 2 - 2 * t, foot + 18 * t),
      0.4,
      2.6,
      0.4,
      0,
      WOOD,
      true
    );
  }
};

const source: Garden = (b, isle, far) => {
  const end = [SPRING_FALL.u, SPRING_FALL.v] as const;
  patch(
    b,
    isle,
    [22, 4, 25],
    [WATER_PALE, WATER, WATER, FOAM],
    0.5,
    far ? 10 : 18,
    0.07
  );
  stream(b, isle, [[24, 22], [36, 46], [30, 74], end], 5, far ? 60 : 7);
  if (far) {
    return;
  }
  // (l'eau descend du rocher en trois bonds)
  for (const [u, v, top, low, w] of [
    [38, -12, 27, 13, 5],
    [35, -8, 14, 4, 6],
    [31, -4, 5, 0.6, 7],
  ]) {
    quad(
      b,
      [
        p(u + 1, v - w, top),
        p(u + 1, v + w, top),
        p(u - 3, v + w * 1.1, low),
        p(u - 3, v - w * 1.1, low),
      ],
      WATER_PALE
    );
    b.box(p(u - 2, v, low - 1.2), 5, w * 2, 1.4, 0, FOAM, true);
  }
  // (l'allée des marches : vers l'ouest, là où l'on s'élance)
  paving(
    b,
    isle,
    [
      [-8, 8],
      [-104, 14],
    ],
    7
  );
  paving(
    b,
    isle,
    [
      [-96, 14],
      [-102, 14.4],
    ],
    14,
    [GOLD, GOLD, GOLD]
  );
  flowers(b, isle, [-16, 50, 24], 60, ["#8fd3f0", "#ffffff"]);
  flowers(b, isle, [-66, -24, 20], 44, ["#c9a2f2", "#ffffff"]);
  for (let k = 0; k < 6; k++) {
    // (des nénuphars, une fleur sur deux)
    const a = k * 1.1 + 0.6;
    const [u, v] = [22 + Math.cos(a) * 15, 4 + Math.sin(a) * 14];
    b.prism(p(u, v, 0.5), p(u, v, 0.9), 2.4, 2.2, 7, LINDEN[0]);
    if (k % 2) {
      b.pyramid(p(u, v, 0.9), 1.8, 1.6, k, "#ff9fc0");
    }
  }
  lamp(b, isle, -60, 0);
  lamp(b, isle, -60, 26);
};

const theatre: Garden = (b, isle, far) => {
  const columns = SKY_SOLIDS.theatre.filter((one) => one.kind === "column");
  lintels(b, isle, columns, false);
  // (le rideau, tendu entre les deux premières colonnes, puis entre les dernières)
  for (const [i, j] of [
    [1, 2],
    [4, 5],
  ]) {
    const [one, two] = [columns[i], columns[j]];
    const folds = far ? 1 : 10;
    for (let k = 0; k < folds; k++) {
      const at = (n: number): [number, number] => {
        const t = 0.08 + (0.84 * n) / folds;
        const w = n % 2 ? 1.1 : -0.5;
        return [one.u + (two.u - one.u) * t, one.v + (two.v - one.v) * t + w];
      };
      const hem = (n: number) => 4 + 9 * Math.abs(n / folds - 0.5);
      const [[u0, v0], [u1, v1]] = [at(k), at(k + 1)];
      quad(
        b,
        [
          p(u0, v0, 30),
          p(u1, v1, 30),
          p(u1, v1, hem(k + 1)),
          p(u0, v0, hem(k)),
        ],
        CURTAIN[k % 2]
      );
    }
  }
  // (la scène, plate, et les gradins peints à même la pente)
  patch(
    b,
    isle,
    [0, -26, 30],
    [GOLD, WOOD, "#b98355", MARBLE[0]],
    0.45,
    far ? 9 : 26
  );
  for (let k = 0; k < (far ? 2 : 5); k++) {
    paving(
      b,
      isle,
      arc(54 + k * (far ? 24 : 10), 0.34, Math.PI - 0.34, far ? 10 : 20),
      far ? 5 : 2.6,
      k % 2 ? [MARBLE[0]] : [MARBLE[1], MARBLE[2], MARBLE[1]],
      far ? 0 : 0.06,
      far ? 60 : 7
    );
  }
  if (far) {
    return;
  }
  for (const a of [0.95, Math.PI - 0.95]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const from = b.vertexCount;
    paving(
      b,
      isle,
      [
        [c * 44, s * 44],
        [c * 102, s * 102],
      ],
      4,
      [GOLD_DARK, GOLD, GOLD]
    );
    b.lift(from, 0.25);
  }
  for (let k = 0; k < 7; k++) {
    // (la rampe : des lampes au bord de la scène)
    const a = 0.35 + (k * (Math.PI - 0.7)) / 6;
    b.blob(
      p(Math.cos(a) * 32, -26 + Math.sin(a) * 32, 1.2),
      0.9,
      1.1,
      "#ffd873",
      0,
      true
    );
  }
  // (deux masques de marbre accrochés aux colonnes : le rieur, et l'autre)
  for (const [k, j] of [0, 4].entries()) {
    const { u, v } = columns[j];
    const c = p(u, v + 2.7, 21);
    b.prism(c, [c[0], c[1] - 1.4, c[2]], 4.2, 3.2, 8, MARBLE[1], MARBLE[0]);
    for (const s of [-1.3, 1.3]) {
      b.box([c[0] + s, c[1] - 1.5, c[2] + 0.5], 1, 0.4, 1, 0, "#4a3b3f", true);
    }
    for (const s of [-1, 0, 1]) {
      b.box(
        [c[0] + s, c[1] - 1.5, c[2] - 2 + (k ? -1 : 1) * Math.abs(s) * 0.7],
        1,
        0.4,
        0.6,
        0,
        "#4a3b3f",
        true
      );
    }
  }
  flowers(b, isle, [-88, -10, 18], 30, PETALS);
  flowers(b, isle, [84, -20, 18], 30, PETALS);
};

const belvedere: Garden = (b, isle, far) => {
  const top = isleRise(isle, 0, 0) + 24;
  const [ro, sides] = [28, far ? 8 : 16];
  // (l'entablement, puis la coupole, crevée d'un côté : on voit le coffre du ciel)
  const rows = far ? 3 : 5;
  const at = (side: number, row: number): Vec => {
    const a = (side / sides) * TURN;
    const t = (row / rows) * (Math.PI / 2);
    return [
      Math.cos(a) * ro * Math.cos(t),
      Math.sin(a) * ro * Math.cos(t),
      top + 3.4 + Math.sin(t) * 21,
    ];
  };
  for (let side = 0; side < sides; side++) {
    const [a, e] = [(side / sides) * TURN, ((side + 1) / sides) * TURN];
    const ring = (angle: number, r: number, z: number): Vec => [
      Math.cos(angle) * r,
      Math.sin(angle) * r,
      top + z,
    ];
    quad(
      b,
      [
        ring(a, ro + 1, 0),
        ring(e, ro + 1, 0),
        ring(e, ro + 1, 3.4),
        ring(a, ro + 1, 3.4),
      ],
      MARBLE[0]
    );
    quad(
      b,
      [
        ring(a, ro - 7, 0),
        ring(e, ro - 7, 0),
        ring(e, ro - 7, 3.4),
        ring(a, ro - 7, 3.4),
      ],
      MARBLE[2]
    );
    quad(
      b,
      [
        ring(a, ro - 7, 0),
        ring(e, ro - 7, 0),
        ring(e, ro + 1, 0),
        ring(a, ro + 1, 0),
      ],
      MARBLE[2]
    );
    quad(
      b,
      [
        ring(a, ro - 7, 3.4),
        ring(e, ro - 7, 3.4),
        ring(e, ro + 1, 3.4),
        ring(a, ro + 1, 3.4),
      ],
      GOLD
    );
    for (let row = 0; row < rows; row++) {
      const hole =
        !far &&
        (side === 2 || side === 3 || (side === 4 && row > 0)) &&
        row < 4;
      if (!hole) {
        quad(
          b,
          [
            at(side, row),
            at(side + 1, row),
            at(side + 1, row + 1),
            at(side, row + 1),
          ],
          side % (far ? 2 : 4) === 0 ? GOLD : pick(MARBLE, row + side)
        );
      }
    }
  }
  b.blob([0, 0, top + 26], 2.6, 2.8, GOLD, 0);
  b.prism([0, 0, top + 27], [0, 0, top + 33], 0.8, 0.1, 5, GOLD);
  if (far) {
    return;
  }
  patch(
    b,
    isle,
    [0, 0, 32],
    [GOLD, MARBLE[0], MARBLE[1], MARBLE[0], MARBLE[2]],
    0.45,
    24
  );
  paving(
    b,
    isle,
    [
      [0, 32],
      [0, 82],
    ],
    5
  );
  // (les morceaux tombés du toit, au nord-est, hors du chemin)
  for (const [u, v, s] of [
    [36, -44, 5],
    [44, -36, 3.4],
    [28, -52, 3],
  ]) {
    b.box(
      p(u, v, isleRise(isle, u, v) - 1),
      s * 1.6,
      s,
      s * 0.6 + 1,
      u,
      MARBLE[1]
    );
  }
  flowers(b, isle, [-46, 26, 20], 50, ["#ffffff", "#8fd3f0"]);
  flowers(b, isle, [48, 8, 16], 34, ["#c9a2f2", "#ffffff"]);
};

const couronne: Garden = (b, isle, far) => {
  if (far) {
    return;
  }
  patch(b, isle, [70, 60, 16], [MARBLE[1], MARBLE[0]], 0.45, 14);
  paving(
    b,
    isle,
    [
      [60, 50],
      [24, 20],
    ],
    5
  );
  paving(b, isle, arc(82, 0.9, 5.6, 34), 4.5);
  // (un tapis de feuilles d'or sous l'arbre)
  for (let k = 0; k < 130; k++) {
    const a = k * 2.399;
    const r = 13 + 46 * Math.sqrt(k / 130);
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
    const z = isleRise(isle, u, v) + 0.35;
    const s = 1 + chance(k);
    const [c, d] = [Math.cos(k) * s, Math.sin(k) * s];
    b.tri(
      p(u - c, v - d, z),
      p(u + c, v + d, z),
      p(u - d, v + c, z + 0.4),
      CROWN[k % 3],
      true
    );
  }
  flowers(b, isle, [-60, 70, 20], 44, ["#ffffff", "#ffd45e"]);
  flowers(b, isle, [64, -56, 20], 44, ["#ff8f76", "#ffd45e"]);
};

const GARDENS: Readonly<Record<SkyIsleId, Garden>> = {
  seuil,
  jardins,
  verger,
  source,
  theatre,
  belvedere,
  couronne,
};

/** Une île et ce qu'elle porte ; `far` : son modèle de loin */
export function isleModel(
  isle: SkyIsle,
  seed: number,
  far: boolean
): BufferGeometry {
  const wide = isle.radius > 200;
  return built(seed + 21, (b) => {
    if (far) {
      farLawn(b, isle, wide ? 22 : 11, wide ? 4 : 2);
    } else {
      lawn(b, isle, seed);
    }
    const { sides } = isleFacets(isle);
    rock(b, isle, seed + 1, far ? (wide ? 22 : 11) : sides);
    // (le marbre blanc reste clair à l'ombre : il prend aussi la lumière du ciel)
    b.gain = 1.16;
    GARDENS[isle.id](b, isle, far);
    for (const [k, one] of SKY_SOLIDS[isle.id].entries()) {
      const at = p(one.u, one.v, isleRise(isle, one.u, one.v));
      if (one.kind === "column") {
        column(b, at, one, far, one.tall >= WHOLE, k);
      } else {
        RAISE[one.kind]!(b, at, one, far, k + seed);
      }
    }
    b.gain = 1;
    if (!far) {
      vines(b, isle, wide ? 40 : 18, seed);
      drifters(b, isle, wide ? 9 : 5, seed);
    }
  });
}

/** Les nuages sous une île : à part, ils rosissent au couchant */
export function isleClouds(
  isle: SkyIsle,
  seed: number,
  far: boolean
): BufferGeometry {
  const banks = isle.radius > 200 ? 9 : 4;
  return built(seed + 5, (b) => {
    b.gain = 1.12;
    for (let k = 0; k < banks; k++) {
      const a = (k / banks) * TURN + seed * 1.7;
      const r = isleRim(isle, a) * (0.86 + 0.2 * chance(k + seed));
      const z = -isle.deep * (0.36 + 0.22 * chance(k * 3 + seed)) - 6;
      const size =
        (isle.radius > 200 ? 30 : 17) * (0.8 + 0.5 * chance(k * 7 + seed));
      const [du, dv] = [-Math.sin(a), Math.cos(a)];
      const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
      for (const [n, [along, up, share]] of (
        [
          [0, 0, 1],
          [1.05, -0.12, 0.72],
          [-1.1, -0.1, 0.78],
          [0.45, 0.32, 0.62],
          [-1.9, -0.2, 0.44],
          [1.8, -0.2, 0.4],
        ] as const
      ).entries()) {
        if (far && n > 1) {
          break;
        }
        b.blob(
          p(u + du * along * size, v + dv * along * size, z + up * size),
          size * share,
          size * share * 0.64,
          CLOUD[n % 2],
          0.015
        );
      }
    }
  });
}

/** Une marche de l'escalier : un disque de marbre cerclé d'or, un peu de roche dessous */
export function stepModel(k: number, far: boolean): BufferGeometry {
  return built(k + 60, (b) => {
    b.gain = 1.1;
    const sides = far ? 8 : 28;
    const rings: [number, number, string][] = far
      ? [
          [1, 0, MARBLE[0]],
          [1, -5, GOLD],
          [0.6, -16, ROCK[1]],
          [0.08, -40 - k * 2, ROCK[2]],
        ]
      : [
          [0.2, 0, GOLD],
          [0.5, 0, MARBLE[0]],
          [0.62, 0, MARBLE[2]],
          [0.9, 0, MARBLE[0]],
          [1, 0, GOLD],
          [1.02, -2.4, GOLD_DARK],
          [0.96, -5, MARBLE[2]],
          [0.72, -13, ROCK[0]],
          [0.42, -26, ROCK[1]],
          [0.06, -42 - k * 2, ROCK[2]],
        ];
    const at = (ring: number, side: number): Vec => {
      const [share, z] = rings[ring];
      const a = ((side % sides) / sides) * TURN;
      const w =
        z < -6 ? 1 + 0.12 * Math.sin((side % sides) * 1.9 + ring + k) : 1;
      return [
        Math.cos(a) * STEP_RADIUS * share * w,
        Math.sin(a) * STEP_RADIUS * share * w,
        z,
      ];
    };
    for (let side = 0; side < sides; side++) {
      b.tri([0, 0, 0], at(0, side), at(0, side + 1), rings[0][2]);
      for (let ring = 0; ring + 1 < rings.length; ring++) {
        // (les dalles du dessus, une sur deux un peu plus sombre)
        const color =
          ring === 2 ? pick(MARBLE, (side >> 1) % 2) : rings[ring + 1][2];
        quad(
          b,
          [
            at(ring, side),
            at(ring, side + 1),
            at(ring + 1, side + 1),
            at(ring + 1, side),
          ],
          color
        );
      }
    }
    if (!far) {
      for (let n = 0; n < 6; n++) {
        const a = n * 1.05 + k;
        const c: Vec = [
          Math.cos(a) * STEP_RADIUS * 0.99,
          Math.sin(a) * STEP_RADIUS * 0.99,
          -2,
        ];
        b.prism(
          [c[0], c[1], -1],
          [c[0], c[1], -14 - (n % 3) * 6],
          1.8,
          0.2,
          4,
          VINE[n % 2]
        );
      }
    }
  });
}

/** Un grand cerceau de marbre et d'or, à plat : on monte au travers, dans le courant */
export const HOOP_RADIUS = 62;
export function hoopModel(): BufferGeometry {
  return built(90, (b) => {
    const [sides, tube] = [32, 6];
    const at = (side: number, n: number): Vec => {
      const a = (side / sides) * TURN;
      const t = (n / tube) * TURN;
      const r = HOOP_RADIUS + Math.cos(t) * 3.4;
      return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(t) * 2.6];
    };
    for (let side = 0; side < sides; side++) {
      for (let n = 0; n < tube; n++) {
        quad(
          b,
          [at(side, n), at(side + 1, n), at(side + 1, n + 1), at(side, n + 1)],
          side % 4 === 0 ? GOLD : MARBLE[side % 2]
        );
      }
    }
    for (let k = 0; k < 4; k++) {
      // (des flèches d'or tournées vers le haut)
      const a = ((k + 0.5) / 4) * TURN;
      const [x, y] = [Math.cos(a) * HOOP_RADIUS, Math.sin(a) * HOOP_RADIUS];
      b.pyramid([x, y, 2], 6, 9, a, GOLD);
      lantern(b, [x, y, -7], 1.8);
    }
  });
}
