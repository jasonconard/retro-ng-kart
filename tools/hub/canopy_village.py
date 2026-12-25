"""
Hautebranche, the village in the trees (« le village perché », 13 500, 9 300), in the empty
forest of the island's centre: its level ground, its pond and the brook running out of it to a
second one, its trails (the mushroom forest's road to the north-east, the prairie's farms to the
south: a way through the wood), then the undergrowth over some 1 000 px round it, in bouquets
and clearings, and its beasts.

Laid after every other place with its own random numbers (SEED + 38000), so that nothing else
moves. What stands there (the giant trees, the spiral, the walkways, the slide, the cabins, the
owl) is the game's own: src/app/engine/hub/canopy/, whose canopy-ground.json is read here too:
one set of numbers (offsets from its middle, x to the east, y to the south).
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense
from east_coast import _Land, _Sower, A_BRIDGE, A_LAVA, A_ROAD, A_WATER, LIGHT_PAD

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "canopy",
                       "canopy-ground.json"), encoding="utf-8") as _f:
    G = json.load(_f)
CX, CY = G["center"]
LEVEL = G["level"]
WINDOW = (12100, 8000, 14700, 11100)
#: The undergrowth: as far as that from the village's middle, thinner over the last px
REACH, FADE = 1080.0, 330.0
#: Its grid (px), the slow noise's sizes, under BARE (its rank) a clearing, over FULL thick
STEP, SIZES, BARE, FULL = 60.0, (520.0, 210.0), 0.3, 0.62
#: No crown nearer a deck's edge than this (px); no plant at all at the slide's end
CROWN = 34.0
FIRE, HONEY = (255, 184, 104), (255, 205, 120)
#: The bouquets: weight in thin, in thick wood, [(type, variant, how many, scale %, spread px)]
BOUQUETS = [
    # (a bed of ferns)
    (3, 6, [("fern", 0, (4, 9), (80, 160), 24)]),
    # (a ring of mushrooms, their ferns)
    (2, 4, [("mushroom", 0, (3, 6), (45, 105), 20), ("fern", 0, (1, 3), (80, 130), 30)]),
    # (bushes and a stump)
    (1, 4, [("bush", 0, (2, 4), (70, 130), 24), ("woodland", 16, (0, 1), (80, 130), 12),
            ("fern", 0, (1, 3), (80, 130), 30)]),
    # (flowers in the light, their butterflies)
    (6, 1, [("flowers", 0, (4, 8), (80, 140), 26), ("butterflies", 0, (0, 1), (50, 64), 20)]),
    # (trees standing together, their foot hidden)
    (1, 7, [("oak", 0, (1, 3), (85, 150), 40), ("birch", 0, (0, 2), (85, 135), 44),
            ("bush", 0, (0, 2), (60, 100), 34), ("fern", 0, (1, 4), (80, 140), 36)]),
    # (firs, dead wood)
    (0.5, 4.5, [("pine", 0, (2, 3), (85, 150), 34), ("deadwood", 0, (1, 2), (80, 120), 28),
              ("mushroom", 0, (0, 2), (45, 80), 26)]),
    # (a trunk fallen in the open: to be jumped)
    (1.6, 1.6, [("log", 1, (1, 1), (90, 125), 3), ("mushroom", 0, (1, 3), (45, 75), 24),
                ("fern", 0, (1, 3), (80, 130), 28)]),
    # (stones)
    (1, 1, [("rock", 0, (1, 2), (45, 100), 18), ("pebbles", 0, (2, 4), (70, 120), 24),
            ("fern", 0, (1, 2), (80, 120), 26)]),
]
#: What stops the kart: kept that far from each other and from what stands there (px)
SOLID = {"oak": 34.0, "birch": 30.0, "pine": 30.0, "log": 34.0, "woodland": 24.0, "rock": 20.0,
         "mushroom": 15.0}


def at(p):
    return CX + p[0], CY + p[1]


def trails():
    return [dense([at(p) for p in line]) for line in G["trails"]]


def spiral_line():
    """The spiral's line and the walkway it runs into (canopy-layout.ts: the same)"""
    s = G["spiral"]
    n = 60
    turn = [math.pi / 2 + 2 * math.pi * s["turns"] * k / n for k in range(n + 1)]
    return [at(s["from"])] + [at((s["x"] + s["r"] * math.cos(a), s["y"] + s["r"] * math.sin(a)))
                              for a in turn] + [at(s["to"])]


def deck_lines():
    """Every deck's line on the map, its half width"""
    out = [(spiral_line(), G["spiral"]["half"])]
    for r in G["rings"]:
        out.append(([at((r["x"] + r["r"] * math.cos(a), r["y"] + r["r"] * math.sin(a)))
                     for a in np.linspace(0, 2 * math.pi, 25)], r["half"]))
    for w in G["walks"] + [G["slide"]]:
        out.append((list(dense([at(p[:2]) for p in w["way"]], 12.0)), w["half"]))
    return out


def _oval(o, x, y):
    """How far past a pool's edge (px, about; < 0: in it), a little uneven"""
    a = math.radians(o["turn"])
    dx, dy = x - CX - o["x"], y - CY - o["y"]
    p, q = dx * math.cos(a) + dy * math.sin(a), dy * math.cos(a) - dx * math.sin(a)
    t = np.arctan2(q, p)
    k = 1 + 0.07 * np.sin(3 * t + 1) + 0.04 * np.sin(5 * t)
    return (np.hypot(p / o["along"], q / o["across"]) / k - 1) * o["across"]


def _yard(x, y):
    o = G["yard"]
    return (np.hypot((x - CX - o["x"]) / o["along"], (y - CY - o["y"]) / o["across"]) - 1) * \
        o["across"]


def _noise(shape, cell, size, rng):
    step = size / cell
    knots = rng.uniform(0, 1, (int(shape[0] / step) + 5, int(shape[1] / step) + 5))
    jj, ii = np.mgrid[0:shape[0], 0:shape[1]]
    return ndimage.map_coordinates(knots, [jj / step + 1, ii / step + 1], order=3)


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The village's land laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    lines = trails()
    land.trails(lines, [at(G["trails"][0][0]), at(G["trails"][2][-1])])
    past = _yard(x, y)
    if (land.flags[past < 0] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("tree village: WARNING a road or water under it")
    land.level(past, LEVEL, G["yard"]["ease"])
    top = LEVEL - G["pond"]["deep"]
    brook = dense([at(p) for p in G["brook"]["line"]], 12.0)
    bed = _off(brook, x, y) - G["brook"]["half"]
    pools = np.minimum.reduce([_oval(G["pond"], x, y), _oval(G["mere"], x, y), bed])
    land.level(np.minimum(_oval(G["mere"], x, y), bed) - 22, LEVEL, 60.0)
    land.pool(pools, top)
    land.write(shore_field, wade_bits)

    decks = deck_lines()
    trees = [(*at((t["x"], t["y"])), t["r"]) for t in G["trees"]]
    nook, a = G["nook"], math.radians(G["nook"]["way"])
    den = [at((nook["x"] - math.sin(a) * 40, nook["y"] - math.cos(a) * 40)),
           at((nook["x"] + math.sin(a) * 66, nook["y"] + math.cos(a) * 66))]
    slide_end = at(G["slide"]["way"][-1][:2])
    foot = at(G["spiral"]["from"])
    # (their ends low over the ground: nothing grows through the boards)
    low = [(spiral_line()[:len(spiral_line()) * 2 // 5], G["spiral"]["half"]),
           (decks[-1][0][len(decks[-1][0]) // 2:], G["slide"]["half"])]

    def deck_gap(px, py):
        return min(float(_off(line, px, py)) - half for line, half in decks)

    def clear(px, py, crown=CROWN):
        return deck_gap(px, py) > crown and \
            all(math.hypot(px - tx, py - ty) > r + 26 for tx, ty, r in trees) and \
            float(_off(den, px, py)) > 40 and \
            math.hypot(px - slide_end[0], py - slide_end[1]) > 60 and \
            math.hypot(px - foot[0], py - foot[1]) > 56

    x0, y0, x1, y1 = WINDOW

    def stays(p):
        if not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if land.spot(land.wet, p[1], p[2]) or \
                float(_yard(p[1], p[2])) < 40 and not clear(p[1], p[2]):
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or \
            min(float(_off(line, p[1], p[2])) for line in lines) > 30

    hay = prop_types.index("haystack")

    def aside(p):
        """The farm's haystacks, moved off the trail"""
        if p[0] == hay and min(float(_off(line, p[1], p[2])) for line in lines) < 44:
            return [p[0], p[1] + 62, *p[2:]]
        return p

    kept = [p for p in map(aside, props) if stays(p)]
    sow = _Sower(land, prop_types, rng, lines, clear, kept)
    put = sow.put
    wood = names.index("forest")
    # Trunks fallen by the trails, across the clearings: the ones to jump
    for line in lines:
        for k in range(6, len(line) - 6, 4):
            way = line[k + 1] - line[k - 1]
            way = way / max(np.hypot(*way), 1e-9)
            s, d = rng.choice((-1, 1)), rng.uniform(46, 120)
            px, py = line[k] + np.array([-way[1], way[0]]) * s * d
            if land.spot(biomes[land.win], px, py) == wood and rng.random() < 0.75:
                put("log", px, py, rng.uniform(95, 135), hue=1, apart=30, gate=42,
                    turn=math.degrees(math.atan2(-way[1], way[0])) + 90 + rng.normal(0, 18))
    # The undergrowth: thick in places, bare in others
    noise = 0.6 * _noise(x.shape, cell, SIZES[0], rng) + 0.4 * _noise(x.shape, cell, SIZES[1], rng)
    ranks = np.empty(noise.size)
    ranks[noise.ravel().argsort()] = np.linspace(0, 1, noise.size)
    thick = np.clip((ranks.reshape(x.shape) - BARE) / (FULL - BARE), 0, 1)
    thin_w, thick_w = (np.array([b[k] for b in BOUQUETS], float) for k in (0, 1))
    for gy in np.arange(CY - REACH, CY + REACH, STEP):
        for gx in np.arange(CX - REACH, CX + REACH, STEP):
            draw = rng.random(4)
            bx, by = gx + (draw[0] - 0.5) * 0.9 * STEP, gy + (draw[1] - 0.5) * 0.9 * STEP
            away = math.hypot(bx - CX, by - CY)
            if away > REACH or land.spot(biomes[land.win], bx, by) != wood:
                continue
            deep = float(land.spot(thick, bx, by))
            keep = (0.1 if deep <= 0 else 0.3 + 0.62 * deep) * min(1.0, 0.15 + (REACH - away) / FADE)
            if draw[2] > keep:
                continue
            weights = thin_w * (1 - deep) + thick_w * deep
            for kind, variant, (n0, n1), (s0, s1), spread in \
                    BOUQUETS[int(np.searchsorted(np.cumsum(weights) / weights.sum(), draw[3]))][2]:
                for _ in range(int(rng.integers(n0, n1 + 1))):
                    solid = kind in SOLID
                    # (small things grow under the walkways too, not the trees)
                    small = kind in ("fern", "flowers", "mushroom", "pebbles", "butterflies")
                    px, py = bx + rng.normal(0, spread), by + rng.normal(0, spread)
                    if small and (not clear(px, py, -100.0) or
                                  min(float(_off(line, px, py)) - half for line, half in low) < 13):
                        continue
                    put(kind, px, py, rng.uniform(s0, s1), hue=variant, free=not small,
                        apart=SOLID.get(kind, 11.0), gate=40 if solid else 20)
    # The water's edge: reeds, lilies and their frogs
    for o, reeds, lilies in ((G["pond"], 46, 9), (G["mere"], 60, 10)):
        ox, oy = at((o["x"], o["y"]))
        for _ in range(reeds):
            t, r = rng.uniform(0, 2 * math.pi), rng.uniform(1.0, 1.25)
            px, py = ox + math.cos(t) * (o["along"] + 6) * r, oy + math.sin(t) * (o["across"] + 6) * r
            put("reeds", px, py, rng.uniform(60, 100), hue=rng.integers(3), apart=9, free=False,
                dry=1)
        for _ in range(lilies):
            px, py = ox + rng.normal(0, o["along"] * 0.45), oy + rng.normal(0, o["across"] * 0.4)
            scale, turn = int(rng.uniform(75, 110)), int(rng.integers(360))
            if put("lilypads", px, py, scale, turn=turn, hue=rng.integers(3), apart=22, free=False,
                   afloat=True) and rng.random() < 0.5:
                put("frog", px, py, scale, turn=turn, hue=rng.integers(3), apart=0, free=False,
                    afloat=True, gate=0)
    for k in range(3, len(brook) - 2, 3):
        way = brook[k + 1] - brook[k - 1]
        way = way / max(np.hypot(*way), 1e-9)
        for s in (-1, 1):
            if rng.random() < 0.7:
                px, py = brook[k] + np.array([-way[1], way[0]]) * s * rng.uniform(20, 34)
                put(("reeds", "fern", "pebbles")[int(rng.integers(3))], px, py,
                    rng.uniform(70, 110), hue=0, apart=9, free=False, dry=1)
    # The squirrels on the oaks, the owls on the firs, birds over the crowns
    near = [p for p in kept + sow.new if math.hypot(p[1] - CX, p[2] - CY) < 900 and
            70 <= p[3] <= 150]
    ridden = {(p[1], p[2]) for p in kept
              if prop_types[p[0]] in ("squirrel", "owl")}
    for host, rider, share, most in (("oak", "squirrel", 0.3, 12), ("pine", "owl", 0.3, 8)):
        for p in near:
            if most and prop_types[p[0]] == host and (p[1], p[2]) not in ridden and \
                    rng.random() < share:
                most -= 1
                ridden.add((p[1], p[2]))
                sow.new.append([prop_types.index(rider), p[1], p[2], p[3], p[4],
                                int(rng.integers(3 if rider == "squirrel" else 2))])
    for px, py in ((-60, -320), (330, 260), (-420, 60)):
        put("birds", *at((px, py)), rng.uniform(95, 115), hue=1, apart=0, free=False, gate=0)
    print("tree village: %d props removed, %d laid (%s), %d points of water; trails %s px" % (
        len(props) - len(kept), len(sow.new), ", ".join(
            "%s %d" % (prop_types[t], n) for t, n in enumerate(np.bincount(
                [p[0] for p in sow.new], minlength=len(prop_types))) if n), land.wet.sum(),
        ", ".join("%d" % np.hypot(*np.diff(one, axis=0).T).sum() for one in lines)))
    return land.out(kept + sow.new, lines)


def light(cell, exposure, strongest):
    """Its lanterns on the ground at night: under the walkways, at the giants' feet"""
    from neon_rooftop import splash_light
    spots = [(*at((t["x"] + 14, t["y"] + 14)), FIRE, 0.4, 3.4) for t in G["trees"]]
    spots += [(*line[k], HONEY, 0.3, 2.6) for line, _ in deck_lines()
              for k in range(4, len(line), 9)]
    spots += [(*at(G["slide"]["way"][-1][:2]), FIRE, 0.5, 3.4), (*at(G["spiral"]["from"]), FIRE,
                                                                 0.5, 3.4)]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, biomes, props):
    """An exported island's village in the trees: (problems, report)"""
    from boost_pads import height_at
    cell, types, problems = info["cell"], info["propTypes"], []

    def flag(px, py):
        return attrs[int(round(py / cell)), int(round(px / cell))]

    for px, py in ([at(G["spiral"]["from"]), at(G["slide"]["way"][-1][:2])] +
                   [at((t["x"], t["y"])) for t in G["trees"]]):
        z = float(height_at(h, cell, px, py))
        if abs(z - LEVEL) > 0.5:
            problems.append("tree village: not level at (%d, %d): %.1f" % (px, py, z))
    for o in (G["pond"], G["mere"]):
        if not flag(*at((o["x"], o["y"]))) & A_WATER:
            problems.append("tree village: no pool at (%d, %d)" % at((o["x"], o["y"])))
    solid = {types.index(k) for k in ("oak", "birch", "pine", "log", "woodland", "rock", "boulder",
                                      "mushroom", "crate", "barrel", "fence", "haystack")}
    steepest = 0.0
    for n, line in enumerate(trails()):
        way = dense(line, 8.0)
        if any(flag(px, py) & A_WATER for px, py in way):
            problems.append("tree village: trail %d in the water" % n)
        up = [float(height_at(h, cell, px, py)) for px, py in way]
        steepest = max(steepest, max(abs(b - a) / max(1, math.hypot(*(q - p))) for a, b, p, q in
                                     zip(up, up[3:], way, way[3:])))
        lo, hi = way.min(axis=0) - 40, way.max(axis=0) + 40
        on = [(types[p[0]], p[1], p[2]) for p in props if p[0] in solid and
              lo[0] < p[1] < hi[0] and lo[1] < p[2] < hi[1] and _off(way, p[1], p[2]) < 18]
        if on:
            problems.append("tree village: on trail %d: %s" % (n, on[:6]))
    if steepest > 0.35:
        problems.append("tree village: a trail %.0f %% steep" % (steepest * 100))
    for end in (trails()[0][0], trails()[2][-1]):
        others = sorted(min(math.hypot(px - end[0], py - end[1]) for px, py in r)
                        for r in info["roads"])
        if others[1] > 45:
            problems.append("tree village: a trail joins nothing (%d px)" % others[1])
    return problems, {"tree village": "trails %.0f %% at the steepest" % (steepest * 100)}
