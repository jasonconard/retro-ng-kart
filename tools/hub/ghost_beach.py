"""
The Phantom Captain's beach (« La Grève aux Fantômes », the coast's boss): the shore at the
desert's south end, below the Nomads' camp, where nothing stood. Laid here:

- the beach levelled at FLOOR within the arena, blended round it; the sea's points and the
  strip behind the ship left as they were (the ship lies across the tide line);
- its sand, what stood there gone, a rim of palms, dead wood, bones and barrels uneven;
- its trail, from the Nomads' camp to its edge, a lantern now and then;
- its arena in island.json's `bosses`.

The ship itself (its deck driven on, its hull) is the game's own: engine/hub/boss/
ghost-ship.ts has the same numbers (ghost-ship.spec.ts compares them). Its own random
numbers (SEED + 21000), after every other place and trail: nothing else moves.
"""

import math

import numpy as np

ARENA = {"id": "capitaine", "name": "Le Capitaine fantôme", "zone": "cote",
         "x": 14780, "y": 18720, "radius": 310, "direction": 15}
FLOOR = 7.0
#: Level this far past the arena's floor, back to the ground's own over EDGE px
APRON, EDGE = 30, 130
#: The ship's axis (ghost-ship.ts FOOT, KEEL): behind it the shore stays as it is
FOOT, KEEL = (-208, 32), 60
HULL, STERN = 66, 435
#: The sand repainted this far from the middle (px)
SAND = 352
#: Its trail (px), its half width
TRAIL = [(14361, 18474), (14404, 18450), (14482, 18430), (14590, 18412), (14664, 18406),
         (14704, 18430)]
TRAIL_HALF, TRAIL_LEVEL, TRAIL_EDGE = 11, 17, 36
#: Nothing within this of the trail's axis, of the way in (px)
GATE = 34

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def frame(x, y):
    """(u, v) from the arena's middle: v the kart's way in, u on its right"""
    a = math.radians(ARENA["direction"])
    dx, dy = x - ARENA["x"], y - ARENA["y"]
    return -dx * math.cos(a) + dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a)


def ship(x, y):
    """(s, t) along the ship: from the ramp's foot to the stern, towards the beach"""
    u, v = frame(x, y)
    k = math.radians(KEEL)
    du, dv = u - FOOT[0], v - FOOT[1]
    return du * math.sin(k) + dv * math.cos(k), du * math.cos(k) - dv * math.sin(k)


def _along(x, y):
    """The trail's nearest point: (distance, px along it)"""
    best, at, run = 1e9, 0.0, 0.0
    for (ax, ay), (bx, by) in zip(TRAIL, TRAIL[1:]):
        dx, dy = bx - ax, by - ay
        long = math.hypot(dx, dy)
        t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / long ** 2))
        d = math.hypot(ax + dx * t - x, ay + dy * t - y)
        if d < best:
            best, at = d, run + t * long
        run += long
    return best, at


def _length():
    return sum(math.dist(a, b) for a, b in zip(TRAIL, TRAIL[1:]))


def _camp(x, y, tents):
    """0 on the camp's tents above (their ground stays as it is) .. 1 away from them"""
    keep = np.ones_like(np.asarray(x, float))
    for tx, ty in tents:
        keep = np.minimum(keep, _ease((np.hypot(x - tx, y - ty) - 36) / 48))
    return keep


def _level(h, wet, cell, tents):
    """The beach and the trail's ground (`h` px, in place), never the sea's points"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    r = int(math.ceil((radius + APRON + EDGE) / cell))
    j0, i0 = int(y0 // cell), int(x0 // cell)
    jj, ii = np.mgrid[j0 - r:j0 + r + 1, i0 - r:i0 + r + 1]
    x, y = ii * cell, jj * cell
    away = np.hypot(x - x0, y - y0)
    s, t = ship(x, y)
    # (the ramp's foot level right across; behind the ship, the shore's own slope)
    behind = np.where(s < 70, _ease((t + 100) / 40), _ease((t + 25) / 70))
    w = (1 - _ease((away - radius - APRON) / EDGE)) * behind * ~wet[jj, ii] * \
        _camp(x, y, tents)
    h[jj, ii] = h[jj, ii] * (1 - w) + FLOOR * w
    long = _length()
    low = float(h[round(TRAIL[0][1] / cell), round(TRAIL[0][0] / cell)])
    pad = TRAIL_LEVEL + TRAIL_EDGE + cell
    xs, ys = [p[0] for p in TRAIL], [p[1] for p in TRAIL]
    for j in range(int((min(ys) - pad) // cell), int((max(ys) + pad) // cell) + 1):
        for i in range(int((min(xs) - pad) // cell), int((max(xs) + pad) // cell) + 1):
            side, at = _along(i * cell, j * cell)
            if wet[j, i] or math.hypot(i * cell - x0, j * cell - y0) <= radius + 8:
                continue
            want = low + (FLOOR - low) * float(_ease(at / long))
            # (narrow at first: the camp's tents keep their ground)
            grown = max(1e-6, min(1, (at - 75) / 130))
            k = (1 - float(_ease((side - TRAIL_LEVEL * grown) / (12 + (TRAIL_EDGE - 12) * grown)))) * grown * \
                float(_camp(i * cell, j * cell, tents))
            h[j, i] = h[j, i] * (1 - k) + want * k


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed):
    """The beach laid: {hq, biomes, props, arena, way: (points, half width)}"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    rng = np.random.default_rng(seed)
    wet = (attrs & A_WATER) != 0
    h = hq * unit
    tent = prop_types.index("tent")
    _level(h, wet, cell, [(p[1], p[2]) for p in props if p[0] == tent])
    fin["h"][:h.shape[0]] += (h - hq * unit)[:fin["h"].shape[0]]
    hq = np.round(h / unit).astype(hq.dtype)
    # Its sand
    beach = names.index("beach")
    r = int(math.ceil((SAND + 40) / cell))
    j0, i0 = int(y0 // cell), int(x0 // cell)
    jj, ii = np.mgrid[j0 - r:j0 + r + 1, i0 - r:i0 + r + 1]
    turn = np.arctan2(jj - j0, ii - i0)
    wide = SAND + 16 * np.sin(turn * 3 + 0.7) + 11 * np.sin(turn * 7 + 2)
    on = (np.hypot(jj * cell - y0, ii * cell - x0) < wide) & ~wet[jj, ii]
    biomes = biomes.copy()
    biomes[jj[on], ii[on]] = beach
    fin["biome"][jj[on], ii[on]] = beach
    # What stood there, gone; its own
    kept = [p for p in props if math.hypot(p[1] - x0, p[2] - y0) > radius + 26 and
            _along(p[1], p[2])[0] > TRAIL_HALF + 11]
    out = _dress(prop_types, attrs, cell, rng)
    kept = [p for p in kept if all(math.hypot(p[1] - q[1], p[2] - q[2]) > 13 for q in out)]
    print("ghost beach: level at %.0f px, %d points of sand, %d props removed, %d laid, its "
          "trail %d px" % (FLOOR, on.sum(), len(props) - len(kept), len(out), _length()))
    return {"hq": hq, "biomes": biomes, "props": kept + out,
            "arena": {**ARENA, "floor": FLOOR},
            "way": ([list(p) for p in TRAIL], TRAIL_HALF)}


def _dress(prop_types, attrs, cell, rng):
    """The rim, from the west shore round by the north to the east one"""
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    out = []

    def put(kind, x, y, scale, hue=0, apart=15):
        if attrs[round(y / cell), round(x / cell)] & (A_WATER | A_ROAD | A_BRIDGE):
            return
        if _along(x, y)[0] < GATE or any(math.hypot(q[1] - x, q[2] - y) < apart for q in out):
            return
        s, t = ship(x, y)
        if -30 < s < STERN + 30 and abs(t) < HULL + 24:
            return
        out.append([prop_types.index(kind), int(x), int(y), int(scale),
                    int(rng.integers(360)), hue])

    # (the palms in clumps, tall and short; the wrecks' wood and barrels between)
    for middle, count in ((158, 3), (186, 4), (214, 2), (243, 5), (296, 4), (322, 2), (346, 4)):
        for n in range(count):
            a = math.radians(middle + (n - (count - 1) / 2) * 4.6 + rng.uniform(-1.4, 1.4))
            away = radius + rng.uniform(34, 92)
            put("palm", x0 + math.cos(a) * away, y0 + math.sin(a) * away,
                rng.uniform(78, 142))
    for kind, count, (b0, b1), (s0, s1) in (
            ("deadwood", 16, (28, 78), (80, 150)), ("barrel", 9, (30, 52), (90, 125)),
            ("bones", 6, (32, 70), (80, 115)), ("pebbles", 12, (30, 90), (90, 140)),
            ("rock", 9, (36, 96), (45, 95))):
        for n in range(count):
            a = math.radians(140 + 230 * (n + rng.uniform(-0.45, 0.45)) / count)
            away = radius + rng.uniform(b0, b1)
            put(kind, x0 + math.cos(a) * away, y0 + math.sin(a) * away, rng.uniform(s0, s1))
    # (the torches of the way in)
    for k, (x, y) in enumerate(TRAIL[1:]):
        out.append([prop_types.index("torch"), int(x), int(y + (18 if k % 2 else -18)), 100,
                    int(rng.integers(360)), 0])
    return out


def check(info, h, attrs, biomes, props):
    """An exported island's beach: (problems, report). Listed, its floor flat, dry, all
    sand and clear on the ship's beach side, its trail up to its edge, not too steep"""
    arena = next((b for b in info.get("bosses", []) if b["id"] == ARENA["id"]), None)
    if arena is None:
        return ["the ghost beach: its arena missing"], {}
    problems = []
    types, cell = info["propTypes"], info["cell"]
    x0, y0, radius = arena["x"], arena["y"], arena["radius"]
    k = int(radius // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    j, i = int(round(y0 / cell)) + fj, int(round(x0 / cell)) + fi
    s, t = ship(i * cell, j * cell)
    on = (np.hypot(i * cell - x0, j * cell - y0) <= radius - cell) & (t > HULL)
    j, i = j[on], i[on]
    if np.abs(h[j, i] - FLOOR).max() > 0.6:
        problems.append("the ghost beach: %.1f px uneven" % np.abs(h[j, i] - FLOOR).max())
    if (attrs[j, i] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("the ghost beach: water or a road on it")
    if (biomes[j, i] != [b["id"] for b in info["biomes"]].index("beach")).any():
        problems.append("the ghost beach: not all sand")
    inside = sorted({types[p[0]] for p in props if math.hypot(p[1] - x0, p[2] - y0) < radius})
    if inside:
        problems.append("the ghost beach: on it: %s" % inside)
    near = min(math.hypot(p[0] - x0, p[1] - y0) for road in info["roads"] for p in road)
    if not radius - 40 < near < radius + 20:
        problems.append("the ghost beach: its trail %d px from its middle" % near)
    steep = max(abs(float(h[round(ay / cell), round(ax / cell)]) -
                    float(h[round(by / cell), round(bx / cell)])) / math.hypot(ax - bx, ay - by)
                for (ax, ay), (bx, by) in zip(TRAIL, TRAIL[1:]))
    if steep > 0.35:
        problems.append("the ghost beach: its trail too steep (%.2f)" % steep)
    return problems, {"ghost beach": "its trail %.0f %% at most" % (steep * 100)}
