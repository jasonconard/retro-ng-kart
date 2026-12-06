import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * The low-poly props of Neon Harbour (a container port at night, in the rain), by
 * type: shipping containers to drive through, a bridge over a channel, the port's exit
 * gantry and its booths, container cranes, parked cars, the roundabout's anchor, a
 * cargo ship, bollards and quay lights. Dark steel and saturated paint; the lights are
 * bright (unshaded) colors.
 */

const STEEL = "#3a3f4a";
const STEEL_DARK = "#23262e";
const CONCRETE = "#4a4c56";
const CONCRETE_TOP = "#5c5e6a";
const ASPHALT = "#14151c";
const HAZARD = "#d4a82a";
const HAZARD_DARK = "#1e1e24";
const GLASS = "#18222f";
const STENCIL = "#d6d4cc";
const RED_BULB = "#ff2a3a";
const LAMP = "#ffd9a0";
const WINDOW_WARM = "#ffd27a";
const WINDOW_COOL = "#9cefff";
const NEON_PINK = "#ff3fa8";
const NEON_CYAN = "#28e0ff";
/** The containers' paints (stacks on the ship, the crane's load) */
const PAINTS = [
  "#a8322a",
  "#2a4f8a",
  "#c46a1e",
  "#2f7a4a",
  "#1f6f78",
  "#b8902a",
  "#6a6e78",
  "#6e2a3a",
];

/** A chunky 3x5 font (stencils, signs) */
const FONT: Record<string, string[]> = {
  A: ["111", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  C: ["111", "100", "100", "100", "111"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  F: ["111", "100", "110", "100", "100"],
  G: ["111", "100", "101", "101", "111"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  J: ["001", "001", "001", "101", "111"],
  K: ["101", "101", "110", "101", "101"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"],
  N: ["110", "101", "101", "101", "101"],
  O: ["111", "101", "101", "101", "111"],
  P: ["111", "101", "111", "100", "100"],
  Q: ["111", "101", "101", "111", "001"],
  R: ["110", "101", "110", "101", "101"],
  S: ["111", "100", "111", "001", "111"],
  T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"],
  V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"],
  X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"],
  Z: ["111", "001", "010", "100", "111"],
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "001", "001", "001"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  "-": ["000", "000", "111", "000", "000"],
  "·": ["000", "000", "010", "000", "000"],
};

/** The containers' brands (doors, roof) */
const BRANDS = ["NEOLUX", "KARTCO", "PIXEL", "RETRO", "ZOOMEX", "TURBO"];

/**
 * A prop's own axes: x along its direction (radians, world), y to its left, z up
 * from its foot (`slope`: the foot rises so much per unit of x)
 */
class Frame {
  private readonly cos: number;
  private readonly sin: number;

  constructor(
    private readonly o: Vec,
    r: number,
    private readonly slope = 0
  ) {
    this.cos = Math.cos(r);
    this.sin = Math.sin(r);
  }

  /** A point of the prop */
  p(x: number, y: number, z: number): Vec {
    return [
      this.o[0] + x * this.cos - y * this.sin,
      this.o[1] + x * this.sin + y * this.cos,
      this.o[2] + z + x * this.slope,
    ];
  }

  /** A direction of the prop (world) */
  v(x: number, y: number, z: number): Vec {
    return [x * this.cos - y * this.sin, x * this.sin + y * this.cos, z];
  }
}

/** The color darker (k < 1) or lighter */
function dim(color: string, k: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  const channel = (shift: number) =>
    Math.min(255, Math.round(((n >> shift) & 255) * k));
  const value = (channel(16) << 16) | (channel(8) << 8) | channel(0);
  return `#${value.toString(16).padStart(6, "0")}`;
}

/** A small deterministic random from a prop's position */
function seeded(model: LowPolyModel): () => number {
  // (mixed: close positions give different series)
  const position = Math.round(model.x * 73 + model.y * 1931);
  let state = Math.imul(position ^ 0x9e_37_79_b9, 0x85_eb_ca_6b) >>> 0 || 1;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4_294_967_296;
  };
  next();
  next();
  return next;
}

/** A quad (a, b, c, d in turn), lit on both sides */
function quad(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  bright = false
) {
  b.tri(p[0], p[1], p[2], color, true, bright);
  b.tri(p[0], p[2], p[3], color, true, bright);
}

/** A quad lit on its front side (counterclockwise seen from it) */
function face(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  bright = false
) {
  b.tri(p[0], p[1], p[2], color, false, bright);
  b.tri(p[0], p[2], p[3], color, false, bright);
}

/**
 * A box of the frame from its bottom rectangle to its top one ([x0, x1, y0, y1]: the
 * top smaller or shifted makes slopes), no bottom face; `front`: the color of its +x
 * face (a windshield)
 */
function hull(
  b: LowPolyBuilder,
  f: Frame,
  bottom: [number, number, number, number],
  top: [number, number, number, number],
  z0: number,
  z1: number,
  color: string,
  bright = false,
  front = color
) {
  const p = (i: number, j: number, k: number): Vec => {
    const q = k ? top : bottom;
    return f.p(q[i], q[2 + j], k ? z1 : z0);
  };
  face(b, [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], front, bright);
  face(b, [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], color, bright);
  face(b, [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], color, bright);
  face(b, [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], color, bright);
  face(b, [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], color, bright);
}

/** A box of the frame: [x0, x1, y0, y1, z0, z1] */
function block(
  b: LowPolyBuilder,
  f: Frame,
  box: [number, number, number, number, number, number],
  color: string,
  bright = false
) {
  const [x0, x1, y0, y1, z0, z1] = box;
  hull(b, f, [x0, x1, y0, y1], [x0, x1, y0, y1], z0, z1, color, bright);
}

/** A bright bar from a to e (a neon tube): two crossed strips */
function tube(b: LowPolyBuilder, a: Vec, e: Vec, width: number, color: string) {
  const d: Vec = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
  const length = Math.hypot(...d) || 1;
  const u: Vec = [d[0] / length, d[1] / length, d[2] / length];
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
      true
    );
  }
}

/** A bright ball (a bulb) */
function bulb(b: LowPolyBuilder, c: Vec, radius: number, color: string) {
  b.blob(c, radius, radius, color, 0, true);
}

/**
 * Text in the 3x5 font on a plane: centered on c (its bottom line), the letters along
 * `right`, their rows along `up` (world directions), `px` a font pixel
 */
function text(
  b: LowPolyBuilder,
  c: Vec,
  right: Vec,
  up: Vec,
  value: string,
  px: number,
  color: string,
  bright = false
) {
  const chars = [...value.toUpperCase()];
  const width = (chars.length * 4 - 1) * px;
  const p = (h: number, v: number): Vec => [
    c[0] + right[0] * h + up[0] * v,
    c[1] + right[1] * h + up[1] * v,
    c[2] + right[2] * h + up[2] * v,
  ];
  for (const [i, letter] of chars.entries()) {
    const glyph = FONT[letter];
    if (!glyph) {
      continue;
    }
    const x0 = -width / 2 + i * 4 * px;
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
        const v1 = (5 - row) * px;
        const v0 = v1 - px * 0.84;
        const h0 = x0 + col * px + 0.08 * px;
        const h1 = x0 + (end + 1) * px - 0.08 * px;
        quad(b, [p(h0, v0), p(h1, v0), p(h1, v1), p(h0, v1)], color, bright);
        col = end + 1;
      }
    }
  }
}

/**
 * A corrugated sheet along x (x0 to x1) at y, its ribs out to y + depth (signed),
 * from z0 to z1: trapezoid ribs every ~6, colors [ribs, hollows, slopes]
 */
function corrugated(
  b: LowPolyBuilder,
  f: Frame,
  x0: number,
  x1: number,
  y: number,
  depth: number,
  z0: number,
  z1: number,
  colors: [string, string, string],
  bright = false
) {
  const profile: [number, number][] = [
    [0, 1],
    [2, 1],
    [3, 0],
    [5, 0],
    [6, 1],
  ];
  const ribs = Math.max(1, Math.round((x1 - x0) / 6));
  const k = (x1 - x0) / (ribs * 6);
  for (let i = 0; i < ribs; i++) {
    for (let j = 0; j + 1 < profile.length; j++) {
      const [ta, oa] = profile[j];
      const [tb, ob] = profile[j + 1];
      const xa = x0 + (i * 6 + ta) * k;
      const xb = x0 + (i * 6 + tb) * k;
      const ya = y + oa * depth;
      const yb = y + ob * depth;
      let color = colors[2];
      if (oa === ob) {
        color = oa ? colors[0] : colors[1];
      }
      quad(
        b,
        [f.p(xa, ya, z0), f.p(xb, yb, z0), f.p(xb, yb, z1), f.p(xa, ya, z1)],
        color,
        bright
      );
    }
  }
}

/** The two points of a prop (map pixels), else a default span from its position */
function ends(model: LowPolyModel, span: number): [number, number][] {
  const points = model.points ?? [];
  if (points.length >= 2) {
    return [points[0], points[1]];
  }
  return [
    [model.x, model.y],
    [model.x + span, model.y],
  ];
}

/**
 * An oversized shipping container lying along the road, open at both ends (`points`:
 * their centers), the karts drive through it: outer width 140, inner 132 (walls at
 * ±66 from the axis), inner height 26, roof 30; its doors swung open flat against its
 * outside walls (70 long from each end), corrugated walls, ceiling lights inside
 */
const containerTunnel: PropBuilder = (b, _o, s, _r, model) => {
  const [[ax, ay], [bx, by]] = ends(model, 200);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 10) {
    return;
  }
  const za = b.heightAt(ax, ay);
  const zb = b.heightAt(bx, by);
  const f = new Frame(
    [ax, -ay, za],
    Math.atan2(-(by - ay), bx - ax),
    (zb - za) / length
  );
  const random = seeded(model);
  const paint = model.color ?? "#c0392b";
  const inner = 66 * s;
  const outer = 70 * s;
  const height = 26 * s;
  const top = 30 * s;
  const post = 3;
  const brand = BRANDS[Math.floor(random() * BRANDS.length)];
  const code = `NHU ${100 + Math.floor(random() * 900)}`;
  const outside: [string, string, string] = [
    paint,
    dim(paint, 0.72),
    dim(paint, 0.86),
  ];
  // (inside: unshaded, so its own darker colors)
  const inside: [string, string, string] = [
    dim(paint, 0.42),
    dim(paint, 0.28),
    dim(paint, 0.35),
  ];
  for (const side of [-1, 1]) {
    // The walls: corrugated out and in, the rails along their top and bottom
    corrugated(
      b,
      f,
      post,
      length - post,
      side * (outer - 1.2),
      side * 1.2,
      0,
      top - 1.5,
      outside
    );
    corrugated(
      b,
      f,
      post,
      length - post,
      side * (inner + 1),
      -side * 1,
      -0.2,
      height,
      inside,
      true
    );
    const rail = (z0: number, z1: number) =>
      block(
        b,
        f,
        [
          0,
          length,
          Math.min(side * (outer - 1.6), side * (outer + 0.4)),
          Math.max(side * (outer - 1.6), side * (outer + 0.4)),
          z0,
          z1,
        ],
        dim(paint, 0.62)
      );
    rail(top - 2.2, top + 0.2);
    rail(-0.2, 1.4);
    for (const x of [0, length - post]) {
      // The corner posts
      block(
        b,
        f,
        [
          x,
          x + post,
          Math.min(side * inner, side * (outer + 0.8)),
          Math.max(side * inner, side * (outer + 0.8)),
          -0.2,
          top + 0.3,
        ],
        dim(paint, 0.55)
      );
    }
    // The doors, swung round against the walls: locking bars, the brand
    const y0 = side * (outer + 0.5);
    const y1 = side * (outer + 1.6);
    for (const [d0, d1] of [
      [1, 69],
      [length - 69, length - 1],
    ]) {
      block(
        b,
        f,
        [d0, d1, Math.min(y0, y1), Math.max(y0, y1), 0.4, top - 0.4],
        dim(paint, 0.82)
      );
      const yb = side * (outer + 2.1);
      for (const x of [d0 + 6, d0 + 10, d1 - 10, d1 - 6]) {
        block(
          b,
          f,
          [
            x - 0.4,
            x + 0.4,
            Math.min(y1, yb),
            Math.max(y1, yb),
            1.5,
            top - 1.5,
          ],
          STEEL
        );
      }
      for (const z of [3, top - 4]) {
        block(
          b,
          f,
          [d0 + 2, d1 - 2, Math.min(y1, yb), Math.max(y1, yb), z, z + 0.8],
          dim(paint, 0.6)
        );
      }
      // (the text reads along -x on the left wall, +x on the right one)
      text(
        b,
        f.p((d0 + d1) / 2, side * (outer + 1.7), top * 0.42),
        f.v(-side, 0, 0),
        [0, 0, 1],
        brand,
        2.3,
        STENCIL
      );
      text(
        b,
        f.p((d0 + d1) / 2, side * (outer + 1.7), top * 0.42 - 6),
        f.v(-side, 0, 0),
        [0, 0, 1],
        code,
        0.9,
        STENCIL
      );
    }
    // The big number in the middle, if the doors leave room
    const room = length - 150;
    if (room > 20) {
      const label = String(Math.floor(random() * 90) + 10);
      text(
        b,
        f.p(length / 2, side * (outer + 0.1), top * 0.25),
        f.v(-side, 0, 0),
        [0, 0, 1],
        label,
        Math.min(3.2, room / 8),
        STENCIL
      );
    }
    // Inside: a neon strip under the roof, amber reflectors low on the walls
    tube(
      b,
      f.p(post, side * (inner - 0.3), height - 2.2),
      f.p(length - post, side * (inner - 0.3), height - 2.2),
      0.35,
      side > 0 ? NEON_PINK : NEON_CYAN
    );
    for (let x = post + 8; x < length - post - 4; x += 16) {
      quad(
        b,
        [
          f.p(x, side * (inner - 0.2), 1.6),
          f.p(x + 2, side * (inner - 0.2), 1.6),
          f.p(x + 2, side * (inner - 0.2), 2.6),
          f.p(x, side * (inner - 0.2), 2.6),
        ],
        "#ffb43a",
        true
      );
    }
  }
  // The headers over the open ends
  for (const x of [0, length - post]) {
    block(
      b,
      f,
      [x, x + post, -outer - 0.8, outer + 0.8, height - 0.5, top + 0.3],
      dim(paint, 0.55)
    );
  }
  // The roof: strips on top, the brand (seen from above); its underside, bows
  const strips = Math.max(1, Math.round(length / 10));
  for (let i = 0; i < strips; i++) {
    const x0 = (i / strips) * length;
    const x1 = ((i + 1) / strips) * length;
    quad(
      b,
      [
        f.p(x0, -outer + 1, top),
        f.p(x1, -outer + 1, top),
        f.p(x1, outer - 1, top),
        f.p(x0, outer - 1, top),
      ],
      i % 2 ? paint : dim(paint, 0.85)
    );
    quad(
      b,
      [
        f.p(x0, -inner - 1, height),
        f.p(x1, -inner - 1, height),
        f.p(x1, inner + 1, height),
        f.p(x0, inner + 1, height),
      ],
      i % 2 ? "#1d1f27" : "#262832",
      true
    );
  }
  text(
    b,
    f.p(length / 2, -12, top + 0.15),
    f.v(1, 0, 0),
    f.v(0, 1, 0),
    brand,
    Math.min(8, (length * 0.7) / (brand.length * 4)),
    STENCIL
  );
  for (let x = post + 12; x < length - post; x += 24) {
    block(b, f, [x, x + 1.4, -inner, inner, height - 1.2, height], "#2c2e38");
  }
  // The ceiling lights along the middle
  for (let x = post + 14; x + 8 < length - post; x += 22) {
    block(b, f, [x, x + 8, -1.8, 1.8, height - 1.6, height], "#15161c", true);
    block(
      b,
      f,
      [x + 0.5, x + 7.5, -1.3, 1.3, height - 1.9, height - 1.5],
      "#fff4d6",
      true
    );
  }
};

/**
 * A bridge carrying the road over a channel (`points`: the road's axis ends, on
 * land): its deck follows the physics' relief (heightAt along the axis), 120 wide
 * (asphalt ±52, sidewalks to ±58, railings at ±57.5, edges ±60), girders under it, a
 * steel arch over its middle (feet at ±61.5), lamp posts, piers down to the water
 */
const harbourBridge: PropBuilder = (b, _o, s, _r, model) => {
  const [[ax, ay], [bx, by]] = ends(model, 240);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 10) {
    return;
  }
  const steel = model.color ?? "#2d5a6e";
  // (map: along the axis; world: its left)
  const ux = (bx - ax) / length;
  const uy = (by - ay) / length;
  const nx = uy;
  const ny = ux;
  const steps = Math.max(2, Math.ceil(length / 4));
  const heights: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * length;
    heights.push(Math.max(0, b.heightAt(ax + ux * t, ay + uy * t)));
  }
  const deckAt = (t: number) => {
    const g = Math.min(steps, Math.max(0, (t / length) * steps));
    const i = Math.min(steps - 1, Math.floor(g));
    return heights[i] + (heights[i + 1] - heights[i]) * (g - i) + 0.25;
  };
  /** A point: t along the axis, w to its left, dz over the deck */
  const p = (t: number, w: number, dz: number): Vec => [
    ax + ux * t + nx * w,
    -(ay + uy * t) + ny * w,
    deckAt(t) + dz,
  ];
  const girder = 4.5;
  for (let i = 0; i < steps; i++) {
    const t0 = (i / steps) * length;
    const t1 = ((i + 1) / steps) * length;
    quad(
      b,
      [p(t0, -52, 0), p(t1, -52, 0), p(t1, 52, 0), p(t0, 52, 0)],
      ASPHALT,
      true
    );
    for (const side of [-1, 1]) {
      // Sidewalk, its curb, the girder's side (a bright line along it)
      quad(
        b,
        [
          p(t0, side * 52, 0.8),
          p(t1, side * 52, 0.8),
          p(t1, side * 60, 0.8),
          p(t0, side * 60, 0.8),
        ],
        "#3c3e4a",
        true
      );
      quad(
        b,
        [
          p(t0, side * 52, 0),
          p(t1, side * 52, 0),
          p(t1, side * 52, 0.8),
          p(t0, side * 52, 0.8),
        ],
        "#8a8c96",
        true
      );
      quad(
        b,
        [
          p(t0, side * 60, -girder),
          p(t1, side * 60, -girder),
          p(t1, side * 60, 0.8),
          p(t0, side * 60, 0.8),
        ],
        steel,
        true
      );
      quad(
        b,
        [
          p(t0, side * 60.1, -1.6),
          p(t1, side * 60.1, -1.6),
          p(t1, side * 60.1, -1.1),
          p(t0, side * 60.1, -1.1),
        ],
        NEON_CYAN,
        true
      );
    }
    quad(
      b,
      [
        p(t0, -60, -girder),
        p(t1, -60, -girder),
        p(t1, 60, -girder),
        p(t0, 60, -girder),
      ],
      STEEL_DARK,
      true
    );
  }
  // The dashed line in the middle
  for (let t = 6; t + 10 < length; t += 20) {
    quad(
      b,
      [
        p(t, -0.9, 0.06),
        p(t + 10, -0.9, 0.06),
        p(t + 10, 0.9, 0.06),
        p(t, 0.9, 0.06),
      ],
      "#a8a48c",
      true
    );
  }
  // The railings: posts, a rail, a lit handrail on top
  const railSteps = Math.max(1, Math.round(length / 8));
  for (const side of [-1, 1]) {
    const w = side * 57.5;
    for (let i = 0; i <= railSteps; i += 1) {
      const t = (i / railSteps) * length;
      if (i % 2 === 0) {
        b.prism(p(t, w, 0.8), p(t, w, 5.2), 0.45, 0.45, 4, STEEL);
      }
      if (i < railSteps) {
        const t1 = ((i + 1) / railSteps) * length;
        quad(
          b,
          [p(t, w, 2.6), p(t1, w, 2.6), p(t1, w, 3.2), p(t, w, 3.2)],
          STEEL,
          true
        );
        tube(b, p(t, w, 5.3), p(t1, w, 5.3), 0.3, "#7fd6ff");
      }
    }
    // Lamp posts, staggered on both sides, their arm over the road
    for (let t = side > 0 ? 30 : 60; t < length - 20; t += 60) {
      const foot = p(t, side * 58.6, 0.8);
      const head = p(t, side * 58.6, 22 * s);
      b.prism(foot, head, 0.8, 0.55, 6, STEEL_DARK);
      const arm = p(t, side * 51, 22 * s);
      b.prism(head, arm, 0.4, 0.4, 4, STEEL_DARK);
      const lampFrame = new Frame(arm, Math.atan2(-uy, ux));
      block(b, lampFrame, [-2.4, 2.4, -1.4, 1.4, -1, 0.4], "#1c1d22");
      block(b, lampFrame, [-2, 2, -1.1, 1.1, -1.3, -0.9], LAMP, true);
      bulb(b, [arm[0], arm[1], arm[2] - 1.8], 1, LAMP);
    }
  }
  // The arch over the middle: two ribs, hangers down to the deck, cross beams
  const tA = length * 0.2;
  const tB = length * 0.8;
  const zA = deckAt(tA);
  const zB = deckAt(tB);
  const rise = Math.max(30, length * 0.16) * s;
  const archPoint = (k: number, w: number): Vec => {
    const t = tA + (tB - tA) * k;
    return [
      ax + ux * t + nx * w,
      -(ay + uy * t) + ny * w,
      zA + (zB - zA) * k + Math.sin(k * Math.PI) * rise,
    ];
  };
  const segments = 10;
  for (const side of [-1, 1]) {
    const w = side * 61.5;
    for (let i = 0; i < segments; i++) {
      b.prism(
        archPoint(i / segments, w),
        archPoint((i + 1) / segments, w),
        1.9,
        1.9,
        6,
        steel
      );
      tube(
        b,
        archPoint(i / segments, side * 63.6),
        archPoint((i + 1) / segments, side * 63.6),
        0.35,
        NEON_PINK
      );
    }
    for (let i = 1; i < segments; i++) {
      const k = i / segments;
      const top = archPoint(k, w);
      const t = tA + (tB - tA) * k;
      b.prism(p(t, w, 0.8), top, 0.3, 0.3, 3, "#8a96a6");
    }
    // Its feet on the deck's edges
    const footA = new Frame(p(tA, w, 0), Math.atan2(-uy, ux));
    const footB = new Frame(p(tB, w, 0), Math.atan2(-uy, ux));
    block(b, footA, [-4, 4, -2.6, 2.6, -1, 4], STEEL_DARK);
    block(b, footB, [-4, 4, -2.6, 2.6, -1, 4], STEEL_DARK);
  }
  for (const k of [0.32, 0.5, 0.68]) {
    const a = archPoint(k, -61.5);
    const e = archPoint(k, 61.5);
    if (a[2] - deckAt(tA + (tB - tA) * k) > 24) {
      b.prism(a, e, 1.1, 1.1, 4, dim(steel, 0.8));
    }
  }
  // The piers, where the deck is high enough
  for (const k of [0.3, 0.5, 0.7]) {
    const t = length * k;
    const under = deckAt(t) - girder;
    if (under < 2) {
      continue;
    }
    const pier = new Frame(p(t, 0, 0), Math.atan2(-uy, ux));
    const drop = deckAt(t) + 4;
    block(b, pier, [-2, 2, -56, 56, -girder - 3, -girder], CONCRETE);
    for (const w of [-38, 38]) {
      block(b, pier, [-3, 3, w - 3.5, w + 3.5, -drop, -girder - 3], CONCRETE);
      block(
        b,
        pier,
        [-3.4, 3.4, w - 3.9, w + 3.9, -drop, -drop + 4.2],
        "#2a2c34"
      );
    }
  }
};

/**
 * The port's exit gantry across the road (`points`: its two feet, span ~180-220): a
 * steel portal 30 high, a lit sign "SORTIE · EXIT" on both faces, lane signals,
 * cameras, beacons. Legs 5x5 on 8x8 footings centered on the points.
 */
const exitGate: PropBuilder = (b, _o, s, _r, model) => {
  const [[ax, ay], [bx, by]] = ends(model, 200);
  const span = Math.hypot(bx - ax, by - ay);
  if (span < 10) {
    return;
  }
  const za = b.heightAt(ax, ay);
  const zb = b.heightAt(bx, by);
  const f = new Frame(
    [ax, -ay, za],
    Math.atan2(-(by - ay), bx - ax),
    (zb - za) / span
  );
  const steel = model.color ?? "#41495a";
  const neon = "#4dff7a";
  const height = 30 * s;
  const mid = span / 2;
  for (const x of [0, span]) {
    block(b, f, [x - 4, x + 4, -4, 4, -0.5, 1.6], CONCRETE_TOP);
    block(b, f, [x - 2.5, x + 2.5, -2.5, 2.5, 1.6, height + 1], steel);
    for (let k = 0; k < 5; k++) {
      block(
        b,
        f,
        [x - 2.7, x + 2.7, -2.7, 2.7, 1.6 + k * 1.6, 3.2 + k * 1.6],
        k % 2 ? HAZARD_DARK : HAZARD
      );
    }
    bulb(b, f.p(x, 0, height + 2.4), 1.3, "#ffa21a");
  }
  // The truss: two chords, its verticals and diagonals
  block(b, f, [-2.5, span + 2.5, -2, 2, height - 1.5, height + 1], steel);
  block(b, f, [0, span, -2, 2, height - 9, height - 7.5], steel);
  const bays = Math.max(2, Math.round(span / 14));
  for (let i = 0; i < bays; i++) {
    const x0 = (i / bays) * span;
    const x1 = ((i + 1) / bays) * span;
    for (const y of [-1.6, 1.6]) {
      b.prism(
        f.p(x0, y, height - 7.5),
        f.p(x0, y, height - 1.5),
        0.35,
        0.35,
        4,
        STEEL_DARK
      );
      b.prism(
        f.p(i % 2 ? x0 : x1, y, height - 7.5),
        f.p(i % 2 ? x1 : x0, y, height - 1.5),
        0.3,
        0.3,
        4,
        STEEL_DARK
      );
    }
  }
  // The sign: a dark panel on the truss, a neon frame and text on both faces
  const label = "SORTIE · EXIT";
  const px = 1.9 * s;
  const margin = 2.4 * s;
  const width = Math.min(span - 20, (label.length * 4 - 1) * px + 2 * margin);
  const z0 = height - 9.5;
  const z1 = z0 + 5 * px + 2 * margin;
  block(b, f, [mid - width / 2, mid + width / 2, -2.6, 2.6, z0, z1], "#14131b");
  for (const side of [-1, 1]) {
    const y = side * 2.75;
    const corners = [
      f.p(mid - width / 2 + 0.5, y, z0 + 0.5),
      f.p(mid + width / 2 - 0.5, y, z0 + 0.5),
      f.p(mid + width / 2 - 0.5, y, z1 - 0.5),
      f.p(mid - width / 2 + 0.5, y, z1 - 0.5),
    ];
    for (let k = 0; k < 4; k++) {
      tube(b, corners[k], corners[(k + 1) % 4], 0.35, NEON_PINK);
    }
    // (facing +y, the text reads along -x)
    text(
      b,
      f.p(mid, y, z0 + margin),
      f.v(-side, 0, 0),
      [0, 0, 1],
      label,
      px,
      neon,
      true
    );
    // The lane signals under the beam: arrows down, the right one amber
    for (const [k, lane] of [-1, 0, 1].entries()) {
      const x = mid + lane * span * 0.3;
      if (side < 0) {
        block(
          b,
          f,
          [x - 3.2, x + 3.2, -1.6, 1.6, z0 - 6.5, z0 - 0.2],
          "#14131b"
        );
        b.prism(
          f.p(x, 0, z0 - 0.3),
          f.p(x, 0, height - 7.5),
          0.3,
          0.3,
          4,
          STEEL_DARK
        );
      }
      const color = k === 2 ? "#ffb43a" : neon;
      const yy = side * 1.7;
      const q = (h: number, v: number) => f.p(x - side * h, yy, z0 - 6.5 + v);
      b.tri(q(-2.2, 3.2), q(2.2, 3.2), q(0, 0.8), color, true, true);
      quad(
        b,
        [q(-0.7, 3.2), q(0.7, 3.2), q(0.7, 5.6), q(-0.7, 5.6)],
        color,
        true
      );
    }
    // Cameras on the top chord, one for each way
    const cx = mid + side * span * 0.38;
    block(b, f, [cx - 0.4, cx + 0.4, -0.4, 0.4, height + 1, height + 3], STEEL);
    block(
      b,
      f,
      [
        cx - 1,
        cx + 1,
        side * 0.5 - 1.6,
        side * 0.5 + 1.6,
        height + 3,
        height + 4.6,
      ],
      "#c8ccd4"
    );
    bulb(b, f.p(cx, side * 2.3, height + 3.8), 0.4, RED_BULB);
  }
  // Downlights under the beam
  for (let x = 16; x < span - 10; x += 26) {
    block(
      b,
      f,
      [x - 2, x + 2, -1.2, 1.2, height - 9.6, height - 9],
      LAMP,
      true
    );
  }
};

/**
 * A toll / guard booth on its curb island (the frame's x: the road's direction):
 * island 40x14 (hazard stripes round it), booth 16x10, 13 high, lit windows, a
 * striped barrier arm raised at the island's front right corner (x +14, y -5)
 */
const gateBooth: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const pieces = 16;
  for (let i = 0; i < pieces; i++) {
    const x0 = (-20 + (i * 40) / pieces) * s;
    const x1 = (-20 + ((i + 1) * 40) / pieces) * s;
    block(b, f, [x0, x1, -7 * s, 7 * s, -0.3, 1], i % 2 ? HAZARD_DARK : HAZARD);
  }
  for (const x of [-20, 20]) {
    block(b, f, [x * s - 0.05, x * s + 0.05, -7 * s, 7 * s, -0.3, 1], HAZARD);
  }
  block(b, f, [-18.8 * s, 18.8 * s, -5.8 * s, 5.8 * s, 0, 1.1], CONCRETE_TOP);
  // The booth: a lower band, lit windows all round, a fascia with a neon line
  const paint = model.color ?? "#8a909a";
  block(b, f, [-8 * s, 8 * s, -5 * s, 5 * s, 1, 12 * s], STEEL);
  block(b, f, [-8.1 * s, 8.1 * s, -5.1 * s, 5.1 * s, 1, 5 * s], paint);
  const z0 = 5.6 * s;
  const z1 = 10 * s;
  for (const side of [-1, 1]) {
    for (const [a, e] of [
      [-7.2, -0.4],
      [0.4, 7.2],
    ]) {
      quad(
        b,
        [
          f.p(a * s, side * 5.06 * s, z0),
          f.p(e * s, side * 5.06 * s, z0),
          f.p(e * s, side * 5.06 * s, z1),
          f.p(a * s, side * 5.06 * s, z1),
        ],
        WINDOW_WARM,
        true
      );
    }
    quad(
      b,
      [
        f.p(side * 8.06 * s, -4.2 * s, z0),
        f.p(side * 8.06 * s, 4.2 * s, z0),
        f.p(side * 8.06 * s, 4.2 * s, z1),
        f.p(side * 8.06 * s, -4.2 * s, z1),
      ],
      WINDOW_WARM,
      true
    );
  }
  block(
    b,
    f,
    [-9.5 * s, 9.5 * s, -6.5 * s, 6.5 * s, 12 * s, 13 * s],
    "#2a2c34"
  );
  const corners = [
    f.p(-9.6 * s, -6.6 * s, 12.5 * s),
    f.p(9.6 * s, -6.6 * s, 12.5 * s),
    f.p(9.6 * s, 6.6 * s, 12.5 * s),
    f.p(-9.6 * s, 6.6 * s, 12.5 * s),
  ];
  for (let k = 0; k < 4; k++) {
    tube(b, corners[k], corners[(k + 1) % 4], 0.3, NEON_PINK);
  }
  bulb(b, f.p(0, 0, 13.8 * s), 1, "#ffa21a");
  // The barrier: its post, motor box, the arm raised (striped), a red tip
  block(b, f, [12.5 * s, 15.5 * s, -6.5 * s, -3.5 * s, 1, 5 * s], HAZARD);
  const pivot = f.p(14 * s, -5 * s, 4.4 * s);
  const angle = (80 * Math.PI) / 180;
  const dir = f.v(0, -Math.cos(angle), Math.sin(angle));
  const armLength = 28 * s;
  const stripes = 7;
  for (let k = 0; k < stripes; k++) {
    const a = (k / stripes) * armLength;
    const e = ((k + 1) / stripes) * armLength;
    b.prism(
      [pivot[0] + dir[0] * a, pivot[1] + dir[1] * a, pivot[2] + dir[2] * a],
      [pivot[0] + dir[0] * e, pivot[1] + dir[1] * e, pivot[2] + dir[2] * e],
      0.55 * s,
      0.5 * s,
      4,
      k % 2 ? "#e8e4dc" : "#c4302a"
    );
  }
  bulb(
    b,
    [
      pivot[0] + dir[0] * armLength,
      pivot[1] + dir[1] * armLength,
      pivot[2] + dir[2] * armLength,
    ],
    0.6 * s,
    RED_BULB
  );
};

/**
 * A ship-to-shore container crane on its quay rails: 4 legs (x ±30, y ±35: the
 * frame's x is toward the water), its boom at 60-66 reaching 180 out over the water
 * (75 back over the quay), an A-frame to 112, a hanging container, red aviation
 * lights; `color`: the legs' paint (the boom is white)
 */
const gantryCrane: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const random = seeded(model);
  const paint = model.color ?? "#c0392b";
  const white = "#c8ccd2";
  const S = (v: number) => v * s;
  // Rails along the quay, bogies, the legs (white bands)
  for (const lx of [-30, 30]) {
    block(
      b,
      f,
      [S(lx - 0.8), S(lx + 0.8), S(-140), S(140), -0.1, 0.5],
      "#6a6e78"
    );
    for (const ly of [-35, 35]) {
      block(
        b,
        f,
        [S(lx - 3.5), S(lx + 3.5), S(ly - 7), S(ly + 7), 0, S(3)],
        STEEL_DARK
      );
      block(
        b,
        f,
        [S(lx - 3.6), S(lx + 3.6), S(ly - 7.1), S(ly + 7.1), S(1.8), S(2.6)],
        HAZARD
      );
      block(
        b,
        f,
        [S(lx - 2.5), S(lx + 2.5), S(ly - 2.5), S(ly + 2.5), S(3), S(60)],
        paint
      );
      for (const z of [20, 44]) {
        block(
          b,
          f,
          [
            S(lx - 2.65),
            S(lx + 2.65),
            S(ly - 2.65),
            S(ly + 2.65),
            S(z),
            S(z + 5),
          ],
          white
        );
      }
    }
    // The portal's beams along the quay
    block(b, f, [S(lx - 2), S(lx + 2), S(-37.5), S(37.5), S(36), S(40)], paint);
    block(b, f, [S(lx - 2), S(lx + 2), S(-37.5), S(37.5), S(56), S(60)], paint);
  }
  for (const ly of [-35, 35]) {
    block(b, f, [S(-32.5), S(32.5), S(ly - 2), S(ly + 2), S(56), S(60)], paint);
    // (braces in the landside / waterside planes, high: room under them)
    b.prism(
      f.p(S(-30), S(ly), S(40)),
      f.p(S(0), S(ly), S(56)),
      S(0.8),
      S(0.8),
      4,
      paint
    );
    b.prism(
      f.p(S(30), S(ly), S(40)),
      f.p(S(0), S(ly), S(56)),
      S(0.8),
      S(0.8),
      4,
      paint
    );
  }
  // The boom: two girders, cross members, lacing over the water
  for (const y of [-7, 7]) {
    block(b, f, [S(-75), S(180), S(y - 1.5), S(y + 1.5), S(60), S(66)], white);
  }
  for (let x = -70; x <= 175; x += 15) {
    block(b, f, [S(x), S(x + 1.2), S(-6), S(6), S(60), S(61)], dim(white, 0.7));
  }
  for (let x = 30; x < 180; x += 10) {
    for (const y of [-8.6, 8.6]) {
      b.prism(
        f.p(S(x), S(y), S(66)),
        f.p(S(x + 10), S(y), S(60)),
        S(0.3),
        S(0.3),
        3,
        dim(white, 0.8)
      );
    }
  }
  // Floodlights under the boom
  for (const x of [45, 90, 140]) {
    block(b, f, [S(x - 2), S(x + 2), S(-3), S(3), S(59.2), S(60)], LAMP, true);
  }
  // The A-frame, its stays to the boom
  const apex = (y: number) => f.p(0, S(y), S(112));
  for (const y of [-1, 1]) {
    for (const x of [-30, 30]) {
      b.prism(
        f.p(S(x), S(y * 35), S(60)),
        apex(y * 7),
        S(1.6),
        S(1.2),
        4,
        paint
      );
    }
    for (const x of [180, 110, -75]) {
      b.prism(
        apex(y * 7),
        f.p(S(x), S(y * 7), S(66)),
        S(0.4),
        S(0.4),
        3,
        "#9aa0aa"
      );
    }
    bulb(b, f.p(0, S(y * 7), S(113.5)), S(1.4), RED_BULB);
    bulb(b, f.p(S(180), S(y * 7), S(67.5)), S(1.1), RED_BULB);
  }
  block(b, f, [S(-1.5), S(1.5), S(-8), S(8), S(110), S(113)], paint);
  // The machinery house on the backreach, lit windows, red lights on its corners
  block(b, f, [S(-75), S(-48), S(-12), S(12), S(66), S(78)], dim(white, 0.85));
  for (const side of [-1, 1]) {
    quad(
      b,
      [
        f.p(S(-72), S(side * 12.06), S(72)),
        f.p(S(-51), S(side * 12.06), S(72)),
        f.p(S(-51), S(side * 12.06), S(74)),
        f.p(S(-72), S(side * 12.06), S(74)),
      ],
      WINDOW_COOL,
      true
    );
    bulb(b, f.p(S(-75), S(side * 12), S(79)), S(0.9), RED_BULB);
  }
  // The trolley, its cabin, the cables and spreader, the container hanging
  const tx = 110 + Math.floor(random() * 40);
  block(b, f, [S(tx - 6), S(tx + 6), S(-9), S(9), S(66), S(69)], STEEL_DARK);
  block(b, f, [S(tx - 4), S(tx + 4), S(-4), S(4), S(53), S(59.6)], "#d8dce0");
  quad(
    b,
    [
      f.p(S(tx + 4.06), S(-3.4), S(55)),
      f.p(S(tx + 4.06), S(3.4), S(55)),
      f.p(S(tx + 4.06), S(3.4), S(59)),
      f.p(S(tx + 4.06), S(-3.4), S(59)),
    ],
    WINDOW_WARM,
    true
  );
  const hang = 24 + random() * 14;
  for (const [dx, dy] of [
    [-3, -14],
    [3, -14],
    [-3, 14],
    [3, 14],
  ]) {
    b.prism(
      f.p(S(tx + dx * 0.6), S(dy * 0.4), S(66)),
      f.p(S(tx + dx), S(dy), S(hang + 2)),
      S(0.2),
      S(0.2),
      3,
      "#9aa0aa"
    );
  }
  block(
    b,
    f,
    [S(tx - 5), S(tx + 5), S(-21), S(21), S(hang), S(hang + 2)],
    HAZARD
  );
  const load = PAINTS[Math.floor(random() * PAINTS.length)];
  block(
    b,
    f,
    [S(tx - 4.6), S(tx + 4.6), S(-20), S(20), S(hang - 10), S(hang)],
    load
  );
  for (const y of [-12, -4, 4, 12]) {
    block(
      b,
      f,
      [
        S(tx - 4.7),
        S(tx + 4.7),
        S(y - 0.5),
        S(y + 0.5),
        S(hang - 9.6),
        S(hang - 0.4),
      ],
      dim(load, 0.7)
    );
  }
};

/**
 * A parked car (~22 x 11 x 8, the frame's x: its front): a sedan, a hatchback or a
 * van (from its position), dark windows, faint head and tail lights
 */
const parkedCar: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const paint = model.color ?? "#7a1f3a";
  const variant = Math.floor(seeded(model)() * 3);
  const S = (v: number) => v * s;
  const half = [11, 9.5, 11.5][variant];
  block(
    b,
    f,
    [S(-half + 0.5), S(half - 0.5), S(-5), S(5), S(0.4), S(1.8)],
    "#121318"
  );
  hull(
    b,
    f,
    [S(-half), S(half), S(-5.5), S(5.5)],
    [S(-half + 0.4), S(half - 0.2), S(-5.3), S(5.3)],
    S(1.6),
    S(4.6),
    paint
  );
  if (variant === 2) {
    // The van: a tall box, its windshield sloping, a window strip along it
    hull(
      b,
      f,
      [S(-half), S(5), S(-5.4), S(5.4)],
      [S(-half), S(2.6), S(-5.1), S(5.1)],
      S(4.6),
      S(9.6),
      paint,
      false,
      GLASS
    );
    for (const side of [-1, 1]) {
      const y = S(side * 5.33);
      quad(
        b,
        [
          f.p(S(-3), y, S(6)),
          f.p(S(3.2), y, S(6)),
          f.p(S(3.2), y, S(8.4)),
          f.p(S(-3), y, S(8.4)),
        ],
        GLASS
      );
    }
  } else {
    const [b0, b1, t0, t1] =
      variant === 0 ? [-6.5, 4.5, -4.5, 2] : [-9.2, 3.5, -8.4, 0.6];
    hull(
      b,
      f,
      [S(b0), S(b1), S(-5), S(5)],
      [S(t0), S(t1), S(-4.3), S(4.3)],
      S(4.6),
      S(7.6),
      GLASS
    );
    hull(
      b,
      f,
      [S(t0), S(t1), S(-4.3), S(4.3)],
      [S(t0 + 0.2), S(t1 - 0.2), S(-4.1), S(4.1)],
      S(7.6),
      S(8.1),
      paint
    );
  }
  const axle = half - 4;
  for (const x of [-axle, axle]) {
    for (const side of [-1, 1]) {
      b.prism(
        f.p(S(x), S(side * 4.6), S(2)),
        f.p(S(x), S(side * 5.8), S(2)),
        S(2.1),
        S(2.1),
        6,
        "#0e0f12"
      );
    }
  }
  for (const y of [-3.6, 3.6]) {
    const front = S(half + 0.06);
    quad(
      b,
      [
        f.p(front, S(y - 1.3), S(3)),
        f.p(front, S(y + 1.3), S(3)),
        f.p(front, S(y + 1.3), S(4)),
        f.p(front, S(y - 1.3), S(4)),
      ],
      "#d9cfa6",
      true
    );
    const back = S(-half - 0.06);
    quad(
      b,
      [
        f.p(back, S(y - 1.3), S(3.2)),
        f.p(back, S(y + 1.3), S(3.2)),
        f.p(back, S(y + 1.3), S(4.1)),
        f.p(back, S(y - 1.3), S(4.1)),
      ],
      "#b0303a",
      true
    );
  }
};

/** A palm of the night (dark leaves): a ringed trunk, drooping fronds */
function palm(b: LowPolyBuilder, o: Vec, s: number, random: () => number) {
  const height = 24 * s;
  const lean = random() * Math.PI * 2;
  let previous: Vec = [o[0], o[1], o[2] - 0.5];
  for (let i = 1; i <= 4; i++) {
    const t = i / 4;
    const bend = 5 * s * t * t;
    const point: Vec = [
      o[0] + Math.cos(lean) * bend,
      o[1] + Math.sin(lean) * bend,
      o[2] + height * t,
    ];
    b.prism(
      previous,
      point,
      1.6 * s,
      1.2 * s,
      5,
      i % 2 ? "#4a3420" : "#3a2818"
    );
    previous = point;
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + random() * 0.4;
    const length = 11 * s;
    const tip: Vec = [
      previous[0] + Math.cos(a) * length,
      previous[1] + Math.sin(a) * length,
      previous[2] - 5 * s,
    ];
    const mid: Vec = [
      previous[0] + Math.cos(a) * length * 0.5,
      previous[1] + Math.sin(a) * length * 0.5,
      previous[2] + 0.8 * s,
    ];
    const w = 2.4 * s;
    const side: Vec = [-Math.sin(a) * w, Math.cos(a) * w, 0];
    const color = k % 2 ? "#1f5a32" : "#2a6e3c";
    b.tri(
      previous,
      [mid[0] + side[0], mid[1] + side[1], mid[2] - 0.5],
      mid,
      color,
      true
    );
    b.tri(
      previous,
      mid,
      [mid[0] - side[0], mid[1] - side[1], mid[2] - 0.5],
      color,
      true
    );
    b.tri(
      mid,
      [mid[0] + side[0], mid[1] + side[1], mid[2] - 0.5],
      tip,
      color,
      true
    );
    b.tri(
      mid,
      tip,
      [mid[0] - side[0], mid[1] - side[1], mid[2] - 0.5],
      color,
      true
    );
  }
}

/**
 * The roundabout's island decor (island radius ~55): a neon-lined curb (radius 50 to
 * 54), a ring of bushes, four palms, a stepped plinth (radius 16) and a giant bronze
 * anchor (~52 high) lit from below; `rotation`: the anchor's facing
 */
const roundaboutMonument: PropBuilder = (b, o, s, r, model) => {
  const random = seeded(model);
  const S = (v: number) => v * s;
  const sides = 24;
  for (let k = 0; k < sides; k++) {
    const a0 = (k / sides) * Math.PI * 2;
    const a1 = ((k + 1) / sides) * Math.PI * 2;
    const ring = (a: number, radius: number, z: number): Vec => [
      o[0] + Math.cos(a) * S(radius),
      o[1] + Math.sin(a) * S(radius),
      o[2] + z,
    ];
    quad(
      b,
      [
        ring(a0, 50, 1.2),
        ring(a1, 50, 1.2),
        ring(a1, 54, 1.2),
        ring(a0, 54, 1.2),
      ],
      CONCRETE_TOP
    );
    quad(
      b,
      [
        ring(a0, 54, -0.3),
        ring(a1, 54, -0.3),
        ring(a1, 54, 1.2),
        ring(a0, 54, 1.2),
      ],
      k % 2 ? "#c4302a" : "#d8d4cc"
    );
    quad(
      b,
      [
        ring(a0, 50, -0.3),
        ring(a1, 50, -0.3),
        ring(a1, 50, 1.2),
        ring(a0, 50, 1.2),
      ],
      CONCRETE
    );
    tube(b, ring(a0, 54.1, 1.5), ring(a1, 54.1, 1.5), 0.3, NEON_CYAN);
    if (k % 2 === 0) {
      const bush = ring(a0 + 0.13, 44, S(2));
      b.blob(bush, S(4.5), S(3), k % 4 ? "#1f4d2c" : "#2a5e36");
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = r + Math.PI / 4 + (k * Math.PI) / 2;
    palm(
      b,
      [o[0] + Math.cos(a) * S(32), o[1] + Math.sin(a) * S(32), o[2]],
      s,
      random
    );
  }
  // The plinth, uplights round it, a pink neon on its top edge
  const base: Vec = [o[0], o[1], o[2] - 0.5];
  const level = (z0: number, z1: number, radius: number, color: string) =>
    b.prism(
      [base[0], base[1], base[2] + S(z0)],
      [base[0], base[1], base[2] + S(z1)],
      S(radius),
      S(radius),
      8,
      color,
      CONCRETE_TOP
    );
  level(0, 2.5, 16, "#3e404c");
  level(2.5, 9.5, 12, "#4a4c58");
  level(9.5, 10.7, 13, "#5a5c68");
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2;
    const a1 = ((k + 1) / 8) * Math.PI * 2;
    const rim = (a: number): Vec => [
      base[0] + Math.cos(a) * S(13.1),
      base[1] + Math.sin(a) * S(13.1),
      base[2] + S(10.1),
    ];
    tube(b, rim(a0), rim(a1), 0.3, NEON_PINK);
    if (k % 2 === 0) {
      bulb(
        b,
        [
          base[0] + Math.cos(a0 + 0.4) * S(14.5),
          base[1] + Math.sin(a0 + 0.4) * S(14.5),
          base[2] + S(3.2),
        ],
        S(0.9),
        WINDOW_WARM
      );
    }
  }
  // The anchor, in the frame's x-z plane: shank, crown and arms, flukes, stock, ring
  const bronze = model.color ?? "#a07a3a";
  const dark = dim(bronze, 0.75);
  const f = new Frame([o[0], o[1], o[2] + S(10.7)], r);
  const z0 = S(3);
  b.prism(f.p(0, 0, z0), f.p(0, 0, z0 + S(42)), S(2.4), S(1.9), 6, bronze);
  const arc = (k: number, side: number): Vec => {
    const a = (k / 5) * ((72 * Math.PI) / 180);
    return f.p(side * Math.sin(a) * S(16), 0, z0 + S(16) - Math.cos(a) * S(16));
  };
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      b.prism(
        arc(k, side),
        arc(k + 1, side),
        S(2),
        S(1.8),
        6,
        k % 2 ? bronze : dark
      );
    }
    const end = arc(5, side);
    const tip = f.p(side * S(18.5), 0, z0 + S(17));
    const inner = f.p(side * S(11), 0, z0 + S(6));
    const outer = f.p(side * S(20), 0, z0 + S(7.5));
    for (const y of [-0.9, 0.9]) {
      const off = f.v(0, S(y), 0);
      const shift = (q: Vec): Vec => [q[0] + off[0], q[1] + off[1], q[2]];
      b.tri(shift(tip), shift(inner), shift(end), bronze, true);
      b.tri(shift(tip), shift(end), shift(outer), dark, true);
    }
  }
  b.blob(f.p(0, 0, z0), S(3), S(2.4), dark, 0.1);
  b.prism(
    f.p(0, S(-13), z0 + S(36)),
    f.p(0, S(13), z0 + S(36)),
    S(1.5),
    S(1.5),
    6,
    dark
  );
  for (const y of [-13.5, 13.5]) {
    b.blob(f.p(0, S(y), z0 + S(36)), S(2), S(2), bronze, 0.05);
  }
  const ringCenter = z0 + S(46.5);
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2;
    const a1 = ((k + 1) / 8) * Math.PI * 2;
    b.prism(
      f.p(Math.cos(a0) * S(4.5), 0, ringCenter + Math.sin(a0) * S(4.5)),
      f.p(Math.cos(a1) * S(4.5), 0, ringCenter + Math.sin(a1) * S(4.5)),
      S(1),
      S(1),
      5,
      bronze
    );
  }
};

/**
 * A moored container ship (a backdrop on the sea, the frame's x: its bow): hull 520 x
 * 90 (z -6 to 24), container stacks in rows, the superstructure at the stern with lit
 * windows (to 70), a funnel, navigation lights (port red, starboard green)
 */
const cargoShip: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const random = seeded(model);
  const S = (v: number) => v * s;
  const hullColor = model.color ?? "#1f2b3c";
  const outline: [number, number][] = [
    [-260, -42],
    [170, -45],
    [228, -30],
    [262, 0],
    [228, 30],
    [170, 45],
    [-260, 42],
  ];
  const deck = S(24);
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    const band = (z0: number, z1: number, color: string) =>
      quad(
        b,
        [
          f.p(S(x0), S(y0), S(z0)),
          f.p(S(x1), S(y1), S(z0)),
          f.p(S(x1), S(y1), S(z1)),
          f.p(S(x0), S(y0), S(z1)),
        ],
        color
      );
    band(-6, 2, "#6e1f22");
    band(2, 22.5, hullColor);
    band(22.5, 24, "#b8bcc4");
  }
  for (let i = 1; i + 1 < outline.length; i++) {
    const q = (k: number) => f.p(S(outline[k][0]), S(outline[k][1]), deck);
    b.tri(q(0), q(i), q(i + 1), "#2a2e36", true);
  }
  // Its name near the bow, on both sides
  for (const side of [-1, 1]) {
    text(
      b,
      f.p(S(150), S(side * 45.2), S(10)),
      f.v(-side, 0, 0),
      [0, 0, 1],
      "NEON STAR",
      S(2),
      STENCIL
    );
  }
  // The container stacks
  for (let bay = 0; bay < 9; bay++) {
    const x0 = -190 + bay * 41;
    const maxTiers = bay >= 7 ? 3 : 5;
    for (let row = 0; row < 8; row++) {
      const y0 = -40 + row * 10;
      const tiers = 1 + Math.floor(random() * maxTiers);
      for (let t = 0; t < tiers; t++) {
        block(
          b,
          f,
          [
            S(x0),
            S(x0 + 40),
            S(y0 + 0.2),
            S(y0 + 9.8),
            deck + S(t * 10),
            deck + S(t * 10 + 9.6),
          ],
          PAINTS[Math.floor(random() * PAINTS.length)]
        );
      }
    }
    // Deck floodlights between the bays
    if (bay % 2 === 1) {
      for (const side of [-1, 1]) {
        const foot = f.p(S(x0 - 0.5), S(side * 43), deck);
        const head = f.p(S(x0 - 0.5), S(side * 43), deck + S(34));
        b.prism(foot, head, S(0.5), S(0.4), 4, STEEL_DARK);
        bulb(b, head, S(1.2), LAMP);
      }
    }
  }
  // The superstructure: decks of lit windows, the bridge and its wings, a mast
  for (let level = 0; level < 5; level++) {
    const z0 = deck + S(level * 8);
    const inset = level * 1.5;
    block(
      b,
      f,
      [S(-246 + inset), S(-204 - inset), S(-34), S(34), z0, z0 + S(8)],
      level % 2 ? "#a8adb6" : "#9aa0aa"
    );
    for (let k = 0; k < 13; k++) {
      const y = -31 + k * 5;
      if (random() < 0.3) {
        continue;
      }
      const x = S(-204 - inset + 0.06);
      quad(
        b,
        [
          f.p(x, S(y), z0 + S(3)),
          f.p(x, S(y + 3), z0 + S(3)),
          f.p(x, S(y + 3), z0 + S(5.5)),
          f.p(x, S(y), z0 + S(5.5)),
        ],
        random() < 0.7 ? WINDOW_WARM : WINDOW_COOL,
        true
      );
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 7; k++) {
        if (random() < 0.35) {
          continue;
        }
        const x = -243 + inset + k * 5.5;
        quad(
          b,
          [
            f.p(S(x), S(side * 34.06), z0 + S(3)),
            f.p(S(x + 3), S(side * 34.06), z0 + S(3)),
            f.p(S(x + 3), S(side * 34.06), z0 + S(5.5)),
            f.p(S(x), S(side * 34.06), z0 + S(5.5)),
          ],
          WINDOW_WARM,
          true
        );
      }
    }
  }
  const bridge = deck + S(40);
  block(
    b,
    f,
    [S(-232), S(-212), S(-46), S(46), bridge, bridge + S(7)],
    "#b4b9c2"
  );
  quad(
    b,
    [
      f.p(S(-211.94), S(-44), bridge + S(2.5)),
      f.p(S(-211.94), S(44), bridge + S(2.5)),
      f.p(S(-211.94), S(44), bridge + S(5.5)),
      f.p(S(-211.94), S(-44), bridge + S(5.5)),
    ],
    WINDOW_COOL,
    true
  );
  bulb(b, f.p(S(-222), S(46.5), bridge + S(4)), S(1.4), RED_BULB);
  bulb(b, f.p(S(-222), S(-46.5), bridge + S(4)), S(1.4), "#3dff6a");
  const mast = f.p(S(-222), 0, bridge + S(7));
  b.prism(mast, f.p(S(-222), 0, bridge + S(28)), S(0.7), S(0.5), 4, STEEL);
  block(
    b,
    f,
    [S(-225), S(-219), S(-5), S(5), bridge + S(16), bridge + S(17)],
    STEEL
  );
  bulb(b, f.p(S(-222), 0, bridge + S(29)), S(1.2), "#fff4d6");
  // The funnel, a red band, its black cap
  block(b, f, [S(-258), S(-247), S(-9), S(9), deck, deck + S(52)], "#2a2e36");
  block(
    b,
    f,
    [S(-258.2), S(-246.8), S(-9.2), S(9.2), deck + S(44), deck + S(51)],
    "#a8322a"
  );
  block(
    b,
    f,
    [S(-258.3), S(-246.7), S(-9.3), S(9.3), deck + S(51), deck + S(54)],
    "#111216"
  );
  // The bow's mast and the stern light
  const bow = f.p(S(236), 0, deck);
  b.prism(bow, f.p(S(236), 0, deck + S(22)), S(0.6), S(0.4), 4, STEEL);
  bulb(b, f.p(S(236), 0, deck + S(23)), S(1.2), "#fff4d6");
  bulb(b, f.p(S(-261), 0, deck + S(2)), S(1.2), "#fff4d6");
};

/** A mooring bollard (dark steel, `color` to repaint it) */
const bollard: PropBuilder = (b, o, s, _r, model) => {
  const color = model.color ?? "#2a2c34";
  b.box([o[0], o[1], o[2] - 0.2], 5 * s, 5 * s, 0.8 * s, 0, STEEL_DARK);
  b.prism(
    [o[0], o[1], o[2] + 0.6 * s],
    [o[0], o[1], o[2] + 3.4 * s],
    1.6 * s,
    1.4 * s,
    8,
    color
  );
  b.prism(
    [o[0], o[1], o[2] + 3.4 * s],
    [o[0], o[1], o[2] + 4.3 * s],
    2.2 * s,
    2.2 * s,
    8,
    color,
    dim(color, 1.4)
  );
  b.prism(
    [o[0], o[1], o[2] + 1.6 * s],
    [o[0], o[1], o[2] + 2.2 * s],
    1.65 * s,
    1.65 * s,
    8,
    HAZARD
  );
};

/** A quay's high mast (44 high): four floodlights at its top (`color`: their light) */
const quayLight: PropBuilder = (b, o, s, r, model) => {
  const color = model.color ?? "#ffe2b8";
  const f = new Frame(o, r);
  const height = 44 * s;
  b.box([o[0], o[1], o[2] - 0.3], 4 * s, 4 * s, 1.4 * s, r, CONCRETE_TOP);
  b.prism(
    [o[0], o[1], o[2] + 1],
    [o[0], o[1], o[2] + height],
    1.2 * s,
    0.7 * s,
    6,
    STEEL_DARK
  );
  block(
    b,
    f,
    [-5 * s, 5 * s, -1.2 * s, 1.2 * s, height, height + 1.2 * s],
    STEEL
  );
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    for (const side of [-1, 1]) {
      block(
        b,
        f,
        [
          (x - 1) * s,
          (x + 1) * s,
          side > 0 ? 1.2 * s : -2.2 * s,
          side > 0 ? 2.2 * s : -1.2 * s,
          height - 1.6 * s,
          height + 0.4 * s,
        ],
        color,
        true
      );
    }
  }
  bulb(b, [o[0], o[1], o[2] + height + 2 * s], 0.7 * s, RED_BULB);
};

export const HARBOUR_PROPS: Record<string, PropBuilder> = {
  "container-tunnel": containerTunnel,
  "harbour-bridge": harbourBridge,
  "exit-gate": exitGate,
  "gate-booth": gateBooth,
  "gantry-crane": gantryCrane,
  "parked-car": parkedCar,
  "roundabout-monument": roundaboutMonument,
  "cargo-ship": cargoShip,
  bollard,
  "quay-light": quayLight,
};
