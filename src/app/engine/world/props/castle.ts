import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * Dédale Ninja's props (a Japanese-style castle at dusk): the floors' faces (white
 * walls, dark timbers, lit windows, tiled roof skirts with turned-up corners), the
 * parapets, the covered gallery over the stairs and the corridor (dark inside, paper
 * lanterns), the gates, the keep's pavilion on the summit, the chute's red rails,
 * banners, cherry trees, pines and stone lanterns. Map coordinates in `points` (y
 * down), heights in world units.
 */

const PLASTER = "#e8e2d4";
const PLASTER_SHADE = "#d6cebe";
const TIMBER = "#3a2a22";
const TIMBER_LIGHT = "#56402e";
const TILE = "#56627e";
const TILE_DARK = "#424c66";
const TILE_UNDER = "#2e2a2c";
const WINDOW = "#2a2220";
const WINDOW_LIT = "#ffc87a";
const LACQUER = "#b8322a";
const LACQUER_DARK = "#8a2420";
const GOLD = "#e8b84a";
const STONE = "#8c8880";
const STONE_DARK = "#6e6a64";
/** Inside the gallery (dark: its lanterns light it) */
const INSIDE = "#4a3e36";
const INSIDE_DARK = "#3a3029";
const CEILING = "#2e2520";
const PAPER = "#ffb070";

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

/** A flat quad (two triangles) */
function quad(
  b: LowPolyBuilder,
  p: [Vec, Vec, Vec, Vec],
  color: string,
  twoSided = true,
  bright = false
) {
  b.tri(p[0], p[1], p[2], color, twoSided, bright);
  b.tri(p[0], p[2], p[3], color, twoSided, bright);
}

/** World point of a map point at height z */
function w(p: [number, number], z: number): Vec {
  return [p[0], -p[1], z];
}

/**
 * A vertical quad from map point p to q, from z0 to z1, its face toward `out` (world
 * x, y: the sun lights it right), pushed out by `lift`
 */
function wall(
  b: LowPolyBuilder,
  p: [number, number],
  q: [number, number],
  z0: number,
  z1: number,
  out: [number, number],
  color: string,
  lift = 0,
  bright = false
) {
  const a: Vec = [p[0] + out[0] * lift, -p[1] + out[1] * lift, z0];
  const c: Vec = [q[0] + out[0] * lift, -q[1] + out[1] * lift, z0];
  const ux = c[0] - a[0];
  const uy = c[1] - a[1];
  // (u × z points right of u: the face's side)
  const facing = uy * out[0] - ux * out[1] > 0;
  const corners: [Vec, Vec, Vec, Vec] = [
    a,
    c,
    [c[0], c[1], z1],
    [a[0], a[1], z1],
  ];
  if (!facing) {
    corners.reverse();
  }
  quad(b, corners, color, false, bright);
}

/** The unit world vector from the model's middle out through the segment p-q */
function outward(
  model: LowPolyModel,
  p: [number, number],
  q: [number, number]
): [number, number] {
  const dx = q[0] - p[0];
  const dy = -(q[1] - p[1]);
  const length = Math.hypot(dx, dy) || 1;
  let nx = dy / length;
  let ny = -dx / length;
  const mx = (p[0] + q[0]) / 2 - model.x;
  const my = -((p[1] + q[1]) / 2 - model.y);
  if (nx * mx + ny * my < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [nx, ny];
}

/**
 * A tiled roof skirt along the segments of `points` (map), its upper edge `inner`
 * map pixels in from the line at z1, its eave `outer` out at z0, the corners turned up
 */
function skirt(
  b: LowPolyBuilder,
  model: LowPolyModel,
  points: [number, number][],
  z1: number,
  z0: number,
  inner: number,
  outer: number,
  turn: number,
  closed: boolean
) {
  const segments = points.length - 1;
  for (let i = 0; i < segments; i++) {
    const p = points[i];
    const q = points[i + 1];
    const [nx, ny] = outward(model, p, q);
    const dx = q[0] - p[0];
    const dy = -(q[1] - p[1]);
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    // (the ends: turned up at the castle's corners, not where the road cuts it)
    const cornerStart = closed || i > 0;
    const cornerEnd = closed || i < segments - 1;
    const ext = (corner: boolean) => (corner ? outer : 0);
    const a: Vec = [p[0] - nx * inner, -p[1] - ny * inner, z1];
    const c: Vec = [q[0] - nx * inner, -q[1] - ny * inner, z1];
    const pa: Vec = [
      p[0] + nx * outer - ux * ext(cornerStart),
      -p[1] + ny * outer - uy * ext(cornerStart),
      z0 + (cornerStart ? turn : 0),
    ];
    const pc: Vec = [
      q[0] + nx * outer + ux * ext(cornerEnd),
      -q[1] + ny * outer + uy * ext(cornerEnd),
      z0 + (cornerEnd ? turn : 0),
    ];
    // The tiles (rows of light and dark), their underside dark
    const rows = Math.max(2, Math.round(length / 10));
    for (let k = 0; k < rows; k++) {
      const t0 = k / rows;
      const t1 = (k + 1) / rows;
      const lerp = (m: Vec, n: Vec, t: number): Vec => [
        m[0] + (n[0] - m[0]) * t,
        m[1] + (n[1] - m[1]) * t,
        m[2] + (n[2] - m[2]) * t,
      ];
      quad(
        b,
        [lerp(a, c, t0), lerp(pa, pc, t0), lerp(pa, pc, t1), lerp(a, c, t1)],
        k % 2 ? TILE : TILE_DARK,
        true
      );
    }
    quad(
      b,
      [
        [pa[0], pa[1], pa[2] - 0.8],
        [pc[0], pc[1], pc[2] - 0.8],
        [c[0], c[1], c[2] - 1.5],
        [a[0], a[1], a[2] - 1.5],
      ],
      TILE_UNDER,
      true
    );
    // The eave's white edge, the ridge cap
    b.prism(
      [pa[0], pa[1], pa[2] + 0.2],
      [pc[0], pc[1], pc[2] + 0.2],
      0.5,
      0.5,
      4,
      PLASTER_SHADE
    );
    b.prism(
      [a[0], a[1], a[2] + 0.4],
      [c[0], c[1], c[2] + 0.4],
      0.9,
      0.9,
      4,
      TILE_DARK
    );
  }
}

/**
 * A floor's face (`points`: its foot, map; `tops`: [floor below, wall top]): a white
 * wall with dark timbers and windows (some lit), its tiled skirt above, the corners
 * turned up
 */
const face: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  if (points.length < 2) {
    return;
  }
  const random = seeded(model);
  const z0 = (model.tops?.[0] ?? 0) - 3;
  const z1 = model.tops?.[1] ?? z0 + 20;
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i];
    const q = points[i + 1];
    const out = outward(model, p, q);
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    wall(b, p, q, z0, z1, out, PLASTER);
    // Timber: a band at the foot and under the roof, posts, windows between
    wall(b, p, q, z0, z0 + 5, out, TIMBER, 0.15);
    wall(b, p, q, z1 - 2.2, z1, out, TIMBER, 0.15);
    const bays = Math.max(1, Math.round(length / 16));
    for (let k = 0; k <= bays; k++) {
      const t = k / bays;
      const x = p[0] + (q[0] - p[0]) * t;
      const y = p[1] + (q[1] - p[1]) * t;
      const ux = (q[0] - p[0]) / (length || 1);
      const uy = (q[1] - p[1]) / (length || 1);
      wall(
        b,
        [x - ux * 0.9, y - uy * 0.9],
        [x + ux * 0.9, y + uy * 0.9],
        z0 + 5,
        z1 - 2,
        out,
        TIMBER_LIGHT,
        0.2
      );
      if (k < bays && k % 2 === 0) {
        const mx = x + ux * (length / bays / 2);
        const my = y + uy * (length / bays / 2);
        const lit = random() < 0.35;
        wall(
          b,
          [mx - ux * 3.5, my - uy * 3.5],
          [mx + ux * 3.5, my + uy * 3.5],
          z0 + 9,
          z0 + 14,
          out,
          lit ? WINDOW_LIT : WINDOW,
          0.25,
          lit
        );
      }
    }
  }
  const closed =
    points.length > 2 &&
    points[0][0] === points.at(-1)?.[0] &&
    points[0][1] === points.at(-1)?.[1];
  skirt(b, model, points, z1 + 3.5, z1 - 1.2, 4, 8, 3.5, closed);
};

/** A low white parapet along the points, its tiled cap, loopholes outside */
const parapet: PropBuilder = (b, _o, s, _r, model) => {
  const points = model.points ?? [];
  const height = 5.5 * s;
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i];
    const q = points[i + 1];
    const out = outward(model, p, q);
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const steps = Math.max(1, Math.round(length / 12));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps;
      const t1 = (k + 1) / steps;
      const a: [number, number] = [
        p[0] + (q[0] - p[0]) * t0,
        p[1] + (q[1] - p[1]) * t0,
      ];
      const c: [number, number] = [
        p[0] + (q[0] - p[0]) * t1,
        p[1] + (q[1] - p[1]) * t1,
      ];
      const ga = b.heightAt(a[0], a[1]);
      const gc = b.heightAt(c[0], c[1]);
      const g = Math.min(ga, gc) - 2;
      const top = Math.max(ga, gc) + height;
      const offset = (m: [number, number], d: number): [number, number] => [
        m[0] + out[0] * d,
        m[1] - out[1] * d,
      ];
      wall(b, offset(a, 1.2), offset(c, 1.2), g, top, out, PLASTER);
      wall(
        b,
        offset(a, -1.2),
        offset(c, -1.2),
        g,
        top,
        [-out[0], -out[1]],
        PLASTER_SHADE
      );
      // The cap: tiles over both sides
      quad(
        b,
        [
          w(offset(a, -2), top),
          w(offset(c, -2), top),
          w(offset(c, 0), top + 1.4),
          w(offset(a, 0), top + 1.4),
        ],
        TILE_DARK
      );
      quad(
        b,
        [
          w(offset(a, 0), top + 1.4),
          w(offset(c, 0), top + 1.4),
          w(offset(c, 2), top),
          w(offset(a, 2), top),
        ],
        TILE
      );
      // A loophole (triangle, square in turn) outside
      const m: [number, number] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const mm = offset(m, 1.3);
      const z = g + 2 + height * 0.45;
      if (k % 2) {
        b.tri(
          [mm[0] - 0.9, -mm[1], z],
          [mm[0] + 0.9, -mm[1], z],
          [mm[0], -mm[1], z + 1.6],
          WINDOW,
          true
        );
      } else {
        b.box([mm[0], -mm[1], z], 1.4, 1.4, 1.4, 0, WINDOW);
      }
    }
  }
};

/**
 * The covered gallery over the stairs and the corridor (`points`: its axis, map),
 * walls at ± `scale` × 44, its ceiling `tops[0]` above the floor. Inside: dark
 * plaster, timber posts, beams, paper lanterns (bright); outside: white walls, a tiled
 * roof with its ridge.
 */
const gallery: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  if (points.length < 2) {
    return;
  }
  const half = 44 * (model.scale ?? 1);
  const h = model.tops?.[0] ?? 26;
  const rib = points.map(([x, y], i) => {
    const [px, py] = points[Math.max(0, i - 1)];
    const [nx, ny] = points[Math.min(points.length - 1, i + 1)];
    const dx = nx - px;
    const dy = -(ny - py);
    const length = Math.hypot(dx, dy) || 1;
    return {
      x,
      y: -y,
      along: [dx / length, dy / length] as [number, number],
      left: [-dy / length, dx / length] as [number, number],
    };
  });
  const ground = rib.map((p) => b.heightAt(p.x, -p.y));
  const at = (i: number, lateral: number, dz: number): Vec => [
    rib[i].x + rib[i].left[0] * lateral,
    rib[i].y + rib[i].left[1] * lateral,
    ground[i] + dz,
  ];
  for (let i = 0; i + 1 < rib.length; i++) {
    const j = i + 1;
    // The ceiling (boards, beams across), the roof over it
    quad(
      b,
      [at(i, -half, h), at(j, -half, h), at(j, half, h), at(i, half, h)],
      i % 2 ? CEILING : INSIDE_DARK
    );
    for (const side of [-1, 1]) {
      // Inside: dark plaster over a timber skirting; outside: white
      quad(
        b,
        [
          at(i, side * half, -3),
          at(j, side * half, -3),
          at(j, side * half, h),
          at(i, side * half, h),
        ],
        i % 2 ? INSIDE : INSIDE_DARK
      );
      quad(
        b,
        [
          at(i, side * (half - 0.2), -1),
          at(j, side * (half - 0.2), -1),
          at(j, side * (half - 0.2), 5),
          at(i, side * (half - 0.2), 5),
        ],
        TIMBER
      );
      quad(
        b,
        [
          at(i, side * (half + 1.5), h - 6),
          at(j, side * (half + 1.5), h - 6),
          at(j, side * (half + 1.5), h + 1),
          at(i, side * (half + 1.5), h + 1),
        ],
        PLASTER
      );
      // The roof: from the eave out over the walls up to the ridge
      quad(
        b,
        [
          at(i, side * (half + 7), h - 1),
          at(j, side * (half + 7), h - 1),
          at(j, 0, h + 9),
          at(i, 0, h + 9),
        ],
        i % 2 ? TILE : TILE_DARK
      );
      quad(
        b,
        [
          at(i, side * (half + 7), h - 1.6),
          at(j, side * (half + 7), h - 1.6),
          at(j, side * (half + 1.5), h - 0.5),
          at(i, side * (half + 1.5), h - 0.5),
        ],
        TILE_UNDER
      );
    }
    b.prism(at(i, 0, h + 9.4), at(j, 0, h + 9.4), 1, 1, 4, TILE_DARK);
    // A post on each wall and a beam across every other bay; lanterns in turn
    if (i % 2 === 1) {
      for (const side of [-1, 1]) {
        b.prism(
          at(i, side * (half - 1), -1),
          at(i, side * (half - 1), h - 0.5),
          1.1,
          1.1,
          4,
          TIMBER,
          TIMBER_LIGHT
        );
      }
      b.prism(
        at(i, -(half - 1), h - 1.2),
        at(i, half - 1, h - 1.2),
        1,
        1,
        4,
        TIMBER_LIGHT
      );
    } else {
      const side = (i / 2) % 2 ? 1 : -1;
      const lantern = at(i, side * (half * 0.45), h - 6);
      b.prism(
        [lantern[0], lantern[1], lantern[2] + 2],
        [lantern[0], lantern[1], ground[i] + h],
        0.15,
        0.15,
        3,
        TIMBER
      );
      b.prism(
        [lantern[0], lantern[1], lantern[2] - 2],
        [lantern[0], lantern[1], lantern[2] + 2],
        1.4,
        1.4,
        6,
        PAPER
      );
      b.blob(lantern, 1.6, 2.4, PAPER, 0, true);
    }
  }
  // The portals: a timber frame and a gable
  for (const [i, out] of [
    [0, -1],
    [rib.length - 1, 1],
  ]) {
    const p = rib[i];
    const step = (lateral: number, dz: number, ahead = 0): Vec => {
      const v = at(i, lateral, dz);
      return [
        v[0] + p.along[0] * ahead * out,
        v[1] + p.along[1] * ahead * out,
        v[2],
      ];
    };
    for (const side of [-1, 1]) {
      b.prism(
        step(side * (half - 0.5), -2, 0.5),
        step(side * (half - 0.5), h + 1, 0.5),
        1.8,
        1.8,
        4,
        TIMBER,
        TIMBER_LIGHT
      );
    }
    b.prism(
      step(-half - 3, h, 0.5),
      step(half + 3, h, 0.5),
      1.6,
      1.6,
      4,
      TIMBER_LIGHT
    );
    // (the gable: white, its two tiled slopes come down past the walls)
    quad(
      b,
      [
        step(-half - 1, h, 0.2),
        step(half + 1, h, 0.2),
        step(0, h + 9, 0.2),
        step(0, h + 9, 0.2),
      ],
      PLASTER
    );
    for (const side of [-1, 1]) {
      quad(
        b,
        [
          step(side * (half + 7), h - 1, 3),
          step(0, h + 9.5, 3),
          step(0, h + 9.5, -6),
          step(side * (half + 7), h - 1, -6),
        ],
        TILE
      );
    }
  }
};

/**
 * A gate over the road from (x, y) to `points[0]`: two heavy posts, two tie beams, a
 * tiled roof with turned-up ends
 */
const gate: PropBuilder = (b, o, s, _r, model) => {
  const [fx, fy] = model.points?.[0] ?? [model.x + 60, model.y];
  const a: Vec = o;
  const c: Vec = [fx, -fy, b.heightAt(fx, fy)];
  const top = Math.max(a[2], c[2]) + 24 * s;
  const span = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
  const ux = (c[0] - a[0]) / span;
  const uy = (c[1] - a[1]) / span;
  // (across the gate: along the road)
  const nx = -uy;
  const ny = ux;
  for (const foot of [a, c]) {
    b.prism(
      [foot[0], foot[1], foot[2] - 2],
      [foot[0], foot[1], top + 1],
      2.4 * s,
      2.2 * s,
      6,
      TIMBER,
      TIMBER_LIGHT
    );
    b.box([foot[0], foot[1], foot[2] - 1], 6 * s, 6 * s, 3, 0, STONE);
    // Iron studs, a gold cap
    b.blob([foot[0], foot[1], top + 1.5], 2.6 * s, 1.2 * s, GOLD, 0.1);
  }
  const beam = (z: number, over: number, radius: number, color: string) =>
    b.prism(
      [a[0] - ux * over, a[1] - uy * over, z],
      [c[0] + ux * over, c[1] + uy * over, z],
      radius,
      radius,
      4,
      color
    );
  beam(top - 5, 3, 1.4 * s, TIMBER_LIGHT);
  beam(top - 0.5, 5, 1.6 * s, TIMBER);
  // A board in the middle (dark, gold edge)
  const m: Vec = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, top - 3];
  b.box([m[0], m[1], m[2] - 1.5], 8 * s, 1.2, 4 * s, Math.atan2(uy, ux), GOLD);
  b.box(
    [m[0] + nx * 0.4, m[1] + ny * 0.4, m[2] - 1],
    6.5 * s,
    1.4,
    3 * s,
    Math.atan2(uy, ux),
    TIMBER
  );
  // The roof
  const over = 9 * s;
  const deep = 8 * s;
  const eave = top + 1.5;
  const ridge = top + 8 * s;
  const corner = (along: number, across: number, z: number): Vec => [
    a[0] + ux * along + nx * across,
    a[1] + uy * along + ny * across,
    z,
  ];
  for (const side of [-1, 1]) {
    quad(
      b,
      [
        corner(-over, side * deep, eave + 3 * s),
        corner(span + over, side * deep, eave + 3 * s),
        corner(span + over * 0.6, 0, ridge),
        corner(-over * 0.6, 0, ridge),
      ],
      side > 0 ? TILE : TILE_DARK
    );
  }
  for (const end of [-over * 0.6, span + over * 0.6]) {
    const sign = end < 0 ? -1 : 1;
    b.tri(
      corner(end + sign * over * 0.4, -deep, eave + 3 * s),
      corner(end + sign * over * 0.4, deep, eave + 3 * s),
      corner(end, 0, ridge),
      TILE_DARK,
      true
    );
  }
  b.prism(
    corner(-over * 0.6, 0, ridge + 0.5),
    corner(span + over * 0.6, 0, ridge + 0.5),
    1.1,
    1.1,
    4,
    TILE_DARK
  );
  for (const end of [-over * 0.6, span + over * 0.6]) {
    b.blob(corner(end, 0, ridge + 1.8), 1.5, 2, GOLD, 0.1);
  }
};

/**
 * A hipped roof: its eave a rectangle (half sizes + overhang) at z0, rising to a
 * ridge at z1, the corners turned up
 */
function hipRoof(
  b: LowPolyBuilder,
  c: Vec,
  hx: number,
  hy: number,
  z0: number,
  z1: number,
  turn: number
) {
  const eave = (sx: number, sy: number): Vec => [
    c[0] + sx * (hx + 1.5),
    c[1] + sy * (hy + 1.5),
    z0 + turn,
  ];
  const mid = (sx: number, sy: number): Vec => [
    c[0] + sx * hx * 0.92,
    c[1] + sy * hy * 0.92,
    z0,
  ];
  const ridge = Math.max(0, hx - hy) * 0.6;
  const top = (sx: number): Vec => [c[0] + sx * ridge, c[1], z1];
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = corners[k];
    const [bx, by] = corners[(k + 1) % 4];
    const ma = mid(ax, ay);
    const mb = mid(bx, by);
    const edge: Vec = [(ma[0] + mb[0]) / 2, (ma[1] + mb[1]) / 2, z0 - 0.5];
    const ta = top(ax);
    const tb = top(bx);
    const color = k % 2 ? TILE : TILE_DARK;
    // (each side: from its turned-up corners down to its middle, up to the ridge)
    b.tri(eave(ax, ay), edge, ta, color, true);
    b.tri(edge, eave(bx, by), tb, color, true);
    b.tri(edge, tb, ta, color, true);
    b.tri(eave(ax, ay), eave(bx, by), edge, TILE_UNDER, true);
  }
  b.prism(top(-1), top(1), 1, 1, 4, TILE_DARK);
}

/**
 * The keep's pavilion on the summit: a stone platform, two floors of white walls
 * (timbers, lit windows), a hipped roof over each, gold fish-tail ornaments at the
 * ridge's ends
 */
const keep: PropBuilder = (b, o, s) => {
  const ground = o[2];
  b.box([o[0], o[1], ground - 4], 92 * s, 92 * s, 7, 0, STONE_DARK);
  b.box([o[0], o[1], ground + 2.9], 88 * s, 88 * s, 0.4, 0, STONE);
  const storeys: [number, number, number][] = [
    // half size, height, roof rise
    [34 * s, 18 * s, 14 * s],
    [22 * s, 14 * s, 12 * s],
  ];
  let z = ground + 3;
  for (const [index, [hx, height, rise]] of storeys.entries()) {
    const corners: [number, number][] = [
      [o[0] - hx, -o[1] - hx],
      [o[0] + hx, -o[1] - hx],
      [o[0] + hx, -o[1] + hx],
      [o[0] - hx, -o[1] + hx],
    ];
    const model: LowPolyModel = { type: "", x: o[0], y: -o[1] };
    for (let k = 0; k < 4; k++) {
      const p = corners[k];
      const q = corners[(k + 1) % 4];
      const out = outward(model, p, q);
      wall(b, p, q, z, z + height, out, PLASTER);
      wall(b, p, q, z, z + 3, out, TIMBER, 0.2);
      wall(b, p, q, z + height - 2, z + height, out, TIMBER, 0.2);
      const bays = 4;
      for (let n = 0; n < bays; n++) {
        const t = (n + 0.5) / bays;
        const x = p[0] + (q[0] - p[0]) * t;
        const y = p[1] + (q[1] - p[1]) * t;
        const ux = (q[0] - p[0]) / (2 * hx);
        const uy = (q[1] - p[1]) / (2 * hx);
        wall(
          b,
          [x - ux * 2.6, y - uy * 2.6],
          [x + ux * 2.6, y + uy * 2.6],
          z + height * 0.42,
          z + height * 0.72,
          out,
          (n + k + index) % 3 ? WINDOW_LIT : WINDOW,
          0.25,
          (n + k + index) % 3 !== 0
        );
      }
    }
    z += height;
    hipRoof(b, [o[0], o[1], z], hx + 8 * s, hx + 8 * s, z - 1, z + rise, 4 * s);
    z += rise * 0.55;
  }
  // The ridge's gold ornaments
  for (const side of [-1, 1]) {
    const tip: Vec = [o[0] + side * 6 * s, o[1], z + 12 * s * 0.45 + 0.5];
    b.prism(tip, [tip[0], tip[1], tip[2] + 4 * s], 1.2 * s, 0.5 * s, 4, GOLD);
  }
};

/** The chute's rails: red lacquered posts and rails, a timber skirt down to the ground */
const rail: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  const tops = model.tops ?? [];
  const posts: Vec[] = points.map(([x, y], i) => [
    x,
    -y,
    tops[i] ?? b.heightAt(x, y),
  ]);
  for (const [i, p] of posts.entries()) {
    b.prism(
      [p[0], p[1], p[2] - 1],
      [p[0], p[1], p[2] + 6],
      0.7,
      0.6,
      4,
      LACQUER_DARK,
      GOLD
    );
    if (i + 1 < posts.length) {
      const q = posts[i + 1];
      for (const z of [2.6, 5.6]) {
        b.prism(
          [p[0], p[1], p[2] + z],
          [q[0], q[1], q[2] + z],
          0.5,
          0.5,
          4,
          LACQUER
        );
      }
      // The skirt down to the ground
      const ga = b.heightAt(points[i][0], points[i][1]);
      const gb = b.heightAt(points[i + 1][0], points[i + 1][1]);
      quad(
        b,
        [
          [p[0], p[1], Math.min(ga, p[2]) - 3],
          [q[0], q[1], Math.min(gb, q[2]) - 3],
          [q[0], q[1], q[2] + 0.2],
          [p[0], p[1], p[2] + 0.2],
        ],
        i % 2 ? TIMBER : TIMBER_LIGHT
      );
    }
  }
};

/** A tall banner (nobori) on its pole: a cloth of `color`, a dark emblem */
const nobori: PropBuilder = (b, o, s, _r, model) => {
  const height = 20 * s;
  b.prism(
    [o[0], o[1], o[2] - 1],
    [o[0], o[1], o[2] + height],
    0.35 * s,
    0.3 * s,
    4,
    TIMBER
  );
  b.prism(
    [o[0], o[1], o[2] + height - 0.6],
    [o[0] + 4.5 * s, o[1], o[2] + height - 0.6],
    0.25 * s,
    0.25 * s,
    3,
    TIMBER
  );
  const color = model.color ?? LACQUER;
  quad(
    b,
    [
      [o[0] + 0.4, o[1], o[2] + height - 13 * s],
      [o[0] + 4.5 * s, o[1], o[2] + height - 13 * s],
      [o[0] + 4.5 * s, o[1], o[2] + height - 1],
      [o[0] + 0.4, o[1], o[2] + height - 1],
    ],
    color
  );
  const emblem = color === "#f0e8d8" ? LACQUER : PLASTER;
  const mx = o[0] + 2.45 * s;
  const mz = o[2] + height - 5 * s;
  b.tri(
    [mx - 1.3 * s, o[1] - 0.1, mz],
    [mx, o[1] - 0.1, mz + 1.6 * s],
    [mx + 1.3 * s, o[1] - 0.1, mz],
    emblem,
    true
  );
  b.tri(
    [mx - 1.3 * s, o[1] - 0.1, mz],
    [mx + 1.3 * s, o[1] - 0.1, mz],
    [mx, o[1] - 0.1, mz - 1.6 * s],
    emblem,
    true
  );
};

/** A cherry tree in bloom: a leaning dark trunk, pink puffs */
const sakura: PropBuilder = (b, o, s, r, model) => {
  const random = seeded(model);
  const lean = 3 * s;
  const top: Vec = [
    o[0] + Math.cos(r) * lean,
    o[1] + Math.sin(r) * lean,
    o[2] + 11 * s,
  ];
  b.prism(
    [o[0], o[1], o[2] - 1],
    top,
    1.3 * s,
    0.8 * s,
    5,
    "#4a3028",
    "#3a2420"
  );
  const pinks = ["#f6c0d0", "#eca4bc", "#fad6e0", "#e590ac"];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + random();
    const out = i === 0 ? 0 : 5 * s;
    b.blob(
      [
        top[0] + Math.cos(a) * out,
        top[1] + Math.sin(a) * out,
        top[2] + (i === 0 ? 3 : 1) * s,
      ],
      (5 + random() * 2) * s,
      (3.6 + random()) * s,
      pinks[i % pinks.length],
      0.3
    );
  }
};

/** A pine: a twisted trunk, flat dark tiers of needles */
const pine: PropBuilder = (b, o, s, _r, model) => {
  const random = seeded(model);
  const height = 16 * s;
  b.prism(
    [o[0], o[1], o[2] - 1],
    [o[0] + 1.5 * s, o[1], o[2] + height],
    1.2 * s,
    0.6 * s,
    5,
    "#4a3a30"
  );
  for (let i = 0; i < 3; i++) {
    const t = 0.45 + i * 0.25;
    const a = random() * Math.PI * 2;
    b.blob(
      [
        o[0] + Math.cos(a) * 2 * s + 1.5 * s * t,
        o[1] + Math.sin(a) * 2 * s,
        o[2] + height * t,
      ],
      (7 - i * 1.6) * s,
      1.8 * s,
      i % 2 ? "#2f5a3a" : "#28503a",
      0.25
    );
  }
};

/** A stone lantern (tōrō): its foot, post, lit firebox, a curved cap */
const toro: PropBuilder = (b, o, s) => {
  b.prism(
    [o[0], o[1], o[2] - 1],
    [o[0], o[1], o[2] + 1.5 * s],
    2.6 * s,
    2.2 * s,
    6,
    STONE_DARK
  );
  b.prism(
    [o[0], o[1], o[2] + 1.5 * s],
    [o[0], o[1], o[2] + 6 * s],
    1 * s,
    1 * s,
    6,
    STONE
  );
  b.box([o[0], o[1], o[2] + 6 * s], 4 * s, 4 * s, 1, 0, STONE_DARK);
  b.box([o[0], o[1], o[2] + 7 * s], 2.6 * s, 2.6 * s, 2.6 * s, 0, WINDOW_LIT);
  b.blob([o[0], o[1], o[2] + 8.3 * s], 1.2 * s, 1.2 * s, WINDOW_LIT, 0, true);
  b.pyramid([o[0], o[1], o[2] + 9.6 * s], 6 * s, 2.6 * s, 0, STONE);
  b.blob([o[0], o[1], o[2] + 12.4 * s], 0.9 * s, 0.9 * s, STONE_DARK, 0.1);
};

/** The low-poly props of Dédale Ninja, by type */
export const CASTLE_PROPS: Record<string, PropBuilder> = {
  "castle-face": face,
  "castle-parapet": parapet,
  "castle-gallery": gallery,
  "castle-gate": gate,
  "castle-keep": keep,
  "castle-rail": rail,
  "castle-nobori": nobori,
  "castle-sakura": sakura,
  "castle-pine": pine,
  "castle-toro": toro,
};
