"""
The Lava Titan's crater (« Le Titan de lave », the volcano zone's boss): a small parasitic
crater of its own at the great volcano's south foot, between the two roads of the jungle,
far from Lava Works' bowl and out of every race's domain. Raised, carved and dressed here:

- a cone about 110 px high, its floor sunk under the jungle's ground; open to the south by a
  breach (level, `BREACH` px each side of its axis) where a trail comes in from the road;
- the floor: a lake of lava to the north (the Titan's own, with an islet nobody reaches but
  over the lava: the obsidian wheels' treasure), four mounds of basalt (the refuges of his
  tide);
- the ledge: a road carved in the wall, from the breach's west side right round to the
  breach's east side, climbing LEDGE_RISE px (the end of the fight: the way out). It ends
  in the void over the breach: one drops back down there;
- organs of basalt on the rim, dead trees and rocks on the slopes, torches along the trail.

The same numbers as the game's (src/app/engine/hub/boss/titan-crater.ts, which works out the
fight from them; titan-crater.spec.ts compares both). Laid after every place and path, before
the roads' surfaces: its own random numbers, nothing else moves.
"""

import math

import numpy as np
from scipy import ndimage

ARENA = {"id": "titan-lave", "name": "Le Titan de lave", "zone": "volcan",
         "x": 22912, "y": 8256, "radius": 330, "direction": 180}
#: Its floor's height (px on the map); the jungle's ground there is about 66
FLOOR = 40.0
#: The wall's foot, the ledge (from its inner edge to its outer one), the rim (px)
FOOT, LEDGE_IN, LEDGE_OUT, RIM_IN, RIM_OUT = 338.0, 352.0, 424.0, 440.0, 458.0
#: The ledge's angles (degrees from the south, clockwise seen from above), its climb (px)
LEDGE_FROM, LEDGE_TO, LEDGE_RISE = 10.0, 344.0, 100.0
#: Its outer side higher than its middle (px)
LEDGE_BANK = 5.0
#: The breach: level this far each side of its axis, then up to the walls (px)
BREACH, BREACH_EDGE = 46.0, 24.0
#: The rim over the ledge, and at least (px over the floor); the cone's outer slope
RIM_OVER, RIM_LEAST, SLOPE = 24.0, 84.0, 1.05
#: The lake (from the middle, south positive), under the floor; its islet
LAKE = (0.0, -230.0, 108.0)
LAKE_DEPTH, SHORE = 8.0, 16.0
ISLET = (0.0, -304.0, 20.0)
ISLET_TOP = 3.0
#: The mounds: degrees from the south, px from the middle; their top, foot and height
MOUNDS = ((58.0, 200.0), (302.0, 200.0), (112.0, 235.0), (248.0, 235.0))
MOUND_TOP, MOUND_FOOT, MOUND_HEIGHT = 44.0, 84.0, 26.0
#: The trail from the road to the breach (px on the map), its half width
TRAIL = ((23010, 9030), (22972, 8940), (22930, 8850), (22912, 8780), (22912, 8716))
TRAIL_HALF = 13
#: Beyond the rim, the cone's slope is over within this (px from the middle)
REACH = 620.0
#: No plant left this near the middle (px), this near the trail
CLEAR = 556.0
CLEAR_TRAIL = 34.0

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def around(degrees, away):
    """(dx, dy) from the middle: degrees from the south, clockwise seen from above"""
    a = math.radians(degrees)
    return -math.sin(a) * away, math.cos(a) * away


def relief(dx, dy, ground, steeper=0.0):
    """The crater's height over its floor (px) at (dx, dy) from its middle, `ground`: the
    island's own there (px over the floor); its outer slope `steeper` (gullies); arrays"""
    r = np.hypot(dx, dy)
    phi = np.degrees(np.arctan2(-dx, dy)) % 360
    ledge = LEDGE_RISE * np.clip((phi - LEDGE_FROM) / (LEDGE_TO - LEDGE_FROM), 0, 1)
    # The floor: its mounds, its lake, the lake's islet
    floor = np.zeros_like(r)
    for angle, away in MOUNDS:
        mx, my = around(angle, away)
        d = np.hypot(dx - mx, dy - my)
        floor = np.maximum(floor, MOUND_HEIGHT * (
            1 - _smooth((d - MOUND_TOP) / (MOUND_FOOT - MOUND_TOP))))
    lake = np.hypot(dx - LAKE[0], dy - LAKE[1])
    floor -= LAKE_DEPTH * (1 - _smooth((lake - LAKE[2]) / SHORE))
    islet = np.hypot(dx - ISLET[0], dy - ISLET[1])
    floor = np.where(islet < ISLET[2], ISLET_TOP, floor)
    # The wall, the ledge in it, the rim
    crest = np.maximum(ledge + RIM_OVER, RIM_LEAST)
    bank = LEDGE_BANK * np.clip((r - (LEDGE_IN + LEDGE_OUT) / 2) /
                                ((LEDGE_OUT - LEDGE_IN) / 2), 0, 1)
    # (past its end, east of the breach: nothing, down to the breach's level)
    on_ledge = np.where(phi > LEDGE_TO,
                        LEDGE_RISE * (1 - np.clip((phi - LEDGE_TO) / 2.4, 0, 1)),
                        ledge + bank)
    on_ledge = np.where(phi < LEDGE_FROM, 0.0, on_ledge)
    wall = floor + (on_ledge - floor) * np.clip((r - FOOT) / (LEDGE_IN - FOOT), 0, 1)
    wall = np.where(r > LEDGE_OUT, on_ledge + (crest - on_ledge) * np.clip(
        (r - LEDGE_OUT) / (RIM_IN - LEDGE_OUT), 0, 1), wall)
    # The cone's outer slope, down to the island's own ground (or the volcano's above it)
    outer = np.maximum(crest - (SLOPE + steeper) * np.maximum(0, r - RIM_OUT), ground)
    wall = np.where(r > RIM_OUT, outer, wall)
    # (the breach: level to the wall's foot, then up to the ground outside)
    way = ground * _smooth((r - RIM_IN) / (REACH - RIM_IN - 40))
    side = _smooth((np.abs(dx) - BREACH) / BREACH_EDGE)
    south = (dy > 0) & (r > FOOT)
    # (inside the ledge's radius, the sector itself is open)
    return np.where(south, np.minimum(wall, way + (wall - way) * side), wall)


def is_lava(dx, dy):
    return (np.hypot(dx - LAKE[0], dy - LAKE[1]) < LAKE[2]) & \
        (np.hypot(dx, dy) < FOOT) & \
        (np.hypot(dx - ISLET[0], dy - ISLET[1]) >= ISLET[2])


def _off_trail(x, y):
    """The distance from the trail (px)"""
    best = 1e9
    for (ax, ay), (bx, by) in zip(TRAIL, TRAIL[1:]):
        ux, uy = bx - ax, by - ay
        t = min(1, max(0, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy)))
        best = min(best, math.hypot(x - ax - ux * t, y - ay - uy * t))
    return best


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed):
    """The crater laid: {hq, attrs, biomes, props, ways, arena}"""
    x0, y0 = ARENA["x"], ARENA["y"]
    k = int(REACH // cell)
    cj, ci = y0 // cell, x0 // cell
    win = (slice(cj - k, cj + k + 1), slice(ci - k, ci + k + 1))
    jj, ii = np.mgrid[win]
    dx, dy = ii * cell - x0 + 0.0, jj * cell - y0 + 0.0
    r = np.hypot(dx, dy)
    hq, attrs, biomes = hq.copy(), attrs.copy(), biomes.copy()
    ground = hq[win] * unit
    if (attrs[win][r < CLEAR] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("titan's crater: WARNING water, lava or a road under it")
    # (faceted, not a lathe's work: the rim and the slopes only, never where one drives)
    rng = np.random.default_rng(seed)
    rough = rng.uniform(-1, 1, dx.shape)
    # (gullies down the cone: its foot no circle)
    phi = np.degrees(np.arctan2(-dx, dy)) % 360
    knots = rng.uniform(0, 1, 26)
    gully = np.interp(phi, np.linspace(0, 360, 27), np.append(knots, knots[0]))
    shaped = relief(dx, dy, ground - FLOOR, 0.75 * gully)
    rocky = (r > RIM_IN - 4) & (np.abs(dx) + 200 * (dy < 0) > BREACH + BREACH_EDGE)
    shaped = np.where(rocky & (shaped > ground - FLOOR + 6), shaped + rough * 7, shaped)
    # (the ledge's end over the breach: no lone column)
    flat = ndimage.median_filter(shaped, 3)
    shaped = np.where(np.abs(shaped - flat) > 38, flat, shaped)
    own = r < REACH - 30
    ease = _smooth((REACH - 30 - r) / 50)
    new = np.where(own, ground + (shaped + FLOOR - ground) * ease, ground)
    hq[win] = np.round(new / unit).astype(hq.dtype)
    fin["h"][win] = np.where(own, new, fin["h"][win])
    lava = is_lava(dx, dy)
    attrs[win] = np.where(lava, attrs[win] | A_LAVA, attrs[win]).astype(attrs.dtype)
    fin["lava"][win] |= lava
    fin["attrs"][win] = np.where(lava, fin["attrs"][win] | A_LAVA,
                                 fin["attrs"][win]).astype(fin["attrs"].dtype)
    # Burnt ground: the forges' dark one inside, the volcano's on the cone
    inside, cone = names.index("forgevalley"), names.index("volcano")
    raised = new - ground > 5 + 4 * rough
    painted = np.where(r < RIM_IN, inside,
                       np.where(raised | (r < RIM_OUT + 40 + 14 * rough), cone, biomes[win]))
    biomes[win] = painted.astype(biomes.dtype)
    fin["biome"][win] = np.where(r < REACH, painted, fin["biome"][win])
    # What stood there, gone; its own rocks
    kept = [p for p in props
            if math.hypot(p[1] - x0, p[2] - y0) > CLEAR and
            _off_trail(p[1], p[2]) > CLEAR_TRAIL]
    out = _dress(prop_types, rng)
    print("titan's crater: floor at %.0f px, rim up to %.0f px, %d lava points, %d props "
          "removed, %d laid" % (FLOOR, new[r < RIM_OUT].max(), lava.sum(),
                                len(props) - len(kept), len(out)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": kept + out,
            "ways": [([[int(x), int(y)] for x, y in _dense(TRAIL)], TRAIL_HALF, "trail")],
            "arena": {**ARENA, "floor": FLOOR}}


def _dense(points, step=24.0):
    out = []
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        n = max(1, int(math.hypot(bx - ax, by - ay) // step))
        out += [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n) for k in range(n)]
    return out + [points[-1]]


def _dress(prop_types, rng):
    """The rim's organs of basalt in uneven groups, the slopes' rocks and dead trees, the
    trail's torches"""
    x0, y0 = ARENA["x"], ARENA["y"]
    t = prop_types.index
    out = []

    def put(kind, dx, dy, scale, hue=0):
        x, y = x0 + dx, y0 + dy
        if _off_trail(x, y) < 30 or abs(dx) < BREACH + 20 and dy > 0:
            return
        if any(math.hypot(q[1] - x, q[2] - y) < 15 for q in out):
            return
        out.append([t(kind), int(x), int(y), int(scale), int(rng.integers(360)), hue])

    # (the organs lean on the rim, never over the ledge: 1 the tall ones, 2 the stumps)
    for middle, count in ((34, 3), (75, 5), (121, 4), (163, 6), (212, 5), (251, 3), (287, 6),
                          (326, 4)):
        for n in range(count):
            a = middle + (n - (count - 1) / 2) * 3.4 + rng.uniform(-0.8, 0.8)
            tall = 1 - abs(n - (count - 1) / 2) / count
            put("basaltprop", *around(a, RIM_OUT + rng.uniform(2, 16)),
                60 + 60 * tall + rng.uniform(-8, 8), 1)
            put("basaltprop", *around(a + 1.6, RIM_OUT + rng.uniform(22, 34)),
                rng.uniform(55, 85), 2)
    for kind, count, scales in (("rock", 34, (90, 190)), ("boulder", 16, (90, 160)),
                                ("deadtree", 22, (80, 125))):
        for n in range(count):
            a = (n + rng.uniform(-0.45, 0.45)) / count * 360
            put(kind, *around(a, rng.uniform(RIM_OUT + 34, CLEAR - 6)), rng.uniform(*scales))
    # (the torches: both sides of the way in, one post out of three missing)
    dense = _dense(TRAIL, 1.0)
    for n, at in enumerate(range(30, len(dense) - 120, 62)):
        (ax, ay), (bx, by) = dense[at], dense[at + 1]
        far = math.hypot(bx - ax, by - ay) or 1
        nx, ny = -(by - ay) / far, (bx - ax) / far
        side = 1 if n % 2 else -1
        out.append([t("torch"), int(ax + nx * 21 * side), int(ay + ny * 21 * side), 100,
                    int(rng.integers(360)), 0])
    return out


def check(info, h, attrs, props):
    """An exported island's crater: (problems, report). Its arena listed, its floor flat,
    its lake there, its ledge driven from end to end, its breach open, nothing on its floor
    nor on its ledge, the road near"""
    arena = next((b for b in info.get("bosses", []) if b["id"] == ARENA["id"]), None)
    if arena is None:
        return ["the titan's crater: its arena missing"], {}
    problems = []
    types, cell = info["propTypes"], info["cell"]
    x, y = arena["x"], arena["y"]

    def at(dx, dy):
        fi, fj = (x + dx) / cell, (y + dy) / cell
        i, j = int(fi), int(fj)
        u, v = fi - i, fj - j
        return float(h[j, i] * (1 - u) * (1 - v) + h[j, i + 1] * u * (1 - v) +
                     h[j + 1, i] * (1 - u) * v + h[j + 1, i + 1] * u * v)

    flat = [at(*around(a, d)) for a in range(0, 360, 9) for d in (20, 60, 100)]
    if max(flat) - min(flat) > 1 or abs(flat[0] - arena.get("floor", -99)) > 1:
        problems.append("the titan's crater: its floor uneven")
    k = int(FOOT // cell)
    j0, i0 = int(y // cell), int(x // cell)
    lava = int(((attrs[j0 - k:j0 + k + 1, i0 - k:i0 + k + 1] & A_LAVA) != 0).sum())
    if lava < 100:
        problems.append("the titan's crater: %d points of lava" % lava)
    middle = (LEDGE_IN + LEDGE_OUT) / 2
    path = [at(*around(a, middle)) for a in np.arange(LEDGE_FROM, LEDGE_TO - 2, 1.0)]
    steep = max(abs(b - a) for a, b in zip(path, path[1:])) / (middle * math.radians(1))
    if steep > 0.2 or path[-1] - path[0] < LEDGE_RISE * 0.9:
        problems.append("the titan's crater: its ledge %.2f steep, %.0f px up" % (
            steep, path[-1] - path[0]))
    cross = max(abs(at(*around(a, middle + s)) - at(*around(a, middle)))
                for a in range(int(LEDGE_FROM) + 4, int(LEDGE_TO) - 4, 3) for s in (-24, 24))
    if cross > 9:
        problems.append("the titan's crater: its ledge %.1f px across" % cross)
    way = [at(0, d) for d in range(300, 640, 8)]
    if max(abs(b - a) / 8 for a, b in zip(way, way[1:])) > 0.4:
        problems.append("the titan's crater: its breach too steep")
    near = [(types[p[0]], math.hypot(p[1] - x, p[2] - y)) for p in props
            if abs(p[1] - x) < RIM_IN and abs(p[2] - y) < RIM_IN]
    inside = sorted({name for name, d in near if d < RIM_IN - 4})
    if inside:
        problems.append("the titan's crater: in it: %s" % inside)
    return problems, {"titan's crater": "%d lava points, its ledge %.0f %% at most, %.0f px up"
                      % (lava, steep * 100, path[-1] - path[0])}
