import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { CREW } from "./cargo-folk";
import {
  AXIS_Z,
  BREAK_CRATES,
  CAMP,
  CARGO,
  CARGO_LEVEL,
  CARGO_TURN,
  ENGINES,
  FIN_WING,
  FLARES,
  FLOOR_Z,
  HOLD,
  HOLD_LINE,
  HULL,
  MID,
  NOSE,
  NOSE_TIP,
  PARCELS,
  TAIL,
  TREE_OFF,
  WING,
  WING_WAY,
  onPlane,
} from "./cargo-layout";

/**
 * « Le Pélican posé », modelé : le fuselage en trois morceaux (peau, membrures, trous), sa
 * soute (plancher, caisses arrimées, filets, lampes), son nez en bec de pélican, ses deux
 * ailes, sa dérive, ses moteurs, le camp des naufragés, les colis perdus et leurs parachutes.
 * Repère de travail : `u` vers le nez, `v` vers sa gauche, tourné à la fin (`plane`) vers la
 * carte autour de CARGO ; z au-dessus de la mer. `far` : le modèle de loin.
 */

const WHITE = ["#eef0ea", "#e2e6e1", "#f5f5ef"];
const ORANGE = ["#ef8a2c", "#e67d20"];
const BELLY = ["#a9b2b8", "#9ca6ad"];
const METAL = ["#c3cacc", "#b4bcc0", "#cfd5d6"];
const TORN = "#7c868c";
const DARK = "#363d44";
const GLASS = "#24435e";
const LINING = ["#93a37c", "#87986f"];
const RIB = "#6f7f5b";
const FLOOR = ["#7e878c", "#747d83"];
const YELLOW = "#f1c234";
const CRATE = ["#c0904f", "#b28345", "#cb9c5a"];
const CRATE_EDGE = "#8a6233";
const STRAP = "#e0632e";
const NET = "#d9c9a0";
const LAMP = "#ffe3a4";
const RED = "#ff4a34";
const EARTH = ["#7a5636", "#6d4c2f", "#86603d"];
const PILLOW = ["#fbfaf4", "#eef0f2"];
const CLOTH = ["#f28a3a", "#fbf3e2"];
const WOOD = "#7d5632";
const LEAF = ["#3f8f45", "#358039", "#4b9d4e"];
const FLAME = "#ffb347";
const L = CARGO_LEVEL;

type UV = readonly [number, number];
const HALF_TURN = Math.PI * 2;

function plane(
  draw: (b: LowPolyBuilder) => void,
  seed: number
): BufferGeometry {
  return lowPoly((b) => {
    draw(b);
    b.turn(0, [0, 0, 0], CARGO_TURN);
  }, seed);
}

/** Une boîte tournée, son bois et ses arêtes : une caisse et sa sangle */
function crate(
  b: LowPolyBuilder,
  [u, v, z]: Vec,
  size: number,
  tall: number,
  turn: number,
  n: number
) {
  b.box([u, v, z], size, size, tall, turn, pick(CRATE, n));
  b.box([u, v, z], size + 0.6, size + 0.6, 0.9, turn, CRATE_EDGE);
  b.box([u, v, z + tall - 0.8], size + 0.6, size + 0.6, 1, turn, CRATE_EDGE);
  b.box([u, v, z], size + 0.9, 1.1, tall + 0.5, turn, STRAP);
}

// ---- Le fuselage ----

const SIDES = 16;
/** L'angle d'un pan : 0 à droite, + vers le haut */
const angle = (k: number) => (k / SIDES) * HALF_TURN - Math.PI / 2;

interface Ring {
  at: UV;
  /** Vers sa gauche */
  n: UV;
  r: number;
  z: number;
}
const ringSpot = ({ at, n, r, z }: Ring, a: number, off = 0): Vec => [
  at[0] + n[0] * Math.cos(a) * (r + off),
  at[1] + n[1] * Math.cos(a) * (r + off),
  z + Math.sin(a) * (r + off),
];

function rings([p, q]: readonly [UV, UV], step: number): Ring[] {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n: UV = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
  const cuts = Math.round(long / step);
  return Array.from({ length: cuts + 1 }, (_, k) => ({
    at: [
      p[0] + ((q[0] - p[0]) * k) / cuts,
      p[1] + ((q[1] - p[1]) * k) / cuts,
    ] as const,
    n,
    r: HULL.r,
    z: AXIS_Z,
  }));
}

const paint = (a: number, k: number): string => {
  const up = Math.sin(a);
  return up > 0.42
    ? pick(WHITE, k)
    : up > 0.02
      ? pick(ORANGE, k)
      : up > -0.3
        ? pick(WHITE, k + 1)
        : pick(BELLY, k);
};

/** La peau entre des couples ; `hole` : une plaque arrachée ; `lined` : son dedans */
function skin(
  b: LowPolyBuilder,
  list: readonly Ring[],
  hole: (i: number, k: number) => boolean,
  lined: boolean
) {
  for (let i = 0; i + 1 < list.length; i++) {
    for (let k = 0; k < SIDES; k++) {
      const [a0, a1] = [angle(k), angle(k + 1)];
      const mid = (a0 + a1) / 2;
      if (AXIS_Z + Math.sin(mid) * HULL.r < L - 3 || hole(i, k)) {
        continue;
      }
      const [p, q] = [list[i], list[i + 1]];
      const face = (off: number): [Vec, Vec, Vec, Vec] => [
        ringSpot(p, a0, off),
        ringSpot(q, a0, off),
        ringSpot(q, a1, off),
        ringSpot(p, a1, off),
      ];
      quad(b, face(0), paint(mid, i + k), paint(mid, i + k + 1));
      if (lined && Math.sin(mid) > -0.62) {
        quad(b, face(-1.4), pick(LINING, i + k), pick(LINING, i + k + 1));
      }
      // (un hublot dans la bande orange, un pan sur deux)
      if (Math.sin(mid) > 0.1 && Math.sin(mid) < 0.36 && i % 2 === 0) {
        const at = (s: number, a: number, off: number): Vec => {
          const [g, h] = [ringSpot(p, a, off), ringSpot(q, a, off)];
          return [0, 1, 2].map((m) => g[m] + (h[m] - g[m]) * s) as Vec;
        };
        const da = (a1 - a0) * 0.28;
        for (const off of lined ? [0.35, -1.8] : [0.35]) {
          quad(
            b,
            [
              at(0.32, mid - da, off),
              at(0.68, mid - da, off),
              at(0.68, mid + da, off),
              at(0.32, mid + da, off),
            ],
            GLASS
          );
        }
      }
    }
  }
}

/** Les membrures : un cerceau à chaque couple, vu du dedans et par les trous */
function ribs(b: LowPolyBuilder, list: readonly Ring[]) {
  for (const { at, n, r, z } of list) {
    const along: UV = [n[1], -n[0]];
    for (let k = 0; k < SIDES; k++) {
      const [a0, a1] = [angle(k), angle(k + 1)];
      if (z + Math.sin((a0 + a1) / 2) * r < FLOOR_Z) {
        continue;
      }
      const put = (a: number, inner: number, s: number): Vec => {
        const [x, y, h] = ringSpot({ at, n, r, z }, a, -inner);
        return [x + along[0] * s, y + along[1] * s, h];
      };
      quad(
        b,
        [
          put(a0, 3.4, -0.9),
          put(a0, 3.4, 0.9),
          put(a1, 3.4, 0.9),
          put(a1, 3.4, -0.9),
        ],
        RIB
      );
      quad(
        b,
        [
          put(a0, 0.4, 0.9),
          put(a0, 3.4, 0.9),
          put(a1, 3.4, 0.9),
          put(a1, 0.4, 0.9),
        ],
        RIB
      );
    }
  }
}

/** Le métal déchiré au bout d'un tronçon : des pointes, de travers */
function torn(b: LowPolyBuilder, ring: Ring, out: number, seed: number) {
  const along: UV = [ring.n[1] * out, -ring.n[0] * out];
  for (let k = 0; k < SIDES; k++) {
    const [a0, a1] = [angle(k), angle(k + 1)];
    if (AXIS_Z + Math.sin((a0 + a1) / 2) * HULL.r < L + 2) {
      continue;
    }
    const long = 5 + 5 * Math.abs(jitter(k, 1, seed));
    const tip = ringSpot(
      ring,
      a0 + (a1 - a0) * (0.5 + 0.3 * jitter(k, 2, seed)),
      3 * jitter(k, 3, seed)
    );
    b.tri(
      ringSpot(ring, a0),
      ringSpot(ring, a1),
      [tip[0] + along[0] * long, tip[1] + along[1] * long, tip[2]],
      k % 3 ? TORN : pick(METAL, k),
      true
    );
  }
}

/** Les trous par où passe la lumière : la même chose dehors, dedans, au sol (cargo-view) */
const MID_HOLES = new Set(["2:10", "2:11", "5:5", "6:9", "6:10", "7:9", "8:5"]);
const TAIL_HOLES = new Set(["2:9", "2:10", "4:6", "5:10"]);
const holes = (set: ReadonlySet<string>) => (i: number, k: number) =>
  set.has(`${i}:${k}`);

/** Un rai de lumière par trou : du trou au plancher (quatre coins chacun) */
export function shafts(): Vec[][] {
  const out: Vec[][] = [];
  for (const [part, set] of [
    [MID, MID_HOLES],
    [TAIL, TAIL_HOLES],
  ] as const) {
    const list = rings(part, 19);
    for (const key of set) {
      const [i, k] = key.split(":").map(Number);
      const a = (angle(k) + angle(k + 1)) / 2;
      if (Math.sin(a) < 0.4) {
        continue;
      }
      const [p, q] = [ringSpot(list[i], a, -2), ringSpot(list[i + 1], a, -2)];
      const lean = p[1] > list[i].at[1] ? -16 : 16;
      const down = (g: Vec, more: number): Vec => [
        g[0] + more,
        list[i].at[1] + (g[1] - list[i].at[1]) * 0.2 + lean * 0.4,
        FLOOR_Z + 0.4,
      ];
      out.push([p, q, down(q, -4), down(p, 4)]);
    }
  }
  return out;
}

/** Le plancher de la soute : ses plaques, ses bandes jaunes, les deux passerelles */
function floor(b: LowPolyBuilder) {
  for (let k = 0; k + 1 < HOLD_LINE.length; k++) {
    const [p, q] = [HOLD_LINE[k], HOLD_LINE[k + 1]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n: UV = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
    const at = (one: Vec, v: number, up: number): Vec => [
      one[0] + n[0] * v,
      one[1] + n[1] * v,
      one[2] + up,
    ];
    const strip = (v0: number, v1: number, up: number, color: string) =>
      quad(
        b,
        [at(p, v0, up), at(q, v0, up), at(q, v1, up), at(p, v1, up)],
        color
      );
    strip(-HOLD.half - 4, HOLD.half + 4, 0.02, pick(FLOOR, k));
    // (les rouleaux de la soute)
    strip(-3.2, -2, 0.22, "#a4adb1");
    strip(2, 3.2, 0.22, "#a4adb1");
    for (const s of [-1, 1]) {
      strip(
        s * (HOLD.half - 0.4),
        s * (HOLD.half + 1.4),
        0.25,
        k % 2 ? YELLOW : DARK
      );
      // (la tranche du plancher)
      const e = s * (HOLD.half + 4);
      quad(
        b,
        [
          at(p, e, 0),
          at(q, e, 0),
          [...at(q, e, 0).slice(0, 2), L - 1] as Vec,
          [...at(p, e, 0).slice(0, 2), L - 1] as Vec,
        ],
        TORN
      );
    }
  }
}

/** Ce qui est resté arrimé : des caisses le long des parois, leurs filets, les lampes */
function freight(b: LowPolyBuilder) {
  for (const [part, seed] of [
    [MID, 3],
    [TAIL, 8],
  ] as const) {
    const list = rings(part, 19);
    for (let i = 0; i + 1 < list.length; i++) {
      const { at, n } = list[i];
      const next = list[i + 1].at;
      const mid: UV = [(at[0] + next[0]) / 2, (at[1] + next[1]) / 2];
      for (const s of [-1, 1]) {
        const roll = jitter(i, s, seed);
        if (roll > -0.35) {
          const v = s * (HOLD.half + 3.4);
          const tall = 5 + 4 * Math.abs(roll);
          crate(
            b,
            [mid[0] + n[0] * v, mid[1] + n[1] * v, FLOOR_Z],
            5.6,
            tall,
            0.12 * roll,
            i
          );
          if (roll > 0.35) {
            crate(
              b,
              [mid[0] + n[0] * v, mid[1] + n[1] * v, FLOOR_Z + tall],
              4.4,
              4.4,
              0.5 * roll,
              i + 1
            );
          }
        }
        // Le filet : des cordes croisées sur la paroi
        const wall = (t: number, up: number): Vec => {
          const a = s > 0 ? up : Math.PI - up;
          const ring = {
            at: [
              at[0] + (next[0] - at[0]) * t,
              at[1] + (next[1] - at[1]) * t,
            ] as const,
            n,
            r: HULL.r,
            z: AXIS_Z,
          };
          return ringSpot(ring, a, -3.8);
        };
        if (i % 3 !== 1) {
          for (const t of [0, 0.5]) {
            for (const [t0, t1] of [
              [t, t + 0.5],
              [t + 0.5, t],
            ]) {
              const [low, high] = [wall(t0, -0.45), wall(t1, 0.35)];
              quad(
                b,
                [
                  low,
                  [low[0] + 0.7, low[1], low[2]],
                  [high[0] + 0.7, high[1], high[2]],
                  high,
                ],
                NET
              );
            }
          }
        }
      }
      if (i % 2 === 1) {
        glowBox(
          b,
          [mid[0], mid[1], AXIS_Z + HULL.r - 5.4],
          [5, 1.6, 1.2],
          LAMP
        );
      }
    }
  }
}

/** Une petite boîte qui luit la nuit */
function glowBox(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  [sx, sy, sz]: Vec,
  color: string
) {
  const c = (i: number, j: number, k: number): Vec => [
    x + (i * sx) / 2,
    y + (j * sy) / 2,
    z + k * sz,
  ];
  for (const [p, q, r, s] of [
    [c(-1, -1, 0), c(1, -1, 0), c(1, 1, 0), c(-1, 1, 0)],
    [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)],
    [c(-1, -1, 0), c(1, -1, 0), c(1, -1, 1), c(-1, -1, 1)],
    [c(-1, 1, 0), c(1, 1, 0), c(1, 1, 1), c(-1, 1, 1)],
    [c(-1, -1, 0), c(-1, 1, 0), c(-1, 1, 1), c(-1, -1, 1)],
    [c(1, -1, 0), c(1, 1, 0), c(1, 1, 1), c(1, -1, 1)],
  ]) {
    b.tri(p, q, r, color, true, true);
    b.tri(p, r, s, color, true, true);
  }
}

/** Le nez : le bec orange du pélican, ses deux yeux, son pare-brise, enfoncé dans le sable */
function nose(b: LowPolyBuilder, far: boolean) {
  const [p, q] = NOSE;
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n: UV = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
  const d: UV = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
  const body = far ? [rings(NOSE, 99)[0], rings(NOSE, 99)[1]] : rings(NOSE, 17);
  skin(b, body, () => false, false);
  const ring = (s: number, r: number, drop: number): Ring => ({
    at: [q[0] + d[0] * s, q[1] + d[1] * s],
    n,
    r,
    z: AXIS_Z - drop,
  });
  const beak = [
    ring(0, HULL.r, 0),
    ring(13, 26, 0.6),
    ring(26, 21, 2.4),
    ring(38, 14, 5),
    ring(49, 7, 8.4),
    ring(56, 2.2, 11),
  ];
  for (let i = 0; i + 1 < beak.length; i++) {
    for (let k = 0; k < SIDES; k++) {
      const [a0, a1] = [angle(k), angle(k + 1)];
      const up = Math.sin((a0 + a1) / 2);
      // (le bec s'ouvre un peu : une ligne sombre, le dessous jaune)
      const color =
        i === 0
          ? paint((a0 + a1) / 2, i + k)
          : i === 1 && up > 0.36 && up < 0.92
            ? GLASS
            : up > -0.1
              ? pick(ORANGE, i + k)
              : up > -0.3
                ? DARK
                : YELLOW;
      quad(
        b,
        [
          ringSpot(beak[i], a0),
          ringSpot(beak[i + 1], a0),
          ringSpot(beak[i + 1], a1),
          ringSpot(beak[i], a1),
        ],
        color
      );
    }
  }
  if (far) {
    return;
  }
  torn(b, body[0], -1, 21);
  // Ses yeux, un de chaque côté : surpris, mais contents
  for (const s of [-1, 1]) {
    const eye = (r: number, off: number, color: string, look: number) => {
      const a = s > 0 ? 0.2 : Math.PI - 0.2;
      const mid = ringSpot(ring(5, HULL.r - 0.6, 0.2), a, off);
      const rim = (t: number): Vec => [
        mid[0] + d[0] * (Math.cos(t) * r + look),
        mid[1] + d[1] * (Math.cos(t) * r + look),
        mid[2] + Math.sin(t) * r,
      ];
      for (let k = 1; k < 9; k++) {
        b.tri(
          rim(0),
          rim((k / 10) * HALF_TURN),
          rim(((k + 1) / 10) * HALF_TURN),
          color,
          true
        );
      }
    };
    eye(5.4, 0.9, WHITE[2], 0);
    eye(2.7, 1.3, "#20262c", 1.4);
  }
  // La cloison du fond, fermée ; un hublot éclairé
  const wall = rings(NOSE, 17)[1];
  for (let k = 0; k < SIDES; k++) {
    b.tri(
      [wall.at[0], wall.at[1], AXIS_Z],
      ringSpot(wall, angle(k), -1),
      ringSpot(wall, angle(k + 1), -1),
      pick(LINING, k),
      true
    );
  }
  glowBox(b, [wall.at[0] - 1.6, wall.at[1] - 0.6, AXIS_Z - 4], [1, 6, 6], LAMP);
  // Le sable qu'il a poussé devant lui
  for (let k = 0; k < 9; k++) {
    const t = (k / 8 - 0.5) * 2.5;
    b.blob(
      [
        NOSE_TIP[0] + Math.cos(t + 0.4) * (9 + 4 * jitter(k, 1, 4)) - 4,
        NOSE_TIP[1] + Math.sin(t + 0.4) * 25,
        L + 0.5,
      ],
      11 + 3 * jitter(k, 2, 4),
      7 + 3 * jitter(k, 3, 4),
      k % 2 ? "#e6cf97" : "#dcc283",
      0.2
    );
  }
}

/** La queue : le dessus relevé au-dessus de la porte, la dérive en T, une gouverne tordue */
function tailFin(b: LowPolyBuilder, far: boolean) {
  const [p, q] = TAIL;
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d: UV = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
  const n: UV = [d[1], -d[0]];
  const at = (s: number, v: number, z: number): Vec => [
    q[0] + d[0] * s + n[0] * v,
    q[1] + d[1] * s + n[1] * v,
    z,
  ];
  const ring: Ring = { at: q, n: [-d[1], d[0]], r: HULL.r, z: AXIS_Z };
  const tip = at(58, 0, AXIS_Z + 27);
  for (let k = 0; k < SIDES; k++) {
    const [a0, a1] = [angle(k), angle(k + 1)];
    if (Math.sin((a0 + a1) / 2) > 0.18) {
      b.tri(
        ringSpot(ring, a0),
        ringSpot(ring, a1),
        tip,
        paint((a0 + a1) / 2, k),
        true
      );
    }
  }
  // La dérive : une planche épaisse, sa plume blanche
  const top = L + 134;
  const base = AXIS_Z + HULL.r - 5;
  const outline = [
    [-34, base, 3.4],
    [52, base + 3, 2.4],
    [62, top, 1],
    [30, top, 1.6],
  ] as const;
  const face = (s: number) =>
    outline.map(([x, z, w]) => at(x, w * s, z)) as [Vec, Vec, Vec, Vec];
  const [left, right] = [face(1), face(-1)];
  quad(b, left, ORANGE[0], ORANGE[1]);
  quad(b, right, ORANGE[1], ORANGE[0]);
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    quad(b, [left[k], left[j], right[j], right[k]], WHITE[1]);
  }
  for (const s of [-1, 1]) {
    // (la plume : trois barbes)
    for (const [k, z] of [58, 74, 90].entries()) {
      const w = s * (3.4 - k * 0.5);
      b.tri(
        at(20 + k * 6, w, L + z),
        at(48 + k * 4, w, L + z + 8),
        at(22 + k * 6, w, L + z + 13),
        WHITE[2],
        true
      );
    }
  }
  // La gouverne en T : une moitié droite, l'autre qui pend
  for (const [s, droop] of [
    [1, 2],
    [-1, -30],
  ] as const) {
    const [r0, r1] = [at(28, 0, top), at(64, 0, top)];
    const [e0, e1] = [
      at(44, s * 62, top + droop),
      at(64, s * 62, top + droop + 1),
    ];
    quad(b, [r0, r1, e1, e0], WHITE[0], WHITE[1]);
    const under = (g: Vec): Vec => [g[0], g[1], g[2] - 2.4];
    quad(b, [under(r0), under(r1), under(e1), under(e0)], BELLY[0]);
    quad(b, [r0, e0, under(e0), under(r0)], ORANGE[1]);
    quad(b, [e0, e1, under(e1), under(e0)], ORANGE[0]);
  }
  if (!far) {
    glowBox(b, at(46, 0, top + 1), [3, 3, 3], RED);
    // Les vérins de la porte de soute
    for (const s of [-1, 1]) {
      b.prism(
        at(0, s * 19, AXIS_Z + 9),
        at(26, s * 18, L + 3),
        0.8,
        0.6,
        5,
        METAL[1]
      );
    }
  }
}

// ---- Les ailes, les moteurs ----

/** L'aile plantée debout : son profil du pied à la pointe, un moteur encore accroché */
function standingWing(b: LowPolyBuilder, far: boolean) {
  const { u, v, tall } = FIN_WING;
  const lean = (z: number): UV => [u + z * 0.05, v - z * 0.1];
  const profile = (z: number): Vec[] => {
    const t = z / tall;
    const [x, y] = lean(z);
    const chord = 66 - 36 * t;
    const thick = 9 - 6.4 * t;
    const twist = -0.35 + 0.16 * t;
    return (
      [
        [-0.36, 0],
        [-0.2, 0.5],
        [0.18, 0.42],
        [0.64, 0],
        [0.18, -0.32],
        [-0.2, -0.45],
      ] as const
    ).map(([c, w]) => {
      const [du, dv] = [c * chord, w * thick];
      return [
        x + du * Math.cos(twist) - dv * Math.sin(twist),
        y + du * Math.sin(twist) + dv * Math.cos(twist),
        L + z,
      ];
    });
  };
  const cuts = far ? [-8, 200, tall] : [-8, 30, 66, 102, 138, 172, 206, tall];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [low, high] = [profile(cuts[k]), profile(cuts[k + 1])];
    const tip = k + 2 === cuts.length;
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      quad(
        b,
        [low[i], low[j], high[j], high[i]],
        tip ? ORANGE[i % 2] : pick(METAL, i + k),
        tip ? ORANGE[(i + 1) % 2] : pick(METAL, i + k + 1)
      );
    }
  }
  const end = profile(tall);
  for (let i = 1; i < 5; i++) {
    b.tri(end[0], end[i], end[i + 1], ORANGE[0], true);
  }
  const [ex, ey] = lean(104);
  const from = b.vertexCount;
  engine(b, far);
  b.shift(from, ex - 24, ey);
  b.lift(from, L + 104);
  if (!far) {
    const [bx, by] = lean(tall);
    glowBox(b, [bx + 3, by, L + tall], [4, 4, 5], RED);
  }
  // La motte où elle s'est plantée
  for (let k = 0; k < (far ? 4 : 12); k++) {
    const t = (k / (far ? 4 : 12)) * HALF_TURN;
    const r = 15 + 4 * jitter(k, 1, 6);
    b.blob(
      [u + Math.cos(t) * r * 1.2, v + Math.sin(t) * r * 0.75, L + 1],
      10 + 2 * jitter(k, 2, 6),
      8 + 4 * jitter(k, 3, 6),
      pick(EARTH, k),
      0.3
    );
  }
}

/** Un moteur : sa nacelle le long de -x, son cône, ses quatre pales tordues */
function engine(b: LowPolyBuilder, far = false) {
  b.prism([14, 0, 0], [-8, 0, 0], 5, 7, far ? 5 : 8, METAL[0]);
  b.prism([-8, 0, 0], [-13, 0, 0], 7, 5.4, far ? 5 : 8, ORANGE[0], DARK);
  if (far) {
    return;
  }
  b.prism([-13, 0, 0], [-20, 0, 0], 3, 0.6, 6, YELLOW);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * HALF_TURN + 0.5;
    const bend = 3 + 3 * jitter(k, 1, 12);
    const at = (r: number, s: number, x: number): Vec => [
      -15 + x,
      Math.cos(a) * r - Math.sin(a) * s,
      Math.sin(a) * r + Math.cos(a) * s,
    ];
    quad(
      b,
      [at(2, -1.3, 0), at(2, 1.3, 0), at(10, 1.7, 0), at(10, -1.7, 0)],
      DARK
    );
    quad(
      b,
      [at(10, -1.7, 0), at(10, 1.7, 0), at(16, 1.1, bend), at(16, -1.1, bend)],
      YELLOW,
      DARK
    );
  }
}

/** L'aile couchée : on la monte de la pointe à la racine ; de la terre dessous */
function ramp(b: LowPolyBuilder, far: boolean) {
  const { v, half, rim } = WING;
  const line = far ? [WING_WAY[0], WING_WAY[12], WING_WAY.at(-1)!] : WING_WAY;
  const wide = half + rim;
  for (let k = 0; k + 1 < line.length; k++) {
    const [p, q] = [line[k], line[k + 1]];
    const at = (one: Vec, s: number, up: number): Vec => [
      one[0],
      v + s,
      one[2] + up,
    ];
    const tip = k < line.length * 0.18;
    // (le dessus : deux longerons, une plaque plus claire au milieu)
    for (const [s0, s1, n] of [
      [-wide, -9, 0],
      [-9, 9, 2],
      [9, wide, 1],
    ]) {
      quad(
        b,
        [at(p, s0, 0), at(q, s0, 0), at(q, s1, 0), at(p, s1, 0)],
        tip ? pick(ORANGE, k) : pick(METAL, k + n),
        tip ? pick(ORANGE, k) : pick(METAL, k + n + 1)
      );
    }
    for (const s of [-1, 1]) {
      const deep = Math.min(4, p[2] - L);
      // (sa tranche, puis la terre qui la porte)
      quad(
        b,
        [
          at(p, s * wide, 0),
          at(q, s * wide, 0),
          at(q, s * (wide + 1.5), -deep),
          at(p, s * (wide + 1.5), -deep),
        ],
        tip ? ORANGE[1] : BELLY[0]
      );
      if (p[2] - L > 1.5) {
        const foot = wide + 5 + 1.6 * jitter(k, s, 31);
        quad(
          b,
          [
            at(p, s * (wide + 1.5), -deep),
            at(q, s * (wide + 1.5), -deep),
            [q[0], v + s * foot, L - 1],
            [p[0], v + s * foot, L - 1],
          ],
          pick(EARTH, k),
          pick(EARTH, k + 1)
        );
      }
    }
    if (!far && !tip && k % 4 === 1) {
      // (des flèches jaunes : par là)
      const m = (p[0] + q[0]) / 2;
      const z = (p[2] + q[2]) / 2 + 0.35;
      for (const s of [-1, 1]) {
        b.tri(
          [m + 7, v, z + 0.4],
          [m - 4, v + s * 8, z],
          [m, v, z + 0.1],
          YELLOW,
          true
        );
      }
    }
  }
  // Sa racine arrachée : le bord sombre, les longerons, la terre
  const end = line.at(-1)!;
  quad(
    b,
    [
      [end[0], v - wide, end[2]],
      [end[0], v + wide, end[2]],
      [end[0] - 1, v + wide, L - 1],
      [end[0] - 1, v - wide, L - 1],
    ],
    EARTH[1],
    EARTH[0]
  );
  if (!far) {
    for (const s of [-16, -6, 5, 15]) {
      b.box(
        [end[0] - 0.6, v + s, end[2] - 5],
        3.4,
        2.4,
        4.4,
        0,
        s % 2 ? DARK : TORN
      );
    }
  }
}

// ---- L'avion entier ----

/** Le fuselage, sa soute, son nez, sa queue */
export function hullModel(): BufferGeometry {
  return plane((b) => {
    const [mid, tail] = [rings(MID, 19), rings(TAIL, 19)];
    skin(b, mid, holes(MID_HOLES), true);
    skin(b, tail, holes(TAIL_HOLES), true);
    ribs(b, mid);
    ribs(b, tail);
    torn(b, mid[0], 1, 11);
    torn(b, mid.at(-1)!, -1, 13);
    torn(b, tail[0], 1, 17);
    floor(b);
    freight(b);
    nose(b, false);
    tailFin(b, false);
    for (const [k, [u, v, tall]] of BREAK_CRATES.entries()) {
      crate(b, [u, v, L], 12.4, tall, 0.06 * jitter(k, 1, 9), k);
    }
  }, 81);
}

export function wingsModel(): BufferGeometry {
  return plane((b) => {
    standingWing(b, false);
    ramp(b, false);
    for (const { u, v, turn } of ENGINES) {
      const from = b.vertexCount;
      engine(b);
      b.tilt(from, 0.22);
      b.turn(from, [0, 0, 0], turn);
      b.shift(from, u, v);
      b.lift(from, L + 5);
      for (let k = 0; k < 5; k++) {
        const t = (k / 5) * HALF_TURN;
        b.blob(
          [u + Math.cos(t) * 9, v + Math.sin(t) * 9, L],
          5,
          3 + jitter(k, u, 5),
          pick(EARTH, k),
          0.3
        );
      }
    }
  }, 83);
}

/** De loin : le fuselage plein, les ailes, la dérive */
export function farPlaneModel(): BufferGeometry {
  return plane((b) => {
    for (const part of [MID, TAIL]) {
      skin(b, rings(part, 200), () => false, false);
    }
    nose(b, true);
    tailFin(b, true);
    standingWing(b, true);
    ramp(b, true);
  }, 85);
}

// ---- Le camp, les colis ----

const LETTERS: Readonly<Record<string, readonly string[]>> = {
  Ç: [".##", "#..", "#..", ".##", ".#."],
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
};

function pillow(b: LowPolyBuilder, u: number, v: number, z: number, n: number) {
  const from = b.vertexCount;
  b.prism([0, 0, 0], [0, 0, 1.1], 2.5, 3.1, 4, PILLOW[n % 2]);
  b.prism([0, 0, 1.1], [0, 0, 2], 3.1, 1.6, 4, PILLOW[(n + 1) % 2]);
  b.turn(from, [0, 0, 0], jitter(n, 1, 2) * 0.5 + Math.PI / 4);
  b.shift(from, u, v);
  b.lift(from, z);
}

export function campModel(): BufferGeometry {
  return plane((b) => {
    // « ÇA VA », en oreillers, pour qui passe en planeur (lu depuis le camp : l'ouest, `u`, à gauche)
    let left = 60;
    for (const letter of "ÇA VA") {
      const rows = LETTERS[letter];
      for (const [j, row] of (rows ?? []).entries()) {
        for (let i = 0; i < 3; i++) {
          if (row[i] === "#") {
            pillow(b, left - i * 6.6, -196 - (4 - j) * 6.6, L, i + j * 3);
          }
        }
      }
      left -= rows ? 26 : 12;
    }
    // Des oreillers semés, plus nombreux derrière la soute
    for (let k = 0; k < 34; k++) {
      const [ju, jv] = [jitter(k, 1, 44), jitter(k, 2, 44)];
      const [u, v] = [-235 + ju * 120, (jv > 0 ? 34 : -34) + jv * 46];
      if (Math.abs(v + 25) > 32 && Math.abs(v - 128) > 38) {
        pillow(b, u, v, L, k);
      }
    }
    // La tente : une toile de parachute sur un mât, une porte vers le feu
    const [tu, tv] = CAMP.tent;
    for (let k = 0; k < 10; k++) {
      if (k === 1) {
        continue;
      }
      const [a0, a1] = [k, k + 1].map((n) => (n / 10) * HALF_TURN);
      const at = (a: number, r: number, z: number): Vec => [
        tu + Math.cos(a) * r,
        tv + Math.sin(a) * r,
        L + z,
      ];
      quad(
        b,
        [at(a0, 16, 0), at(a1, 16, 0), at(a1, 11, 9), at(a0, 11, 9)],
        CLOTH[k % 2]
      );
      b.tri(at(a0, 11, 9), at(a1, 11, 9), [tu, tv, L + 16], CLOTH[k % 2], true);
    }
    b.prism([tu, tv, L], [tu, tv, L + 19], 0.6, 0.4, 5, WOOD);
    glowBox(b, [tu + 3, tv + 3, L + 8], [1.8, 1.8, 2.4], LAMP);
    // Le feu, son cercle de pierres, la marmite
    const [fu, fv] = CAMP.fire;
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * HALF_TURN;
      b.blob(
        [fu + Math.cos(t) * 4.6, fv + Math.sin(t) * 4.6, L + 0.6],
        1.4,
        1.2,
        "#8a8a86",
        0.3
      );
    }
    for (const t of [0.3, 1.4, 2.5]) {
      b.prism(
        [fu - Math.cos(t) * 3.4, fv - Math.sin(t) * 3.4, L + 0.6],
        [fu + Math.cos(t) * 3.4, fv + Math.sin(t) * 3.4, L + 1.6],
        0.7,
        0.6,
        5,
        WOOD
      );
    }
    for (const [s, z] of [
      [0, 6.5],
      [1, 4.6],
      [2, 4],
    ]) {
      const t = s * 2.1;
      const r = s ? 1.2 : 0;
      const at: UV = [fu + Math.cos(t) * r, fv + Math.sin(t) * r];
      for (let k = 0; k < 4; k++) {
        const [a, c] = [k, k + 1].map((n) => (n / 4) * HALF_TURN);
        b.tri(
          [at[0] + Math.cos(a) * 1.5, at[1] + Math.sin(a) * 1.5, L + 1.4],
          [at[0] + Math.cos(c) * 1.5, at[1] + Math.sin(c) * 1.5, L + 1.4],
          [at[0], at[1], L + z],
          s ? FLAME : "#ff7a2e",
          true,
          true
        );
      }
    }
    for (const [u, v, turn] of CAMP.logs) {
      const [du, dv] = [Math.cos(turn) * 8, Math.sin(turn) * 8];
      b.prism(
        [u - du, v - dv, L + 1.8],
        [u + du, v + dv, L + 1.8],
        1.9,
        1.7,
        6,
        WOOD,
        "#b98c5a"
      );
    }
    // La table du commandant : un volet sur deux caisses, sa carte, sa lampe
    const [cu, cv] = CAMP.table;
    b.box([cu - 3, cv, L], 3, 4.4, 3.6, 0, CRATE[0]);
    b.box([cu + 3, cv, L], 3, 4.4, 3.6, 0, CRATE[1]);
    b.box([cu, cv, L + 3.6], 11, 6.6, 0.6, 0, METAL[0]);
    b.box([cu - 1, cv, L + 4.2], 5.4, 4, 0.15, 0.2, "#e9dfb8");
    glowBox(b, [cu + 4, cv + 1.6, L + 4.2], [1.4, 1.4, 2], LAMP);
    // Le linge entre l'aile debout et la tente
    const [wu, wv] = [FIN_WING.u + 26, FIN_WING.v + 4];
    quad(
      b,
      [
        [wu, wv, L + 11],
        [wu, wv, L + 11.4],
        [tu - 14, tv, L + 9.4],
        [tu - 14, tv, L + 9],
      ],
      NET
    );
    for (const [k, color] of [
      "#e0632e",
      "#fbf3e2",
      "#4c8fc4",
      "#f1c234",
    ].entries()) {
      const t = 0.18 + k * 0.2;
      const u = wu + (tu - 14 - wu) * t;
      const v = wv + (tv - wv) * t;
      quad(
        b,
        [
          [u - 2.4, v, L + 10.4],
          [u + 2.4, v, L + 10.2],
          [u + 2, v + 0.5, L + 5.4],
          [u - 2.2, v + 0.5, L + 5.8],
        ],
        color
      );
    }
    for (const { x, y, turn, size, look } of CREW) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      const [u, v] = onPlane(x, y);
      // (`turn` : vers où il regarde sur la carte ; tout le modèle tourne ensuite)
      b.turn(from, [0, 0, 0], turn - CARGO_TURN);
      b.shift(from, u, v);
      b.lift(from, L);
    }
  }, 87);
}

/** Les fusées de détresse, les arbres qui retiennent les colis, les toiles de parachute */
export function scatterModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [x, y, z] of FLARES) {
      const [px, py] = [x - CARGO.x, CARGO.y - y];
      b.prism([px, py, z - 1], [px + 0.6, py, z + 6], 0.7, 0.6, 5, RED);
      glowBox(b, [px + 0.7, py, z + 6], [1.8, 1.8, 2.2], "#ff7a5c");
    }
    for (const [n, one] of PARCELS.entries()) {
      const [px, py] = [one.x - CARGO.x, CARGO.y - one.y];
      const g = one.ground;
      if (one.look === "arbre") {
        const [tx, ty] = [px + TREE_OFF[0], py - TREE_OFF[1]];
        b.prism(
          [tx, ty, g - 3],
          [tx - 2, ty + 1, g + 40],
          3,
          1.9,
          6,
          "#6e4d30"
        );
        b.prism(
          [tx - 2, ty + 1, g + 34],
          [px, py, g + 46],
          1.5,
          0.9,
          5,
          "#6e4d30"
        );
        for (let k = 0; k < 6; k++) {
          const t = (k / 6) * HALF_TURN + n;
          b.blob(
            [
              tx + 4 + Math.cos(t) * 13,
              ty - 3 + Math.sin(t) * 13,
              g + 48 + 5 * jitter(k, n, 3),
            ],
            10,
            6.5,
            pick(LEAF, k + n),
            0.3
          );
        }
      }
      parachute(
        b,
        [px, py, g + (one.look === "arbre" ? 40 : one.up + 22)],
        one.look,
        n
      );
    }
  }, 89);
}

/** Une toile gonflée (en l'air, dans l'arbre) ou affalée sur l'eau, ses suspentes */
function parachute(b: LowPolyBuilder, [x, y, z]: Vec, look: string, n: number) {
  if (look === "eau") {
    for (let k = 0; k < 9; k++) {
      const [a0, a1] = [k, k + 1].map((i) => (i / 9) * HALF_TURN);
      const r = (a: number) => 13 + 3 * Math.sin(3 * a);
      const mid: Vec = [x + 17, y + 6, z - 20];
      b.tri(
        [
          mid[0] + Math.cos(a0) * r(a0),
          mid[1] + Math.sin(a0) * r(a0),
          mid[2] - 1.6,
        ],
        [
          mid[0] + Math.cos(a1) * r(a1),
          mid[1] + Math.sin(a1) * r(a1),
          mid[2] - 1.6,
        ],
        mid,
        CLOTH[k % 2],
        true
      );
    }
    return;
  }
  const tilt = look === "air" ? 0 : 0.35;
  const at = (a: number, r: number, h: number): Vec => {
    const u = Math.cos(a) * r;
    return [
      x + u * Math.cos(tilt),
      y + Math.sin(a) * r,
      z + h - u * Math.sin(tilt),
    ];
  };
  for (let k = 0; k < 12; k++) {
    const [a0, a1] = [k, k + 1].map((i) => (i / 12) * HALF_TURN + n);
    const color = CLOTH[k % 2];
    quad(
      b,
      [at(a0, 19, 0), at(a1, 19, 0), at(a1, 14, 8.6), at(a0, 14, 8.6)],
      color
    );
    b.tri(at(a0, 14, 8.6), at(a1, 14, 8.6), at(0, 0, 13), color, true);
    if (k % 2 === 0) {
      const [p, foot] = [
        at(a0, 19, 0),
        [x, y, z - (look === "air" ? 15 : 27)] as Vec,
      ];
      quad(
        b,
        [p, [p[0] + 0.4, p[1], p[2]], [foot[0] + 0.4, foot[1], foot[2]], foot],
        NET
      );
    }
  }
}

/** Un colis : une caisse d'oreillers (repère : le milieu de son dessous) */
export function parcelModel(): BufferGeometry {
  return lowPoly((b) => {
    crate(b, [0, 0, 0], 8, 7, 0.2, 0);
    b.box([0, 0, 0], 1.1, 8.9, 7.5, 0.2, STRAP);
    pillow(b, 0, 0, 7.4, 1);
  }, 91);
}
/** Ce qu'il en reste une fois ouvert : un tas d'oreillers */
export function pileModel(): BufferGeometry {
  return lowPoly((b) => {
    for (let k = 0; k < 9; k++) {
      const r = k < 6 ? 7 : 2.6;
      pillow(
        b,
        Math.cos(k * 1.05) * r,
        Math.sin(k * 1.05) * r,
        k < 6 ? 0 : 1.6,
        k
      );
    }
  }, 93);
}
