"""
The Celestial Carp's basin (« Le Bassin de la Carpe », the sakura hills' boss): in the
hollow at the foot of the Semaphore's ridge, where the great river has its head. Laid here:

- a level meadow (the arena) at FLOOR, blended round it;
- a cliff curving round its north side, a spring on its top, its stream, one high fall down
  the face (waterfalls.py lay_fall);
- the basin at its foot: shallow all round (the kart wades in), deep in its middle;
- its outlet, a brook along the arena's edge down to the great river's first pool: the
  river's water comes from here;
- cherry trees round the meadow and on the cliff, rocks, reeds, water lilies;
- its trail, from the hamlet under the ridge, torches now and then;
- its arena in island.json's `bosses`.

The same numbers as the game's (engine/hub/boss/carpe-falls.ts; carpe-falls.spec.ts compares
both). Its own random numbers (SEED + 29000), after every other place and trail: nothing
else moves.
"""

import math

import numpy as np
from scipy import ndimage

from waterfalls import lay_fall

ARENA = {"id": "carpe-celeste", "name": "La Carpe céleste", "zone": "sakura",
         "x": 8080, "y": 4048, "radius": 300, "direction": 180}
FLOOR = 106.0
#: Level this far past the arena's floor, back to the ground's own over EDGE px
APRON, EDGE = 34, 130
#: The basin: its middle, its radius (from the arena's middle), its surface under the floor
POOL, POOL_R, POOL_DEEP = (0, -192), 112, 2.0
#: Its lobe up to the cliff's foot: its half width
LOBE = 58
#: The cliff: its foot and its crest (px from the middle), its height, how far its top goes,
#: its angles (degrees from the north, + east): whole from .. to, gone over so many more
CLIFF_IN, CLIFF_OUT, CLIFF_UP, CLIFF_BACK, CLIFF_DOWN = 320, 336, 96.0, 452, 130
CLIFF_WEST, CLIFF_EAST, CLIFF_FADE = -26, 48, 26
#: The stream on its top: its axis (from the lip up to the spring), its half width, its
#: level under the crest
STREAM = [(0, -330), (4, -368), (-14, -408), (6, -440)]
STREAM_HALF, SPRING_R, STREAM_LOW = 25, 38, 7.0
#: The outlet, from the basin to the river's head (from the middle), its half width
BROOK = [(-92, -226), (-160, -248), (-230, -224), (-292, -160), (-326, -76), (-338, 20)]
BROOK_HALF, BROOK_BANK = 18, 40
#: Its trail (px on the map), its half width
TRAIL = [(8638, 3646), (8602, 3730), (8566, 3830), (8534, 3930), (8494, 4030), (8452, 4124),
         (8398, 4196), (8332, 4246)]
TRAIL_HALF, TRAIL_LEVEL, TRAIL_EDGE = 11, 17, 34
#: Nothing within this of the trail's axis (px)
GATE = 34
REACH = 640

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _near(points, x, y):
    """The distance from a line of points, how far along it (px), arrays or not"""
    best = np.full(np.shape(x), 1e9)
    at = np.zeros(np.shape(x))
    run = 0.0
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        long = math.hypot(dx, dy)
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / long ** 2, 0, 1)
        d = np.hypot(ax + dx * t - x, ay + dy * t - y)
        at = np.where(d < best, run + t * long, at)
        best = np.minimum(best, d)
        run += long
    return best, at


def in_pool(dx, dy):
    """The basin and its lobe under the fall"""
    return (np.hypot(dx - POOL[0], dy - POOL[1]) <= POOL_R) | \
        ((np.abs(dx) <= LOBE) & (dy < POOL[1]) & (np.hypot(dx, dy) < CLIFF_IN + 2))


def crest(dx, dy):
    """The cliff's height over the floor at that angle (px), before its face"""
    a = np.degrees(np.arctan2(dx, -dy))
    return CLIFF_UP * _ease((a - CLIFF_WEST + CLIFF_FADE) / CLIFF_FADE) * \
        _ease((CLIFF_EAST + CLIFF_FADE - a) / CLIFF_FADE)


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed,
          shore_field, wade_bits):
    """The basin laid: {hq, attrs, biomes, shore, props, arena, way: (points, half width)}"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    rng = np.random.default_rng(seed)
    k = int(REACH // cell)
    cj, ci = int(round(y0 / cell)), int(round(x0 / cell))
    win = (slice(cj - k, cj + k + 1), slice(ci - k, ci + k + 1))
    jj, ii = np.mgrid[win]
    dx, dy = ii * cell - x0 + 0.0, jj * cell - y0 + 0.0
    r = np.hypot(dx, dy)
    hq, attrs, biomes, shore = hq.copy(), attrs.copy(), biomes.copy(), shore.copy()
    ground = hq[win] * unit
    was_wet = (attrs[win] & A_WATER) != 0
    if (attrs[win][r < radius] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("carp's basin: WARNING water or a road under it")
    # The trail's ground, first (the arena's own over it)
    side, at = _near([(x - x0, y - y0) for x, y in TRAIL], dx, dy)
    long = sum(math.dist(a, b) for a, b in zip(TRAIL, TRAIL[1:]))
    top = float(hq[round(TRAIL[0][1] / cell), round(TRAIL[0][0] / cell)]) * unit
    want = top + (FLOOR - top) * _ease(at / long)
    grown = np.clip((at - 40) / 110, 0.001, 1)
    w = (1 - _ease((side - TRAIL_LEVEL) / TRAIL_EDGE)) * grown
    h = ground * (1 - w) + want * w
    # The meadow, level, blended round it
    w = 1 - _ease((r - radius - APRON) / EDGE)
    h = h * (1 - w) + FLOOR * w
    # The cliff: a sheer face, its top broken, down to the ridge's own slope behind
    rough = rng.uniform(-1, 1, dx.shape)
    knots = np.append(rng.uniform(-9, 9, 30), 0)
    bumps = np.interp((np.degrees(np.arctan2(dx, -dy)) + 360) % 360,
                      np.linspace(0, 360, 31), np.append(knots[:30], knots[0]))
    up = crest(dx, dy)
    lip = np.abs(dx) < STREAM_HALF + 26
    high = FLOOR + up + np.where(lip, 0, (bumps + 3 * rough) * up / CLIFF_UP)
    back = _ease((r - CLIFF_BACK) / CLIFF_DOWN)
    high = np.maximum(high * (1 - back) + ground * back, np.where(up > 1, ground, 0))
    face = np.clip((r - CLIFF_IN) / (CLIFF_OUT - CLIFF_IN), 0, 1)
    cliff = (r > CLIFF_IN) & (up > 1)
    h = np.where(cliff, np.maximum(h, FLOOR + (high - FLOOR) * face), h)
    # The stream on its top, its spring
    away, _ = _near(STREAM, dx, dy)
    spring = np.hypot(dx - STREAM[-1][0], dy - STREAM[-1][1])
    upper = ((away <= STREAM_HALF) | (spring <= SPRING_R)) & (r >= CLIFF_OUT - 2)
    level = FLOOR + CLIFF_UP - STREAM_LOW
    bank = np.minimum(away - STREAM_HALF, spring - SPRING_R)
    shoulder = (r >= CLIFF_OUT - 2) & (bank < 46) & ~upper
    keep = _ease((bank - 18) / 28)
    h = np.where(shoulder, np.maximum(h, FLOOR + CLIFF_UP) * keep +
                 (FLOOR + CLIFF_UP) * (1 - keep), h)
    h = np.where(upper, level, h)
    # The basin, its outlet down to the river's own level
    pool = in_pool(dx, dy)
    h = np.where(pool, FLOOR - POOL_DEEP, h)
    off, run = _near(BROOK, dx, dy)
    total = sum(math.dist(a, b) for a, b in zip(BROOK, BROOK[1:]))
    river = float(ground[was_wet & (off < 44)].min()) if (was_wet & (off < 44)).any() else \
        FLOOR - POOL_DEEP - 1
    flow = FLOOR - POOL_DEEP + (river - FLOOR + POOL_DEEP) * np.clip(run / total, 0, 1)
    brook = (off <= BROOK_HALF) & ~pool & ~was_wet
    w = 1 - _ease((off - BROOK_HALF - 8) / BROOK_BANK)
    beside = (off < BROOK_HALF + 8 + BROOK_BANK) & ~pool & ~was_wet & ~brook & (r > radius)
    h = np.where(beside, h * (1 - w) + (flow + POOL_DEEP) * w, h)
    h = np.where(brook, flow, h)
    h = np.where(was_wet, ground, h)
    wet = pool | brook | upper
    # Into the island's grids (its own window only)
    own = np.abs(h - ground) > unit / 2
    hq[win] = np.where(own | wet, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own | wet, h, fin["h"][win])
    fin["water"][win] |= wet
    # (the shallows: the basin's rim, the brook and the stream from bank to bank)
    inside = ndimage.distance_transform_edt(pool | brook | was_wet) - 0.5
    wade = np.zeros(dx.shape, np.uint8)
    for n, limit in enumerate((3.0, 2.0, 1.0)):
        wade[pool & (inside <= limit)] = n + 1
    wade[brook | upper] = 3
    # (under the fall: no kart wades there)
    wade[pool & (r > CLIFF_IN - 40)] = np.minimum(wade[pool & (r > CLIFF_IN - 40)], 1)
    for grid in (attrs, fin["attrs"]):
        grid[win] = np.where(wet, (grid[win] & ~np.uint8(0x0c)) | A_WATER | wade_bits(wade),
                             grid[win]).astype(grid.dtype)
    fin["wade"][win] = np.where(wet, wade, fin["wade"][win])
    local = {key: v[win] for key, v in fin.items()
             if key in ("water", "deck", "quay", "bridge", "frozen") and
             isinstance(v, np.ndarray) and v.shape[:2] == hq.shape}
    line = shore_field(local)
    near = ndimage.binary_dilation(wet, iterations=4)
    shore[win] = np.where(near, line, shore[win]).astype(shore.dtype)
    # The hills' own grass under it all, the bare rock on the face
    sakura, rock = names.index("sakura"), names.index("rock")
    painted = np.where(r < CLIFF_BACK + 60 + 24 * rough, sakura, biomes[win])
    painted = np.where(cliff & (r < CLIFF_OUT + 12 + 10 * rough) & (up > 22) & ~upper, rock,
                       painted)
    painted = np.where(was_wet, biomes[win], painted)
    biomes[win] = painted.astype(biomes.dtype)
    fin["biome"][win] = painted.astype(fin["biome"].dtype)
    # What stood there, gone; its own
    far = CLIFF_BACK + 40

    def stays(p):
        d = math.hypot(p[1] - x0, p[2] - y0)
        if d > far:
            return _near(TRAIL, p[1], p[2])[0] > TRAIL_HALF + 11
        return p[2] > y0 and d > radius + 60 and p[1] > x0 - 280 and \
            _near(TRAIL, p[1], p[2])[0] > GATE
    kept = [p for p in props if stays(p)]
    water = (attrs & A_WATER) != 0
    fall, spot = lay_fall(hq * unit, water, cell, (float(x0), float(y0 - CLIFF_OUT)), (0, 1),
                          prop_types, rng, np.random.default_rng(seed + 1))
    out = _dress(prop_types, water, cell, rng)
    print("carp's basin: level at %.0f px, its cliff up to %.0f px, %d points of water, its "
          "fall %s, %d props removed, %d laid, its trail %d px" % (
              FLOOR, h[r < CLIFF_BACK].max(), wet.sum(), spot, len(props) - len(kept),
              len(out) + len(fall), long))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore,
            "props": kept + out + fall, "arena": {**ARENA, "floor": FLOOR},
            "way": ([list(p) for p in _dense(TRAIL)], TRAIL_HALF)}


def _dense(points, step=30.0):
    out = []
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        n = max(1, int(math.hypot(bx - ax, by - ay) // step))
        out += [(int(ax + (bx - ax) * k / n), int(ay + (by - ay) * k / n)) for k in range(n)]
    return out + [points[-1]]


def _dress(prop_types, water, cell, rng):
    """Cherry trees in uneven groups, never a ring; rocks at the cliff's foot; the water's
    plants; the trail's torches"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    t = prop_types.index
    out = []

    def wet(x, y, past=1):
        j, i = int(round(y / cell)), int(round(x / cell))
        return water[j - past:j + past + 1, i - past:i + past + 1].any()

    def put(kind, a, away, scale, hue=0, apart=22.0, afloat=False):
        x, y = x0 + math.sin(math.radians(a)) * away, y0 - math.cos(math.radians(a)) * away
        if wet(x, y, 0 if kind == "reeds" else 1) != afloat:
            return
        if _near(TRAIL, x, y)[0] < GATE or \
                any(math.hypot(q[1] - x, q[2] - y) < apart for q in out):
            return
        out.append([t(kind), int(x), int(y), int(scale), int(rng.integers(360)), hue])

    # (the angles from the north, clockwise; the great trees each side of the fall)
    for a, away, scale in ((-19, 366, 185), (18, 372, 205), (33, 352, 150), (-33, 356, 140),
                           (47, 362, 170), (62, 352, 120), (6, 498, 150), (-22, 440, 130)):
        put("sakura", a, away, scale)
    for middle, count, wide in ((86, 3, 9), (104, 5, 13), (146, 4, 12), (168, 2, 7), (187, 6, 15),
                                (222, 3, 10), (239, 5, 13), (266, 2, 8)):
        for n in range(count):
            a = middle + (n - (count - 1) / 2) * wide / count * 1.8 + rng.uniform(-2, 2)
            put("sakura", a, radius + rng.uniform(44, 118), rng.uniform(85, 165), apart=30)
    for kind, count, (a0, a1), (b0, b1), (s0, s1) in (
            ("rock", 11, (24, 74), (322, 344), (70, 150)),
            ("rock", 6, (-46, -20), (326, 346), (70, 130)),
            ("boulder", 4, (30, 78), (330, 350), (80, 120)),
            ("bush", 14, (80, 275), (332, 400), (80, 130)),
            ("flowers", 26, (75, 285), (318, 410), (90, 140)),
            ("butterflies", 3, (110, 250), (330, 380), (90, 110))):
        for n in range(count):
            a = a0 + (a1 - a0) * (n + rng.uniform(0.1, 0.9)) / count
            put(kind, a, rng.uniform(b0, b1), rng.uniform(s0, s1), apart=17)
    # (the basin's rim: reeds in tufts, off the south bank where she drinks)
    for a in (-34, -31, -28, 21, 24, 27, 30):
        put("reeds", a, rng.uniform(262, 292), rng.uniform(80, 120), apart=9, afloat=True)
    for n, (x, y) in enumerate(TRAIL[1:-1]):
        out.append([t("torch"), int(x + (17 if n % 2 else -17)), int(y + 8), 100,
                    int(rng.integers(360)), 0])
    return out


def check(info, h, attrs, props):
    """An exported island's basin: (problems, report). Listed, its meadow flat and clear, the
    basin deep in its middle and wadeable round it, the fall high, the brook unbroken from
    the basin to the river, the trail up to its edge and not too steep"""
    arena = next((b for b in info.get("bosses", []) if b["id"] == ARENA["id"]), None)
    if arena is None:
        return ["the carp's basin: its arena missing"], {}
    problems = []
    types, cell = info["propTypes"], info["cell"]
    x0, y0, radius = arena["x"], arena["y"], arena["radius"]

    def at(dx, dy):
        return int(round((y0 + dy) / cell)), int(round((x0 + dx) / cell))

    k = int(radius // cell)
    j0, i0 = at(0, 0)
    jj, ii = np.mgrid[j0 - k:j0 + k + 1, i0 - k:i0 + k + 1]
    dx, dy = ii * cell - x0, jj * cell - y0
    dry = (np.hypot(dx, dy) < radius - cell) & ((attrs[jj, ii] & A_WATER) == 0)
    if np.abs(h[jj, ii][dry] - FLOOR).max() > 0.6:
        problems.append("the carp's basin: its meadow %.1f px uneven" %
                        np.abs(h[jj, ii][dry] - FLOOR).max())
    if (attrs[jj, ii][dry] & (A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("the carp's basin: a road on it")
    middle, rim = attrs[at(*POOL)], attrs[at(0, POOL[1] + POOL_R - 10)]
    if not middle & A_WATER or middle & 0x0c or not rim & A_WATER or not rim & 0x0c:
        problems.append("the carp's basin: not deep in its middle, wadeable on its rim")
    drop = float(h[at(0, -CLIFF_OUT - 6)] - h[at(0, -CLIFF_IN + 24)])
    if drop < 80:
        problems.append("the carp's basin: its fall only %.0f px" % drop)
    dense = _dense(BROOK, 6)
    gaps = [p for p in dense if not attrs[at(*p)] & A_WATER]
    if len(gaps) > 1:
        problems.append("the carp's basin: its brook dry at %s" % gaps[:3])
    levels = [float(h[at(*p)]) for p in dense if attrs[at(*p)] & A_WATER]
    if max(b - a for a, b in zip(levels, levels[1:])) > 0.3:
        problems.append("the carp's basin: its brook flows up")
    inside = sorted({types[p[0]] for p in props
                     if math.hypot(p[1] - x0, p[2] - y0) < radius - 6 and
                     types[p[0]] not in ("reeds", "lilypads", "foam", "mist", "plungefall")})
    if inside:
        problems.append("the carp's basin: on it: %s" % inside)
    steep = max(abs(float(h[round(ay / cell), round(ax / cell)]) -
                    float(h[round(by / cell), round(bx / cell)])) / math.hypot(ax - bx, ay - by)
                for (ax, ay), (bx, by) in zip(TRAIL, TRAIL[1:]))
    if steep > 0.3:
        problems.append("the carp's basin: its trail too steep (%.2f)" % steep)
    return problems, {"carp's basin": "its fall %.0f px, its trail %.0f %% at most" % (
        drop, steep * 100)}
