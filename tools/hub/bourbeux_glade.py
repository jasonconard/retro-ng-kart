"""
Bourbeux's clearing (« Le Grand Bourbeux », the swamp's boss): a flat, dry disc of the
swamp west of its river, near its trail (chosen by hand: no water, no road within 300 px;
the trails too, which no attribute tells: 500 px). boss_arenas.py levels it and removes its
props; dressed here:

- a ring of swamp trees (`swamptree`, swamp_glow.py's: moss hanging from their crowns)
  round it, in two staggered rows, open toward the trail (the way in: GATE);
- glowing reeds and small glowing mushrooms between the trees and round the way in:
  the arena's edge read at night;
- its PUDDLES (the arena's `puddles`: x, y, r): the holes he dives into and comes out of
  (phase 2), drawn flat by the game (boss-markers.ts, bourbeux-view.ts), no water of the
  island's: nothing to drown in, no decal.

Its own random numbers, last of the arenas: the others don't move.
"""

import math

import numpy as np

#: The clearing's middle, its floor's radius (px); the kart's way in (degrees: it heads
#: to (sin, cos)), from the side of the nearest trail
GLADE = {"x": 9600, "y": 17040, "radius": 240, "direction": 42}
#: The puddles: how many, how far from the middle, their radius (px)
PUDDLES = 6
PUDDLE_AWAY = 138
PUDDLE_RADIUS = 25
#: The trees' rows: px beyond the floor, how many round, their scale
ROWS = [(46, 26, (105, 140)), (92, 30, (110, 150))]
#: The way in: no tree this near its axis (px each side)
GATE = 58
#: The glowing plants: (type, how many, px beyond the floor (from, to), scale, hue)
GLOWS = [("glowreed", 54, (16, 40), (80, 130)), ("glowshroom", 30, (14, 60), (70, 115)),
         ("glowcluster", 22, (20, 80), (70, 110))]
HUES = (1, 2)
TREE_HUES = (0, 0, 1, 2)

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def puddles():
    """[{x, y, r}] round the clearing's middle, none on the kart's start"""
    out = []
    for k in range(PUDDLES):
        a = (k + 0.5) / PUDDLES * 2 * math.pi + math.radians(90 - GLADE["direction"])
        away = PUDDLE_AWAY + (10 if k % 2 else -8)
        out.append({"x": round(GLADE["x"] + math.cos(a) * away),
                    "y": round(GLADE["y"] + math.sin(a) * away),
                    "r": PUDDLE_RADIUS + (3 if k % 2 else 0)})
    return out


def dress(props, prop_types, attrs, cell, seed):
    """The props with the clearing's trees and glowing plants (its floor clear)"""
    rng = np.random.default_rng(seed)
    x0, y0, radius = GLADE["x"], GLADE["y"], GLADE["radius"]
    # (the kart comes in heading to (sin, cos): from the other side)
    d = math.radians(GLADE["direction"])
    gx, gy = -math.sin(d), -math.cos(d)
    hard = (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0
    out = []

    def free(x, y, gate):
        rx, ry = x - x0, y - y0
        if rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < gate:
            return False
        return not hard[int(round(y / cell)), int(round(x / cell))]

    for row, (beyond, count, (s0, s1)) in enumerate(ROWS):
        for k in range(count):
            a = (k + 0.5 * row + rng.uniform(-0.22, 0.22)) / count * 2 * math.pi
            away = radius + beyond + rng.uniform(-9, 9)
            x, y = x0 + math.cos(a) * away, y0 + math.sin(a) * away
            scale, rot = rng.uniform(s0, s1), rng.integers(360)
            hue = TREE_HUES[int(rng.integers(len(TREE_HUES)))]
            if free(x, y, GATE):
                out.append([prop_types.index("swamptree"), int(x), int(y), int(scale),
                            int(rot), hue])
    for kind, count, (b0, b1), (s0, s1) in GLOWS:
        for k in range(count):
            a = (k + rng.uniform(-0.4, 0.4)) / count * 2 * math.pi
            away = radius + rng.uniform(b0, b1)
            x, y = x0 + math.cos(a) * away, y0 + math.sin(a) * away
            scale, rot = rng.uniform(s0, s1), rng.integers(360)
            hue = HUES[int(rng.integers(len(HUES)))]
            if free(x, y, 26):
                out.append([prop_types.index(kind), int(x), int(y), int(scale), int(rot),
                            hue])
    # (the swamp's own plants under the new ones gone)
    spots = np.array([(p[1], p[2]) for p in out], float)
    reach = radius + ROWS[-1][0] + 40
    kept = []
    for p in props:
        near = abs(p[1] - x0) < reach and abs(p[2] - y0) < reach
        # (nor anything of it in the way in)
        rx, ry = p[1] - x0, p[2] - y0
        gate = rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE
        if near and gate:
            continue
        if near and np.min(np.hypot(spots[:, 0] - p[1], spots[:, 1] - p[2])) < 12:
            continue
        kept.append(p)
    print("bourbeux's glade: %d trees and glowing plants, %d props under them removed" % (
        len(out), len(props) - len(kept)))
    return kept + out


def check(info, h, attrs, props):
    """An exported island's clearing: (problems, report). His arena listed, its floor flat
    and dry, its puddles on it and apart (a kart passes between), nothing standing on it,
    its trees round it, its way in open"""
    problems = []
    types, cell = info["propTypes"], info["cell"]
    arena = next((b for b in info.get("bosses", []) if b["id"] == "bourbeux"), None)
    if arena is None:
        return ["bourbeux's glade: his arena missing"], {}
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    k = int(radius // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    on = np.hypot(fj, fi) * cell <= radius - cell
    j, i = int(round(y / cell)) + fj[on], int(round(x / cell)) + fi[on]
    if np.ptp(h[j, i]) > 1.0:
        problems.append("bourbeux's glade: its floor %.1f px uneven" % np.ptp(h[j, i]))
    if (attrs[j, i] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("bourbeux's glade: water, lava or a road on its floor")
    # (a trail across it: its karts would run into his lair; no attribute tells a trail)
    near = min(math.hypot(p[0] - x, p[1] - y) for road in info["roads"] for p in road)
    if near < radius + 30:
        problems.append("bourbeux's glade: a road or a trail %d px from its middle" % near)
    pools = arena.get("puddles", [])
    if len(pools) != PUDDLES:
        problems.append("bourbeux's glade: %d puddles" % len(pools))
    for n, p in enumerate(pools):
        if math.hypot(p["x"] - x, p["y"] - y) + p["r"] > radius - 30:
            problems.append("bourbeux's glade: the puddle at (%d, %d) off its floor" % (
                p["x"], p["y"]))
        for q in pools[n + 1:]:
            if math.hypot(p["x"] - q["x"], p["y"] - q["y"]) - p["r"] - q["r"] < 40:
                problems.append("bourbeux's glade: two puddles touch")
    inside = [types[p[0]] for p in props if math.hypot(p[1] - x, p[2] - y) < radius]
    if inside:
        problems.append("bourbeux's glade: on its floor: %s" % sorted(set(inside)))
    d = math.radians(arena["direction"])
    gx, gy = -math.sin(d), -math.cos(d)
    trees = [(p[1] - x, p[2] - y) for p in props if types[p[0]] == "swamptree" and
             math.hypot(p[1] - x, p[2] - y) < radius + 130]
    if len(trees) < 35:
        problems.append("bourbeux's glade: %d trees round it" % len(trees))
    if any(rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE - 20 for rx, ry in trees):
        problems.append("bourbeux's glade: a tree in its way in")
    return problems, {"bourbeux's glade": "%d trees, %d puddles" % (len(trees), len(pools))}
