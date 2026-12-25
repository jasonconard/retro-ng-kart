"""
The Frost Colossus's arena (« Le Colosse de givre », the tundra's boss): a wide flat
floor under the north's snows, chosen by hand (no water, no road, no trail on it: north of
Skjaldvik, south of the Camp du Gardien), levelled, cleared and dressed here, with its own
trail from the end of the village's up to its south gate.

The tundra reaches round it whole (its south edge was the taiga's: repainted, its trees
gone with it). Round the floor: snowy boulders and stones, taller and closer to the north,
with blue ice spires behind (seen from the trail and from the village); open to the south.

What stands ON its floor (the rocks the Colossus charges into, the braziers) is the game's
own (src/app/engine/hub/boss/colosse.ts), worked out from the arena's middle, radius and
direction.

`build` is called by island1_map.py after every road and before their surfaces: its trail
is the last of the roads (no other index moves), its own random numbers the last too.
"""

import math

import numpy as np

#: Its middle, its floor's radius (px); the kart's way in (degrees: it heads to (sin, cos)):
#: north, the Colossus before the snows
ARENA = {"id": "colosse", "name": "Le Colosse de givre", "zone": "toundra",
         "x": 13190, "y": 4800, "radius": 300, "direction": 180}
#: Level this far past its floor, back to the ground's own over EDGE px
APRON, EDGE = 24, 130
#: Repainted in tundra this far round its middle (px; the taiga only)
TUNDRA_ROUND = 470
#: The trail in: from the end of Skjaldvik's (`START`, found again among the roads) to the
#: floor's south edge; its half width; level each side of its axis, then blended
WAY = [(13040, 5296), (13078, 5262), (13126, 5222), (13164, 5176), (13186, 5128), (13190, 5088)]
WAY_HALF, WAY_LEVEL, WAY_EDGE = 13, 20, 44
#: Nothing within this of the way in's axis (px)
GATE = 46
#: The ring round it: (type, tint, how many, px beyond the floor (from, to), scale (%),
#: only the north half)
RING = [("spire", 2, 9, (92, 150), (70, 120), True),
        ("boulder", 1, 30, (40, 76), (90, 175), False),
        ("boulder", 0, 14, (44, 92), (70, 120), False),
        ("rock", 1, 34, (34, 104), (70, 130), False)]

TREES = {"pine", "snowpine", "birch", "oak", "bush", "fern", "woodland", "glowcluster",
         "glowshroom", "glowtall", "glowgiant", "mushroom", "deadtree", "owl", "flowers",
         "grass"}
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _along(x, y):
    """The nearest point of the way in: (distance to it, px along it)"""
    best, run, at = 1e9, 0.0, 0.0
    for (ax, ay), (bx, by) in zip(WAY, WAY[1:]):
        dx, dy = bx - ax, by - ay
        long = math.hypot(dx, dy)
        t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / long ** 2))
        d = math.hypot(ax + dx * t - x, ay + dy * t - y)
        if d < best:
            best, at = d, run + t * long
        run += long
    return best, at


def _length():
    return sum(math.dist(a, b) for a, b in zip(WAY, WAY[1:]))


def _level(h, cell):
    """The floor at its own mean, the way in down to the village's trail (`h`: px, in
    place); the floor's height"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    r = int(math.ceil((radius + APRON + EDGE) / cell))
    j0, i0 = int(y0 // cell), int(x0 // cell)
    jj, ii = np.mgrid[j0 - r:j0 + r + 1, i0 - r:i0 + r + 1]
    away = np.hypot(jj * cell - y0, ii * cell - x0)
    floor = float(h[jj, ii][away <= radius].mean())
    w = 1 - _ease((away - radius - APRON) / EDGE)
    h[jj, ii] = h[jj, ii] * (1 - w) + floor * w
    long = _length()
    low = float(h[int(round(WAY[0][1] / cell)), int(round(WAY[0][0] / cell))])
    xs, ys = [p[0] for p in WAY], [p[1] for p in WAY]
    pad = WAY_LEVEL + WAY_EDGE + cell
    for j in range(int((min(ys) - pad) // cell), int((max(ys) + pad) // cell) + 1):
        for i in range(int((min(xs) - pad) // cell), int((max(xs) + pad) // cell) + 1):
            side, at = _along(i * cell, j * cell)
            if math.hypot(i * cell - x0, j * cell - y0) <= radius + APRON:
                continue
            want = low + (floor - low) * float(_ease(at / long))
            w = 1 - float(_ease((side - WAY_LEVEL) / WAY_EDGE))
            # (its first steps: the village's trail as it is)
            w *= min(1, at / 40)
            h[j, i] = h[j, i] * (1 - w) + want * w
    return floor


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed):
    """The arena laid: {hq, biomes, props, arena, way: (points, half width)}"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    rng = np.random.default_rng(seed)
    h = hq * unit
    floor = _level(h, cell)
    fin["h"][:h.shape[0]] += (h - hq * unit)[:fin["h"].shape[0]]
    hq = np.round(h / unit).astype(np.int16)
    # The tundra round it
    own, taiga = names.index("tundra"), names.index("taiga")
    r = int(math.ceil(TUNDRA_ROUND / cell)) + 2
    j0, i0 = int(y0 // cell), int(x0 // cell)
    jj, ii = np.mgrid[j0 - r:j0 + r + 1, i0 - r:i0 + r + 1]
    way = np.arctan2(jj - j0, ii - i0)
    wobble = 26 * np.sin(way * 3 + 1.1) + 18 * np.sin(way * 7 + 0.4)
    round_ = np.hypot(jj * cell - y0, ii * cell - x0) < TUNDRA_ROUND + wobble
    biomes = biomes.copy()
    painted = np.zeros(biomes.shape, bool)
    painted[jj[round_], ii[round_]] = True
    painted &= (biomes == taiga) & ((attrs & (A_WATER | A_BRIDGE | A_LAVA)) == 0)
    biomes[painted] = own
    fin["biome"][painted[:fin["biome"].shape[0]]] = own
    # The props: none on the floor nor in the way in, no tree left in the new tundra
    trees = {prop_types.index(t) for t in TREES if t in prop_types}
    rows, cols = biomes.shape

    def kept(p):
        away = math.hypot(p[1] - x0, p[2] - y0)
        if away > TUNDRA_ROUND + 60:
            return True
        if away <= radius + 32 or _along(p[1], p[2])[0] < WAY_HALF + 12:
            return False
        j, i = min(rows - 1, round(p[2] / cell)), min(cols - 1, round(p[1] / cell))
        return not (p[0] in trees and painted[j, i])

    before = len(props)
    props = [p for p in props if kept(p)]
    gone = before - len(props)
    new = []
    for kind, tint, count, (b0, b1), (s0, s1), north in RING:
        for k in range(count):
            turn = (k + rng.uniform(-0.4, 0.4)) / count
            # (the map's north: -y, an angle of -90 degrees)
            a = -math.pi + turn * math.pi if north else turn * 2 * math.pi
            away = radius + rng.uniform(b0, b1)
            size = rng.uniform(s0, s1) * (1 if math.sin(a) < 0.2 else 0.72)
            rot = int(rng.integers(360))
            x, y = x0 + math.cos(a) * away, y0 + math.sin(a) * away
            if _along(x, y)[0] < GATE or abs(x - x0) < GATE and y > y0:
                continue
            if any(math.hypot(q[1] - x, q[2] - y) < 17 for q in new):
                continue
            new.append([prop_types.index(kind), int(x), int(y), int(size), rot, tint])
    at = np.array([(p[1], p[2]) for p in new], float)
    props = [p for p in props if math.hypot(p[1] - x0, p[2] - y0) > radius + 200 or
             np.min(np.hypot(at[:, 0] - p[1], at[:, 1] - p[2])) > 14] + new
    print("frost arena: at (%d, %d), levelled to %.1f px, %d props removed, %d stones, %d "
          "points of taiga turned to tundra, its trail %d px" % (
              x0, y0, floor, gone, len(new), painted.sum(), _length()))
    return {"hq": hq, "biomes": biomes, "props": props,
            "arena": {**ARENA, "floor": round(floor, 2)},
            "way": ([list(p) for p in WAY], WAY_HALF)}


def check(info, h, attrs, biomes, props):
    """An exported island's arena: (problems, report). Listed, its floor flat, dry, all
    tundra and clear, a trail up to its edge and none across it, its slope for a kart"""
    problems = []
    types, cell = info["propTypes"], info["cell"]
    arena = next((b for b in info.get("bosses", []) if b["id"] == ARENA["id"]), None)
    if arena is None:
        return ["frost arena: missing"], {}
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    k = int(radius // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    on = np.hypot(fj, fi) * cell <= radius - cell
    j, i = int(round(y / cell)) + fj[on], int(round(x / cell)) + fi[on]
    if np.ptp(h[j, i]) > 1.0:
        problems.append("frost arena: its floor %.1f px uneven" % np.ptp(h[j, i]))
    if (attrs[j, i] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("frost arena: water, lava or a road on its floor")
    own = [b["id"] for b in info["biomes"]].index("tundra")
    if (biomes[j, i] != own).any():
        problems.append("frost arena: its floor not all tundra")
    inside = [types[p[0]] for p in props if math.hypot(p[1] - x, p[2] - y) < radius + 10]
    if inside:
        problems.append("frost arena: on its floor: %s" % sorted(set(inside)))
    near = min(math.hypot(p[0] - x, p[1] - y) for road in info["roads"] for p in road)
    if not radius - 40 < near < radius + 20:
        problems.append("frost arena: its trail %d px from its middle" % near)
    steps = []
    for (ax, ay), (bx, by) in zip(WAY, WAY[1:]):
        rise = abs(float(h[int(round(ay / cell)), int(round(ax / cell))]) -
                   float(h[int(round(by / cell)), int(round(bx / cell))]))
        steps.append(rise / math.hypot(ax - bx, ay - by))
    if max(steps) > 0.35:
        problems.append("frost arena: its trail too steep (%.2f)" % max(steps))
    return problems, {"frost arena": "floor at %.1f px, its trail %.0f %% at most" % (
        arena.get("floor", 0), max(steps) * 100)}
