"""
The Harvester's close (« Le Clos des Rocs », the countryside's boss): a wide flat meadow
south of the eastern farms, chosen by hand (no road, no field, no challenge, no house on
it), levelled, cleared and dressed here, with its own trail from the main road, between
two houses, to its north gate.

Round the floor: field boulders dug out by the ploughs and heaped on the edges, haystacks
by twos and threes, a few oaks and bushes, scattered flowers; uneven, and open at the gate
(no fence: one drives round it as across any meadow).

What stands ON its floor (the rocks the Harvester charges into) is the game's own
(src/app/engine/hub/boss/moissonneuse.ts), worked out from the arena's middle, radius and
direction.

`build` is called by island1_map.py after every place and trail: its trail is the last of
the roads (no other index moves), its own random numbers (SEED + 28000) the last too.
"""

import math

import numpy as np

#: Its middle, its floor's radius (px); the kart's way in (degrees: it heads to (sin, cos)):
#: south, the farms behind it
ARENA = {"id": "moissonneuse", "name": "La Moissonneuse", "zone": "campagne",
         "x": 12640, "y": 12120, "radius": 300, "direction": 0}
#: Level this far past its floor, back to the ground's own over EDGE px
APRON, EDGE = 24, 120
#: The trail in: from the main road's south edge to the floor's north edge; its half
#: width; level each side of its axis, then blended
WAY = [(12702, 11316), (12698, 11390), (12690, 11470), (12676, 11560), (12658, 11650),
       (12644, 11740), (12640, 11832)]
WAY_HALF, WAY_LEVEL, WAY_EDGE = 12, 18, 36
#: Nothing within this of the way in's axis (px)
GATE = 44
#: The heaps round it: how many, px beyond the floor (from, to)
HEAPS, HEAP_AWAY = 11, (44, 84)
#: Alone or by twos: (type, tint, how many, px beyond the floor (from, to), scale (%))
RING = [("rock", 0, 15, (36, 112), (70, 125)),
        ("oak", 0, 7, (96, 170), (90, 120)),
        ("bush", 0, 11, (60, 150), (80, 120)),
        ("flowers", 0, 26, (30, 140), (80, 125))]
#: The haystacks' groups: how many in each
STACKS = (3, 2, 1, 3, 2)
#: Clear between two things (px)
APART = {"haystack": 19, "boulder": 13, "rock": 12, "oak": 34, "bush": 14, "flowers": 9}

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
    """The floor at its own mean, the way in down to the road (`h`: px, in place); the
    floor's height"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    r = int(math.ceil((radius + APRON + EDGE) / cell))
    j0, i0 = int(y0 // cell), int(x0 // cell)
    jj, ii = np.mgrid[j0 - r:j0 + r + 1, i0 - r:i0 + r + 1]
    away = np.hypot(jj * cell - y0, ii * cell - x0)
    floor = float(h[jj, ii][away <= radius].mean())
    w = 1 - _ease((away - radius - APRON) / EDGE)
    h[jj, ii] = h[jj, ii] * (1 - w) + floor * w
    long = _length()
    # (the trail follows the ground, its bumps smoothed: the ground under its own axis)
    marks = np.linspace(0, long, 25)
    axis = []
    for mark in marks:
        run = 0.0
        for (ax, ay), (bx, by) in zip(WAY, WAY[1:]):
            step = math.dist((ax, ay), (bx, by))
            if mark <= run + step + 1e-6:
                t = (mark - run) / step
                axis.append(float(h[int(round((ay + (by - ay) * t) / cell)),
                                    int(round((ax + (bx - ax) * t) / cell))]))
                break
            run += step
    axis = np.convolve(np.pad(axis, 2, mode="edge"), np.ones(5) / 5, mode="valid")
    xs, ys = [p[0] for p in WAY], [p[1] for p in WAY]
    pad = WAY_LEVEL + WAY_EDGE + cell
    for j in range(int((min(ys) - pad) // cell), int((max(ys) + pad) // cell) + 1):
        for i in range(int((min(xs) - pad) // cell), int((max(xs) + pad) // cell) + 1):
            side, at = _along(i * cell, j * cell)
            if math.hypot(i * cell - x0, j * cell - y0) <= radius + APRON:
                continue
            w = 1 - float(_ease((side - WAY_LEVEL) / WAY_EDGE))
            # (its first steps: the road as it is)
            w *= min(1, max(0, at - 24) / 40)
            h[j, i] = h[j, i] * (1 - w) + float(np.interp(at, marks, axis)) * w
    return floor


def _dress(rng, prop_types):
    """What stands round the floor: [type, x, y, scale, rot, tint]"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    new = []

    def put(kind, x, y, scale, tint=0, own=None):
        away = own or APART[kind]
        if _along(x, y)[0] < GATE or math.hypot(x - x0, y - y0) < radius + 24:
            return False
        if any(math.hypot(q[1] - x, q[2] - y) < max(away, APART[q[6]]) * 0.95
               for q in new):
            return False
        new.append([prop_types.index(kind), int(x), int(y), int(scale),
                    int(rng.integers(360)), tint, kind])
        return True

    def ring(a, away):
        return x0 + math.cos(a) * (radius + away), y0 + math.sin(a) * (radius + away)

    # The haystacks first, by groups, then the heaps of stones, then the rest
    for k, count in enumerate(STACKS):
        a = -math.pi / 2 + (k + 0.5 + rng.uniform(-0.28, 0.28)) / len(STACKS) * 2 * math.pi
        for n in range(count):
            x, y = ring(a + n * rng.uniform(0.055, 0.075), rng.uniform(46, 84))
            put("haystack", x, y, rng.uniform(105, 150))
    for k in range(HEAPS):
        a = -math.pi / 2 + (k + 0.5 + rng.uniform(-0.4, 0.4)) / HEAPS * 2 * math.pi
        x, y = ring(a, rng.uniform(*HEAP_AWAY))
        for n in range(int(rng.integers(2, 5))):
            b, r = rng.uniform(0, 2 * math.pi), n * rng.uniform(9, 14)
            put("boulder" if n < 2 else "rock", x + math.cos(b) * r, y + math.sin(b) * r,
                rng.uniform(95, 165) - 18 * n, own=9)
    for kind, tint, count, (b0, b1), (s0, s1) in RING:
        for _ in range(count):
            for _ in range(6):
                x, y = ring(rng.uniform(0, 2 * math.pi), rng.uniform(b0, b1))
                if put(kind, x, y, rng.uniform(s0, s1), tint):
                    break
    return [q[:6] for q in new]


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed):
    """The close laid: {hq, props, arena, way: (points, half width)}"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    rng = np.random.default_rng(seed)
    h = hq * unit
    floor = _level(h, cell)
    fin["h"][:h.shape[0]] += (h - hq * unit)[:fin["h"].shape[0]]
    hq = np.round(h / unit).astype(np.int16)
    new = _dress(rng, prop_types)
    at = np.array([(p[1], p[2]) for p in new], float)

    def kept(p):
        away = math.hypot(p[1] - x0, p[2] - y0)
        if away > radius + 240 and not WAY[0][1] < p[2] < y0:
            return True
        if away <= radius + 32 or _along(p[1], p[2])[0] < WAY_HALF + 12:
            return False
        return float(np.min(np.hypot(at[:, 0] - p[1], at[:, 1] - p[2]))) > 16

    before = len(props)
    # (the road's own things, at the trail's foot, stay)
    props = [p for p in props if kept(p)]
    gone = before - len(props)
    print("harvest close: at (%d, %d), levelled to %.1f px, %d props removed, %d laid, its "
          "trail %d px" % (x0, y0, floor, gone, len(new), _length()))
    return {"hq": hq, "props": props + new, "arena": {**ARENA, "floor": round(floor, 2)},
            "way": ([list(p) for p in WAY], WAY_HALF)}


def check(info, h, attrs, biomes, props):
    """An exported island's close: (problems, report). Listed, its floor flat, dry, all
    meadow and clear, a trail up to its edge and none across it, its slope for a kart"""
    problems = []
    types, cell = info["propTypes"], info["cell"]
    arena = next((b for b in info.get("bosses", []) if b["id"] == ARENA["id"]), None)
    if arena is None:
        return ["harvest close: missing"], {}
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    k = int(radius // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    on = np.hypot(fj, fi) * cell <= radius - cell
    j, i = int(round(y / cell)) + fj[on], int(round(x / cell)) + fi[on]
    if np.ptp(h[j, i]) > 1.0:
        problems.append("harvest close: its floor %.1f px uneven" % np.ptp(h[j, i]))
    if (attrs[j, i] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("harvest close: water, lava or a road on its floor")
    own = [b["id"] for b in info["biomes"]].index("meadow")
    if (biomes[j, i] != own).any():
        problems.append("harvest close: its floor not all meadow")
    inside = [types[p[0]] for p in props if math.hypot(p[1] - x, p[2] - y) < radius + 10]
    if inside:
        problems.append("harvest close: on its floor: %s" % sorted(set(inside)))
    solid = {types.index(t) for t in ("haystack", "boulder", "rock", "oak", "house", "fence")}
    barred = [types[p[0]] for p in props if p[0] in solid and
              _along(p[1], p[2])[0] < WAY_HALF + 6]
    if barred:
        problems.append("harvest close: its trail barred by %s" % sorted(set(barred)))
    near = min(math.hypot(p[0] - x, p[1] - y) for road in info["roads"] for p in road)
    if not radius - 40 < near < radius + 20:
        problems.append("harvest close: its trail %d px from its middle" % near)
    steps = []
    for (ax, ay), (bx, by) in zip(WAY, WAY[1:]):
        rise = abs(float(h[int(round(ay / cell)), int(round(ax / cell))]) -
                   float(h[int(round(by / cell)), int(round(bx / cell))]))
        steps.append(rise / math.hypot(ax - bx, ay - by))
    if max(steps) > 0.3:
        problems.append("harvest close: its trail too steep (%.2f)" % max(steps))
    return problems, {"harvest close": "floor at %.1f px, its trail %.0f %% at most" % (
        arena.get("floor", 0), max(steps) * 100)}
