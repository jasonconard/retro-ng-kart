"""
« Le Grand Orchestre des Grenouilles », the frogs' open-air concert (12 750, 14 640), in the empty
middle of the southern swamp: the mud levelled, the pit's shallow pool and a pond, its trails (to
the trail of the north, and south round the deep lake to the fishing hut's), then the swamp dressed
some 750 px round it.

Laid after every other place with its own random numbers (SEED + 43000), so that nothing else
moves. What stands there (the conductor, the four players, the lily drums, the log xylophone, the
footbridge, the bandstand, the willows, the boats) is the game's own: src/app/engine/hub/frogs/,
whose frogs-ground.json is read here too: one set of numbers (offsets from the middle of the pool,
x to the east, y to the south). No new prop type.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _off, dense
from prairie_fair import TARGET
from east_coast import _Land, _Sower, A_BRIDGE, A_LAVA, A_ROAD, A_WATER, LIGHT_PAD

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "frogs",
                       "frogs-ground.json"), encoding="utf-8") as _f:
    G = json.load(_f)
CX, CY = G["center"]
LEVEL = G["level"]
WINDOW = (11904, 13840, 13904, 16480)
#: The swamp dressed as far as that from the pool, thinner over the last px
REACH, FADE = 760.0, 380.0
#: What may be cleared for it, and nothing else
SMALL = ("swamptree", "deadtree", "bush", "rock", "pebbles", "grass", "fern", "reed", "reeds",
         "glowreed", "glowshroom", "glowcluster", "deadwood", "log", "flowers", "wisps",
         "lilypads", "frog", "woodland", "oak", "birch", "roadlight")
WARM, GREEN = (255, 196, 112), (150, 255, 170)
#: No road's light there (px: x0, y0, x1, y1): the concert has its own
UNLIT = [(12270, 14290, 13190, 15000)]
SOLID = ("swamptree", "deadtree", "bush", "rock", "boulder", "log", "deadwood", "woodland", "oak",
         "birch", "roadlight", "glowcluster")


def at(p):
    return CX + p[0], CY + p[1]


def trails():
    return [dense([at(p) for p in line]) for line in G["trails"]]


def _oval(o, x, y):
    """How far past an oval's edge (px, about; < 0: in it)"""
    a, b = o["along"], o["across"]
    return (np.hypot((x - CX - o["x"]) / a, (y - CY - o["y"]) / b) - 1) * b


def ways():
    """The xylophone (a kart too fast in its bend leaves it: no tree there) and the footbridge"""
    return [([at(p) for p in G[k]["way"]], G[k]["half"] + more)
            for k, more in (("xylophone", 34.0), ("bridge", 6.0))]


def runs():
    """What stays clear: the run-up to the first drum, the round of the five, both ways out"""
    drums = G["drums"]
    out = [([at((-250, 91)), *[at(p) for p in drums], at((345, 180)), at((440, 272))], 44.0)]
    # (the same round the other way: out over the south-west)
    # (and the way on from the fair's landing disc, down to the pit)
    return out + [([at(drums[0]), at((-286, 126))], 44.0),
                  ([TARGET[:2], at((-150, -180))], 34.0)]


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The concert laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    lines = trails()
    land.trails(lines, [at(G["trails"][0][0]), at(G["trails"][2][-1])])
    # (the fair's jump lands beside the concert: its disc keeps its ground)
    disc = np.hypot(x - TARGET[0], y - TARGET[1]) - TARGET[2]
    land.h = np.where(disc < 20, land.ground, land.h)
    flat = np.maximum(_oval(G["flat"], x, y), (46.0 - disc) * 4)
    if (land.flags[flat < 0] & (A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("frog orchestra: WARNING a road under it")
    # (the old footbridge at the lake's edge keeps its ground)
    wood = [(p[1], p[2]) for p in props if p[0] == prop_types.index("bridgewood") and
            math.hypot(p[1] - CX, p[2] - CY) < 700]
    near = np.minimum.reduce([np.hypot(x - bx, y - by) for bx, by in wood] or [x * 0 + 1e9])
    land.level(np.maximum(flat, (140.0 - near) * 2), LEVEL, G["flat"]["ease"])
    pools = [_oval(o, x, y) for o in G["pools"]]
    for o, past in zip(G["pools"], pools):
        land.pool(past, o["top"])
    land.write(shore_field, wade_bits)

    solids = [(*at((G["maestro"]["x"], G["maestro"]["y"])), 72),
              (*at((G["kiosk"]["x"], G["kiosk"]["y"])), 62),
              (*at((G["host"]["x"], G["host"]["y"])), 26)]
    solids += [(*at((p["x"], p["y"])), 48) for p in G["players"]]
    solids += [(*at(p), r) for key, r in (("benches", 24), ("willows", 34), ("boats", 26),
                                          ("lamps", 14)) for p in G[key]]
    case = [at((G["case"]["x"], G["case"]["y"] - 66)), at((G["case"]["x"], G["case"]["y"] + 34))]
    free, made = runs(), ways()

    def clear(px, py):
        return math.hypot(px - TARGET[0], py - TARGET[1]) > TARGET[2] + 16 and \
            all(math.hypot(px - tx, py - ty) > r for tx, ty, r in solids) and \
            float(_off(case, px, py)) > 26 and \
            all(float(_off(way, px, py)) > half + 12 for way, half in free + made)

    x0, y0, x1, y1 = WINDOW
    small = {prop_types.index(k) for k in SMALL}
    tree = prop_types.index("swamptree")

    def stays(p):
        if p[0] not in small or not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if land.spot(land.wet, p[1], p[2]):
            return False
        if math.hypot(p[1] - CX, p[2] - CY) < 620 and not clear(p[1], p[2]):
            return False
        # (no tall tree in front of the players)
        if p[0] == tree and math.hypot(p[1] - CX, p[2] - CY) < 330:
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or \
            min(float(_off(one, p[1], p[2])) for one in lines) > 30

    kept = [p for p in props if stays(p)]
    sow = _Sower(land, prop_types, rng, lines, clear, kept)
    put = sow.put

    # The pools' edges: reeds in uneven tufts, never on the run, lilies on the water
    for o in G["pools"]:
        px, py = at((o["x"], o["y"]))
        for _ in range(26):
            t, far = rng.uniform(0, 2 * math.pi), rng.uniform(1.03, 1.16)
            tx, ty = px + math.cos(t) * o["along"] * far, py + math.sin(t) * o["across"] * far
            for _ in range(int(rng.integers(1, 7))):
                put(("reeds", "reeds", "glowreed")[int(rng.integers(3))], tx + rng.normal(0, 11),
                    ty + rng.normal(0, 8), rng.uniform(65, 115), hue=rng.integers(3), apart=8,
                    gate=24, dry=1)
        for _ in range(26):
            t, far = rng.uniform(0, 2 * math.pi), rng.uniform(0.3, 0.9)
            put("lilypads", px + math.cos(t) * o["along"] * far,
                py + math.sin(t) * o["across"] * far, rng.uniform(75, 125), hue=rng.integers(3),
                apart=26, gate=24, afloat=True)
    # The public: frogs by the benches, on the shores, in the grass behind the players
    for ox, oy, n, spread in ((140, 190, 7, 30), (-180, 176, 6, 26), (300, 6, 6, 30),
                              (0, -196, 5, 60), (-330, -60, 4, 30), (-40, 372, 4, 40),
                              (-205, -120, 3, 26), (330, -130, 4, 28)):
        for _ in range(n * 4):
            if n and put("frog", *(np.array(at((ox, oy))) + rng.normal(0, spread, 2)),
                         rng.uniform(84, 122), hue=rng.integers(3), apart=11, gate=20, dry=1):
                n -= 1
    for ox, oy, kind, scale, hue in ((-96, 236, "duck", 36, 1), (4, 246, "duck", 37, 1),
                                     (130, 60, "flamingo", 34, 0), (142, 70, "flamingo", 33, 0),
                                     (-60, 92, "duck", 36, 1)):
        put(kind, *at((ox, oy)), scale, hue=hue, apart=0, free=False, gate=0, afloat=True)
    for ox, oy in ((250, 226), (-268, 214), (80, 356)):
        put("turtle", *at((ox, oy)), 48, hue=0, apart=12, gate=22, dry=8)
    # Will-o'-the-wisps and fireflies' reeds in the dusk
    for ox, oy in ((-240, 250), (240, 290), (420, -170), (-470, -120), (0, -350), (-60, 470)):
        put("wisps", *at((ox, oy)), rng.uniform(88, 108), hue=rng.integers(3), apart=0, gate=0,
            free=False)
    # The swamp round it, after a slow noise: thickets, bare mud, a glade here and there
    noise = ndimage.zoom(rng.uniform(0, 1, (x.shape[0] // 12 + 5, x.shape[1] // 12 + 5)), 12,
                         order=1)[:x.shape[0], :x.shape[1]]
    for _ in range(2300):
        t, d = rng.uniform(0, 2 * math.pi), REACH * math.sqrt(rng.random())
        px, py = CX + math.cos(t) * d, CY + math.sin(t) * d
        draw = rng.random(2)
        thick = float(land.spot(noise, px, py))
        if draw[0] > (0.08 + 0.85 * thick ** 2) * min(1.0, 0.12 + (REACH - d) / FADE):
            continue
        if draw[1] < 0.15:
            if d > 330:
                put("swamptree", px, py, rng.uniform(78, 150), hue=rng.integers(3), apart=44,
                    gate=40)
        elif draw[1] < 0.55:
            for _ in range(int(rng.integers(2, 7))):
                put(("reeds", "glowreed", "reeds")[int(rng.integers(3))], px + rng.normal(0, 15),
                    py + rng.normal(0, 15), rng.uniform(65, 115), hue=rng.integers(3), apart=10,
                    gate=24, dry=4)
        elif draw[1] < 0.72:
            put("fern", px, py, rng.uniform(75, 125), hue=0, apart=16, gate=24)
        elif draw[1] < 0.82:
            put("log", px, py, rng.uniform(75, 115), hue=1, apart=30, gate=40)
        elif draw[1] < 0.9:
            put("deadwood", px, py, rng.uniform(75, 115), hue=1, apart=26, gate=36)
        else:
            put(("glowshroom", "bush", "pebbles")[int(rng.integers(3))], px, py,
                rng.uniform(70, 110), hue=0, apart=18, gate=30)
    # The long trail south: something every few hundred px
    line = lines[2]
    for k in range(6, len(line) - 4, 4):
        px, py = line[k] + rng.normal(0, 60, 2)
        kind, hue, n = (("reeds", 1, 6), ("fern", 0, 4), ("frog", 1, 2), ("glowshroom", 0, 3),
                        ("swamptree", 2, 1), ("log", 1, 1))[int(rng.integers(6))]
        for _ in range(n):
            put(kind, px + rng.normal(0, 17), py + rng.normal(0, 17), rng.uniform(80, 115),
                hue=hue, apart=12, gate=40 if n == 1 else 26, dry=6)
    print("frog orchestra: %d props removed, %d laid (%s); trails %s px" % (
        len(props) - len(kept), len(sow.new), ", ".join(
            "%s %d" % (prop_types[t], n) for t, n in enumerate(np.bincount(
                [p[0] for p in sow.new], minlength=len(prop_types))) if n),
        ", ".join("%d" % np.hypot(*np.diff(one, axis=0).T).sum() for one in lines)))
    return land.out(kept + sow.new, lines)


def light(cell, exposure, strongest):
    """Its lanterns and its lit drums on the mud at night"""
    from neon_rooftop import splash_light
    spots = [(*at(p), WARM, 0.5, 3.4) for p in G["lamps"]]
    spots += [(*at((G["kiosk"]["x"] + dx, G["kiosk"]["y"] + dy)), WARM, 0.7, 4.6)
              for dx, dy in ((0, 0), (-40, 26), (30, -34))]
    spots += [(*at(p), GREEN, 0.42, 3.0) for p in G["drums"]]
    spots += [(*at((p["x"], p["y"])), WARM, 0.45, 3.8) for p in G["players"]]
    spots += [(*at((0, 16)), WARM, 0.6, 5.0)]
    spots += [(*at(p[:2]), WARM, 0.36, 2.8) for p in G["xylophone"]["way"][1:-1]]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's concert: (problems, report)"""
    from boost_pads import height_at
    cell, types, problems = info["cell"], info["propTypes"], []

    def flag(px, py):
        return attrs[int(round(py / cell)), int(round(px / cell))]

    def level(p, z, what, within=1.3):
        got = float(height_at(h, cell, *at(p)))
        if abs(got - z) > within:
            problems.append("frog orchestra: %s at %.1f, not %.1f" % (what, got, z))

    for p in G["players"]:
        level((p["x"], p["y"]), p["z"], "the %s" % p["what"], 1.6)
    for key in ("kiosk", "host", "case"):
        level((G[key]["x"], G[key]["y"]), LEVEL, "the %s" % key)
    for key in ("willows", "lamps", "benches"):
        for p in G[key]:
            level(p, LEVEL, "one of the %s (%d, %d)" % (key, p[0], p[1]))
    for p in G["xylophone"]["way"]:
        level(p, LEVEL, "under the xylophone")
    for p in ((250, 90), (300, 138), (345, 180)):
        level(p, LEVEL, "the way out of the drums")
    for p in G["drums"]:
        if not flag(*at(p)) & A_WATER:
            problems.append("frog orchestra: a drum on dry land (%d, %d)" % tuple(p))
    # Its own waters are waded through everywhere, never fallen into
    for o in G["pools"]:
        for t in np.arange(0, 2 * math.pi, 0.3):
            for k in (0.0, 0.5, 0.85):
                px, py = at((o["x"] + math.cos(t) * o["along"] * k,
                             o["y"] + math.sin(t) * o["across"] * k))
                if not flag(px, py) & A_WATER:
                    problems.append("frog orchestra: a dry pool at (%d, %d)" % (px, py))
    solid = {types.index(k) for k in SOLID}

    def on(way, half):
        lo, hi = np.min(way, axis=0) - half, np.max(way, axis=0) + half
        return [(types[p[0]], p[1], p[2]) for p in props if p[0] in solid and
                lo[0] < p[1] < hi[0] and lo[1] < p[2] < hi[1] and _off(way, p[1], p[2]) < half]

    for way, half in runs() + ways():
        found = on(way, half)
        if found:
            problems.append("frog orchestra: in the way: %s" % found[:6])
    steepest = 0.0
    for n, line in enumerate(trails()):
        way = dense(line, 8.0)
        wet = [(int(px), int(py)) for px, py in way if flag(px, py) & A_WATER]
        if wet:
            problems.append("frog orchestra: trail %d in the water: %s" % (n, wet[:4]))
        up = [float(height_at(h, cell, px, py)) for px, py in way]
        steepest = max(steepest, max(abs(b - a) / max(1, math.hypot(*(q - p))) for a, b, p, q in
                                     zip(up, up[3:], way, way[3:])))
        found = on(way, 18)
        if found:
            problems.append("frog orchestra: on trail %d: %s" % (n, found[:6]))
    if steepest > 0.35:
        problems.append("frog orchestra: a trail %.0f %% steep" % (steepest * 100))
    for end in (trails()[0][0], trails()[2][-1]):
        others = sorted(min(math.hypot(px - end[0], py - end[1]) for px, py in r)
                        for r in info["roads"])
        if others[1] > 45:
            problems.append("frog orchestra: a trail joins nothing (%d px)" % others[1])
    return problems, {"frog orchestra": "trails %.0f %% at the steepest" % (steepest * 100)}
