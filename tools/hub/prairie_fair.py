"""
The Thousand Bulbs Fair (« La Foire aux Mille Ampoules »): the great meadow of the island's
centre-south, its widest land without a road, given a fairground and its countryside. Laid
here, after every other place and path:

- the fairground levelled at FLOOR on the plateau's edge, over the hollow of the swamp to
  its south; the five tulip fields' beds; the ramp's landing disc at the hollow's bottom;
- its ways: from the village's south (the west) and from the desert's road (the east) to the
  fair's two arches, joined by the alley that crosses it; two by-ways to two farms; the
  climb back from the hollow;
- the countryside round it, uneven: a windmill's farm on the hill, two farms in the meadow
  (their haystacks, their animals), groves, bushes, rocks, flowering patches, butterflies,
  foxes;
- its light on the island's glow map.

The fair itself (the big wheel, the merry-go-round, the big top, the stalls, the bulbs, the
tulips, the ramp) is the game's own: src/app/engine/hub/fair/fair-layout.ts has the same
numbers (fair.spec.ts compares them). Its own random numbers (SEED + 31000, + 31001): nothing
else moves.
"""

import math

import numpy as np
from scipy import ndimage

#: The game's numbers (fair-layout.ts)
FLOOR = 69.0
ALLEY = [(11900, 13412), (12060, 13452), (12240, 13470), (12430, 13462), (12610, 13425),
         (12780, 13372)]
ALLEY_HALF = 24
WHEEL = (12300, 13640, 130)
CAROUSEL = (12110, 13585, 48)
TENT = (12560, 13578, 64)
#: The tulip fields: x, y, half sizes, turn (radians), their ground
FIELDS = [(12080, 13262, 150, 62, 0.13, 69.5), (12470, 13250, 140, 58, -0.07, 71),
          (11690, 13575, 118, 74, 0.24, 67), (13048, 13575, 128, 66, -0.26, 69),
          (12235, 13075, 165, 46, 0.03, 71)]
RAMP = ((12392, 13790), (12412, 13851), 12)
TARGET = (12560, 14330, 78, 24)

#: The level ground (px): the fairground's outline, how far it eases into the meadow
GROUND = [(11860, 13350), (12200, 13360), (12600, 13335), (12715, 13335), (12745, 13430),
          (12735, 13640), (12680, 13730), (12500, 13850), (12330, 13850), (12180, 13800),
          (12030, 13680), (11930, 13560), (11850, 13470)]
EASE, FIELD_EASE, DISC_EASE = 90, 60, 120
#: The farms: x, y, how far level, its height, what stands on it: (type, u, v, scale, turn, hue)
#: (u to the east, v to the south, px from its middle)
FARMS = [
    # (the hill's: its windmill seen from the fair and from the road)
    (13000, 13092, 92, 88, [
        ("windmill", -6, -30, 130, 200, 0), ("cottage", 46, 14, 100, 160, 0),
        ("haystack", -52, 22, 118, 40, 0), ("haystack", -40, 40, 96, 150, 0),
        ("oak", 70, -34, 120, 10, 0), ("barrel", 64, 34, 60, 0, 0),
        ("livestock", -20, 50, 100, 70, 0), ("livestock", -4, 62, 96, 200, 0),
        ("livestock", 14, 56, 104, 310, 0)]),
    (11452, 13868, 104, 62, [
        ("barn", -10, -38, 105, 175, 0), ("house", 84, -16, 100, 235, 0),
        ("haystack", -62, -14, 125, 0, 0), ("haystack", -70, 14, 112, 80, 0),
        ("haystack", -50, 30, 100, 200, 0), ("livestock", -14, 50, 100, 60, 1),
        ("livestock", 14, 66, 105, 130, 2), ("livestock", 40, 52, 98, 280, 1),
        ("oak", 104, 46, 125, 90, 0), ("crate", 50, -14, 70, 20, 0)]),
    (13612, 12822, 100, 69, [
        ("windmill", 44, -40, 115, 120, 0), ("cottage", -30, -34, 105, 190, 0),
        ("barn", -66, 28, 85, 265, 0), ("haystack", 24, 36, 120, 10, 0),
        ("haystack", 42, 26, 104, 120, 0), ("haystack", 34, 54, 92, 220, 0),
        ("livestock", 62, 58, 100, 30, 3), ("livestock", 74, 74, 94, 150, 3),
        ("birch", 78, 22, 110, 0, 0)]),
]
#: Its ways (px), their half widths: the west's, the east's, the farms', the hollow's
WEST = [(11247, 11964), (11312, 12144), (11376, 12320), (11440, 12480), (11512, 12620),
        (11572, 12750), (11636, 12890), (11700, 13030), (11762, 13168), (11820, 13300),
        (11856, 13376), (11900, 13412), (11955, 13430), (12010, 13441)]
EAST = [(15812, 13716), (15740, 13672), (15640, 13612), (15520, 13552), (15400, 13492),
        (15290, 13506), (15168, 13548), (14992, 13552), (14832, 13576), (14656, 13494),
        (14500, 13462), (14340, 13426), (14150, 13400), (13950, 13412), (13760, 13400),
        (13560, 13412), (13400, 13396), (13240, 13344), (13080, 13326), (12930, 13336),
        (12780, 13372)]
TO_BARN = [(11762, 13168), (11640, 13300), (11530, 13440), (11476, 13600), (11474, 13730),
           (11484, 13796)]
TO_MILL = [(13560, 13412), (13580, 13290), (13600, 13150), (13596, 13010), (13604, 12900)]
TO_HILL = [(13080, 13326), (13058, 13262), (13026, 13190), (13010, 13150)]
BACK = [(12630, 14300), (12690, 14220), (12745, 14110), (12768, 13980), (12758, 13850),
        (12728, 13720), (12706, 13600), (12706, 13500), (12704, 13400)]
#: The footpaths to the farms' doors (house_paths.py: every home has one)
DOORS = [[(11484, 13796), (11486, 13838), (11472, 13862), (11444, 13860)],
         [(11486, 13838), (11500, 13878), (11530, 13890), (11552, 13872)],
         [(13010, 13150), (13037, 13121)], [(13604, 12900), (13565, 12853)],
         [(13598, 12884), (13586, 12844), (13583, 12807)]]
#: No road's light there (px: x0, y0, x1, y1)
UNLIT = [(11850, 13345, 12765, 13860)]
WAYS = [(WEST, 13, "west"), (EAST, 13, "east"), (ALLEY, ALLEY_HALF, "alley"),
        (TO_BARN, 9, "barn"), (TO_MILL, 9, "mill"), (TO_HILL, 9, "hill"), (BACK, 10, "back")] + \
    [(line, 5, "door %d" % k) for k, line in enumerate(DOORS)]
WAY_EDGE = 40
#: Where the countryside is sown (px)
LAND = (11150, 12500, 14150, 14020)
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: What is taken away under a level ground or a way (the grass grows by itself)
SMALL = ("grass", "flowers", "pebbles", "fern", "butterflies", "birds")


def _ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _off_line(line, x, y):
    """(distance to a polyline, px along it), for arrays"""
    best = np.full(np.shape(x), 1e9)
    at = np.zeros(np.shape(x))
    run = 0.0
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        dx, dy = bx - ax, by - ay
        long = math.hypot(dx, dy)
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / long ** 2, 0, 1)
        d = np.hypot(ax + dx * t - x, ay + dy * t - y)
        at = np.where(d < best, run + t * long, at)
        best = np.minimum(best, d)
        run += long
    return best, at


def smooth(points, step=14.0):
    """A Catmull-Rom line through the points, a point every `step` px about"""
    p = np.asarray(points, float)
    out = []
    for k in range(len(p) - 1):
        a, b, c, d = p[max(0, k - 1)], p[k], p[k + 1], p[min(len(p) - 1, k + 2)]
        n = max(1, int(math.hypot(*(c - b)) // step))
        for i in range(n):
            t = i / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t +
                              (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(q) for q in out + [p[-1]]]


#: Every way as it is driven: (points, half width, name)
LINES = [(ALLEY if name == "alley" else smooth(line), half, name) for line, half, name in WAYS]


def _inside(points, x, y):
    out = np.zeros(np.shape(x), bool)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        if ay != by:
            out ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
    return out


def off_ground(x, y):
    """The distance to the fairground's outline (0 on it)"""
    d, _ = _off_line(GROUND + GROUND[:1], x, y)
    return np.where(_inside(GROUND, x, y), 0, d)


def off_field(field, x, y):
    fx, fy, u, v, turn, _ = field
    c, s = math.cos(turn), math.sin(turn)
    a = np.abs((x - fx) * c + (y - fy) * s) - u
    b = np.abs(-(x - fx) * s + (y - fy) * c) - v
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0))


def _level(h, attrs, cell):
    """The ground (`h`: px, in place): the ways first, then the level places over them"""
    xs = [p[0] for line, _, _ in LINES for p in line] + [f[0] for f in FARMS]
    ys = [p[1] for line, _, _ in LINES for p in line] + [TARGET[1] + 220]
    j0, j1 = int(min(ys) // cell) - 14, int(max(ys) // cell) + 14
    i0, i1 = int(min(xs) // cell) - 14, int(max(xs) // cell) + 14
    win = (slice(j0, j1), slice(i0, i1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    own = h[win].copy()
    new = own.copy()
    # (the roads, the bridges and the water keep their ground)
    hard = (attrs[win] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0

    def place(d, top, ease):
        w = 1 - _ease(d / ease)
        new[...] = new * (1 - w) + top * w

    place(off_ground(x, y), FLOOR, EASE)
    for field in FIELDS:
        place(np.maximum(0, off_field(field, x, y) - 10), field[5], FIELD_EASE)
    for fx, fy, r, top, _ in FARMS:
        place(np.maximum(0, np.hypot(x - fx, y - fy) - r), top, 70)
    tx, ty, r, top = TARGET
    place(np.maximum(0, np.hypot(x - tx, y - ty) - r - 34), top, DISC_EASE)
    # The ways follow the ground, its bumps smoothed along their axis
    for line, half, name in LINES:
        if name == "alley":
            continue
        d, at = _off_line(line, x, y)
        long = float(np.sum(np.hypot(*np.diff(np.asarray(line), axis=0).T)))
        marks = np.linspace(0, long, max(6, int(long / 24)))
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.asarray(line), axis=0).T))])
        px = np.interp(marks, run, [p[0] for p in line])
        py = np.interp(marks, run, [p[1] for p in line])
        axis = np.array([_read(new, i0, j0, cell, a, b) for a, b in zip(px, py)])
        ends = axis[0], axis[-1]
        for _ in range(3):
            axis = np.convolve(np.pad(axis, 3, mode="edge"), np.ones(7) / 7, mode="valid")
            # (its ends stay those of what it joins)
            pull = np.minimum(1, np.minimum(marks, long - marks) / 110)
            axis = axis * pull + np.where(marks < long / 2, *ends) * (1 - pull)
        w = 1 - _ease((d - half - 6) / WAY_EDGE)
        w = w * np.clip(np.where(name == "east", at - 34, 1e3) / 50, 0, 1)
        new[...] = new * (1 - w) + np.interp(at, marks, axis) * w
    # (a level place stays level where a way comes in: laid again, tighter)
    place(off_ground(x, y), FLOOR, 26)
    for field in FIELDS:
        place(off_field(field, x, y), field[5], 18)
    place(np.maximum(0, np.hypot(x - tx, y - ty) - r - 16), top, 30)
    # (the brook keeps its banks; a kart wades across it)
    wet = (attrs[win] & A_WATER) != 0
    bank = _ease((ndimage.distance_transform_edt(~wet) * cell - 14) / 60)
    h[win] = np.where(hard, own, own + (new - own) * bank)


def _read(h, i0, j0, cell, px, py):
    fi, fj = px / cell - i0, py / cell - j0
    i, j = int(fi), int(fj)
    u, v = fi - i, fj - j
    return float(h[j, i] * (1 - u) * (1 - v) + h[j, i + 1] * u * (1 - v) +
                 h[j + 1, i] * (1 - u) * v + h[j + 1, i + 1] * u * v)


def _clear(x, y, own=0.0):
    """How far (x, y) is from everything of the fair's (px, < 0: on it)"""
    d = [float(off_ground(x, y)), math.hypot(x - TARGET[0], y - TARGET[1]) - TARGET[2]]
    d += [float(off_field(f, x, y)) for f in FIELDS]
    d += [math.hypot(x - f[0], y - f[1]) - f[2] - own for f in FARMS]
    d += [float(_off_line(line, x, y)[0]) - half for line, half, _ in LINES]
    return min(d)


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed):
    """The fair's ground laid: {hq, props, ways: [(points, half width, "trail")]}"""
    h = hq * unit
    _level(h, attrs, cell)
    fin["h"][:h.shape[0]] += (h - hq * unit)[:fin["h"].shape[0]]
    hq = np.round(h / unit).astype(hq.dtype)
    x0, y0, x1, y1 = 11100, 11950, 15850, 14600

    def kept(p):
        if not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        # (by the desert's road, the road's own things stay)
        if attrs[int(p[2] // cell), int(p[1] // cell)] & (A_ROAD | A_BRIDGE):
            return True
        return _clear(p[1], p[2], -10) > (3 if prop_types[p[0]] in SMALL else 14)

    before = len(props)
    props = [p for p in props if kept(p)]
    gone = before - len(props)
    new = _dress(np.random.default_rng(seed), props, attrs, h, prop_types, cell)
    print("prairie fair: its ground at %.0f px, %d props removed, %d laid (%s); its ways: %s" % (
        FLOOR, gone, len(new),
        ", ".join("%s %d" % (prop_types[t], sum(p[0] == t for p in new))
                  for t in sorted({p[0] for p in new})),
        ", ".join("%s %d px" % (name, sum(math.dist(a, b) for a, b in zip(line, line[1:])))
                  for line, _, name in LINES)))
    return {"hq": hq, "props": props + new,
            "ways": [([[int(round(px)), int(round(py))] for px, py in line], half, "trail")
                     for line, half, _ in LINES]}


def _dress(rng, props, attrs, h, prop_types, cell):
    """The farms, then the countryside: groves, hedges of bushes, stones, flowering patches,
    all in uneven groups"""
    out = []
    for fx, fy, _, _, things in FARMS:
        for kind, u, v, scale, turn, hue in things:
            out.append([prop_types.index(kind), int(fx + u), int(fy + v), scale, turn, hue])
    x0, y0, x1, y1 = LAND
    big = np.array([(p[1], p[2]) for p in props if x0 - 60 < p[1] < x1 + 60 and
                    y0 - 60 < p[2] < y1 + 60 and prop_types[p[0]] not in SMALL] or
                   [(0, 0)], float)
    laid = []

    def put(kind, x, y, scale, apart, hue=0, clear=16):
        if not (x0 < x < x1 and y0 < y < y1):
            return False
        j, i = int(round(y / cell)), int(round(x / cell))
        if (attrs[j - 1:j + 2, i - 1:i + 2] & (A_WATER | A_ROAD | A_BRIDGE)).any():
            return False
        around = h[j - 1:j + 2, i - 1:i + 2]
        if np.ptp(around) > 8 or _clear(x, y) < clear:
            return False
        if np.min(np.hypot(big[:, 0] - x, big[:, 1] - y)) < apart:
            return False
        if any(math.hypot(q[0] - x, q[1] - y) < min(apart, q[2]) for q in laid):
            return False
        laid.append((x, y, apart))
        out.append([prop_types.index(kind), int(x), int(y), int(scale),
                    int(rng.integers(360)), hue])
        return True

    def somewhere():
        return rng.uniform(x0, x1), rng.uniform(y0, y1)

    # The groves: an oak or two, birches, their bushes and ferns at the edge
    for k in range(34):
        gx, gy = somewhere()
        wide = rng.uniform(24, 74)
        birch = rng.uniform() < 0.4
        for _ in range(int(rng.integers(2, 9))):
            a, r = rng.uniform(0, 2 * math.pi), wide * math.sqrt(rng.uniform())
            put("birch" if birch or rng.uniform() < 0.2 else "oak", gx + math.cos(a) * r,
                gy + math.sin(a) * r, rng.uniform(80, 138), 21, clear=26)
        for _ in range(int(rng.integers(2, 6))):
            a, r = rng.uniform(0, 2 * math.pi), wide * rng.uniform(0.8, 1.6)
            put("bush" if rng.uniform() < 0.7 else "fern", gx + math.cos(a) * r,
                gy + math.sin(a) * r, rng.uniform(70, 125), 12)
        if rng.uniform() < 0.3:
            put("log", gx + rng.uniform(-60, 60), gy + rng.uniform(-60, 60),
                rng.uniform(80, 110), 18)
    # The hay left in the meadow, by rows that bend, some rows short
    for _ in range(9):
        gx, gy = somewhere()
        a, bend = rng.uniform(0, 2 * math.pi), rng.uniform(-0.12, 0.12)
        for n in range(int(rng.integers(2, 6))):
            put("haystack", gx, gy, rng.uniform(85, 125), 20, clear=22)
            step = rng.uniform(32, 52)
            gx, gy, a = gx + math.cos(a) * step, gy + math.sin(a) * step, a + bend
    # The stones, by twos and threes
    for _ in range(26):
        gx, gy = somewhere()
        for n in range(int(rng.integers(1, 4))):
            put("boulder" if n == 0 and rng.uniform() < 0.35 else "rock",
                gx + rng.normal(0, 13), gy + rng.normal(0, 13), rng.uniform(55, 125), 10)
    # The flowering patches: thick in the middle, thin at the edge
    for _ in range(46):
        gx, gy = somewhere()
        wide = rng.uniform(30, 105)
        for _ in range(int(wide / rng.uniform(3.4, 7))):
            put("flowers", gx + rng.normal(0, wide / 2), gy + rng.normal(0, wide / 2.6),
                rng.uniform(80, 145), 8, clear=6)
        if rng.uniform() < 0.45:
            put("butterflies", gx, gy, rng.uniform(80, 110), 10, int(rng.integers(5)), 4)
    # (and by the fair's own edges, against its fields)
    for fx, fy, u, v, turn, _ in FIELDS:
        put("butterflies", fx + u * 0.4, fy - v - 16, 100, 4, int(rng.integers(5)), 2)
    for _ in range(9):
        fox = rng.uniform() < 0.75
        at, scale = somewhere(), rng.uniform(37, 43)
        # (un oiseau : à la taille de ceux de l'île, hub-scale.spec.ts)
        put("fox" if fox else "birds", *at, scale if fox else scale * 2.2, 90,
            clear=60)
    return out


#: Its light at night: (x, y, sRGB, strength before the exposure, spread in cells)
def spots():
    out = []
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.asarray(ALLEY, float), axis=0).T))])
    for k, s in enumerate(np.arange(70, run[-1] - 40, 74)):
        x = float(np.interp(s, run, [p[0] for p in ALLEY]))
        y = float(np.interp(s, run, [p[1] for p in ALLEY]))
        out.append((x, y, ((255, 206, 120), (255, 178, 96), (255, 190, 140))[k % 3], 0.5, 2.6))
    wx, wy, r = WHEEL
    out += [(wx, wy, (255, 214, 140), 0.6, 4.2), (wx - 80, wy, (255, 150, 120), 0.3, 3.4),
            (wx + 80, wy, (150, 200, 255), 0.3, 3.4)]
    out.append((*CAROUSEL[:2], (255, 196, 110), 0.7, 3.4))
    out.append((*TENT[:2], (255, 176, 104), 0.7, 4.0))
    out.append((*RAMP[1], (255, 200, 120), 0.35, 2.0))
    out.append((*TARGET[:2], (255, 206, 120), 0.45, 4.4))
    for fx, fy, _, _, things in FARMS:
        out += [(fx + q[1], fy + q[2] + 16, (255, 206, 140), 0.35, 1.8) for q in things
                if q[0] in ("cottage", "house")]
    return out


def light(cell, exposure, strongest):
    from neon_rooftop import splash_light
    return splash_light(spots(), cell, exposure, strongest, 14)


def own_ground(x, y):
    """On the fairground or a field: nothing of the roads' lights there"""
    return float(off_ground(x, y)) <= 0 or any(float(off_field(f, x, y)) <= 2 for f in FIELDS)


def check(info, h, attrs, biomes, props):
    """An exported island's fair: (problems, report). Its ground, its fields and its target
    level and dry, nothing standing on them, its ways clear, gentle, joining the network at
    both ends"""
    cell, types = info["cell"], info["propTypes"]
    problems = []

    def at(x, y):
        return _read(h, 0, 0, cell, x, y)

    if abs(at(12330, 13560) - FLOOR) > 3:
        return ["the prairie fair: not laid"], {}
    uneven = 0.0
    for x in range(11860, 12850, 18):
        for y in range(13310, 13850, 18):
            if off_ground(x, y) <= 0 and _off_line(ALLEY, x, y)[0] > 40:
                uneven = max(uneven, abs(at(x, y) - FLOOR))
    for fx, fy, u, v, turn, top in FIELDS:
        c, s = math.cos(turn), math.sin(turn)
        for a in np.linspace(-0.9, 0.9, 7):
            for b in np.linspace(-0.9, 0.9, 5):
                uneven = max(uneven, abs(at(fx + a * u * c - b * v * s,
                                            fy + a * u * s + b * v * c) - top))
    for a in np.linspace(0, 6.28, 13):
        for r in (0, 30, 74):
            uneven = max(uneven, abs(at(TARGET[0] + math.cos(a) * r,
                                        TARGET[1] + math.sin(a) * r) - TARGET[3]))
    if uneven > 1.6:
        problems.append("the prairie fair: its ground %.1f px uneven" % uneven)
    on = sorted({types[p[0]] for p in props if own_ground(p[1], p[2]) or
                 math.hypot(p[1] - TARGET[0], p[2] - TARGET[1]) < TARGET[2]})
    if on:
        problems.append("the prairie fair: on its ground: %s" % on)
    solid = {types.index(t) for t in ("oak", "birch", "rock", "boulder", "haystack", "barn",
                                      "house", "cottage", "windmill", "deadtree", "log")}
    steep = 0.0
    for line, half, name in LINES:
        barred = {types[p[0]] for p in props if p[0] in solid and
                  float(_off_line(line, p[1], p[2])[0]) < half + 5}
        if barred:
            problems.append("the prairie fair: its way %s barred by %s" % (name, sorted(barred)))
        for (ax, ay), (bx, by) in zip(line, line[1:]):
            steep = max(steep, abs(at(ax, ay) - at(bx, by)) / math.dist((ax, ay), (bx, by)))
            j, i = int(round(by / cell)), int(round(bx / cell))
            # (the east's crosses the brook, a few px deep: a ford)
            if attrs[j, i] & (A_WATER | A_LAVA) and not (
                    name == "east" and math.dist((bx, by), ALLEY[-1]) < 90):
                problems.append("the prairie fair: its way %s in the water at (%d, %d)" % (
                    name, bx, by))
    if steep > 0.34:
        problems.append("the prairie fair: a way too steep (%.2f)" % steep)
    mine = {tuple(int(round(c)) for c in line[0]) for line, _, _ in LINES}
    for end, name in ((WEST[0], "west"), (EAST[0], "east")):
        near = min(math.hypot(p[0] - end[0], p[1] - end[1]) for road in info["roads"]
                   if tuple(road[0]) not in mine for p in road)
        if near > 34:
            problems.append("the prairie fair: its %s way %d px from the network" % (name, near))
    return problems, {"prairie fair": "ground %.1f px uneven at most, its ways %.0f %% at most" % (
        uneven, steep * 100)}
