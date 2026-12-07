import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * The low-poly props of Toit Néon (a rooftop car park at night), by type: concrete
 * walls and parapets with neon tubes, parked cars, AC units, vents, lamp posts, a
 * stairwell, a water tower, antennas, neon signs and the city's skyscrapers around.
 * The props are dark; their lights are bright (unshaded) colors.
 */

/** A sign's text (rooftop-sign) */
type SignModel = LowPolyModel & { text?: string };

const CONCRETE = "#3a3c48";
const CONCRETE_DARK = "#30323c";
const CONCRETE_TOP = "#555766";
const HAZARD = "#c9a227";
const HAZARD_DARK = "#24242a";
const METAL = "#5a5e6a";
const METAL_DARK = "#26282f";
const RED_BULB = "#ff2a3a";
/** The walls' concrete in bands (world units) */
const BAND = 3;

/** A chunky 3x5 font for the neon signs */
const FONT: Record<string, string[]> = {
  A: ["111", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  K: ["101", "101", "110", "101", "101"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "101", "101", "101"],
  N: ["101", "111", "111", "111", "101"],
  O: ["111", "101", "101", "101", "111"],
  P: ["111", "101", "111", "100", "100"],
  R: ["110", "101", "110", "101", "101"],
  T: ["111", "010", "010", "010", "010"],
  X: ["101", "101", "010", "101", "101"],
  "2": ["111", "001", "111", "100", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
};

/** A point turned by r around o, (dx, dy) along the prop's own axes, dz up */
function at(o: Vec, r: number, dx: number, dy: number, dz: number): Vec {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [o[0] + dx * c - dy * s, o[1] + dx * s + dy * c, o[2] + dz];
}

/** A quad (a, b, c, d in turn), both sides */
function quad(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  bright = false,
) {
  b.tri(p[0], p[1], p[2], color, true, bright);
  b.tri(p[0], p[2], p[3], color, true, bright);
}

/** A bright bar from a to b (a neon tube): two crossed strips */
function tube(b: LowPolyBuilder, a: Vec, e: Vec, width: number, color: string) {
  const d: Vec = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
  const length = Math.hypot(...d) || 1;
  const u: Vec = [d[0] / length, d[1] / length, d[2] / length];
  // (two directions across it: one level, one up, or both level if it stands up)
  const level = Math.hypot(u[0], u[1]);
  const side: Vec = level > 0.1 ? [-u[1] / level, u[0] / level, 0] : [1, 0, 0];
  const up: Vec = [
    u[1] * side[2] - u[2] * side[1],
    u[2] * side[0] - u[0] * side[2],
    u[0] * side[1] - u[1] * side[0],
  ];
  for (const n of [side, up]) {
    const o: Vec = [n[0] * width, n[1] * width, n[2] * width];
    quad(
      b,
      [
        [a[0] + o[0], a[1] + o[1], a[2] + o[2]],
        [e[0] + o[0], e[1] + o[1], e[2] + o[2]],
        [e[0] - o[0], e[1] - o[1], e[2] - o[2]],
        [a[0] - o[0], a[1] - o[1], a[2] - o[2]],
      ],
      color,
      true,
    );
  }
}

/** A box of the prop's axes, its faces bright (a light) */
function brightBox(
  b: LowPolyBuilder,
  o: Vec,
  r: number,
  center: [number, number, number],
  size: [number, number, number],
  color: string,
) {
  const [cx, cy, cz] = center;
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const p = (i: number, j: number, k: number) =>
    at(o, r, cx + i * hx, cy + j * hy, cz + k * hz);
  const faces: [Vec, Vec, Vec, Vec][] = [
    [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)],
    [p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1)],
    [p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)],
    [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)],
    [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)],
    [p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)],
  ];
  for (const face of faces) {
    quad(b, face, color, true);
  }
}

/** A small deterministic random from a prop's position */
function seeded(model: LowPolyModel): () => number {
  let state = Math.round(model.x * 73 + model.y * 1931) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4_294_967_296;
  };
}

/**
 * A concrete wall along the points (a raised deck's edge, a ramp's side), from under
 * the floor to its tops, a neon strip under its top, a hazard-striped border on top
 * (it covers the ground's mesh sloping down to the wall)
 */
const wall: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  const tops = model.tops ?? [];
  const inner = model.inner;
  const neon = model.color ?? "#28e0ff";
  const bottom = -1;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const ta = tops[i] ?? 0;
    const tb = tops[i + 1] ?? ta;
    const first = Math.floor(bottom / BAND);
    const last = Math.ceil(Math.max(ta, tb) / BAND);
    for (let level = first; level < last; level++) {
      const z0 = Math.max(bottom, level * BAND);
      const z1 = (level + 1) * BAND;
      const a0 = Math.min(z0, ta);
      const b0 = Math.min(z0, tb);
      const a1 = Math.min(z1, ta);
      const b1 = Math.min(z1, tb);
      if (a1 - a0 <= 0.01 && b1 - b0 <= 0.01) {
        continue;
      }
      b.tri(
        [ax, -ay, a0],
        [bx, -by, b0],
        [bx, -by, b1],
        level % 2 ? CONCRETE : CONCRETE_DARK,
        true,
      );
      b.tri(
        [ax, -ay, a0],
        [bx, -by, b1],
        [ax, -ay, a1],
        level % 2 ? CONCRETE : CONCRETE_DARK,
        true,
      );
    }
    const ia = inner?.[i];
    const ib = inner?.[i + 1];
    if (!ia || !ib) {
      continue;
    }
    // The neon strip, a little out of the wall (away from the border's inner edge)
    const mx = (ax + bx - ia[0] - ib[0]) / 2;
    const my = (ay + by - ia[1] - ib[1]) / 2;
    const ml = Math.hypot(mx, my) || 1;
    const ox = (mx / ml) * 0.12;
    const oy = (my / ml) * 0.12;
    if (Math.min(ta, tb) > 2.2) {
      quad(
        b,
        [
          [ax + ox, -(ay + oy), ta - 1.9],
          [bx + ox, -(by + oy), tb - 1.9],
          [bx + ox, -(by + oy), tb - 1.2],
          [ax + ox, -(ay + oy), ta - 1.2],
        ],
        neon,
        true,
      );
    }
    if (Math.max(ta, tb) <= 0.5) {
      continue;
    }
    // The border: hazard stripes along it
    const length = Math.hypot(bx - ax, by - ay);
    const pieces = Math.max(1, Math.round(length / 3));
    const lift = 0.15;
    for (let k = 0; k < pieces; k++) {
      const t0 = k / pieces;
      const t1 = (k + 1) / pieces;
      const lerp = (p: number, q: number, t: number) => p + (q - p) * t;
      const z0 = lerp(ta, tb, t0) + lift;
      const z1 = lerp(ta, tb, t1) + lift;
      quad(
        b,
        [
          [lerp(ax, bx, t0), -lerp(ay, by, t0), z0],
          [lerp(ax, bx, t1), -lerp(ay, by, t1), z1],
          [lerp(ia[0], ib[0], t1), -lerp(ia[1], ib[1], t1), z1],
          [lerp(ia[0], ib[0], t0), -lerp(ia[1], ib[1], t0), z0],
        ],
        k % 2 ? HAZARD : HAZARD_DARK,
      );
    }
  }
};

/** A low concrete wall along the points (their ground: `tops`), a neon tube on top */
const parapet: PropBuilder = (b, _o, s, _r, model) => {
  const points = model.points ?? [];
  const bases = model.tops ?? [];
  const neon = model.color ?? "#ff3fa8";
  const height = 6 * s;
  const half = 2;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const za = bases[i] ?? 0;
    const zb = bases[i + 1] ?? za;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    // (world: y up; a little longer, the corners closed)
    const ux = (bx - ax) / length;
    const uy = -(by - ay) / length;
    const nx = -uy * half;
    const ny = ux * half;
    const a: Vec = [ax - ux * half, -ay - uy * half, 0];
    const e: Vec = [bx + ux * half, -by + uy * half, 0];
    const p = (q: Vec, side: number, z: number): Vec => [
      q[0] + nx * side,
      q[1] + ny * side,
      z,
    ];
    for (const side of [-1, 1]) {
      quad(
        b,
        [
          p(a, side, za - 1),
          p(e, side, zb - 1),
          p(e, side, zb + height),
          p(a, side, za + height),
        ],
        side > 0 ? CONCRETE : CONCRETE_DARK,
      );
    }
    quad(
      b,
      [
        p(a, -1, za + height),
        p(e, -1, zb + height),
        p(e, 1, zb + height),
        p(a, 1, za + height),
      ],
      CONCRETE_TOP,
    );
    for (const [q, z] of [
      [a, za],
      [e, zb],
    ] as [Vec, number][]) {
      quad(
        b,
        [
          p(q, -1, z - 1),
          p(q, 1, z - 1),
          p(q, 1, z + height),
          p(q, -1, z + height),
        ],
        CONCRETE,
      );
    }
    tube(
      b,
      [a[0], a[1], za + height + 0.6],
      [e[0], e[1], zb + height + 0.6],
      0.4,
      neon,
    );
    // Its posts every 24 px, a little higher
    const posts = Math.floor(length / 24);
    for (let k = 1; k < posts; k++) {
      const t = k / posts;
      b.box(
        [
          ax + (bx - ax) * t,
          -(ay + (by - ay) * t),
          za + (zb - za) * t + height - 0.5,
        ],
        2.4,
        2.4,
        1.6,
        Math.atan2(uy, ux),
        METAL_DARK,
      );
    }
  }
};

/** An air-conditioning unit: a metal box, its fan on top, a green light */
const acUnit: PropBuilder = (b, o, s, r) => {
  b.box(o, 16 * s, 12 * s, 7 * s, r, METAL);
  b.box(at(o, r, 0, 0, 7 * s), 15 * s, 11 * s, 0.6 * s, r, "#6a6e7a");
  const fan = at(o, r, 2 * s, 0, 7.6 * s);
  b.prism(
    fan,
    [fan[0], fan[1], fan[2] + 0.4 * s],
    4.4 * s,
    4.4 * s,
    8,
    METAL_DARK,
    "#18191e",
  );
  for (let k = 0; k < 3; k++) {
    const a = r + (k * Math.PI * 2) / 3;
    b.tri(
      [fan[0], fan[1], fan[2] + 0.6 * s],
      [
        fan[0] + Math.cos(a) * 3.6 * s,
        fan[1] + Math.sin(a) * 3.6 * s,
        fan[2] + 0.6 * s,
      ],
      [
        fan[0] + Math.cos(a + 0.6) * 3.6 * s,
        fan[1] + Math.sin(a + 0.6) * 3.6 * s,
        fan[2] + 0.6 * s,
      ],
      "#7c808c",
      true,
    );
  }
  // Grille lines on its front, a light
  for (const z of [2, 3.5, 5]) {
    b.box(at(o, r, 8.05 * s, 0, z * s), 0.3 * s, 9 * s, 0.6 * s, r, METAL_DARK);
  }
  brightBox(
    b,
    o,
    r,
    [-5 * s, 6.1 * s, 5.5 * s],
    [1 * s, 0.4 * s, 1 * s],
    "#4dff7a",
  );
};

/** A vent: a pipe, its mushroom cap */
const vent: PropBuilder = (b, o, s) => {
  const top: Vec = [o[0], o[1], o[2] + 7 * s];
  b.prism([o[0], o[1], o[2] - 0.5], top, 1.8 * s, 1.8 * s, 6, METAL);
  b.prism(
    top,
    [top[0], top[1], top[2] + 1.4 * s],
    3.4 * s,
    3.4 * s,
    8,
    METAL_DARK,
    "#4a4d58",
  );
  b.pyramid(
    [top[0], top[1], top[2] + 1.4 * s],
    4.6 * s,
    1.6 * s,
    0.4,
    "#4a4d58",
  );
};

/** A parked car: its body, cabin, wheels, headlights and red tail lights */
const car: PropBuilder = (b, o, s, r, model) => {
  const color = model.color ?? "#7a1f3a";
  b.box(at(o, r, 0, 0, 0.4 * s), 21 * s, 10 * s, 1.4 * s, r, "#141519");
  b.box(at(o, r, 0, 0, 1.6 * s), 22 * s, 11 * s, 3.4 * s, r, color);
  b.box(at(o, r, -1.5 * s, 0, 5 * s), 11 * s, 9.6 * s, 3 * s, r, "#1a2636");
  b.box(at(o, r, -1.5 * s, 0, 8 * s), 9.5 * s, 9 * s, 0.6 * s, r, color);
  for (const [dx, dy] of [
    [7, 5.3],
    [-7, 5.3],
    [7, -5.3],
    [-7, -5.3],
  ]) {
    b.prism(
      at(o, r, dx * s, (dy - 0.8 * Math.sign(dy)) * s, 2 * s),
      at(o, r, dx * s, (dy + 0.4 * Math.sign(dy)) * s, 2 * s),
      2.1 * s,
      2.1 * s,
      6,
      "#101114",
    );
  }
  for (const dy of [-3.6, 3.6]) {
    brightBox(
      b,
      o,
      r,
      [11.05 * s, dy * s, 3.6 * s],
      [0.3 * s, 2.6 * s, 1.1 * s],
      "#fff1c0",
    );
    brightBox(
      b,
      o,
      r,
      [-11.05 * s, dy * s, 3.8 * s],
      [0.3 * s, 2.6 * s, 0.9 * s],
      RED_BULB,
    );
  }
};

/** A concrete barrier (jersey), striped red and white on top, a blinker */
const barrier: PropBuilder = (b, o, s, r) => {
  b.box(o, 20 * s, 4.6 * s, 2 * s, r, "#6a6c76");
  b.box(at(o, r, 0, 0, 2 * s), 20 * s, 2.6 * s, 2.6 * s, r, "#7a7c86");
  for (let k = 0; k < 5; k++) {
    b.box(
      at(o, r, (-8 + k * 4) * s, 0, 4.6 * s),
      4 * s,
      2.7 * s,
      0.4 * s,
      r,
      k % 2 ? "#e8e4dc" : "#c4302a",
    );
  }
  for (const dx of [-9, 9]) {
    brightBox(b, o, r, [dx * s, 0, 5.5 * s], [1 * s, 1 * s, 1 * s], "#ffa21a");
  }
};

/** A lamp post: its pole, an arm, a head lit underneath (the model's color) */
const lamp: PropBuilder = (b, o, s, r, model) => {
  const color = model.color ?? "#ffd9a0";
  const height = 22 * s;
  b.prism(
    [o[0], o[1], o[2] - 0.5],
    [o[0], o[1], o[2] + height],
    0.9 * s,
    0.6 * s,
    6,
    METAL_DARK,
  );
  b.box(at(o, r, 0, 0, 0), 2.6 * s, 2.6 * s, 1.5 * s, r, METAL_DARK);
  const end = at(o, r, 5.5 * s, 0, height);
  b.prism(
    [o[0], o[1], o[2] + height - 0.4 * s],
    end,
    0.4 * s,
    0.4 * s,
    4,
    METAL_DARK,
  );
  b.box(
    at(o, r, 5 * s, 0, height - 0.6 * s),
    5 * s,
    2.8 * s,
    1.2 * s,
    r,
    "#1c1d22",
  );
  brightBox(
    b,
    o,
    r,
    [5 * s, 0, height - 0.8 * s],
    [4 * s, 2.2 * s, 0.4 * s],
    color,
  );
  b.blob(
    at(o, r, 5 * s, 0, height - 1.4 * s),
    1.2 * s,
    0.6 * s,
    color,
    0,
    true,
  );
};

/** The stairwell's housing: a concrete block, its door lit, a neon sign on top */
const stairwell: PropBuilder = (b, o, s, r, model) => {
  b.box([o[0], o[1], o[2] - 1], 36 * s, 28 * s, 21 * s, r, "#3e404c");
  b.box(at(o, r, 0, 0, 20 * s), 39 * s, 31 * s, 1.6 * s, r, "#2a2b33");
  // Its door (front: the prop's x), the light above, windows lit along its sides
  brightBox(
    b,
    o,
    r,
    [18.05 * s, 0, 6.5 * s],
    [0.2 * s, 8 * s, 13 * s],
    "#0f1015",
  );
  brightBox(
    b,
    o,
    r,
    [18.4 * s, 0, 14.2 * s],
    [0.8 * s, 5 * s, 1 * s],
    "#9cefff",
  );
  for (const side of [-1, 1]) {
    for (const dx of [-10, 0, 10]) {
      brightBox(
        b,
        o,
        r,
        [dx * s, side * 14.05 * s, 13 * s],
        [5 * s, 0.2 * s, 2.4 * s],
        "#ffd27a",
      );
    }
  }
  sign(b, at(o, r, 0, 0, 21.6 * s), 0.7 * s, r, {
    ...model,
    color: "#4dff7a",
    text: "EXIT",
  });
};

/** A radio mast: three legs, braces, red bulbs up it */
const antenna: PropBuilder = (b, o, s) => {
  const height = 42 * s;
  const legs = [0, 1, 2].map((k) => (k * Math.PI * 2) / 3 + 0.3);
  const foot = (a: number, z: number): Vec => {
    const spread = 3.2 * s * (1 - z / height) + 0.4 * s;
    return [o[0] + Math.cos(a) * spread, o[1] + Math.sin(a) * spread, o[2] + z];
  };
  for (const a of legs) {
    b.prism(foot(a, -0.5), foot(a, height), 0.45 * s, 0.3 * s, 4, "#3a3d48");
  }
  for (let z = 6 * s; z < height - 2; z += 7 * s) {
    for (let k = 0; k < 3; k++) {
      b.prism(
        foot(legs[k], z),
        foot(legs[(k + 1) % 3], z + 3.5 * s),
        0.2 * s,
        0.2 * s,
        3,
        "#4a4d58",
      );
    }
  }
  b.prism(
    [o[0], o[1], o[2] + height],
    [o[0], o[1], o[2] + height + 8 * s],
    0.25 * s,
    0.15 * s,
    4,
    "#4a4d58",
  );
  for (const z of [height / 3, (height * 2) / 3]) {
    b.blob([o[0], o[1], o[2] + z], 1.1 * s, 1.1 * s, RED_BULB, 0, true);
  }
  b.blob(
    [o[0], o[1], o[2] + height + 8.5 * s],
    1.5 * s,
    1.5 * s,
    RED_BULB,
    0,
    true,
  );
  // A dish
  const dish = foot(legs[0], height * 0.55);
  b.prism(
    dish,
    [dish[0] + 2 * s, dish[1] + 1 * s, dish[2] + 0.6 * s],
    3 * s,
    0.6 * s,
    8,
    "#8a8e98",
  );
};

/** A water tower on four legs (drive under it), a neon ring round its tank */
const waterTower: PropBuilder = (b, o, s, r) => {
  const legs = 16 * s;
  const d = 9 * s;
  const corners: [number, number][] = [
    [d, d],
    [-d, d],
    [-d, -d],
    [d, -d],
  ];
  for (const [dx, dy] of corners) {
    b.prism(
      at(o, r, dx, dy, -0.5),
      at(o, r, dx * 0.8, dy * 0.8, legs + 1),
      0.9 * s,
      0.8 * s,
      4,
      "#2e2a2a",
    );
  }
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = corners[k];
    const [bx, by] = corners[(k + 1) % 4];
    b.prism(
      at(o, r, ax * 0.9, ay * 0.9, legs * 0.5),
      at(o, r, bx * 0.9, by * 0.9, legs * 0.95),
      0.25 * s,
      0.25 * s,
      3,
      "#3a3434",
    );
    b.prism(
      at(o, r, bx * 0.9, by * 0.9, legs * 0.5),
      at(o, r, ax * 0.9, ay * 0.9, legs * 0.95),
      0.25 * s,
      0.25 * s,
      3,
      "#3a3434",
    );
  }
  const base: Vec = [o[0], o[1], o[2] + legs];
  b.prism(base, [base[0], base[1], base[2] + 1], 11 * s, 11 * s, 10, "#2a2626");
  b.prism(
    [base[0], base[1], base[2] + 1],
    [base[0], base[1], base[2] + 14 * s],
    10 * s,
    10 * s,
    10,
    "#5a4434",
  );
  for (const z of [4, 10]) {
    b.prism(
      [base[0], base[1], base[2] + z * s],
      [base[0], base[1], base[2] + (z + 0.8) * s],
      10.3 * s,
      10.3 * s,
      10,
      "#2e2422",
    );
  }
  b.prism(
    [base[0], base[1], base[2] + 14 * s],
    [base[0], base[1], base[2] + 19 * s],
    10.8 * s,
    0.6 * s,
    10,
    "#2e2a2a",
  );
  // The neon ring
  const ring = base[2] + 7 * s;
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * Math.PI * 2;
    const a1 = ((k + 1) / 10) * Math.PI * 2;
    const rr = 10.2 * s;
    quad(
      b,
      [
        [base[0] + Math.cos(a0) * rr, base[1] + Math.sin(a0) * rr, ring],
        [base[0] + Math.cos(a1) * rr, base[1] + Math.sin(a1) * rr, ring],
        [
          base[0] + Math.cos(a1) * rr,
          base[1] + Math.sin(a1) * rr,
          ring + 1.2 * s,
        ],
        [
          base[0] + Math.cos(a0) * rr,
          base[1] + Math.sin(a0) * rr,
          ring + 1.2 * s,
        ],
      ],
      "#28e0ff",
      true,
    );
  }
  b.blob(
    [base[0], base[1], base[2] + 19.6 * s],
    1.2 * s,
    1.2 * s,
    RED_BULB,
    0,
    true,
  );
};

/**
 * A neon sign on two legs, its front (the prop's x) facing `r`: a dark panel, a neon
 * frame, its text in neon letters (the model's color)
 */
function sign(
  b: LowPolyBuilder,
  o: Vec,
  s: number,
  r: number,
  model: SignModel,
) {
  const text = (model.text ?? "NEON").toUpperCase();
  const color = model.color ?? "#ff3fa8";
  const px = 2.4 * s;
  const margin = 2.4 * s;
  const width = (text.length * 4 - 1) * px + 2 * margin;
  const height = 5 * px + 2 * margin;
  const lift = 9 * s;
  for (const side of [-1, 1]) {
    b.prism(
      at(o, r, 0, (side * width) / 3, -0.5),
      at(o, r, 0, (side * width) / 3, lift + 1),
      0.8 * s,
      0.8 * s,
      4,
      METAL_DARK,
    );
  }
  b.box(at(o, r, -0.2 * s, 0, lift), 1.6 * s, width, height, r, "#15131c");
  const front = 0.75 * s;
  const face = (y: number, z: number): Vec => at(o, r, front, y, lift + z);
  // The frame
  const w = width / 2 - 0.4 * s;
  const corners = [
    face(-w, 0.4 * s),
    face(w, 0.4 * s),
    face(w, height - 0.4 * s),
    face(-w, height - 0.4 * s),
  ];
  for (let k = 0; k < 4; k++) {
    tube(b, corners[k], corners[(k + 1) % 4], 0.35 * s, color);
  }
  // The letters: their lit runs in each row (text along the prop's y, read from front)
  for (const [i, letter] of [...text].entries()) {
    const glyph = FONT[letter];
    if (!glyph) {
      continue;
    }
    const y0 = -width / 2 + margin + i * 4 * px;
    for (const [row, bits] of glyph.entries()) {
      let col = 0;
      while (col < 3) {
        if (bits[col] !== "1") {
          col++;
          continue;
        }
        let end = col;
        while (end + 1 < 3 && bits[end + 1] === "1") {
          end++;
        }
        const z1 = height - margin - row * px;
        const z0 = z1 - px * 0.82;
        const ya = y0 + col * px + 0.09 * px;
        const yb = y0 + (end + 1) * px - 0.09 * px;
        quad(
          b,
          [face(ya, z0), face(yb, z0), face(yb, z1), face(ya, z1)],
          color,
          true,
        );
        col = end + 1;
      }
    }
  }
}

/**
 * A skyscraper of the city around (outside the map): its size (`points[0]`: x, y),
 * its top (`tops[0]`), lit windows on its faces, a neon band, an antenna on the high
 * ones
 */
const tower: PropBuilder = (b, o, _s, _r, model) => {
  const [sx, sy] = model.points?.[0] ?? [60, 60];
  const top = model.tops?.[0] ?? 80;
  const neon = model.color ?? "#ff3fa8";
  const random = seeded(model);
  const bottom = -420;
  const base: Vec = [o[0], o[1], bottom];
  b.box(base, sx, sy, top - bottom, 0, random() < 0.5 ? "#151626" : "#1b1626");
  b.box([o[0], o[1], top], sx - 4, sy - 4, 2, 0, "#24253a");
  // Its faces: toward the middle of the map, lit windows (runs along each row)
  const colors = ["#ffd27a", "#9cefff", "#ffb0e0", "#fff2d0", "#ffd27a"];
  const faces: [number, number, number, number][] = [
    [1, 0, sx / 2, sy],
    [-1, 0, sx / 2, sy],
    [0, 1, sy / 2, sx],
    [0, -1, sy / 2, sx],
  ];
  // (toward the tower: the map's middle)
  const toward = [MAP_MIDDLE - model.x, -(MAP_MIDDLE - model.y)];
  for (const [nx, ny, off, span] of faces) {
    if (nx * toward[0] + ny * toward[1] < 0) {
      continue;
    }
    const tx = -ny;
    const ty = nx;
    const columns = Math.floor((span - 4) / 5);
    for (let z = Math.max(top - 150, bottom + 6); z < top - 6; z += 6) {
      let col = 0;
      while (col < columns) {
        if (random() > 0.32) {
          col++;
          continue;
        }
        let end = col;
        while (end + 1 < columns && random() < 0.55) {
          end++;
        }
        const color = colors[Math.floor(random() * colors.length)];
        const a = -span / 2 + 2 + col * 5 + 1;
        const e = -span / 2 + 2 + (end + 1) * 5 - 1;
        const p = (t: number, h: number): Vec => [
          o[0] + nx * (off + 0.15) + tx * t,
          o[1] + ny * (off + 0.15) + ty * t,
          h,
        ];
        quad(b, [p(a, z), p(e, z), p(e, z + 3), p(a, z + 3)], color, true);
        col = end + 1;
      }
    }
    // A neon band near its top
    const p = (t: number, h: number): Vec => [
      o[0] + nx * (off + 0.2) + tx * t,
      o[1] + ny * (off + 0.2) + ty * t,
      h,
    ];
    quad(
      b,
      [
        p(-span / 2, top - 4),
        p(span / 2, top - 4),
        p(span / 2, top - 2.6),
        p(-span / 2, top - 2.6),
      ],
      neon,
      true,
    );
  }
  if (top > 60 && random() < 0.7) {
    const a: Vec = [
      o[0] + (random() - 0.5) * sx * 0.5,
      o[1] + (random() - 0.5) * sy * 0.5,
      top + 2,
    ];
    b.prism(a, [a[0], a[1], a[2] + 26], 0.8, 0.3, 4, "#2a2b36");
    b.blob([a[0], a[1], a[2] + 26.5], 1.8, 1.8, RED_BULB, 0, true);
  }
};

/** The map's middle (map px): the tower's, the city's skyscrapers turned to it */
const MAP_MIDDLE = 640;

/** The tower's façade: its face out past the edge (over the ground's one cell of
 * slope down to the city), its floors' height, its windows' width */
const FACADE_OUT = 4.5;
const FACADE_FLOOR = 8;
const FACADE_WINDOW = 5;

/**
 * A side of the tower under the deck (its façade): `points` its two ends (map px, its
 * face outward on their right), from the deck's level (`tops[0]`) down to `tops[1]`
 * (world units, under the city's ground): dark glass, the floors' bands, runs of lit
 * windows, a neon band under its top and a neon strip down its first corner, a cap
 * over the ground's slope at the edge
 */
const facade: PropBuilder = (b, _o, _s, _r, model) => {
  const [[ax, ay], [bx, by]] = model.points ?? [
    [0, 0],
    [1, 0],
  ];
  const top = model.tops?.[0] ?? 0;
  const bottom = model.tops?.[1] ?? -340;
  const neon = model.color ?? "#ff3fa8";
  const random = seeded(model);
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const ex = (bx - ax) / length;
  const ey = (by - ay) / length;
  // (map: its outward way, the right of a to b with y down; world y = - map y)
  const p = (t: number, out: number, z: number): Vec => [
    ax + ex * t - ey * out,
    -(ay + ey * t + ex * out),
    z,
  ];
  const span = length + FACADE_OUT;
  const t0 = -FACADE_OUT;
  quad(
    b,
    [
      p(t0, FACADE_OUT, bottom),
      p(span, FACADE_OUT, bottom),
      p(span, FACADE_OUT, top),
      p(t0, FACADE_OUT, top),
    ],
    "#141226",
  );
  quad(
    b,
    [
      p(t0, 0, top + 0.2),
      p(span, 0, top + 0.2),
      p(span, FACADE_OUT, top + 0.2),
      p(t0, FACADE_OUT, top + 0.2),
    ],
    CONCRETE_TOP,
  );
  const face = FACADE_OUT + 0.15;
  quad(
    b,
    [
      p(t0, face, top - 3),
      p(span, face, top - 3),
      p(span, face, top - 1.6),
      p(t0, face, top - 1.6),
    ],
    neon,
    true,
  );
  tube(b, p(t0, face, top - 1), p(t0, face, bottom + 40), 0.6, neon);
  // The floors: their bands, their windows' runs (lit ones bright)
  const colors = ["#ffd27a", "#9cefff", "#ffb0e0", "#fff2d0", "#ffd27a"];
  const columns = Math.floor(span / FACADE_WINDOW);
  for (let z = top - 6; z > bottom + 40; z -= FACADE_FLOOR) {
    quad(
      b,
      [
        p(t0, face - 0.05, z - 1.2),
        p(span, face - 0.05, z - 1.2),
        p(span, face - 0.05, z),
        p(t0, face - 0.05, z),
      ],
      "#211d38",
    );
    let col = 0;
    while (col < columns) {
      if (random() > 0.26) {
        col++;
        continue;
      }
      let end = col;
      while (end + 1 < columns && random() < 0.55) {
        end++;
      }
      const color = colors[Math.floor(random() * colors.length)];
      const a = t0 + col * FACADE_WINDOW + 1;
      const e = t0 + (end + 1) * FACADE_WINDOW - 1;
      quad(
        b,
        [
          p(a, face, z - 5.5),
          p(e, face, z - 5.5),
          p(e, face, z - 2.5),
          p(a, face, z - 2.5),
        ],
        color,
        true,
      );
      col = end + 1;
    }
  }
};

/** A small light on the ground (the helipad's rim) */
const bulb: PropBuilder = (b, o, s, _r, model) => {
  b.prism(
    [o[0], o[1], o[2] - 0.3],
    [o[0], o[1], o[2] + 0.8 * s],
    1.3 * s,
    1.1 * s,
    6,
    METAL_DARK,
  );
  b.blob(
    [o[0], o[1], o[2] + 1.3 * s],
    0.9 * s,
    0.8 * s,
    model.color ?? "#ffd23a",
    0,
    true,
  );
};

/** A traffic cone */
const cone: PropBuilder = (b, o, s) => {
  b.box([o[0], o[1], o[2] - 0.2], 4 * s, 4 * s, 0.6 * s, 0, "#1c1c22");
  b.prism(
    [o[0], o[1], o[2] + 0.4 * s],
    [o[0], o[1], o[2] + 5.5 * s],
    1.7 * s,
    0.25 * s,
    6,
    "#ff6a1a",
  );
  b.prism(
    [o[0], o[1], o[2] + 2.4 * s],
    [o[0], o[1], o[2] + 3.3 * s],
    1.25 * s,
    1.05 * s,
    6,
    "#e8e4dc",
  );
};

export const ROOFTOP_PROPS: Record<string, PropBuilder> = {
  "rooftop-wall": wall,
  "rooftop-parapet": parapet,
  "rooftop-ac": acUnit,
  "rooftop-vent": vent,
  "rooftop-car": car,
  "rooftop-barrier": barrier,
  "rooftop-lamp": lamp,
  "rooftop-stairwell": stairwell,
  "rooftop-antenna": antenna,
  "rooftop-water-tower": waterTower,
  "rooftop-sign": (b, o, s, r, model) => sign(b, o, s, r, model),
  "rooftop-tower": tower,
  "rooftop-bulb": bulb,
  "rooftop-cone": cone,
  "rooftop-facade": facade,
};
