import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * The low-poly props of the alien ship, by type: corridor ceilings seen from inside,
 * bulkheads, the energy hall's reactor (its static parts: generator.ts animates the
 * rest), catwalk railings, the shaft's rim, support pylons, the bridge (cockpit, star
 * map, panoramic window) and dressing (stasis pods, cables, vents, consoles, crates,
 * blinking lights). Near black teal metal, bright green neons, red warnings. The
 * lights that blink are listed by `ALIEN_BLINKERS` (ship-lights.ts draws them).
 */

/** Interior surfaces (drawn unshaded: their own colors, dark) */
const CEILING = "#101a19";
const CEILING_ALT = "#0d1514";
const CHAMFER = "#14211f";
const RIB = "#1b2a28";
const RIB_FACE = "#24363a";
const SPINE = "#0a100f";
/** Shaded metal (lit by the scene's sun shading) */
const HULL = "#1e2c2a";
const HULL_DARK = "#121c1b";
const HULL_LIGHT = "#2e403d";
const PIPE = "#22342f";
const PIPE_DARK = "#141f1d";
const PIPE_TEAL = "#2c5a52";
const CABLE = "#080d0c";
const SEAT = "#26332f";
/** Lights */
const NEON = "#39ff8a";
const NEON_CYAN = "#2ef2e0";
const LAMP = "#d8ffe6";
const SCREEN = "#3cf0b4";
const LIQUID = "#2bd96a";
const LIQUID_LIGHT = "#8dffb8";
const WARN_RED = "#ff2f55";
const MAGENTA = "#ff3fc8";
const AMBER = "#ffae2a";
const HAZARD = "#d8c22a";
const HAZARD_DARK = "#14181a";
const GLINT = "#4fa6a6";

// ---- Kit (also used by generator.ts and ship-lights.ts) ----

/**
 * A prop's own axes: x along its direction (radians, world), y to its left, z up
 * from the ground (`ground(x)`: the ground's height along x, else the foot's)
 */
export class Frame {
  private readonly cos: number;
  private readonly sin: number;

  constructor(
    private readonly o: Vec,
    r: number,
    private readonly ground?: (x: number) => number
  ) {
    this.cos = Math.cos(r);
    this.sin = Math.sin(r);
  }

  /** A point of the prop */
  p(x: number, y: number, z: number): Vec {
    return [
      this.o[0] + x * this.cos - y * this.sin,
      this.o[1] + x * this.sin + y * this.cos,
      (this.ground ? this.ground(x) : this.o[2]) + z,
    ];
  }

  /** A direction of the prop (world) */
  v(x: number, y: number, z: number): Vec {
    return [x * this.cos - y * this.sin, x * this.sin + y * this.cos, z];
  }
}

/** The color darker (k < 1) or lighter */
export function dim(color: string, k: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  const channel = (shift: number) =>
    Math.min(255, Math.round(((n >> shift) & 255) * k));
  const value = (channel(16) << 16) | (channel(8) << 8) | channel(0);
  return `#${value.toString(16).padStart(6, "0")}`;
}

/** A small deterministic random from a prop's position */
export function seeded(model: LowPolyModel): () => number {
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
export function quad(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  bright = false
) {
  b.tri(p[0], p[1], p[2], color, true, bright);
  b.tri(p[0], p[2], p[3], color, true, bright);
}

/** A box of the frame: [x0, x1, y0, y1, z0, z1], no bottom face */
export function block(
  b: LowPolyBuilder,
  f: Frame,
  box: [number, number, number, number, number, number],
  color: string,
  bright = false
) {
  const [x0, x1, y0, y1, z0, z1] = box;
  const p = (i: number, j: number, k: number): Vec =>
    f.p(i ? x1 : x0, j ? y1 : y0, k ? z1 : z0);
  quad(b, [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], color, bright);
  quad(b, [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], color, bright);
  quad(b, [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], color, bright);
  quad(b, [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], color, bright);
  quad(b, [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], color, bright);
}

/** A bright bar from a to e (a neon tube): two crossed strips */
export function tube(
  b: LowPolyBuilder,
  a: Vec,
  e: Vec,
  width: number,
  color: string,
  bright = true
) {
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
      bright
    );
  }
}

/** A small bright octahedron (a lamp, a status light) */
export function gem(b: LowPolyBuilder, c: Vec, radius: number, color: string) {
  const [x, y, z] = c;
  const r = radius;
  const ring: Vec[] = [
    [x + r, y, z],
    [x, y + r, z],
    [x - r, y, z],
    [x, y - r, z],
  ];
  const top: Vec = [x, y, z + r];
  const bottom: Vec = [x, y, z - r];
  for (let i = 0; i < 4; i++) {
    const a = ring[i];
    const e = ring[(i + 1) % 4];
    b.tri(a, e, top, color, false, true);
    b.tri(e, a, bottom, color, false, true);
  }
}

/**
 * A column of the frame around (cx, cy), from z0 (radius r0) to z1 (r1): `sides`
 * faces, a face (not an edge) toward +x; `colors` alternate round it; a top lid
 * unless `open`
 */
export function cylinder(
  b: LowPolyBuilder,
  f: Frame,
  c: [number, number],
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  sides: number,
  colors: string | string[],
  bright = false,
  open = false
) {
  const list = typeof colors === "string" ? [colors] : colors;
  const at = (i: number, r: number, z: number): Vec => {
    const a = ((i + 0.5) / sides) * Math.PI * 2 - Math.PI / sides;
    return f.p(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z);
  };
  for (let i = 0; i < sides; i++) {
    b.tri(
      at(i, r0, z0),
      at(i + 1, r0, z0),
      at(i + 1, r1, z1),
      list[i % list.length],
      false,
      bright
    );
    b.tri(
      at(i, r0, z0),
      at(i + 1, r1, z1),
      at(i, r1, z1),
      list[i % list.length],
      false,
      bright
    );
  }
  if (!open && r1 > 0) {
    for (let i = 1; i + 1 < sides; i++) {
      b.tri(
        at(0, r1, z1),
        at(i, r1, z1),
        at(i + 1, r1, z1),
        list[0],
        false,
        bright
      );
    }
  }
}

/**
 * Hazard stripes on a rectangle: from corner c along u (lu long) and v (lv), pushed
 * out along n (so they cover the face they lie on)
 */
function hazard(
  b: LowPolyBuilder,
  c: Vec,
  u: Vec,
  lu: number,
  v: Vec,
  lv: number,
  n: Vec,
  width = 2.2
) {
  const p = (s: number, t: number, lift: number): Vec => [
    c[0] + u[0] * s + v[0] * t + n[0] * lift,
    c[1] + u[1] * s + v[1] * t + n[1] * lift,
    c[2] + u[2] * s + v[2] * t + n[2] * lift,
  ];
  quad(
    b,
    [p(0, 0, 0.05), p(lu, 0, 0.05), p(lu, lv, 0.05), p(0, lv, 0.05)],
    HAZARD_DARK,
    true
  );
  const skew = Math.min(lv, width * 1.5);
  const clamp = (s: number) => Math.min(lu, Math.max(0, s));
  for (let s = -skew; s < lu; s += width * 2) {
    quad(
      b,
      [
        p(clamp(s), 0, 0.1),
        p(clamp(s + width), 0, 0.1),
        p(clamp(s + width + skew), lv, 0.1),
        p(clamp(s + skew), lv, 0.1),
      ],
      HAZARD,
      true
    );
  }
}

/** Random alien glyphs (3x5 dots) on a plane: from c (bottom left) along right, up */
function glyphs(
  b: LowPolyBuilder,
  c: Vec,
  right: Vec,
  up: Vec,
  count: number,
  px: number,
  color: string,
  random: () => number
) {
  const p = (h: number, v: number): Vec => [
    c[0] + right[0] * h + up[0] * v,
    c[1] + right[1] * h + up[1] * v,
    c[2] + right[2] * h + up[2] * v,
  ];
  for (let i = 0; i < count; i++) {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        if (random() < 0.55) {
          continue;
        }
        const h0 = (i * 4 + col) * px;
        const v0 = row * px;
        quad(
          b,
          [
            p(h0, v0),
            p(h0 + px * 0.8, v0),
            p(h0 + px * 0.8, v0 + px * 0.8),
            p(h0, v0 + px * 0.8),
          ],
          color,
          true
        );
      }
    }
  }
}

/** The floor at a map point: the highest ground close by (an edge over the void) */
function floorAt(b: LowPolyBuilder, x: number, y: number): number {
  return Math.max(
    b.heightAt(x, y),
    b.heightAt(x + 3, y),
    b.heightAt(x - 3, y),
    b.heightAt(x, y + 3),
    b.heightAt(x, y - 3)
  );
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

/** A light ship-lights.ts makes blink (world positions) */
export interface Blinker {
  /** A bulb's middle */
  at: Vec;
  /** A bulb's radius */
  size: number;
  color: string;
  /** blink: on half the time; chase: a short flash running along; strobe: a double
   * flash; flicker: on, with dropouts (a failing tube) */
  pattern: "blink" | "chase" | "strobe" | "flicker";
  /** 0..1: its time in the pattern */
  phase: number;
  /** A panel instead of a bulb */
  quad?: [Vec, Vec, Vec, Vec];
}

// ---- Corridors ----

const RIB_EVERY = 24;
const CHAMFER_SIZE = 7;

/** A corridor ceiling's layout: its frame along the axis, the ribs' places */
interface Corridor {
  f: Frame;
  /** The ribs along x (both ends included) */
  xs: number[];
  /** Half the width, the ceiling's height above the floor */
  w: number;
  h: number;
  random: () => number;
}

function corridor(b: LowPolyBuilder, model: LowPolyModel): Corridor | null {
  const [[ax, ay], [bx, by]] = ends(model, 240);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 8) {
    return null;
  }
  const count = Math.max(1, Math.round(length / RIB_EVERY));
  const xs = Array.from({ length: count + 1 }, (_, i) => (i / count) * length);
  // The floor under the axis at each rib (a ramp between two decks)
  const zs = xs.map((x) => {
    const t = x / length;
    return b.heightAt(ax + (bx - ax) * t, ay + (by - ay) * t);
  });
  const ground = (x: number) => {
    const k = Math.min(
      count - 1,
      Math.max(0, Math.floor((x / length) * count))
    );
    const t = Math.min(1, Math.max(0, (x - xs[k]) / (xs[k + 1] - xs[k])));
    return zs[k] + (zs[k + 1] - zs[k]) * t;
  };
  return {
    f: new Frame([ax, -ay, zs[0]], Math.atan2(-(by - ay), bx - ax), ground),
    xs,
    w: 60 * (model.scale ?? 1),
    h: model.tops?.[0] ?? 30,
    random: seeded(model),
  };
}

/** The ceiling's light panels that flicker (ship-lights.ts draws those) */
function flickers(model: LowPolyModel, i: number, side: number): boolean {
  const k =
    Math.abs(Math.round(model.x + model.y * 3)) + i * 7 + (side > 0 ? 3 : 0);
  return k % 9 === 4;
}

/** A light panel on the ceiling: its four corners (under the ceiling) */
function panel(
  c: Corridor,
  x: number,
  y: number,
  z: number,
  hx: number,
  hy: number
): [Vec, Vec, Vec, Vec] {
  return [
    c.f.p(x - hx, y - hy, z),
    c.f.p(x + hx, y - hy, z),
    c.f.p(x + hx, y + hy, z),
    c.f.p(x - hx, y + hy, z),
  ];
}

/** A rib's cross-section (y, z): up the wall, the chamfer, across, down */
function ribProfile(w: number, h: number, d: number): [number, number][] {
  const c = CHAMFER_SIZE;
  const k = d * (Math.SQRT2 - 1);
  return [
    [-w + d, 0],
    [-w + d, h - c - k],
    [-w + c + k, h - d],
    [w - c - k, h - d],
    [w - d, h - c - k],
    [w - d, 0],
  ];
}

/** A rib across the corridor at x: a frame `depth` thick, out `d` from the hull */
function rib(
  b: LowPolyBuilder,
  c: Corridor,
  x: number,
  depth: number,
  d: number
) {
  const { f, w, h } = c;
  const outer = ribProfile(w, h, 0);
  const inner = ribProfile(w, h, d);
  const x0 = x - depth / 2;
  const x1 = x + depth / 2;
  for (let j = 0; j + 1 < outer.length; j++) {
    const [ya, za] = outer[j];
    const [yb, zb] = outer[j + 1];
    const [yc, zc] = inner[j + 1];
    const [yd, zd] = inner[j];
    quad(
      b,
      [f.p(x0, yd, zd), f.p(x1, yd, zd), f.p(x1, yc, zc), f.p(x0, yc, zc)],
      RIB_FACE,
      true
    );
    for (const xe of [x0, x1]) {
      quad(
        b,
        [f.p(xe, ya, za), f.p(xe, yb, zb), f.p(xe, yc, zc), f.p(xe, yd, zd)],
        RIB,
        true
      );
    }
  }
  // Green lamps on its chamfers, a hazard band low on its feet
  for (const side of [-1, 1]) {
    const [y1, z1] = inner[side < 0 ? 1 : 4];
    const [y2, z2] = inner[side < 0 ? 2 : 3];
    gem(b, f.p(x, (y1 + y2) / 2 - side * 0.3, (z1 + z2) / 2 - 0.3), 0.6, NEON);
    hazard(
      b,
      f.p(x0, side * (w - d), 0),
      f.v(1, 0, 0),
      depth,
      [0, 0, 1],
      3,
      f.v(0, -side, 0),
      0.8
    );
  }
}

/** A cable sagging from a to e */
function cable(
  b: LowPolyBuilder,
  a: Vec,
  e: Vec,
  sag: number,
  color: string,
  width = 0.35
) {
  const steps = 4;
  let previous = a;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const point: Vec = [
      a[0] + (e[0] - a[0]) * t,
      a[1] + (e[1] - a[1]) * t,
      a[2] + (e[2] - a[2]) * t - sag * 4 * t * (1 - t),
    ];
    tube(b, previous, point, width, color);
    previous = point;
  }
}

/**
 * A corridor's ceiling over a straight run (`points`: the axis' ends, map pixels),
 * seen from inside: `scale` × 120 wide (walls at ±60), `tops[0]` high above the floor
 * (default 30), following the floor along the axis (ramps). Ribs every ~24 down to the
 * floor (2.6 out from the walls), 45° chamfers (7) between walls and ceiling, pipes
 * and a sagging cable along each side, a duct along the middle, two light panels per
 * bay, green neon strips (`color`) under the chamfers, cyan guide marks low on the
 * walls. Its top is closed (seen from a higher deck).
 */
const shipCeiling: PropBuilder = (b, _o, _s, _r, model) => {
  const c = corridor(b, model);
  if (!c) {
    return;
  }
  const { f, xs, w, h } = c;
  const k = CHAMFER_SIZE;
  const neon = model.color ?? NEON;
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const xm = (x0 + x1) / 2;
    // The ceiling, its chamfers, the roof over them
    quad(
      b,
      [
        f.p(x0, -w + k, h),
        f.p(x1, -w + k, h),
        f.p(x1, w - k, h),
        f.p(x0, w - k, h),
      ],
      i % 2 ? CEILING : CEILING_ALT,
      true
    );
    for (const side of [-1, 1]) {
      quad(
        b,
        [
          f.p(x0, side * w, h - k),
          f.p(x1, side * w, h - k),
          f.p(x1, side * (w - k), h),
          f.p(x0, side * (w - k), h),
        ],
        CHAMFER,
        true
      );
      quad(
        b,
        [
          f.p(x0, side * (w - k), h + 0.05),
          f.p(x1, side * (w - k), h + 0.05),
          f.p(x1, side * (w + 4), h + 0.05),
          f.p(x0, side * (w + 4), h + 0.05),
        ],
        CEILING,
        true
      );
      // The neon strip under the chamfer
      tube(
        b,
        f.p(x0, side * (w - 0.8), h - k - 0.8),
        f.p(x1, side * (w - 0.8), h - k - 0.8),
        0.35,
        neon
      );
      // Pipes along the wall, a thin one lower, a cable sagging under the ceiling
      b.prism(
        f.p(x0, side * (w - 2.4), h - 11),
        f.p(x1, side * (w - 2.4), h - 11),
        1.5,
        1.5,
        5,
        PIPE
      );
      b.prism(
        f.p(x0, side * (w - 5.2), h - 5),
        f.p(x1, side * (w - 5.2), h - 5),
        1.1,
        1.1,
        5,
        PIPE_DARK
      );
      b.prism(
        f.p(x0, side * (w - 1.3), h - 14.5),
        f.p(x1, side * (w - 1.3), h - 14.5),
        0.6,
        0.6,
        4,
        PIPE_TEAL
      );
      cable(
        b,
        f.p(x0 + 2, side * (w - 15), h - 2),
        f.p(x1 - 2, side * (w - 15), h - 2),
        3.5,
        CABLE
      );
      // Guide marks low on the wall (cyan dashes)
      for (const d of [5, 15]) {
        quad(
          b,
          [
            f.p(x0 + d - 3, side * (w - 0.3), 1.2),
            f.p(x0 + d + 3, side * (w - 0.3), 1.2),
            f.p(x0 + d + 3, side * (w - 0.3), 2),
            f.p(x0 + d - 3, side * (w - 0.3), 2),
          ],
          dim(NEON_CYAN, 0.7),
          true
        );
      }
      // Two light panels per bay (a few flicker: ship-lights.ts)
      if (!flickers(model, i, side)) {
        quad(b, panel(c, xm, side * 18, h - 0.4, 5.5, 4.2), SPINE, true);
        quad(b, panel(c, xm, side * 18, h - 0.6, 4.5, 3.2), LAMP, true);
      }
    }
    // The duct along the middle, its green slit
    block(b, f, [x0, x1, -4, 4, h - 3, h], SPINE, true);
    quad(
      b,
      panel(c, xm, 0, h - 3.05, (x1 - x0) / 2 - 2, 0.5),
      dim(neon, 0.8),
      true
    );
  }
  // The ribs (heavier every third)
  for (const [i, x] of xs.entries()) {
    const heavy = i % 3 === 0;
    const depth = heavy ? 4 : 2.6;
    const at = Math.min(xs.at(-1)! - depth / 2, Math.max(depth / 2, x));
    rib(b, c, at, depth, heavy ? 3.6 : 2.6);
  }
};

/**
 * An open heavy door frame across a corridor (`points`: its two sides, on the walls,
 * map pixels): jambs 10 out from the walls, 12 thick along the corridor; the opening
 * `tops[0]` high (default 30), its top corners cut (10); the lintel to 8 above;
 * hazard stripes on its faces, green status lights, a threshold plate, alien glyphs.
 */
const bulkhead: PropBuilder = (b, _o, _s, _r, model) => {
  const [[ax, ay], [bx, by]] = ends(model, 120);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 20) {
    return;
  }
  const ground = b.heightAt((ax + bx) / 2, (ay + by) / 2);
  const f = new Frame([ax, -ay, ground], Math.atan2(-(by - ay), bx - ax));
  const random = seeded(model);
  const h = model.tops?.[0] ?? 30;
  const top = h + 8;
  const t = 6;
  const jamb = 10;
  const cut = 10;
  // Jambs, the lintel, the cut corners
  for (const [x0, x1] of [
    [-4, jamb],
    [length - jamb, length + 4],
  ]) {
    block(b, f, [x0, x1, -t, t, -0.2, h], HULL);
  }
  block(b, f, [-4, length + 4, -t, t, h, top], HULL);
  for (const [x, dir] of [
    [jamb, 1],
    [length - jamb, -1],
  ]) {
    for (const y of [-t, t]) {
      b.tri(
        f.p(x, y, h),
        f.p(x, y, h - cut),
        f.p(x + dir * cut, y, h),
        HULL,
        true
      );
    }
    quad(
      b,
      [
        f.p(x, -t, h - cut),
        f.p(x, t, h - cut),
        f.p(x + dir * cut, t, h),
        f.p(x + dir * cut, -t, h),
      ],
      HULL_LIGHT
    );
  }
  // Faces on both sides: stripes on the jambs and under the lintel, status lights
  for (const y of [-t, t]) {
    const out = f.v(0, Math.sign(y), 0);
    for (const x0 of [0, length - jamb + 1]) {
      hazard(
        b,
        f.p(x0, y, 2),
        f.v(1, 0, 0),
        jamb - 1,
        [0, 0, 1],
        h - cut - 4,
        out,
        2
      );
    }
    hazard(
      b,
      f.p(jamb + cut, y, h + 1),
      f.v(1, 0, 0),
      length - 2 * (jamb + cut),
      [0, 0, 1],
      3,
      out,
      2.5
    );
    for (const x of [jamb / 2, length - jamb / 2]) {
      block(
        b,
        f,
        [x - 2, x + 2, y, y + 0.6 * Math.sign(y), h - 8, h - 2],
        HULL_DARK
      );
      for (const z of [h - 6.6, h - 4.4]) {
        gem(b, f.p(x, y + Math.sign(y) * 0.9, z), 0.7, NEON);
      }
    }
    glyphs(
      b,
      f.p(length / 2 - 14, y + Math.sign(y) * 0.15, h + 4.3),
      f.v(1, 0, 0),
      [0, 0, 1],
      7,
      0.6,
      dim(NEON, 0.85),
      random
    );
  }
  // Light bars down the jambs' inner faces
  for (const [x, side] of [
    [jamb + 0.1, 1],
    [length - jamb - 0.1, -1],
  ]) {
    tube(
      b,
      f.p(x + side * 0.2, 0, 3),
      f.p(x + side * 0.2, 0, h - cut - 1),
      0.45,
      NEON
    );
  }
  // The threshold plate
  quad(
    b,
    [
      f.p(jamb, -4, 0.25),
      f.p(length - jamb, -4, 0.25),
      f.p(length - jamb, 4, 0.25),
      f.p(jamb, 4, 0.25),
    ],
    HULL_DARK,
    true
  );
  for (let x = jamb + 6; x < length - jamb - 4; x += 10) {
    quad(
      b,
      [
        f.p(x, -0.6, 0.3),
        f.p(x + 4, -0.6, 0.3),
        f.p(x + 4, 0.6, 0.3),
        f.p(x, 0.6, 0.3),
      ],
      dim(NEON, 0.6),
      true
    );
  }
};

// ---- The energy hall ----

/** The reactor's sizes (shared with generator.ts): `radius` is the shaft's */
export function reactorSizes(radius: number) {
  const k = radius / 150;
  return {
    k,
    core: 11 * k,
    cage: 26 * k,
    rings: [44 * k, 54 * k, 46 * k],
    hub: 16 * k,
    /** Above the shaft's bottom: the housing's top, the cage's start */
    housing: 40,
    /** Below the reactor's top: the cap's bottom */
    cap: 24,
  };
}

/**
 * The energy reactor's static parts at (x, y), `scale` × 150 the shaft's radius:
 * from `tops[0]` (default: the ground there, the shaft's bottom) to `tops[1]` (default
 * 130). A plinth (radius 70) and housing (40) at the bottom, a cage of 6 posts (radius
 * 26) around the core, a cap (44) under the top; 6 struts from the cap up to the hall's
 * ceiling (`tops[2]` out, default 2.4 × the shaft's radius, 14 above the top), 6 from
 * the housing to the shaft's walls (at most 12 below its rim), 4 conduits across the
 * shaft's floor and up its walls. generator.ts adds the glowing core, the rings, arcs.
 */
const energyGenerator: PropBuilder = (b, o, s, _r, model) => {
  const radius = 150 * s;
  const z0 = model.tops?.[0] ?? o[2];
  const z1 = model.tops?.[1] ?? 130;
  const reach = model.tops?.[2] ?? radius * 2.4;
  const { k, cage } = reactorSizes(radius);
  const f = new Frame([o[0], o[1], 0], 0);
  const at = (a: number, r: number, z: number): Vec =>
    f.p(Math.cos(a) * r, Math.sin(a) * r, z);
  const rim = b.heightAt(model.x + radius + 24, model.y);
  // Plinth, glowing vents, housing
  cylinder(
    b,
    f,
    [0, 0],
    z0 - 2,
    z0 + 10,
    70 * k,
    66 * k,
    8,
    [HULL, HULL_DARK],
    false
  );
  cylinder(b, f, [0, 0], z0 + 10, z0 + 20, 52 * k, 48 * k, 8, HULL_LIGHT);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 67.5 * k;
    const n = f.v(Math.cos(a), Math.sin(a), 0);
    const t = f.v(-Math.sin(a), Math.cos(a), 0);
    const c = at(a, r, z0 + 4);
    const w = 8 * k;
    quad(
      b,
      [
        [c[0] - t[0] * w + n[0] * 0.3, c[1] - t[1] * w + n[1] * 0.3, c[2]],
        [c[0] + t[0] * w + n[0] * 0.3, c[1] + t[1] * w + n[1] * 0.3, c[2]],
        [c[0] + t[0] * w + n[0] * 0.3, c[1] + t[1] * w + n[1] * 0.3, c[2] + 3],
        [c[0] - t[0] * w + n[0] * 0.3, c[1] - t[1] * w + n[1] * 0.3, c[2] + 3],
      ],
      NEON,
      true
    );
  }
  cylinder(b, f, [0, 0], z0 + 20, z0 + 40, 40 * k, 30 * k, 8, [
    HULL,
    HULL_LIGHT,
  ]);
  // The cage round the core: posts, rings of beams
  const posts = 6;
  const top = z1 - 24;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2;
    b.prism(
      at(a, cage, z0 + 38),
      at(a, cage, top + 2),
      2.2 * k,
      2.2 * k,
      4,
      HULL_LIGHT
    );
    tube(
      b,
      at(a, cage - 2.3 * k, z0 + 44),
      at(a, cage - 2.3 * k, top - 4),
      0.3,
      NEON
    );
  }
  for (let z = z0 + 70; z < top - 10; z += 40) {
    for (let i = 0; i < posts; i++) {
      const a = (i / posts) * Math.PI * 2;
      const e = ((i + 1) / posts) * Math.PI * 2;
      b.prism(at(a, cage, z), at(e, cage, z), 1.4 * k, 1.4 * k, 4, HULL);
    }
  }
  // The cap, its emitter ring
  cylinder(b, f, [0, 0], top, z1 - 10, 30 * k, 44 * k, 8, [HULL, HULL_DARK]);
  cylinder(b, f, [0, 0], z1 - 10, z1, 44 * k, 24 * k, 8, HULL_LIGHT);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const e = ((i + 1) / 12) * Math.PI * 2;
    tube(b, at(a, 44.6 * k, z1 - 10), at(e, 44.6 * k, z1 - 10), 0.6, NEON);
  }
  cylinder(b, f, [0, 0], z1, z1 + 14, 10 * k, 6 * k, 6, HULL_DARK);
  // Struts up to the hall's ceiling (a neon under each), down to the shaft's walls
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const from = at(a, 38 * k, z1 - 14);
    const to = at(a, reach, z1 + 14);
    b.prism(from, to, 3 * k, 2.4 * k, 4, HULL);
    tube(
      b,
      [from[0], from[1], from[2] - 3 * k],
      [to[0], to[1], to[2] - 2.6 * k],
      0.35,
      NEON
    );
    const low = Math.min(z0 + 50, rim - 12);
    b.prism(
      at(a + Math.PI / 6, 36 * k, z0 + 30),
      at(a + Math.PI / 6, radius - 8, low),
      2.6 * k,
      2.6 * k,
      4,
      HULL_DARK
    );
  }
  // Conduits: across the shaft's floor, up its walls, glowing bands
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const r = radius - 12;
    b.prism(at(a, 60 * k, z0 + 4), at(a, r, z0 + 4), 4, 4, 6, PIPE);
    b.prism(at(a, r, z0 + 4), at(a, r, rim - 4), 4, 4, 6, PIPE);
    for (let z = z0 + 14; z < rim - 8; z += 18) {
      b.prism(at(a, r, z), at(a, r, z + 2), 4.5, 4.5, 6, NEON);
    }
  }
};

/**
 * Railings along a deck's edge over the void (`points`: a polyline, map pixels, on
 * the edge): posts every ~12, rails at 4 and 7.5, a kick plate, a girder under the
 * edge (to 5 below), a green light strip along the edge (`color`), lamps on every
 * fourth post. Each post stands on the highest ground within 3 of it.
 */
const catwalkRail: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  const neon = model.color ?? NEON;
  let count = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const length = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(length / 12));
    const post = (j: number): Vec => {
      const t = j / n;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      return [x, -y, floorAt(b, x, y)];
    };
    let previous = post(0);
    for (let j = 1; j <= n; j++) {
      const next = post(j);
      const up = (p: Vec, z: number): Vec => [p[0], p[1], p[2] + z];
      tube(b, up(previous, 0.5), up(next, 0.5), 0.3, neon);
      quad(
        b,
        [up(previous, 0), up(next, 0), up(next, 1.4), up(previous, 1.4)],
        HULL_DARK
      );
      quad(
        b,
        [up(previous, -0.2), up(next, -0.2), up(next, -5), up(previous, -5)],
        dim(HULL_DARK, 0.8)
      );
      b.prism(up(previous, 4), up(next, 4), 0.3, 0.3, 4, HULL);
      b.prism(up(previous, 7.5), up(next, 7.5), 0.45, 0.45, 4, HULL_LIGHT);
      previous = next;
    }
    for (let j = i === 0 ? 0 : 1; j <= n; j++) {
      const p = post(j);
      b.prism(p, [p[0], p[1], p[2] + 8], 0.6, 0.5, 4, HULL_LIGHT);
      if (count++ % 4 === 0) {
        gem(b, [p[0], p[1], p[2] + 8.6], 0.6, neon);
      }
    }
  }
};

/**
 * The shaft's rim at (x, y), `scale` × 150 its radius (the hole in the heightmap): a
 * hazard-striped band on the ground all round (from 5.5 inside the radius to 8
 * outside: it covers the ground's mesh sloping down; `tops[0]`: its height, else the ground just outside, per angle), a curb, a
 * green neon on the inner edge; its walls (7 inside the radius) down to `tops[1]`
 * (default the ground at the middle: the bottom), darker deeper, ribbed, with rings of
 * lamps going down into the dark. Red lights on the band blink.
 */
const shaftRim: PropBuilder = (b, o, s, _r, model) => {
  // (the walls 7 inside the hole: they hide the ground's mesh sloping down)
  const radius = 150 * s - 7;
  const bottom = model.tops?.[1] ?? o[2];
  const sides = Math.max(16, Math.round((radius * 2 * Math.PI) / 28));
  const f = new Frame([o[0], o[1], 0], 0);
  const rims = Array.from({ length: sides }, (_, i) =>
    rimHeight(b, model, radius + 3, i, sides)
  );
  const at = (i: number, r: number, z: number): Vec => {
    const a = (i / sides) * Math.PI * 2;
    return f.p(Math.cos(a) * r, Math.sin(a) * r, z);
  };
  const shades = ["#141e1d", "#0e1615", "#090f0e", "#050908", "#030505"];
  for (let i = 0; i < sides; i++) {
    const j = i + 1;
    const za = rims[i];
    const zb = rims[j % sides];
    // The band: stripes (each half a slanted quad)
    const stripes = 6;
    for (let h = 0; h < stripes; h++) {
      const i0 = i + h / stripes;
      const i1 = i + (h + 1) / stripes;
      const z0 = za + (zb - za) * (h / stripes) + 0.2;
      const z1 = za + (zb - za) * ((h + 1) / stripes) + 0.2;
      quad(
        b,
        [
          at(i0, radius + 1.5, z0),
          at(i1, radius + 1.5, z1),
          at(i1 + 0.1, radius + 15, z1),
          at(i0 + 0.1, radius + 15, z0),
        ],
        h % 2 ? HAZARD : HAZARD_DARK,
        true
      );
    }
    // The curb, the neon
    quad(
      b,
      [
        at(i, radius, za + 1.6),
        at(j, radius, zb + 1.6),
        at(j, radius + 1.5, zb + 1.6),
        at(i, radius + 1.5, za + 1.6),
      ],
      HULL_LIGHT
    );
    quad(
      b,
      [
        at(i, radius + 1.5, za),
        at(j, radius + 1.5, zb),
        at(j, radius + 1.5, zb + 1.6),
        at(i, radius + 1.5, za + 1.6),
      ],
      HULL
    );
    tube(
      b,
      at(i, radius - 0.3, za + 1.2),
      at(j, radius - 0.3, zb + 1.2),
      0.4,
      NEON
    );
    // The walls, in bands darker down
    const top = Math.min(za, zb) + 1.6;
    const bands = shades.length;
    for (let k = 0; k < bands; k++) {
      const z0 = top - ((top - bottom) * k) / bands;
      const z1 = top - ((top - bottom) * (k + 1)) / bands;
      const a0 = k === 0 ? za + 1.6 : z0;
      const b0 = k === 0 ? zb + 1.6 : z0;
      quad(
        b,
        [
          at(i, radius, a0),
          at(j, radius, b0),
          at(j, radius, z1 - 0.5),
          at(i, radius, z1 - 0.5),
        ],
        shades[k],
        true
      );
    }
    if (i % 2 === 0) {
      // A rib down the wall
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      b.prism(
        f.p(Math.cos(a) * (radius - 1.5), Math.sin(a) * (radius - 1.5), top),
        f.p(Math.cos(a) * (radius - 1.5), Math.sin(a) * (radius - 1.5), bottom),
        1.6,
        1.6,
        4,
        "#0c1312"
      );
    }
    // Rings of lamps down the walls, dimmer deeper
    let depth = 0;
    for (let z = top - 8; z > bottom + 4; z -= 12 + depth * 3) {
      const fade = Math.max(0.18, 1 - depth * 0.17);
      gem(
        b,
        at(i + 0.5, radius - 0.6, z),
        0.7,
        dim(depth % 2 ? NEON_CYAN : NEON, fade)
      );
      depth++;
    }
  }
  // Housings of the red warning lights (ship-lights.ts makes them blink)
  for (const light of rimLights(b, model)) {
    b.prism(
      [light.at[0], light.at[1], light.at[2] - 3],
      [light.at[0], light.at[1], light.at[2] - 0.8],
      0.9,
      0.7,
      4,
      HULL_DARK
    );
  }
};

/** The rim's height at its i-th point (out of `sides`) */
function rimHeight(
  b: LowPolyBuilder,
  model: LowPolyModel,
  radius: number,
  i: number,
  sides: number
): number {
  if (model.tops?.[0] !== undefined) {
    return model.tops[0];
  }
  const a = (i / sides) * Math.PI * 2;
  return b.heightAt(
    model.x + Math.cos(a) * (radius + 12),
    model.y - Math.sin(a) * (radius + 12)
  );
}

/** The red lights round the rim (12) */
function rimLights(b: LowPolyBuilder, model: LowPolyModel): Blinker[] {
  const radius = 150 * (model.scale ?? 1);
  const count = 12;
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    const z = rimHeight(b, model, radius, i + 0.5, count);
    return {
      at: [
        model.x + Math.cos(a) * (radius + 5),
        -model.y + Math.sin(a) * (radius + 5),
        z + 3.6,
      ] as Vec,
      size: 0.9,
      color: WARN_RED,
      pattern: "blink" as const,
      phase: (i % 2) * 0.5,
    };
  });
}

/**
 * A lattice pylon at (x, y), `scale` × 12 wide: from `tops[0]` (default the ground
 * there) to `tops[1]` (default 140): 4 corner posts, X braces every 16, a footing and
 * a capital (16 wide), a green conduit up its middle, green lamps every 24; a red
 * light blinks on its top.
 */
const supportPylon: PropBuilder = (b, o, s, r, model) => {
  const z0 = model.tops?.[0] ?? o[2];
  const z1 = model.tops?.[1] ?? 140;
  const f = new Frame([o[0], o[1], 0], r);
  const w = 6 * s;
  block(b, f, [-8 * s, 8 * s, -8 * s, 8 * s, z0 - 1, z0 + 4], HULL_DARK);
  block(b, f, [-8 * s, 8 * s, -8 * s, 8 * s, z1 - 5, z1 + 1], HULL_DARK);
  for (const [x, y] of [
    [-w, -w],
    [w, -w],
    [w, w],
    [-w, w],
  ]) {
    block(b, f, [x - 1, x + 1, y - 1, y + 1, z0 + 4, z1 - 5], HULL_LIGHT);
  }
  const step = 16;
  for (let z = z0 + 4; z + step <= z1 - 5 + 0.1; z += step) {
    for (const [ax, ay, bx, by] of [
      [-w, -w, w, -w],
      [w, -w, w, w],
      [w, w, -w, w],
      [-w, w, -w, -w],
    ]) {
      tube(b, f.p(ax, ay, z), f.p(bx, by, z + step), 0.45, HULL, false);
      tube(b, f.p(bx, by, z), f.p(ax, ay, z + step), 0.45, HULL, false);
    }
  }
  tube(b, f.p(0, 0, z0 + 4), f.p(0, 0, z1 - 5), 0.6, NEON);
  for (let z = z0 + 16; z < z1 - 10; z += 24) {
    gem(b, f.p(w + 1.3, 0, z), 0.8, NEON);
    gem(b, f.p(-w - 1.3, 0, z), 0.8, NEON);
  }
};

// ---- The bridge ----

/**
 * The hologram of a star map at (x, y) (`scale`): a projector (radius 4, 2 high), a
 * pale cone of light, a globe of orbits, planets and stars around 14 up (radius 8)
 */
function starMap(
  b: LowPolyBuilder,
  f: Frame,
  x: number,
  y: number,
  s: number,
  random: () => number
) {
  cylinder(b, f, [x, y], 0, 2 * s, 4 * s, 3.4 * s, 8, HULL_DARK);
  cylinder(b, f, [x, y], 2 * s, 2.3 * s, 2.6 * s, 2.6 * s, 8, NEON, true);
  const c = 14 * s;
  // The cone (thin pale strips)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    tube(
      b,
      f.p(x + Math.cos(a) * 2 * s, y + Math.sin(a) * 2 * s, 2.4 * s),
      f.p(x + Math.cos(a) * 6 * s, y + Math.sin(a) * 6 * s, c - 4 * s),
      0.12 * s,
      dim(LIQUID_LIGHT, 0.55)
    );
  }
  // Orbits: tilted rings
  const orbit = (radius: number, tilt: number, turn: number, color: string) => {
    const n = 14;
    const p = (i: number): Vec => {
      const a = (i / n) * Math.PI * 2;
      const ox = Math.cos(a) * radius;
      const oy = Math.sin(a) * radius * Math.cos(tilt);
      const oz = Math.sin(a) * radius * Math.sin(tilt);
      return f.p(
        x + ox * Math.cos(turn) - oy * Math.sin(turn),
        y + ox * Math.sin(turn) + oy * Math.cos(turn),
        c + oz
      );
    };
    for (let i = 0; i < n; i++) {
      tube(b, p(i), p(i + 1), 0.1 * s, color);
    }
    return p(Math.floor(random() * n));
  };
  const planets = [
    orbit(3 * s, 0.3, 0, dim(NEON, 0.8)),
    orbit(5.2 * s, -0.4, 1, dim(NEON_CYAN, 0.75)),
    orbit(7.5 * s, 0.2, 2.2, dim(NEON, 0.6)),
    orbit(8 * s, 1.4, 0.6, dim(LIQUID_LIGHT, 0.4)),
  ];
  for (const [i, p] of planets.entries()) {
    gem(b, p, (0.5 + (i % 2) * 0.3) * s, i === 2 ? MAGENTA : LIQUID_LIGHT);
  }
  gem(b, f.p(x, y, c), 1.4 * s, "#f4ff9a");
  for (let i = 0; i < 16; i++) {
    const a = random() * Math.PI * 2;
    const e = (random() - 0.5) * Math.PI;
    const d = (4 + random() * 6) * s;
    gem(
      b,
      f.p(
        x + Math.cos(a) * Math.cos(e) * d,
        y + Math.sin(a) * Math.cos(e) * d,
        c + Math.sin(e) * d
      ),
      0.22 * s,
      i % 3 ? "#d8fff0" : NEON_CYAN
    );
  }
}

/** A console of the frame at (x, y), facing `a` (radians): a desk, a sloped top of
 * buttons, a screen; `w` wide */
function consoleAt(
  b: LowPolyBuilder,
  f: Frame,
  x: number,
  y: number,
  a: number,
  w: number,
  random: () => number,
  screen = SCREEN
) {
  const g = new Frame(
    f.p(x, y, 0),
    Math.atan2(
      f.v(Math.cos(a), Math.sin(a), 0)[1],
      f.v(Math.cos(a), Math.sin(a), 0)[0]
    )
  );
  block(b, g, [-3, 3, -w / 2, w / 2, 0, 5], HULL);
  // Sloped top (rising away from the one facing it: -x side low)
  quad(
    b,
    [
      g.p(-3.3, -w / 2, 5),
      g.p(-3.3, w / 2, 5),
      g.p(3, w / 2, 7),
      g.p(3, -w / 2, 7),
    ],
    HULL_LIGHT
  );
  for (let i = 0; i < Math.floor(w / 2); i++) {
    const yy = -w / 2 + 1 + i * 2;
    const colors = [NEON, AMBER, WARN_RED, NEON_CYAN];
    const color = colors[Math.floor(random() * colors.length)];
    const t = 0.25 + random() * 0.5;
    const xx = -3 + 6.3 * t;
    const zz = 5 + 2 * ((xx + 3.3) / 6.3) + 0.08;
    quad(
      b,
      [
        g.p(xx - 0.5, yy, zz),
        g.p(xx + 0.5, yy, zz + 0.3),
        g.p(xx + 0.5, yy + 0.9, zz + 0.3),
        g.p(xx - 0.5, yy + 0.9, zz),
      ],
      color,
      true
    );
  }
  // The screen, leaning back
  quad(
    b,
    [
      g.p(3.2, -w / 2 + 0.5, 6.6),
      g.p(3.2, w / 2 - 0.5, 6.6),
      g.p(4.6, w / 2 - 0.5, 13),
      g.p(4.6, -w / 2 + 0.5, 13),
    ],
    HULL_DARK
  );
  // (its back, so the screen does not show through from behind)
  block(b, g, [3.4, 4.4, -w / 2 + 0.5, w / 2 - 0.5, 5, 7], HULL);
  quad(
    b,
    [
      g.p(2.5, -w / 2 + 1.2, 7.6),
      g.p(2.5, w / 2 - 1.2, 7.6),
      g.p(3.8, w / 2 - 1.2, 12.4),
      g.p(3.8, -w / 2 + 1.2, 12.4),
    ],
    dim(screen, 0.55),
    true
  );
  // Lines of data on it
  for (let i = 0; i < 4; i++) {
    const z = 8.4 + i * 1;
    const l = (0.3 + random() * 0.6) * (w - 3);
    const xx = 2.5 + ((z - 7.6) / 4.8) * 1.3 - 0.05;
    quad(
      b,
      [
        g.p(xx, -w / 2 + 1.6, z),
        g.p(xx, -w / 2 + 1.6 + l, z),
        g.p(xx + 0.08, -w / 2 + 1.6 + l, z + 0.45),
        g.p(xx + 0.08, -w / 2 + 1.6, z + 0.45),
      ],
      screen,
      true
    );
  }
}

/** A seat of the frame at (x, y) facing +x: a pedestal, the seat, a back, green trim */
function seat(b: LowPolyBuilder, f: Frame, x: number, y: number, s: number) {
  cylinder(b, f, [x, y], 0, 3 * s, 1.6 * s, 1.1 * s, 6, HULL_DARK);
  block(
    b,
    f,
    [x - 3 * s, x + 3 * s, y - 3 * s, y + 3 * s, 3 * s, 4.4 * s],
    SEAT
  );
  const back = new Frame(
    f.p(x - 3 * s, y, 0),
    Math.atan2(f.v(1, 0, 0)[1], f.v(1, 0, 0)[0])
  );
  quad(
    b,
    [
      back.p(0, -3 * s, 4.4 * s),
      back.p(0, 3 * s, 4.4 * s),
      back.p(-1.2 * s, 3 * s, 11 * s),
      back.p(-1.2 * s, -3 * s, 11 * s),
    ],
    SEAT
  );
  quad(
    b,
    [
      back.p(-0.8, -3 * s, 4.4 * s),
      back.p(-0.8, 3 * s, 4.4 * s),
      back.p(-2 * s, 3 * s, 11 * s),
      back.p(-2 * s, -3 * s, 11 * s),
    ],
    HULL_DARK
  );
  tube(
    b,
    back.p(0.2, -3 * s, 5 * s),
    back.p(-1 * s, -3 * s, 10.6 * s),
    0.18,
    NEON
  );
  tube(
    b,
    back.p(0.2, 3 * s, 5 * s),
    back.p(-1 * s, 3 * s, 10.6 * s),
    0.18,
    NEON
  );
  for (const side of [-1, 1]) {
    block(
      b,
      f,
      [
        x - 2.5 * s,
        x + 2.5 * s,
        y + side * 3 * s - 0.5,
        y + side * 3 * s + 0.5,
        4.4 * s,
        6.2 * s,
      ],
      HULL
    );
  }
}

/**
 * The ship's bridge at (x, y), facing `rotation` (the window ahead, +x): a dais
 * (x -30..18, y ±36, 1.2 high), a curved console ahead of the pilots (radius 24 to 31
 * round x -6, 120°, screens to 13 high), two pilot seats (y ±10) and the captain's
 * (x -24), a star map hologram between them (to ~22 high), side consoles (y ±32).
 * Footprint ~ x -30..30, y ±36.
 */
const cockpit: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const random = seeded(model);
  block(b, f, [-30 * s, 18 * s, -36 * s, 36 * s, -0.4, 1.2], HULL_DARK);
  tube(b, f.p(18 * s, -36 * s, 1.3), f.p(18 * s, 36 * s, 1.3), 0.3, NEON);
  tube(b, f.p(-30 * s, -36 * s, 1.3), f.p(-30 * s, 36 * s, 1.3), 0.3, NEON);
  const g = new Frame(f.p(0, 0, 1.2), r);
  // The curved console
  const cx = -6 * s;
  const segments = 7;
  for (let i = 0; i < segments; i++) {
    const a = ((i + 0.5) / segments - 0.5) * ((Math.PI * 2) / 3);
    const rr = 27.5 * s;
    const w = ((Math.PI * 2) / 3 / segments) * rr + 0.6;
    consoleAt(
      b,
      g,
      cx + Math.cos(a) * rr,
      Math.sin(a) * rr,
      a,
      w,
      random,
      i % 2 ? SCREEN : NEON_CYAN
    );
  }
  seat(b, g, -6 * s, -10 * s, s);
  seat(b, g, -6 * s, 10 * s, s);
  seat(b, g, -24 * s, 0, s * 1.25);
  starMap(b, g, -12 * s, 0, s * 0.8, random);
  for (const side of [-1, 1]) {
    consoleAt(
      b,
      g,
      -12 * s,
      side * 32 * s,
      -side * (Math.PI / 2),
      14 * s,
      random
    );
  }
};

/** The star map hologram alone at (x, y): see starMap */
const starMapProp: PropBuilder = (b, o, s, r, model) => {
  starMap(b, new Frame(o, r), 0, 0, s, seeded(model));
};

/**
 * A panoramic window's frame (`points`: the opening's ends on the wall, map pixels):
 * jambs (8 wide, from 6 outside the ends), a sill to `tops[0]` (default 2), the
 * opening to `tops[1]` (default 36), the header to `tops[2]` (default 42: the walls'
 * visible height); 10 thick, centered on the line; mullions every ~32, a transom, pale
 * glints in the panes, green neons along the opening. Leave the walls open between.
 */
const shipWindow: PropBuilder = (b, _o, _s, _r, model) => {
  const [[ax, ay], [bx, by]] = ends(model, 200);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 20) {
    return;
  }
  const ground = Math.min(b.heightAt(ax, ay), b.heightAt(bx, by));
  const f = new Frame([ax, -ay, ground], Math.atan2(-(by - ay), bx - ax));
  const sill = model.tops?.[0] ?? 2;
  const head = model.tops?.[1] ?? 36;
  const wall = model.tops?.[2] ?? 42;
  const t = 5;
  block(b, f, [-6, 2, -t, t, -0.2, wall], HULL);
  block(b, f, [length - 2, length + 6, -t, t, -0.2, wall], HULL);
  block(b, f, [0, length, -t - 1, t + 1, -0.2, sill], HULL_DARK);
  block(b, f, [-6, length + 6, -t, t, head, wall], HULL);
  // Bevels round the opening (inside and out)
  for (const side of [-1, 1]) {
    const y = side * t;
    const y2 = side * (t + 2.5);
    quad(
      b,
      [
        f.p(2, y, head),
        f.p(length - 2, y, head),
        f.p(length - 2, y2, head + 2.5),
        f.p(2, y2, head + 2.5),
      ],
      HULL_LIGHT
    );
    quad(
      b,
      [
        f.p(2, y, sill),
        f.p(length - 2, y, sill),
        f.p(length - 2, y2, sill - 1.5),
        f.p(2, y2, sill - 1.5),
      ],
      HULL_LIGHT
    );
    tube(
      b,
      f.p(2, side * (t + 0.1), head - 0.4),
      f.p(length - 2, side * (t + 0.1), head - 0.4),
      0.3,
      NEON
    );
    tube(
      b,
      f.p(2, side * (t + 0.1), sill + 0.4),
      f.p(length - 2, side * (t + 0.1), sill + 0.4),
      0.3,
      NEON_CYAN
    );
  }
  // Mullions, the transom, glints
  const panes = Math.max(1, Math.round(length / 32));
  const transom = sill + (head - sill) * 0.18;
  b.prism(
    f.p(2, 0, transom),
    f.p(length - 2, 0, transom),
    0.9,
    0.9,
    4,
    HULL_LIGHT
  );
  for (let i = 0; i < panes; i++) {
    const x0 = 2 + ((length - 4) * i) / panes;
    const x1 = 2 + ((length - 4) * (i + 1)) / panes;
    if (i > 0) {
      block(b, f, [x0 - 1.2, x0 + 1.2, -2, 2, sill, head], HULL);
      tube(
        b,
        f.p(x0, -2.1, sill + 2),
        f.p(x0, -2.1, head - 2),
        0.15,
        dim(NEON, 0.7)
      );
      tube(
        b,
        f.p(x0, 2.1, sill + 2),
        f.p(x0, 2.1, head - 2),
        0.15,
        dim(NEON, 0.7)
      );
    }
    const w = x1 - x0;
    for (const [d, l] of [
      [0.2, 0.35],
      [0.32, 0.2],
    ]) {
      const xa = x0 + w * d;
      const za = transom + 3;
      const xb = xa + w * l;
      const zb = Math.min(head - 3, za + w * l * 1.4);
      quad(
        b,
        [
          f.p(xa, 0, za),
          f.p(xa + 0.6, 0, za),
          f.p(xb + 0.6, 0, zb),
          f.p(xb, 0, zb),
        ],
        GLINT,
        true
      );
    }
  }
};

// ---- Dressing ----

/**
 * A stasis pod at (x, y), facing `rotation` (`scale`): a base (radius 6), a column of
 * glowing green liquid (radius 4.2, to 17 high) with a dark alien silhouette and
 * bubbles on its front, glass ribs, a cap (to 20) and its cables
 */
const alienPod: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const random = seeded(model);
  const color = model.color ?? LIQUID;
  cylinder(b, f, [0, 0], -0.2, 2.5 * s, 6 * s, 5.4 * s, 8, [HULL, HULL_DARK]);
  cylinder(
    b,
    f,
    [0, 0],
    2.5 * s,
    17 * s,
    4.2 * s,
    4.2 * s,
    8,
    [color, dim(color, 0.82)],
    true,
    true
  );
  cylinder(b, f, [0, 0], 17 * s, 20 * s, 5.6 * s, 3.6 * s, 8, [
    HULL,
    HULL_LIGHT,
  ]);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    b.prism(
      f.p(Math.cos(a) * 5 * s, Math.sin(a) * 5 * s, 2.5 * s),
      f.p(Math.cos(a) * 5 * s, Math.sin(a) * 5 * s, 17 * s),
      0.5 * s,
      0.5 * s,
      4,
      HULL_LIGHT
    );
  }
  for (const z of [2.6, 16.9]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const e = ((i + 1) / 8) * Math.PI * 2;
      tube(
        b,
        f.p(Math.cos(a) * 4.9 * s, Math.sin(a) * 4.9 * s, z * s),
        f.p(Math.cos(e) * 4.9 * s, Math.sin(e) * 4.9 * s, z * s),
        0.12 * s,
        LIQUID_LIGHT
      );
    }
  }
  // The silhouette on the front face (x = the apothem): a big head, a thin body
  const x = 4.2 * s * Math.cos(Math.PI / 8) + 0.06;
  const p = (y: number, z: number): Vec => f.p(x, y * 1.2 * s, z * s);
  const shadow = dim(color, 0.18);
  const shape: [number, number][][] = [
    // head (wide on top), neck, shoulders and body, legs
    [
      [-1.3, 12.6],
      [1.3, 12.6],
      [1.7, 14.4],
      [0, 15.4],
      [-1.7, 14.4],
    ],
    [
      [-0.4, 11.6],
      [0.4, 11.6],
      [0.5, 12.7],
      [-0.5, 12.7],
    ],
    [
      [-1.6, 10.8],
      [1.6, 10.8],
      [1, 11.7],
      [-1, 11.7],
    ],
    [
      [-0.9, 6.5],
      [0.9, 6.5],
      [1.6, 10.8],
      [-1.6, 10.8],
    ],
    [
      [-0.9, 3.4],
      [-0.2, 3.4],
      [-0.1, 6.5],
      [-0.9, 6.5],
    ],
    [
      [0.2, 3.4],
      [0.9, 3.4],
      [0.9, 6.5],
      [0.1, 6.5],
    ],
  ];
  for (const poly of shape) {
    for (let i = 1; i + 1 < poly.length; i++) {
      b.tri(
        p(...poly[0]),
        p(...poly[i]),
        p(...poly[i + 1]),
        shadow,
        true,
        true
      );
    }
  }
  for (let i = 0; i < 6; i++) {
    gem(
      b,
      f.p(x + 0.1, (random() - 0.5) * 3 * s, (3 + random() * 13) * s),
      0.18 * s,
      LIQUID_LIGHT
    );
  }
  for (const side of [-1, 1]) {
    cable(
      b,
      f.p(-1, side * 2.5 * s, 19.5 * s),
      f.p(-7 * s, side * 6 * s, 0.4),
      2,
      CABLE,
      0.3
    );
  }
};

/**
 * Cables hanging along a polyline (`points`, map pixels; `tops`: their height above
 * the ground at each point, default 22): three cables sagging (8% of a span, at most
 * 8), clamps at the points; `color`: the middle cable's
 */
const cableBundle: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  const tops = model.tops ?? [];
  const at = (i: number): Vec => {
    const [x, y] = points[i];
    return [x, -y, b.heightAt(x, y) + (tops[i] ?? tops[0] ?? 22)];
  };
  for (let i = 0; i + 1 < points.length; i++) {
    const a = at(i);
    const e = at(i + 1);
    const span = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const side: Vec = [
      -(e[1] - a[1]) / (span || 1),
      (e[0] - a[0]) / (span || 1),
      0,
    ];
    const sag = Math.min(8, span * 0.08);
    for (const [k, color, extra] of [
      [-1.1, CABLE, 0],
      [0, model.color ?? "#16302a", 1.2],
      [1.1, PIPE_DARK, 0.6],
    ] as [number, string, number][]) {
      cable(
        b,
        [a[0] + side[0] * k, a[1] + side[1] * k, a[2]],
        [e[0] + side[0] * k, e[1] + side[1] * k, e[2]],
        sag + extra,
        color,
        0.45
      );
    }
  }
  for (let i = 0; i < points.length; i++) {
    const p = at(i);
    b.box([p[0], p[1], p[2] - 1.2], 3.4, 3.4, 2.4, 0, HULL_LIGHT);
  }
};

/**
 * A wall vent at (x, y) (on the wall's face), facing `rotation`: `scale` × 16 wide, 8
 * high, centered `tops[0]` above the ground (default 6); a frame, slats, a green glow
 * behind them
 */
const vent: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const zc = model.tops?.[0] ?? 6;
  const w = 8 * s;
  const h = 4 * s;
  block(b, f, [-0.5, 1.2, -w - 1, w + 1, zc - h - 1, zc + h + 1], HULL);
  quad(
    b,
    [
      f.p(1.25, -w, zc - h),
      f.p(1.25, w, zc - h),
      f.p(1.25, w, zc + h),
      f.p(1.25, -w, zc + h),
    ],
    dim(model.color ?? NEON, 0.45),
    true
  );
  const slats = Math.max(3, Math.round((2 * h) / 1.6));
  for (let i = 0; i < slats; i++) {
    const z = zc - h + ((i + 0.5) / slats) * 2 * h;
    quad(
      b,
      [
        f.p(1.3, -w, z + 0.6),
        f.p(1.3, w, z + 0.6),
        f.p(2.2, w, z - 0.4),
        f.p(2.2, -w, z - 0.4),
      ],
      HULL_DARK
    );
  }
};

/** A standing console at (x, y), facing `rotation` (its user at -x): 6 deep,
 * `scale` × 10 wide, a screen to 13 high */
const alienConsole: PropBuilder = (b, o, s, r, model) => {
  consoleAt(
    b,
    new Frame(o, r),
    0,
    0,
    0,
    10 * s,
    seeded(model),
    model.color ?? SCREEN
  );
};

/**
 * A hexagonal alien crate at (x, y) (`scale`: radius 6, 9 high), glowing seams;
 * `tops[0]`: crates stacked (default 1)
 */
const cargoCrate: PropBuilder = (b, o, s, r, model) => {
  const f = new Frame(o, r);
  const random = seeded(model);
  const stack = Math.max(1, Math.round(model.tops?.[0] ?? 1));
  const seam = model.color ?? NEON;
  for (let i = 0; i < stack; i++) {
    const z = i * 9 * s;
    const turn = random() * 0.5;
    const g = new Frame(f.p(0, 0, z), r + turn);
    cylinder(b, g, [0, 0], -0.2, 1.2 * s, 6 * s, 6 * s, 6, HULL_DARK);
    cylinder(b, g, [0, 0], 1.2 * s, 7.8 * s, 6 * s, 6 * s, 6, [
      HULL,
      HULL_LIGHT,
    ]);
    cylinder(b, g, [0, 0], 7.8 * s, 9 * s, 6 * s, 5 * s, 6, HULL_DARK);
    for (const zz of [1.25, 7.75]) {
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * Math.PI * 2 - Math.PI / 6;
        const e = ((k + 1.5) / 6) * Math.PI * 2 - Math.PI / 6;
        tube(
          b,
          g.p(Math.cos(a) * 6.05 * s, Math.sin(a) * 6.05 * s, zz * s),
          g.p(Math.cos(e) * 6.05 * s, Math.sin(e) * 6.05 * s, zz * s),
          0.15 * s,
          seam
        );
      }
    }
    glyphs(
      b,
      g.p(6 * s * Math.cos(Math.PI / 6) + 0.08, -1.6 * s, 3.4 * s),
      g.v(0, 1, 0),
      [0, 0, 1],
      1,
      0.7 * s,
      seam,
      random
    );
  }
};

/**
 * A blinking light's housing at (x, y), `tops[0]` above the ground (default 20): a
 * bracket and a cage; the bulb (`color`, default red) blinks (ship-lights.ts)
 */
const blinkLight: PropBuilder = (b, o, s, _r, model) => {
  const z = o[2] + (model.tops?.[0] ?? 20);
  b.prism(
    [o[0], o[1], z - 2.6 * s],
    [o[0], o[1], z - 1.1 * s],
    1.3 * s,
    1 * s,
    6,
    HULL_DARK
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(
      b,
      [o[0] + Math.cos(a) * 1.1 * s, o[1] + Math.sin(a) * 1.1 * s, z - 1.1 * s],
      [o[0] + Math.cos(a) * 0.4 * s, o[1] + Math.sin(a) * 0.4 * s, z + 1.4 * s],
      0.12 * s,
      HULL_LIGHT,
      false
    );
  }
};

export const ALIEN_PROPS: Record<string, PropBuilder> = {
  "ship-ceiling": shipCeiling,
  bulkhead,
  "energy-generator": energyGenerator,
  "catwalk-rail": catwalkRail,
  "shaft-rim": shaftRim,
  "support-pylon": supportPylon,
  cockpit,
  "star-map": starMapProp,
  "ship-window": shipWindow,
  "alien-pod": alienPod,
  "cable-bundle": cableBundle,
  vent,
  "alien-console": alienConsole,
  "cargo-crate-alien": cargoCrate,
  "blink-light": blinkLight,
};

// ---- The lights that blink (ship-lights.ts) ----

/** A corridor's blinking lights: the flickering panels, red lights chasing along */
function ceilingBlinkers(b: LowPolyBuilder, model: LowPolyModel): Blinker[] {
  const c = corridor(b, model);
  if (!c) {
    return [];
  }
  const { f, xs, w, h } = c;
  const list: Blinker[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const xm = (xs[i] + xs[i + 1]) / 2;
    for (const side of [-1, 1]) {
      if (flickers(model, i, side)) {
        list.push({
          at: c.f.p(xm, side * 18, h - 0.6),
          size: 0,
          color: LAMP,
          pattern: "flicker",
          phase: c.random(),
          quad: panel(c, xm, side * 18, h - 0.6, 4.5, 3.2),
        });
      }
    }
  }
  for (const [i, x] of xs.entries()) {
    if (i % 2) {
      continue;
    }
    for (const side of [-1, 1]) {
      list.push({
        at: f.p(
          Math.min(xs.at(-1)! - 3, Math.max(3, x + 2.5)),
          side * (w - 1.2),
          h - CHAMFER_SIZE - 3
        ),
        size: 0.6,
        color: WARN_RED,
        pattern: "chase",
        // (a wave running along the corridor, from its first point)
        phase: (((-x / 260) % 1) + 1) % 1,
      });
    }
  }
  return list;
}

/** The reactor's warning lights on its cap (strobing) */
function generatorBlinkers(b: LowPolyBuilder, model: LowPolyModel): Blinker[] {
  const radius = 150 * (model.scale ?? 1);
  const { k } = reactorSizes(radius);
  const z1 = model.tops?.[1] ?? 130;
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return {
      at: [
        model.x + Math.cos(a) * 46 * k,
        -model.y + Math.sin(a) * 46 * k,
        z1 - 11,
      ] as Vec,
      size: 1.2,
      color: WARN_RED,
      pattern: "strobe" as const,
      phase: 0,
    };
  });
}

/** The lights of the alien props that blink, by type */
export const ALIEN_BLINKERS: Record<
  string,
  (b: LowPolyBuilder, model: LowPolyModel) => Blinker[]
> = {
  "ship-ceiling": ceilingBlinkers,
  "shaft-rim": rimLights,
  "energy-generator": generatorBlinkers,
  "support-pylon": (b, model) => [
    {
      at: [model.x, -model.y, (model.tops?.[1] ?? 140) + 2],
      size: 1.1,
      color: WARN_RED,
      pattern: "blink",
      phase: seeded(model)(),
    },
  ],
  "blink-light": (b, model) => [
    {
      at: [
        model.x,
        -model.y,
        b.heightAt(model.x, model.y) + (model.tops?.[0] ?? 20),
      ],
      size: 1.1 * (model.scale ?? 1),
      color: model.color ?? WARN_RED,
      pattern: "blink",
      phase: seeded(model)(),
    },
  ],
};
