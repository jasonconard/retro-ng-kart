import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import type { IslandDeck } from "../hub-platforms";
import { deckHeight } from "../hub-platforms";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { KEEPERS } from "./torii-folk";
import {
  ALTAR,
  BELL_TORIIS,
  BRIDGES,
  BRIDGE_HALF,
  type Bell,
  FLOATING,
  GONG,
  GREAT,
  HUTS,
  HUT_HALF,
  type Hut,
  ISLET_DECK,
  type OnWay,
  PAGODA,
  PAGODA_WAY,
  REEFS,
  STACKS,
  STONE_LAMPS,
  TORIIS,
  TORII_HOME,
  type Torii,
  WEDDED,
} from "./torii-layout";

/**
 * L'Allée des Mille Toriis, modelée (torii-layout.ts) : les portiques, la pagode, les
 * rochers plats, les ponts en arc, les lanternes, les cloches. Repère : TORII_HOME, x vers
 * l'est, y vers le nord (la carte va vers le sud), z au-dessus de la mer, sauf la cloche
 * (son crochet). `far` : la même silhouette, de loin.
 */

const REDS = [
  ["#e04a2a", "#d3421f", "#e65636"],
  ["#c64a31", "#b8452f", "#cf583d"],
  ["#a84d3a", "#9c4a38", "#b35a45"],
];
const BLACK = "#2b2830";
const TILE = "#3a3b48";
const GOLD = "#e8b64a";
const MOSS = ["#6f9a45", "#5f8a3c", "#80a852"];
const CREAM = "#f3e9d2";
const PAPER = "#ffd890";
const ROPE = "#dcc58c";
const STONE = ["#a3a39b", "#94948d", "#b0b0a7"];
const ROCK = ["#7f7a78", "#726d6d", "#8c8782", "#686466"];
const ROCK_WET = ["#4f4d55", "#5a5860", "#47454d"];
const TURF = ["#8fb35c", "#83a852", "#9bbd68"];
const COPPER = ["#4f8f86", "#458279", "#5a9b91"];
const WOOD = ["#7a4f35", "#6c452e", "#87593d"];
const PLANK = ["#c4553a", "#b54c33", "#cf6245"];

type Place = (u: number, v: number, z: number) => Vec;

/** Le repère d'une pièce posée sur la carte : u à droite, v devant, z au-dessus d'elle */
const placed =
  (
    { x, y, z, way }: { x: number; y: number; z: number; way: number },
    lean = 0,
    pitch = 0
  ): Place =>
  (u, v, up) => {
    const [a, b] = [u + up * lean, v + up * pitch];
    return [
      x - TORII_HOME.x + a * Math.cos(way) - b * Math.sin(way),
      TORII_HOME.y - y + a * Math.sin(way) + b * Math.cos(way),
      z + up,
    ];
  };
const home = (x: number, y: number, z: number): Vec => [
  x - TORII_HOME.x,
  TORII_HOME.y - y,
  z,
];

/** Une poutre en travers : ses points (u, z du dessous), son épaisseur, sa hauteur */
function beam(
  b: LowPolyBuilder,
  at: Place,
  points: readonly (readonly [number, number])[],
  deep: number,
  tall: number,
  color: string,
  top = color
) {
  for (let k = 1; k < points.length; k++) {
    const [[u0, z0], [u1, z1]] = [points[k - 1], points[k]];
    const p = (u: number, v: number, z: number) => at(u, v, z);
    quad(
      b,
      [
        p(u0, -deep, z0),
        p(u1, -deep, z1),
        p(u1, -deep, z1 + tall),
        p(u0, -deep, z0 + tall),
      ],
      color
    );
    quad(
      b,
      [
        p(u1, deep, z1),
        p(u0, deep, z0),
        p(u0, deep, z0 + tall),
        p(u1, deep, z1 + tall),
      ],
      color
    );
    quad(
      b,
      [
        p(u0, -deep, z0 + tall),
        p(u1, -deep, z1 + tall),
        p(u1, deep, z1 + tall),
        p(u0, deep, z0 + tall),
      ],
      top
    );
    quad(
      b,
      [p(u0, deep, z0), p(u1, deep, z1), p(u1, -deep, z1), p(u0, -deep, z0)],
      color
    );
  }
  for (const [[u, z], s] of [
    [points[0], -1],
    [points.at(-1)!, 1],
  ] as const) {
    quad(
      b,
      [
        at(u, -deep * s, z),
        at(u, deep * s, z),
        at(u, deep * s, z + tall),
        at(u, -deep * s, z + tall),
      ],
      top
    );
  }
}

/** Un portique : ses piliers aux pieds noirs, sa poutre, son linteau relevé, sa plaque */
function torii(b: LowPolyBuilder, one: Torii, k: number, far: boolean) {
  const at = placed(one, one.lean, one.pitch);
  const { half, tall, post, age } = one;
  const red = pick(REDS[age], k);
  const sides = far ? 3 : post > 5 ? 9 : 5;
  const big = post > 5;
  for (const s of [-1, 1]) {
    b.prism(
      at(s * half, 0, -6),
      at(s * half * 0.94, 0, tall * 0.9),
      post * 1.1,
      post * 0.92,
      sides,
      red
    );
    if (!far) {
      b.prism(
        at(s * half, 0, -6),
        at(s * half * 0.993, 0, tall * 0.1),
        post * 1.45,
        post * 1.35,
        sides,
        BLACK
      );
    }
    if (big) {
      // (le géant : deux contreforts à chaque pied, reliés à lui)
      for (const v of [-1, 1]) {
        const out = half * 1.02;
        b.prism(
          at(s * out, v * 21, -6),
          at(s * out, v * 18, tall * 0.4),
          post * 0.62,
          post * 0.55,
          far ? 3 : 6,
          red
        );
        if (!far) {
          b.prism(
            at(s * out, v * 18, tall * 0.4),
            at(s * out, v * 18, tall * 0.425),
            post * 0.95,
            post * 0.3,
            6,
            TILE
          );
        }
      }
      for (const z of [0.16, 0.32]) {
        b.prism(
          at(s * half, -22, tall * z),
          at(s * half, 22, tall * z),
          post * 0.36,
          post * 0.36,
          4,
          red
        );
      }
    }
  }
  const top = tall * 0.89;
  const lift = tall * 0.055;
  const wide = half * 1.3;
  beam(
    b,
    at,
    far
      ? [
          [-wide, top + lift],
          [0, top - lift * 0.3],
          [wide, top + lift],
        ]
      : [
          [-wide, top + lift],
          [-half * 0.8, top + lift * 0.12],
          [half * 0.8, top + lift * 0.12],
          [wide, top + lift],
        ],
    post * 1.15,
    tall * 0.055,
    red,
    age === 2 ? pick(MOSS, k) : TILE
  );
  beam(
    b,
    at,
    [
      [-half * 1.14, tall * 0.69],
      [half * 1.14, tall * 0.69],
    ],
    post * 0.62,
    tall * 0.062,
    red
  );
  if (far) {
    return;
  }
  if (big) {
    beam(
      b,
      at,
      [
        [-wide * 1.05, top + lift * 1.15 + tall * 0.055],
        [-half * 0.8, top + lift * 0.12 + tall * 0.055],
        [half * 0.8, top + lift * 0.12 + tall * 0.055],
        [wide * 1.05, top + lift * 1.15 + tall * 0.055],
      ],
      post * 1.7,
      tall * 0.025,
      TILE,
      TILE
    );
  }
  const plate = big ? post * 1.3 : post * 1.6;
  beam(
    b,
    at,
    [
      [-plate, tall * 0.752],
      [plate, tall * 0.752],
    ],
    post * 0.8,
    top + lift * 0.12 - tall * 0.752,
    BLACK,
    GOLD
  );
}

/** Une corde sacrée, qui pend entre deux points, ses papiers pliés */
function rope(b: LowPolyBuilder, p: Vec, q: Vec, sag: number, thick: number) {
  const cuts = 8;
  const at = (t: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t - sag * 4 * t * (1 - t),
  ];
  for (let k = 0; k < cuts; k++) {
    const swell = (t: number) => thick * (0.55 + 1.8 * t * (1 - t));
    b.prism(
      at(k / cuts),
      at((k + 1) / cuts),
      swell(k / cuts),
      swell((k + 1) / cuts),
      5,
      k % 2 ? ROPE : "#cdb47a"
    );
    if (k % 2) {
      const [x, y, z] = at((k + 0.5) / cuts);
      const s = thick * 1.5;
      b.tri([x - s, y, z], [x + s, y, z], [x + s, y, z - s * 2.2], CREAM, true);
      b.tri(
        [x, y, z - s * 1.5],
        [x + s * 1.7, y, z - s * 1.5],
        [x + s * 1.4, y, z - s * 4],
        CREAM,
        true
      );
    }
  }
}

function stoneLamp(b: LowPolyBuilder, one: OnWay, k: number, far: boolean) {
  const at = placed(one);
  const color = pick(STONE, k);
  if (far) {
    b.prism(at(0, 0, -2), at(0, 0, 9), 1.3, 1.5, 3, color);
    return;
  }
  b.prism(at(0, 0, -3), at(0, 0, 1), 2.4, 2, 6, color);
  b.prism(at(0, 0, 1), at(0, 0, 5.6), 0.9, 0.9, 5, color);
  b.prism(at(0, 0, 5.6), at(0, 0, 6.4), 1.4, 2.1, 6, color);
  lampBox(b, at(0, 0, 6.4), 2.1, 2.3, one.way);
  b.pyramid(at(0, 0, 8.6), 6, 2.6, one.way, pick(STONE, k + 1));
  if (k % 3 === 0) {
    b.pyramid(at(0.3, 0.2, 9), 4.4, 2.5, one.way + 0.4, pick(MOSS, k));
  }
}

/** Quatre faces de papier, éclairées de dedans */
function lampBox(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  wide: number,
  tall: number,
  way: number
) {
  for (let k = 0; k < 4; k++) {
    const corner = (n: number, up: number): Vec => {
      const a = way + Math.PI / 4 + (n * Math.PI) / 2;
      return [
        x + Math.cos(a) * wide * 0.707,
        y + Math.sin(a) * wide * 0.707,
        z + up,
      ];
    };
    const p = [
      corner(k, 0),
      corner(k + 1, 0),
      corner(k + 1, tall),
      corner(k, tall),
    ];
    b.tri(p[0], p[1], p[2], PAPER, true, true);
    b.tri(p[0], p[2], p[3], PAPER, true, true);
  }
}

/** L'allée par tronçons : ce qui se tient ensemble se dessine ensemble */
export interface Stretch {
  x: number;
  y: number;
  reach: number;
  gates: readonly Torii[];
  lamps: readonly OnWay[];
}
const SPAN = 390;
export const STRETCHES: readonly Stretch[] = (() => {
  const all = [...TORIIS, ...BELL_TORIIS];
  const cells = new Map<number, { gates: Torii[]; lamps: OnWay[] }>();
  const cell = (x: number) => {
    const key = Math.floor(x / SPAN);
    const own = cells.get(key) ?? { gates: [], lamps: [] };
    cells.set(key, own);
    return own;
  };
  all.forEach((one) => cell(one.x).gates.push(one));
  STONE_LAMPS.forEach((one) => cell(one.x).lamps.push(one));
  return [...cells.values()].map(({ gates, lamps }) => {
    const spots = [...gates, ...lamps];
    const mean = (n: "x" | "y") =>
      spots.reduce((sum, one) => sum + one[n], 0) / spots.length;
    const [x, y] = [mean("x"), mean("y")];
    const reach =
      45 + Math.max(...spots.map((one) => Math.hypot(one.x - x, one.y - y)));
    return { x, y, reach, gates, lamps };
  });
})();

export const stretchModel = (
  { gates, lamps }: Stretch,
  far = false
): BufferGeometry =>
  lowPoly((b) => {
    gates.forEach((one, k) => torii(b, one, k, far));
    lamps.forEach((one, k) => {
      if (!far || k % 2 === 0) {
        stoneLamp(b, one, k, far);
      }
    });
  }, 41);

/** Le torii géant : sa corde sacrée au milieu */
export const greatModel = (far = false): BufferGeometry =>
  lowPoly((b) => {
    torii(b, GREAT, 0, far);
    if (!far) {
      const at = placed(GREAT);
      rope(b, at(-54, -8, 101), at(54, -8, 101), 13, 2.6);
      // (les algues et les coquillages, au ras de l'eau)
      for (const s of [-1, 1]) {
        b.prism(at(s * 58, 0, 13), at(s * 58, 0, 17), 11, 8.6, 9, "#5f7a4a");
      }
    }
  }, 43);

// ---- Les toits, la pagode, les maisons ----

/** Un toit à quatre pans, ses coins relevés : du bord (eu, ev, z) au faîte (tu, tv, z + h) */
function roof(
  b: LowPolyBuilder,
  at: Place,
  [eu, ev]: readonly [number, number],
  [tu, tv]: readonly [number, number],
  z: number,
  tall: number,
  curl: number,
  colors: readonly string[],
  far = false
) {
  const edge: [number, number, number][] = [
    [-1, -1, curl],
    [0, -1, 0],
    [1, -1, curl],
    [1, 0, 0],
    [1, 1, curl],
    [0, 1, 0],
    [-1, 1, curl],
    [-1, 0, 0],
  ];
  const ring = far ? edge.filter(([, , up]) => up > 0) : edge;
  ring.forEach(([u, v, up], k) => {
    const [n, m, next] = ring[(k + 1) % ring.length];
    const [p, q] = [at(u * eu, v * ev, z + up), at(n * eu, m * ev, z + next)];
    const [r, s] = [at(n * tu, m * tv, z + tall), at(u * tu, v * tv, z + tall)];
    quad(b, [p, q, r, s], pick(colors, k), pick(colors, k + 1));
    if (!far) {
      // (le dessous, sombre, puis la rive dorée)
      b.tri(q, p, at(0, 0, z + 1), BLACK, true);
      const low = (one: Vec): Vec => [one[0], one[1], one[2] - 0.9];
      quad(b, [low(p), low(q), q, p], GOLD);
    }
  });
}

const TIERS = 5;
/** La pagode du cap : cinq toits de cuivre vert, une flèche, des fenêtres allumées */
export const pagodaModel = (far = false): BufferGeometry =>
  lowPoly((b) => {
    const at = placed({ ...PAGODA, way: PAGODA_WAY });
    const base = PAGODA.half + 3;
    const box = (half: number, z0: number, z1: number, color: string) => {
      const c = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      c.forEach(([u, v], k) => {
        const [n, m] = c[(k + 1) % 4];
        quad(
          b,
          [
            at(u * half, v * half, z0),
            at(n * half, m * half, z0),
            at(n * half, m * half, z1),
            at(u * half, v * half, z1),
          ],
          color
        );
      });
      quad(
        b,
        c.map(([u, v]) => at(u * half, v * half, z1)) as [Vec, Vec, Vec, Vec],
        color
      );
    };
    box(base, -10, 3, STONE[1]);
    let z = 3;
    for (let k = 0; k < TIERS; k++) {
      const half = 11.5 - k * 1.35;
      const tall = 11 - k * 0.6;
      box(half, z, z + tall, CREAM);
      if (!far) {
        for (let n = 0; n < 4; n++) {
          const turn = (u: number, v: number): [number, number] =>
            [
              [u, v],
              [-v, u],
              [-u, -v],
              [v, -u],
            ][n] as [number, number];
          const p = (u: number, v: number, up: number) => {
            const [a, c] = turn(u, v);
            return at(a, c, z + up);
          };
          const out = half + 0.25;
          // (les poteaux et la lisse rouges, deux fenêtres de papier, la porte en bas)
          b.prism(p(half, half, 0), p(half, half, tall), 1, 1, 4, REDS[0][0]);
          quad(
            b,
            [
              p(-half, out, tall - 2),
              p(half, out, tall - 2),
              p(half, out, tall),
              p(-half, out, tall),
            ],
            REDS[0][1]
          );
          const panes =
            k === 0 && n === 0
              ? [[-3.4, 3.4]]
              : [
                  [-half * 0.72, -half * 0.2],
                  [half * 0.2, half * 0.72],
                ];
          for (const [u0, u1] of panes) {
            const [low, high] = k === 0 && n === 0 ? [0, 8.4] : [2.4, tall - 3];
            const w = [
              p(u0, out, low),
              p(u1, out, low),
              p(u1, out, high),
              p(u0, out, high),
            ];
            b.tri(w[0], w[1], w[2], PAPER, true, true);
            b.tri(w[0], w[2], w[3], PAPER, true, true);
          }
          // (la rambarde de l'étage)
          if (k > 0) {
            const r = half + 2.2;
            b.prism(p(-r, r, 2.2), p(r, r, 2.2), 0.35, 0.35, 4, REDS[0][2]);
          }
        }
      }
      z += tall;
      const eave = half + 8.2 - k * 0.5;
      const next = Math.max(2, half - 1);
      roof(b, at, [eave, eave], [next, next], z - 1, 5.6, 2.6, COPPER, far);
      if (!far) {
        // (une clochette à chaque coin)
        for (const [u, v] of [
          [1, 1],
          [-1, 1],
          [1, -1],
          [-1, -1],
        ]) {
          b.prism(
            at(u * eave * 0.97, v * eave * 0.97, z - 1.4),
            at(u * eave * 0.97, v * eave * 0.97, z + 1.2),
            0.75,
            0.3,
            4,
            GOLD
          );
        }
      }
      z += 4.2;
    }
    roof(b, at, [6, 6], [0.4, 0.4], z - 1.2, 6, 1, COPPER, far);
    b.prism(at(0, 0, z + 3), at(0, 0, PAGODA.tall), 0.8, 0.3, 4, GOLD);
    if (!far) {
      for (let n = 0; n < 6; n++) {
        const up = z + 7 + n * 2.6;
        b.prism(
          at(0, 0, up),
          at(0, 0, up + 0.8),
          2.5 - n * 0.28,
          2.3 - n * 0.28,
          7,
          GOLD
        );
      }
      // (trois marches, vers la cour)
      for (const n of [0, 1, 2]) {
        beam(
          b,
          at,
          [
            [-6 + n * 0.4, -6],
            [6 - n * 0.4, -6],
          ],
          base + 5 - n * 1.7,
          7 + n,
          STONE[n]
        );
      }
    }
  }, 47);

const THATCH = [
  ["#8a7350", "#7d6746", "#97805b"],
  ["#5b6a78", "#51606e", "#677685"],
  ["#7d5548", "#704b3f", "#8a6052"],
  ["#6f7f56", "#64734c", "#7b8b61"],
];
/** Une petite maison seule : ses murs de papier, sa véranda, son toit trop grand */
function hut(b: LowPolyBuilder, one: Hut, far: boolean) {
  const at = placed(one);
  const [w, d, tall] = [HUT_HALF - 1.5, HUT_HALF - 4, 12];
  const wall = (
    half: number,
    deep: number,
    z0: number,
    z1: number,
    c: string
  ) => {
    beam(
      b,
      at,
      [
        [-half, z0],
        [half, z0],
      ],
      deep,
      z1 - z0,
      c
    );
  };
  wall(w + 2, d + 4, -8, 1.6, WOOD[1]);
  wall(w, d, 1.6, tall, CREAM);
  const colors = THATCH[one.tint % THATCH.length];
  roof(
    b,
    at,
    [w + 5, d + 5.4],
    [w * 0.55, 0.5],
    tall - 0.6,
    9.5,
    1.5,
    colors,
    far
  );
  if (far) {
    return;
  }
  for (const [u, v] of [
    [-w, d],
    [-w * 0.34, d],
    [w * 0.34, d],
    [w, d],
    [-w, -d],
    [w, -d],
  ]) {
    b.prism(at(u, v, 1), at(u, v, tall), 0.8, 0.8, 4, WOOD[0]);
  }
  const pane = (
    u0: number,
    u1: number,
    v: number,
    low: number,
    high: number
  ) => {
    const p = [
      at(u0, v, low),
      at(u1, v, low),
      at(u1, v, high),
      at(u0, v, high),
    ];
    b.tri(p[0], p[1], p[2], PAPER, true, true);
    b.tri(p[0], p[2], p[3], PAPER, true, true);
  };
  pane(-w * 0.28, w * 0.28, d + 0.3, 1.8, 9.6);
  pane(-w * 0.88, -w * 0.46, d + 0.3, 4.4, 9.2);
  pane(w * 0.46, w * 0.88, d + 0.3, 4.4, 9.2);
  // (un banc, une jarre, une lanterne sous l'avant-toit)
  beam(
    b,
    (u, v, z) => at(u, v + d + 2.4, z),
    [
      [w * 0.4, 1.6],
      [w * 0.95, 1.6],
    ],
    0.9,
    1.6,
    WOOD[2]
  );
  b.prism(
    at(-w * 0.8, d + 2.6, 1.6),
    at(-w * 0.8, d + 2.6, 4.8),
    1.3,
    1,
    6,
    "#4a6d86"
  );
  lampBox(b, at(w + 3, d + 3, 8.2), 2.2, 2.8, one.way);
}

// ---- Les rochers, l'îlot, les ponts ----

/** Un rocher debout dans la mer : son contour de dessus, élargi vers le bas */
function crag(
  b: LowPolyBuilder,
  outline: readonly Vec[],
  foot: number,
  seed: number,
  top: readonly string[] | null
) {
  const middle = outline.reduce<[number, number]>(
    ([x, y], p) => [x + p[0] / outline.length, y + p[1] / outline.length],
    [0, 0]
  );
  const levels = [0, 0.16, 0.5, 0.86, 1];
  const swell = [0, 0.8, 3.4, 5.6, 9];
  const at = (k: number, n: number): Vec => {
    const p = outline[k % outline.length];
    const [dx, dy] = [p[0] - middle[0], p[1] - middle[1]];
    const long = Math.hypot(dx, dy) || 1;
    const out =
      n === 0
        ? 0
        : swell[n] * (0.8 + 0.9 * jitter(k % outline.length, n, seed));
    return [
      p[0] + (dx / long) * out,
      p[1] + (dy / long) * out,
      p[2] + (foot - p[2]) * levels[n],
    ];
  };
  for (let k = 0; k < outline.length; k++) {
    for (let n = 0; n + 1 < levels.length; n++) {
      const colors = n > 1 ? ROCK_WET : ROCK;
      quad(
        b,
        [at(k, n + 1), at(k + 1, n + 1), at(k + 1, n), at(k, n)],
        pick(colors, k + n * 3 + seed),
        pick(colors, k * 2 + n + seed)
      );
    }
    if (top) {
      const mean = outline.reduce((sum, p) => sum + p[2], 0) / outline.length;
      b.tri(
        at(k, 0),
        at(k + 1, 0),
        [middle[0], middle[1], mean],
        pick(top, k + seed),
        true
      );
    }
  }
}

/** Le dessus d'un tablier, là où il se roule, en petites sections : gauche, droite */
function sections(deck: IslandDeck, cuts: number) {
  const { line, half } = deck;
  const out: { l: Vec; r: Vec; s: number }[] = [];
  let run = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [a, c] = [line[k], line[k + 1]];
    const [p, q] = [
      line[Math.max(0, k - 1)],
      line[Math.min(line.length - 1, k + 2)],
    ];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const last = k + 2 === line.length;
    for (let n = 0; n < cuts + (last ? 1 : 0); n++) {
      const t = n / cuts;
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const all = Math.hypot(dx, dy);
      const [x, y] = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
      const z = deckHeight(line, k, t);
      const side = (s: number) =>
        home(x - (dy / all) * half * s, y + (dx / all) * half * s, z);
      out.push({ l: side(-1), r: side(1), s: run + long * t });
    }
    run += long;
  }
  return out;
}

/** Un rocher plat : sa route de pierre, ses lèvres rouges, deux fanions à chaque saut */
function stack(b: LowPolyBuilder, deck: IslandDeck, k: number, far: boolean) {
  const cut = sections(deck, far ? 1 : 3);
  const outline = [
    ...cut.map((one) => one.l),
    ...cut.map((one) => one.r).reverse(),
  ];
  // (au bord : le pied dans la terre du cap ou de la rive)
  crag(b, outline, -9, k + 3, null);
  const lips = new Set([
    ...(deck.catch ? [cut[0], cut[1]] : []),
    ...(deck.lip ? [cut.at(-2)!, cut.at(-1)!] : []),
  ]);
  for (let n = 0; n + 1 < cut.length; n++) {
    const [p, q] = [cut[n], cut[n + 1]];
    const lip = !far && lips.has(p) && lips.has(q);
    quad(
      b,
      [p.r, q.r, q.l, p.l],
      lip ? REDS[0][0] : pick(n % 3 ? STONE : TURF, n + k),
      lip ? REDS[0][1] : pick(STONE, n + k + 1)
    );
  }
  if (far) {
    return;
  }
  for (const end of [
    ...(deck.catch ? [cut[0]] : []),
    ...(deck.lip ? [cut.at(-1)!] : []),
  ]) {
    for (const [x, y, z] of [end.l, end.r]) {
      b.prism([x, y, z - 2], [x, y, z + 15], 0.7, 0.5, 4, WOOD[0]);
      b.tri(
        [x, y, z + 15],
        [x, y, z + 9],
        [x + 7, y + 1, z + 12],
        REDS[0][2],
        true
      );
    }
  }
}

/** Un pont rouge en arc : ses planches, ses garde-corps à boules dorées, ses pilotis */
function bridge(b: LowPolyBuilder, deck: IslandDeck, far: boolean) {
  const cut = sections(deck, far ? 1 : 2);
  const up = (p: Vec, z: number): Vec => [p[0], p[1], p[2] + z];
  // (le garde-corps, un peu dehors de la voie)
  const out = (p: Vec, q: Vec, z: number): Vec => {
    const t = 2 / (2 * BRIDGE_HALF);
    return [p[0] + (p[0] - q[0]) * t, p[1] + (p[1] - q[1]) * t, p[2] + z];
  };
  for (let n = 0; n + 1 < cut.length; n++) {
    const [p, q] = [cut[n], cut[n + 1]];
    quad(b, [p.r, q.r, q.l, p.l], pick(PLANK, n), pick(PLANK, n));
    quad(
      b,
      [up(p.l, -2.4), up(q.l, -2.4), up(q.r, -2.4), up(p.r, -2.4)],
      WOOD[1]
    );
    for (const [a, c, e, f] of [
      [p.l, p.r, q.l, q.r],
      [p.r, p.l, q.r, q.l],
    ]) {
      quad(
        b,
        [out(a, c, -2.4), out(e, f, -2.4), out(e, f, 0.8), out(a, c, 0.8)],
        REDS[0][1]
      );
      b.prism(out(a, c, 7), out(e, f, 7), 0.7, 0.7, 4, REDS[0][0]);
      if (!far) {
        b.prism(out(a, c, 3.8), out(e, f, 3.8), 0.4, 0.4, 4, REDS[0][2]);
        if (n % 4 === 0) {
          b.prism(out(a, c, -2), out(a, c, 8.4), 1, 0.9, 5, REDS[0][1]);
          b.prism(out(a, c, 8.4), out(a, c, 10.2), 1.2, 0.3, 5, GOLD);
        }
      }
    }
    if (n % 8 === 6 && n < cut.length - 5) {
      for (const [a, c] of [
        [p.l, p.r],
        [p.r, p.l],
      ]) {
        const head = out(a, c, -2);
        b.prism([head[0], head[1], -9], head, 1.5, 1.2, far ? 3 : 5, WOOD[1]);
      }
    }
  }
}

/** Un rocher rond au large, sa touffe d'herbe ou son petit pin penché */
function reef(
  b: LowPolyBuilder,
  [x, y, r, tall]: readonly [number, number, number, number],
  k: number,
  far: boolean
) {
  const n = far ? 5 : 8;
  const ring = Array.from({ length: n }, (_, i): Vec => {
    const a = (i / n) * Math.PI * 2 + k;
    const d = r * (0.5 + 0.12 * jitter(i, k, 5));
    const [cx, cy] = home(x, y, 0);
    return [
      cx + Math.cos(a) * d,
      cy + Math.sin(a) * d,
      tall * (0.9 + 0.12 * jitter(i, k, 6)),
    ];
  });
  crag(b, ring, -8, k + 11, tall > 25 ? TURF : ROCK);
  if (!far && tall > 25 && k % 2 === 0) {
    bonsai(b, home(x, y, tall * 0.9), 0.8, k);
  }
}

/** Un pin de bord de mer, tordu par le vent */
function bonsai(b: LowPolyBuilder, [x, y, z]: Vec, s: number, k: number) {
  const w = jitter(k, 2, 3) > 0 ? 1 : -1;
  const p: Vec[] = [
    [x, y, z - 2],
    [x + 3 * w * s, y + s, z + 8 * s],
    [x - 1 * w * s, y + 3 * s, z + 16 * s],
    [x + 8 * w * s, y + 2 * s, z + 24 * s],
  ];
  for (let n = 0; n < 3; n++) {
    b.prism(
      p[n],
      p[n + 1],
      (2 - n * 0.45) * s,
      (1.55 - n * 0.45) * s,
      5,
      WOOD[n]
    );
  }
  for (const [dx, dy, dz, r] of [
    [8 * w, 2, 25, 9],
    [-5 * w, 4, 18, 7],
    [14 * w, -2, 20, 6],
  ]) {
    b.blob(
      [x + dx * s, y + dy * s, z + dz * s],
      r * s,
      r * 0.42 * s,
      pick(["#3f7a4a", "#4a8a52", "#386d43"], dz)
    );
  }
}

/** Une barque : sa coque pointue, ses bancs */
function boat(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  way: number,
  color: string
) {
  const at = placed({ x, y, z, way });
  const ring: readonly (readonly [number, number])[] = [
    [0, 12],
    [3.6, 5],
    [3.8, -5],
    [2.4, -10],
    [-2.4, -10],
    [-3.8, -5],
    [-3.6, 5],
  ];
  ring.forEach(([u, v], k) => {
    const [n, m] = ring[(k + 1) % ring.length];
    const lift = (q: number) => (q > 10 ? 6.4 : 4.2);
    quad(
      b,
      [
        at(u * 0.6, v * 0.8, 0),
        at(n * 0.6, m * 0.8, 0),
        at(n, m, lift(m)),
        at(u, v, lift(v)),
      ],
      color,
      WOOD[2]
    );
    b.tri(
      at(u * 0.6, v * 0.8, 1),
      at(n * 0.6, m * 0.8, 1),
      at(0, 0, 1),
      WOOD[1],
      true
    );
  });
  for (const v of [-4, 3]) {
    beam(
      b,
      (p, q, up) => at(p, q + v, up),
      [
        [-3.4, 2.8],
        [3.4, 2.8],
      ],
      0.9,
      0.5,
      WOOD[0]
    );
  }
}

const BOATS: readonly (readonly [number, number, number, number, string])[] = [
  [8560, 1398, 6, 2.6, "#4c8f95"],
  [8528, 1412, 9.5, 2.2, "#c9573a"],
  [9100, 1262, 0.2, 0.8, "#d9a53a"],
  [7460, 1838, 0.2, -1.1, "#4c8f95"],
  [8230, 1390, 0.2, 1.9, "#c9573a"],
  [8620, 1210, 0.2, -0.4, "#6f7f8c"],
];

/** La mer et ses bords : rochers plats, îlot, ponts, rochers mariés, barques, maisons */
export const shoreModel = (west: boolean, far = false): BufferGeometry =>
  lowPoly((b) => {
    if (west) {
      STACKS.forEach((one, k) => stack(b, one, k, far));
    } else {
      const deck = sections(ISLET_DECK, far ? 1 : 2);
      const outline = [
        ...deck.map((one) => one.l),
        ...deck.map((one) => one.r).reverse(),
      ];
      crag(b, outline, -9, 29, TURF);
      BRIDGES.forEach((one) => bridge(b, one, far));
      wedded(b, far);
      altar(b, far);
      if (!far) {
        islet(b);
      }
    }
    const mine = (x: number) => x < 7900 === west;
    REEFS.forEach((one, k) => {
      if (mine(one[0])) {
        reef(b, one, k, far);
      }
    });
    HUTS.filter((one) => mine(one.x)).forEach((one) => hut(b, one, far));
    if (far) {
      return;
    }
    for (const [x, y, z, way, color] of BOATS) {
      if (mine(x)) {
        boat(b, x, y, z, way, color);
      }
    }
    FLOATING.forEach(([x, y], k) => {
      if (mine(x)) {
        const [px, py] = home(x, y, 0);
        b.box([px, py, 0], 5, 5, 1.6, k, WOOD[0]);
        lampBox(b, [px, py, 1.6], 3.4, 4.2, k);
      }
    });
  }, 53);

/** Les rochers mariés : une corde de l'un à l'autre, un tout petit torii sur le grand */
function wedded(b: LowPolyBuilder, far: boolean) {
  WEDDED.forEach((one, k) => reef(b, one, k * 2 + 21, far));
  const [[ax, ay, , at], [bx, by, br, bt]] = WEDDED;
  torii(
    b,
    {
      x: ax,
      y: ay,
      z: at * 0.9,
      way: 0.3,
      half: 6,
      tall: 13,
      post: 0.7,
      lean: 0,
      pitch: 0,
      age: 0,
    },
    0,
    far
  );
  if (!far) {
    rope(
      b,
      home(ax + 15, ay + 4, at * 0.66),
      home(bx - br * 0.4, by, bt * 0.8),
      7,
      1.7
    );
    // (la corde fait le tour de chacun)
    for (const [x, y, r, tall] of WEDDED) {
      const z = tall * 0.72;
      const ring = Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2;
        return home(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, z);
      });
      ring.forEach((p, k) => b.prism(p, ring[(k + 1) % 8], 1.3, 1.3, 5, ROPE));
    }
  }
}

/** Le petit autel, en haut du rocher sacré */
function altar(b: LowPolyBuilder, far: boolean) {
  const at = placed({ ...ALTAR, way: 0 });
  beam(
    b,
    at,
    [
      [-5, -3],
      [5, -3],
    ],
    4.4,
    4.4,
    STONE[1]
  );
  beam(
    b,
    at,
    [
      [-3.6, 1.4],
      [3.6, 1.4],
    ],
    3,
    6,
    CREAM
  );
  roof(b, at, [6.4, 5.8], [2.6, 0.4], 7, 4.6, 1, [REDS[0][0], REDS[0][1]], far);
  if (!far) {
    lampBox(b, at(0, 3.2, 2.2), 2.6, 3.6, 0);
    rope(b, at(-3.4, 3.6, 6.4), at(3.4, 3.6, 6.4), 1.2, 0.5);
  }
}

/** Sur l'îlot : le portique du gong, son muret, deux pins, ses pierres */
function islet(b: LowPolyBuilder) {
  const at = placed({ ...GONG, way: 0 });
  for (const s of [-1, 1]) {
    b.prism(at(s * 13, 0, -3), at(s * 12.4, 0, 25), 1.6, 1.3, 6, REDS[0][0]);
    b.prism(at(s * 13, 0, -3), at(s * 13, 0, 2.6), 2.2, 2, 6, BLACK);
    lampBox(b, at(s * 17, 0, 15), 3, 4.4, 0);
    b.prism(at(s * 17, 0, 19.4), at(s * 17, 0, 21.6), 0.5, 0.5, 4, WOOD[1]);
  }
  beam(
    b,
    at,
    [
      [-21, 23.6],
      [-11, 21.6],
      [11, 21.6],
      [21, 23.6],
    ],
    1.6,
    2.4,
    REDS[0][1],
    TILE
  );
  for (let k = 0; k < 9; k++) {
    const x = 8293 + k * 11.6;
    const [px, py] = home(x, 1242 + 2 * jitter(k, 1, 4), 0);
    b.blob([px, py, GONG.z + 1.5], 4.6, 3.4, pick(ROCK, k));
  }
  bonsai(b, home(8302, 1256, GONG.z), 0.95, 1);
  bonsai(b, home(8384, 1254, GONG.z), 0.8, 4);
}

// ---- Les cloches ----

/** Une cloche de bronze (ou le gong, un disque) ; son crochet à l'origine */
export const bellModel = ({ size, hung }: Bell): BufferGeometry =>
  lowPoly((b) => {
    const bronze = ["#8f7a3e", "#a48c48", "#7d6a35"];
    if (hung === "gong") {
      const r = 4.6 * size;
      const z = -r - 2.4;
      b.prism([0, -0.9, z], [0, 0.9, z], r, r, 14, GOLD, "#c9973a");
      b.prism([0, -1.7, z], [0, 1.7, z], r * 0.34, r * 0.34, 8, "#c9973a");
      for (const s of [-1, 1]) {
        b.prism(
          [s * r * 0.6, 0, 0],
          [s * r * 0.55, 0, z + r * 0.8],
          0.3,
          0.3,
          4,
          ROPE
        );
      }
      return;
    }
    const s = size;
    b.prism([0, 0, -1.6 * s], [0, 0, 0], 0.4 * s, 0.4 * s, 4, ROPE);
    b.prism([0, 0, -3 * s], [0, 0, -1.6 * s], 2 * s, 0.7 * s, 8, bronze[1]);
    b.prism([0, 0, -6.2 * s], [0, 0, -3 * s], 2.4 * s, 2 * s, 8, bronze[0]);
    b.prism([0, 0, -7.2 * s], [0, 0, -6.2 * s], 2.9 * s, 2.4 * s, 8, bronze[2]);
    // (son battant, et le ruban de papier qui prend le vent)
    b.prism([0, 0, -9 * s], [0, 0, -6.6 * s], 0.3 * s, 0.3 * s, 4, WOOD[1]);
    b.tri([-s, 0, -8.6 * s], [s, 0, -8.6 * s], [s, 0, -13 * s], CREAM, true);
    b.tri(
      [-s, 0, -8.6 * s],
      [s, 0, -13 * s],
      [-s, 0, -12.2 * s],
      REDS[0][2],
      true
    );
  }, 59);
/** La hauteur du crochet, au-dessus du sol d'une cloche */
export const hookUp = ({ hung, size, up }: Bell) =>
  hung === "gong" ? 21.6 : up + 3 * size;

// ---- Le monde ----

/** Les gardiens, debout */
export const keepersModel = (): BufferGeometry =>
  lowPoly((b) => {
    for (const { x, y, z, turn, size, look } of KEEPERS) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], turn);
      b.shift(from, x - TORII_HOME.x, TORII_HOME.y - y);
      b.lift(from, z);
    }
  }, 61);
