import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * Patinoire Glacier's props: the rink's boards and string lights, the goals, an igloo,
 * ice blocks, snowmen, a chalet, frozen pines, crystals, snowy boulders and the
 * ice/snow walls round its raised parts. Their `rotation` is a map angle (y down):
 * the way the prop faces.
 */

/** The walls (ice-wall): their foot (world units, a point each), their palette */
type IceWallModel = LowPolyModel & {
  bottoms?: number[];
  palette?: "ice" | "snow";
};

const SNOW = "#f2f7fc";
const SNOW_SHADE = "#dce8f4";
const ICE_LAYERS = ["#a8d8f0", "#86c2e6", "#c4e6f6", "#74b2dc", "#98ceec"];
const SNOW_LAYERS = ["#eef4fb", "#d4e2f0", "#e4eef8", "#c6d8ec"];
const LAYER_HEIGHT = 3.2;
const WOOD = "#8a5a2b";
const WOOD_DARK = "#5e3a1c";
const PINE = "#2e6b5a";
const PINE_DARK = "#24574a";
const BULBS = ["#ff4a4a", "#ffd23a", "#4ade5a", "#3aa8ff", "#ff6ad5"];

/** A small deterministic random from a prop's place */
function seeded(model: LowPolyModel): () => number {
  let state =
    (Math.round(model.x) * 73_856_093) ^ (Math.round(model.y) * 19_349_663);
  state = state >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4_294_967_296;
  };
}

/**
 * Points in a prop's frame: `du` along the way it faces, `dv` to its left, `dz` up
 * (r: a map angle; in the world y is up the map)
 */
function frame(o: Vec, r: number) {
  const f: [number, number] = [Math.cos(r), -Math.sin(r)];
  const s: [number, number] = [-f[1], f[0]];
  return {
    angle: -r,
    at: (du: number, dv: number, dz: number): Vec => [
      o[0] + f[0] * du + s[0] * dv,
      o[1] + f[1] * du + s[1] * dv,
      o[2] + dz,
    ],
  };
}

/** A flat quad (two triangles), seen from both sides */
function quad(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  bright = false
) {
  b.tri(p[0], p[1], p[2], color, true, bright);
  b.tri(p[0], p[2], p[3], color, true, bright);
}

/** Map points to the world, at a height */
function world([x, y]: [number, number], z: number): Vec {
  return [x, -y, z];
}

/**
 * A wall of ice (or packed snow) along the points, from its foot to its tops, in
 * layers, a snow border on its top (it covers the ground's mesh sloping down to it)
 */
const wall: PropBuilder = (b, _o, _s, _r, model) => {
  const m = model as IceWallModel;
  const points = m.points ?? [];
  const tops = m.tops ?? [];
  const inner = m.inner;
  const layers = m.palette === "ice" ? ICE_LAYERS : SNOW_LAYERS;
  const border = m.palette === "ice" ? "#e2f4fc" : SNOW;
  for (let i = 0; i + 1 < points.length; i++) {
    const ta = tops[i] ?? 0;
    const tb = tops[i + 1] ?? ta;
    const bottom = Math.min(m.bottoms?.[i] ?? -1, m.bottoms?.[i + 1] ?? -1);
    const first = Math.floor(bottom / LAYER_HEIGHT);
    const last = Math.ceil(Math.max(ta, tb) / LAYER_HEIGHT);
    for (let level = first; level < last; level++) {
      const z0 = Math.max(bottom, level * LAYER_HEIGHT);
      const z1 = (level + 1) * LAYER_HEIGHT;
      const a0 = Math.min(z0, ta);
      const b0 = Math.min(z0, tb);
      const a1 = Math.min(z1, ta);
      const b1 = Math.min(z1, tb);
      if (a1 - a0 <= 0.01 && b1 - b0 <= 0.01) {
        continue;
      }
      // (the blocks staggered: each layer's color shifts along the wall)
      const color =
        layers[(((level + i) % layers.length) + layers.length) % layers.length];
      quad(
        b,
        [
          world(points[i], a0),
          world(points[i + 1], b0),
          world(points[i + 1], b1),
          world(points[i], a1),
        ],
        color
      );
    }
    const ia = inner?.[i];
    const ib = inner?.[i + 1];
    if (ia && ib && Math.max(ta, tb) > 0.5) {
      const lift = 0.15;
      quad(
        b,
        [
          world(points[i], ta + lift),
          world(points[i + 1], tb + lift),
          world(ib, tb + lift),
          world(ia, ta + lift),
        ],
        border
      );
    }
  }
};

/** The rink's low boards along the points: white panels, a yellow kick plate, a cap */
const boards: PropBuilder = (b, o, s, _r, model) => {
  const points = model.points ?? [];
  const base = o[2] - 1.2;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const length = Math.hypot(bx - ax, by - ay) + 0.5;
    const angle = Math.atan2(-(by - ay), bx - ax);
    const mid: Vec = [(ax + bx) / 2, -(ay + by) / 2, base];
    b.box(mid, length, 1.4 * s, 5.4 * s, angle, "#f4f7fb");
    b.box(mid, length, 1.7 * s, 1.9 * s, angle, "#f0c030");
    b.box(
      [mid[0], mid[1], base + 5.4 * s],
      length,
      2 * s,
      0.7 * s,
      angle,
      i % 2 ? "#d8343a" : "#e8464a"
    );
  }
  // Red posts at both ends (the gaps)
  for (const p of [points[0], points.at(-1)]) {
    if (p) {
      b.prism(
        [p[0], -p[1], base],
        [p[0], -p[1], base + 7.5 * s],
        1.3 * s,
        1.1 * s,
        6,
        "#d8343a",
        "#f4f7fb"
      );
    }
  }
};

/** Poles at the points, a string of coloured bulbs sagging between them */
const lights: PropBuilder = (b, o, s, _r, model) => {
  const points = model.points ?? [];
  const base = o[2] - 1;
  const height = 15 * s;
  const random = seeded(model);
  let bulb = Math.floor(random() * BULBS.length);
  for (const [x, y] of points) {
    b.prism(
      [x, -y, base],
      [x, -y, base + height + 0.5],
      0.45 * s,
      0.35 * s,
      5,
      "#3a3f4c"
    );
    b.blob([x, -y, base + height + 0.8], 0.6 * s, 0.6 * s, "#3a3f4c", 0);
  }
  const steps = 6;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const span = Math.hypot(bx - ax, by - ay);
    const sag = Math.min(5, span * 0.08) * s;
    const at = (t: number): Vec => [
      ax + (bx - ax) * t,
      -(ay + (by - ay) * t),
      base + height - sag * 4 * t * (1 - t),
    ];
    for (let k = 0; k < steps; k++) {
      const p = at(k / steps);
      const q = at((k + 1) / steps);
      b.prism(p, q, 0.12 * s, 0.12 * s, 3, "#2a2c36");
      if (k > 0) {
        b.blob(
          [p[0], p[1], p[2] - 0.6 * s],
          0.5 * s,
          0.62 * s,
          BULBS[bulb++ % BULBS.length],
          0.1,
          true
        );
      }
    }
  }
};

/** A hockey goal: a red frame, a white net; its mouth faces the rotation */
const goal: PropBuilder = (b, o, s, r) => {
  const { at } = frame(o, r);
  const red = "#d8343a";
  const net = "#e8eef6";
  const w = 8 * s;
  const h = 5 * s;
  const front = 3 * s;
  const back = -5 * s;
  for (const side of [-1, 1]) {
    b.prism(
      at(front, side * w, 0),
      at(front, side * w, h),
      0.5 * s,
      0.5 * s,
      5,
      red
    );
    // (the frame's bottom, round the back)
    b.prism(
      at(front, side * w, 0.3),
      at(back, side * w * 0.8, 0.3),
      0.4 * s,
      0.4 * s,
      4,
      red
    );
    b.prism(
      at(front, side * w, h),
      at(back + 2 * s, side * w * 0.8, h * 0.5),
      0.3 * s,
      0.3 * s,
      4,
      "#f4f7fb"
    );
  }
  b.prism(at(front, -w, h), at(front, w, h), 0.5 * s, 0.5 * s, 5, red);
  b.prism(
    at(back, -w * 0.8, 0.3),
    at(back, w * 0.8, 0.3),
    0.4 * s,
    0.4 * s,
    4,
    red
  );
  // The net: its top, back and sides
  const topL = at(front, -w, h);
  const topR = at(front, w, h);
  const midL = at(back + 2 * s, -w * 0.8, h * 0.5);
  const midR = at(back + 2 * s, w * 0.8, h * 0.5);
  const lowL = at(back, -w * 0.8, 0.3);
  const lowR = at(back, w * 0.8, 0.3);
  quad(b, [topL, topR, midR, midL], net);
  quad(b, [midL, midR, lowR, lowL], "#d4dcea");
  for (const side of [-1, 1]) {
    const k = side < 0 ? 0 : 1;
    const top = [topL, topR][k];
    const mid = [midL, midR][k];
    const low = [lowL, lowR][k];
    const foot = at(front, side * w, 0.3);
    quad(b, [foot, top, mid, low], "#dfe6f0");
  }
};

/** An igloo: a dome of snow blocks in rings, a tunnel to its door (the rotation) */
const igloo: PropBuilder = (b, o, s, r) => {
  const radius = 15 * s;
  const height = 12 * s;
  const rings = 5;
  for (let i = 0; i < rings; i++) {
    const a0 = (i / rings) * (Math.PI / 2);
    const a1 = ((i + 1) / rings) * (Math.PI / 2);
    b.prism(
      [o[0], o[1], o[2] - 0.5 + Math.sin(a0) * height],
      [o[0], o[1], o[2] - 0.5 + Math.sin(a1) * height],
      Math.max(0.01, Math.cos(a0) * radius),
      Math.max(0.01, Math.cos(a1) * radius),
      11 - i,
      i % 2 ? SNOW : "#e2eef8",
      SNOW
    );
  }
  // The tunnel and its dark door
  const { at, angle } = frame(o, r);
  b.box(at(radius - 3 * s, 0, -0.5), 9 * s, 8 * s, 6.5 * s, angle, "#e8f1fa");
  b.box(at(radius + 1.2 * s, 0, 5.8 * s), 1 * s, 8.6 * s, 1.2 * s, angle, SNOW);
  quad(
    b,
    [
      at(radius + 1.55 * s, -2.4 * s, 0),
      at(radius + 1.55 * s, 2.4 * s, 0),
      at(radius + 1.55 * s, 2.4 * s, 4.6 * s),
      at(radius + 1.55 * s, -2.4 * s, 4.6 * s),
    ],
    "#26344a"
  );
};

/** A pillar of stacked ice blocks, a bit of snow on top */
const block: PropBuilder = (b, o, s, r, model) => {
  const random = seeded(model);
  const colors = ["#a6dcf2", "#8cccec", "#c2eaf8"];
  let z = o[2] - 1;
  const sizes = [
    [13, 8],
    [11, 7],
    [8.5, 6],
  ];
  for (let i = 0; i < sizes.length; i++) {
    const [size, h] = sizes[i];
    const turn = -r + (random() - 0.5) * 0.7;
    b.box([o[0], o[1], z], size * s, size * s, h * s, turn, colors[i]);
    z += h * s;
    if (i === sizes.length - 1) {
      b.box(
        [o[0], o[1], z],
        (size - 1.5) * s,
        (size - 1.5) * s,
        0.9 * s,
        turn,
        SNOW
      );
    }
  }
};

/** A snowman: three balls, a carrot nose (the rotation), a hat, a red scarf */
const snowman: PropBuilder = (b, o, s, r) => {
  const { at } = frame(o, r);
  b.blob([o[0], o[1], o[2] + 3.8 * s], 4.6 * s, 4.2 * s, SNOW, 0.08);
  b.blob([o[0], o[1], o[2] + 10 * s], 3.4 * s, 3.1 * s, SNOW, 0.08);
  b.blob([o[0], o[1], o[2] + 15 * s], 2.5 * s, 2.4 * s, SNOW, 0.08);
  // Scarf, nose, eyes, buttons
  b.prism(
    [o[0], o[1], o[2] + 12.2 * s],
    [o[0], o[1], o[2] + 13.3 * s],
    2.7 * s,
    2.5 * s,
    7,
    "#d8343a"
  );
  b.prism(
    at(-0.5 * s, 2 * s, 12.6 * s),
    at(-1.8 * s, 3.2 * s, 9.5 * s),
    0.7 * s,
    0.5 * s,
    4,
    "#d8343a"
  );
  b.prism(
    at(2.2 * s, 0, 15 * s),
    at(5.5 * s, 0, 14.6 * s),
    0.6 * s,
    0.05,
    4,
    "#f08a24"
  );
  for (const side of [-1, 1]) {
    b.blob(
      at(2.1 * s, side * 0.9 * s, 16 * s),
      0.35 * s,
      0.35 * s,
      "#1c1e26",
      0
    );
    // (stick arms)
    b.prism(
      at(0, side * 2.8 * s, 10.5 * s),
      at(0.5 * s, side * 7 * s, 13 * s),
      0.3 * s,
      0.2 * s,
      3,
      WOOD_DARK
    );
  }
  for (const z of [9, 11]) {
    b.blob(at(3.2 * s, 0, z * s), 0.4 * s, 0.4 * s, "#1c1e26", 0);
  }
  // The hat
  b.prism(
    [o[0], o[1], o[2] + 16.8 * s],
    [o[0], o[1], o[2] + 17.2 * s],
    2.8 * s,
    2.8 * s,
    8,
    "#22242c"
  );
  b.prism(
    [o[0], o[1], o[2] + 17.2 * s],
    [o[0], o[1], o[2] + 20 * s],
    1.8 * s,
    1.8 * s,
    8,
    "#2c2e38",
    "#22242c"
  );
};

/** A log chalet: snow on its roof, a chimney, warm windows (its front: the rotation) */
const cabin: PropBuilder = (b, o, s, r) => {
  const { at, angle } = frame(o, r);
  const d = 10 * s;
  const w = 14 * s;
  const eave = 10 * s;
  const ridge = 20 * s;
  // Log walls
  for (let i = 0; i < 4; i++) {
    b.box(
      at(0, 0, -1 + i * 2.75 * s),
      2 * d,
      2 * w,
      2.75 * s,
      angle,
      i % 2 ? WOOD : "#9a6a36"
    );
  }
  // Gables
  for (const side of [-1, 1]) {
    b.tri(
      at(-d, side * w, eave),
      at(d, side * w, eave),
      at(0, side * w, ridge),
      WOOD,
      true
    );
  }
  // The roof (overhanging), snow on it
  const over = 2.5 * s;
  for (const side of [-1, 1]) {
    const lowA = at(side * (d + over), -(w + over), eave - over * 0.9);
    const lowB = at(side * (d + over), w + over, eave - over * 0.9);
    const topA = at(0, -(w + over), ridge);
    const topB = at(0, w + over, ridge);
    quad(b, [lowA, lowB, topB, topA], "#7a2e24");
    const lift = 0.5 * s;
    quad(
      b,
      [
        at(
          side * (d + over * 0.6),
          -(w + over * 0.6),
          eave - over * 0.5 + lift
        ),
        at(side * (d + over * 0.6), w + over * 0.6, eave - over * 0.5 + lift),
        at(0, w + over * 0.6, ridge + lift),
        at(0, -(w + over * 0.6), ridge + lift),
      ],
      side > 0 ? SNOW : SNOW_SHADE
    );
  }
  // Chimney
  b.box(at(-3 * s, -8 * s, 12 * s), 3.5 * s, 3.5 * s, 11 * s, angle, "#7c7f8c");
  b.box(at(-3 * s, -8 * s, 23 * s), 4 * s, 4 * s, 0.9 * s, angle, SNOW);
  // Windows (warm light), the door, a lantern
  const glow = "#ffcf6a";
  const front = d + 0.08;
  for (const dv of [-8 * s, 8 * s]) {
    quad(
      b,
      [
        at(front, dv - 2.4 * s, 3.5 * s),
        at(front, dv + 2.4 * s, 3.5 * s),
        at(front, dv + 2.4 * s, 7.5 * s),
        at(front, dv - 2.4 * s, 7.5 * s),
      ],
      glow,
      true
    );
    b.box(at(front, dv, 3 * s), 0.6 * s, 5.8 * s, 0.6 * s, angle, SNOW);
  }
  for (const side of [-1, 1]) {
    const dv = side * (w + 0.08);
    quad(
      b,
      [
        at(-3 * s, dv, 3.5 * s),
        at(3 * s, dv, 3.5 * s),
        at(3 * s, dv, 7.5 * s),
        at(-3 * s, dv, 7.5 * s),
      ],
      glow,
      true
    );
  }
  quad(
    b,
    [
      at(front, -2.2 * s, -1),
      at(front, 2.2 * s, -1),
      at(front, 2.2 * s, 8 * s),
      at(front, -2.2 * s, 8 * s),
    ],
    "#4a2c16"
  );
  b.blob(
    at(front + 0.8 * s, 3.6 * s, 8.4 * s),
    0.8 * s,
    1.1 * s,
    "#ffb43a",
    0,
    true
  );
  // A woodpile by the side
  for (let i = 0; i < 3; i++) {
    b.prism(
      at(2 * s - i * 3 * s, w + 2 * s, 1.2 * s),
      at(2 * s - i * 3 * s, w + 6 * s, 1.2 * s),
      1.2 * s,
      1.2 * s,
      6,
      i % 2 ? WOOD_DARK : WOOD,
      "#c89a60"
    );
  }
};

/** A frozen pine: three tiers, snow on each */
const pine: PropBuilder = (b, o, s, _r, model) => {
  const random = seeded(model);
  b.prism(
    [o[0], o[1], o[2] - 1],
    [o[0], o[1], o[2] + 5 * s],
    1.3 * s,
    1 * s,
    5,
    WOOD_DARK
  );
  const tiers = [
    [3, 8.5, 10],
    [9, 6.8, 9],
    [14.5, 5, 8],
  ];
  for (const [i, [z, radius, h]] of tiers.entries()) {
    const lean = (random() - 0.5) * 0.8 * s;
    const base: Vec = [o[0], o[1], o[2] + z * s];
    const tip: Vec = [o[0] + lean, o[1] + lean, o[2] + (z + h) * s];
    b.prism(
      base,
      tip,
      radius * s,
      0.01,
      7,
      i % 2 ? PINE : PINE_DARK,
      PINE_DARK
    );
    // (its snow: the upper part, a little over)
    const k = 0.45;
    b.prism(
      [base[0] + lean * k, base[1] + lean * k, base[2] + h * k * s + 0.3 * s],
      [tip[0], tip[1], tip[2] + 0.35 * s],
      radius * (1 - k) * s + 0.5 * s,
      0.01,
      7,
      SNOW,
      SNOW_SHADE
    );
  }
};

/** A cluster of ice crystals, leaning out */
const crystal: PropBuilder = (b, o, s, _r, model) => {
  const random = seeded(model);
  const colors = ["#7fe0f4", "#a8ecfa", "#5cc8ec", "#c8f4fc"];
  const count = 5;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + random() * 0.8;
    const center = i === 0;
    const out = center ? 0 : (2.5 + random() * 2) * s;
    const lean = center ? 0.1 : 0.35 + random() * 0.3;
    const length = (center ? 24 : 9 + random() * 9) * s;
    const radius = (center ? 3.4 : 1.8 + random() * 1.2) * s;
    const foot: Vec = [
      o[0] + Math.cos(a) * out,
      o[1] + Math.sin(a) * out,
      o[2] - 1.5,
    ];
    const axis: Vec = [Math.cos(a) * lean, Math.sin(a) * lean, 1];
    const n = Math.hypot(...axis);
    const top: Vec = [
      foot[0] + (axis[0] / n) * length,
      foot[1] + (axis[1] / n) * length,
      foot[2] + (axis[2] / n) * length,
    ];
    const color = colors[i % colors.length];
    b.prism(foot, top, radius, radius * 0.9, 6, color);
    const tip: Vec = [
      top[0] + (axis[0] / n) * radius * 1.8,
      top[1] + (axis[1] / n) * radius * 1.8,
      top[2] + (axis[2] / n) * radius * 1.8,
    ];
    b.prism(top, tip, radius * 0.9, 0.01, 6, "#e6fbff");
  }
};

/** A grey-blue boulder, a cap of snow */
const boulder: PropBuilder = (b, o, s) => {
  b.blob([o[0], o[1], o[2] + 3 * s], 9 * s, 7 * s, "#7f8ca0");
  b.blob(
    [o[0] + 0.5 * s, o[1] + 0.5 * s, o[2] + 7.8 * s],
    7 * s,
    2.6 * s,
    SNOW,
    0.18
  );
};

/** The low-poly props of Patinoire Glacier (an ice rink), by type */
export const ICE_PROPS: Record<string, PropBuilder> = {
  "ice-wall": wall,
  "ice-boards": boards,
  "ice-lights": lights,
  "ice-goal": goal,
  "ice-igloo": igloo,
  "ice-block": block,
  "ice-snowman": snowman,
  "ice-cabin": cabin,
  "ice-pine": pine,
  "ice-crystal": crystal,
  "ice-boulder": boulder,
};
