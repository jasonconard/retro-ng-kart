"""
The mushroom forest's treants: one or two walking trees, mushrooms on their crown and
shoulders, strolling slowly back and forth along a clear lane of the forest, turning
round at its ends. Purely decorative as the rest of the wildlife (no obstacle, no AI,
no physics): the engine moves them in their vertex shader (hub-wildlife.ts `treant`),
the notebook lists them (carnet-catalog.ts « Tréant »).

Its lane, in its model's units (hub-wildlife.ts TREANT_WALK): along its own x from
-walk to +walk, weaving ±TREANT_WEAVE across; the lane is laid where the ground is
flat (its foot's height kept by the engine all along: FLAT px at most off it), in
the mushroom forest, off the roads, the water, the sites and the built, its whole
rectangle clear of the giant mushrooms' stems, the trees, the rocks and the other
animals. Size (wildlife.py's rule, 3.5 px a metre): ~17 model units high at 80-90 %
(x 1.5, HUB_PROP_SCALE): ~21 px, six karts high, a third of a giant mushroom.

Its random numbers: `np.random.default_rng(SEED + 6700)` (the candidates' jitter and
turns, scales and hues); after every other animal: nothing else moves.

island1_map.py's export calls `treants` after biome_fauna.py's animals;
check_island.py calls `check`.
"""

import math

import numpy as np
from scipy import ndimage

FAUNA = ("treant",)
HOME = "mushroom"
#: Its lane's half length (model units: hub-wildlife.ts TREANT_WALK, KEEP IN STEP)
WALK = 60.0
#: Its weave across the lane (hub-wildlife.ts TREANT_WEAVE), its body's half width
#: (its branches), its body's half length (units)
WEAVE = 4.0
BODY_HALF_WIDTH = 6.5
BODY_HALF_LENGTH = 4.0
#: Scales (%), hues (hub-wildlife.ts its tints)
SCALES = (80, 90)
HUES = (0, 1)
#: How many at most, how far apart (px)
MOST = 2
APART = 1500.0
#: The ground along its lane within this many px of its foot's height
FLAT = 1.6
#: Grid of the candidates (px), their turns tried
GRID = 90
TURNS = 18
#: What it keeps off (px round their foot, on top of its rectangle): the giant
#: mushrooms' stems and roots, the trees and rocks, the other animals; anything else
#: not soft is built (BUILT_CLEAR)
OBSTACLES = {"glowgiant": 22.0, "glowtall": 11.0, "glowshroom": 6.0, "mushroom": 6.0}
OBSTACLE_DEFAULT = 8.0
BUILT_CLEAR = 40.0
SOFT = ("grass", "flowers", "pebbles", "fern", "glowcluster", "wisps", "bat",
        "butterflies", "birds", "glowreed")
ROAD_CLEAR = 30.0
SITE_CLEAR = 200.0
TRACK_REACH = 3


def _frame(x, y, scale, turn):
    """Model units (u, v) -> map px: its x along (cos, -sin) of its turn, its +y
    along (-sin, -cos) (biome_fauna.py's pigeons), HUB_PROP_SCALE 1.5"""
    s = scale / 100 * 1.5
    r = math.radians(turn)
    c, n = math.cos(r), math.sin(r)
    return lambda u, v: (x + (u * c - v * n) * s, y + (-u * n - v * c) * s)


def _to_model(x, y, scale, turn, px, py):
    """Map px -> its model units"""
    s = scale / 100 * 1.5
    r = math.radians(turn)
    c, n = math.cos(r), math.sin(r)
    dx, dy = (px - x) / s, (py - y) / s
    return dx * c - dy * n, -dx * n - dy * c


def treants(fin, names, props, prop_types, cell, roads, road_halves, sites, seed):
    """The treants: [type, x, y, scale, turn, hue] (`props`: what they keep off)"""
    from wildlife import _road_mask
    rng = np.random.default_rng(seed)
    if "treant" not in prop_types or HOME not in names:
        return []
    biome = fin["biome"]
    rows, cols = biome.shape
    home = biome == names.index(HOME)
    h = fin["h"]
    wet = fin["water"] | fin["lava"]
    off = ndimage.binary_dilation(fin["road"] | fin["bridge"], iterations=1)
    off |= ndimage.binary_dilation(fin["circuit"], iterations=TRACK_REACH)
    if "hole" in fin:
        off |= fin["hole"]
    far = np.ones((rows, cols), bool)
    for s in sites:
        far[min(rows - 1, max(0, int(round(s["y"] / cell)))),
            min(cols - 1, max(0, int(round(s["x"] / cell))))] = False
    off |= ndimage.distance_transform_edt(far) * cell < SITE_CLEAR
    off |= _road_mask((rows, cols), roads, road_halves, cell, ROAD_CLEAR)
    ground = home & ~wet & ~off
    soft = {prop_types.index(t) for t in SOFT if t in prop_types}
    obstacles = []
    for p in props:
        if p[0] in soft:
            continue
        kind = prop_types[p[0]]
        clear = OBSTACLES.get(kind)
        if clear is None:
            j = int(round(p[2] / cell))
            i = int(round(p[1] / cell))
            # (only what stands in or by the forest matters)
            if not (0 <= j < rows and 0 <= i < cols):
                continue
            clear = BUILT_CLEAR if kind not in ("snail", "pine", "oak", "rock",
                                                "boulder", "bush", "log", "deadtree",
                                                "crystal") else OBSTACLE_DEFAULT
        obstacles.append((p[1], p[2], clear))
    obstacles = np.array(obstacles, float).reshape(-1, 3)

    def at(x, y):
        return (np.clip(np.round(np.asarray(y) / cell).astype(int), 0, rows - 1),
                np.clip(np.round(np.asarray(x) / cell).astype(int), 0, cols - 1))

    half_u = WALK + BODY_HALF_LENGTH
    half_v = WEAVE + BODY_HALF_WIDTH
    us = np.linspace(-half_u, half_u, 41)
    vs = np.linspace(-half_v, half_v, 5)
    uu, vv = np.meshgrid(us, vs)
    found = []
    ys, xs = np.nonzero(ground)
    if not len(xs):
        return []
    x0, x1 = xs.min() * cell, xs.max() * cell
    y0, y1 = ys.min() * cell, ys.max() * cell
    for gy in np.arange(y0, y1, GRID):
        for gx in np.arange(x0, x1, GRID):
            x = float(gx + rng.uniform(0, GRID))
            y = float(gy + rng.uniform(0, GRID))
            scale = int(rng.integers(SCALES[0], SCALES[1] + 1))
            hue = HUES[int(rng.integers(len(HUES)))]
            first = float(rng.uniform(0, 360 / TURNS))
            if not ground[at(x, y)]:
                continue
            foot = float(h[at(x, y)])
            for t in range(TURNS):
                turn = first + t * 360 / TURNS
                put = _frame(x, y, scale, turn)
                px, py = put(uu, vv)
                cells = at(px, py)
                if not ground[cells].all():
                    continue
                if np.abs(h[cells] - foot).max() > FLAT:
                    continue
                near = obstacles[np.abs(obstacles[:, 0] - x) + np.abs(
                    obstacles[:, 1] - y) < half_u * 3 + 60]
                if len(near):
                    s = scale / 100 * 1.5
                    mu, mv = _to_model(x, y, scale, turn, near[:, 0], near[:, 1])
                    du = np.maximum(np.abs(mu) - half_u, 0)
                    dv = np.maximum(np.abs(mv) - half_v, 0)
                    if (np.hypot(du, dv) * s < near[:, 2]).any():
                        continue
                found.append((x, y, scale, turn, hue))
                break
    out = []
    order = rng.permutation(len(found))
    for n in order:
        x, y, scale, turn, hue = found[n]
        if any(math.hypot(x - o[1], y - o[2]) < APART for o in out):
            continue
        out.append([prop_types.index("treant"), int(x), int(y), scale,
                    int(round(turn)) % 360, hue])
        if len(out) >= MOST:
            break
    print("treants: %d (%d lanes found)%s" % (len(out), len(found), "".join(
        " at (%d, %d) turn %d" % (o[1], o[2], o[4]) for o in out)))
    return out


def check(info, h, attrs, biomes, props):
    """An exported island's treants: (problems, report). One or two, each in the
    mushroom forest, its lane off the roads, the water and the lava, on flat ground"""
    cell = info["cell"]
    types = info["propTypes"]
    names = [b["id"] for b in info["biomes"]]
    if "treant" not in types:
        return ["treant: not among the island's prop types"], {}
    kind = types.index("treant")
    attrs = np.asarray(attrs)
    h = np.asarray(h)
    biomes = np.asarray(biomes)
    rows, cols = attrs.shape
    problems = []
    found = [p for p in props if p[0] == kind]
    if not 1 <= len(found) <= MOST:
        problems.append("treant: %d on the island (1 to %d)" % (len(found), MOST))
    for p in found:
        put = _frame(p[1], p[2], p[3], p[4])
        foot = None
        for u in np.linspace(-WALK, WALK, 25):
            for v in (-WEAVE, 0, WEAVE):
                x, y = put(u, v)
                j = min(rows - 1, max(0, int(round(y / cell))))
                i = min(cols - 1, max(0, int(round(x / cell))))
                if foot is None:
                    j0 = min(rows - 1, max(0, int(round(p[2] / cell))))
                    i0 = min(cols - 1, max(0, int(round(p[1] / cell))))
                    foot = float(h[j0, i0]) * info["heightUnit"]
                if int(attrs[j, i]) & (0x10 | 0x20 | 0x40 | 0x80):
                    problems.append("treant at (%d, %d): its lane on a road, the "
                                    "water or the lava" % (p[1], p[2]))
                    break
                b = int(biomes[j, i])
                if b >= len(names) or names[b] != HOME:
                    problems.append("treant at (%d, %d): its lane out of the "
                                    "mushroom forest" % (p[1], p[2]))
                    break
                if abs(float(h[j, i]) * info["heightUnit"] - foot) > \
                        FLAT + 0.5:
                    problems.append("treant at (%d, %d): its lane not flat" % (
                        p[1], p[2]))
                    break
            else:
                continue
            break
    return problems, {"treants": "%d %s" % (len(found), " ".join(
        "(%d, %d)" % (p[1], p[2]) for p in found))}
