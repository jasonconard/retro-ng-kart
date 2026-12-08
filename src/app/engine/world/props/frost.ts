import type {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
  Vec,
} from "../lowpoly";

/**
 * Frost Peak's props (with Patinoire Glacier's firs, chalets, snowmen and boulders):
 * the rock tunnels' vaults (dark inside, lamps, timber frames, portals, snow on top),
 * the start's banner across the road, orange safety nets, piste poles, a chairlift, the
 * hazard posts on the cliff's open brink.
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
/** A safety net's posts: one every so many of its points (14 px apart) */
const NET_POST_EVERY = 2;
/** How much lower its netting reaches at most where the ground dips under its feet */
const NET_SKIRT = 2;
/** How deep a portal's rock goes into the mountain (world units) */
const PORTAL_DEPTH = 12;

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
    // (solid blocks PORTAL_DEPTH deep into the mountain, closed on every side: seen
    // from the side on the way out, rock and no paper-thin edge)
    const face = w + 20;
    const block = (
      l0: number,
      l1: number,
      z0: number,
      z1: number,
      color: string,
      side: string
    ) => {
      const c = step;
      const d = -PORTAL_DEPTH;
      // front, back, top, bottom, the two ends
      quad(b, [c(l0, z0, 0), c(l1, z0, 0), c(l1, z1, 0), c(l0, z1, 0)], color);
      quad(b, [c(l0, z0, d), c(l1, z0, d), c(l1, z1, d), c(l0, z1, d)], side);
      quad(b, [c(l0, z1, 0), c(l1, z1, 0), c(l1, z1, d), c(l0, z1, d)], side);
      quad(b, [c(l0, z0, 0), c(l1, z0, 0), c(l1, z0, d), c(l0, z0, d)], side);
      for (const l of [l0, l1]) {
        quad(b, [c(l, z0, 0), c(l, z0, d), c(l, z1, d), c(l, z1, 0)], side);
      }
    };
    block(-face, face, h - 2, h + 12, ROCK, ROCK_DARK);
    for (const side of [-1, 1]) {
      const [l0, l1] = side < 0 ? [-face, -w] : [w, face];
      block(l0, l1, -4, h - 2, ROCK_DARK, ROCK);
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
    // (snow in mounds on them, not one flat sheet)
    for (const lateral of [-0.55, 0, 0.55]) {
      b.blob(step(lateral * w, h + 17, -9), w * 0.5, 6, SNOW, 0.2);
    }
    // (rough rock round the blocks' outer ends: the portal set in the mountain)
    for (const side of [-1, 1]) {
      b.blob(step(side * (face - 2), h * 0.5, -5), 12, h * 0.7, ROCK_DARK);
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

/**
 * An orange safety net along the points (posts, the net between them): standing at
 * its `feet` (the ground along it smoothed, frost_peak_map.py net_feet: its panels
 * level, not up and down at every post), the ground's own height without; its posts
 * down to the ground where it falls away (the cliff's brink), its netting's foot
 * NET_SKIRT lower at most where the ground dips under it
 */
const net: PropBuilder = (b, _o, s, _r, model) => {
  const points = model.points ?? [];
  const posts = points.map(([x, y], i) => {
    const ground = b.heightAt(x, y);
    const foot = model.feet?.[i] ?? ground;
    return { x, y: -y, ground, foot };
  });
  // (a post every NET_POST_EVERY points and at the end, the netting low: the
  // lacets' ridges fenced on both sides, not a wall of orange; the grounds stop the
  // kart, not the net)
  posts.forEach((p, i) => {
    if (i % NET_POST_EVERY && i !== posts.length - 1) {
      return;
    }
    b.prism(
      [p.x, p.y, Math.min(p.foot, p.ground) - 1],
      [p.x, p.y, p.foot + 6 * s],
      0.5,
      0.45,
      4,
      "#3a3c44"
    );
  });
  const bottom = (p: (typeof posts)[number]) =>
    p.foot + 1 - Math.min(NET_SKIRT, Math.max(0, p.foot + 1 - p.ground));
  for (let i = 0; i + 1 < posts.length; i++) {
    const a = posts[i];
    const c = posts[i + 1];
    quad(
      b,
      [
        [a.x, a.y, bottom(a)],
        [c.x, c.y, bottom(c)],
        [c.x, c.y, c.foot + 5 * s],
        [a.x, a.y, a.foot + 5 * s],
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
 * The brink of the cliff where it is open (no net: one may fall): short hazard posts
 * (yellow, a black band) along it, at `points`; nothing stops the kart there
 */
const brink: PropBuilder = (b, _o, s, _r, model) => {
  for (const [x, y] of model.points ?? []) {
    const z = b.heightAt(x, y);
    const bands = ["#f2c230", "#1c1e26", "#f2c230", "#1c1e26", "#f2c230"];
    bands.forEach((color, k) => {
      b.prism(
        [x, -y, z - 1 + 1.6 * k * s],
        [x, -y, z - 1 + 1.6 * (k + 1) * s],
        0.6,
        0.6,
        4,
        color
      );
    });
  }
};

/** A support of the chairlift's cables: `t` along its line (map px), the cables' height */
export interface LiftSupport {
  t: number;
  z: number;
}

/** The chairlift's cables: their sag (share of a span's length) and their pylons */
export const LIFT_LINE = {
  /** The cables' lowest point under the chord, per px of span (a light catenary) */
  sag: 0.025,
  /** Clearance over the ground (and the ground beside, under the chairs) at least */
  clear: 18,
  /** A pylon's height: usual, at most (raised where the ground bulges) */
  pylon: 30,
  pylonMax: 60,
  /** Span between two pylons: at least, at most */
  minSpan: 50,
  maxSpan: 150,
  /** Sampling step along the line (px) */
  step: 2,
} as const;

/** The cables' height at `t` on the span from `a` to `b` (straight, sagging a little) */
export function cableAt(a: LiftSupport, b: LiftSupport, t: number): number {
  const span = b.t - a.t;
  const u = span > 0 ? (t - a.t) / span : 0;
  return a.z + (b.z - a.z) * u - LIFT_LINE.sag * span * 4 * u * (1 - u);
}

/** The cables' height at `t` along the line through all its supports */
export function cableHeight(supports: LiftSupport[], t: number): number {
  for (let k = 0; k + 1 < supports.length; k++) {
    if (t <= supports[k + 1].t || k + 2 === supports.length) {
      return cableAt(supports[k], supports[k + 1], t);
    }
  }
  return supports[0]?.z ?? 0;
}

/** Whether the span from `a` to `b` clears the ground (`ground(t)`: its highest across) */
function clears(
  a: LiftSupport,
  b: LiftSupport,
  ground: (t: number) => number,
  need: (t: number) => number
): boolean {
  for (let t = a.t + LIFT_LINE.step; t < b.t; t += LIFT_LINE.step) {
    if (cableAt(a, b, t) < ground(t) + need(t)) {
      return false;
    }
  }
  return true;
}

/**
 * The supports of a chairlift `length` long (map px): its two stations' anchors
 * (`anchor` over the ground) and pylons in between, as few as the relief allows: each
 * span reaching as far as it can (at most maxSpan) with its cables never closer to the
 * ground than `clear`, a pylon raised (up to pylonMax) where the ground bulges.
 * `ground(t)`: the ground's height at `t` (its highest across the cables' spread).
 */
export function liftSupports(
  length: number,
  ground: (t: number) => number,
  anchor: number
): LiftSupport[] {
  const { step, minSpan, maxSpan, pylon, pylonMax } = LIFT_LINE;
  const end: LiftSupport = { t: length, z: ground(length) + anchor };
  const supports: LiftSupport[] = [{ t: 0, z: ground(0) + anchor }];
  // (the clearance wanted, from the stations' anchors up to `clear` out of them)
  const need = (t: number) =>
    Math.min(LIFT_LINE.clear, anchor + Math.min(t, length - t) * 0.25);
  for (let guard = 0; guard < 100; guard++) {
    const from = supports.at(-1);
    if (
      from.t >= length - minSpan ||
      (length - from.t <= maxSpan && clears(from, end, ground, need))
    ) {
      break;
    }
    // The farthest pylon of usual height clearing the ground; else the lowest one
    let best: LiftSupport | null = null;
    let lowest: LiftSupport | null = null;
    const last = Math.min(from.t + maxSpan, length - minSpan);
    for (let t = last; t >= from.t + minSpan; t -= step) {
      const base = ground(t);
      for (let h = pylon; h <= pylonMax; h += 2) {
        const at = { t, z: base + h };
        if (clears(from, at, ground, need)) {
          if (h === pylon && !best) {
            best = at;
          }
          if (!lowest || at.z - base < lowest.z - ground(lowest.t)) {
            lowest = at;
          }
          break;
        }
      }
      if (best) {
        break;
      }
    }
    const next = best ?? lowest;
    if (!next) {
      // (nothing clears: a tall pylon half way, the next span tries again)
      const t = Math.min(from.t + minSpan, length - minSpan);
      if (t <= from.t) {
        break;
      }
      supports.push({ t, z: ground(t) + pylonMax });
      continue;
    }
    supports.push(next);
  }
  supports.push(end);
  return supports;
}

/**
 * A chairlift from (x, y) to `points[0]`: a station at each end, pylons where the
 * relief needs them (liftSupports), two continuous cables from one station to the
 * other through every pylon's arm, sagging a little, chairs hanging under them
 */
const lift: PropBuilder = (b, _o, s, _r, model) => {
  const [fx, fy] = model.points?.[0] ?? [model.x, model.y - 400];
  const span = Math.hypot(fx - model.x, fy - model.y);
  const ux = (fx - model.x) / span;
  const uy = (fy - model.y) / span;
  // (map: the left of the way)
  const px = uy;
  const py = -ux;
  const rail = 5 * s;
  const map = (t: number, lateral = 0): [number, number] => [
    model.x + ux * t + px * lateral,
    model.y + uy * t + py * lateral,
  ];
  const ground = (t: number) =>
    Math.max(
      ...[-rail - 3, 0, rail + 3].map((lateral) =>
        b.heightAt(...map(t, lateral))
      )
    );
  const supports = liftSupports(span, ground, 14 * s);
  const facing = Math.atan2(-uy, ux);
  supports.forEach((support, k) => {
    const [x, y] = map(support.t);
    const z = b.heightAt(x, y);
    if (k === 0 || k === supports.length - 1) {
      // A station: a hut, its roof, the wheel the cables turn round
      b.box([x, -y, z - 1], 26 * s, 20 * s, 12 * s, facing, "#9a6a36");
      b.pyramid([x, -y, z + 11 * s], 30 * s, 7 * s, facing, "#7a2e24");
      b.blob([x, -y, z + 16 * s], 13 * s, 2.5 * s, SNOW, 0.15);
      return;
    }
    // A pylon up to the cables, its arm across carrying them
    b.prism(
      [x, -y, z - 2],
      [x, -y, support.z + 0.5],
      1.4 * s,
      0.9 * s,
      5,
      STEEL,
      STEEL_DARK
    );
    b.prism(
      [x + px * (rail + 1.5), -(y + py * (rail + 1.5)), support.z + 0.6],
      [x - px * (rail + 1.5), -(y - py * (rail + 1.5)), support.z + 0.6],
      0.7 * s,
      0.7 * s,
      4,
      STEEL_DARK
    );
  });
  // The cables: short straight pieces along the sagging line, one after the other
  for (const side of [-1, 1]) {
    const point = (t: number): Vec => {
      const [x, y] = map(t, side * rail);
      return [x, -y, cableHeight(supports, t)];
    };
    const ts: number[] = [];
    for (let k = 0; k + 1 < supports.length; k++) {
      const a = supports[k].t;
      const pieces = Math.max(2, Math.ceil((supports[k + 1].t - a) / 12));
      for (let n = 0; n < pieces; n++) {
        ts.push(a + ((supports[k + 1].t - a) * n) / pieces);
      }
    }
    ts.push(span);
    for (let k = 0; k + 1 < ts.length; k++) {
      b.prism(point(ts[k]), point(ts[k + 1]), 0.25, 0.25, 3, "#2a2c34");
    }
    // Chairs hanging under it (going up on one side, down on the other)
    for (let t = side > 0 ? 40 : 60; t < span - 30; t += 40) {
      const hang = point(t);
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
        facing,
        side > 0 ? "#2f6fd6" : "#d8342f"
      );
    }
  }
};

/**
 * A turn's chevron board, from (x, y) to `points[0]` (its other post): white, red
 * chevrons pointing that way (where the road turns), on both faces, on two posts
 */
const chevron: PropBuilder = (b, o, s, _r, model) => {
  const [fx, fy] = model.points?.[0] ?? [model.x + 16, model.y];
  const a: Vec = o;
  const c: Vec = [fx, -fy, b.heightAt(fx, fy)];
  const span = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
  const ux = (c[0] - a[0]) / span;
  const uy = (c[1] - a[1]) / span;
  const bottom = Math.max(a[2], c[2]) + 4 * s;
  const top = bottom + 6 * s;
  for (const foot of [a, c]) {
    b.prism(
      [foot[0], foot[1], foot[2] - 1],
      [foot[0], foot[1], top + 0.5],
      0.6 * s,
      0.6 * s,
      4,
      "#3a3c44"
    );
  }
  const at = (along: number, z: number, out: number): Vec => [
    a[0] + ux * along - uy * out,
    a[1] + uy * along + ux * out,
    z,
  ];
  quad(
    b,
    [at(0, bottom, 0), at(span, bottom, 0), at(span, top, 0), at(0, top, 0)],
    "#f4f4f6"
  );
  // (each chevron: two slanted bars meeting at its tip, ahead along the board)
  const cells = Math.max(2, Math.round(span / (5 * s)));
  const cell = span / cells;
  const mid = (bottom + top) / 2;
  const half = (top - bottom) / 2 - 0.6 * s;
  const bar = cell * 0.32;
  for (const out of [-0.15, 0.15]) {
    for (let k = 0; k < cells; k++) {
      const tip = (k + 0.78) * cell;
      const back = (k + 0.22) * cell;
      for (const sign of [-1, 1]) {
        quad(
          b,
          [
            at(back, mid + sign * half, out),
            at(back + bar, mid + sign * half, out),
            at(tip, mid, out),
            at(tip - bar, mid, out),
          ],
          "#d8342f"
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
  "frost-chevron": chevron,
  "frost-brink": brink,
};
