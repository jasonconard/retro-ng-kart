import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * The low-poly props of Dojo Sakura (a temple courtyard at golden hour), by type:
 * sakura, stone lanterns, strings of paper lanterns, torii, the courtyard's walls, a
 * bamboo fence, the arched bridge, the wooden skirts of the stage and decks, the halls
 * and the pagoda. Map points (y down) become world points (x, -y).
 */

/** The JSON fields of these props, beyond the usual ones */
interface DojoModel extends LowPolyModel {
  /** Halls: width (along the front), depth */
  size?: [number, number];
  /** Halls: a gate (open, on pillars), a bell pavilion */
  gate?: boolean;
  bell?: boolean;
  /** Lantern strings: how far they hang down between the posts */
  sag?: number;
  /** Skirts: the ground under them; the bridge: the water's height */
  base?: number;
  water?: number;
  /** Skirts: along a ramp (a plain wooden border) */
  ramp?: boolean;
  /** The bridge: half its width, how far along it the rails go */
  half?: number;
  rails?: number;
}

type Flat = [number, number];

const VERMILION = "#d8452b";
const VERMILION_DARK = "#a8321f";
const BLACK = "#2a2426";
const WOOD_DARK = "#4a3020";
const WOOD = "#7a4e2c";
const HINOKI = "#dcae72";
const PLASTER = "#f2e8d4";
const PAPER = "#fbf0d6";
const TILE = "#4b5268";
const TILE_DARK = "#3a3f54";
const STONE = "#9d978b";
const STONE_DARK = "#78736a";
const GOLD = "#e8b84a";
const BARK = "#4a3028";
const BLOSSOM = ["#ffbcd4", "#ff9cc0", "#ffdbe8", "#f487b0"];
const LANTERNS = ["#ff4a3a", "#ffb03a", "#ffe07a", "#ff7aa8", "#fff2d8"];

// ---- Helpers ----

/** A small deterministic random from a prop's place (the same look each race) */
function random(x: number, y: number, k: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43_758.5453;
  return v - Math.floor(v);
}

/** A map rotation (degrees, y down) as a world direction */
function direction(r: number): Flat {
  return [Math.cos(r), -Math.sin(r)];
}

/** A point from c: a along f, q along s, at the height z */
function at(c: Vec, f: Flat, s: Flat, a: number, q: number, z: number): Vec {
  return [c[0] + f[0] * a + s[0] * q, c[1] + f[1] * a + s[1] * q, z];
}

/**
 * A flat polygon (convex), lit on the side facing away from `center` (both sides
 * without a center)
 */
function face(
  b: LowPolyBuilder,
  points: Vec[],
  color: string,
  center: Vec | null,
  bright = false
) {
  let pts = points;
  if (center) {
    const [p0, p1, p2] = pts;
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const mid = pts.reduce<Vec>(
      (m, p) => [
        m[0] + p[0] / pts.length,
        m[1] + p[1] / pts.length,
        m[2] + p[2] / pts.length,
      ],
      [0, 0, 0]
    );
    const out =
      nx * (mid[0] - center[0]) +
      ny * (mid[1] - center[1]) +
      nz * (mid[2] - center[2]);
    if (out < 0) {
      pts = [...pts].reverse();
    }
  }
  for (let i = 1; i + 1 < pts.length; i++) {
    b.tri(pts[0], pts[i], pts[i + 1], color, center === null, bright);
  }
}

/** A solid of 8 corners (4 at the bottom, 4 at the top, in the same order) */
function solid(
  b: LowPolyBuilder,
  corners: Vec[],
  color: string,
  topColor = color,
  bottom = false
) {
  const center = corners.reduce<Vec>(
    (m, p) => [m[0] + p[0] / 8, m[1] + p[1] / 8, m[2] + p[2] / 8],
    [0, 0, 0]
  );
  const [a, bb, c, d, e, f, g, h] = corners;
  face(b, [e, f, g, h], topColor, center);
  face(b, [a, bb, f, e], color, center);
  face(b, [bb, c, g, f], color, center);
  face(b, [c, d, h, g], color, center);
  face(b, [d, a, e, h], color, center);
  if (bottom) {
    face(b, [a, bb, c, d], color, center);
  }
}

/** A box in a prop's frame: around a along f and q along s, from z0 to z1 */
function block(
  b: LowPolyBuilder,
  c: Vec,
  f: Flat,
  s: Flat,
  [a0, a1]: Flat,
  [q0, q1]: Flat,
  [z0, z1]: Flat,
  color: string,
  topColor = color
) {
  const corners: Vec[] = [];
  for (const z of [z0, z1]) {
    corners.push(
      at(c, f, s, a0, q0, z),
      at(c, f, s, a1, q0, z),
      at(c, f, s, a1, q1, z),
      at(c, f, s, a0, q1, z)
    );
  }
  solid(b, corners, color, topColor, true);
}

/** A beam from p to q (its middle line), w wide, h high */
function beam(
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  w: number,
  h: number,
  color: string,
  topColor = color
) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  const corners: Vec[] = [];
  for (const dz of [-h / 2, h / 2]) {
    corners.push(
      [p[0] + nx, p[1] + ny, p[2] + dz],
      [q[0] + nx, q[1] + ny, q[2] + dz],
      [q[0] - nx, q[1] - ny, q[2] + dz],
      [p[0] - nx, p[1] - ny, p[2] + dz]
    );
  }
  solid(b, corners, color, topColor, true);
}

/**
 * A curved hip roof (steep at its ridge, flat at its eaves, the corners turned up)
 * over a rectangle: halfW along s, halfD along f, from z (the eaves) up `height`
 */
function roof(
  b: LowPolyBuilder,
  c: Vec,
  f: Flat,
  s: Flat,
  halfW: number,
  halfD: number,
  z: number,
  height: number,
  lift: number
) {
  const ridge = Math.min(1.5, halfD * 0.2);
  const inset = Math.min(halfW, halfD) - ridge;
  const levels = 4;
  const center: Vec = [c[0], c[1], z - height * 0.5];
  const ring = (k: number): Vec[] => {
    const u = k / levels;
    const w = halfW - inset * u;
    const d = halfD - inset * u;
    const zz = z + height * Math.pow(u, 1.7);
    const up = lift * [1, 0.35, 0, 0, 0][k];
    return [
      at(c, f, s, -d, -w, zz + up),
      at(c, f, s, d, -w, zz + up),
      at(c, f, s, d, w, zz + up),
      at(c, f, s, -d, w, zz + up),
    ];
  };
  for (let k = 0; k < levels; k++) {
    const lo = ring(k);
    const hi = ring(k + 1);
    const color = k % 2 ? TILE_DARK : TILE;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(b, [lo[i], lo[j], hi[j], hi[i]], color, center);
    }
  }
  // Its underside (dark wood), the ridge and its ends
  const eaves = ring(0);
  face(
    b,
    eaves.map((p) => [p[0], p[1], z - 0.1] as Vec),
    WOOD_DARK,
    [c[0], c[1], z + 5]
  );
  const top = ring(levels);
  const rw = halfW - inset;
  const zr = top[0][2];
  beam(
    b,
    at(c, f, s, 0, -rw - 1, zr + 0.6),
    at(c, f, s, 0, rw + 1, zr + 0.6),
    2.6,
    1.6,
    TILE_DARK
  );
  for (const q of [-rw - 1, rw + 1]) {
    b.blob(at(c, f, s, 0, q, zr + 1.8), 1.1, 1.5, GOLD, 0.1);
  }
}

// ---- The props ----

/** A cherry tree in bloom: a dark trunk, branches, pink blossom clouds */
const sakura: PropBuilder = (b, o, s, r) => {
  const rnd = (k: number) => random(o[0], o[1], k);
  const lean = direction(r);
  const top: Vec = [
    o[0] + lean[0] * 2 * s,
    o[1] + lean[1] * 2 * s,
    o[2] + 11 * s,
  ];
  b.prism([o[0], o[1], o[2] - 1], top, 2.3 * s, 1.5 * s, 6, BARK);
  b.blob([top[0], top[1], top[2] + 9 * s], 11 * s, 6.5 * s, BLOSSOM[0], 0.3);
  const branches = 4;
  for (let i = 0; i < branches; i++) {
    const a = r + (i / branches) * Math.PI * 2 + rnd(i) * 0.8;
    const d = (7 + rnd(i + 10) * 3) * s;
    const end: Vec = [
      top[0] + Math.cos(a) * d,
      top[1] + Math.sin(a) * d,
      top[2] + (4 + rnd(i + 20) * 4) * s,
    ];
    b.prism(top, end, 1.1 * s, 0.5 * s, 4, BARK);
    b.blob(
      [end[0], end[1], end[2] + 2.5 * s],
      (6.5 + rnd(i + 30) * 2) * s,
      (4.5 + rnd(i + 40)) * s,
      BLOSSOM[(i + 1) % BLOSSOM.length],
      0.3
    );
  }
  b.blob(
    [top[0] - lean[0] * 3 * s, top[1] - lean[1] * 3 * s, top[2] + 15 * s],
    7 * s,
    4.5 * s,
    BLOSSOM[2],
    0.3
  );
};

/** A stone lantern: a pole, its firebox glowing, a hexagonal roof */
const toro: PropBuilder = (b, o, s) => {
  const z = o[2];
  const p = (h: number): Vec => [o[0], o[1], z + h * s];
  b.prism(p(-1), p(2), 3.4 * s, 3 * s, 6, STONE_DARK, STONE);
  b.prism(p(2), p(7), 1.3 * s, 1.1 * s, 6, STONE);
  b.prism(p(7), p(8.2), 3.1 * s, 3.1 * s, 6, STONE_DARK, STONE);
  b.prism(p(8.2), p(11.6), 2.1 * s, 2.1 * s, 4, STONE);
  // (its windows: the light inside)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const out = 1.55 * s;
    const side: Flat = [-Math.sin(a), Math.cos(a)];
    const cx = o[0] + Math.cos(a) * out;
    const cy = o[1] + Math.sin(a) * out;
    const w = 0.9 * s;
    face(
      b,
      [
        [cx - side[0] * w, cy - side[1] * w, z + 8.9 * s],
        [cx + side[0] * w, cy + side[1] * w, z + 8.9 * s],
        [cx + side[0] * w, cy + side[1] * w, z + 10.9 * s],
        [cx - side[0] * w, cy - side[1] * w, z + 10.9 * s],
      ],
      "#ffd27a",
      null,
      true
    );
  }
  b.prism(p(11.4), p(11.9), 4.8 * s, 5 * s, 6, STONE_DARK);
  b.prism(p(11.9), p(14.6), 5 * s, 0.6 * s, 6, STONE);
  b.blob(p(15.1), 1.1 * s, 1.2 * s, STONE_DARK, 0.1);
};

/** Posts with strings of paper lanterns (bright colors) hanging between them */
const lanterns: PropBuilder = (b, o, _s, _r, model) => {
  const m = model as DojoModel;
  const sag = m.sag ?? 5;
  const height = 22;
  const posts: Vec[] = (m.points ?? []).map(([x, y]) => [x, -y, o[2]]);
  const seen = new Set<string>();
  for (const p of posts) {
    const key = `${p[0]},${p[1]}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    b.prism(
      [p[0], p[1], p[2] - 1],
      [p[0], p[1], p[2] + height + 1],
      0.7,
      0.6,
      5,
      WOOD_DARK
    );
    b.blob([p[0], p[1], p[2] + height + 1.3], 0.8, 0.6, BLACK, 0.1);
  }
  let n = 0;
  for (let i = 0; i + 1 < posts.length; i++) {
    const a = posts[i];
    const c = posts[i + 1];
    const z = (t: number) => a[2] + height - sag * 4 * t * (1 - t);
    const point = (t: number): Vec => [
      a[0] + (c[0] - a[0]) * t,
      a[1] + (c[1] - a[1]) * t,
      z(t),
    ];
    const pieces = 6;
    for (let k = 0; k < pieces; k++) {
      b.prism(point(k / pieces), point((k + 1) / pieces), 0.15, 0.15, 3, BLACK);
    }
    const count = Math.max(
      1,
      Math.floor(Math.hypot(c[0] - a[0], c[1] - a[1]) / 11)
    );
    for (let k = 0; k < count; k++) {
      const p = point((k + 0.5) / count);
      const color = LANTERNS[n++ % LANTERNS.length];
      b.prism([p[0], p[1], p[2] - 1], p, 0.1, 0.1, 3, BLACK);
      b.prism(
        [p[0], p[1], p[2] - 1.4],
        [p[0], p[1], p[2] - 1],
        0.8,
        0.8,
        5,
        BLACK
      );
      b.blob([p[0], p[1], p[2] - 3], 1.5, 2, color, 0.08, true);
      b.prism(
        [p[0], p[1], p[2] - 5.2],
        [p[0], p[1], p[2] - 4.8],
        0.8,
        0.8,
        5,
        BLACK
      );
    }
  }
};

/** A vermilion torii: two pillars (along the rotation), two beams, the black top */
const torii: PropBuilder = (b, o, s, r) => {
  const f = direction(r);
  const side: Flat = [-f[1], f[0]];
  const half = 26 * s;
  const z = o[2];
  for (const k of [-1, 1]) {
    const foot: Vec = [o[0] + f[0] * half * k, o[1] + f[1] * half * k, z];
    b.prism(
      [foot[0], foot[1], z - 1],
      [foot[0], foot[1], z + 3 * s],
      2.7 * s,
      2.6 * s,
      8,
      BLACK
    );
    b.prism(
      [foot[0], foot[1], z + 3 * s],
      [foot[0], foot[1], z + 29 * s],
      2.1 * s,
      1.8 * s,
      8,
      VERMILION
    );
  }
  const along = (a: number, h: number): Vec => [
    o[0] + f[0] * a,
    o[1] + f[1] * a,
    z + h * s,
  ];
  // The tie beam, the plaque, the upper beam
  beam(
    b,
    along(-half - 6 * s, 23),
    along(half + 6 * s, 23),
    2 * s,
    2.2 * s,
    VERMILION
  );
  block(
    b,
    o,
    f,
    side,
    [-1.2 * s, 1.2 * s],
    [-0.8 * s, 0.8 * s],
    [z + 24 * s, z + 28 * s],
    VERMILION
  );
  block(
    b,
    o,
    f,
    side,
    [-2.4 * s, 2.4 * s],
    [-1.1 * s, 1.1 * s],
    [z + 24.6 * s, z + 27.6 * s],
    BLACK
  );
  beam(
    b,
    along(-half - 8 * s, 29),
    along(half + 8 * s, 29),
    2.4 * s,
    2 * s,
    VERMILION
  );
  // (the black top: its ends curving up)
  const end = half + 12 * s;
  const stations = 8;
  const lift = (a: number) => 2.6 * Math.pow(Math.abs(a) / end, 2.4);
  for (let i = 0; i < stations; i++) {
    const a0 = -end + (2 * end * i) / stations;
    const a1 = -end + (2 * end * (i + 1)) / stations;
    beam(
      b,
      along(a0, 31.2 + lift(a0)),
      along(a1, 31.2 + lift(a1)),
      3.4 * s,
      2.4 * s,
      BLACK,
      "#3a3234"
    );
  }
};

/**
 * The courtyard's wall: a stone base, white plaster, posts, a tiled cap (the drawn
 * style, 3f: the plaster and its dark band flush, the posts painted on, the hidden
 * undersides left out: no small ledge traced round them)
 */
const wall: PropBuilder = (b, o, _s, _r, model) => {
  const pts = (model.points ?? []).map(([x, y]): Vec => [x, -y, o[2]]);
  // (a box with no underside: its foot in the ground or on the piece below)
  const slab = (
    a: Vec,
    f: Flat,
    s: Flat,
    [a0, a1]: Flat,
    [q0, q1]: Flat,
    [z0, z1]: Flat,
    color: string,
    topColor = color
  ) => {
    const corners: Vec[] = [];
    for (const z of [z0, z1]) {
      corners.push(
        at(a, f, s, a0, q0, z),
        at(a, f, s, a1, q0, z),
        at(a, f, s, a1, q1, z),
        at(a, f, s, a0, q1, z)
      );
    }
    solid(b, corners, color, topColor);
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const c = pts[i + 1];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const f: Flat = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
    const s: Flat = [-f[1], f[0]];
    const z = a[2];
    const span: Flat = [-2.5, len + 2.5];
    slab(a, f, s, span, [-2, 2], [z - 1, z + 2.5], STONE_DARK, STONE);
    slab(a, f, s, span, [-1.5, 1.5], [z + 2.5, z + 10.6], PLASTER);
    slab(a, f, s, span, [-1.5, 1.5], [z + 10.6, z + 12], WOOD_DARK);
    // (posts: painted on both faces)
    const count = Math.max(1, Math.round(len / 18));
    for (let k = 0; k <= count; k++) {
      const p = (len * k) / count;
      for (const q of [-1.52, 1.52]) {
        face(
          b,
          [
            at(a, f, s, p - 0.7, q, z + 2.5),
            at(a, f, s, p + 0.7, q, z + 2.5),
            at(a, f, s, p + 0.7, q, z + 11),
            at(a, f, s, p - 0.7, q, z + 11),
          ],
          WOOD,
          at(a, f, s, p, 0, z + 6)
        );
      }
    }
    // The cap: two slopes of tiles, the ridge
    const center: Vec = at(a, f, s, len / 2, 0, z + 11);
    for (const k of [-1, 1]) {
      face(
        b,
        [
          at(a, f, s, span[0] - 0.8, 0, z + 15),
          at(a, f, s, span[1] + 0.8, 0, z + 15),
          at(a, f, s, span[1] + 0.8, 4.2 * k, z + 12.2),
          at(a, f, s, span[0] - 0.8, 4.2 * k, z + 12.2),
        ],
        k > 0 ? TILE : TILE_DARK,
        center
      );
    }
    slab(
      a,
      f,
      s,
      [span[0] - 0.8, span[1] + 0.8],
      [-0.8, 0.8],
      [z + 14.7, z + 15.7],
      TILE_DARK
    );
  }
};

/**
 * A bamboo fence: green poles side by side (the drawn style, 3f: one panel, a pole's
 * front, back and top each, its step up from the shorter one beside it — no crease
 * down each pole), two dark ties
 */
const bamboo: PropBuilder = (b, o, s, _r, model) => {
  const pts = (model.points ?? []).map(([x, y]): Vec => [x, -y, o[2]]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const c = pts[i + 1];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const f: Flat = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
    const side: Flat = [-f[1], f[0]];
    const count = Math.max(1, Math.round(len / 1.7));
    const step = len / count;
    const half = 0.7 * s;
    const z0 = a[2] - 1;
    const heights = Array.from({ length: count + 1 }, (_, k) => {
      const t = k / count;
      const x = a[0] + (c[0] - a[0]) * t;
      const y = a[1] + (c[1] - a[1]) * t;
      return a[2] + (7 + random(x, y, 1) * 1.4) * s;
    });
    const mid = (k: number): Vec => at(a, f, side, k * step, 0, z0 + 3);
    for (let k = 0; k <= count; k++) {
      const p0 = k * step - step / 2;
      const p1 = k * step + step / 2;
      const h = heights[k];
      const color = k % 2 ? "#8fae48" : "#7a9a3c";
      for (const q of [-half, half]) {
        face(
          b,
          [
            at(a, f, side, p0, q, z0),
            at(a, f, side, p1, q, z0),
            at(a, f, side, p1, q, h),
            at(a, f, side, p0, q, h),
          ],
          color,
          mid(k)
        );
      }
      face(
        b,
        [
          at(a, f, side, p0, -half, h),
          at(a, f, side, p1, -half, h),
          at(a, f, side, p1, half, h),
          at(a, f, side, p0, half, h),
        ],
        "#d8d088",
        at(a, f, side, k * step, 0, h - 1)
      );
      // (its side above its neighbour's top, or the panel's end)
      for (const [edge, other] of [
        [p0, k > 0 ? heights[k - 1] : z0],
        [p1, k < count ? heights[k + 1] : z0],
      ]) {
        if (other >= h) {
          continue;
        }
        face(
          b,
          [
            at(a, f, side, edge, -half, other),
            at(a, f, side, edge, half, other),
            at(a, f, side, edge, half, h),
            at(a, f, side, edge, -half, h),
          ],
          color,
          mid(k)
        );
      }
    }
    for (const h of [2.4, 5.4]) {
      beam(
        b,
        [a[0], a[1], a[2] + h * s],
        [c[0], c[1], c[2] + h * s],
        2.2 * s,
        0.6 * s,
        "#5a4426"
      );
    }
  }
};

/** The arched bridge: its deck over the hump, red sides and rails, posts in the pond */
const bridge: PropBuilder = (b, _o, _s, _r, model) => {
  const m = model as DojoModel;
  const pts = m.points ?? [];
  const tops = m.tops ?? [];
  const half = m.half ?? 16;
  const water = m.water ?? -4;
  const rails = m.rails ?? 1000;
  if (pts.length < 2) {
    return;
  }
  const first: Flat = [pts[0][0], -pts[0][1]];
  const last: Flat = [pts.at(-1)![0], -pts.at(-1)![1]];
  const total = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const f: Flat = [(last[0] - first[0]) / total, (last[1] - first[1]) / total];
  const s: Flat = [-f[1], f[0]];
  const mid = total / 2;
  const station = (i: number, q: number, dz = 0): Vec => [
    pts[i][0] + s[0] * q,
    -pts[i][1] + s[1] * q,
    tops[i] + 0.25 + dz,
  ];
  const along = (i: number) =>
    Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) - mid;
  const railQ = 14;
  for (let i = 0; i + 1 < pts.length; i++) {
    const j = i + 1;
    // The deck (planks), its red sides, its underside
    face(
      b,
      [
        station(i, -half),
        station(j, -half),
        station(j, half),
        station(i, half),
      ],
      i % 2 ? "#9a5a34" : "#86492a",
      [pts[i][0], -pts[i][1], tops[i] - 10]
    );
    for (const k of [-1, 1]) {
      face(
        b,
        [
          station(i, half * k),
          station(j, half * k),
          station(j, half * k, -2.4),
          station(i, half * k, -2.4),
        ],
        VERMILION,
        [pts[i][0], -pts[i][1], tops[i]]
      );
    }
    face(
      b,
      [
        station(i, -half, -2.4),
        station(j, -half, -2.4),
        station(j, half, -2.4),
        station(i, half, -2.4),
      ],
      VERMILION_DARK,
      null
    );
    // The rails (over the water)
    if (Math.abs(along(i)) <= rails && Math.abs(along(j)) <= rails) {
      for (const k of [-1, 1]) {
        for (const h of [3, 5.6]) {
          b.prism(
            station(i, railQ * k, h),
            station(j, railQ * k, h),
            h > 4 ? 0.55 : 0.4,
            h > 4 ? 0.55 : 0.4,
            4,
            VERMILION
          );
        }
      }
    }
  }
  for (let i = 0; i < pts.length; i++) {
    if (Math.abs(along(i)) > rails + 0.01) {
      continue;
    }
    const end =
      i === 0 ||
      i === pts.length - 1 ||
      Math.abs(along(i - 1)) > rails ||
      Math.abs(along(i + 1)) > rails;
    for (const k of [-1, 1]) {
      const foot = station(i, railQ * k);
      if (i % 2 === 0 || end) {
        b.prism(
          foot,
          [foot[0], foot[1], foot[2] + 6.4],
          0.8,
          0.8,
          4,
          VERMILION
        );
      }
      if (end) {
        b.blob([foot[0], foot[1], foot[2] + 7.2], 1.1, 1.4, GOLD, 0.1);
      }
    }
    // (posts down into the pond)
    if (i % 4 === 2 && tops[i] > 2) {
      for (const k of [-1, 1]) {
        const p = station(i, (half - 2.5) * k, -2.4);
        b.prism([p[0], p[1], water - 2], p, 1.3, 1.2, 6, VERMILION_DARK);
      }
    }
  }
};

/**
 * The wooden skirt of a raised part (stage, decks, ramps): planks from the ground to
 * its tops, posts, a beam along its top, its border (lacquered, then hinoki)
 */
const deck: PropBuilder = (b, _o, _s, _r, model) => {
  const m = model as DojoModel;
  const pts = m.points ?? [];
  const tops = m.tops ?? [];
  const inner = m.inner ?? [];
  const base = m.base ?? -1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const ta = tops[i] ?? 0;
    const tb = tops[i + 1] ?? ta;
    if (Math.max(ta, tb) <= base + 0.05) {
      continue;
    }
    const ia = inner[i];
    const ib = inner[i + 1];
    const middle: Vec =
      ia && ib
        ? [(ia[0] + ib[0]) / 2, -(ia[1] + ib[1]) / 2, Math.max(ta, tb) / 2]
        : [(ax + bx) / 2, -(ay + by) / 2 + 1, 0];
    face(
      b,
      [
        [ax, -ay, base],
        [bx, -by, base],
        [bx, -by, Math.max(base, tb)],
        [ax, -ay, Math.max(base, ta)],
      ],
      i % 2 ? WOOD : "#8a5a34",
      middle
    );
    // The beam along the top (out a little)
    if (ia && ib) {
      const ox = ((ax - ia[0]) / Math.hypot(ax - ia[0], ay - ia[1])) * 0.4;
      const oy = ((ay - ia[1]) / Math.hypot(ax - ia[0], ay - ia[1])) * 0.4;
      const pa = (z: number): Vec => [ax + ox, -(ay + oy), z];
      const pb = (z: number): Vec => [bx + ox, -(by + oy), z];
      const za = Math.max(base, ta - 1.6);
      const zb = Math.max(base, tb - 1.6);
      if (ta - za > 0.2 || tb - zb > 0.2) {
        face(b, [pa(za), pb(zb), pb(tb), pa(ta)], WOOD_DARK, middle);
      }
      if (i % 2 === 0 && ta > base + 1) {
        b.prism(
          [ax + ox * 1.5, -(ay + oy * 1.5), base],
          [ax + ox * 1.5, -(ay + oy * 1.5), ta + 0.3],
          1,
          1,
          4,
          WOOD_DARK
        );
      }
      // Its border: a lacquered rim, then hinoki (a ramp's: plain wood)
      const lift = 0.15;
      const k = 2.2 / Math.hypot(ax - ia[0], ay - ia[1]);
      const ra: Vec = [
        ax + (ia[0] - ax) * k,
        -(ay + (ia[1] - ay) * k),
        ta + lift,
      ];
      const rb: Vec = [
        bx + (ib[0] - bx) * k,
        -(by + (ib[1] - by) * k),
        tb + lift,
      ];
      const oa: Vec = [ax, -ay, ta + lift];
      const ob: Vec = [bx, -by, tb + lift];
      const na: Vec = [ia[0], -ia[1], ta + lift];
      const nb: Vec = [ib[0], -ib[1], tb + lift];
      const below: Vec = [middle[0], middle[1], Math.min(ta, tb) - 5];
      if (m.ramp) {
        face(b, [oa, ob, nb, na], "#a8743e", below);
      } else {
        face(b, [oa, ob, rb, ra], VERMILION, below);
        face(b, [ra, rb, nb, na], HINOKI, below);
      }
    }
  }
};

/**
 * A hall (the dojo, side halls): a stone base, white walls between dark posts, paper
 * doors at the front, a veranda, a curved tiled roof. A gate: on red pillars, open; a
 * bell pavilion: four posts, the bell
 */
const hall: PropBuilder = (b, o, sc, r, model) => {
  const m = model as DojoModel;
  const [width, depth] = m.size ?? [80, 50];
  const f = direction(r);
  const s: Flat = [-f[1], f[0]];
  const hw = width / 2;
  const hd = depth / 2;
  const z = o[2];
  const wallTop = z + (m.bell ? 14 : 17) * sc;
  block(
    b,
    o,
    f,
    s,
    [-hd - 2, hd + 2],
    [-hw - 2, hw + 2],
    [z - 1, z + 3],
    STONE_DARK,
    STONE
  );
  if (m.bell || m.gate) {
    // Pillars, beams, the bell or the doors
    const qs = m.bell ? [-hw + 3, hw - 3] : [-hw + 3, -hw / 3, hw / 3, hw - 3];
    for (const a of [-hd + 3, hd - 3]) {
      for (const q of qs) {
        const p = at(o, f, s, a, q, z + 3);
        b.prism(p, [p[0], p[1], wallTop], 1.6, 1.4, 6, VERMILION);
      }
      beam(
        b,
        at(o, f, s, a, -hw + 1, wallTop - 1.5),
        at(o, f, s, a, hw - 1, wallTop - 1.5),
        2,
        3,
        VERMILION
      );
    }
    for (const q of [-hw + 3, hw - 3]) {
      beam(
        b,
        at(o, f, s, -hd + 1, q, wallTop - 1.5),
        at(o, f, s, hd - 1, q, wallTop - 1.5),
        2,
        3,
        VERMILION
      );
    }
    if (m.bell) {
      const c = at(o, f, s, 0, 0, wallTop - 3);
      b.prism(
        [c[0], c[1], c[2] - 8],
        [c[0], c[1], c[2]],
        4.2,
        3.2,
        8,
        "#7a6a3a",
        "#5a4a2a"
      );
      b.blob([c[0], c[1], c[2]], 3.2, 1.6, "#6a5a30", 0.1);
    } else {
      block(
        b,
        o,
        f,
        s,
        [-1, 1],
        [-hw / 3 + 1, hw / 3 - 1],
        [z + 3, wallTop - 3],
        WOOD_DARK
      );
      for (const q of [-hw / 6, hw / 6]) {
        b.blob(at(o, f, s, 1.2, q, z + 10), 0.8, 0.8, GOLD, 0.1);
      }
      for (const q of [-hw + 3, hw - 3]) {
        block(
          b,
          o,
          f,
          s,
          [-hd + 4, hd - 4],
          [q - 1.2, q + 1.2],
          [z + 3, wallTop - 3],
          PLASTER
        );
      }
    }
  } else {
    block(b, o, f, s, [-hd, hd], [-hw, hw], [z + 3, wallTop], PLASTER);
    block(
      b,
      o,
      f,
      s,
      [-hd - 0.3, hd + 0.3],
      [-hw - 0.3, hw + 0.3],
      [wallTop - 2.5, wallTop],
      WOOD_DARK
    );
    block(
      b,
      o,
      f,
      s,
      [-hd - 0.3, hd + 0.3],
      [-hw - 0.3, hw + 0.3],
      [z + 3, z + 4.5],
      WOOD_DARK
    );
    // Posts all round, paper doors between the front ones
    const bays = Math.max(2, Math.round(width / 16));
    for (let k = 0; k <= bays; k++) {
      const q = -hw + (width * k) / bays;
      for (const a of [-hd, hd]) {
        block(
          b,
          o,
          f,
          s,
          [a - 0.8, a + 0.8],
          [q - 0.9, q + 0.9],
          [z + 3, wallTop],
          WOOD_DARK
        );
      }
      if (k < bays) {
        const q1 = q + width / bays;
        const e = 0.4;
        face(
          b,
          [
            at(o, f, s, hd + e, q + 1.4, z + 5),
            at(o, f, s, hd + e, q1 - 1.4, z + 5),
            at(o, f, s, hd + e, q1 - 1.4, wallTop - 3),
            at(o, f, s, hd + e, q + 1.4, wallTop - 3),
          ],
          PAPER,
          o
        );
        // (the doors' frames: a cross of dark bars)
        const qm = (q + q1) / 2;
        block(
          b,
          o,
          f,
          s,
          [hd + 0.2, hd + 0.7],
          [qm - 0.3, qm + 0.3],
          [z + 5, wallTop - 3],
          WOOD_DARK
        );
        block(
          b,
          o,
          f,
          s,
          [hd + 0.2, hd + 0.7],
          [q + 1.4, q1 - 1.4],
          [z + 10, z + 10.6],
          WOOD_DARK
        );
      }
    }
    const sideBays = Math.max(1, Math.round(depth / 16));
    for (let k = 0; k < sideBays; k++) {
      const a = -hd + (depth * (k + 0.5)) / sideBays;
      for (const q of [-hw, hw]) {
        block(
          b,
          o,
          f,
          s,
          [a - 0.8, a + 0.8],
          [q - 0.9, q + 0.9],
          [z + 3, wallTop],
          WOOD_DARK
        );
      }
    }
    // The veranda and its steps, hanging lanterns
    block(b, o, f, s, [hd, hd + 7], [-hw, hw], [z + 3, z + 4.2], HINOKI);
    block(b, o, f, s, [hd + 7, hd + 10], [-10, 10], [z + 1, z + 2.6], HINOKI);
    for (const q of [-hw + 8, hw - 8]) {
      const p = at(o, f, s, hd + 5, q, wallTop - 1);
      b.blob([p[0], p[1], p[2] - 2], 1.5, 2.2, LANTERNS[0], 0.08, true);
    }
  }
  roof(b, o, f, s, hw + 8, hd + 8, wallTop, Math.min(hd + 8, 20) * 0.75 + 4, 3);
};

/** A five-storied pagoda: red tiers, curved roofs, a golden spire */
const pagoda: PropBuilder = (b, o, s, r) => {
  const f = direction(r);
  const side: Flat = [-f[1], f[0]];
  const z0 = o[2];
  block(
    b,
    o,
    f,
    side,
    [-20 * s, 20 * s],
    [-20 * s, 20 * s],
    [z0 - 1, z0 + 4 * s],
    STONE_DARK,
    STONE
  );
  let z = z0 + 4 * s;
  for (let k = 0; k < 5; k++) {
    const half = (11 - 1.3 * k) * s;
    const h = (k === 0 ? 11 : 8) * s;
    block(
      b,
      o,
      f,
      side,
      [-half, half],
      [-half, half],
      [z, z + h],
      VERMILION,
      VERMILION_DARK
    );
    // (a white band, dark windows on each side)
    block(
      b,
      o,
      f,
      side,
      [-half - 0.2, half + 0.2],
      [-half - 0.2, half + 0.2],
      [z + h * 0.55, z + h * 0.8],
      PLASTER
    );
    for (const [a, q] of [
      [half + 0.3, 0],
      [-half - 0.3, 0],
      [0, half + 0.3],
      [0, -half - 0.3],
    ]) {
      block(
        b,
        o,
        f,
        side,
        [a - 1.2, a + 1.2],
        [q - 1.2, q + 1.2],
        [z + 1, z + h * 0.5],
        BLACK
      );
    }
    z += h;
    const eave = half + 8 * s;
    roof(b, o, f, side, eave, eave, z, 4.5 * s, 2.4 * s);
    z += 2.2 * s;
  }
  // The spire, its rings, the jewel on top
  const top = z + 24 * s;
  b.prism([o[0], o[1], z], [o[0], o[1], top], 0.9 * s, 0.6 * s, 6, "#b89a4a");
  for (let k = 0; k < 9; k++) {
    const zz = z + (5 + k * 1.8) * s;
    b.prism(
      [o[0], o[1], zz],
      [o[0], o[1], zz + 0.6 * s],
      2.2 * s,
      2.2 * s,
      8,
      GOLD
    );
  }
  b.blob([o[0], o[1], top + 1], 1.6 * s, 2 * s, GOLD, 0.1);
};

export const DOJO_PROPS: Record<string, PropBuilder> = {
  "dojo-sakura": sakura,
  "dojo-toro": toro,
  "dojo-lanterns": lanterns,
  "dojo-torii": torii,
  "dojo-wall": wall,
  "dojo-bamboo": bamboo,
  "dojo-bridge": bridge,
  "dojo-deck": deck,
  "dojo-hall": hall,
  "dojo-pagoda": pagoda,
};
