import { BufferGeometry, MeshBasicMaterial } from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { MATERIAL } from "../hub-materials";
import { villager } from "../hub-props";
import {
  ATOLL,
  Cap,
  GALLEON,
  LIGHTHOUSE,
  TURTLE,
  capHeight,
  hullHalf,
  rampPoint,
  sandHeight,
  shellHeight,
  soft,
} from "./islets";

/**
 * Les modèles des îlots secrets (islets.ts : les mêmes nombres), dans leur repère
 * (`u`, `v`, hauteur), tournés par islets-view.ts. Low-poly, une couleur par facette,
 * éclairés par l'île (litByHub) ; ce qui bouge est à part.
 */

const SAND = ["#f1dfa6", "#ead493", "#e2c983"];
const WOOD = "#7d5532";
const WOOD_DARK = "#573a22";
const WOOD_PALE = "#a07748";
const ROCK = ["#77727b", "#6a6570", "#85808a"];

function build(
  draw: (b: LowPolyBuilder) => void,
  seed = 5,
  materialOf: Record<string, number> | null = null
): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  b.materialOf = materialOf;
  draw(b);
  const mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

const pick = (list: readonly string[], k: number) =>
  list[Math.abs(Math.floor(k)) % list.length];

/** Un relief rond : des anneaux de facettes, chacune sa couleur */
function relief(
  b: LowPolyBuilder,
  radii: readonly number[],
  sides: number,
  height: (u: number, v: number) => number,
  color: (u: number, v: number, h: number, k: number) => string,
  stretch = 1
) {
  const at = (ring: number, side: number): Vec => {
    const a = ((side + (ring % 2) * 0.5) / sides) * Math.PI * 2;
    const u = Math.cos(a) * radii[ring];
    const v = Math.sin(a) * radii[ring] * stretch;
    return [u, v, height(u, v)];
  };
  const face = (p: Vec, q: Vec, r: Vec, k: number) => {
    const mid = [0, 1, 2].map((i) => (p[i] + q[i] + r[i]) / 3);
    b.tri(p, q, r, color(mid[0], mid[1], mid[2], k));
  };
  for (let ring = 0; ring + 1 < radii.length; ring++) {
    for (let side = 0; side < sides; side++) {
      const [a, c] = [at(ring, side), at(ring, side + 1)];
      const [d, e] = [at(ring + 1, side), at(ring + 1, side + 1)];
      const k = ring * 7 + side * 3;
      if (ring % 2) {
        face(a, d, c, k);
        face(c, d, e, k + 1);
      } else {
        face(a, d, e, k);
        face(a, e, c, k + 1);
      }
    }
  }
}

const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, k) => from + ((to - from) * k) / count);

/** Un palmier : son tronc penché, ses palmes */
function palm(b: LowPolyBuilder, o: Vec, size: number, lean: number) {
  let foot = o;
  for (let k = 1; k <= 5; k++) {
    const t = k / 5;
    const top: Vec = [
      o[0] + Math.cos(lean) * 9 * t * t * size,
      o[1] + Math.sin(lean) * 9 * t * t * size,
      o[2] + 30 * t * size,
    ];
    b.prism(
      foot,
      top,
      (2.4 - 0.2 * k) * size,
      (2.1 - 0.2 * k) * size,
      6,
      k % 2 ? "#a77f4d" : "#8f6a3c"
    );
    foot = top;
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + lean;
    const point = (r: number, z: number, side: number): Vec => [
      foot[0] + Math.cos(a) * r * size - Math.sin(a) * side * size,
      foot[1] + Math.sin(a) * r * size + Math.cos(a) * side * size,
      foot[2] + z * size,
    ];
    const green = k % 2 ? "#3f9d3f" : "#57b548";
    for (const side of [-3.2, 3.2]) {
      b.tri(foot, point(9, 3.5, 0), point(8, 1, side), green, true);
      b.tri(point(9, 3.5, 0), point(19, -5, 0), point(8, 1, side), green, true);
    }
  }
  for (const a of [0.4, 2.5, 4.6]) {
    b.blob(
      [
        foot[0] + Math.cos(a) * 2 * size,
        foot[1] + Math.sin(a) * 2 * size,
        foot[2] - 1.6 * size,
      ],
      1.5 * size,
      1.5 * size,
      "#6b4526"
    );
  }
}

// ---- La tortue ----

const SCUTES = ["#5f8a4c", "#537d45", "#6d9857"];
const SEAM = "#3d5f3a";
const SKIN = "#7fa06a";
const SKIN_DARK = "#64854f";

/** Sa carapace : des écailles, de la mousse, un peu de sable et son palmier */
export function turtleShell(): BufferGeometry {
  return build((b) => {
    const { a, b: wide, palm: tree } = TURTLE;
    relief(
      b,
      steps(0, a * 0.985, 17),
      54,
      (u, v) => {
        const h = shellHeight(u, v);
        return Number.isNaN(h) ? TURTLE.foot : h;
      },
      (u, v, h, k) => {
        if (Math.hypot(u - tree.u, v - tree.v) < 34) {
          return pick(SAND, k);
        }
        if (h < 3) {
          return k % 3 ? "#b9c48a" : "#a7b67b";
        }
        // (des écailles hexagonales : la couture là où deux centres se valent)
        const cell = 46;
        const near: number[] = [];
        for (let i = -4; i <= 4; i++) {
          for (let j = -4; j <= 4; j++) {
            const cu = (i + (j % 2) * 0.5) * cell;
            near.push(Math.hypot(u - cu, v - j * cell * 0.87));
          }
        }
        near.sort((x, y) => x - y);
        if (near[1] - near[0] < 6.5) {
          return SEAM;
        }
        const moss = Math.sin(u * 0.05 + 1) * Math.sin(v * 0.06) > 0.55;
        return moss ? "#7fb04a" : pick(SCUTES, near[0] * 0.05 + u * 0.02);
      },
      wide / a
    );
    palm(b, [tree.u, tree.v, shellHeight(tree.u, tree.v) - 1], 1, 0.8);
    b.blob(
      [tree.u + 15, tree.v - 9, shellHeight(tree.u, tree.v)],
      4,
      3,
      ROCK[0]
    );
    b.blob([60, -50, shellHeight(60, -50) + 0.5], 7, 5, "#4f8f3d");
  });
}

/** Une boule allongée en facettes régulières (rayons rx, ry, rz) */
function ball(
  b: LowPolyBuilder,
  c: Vec,
  [rx, ry, rz]: Vec,
  color: (lat: number, k: number) => string,
  bright = false,
  rows = 6,
  sides = 12
) {
  const at = (row: number, side: number): Vec => {
    const lat = (row / rows - 0.5) * Math.PI;
    const a = ((side + (row % 2) * 0.5) / sides) * Math.PI * 2;
    return [
      c[0] + Math.cos(a) * Math.cos(lat) * rx,
      c[1] + Math.sin(a) * Math.cos(lat) * ry,
      c[2] + Math.sin(lat) * rz,
    ];
  };
  for (let row = 0; row < rows; row++) {
    for (let side = 0; side < sides; side++) {
      const tint = color(row / rows, side + row);
      const near = row % 2;
      b.tri(
        at(row, side),
        at(row, side + 1),
        at(row + 1, side + near),
        tint,
        false,
        bright
      );
      b.tri(
        at(row + 1, side + near),
        at(row, side + (near ? 0 : 1)),
        at(row + 1, side + (near ? -1 : 1) + near),
        tint,
        false,
        bright
      );
    }
  }
}

const BELLY = "#c9cf95";
const skin = (lat: number, k: number) => {
  if (lat < 0.3) {
    return BELLY;
  }
  return k % 5 === 0 ? SKIN_DARK : SKIN;
};

/** Sa tête sans ses yeux (son cou part de sous la carapace) */
export function turtleHead(): BufferGeometry {
  return build((b) => {
    const { head, a } = TURTLE;
    ball(b, [a - 6, 0, 2], [34, 17, 11], skin);
    ball(b, [head.u - 16, 0, 7], [22, 15, 12], skin);
    ball(b, [head.u + 2, 0, 14], [24, 19, 15], skin, false, 8, 16);
    ball(b, [head.u + 20, 0, 10], [13, 13, 9], skin, false, 6, 14);
    // (son bec, sa bouche qui sourit, ses narines)
    ball(b, [head.u + 30, 0, 8], [5, 8, 6], () => "#8a7a4a", false, 4, 8);
    for (const side of [-1, 1]) {
      b.prism(
        [head.u + 32, side * 4, 5],
        [head.u + 10, side * 15.5, 9],
        0.7,
        0.7,
        4,
        "#3c5232"
      );
      ball(
        b,
        [head.u + 30, side * 3, 13.6],
        [1.1, 1, 0.9],
        () => "#2f4228",
        false,
        3,
        6
      );
    }
    // (des taches claires sur le crâne)
    for (const [u, v, r] of [
      [-6, 0, 6],
      [-14, 7, 4],
      [-14, -7, 4],
    ]) {
      ball(
        b,
        [head.u + u, v, 27.4 - r * 0.25],
        [r, r, 1.6],
        () => "#a3bf7c",
        false,
        4,
        8
      );
    }
  }, 9);
}

/** Un œil (sa paupière à part), à l'origine, vers +v */
export function turtleEye(): BufferGeometry {
  return build((b) => {
    ball(b, [0, 0, 0], [6.4, 5, 6.4], () => "#ffd45a", true, 6, 12);
    ball(b, [0.6, 3.1, 0], [2.4, 2.6, 4.2], () => "#1c140c", false, 6, 10);
    ball(b, [1.7, 5.3, 1.9], [1, 0.7, 1], () => "#ffffff", true, 4, 8);
  });
}
export function turtleLid(): BufferGeometry {
  return build((b) => {
    ball(b, [0, 0, 0], [7.2, 6.4, 7.2], () => SKIN_DARK, false, 6, 12);
    b.box([0, 5.6, -2.6], 9.5, 1.3, 1, 0, "#36492e");
  });
}

/** Une nageoire, de l'épaule (l'origine) vers +v */
export function turtleFlipper(long: number): BufferGeometry {
  return build((b) => {
    const top: Vec[] = [
      [16, 0, 3],
      [12, long * 0.55, 2.4],
      [-8, long, 0.5],
      [-22, long * 0.86, 0],
      [-20, long * 0.4, 2],
      [-16, 0, 3],
    ];
    for (let k = 1; k + 1 < top.length; k++) {
      b.tri(top[0], top[k], top[k + 1], k % 2 ? SKIN : SKIN_DARK, true);
    }
  });
}

// ---- Le galion ----

export function galleonWreck(): BufferGeometry {
  return build(
    (b) => {
      const { bow, stern, hull, rail, breach, hold, ramp, poop, nook, mast } =
        GALLEON;
      // Sa cale, sa rampe, sa dunette : les planches roulées
      const floor = (u: number, up: boolean) => {
        const t = up ? soft01((u - ramp[0]) / (ramp[1] - ramp[0])) : 0;
        const deep = -6 + (hold + 6) * soft((u + 70) / 60);
        return deep + (poop - hold) * t;
      };
      const planks = (from: number, to: number, up: boolean) => {
        for (let u = from; u < to; u += 7) {
          const end = Math.min(to, u + 7);
          const deck = u >= GALLEON.bulkhead;
          const lanes: [number, number][] = [
            [
              up && !deck ? -99 : up ? -99 : from >= ramp[0] ? nook : -99,
              up && !deck ? nook : 99,
            ],
          ];
          for (const [v0, v1] of lanes) {
            const p = (uu: number, v: number): Vec => [
              uu,
              Math.max(-hullHalf(uu), Math.min(hullHalf(uu), v)),
              floor(uu, up),
            ];
            const c = [WOOD, WOOD_PALE, "#8b6238"][Math.floor(u / 7 + 40) % 3];
            b.tri(p(u, v0), p(end, v0), p(end, v1), c);
            b.tri(p(u, v0), p(end, v1), p(u, v1), c);
          }
        }
      };
      planks(-112, ramp[0], false);
      planks(ramp[0], GALLEON.bulkhead, false);
      planks(ramp[0], stern, true);
      // (sous la rampe : son flanc vers la cache, la cloison)
      for (let u = ramp[0]; u < GALLEON.bulkhead; u += 6) {
        const e = Math.min(GALLEON.bulkhead, u + 6);
        b.tri(
          [u, nook, hold],
          [e, nook, hold],
          [e, nook, floor(e, true)],
          WOOD_DARK,
          true
        );
        b.tri(
          [u, nook, hold],
          [e, nook, floor(e, true)],
          [u, nook, floor(u, true)],
          WOOD_DARK,
          true
        );
      }
      const wall = hullHalf(GALLEON.bulkhead);
      b.box(
        [GALLEON.bulkhead, (nook + wall) / 2, hold],
        1.6,
        wall - nook,
        floor(GALLEON.bulkhead, true) - hold,
        0,
        WOOD_DARK
      );
      // Sa coque : des virures de planches, crevée à bâbord, déchirée à la proue
      const sheer = (u: number) =>
        rail +
        (u > 60 ? ((u - 60) / 105) * 12 : 0) -
        (u < -90 ? (-u - 90) * 0.28 : 0);
      const strakes = 6;
      for (const side of [-1, 1]) {
        for (let u = bow; u < stern; u += 15) {
          const e = Math.min(stern, u + 15);
          for (let k = 0; k < strakes; k++) {
            const holed =
              side > 0 && e > breach[0] - 4 && u < breach[1] + 4 && k < 5;
            const torn = u < bow + 32 && (k * 5 + Math.round(u)) % 3 === 0;
            const lost =
              k === strakes - 1 && Math.abs(Math.sin(u * 0.7 + side)) > 0.82;
            if (holed || torn || lost) {
              continue;
            }
            const point = (uu: number, row: number, out: number): Vec => {
              const z = -9 + ((sheer(uu) + 9) * row) / strakes;
              const swell = Math.sin((row / strakes) * Math.PI) * 3;
              return [
                uu,
                side * (hullHalf(uu) + out + (out > 0 ? swell : 0)),
                z,
              ];
            };
            const c =
              k === 4
                ? "#8f2f2a"
                : [WOOD, WOOD_DARK, "#6b4729"][
                    (k + Math.floor(u / 15) + 20) % 3
                  ];
            for (const out of [0.5, hull]) {
              b.tri(
                point(u, k, out),
                point(e, k, out),
                point(e, k + 1, out),
                c
              );
              b.tri(
                point(u, k, out),
                point(e, k + 1, out),
                point(u, k + 1, out),
                c
              );
            }
            if (k === strakes - 1) {
              b.tri(
                point(u, 6, 0.5),
                point(e, 6, 0.5),
                point(e, 6, hull),
                WOOD_PALE
              );
              b.tri(
                point(u, 6, 0.5),
                point(e, 6, hull),
                point(u, 6, hull),
                WOOD_PALE
              );
            }
          }
        }
        // (ses membrures, à nu près de la brèche et de la proue)
        for (let u = bow + 6; u < 60; u += 27) {
          if (side > 0 && u > breach[0] && u < breach[1]) {
            continue;
          }
          const w = hullHalf(u);
          b.prism(
            [u, side * (w - 1), -6],
            [u, side * (w - 2), sheer(u) + 9],
            2.4,
            1.7,
            5,
            WOOD_PALE
          );
        }
      }
      // (les bords de la brèche, le tableau de poupe et ses fenêtres dorées)
      for (const u of breach) {
        b.prism(
          [u, 46, -6],
          [u + (u > 40 ? 4 : -4), 53, 24],
          2.6,
          1.6,
          5,
          WOOD_PALE
        );
      }
      const back = hullHalf(stern);
      b.box([stern + 1, 0, -8], 3, back * 2, poop + 7, 0, WOOD);
      for (const v of [-22, 0, 22]) {
        b.box([stern + 3, v, 10], 1.4, 11, 10, 0, "#ffd06a");
      }
      // Ses mâts : le grand, cassé, avec sa vergue et un bout de voile ; l'autre couché
      b.prism(
        [mast.u, 0, -6],
        [mast.u - 5, 0, mast.top],
        4.6,
        3.2,
        8,
        WOOD_DARK
      );
      b.prism(
        [mast.u - 3, -38, 72],
        [mast.u - 5, 36, 78],
        1.8,
        1.8,
        6,
        WOOD_PALE
      );
      for (let k = 0; k < 6; k++) {
        const v0 = -34 + k * 10.5;
        const ragged = [30, 42, 26, 38, 20, 33][k];
        const p = (v: number, z: number): Vec => [
          mast.u - 1 + Math.sin(v * 0.07) * 4,
          v,
          z,
        ];
        b.tri(
          p(v0, 72),
          p(v0 + 10.5, 73),
          p(v0 + 9, 73 - ragged),
          k % 2 ? "#e9e0c9" : "#d8ccb0",
          true
        );
        b.tri(
          p(v0, 72),
          p(v0 + 9, 73 - ragged),
          p(v0 + 1, 74 - ragged * 0.8),
          k % 2 ? "#e9e0c9" : "#d8ccb0",
          true
        );
      }
      b.prism(
        [-60, -hullHalf(-60) - 6, 24],
        [-130, -112, -3],
        3.6,
        2.2,
        7,
        WOOD_DARK
      );
      b.prism([bow + 10, 0, 16], [bow - 38, 4, 34], 3, 1.6, 6, WOOD_DARK);
      // Ses rochers, son récif
      for (const [k, rock] of GALLEON.rocks.entries()) {
        b.blob([rock.u, rock.v, 2], rock.r * 1.15, rock.top, ROCK[k % 3], 0.2);
        b.blob(
          [rock.u + rock.r, rock.v - 6, -1],
          rock.r * 0.6,
          8,
          ROCK[(k + 1) % 3]
        );
      }
      // (le sable qui descend de la brèche)
      const half = hullHalf(45);
      for (let u = breach[0]; u < breach[1]; u += 10) {
        const p = (uu: number, s: number): Vec => [
          uu,
          half - 1 + s,
          hold - 0.3 * s,
        ];
        b.tri(p(u, 0), p(u + 10, 0), p(u + 10, 36), pick(SAND, u / 10));
        b.tri(p(u, 0), p(u + 10, 36), p(u, 36), pick(SAND, u / 10 + 1));
      }
    },
    11,
    {
      [WOOD]: MATERIAL.wood,
      [WOOD_DARK]: MATERIAL.wood,
      [WOOD_PALE]: MATERIAL.wood,
    }
  );
}

const soft01 = (t: number) => Math.min(1, Math.max(0, t));

/** Le coffre : son bac et son trésor ; son couvercle à part (sa charnière à l'origine) */
export function chestBox(): BufferGeometry {
  return build((b) => {
    b.box([0, 0, 0], 13, 18, 8, 0, WOOD);
    for (const v of [-6.5, 6.5]) {
      b.box([0, v, 0], 13.6, 2, 8.3, 0, "#d9a53a");
    }
    b.box([-6.8, 0, 4], 1, 3.4, 3.6, 0, "#ffd65c");
    for (let k = 0; k < 9; k++) {
      b.blob(
        [((k * 5) % 9) - 4, ((k * 7) % 13) - 6, 8.2],
        1.7,
        1.2,
        "#ffd23f",
        0.1,
        true
      );
    }
  });
}
export function chestLid(): BufferGeometry {
  return build((b) => {
    b.prism([-6.5, -9, 0], [-6.5, 9, 0], 6.8, 6.8, 10, WOOD_PALE);
    for (const v of [-6.5, 6.5]) {
      b.prism([-6.5, v - 1, 0], [-6.5, v + 1, 0], 7.2, 7.2, 10, "#d9a53a");
    }
  });
}

// ---- Le phare ----

export function lighthouseRock(): BufferGeometry {
  return build((b) => {
    const { flat, shore, ground, tower, gallery, deck, ramp } = LIGHTHOUSE;
    relief(
      b,
      [0, 30, 62, flat, 108, 122, 136, 150, 164, shore],
      40,
      (u, v) =>
        ground -
        (ground + 6) * soft((Math.hypot(u, v) - flat) / (shore - flat)),
      (u, v, h, k) => {
        if (h < 3) {
          return pick(SAND, k);
        }
        return h < 11 ? pick(ROCK, k) : k % 4 ? "#7fae58" : "#8dbb62";
      }
    );
    // La tour rayée, évasée sous sa galerie
    const bands = 7;
    for (let k = 0; k < bands; k++) {
      const z0 = ground - 2 + ((gallery - ground - 8) * k) / bands;
      const z1 = ground - 2 + ((gallery - ground - 8) * (k + 1)) / bands;
      const r = (z: number) => tower - 5 * ((z - ground) / gallery);
      b.prism(
        [0, 0, z0],
        [0, 0, z1],
        r(z0),
        r(z1),
        14,
        k % 2 ? "#f3efe6" : "#c8413c"
      );
    }
    b.prism(
      [0, 0, gallery - 10],
      [0, 0, gallery - 1.6],
      21,
      deck - 3,
      18,
      "#d9d3c6"
    );
    b.prism(
      [0, 0, gallery - 1.6],
      [0, 0, gallery],
      deck,
      deck,
      24,
      "#6d6a75",
      "#a9a4ad"
    );
    b.box([tower - 3, 0, ground], 5, 11, 17, 0, "#5b3a28");
    // Sa rampe : ses dalles, ses parapets, ses consoles
    const count = 100;
    const edge = (t: number, off: number, dz: number): Vec => {
      const [u, v, h] = rampPoint(t);
      const [u2, v2] = rampPoint(Math.min(1, t + 0.004));
      const [u1, v1] = rampPoint(Math.max(0, t - 0.004));
      const l = Math.hypot(u2 - u1, v2 - v1) || 1;
      return [u - ((v2 - v1) / l) * off, v + ((u2 - u1) / l) * off, h + dz];
    };
    const reach = ramp.half + ramp.rim;
    for (let k = 0; k < count; k++) {
      const t0 = k / count;
      const t1 = (k + 1) / count;
      const quad = (p: Vec, q: Vec, r: Vec, s: Vec, c: string) => {
        b.tri(p, q, r, c);
        b.tri(p, r, s, c);
      };
      const stone = k % 2 ? "#b7b0a4" : "#a9a296";
      if (t1 <= 0.94) {
        quad(
          edge(t0, -reach, 0.1),
          edge(t1, -reach, 0.1),
          edge(t1, reach, 0.1),
          edge(t0, reach, 0.1),
          stone
        );
        quad(
          edge(t0, -reach, -3),
          edge(t1, -reach, -3),
          edge(t1, reach, -3),
          edge(t0, reach, -3),
          "#77727b"
        );
      }
      for (const side of [-1, 1]) {
        const out = side * reach;
        const inn = side * ramp.half;
        if (t1 <= 0.94) {
          quad(
            edge(t0, out, -3),
            edge(t1, out, -3),
            edge(t1, out, 0),
            edge(t0, out, 0),
            "#8d8780"
          );
        }
        if (k >= 5 && t1 <= 0.86) {
          const c = k % 8 < 4 ? "#f3efe6" : "#c8413c";
          quad(
            edge(t0, out, 0),
            edge(t1, out, 0),
            edge(t1, out, 4),
            edge(t0, out, 4),
            c
          );
          quad(
            edge(t0, inn, 0),
            edge(t1, inn, 0),
            edge(t1, inn, 4),
            edge(t0, inn, 4),
            c
          );
          quad(
            edge(t0, inn, 4),
            edge(t1, inn, 4),
            edge(t1, out, 4),
            edge(t0, out, 4),
            c
          );
        }
      }
      if (k % 8 === 4 && t0 < 0.86) {
        const [u, v, h] = rampPoint(t0);
        const r = Math.hypot(u, v);
        const near: Vec = [(u / r) * 20, (v / r) * 20, h - 16];
        b.prism(near, [u, v, h - 3], 2, 2.6, 5, "#6d6a75");
      }
    }
    // La lanterne : quatre poteaux, un toit rouge, sa girouette
    const top = LIGHTHOUSE.lamp + 14;
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) * (Math.PI / 2);
      const foot: Vec = [Math.cos(a) * 34, Math.sin(a) * 34, gallery];
      b.prism(
        foot,
        [Math.cos(a) * 27, Math.sin(a) * 27, top],
        1.7,
        1.5,
        6,
        "#4b4955"
      );
    }
    b.prism([0, 0, top], [0, 0, top + 3], 33, 31, 16, "#4b4955");
    b.prism([0, 0, top + 3], [0, 0, top + 20], 31, 3, 16, "#c8413c");
    b.prism([0, 0, top + 20], [0, 0, top + 34], 1, 0.6, 5, "#4b4955");
    b.prism([0, 0, LIGHTHOUSE.lamp + 6], [0, 0, top], 3, 3, 6, "#4b4955");
    for (const a of [0.7, 2.4, 3.9, 5.6]) {
      b.blob([Math.cos(a) * 146, Math.sin(a) * 146, 0], 13, 11, ROCK[1]);
    }
  }, 13);
}

/** Sa lampe (éteinte, allumée), à l'origine */
export function lighthouseLamp(lit: boolean): BufferGeometry {
  return build((b) => {
    b.blob([0, 0, 0], 8, 10, lit ? "#fff0a8" : "#6f7f8c", 0, lit);
  });
}

// ---- Le pêcheur ----

export function fisherman(): BufferGeometry {
  return build((b) => villager(b, false));
}

// ---- L'atoll ----

const CAPS = ["#e2453f", "#f08a2c", "#b65bd6", "#38a6d8", "#e85b9c"];

export function atollSand(): BufferGeometry {
  return build((b) => {
    relief(
      b,
      steps(ATOLL.ring - ATOLL.half, ATOLL.ring + ATOLL.half, 12),
      96,
      sandHeight,
      (_u, _v, h, k) => (h < 0 ? "#d2bd80" : pick(SAND, k))
    );
    for (const [k, tree] of ATOLL.palms.entries()) {
      palm(
        b,
        [tree.u, tree.v, sandHeight(tree.u, tree.v) - 0.5],
        0.85 + 0.1 * (k % 3),
        k * 1.7
      );
    }
    for (const cap of ATOLL.caps) {
      if (cap.stem > 0) {
        b.prism(
          [cap.u, cap.v, -9],
          [cap.u, cap.v, cap.top - 8],
          cap.stem * 1.15,
          cap.stem * 0.85,
          10,
          "#f3e6cd"
        );
      }
    }
  });
}

/** Le chapeau d'un champignon, son dessus à l'origine (il s'écrase quand on y saute) */
export function mushroomCap(cap: Cap): BufferGeometry {
  return build((b) => {
    const color = CAPS[cap.hue % CAPS.length];
    const spots = [0.2, 1.5, 2.6, 3.8, 5.1];
    relief(
      b,
      steps(0, cap.r, 6),
      26,
      (u, v) => capHeight(cap, Math.hypot(u, v)) - cap.top,
      (u, v) =>
        Math.hypot(u, v) < cap.r * 0.2 ||
        spots.some(
          (a) =>
            Math.hypot(
              u - Math.cos(a) * cap.r * 0.64,
              v - Math.sin(a) * cap.r * 0.64
            ) <
            cap.r * 0.17
        )
          ? "#fff6e4"
          : color
    );
    const rim = capHeight(cap, cap.r) - cap.top;
    b.prism(
      [0, 0, rim - (cap.stem > 0 ? 5 : 3)],
      [0, 0, rim],
      cap.r * 0.72,
      cap.r,
      26,
      "#f0d9b8",
      color
    );
  }, 17);
}
