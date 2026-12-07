"""
Dédale Ninja (« des pagodes parmi les cerisiers », an outdoor race not laid into the
island: no relief of its own to stamp, the decals all used) dressed at its site so it
reads as its map on arriving (src/assets/json/maps/ninja-maze.json: a maze of wooden
walls; its background, pagodas among cherry trees under the moon): a hidden ninja
village on the sakura hills, on both sides of its road.

The frame: u along the road at the site (north-east), v across it (south-east, down
the slope); the village's pieces at (along, across) px from the site:

- the relief: light terraces (the maze's, the training yard's, the pond's garden: the
  ground flattened to its median) and a low butte (the pagodas' compound, raised a
  little), each eased into the slope round it; never within ROAD_GAP of a road (no fill
  under the road: its profile stays as it was), nor near a trail, the water, a circuit;
- the maze (uphill of the road, its entrance facing it under a torii): a grid of
  MAZE cells walled by a random depth-first maze (a few walls more taken out: loops),
  its outer walls Dojo Sakura's plaster walls (`dojowall` 1), its inner walls trimmed
  hedges (`hedge`) or bamboo fences (`dojowall` 4), stone lanterns (`dojowall` 2) at its
  entrance and exit; the kart drives in;
- the compound beyond it on its butte: a hall (`dojohall` 2) facing the maze's exit,
  pagodas (`dojohall` 16) on either side, the bell pavilion (8), a torii (32) before
  the hall, stone lanterns;
- the training yard (across the road): rows of training dummies and shuriken targets
  (`ninjaprop` 1 and 2), a bamboo palisade round it, open toward the road;
- a koi pond in its garden (the island's water far: dug here), a red arched footbridge
  over it the kart rolls on (`ninjaprop` 4: Dojo Sakura's own bridge, its deck's crown
  at z 0, sized to reach both banks, the water beyond its ends filled up to them: its
  abutments); the pond's points under it are a bridge's deck at its floor's height
  along the arch (bridges.py lay_walkway: both the water and the bridge bits), its
  rails stop the kart (island.ts SOLID_VARIANTS); reeds and water lilies, lanterns;
- wooden watchtowers on stilts with their ladder (`watchtower`) round the village;
  cherry trees (`sakura`) round the compound and the pond.

island1_map.py's export calls dress_ninja_village last, after the forge valley: every
other site, road, trail and prop is laid before and stays where it was (the plants
under the village's pieces removed); its own random numbers (SEED + 2026).
"""

import math

import numpy as np
from scipy import ndimage

from bridges import lay_walkway

#: px: the relief left alone within ROAD_GAP[0] of a road's centre, eased in by [1]; the
#: same round the trails
ROAD_GAP = (70, 150)
TRAIL_GAP = (40, 110)
#: Cells: eased in from the circuits laid into the island
CIRCUIT_FADE = (4, 12)
#: px: the props kept this far from a road's centre, from the site (its arch and light)
ROAD_KEEP = 80
SITE_KEEP = 110
#: The maze: its cells (px), its size (cells along, across), its near side's distance
#: from the road (px, across), its centre along (px); the share of inner walls taken
#: out (loops); the share of hedges (the rest bamboo)
MAZE = 72
MAZE_SIZE = (6, 6)
MAZE_NEAR = 150
MAZE_ALONG = -80
MAZE_LOOPS = 0.12
#: px along: the maze's entrance in the column nearest this (by the site)
MAZE_GATE = -60
HEDGE_SHARE = 0.6
#: A wall's section: 36 px (the wall's 24 model units at 100, the hedge's and bamboo's
#: 16 at 150)
SECTION = 36
#: The terraces and the butte: (along, across, half along, half across, raised px,
#: eased over px), px from the site; the compound's, the yard's, the pond's garden's
COMPOUND = (-160, -745, 220, 80, 8, 90)
YARD = (-260, 225, 150, 85, 0, 110)
GARDEN = (270, 300, 170, 110, 0, 110)
#: px: the most the ground is raised or lowered (softly)
MAX_RELIEF = 30
#: The maze's terrace: eased over (px)
MAZE_FADE = 130
#: The pond: (along, across) of its centre, its half axes (px, along u, along v), its
#: edge's noise (share), how far under the lowest ground of its garden, the banks above
POND = ((270, 300), (115, 62), 0.12, 6, 3)
#: The footbridge's scale (%, at least, at most: its ends on both banks), its model 64
#: units long along y, its deck 15 units on each side, its floor 1.75 units high at the
#: ends, 8 more at its crown (hub-props.ts, the crown at z 0)
BRIDGE_SCALE = (115, 145)
BRIDGE_LENGTH = 64
BRIDGE_HALF = 15
BRIDGE_FLOOR = (1.75, 8)
#: The compound's buildings: (variant, along, across from the compound's centre, scale)
HALLS = [(2, 0, 0, 67), (16, -190, 0, 140), (16, 190, -10, 115), (8, -120, -45, 67)]
#: The halls' half extents (model units, island.ts SOLID_VARIANTS)
HALL_HALF = {2: (77, 30), 16: (20, 20), 8: (24, 24), 32: (2.7, 30)}
#: The watchtowers: (along, across) px from the site, their half extents (model units)
TOWERS = [(-470, 345), (-420, -640), (250, -590), (470, 170), (40, 470)]
TOWER_HALF = (7, 8)
#: The yard: dummies in rows (along offsets, across offsets from its centre), targets at
#: its end (across offsets), their scales
DUMMIES = ([-80, -30, 20], [-40, 0, 40])
TARGETS = [-45, 0, 45]
NINJA_SCALE = (110, 135)
#: The cherry trees: round the compound and the pond (count, ring px, the sides: 0 the
#: road's, 1 the far one, 2 and 3 the ends), their scales
SAKURA = [(COMPOUND, 9, 70, (1, 2, 3)), (GARDEN, 7, 30, (0, 1, 2, 3))]
SAKURA_SCALE = (95, 135)
#: The jitter tried round a place (px)
JITTER = [(0, 0), (30, 0), (-30, 0), (0, 30), (0, -30), (50, 50), (-50, 50), (50, -50),
          (-50, -50), (80, 0), (-80, 0), (0, 80), (0, -80)]
#: The props removed under the village's pieces (their plants and small things)
CLEARED = {"pine", "oak", "birch", "palm", "jungletree", "sakura", "bush", "fern",
           "bamboo", "flowers", "grass", "deadtree", "mushroom", "deadwood", "log",
           "rock", "boulder", "pebbles", "reed", "butterflies", "tiki", "torch"}


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def along(ax, ay, bx, by):
    """The rotation laying a model's x axis from a to b"""
    return math.degrees(math.atan2(-(by - ay), bx - ax)) % 360


def _polyline_dist(pts, X, Y):
    """The distance (px) from each (X, Y) px to the polyline"""
    pts = np.asarray(pts, float)
    best = np.full(X.shape, np.inf)
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        d = b - a
        t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1]))
    return best


def _road_axis(site, roads):
    """The unit direction of the road through the site (pointing to the map's east)"""
    best = None
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])
        k = int(np.argmin(d))
        if best is None or d[k] < best[0]:
            best = (d[k], pts, k)
    _, pts, k = best
    t = pts[min(k + 2, len(pts) - 1)] - pts[max(k - 2, 0)]
    t = t / np.hypot(*t)
    return t if t[0] >= 0 else -t


def _maze(rng, n_a, n_b, entrance, exit_):
    """A depth-first maze on n_a x n_b cells: the walls kept, as sets of edges ((i, j),
    'a' or 'b'): 'a' the wall on the cell's side toward +along, 'b' toward +across;
    the outer walls listed apart, the entrance (column on the near side, j = -1 side)
    and the exit (column on the far side) open; MAZE_LOOPS of the inner walls out"""
    seen = np.zeros((n_a, n_b), bool)
    open_ = set()
    stack = [(entrance, 0)]
    seen[entrance, 0] = True
    while stack:
        i, j = stack[-1]
        nexts = [(i + di, j + dj) for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1))
                 if 0 <= i + di < n_a and 0 <= j + dj < n_b and not seen[i + di, j + dj]]
        if not nexts:
            stack.pop()
            continue
        ni, nj = nexts[int(rng.integers(len(nexts)))]
        open_.add(((min(i, ni), min(j, nj)), "a" if ni != i else "b"))
        seen[ni, nj] = True
        stack.append((ni, nj))
    inner = [((i, j), s) for i in range(n_a) for j in range(n_b) for s in "ab"
             if (s == "a" and i < n_a - 1) or (s == "b" and j < n_b - 1)]
    walls = [w for w in inner if w not in open_]
    walls = [w for w in walls if rng.uniform() >= MAZE_LOOPS]
    outer = [((i, -1), "b") for i in range(n_a) if i != entrance] + \
        [((i, n_b - 1), "b") for i in range(n_a) if i != exit_] + \
        [((-1, j), "a") for j in range(n_b)] + [((n_a - 1, j), "a") for j in range(n_b)]
    return walls, outer


def dress_ninja_village(fin, names, props, prop_types, cell, site, roads, trails,
                        footprint, scale_k, a_bits, seed):
    """Dédale Ninja's hidden village at its site (map px): the relief, the maze, the
    compound, the yard, the pond and the rest (see above). `roads`, `trails`: px
    polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a footprint;
    `scale_k`: the props drawn this much bigger; `a_bits`: the water and bridge bits. Returns the props (the plants under the
    village's pieces removed, its own added)"""
    rng = np.random.default_rng(seed)
    a_water = a_bits[0]
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)
    u = _road_axis(site, roads)
    # (v across the road, down the slope: toward the side where the ground is lower)
    v = np.array([-u[1], u[0]])

    def ground(p):
        i = min(cols - 1, max(0, int(round(p[0] / cell))))
        j = min(rows - 1, max(0, int(round(p[1] / cell))))
        return h[j, i]

    if ground(site + v * 600) > ground(site - v * 600):
        v = -v

    def px(a, b):
        return site + u * a + v * b

    # --- The window round the village (cells), its frame
    reach = 1300
    i0, i1 = max(0, int((site[0] - reach) // cell)), min(cols, int((site[0] + reach) // cell) + 1)
    j0, j1 = max(0, int((site[1] - reach) // cell)), min(rows, int((site[1] + reach) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    X, Y = I * cell, J * cell
    A = (X - site[0]) * u[0] + (Y - site[1]) * u[1]
    B = (X - site[0]) * v[0] + (Y - site[1]) * v[1]

    # --- The relief: the terraces and the butte, eased out, never near the roads
    road_px = fin["road_dist"][win] * cell
    trail_px = np.full(A.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])) > reach + 400:
            continue
        trail_px = np.minimum(trail_px, _polyline_dist(pts, X, Y))
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win] | fin["lava"][win]
    circuit_d = ndimage.distance_transform_edt(~fin["circuit"][win])
    fade = smoothstep(*ROAD_GAP, road_px) * smoothstep(*TRAIL_GAP, trail_px) * \
        smoothstep(*CIRCUIT_FADE, circuit_d) * ~keep_out
    n_a, n_b = MAZE_SIZE
    maze_c = (MAZE_ALONG, -(MAZE_NEAR + n_b * MAZE / 2))
    pads = [(maze_c[0], maze_c[1], n_a * MAZE / 2 + 20, n_b * MAZE / 2 + 20, 0, MAZE_FADE),
            COMPOUND, YARD, GARDEN]
    h0 = h[win].copy()
    hw = h0.copy()
    for ca, cb, ha, hb, rise, ease in pads:
        da = np.maximum(np.abs(A - ca) - ha, 0)
        db = np.maximum(np.abs(B - cb) - hb, 0)
        inside = (da == 0) & (db == 0)
        target = float(np.median(h0[inside])) + rise
        w = 1 - smoothstep(0, ease, np.hypot(da, db))
        hw = hw + MAX_RELIEF * np.tanh((target - hw) / MAX_RELIEF) * w * fade
    h[win] = hw
    delta = hw - h0

    # --- The pond: dug in its garden (the water at one level, its banks just above)
    (pa, pb), (ra, rb), noise, drop, bank = POND
    ang = np.arctan2((B - pb) / rb, (A - pa) / ra)
    wobble = 1 + noise * (np.sin(3 * ang + rng.uniform(0, 6.3)) * 0.6 +
                          np.sin(5 * ang + rng.uniform(0, 6.3)) * 0.4)
    pond = (np.hypot((A - pa) / ra, (B - pb) / rb) < wobble) & (fade > 0.999)
    pond_level = None
    if pond.sum() >= 12:
        pond_level = float(np.percentile(h[win][pond], 10)) - drop
        hp = h[win]
        hp = np.where(pond, pond_level, hp)
        near = ndimage.binary_dilation(pond, iterations=2) & ~pond & ~keep_out & \
            (road_px > ROAD_GAP[0])
        hp = np.where(near & (hp < pond_level + bank), pond_level + bank, hp)
        h[win] = hp
        fin["water"][win] |= pond
        fin["attrs"][win] |= np.where(pond, a_water, 0).astype(np.uint8)

    # --- The props: the plants under the village's pieces removed
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}

    def frame(x, y):
        return (x - site[0]) * u[0] + (y - site[1]) * u[1], \
            (x - site[0]) * v[0] + (y - site[1]) * v[1]

    def in_rect(a, b, rect, margin):
        ca, cb, ha, hb = rect[:4]
        return abs(a - ca) <= ha + margin and abs(b - cb) <= hb + margin

    maze_rect = (maze_c[0], maze_c[1], n_a * MAZE / 2, n_b * MAZE / 2)
    # (the maze and its way in from the road, the compound, the yard, the garden)
    approach = (maze_c[0], -(MAZE_NEAR / 2), n_a * MAZE / 2, MAZE_NEAR / 2)
    clear_rects = [(maze_rect, 30), (approach, 0), (COMPOUND, 20), (YARD, 25),
                   (GARDEN, 10)]
    clear_discs = [(px(a, b), 40) for a, b in TOWERS]

    def under_village(x, y):
        a, b = frame(x, y)
        if any(in_rect(a, b, r, m) for r, m in clear_rects):
            return True
        return any(math.hypot(x - c[0], y - c[1]) < r for c, r in clear_discs)

    props = [p for p in props if not (p[0] in cleared and under_village(p[1], p[2]))]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    road_full = fin["road_dist"] * cell
    taken = np.zeros_like(hard)
    # (the props kept round the village: their trunks taken)
    trunk_types = {prop_types.index(t) for t in ("pine", "oak", "birch", "sakura",
                                                 "jungletree", "palm", "rock", "boulder",
                                                 "deadtree", "mushroom") if t in prop_types}
    for p in props:
        if p[0] in trunk_types and abs(p[1] - site[0]) < reach and abs(p[2] - site[1]) < reach:
            j = min(rows - 1, max(0, int(round(p[2] / cell))))
            i = min(cols - 1, max(0, int(round(p[1] / cell))))
            taken[j, i] = True
    out = []
    counts = {}

    def put(t, x, y, scale, rot, hue=None):
        p = [prop_types.index(t), int(round(x)), int(round(y)), int(scale),
             int(round(rot)) % 360]
        if hue is not None:
            p.append(int(hue))
        out.append(p)
        key = t if hue is None or t not in ("dojowall", "dojohall", "ninjaprop") \
            else "%s %d" % (t, hue)
        counts[key] = counts.get(key, 0) + 1

    def ok_point(x, y, keep=ROAD_KEEP):
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        return not hard[j, i] and road_full[j, i] >= keep and \
            math.hypot(x - site[0], y - site[1]) >= SITE_KEEP

    def free_box(x, y, rot, hx, hy, margin):
        jj, ii = footprint(x, y, rot, hx, hy, margin)
        if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
            return False
        return (road_full[jj, ii] >= ROAD_KEEP).all() and \
            math.hypot(x - site[0], y - site[1]) >= SITE_KEEP + max(hx, hy)

    def take_box(x, y, rot, hx, hy, margin=0):
        jj, ii = footprint(x, y, rot, hx, hy, margin)
        taken[jj, ii] = True

    def place(t, base, rot, half, scale, hue=None, margin=8, jitter=JITTER):
        hx, hy = (q * scale_k * scale / 100 for q in half)
        for dx, dy in jitter:
            x, y = base + u * dx + v * dy
            if free_box(x, y, rot, hx, hy, margin):
                take_box(x, y, rot, hx, hy)
                put(t, x, y, scale, rot, hue)
                return x, y
        print("ninja village: no room for %s %s" % (t, hue))
        return None

    # The maze: its walls in sections (the outer wall plaster, the inner hedges or
    # bamboo), its entrance facing the road (the column nearest the site), its exit
    # toward the compound
    origin = px(maze_c[0] - n_a * MAZE / 2, maze_c[1] + n_b * MAZE / 2)
    # (cell (i, j): along i from the maze's start, across j from its near side: up the
    # slope, away from the road)

    def corner(i, j):
        return origin + u * (i * MAZE) - v * (j * MAZE)

    entrance = int(np.clip(round((MAZE_GATE - (maze_c[0] - n_a * MAZE / 2)) / MAZE - 0.5),
                           0, n_a - 1))
    exit_ = int(rng.integers(1, n_a - 1))
    walls, outer = _maze(rng, n_a, n_b, entrance, exit_)
    wall_kind = {}
    for (i, j), s in walls:
        wall_kind[((i, j), s)] = "hedge" if rng.uniform() < HEDGE_SHARE else "bamboo"
    for (i, j), s in outer:
        wall_kind[((i, j), s)] = "wall"
    for ((i, j), s), kind in wall_kind.items():
        # (the edge's two ends)
        if s == "a":
            pa_, pb_ = corner(i + 1, j), corner(i + 1, j + 1)
        else:
            pa_, pb_ = corner(i, j + 1), corner(i + 1, j + 1)
        n = max(1, round(MAZE / SECTION))
        rot = along(*pa_, *pb_)
        for m in range(n):
            x, y = pa_ + (pb_ - pa_) * (m + 0.5) / n
            if not ok_point(x, y, ROAD_KEEP - 20):
                continue
            if kind == "wall":
                put("dojowall", x, y, 100, rot, 1)
            elif kind == "hedge":
                put("hedge", x, y, 150, rot)
            else:
                put("dojowall", x, y, 150, rot, 4)
            take_box(x, y, rot, SECTION / 2, 4)
    # (stone lanterns flanking the entrance and the exit, outside)
    for col, j, out_dir in ((entrance, 0, v), (exit_, n_b, -v)):
        mid = (corner(col, j) + corner(col + 1, j)) / 2
        for side in (-1, 1):
            x, y = mid + u * side * (MAZE / 2 + 12) + out_dir * 18
            if ok_point(x, y, ROAD_KEEP - 20):
                put("dojowall", x, y, 110, facing(*out_dir), 2)
    # (the torii before the entrance, the way through across the road)
    gate = (corner(entrance, 0) + corner(entrance + 1, 0)) / 2 + v * 34
    if ok_point(*gate, ROAD_KEEP - 30):
        put("dojohall", *gate, 67, facing(*v), 32)
    # (a lantern and a cherry tree in the maze's middle cell)
    mid_cell = (corner(n_a // 2 - 1, n_b // 2 - 1) + corner(n_a // 2 + 1, n_b // 2 + 1)) / 2
    put("sakura", *(mid_cell + u * 14), 110, rng.integers(360))
    put("dojowall", *(mid_cell - u * 14), 100, facing(*v), 2)

    # The compound on its butte: the hall facing the maze, the pagodas, the bell
    # pavilion, a torii before the hall, lanterns
    ca, cb = COMPOUND[:2]
    for variant, da, db, scale in HALLS:
        place("dojohall", px(ca + da, cb + db), facing(*v), HALL_HALF[variant], scale,
              variant)
    torii = px(ca, cb + 30 * scale_k + 60)
    if ok_point(*torii):
        put("dojohall", *torii, 67, facing(*v), 32)
        for side in (-1, 1):
            put("dojowall", *(torii + u * side * 48), 115, facing(*v), 2)

    # The training yard: rows of dummies, the targets at its end, a bamboo palisade
    # round it (open toward the road)
    ya, yb, yha, yhb = YARD[:4]
    for da in DUMMIES[0]:
        for db in DUMMIES[1]:
            x, y = px(ya + da, yb + db) + rng.uniform(-6, 6, 2)
            if ok_point(x, y):
                put("ninjaprop", x, y, int(rng.uniform(*NINJA_SCALE)),
                    facing(*u) + rng.uniform(-25, 25), 1)
                take_box(x, y, 0, 6, 6)
    for db in TARGETS:
        x, y = px(ya + yha - 30, yb + db)
        if ok_point(x, y):
            put("ninjaprop", x, y, int(rng.uniform(*NINJA_SCALE)), facing(*(-u)), 2)
            take_box(x, y, 0, 8, 8)
    fence = [px(ya - yha, yb - yhb), px(ya - yha, yb + yhb), px(ya + yha, yb + yhb),
             px(ya + yha, yb - yhb)]
    for p0, p1 in zip(fence, fence[1:]):
        length = math.hypot(*(p1 - p0))
        n = max(1, round(length / SECTION))
        rot = along(*p0, *p1)
        for m in range(n):
            x, y = p0 + (p1 - p0) * (m + 0.5) / n
            if ok_point(x, y):
                put("dojowall", x, y, 150 * (length / n) / SECTION, rot, 4)
                take_box(x, y, rot, length / n / 2, 4)
    for side in (-1, 1):
        x, y = px(ya + side * (yha + 14), yb - yhb)
        if ok_point(x, y):
            put("dojowall", x, y, 110, facing(*(-v)), 2)

    # The pond: its footbridge across, reeds on its banks, lilies on it, lanterns at the
    # bridge's ends
    if pond_level is not None:
        # (across the pond along v at its middle: the footbridge centred on the
        # crossing, long enough for its ends to rest on the banks)
        across = pond & (np.abs(A - pa) <= cell * 0.75)
        b_lo, b_hi = (B[across].min(), B[across].max()) if across.any() else (pb, pb)
        mid = (b_lo + b_hi) / 2
        reach = (b_hi - b_lo) / 2 + cell / 2 + 4
        b_len = BRIDGE_LENGTH / 2 * scale_k
        scale = int(np.clip(math.ceil(100 * reach / b_len), *BRIDGE_SCALE))
        k_ = scale_k * scale / 100
        half_len = BRIDGE_LENGTH / 2 * k_
        half_w = BRIDGE_HALF * k_
        bx, by = px(pa, mid)
        rot = facing(*v)
        put("ninjaprop", bx, by, scale, rot, 4)
        for side in (-1, 1):
            x, y = px(pa + half_w + 12, mid + side * (half_len + 10))
            if ok_point(x, y):
                put("dojowall", x, y, 100, facing(*(-v * side)), 2)
        # (the reeds and the lilies drawn round the pond's middle, the bridge at its
        # least size, as before it reached the banks: the random numbers after them, the watchtowers' and
        # the cherry trees', unchanged; those on its way dropped below)
        k0 = scale_k * BRIDGE_SCALE[0] / 100
        cx, cy = px(pa, pb)
        take_box(cx, cy, rot, (BRIDGE_HALF + 1) * k0, (BRIDGE_LENGTH / 2 + 2) * k0)
        first = len(out)
        water = fin["water"]
        for k in range(70):
            ang_k = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(0.4, 1.35)
            # (as check_island reads them: the rounded px, the nearest point)
            x, y = (round(q) for q in px(pa + math.cos(ang_k) * ra * r,
                                         pb + math.sin(ang_k) * rb * r))
            i = min(cols - 1, max(0, round(x / cell)))
            j = min(rows - 1, max(0, round(y / cell)))
            if taken[j, i] or math.hypot(x - cx, y - cy) < BRIDGE_LENGTH / 2 * k0 + 6:
                continue
            if water[j, i]:
                if rng.uniform() < 0.5:
                    put("lilypads", x, y, int(rng.uniform(85, 140)), rng.integers(360),
                        int(rng.choice([0, 0, 1, 2])))
                    taken[j, i] = True
            elif ok_point(x, y) and water[max(0, j - 2):j + 3, max(0, i - 2):i + 3].any():
                put("reeds", x, y, int(rng.uniform(55, 100)), rng.integers(360),
                    int(rng.choice([0, 0, 1, 2])))
                taken[j, i] = True
        # (the bridge's way: its deck and the banks before its ends, kept clear)
        jj, ii = footprint(bx, by, rot, half_w + 4, half_len + 30)
        way = np.zeros_like(taken)
        way[jj, ii] = True
        taken |= way
        kept = [p for p in out[first:] if not way[min(rows - 1, max(0, round(p[2] / cell))),
                                                  min(cols - 1, max(0, round(p[1] / cell)))]]
        for p in out[first:]:
            if p not in kept:
                key = prop_types[p[0]]
                counts[key] -= 1
        out[first:] = kept
        # (its floor along the arch; the water beyond its ends filled up to them)
        on_v = B - mid
        strip = (np.abs(A - pa) <= half_w + cell / 4) & fin["water"][win] & pond
        floor = pond_level + (BRIDGE_FLOOR[0] + BRIDGE_FLOOR[1] * np.cos(
            np.pi * np.clip(on_v / half_len, -1, 1) / 2)) * k_
        ends = strip & (np.abs(on_v) > half_len - cell / 2)
        if ends.any():
            hw = h[win]
            hw[ends] = pond_level + BRIDGE_FLOOR[0] * k_
            fin["water"][win] &= ~ends
            fin["attrs"][win] &= np.where(ends, ~a_water & 0xff, 0xff).astype(np.uint8)
            h[win] = hw
        under = np.zeros_like(fin["water"])
        heights = np.zeros_like(h)
        under[win] = strip & ~ends
        heights[win] = floor
        deck = lay_walkway(fin, a_bits, under, heights)
        print("ninja footbridge: (%d, %d) scale %d, %d deck points, %d filled at its "
              "ends, floor %.0f..%.0f px" % (bx, by, scale, deck.sum(), ends.sum(),
                                             pond_level + BRIDGE_FLOOR[0] * k_,
                                             pond_level + sum(BRIDGE_FLOOR) * k_))

    # The watchtowers, their ladder toward the village's middle
    for ta, tb in TOWERS:
        base = px(ta, tb)
        look = px(maze_c[0], 0) - base
        place("watchtower", base, facing(*look), TOWER_HALF, int(rng.uniform(95, 115)))

    # The cherry trees round the compound and the pond
    for rect, n, ring, sides in SAKURA:
        ca_, cb_, ha_, hb_ = rect[:4]
        placed = 0
        for _ in range(n * 6):
            if placed >= n:
                break
            side = sides[int(rng.integers(len(sides)))]
            t = rng.uniform(-1, 1)
            a_ = ca_ + (t * ha_ if side < 2 else (ha_ + ring * rng.uniform(0.3, 1)) *
                        (1 if side == 2 else -1))
            b_ = cb_ + (t * hb_ if side >= 2 else (hb_ + ring * rng.uniform(0.3, 1)) *
                        (1 if side == 0 else -1))
            x, y = px(a_, b_)
            if not ok_point(x, y) or not free_box(x, y, 0, 10, 10, 0):
                continue
            take_box(x, y, 0, 10, 10)
            put("sakura", x, y, int(rng.uniform(*SAKURA_SCALE)), rng.integers(360))
            placed += 1

    print("ninja village: frame u (%.2f, %.2f), v (%.2f, %.2f); relief %+.0f..%+.0f px; "
          "pond %d points; %s" % (u[0], u[1], v[0], v[1], delta.min(), delta.max(),
                                  int(pond.sum()) if pond_level is not None else 0,
                                  ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return props + out
