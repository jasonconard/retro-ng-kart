import type { Vector3 } from "three";
import type { LowPolyBuilder, Vec } from "../world/lowpoly";
import type { FaunaTrack } from "./hub-fauna-track";

/**
 * The island's animals in their biomes (tools/hub/wildlife.py): a squirrel on an oak's
 * trunk, monkeys and a parrot in a jungle tree, an owl on a pine, crocodiles, frogs,
 * flamingos, penguins, scorpions, lizards, reindeer, a hare, an ibex, a fox, a turtle,
 * bats; Gorge rouage's marmots, dipper and falcon; the north mountain's yaks, wolves
 * and golden eagle (tools/hub/alpine_north.py); the north-west heights' snow
 * macaques at their hot springs (tools/hub/highlands_west.py); the open lands' ducks on
 * the guinguette's lake (tools/hub/open_lands.py); the poorest biomes' pigeons by
 * Retro City's benches, fire salamanders by the forge valley's lava and giant snails
 * in the mushroom forest (tools/hub/biome_fauna.py); the mushroom forest's walking
 * treants (tools/hub/treant.py). As the rest of the wildlife (hub-props.ts FAUNA, which takes these in): one
 * low-poly model per type, drawn as instances, moved entirely in its vertex shader;
 * no solid, no AI.
 *
 * Each has its model (its parts marked: WILD_PART), its motion (a motion script: a
 * small C-like language read by tsl/motion-script.ts and turned into TSL, not a
 * shader; see FAUNA) and
 * its track (the same motion here, for the notebook's mirror and pointer: KEEP IN
 * STEP), side by side.
 */

/** A part of a creature's model (hub-props.ts FaunaPart): its member, its mark */
type Part = (member: number, mark: number, draw: () => void) => void;

/** Un modèle réduit (ou grandi) autour de son origine, son mouvement inchangé */
function resized(
  build: (b: LowPolyBuilder, part: Part) => void,
  k: number
): (b: LowPolyBuilder, part: Part) => void {
  return (b, part) => {
    const from = b.vertexCount;
    build(b, part);
    b.resize(from, k);
  };
}

/** A creature type (hub-props.ts FAUNA) */
export interface WildType {
  build: (b: LowPolyBuilder, part: Part) => void;
  motion: string;
  tints: readonly (readonly [number, number, number])[];
  reach: number;
  /**
   * The tree it lives on (its prop at the tree's own place, scale and turn): swaying
   * in the wind as the tree does at its height (SWAY)
   */
  rides?: string;
  /** Drawn within this share of the props' range (a small one: nearer than the rest) */
  range?: number;
}

/**
 * The sizes, one rule: the kart is drawn about 3.5 px high (a seated adult: 3.5 px a
 * metre).
 * The animals of the ground and the water get theirs from their prop's scale
 * (wildlife.py); the ones living on a tree or a lily take their host's scale, so
 * their model is drawn at this many world px per model unit whatever it is (`hubSize`
 * in their motion: this over the instance's scale). A squirrel 1.4 px long and its
 * tail, a monkey 2.5 px from head to feet, an owl 1.8 px high, a parrot 1.6, a frog
 * 1 (bigger than life: seen from a kart)
 */
export const WILD_SIZES = {
  squirrel: 0.42,
  monkey: 0.4,
  owl: 0.4,
  parrot: 0.46,
  frog: 0.42,
} as const;
/** A usual host's scale (a tree of 110 %): the tracks' sizes are worked out for it */
const HOST_SCALE = 1.65;

/** The marks of a model's parts (`hubWing` in the motions): what moves on its own */
const BODY = 0;
const LIMB = 1;
const HEAD = 2;
const TAIL = 3;

const TAU = 6.2831;
const fract = (v: number) => v - Math.floor(v);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** A point turned about z by `a` (into itself) */
const turn = (out: Vector3, a: number) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return out.set(out.x * c - out.y * s, out.x * s + out.y * c, out.z);
};

// ---- Their colors (pale where their tints color them) ----

const FUR = "#d9d2c6";
const FUR_DARK = "#8f857a";
const FUR_PALE = "#f6f1e8";
const DARK = "#2f2a28";
const HORN = "#cdbf9f";
const SCALE = "#7d9a5a";
const SCALE_DARK = "#5c7644";
const SCALE_PALE = "#d9d6a8";
const TOOTH = "#f4f1e4";
const SHELL = "#e6dcc6";
const SHELL_DARK = "#a89c84";
const PINK = "#f6a3b4";
const PINK_DARK = "#e0718c";
const BEAK = "#e8a33a";
const FEATHER = "#eeeae2";
const FEATHER_DARK = "#b9b2a6";
const EYE = "#ffd84a";
const BAT = "#5a5360";
const BAT_WING = "#463f4c";
const BAT_HEAD = "#6b5a66";
const BAT_EYE = "#ffd75e";
const PENGUIN = "#2c3440";

/** A flat quad (two triangles), seen from both sides (`bright`: glowing at night) */
function quad(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  bright = false
) {
  b.tri(p[0], p[1], p[2], color, true, bright);
  b.tri(p[0], p[2], p[3], color, true, bright);
}

// ---- Round shapes (the drawn style, 3f): smooth eggs, open tubes, cones ----

const ICO_T = (1 + Math.sqrt(5)) / 2;
const ICO_N = Math.hypot(1, ICO_T);
const ICO_POINTS: readonly Vec[] = [
  [-1, ICO_T, 0],
  [1, ICO_T, 0],
  [-1, -ICO_T, 0],
  [1, -ICO_T, 0],
  [0, -1, ICO_T],
  [0, 1, ICO_T],
  [0, -1, -ICO_T],
  [0, 1, -ICO_T],
  [ICO_T, 0, -1],
  [ICO_T, 0, 1],
  [-ICO_T, 0, -1],
  [-ICO_T, 0, 1],
];
const ICO_FACES: readonly (readonly [number, number, number])[] = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
];

/**
 * A smooth egg of 20 faces (an icosahedron, its faces ~42° apart: under the drawn
 * style's outlines' threshold), its half sizes along x, y, z; its upper faces `top`
 */
export function egg(
  b: LowPolyBuilder,
  c: Vec,
  rx: number,
  ry: number,
  rz: number,
  color: string,
  top = color,
  bright = false
) {
  const v = ICO_POINTS.map(([x, y, z]): Vec => [
    c[0] + (x / ICO_N) * rx,
    c[1] + (y / ICO_N) * ry,
    c[2] + (z / ICO_N) * rz,
  ]);
  for (const [i, j, k] of ICO_FACES) {
    const up = (ICO_POINTS[i][2] + ICO_POINTS[j][2] + ICO_POINTS[k][2]) / 3;
    b.tri(v[i], v[j], v[k], up > 0.6 * ICO_N ? top : color, false, bright);
  }
}

/**
 * A rounder egg for a big body (48 faces: 8 round, 4 from end to end, its faces 45°
 * apart), its ends along x (lying: a trunk) or z (sitting); its upper faces `top`
 */
export function bigEgg(
  b: LowPolyBuilder,
  c: Vec,
  rx: number,
  ry: number,
  rz: number,
  color: string,
  along: "x" | "z" = "x",
  top = color
) {
  const sides = 8;
  const rows = 4;
  const at = (i: number, k: number): Vec => {
    const p = (i / rows) * Math.PI;
    const t = (k / sides) * TAU;
    const a = Math.cos(p);
    const r = Math.sin(p);
    return along === "x"
      ? [
          c[0] + a * rx,
          c[1] + Math.cos(t) * r * ry,
          c[2] + Math.sin(t) * r * rz,
        ]
      : [
          c[0] + Math.cos(t) * r * rx,
          c[1] + Math.sin(t) * r * ry,
          c[2] + a * rz,
        ];
  };
  // (each face turned outward: convex, its normal away from the centre)
  const face = (p: Vec, q: Vec, w: Vec) => {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [w[0] - p[0], w[1] - p[1], w[2] - p[2]];
    const n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const m = [0, 1, 2].map((d) => (p[d] + q[d] + w[d]) / 3 - c[d]);
    const color2 = m[2] > rz * 0.55 ? top : color;
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0) {
      b.tri(p, q, w, color2);
    } else {
      b.tri(p, w, q, color2);
    }
  };
  for (let k = 0; k < sides; k++) {
    const j = (k + 1) % sides;
    face(at(0, 0), at(1, k), at(1, j));
    face(at(rows, 0), at(rows - 1, j), at(rows - 1, k));
    for (let i = 1; i + 1 < rows; i++) {
      face(at(i, k), at(i + 1, k), at(i + 1, j));
      face(at(i, k), at(i + 1, j), at(i, j));
    }
  }
}

/** A ring of `sides` points round `c`, across the way from `a` to `d` */
function ring(c: Vec, a: Vec, d: Vec, r: number, sides: number): Vec[] {
  const ax = d[0] - a[0];
  const ay = d[1] - a[1];
  const az = d[2] - a[2];
  const length = Math.hypot(ax, ay, az) || 1;
  const n: Vec = [ax / length, ay / length, az / length];
  // (u across the axis, horizontal when it can be; w the third)
  let u: Vec = [-n[1], n[0], 0];
  const lu = Math.hypot(u[0], u[1]);
  u = lu < 1e-3 ? [1, 0, 0] : [u[0] / lu, u[1] / lu, 0];
  const w: Vec = [
    n[1] * u[2] - n[2] * u[1],
    n[2] * u[0] - n[0] * u[2],
    n[0] * u[1] - n[1] * u[0],
  ];
  return Array.from({ length: sides }, (_, k): Vec => {
    const t = ((k + 0.5) / sides) * TAU;
    const cos = Math.cos(t) * r;
    const sin = Math.sin(t) * r;
    return [
      c[0] + u[0] * cos + w[0] * sin,
      c[1] + u[1] * cos + w[1] * sin,
      c[2] + u[2] * cos + w[2] * sin,
    ];
  });
}

/** A limb's sides (its faces 45° apart: hardly a line down it) */
const LIMB_SIDES = 8;

/**
 * A limb, a neck, a tail: a tube through `path` with no lids (its ends inside the
 * body, the head or the ground: no line round them), its radius at each point; a
 * radius of 0 at its end: a point (a horn, a beak). `color`: one, or one a section
 * (a ringed tail, a dark tip: one tube, no crack between its colors)
 */
export function tube(
  b: LowPolyBuilder,
  path: readonly Vec[],
  radii: readonly number[],
  colors: string | readonly string[],
  sides = LIMB_SIDES
) {
  const rings = path.map((c, i) =>
    ring(
      c,
      path[Math.max(0, i - 1)],
      path[Math.min(path.length - 1, i + 1)],
      radii[i],
      sides
    )
  );
  for (let i = 0; i + 1 < path.length; i++) {
    const color = typeof colors === "string" ? colors : colors[i];
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      if (radii[i + 1] === 0) {
        b.tri(rings[i][k], rings[i][j], path[i + 1], color);
        continue;
      }
      b.tri(rings[i][k], rings[i][j], rings[i + 1][j], color);
      b.tri(rings[i][k], rings[i + 1][j], rings[i + 1][k], color);
    }
  }
}

// ---- The squirrel: up and down an oak's trunk ----

/** A squirrel facing +x, its belly on z 0 (the bark): ~4.5 long with its tail */
function squirrel(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: eggs, its paws' tops in its body)
  part(0, BODY, () => {
    bigEgg(b, [0, 0, 0.68], 1.25, 0.56, 0.55, FUR);
    egg(b, [1.6, 0, 0.98], 0.58, 0.48, 0.47, FUR);
    tube(
      b,
      [
        [2.02, 0, 0.9],
        [2.32, 0, 0.84],
      ],
      [0.2, 0],
      DARK,
      6
    );
    for (const y of [-0.35, 0.35]) {
      b.tri([1.2, y, 1.3], [1.7, y, 1.3], [1.4, y * 1.3, 2], FUR_DARK, true);
    }
    for (const x of [-0.8, 0.9]) {
      for (const y of [-1, 1]) {
        tube(
          b,
          [
            [x, 0.25 * y, 0.5],
            [x + 0.1, 0.7 * y, 0.06],
          ],
          [0.17, 0.12],
          FUR_DARK,
          6
        );
      }
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-1.0, 0, 0.75],
        [-1.9, 0, 2.2],
        [-1.65, 0, 2.85],
        [-1.3, 0, 3.3],
      ],
      [0.4, 0.75, 0.6, 0],
      [FUR, FUR_PALE, FUR_PALE]
    );
  });
}

/** Its trunk's radius at the height z (the oak: 2.4 at its foot, 1.6 at 16) */
const OAK_TRUNK = (z: number) => (2.4 - 0.05 * z) * 0.92;

const squirrelClimb = (seed: number, t: number) => {
  const cycle = fract(t * 0.05 + seed);
  const up = smoothstep(0, 0.35, cycle) - smoothstep(0.5, 0.85, cycle);
  const z = 1.5 + 9 * up;
  return { cycle, z, angle: seed * TAU + z * 0.5 };
};

// ---- The monkeys: one climbing a jungle tree's trunk, one swinging under its leaves

/**
 * A monkey hanging by its hands (at -0.9 along x, z 0), its back to +x: its arms up, its
 * head between them, its body, legs and long tail under (~8 from hands to tail)
 */
function monkey(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    for (const y of [-1, 1]) {
      b.prism([-0.9, 0.55 * y, 0], [0.2, 0.85 * y, -2.3], 0.24, 0.3, 4, FUR);
      b.prism([0.2, 0.5 * y, -4.7], [-0.6, 0.9 * y, -6.3], 0.34, 0.24, 4, FUR);
    }
    b.blob([0.15, 0, -1.9], 0.9, 0.9, FUR, 0.08);
    b.box([-0.5, 0, -2.4], 0.5, 1, 0.8, 0, FUR_PALE);
    b.box([0.2, 0, -4.8], 1.3, 1.5, 2.5, 0, FUR);
    b.box([-0.45, 0, -4.5], 0.3, 1, 1.6, 0, FUR_PALE);
  });
  part(k, TAIL, () => {
    b.prism([0.8, 0, -4.6], [1.7, 0, -6.8], 0.24, 0.18, 4, FUR_DARK);
    b.prism([1.7, 0, -6.8], [1.1, 0, -7.7], 0.18, 0.12, 4, FUR_DARK);
  });
}

/** The swinging one's branch (under the jungle tree's side leaves), its turn */
const MONKEY_BRANCH = [7, 3, 21] as const;
const MONKEY_TURN = 1.2;
/** Its middle under its hands (model units of its tree) */
const MONKEY_MIDDLE = (3.6 * WILD_SIZES.monkey) / HOST_SCALE;

const monkeyClimb = (seed: number, t: number) => {
  const cycle = fract(t * 0.04 + seed);
  const up = smoothstep(0.05, 0.4, cycle) - smoothstep(0.55, 0.9, cycle);
  const z = 9 + 9 * up;
  return { z, angle: seed * TAU + 2, radius: 3.4 - z / 26 };
};

// ---- The crocodile: half under the water, gliding round, its jaws opening ----

/** A crocodile facing +x, the water at z 0: ~16 long */
function crocodile(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: a long egg, a darker one along its back for
  // its scutes, its jaws flat eggs, its tail a tube to a point)
  part(0, BODY, () => {
    bigEgg(b, [-1, 0, -0.1], 3.6, 1.3, 0.8, SCALE);
    egg(b, [-1.1, 0, 0.42], 2.9, 0.62, 0.32, SCALE_DARK);
    // (its lower jaw)
    egg(b, [4.2, 0, -0.2], 2.1, 0.9, 0.45, SCALE_PALE);
  });
  part(0, HEAD, () => {
    egg(b, [4.4, 0, 0.55], 1.95, 0.85, 0.38, SCALE);
    for (const y of [-0.6, 0.6]) {
      egg(b, [2.9, y, 1.0], 0.32, 0.26, 0.24, SCALE_DARK);
      for (const x of [3.6, 4.6, 5.6]) {
        b.tri(
          [x, y * 1.3, 0.25],
          [x + 0.5, y * 1.3, 0.25],
          [x + 0.25, y * 1.3, -0.2],
          TOOTH,
          true
        );
      }
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-4.2, 0, -0.1],
        [-6.8, 0, -0.15],
        [-9.6, 0, -0.2],
      ],
      [1.0, 0.55, 0],
      SCALE_DARK
    );
  });
}

// ---- The scorpion: stepping sideways, its tail up ----

/** A scorpion facing +x: its claws ahead, six legs, its tail arched over its back */
function scorpion(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: its body an egg, its legs, arms and tail tubes)
  part(0, BODY, () => {
    bigEgg(b, [0, 0, 0.9], 1.45, 0.78, 0.4, SHELL);
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [1.1, 0.5 * y, 0.9],
          [2.7, 1.55 * y, 0.8],
        ],
        [0.24, 0.2],
        SHELL,
        6
      );
      egg(b, [3.2, 1.6 * y, 0.78], 0.72, 0.42, 0.33, SHELL_DARK);
    }
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      for (const x of [-0.9, 0, 0.9]) {
        tube(
          b,
          [
            [x, 0.55 * y, 0.9],
            [x * 1.3, 2.1 * y, 0],
          ],
          [0.15, 0.1],
          SHELL_DARK,
          6
        );
      }
    }
  });
  part(0, HEAD, () => {
    tube(
      b,
      [
        [-1.2, 0, 0.9],
        [-2.6, 0, 1.9],
        [-2.4, 0, 3.3],
        [-1.2, 0, 3.8],
        [-0.5, 0, 3.2],
      ],
      [0.36, 0.32, 0.27, 0.22, 0],
      [SHELL, SHELL, SHELL, SHELL_DARK],
      6
    );
  });
}

const scorpionStep = (seed: number, t: number) =>
  smoothstep(-0.6, 0.6, Math.sin(t * 0.4 + seed * TAU)) * 6 - 3;

// ---- The reindeer: a herd of three grazing, raising their heads ----

/** A reindeer facing +x (~9.5 long, 12 high with its antlers), its hooves in the snow */
function reindeer(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body)
  part(k, BODY, () => {
    for (const x of [-2.2, 2.2]) {
      for (const y of [-0.7, 0.7]) {
        tube(
          b,
          [
            [x, y, 4],
            [x, y, -1.3],
          ],
          [0.3, 0.22],
          FUR_DARK
        );
      }
    }
    bigEgg(b, [0, 0, 4.55], 3.3, 1.25, 1.35, FUR);
    egg(b, [2.6, 0, 4.4], 0.95, 1.05, 1.3, FUR_PALE);
    egg(b, [-3.25, 0, 5.1], 0.45, 0.45, 0.55, FUR_PALE);
  });
  part(k, HEAD, () => {
    tube(
      b,
      [
        [2.8, 0, 5],
        [4.4, 0, 7.4],
      ],
      [0.85, 0.6],
      FUR_PALE
    );
    egg(b, [5, 0, 7.4], 1.15, 0.65, 0.65, FUR);
    egg(b, [6.15, 0, 7.3], 0.32, 0.42, 0.36, DARK);
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [4.6, 0.4 * y, 7.8],
          [4, 1.6 * y, 10.6],
          [3.1, 2.2 * y, 12],
        ],
        [0.2, 0.15, 0],
        HORN,
        4
      );
      tube(
        b,
        [
          [4.15, 1.4 * y, 9.9],
          [5.3, 1.8 * y, 11.2],
        ],
        [0.13, 0],
        HORN,
        4
      );
    }
  });
}

/** Member k of the herd: where it stands (a row along x), the way it faces */
const deerSpot = (k: number, seed: number) => ({
  x: (k - 1) * 6,
  y: (k === 1 ? 2.6 : -1.9) + Math.sin(seed * 40 + k) * 0.4,
  heading:
    (fract(seed * 7.3 + k * 0.37) > 0.5 ? 0 : Math.PI) +
    (fract(seed * 13.1 + k * 0.71) - 0.5) * 0.7,
});

// ---- The fox: trotting round, slowing down to sniff ----

/** A fox's colors: its coat, its pale chest and muzzle, its dark ears, nose, legs, its brush */
export interface FoxCoat {
  coat: string;
  pale: string;
  dark: string;
  brush: string;
}

/** The red fox's (the woods' and the meadows') */
const RED_FOX: FoxCoat = {
  coat: "#e0843a",
  pale: FUR_PALE,
  dark: DARK,
  brush: "#d6742e",
};

/**
 * A fox facing +x: ~9 long with its brush (`coat`: its colors, the red fox's; the
 * white fox of the shrine's, hub-rare-fox.ts)
 */
export function fox(b: LowPolyBuilder, part: Part, coat: FoxCoat = RED_FOX) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body, its muzzle
  // and brush tubes to a point, their tips darker or paler)
  part(0, BODY, () => {
    bigEgg(b, [0, 0, 2.15], 2.3, 0.75, 0.75, coat.coat);
    egg(b, [2.0, 0, 2.1], 0.6, 0.62, 0.75, coat.pale);
    egg(b, [2.9, 0, 2.85], 0.78, 0.74, 0.66, coat.coat);
    tube(
      b,
      [
        [3.35, 0, 2.75],
        [4.3, 0, 2.58],
        [4.85, 0, 2.5],
      ],
      [0.42, 0.2, 0],
      [coat.pale, coat.dark]
    );
    for (const y of [-0.45, 0.45]) {
      b.tri([2.5, y, 3.4], [3.1, y, 3.4], [2.8, y * 1.2, 4.5], coat.dark, true);
    }
  });
  part(0, LIMB, () => {
    for (const x of [-1.5, 1.5]) {
      for (const y of [-0.36, 0.36]) {
        tube(
          b,
          [
            [x, y, 1.9],
            [x, y, -0.3],
          ],
          [0.24, 0.19],
          coat.dark
        );
      }
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-1.9, 0, 2.2],
        [-3.2, 0, 2.6],
        [-4.3, 0, 2.8],
        [-4.9, 0, 2.95],
        [-5.35, 0, 3],
      ],
      [0.35, 0.8, 0.66, 0.42, 0],
      [coat.brush, coat.brush, coat.pale, coat.pale]
    );
  });
}

const foxPlace = (seed: number, t: number) => {
  const dir = seed > 0.5 ? 1 : -1;
  const u = t * 0.28 + seed * TAU;
  return dir * (u + 0.85 * Math.sin(u));
};

// ---- The owl: on a pine's top at night, turning its head, a short flight ----

/** The pine's top (its last tier's tip) */
const PINE_TOP = 27.4;

/** An owl facing +x, perched on the origin: ~4 high, its wings spread along y */
function owl(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    b.blob([0, 0, 1.5], 1.15, 1.5, FEATHER, 0.08);
    b.tri(
      [-0.6, -0.5, 0.6],
      [-0.6, 0.5, 0.6],
      [-1.7, 0, -0.3],
      FEATHER_DARK,
      true
    );
  });
  part(0, HEAD, () => {
    b.blob([0.1, 0, 3.2], 1.05, 0.9, FEATHER, 0.06);
    for (const y of [-1, 1]) {
      // (its eyes: lit in the dark)
      b.tri(
        [1.02, 0.12 * y, 3.3],
        [1.02, 0.72 * y, 3.3],
        [0.95, 0.42 * y, 3.75],
        EYE,
        true,
        true
      );
      b.tri(
        [1.02, 0.12 * y, 3.3],
        [1.02, 0.72 * y, 3.3],
        [0.95, 0.42 * y, 2.9],
        EYE,
        true,
        true
      );
      b.tri(
        [0.2, 0.5 * y, 3.9],
        [0.5, 0.95 * y, 3.8],
        [0.3, 0.9 * y, 4.6],
        FEATHER_DARK,
        true
      );
    }
    b.tri([1.1, -0.15, 3.1], [1.1, 0.15, 3.1], [1.35, 0, 2.75], BEAK, true);
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [0.7, 0.9 * y, 2.7],
        [-0.8, 0.9 * y, 2.6],
        [0, 2.1 * y, 2.65],
        FEATHER_DARK,
        true
      );
      b.tri(
        [0, 2.1 * y, 2.65],
        [-0.8, 0.9 * y, 2.6],
        [-0.7, 2.9 * y, 2.6],
        FEATHER,
        true
      );
    }
  });
}

const owlFlight = (seed: number, t: number) => {
  const cycle = fract(t * 0.05 + seed * 7);
  return smoothstep(0.78, 0.82, cycle) * (1 - smoothstep(0.95, 0.99, cycle));
};

// ---- The frog: on its water lily, leaping on the spot ----

/** A frog facing +x, sitting on the origin: ~2.4 long */
function frog(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body)
  part(0, BODY, () => {
    egg(b, [0, 0, 0.7], 1.05, 1.0, 0.7, "#8fc04a");
    egg(b, [0.85, 0, 0.85], 0.55, 0.62, 0.32, "#8fc04a");
    for (const y of [-0.45, 0.45]) {
      egg(b, [0.95, y, 1.28], 0.21, 0.2, 0.21, FUR_PALE);
      b.tri(
        [1.17, y - 0.08, 1.24],
        [1.17, y + 0.08, 1.24],
        [1.17, y, 1.4],
        DARK,
        true
      );
    }
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [-0.5, 0.6 * y, 0.65],
          [0.4, 1.35 * y, 0.05],
        ],
        [0.3, 0.2],
        "#6f9c38"
      );
    }
  });
}

const frogLeap = (seed: number, t: number) =>
  clamp01(fract(t * 0.13 + seed * 5) / 0.1);

// ---- The flamingos: three wading, their necks dipping to the water ----

/** A flamingo facing +x, the water at z 0 (its legs through it): ~9 high */
function flamingo(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: a smooth body, its neck in one tube)
  part(k, BODY, () => {
    tube(
      b,
      [
        [0, -0.35, 3.9],
        [0, -0.35, -1.6],
      ],
      [0.14, 0.12],
      PINK_DARK
    );
    bigEgg(b, [-0.2, 0, 4], 1.5, 1, 1, PINK);
    b.tri([-1.2, -0.5, 4.4], [-1.2, 0.5, 4.4], [-2.6, 0, 3.6], PINK_DARK, true);
  });
  // (its other leg: one of them folds it up)
  part(k, LIMB, () => {
    tube(
      b,
      [
        [0, 0.35, 3.9],
        [0, 0.35, -1.6],
      ],
      [0.14, 0.12],
      PINK_DARK
    );
  });
  part(k, HEAD, () => {
    tube(
      b,
      [
        [0.9, 0, 4.2],
        [1.9, 0, 6.6],
        [1.75, 0, 7.9],
      ],
      [0.34, 0.24, 0.24],
      PINK
    );
    egg(b, [2, 0, 8.05], 0.55, 0.34, 0.36, PINK);
    tube(
      b,
      [
        [2.35, 0, 8.15],
        [2.75, 0, 7.95],
        [3.2, 0, 7.45],
      ],
      [0.22, 0.15, 0],
      FUR_PALE,
      4
    );
  });
}

/** Member k of the flock: where it stands (a ring), the way it faces */
const flamingoSpot = (k: number, seed: number) => {
  const a = k * 2.094 + seed * TAU;
  return {
    x: Math.cos(a) * 4.5,
    y: Math.sin(a) * 4.5,
    heading: seed * 12 + k * 2.3,
  };
};

// ---- The turtle: crawling round slowly on the sand ----

/** A turtle facing +x: its shell ~4.4 long, its head and flippers out */
function turtle(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: its shell a big egg over its paler plastron's)
  part(0, BODY, () => {
    egg(b, [0, 0, 0.42], 1.95, 1.55, 0.45, "#d8cfa4");
    bigEgg(b, [0, 0, 0.85], 2.1, 1.7, 0.85, "#7fa35c");
    tube(
      b,
      [
        [-1.7, 0, 0.45],
        [-2.7, 0, 0.3],
      ],
      [0.25, 0],
      "#a9b584",
      6
    );
  });
  part(0, HEAD, () => {
    egg(b, [2.45, 0, 0.9], 0.72, 0.45, 0.4, "#a9b584");
  });
  part(0, LIMB, () => {
    // (its flippers flat, seen from both sides: no line across them)
    for (const y of [-1, 1]) {
      b.tri(
        [1.2, 1.3 * y, 0.45],
        [2.6, 2.9 * y, 0.15],
        [0.9, 2.4 * y, 0.15],
        "#a9b584",
        true
      );
      b.tri(
        [-1.3, 1.2 * y, 0.45],
        [-2.4, 2.2 * y, 0.15],
        [-1.6, 0.8 * y, 0.3],
        "#a9b584",
        true
      );
    }
  });
}

// ---- The lizard: still on its stone, then a dash ----

/** A lizard facing +x: ~6.5 long with its tail */
function lizard(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: eggs, a dark stripe for its crest, tubes)
  part(0, BODY, () => {
    bigEgg(b, [0, 0, 0.55], 1.4, 0.45, 0.3, SHELL);
    egg(b, [1.75, 0, 0.6], 0.6, 0.38, 0.27, SHELL);
    egg(b, [-0.1, 0, 0.76], 1.1, 0.2, 0.12, SHELL_DARK);
  });
  part(0, LIMB, () => {
    for (const x of [-0.9, 0.9]) {
      for (const y of [-1, 1]) {
        tube(
          b,
          [
            [x, 0.25 * y, 0.5],
            [x + 0.3, 1.35 * y, 0],
          ],
          [0.15, 0.1],
          SHELL_DARK,
          6
        );
      }
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-1.2, 0, 0.55],
        [-2.6, 0, 0.4],
        [-4.3, 0, 0.2],
      ],
      [0.3, 0.18, 0],
      SHELL_DARK
    );
  });
}

/** Its dashes along x: where from, where to, how far along (0..1) */
const lizardDash = (seed: number, t: number) => {
  const cycle = t * 0.15 + seed * 4;
  const n = Math.floor(cycle);
  return {
    from: Math.sin((n - 1) * 2.4 + seed * TAU) * 4.5,
    to: Math.sin(n * 2.4 + seed * TAU) * 4.5,
    along: smoothstep(0, 0.07, cycle - n),
  };
};

// ---- The ibex: on its rock, two hops and a half turn now and then ----

/** An ibex facing +x (~6.5 long, 9 high): its long horns curving back */
function ibex(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body)
  part(0, BODY, () => {
    for (const x of [-1.5, 1.5]) {
      for (const y of [-0.42, 0.42]) {
        tube(
          b,
          [
            [x, y, 3.1],
            [x, y, -1.2],
          ],
          [0.32, 0.22],
          FUR_DARK
        );
      }
    }
    bigEgg(b, [0, 0, 3.45], 2.45, 0.95, 1.05, FUR);
    egg(b, [-2.4, 0, 4.15], 0.32, 0.3, 0.4, FUR_DARK);
  });
  part(0, HEAD, () => {
    tube(
      b,
      [
        [2, 0, 4],
        [3, 0, 5.8],
      ],
      [0.62, 0.48],
      FUR
    );
    egg(b, [3.5, 0, 6.0], 0.9, 0.5, 0.52, FUR);
    b.tri([3.7, 0, 5.6], [4.2, 0, 5.6], [3.9, 0, 4.5], FUR_DARK, true);
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [3.2, 0.3 * y, 6.3],
          [2.4, 0.6 * y, 8.5],
          [0.9, 0.8 * y, 9],
        ],
        [0.24, 0.19, 0],
        HORN,
        6
      );
    }
  });
}

const ibexHop = (seed: number, t: number) => {
  const cycle = t * 0.09 + seed * 3;
  const hop = clamp01(fract(cycle) / 0.12);
  return {
    hop: hop < 1 ? Math.abs(Math.sin(hop * TAU)) : 0,
    heading: (Math.floor(cycle) + smoothstep(0, 1, hop)) * Math.PI,
  };
};

// ---- The hare: bounding along the slope, then sitting up ----

/** A hare facing +x: ~3.6 long, its ears up */
function hare(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: eggs, its feet's tops in its body)
  part(0, BODY, () => {
    bigEgg(b, [-0.1, 0, 1.15], 1.4, 0.66, 0.62, FEATHER);
    egg(b, [-0.7, 0, 1.3], 0.72, 0.72, 0.7, FEATHER);
    egg(b, [1.5, 0, 1.68], 0.6, 0.47, 0.46, FEATHER);
    egg(b, [-1.5, 0, 1.4], 0.3, 0.3, 0.3, FUR_PALE);
    for (const y of [-0.24, 0.24]) {
      tube(
        b,
        [
          [1.25, y, 1.9],
          [1.25, y * 1.1, 3.4],
          [1.25, y * 1.15, 3.95],
        ],
        [0.15, 0.15, 0],
        [FEATHER, DARK],
        6
      );
    }
  });
  part(0, LIMB, () => {
    for (const y of [-0.45, 0.45]) {
      egg(b, [-0.8, y, 0.3], 0.75, 0.22, 0.3, FEATHER_DARK);
      tube(
        b,
        [
          [1.1, y * 0.8, 1.0],
          [1.1, y, 0],
        ],
        [0.17, 0.14],
        FEATHER_DARK
      );
    }
  });
}

/** Its runs along x (from one end to the other, then a rest), its hops */
const hareRun = (seed: number, t: number) => {
  const cycle = t * 0.07 + seed * 3;
  const part = fract(cycle);
  const way = Math.floor(cycle) % 2 === 0 ? 1 : -1;
  const run = clamp01(part / 0.45);
  return {
    x: way * 6 * (2 * smoothstep(0, 1, run) - 1),
    hop: Math.abs(Math.sin(t * 6)) * Math.sin(run * Math.PI),
  };
};

// ---- The parrot: on a jungle tree's top, a loop round it now and then ----

/** The jungle tree's top (its crown's highest facets) */
const JUNGLE_TOP = 36;

/** A parrot facing +x, perched on the origin: ~3.4 high, a long tail */
function parrot(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    b.blob([-0.2, 0, 1.3], 0.85, 1.2, FEATHER, 0.06);
    b.blob([0.3, 0, 2.7], 0.72, 0.66, FEATHER, 0.05);
    b.box([0.85, 0, 2.55], 0.25, 0.6, 0.5, 0, FUR_PALE);
    b.prism([0.85, 0, 2.75], [1.6, 0, 2.2], 0.34, 0.04, 3, DARK);
    for (const y of [-0.3, 0.3]) {
      b.tri(
        [-0.5, 0, 1],
        [-0.7, y * 2, 0.6],
        [-3.4, y, -0.4],
        FEATHER_DARK,
        true
      );
    }
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [0.6, 0.7 * y, 2.1],
        [-1, 0.7 * y, 1.9],
        [-0.2, 2 * y, 2],
        FEATHER_DARK,
        true
      );
      b.tri(
        [-0.2, 2 * y, 2],
        [-1, 0.7 * y, 1.9],
        [-0.9, 2.8 * y, 1.95],
        "#f4e7a0",
        true
      );
    }
  });
}

/** Its loop: how far along (0..1, 1 perched), flying or not */
const parrotLoop = (seed: number, t: number) => {
  const u = clamp01(fract(t * 0.06 + seed * 3) / 0.3);
  return { u, angle: TAU * smoothstep(0, 1, u) };
};

// ---- The bats: four fluttering over the wastes at night ----

/** A bat's wing, from its wrist: its tip, then its scalloped edge back to the body */
const BAT_WRIST: Vec = [0.75, 1.2, 0];
const BAT_EDGE: readonly Vec[] = [
  [0.15, 2.6, 0],
  [-0.05, 2, 0],
  [-0.6, 1.75, 0],
  [-0.25, 1.2, 0],
  [-0.85, 0.95, 0],
  [-0.4, 0.55, 0],
  [-0.55, 0.2, 0],
  [0.55, 0.2, 0],
];

/**
 * A bat facing +x: a round furry body, a head with its tall ears, its two bright eyes,
 * two scalloped wings (~5 across)
 */
function bat(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    egg(b, [-0.05, 0, 0], 0.7, 0.36, 0.36, BAT);
    egg(b, [0.68, 0, 0.14], 0.38, 0.36, 0.34, BAT_HEAD);
    for (const y of [-1, 1]) {
      b.tri(
        [0.72, 0.06 * y, 0.4],
        [0.6, 0.34 * y, 0.3],
        [0.62, 0.36 * y, 0.98],
        BAT_WING,
        true
      );
      b.tri(
        [1.03, 0.07 * y, 0.2],
        [0.96, 0.24 * y, 0.2],
        [0.98, 0.17 * y, 0.36],
        BAT_EYE,
        true,
        true
      );
    }
  });
  part(k, LIMB, () => {
    for (const y of [-1, 1]) {
      const at = ([x, along]: Vec): Vec => [x, along * y, 0];
      for (let i = 0; i + 1 < BAT_EDGE.length; i++) {
        b.tri(
          at(BAT_WRIST),
          at(BAT_EDGE[i]),
          at(BAT_EDGE[i + 1]),
          BAT_WING,
          true
        );
      }
    }
  });
}

/**
 * The mine's bats (Gorge rouage's « Mine de la Veine rousse », tools/hub/gorge_mine.py
 * COLONIES): the same species, their prop's hue CAVE_BAT_HUE or more (its tint the
 * hue's parity, as the others'). Four to a prop, hung head down from the roof at
 * their roost (CAVE_ROOST, px from the prop's foot along its x and y); scared off by a
 * kart coming near (hub-mine-bats.ts: the moment, uCaveBats), they fly in a cloud
 * within their box, then back to their roost after CAVE_FLIGHT s. Per hue (from
 * CAVE_BAT_HUE): the roof over the foot, the box's half (along x, across y) and its
 * floor and top over the foot (px): the trunk's end (a gallery), the vein room
 */
export const CAVE_BAT_HUE = 2;
export const CAVE_BATS = [
  {
    roof: 33,
    box: [22, 14],
    low: 11,
    high: 27,
    hall: { along: [-64, 12], across: 24, z: [8, 26] },
  },
  {
    roof: 45,
    box: [16, 26],
    low: 12,
    high: 37,
    hall: { along: [-22, 22], across: 40, z: [10, 36] },
  },
] as const;
/**
 * The discovery's mirror on a cloud (hub-mirror.ts): the cloud's radius it frames at
 * most (px: a short view, the gallery is narrow). Per hue, CAVE_BATS' `hall`: where
 * its camera may stand (px from the colony's foot, along x and across y as the box,
 * and over its floor): in the gallery or the room, off its walls, their lanterns and
 * timber, under the beams, on the kart's side (the trunk's end is caved in)
 */
export const CAVE_CLOUD = 9;
/** s: a colony's flight, from its taking off to its last member hung again */
export const CAVE_FLIGHT = 7;
/** px: the roost of each of the four (along x, across y) */
export const CAVE_ROOST = [
  [-6.5, -2.5],
  [-1.5, 3],
  [3, -3.5],
  [7, 2],
] as const;
/** The colonies scared at once at most (the uniform's slots) */
export const CAVE_SLOTS = 4;

/** Is a prop of this type and hue one of the mine's bats */
export const isCaveBat = (type: string, hue: number | undefined) =>
  type === "bat" && (hue ?? 0) >= CAVE_BAT_HUE;

/** A number written into a motion script (a float) */
const num = (v: number) => v.toFixed(3);
const caveBat = (hue: number) =>
  CAVE_BATS[Math.min(CAVE_BATS.length - 1, Math.max(0, hue - CAVE_BAT_HUE))];

/**
 * A mine's bats (model units, its prop's `scale` px each), for the notebook's mirror
 * (hub-fauna-track.ts): hung at their roost, or flying when `flight` tells the hub's
 * clock and the colony's flight so far (s; null: hung): CAVE_BAT_MOTION's own places
 * (KEEP IN STEP), the mirror framing the cloud (its middle) from within its gallery
 */
export function caveBatTrack(
  hue: number,
  scale: number,
  flight?: () => readonly [now: number, since: number] | null
): FaunaTrack {
  const { roof, box, low, high, hall } = caveBat(hue);
  const s = scale || 1;
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return {
    members: 4,
    radius: 2.4,
    cloud: CAVE_CLOUD,
    hall,
    at: (k, seed, _t, _night, out) => {
      const [x, y] = CAVE_ROOST[k % CAVE_ROOST.length];
      const hang = [x, y, roof - 0.7 * s];
      const now = flight?.() ?? null;
      if (!now) {
        out.set(hang[0] / s, hang[1] / s, hang[2] / s);
        return true;
      }
      const [time, since] = now;
      const e = since - k * 0.18;
      const f =
        smooth(0, 0.6, e) * (1 - smooth(CAVE_FLIGHT - 1.8, CAVE_FLIGHT, e));
      const u = time * 2.3 + k * 1.9 + seed * 6.2831;
      const v = time * 1.7 + k * 2.7 + seed * 3.1;
      const w = time * 5.3 + k * 4.1;
      const fly = [
        (0.78 * Math.sin(u) + 0.22 * Math.sin(w)) * box[0],
        (0.78 * Math.cos(v) + 0.22 * Math.cos(w * 1.3)) * box[1],
        low +
          (high - low) *
            (0.5 +
              0.5 *
                (0.7 * Math.sin(time * 1.9 + k * 1.3) +
                  0.3 * Math.sin(w * 1.7))),
      ];
      out.set(
        (hang[0] + (fly[0] - hang[0]) * f) / s,
        (hang[1] + (fly[1] - hang[1]) * f) / s,
        (hang[2] + (fly[2] - hang[2]) * f) / s
      );
      return true;
    },
  };
}

/** A mine's bat (its motion: hubHue over CAVE_BAT_HUE): hung, or flying when scared */
const CAVE_BAT_MOTION = /* motion */ `
      float hubPx = max(length(hubModel[0].xyz), 1e-3);
      float hubRoom = step(${num(CAVE_BAT_HUE + 0.5)}, hubHue);
      float hubRoof = mix(${num(CAVE_BATS[0].roof)}, ${num(CAVE_BATS[1].roof)}, hubRoom);
      vec2 hubBox = mix(vec2(${CAVE_BATS[0].box.map(num).join(", ")}),
        vec2(${CAVE_BATS[1].box.map(num).join(", ")}), hubRoom);
      vec2 hubSpan = mix(vec2(${num(CAVE_BATS[0].low)}, ${num(CAVE_BATS[0].high)}),
        vec2(${num(CAVE_BATS[1].low)}, ${num(CAVE_BATS[1].high)}), hubRoom);
      int hubI = int(hubK + 0.5);
      vec2 hubRoost = vec2(
        vec4(${CAVE_ROOST.map(([x]) => num(x)).join(", ")})[hubI],
        vec4(${CAVE_ROOST.map(([, y]) => num(y)).join(", ")})[hubI]);
      // (scared: how long since, its colony's slot found by its foot; none: hung)
      float hubE = 1.0e4;
      for (int i = 0; i < ${CAVE_SLOTS}; i++) {
        vec4 hubC = uCaveBats[i];
        if (hubC.w > 0.5 && distance(hubC.xy, hubFoot.xy) < 1.5) {
          hubE = mod(uHubTime - hubC.z + 3600.0, 3600.0);
        }
      }
      hubE -= hubK * 0.18;
      float hubF = smoothstep(0.0, 0.6, hubE)
        * (1.0 - smoothstep(${num(CAVE_FLIGHT - 1.8)}, ${num(CAVE_FLIGHT)}, hubE));
      // (its flight: fast wandering loops within the box, never out of it)
      float hubU = uHubTime * 2.3 + hubK * 1.9 + hubSeed * 6.2831;
      float hubV = uHubTime * 1.7 + hubK * 2.7 + hubSeed * 3.1;
      float hubW = uHubTime * 5.3 + hubK * 4.1;
      vec3 hubFly = vec3(
        (0.78 * sin(hubU) + 0.22 * sin(hubW)) * hubBox.x,
        (0.78 * cos(hubV) + 0.22 * cos(hubW * 1.3)) * hubBox.y,
        mix(hubSpan.x, hubSpan.y, 0.5 + 0.5 * (0.7 * sin(uHubTime * 1.9 + hubK * 1.3)
          + 0.3 * sin(hubW * 1.7))));
      vec2 hubGo = vec2(
        (1.79 * cos(hubU) + 1.17 * cos(hubW)) * hubBox.x,
        -(1.33 * sin(hubV) + 1.52 * sin(hubW * 1.3)) * hubBox.y);
      vec3 hubHang = vec3(hubRoost, hubRoof - 0.7 * hubPx);
      vec3 hubAt = mix(hubHang, hubFly, hubF) / hubPx;
      // (hung: its wings folded along it, head down, its feet at the roof)
      vec3 hubFolded = transformed;
      hubFolded.y *= mix(1.0, 0.4, hubIs(1.0));
      hubFolded = hubPitch(hubFolded, -1.5708);
      vec3 hubFlying = hubTurn(hubFlap(transformed, hubIs(1.0),
        0.2 + 0.9 * sin(uHubTime * 22.0 + hubK * 2.0)), atan(hubGo.y, hubGo.x));
      hubP = hubAt + mix(hubFolded, hubFlying, smoothstep(0.05, 0.4, hubF));`;

const batPlace = (k: number, seed: number, t: number, out: Vector3) => {
  const u = t * 1.1 + k * 2.1 + seed * TAU;
  const v = t * 0.8 + k * 1.3 + seed * 3.7;
  const w = t * 2.9 + k * 4.1;
  return out.set(
    Math.sin(u) * 13 + Math.sin(w) * 3,
    Math.cos(v) * 13 + Math.cos(w * 1.3) * 3,
    14 + 4 * Math.sin(t * 1.3 + k * 0.9) + 1.5 * Math.sin(w * 1.7)
  );
};

// ---- The penguins: three waddling in a line on the ice ----

/** A penguin facing +x, standing on the origin: ~4.7 high */
function penguin(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: smooth eggs, its head too)
  part(k, BODY, () => {
    bigEgg(b, [0, 0, 1.95], 1.2, 1.2, 1.9, PENGUIN, "z");
    egg(b, [0.4, 0, 1.75], 0.95, 0.95, 1.5, FUR_PALE);
    egg(b, [0.05, 0, 3.95], 0.72, 0.66, 0.66, PENGUIN);
    tube(
      b,
      [
        [0.55, 0, 4.05],
        [1.5, 0, 3.9],
      ],
      [0.26, 0],
      BEAK,
      4
    );
    for (const y of [-0.5, 0.5]) {
      b.box([0.45, y, 0], 0.9, 0.5, 0.2, 0, BEAK);
    }
  });
  part(k, LIMB, () => {
    for (const y of [-1, 1]) {
      quad(
        b,
        [
          [0.3, 1.1 * y, 3.1],
          [-0.5, 1.1 * y, 3.1],
          [-0.5, 1.25 * y, 1.2],
          [0.3, 1.25 * y, 1.2],
        ],
        PENGUIN
      );
    }
  });
}

const penguinAngle = (k: number, seed: number, t: number) =>
  (seed > 0.5 ? 1 : -1) * (t * 0.1 - k * 0.55) + seed * TAU;

// ---- Gorge rouage's animals (tools/hub/gorge_places.py) ----

const MARMOT = "#a07a52";
const MARMOT_DARK = "#6e5236";
const MARMOT_PALE = "#dcc6a2";
const EARTH = "#7a5a3e";
const DIPPER = "#4a3a30";
const STONE = "#8c857a";
const FALCON = "#c8743e";
const FALCON_DARK = "#7a4024";
const FALCON_PALE = "#f0dcb4";

/**
 * A marmot on all fours facing +x (~5.4 long with its tail, its hips at x -1.4): the
 * first of the pair stands up on them (pitched up round MARMOT_HIP), the second runs
 */
function marmot(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body)
  part(k, BODY, () => {
    bigEgg(b, [0, 0, 1.2], 1.75, 1.05, 1.1, MARMOT);
    egg(b, [0.55, 0, 0.75], 1.05, 0.8, 0.65, MARMOT_PALE);
    for (const x of [-1.1, 1.1]) {
      for (const y of [-0.62, 0.62]) {
        tube(
          b,
          [
            [x, y, 0.8],
            [x, y, -0.05],
          ],
          [0.3, 0.25],
          MARMOT_DARK
        );
      }
    }
  });
  part(k, HEAD, () => {
    egg(b, [2.1, 0, 1.7], 0.85, 0.75, 0.72, MARMOT);
    egg(b, [2.8, 0, 1.5], 0.36, 0.4, 0.3, MARMOT_PALE);
    b.box([3.12, 0, 1.62], 0.16, 0.26, 0.2, 0, DARK);
    for (const y of [-0.45, 0.45]) {
      egg(b, [1.95, y, 2.3], 0.16, 0.12, 0.18, MARMOT_DARK);
      b.box([2.55, y * 0.75, 1.95], 0.12, 0.2, 0.2, 0, DARK);
    }
  });
  part(k, TAIL, () => {
    tube(
      b,
      [
        [-1.4, 0, 1.1],
        [-2.4, 0, 0.6],
        [-2.75, 0, 0.45],
      ],
      [0.38, 0.26, 0],
      MARMOT_DARK
    );
  });
}

/** Its burrow's mound (a third member, still): earth round a dark hole */
function burrow(b: LowPolyBuilder, part: Part) {
  part(2, BODY, () => {
    b.blob([0, 0, -0.7], 2.6, 1.2, EARTH, 0.3);
    b.box([0.2, 0, 0.45], 1.6, 1.6, 0.06, 0, DARK);
  });
}

/** Numbers written into a motion script (floats) */
const numList = (values: readonly number[]) =>
  values.map((v) => v.toFixed(2)).join(", ");

/** The sentinel's hips (pitched up round them), its place by the burrow */
const MARMOT_HIP = [-1.4, 0, 0.3] as const;
const MARMOT_WATCH = [-2.4, 2.6] as const;
/** The forager's grazing spot (along x from the burrow) */
const MARMOT_FIELD = 7;

/** The forager's cycle: where along x (0: the burrow), how far down in it */
const marmotRun = (seed: number, t: number) => {
  const c = fract(t * 0.05 + seed * 3);
  const home = smoothstep(0.42, 0.5, c) * (1 - smoothstep(0.88, 0.96, c));
  const down =
    smoothstep(0.5, 0.54, c) * (1 - smoothstep(0.62, 0.68, c)) * 4.2 +
    smoothstep(0.62, 0.68, c) * (1 - smoothstep(0.8, 0.85, c)) * 1.6;
  return { c, x: MARMOT_FIELD * (1 - home), down, out: down < 3 };
};

/** A dipper facing +x, perched on its stone (a second member, still): ~3.6 long */
function dipper(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    b.blob([0, 0, 1.3], 1.15, 0.95, DIPPER, 0.08);
    b.blob([1.15, 0, 1.95], 0.6, 0.55, DIPPER, 0.06);
    b.box([0.95, 0, 1.15], 0.5, 0.9, 0.9, 0, FUR_PALE);
    b.prism([1.6, 0, 1.95], [2.2, 0, 1.85], 0.18, 0.03, 3, DARK);
    b.box([1.45, 0.3, 2.1], 0.12, 0.12, 0.12, 0, FUR_PALE);
    b.box([1.45, -0.3, 2.1], 0.12, 0.12, 0.12, 0, FUR_PALE);
    b.tri([-0.9, 0, 1.5], [-1.9, -0.35, 1.9], [-1.9, 0.35, 1.9], DIPPER, true);
    for (const y of [-0.3, 0.3]) {
      b.prism([0, y, 0.6], [0.1, y, -0.1], 0.08, 0.08, 3, DARK);
    }
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [0.6, 0.5 * y, 1.6],
        [-0.8, 0.5 * y, 1.5],
        [-0.3, 2.2 * y, 1.6],
        FUR_DARK,
        true
      );
    }
  });
  part(1, BODY, () => {
    b.blob([0, 0, -0.7], 1.7, 0.75, STONE, 0.25);
  });
}

/** Its flight along the bank and back (0..1 of it: flying, else perched, bobbing) */
const dipperFlight = (seed: number, t: number) =>
  clamp01((fract(t * 0.07 + seed * 5) - 0.7) / 0.18);

/**
 * A falcon facing +x, its long pointed wings spread along y (~13 across), its tail
 * fanned
 */
function falcon(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    b.prism([-1.8, 0, 0], [1.6, 0, 0.1], 0.75, 0.6, 5, FALCON);
    b.blob([2, 0, 0.3], 0.6, 0.55, FALCON_DARK, 0.06);
    b.prism([2.5, 0, 0.25], [3, 0, -0.1], 0.2, 0.03, 3, DARK);
    b.box([1.2, 0, -0.65], 1.2, 0.8, 0.4, 0, FALCON_PALE);
    b.box([2.3, 0.4, 0.45], 0.12, 0.12, 0.12, 0, EYE);
    b.box([2.3, -0.4, 0.45], 0.12, 0.12, 0.12, 0, EYE);
  });
  part(0, TAIL, () => {
    b.tri([-1.6, 0, 0.1], [-4.4, -1.4, 0], [-4.4, 1.4, 0], FALCON_DARK, true);
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [1, 0.5 * y, 0.2],
        [-1, 0.5 * y, 0.1],
        [0.2, 3.8 * y, 0.4],
        FALCON,
        true
      );
      b.tri(
        [0.2, 3.8 * y, 0.4],
        [-1, 0.5 * y, 0.1],
        [-1.6, 4 * y, 0.3],
        FALCON_DARK,
        true
      );
      b.tri(
        [0.2, 3.8 * y, 0.4],
        [-1.6, 4 * y, 0.3],
        [-1.4, 6.8 * y, 0.5],
        FALCON_PALE,
        true
      );
    }
  });
}

/** Sa taille (son modèle réduit, pas sa ronde : une envergure ~6,5 px) */
const FALCON_SIZE = 0.7;
/** Its circle: radius, height over its rim (model units), its turn's speed (rad/s) */
const FALCON_RING = { radius: 46, z: 70, speed: 0.34 } as const;

const falconPlace = (seed: number, t: number, out: Vector3) => {
  const dir = seed > 0.5 ? 1 : -1;
  const a = dir * t * FALCON_RING.speed + seed * TAU;
  const r = FALCON_RING.radius + 6 * Math.sin(t * 0.13 + seed * 9);
  return out.set(
    Math.cos(a) * r,
    Math.sin(a) * r,
    FALCON_RING.z + 6 * Math.sin(t * 0.21 + seed * 4)
  );
};

// ---- The north mountain's (tools/hub/alpine_north.py) ----

const YAK = "#5a4434";
const YAK_DARK = "#3b2c22";
const YAK_PALE = "#d9ccb6";
const WOLF = "#a3a3a8";
const WOLF_DARK = "#616066";
const EAGLE = "#6e4c30";
const EAGLE_DARK = "#43301f";
const EAGLE_GOLD = "#d0a456";

/**
 * A yak facing +x (~9 long, its withers ~7 high): its shaggy body, the long fringe of
 * hair down its flanks, its hump, its head held low, horns curving out and up
 */
function yak(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its fringe)
  part(k, BODY, () => {
    for (const x of [-2.1, 2]) {
      for (const y of [-0.8, 0.8]) {
        tube(
          b,
          [
            [x, y, 2.6],
            [x, y, -1.3],
          ],
          [0.45, 0.36],
          YAK_DARK
        );
      }
    }
    bigEgg(b, [0, 0, 4.2], 3.4, 1.55, 1.7, YAK);
    egg(b, [0, 0, 2.6], 3.1, 1.75, 1.3, YAK_DARK);
    egg(b, [1.4, 0, 5.8], 1.5, 1.2, 1, YAK);
  });
  part(k, HEAD, () => {
    egg(b, [3.9, 0, 3.6], 1.15, 0.9, 1, YAK);
    egg(b, [4.85, 0, 3.25], 0.6, 0.65, 0.55, YAK_PALE);
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [3.8, 0.5 * y, 4.2],
          [3.6, 1.8 * y, 4.9],
          [4, 2.2 * y, 6.2],
        ],
        [0.28, 0.2, 0],
        HORN,
        4
      );
    }
  });
  part(k, TAIL, () => {
    tube(
      b,
      [
        [-3, 0, 4.3],
        [-3.75, 0, 2.2],
      ],
      [0.22, 0.25],
      YAK_DARK,
      4
    );
    egg(b, [-3.8, 0, 1.8], 0.45, 0.45, 0.75, YAK_DARK);
  });
}

/** Member k of the pair: where it stands, the way it faces */
const yakSpot = (k: number, seed: number) => ({
  x: (k - 0.5) * 9,
  y: (k === 1 ? 2.2 : -2.2) + Math.sin(seed * 31 + k) * 0.5,
  heading:
    (fract(seed * 5.1 + k * 0.43) > 0.5 ? 0 : Math.PI) +
    (fract(seed * 11.3 + k * 0.67) - 0.5) * 0.6,
});

/** A wolf facing +x (~8.5 long with its tail, its back ~3.2 high) */
function wolf(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body)
  part(k, BODY, () => {
    bigEgg(b, [0, 0, 2], 2.4, 0.8, 0.85, WOLF);
    egg(b, [1.7, 0, 1.95], 0.9, 0.85, 1.05, FUR_PALE);
    egg(b, [-0.4, 0, 2.5], 1.8, 0.62, 0.4, WOLF_DARK);
  });
  part(k, HEAD, () => {
    egg(b, [3, 0, 3.1], 0.85, 0.68, 0.68, WOLF);
    tube(
      b,
      [
        [3.4, 0, 3.05],
        [4.55, 0, 2.95],
        [4.95, 0, 2.9],
      ],
      [0.46, 0.24, 0],
      FUR_PALE
    );
    egg(b, [4.75, 0, 3], 0.22, 0.2, 0.17, DARK);
    for (const y of [-0.4, 0.4]) {
      b.tri([2.6, y, 3.6], [3.2, y, 3.6], [2.8, y * 1.2, 4.6], WOLF_DARK, true);
    }
  });
  part(k, LIMB, () => {
    for (const x of [-1.5, 1.6]) {
      for (const y of [-0.42, 0.42]) {
        tube(
          b,
          [
            [x, y, 2],
            [x, y, -0.3],
          ],
          [0.24, 0.18],
          WOLF_DARK
        );
      }
    }
  });
  part(k, TAIL, () => {
    tube(
      b,
      [
        [-2, 0, 2.4],
        [-4, 0, 1.6],
        [-4.8, 0, 1.3],
      ],
      [0.35, 0.58, 0],
      WOLF
    );
  });
}

/** The pair's loop (model units) and how far behind the second trots (radians) */
const WOLF_LOOP = { radius: 10, speed: 0.16, gap: 0.5 } as const;

/** Member k's angle on the loop: slowing down now and then to sniff */
const wolfAngle = (k: number, seed: number, t: number) => {
  const dir = seed > 0.5 ? 1 : -1;
  const u = t * WOLF_LOOP.speed + seed * TAU;
  return dir * (u + 0.6 * Math.sin(u) - k * WOLF_LOOP.gap);
};

/**
 * A golden eagle facing +x, its broad wings spread along y (~19 across), their
 * fingered tips, its tail fanned, its golden nape
 */
function eagle(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    b.prism([-2.4, 0, 0], [2, 0, 0.1], 1, 0.75, 5, EAGLE);
    b.blob([2.5, 0, 0.35], 0.8, 0.7, EAGLE_GOLD, 0.06);
    b.prism([3.1, 0, 0.3], [3.8, 0, -0.2], 0.28, 0.04, 3, BEAK);
    b.box([2.9, 0.5, 0.55], 0.14, 0.14, 0.14, 0, DARK);
    b.box([2.9, -0.5, 0.55], 0.14, 0.14, 0.14, 0, DARK);
  });
  part(0, TAIL, () => {
    b.tri([-2.2, 0, 0.1], [-5.6, -1.8, 0], [-5.6, 1.8, 0], EAGLE_DARK, true);
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [1.4, 0.7 * y, 0.2],
        [-1.6, 0.7 * y, 0.1],
        [0.6, 5 * y, 0.5],
        EAGLE,
        true
      );
      b.tri(
        [0.6, 5 * y, 0.5],
        [-1.6, 0.7 * y, 0.1],
        [-2, 5.4 * y, 0.4],
        EAGLE_DARK,
        true
      );
      for (const [x, w] of [
        [0.2, 8.6],
        [-0.8, 9.4],
        [-1.8, 9],
      ]) {
        b.tri(
          [x + 0.6, 5 * y, 0.5],
          [x - 0.5, 5.2 * y, 0.45],
          [x, w * y, 0.7],
          EAGLE_DARK,
          true
        );
      }
    }
  });
}

/** Sa taille (son modèle réduit, pas sa ronde : une envergure de 7 à 13 px) */
const EAGLE_SIZE = 0.5;
/** Its circle: radius, height over its foot (model units), its turn's speed (rad/s) */
const EAGLE_RING = { radius: 60, z: 95, speed: 0.2 } as const;

const eaglePlace = (seed: number, t: number, out: Vector3) => {
  const dir = seed > 0.5 ? 1 : -1;
  const a = dir * t * EAGLE_RING.speed + seed * TAU;
  const r = EAGLE_RING.radius + 8 * Math.sin(t * 0.09 + seed * 9);
  return out.set(
    Math.cos(a) * r,
    Math.sin(a) * r,
    EAGLE_RING.z + 8 * Math.sin(t * 0.15 + seed * 4)
  );
};

// ---- The Mars of the south-west's creatures (tools/hub/mars_base.py) ----

const ROBOT = "#e8e4dc";
const ROBOT_DARK = "#6d737c";
const ROBOT_ORANGE = "#e2793a";
const ROBOT_SOLAR = "#2c3f74";
const ROBOT_EYE = "#7ff4ff";
const ROBOT_TIP = "#ff6a3a";
const JERBOA = "#e2bd8a";
const JERBOA_PALE = "#f6e8cc";
const JERBOA_DARK = "#8a6a48";

/**
 * A little explorer robot facing +x (~4.4 long): its body on six wheels, its solar
 * deck, its camera head on its mast (its eyes lit), a whip antenna at the back, its
 * tip lit
 */
function marsbot(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    b.box([0, 0, 0.9], 3.2, 2, 1.1, 0, ROBOT);
    b.box([0, 0, 2], 3.6, 2.6, 0.2, 0, ROBOT_SOLAR);
    b.box([1.65, 0, 1], 0.2, 1.4, 0.7, 0, ROBOT_ORANGE);
    for (const x of [-1.25, 0, 1.25]) {
      for (const y of [-1, 1]) {
        b.prism(
          [x, y * 1.05, 0.55],
          [x, y * 1.5, 0.55],
          0.55,
          0.55,
          6,
          ROBOT_DARK
        );
      }
    }
  });
  part(0, HEAD, () => {
    b.prism([1.1, 0, 2.1], [1.1, 0, 3.6], 0.18, 0.15, 4, ROBOT_DARK);
    b.box([1.25, 0, 3.6], 1, 1.4, 0.7, 0, ROBOT);
    for (const y of [-1, 1]) {
      b.tri(
        [1.76, y * 0.15, 3.75],
        [1.76, y * 0.55, 3.75],
        [1.76, y * 0.35, 4.15],
        ROBOT_EYE,
        true,
        true
      );
    }
  });
  part(0, TAIL, () => {
    b.prism([-1.3, 0.7, 2.2], [-1.6, 0.8, 4.4], 0.06, 0.04, 3, ROBOT_DARK);
    b.blob([-1.6, 0.8, 4.5], 0.16, 0.16, ROBOT_TIP, 0.05, true);
  });
}

/** Its loop: the angle round it (driving slower and slower to a near stop, then off) */
const MARSBOT_LOOP = [10, 5] as const;
const marsbotPlace = (seed: number, t: number) => {
  const dir = seed > 0.5 ? 1 : -1;
  const u = t * 0.12 + seed * TAU;
  return dir * (u + 0.95 * Math.sin(u));
};

/**
 * A jerboa facing +x (~2.4 long, its tail 3 more): its round body, its big ears, its
 * long hind legs, its long tail and its tuft
 */
function jerboa(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: smooth eggs, its legs' tops in its body)
  part(0, BODY, () => {
    egg(b, [0, 0, 1.5], 0.95, 0.95, 0.85, JERBOA);
    egg(b, [0.35, 0, 1.15], 0.5, 0.55, 0.4, JERBOA_PALE);
  });
  part(0, HEAD, () => {
    egg(b, [1, 0, 2.1], 0.55, 0.55, 0.5, JERBOA);
    tube(
      b,
      [
        [1.42, 0, 2.08],
        [1.66, 0, 2.05],
      ],
      [0.16, 0],
      JERBOA_DARK,
      6
    );
    for (const y of [-1, 1]) {
      b.tri(
        [0.85, y * 0.2, 2.45],
        [0.65, y * 0.45, 2.4],
        [0.65, y * 0.5, 3.5],
        JERBOA_PALE,
        true
      );
      b.tri(
        [1.38, y * 0.33, 2.2],
        [1.38, y * 0.33, 2.38],
        [1.42, y * 0.22, 2.3],
        DARK,
        true
      );
    }
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [-0.2, y * 0.4, 1.3],
          [0.05, y * 0.5, 0.1],
        ],
        [0.2, 0.1],
        JERBOA,
        6
      );
      egg(b, [0.3, y * 0.5, 0.08], 0.42, 0.13, 0.09, JERBOA_DARK);
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-0.7, 0, 1.3],
        [-2.1, 0, 1.55],
        [-3.4, 0, 1.7],
      ],
      [0.12, 0.08, 0.06],
      JERBOA_DARK,
      6
    );
    egg(b, [-3.6, 0, 1.75], 0.35, 0.3, 0.3, FUR_PALE);
  });
}

/** Its bursts of hops: out along x (0..JERBOA_RUN), a rest sitting up, back, a rest */
const JERBOA_RUN = 8;
const jerboaHop = (seed: number, t: number) => {
  const c = fract(t * 0.08 + seed * 3);
  const x =
    JERBOA_RUN * smoothstep(0, 0.25, c) * (1 - smoothstep(0.5, 0.75, c));
  const moving = (c < 0.25 ? 1 : 0) + (c > 0.5 && c < 0.75 ? 1 : 0);
  return { x, z: Math.abs(Math.sin(t * 9)) * 1.2 * moving };
};

/**
 * The animals' types (taken in by hub-props.ts FAUNA): `hubP` from `transformed`,
 * `hubK` the member, `hubSeed`, `hubT`, `uNight`; hubIs(mark) a vertex's part
 */
// ---- The north-west heights' (tools/hub/highlands_west.py) ----

const MACAQUE = "#a8998a";
const MACAQUE_FACE = "#e98c86";

/**
 * A snow macaque sitting, facing +x (~4.4 high): its thick grey-brown coat, its red
 * face, its arms (LIMB) hanging to its knees (a few boxes: ~50 triangles)
 */
function macaque(b: LowPolyBuilder, part: Part, k: number) {
  // (round for the drawn style, 3f: eggs, its arms' tops in its body)
  part(k, BODY, () => {
    bigEgg(b, [0.2, 0, 1.5], 1.3, 1.15, 1.45, MACAQUE, "z");
  });
  part(k, HEAD, () => {
    egg(b, [0.45, 0, 3.45], 0.9, 0.88, 0.78, MACAQUE);
    egg(b, [1.1, 0, 3.4], 0.38, 0.55, 0.5, MACAQUE_FACE);
  });
  part(k, LIMB, () => {
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [0.5, 0.95 * y, 2.5],
          [1.5, 0.85 * y, 1.1],
          [1.6, 0.8 * y, 0.8],
        ],
        [0.32, 0.27, 0],
        MACAQUE
      );
    }
  });
}

/**
 * Member k of the group round a hot spring's pool (the pool's middle the prop's
 * place, the macaques MACAQUE_SCALE of the pool's scale: highlands_west.py): the
 * first bathing to its chin in the water raised in its basin, the two others on its
 * sitting stone at the rim's +x end (MACAQUE_RING off), the third grooming the
 * second's back (macaque units: hub-props.ts HIGH_SITE.pool, its rim and water
 * heights, / MACAQUE_SCALE)
 */
const MACAQUE_SCALE = 0.8;
/** Leur corps à l'échelle (~3,5 px assis), leurs places sur la pierre inchangées */
const MACAQUE_SIZE = 0.65;
const MACAQUE_RING = 10.5 / MACAQUE_SCALE;
const MACAQUE_SEAT = 3.05 / MACAQUE_SCALE;
const MACAQUE_BATH = 2.8 / MACAQUE_SCALE - 3 * MACAQUE_SIZE;
const macaqueSpot = (k: number, seed: number, t: number) =>
  k === 0
    ? {
        x: 4,
        y: -2.5,
        z: MACAQUE_BATH + 0.15 * Math.sin(t * 1.1 + seed * 5),
        heading: fract(seed * 3.7) * TAU,
      }
    : {
        x: MACAQUE_RING + (k === 2 ? 1.2 : -0.6),
        y: k === 2 ? 0.3 : 0,
        z: MACAQUE_SEAT,
        heading: Math.PI,
      };

// ---- The open lands' ducks (tools/hub/open_lands.py) ----

const DUCK = "#9a7450";
const DUCK_DARK = "#5e4630";
const DUCK_WING = "#3f6fc8";
const DUCK_BILL = "#e8a33a";
const DUCKLING = "#e4c45a";

/**
 * A mallard facing +x, floating, the water at z 0 (k 0: the mother, ~4.6 long; k 1, 2:
 * her ducklings, DUCKLING_SIZE of her, yellow and brown)
 */
function duck(b: LowPolyBuilder, part: Part, k: number) {
  const s = k === 0 ? 1 : DUCKLING_SIZE;
  const coat = k === 0 ? DUCK : DUCKLING;
  part(k, BODY, () => {
    b.blob([0, 0, 0.55 * s], 1.75 * s, 0.85 * s, coat, 0.08);
    b.tri(
      [-1.3 * s, -0.5 * s, 0.9 * s],
      [-1.3 * s, 0.5 * s, 0.9 * s],
      [-2.3 * s, 0, 1.5 * s],
      k === 0 ? DUCK_DARK : coat,
      true
    );
    if (k === 0) {
      for (const y of [-1, 1]) {
        b.box([-0.3, y * 1.05, 0.75], 1.4, 0.2, 0.45, 0, DUCK_WING);
      }
    }
  });
  part(k, HEAD, () => {
    b.prism(
      [1.1 * s, 0, 0.9 * s],
      [1.45 * s, 0, 1.75 * s],
      0.42 * s,
      0.38 * s,
      5,
      coat
    );
    b.blob(
      [1.55 * s, 0, 2 * s],
      0.6 * s,
      0.52 * s,
      k === 0 ? DUCK_DARK : coat,
      0.05
    );
    b.box([2.25 * s, 0, 1.78 * s], 0.9 * s, 0.5 * s, 0.25 * s, 0, DUCK_BILL);
    for (const y of [-0.42, 0.42]) {
      b.box([1.75 * s, y * s, 2.1 * s], 0.18, 0.12, 0.18, 0, DARK);
    }
  });
}

/** The ducklings' size (of their mother's) */
const DUCKLING_SIZE = 0.55;
/** Their round on the water (model units), its speed, how far behind each follows */
const DUCK_LOOP = { radius: 7, speed: 0.12, gap: 0.32 } as const;

/** Member k's angle on the round */
const duckAngle = (k: number, seed: number, t: number) =>
  (seed > 0.5 ? 1 : -1) *
  (t * DUCK_LOOP.speed + seed * TAU - k * DUCK_LOOP.gap);

// ---- The poorest biomes' (tools/hub/biome_fauna.py) ----

/**
 * How far up their motion lifts these low ones (model units): a prop stands half a px
 * into the ground (hub-props.ts PropPlacer), which would bury a salamander flat on it
 */
const SINK = {
  pigeon: 0.6,
  salamander: 0.75,
  snail: 0.5,
  // (tiny ones, about a third of their model's size: only a tail stood out)
  scorpion: 1.6,
  lizard: 1.3,
  // (its jaws and back out of the water, not only its eyes)
  crocodile: 0.65,
} as const;

const PIGEON = "#b4b8c4";
const PIGEON_DARK = "#646a7a";
const PIGEON_WING = "#8e94a2";
const PIGEON_FOOT = "#d97a68";
const SALAMANDER = "#2c2826";
const SALAMANDER_SPOT = "#f4b41e";
/** Its orange: the spots between the yellow ones and its flanks' line, glowing */
const SALAMANDER_GLOW = "#ff8a26";
const SNAIL = "#cfc4aa";
const SNAIL_DARK = "#8f846c";
const SNAIL_SHELL = "#ecc486";
const SNAIL_SPIRAL = "#b07c44";

/**
 * A pigeon facing +x (~2.4 long with its tail), standing on z 0: its round body, its
 * dark head, its wings spread along y (folded on its back by its motion on the
 * ground), its tail's fan, its pink feet
 */
function pigeon(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    b.blob([0, 0, 0.95], 0.85, 0.55, PIGEON, 0.08);
    quad(
      b,
      [
        [-0.6, -0.25, 1.05],
        [-0.6, 0.25, 1.05],
        [-1.5, 0.42, 0.95],
        [-1.5, -0.42, 0.95],
      ],
      PIGEON_DARK
    );
    for (const y of [-0.25, 0.25]) {
      b.tri([0, y, 0.5], [0.3, y, 0.5], [0.15, y, 0], PIGEON_FOOT, true);
    }
  });
  part(k, HEAD, () => {
    b.box([0.78, 0, 1.2], 0.48, 0.42, 0.55, 0, PIGEON_DARK);
    b.tri(
      [1.02, -0.08, 1.58],
      [1.02, 0.08, 1.58],
      [1.32, 0, 1.48],
      FUR_PALE,
      true
    );
  });
  part(k, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [0.45, y * 0.3, 1.25],
        [-0.75, y * 0.3, 1.2],
        [-0.3, y * 1.5, 1.25],
        PIGEON_WING,
        true
      );
    }
  });
}

/**
 * Their flock: each its spot round the prop (in front of a bench), pecking, a few
 * steps; one cycle in PIGEON_CYCLE's, the first PIGEON_FLIGHT of it flying a round
 * together over the bench
 */
const PIGEON_CYCLE = 0.04;
const PIGEON_FLIGHT = 0.19;
const PIGEON_RING = { ground: 2.2, air: 6, z: 5 } as const;

/** Member k's place (into `out`: its body's middle) and how far up it is flying */
const pigeonPlace = (k: number, seed: number, t: number, out: Vector3) => {
  const c = fract(t * PIGEON_CYCLE + seed * 3);
  const fly =
    smoothstep(0, 0.03, c) *
    (1 - smoothstep(PIGEON_FLIGHT - 0.04, PIGEON_FLIGHT, c));
  const dir = seed > 0.5 ? 1 : -1;
  const a =
    k * 2.094 + seed * TAU + dir * smoothstep(0, PIGEON_FLIGHT, c) * TAU;
  const r = PIGEON_RING.ground + (PIGEON_RING.air - PIGEON_RING.ground) * fly;
  const loop = smoothstep(0, PIGEON_FLIGHT, c) * TAU;
  out.set(
    Math.cos(a) * r + (1 - fly) * 0.5 * Math.sin(t * 0.23 + k * 2 + seed * 7),
    Math.sin(a) * r + (1 - fly) * 0.5 * Math.cos(t * 0.19 + k * 3),
    1 + SINK.pigeon + fly * (PIGEON_RING.z + Math.sin(loop + k))
  );
  return fly;
};

/**
 * A fire salamander facing +x (~4.4 long with its tail), flat on the ground: its black
 * body and head, yellow and orange spots on its back, its tail and behind its eyes, an
 * orange line along each flank (all glowing a little: seen on the forge valley's dark
 * cinders, `bright`), its four splayed legs
 */
function salamander(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: its body and head eggs, its spots laid on them,
  // its flanks' line a thin glowing egg round it, its legs and tail tubes)
  const BODY_EGG = { x: 0, z: 0.36, rx: 1.15, ry: 0.42, rz: 0.25 } as const;
  /** The body's top at (x, y), a hair over it (its spots) */
  const top = (x: number, y: number) =>
    BODY_EGG.z +
    BODY_EGG.rz *
      Math.sqrt(
        Math.max(0, 1 - (x / BODY_EGG.rx) ** 2 - (y / BODY_EGG.ry) ** 2)
      ) +
    0.02;
  part(0, BODY, () => {
    bigEgg(
      b,
      [BODY_EGG.x, 0, BODY_EGG.z],
      BODY_EGG.rx,
      BODY_EGG.ry,
      BODY_EGG.rz,
      SALAMANDER
    );
    egg(
      b,
      [0, 0, 0.38],
      1.08,
      0.44,
      0.07,
      SALAMANDER_GLOW,
      SALAMANDER_GLOW,
      true
    );
    for (const [x, y, k] of [
      [0.7, 0.16, 0],
      [0.15, -0.15, 1],
      [-0.55, 0.13, 0],
      [0.5, -0.18, 0],
      [-0.1, 0.18, 1],
      [-0.75, -0.13, 1],
      [0.9, -0.02, 1],
      [-0.35, -0.02, 0],
    ]) {
      const z = top(x, y);
      b.tri(
        [x - 0.24, y - 0.11, z],
        [x + 0.24, y - 0.1, z],
        [x, y + 0.14, z],
        k ? SALAMANDER_GLOW : SALAMANDER_SPOT,
        true,
        true
      );
    }
  });
  part(0, HEAD, () => {
    egg(b, [1.5, 0, 0.36], 0.48, 0.36, 0.2, SALAMANDER);
    for (const y of [-1, 1]) {
      b.tri(
        [1.25, y * 0.1, 0.54],
        [1.5, y * 0.1, 0.55],
        [1.32, y * 0.27, 0.5],
        SALAMANDER_SPOT,
        true,
        true
      );
    }
  });
  part(0, LIMB, () => {
    for (const x of [-0.65, 0.65]) {
      for (const y of [-1, 1]) {
        tube(
          b,
          [
            [x, 0.25 * y, 0.35],
            [x + 0.25, 1.05 * y, 0],
          ],
          [0.14, 0.1],
          SALAMANDER,
          6
        );
      }
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-1.0, 0, 0.38],
        [-2.1, 0, 0.27],
        [-3.2, 0, 0.12],
      ],
      [0.27, 0.16, 0],
      SALAMANDER
    );
    for (const [x0, x1, z0, z1, color] of [
      [-1.3, -1.9, 0.63, 0.5, SALAMANDER_SPOT],
      [-2.15, -2.6, 0.44, 0.33, SALAMANDER_GLOW],
    ] as const) {
      b.tri([x0, -0.12, z0], [x0, 0.12, z0], [x1, 0, z1], color, true, true);
    }
  });
}

/** Its slow rounds (model units: half lengths along x and y), its pace */
const SALAMANDER_LOOP = [5, 3] as const;
const SALAMANDER_SPEED = 0.06;

/** Its angle on its round */
const salamanderPlace = (seed: number, t: number) => {
  const u = t * SALAMANDER_SPEED + seed * TAU;
  return (seed > 0.5 ? 1 : -1) * (u + 0.9 * Math.sin(u));
};

/**
 * A giant snail facing +x (~4.4 long): its pale foot along the ground, its shell's
 * dome and its spiral's eyes on both sides, its head and its two eye stalks
 */
function snail(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: its foot a long egg, its shell a smooth egg,
  // its spiral's eyes flat eggs, its neck and stalks tubes)
  part(0, BODY, () => {
    bigEgg(b, [-0.2, 0, 0.32], 1.8, 0.48, 0.3, SNAIL);
  });
  part(0, TAIL, () => {
    egg(b, [-0.2, 0, 1.45], 1.25, 1.2, 1.2, SNAIL_SHELL);
    for (const y of [-1, 1]) {
      egg(b, [-0.25, y * 0.98, 1.5], 0.62, 0.26, 0.62, SNAIL_SPIRAL);
    }
  });
  part(0, HEAD, () => {
    tube(
      b,
      [
        [1.1, 0, 0.35],
        [1.6, 0, 0.6],
        [1.95, 0, 0.98],
      ],
      [0.38, 0.36, 0.3],
      SNAIL
    );
    egg(b, [1.95, 0, 1.0], 0.32, 0.32, 0.25, SNAIL);
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [1.9, y * 0.12, 0.95],
          [2.3, y * 0.45, 1.85],
        ],
        [0.08, 0.06],
        SNAIL_DARK,
        6
      );
      egg(b, [2.3, y * 0.45, 1.88], 0.15, 0.15, 0.15, DARK);
    }
  });
}

/** Its round (model units), its pace (radians a second: a round in four minutes) */
const SNAIL_RING = 3;
const SNAIL_SPEED = 0.025;

// ---- The mushroom forest's treant (tools/hub/treant.py) ----

// (its bark: the glowing mushrooms' stems round it, hub-props.ts GLOW_STEM / _DARK)
const BARK = "#3e5257";
const BARK_DARK = "#2c3b40";
const MOSS = "#5f8a4a";
const MOSS_DARK = "#3f6436";
const SHROOM_STEM = "#e8e0cc";
const SHROOM_PINK = "#ff4fd8";
const SHROOM_TEAL = "#2ee6d6";
const TREANT_EYE = "#c8ff5a";
/** Its right root-leg's mark (its left one: LIMB) */
const LEG_RIGHT = 4;

/** A small glowing mushroom: its stem from `foot`, its cap's cone over it */
function shroom(
  b: LowPolyBuilder,
  foot: Vec,
  height: number,
  radius: number,
  color: string
) {
  const top: Vec = [foot[0], foot[1], foot[2] + height];
  b.prism(foot, top, radius * 0.28, radius * 0.22, 4, SHROOM_STEM);
  const n = 7;
  const peak: Vec = [top[0], top[1], top[2] + radius * 0.75];
  const under: Vec = [top[0], top[1], top[2] - radius * 0.05];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const c = (i + 1) / n;
    const p: Vec = [
      top[0] + Math.cos(a) * radius,
      top[1] + Math.sin(a) * radius,
      top[2] - radius * 0.15,
    ];
    const q: Vec = [
      top[0] + Math.cos(c * TAU) * radius,
      top[1] + Math.sin(c * TAU) * radius,
      top[2] - radius * 0.15,
    ];
    b.tri(peak, p, q, color, true, true);
    b.tri(under, q, p, SHROOM_STEM, true, true);
  }
}

/**
 * A treant facing +x (~19 high with its mushroom): two root-legs splayed into roots,
 * its mossy trunk and its face (glowing eyes, a beard of moss), two branch-arms
 * hanging down, twigs up, its crown of moss; glowing mushrooms on its shoulders and
 * its crown
 */
function treant(b: LowPolyBuilder, part: Part) {
  for (const [side, mark] of [
    [1, LIMB],
    [-1, LEG_RIGHT],
  ] as const) {
    part(0, mark, () => {
      b.prism(
        [0, side * 1.3, 5.6],
        [0.2, side * 1.5, 2.2],
        1.05,
        0.85,
        5,
        BARK_DARK
      );
      b.prism([0.2, side * 1.5, 2.2], [0, side * 1.6, -0.4], 0.85, 1, 5, BARK);
      for (const [x, y] of [
        [2, 1.9],
        [-1.4, 2.4],
        [0.6, 3],
      ]) {
        b.prism(
          [0, side * 1.6, 0.5],
          [x, side * y, -0.5],
          0.45,
          0.12,
          3,
          BARK_DARK
        );
      }
    });
  }
  part(0, BODY, () => {
    b.prism([0, 0, 4.2], [0, 0, 9], 2.3, 2, 7, BARK);
    b.prism([0, 0, 9], [0.2, 0, 13.4], 2, 1.6, 7, BARK_DARK);
    b.box([1.85, 0, 10.9], 0.6, 2.8, 0.5, 0, MOSS_DARK);
    b.box([1.95, 0, 8.3], 0.4, 1.4, 0.35, 0, DARK);
    b.blob([1.6, 0, 7.2], 1, 1.3, MOSS);
    for (const y of [-0.7, 0.7]) {
      quad(
        b,
        [
          [2.15, y - 0.3, 10.3],
          [2.15, y, 10],
          [2.15, y + 0.3, 10.3],
          [2.15, y, 10.6],
        ],
        TREANT_EYE,
        true
      );
    }
    shroom(b, [0.2, 1.9, 12.3], 0.9, 1.1, SHROOM_TEAL);
    shroom(b, [-0.2, -1.8, 12.2], 0.7, 0.9, SHROOM_PINK);
    shroom(b, [0.6, -1.6, 12.1], 0.5, 0.6, SHROOM_TEAL);
  });
  part(0, HEAD, () => {
    b.blob([0, 0, 14.6], 3.2, 2.6, MOSS);
    b.blob([-0.8, 1.2, 15.9], 2.2, 1.8, MOSS_DARK);
    shroom(b, [0.3, -0.5, 16.2], 2, 2.2, SHROOM_PINK);
    shroom(b, [-1.3, 1.8, 17.2], 0.8, 1.2, SHROOM_TEAL);
  });
  part(0, TAIL, () => {
    for (const side of [1, -1]) {
      const elbow: Vec = [0.6, side * 4.2, 10.4];
      const hand: Vec = [1.4, side * 5.2, 7.6];
      b.prism([0, side * 1.8, 11.8], elbow, 0.6, 0.45, 5, BARK);
      b.prism(elbow, hand, 0.45, 0.3, 4, BARK_DARK);
      for (const [x, y, z] of [
        [1.9, 5.6, 6.6],
        [2.2, 5, 6.8],
        [1.4, 5.9, 7],
      ]) {
        b.prism(hand, [x, side * y, z], 0.2, 0.06, 3, BARK_DARK);
      }
      b.prism(elbow, [0.2, side * 5.4, 13], 0.3, 0.08, 3, BARK);
      b.blob([0.2, side * 5.4, 13.2], 0.8, 0.7, MOSS);
    }
  });
}

/**
 * Its lane (model units, tools/hub/treant.py WALK and WEAVE: KEEP IN STEP): along its
 * x from -walk to +walk and back, weaving across, `leg` seconds a way, `turn` seconds
 * to turn round at each end; `stride` its legs' phase a unit walked (a whole number of
 * strides a lap: 4 walk stride / 2π)
 */
const TREANT_WALK = 60;
const TREANT_WEAVE = 4;
const TREANT_WAVE = 0.11;
const TREANT_LEG = 75;
const TREANT_TURN = 7;
const TREANT_STRIDE = (TAU * 30) / (4 * TREANT_WALK);
/** Its lap (seconds), the share of a way spent walking */
const TREANT_LAP = 2 * (TREANT_LEG + TREANT_TURN);
const TREANT_SHARE = TREANT_LEG / (TREANT_LEG + TREANT_TURN);

/** Where it is on its lane at `t`: its x, y and heading (model units, radians) */
const treantPlace = (seed: number, t: number) => {
  const lap = fract(t / TREANT_LAP + seed);
  const back = lap >= 0.5 ? 1 : 0;
  const q = fract(lap * 2);
  const u = clamp01(q / TREANT_SHARE);
  const turning = clamp01((q - TREANT_SHARE) / (1 - TREANT_SHARE));
  const x = (2 * back - 1) * TREANT_WALK * Math.cos(Math.PI * u);
  const wave = x * TREANT_WAVE + seed * TAU;
  return {
    x,
    y: TREANT_WEAVE * Math.sin(wave),
    heading:
      back * Math.PI +
      Math.atan(TREANT_WEAVE * TREANT_WAVE * Math.cos(wave)) +
      Math.PI * smoothstep(0, 1, turning),
  };
};

/**
 * The fox's trot (its motion, shared word for word with the bamboo grove's red panda:
 * one shader, one pipeline for both): round a long loop along the slope, slowing down
 * to sniff, off again; its legs swinging, its brush swaying
 */
const FOX_MOTION = /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * 0.28 + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.85 * sin(hubU));
      float hubPace = 0.5 + 0.46 * cos(hubU);
      vec3 hubB = transformed;
      hubB.x += hubIs(1.0) * sin(hubT * 9.0 + transformed.y * 3.0 + transformed.x)
        * 0.45 * hubPace * (1.5 - transformed.z);
      hubB.y += hubIs(3.0) * sin(hubT * 2.2 + hubSeed * 7.0) * 0.22 * (-2.1 - hubB.x);
      hubB.z += abs(sin(hubT * 9.0)) * 0.14 * hubPace;
      hubP = hubTurn(hubB, atan(hubDir * 3.0 * cos(hubA), -hubDir * 8.0 * sin(hubA)))
        + vec3(cos(hubA) * 8.0, sin(hubA) * 3.0, 0.0);`;

/**
 * The flamingos' wading (shared word for word with the bamboo grove's cranes: one
 * pipeline for both): each dipping its neck and raising it, in its own time; one of
 * the three on one leg
 */
const FLAMINGO_MOTION = /* motion */ `
      float hubG = sin(hubT * 0.3 + hubK * 2.3 + hubSeed * 6.2831);
      float hubDown = smoothstep(0.1, 0.7, hubG);
      vec3 hubNeck = vec3(1.0, 0.0, 4.3);
      vec3 hubB = mix(transformed, hubPitch(transformed - hubNeck,
        -2.3 * hubDown + 0.05 * sin(hubT * 4.0 + hubK) * hubDown) + hubNeck, hubIs(2.0));
      float hubOne = hubIs(1.0) * (1.0 - step(0.5, abs(hubK - 1.0)));
      hubB.z = mix(hubB.z, max(hubB.z, 2.9), hubOne);
      float hubA = hubK * 2.094 + hubSeed * 6.2831;
      hubP = hubTurn(hubB, hubSeed * 12.0 + hubK * 2.3)
        + vec3(cos(hubA) * 4.5, sin(hubA) * 4.5, 0.0);`;

/**
 * The yaks' grazing (shared word for word with the tundra's musk oxen: one shader, one
 * pipeline for both): the pair at their places, each its head down a while, then
 * raising it and looking round, its tail swishing
 */
const YAK_MOTION = /* motion */ `
      float hubG = sin(hubT * 0.18 + hubK * 2.6 + hubSeed * 6.2831);
      float hubDown = smoothstep(-0.3, 0.4, hubG);
      float hubLook = (1.0 - hubDown) * sin(hubT * 0.7 + hubK * 1.9) * 0.45;
      float hubNod = -0.75 * hubDown + 0.06 * sin(hubT * 2.6 + hubK) * hubDown;
      vec3 hubNeck = vec3(3.0, 0.0, 4.4);
      vec3 hubB = mix(transformed,
        hubTurn(hubPitch(transformed - hubNeck, hubNod), hubLook) + hubNeck, hubIs(2.0));
      hubB.y += hubIs(3.0) * sin(hubT * 1.7 + hubK * 3.0) * 0.3 * (4.0 - hubB.z);
      float hubHead = (fract(hubSeed * 5.1 + hubK * 0.43) > 0.5 ? 0.0 : 3.1416)
        + (fract(hubSeed * 11.3 + hubK * 0.67) - 0.5) * 0.6;
      hubP = hubTurn(hubB, hubHead) + vec3((hubK - 0.5) * 9.0,
        mix(-2.2, 2.2, step(0.5, hubK)) + sin(hubSeed * 31.0 + hubK) * 0.5, 0.0);`;

/**
 * The pigeons' pecking and their round in the air (shared word for word with the
 * tundra's ptarmigans: one pipeline for both)
 */
const PIGEON_MOTION = /* motion */ `
      float hubC = fract(hubT * ${PIGEON_CYCLE.toFixed(2)} + hubSeed * 3.0);
      float hubFly = smoothstep(0.0, 0.03, hubC)
        * (1.0 - smoothstep(${(PIGEON_FLIGHT - 0.04).toFixed(2)}, ${PIGEON_FLIGHT.toFixed(2)}, hubC));
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubLoop = smoothstep(0.0, ${PIGEON_FLIGHT.toFixed(2)}, hubC) * 6.2831;
      float hubA = hubK * 2.094 + hubSeed * 6.2831 + hubDir * hubLoop;
      float hubR = mix(${PIGEON_RING.ground.toFixed(1)}, ${PIGEON_RING.air.toFixed(1)}, hubFly);
      vec2 hubAt = vec2(cos(hubA), sin(hubA)) * hubR + (1.0 - hubFly) * 0.5
        * vec2(sin(hubT * 0.23 + hubK * 2.0 + hubSeed * 7.0), cos(hubT * 0.19 + hubK * 3.0));
      float hubHead = mix(hubK * 3.56 + hubSeed * 10.7 + 0.6 * sin(hubT * 0.17 + hubK * 2.3),
        hubA + hubDir * 1.5708, hubFly);
      float hubPeck = (1.0 - hubFly)
        * pow(max(0.0, sin(hubT * 2.6 + hubK * 2.1 + hubSeed * 9.0)), 6.0);
      vec3 hubB = transformed;
      vec3 hubNeck = vec3(0.6, 0.0, 1.1);
      hubB = mix(hubB, hubPitch(hubB - hubNeck, -1.1 * hubPeck) + hubNeck, hubIs(2.0));
      hubB.y *= mix(1.0, mix(0.28, 1.0, hubFly), hubIs(1.0));
      hubB = hubFlap(hubB - vec3(0.0, 0.0, 1.2), hubIs(1.0),
        hubFly * 0.9 * sin(hubT * 22.0 + hubK)) + vec3(0.0, 0.0, 1.2);
      hubP = hubTurn(hubB, hubHead) + vec3(hubAt,
        ${SINK.pigeon.toFixed(2)} + hubFly * (${PIGEON_RING.z.toFixed(1)} + sin(hubLoop + hubK)));`;

// ---- La bambouseraie (tools/hub/bamboo_biome.py) ----

/** Le panda roux : son pelage roux, ses pattes et son ventre bruns, son masque blanc */
const PANDA_COAT = "#c95a2c";
const PANDA_DARK = "#43271c";
const PANDA_PALE = "#f3e9dc";
const PANDA_RING = "#8f3b1d";

/**
 * Un panda roux tourné vers +x (~8,5 de long avec sa queue) : un corps trapu, une
 * tête ronde et large au masque blanc, de grandes oreilles claires, des pattes brunes
 * (leur haut DANS le corps : pas de jour), une queue épaisse annelée. Les parties du
 * renard (BODY, LIMB, TAIL aux mêmes hauteurs) : il trotte de son pas (FOX_MOTION)
 */
function redPanda(b: LowPolyBuilder, part: Part) {
  // (round for the drawn style, 3f: eggs, its legs' tops in its body, its ringed
  // tail one tube)
  part(0, BODY, () => {
    bigEgg(b, [0, 0, 2.2], 2.05, 0.85, 0.8, PANDA_COAT);
    egg(b, [0.2, 0, 1.5], 1.6, 0.86, 0.48, PANDA_DARK);
    egg(b, [2.3, 0, 2.95], 0.8, 0.95, 0.72, PANDA_COAT);
    egg(b, [2.95, 0, 2.4], 0.45, 0.62, 0.38, PANDA_PALE);
    tube(
      b,
      [
        [3.32, 0, 2.38],
        [3.52, 0, 2.34],
      ],
      [0.16, 0],
      PANDA_DARK,
      6
    );
    for (const y of [-1, 1]) {
      b.tri(
        [2.05, y * 0.9, 2.9],
        [2.65, y * 0.9, 2.9],
        [2.3, y * 1.12, 3.65],
        PANDA_PALE,
        true
      );
    }
  });
  part(0, LIMB, () => {
    for (const x of [-1.3, 1.3]) {
      for (const y of [-0.38, 0.38]) {
        tube(
          b,
          [
            [x, y, 1.9],
            [x, y, -0.3],
          ],
          [0.28, 0.22],
          PANDA_DARK
        );
      }
    }
  });
  part(0, TAIL, () => {
    tube(
      b,
      [
        [-1.6, 0, 2.0],
        [-2.75, 0, 2.06],
        [-3.6, 0, 2.22],
        [-4.45, 0, 2.38],
        [-5.2, 0, 2.5],
        [-5.6, 0, 2.55],
      ],
      [0.5, 0.66, 0.66, 0.62, 0.42, 0],
      [PANDA_COAT, PANDA_RING, PANDA_COAT, PANDA_RING, PANDA_RING],
      7
    );
  });
}

/** La grue du Japon : blanche, son cou et sa traîne noirs, sa calotte rouge */
const CRANE_WHITE = "#f4f3ee";
const CRANE_BLACK = "#2b2b30";
const CRANE_RED = "#d8302c";
const CRANE_LEG = "#4a4a50";
const CRANE_BEAK = "#a8a47e";

/**
 * Une grue tournée vers +x, le sol à z 0 (~9 de haut) : le gabarit du flamant (ses
 * parties aux mêmes places : elle picore de son geste, FLAMINGO_MOTION), blanche, la
 * traîne et le cou noirs, la tête blanche à calotte rouge, un long bec pâle
 */
function crane(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    b.prism([0, -0.35, -1.6], [0, -0.35, 3.3], 0.12, 0.14, 3, CRANE_LEG);
    b.blob([-0.2, 0, 4], 1.5, 1, CRANE_WHITE, 0.1);
    b.tri(
      [-1.2, -0.55, 4.5],
      [-1.2, 0.55, 4.5],
      [-2.8, 0, 3.5],
      CRANE_BLACK,
      true
    );
  });
  part(k, LIMB, () => {
    b.prism([0, 0.35, -1.6], [0, 0.35, 3.3], 0.12, 0.14, 3, CRANE_LEG);
  });
  part(k, HEAD, () => {
    b.prism([1, 0, 4.3], [1.9, 0, 6.6], 0.3, 0.22, 4, CRANE_BLACK);
    b.prism([1.9, 0, 6.6], [1.7, 0, 8.1], 0.22, 0.2, 4, CRANE_BLACK);
    b.box([2.05, 0, 7.95], 0.95, 0.55, 0.6, 0, CRANE_WHITE);
    b.box([1.95, 0, 8.28], 0.55, 0.4, 0.12, 0, CRANE_RED);
    b.prism(
      [2.5, 0, 7.95],
      [3.5, 0, 7.6],
      0.14,
      0.05,
      3,
      CRANE_BEAK,
      CRANE_BLACK
    );
  });
}

/**
 * The turtle's slow crawl round on the sand (shared word for word with the basalt
 * coast's seals: one shader, one pipeline for both): its flippers rowing in turn, its
 * head stretching out and back
 */
const TURTLE_MOTION = /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * 0.045 + hubSeed * 6.2831;
      vec3 hubB = transformed;
      hubB.x += hubIs(1.0) * sin(hubT * 1.5 + sign(hubB.y) * 1.5708 + hubB.x) * 0.4
        + hubIs(2.0) * 0.35 * sin(hubT * 0.4 + hubSeed * 4.0);
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * 4.0, sin(hubA) * 4.0,
        abs(sin(hubT * 1.5)) * 0.08);`;

/**
 * The ibex on its rock (shared word for word with the sandstone pillars' gorals: one
 * shader, one pipeline for both): looking round, lowering its horns; two hops and a
 * half turn now and then
 */
const IBEX_MOTION = /* motion */ `
      float hubL = hubT * 0.09 + hubSeed * 3.0;
      float hubS = clamp(fract(hubL) / 0.12, 0.0, 1.0);
      float hubHop = abs(sin(hubS * 6.2831)) * step(hubS, 0.999);
      float hubLook = sin(hubT * 0.5 + hubSeed * 8.0);
      vec3 hubNeck = vec3(2.0, 0.0, 4.2);
      vec3 hubB = mix(transformed, hubTurn(hubPitch(transformed - hubNeck,
        -0.6 * smoothstep(0.3, 0.9, hubLook)), 0.5 * sin(hubT * 0.7 + hubSeed * 5.0)) + hubNeck,
        hubIs(2.0));
      hubP = hubTurn(hubPitch(hubB, hubHop * 0.18),
        (floor(hubL) + smoothstep(0.0, 1.0, hubS)) * 3.1416) + vec3(0.0, 0.0, hubHop * 2.2);`;

// ---- Les piliers de grès (tools/hub/sandstone_biome.py) ----

/** Le rhinopithèque doré : sa fourrure dorée orangée, son dos plus brun, son visage bleu */
const GOLD_MONKEY = "#e39a3a";
const GOLD_MONKEY_BACK = "#a86a2c";
const GOLD_MONKEY_FACE = "#9fd3e6";
const GOLD_MONKEY_DARK = "#3c2a20";

/**
 * Un rhinopithèque doré à quatre pattes tourné vers +x, le gabarit du yack (ses parties
 * aux mêmes places : il fouille le sol, tête baissée, puis la relève et regarde
 * alentour, sa longue queue balancée, YAK_MOTION ; deux par groupe, à 9 l'un de
 * l'autre) : un corps rond doré au dos brun, ses pattes dans le corps, sa tête ronde
 * au visage bleu clair et au nez retroussé, sa longue queue qui pend
 */
function goldMonkey(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    for (const x of [-1.3, 1.5]) {
      for (const y of [-0.6, 0.6]) {
        tube(
          b,
          [
            [x, y, 2.4],
            [x + 0.2, y, -0.6],
          ],
          [0.42, 0.3],
          GOLD_MONKEY,
          5
        );
      }
    }
    egg(b, [0, 0, 3.1], 2.2, 1.25, 1.3, GOLD_MONKEY, GOLD_MONKEY_BACK);
  });
  part(k, HEAD, () => {
    egg(b, [3.1, 0, 4.4], 1.05, 1.0, 1.0, GOLD_MONKEY);
    egg(b, [3.85, 0, 4.25], 0.4, 0.62, 0.55, GOLD_MONKEY_FACE);
    b.box([4.2, 0, 4.45], 0.2, 0.3, 0.18, 0, GOLD_MONKEY_DARK);
  });
  part(k, TAIL, () => {
    tube(
      b,
      [
        [-2, 0, 3.4],
        [-3.1, 0, 2.6],
        [-3.5, 0, 1.0],
        [-3.2, 0, 0.2],
      ],
      [0.32, 0.28, 0.22, 0],
      GOLD_MONKEY_BACK,
      4
    );
  });
}

/** Le goral : sa robe gris-brun, sa gorge pâle, ses petites cornes noires */
const GORAL = "#8a7a68";
const GORAL_DARK = "#5d5246";
const GORAL_PALE = "#d8cdb8";
const GORAL_HORN = "#2c2622";

/**
 * Un goral tourné vers +x, le gabarit du bouquetin (ses parties aux mêmes places : il
 * regarde alentour, baisse la tête, deux bonds et un demi-tour de temps en temps,
 * IBEX_MOTION) : plus trapu, ses pattes dans le corps, sa gorge pâle, deux petites
 * cornes droites qui pointent en arrière
 */
function goral(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    for (const x of [-1.5, 1.5]) {
      for (const y of [-0.6, 0.6]) {
        tube(
          b,
          [
            [x, y, 2.4],
            [x, y, -1.2],
          ],
          [0.38, 0.3],
          GORAL_DARK,
          5
        );
      }
    }
    egg(b, [0, 0, 3.1], 2.5, 1.15, 1.2, GORAL, GORAL_DARK);
    egg(b, [-2.4, 0, 3.6], 0.35, 0.3, 0.4, GORAL_DARK);
  });
  part(0, HEAD, () => {
    egg(b, [2.6, 0, 4.6], 0.9, 0.7, 0.95, GORAL);
    egg(b, [3.4, 0, 4.4], 0.55, 0.45, 0.45, GORAL_PALE);
    for (const y of [-1, 1]) {
      b.prism(
        [2.4, 0.3 * y, 5.4],
        [1.9, 0.35 * y, 6.6],
        0.18,
        0.04,
        3,
        GORAL_HORN
      );
      b.tri(
        [2.2, 0.6 * y, 5.3],
        [2.1, 1.1 * y, 5.6],
        [2.4, 0.7 * y, 5.6],
        GORAL_DARK,
        true
      );
    }
  });
}

// ---- La côte de basalte (tools/hub/basalt_biome.py) ----

/** Le macareux : son dos noir, son plastron blanc, ses joues grises, son bec orange */
const PUFFIN = "#26242a";
const PUFFIN_WHITE = "#f3f1ea";
const PUFFIN_CHEEK = "#d9d6d0";
const PUFFIN_BEAK = "#ec6a2a";
const PUFFIN_BEAK_TIP = "#f2c23a";

/**
 * Un macareux tourné vers +x, le gabarit du pigeon (ses parties aux mêmes places : il
 * picore de son geste et s'envole avec les deux autres, PIGEON_MOTION) : dressé, le dos
 * et la queue noirs, le plastron blanc, une grosse tête aux joues pâles, son bec
 * triangulaire orange et jaune, ses pattes orange dans le corps
 */
function puffin(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    egg(b, [0, 0, 0.95], 0.8, 0.6, 0.62, PUFFIN_WHITE, PUFFIN);
    egg(b, [-0.25, 0, 1.05], 0.75, 0.5, 0.5, PUFFIN);
    b.tri([-0.7, -0.2, 1.05], [-0.7, 0.2, 1.05], [-1.3, 0, 1.0], PUFFIN, true);
    for (const y of [-0.22, 0.22]) {
      b.tri([0, y, 0.5], [0.35, y, 0.5], [0.15, y, 0], PUFFIN_BEAK, true);
    }
  });
  part(k, HEAD, () => {
    egg(b, [0.72, 0, 1.45], 0.36, 0.32, 0.34, PUFFIN, PUFFIN);
    egg(b, [0.86, 0, 1.4], 0.24, 0.34, 0.22, PUFFIN_CHEEK);
    b.tri(
      [1.02, -0.1, 1.56],
      [1.02, 0.1, 1.56],
      [1.42, 0, 1.36],
      PUFFIN_BEAK,
      true
    );
    b.tri(
      [1.02, -0.1, 1.24],
      [1.02, 0.1, 1.24],
      [1.42, 0, 1.36],
      PUFFIN_BEAK_TIP,
      true
    );
  });
  part(k, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [0.4, y * 0.3, 1.25],
        [-0.7, y * 0.3, 1.2],
        [-0.3, y * 1.4, 1.25],
        PUFFIN,
        true
      );
    }
  });
}

/** Le phoque : gris tacheté, son ventre clair, ses nageoires sombres */
const SEAL = "#7d828a";
const SEAL_BACK = "#5f646c";
const SEAL_BELLY = "#b9b8b0";
const SEAL_DARK = "#3d4046";

/**
 * Un phoque couché tourné vers +x, le gabarit de la tortue (ses parties aux mêmes
 * places : il rampe en rond de son geste, TURTLE_MOTION) : un long corps en fuseau, le
 * dos plus sombre, le ventre clair, sa tête ronde au museau court, ses nageoires de
 * devant (qui rament) et sa queue en deux palettes (dans le corps)
 */
function seal(b: LowPolyBuilder, part: Part) {
  part(0, BODY, () => {
    egg(b, [-0.2, 0, 0.95], 2.9, 1.15, 0.95, SEAL_BELLY, SEAL_BACK);
    egg(b, [-0.4, 0, 1.25], 2.4, 0.95, 0.7, SEAL, SEAL_BACK);
    for (const y of [-1, 1]) {
      b.tri(
        [-2.8, 0.15 * y, 0.7],
        [-4.1, 0.9 * y, 0.35],
        [-3.9, 0.1 * y, 0.25],
        SEAL_DARK,
        true
      );
    }
  });
  part(0, HEAD, () => {
    egg(b, [2.7, 0, 1.55], 0.85, 0.75, 0.72, SEAL, SEAL_BACK);
    egg(b, [3.45, 0, 1.4], 0.4, 0.4, 0.32, SEAL_BELLY);
    b.box([3.8, 0, 1.38], 0.16, 0.22, 0.16, 0, SEAL_DARK);
  });
  part(0, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [1.2, 0.9 * y, 0.7],
        [1.0, 2.0 * y, 0.15],
        [0.2, 1.4 * y, 0.2],
        SEAL_DARK,
        true
      );
    }
  });
}

// ---- La toundra (tools/hub/tundra_biome.py) ----

/** Le bœuf musqué : sa robe brun sombre, sa selle claire, ses bas pâles, ses cornes */
const MUSKOX = "#4a3a2e";
const MUSKOX_DARK = "#2f241d";
const MUSKOX_SADDLE = "#b59e80";
const MUSKOX_LEG = "#d8cbb4";
const MUSKOX_HORN = "#e3d6bc";

/**
 * Un bœuf musqué tourné vers +x (~7,5 de long, son garrot ~5,5 de haut), le gabarit du
 * yack (ses parties aux mêmes places : il broute de son geste, YAK_MOTION) : un corps
 * trapu sous sa longue toison qui tombe presque au sol (le haut de ses pattes DEDANS),
 * une selle claire sur le dos, ses bas pâles, sa tête basse, ses cornes en casque qui
 * descendent le long des joues et remontent en crochet
 */
function muskox(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    for (const x of [-1.8, 1.7]) {
      for (const y of [-0.7, 0.7]) {
        tube(
          b,
          [
            [x, y, 1.6],
            [x, y, -1.2],
          ],
          [0.42, 0.36],
          MUSKOX_LEG,
          5
        );
      }
    }
    egg(b, [0, 0, 3.5], 3.2, 1.6, 1.6, MUSKOX);
    egg(b, [0, 0, 2.2], 3, 1.75, 1.2, MUSKOX_DARK);
    egg(b, [0.6, 0, 4.7], 1.7, 1.1, 0.7, MUSKOX_SADDLE);
  });
  part(k, HEAD, () => {
    egg(b, [3.7, 0, 3.2], 1.1, 0.85, 1, MUSKOX);
    egg(b, [4.6, 0, 2.8], 0.55, 0.6, 0.5, MUSKOX_SADDLE);
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [3.4, 0.2 * y, 4.15],
          [3.6, 1 * y, 3.6],
          [3.9, 1.35 * y, 2.8],
          [4.4, 1.6 * y, 3.4],
        ],
        [0.42, 0.34, 0.22, 0],
        MUSKOX_HORN,
        4
      );
    }
  });
  part(k, TAIL, () => {
    egg(b, [-3.1, 0, 3.6], 0.45, 0.4, 0.6, MUSKOX_DARK);
  });
}

/** Le lagopède : blanc, son dos tacheté de brun, son sourcil rouge, ses pattes de plumes */
const PTARMIGAN = "#f3f1ea";
const PTARMIGAN_BACK = "#9a7a54";
const PTARMIGAN_RED = "#d8392e";
const PTARMIGAN_DARK = "#3a3430";

/**
 * Un lagopède tourné vers +x, le gabarit du pigeon (ses parties aux mêmes places : il
 * picore de son geste et s'envole avec les deux autres, PIGEON_MOTION) : rond et
 * blanc, le dos brun tacheté, un sourcil rouge, la queue sombre, ses ailes blanches
 */
function ptarmigan(b: LowPolyBuilder, part: Part, k: number) {
  part(k, BODY, () => {
    egg(b, [0, 0, 0.95], 0.95, 0.65, 0.6, PTARMIGAN, PTARMIGAN_BACK);
    b.tri(
      [-0.7, -0.25, 1.05],
      [-0.7, 0.25, 1.05],
      [-1.4, 0, 1.15],
      PTARMIGAN_DARK,
      true
    );
    for (const y of [-0.25, 0.25]) {
      b.tri([0, y, 0.5], [0.3, y, 0.5], [0.15, y, 0], PTARMIGAN, true);
    }
  });
  part(k, HEAD, () => {
    egg(b, [0.82, 0, 1.38], 0.34, 0.3, 0.32, PTARMIGAN);
    b.box([0.9, 0, 1.6], 0.22, 0.42, 0.08, 0, PTARMIGAN_RED);
    b.tri(
      [1.1, -0.07, 1.36],
      [1.1, 0.07, 1.36],
      [1.3, 0, 1.3],
      PTARMIGAN_DARK,
      true
    );
  });
  part(k, LIMB, () => {
    for (const y of [-1, 1]) {
      b.tri(
        [0.45, y * 0.3, 1.25],
        [-0.75, y * 0.3, 1.2],
        [-0.3, y * 1.5, 1.25],
        PTARMIGAN,
        true
      );
    }
  });
}

/**
 * Its stride at `t` (as its motion's shader works it out): where it is (model units),
 * its legs' phase (a foot down each time it passes π/2 + kπ) and how much it walks
 * (0 still .. 1 striding: slowing down at its lane's ends, turning round)
 */
export const treantStride = (seed: number, t: number) => {
  const lap = fract(t / TREANT_LAP + seed);
  const back = lap >= 0.5 ? 1 : 0;
  const q = fract(lap * 2);
  const u = clamp01(q / TREANT_SHARE);
  const turning = clamp01((q - TREANT_SHARE) / (1 - TREANT_SHARE));
  const { x, y } = treantPlace(seed, t);
  return {
    x,
    y,
    phase:
      (back * 2 * TREANT_WALK + TREANT_WALK * (1 - Math.cos(Math.PI * u))) *
        TREANT_STRIDE +
      TAU * turning,
    moving: Math.max(
      clamp01(Math.sin(Math.PI * u) * 2.5),
      0.6 * Math.sin(Math.PI * turning)
    ),
  };
};

export const WILDLIFE: Record<string, WildType> = {
  /**
   * Up an oak's trunk, a pause under its leaves, down again head first, a pause at
   * its foot: a slow spiral, its tail flicking
   */
  squirrel: {
    reach: 16,
    rides: "oak",
    range: 0.35,
    build: squirrel,
    motion: /* motion */ `
      float hubC = fract(hubT * 0.05 + hubSeed);
      float hubZ = 1.5 + 9.0 * (smoothstep(0.0, 0.35, hubC) - smoothstep(0.5, 0.85, hubC));
      float hubA = hubSeed * 6.2831 + hubZ * 0.5;
      float hubFlip = 3.1416 * (smoothstep(0.37, 0.47, hubC) - smoothstep(0.87, 0.97, hubC));
      float hubGo = step(hubC, 0.35) + step(0.5, hubC) * step(hubC, 0.85);
      vec3 hubB = transformed * hubSize;
      hubB.y += hubIs(3.0) * sin(hubT * 5.0 + hubSeed * 9.0) * 0.25 * hubB.z;
      hubB.x += hubGo * sin(hubT * 12.0) * 0.12;
      float hubCf = cos(hubFlip);
      float hubSf = sin(hubFlip);
      // (on the bark: its length along the trunk, its back out of it)
      hubP = hubTurn(vec3(hubB.z + (2.4 - 0.05 * hubZ) * 0.92,
        hubB.x * hubSf + hubB.y * hubCf, hubB.x * hubCf - hubB.y * hubSf), hubA)
        + vec3(0.0, 0.0, hubZ);`,
    // (red, grey, dark)
    tints: [
      [1, 0.55, 0.3],
      [0.72, 0.72, 0.76],
      [0.6, 0.38, 0.26],
    ],
  },
  /**
   * Two in a jungle tree: one climbing its trunk hand over hand and down again, one
   * hanging from a branch under its leaves, swinging; their tails swaying
   */
  monkey: {
    reach: 32,
    rides: "jungletree",
    build: (b, part) => {
      monkey(b, part, 0);
      monkey(b, part, 1);
    },
    motion: /* motion */ `
      float hubC = fract(hubT * 0.04 + hubSeed);
      float hubUp = smoothstep(0.05, 0.4, hubC) - smoothstep(0.55, 0.9, hubC);
      float hubZ = 9.0 + 9.0 * hubUp;
      float hubGo = step(0.05, hubC) * step(hubC, 0.4) + step(0.55, hubC) * step(hubC, 0.9);
      vec3 hubB = transformed;
      hubB.y += hubIs(3.0) * sin(hubT * 2.5 + hubK * 2.0) * 0.3 * (-hubB.z - 4.0);
      hubB *= hubSize;
      vec3 hubClimb = hubTurn(hubB + vec3(3.0 - hubZ / 26.0 + 0.95 * hubSize, 0.0, 0.0),
        hubSeed * 6.2831 + 2.0)
        + vec3(0.0, 0.0, hubZ + hubGo * abs(sin(hubT * 5.0)) * 0.35);
      float hubS = 0.55 * sin(hubT * 2.4 + hubSeed * 6.2831);
      vec3 hubSwing = hubTurn(hubPitch(hubB + vec3(0.9 * hubSize, 0.0, 0.0), hubS), 1.2)
        + vec3(7.0, 3.0, 21.0);
      hubP = mix(hubClimb, hubSwing, step(0.5, hubK));`,
    // (brown, golden, grey)
    tints: [
      [0.62, 0.42, 0.28],
      [0.95, 0.7, 0.36],
      [0.5, 0.5, 0.54],
    ],
  },
  /**
   * Half under the water, gliding slowly round, its tail sweeping; its jaws open wide
   * now and then
   */
  crocodile: {
    reach: 16,
    build: crocodile,
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * 0.05 + hubSeed * 6.2831;
      float hubJ = fract(hubT * 0.06 + hubSeed * 3.0);
      float hubOpen = 0.6 * smoothstep(0.7, 0.8, hubJ) * (1.0 - smoothstep(0.93, 1.0, hubJ));
      vec3 hubB = mix(transformed,
        hubPitch(transformed - vec3(2.6, 0.0, 0.2), hubOpen) + vec3(2.6, 0.0, 0.2), hubIs(2.0));
      hubB.y += hubIs(3.0) * sin(hubT * 1.4 + hubB.x * 0.5) * 0.2 * (-4.4 - hubB.x);
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * 4.0, sin(hubA) * 4.0,
        ${SINK.crocodile.toFixed(2)} + sin(hubT * 0.7 + hubSeed * 5.0) * 0.1);`,
    // (green, a dark olive)
    tints: [
      [1, 1, 1],
      [0.78, 0.8, 0.62],
    ],
  },
  /**
   * A slow step sideways and back (as the crabs), its legs scuttling, its tail swaying
   * over its back and striking now and then
   */
  scorpion: {
    reach: 9,
    range: 0.35,
    build: scorpion,
    motion: /* motion */ `
      float hubStep = sin(hubT * 0.4 + hubSeed * 6.2831);
      float hubMoving = 1.0 - abs(hubStep);
      float hubJ = fract(hubT * 0.1 + hubSeed * 3.0);
      float hubStrike = smoothstep(0.9, 0.94, hubJ) * (1.0 - smoothstep(0.95, 1.0, hubJ));
      vec3 hubB = transformed * 0.7;
      hubB.z += hubIs(1.0) * max(0.0, sin(hubT * 10.0 + hubB.x * 3.0)) * 0.3 * hubMoving;
      hubB.x += hubIs(2.0) * (0.2 * sin(hubT * 1.3 + hubSeed * 9.0) + 0.9 * hubStrike)
        * max(0.0, hubB.z - 0.9);
      hubP = hubB + vec3(0.0, smoothstep(-0.6, 0.6, hubStep) * 6.0 - 3.0, ${SINK.scorpion.toFixed(2)});`,
    // (black, sandy, rust)
    tints: [
      [0.3, 0.27, 0.26],
      [0.95, 0.78, 0.46],
      [0.78, 0.4, 0.24],
    ],
  },
  /**
   * A herd of three in a row along the slope: each grazing, its head down, then
   * raising it and looking round, in its own time
   */
  reindeer: {
    reach: 18,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        reindeer(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubG = sin(hubT * 0.22 + hubK * 2.1 + hubSeed * 6.2831);
      float hubDown = smoothstep(-0.2, 0.5, hubG);
      float hubLook = (1.0 - hubDown) * sin(hubT * 0.9 + hubK * 1.7) * 0.5;
      float hubNod = -1.55 * hubDown + 0.07 * sin(hubT * 3.0 + hubK) * hubDown;
      vec3 hubNeck = vec3(2.8, 0.0, 5.4);
      vec3 hubB = mix(transformed,
        hubTurn(hubPitch(transformed - hubNeck, hubNod), hubLook) + hubNeck, hubIs(2.0));
      float hubHead = (fract(hubSeed * 7.3 + hubK * 0.37) > 0.5 ? 0.0 : 3.1416)
        + (fract(hubSeed * 13.1 + hubK * 0.71) - 0.5) * 0.7;
      float hubMid = 1.0 - step(0.5, abs(hubK - 1.0));
      hubP = hubTurn(hubB, hubHead) + vec3((hubK - 1.0) * 6.0,
        mix(-1.9, 2.6, hubMid) + sin(hubSeed * 40.0 + hubK) * 0.4, 0.0);`,
    // (grey-brown, pale)
    tints: [
      [0.72, 0.62, 0.54],
      [0.9, 0.86, 0.8],
    ],
  },
  /**
   * Trotting round a long loop along the slope, slowing down to sniff, off again; its
   * legs swinging, its brush swaying
   */
  fox: {
    reach: 15,
    build: fox,
    motion: FOX_MOTION,
    tints: [[1, 1, 1]],
  },
  /**
   * On a pine's top, at night only: turning its head from side to side, its eyes lit;
   * a short flight over the top now and then, then perched again
   */
  owl: {
    reach: 38,
    rides: "pine",
    build: owl,
    motion: /* motion */ `
      float hubShown = smoothstep(0.45, 0.75, uNight);
      // (a white one: on a snowed fir, SWAY's snowpine bending 3 for the pine's 4)
      #ifdef USE_INSTANCING_COLOR
        float hubSnowed = step(1.2, instanceColor.b);
      #else
        float hubSnowed = 0.0;
      #endif
      float hubC = fract(hubT * 0.05 + hubSeed * 7.0);
      float hubFly = smoothstep(0.78, 0.82, hubC) * (1.0 - smoothstep(0.95, 0.99, hubC));
      vec3 hubB = hubFlap(transformed, hubIs(1.0), mix(-1.3, sin(hubT * 9.0) * 0.7, hubFly));
      hubB *= hubSize;
      hubB = mix(hubB, hubTurn(transformed * hubSize, 1.3 * sin(hubT * 0.45 + hubSeed * 9.0)), hubIs(2.0));
      hubP = (hubTurn(hubB, hubSeed * 6.2831)
        + vec3(0.0, 0.0, 27.4 + 0.4 * hubSnowed + hubFly * (3.0 + 0.3 * sin(hubT * 9.0))))
        * hubShown;
      hubRide = mix(1.0, 0.75, hubSnowed);`,
    // (tawny, grey, the snowed firs' white one (its blue over 1.2: `hubSnowed`): the
    // red at 1, its eyes' glow kept)
    tints: [
      [1, 0.82, 0.62],
      [1, 1, 1.02],
      [1, 1.12, 1.3],
    ],
  },
  /**
   * Sitting on a water lily (the lilies' leaf at -3.6, 3.4: no flower on it),
   * breathing; a leap straight up now and then, landing turned another way
   */
  frog: {
    reach: 10,
    range: 0.35,
    build: frog,
    motion: /* motion */ `
      float hubL = hubT * 0.13 + hubSeed * 5.0;
      float hubS = clamp(fract(hubL) / 0.1, 0.0, 1.0);
      float hubHead = (floor(hubL) + smoothstep(0.0, 1.0, hubS)) * 2.4 + hubSeed * 6.2831;
      vec3 hubB = transformed * hubSize;
      hubB.z *= 1.0 + 0.08 * sin(hubT * 3.0 + hubSeed * 6.0);
      hubB.z -= hubIs(1.0) * sin(3.1416 * hubS) * 0.7 * hubSize;
      hubP = hubTurn(hubB, hubHead) + vec3(-3.6, 3.4, 0.4 + 6.0 * hubS * (1.0 - hubS));`,
    // (green, a brown one)
    tints: [
      [1, 1, 1],
      [0.92, 0.7, 0.5],
    ],
  },
  /**
   * Three wading in the shallows: each dipping its neck to the water and raising it,
   * in its own time; one of them on one leg
   */
  flamingo: {
    reach: 12,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        flamingo(b, part, k);
      }
    },
    motion: FLAMINGO_MOTION,
    // (pink, a paler one)
    tints: [
      [1, 1, 1],
      [1.05, 1.12, 1.1],
    ],
  },
  /**
   * La bambouseraie : le panda roux dans le sous-bois, trottant du pas du renard (le
   * même shader), sa queue annelée balancée
   */
  redpanda: {
    reach: 15,
    build: redPanda,
    motion: FOX_MOTION,
    tints: [[1, 1, 1]],
  },
  /**
   * Trois grues dans une clairière de la bambouseraie, picorant du geste des flamants
   * (le même shader), l'une sur une patte
   */
  crane: {
    reach: 12,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        crane(b, part, k);
      }
    },
    motion: FLAMINGO_MOTION,
    tints: [[1, 1, 1]],
  },
  /**
   * La toundra : deux bœufs musqués broutant dans la plaine, du geste des yacks (le
   * même shader), leur tête baissée un moment puis relevée
   */
  muskox: {
    reach: 15,
    build: (b, part) => {
      for (let k = 0; k < 2; k++) {
        muskox(b, part, k);
      }
    },
    motion: YAK_MOTION,
    // (brun sombre, plus roux)
    tints: [
      [1, 1, 1],
      [1.25, 1.1, 0.95],
    ],
  },
  /**
   * Trois lagopèdes picorant dans la plaine, du geste des pigeons (le même shader) ;
   * de temps en temps ils s'envolent ensemble, un tour, et se reposent
   */
  ptarmigan: {
    reach: 10,
    range: 0.35,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        ptarmigan(b, part, k);
      }
    },
    motion: PIGEON_MOTION,
    tints: [[1, 1, 1]],
  },
  /**
   * La côte de basalte : trois macareux au bord de la falaise, du geste des pigeons (le
   * même shader) ; de temps en temps ils s'envolent ensemble, un tour, et se reposent
   */
  puffin: {
    reach: 10,
    // (vus de plus loin que les petites bêtes : seuls sur la lande rase, près des
    // belvédères)
    range: 0.6,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        puffin(b, part, k);
      }
    },
    motion: PIGEON_MOTION,
    tints: [[1, 1, 1]],
  },
  /**
   * Un phoque sur les rochers bas, rampant lentement en rond, du geste des tortues (le
   * même shader)
   */
  seal: {
    reach: 12,
    // (vus de plus loin que les petites bêtes : seuls sur la lande rase, près des
    // belvédères)
    range: 0.6,
    build: seal,
    motion: TURTLE_MOTION,
    // (gris, plus brun)
    tints: [
      [1, 1, 1],
      [1.12, 1, 0.86],
    ],
  },
  /**
   * Les piliers de grès : deux rhinopithèques dorés sur une corniche, fouillant le
   * sol puis levant la tête, du geste des yacks (le même shader), leur queue balancée
   */
  goldmonkey: {
    reach: 15,
    build: (b, part) => {
      for (let k = 0; k < 2; k++) {
        goldMonkey(b, part, k);
      }
    },
    motion: YAK_MOTION,
    // (doré, plus roux)
    tints: [
      [1, 1, 1],
      [1.06, 0.9, 0.82],
    ],
  },
  /**
   * Un goral sur une vire de la falaise, du geste des bouquetins (le même shader) :
   * il regarde alentour, deux bonds et un demi-tour de temps en temps
   */
  goral: {
    reach: 13,
    build: goral,
    motion: IBEX_MOTION,
    // (gris-brun, plus gris)
    tints: [
      [1, 1, 1],
      [0.9, 0.95, 1],
    ],
  },
  /**
   * Crawling slowly round on the sand, its flippers rowing in turn, its head
   * stretching out and back
   */
  turtle: {
    reach: 9,
    range: 0.35,
    build: turtle,
    motion: TURTLE_MOTION,
    // (green, a brown shell)
    tints: [
      [1, 1, 1],
      [1.1, 0.82, 0.62],
    ],
  },
  /**
   * Still on its stone, doing push-ups; then a dash along the slope, wriggling, to
   * another spot, still again
   */
  lizard: {
    reach: 11,
    range: 0.35,
    build: lizard,
    motion: /* motion */ `
      float hubL = hubT * 0.15 + hubSeed * 4.0;
      float hubN = floor(hubL);
      float hubF = hubL - hubN;
      float hubU = smoothstep(0.0, 0.07, hubF);
      float hubFrom = sin((hubN - 1.0) * 2.4 + hubSeed * 6.2831) * 4.5;
      float hubTo = sin(hubN * 2.4 + hubSeed * 6.2831) * 4.5;
      float hubDash = hubU * (1.0 - hubU) * 4.0;
      vec3 hubB = transformed;
      hubB.y += sin(hubT * 28.0 + hubB.x * 1.6) * 0.22 * hubDash
        + hubIs(3.0) * sin(hubT * 1.1 + hubSeed * 7.0) * 0.12 * (-1.3 - hubB.x);
      hubB.z += max(0.0, sin(hubT * 5.0)) * 0.3 * step(0.45, hubF) * step(hubF, 0.7)
        * (1.0 - hubIs(1.0)) * smoothstep(-1.3, 1.7, hubB.x);
      hubP = hubTurn(hubB, hubTo > hubFrom ? 0.0 : 3.1416)
        + vec3(mix(hubFrom, hubTo, hubU), 0.0, ${SINK.lizard.toFixed(2)});`,
    // (sandy, green, rust)
    tints: [
      [0.98, 0.86, 0.6],
      [0.6, 0.88, 0.5],
      [0.9, 0.5, 0.34],
    ],
  },
  /**
   * Standing on its rock, looking round, lowering its horns; two hops and a half turn
   * now and then
   */
  ibex: {
    reach: 13,
    build: ibex,
    motion: IBEX_MOTION,
    // (brown, grey)
    tints: [
      [0.74, 0.6, 0.46],
      [0.8, 0.8, 0.8],
    ],
  },
  /**
   * Bounding along the slope from one end of its run to the other, then sitting up,
   * its ears high, turning round, off again
   */
  hare: {
    reach: 11,
    range: 0.35,
    build: hare,
    motion: /* motion */ `
      float hubL = hubT * 0.07 + hubSeed * 3.0;
      float hubF = fract(hubL);
      float hubWay = mod(floor(hubL), 2.0) < 0.5 ? 1.0 : -1.0;
      float hubRun = clamp(hubF / 0.45, 0.0, 1.0);
      float hubMove = sin(hubRun * 3.1416);
      float hubSit = smoothstep(0.5, 0.58, hubF) * (1.0 - smoothstep(0.8, 0.88, hubF));
      vec3 hubB = hubPitch(transformed + vec3(1.0, 0.0, 0.0),
        0.85 * hubSit + 0.25 * cos(hubT * 6.0) * hubMove) - vec3(1.0, 0.0, 0.0);
      hubP = hubTurn(hubB, (hubWay > 0.0 ? 0.0 : 3.1416) + 3.1416 * smoothstep(0.88, 1.0, hubF))
        + vec3(hubWay * 6.0 * (2.0 * smoothstep(0.0, 1.0, hubRun) - 1.0), 0.0,
          abs(sin(hubT * 6.0)) * hubMove * 1.5);`,
    tints: [[1, 1, 1]],
  },
  /**
   * Perched on a jungle tree's top by day; a loop round it now and then, beating its
   * wings, back onto its perch
   */
  parrot: {
    reach: 50,
    rides: "jungletree",
    build: parrot,
    motion: /* motion */ `
      float hubShown = 1.0 - smoothstep(0.4, 0.7, uNight);
      float hubU = clamp(fract(hubT * 0.06 + hubSeed * 3.0) / 0.3, 0.0, 1.0);
      float hubFly = smoothstep(0.0, 0.08, hubU) * (1.0 - smoothstep(0.92, 1.0, hubU));
      float hubTh = 6.2831 * smoothstep(0.0, 1.0, hubU);
      float hubBeta = hubSeed * 6.2831;
      vec3 hubB = hubSize * hubPitch(hubFlap(transformed, hubIs(1.0),
        mix(-1.3, sin(hubT * 13.0) * 0.8, hubFly)), -0.9 * hubFly);
      vec3 hubC = vec3(10.0 * (1.0 - cos(hubTh)), 10.0 * sin(hubTh),
        36.0 + 4.0 * sin(3.1416 * hubU));
      hubP = (hubTurn(hubB, hubBeta + hubTh + 1.5708) + hubTurn(hubC, hubBeta)) * hubShown;`,
    // (red, blue, green)
    tints: [
      [1.1, 0.26, 0.2],
      [0.26, 0.5, 1.15],
      [0.36, 0.95, 0.34],
    ],
  },
  /**
   * Four fluttering in fast wandering loops over the wastes, at night only (folded
   * away by day)
   */
  bat: {
    // (the mine's flying up to its rooms' roof: CAVE_BATS)
    reach: 72,
    build: (b, part) => {
      for (let k = 0; k < 4; k++) {
        bat(b, part, k);
      }
    },
    // (in the mine: CAVE_BAT_MOTION, out by day too)
    motion: /* motion */ `
      if (hubHue > ${num(CAVE_BAT_HUE - 0.5)}) {
        ${CAVE_BAT_MOTION}
      } else {
      float hubShown = smoothstep(0.45, 0.75, uNight);
      float hubU = hubT * 1.1 + hubK * 2.1 + hubSeed * 6.2831;
      float hubV = hubT * 0.8 + hubK * 1.3 + hubSeed * 3.7;
      float hubW = hubT * 2.9 + hubK * 4.1;
      vec3 hubC = vec3(sin(hubU) * 13.0 + sin(hubW) * 3.0,
        cos(hubV) * 13.0 + cos(hubW * 1.3) * 3.0,
        14.0 + 4.0 * sin(hubT * 1.3 + hubK * 0.9) + 1.5 * sin(hubW * 1.7));
      vec2 hubGo = vec2(cos(hubU) * 14.3 + cos(hubW) * 8.7,
        -sin(hubV) * 10.4 - sin(hubW * 1.3) * 11.3);
      hubP = (hubC + hubTurn(hubFlap(transformed, hubIs(1.0),
        0.2 + 0.9 * sin(hubT * 20.0 + hubK * 2.0)), atan(hubGo.y, hubGo.x))) * hubShown;
      }`,
    // (grey, brown)
    tints: [
      [1, 1, 1],
      [1.15, 0.9, 0.75],
    ],
  },
  /**
   * Three waddling round in a line on the ice, rocking from one foot to the other,
   * their flippers out
   */
  penguin: {
    reach: 11,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        penguin(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * (hubT * 0.1 - hubK * 0.55) + hubSeed * 6.2831;
      float hubRock = sin(hubT * 5.0 + hubK * 2.0);
      vec3 hubB = transformed;
      hubB.y += hubIs(1.0) * sign(hubB.y) * (0.3 + 0.25 * hubRock) * (3.1 - hubB.z) * 0.35;
      hubP = hubTurn(hubRoll(hubB, hubRock * 0.16), hubA + hubDir * 1.5708)
        + vec3(cos(hubA) * 6.0, sin(hubA) * 6.0, 0.0);`,
    tints: [[1, 1, 1]],
  },
  /**
   * Gorge rouage's (gorge_places.py). A pair by their burrow on the plateaus' grass:
   * one standing up on its hips, looking round, a whistle (its head jerking up) now
   * and then, down on all fours a while; the other grazing out in the grass, running
   * home, gone down the hole, peeking out, off grazing again
   */
  marmot: {
    reach: 11,
    range: 0.4,
    build: (b, part) => {
      for (let k = 0; k < 2; k++) {
        marmot(b, part, k);
      }
      burrow(b, part);
    },
    motion: /* motion */ `
      vec3 hubB = transformed;
      vec3 hubNeck = vec3(1.6, 0.0, 1.6);
      if (hubK > 1.5) {
        hubP = hubB;
      } else if (hubK < 0.5) {
        float hubW = fract(hubT * 0.045 + hubSeed * 7.0);
        float hubUp = smoothstep(0.0, 0.08, hubW) * (1.0 - smoothstep(0.66, 0.74, hubW));
        float hubCall = step(0.88, fract(hubT * 0.5 + hubSeed)) * hubUp;
        hubB = mix(hubB, hubTurn(hubPitch(hubB - hubNeck, 0.4 * hubCall),
          0.9 * sin(hubT * 0.8 + hubSeed * 5.0) * hubUp) + hubNeck, hubIs(2.0));
        vec3 hubHip = vec3(${numList(MARMOT_HIP)});
        hubB = hubPitch(hubB - hubHip, 1.3 * hubUp) + hubHip;
        hubP = hubTurn(hubTurn(hubB, 2.0) + vec3(${numList(MARMOT_WATCH)}, 0.0),
          hubSeed * 6.2831);
      } else {
        float hubC = fract(hubT * 0.05 + hubSeed * 3.0);
        float hubHome = smoothstep(0.42, 0.5, hubC) * (1.0 - smoothstep(0.88, 0.96, hubC));
        float hubDown = smoothstep(0.5, 0.54, hubC) * (1.0 - smoothstep(0.62, 0.68, hubC)) * 4.2
          + smoothstep(0.62, 0.68, hubC) * (1.0 - smoothstep(0.8, 0.85, hubC)) * 1.6;
        float hubRun = smoothstep(0.42, 0.43, hubC) * (1.0 - smoothstep(0.49, 0.5, hubC))
          + smoothstep(0.88, 0.89, hubC) * (1.0 - smoothstep(0.95, 0.96, hubC));
        float hubGraze = 1.0 - smoothstep(0.38, 0.42, hubC) + smoothstep(0.96, 0.98, hubC);
        float hubBack = step(0.4, hubC) * step(hubC, 0.56);
        hubB = mix(hubB, hubPitch(hubB - hubNeck, -0.6 * hubGraze
          * (0.6 + 0.4 * sin(hubT * 3.0 + hubSeed * 4.0))) + hubNeck, hubIs(2.0));
        hubB.y += hubIs(3.0) * sin(hubT * 2.0) * 0.2;
        hubB.z += abs(sin(hubT * 14.0)) * 0.6 * hubRun;
        hubP = hubTurn(hubTurn(hubB, hubBack * 3.1416)
          + vec3(${MARMOT_FIELD.toFixed(1)} * (1.0 - hubHome), 0.0, -hubDown),
          hubSeed * 6.2831);
      }`,
    // (brown, grey)
    tints: [
      [1, 1, 1],
      [0.86, 0.86, 0.9],
    ],
  },
  /**
   * On its stone at the torrent's edge, bobbing on its legs as it watches the water;
   * now and then a quick flight low along the bank, its wings whirring, and back
   */
  dipper: {
    reach: 16,
    range: 0.4,
    build: dipper,
    motion: /* motion */ `
      vec3 hubB = transformed;
      if (hubK > 0.5) {
        hubP = hubB;
      } else {
        float hubF = clamp((fract(hubT * 0.07 + hubSeed * 5.0) - 0.7) / 0.18, 0.0, 1.0);
        float hubFly = smoothstep(0.0, 0.06, hubF) * (1.0 - smoothstep(0.94, 1.0, hubF));
        float hubBob = (1.0 - hubFly) * max(0.0, sin(hubT * 7.0))
          * step(0.3, sin(hubT * 0.9 + hubSeed * 6.0));
        hubB = hubFlap(hubB, hubIs(1.0), mix(-1.3, sin(hubT * 24.0) * 0.9, hubFly));
        hubB = hubPitch(hubB, -0.25 * hubBob);
        hubB.z -= hubBob * 0.3 * step(0.7, transformed.z);
        float hubOut = sin(3.1416 * hubF);
        hubP = hubTurn(hubB, step(0.5, hubF) * 3.1416)
          + vec3(13.0 * hubOut, 0.0, 2.4 * hubOut);
      }`,
    tints: [[1, 1, 1]],
  },
  /**
   * A copper falcon gliding in wide circles high over the gorge's rims, banking
   * into its turn, its circle breathing; a few beats of its wings now and then; gone
   * to roost at night
   */
  falcon: {
    reach: 96,
    range: 0.9,
    build: resized(falcon, FALCON_SIZE),
    motion: /* motion */ `
      float hubShown = 1.0 - smoothstep(0.55, 0.85, uNight);
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * ${FALCON_RING.speed.toFixed(2)} + hubSeed * 6.2831;
      float hubR = ${FALCON_RING.radius.toFixed(1)} + 6.0 * sin(hubT * 0.13 + hubSeed * 9.0);
      float hubBeat = smoothstep(0.75, 0.9, sin(hubT * 0.4 + hubSeed * 11.0));
      vec3 hubB = hubRoll(hubFlap(transformed, hubIs(1.0),
        mix(0.08 * sin(hubT * 1.3), sin(hubT * 11.0) * 0.6, hubBeat)), -hubDir * 0.42);
      hubB.y += hubIs(3.0) * sin(hubT * 2.0) * 0.12
        * (${(-1.6 * FALCON_SIZE).toFixed(2)} - hubB.x);
      hubP = (hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, ${FALCON_RING.z.toFixed(1)} + 6.0 * sin(hubT * 0.21 + hubSeed * 4.0)))
        * hubShown;`,
    // (copper, bronze)
    tints: [
      [1, 1, 1],
      [0.84, 0.74, 0.66],
    ],
  },
  /**
   * The Mars of the south-west's (mars_base.py). A little explorer robot driving its
   * loop over the red sand, slowing to a near stop to scan round with its head, off
   * again; its wheels bumping, its whip antenna swaying; its eyes and its antenna's
   * tip lit
   */
  marsbot: {
    reach: 14,
    range: 0.45,
    build: marsbot,
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * 0.12 + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.95 * sin(hubU));
      float hubPace = 1.0 + 0.95 * cos(hubU);
      vec3 hubB = transformed;
      vec3 hubNeck = vec3(1.1, 0.0, 2.1);
      hubB = mix(hubB, hubTurn(hubB - hubNeck, (1.0 - smoothstep(0.0, 0.6, hubPace))
        * 1.2 * sin(hubT * 1.4 + hubSeed * 5.0)) + hubNeck, hubIs(2.0));
      hubB.y += hubIs(3.0) * sin(hubT * 3.0 + hubSeed * 7.0) * 0.12 * hubB.z;
      hubB.z += abs(sin(hubT * 8.0 + hubSeed * 3.0)) * 0.08 * min(hubPace, 1.0);
      hubP = hubTurn(hubB, atan(hubDir * ${MARSBOT_LOOP[1].toFixed(1)} * cos(hubA),
        -hubDir * ${MARSBOT_LOOP[0].toFixed(1)} * sin(hubA)))
        + vec3(cos(hubA) * ${MARSBOT_LOOP[0].toFixed(1)}, sin(hubA) * ${MARSBOT_LOOP[1].toFixed(1)}, 0.0);`,
    // (white, dusted rusty)
    tints: [
      [1, 1, 1],
      [1, 0.86, 0.72],
    ],
  },
  /**
   * A jerboa: a burst of hops out over the sand, a rest sitting up on its long legs
   * looking round, its ears turning; hops back, another rest
   */
  jerboa: {
    reach: 13,
    range: 0.35,
    build: jerboa,
    motion: /* motion */ `
      float hubC = fract(hubT * 0.08 + hubSeed * 3.0);
      float hubX = ${JERBOA_RUN.toFixed(1)} * smoothstep(0.0, 0.25, hubC)
        * (1.0 - smoothstep(0.5, 0.75, hubC));
      float hubMoving = 1.0 - step(0.25, hubC) + step(0.5, hubC) * (1.0 - step(0.75, hubC));
      float hubHop = abs(sin(hubT * 9.0));
      vec3 hubB = transformed;
      vec3 hubHip = vec3(-0.2, 0.0, 1.0);
      float hubUp = (1.0 - hubMoving) * 0.55;
      hubB = mix(hubB, hubTurn(hubB - vec3(0.8, 0.0, 2.0), (1.0 - hubMoving)
        * 0.8 * sin(hubT * 1.1 + hubSeed * 4.0)) + vec3(0.8, 0.0, 2.0), hubIs(2.0));
      hubB.x += hubIs(1.0) * (hubHop - 0.5) * 0.5 * hubMoving * (1.2 - transformed.z);
      hubB.z += hubIs(3.0) * hubHop * 0.25 * hubMoving * (-0.8 - transformed.x) * 0.3;
      hubB = mix(hubB, hubPitch(hubB - hubHip, hubUp) + hubHip, 1.0 - hubIs(1.0));
      float hubBack = step(0.5, hubC);
      hubP = hubTurn(hubB, hubBack * 3.1416)
        + vec3(hubX, 0.0, hubHop * 1.2 * hubMoving);`,
    // (sandy, reddish)
    tints: [
      [1, 1, 1],
      [1.04, 0.84, 0.72],
    ],
  } /**
   * The north mountain's (alpine_north.py). A pair grazing side by side on the high
   * pasture, each its head down a while, then raising it and looking round, its
   * tail swishing
   */,
  yak: {
    reach: 16,
    build: (b, part) => {
      for (let k = 0; k < 2; k++) {
        yak(b, part, k);
      }
    },
    motion: YAK_MOTION,
    // (dark brown, paler)
    tints: [
      [1, 1, 1],
      [1.45, 1.38, 1.3],
    ],
  },
  /**
   * Two trotting one behind the other round a wide loop over the snow, slowing down
   * to sniff, off again; at night, on their slow stretch, raising their heads to howl
   */
  wolf: {
    reach: 16,
    build: (b, part) => {
      for (let k = 0; k < 2; k++) {
        wolf(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * ${WOLF_LOOP.speed.toFixed(2)} + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.6 * sin(hubU) - hubK * ${WOLF_LOOP.gap.toFixed(2)});
      float hubPace = 0.4 + 0.6 * (1.0 + 0.6 * cos(hubU)) / 1.6;
      float hubHowl = smoothstep(0.5, 0.8, uNight) * smoothstep(0.7, 0.95, -cos(hubU));
      vec3 hubNeck = vec3(2.4, 0.0, 3.0);
      vec3 hubB = mix(transformed, hubPitch(transformed - hubNeck, 0.8 * hubHowl) + hubNeck,
        hubIs(2.0));
      hubB.x += hubIs(1.0) * sin(hubT * 9.0 + transformed.y * 3.0 + transformed.x)
        * 0.5 * hubPace * (1.6 - transformed.z) * (1.0 - hubHowl);
      hubB.y += hubIs(3.0) * sin(hubT * 2.4 + hubK * 2.0) * 0.18 * (-2.1 - hubB.x);
      hubB.z += abs(sin(hubT * 9.0 + hubK)) * 0.16 * hubPace * (1.0 - hubHowl);
      float hubR = ${WOLF_LOOP.radius.toFixed(1)};
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, 0.0);`,
    // (grey, white)
    tints: [
      [1, 1, 1],
      [1.3, 1.3, 1.32],
    ],
  },
  /**
   * A golden eagle soaring in wide slow circles high over the peaks, banking into its
   * turn, its fingered wingtips bending; a few slow beats now and then; gone to its
   * eyrie at night
   */
  eagle: {
    reach: 132,
    range: 0.9,
    build: resized(eagle, EAGLE_SIZE),
    motion: /* motion */ `
      float hubShown = 1.0 - smoothstep(0.55, 0.85, uNight);
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * ${EAGLE_RING.speed.toFixed(2)} + hubSeed * 6.2831;
      float hubR = ${EAGLE_RING.radius.toFixed(1)} + 8.0 * sin(hubT * 0.09 + hubSeed * 9.0);
      float hubBeat = smoothstep(0.8, 0.95, sin(hubT * 0.3 + hubSeed * 11.0));
      vec3 hubB = hubRoll(hubFlap(transformed, hubIs(1.0),
        mix(0.06 + 0.05 * sin(hubT * 0.9), sin(hubT * 6.0) * 0.5, hubBeat)), -hubDir * 0.35);
      hubB.y += hubIs(3.0) * sin(hubT * 1.5) * 0.1
        * (${(-2.2 * EAGLE_SIZE).toFixed(2)} - hubB.x);
      hubP = (hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, ${EAGLE_RING.z.toFixed(1)} + 8.0 * sin(hubT * 0.15 + hubSeed * 4.0)))
        * hubShown;`,
    tints: [[1, 1, 1]],
  },
  /**
   * The north-west heights' hot springs (highlands_west.py): three snow macaques round
   * a pool, one bathing to its chin and bobbing, two sitting on its raised rim's
   * sitting stone, one grooming the other's back; each now and then turning its head
   */
  macaque: {
    reach: 26,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        resized((c, p) => macaque(c, p, k), MACAQUE_SIZE)(b, part);
      }
    },
    motion: /* motion */ `
      float hubLook = sin(hubT * 0.45 + hubK * 2.1 + hubSeed * 6.2831) * 0.7;
      vec3 hubNeck = vec3(0.4, 0.0, 2.9) * ${MACAQUE_SIZE.toFixed(2)};
      vec3 hubB = mix(transformed,
        hubTurn(transformed - hubNeck, hubLook) + hubNeck, hubIs(2.0));
      float hubGroom = step(1.5, hubK);
      vec3 hubShoulder = vec3(0.6, 0.0, 2.4) * ${MACAQUE_SIZE.toFixed(2)};
      hubB = mix(hubB, hubPitch(hubB - hubShoulder,
        -0.6 * hubGroom * (0.5 + 0.5 * sin(hubT * 3.2 + hubSeed * 9.0))) + hubShoulder,
        hubIs(1.0));
      float hubBath = 1.0 - step(0.5, hubK);
      vec3 hubAt = mix(
        vec3(${(MACAQUE_RING - 0.6).toFixed(2)} + 1.8 * hubGroom, 0.3 * hubGroom,
          ${MACAQUE_SEAT.toFixed(2)}),
        vec3(4.0, -2.5, ${MACAQUE_BATH.toFixed(2)}
          + 0.15 * sin(hubT * 1.1 + hubSeed * 5.0)), hubBath);
      float hubHead = mix(3.1416, fract(hubSeed * 3.7) * 6.2831, hubBath);
      hubP = hubTurn(hubB, hubHead) + hubAt;`,
    // (grey-brown, paler)
    tints: [
      [1, 1, 1],
      [1.08, 1.06, 1.04],
    ],
  },
  /**
   * The open lands' guinguette lake (open_lands.py): a mallard swimming slow rounds,
   * her two ducklings in her wake, all three bobbing on the ripples; now and then she
   * dips her head under to feed
   */
  duck: {
    reach: 10,
    range: 0.4,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        duck(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * (hubT * ${DUCK_LOOP.speed.toFixed(2)} + hubSeed * 6.2831
        - hubK * ${DUCK_LOOP.gap.toFixed(2)});
      float hubS = mix(${DUCKLING_SIZE.toFixed(2)}, 1.0, 1.0 - step(0.5, hubK));
      float hubDip = (1.0 - step(0.5, hubK))
        * smoothstep(0.75, 0.95, sin(hubT * 0.5 + hubSeed * 9.0));
      vec3 hubNeck = vec3(1.1, 0.0, 1.0) * hubS;
      vec3 hubB = mix(transformed, hubPitch(transformed - hubNeck, -1.5 * hubDip)
        + hubNeck, hubIs(2.0));
      hubB.z += 0.08 * sin(hubT * 2.0 + hubK * 1.7 + hubSeed * 5.0) - 0.25 * hubDip;
      hubB = hubRoll(hubB, 0.05 * sin(hubT * 1.6 + hubK));
      float hubR = ${DUCK_LOOP.radius.toFixed(1)};
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, 0.0);`,
    // (brown, a paler one)
    tints: [
      [1, 1, 1],
      [1.1, 1.08, 1.04],
    ],
  },
  /**
   * The poorest biomes' (biome_fauna.py). Three pigeons pecking in front of a bench
   * of Retro City, a few steps each, their heads bobbing down; now and then the
   * three fly off together, a round over the bench, wings beating, and land again
   */
  pigeon: {
    reach: 10,
    range: 0.35,
    build: (b, part) => {
      for (let k = 0; k < 3; k++) {
        pigeon(b, part, k);
      }
    },
    motion: PIGEON_MOTION,
    // (grey, brown, dark)
    tints: [
      [1, 1, 1],
      [1.1, 0.98, 0.84],
      [0.8, 0.8, 0.86],
    ],
  },
  /**
   * The forge valley's fire salamander: slow rounds on the cinders by the lava,
   * wriggling, its legs stepping, its tail swaying; it stops now and then and turns
   * its head
   */
  salamander: {
    reach: 10,
    range: 0.35,
    build: salamander,
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * ${SALAMANDER_SPEED.toFixed(2)} + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.9 * sin(hubU));
      float hubWalk = min(1.0, 1.0 + 0.9 * cos(hubU));
      vec3 hubB = transformed;
      hubB.y += sin(hubT * 4.0 - transformed.x * 1.2) * 0.18 * hubWalk * (1.0 - hubIs(1.0));
      hubB.x += hubIs(1.0) * sin(hubT * 4.0 + sign(transformed.x) * sign(transformed.y)
        * 1.5708) * 0.3 * hubWalk;
      hubB.y += hubIs(3.0) * sin(hubT * 1.3 + hubSeed * 5.0) * 0.15 * (-1.05 - transformed.x);
      vec3 hubNeck = vec3(1.1, 0.0, 0.3);
      hubB = mix(hubB, hubTurn(hubB - hubNeck, (1.0 - hubWalk) * 0.5
        * sin(hubT * 0.9 + hubSeed * 4.0)) + hubNeck, hubIs(2.0));
      hubP = hubTurn(hubB, atan(hubDir * ${SALAMANDER_LOOP[1].toFixed(1)} * cos(hubA),
        -hubDir * ${SALAMANDER_LOOP[0].toFixed(1)} * sin(hubA)))
        + vec3(cos(hubA) * ${SALAMANDER_LOOP[0].toFixed(1)}, sin(hubA) * ${SALAMANDER_LOOP[1].toFixed(1)},
          ${SINK.salamander.toFixed(2)});`,
    // (yellow spots, orange ones)
    tints: [
      [1, 1, 1],
      [1.1, 0.72, 0.6],
    ],
  },
  /**
   * The mushroom forest's giant snail: gliding a round in four minutes, its foot
   * stretching and its shell rocking, its eye stalks waving
   */
  snail: {
    reach: 6,
    range: 0.4,
    build: snail,
    motion: /* motion */ `
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * ${SNAIL_SPEED.toFixed(3)} + hubSeed * 6.2831;
      float hubS = 0.5 + 0.5 * sin(hubT * 0.7 + hubSeed * 5.0);
      vec3 hubB = transformed;
      float hubFront = hubIs(1.0) + hubIs(2.0);
      hubB.x += hubIs(0.0) * max(0.0, transformed.x) * 0.1 * hubS + hubFront * 0.2 * hubS;
      hubB.z += hubIs(3.0) * 0.07 * sin(hubT * 0.7 + hubSeed * 5.0 + 1.0);
      vec3 hubBase = vec3(1.95 + 0.2 * hubS, 0.0, 0.95);
      float hubSide = sign(transformed.y);
      hubB = mix(hubB, hubPitch(hubTurn(hubB - hubBase, 0.3 * sin(hubT * 1.3 + hubSide
        * 1.2 + hubSeed * 7.0)), 0.25 * sin(hubT * 0.9 + hubSide)) + hubBase, hubIs(1.0));
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708)
        + vec3(cos(hubA) * ${SNAIL_RING.toFixed(1)}, sin(hubA) * ${SNAIL_RING.toFixed(1)}, ${SINK.snail.toFixed(2)});`,
    // (amber, blue, pink shells)
    tints: [
      [1, 1, 1],
      [0.72, 0.95, 1.25],
      [1.15, 0.8, 1.02],
    ],
  },
  /**
   * The mushroom forest's treant (treant.py): strolling slowly along its lane, its
   * root-legs stepping in turn, its trunk swaying from one to the other, its arms
   * swinging and its crown nodding; at each end of its lane slowing down and turning
   * round on the spot
   */
  treant: {
    reach: 72,
    range: 1,
    build: treant,
    motion: /* motion */ `
      float hubLap = fract(hubT / ${TREANT_LAP.toFixed(1)} + hubSeed);
      float hubBack = step(0.5, hubLap);
      float hubQ = fract(hubLap * 2.0);
      float hubU = clamp(hubQ / ${TREANT_SHARE.toFixed(4)}, 0.0, 1.0);
      float hubTurning = clamp((hubQ - ${TREANT_SHARE.toFixed(4)}) / ${(1 - TREANT_SHARE).toFixed(4)}, 0.0, 1.0);
      float hubX = (2.0 * hubBack - 1.0) * ${TREANT_WALK.toFixed(1)} * cos(3.1416 * hubU);
      float hubWave = hubX * ${TREANT_WAVE.toFixed(2)} + hubSeed * 6.2831;
      float hubHead = hubBack * 3.1416 + atan(${(TREANT_WEAVE * TREANT_WAVE).toFixed(3)} * cos(hubWave), 1.0)
        + 3.1416 * smoothstep(0.0, 1.0, hubTurning);
      float hubM = max(clamp(sin(3.1416 * hubU) * 2.5, 0.0, 1.0), 0.6 * sin(3.1416 * hubTurning));
      float hubPh = (hubBack * ${(2 * TREANT_WALK).toFixed(1)} + ${TREANT_WALK.toFixed(1)} * (1.0 - cos(3.1416 * hubU)))
        * ${TREANT_STRIDE.toFixed(4)} + 6.2831 * hubTurning;
      float hubSw = sin(hubPh);
      float hubSide = sign(transformed.y);
      vec3 hubHip = vec3(0.0, 0.0, 5.4);
      float hubLeg = hubIs(1.0) - hubIs(4.0);
      vec3 hubB = transformed;
      hubB = mix(hubB, hubPitch(transformed - hubHip, 0.38 * hubM * hubSw * hubLeg) + hubHip
        + vec3(0.0, 0.0, 0.9 * hubM * max(0.0, cos(hubPh) * hubLeg)), abs(hubLeg));
      vec3 hubShoulder = vec3(0.0, 0.0, 11.8);
      hubB = mix(hubB, hubPitch(transformed - hubShoulder, -0.25 * hubM * hubSw * hubSide
        + 0.07 * sin(hubT * 1.1 + hubSide + hubSeed * 5.0)) + hubShoulder, hubIs(3.0));
      vec3 hubNeck = vec3(0.0, 0.0, 13.2);
      hubB = mix(hubB, hubRoll(transformed - hubNeck, 0.06 * sin(hubT * 0.9 + hubSeed * 4.0))
        + hubNeck, hubIs(2.0));
      float hubUpper = 1.0 - abs(hubLeg);
      hubB = mix(hubB, hubRoll(hubPitch(hubB - hubHip, -0.06 * hubM), 0.07 * hubM * hubSw
        + 0.02 * sin(hubT * 0.5)) + hubHip + vec3(0.0, 0.0, 0.3 * hubM * abs(cos(hubPh))), hubUpper);
      hubP = hubTurn(hubB, hubHead) + vec3(hubX, ${TREANT_WEAVE.toFixed(1)} * sin(hubWave), 0.3);`,
    // (its bark brown, a paler, greyer one)
    tints: [
      [1, 1, 1],
      [1.15, 1.12, 1.05],
    ],
  },
};

/**
 * Where each one's body is (hub-fauna-track.ts FAUNA_TRACKS takes these in): the
 * motions above, worked out for a member's middle
 */
export const WILD_TRACKS: Record<string, FaunaTrack> = {
  squirrel: {
    members: 1,
    radius: (1.9 * WILD_SIZES.squirrel) / HOST_SCALE + 0.5,
    at: (_k, seed, t, _night, out) => {
      const { z, angle } = squirrelClimb(seed, t);
      const r = OAK_TRUNK(z) + 0.25;
      out.set(Math.cos(angle) * r, Math.sin(angle) * r, z);
      return true;
    },
  },
  monkey: {
    members: 2,
    radius: (4.6 * WILD_SIZES.monkey) / HOST_SCALE,
    at: (k, seed, t, _night, out) => {
      if (k === 0) {
        const { z, angle, radius } = monkeyClimb(seed, t);
        out.set(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius,
          z - MONKEY_MIDDLE
        );
      } else {
        const swing = 0.55 * Math.sin(t * 2.4 + seed * TAU);
        turn(
          out.set(
            MONKEY_MIDDLE * Math.sin(swing),
            0,
            -MONKEY_MIDDLE * Math.cos(swing)
          ),
          MONKEY_TURN
        );
        out.x += MONKEY_BRANCH[0];
        out.y += MONKEY_BRANCH[1];
        out.z += MONKEY_BRANCH[2];
      }
      return true;
    },
  },
  crocodile: {
    members: 1,
    radius: 7.8,
    at: (_k, seed, t, _night, out) => {
      const a = (seed > 0.5 ? 1 : -1) * t * 0.05 + seed * TAU;
      out.set(Math.cos(a) * 4, Math.sin(a) * 4, 0.3 + SINK.crocodile);
      return true;
    },
  },
  scorpion: {
    members: 1,
    radius: 2.6,
    at: (_k, seed, t, _night, out) => {
      out.set(0.4, scorpionStep(seed, t), 1.1 + SINK.scorpion);
      return true;
    },
  },
  reindeer: {
    members: 3,
    radius: 6.4,
    at: (k, seed, _t, _night, out) => {
      const spot = deerSpot(k, seed);
      turn(out.set(1.2, 0, 5.2), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      return true;
    },
  },
  fox: {
    members: 1,
    radius: 4.6,
    at: (_k, seed, t, _night, out) => {
      const a = foxPlace(seed, t);
      out.set(Math.cos(a) * 8, Math.sin(a) * 3, 2.2);
      return true;
    },
  },
  owl: {
    members: 1,
    radius: (3.4 * WILD_SIZES.owl) / HOST_SCALE,
    at: (_k, seed, t, night, out) => {
      out.set(
        0,
        0,
        PINE_TOP + (2.4 * WILD_SIZES.owl) / HOST_SCALE + owlFlight(seed, t) * 3
      );
      return night > 0.6;
    },
  },
  frog: {
    members: 1,
    radius: (2.4 * WILD_SIZES.frog) / HOST_SCALE,
    at: (_k, seed, t, _night, out) => {
      const leap = frogLeap(seed, t);
      out.set(-3.6, 3.4, 0.6 + 6 * leap * (1 - leap));
      return true;
    },
  },
  flamingo: {
    members: 3,
    radius: 5.2,
    at: (k, seed, _t, _night, out) => {
      const spot = flamingoSpot(k, seed);
      turn(out.set(0.6, 0, 4.6), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      return true;
    },
  },
  // (la bambouseraie : le panda roux au pas du renard, les grues aux places des
  // flamants)
  redpanda: {
    members: 1,
    radius: 4.4,
    at: (_k, seed, t, _night, out) => {
      const a = foxPlace(seed, t);
      out.set(Math.cos(a) * 8, Math.sin(a) * 3, 2.3);
      return true;
    },
  },
  crane: {
    members: 3,
    radius: 5.2,
    at: (k, seed, _t, _night, out) => {
      const spot = flamingoSpot(k, seed);
      turn(out.set(0.6, 0, 4.6), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      return true;
    },
  },
  // (la toundra : les bœufs musqués aux places des yacks, les lagopèdes à celles des
  // pigeons)
  muskox: {
    members: 2,
    radius: 5.4,
    at: (k, seed, _t, _night, out) => {
      const spot = yakSpot(k, seed);
      turn(out.set(1, 0, 3.4), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      return true;
    },
  },
  ptarmigan: {
    members: 3,
    radius: 1.4,
    at: (k, seed, t, _night, out) => {
      pigeonPlace(k, seed, t, out);
      return true;
    },
  },
  // (la côte de basalte : les macareux aux places des pigeons, les phoques à celles des
  // tortues)
  puffin: {
    members: 3,
    radius: 1.4,
    at: (k, seed, t, _night, out) => {
      pigeonPlace(k, seed, t, out);
      return true;
    },
  },
  seal: {
    members: 1,
    radius: 4.4,
    at: (_k, seed, t, _night, out) => {
      const a = (seed > 0.5 ? 1 : -1) * t * 0.045 + seed * TAU;
      out.set(Math.cos(a) * 4, Math.sin(a) * 4, 1.2);
      return true;
    },
  },
  // (les piliers de grès : les rhinopithèques aux places des yacks, les gorals à
  // celles des bouquetins)
  goldmonkey: {
    members: 2,
    radius: 4.4,
    at: (k, seed, _t, _night, out) => {
      const spot = yakSpot(k, seed);
      turn(out.set(1, 0, 3.4), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      return true;
    },
  },
  goral: {
    members: 1,
    radius: 4.6,
    at: (_k, seed, t, _night, out) => {
      const { hop, heading } = ibexHop(seed, t);
      turn(out.set(0.6, 0, 4.4 + hop * 2.2), heading);
      return true;
    },
  },
  turtle: {
    members: 1,
    radius: 3.6,
    at: (_k, seed, t, _night, out) => {
      const a = (seed > 0.5 ? 1 : -1) * t * 0.045 + seed * TAU;
      out.set(Math.cos(a) * 4, Math.sin(a) * 4, 0.9);
      return true;
    },
  },
  lizard: {
    members: 1,
    radius: 3.4,
    at: (_k, seed, t, _night, out) => {
      const { from, to, along } = lizardDash(seed, t);
      out.set(from + (to - from) * along, 0, 0.5 + SINK.lizard);
      return true;
    },
  },
  ibex: {
    members: 1,
    radius: 5.4,
    at: (_k, seed, t, _night, out) => {
      const { hop, heading } = ibexHop(seed, t);
      turn(out.set(0.6, 0, 4.4 + hop * 2.2), heading);
      return true;
    },
  },
  hare: {
    members: 1,
    radius: 3,
    at: (_k, seed, t, _night, out) => {
      const { x, hop } = hareRun(seed, t);
      out.set(x, 0, 1.4 + hop * 1.5);
      return true;
    },
  },
  parrot: {
    members: 1,
    radius: (3.2 * WILD_SIZES.parrot) / HOST_SCALE,
    at: (_k, seed, t, night, out) => {
      const { u, angle } = parrotLoop(seed, t);
      turn(
        out.set(
          10 * (1 - Math.cos(angle)),
          10 * Math.sin(angle),
          JUNGLE_TOP + 0.7 + 4 * Math.sin(Math.PI * u)
        ),
        seed * TAU
      );
      return night < 0.5;
    },
  },
  bat: {
    members: 4,
    radius: 2.4,
    at: (k, seed, t, night, out) => {
      batPlace(k, seed, t, out);
      return night > 0.6;
    },
  },
  penguin: {
    members: 3,
    radius: 3.2,
    at: (k, seed, t, _night, out) => {
      const a = penguinAngle(k, seed, t);
      out.set(Math.cos(a) * 6, Math.sin(a) * 6, 2.3);
      return true;
    },
  },
  marmot: {
    members: 2,
    radius: 3,
    at: (k, seed, t, _night, out) => {
      if (k === 0) {
        out.set(MARMOT_WATCH[0], MARMOT_WATCH[1], 2.2);
        turn(out, seed * TAU);
        return true;
      }
      const run = marmotRun(seed, t);
      turn(out.set(run.x, 0, 1.2 - run.down), seed * TAU);
      return run.out;
    },
  },
  dipper: {
    members: 1,
    radius: 2.2,
    at: (_k, seed, t, _night, out) => {
      const up = Math.sin(Math.PI * dipperFlight(seed, t));
      out.set(13 * up, 0, 1.3 + 2.4 * up);
      return true;
    },
  },
  falcon: {
    members: 1,
    radius: 7 * FALCON_SIZE,
    at: (_k, seed, t, night, out) => {
      falconPlace(seed, t, out);
      return night < 0.6;
    },
  },
  marsbot: {
    members: 1,
    radius: 2.6,
    at: (_k, seed, t, _night, out) => {
      const a = marsbotPlace(seed, t);
      out.set(
        Math.cos(a) * MARSBOT_LOOP[0],
        Math.sin(a) * MARSBOT_LOOP[1],
        1.6
      );
      return true;
    },
  },
  jerboa: {
    members: 1,
    radius: 1.6,
    at: (_k, seed, t, _night, out) => {
      const { x, z } = jerboaHop(seed, t);
      out.set(x, 0, 1.5 + z);
      return true;
    },
  },
  yak: {
    members: 2,
    radius: 6,
    at: (k, seed, _t, _night, out) => {
      const spot = yakSpot(k, seed);
      turn(out.set(1, 0, 3.8), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      return true;
    },
  },
  wolf: {
    members: 2,
    radius: 4.4,
    at: (k, seed, t, _night, out) => {
      const a = wolfAngle(k, seed, t);
      out.set(
        Math.cos(a) * WOLF_LOOP.radius,
        Math.sin(a) * WOLF_LOOP.radius,
        2.2
      );
      return true;
    },
  },
  eagle: {
    members: 1,
    radius: 9 * EAGLE_SIZE,
    at: (_k, seed, t, night, out) => {
      eaglePlace(seed, t, out);
      return night < 0.6;
    },
  },
  macaque: {
    members: 3,
    radius: 2.2 * MACAQUE_SIZE,
    at: (k, seed, t, _night, out) => {
      const spot = macaqueSpot(k, seed, t);
      turn(out.set(0.3, 0, 1.8).multiplyScalar(MACAQUE_SIZE), spot.heading);
      out.x += spot.x;
      out.y += spot.y;
      out.z += spot.z;
      return true;
    },
  },
  duck: {
    members: 3,
    radius: 2,
    at: (k, seed, t, _night, out) => {
      const a = duckAngle(k, seed, t);
      out.set(
        Math.cos(a) * DUCK_LOOP.radius,
        Math.sin(a) * DUCK_LOOP.radius,
        0.6
      );
      return true;
    },
  },
  pigeon: {
    members: 3,
    radius: 1.4,
    at: (k, seed, t, _night, out) => {
      pigeonPlace(k, seed, t, out);
      return true;
    },
  },
  salamander: {
    members: 1,
    radius: 2.4,
    at: (_k, seed, t, _night, out) => {
      const a = salamanderPlace(seed, t);
      out.set(
        Math.cos(a) * SALAMANDER_LOOP[0],
        Math.sin(a) * SALAMANDER_LOOP[1],
        0.4 + SINK.salamander
      );
      return true;
    },
  },
  snail: {
    members: 1,
    radius: 2.4,
    at: (_k, seed, t, _night, out) => {
      const a = (seed > 0.5 ? 1 : -1) * t * SNAIL_SPEED + seed * TAU;
      out.set(
        Math.cos(a) * SNAIL_RING,
        Math.sin(a) * SNAIL_RING,
        1.2 + SINK.snail
      );
      return true;
    },
  },
  treant: {
    members: 1,
    radius: 9,
    at: (_k, seed, t, _night, out) => {
      const { x, y } = treantPlace(seed, t);
      out.set(x, y, 9.5);
      return true;
    },
  },
};
