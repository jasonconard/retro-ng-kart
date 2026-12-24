"""
The Great Canyon of the Winds (« Le Grand Canyon des Vents »): a deep, winding canyon cut
in the north of the red canyon's zone, where nothing stood, by the road of the jungle. It is
crossed under the glider from updraft to updraft, climbed back up its marked walls, and left
on wheels by its mouth. Laid here:

- the plateau (RIM px), raised round it in uneven steps, gullies down its slopes; the Table
  des Vents inside its bend, reached from the road by a trail that climbs it;
- the canyon: from its mouth (level with the road) down to the cirque at its end, its walls
  never even (the width, the bench half way up and the brink each have their own noise);
- the levels the game's own pieces stand on, flat at their height (PADS): the refuge's
  ledge, the marked walls' feet and tops, the bridges' ends, the arches' feet;
- three buttes on the rim, red rocks, fairy chimneys, dry trees and bushes.

Its updrafts, bridges, arches, refuge, marked walls and treasures are the game's
(src/app/engine/hub/canyon/canyon-layout.ts: the same numbers, canyon.spec.ts compares both).
Laid after every other place and path: its own random numbers, nothing else moves.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

#: The middle of the floor, from the mouth to the cirque: x, y, half width, height (px)
AXIS = [(23190, 10862, 70, 58), (22990, 10985, 104, 61), (22700, 11170, 96, 59),
        (22400, 11310, 100, 57), (22110, 11530, 112, 55), (21930, 11880, 118, 54),
        (22060, 12270, 112, 54), (22360, 12480, 106, 56), (22640, 12640, 196, 58)]
#: The plateau's height, the bench's (a share of the wall), how far the plateau goes
RIM = 270.0
BENCH = 0.52
PLATEAU = 170.0
#: Its steps down to the island's own ground (px high), their slope, how far it may reach
STEP, FALL, REACH = 42.0, 0.66, 820.0
#: The Table des Vents: the plateau inside the bend, its corners (px)
TABLE = [(22830, 11330), (22600, 11420), (22330, 11600), (22190, 11900), (22260, 12180),
         (22470, 12300), (22700, 12390), (22880, 12360), (23010, 12150), (23020, 11800),
         (22960, 11480)]
#: The trail up to the table (from the road), its half width; its first px level
TRAIL = [(24010, 11712), (23880, 11800), (23700, 11930), (23520, 11990), (23340, 11930),
         (23190, 11800), (23040, 11720), (22880, 11740), (22700, 11800)]
TRAIL_HALF = 13
#: The way in to the canyon's mouth, along its floor
WAY = [(23222, 10876), (23100, 10925), (22990, 10985), (22860, 11070)]
#: Level places: x0, y0, x1, y1, height (px), how far they ease into the rest
PADS = [
    # the refuge's ledge, over the great bend; its marked wall's foot, the top of the next
    (21692, 11770, 21812, 12084, 165, 6), (21814, 11890, 21880, 12010, 54, 14),
    (21596, 11760, 21694, 11880, RIM, 14),
    # the cirque's marked wall: its top on the table, its foot
    (22580, 12352, 22700, 12432, RIM, 8), (22580, 12448, 22700, 12520, 58, 8),
]
#: Round level places (x, y, r, height): the bridges' ends, the arches' feet
ROUNDS = [(22496, 11438, 44, RIM), (22304, 11182, 44, RIM), (22150, 11812, 44, RIM),
          (21826, 11648, 44, RIM), (22452, 12300, 40, RIM), (22228, 12660, 40, RIM),
          (23030, 11180, 36, RIM), (22820, 10850, 36, RIM), (22230, 12105, 40, RIM),
          (21768, 12270, 40, RIM)]
#: The jungle's road, as it passes by (px): the plateau falls to it, never crosses it
ROAD = [(22700, 10100), (22928, 10426), (23154, 10722), (23365, 11029), (23888, 11584),
        (24284, 11996), (24516, 12484), (24700, 13000)]
#: The buttes on the rim: x, y, radius, height over it
BUTTES = [(21640, 11360, 88, 78), (22080, 12800, 70, 96), (22860, 11560, 58, 58),
          (21560, 12210, 66, 60), (22560, 10900, 62, 50)]
#: No plant left this near the canyon's axis beyond its brink (px), this near the trails
CLEAR_TRAIL = 32.0

#: A point this far (px) from its neighbours' median takes it (check_island.py: a spike)
LONE = 62.0
#: Two of the red canyon's stone arches stood here: set again on the table (x, y, scale, way)
STONE_ARCHES = [(22420, 11740, 114, 150), (22842, 12172, 105, 60)]

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def dense(points, step=8.0):
    """A smooth line through the points (Catmull-Rom), a point every `step` px about"""
    p = np.asarray(points, float)
    out = []
    for k in range(len(p) - 1):
        a, b = p[max(0, k - 1)], p[k]
        c, d = p[k + 1], p[min(len(p) - 1, k + 2)]
        n = max(1, int(math.hypot(*(c - b)[:2]) // step))
        for i in range(n):
            t = i / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t +
                              (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def _noise(rng, count):
    """A smooth periodic-free noise along a line: a value (-1..1) at each px / its step"""
    return rng.uniform(-1, 1, count)


def _along(knots, s, step):
    """`knots` read at s (px), one every `step` px, smooth"""
    x = np.asarray(s) / step
    i = np.clip(np.floor(x).astype(int), 0, len(knots) - 2)
    t = _smooth(x - i)
    return knots[i] * (1 - t) + knots[i + 1] * t


def _field(rng, shape, cells):
    g = rng.uniform(-1, 1, (shape[0] // cells + 4, shape[1] // cells + 4))
    return ndimage.zoom(g, cells, order=3)[:shape[0], :shape[1]]


def _inside(points, x, y):
    out = np.zeros(np.shape(x), bool)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        cross = (ay > y) != (by > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            out ^= cross & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
    return out


def _edge_distance(points, x, y):
    """The distance to a closed outline"""
    best = np.full(np.shape(x), 1e9)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        ux, uy = bx - ax, by - ay
        t = np.clip(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - ux * t, y - ay - uy * t))
    return best


def _west_of(points, x, y):
    """The distance to a road running south-east, < 0 on its north-east side"""
    line = dense(points)[:, :2]
    k = cKDTree(line).query(np.stack([np.ravel(x), np.ravel(y)], 1))[1].reshape(np.shape(x))
    way = np.gradient(line, axis=0)[k]
    off = np.stack([x, y], -1) - line[k]
    side = np.sign(way[..., 0] * off[..., 1] - way[..., 1] * off[..., 0])
    return side * np.hypot(off[..., 0], off[..., 1])


def _way(points, x, y):
    """The distance from a line and the px along it, for arrays"""
    line = dense(points)
    d, k = cKDTree(line[:, :2]).query(np.stack([np.ravel(x), np.ravel(y)], 1))
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
    return d.reshape(np.shape(x)), run[k].reshape(np.shape(x)), run[-1]


def window(cell):
    xs = [p[0] for p in AXIS + TABLE + TRAIL]
    ys = [p[1] for p in AXIS + TABLE + TRAIL]
    return (int((min(xs) - REACH) // cell), int((min(ys) - REACH) // cell),
            int((max(xs) + 300) // cell), int((max(ys) + REACH) // cell))


def relief(x, y, ground, rng):
    """The canyon's heights (px) at (x, y), the island's own there being `ground`: (heights,
    how far past the brink (px, < 0: over the canyon), where it is all the island's own)"""
    shape = np.shape(x)
    line = dense(AXIS)
    d, k = cKDTree(line[:, :2]).query(np.stack([x.ravel(), y.ravel()], 1))
    d, k = d.reshape(shape), k.reshape(shape)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
    s = run[k]
    way = np.gradient(line[:, :2], axis=0)
    side = np.sign((x - line[k, 0]) * way[k, 1] - (y - line[k, 1]) * way[k, 0])
    half, floor = line[k, 2], line[k, 3]
    # (each bank its own noise: bays and spurs, then the small ones)
    wide = np.zeros(shape)
    bench = np.zeros(shape)
    for bank in (-1, 1):
        big, small, flat = _noise(rng, 40), _noise(rng, 120), _noise(rng, 60)
        own = side == bank
        wide = np.where(own, 20 * _along(big, s, 118) + 9 * _along(small, s, 41), wide)
        bench = np.where(own, 20 + 24 * _along(flat, s, 73), bench)
    patch = _field(rng, shape, 5)
    grain = rng.uniform(-1, 1, shape)
    e = d - half - wide - 5 * patch
    bench = np.maximum(bench, 5)
    lower = floor + (RIM - floor) * (BENCH + 0.07 * patch)
    rim = RIM + 11 * _field(rng, shape, 9)
    # The floor, a little scree at the walls' foot, the lower cliff, the bench, the upper one
    bed = floor + 2.2 * _field(rng, shape, 7) * _smooth((d - 40) / 60) + \
        9 * _smooth((e + 30) / 30)
    wall = bed + (lower - bed) * np.clip(e / 20, 0, 1)
    wall = np.where(e > 20 + bench, lower + (rim - lower) * np.clip((e - 20 - bench) / 20, 0, 1),
                    wall)
    brink = e - 40 - bench
    # The plateau, the table, then the steps down to the island's own ground
    table = np.where(_inside(TABLE, x, y), 0, _edge_distance(TABLE, x, y))
    out = np.minimum(np.maximum(0, brink - PLATEAU * (1 + 0.5 * _field(rng, shape, 13))),
                     np.maximum(0, table - 26 - 24 * patch))
    # (the plateau breaks off before the road, and before the mouth)
    mouth = np.hypot(x - AXIS[0][0], y - AXIS[0][1])
    out = np.maximum(out, 330 - mouth + 60 * patch)
    out = np.maximum(out, 250 - _west_of(ROAD, x, y) + 50 * patch)
    gully = 0.5 + 0.5 * _field(rng, shape, 11)
    down = np.maximum(0, out) * FALL * (0.75 + 0.7 * gully)
    level = np.floor(down / STEP)
    steps = STEP * (level + _smooth((down / STEP - level) / 0.42))
    high = np.where(brink > 0, rim - steps + 3 * grain * (steps > 4), wall)
    high = np.where((brink <= 0) & (out > 0), np.minimum(high, rim - steps), high)
    for bx, by, r, tall in BUTTES:
        far = np.hypot(x - bx, y - by) + 13 * patch + 5 * grain
        top = RIM + tall * (0.55 * np.clip((r - far) / 14, 0, 1) +
                            0.45 * np.clip((r * 0.66 - far) / 14, 0, 1))
        high = np.where((far < r) & (brink > 8), np.maximum(high, top), high)
    canyon = (brink <= 0) & (mouth > 30)
    # (outside: never under the island's own ground; the canyon alone is dug in it)
    high = np.where(canyon, high, np.maximum(high, ground))
    return high, brink, d, s


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed, roads):
    """The canyon laid (`roads`: the island's, their ground kept): {hq, biomes, props, ways}"""
    rng = np.random.default_rng(seed)
    i0, j0, i1, j1 = window(cell)
    win = (slice(j0, j1), slice(i0, i1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, biomes = hq.copy(), biomes.copy()
    ground = hq[win] * unit
    high, brink, d, s = relief(x, y, ground, rng)
    # The level places, eased into the rest
    for x0, y0, x1, y1, top, ease in PADS:
        off = np.hypot(np.maximum(0, np.maximum(x0 - x, x - x1)),
                       np.maximum(0, np.maximum(y0 - y, y - y1)))
        high = high + (top - high) * _smooth((ease + 0.01 - off) / ease)
    for cx, cy, r, top in ROUNDS:
        off = np.hypot(x - cx, y - cy) - r
        high = high + (top - high) * _smooth((26 - off) / 26)
    # The trail up the table: an even climb, cut or banked
    far, run, long = _way(TRAIL, x, y)
    at = height_reader(ground, i0, j0, cell)(*TRAIL[0])
    climb = at + (RIM - at) * _smooth(np.clip((run - 60) / (long - 180), 0, 1)) 
    keep = _smooth((78 - far) / 44)
    lane = (run > 4) & (brink > 0)
    high = np.where(lane, high + (climb - high) * keep, high)
    # The way in: from the road's own height down to the floor
    far_in, run_in, long_in = _way(WAY, x, y)
    # No lone column nor notch: a point far from its neighbours takes their middle
    for _ in range(3):
        middle = ndimage.median_filter(high, 3)
        high = np.where(np.abs(high - middle) > LONE, middle, high)
    # Water, roads and the other places: the ground there stays the island's
    hard = (attrs[win] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0
    free = _smooth((ndimage.distance_transform_edt(~hard) * cell - 40) / 120)
    # (a trail has no flag of its own: from its line)
    x0, y0, x1, y1 = i0 * cell - 200, j0 * cell - 200, i1 * cell + 200, j1 * cell + 200
    lines = np.array([p[:2] for road in roads for p in road
                      if x0 < p[0] < x1 and y0 < p[1] < y1], float)
    off = cKDTree(lines).query(np.stack([x.ravel(), y.ravel()], 1))[0].reshape(x.shape)
    free = free * _smooth((off - 45) / 130)
    border = np.minimum.reduce([ii - i0, jj - j0, i1 - 1 - ii, j1 - 1 - jj]) * cell
    free = free * _smooth(border / 80)
    new = ground + (high - ground) * free
    hq[win] = np.round(new / unit).astype(hq.dtype)
    moved = np.abs(new - ground) > 3
    fin["h"][win] = np.where(moved, new, fin["h"][win])
    # Red rock where the ground was moved
    red = names.index("redcanyon")
    rough = rng.uniform(-1, 1, x.shape)
    painted = ((new - ground > 8 + 6 * rough) | ((d < 330) & (np.abs(new - ground) > 2)) |
               (brink <= 0) & (free > 0.4 + 0.2 * rough))
    grown = ndimage.binary_opening(painted, iterations=1)
    land = biomes[win] != names.index("sea")
    biomes[win] = np.where(grown & land, red, biomes[win]).astype(biomes.dtype)
    fin["biome"][win] = np.where(grown & land, red, fin["biome"][win])
    # What stood on the ground moved, gone; its own rocks and plants
    def index(px, py):
        return int(round(py / cell)) - j0, int(round(px / cell)) - i0

    paths = [cKDTree(dense(line)[:, :2]) for line in (TRAIL, WAY)]

    def touched(kind, px, py):
        j, i = index(px, py)
        if prop_types[kind] == "roadlight" and \
                min(tree.query((px, py))[0] for tree in paths) < 45:
            return True
        return 0 <= j < x.shape[0] and 0 <= i < x.shape[1] and \
            (moved[j, i] or brink[j, i] <= 0 and free[j, i] > 0.3)

    kept = [p for p in props if not touched(*p[:3])]
    gone = sorted({prop_types[p[0]] for p in props if touched(*p[:3])})
    out = _dress(prop_types, rng, x, y, new, brink, d, free, cell, i0, j0)
    print("canyon of the winds: %d props removed (%s), %d laid; %d cells moved, from %.0f to "
          "%.0f px" % (len(props) - len(kept), ", ".join(gone), len(out), moved.sum(),
                       new[moved].min(), new[moved].max()))
    ways = [([[int(px), int(py)] for px, py in dense(line, 22.0)], TRAIL_HALF, "trail")
            for line in (TRAIL, WAY)]
    return {"hq": hq, "biomes": biomes, "props": kept + out, "ways": ways}


def height_reader(h, i0, j0, cell):
    def at(px, py):
        fi, fj = px / cell - i0, py / cell - j0
        i, j = int(fi), int(fj)
        u, v = fi - i, fj - j
        return float(h[j, i] * (1 - u) * (1 - v) + h[j, i + 1] * u * (1 - v) +
                     h[j + 1, i] * (1 - u) * v + h[j + 1, i + 1] * u * v)
    return at


#: Kept free of rocks and trees (x, y, r): the updrafts' feet, the marked walls' run-ups, the
#: bridges' ends, the arches' feet, the needle (canyon-layout.ts)
FREE = [(22620, 11215, 84), (22130, 11500, 84), (21925, 11900, 96), (22110, 12300, 84),
        (22520, 12560, 84), (22640, 12500, 80), (22700, 12690, 58), (21752, 11900, 150),
        (21646, 11820, 80), (22640, 12396, 80), (22700, 11800, 70)] + \
    [(x, y, r + 26) for x, y, r, _ in ROUNDS]


def _dress(prop_types, rng, x, y, h, brink, d, free, cell, i0, j0):
    """Rocks at the walls' foot, bushes and dead trees on the floor's edges, chimneys and
    rocks on the plateau: in uneven groups, never on the way through"""
    t = prop_types.index
    slope = np.hypot(*np.gradient(h, cell))
    slope = ndimage.maximum_filter(slope, 3)
    out = [[t("stonearch"), px, py, scale, way, 0] for px, py, scale, way in STONE_ARCHES]
    ways = dense(TRAIL), dense(WAY)
    trees = [cKDTree(line[:, :2]) for line in ways]

    def put(kind, px, py, scale, hue=0, apart=20):
        if any(math.hypot(px - fx, py - fy) < r for fx, fy, r in FREE):
            return False
        if min(tree.query((px, py))[0] for tree in trees) < CLEAR_TRAIL:
            return False
        if any(math.hypot(q[1] - px, q[2] - py) < (70 if q[0] == t("stonearch") else apart)
               for q in out):
            return False
        out.append([t(kind), int(px), int(py), int(scale), int(rng.integers(360)), hue])
        return True

    level = slope < 0.42
    foot = np.argwhere(level & (brink < -45) & (brink > -120) & (d > 58) & (free > 0.9))
    top = np.argwhere(level & (brink > 26) & (free > 0.95) & (h > RIM - 20) & (h < RIM + 14))
    side = np.argwhere(level & (brink > 60) & (free > 0.95) & (h > 100) & (h <= RIM - 20))
    for spots, clusters, kinds in (
            (foot, 46, (("rock", 2, 70, 170), ("boulder", 2, 70, 130), ("bush", 0, 60, 105),
                        ("rock", 2, 60, 110), ("deadtree", 0, 75, 110))),
            (top, 44, (("hoodoo", 0, 80, 150), ("rock", 2, 70, 160), ("bush", 0, 60, 100),
                       ("deadtree", 0, 80, 120), ("cactus", 0, 80, 120))),
            (side, 40, (("rock", 2, 80, 180), ("boulder", 2, 80, 150), ("deadtree", 0, 80, 120),
                        ("bush", 0, 60, 100)))):
        for _ in range(clusters):
            j, i = spots[int(rng.integers(len(spots)))]
            kind, hue, small, big = kinds[int(rng.integers(len(kinds)))]
            for _ in range(int(rng.integers(1, 5))):
                px = (i + i0) * cell + rng.normal(0, 26)
                py = (j + j0) * cell + rng.normal(0, 26)
                a, b = int(round(py / cell)) - j0, int(round(px / cell)) - i0
                if not (0 <= a < x.shape[0] and 0 <= b < x.shape[1]) or not level[a, b]:
                    continue
                if (brink[a, b] < 0) != (spots is foot):
                    continue
                if spots is foot and (d[a, b] < 52 or not -125 < brink[a, b] < -42):
                    continue
                put(kind, px, py, rng.uniform(small, big), hue, 26 if kind == "hoodoo" else 15)
    return out


def check(info, h, attrs, props):
    """An exported island's canyon: (problems, report). Its floor rolled from the road to the
    cirque, its walls steep, its level places at their height, its trail's climb"""
    cell = info["cell"]
    at = height_reader(h, 0, 0, cell)
    if at(*TRAIL[-1]) < 240 or at(*AXIS[4][:2]) > 90:
        return ["the canyon of the winds: not dug"], {}
    problems = []
    line = dense(AXIS)
    floor = [at(px, py) for px, py, _, _ in line[3:]]
    steep = max(abs(b - a) / 8 for a, b in zip(floor, floor[1:]))
    if steep > 0.3 or max(floor) > 80:
        problems.append("the canyon of the winds: its floor %.2f steep, %.0f px" % (
            steep, max(floor)))
    climb = dense(TRAIL)
    way = [at(px, py) for px, py in climb]
    grade = max(abs(b - a) / 8 for a, b in zip(way, way[1:]))
    if grade > 0.42 or way[-1] < RIM - 8:
        problems.append("the canyon of the winds: its trail %.2f steep, up to %.0f px" % (
            grade, way[-1]))
    for x0, y0, x1, y1, top, _ in PADS:
        # (the marked walls' edges are the walls' own)
        got = [at(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)
               for u in (0.25, 0.5, 0.75) for v in (0.25, 0.5, 0.75)]
        if max(abs(g - top) for g in got) > 2.5:
            problems.append("the canyon of the winds: level place at (%d, %d) %.0f..%.0f px, "
                            "not %.0f" % (x0, y0, min(got), max(got), top))
    for cx, cy, r, top in ROUNDS:
        got = [at(cx + r * 0.6 * math.cos(a), cy + r * 0.6 * math.sin(a))
               for a in np.linspace(0, 6.28, 9)] + [at(cx, cy)]
        if max(abs(g - top) for g in got) > 3:
            problems.append("the canyon of the winds: level place at (%d, %d) %.0f..%.0f px" % (
                cx, cy, min(got), max(got)))
    types = info["propTypes"]
    near = [types[p[0]] for p in props for fx, fy, r in FREE
            if math.hypot(p[1] - fx, p[2] - fy) < r - 4 and types[p[0]] in
            ("rock", "boulder", "deadtree", "hoodoo", "stonearch", "cactus")]
    if near:
        problems.append("the canyon of the winds: in the way: %s" % sorted(set(near)))
    return problems, {"canyon of the winds": "floor %.0f..%.0f px, rim %.0f, trail %.0f %% at "
                      "most" % (min(floor), max(floor), RIM, grade * 100)}
