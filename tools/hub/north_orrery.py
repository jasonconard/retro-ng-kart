"""
« Le Grand Planétaire du Bout du Monde » (20 250, 1 660), on the bare rocky cape of the north
coast, between the summits and the volcano, where no road came within 1 800 px:

- its ground: one level terrace cut into the slope over the sea (the orrery's, the dome's, the
  camp's and the runway's pads in one, orrery-ground.json: the game reads it too), eased a long
  way back into the mountain; the landing under the runway and the foot of its updraft, lower;
- five meteorites' craters on the slopes round it, their floor level;
- its trails, benched along the slope: east to the pirates' cove road, south over the pass by
  the frozen crater to the watchtower's road (a way through instead of a dead end), and a short
  one bringing the landing back up;
- the moor round it over some 900 px: mountain meadow in patches, dwarf birches, cotton grass,
  lichen, twisted pines, rocks in heaps, cairns and lanterns along the trails, sheep, ibexes,
  hares and foxes, all in uneven groups;
- its lights on the ground (light()).

Laid after every other place with its own random numbers (SEED + 40000), so that nothing else
moves. What stands there (the dome, its telescope, the planets, the ring, the camp) is the
game's own: src/app/engine/hub/orrery/.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from brumevase import _ease, _off, dense
from east_coast import _Land, _Sower, A_BRIDGE, A_LAVA, A_ROAD, A_WATER, LIGHT_PAD

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "orrery",
                       "orrery-ground.json"), encoding="utf-8") as _f:
    G = json.load(_f)
LEVEL = G["level"]
SX, SY = G["sun"]["x"], G["sun"]["y"]
WINDOW = (18900, 1100, 22700, 4100)
#: The beach's thin edge under the cliffs, left as it is (px over the sea)
SHORE = 20.0
#: A trail's bench: level across that far (px), eased back over; its profile's smoothing (px)
BENCH, BENCH_EASE, PROFILE = 17.0, 62.0, 70.0
#: The roads joined, as they pass there: nothing changed so near them (px), all of it past EASE
JOINED = [[(22305, 2750)], [(20660, 3798), (20704, 3808), (20764, 3822), (20768, 3886)]]
JOIN, JOIN_EASE = 4.0, 44.0
#: The moor: round this point, as far as that, thinner over the last px
MOOR, REACH, FADE = (20340, 1700), 930.0, 330.0
STEP = 62.0
#: No road lamp under the jump nor where it lands (x0, y0, x1, y1): road_lights.py
UNLIT = [(20430, 1440, 20900, 1625)]
BRASS, SUNLIGHT, STAR, FIRE = (255, 206, 128), (255, 190, 90), (120, 190, 255), (255, 160, 80)
ROOM = {"livestock": 26.0, "ibex": 22.0}


def past_terrace(x, y):
    """How far past the terrace's edge (px, < 0: on it)"""
    return np.minimum.reduce([np.hypot(x - px, y - py) - r for px, py, r in G["pads"]])


def shape(x, y, ground, keep):
    """The ground with the terrace, the landing and the craters (no trail yet); `keep`: as is"""
    h = ground.copy()

    def level(past, top, ease):
        w = np.where(keep, 0, 1 - _ease(past / ease))
        return h * (1 - w) + top * w
    h = level(past_terrace(x, y), LEVEL, G["ease"])
    for one in (G["landing"], G["draft"]):
        h = level(np.hypot(x - one["x"], y - one["y"]) - one["r"], one["level"], one["ease"])
    for cx, cy, r, floor in G["craters"]:
        d = np.hypot(x - cx, y - cy)
        h = h + np.where(keep, 0, 0.12 * r * np.exp(-((d - r) / (0.24 * r)) ** 2))
        h = level(d - 0.42 * r, floor, 0.5 * r)
    return h


def bench(x, y, h, keep, lines):
    """The trails' benches cut along the slope, their profile smooth"""
    # (the landing's little one last: it runs straight into the first one's bed)
    for line in lines:
        fine = dense(line, 6.0)
        i = np.clip((fine[:, 0] - x[0, 0]) / 16, 0, x.shape[1] - 1)
        j = np.clip((fine[:, 1] - y[0, 0]) / 16, 0, x.shape[0] - 1)
        up = ndimage.map_coordinates(ndimage.gaussian_filter(h, 1.0), [j, i], order=1)
        ends = up[0], up[-1]
        soft = ndimage.gaussian_filter1d(up, PROFILE / 6, mode="nearest")
        t = np.arange(len(up)) * 6.0
        near = np.exp(-t / 90), np.exp(-t[::-1] / 90)
        soft = soft + near[0] * (ends[0] - soft[0]) + near[1] * (ends[1] - soft[-1])
        d, k = cKDTree(fine).query(np.stack([x.ravel(), y.ravel()], 1), distance_upper_bound=90)
        d, k = d.reshape(x.shape), np.minimum(k, len(fine) - 1).reshape(x.shape)
        w = np.where(keep | ~np.isfinite(d), 0, 1 - _ease((d - BENCH) / BENCH_EASE))
        for road in JOINED:
            near_road = _off(dense(road, 6.0), x, y) if len(road) > 1 else \
                np.hypot(x - road[0][0], y - road[0][1])
            w = w * _ease((near_road - JOIN) / JOIN_EASE)
        # (the terrace stays level)
        w = w * _ease(past_terrace(x, y) / 36)
        h = h * (1 - w) + soft[k] * w
    return h


def trails():
    return [dense(line) for line in G["trails"]]


def _noise(shape_, cell, size, rng):
    step = size / cell
    knots = rng.uniform(0, 1, (int(shape_[0] / step) + 5, int(shape_[1] / step) + 5))
    jj, ii = np.mgrid[0:shape_[0], 0:shape_[1]]
    return ndimage.map_coordinates(knots, [jj / step + 1, ii / step + 1], order=3)


#: What grows and lies there: weight on the bare rock, on the meadow, [(type, variant, how many,
#: scale %, spread px)]
BOUQUETS = [
    (1.4, 4.6, [("tundraprop", 1, (3, 8), (80, 125), 26), ("grass", 0, (2, 5), (70, 110), 28)]),
    (0.4, 3.4, [("tundraprop", 16, (4, 9), (80, 118), 22), ("flowers", 0, (1, 4), (75, 115), 26)]),
    (2.4, 1.2, [("tundraprop", 2, (2, 5), (72, 125), 24), ("pebbles", 2, (1, 4), (70, 130), 26)]),
    (1.7, 1.7, [("sandstoneprop", 32, (1, 3), (72, 112), 30), ("tundraprop", 1, (1, 4), (75, 110),
                                                              26)]),
    (2.9, 0.8, [("rock", 0, (2, 5), (44, 120), 24), ("pebbles", 2, (2, 5), (70, 150), 34)]),
    (1.0, 0.4, [("boulder", 0, (1, 2), (50, 110), 30), ("rock", 0, (1, 3), (40, 80), 34)]),
    (0.5, 0.5, [("deadtree", 0, (1, 2), (64, 100), 26), ("tundraprop", 2, (1, 3), (80, 110), 24)]),
]
SOLID = {"sandstoneprop": 30.0, "rock": 19.0, "boulder": 32.0, "deadtree": 26.0}


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The cape laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    lines = trails()
    land.off = np.minimum.reduce([_off(line, x, y) for line in lines])
    past = past_terrace(x, y)
    if (land.flags[past < 0] & (A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("orrery: WARNING a road or a bridge under it")
    keep = land.was_wet | (land.ground < SHORE)
    land.h = bench(x, y, shape(x, y, land.ground, keep), keep, lines)
    land.write(shore_field, wade_bits)
    # The moor: mountain meadow in uneven patches, none on the terrace's paving
    noise = 0.62 * _noise(x.shape, cell, 380.0, rng) + 0.38 * _noise(x.shape, cell, 130.0, rng)
    gy, gx = np.gradient(land.h, cell)
    steep = np.hypot(gx, gy)
    away = np.hypot(x - MOOR[0], y - MOOR[1])
    rock, meadow = names.index("rock"), names.index("meadow")
    was = biomes[land.win]
    green = (was == rock) & ~keep & (steep < 0.62) & (past > 24) & \
        (noise > 0.5 + 0.3 * _ease((away - REACH + FADE) / FADE))
    green = ndimage.binary_opening(ndimage.binary_closing(green, iterations=1), iterations=2)
    labels, count = ndimage.label(green)
    if count:
        size = ndimage.sum(green, labels, np.arange(1, count + 1))
        green &= ~np.isin(labels, 1 + np.nonzero(size < 40)[0])
    land.paint(green, meadow)

    run = G["runway"]
    way = np.array(run["to"], float) - run["from"]
    way = way / np.hypot(*way)
    # (the runway's run-up, its flight and its landing: nothing solid)
    flight = dense([tuple(np.array(run["from"], float) - way * 120),
                    tuple(np.array(run["to"], float) + way * 330)], 12.0)
    craters = G["craters"]

    def clear(px, py):
        return float(past_terrace(px, py)) > 16 and float(_off(flight, px, py)) > 58 and \
            all(math.hypot(px - cx, py - cy) > 1.3 * r for cx, cy, r, _ in craters) and \
            math.hypot(px - G["draft"]["x"], py - G["draft"]["y"]) > 74 and \
            math.hypot(px - G["landing"]["x"], py - G["landing"]["y"]) > 84

    x0, y0, x1, y1 = WINDOW

    def stays(p):
        if not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if not clear(p[1], p[2]):
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or \
            min(float(_off(line, p[1], p[2])) for line in lines) > 32

    kept = [p for p in props if stays(p)]
    sow = _Sower(land, prop_types, rng, lines, clear, kept)

    def put(kind, px, py, scale, slope=0.75, **more):
        if land.spot(keep, px, py) or land.spot(steep, px, py) > slope:
            return False
        return sow.put(kind, px, py, scale, **more)

    # Cairns and lanterns by the trails: who comes up at night follows them
    for line in lines:
        gone = 0.0
        for k in range(1, len(line) - 1):
            step = np.hypot(*(line[k] - line[k - 1]))
            gone += step
            if gone < 150 + 90 * rng.random():
                continue
            gone = 0.0
            along = (line[k + 1] - line[k - 1]) / max(np.hypot(*(line[k + 1] - line[k - 1])), 1e-9)
            px, py = line[k] + np.array([-along[1], along[0]]) * rng.choice((-1, 1)) * 27
            lamp = rng.random() < 0.55
            put("alpinesite", px, py, 100 if lamp else rng.uniform(90, 118), slope=0.9,
                hue=1024 if lamp else 512, apart=24, gate=24)
    # The dry-stone walls of the old sheepfolds, broken here and there
    for cx, cy, turn, n in ((19640, 1590, 20, 5), (20930, 1840, -30, 4), (19880, 1960, 70, 4)):
        a = math.radians(turn)
        for k in range(n):
            if rng.random() < 0.85:
                put("alpinesite", cx + math.cos(a) * 27 * k, cy - math.sin(a) * 27 * k,
                    rng.uniform(92, 104), turn=turn + rng.normal(0, 4), hue=256, apart=20, gate=34,
                    slope=0.5)
    # The moor's bouquets
    thin_w, thick_w = (np.array([b[k] for b in BOUQUETS], float) for k in (0, 1))
    for gy_ in np.arange(MOOR[1] - REACH, MOOR[1] + REACH, STEP):
        for gx_ in np.arange(MOOR[0] - REACH, MOOR[0] + REACH, STEP):
            draw = rng.random(4)
            bx, by = gx_ + (draw[0] - 0.5) * 1.3 * STEP, gy_ + (draw[1] - 0.5) * 1.3 * STEP
            d = math.hypot(bx - MOOR[0], by - MOOR[1])
            if d > REACH or not (x0 < bx < x1 and y0 < by < y1) or land.spot(keep, bx, by):
                continue
            here = land.spot(land.biomes[land.win], bx, by)
            if here not in (rock, meadow):
                continue
            on = here == meadow
            thick = float(np.clip((land.spot(noise, bx, by) - 0.3) / 0.4, 0, 1))
            if draw[2] > (0.2 + 0.72 * thick) * min(1.0, 0.2 + (REACH - d) / FADE):
                continue
            weights = thick_w if on else thin_w
            for kind, variant, (n0, n1), (s0, s1), spread in \
                    BOUQUETS[int(np.searchsorted(np.cumsum(weights) / weights.sum(), draw[3]))][2]:
                for _ in range(int(rng.integers(n0, n1 + 1))):
                    solid = kind in SOLID
                    put(kind, bx + rng.normal(0, spread), by + rng.normal(0, spread),
                        rng.uniform(s0, s1), hue=variant, apart=SOLID.get(kind, 10.0),
                        gate=38 if solid else 20, slope=0.62 if solid else 0.8)
    # Its beasts, in small bands: sheep on the grass, ibexes on the rock, hares, marmots
    for kind, bands, (n0, n1), scale, hues, spread, grass in (
            ("livestock", 9, (4, 8), (34, 41), 1, 34, True), ("ibex", 7, (2, 5), (44, 50), 2, 38, False),
            ("hare", 12, (1, 3), (34, 39), 1, 30, True), ("fox", 2, (1, 1), (37, 41), 1, 10, True)):
        for _ in range(bands):
            for _ in range(160):
                a, r = rng.uniform(0, 2 * math.pi), REACH * math.sqrt(rng.uniform(0.09, 0.8))
                cx, cy = MOOR[0] + math.cos(a) * r, MOOR[1] + math.sin(a) * r
                if y0 < cy < y1 and not land.spot(keep, cx, cy) and clear(cx, cy) and \
                        land.spot(steep, cx, cy) < 0.5 and \
                        (land.spot(land.biomes[land.win], cx, cy) == meadow) == grass:
                    break
            else:
                continue
            for _ in range(int(rng.integers(n0, n1 + 1))):
                put(kind, cx + rng.normal(0, spread), cy + rng.normal(0, spread),
                    rng.uniform(*scale), hue=rng.integers(hues), slope=0.6,
                    apart=ROOM.get(kind, 14.0), gate=30)
    for px, py in ((20150, 1900), (20760, 1700), (19700, 1700)):
        sow.put("birds", px, py, rng.uniform(95, 115), hue=1, apart=0, free=False, gate=0, dry=0)
    print("orrery: %d points level, %d of moor, %d props removed, %d laid (%s); trails %s px" % (
        (past < 0).sum(), green.sum(), len(props) - len(kept), len(sow.new), ", ".join(
            "%s %d" % (prop_types[t], n) for t, n in enumerate(np.bincount(
                [p[0] for p in sow.new], minlength=len(prop_types))) if n),
        ", ".join("%d" % np.hypot(*np.diff(one, axis=0).T).sum() for one in lines)))
    return land.out(kept + sow.new, lines)


def light(cell, exposure, strongest):
    """The sun's light on the terrace at night, the stars', the dome's, the camp's"""
    from neon_rooftop import splash_light
    dome = G["dome"]
    spots = [(SX, SY, SUNLIGHT, 0.9, 6.5), (dome["x"], dome["y"], BRASS, 0.7, 4.0),
             (dome["x"], dome["y"] + 74, BRASS, 0.5, 3.4), (20030, 1500, FIRE, 0.7, 3.8)]
    spots += [(px, py, STAR, 0.5, 2.8) for px, py in G["stars"]]
    spots += [(SX + 150 * math.cos(a), SY + 150 * math.sin(a), BRASS, 0.3, 2.6)
              for a in np.arange(0, 2 * math.pi, math.pi / 5)]
    spots += [(*G["runway"]["to"], BRASS, 0.5, 3.2)]
    spots += [(cx, cy, STAR, 0.4, 2.8) for cx, cy, _, _ in G["craters"]]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's orrery: (problems, report)"""
    from boost_pads import height_at
    cell, types, problems = info["cell"], info["propTypes"], []

    def flag(px, py):
        return attrs[int(round(py / cell)), int(round(px / cell))]

    worst = 0.0
    for a in np.arange(0, 2 * math.pi, math.pi / 8):
        for r in (0, 60, 120, 180, 235):
            z = float(height_at(h, cell, SX + r * math.cos(a), SY + r * math.sin(a)))
            worst = max(worst, abs(z - LEVEL))
    for px, py in [(G["dome"]["x"], G["dome"]["y"]), *G["stars"], G["runway"]["from"]]:
        worst = max(worst, abs(float(height_at(h, cell, px, py)) - LEVEL))
    # (road_surfaces.py hollows the trails by a px where they leave it)
    if worst > 1.2:
        problems.append("orrery: its terrace %.1f px off" % worst)
    solid = {types.index(k) for k in ("rock", "boulder", "deadtree", "sandstoneprop", "alpinesite",
                                      "pine", "snowpine", "log")}
    steepest = 0.0
    for n, line in enumerate(trails()):
        way = dense(line, 8.0)
        if any(flag(px, py) & A_WATER for px, py in way):
            problems.append("orrery: trail %d in the water" % n)
        up = [float(height_at(h, cell, px, py)) for px, py in way]
        steepest = max(steepest, max(abs(b - a) / max(1, math.hypot(*(q - p))) for a, b, p, q in
                                     zip(up, up[3:], way, way[3:])))
        lo, hi = way.min(axis=0) - 40, way.max(axis=0) + 40
        on = [(types[p[0]], p[1], p[2]) for p in props if p[0] in solid and
              lo[0] < p[1] < hi[0] and lo[1] < p[2] < hi[1] and _off(way, p[1], p[2]) < 18]
        if on:
            problems.append("orrery: on trail %d: %s" % (n, on[:6]))
    if steepest > 0.36:
        problems.append("orrery: a trail %.0f %% steep" % (steepest * 100))
    for line in trails()[:2]:
        others = sorted(min(math.hypot(px - line[-1][0], py - line[-1][1]) for px, py in r)
                        for r in info["roads"])
        if others[1] > 45:
            problems.append("orrery: a trail joins nothing (%d px)" % others[1])
    return problems, {"orrery": "terrace %.1f px off at most, trails %.0f %% at the steepest" % (
        worst, steepest * 100)}
