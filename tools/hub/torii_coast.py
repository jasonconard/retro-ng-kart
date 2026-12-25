"""
« L'Allée des Mille Toriis »: the north-west's empty coast (x 6 700-10 250, y 1 100-2 700, no
road within 1 000 px) given a way of its own. Laid here:

- the alley (WAY), its ground a terrace of its own at the heights written here: from the fox
  shrine's path down to the headland, round the bay, down to the beach and along it, up to the
  fishermen's trail in the east: a loop from one side of the network to the other;
- the pagoda's level court on the headland and its spur, the run-up of the leaps over the bay,
  the feet of the lone houses and of the climbing rock (ROUNDS);
- the ford (FORD): a wadeable bank in the sea, a loop off the beach under the great torii;
- the country round it, uneven: cherry trees in clusters, pines bent over the shore, bamboo
  tufts, rocks, flowers, cranes, butterflies, crabs; the lanterns' light at night (light()).

The torii, the pagoda, the sea stacks, the arched bridges, the bells and the lanterns are the
game's own: src/app/engine/hub/torii/torii-layout.ts, the same numbers (torii.spec.ts compares
them). Its own random numbers (SEED + 35000), after every other place and trail: nothing else
moves.
"""

import math

import numpy as np
from scipy import ndimage

#: The game's numbers (torii-layout.ts): the alley (x, y, height), its half width
WAY = [(7085, 2668, 172.4), (7146, 2588, 166), (7170, 2490, 151), (7138, 2390, 134),
       (7075, 2300, 117), (7038, 2205, 101), (7055, 2105, 85), (7120, 2030, 70),
       (7212, 1998, 60),
       (7300, 2005, 56), (7430, 2000, 53), (7560, 1985, 52.5),
       (7690, 1970, 54), (7800, 1925, 54), (7875, 1855, 51), (7925, 1780, 45.5),
       (8005, 1700, 38), (8110, 1630, 30), (8235, 1570, 24.5), (8360, 1525, 21),
       (8480, 1470, 17.5), (8600, 1435, 14.5), (8740, 1430, 13), (8880, 1435, 11.5),
       (9010, 1405, 8.5), (9140, 1370, 6.5), (9280, 1385, 5.5), (9420, 1375, 5),
       (9550, 1365, 5), (9650, 1420, 6.5), (9705, 1515, 9.5), (9780, 1610, 12.5),
       (9880, 1690, 15.5), (9985, 1765, 19), (10075, 1860, 23), (10135, 1955, 27),
       (10196, 2041, 30.1)]
WAY_HALF = 14
#: Off the alley to the pagoda's court, then from the court along the headland's brink to the
#: run-up of the leaps
SPUR = [(7072, 2084, 81), (7010, 2020, 69), (6935, 1945, 56), (6872, 1898, 48.5),
        (6862, 1880, 48), (6935, 1876, 49.5), (7040, 1888, 54), (7150, 1889, 55.2)]
#: The ford's loop off the beach, wadeable this far each side
FORD = [(8655, 1432), (8720, 1375), (8755, 1310), (8765, 1215), (8795, 1135), (8865, 1095),
        (8935, 1135), (8965, 1215), (8980, 1300), (9010, 1360), (9050, 1396)]
FORD_HALF = 40
#: Level places: x, y, r, height
ROUNDS = [(6812, 1864, 46, 48), (7152, 1889, 30, 55.2), (9400, 1470, 60, 6),
          (7205, 2236, 22, 104), (7552, 2066, 22, 64), (8286, 1646, 22, 34),
          (9868, 1806, 22, 19)]

#: The terrace: level this far past its half width, eased into the slope over so many px
LEDGE, EDGE = 26.0, 58.0
SPUR_HALF = 11
#: Nothing solid this near an axis; the game's own things (x, y, r)
GATE = 36.0
FREE = [(6812, 1864, 62), (7152, 1889, 50), (9400, 1488, 78), (7205, 2236, 36), (7552, 2066, 36),
        (8286, 1646, 36), (9868, 1806, 36), (8180, 1532, 40), (8455, 1450, 40),
        (7860, 1804, 62), (8640, 1462, 26)]
#: Where the country is sown (px)
LAND = (6620, 1290, 10260, 2660)
WARM, RED = (255, 196, 112), (255, 128, 84)
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
SMALL = ("grass", "flowers", "pebbles", "fern", "butterflies", "birds")


def _ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def smooth(points, step=14.0):
    """A Catmull-Rom line through the points, heights included, a point every `step` px
    about (torii-layout.ts `smooth`: the same)"""
    p = np.asarray(points, float)
    out = []
    for k in range(len(p) - 1):
        a, b, c, d = p[max(0, k - 1)], p[k], p[k + 1], p[min(len(p) - 1, k + 2)]
        n = max(1, int(round(math.hypot(*(c - b)[:2]) / step)))
        for i in range(n):
            t = i / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t +
                              (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


ALLEY, COURT, BANK = smooth(WAY), smooth(SPUR), smooth(FORD)


def _off(line, x, y):
    """(the distance to a line, its height at the nearest point if it has some)"""
    best = np.full(np.shape(x), 1e9)
    z = np.zeros(np.shape(x))
    for p, q in zip(line, line[1:]):
        dx, dy = q[0] - p[0], q[1] - p[1]
        t = np.clip(((x - p[0]) * dx + (y - p[1]) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        d = np.hypot(p[0] + dx * t - x, p[1] + dy * t - y)
        if len(p) > 2:
            z = np.where(d < best, p[2] + (q[2] - p[2]) * t, z)
        best = np.minimum(best, d)
    return best, z


def _clear(x, y):
    """How far (x, y) is from the axes (px)"""
    return min(float(_off(line, x, y)[0]) for line in (ALLEY, COURT, BANK))


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed,
          shore_field, wade_bits):
    """The coast laid: {hq, attrs, shore, props, ways: [(points, half, style)]}"""
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = 6500, 960, 10420, 2860
    win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, attrs, shore = hq.copy(), attrs.copy(), shore.copy()
    ground = hq[win] * unit
    flags = attrs[win]
    wet = (flags & A_WATER) != 0
    h = ground.copy()
    for cx, cy, r, top in ROUNDS:
        w = 1 - _ease((np.hypot(x - cx, y - cy) - r) / 46)
        h = h * (1 - w) + top * w
    for line, half in ((COURT, SPUR_HALF), (ALLEY, WAY_HALF)):
        d, z = _off(line, x, y)
        w = 1 - _ease((d - half - LEDGE) / EDGE)
        h = h * (1 - w) + z * w
    # (the court stays level where its spur comes in; both ends keep what they join)
    for cx, cy, r, top in ROUNDS:
        w = 1 - _ease((np.hypot(x - cx, y - cy) - r) / 16)
        h = h * (1 - w) + top * w
    for jx, jy, _ in (WAY[0], WAY[-1]):
        w = _ease((np.hypot(x - jx, y - jy) - 26) / 60)
        h = ground * (1 - w) + h * w
    # The ford: from the beach's own ground down to the sea's level
    d, _ = _off(BANK, x, y)
    ford = wet & (d < FORD_HALF + 8)
    # (the shore: land stays land, over the water)
    dry = ndimage.distance_transform_edt(~wet) * cell
    h = np.where(wet, ground, np.maximum(h, np.minimum(ground, 3)))
    slope = (1 - _ease((d - 20) / 40)) * _ease((_off(ALLEY, x, y)[0] - 42) / 34)
    h = np.where(~wet & (dry < 90), h * (1 - slope) + np.minimum(h, 1.5 + dry * 0.13) * slope, h)
    own = (np.abs(h - ground) > unit / 2) & ((flags & (A_ROAD | A_BRIDGE)) == 0) & ~wet
    hq[win] = np.where(own, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own, h, fin["h"][win])
    wade = np.where(d < 24, 3, np.where(d < FORD_HALF - 4, 2, 1)).astype(np.uint8)
    was = np.asarray(fin["wade"][win])
    wade = np.where(ford, np.maximum(was, wade), was)
    for grid in (attrs, fin["attrs"]):
        new = np.where(ford, (grid[win] & ~np.uint8(0x0c)) | wade_bits(wade), grid[win])
        grid[win] = new.astype(grid.dtype)
    fin["wade"][win] = wade.astype(fin["wade"].dtype)

    near_x, near_y = (x0 + 60, x1 - 60), (y0 + 60, y1 - 60)

    def stays(p):
        px, py = p[1], p[2]
        if not (near_x[0] < px < near_x[1] and near_y[0] < py < near_y[1]):
            return True
        small = prop_types[p[0]] in SMALL
        if attrs[int(py // cell), int(px // cell)] & (A_ROAD | A_BRIDGE):
            return True
        if any(math.hypot(px - fx, py - fy) < r for fx, fy, r in FREE):
            return False
        # (at both ends, what the other trails have stays)
        ends = min(math.hypot(px - e[0], py - e[1]) for e in (WAY[0], WAY[-1]))
        return _clear(px, py) > (WAY_HALF + 3 if small else GATE if ends > 60 else 18)

    kept = [p for p in props if stays(p)]
    new = _dress(rng, kept, attrs, biomes, names, hq * unit, prop_types, cell)
    kinds = sorted({p[0] for p in new})
    print("torii coast: its alley %d px, %d props removed, %d laid (%s), %d points of ford" % (
        np.hypot(*np.diff(ALLEY[:, :2], axis=0).T).sum(), len(props) - len(kept), len(new),
        ", ".join("%s %d" % (prop_types[t], sum(p[0] == t for p in new)) for t in kinds),
        ford.sum()))
    ways = [([[int(round(a)), int(round(b))] for a, b, _ in line], half, "trail")
            for line, half in ((ALLEY, WAY_HALF), (COURT, SPUR_HALF))]
    return {"hq": hq, "attrs": attrs, "shore": shore, "props": kept + new, "ways": ways}


def _dress(rng, props, attrs, biomes, names, h, prop_types, cell):
    """The cherry trees in clusters, the pines of the shore, the bamboo, the stones, the
    flowers, the animals: uneven groups, thicker near the alley"""
    out = []
    x0, y0, x1, y1 = LAND
    sand, taiga = names.index("beach"), names.index("taiga")
    known = {}
    for p in props:
        known.setdefault(prop_types[p[0]], []).append(p)
    big = np.array([(p[1], p[2]) for p in props if x0 - 60 < p[1] < x1 + 60 and
                    y0 - 60 < p[2] < y1 + 60 and prop_types[p[0]] not in SMALL], float)

    def put(kind, x, y, scale, apart, clear=GATE, hue=None, on=None, slope=17):
        if not (x0 < x < x1 and y0 < y < y1):
            return False
        j, i = int(round(y / cell)), int(round(x / cell))
        if (attrs[j - 1:j + 2, i - 1:i + 2] & (A_WATER | A_ROAD | A_BRIDGE)).any():
            return False
        ground = biomes[j, i]
        if on == "sand" and ground != sand or on == "green" and ground == sand or \
                on == "soft" and ground in (sand, taiga):
            return False
        if np.ptp(h[j - 1:j + 2, i - 1:i + 2]) > slope or _clear(x, y) < clear:
            return False
        if any(math.hypot(x - fx, y - fy) < r for fx, fy, r in FREE):
            return False
        # (an animal: this far from its own kind, just off the rest)
        own = prop_types.index(kind)
        if np.min(np.hypot(big[:, 0] - x, big[:, 1] - y)) < min(apart, 24) or \
                any(math.hypot(q[1] - x, q[2] - y) < (apart if q[0] == own else min(apart, 16))
                    for q in out):
            return False
        rows = known.get(kind) or [[0, 0, 0, 100, 0, 0]]
        one = rows[int(rng.integers(len(rows)))]
        tint = (one[5] if len(one) > 5 else 0) if hue is None else hue
        out.append([prop_types.index(kind), int(x), int(y), int(scale or one[3]),
                    int(rng.integers(360)), int(tint)])
        return True

    def beside(least, most):
        """A point beside the alley, this far from its axis"""
        k = int(rng.integers(2, len(ALLEY) - 2))
        dx, dy = (ALLEY[k + 1] - ALLEY[k - 1])[:2]
        side = (1 if rng.random() < 0.5 else -1) * rng.uniform(least, most) / math.hypot(dx, dy)
        return ALLEY[k][0] + dy * side, ALLEY[k][1] - dx * side

    def group(kinds, at, count, wide, scales, apart, **more):
        for _ in range(count):
            a, r = rng.uniform(0, 2 * math.pi), wide * math.sqrt(rng.uniform())
            kind = kinds[int(rng.integers(len(kinds)))]
            put(kind, at[0] + math.cos(a) * r, at[1] + math.sin(a) * r, rng.uniform(*scales),
                apart, **more)

    def anywhere():
        return rng.uniform(x0, x1), rng.uniform(y0, y1)

    # The cherry trees: big clusters by the alley, looser ones up the hills
    for _ in range(46):
        at = beside(52, 170)
        group(("sakura",), at, int(rng.integers(3, 9)), rng.uniform(30, 80), (85, 150), 23,
              on="green")
        group(("flowers", "bush"), at, int(rng.integers(3, 8)), 80, (75, 130), 11,
              clear=22, on="green")
    for _ in range(44):
        group(("sakura", "sakura", "bush"), anywhere(), int(rng.integers(2, 7)),
              rng.uniform(40, 90), (80, 140), 24, on="soft")
    # The bamboo, thick tufts on the hills
    for _ in range(15):
        at = beside(70, 330)
        group(("bamboo",), at, int(rng.integers(5, 13)), rng.uniform(26, 58), (85, 135), 12,
              on="soft")
    # The shore's pines, by ones and twos on the brink and behind the beach
    for _ in range(60):
        group(("pine",), beside(44, 120), int(rng.integers(1, 3)), 26, (75, 125), 30,
              on="green", slope=16)
    # The stones: on the beach, on the slopes
    for _ in range(54):
        at = beside(42, 210)
        for n in range(int(rng.integers(1, 5))):
            put("boulder" if n == 0 and rng.random() < 0.4 else "rock", at[0] + rng.normal(0, 14),
                at[1] + rng.normal(0, 14), rng.uniform(55, 135), 11, slope=20)
    for _ in range(12):
        put("log", *beside(44, 120), rng.uniform(80, 115), 26, on="sand")
    for _ in range(40):
        wide = rng.uniform(24, 70)
        at = beside(24, 150)
        for _ in range(int(wide / 5)):
            put("flowers", at[0] + rng.normal(0, wide / 2), at[1] + rng.normal(0, wide / 2),
                rng.uniform(80, 140), 8, clear=20, on="green")
    # The animals, at the island's own sizes
    for kind, count, least, most, on, apart in (
            ("crane", 9, 50, 170, "soft", 80), ("butterflies", 16, 26, 110, "green", 60),
            ("birds", 5, 60, 200, None, 150), ("crabs", 6, 40, 100, "sand", 90),
            ("fox", 3, 90, 260, "soft", 200), ("hare", 4, 90, 260, "green", 160)):
        done = 0
        for _ in range(400):
            done += done < count and put(kind, *beside(least, most), None, apart, clear=24,
                                         on=on)
    return out


def _spots():
    """Its lights: x, y, sRGB, strength, spread (cells)"""
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ALLEY[:, :2], axis=0).T))])
    out = []
    for k, s in enumerate(np.arange(60, run[-1] - 60, 128)):
        out.append((float(np.interp(s, run, ALLEY[:, 0])), float(np.interp(s, run, ALLEY[:, 1])),
                    RED if k % 3 == 2 else WARM, 0.4, 2.5))
    out += [(6812, 1870, WARM, 0.75, 4.6), (8765, 1215, RED, 0.6, 6.0), (8865, 1150, WARM, 0.4, 5.0),
            (8340, 1290, WARM, 0.6, 3.6), (9400, 1450, WARM, 0.4, 2.6)]
    out += [(x, y + 18, WARM, 0.45, 2.0) for x, y, r, _ in ROUNDS if r == 22]
    return out


def light(cell, exposure, strongest):
    """Its lanterns' light at night: (light, box), as island1_map.py's glow maps"""
    from neon_rooftop import splash_light
    return splash_light(_spots(), cell, exposure, strongest, 10)


def check(info, h, attrs, props):
    """An exported island's alley: (problems, report): its ground at the written heights, dry,
    gentle, clear, joining the network at both ends; its court level; its ford wadeable"""
    from boost_pads import height_at
    cell, types = info["cell"], info["propTypes"]
    problems = []

    def at(x, y):
        return float(height_at(h, cell, x, y))

    if abs(at(6812, 1864) - 48) > 2:
        return ["the torii coast: not laid"], {}
    off = steep = 0.0
    for p, q in zip(ALLEY[4:-6], ALLEY[5:-5]):
        off = max(off, abs(at(p[0], p[1]) - p[2]))
        steep = max(steep, abs(at(*p[:2]) - at(*q[:2])) / math.dist(p[:2], q[:2]))
    if off > 3:
        problems.append("the torii coast: its alley %.1f px off its heights" % off)
    if steep > 0.3:
        problems.append("the torii coast: its alley %.0f %% steep" % (steep * 100))
    for x, y, _ in [*ALLEY, *COURT]:
        if attrs[int(round(y / cell)), int(round(x / cell))] & (A_WATER | A_LAVA):
            problems.append("the torii coast: in the water at (%d, %d)" % (x, y))
    for x, y in BANK:
        a = attrs[int(round(y / cell)), int(round(x / cell))]
        if a & A_WATER and not a & 0x0c:
            problems.append("the torii coast: no ford at (%d, %d)" % (x, y))
    for x, y, r, top in ROUNDS:
        worst = max(abs(at(x + math.cos(a) * r * 0.7, y + math.sin(a) * r * 0.7) - top)
                    for a in np.linspace(0, 6.28, 9))
        if worst > 3:
            problems.append("the torii coast: (%d, %d) %.1f px uneven" % (x, y, worst))
    solid = {types.index(t) for t in ("pine", "sakura", "birch", "rock", "boulder", "log",
                                      "bamboo", "deadwood", "woodland", "bush") if t in types}
    barred = {types[p[0]] for p in props if p[0] in solid and 6500 < p[1] < 10400 and
              1000 < p[2] < 2700 and _clear(p[1], p[2]) < WAY_HALF + 4}
    if barred:
        problems.append("the torii coast: barred by %s" % sorted(barred))
    mine = {(int(round(line[0][0])), int(round(line[0][1]))) for line in (ALLEY, COURT)}
    for end in (WAY[0], WAY[-1]):
        near = min(math.hypot(p[0] - end[0], p[1] - end[1]) for road in info["roads"]
                   if tuple(road[0]) not in mine for p in road)
        if near > 34:
            problems.append("the torii coast: an end %d px from the network" % near)
    return problems, {"torii coast": "alley %.1f px off its heights, %.0f %% at most" % (
        off, steep * 100)}
