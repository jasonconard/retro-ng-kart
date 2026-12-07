import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * Frost Peak's props (with Patinoire Glacier's firs, chalets, snowmen and boulders):
 * the rock tunnels' vaults (dark inside, lamps, timber frames, portals, snow on top),
 * the start's banner across the road, orange safety nets, piste poles and a chairlift.
 * Map coordinates in `points` (y down), heights in world units.
 */

const SNOW = "#f2f7fc";
const SNOW_SHADE = "#dce8f4";
const ROCK = "#6b7080";
const ROCK_DARK = "#555a68";
/** Inside the tunnels (dark: the lamps light them) */
const VAULT = "#2c2e36";
const VAULT_ALT = "#26282f";
const VAULT_WALL = "#34363f";
const TIMBER = "#5e3a1c";
const TIMBER_LIGHT = "#7a4e26";
const LAMP = "#ffe2a0";
const NET = "#ff7a1a";
const NET_DARK = "#e2600e";
const STEEL = "#8a8f9a";
const STEEL_DARK = "#5c606a";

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

/**
 * A line of map points as a ribbon: at each point, the world position and its left
 * (world, unit: the average of the two segments' normals: no gap in the bends)
 */
function ribbon(points: [number, number][]) {
  return points.map(([x, y], i) => {
    const [px, py] = points[Math.max(0, i - 1)];
    const [nx, ny] = points[Math.min(points.length - 1, i + 1)];
    // (world: y up = - map y)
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
}

/**
 * A rock tunnel over the road (`points`: its axis, map pixels, from portal to
 * portal): walls at ± `scale` × 44, a vault `tops[0]` above the road (default 26)
 * following it down. Inside: dark rock, timber frames, lamps on the walls (bright);
 * outside: a portal of rock and timber at each end, rock and snow on its top.
 */
const tunnel: PropBuilder = (b, _o, _s, _r, model) => {
  const points = model.points ?? [];
  if (points.length < 2) {
    return;
  }
  const random = seeded(model);
  const w = 44 * (model.scale ?? 1);
  const h = model.tops?.[0] ?? 26;
  const chamfer = 6;
  const rib = ribbon(points);
  const ground = rib.map((p) => b.heightAt(p.x, -p.y));
  const at = (i: number, lateral: number, dz: number): Vec => [
    rib[i].x + rib[i].left[0] * lateral,
    rib[i].y + rib[i].left[1] * lateral,
    ground[i] + dz,
  ];
  for (let i = 0; i + 1 < rib.length; i++) {
    const j = i + 1;
    const color = i % 2 ? VAULT : VAULT_ALT;
    // The vault, its chamfers, the walls down into the ground
    quad(
      b,
      [
        at(i, -w + chamfer, h),
        at(j, -w + chamfer, h),
        at(j, w - chamfer, h),
        at(i, w - chamfer, h),
      ],
      color
    );
    for (const side of [-1, 1]) {
      quad(
        b,
        [
          at(i, side * w, h - chamfer),
          at(j, side * w, h - chamfer),
          at(j, side * (w - chamfer), h),
          at(i, side * (w - chamfer), h),
        ],
        VAULT_WALL
      );
      quad(
        b,
        [
          at(i, side * w, -3),
          at(j, side * w, -3),
          at(j, side * w, h - chamfer),
          at(i, side * w, h - chamfer),
        ],
        i % 2 ? VAULT_WALL : VAULT
      );
      // Its top outside: rock, then snow
      quad(
        b,
        [
          at(i, side * (w - chamfer), h + 0.1),
          at(j, side * (w - chamfer), h + 0.1),
          at(j, side * (w + 18), h + 6),
          at(i, side * (w + 18), h + 6),
        ],
        ROCK
      );
    }
    quad(
      b,
      [
        at(i, -(w - chamfer), h + 0.1),
        at(j, -(w - chamfer), h + 0.1),
        at(j, w - chamfer, h + 0.1),
        at(i, w - chamfer, h + 0.1),
      ],
      ROCK_DARK
    );
    // Rocks and snow lying on the top (seen from the slopes above)
    if (i % 2 === 0) {
      const mid = at(i, (random() - 0.5) * w, h + 4);
      b.blob(mid, 14 + random() * 8, 6, random() < 0.5 ? ROCK : ROCK_DARK);
      b.blob(
        [mid[0], mid[1], mid[2] + 4],
        11 + random() * 5,
        3,
        random() < 0.5 ? SNOW : SNOW_SHADE,
        0.15
      );
    }
    // A timber frame every other bay, a lamp on alternate walls
    if (i % 2 === 1) {
      for (const side of [-1, 1]) {
        b.prism(
          at(i, side * (w - 1.2), -1),
          at(i, side * (w - 1.2), h - chamfer + 0.5),
          1.1,
          1.1,
          4,
          TIMBER,
          TIMBER_LIGHT
        );
      }
      b.prism(
        at(i, -(w - chamfer), h - 1),
        at(i, w - chamfer, h - 1),
        1,
        1,
        4,
        TIMBER_LIGHT
      );
    } else {
      const side = (i / 2) % 2 ? 1 : -1;
      b.blob(at(i, side * (w - 1.5), h - 10), 1.2, 1.6, LAMP, 0, true);
    }
  }
  // The portals: rock round the opening, a timber frame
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
    const face = w + 16;
    quad(
      b,
      [
        step(-face, h - 2),
        step(face, h - 2),
        step(face, h + 10),
        step(-face, h + 12),
      ],
      ROCK
    );
    for (const side of [-1, 1]) {
      quad(
        b,
        [
          step(side * w, -4),
          step(side * face, -4),
          step(side * face, h + 10),
          step(side * w, h),
        ],
        ROCK_DARK
      );
      b.prism(
        step(side * (w - 1), -1, 1),
        step(side * (w - 1), h + 1, 1),
        1.8,
        1.8,
        4,
        TIMBER,
        TIMBER_LIGHT
      );
    }
    b.prism(step(-w - 2, h, 1), step(w + 2, h, 1), 1.8, 1.8, 4, TIMBER_LIGHT);
    // Rocks heaped over the portal, snow on them
    for (const lateral of [-0.8, 0, 0.8]) {
      b.blob(step(lateral * w, h + 9, -8), 18, 11, lateral ? ROCK_DARK : ROCK);
    }
    b.blob(step(0, h + 18, -9), w + 6, 5, SNOW, 0.2);
    for (const side of [-1, 1]) {
      b.blob(step(side * (w + 14), h * 0.5, -4), 14, h * 0.6, ROCK_DARK);
    }
  }
};

/**
 * The start: a banner across the road, from (x, y) to `points[0]`: two posts, a board
 * with a checkered band on both faces
 */
const arch: PropBuilder = (b, o, s, _r, model) => {
  const [fx, fy] = model.points?.[0] ?? [model.x + 80, model.y];
  const a: Vec = o;
  const c: Vec = [fx, -fy, b.heightAt(fx, fy)];
  const height = 26 * s;
  const top = Math.max(a[2], c[2]) + height;
  for (const foot of [a, c]) {
    b.prism(
      [foot[0], foot[1], foot[2] - 1],
      [foot[0], foot[1], top + 2],
      1.6 * s,
      1.4 * s,
      6,
      "#e8e2d4"
    );
    b.blob([foot[0], foot[1], top + 2.8], 1.8 * s, 1.8 * s, "#d8342f", 0.1);
  }
  const span = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const ux = (c[0] - a[0]) / span;
  const uy = (c[1] - a[1]) / span;
  const cells = Math.max(4, Math.round(span / 4));
  const band = 6 * s;
  for (let k = 0; k < cells; k++) {
    const t0 = (k / cells) * span;
    const t1 = ((k + 1) / cells) * span;
    for (const row of [0, 1]) {
      const z0 = top - (band * (row + 1)) / 2 - 1;
      const z1 = top - (band * row) / 2 - 1;
      quad(
        b,
        [
          [a[0] + ux * t0, a[1] + uy * t0, z0],
          [a[0] + ux * t1, a[1] + uy * t1, z0],
          [a[0] + ux * t1, a[1] + uy * t1, z1],
          [a[0] + ux * t0, a[1] + uy * t0, z1],
        ],
        (k + row) % 2 ? "#1c1e26" : "#f4f4f6"
      );
    }
    // Red trims above and below
    for (const [z0, z1] of [
      [top - 1, top + 0.6],
      [top - band - 2.6, top - band - 1],
    ]) {
      quad(
        b,
        [
          [a[0] + ux * t0, a[1] + uy * t0, z0],
          [a[0] + ux * t1, a[1] + uy * t1, z0],
          [a[0] + ux * t1, a[1] + uy * t1, z1],
          [a[0] + ux * t0, a[1] + uy * t0, z1],
        ],
        "#d8342f"
      );
    }
  }
};

/** An orange safety net along the points (posts, the net between them) */
const net: PropBuilder = (b, _o, s, _r, model) => {
  const points = model.points ?? [];
  const posts: Vec[] = points.map(([x, y]) => [x, -y, b.heightAt(x, y)]);
  for (const p of posts) {
    b.prism(
      [p[0], p[1], p[2] - 1],
      [p[0], p[1], p[2] + 8 * s],
      0.5,
      0.45,
      4,
      "#3a3c44"
    );
  }
  for (let i = 0; i + 1 < posts.length; i++) {
    const a = posts[i];
    const c = posts[i + 1];
    quad(
      b,
      [
        [a[0], a[1], a[2] + 1],
        [c[0], c[1], c[2] + 1],
        [c[0], c[1], c[2] + 7 * s],
        [a[0], a[1], a[2] + 7 * s],
      ],
      i % 2 ? NET : NET_DARK
    );
  }
};

/** A piste pole: bands of orange and black, a little snow at its foot */
const pole: PropBuilder = (b, o, s, _r, model) => {
  const bands = 4;
  const height = 10 * s;
  for (let i = 0; i < bands; i++) {
    b.prism(
      [o[0], o[1], o[2] - 1 + (height / bands) * i],
      [o[0], o[1], o[2] - 1 + (height / bands) * (i + 1)],
      0.55 * s,
      0.55 * s,
      4,
      i % 2 ? "#1c1e26" : (model.color ?? "#ff8a1a")
    );
  }
  b.blob([o[0], o[1], o[2]], 1.6 * s, 0.8 * s, SNOW, 0.1);
};

/**
 * A chairlift from (x, y) to `points[0]`: a station at each end, pylons on the slope,
 * two cables, chairs hanging
 */
const lift: PropBuilder = (b, o, s, _r, model) => {
  const [fx, fy] = model.points?.[0] ?? [model.x, model.y - 400];
  const span = Math.hypot(fx - model.x, fy - model.y);
  const ux = (fx - model.x) / span;
  const uy = (fy - model.y) / span;
  // (world: left of the way, y up)
  const lx = uy;
  const ly = ux;
  const pylons = Math.max(2, Math.round(span / 110));
  const tops: Vec[] = [];
  for (let k = 0; k <= pylons; k++) {
    const t = (k / pylons) * span;
    const x = model.x + ux * t;
    const y = model.y + uy * t;
    const z = b.heightAt(x, y);
    const end = k === 0 || k === pylons;
    const height = (end ? 14 : 30) * s;
    if (end) {
      // A station: a hut, its roof, the wheel
      b.box(
        [x, -y, z - 1],
        26 * s,
        20 * s,
        12 * s,
        Math.atan2(-uy, ux),
        "#9a6a36"
      );
      b.pyramid(
        [x, -y, z + 11 * s],
        30 * s,
        7 * s,
        Math.atan2(-uy, ux),
        "#7a2e24"
      );
      b.blob([x, -y, z + 16 * s], 13 * s, 2.5 * s, SNOW, 0.15);
    } else {
      b.prism(
        [x, -y, z - 2],
        [x, -y, z + height],
        1.4 * s,
        0.9 * s,
        5,
        STEEL,
        STEEL_DARK
      );
      b.prism(
        [x - lx * 6 * s, -y - ly * 6 * s, z + height],
        [x + lx * 6 * s, -y + ly * 6 * s, z + height],
        0.7 * s,
        0.7 * s,
        4,
        STEEL_DARK
      );
    }
    tops.push([x, -y, z + height]);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k + 1 < tops.length; k++) {
      const a = tops[k];
      const c = tops[k + 1];
      const pa: Vec = [
        a[0] + lx * side * 5 * s,
        a[1] + ly * side * 5 * s,
        a[2],
      ];
      const pc: Vec = [
        c[0] + lx * side * 5 * s,
        c[1] + ly * side * 5 * s,
        c[2],
      ];
      b.prism(pa, pc, 0.25, 0.25, 3, "#2a2c34");
      // Chairs hanging under the cable (going up on one side, down on the other)
      const length = Math.hypot(pc[0] - pa[0], pc[1] - pa[1]);
      const chairs = Math.floor(length / 40);
      for (let n = 0; n < chairs; n++) {
        const t = (n + 0.5 + (side > 0 ? 0.5 : 0)) / (chairs + 1);
        const hang: Vec = [
          pa[0] + (pc[0] - pa[0]) * t,
          pa[1] + (pc[1] - pa[1]) * t,
          pa[2] + (pc[2] - pa[2]) * t,
        ];
        b.prism(
          hang,
          [hang[0], hang[1], hang[2] - 5 * s],
          0.2,
          0.2,
          3,
          "#2a2c34"
        );
        b.box(
          [hang[0], hang[1], hang[2] - 6.5 * s],
          4 * s,
          3 * s,
          1.5 * s,
          Math.atan2(-uy, ux),
          side > 0 ? "#2f6fd6" : "#d8342f"
        );
      }
    }
  }
};

/** The low-poly props of Frost Peak, by type */
export const FROST_PROPS: Record<string, PropBuilder> = {
  "frost-tunnel": tunnel,
  "frost-arch": arch,
  "frost-net": net,
  "frost-pole": pole,
  "frost-lift": lift,
};
