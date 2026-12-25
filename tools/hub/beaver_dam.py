"""
« Le Grand Barrage », the beavers' great dam (7 300, 7 450), in the empty forest of the west:
its two levels (the pond's bank upstream, the yard downstream), the pond, the pool under its
leaks, the brook to a ford and a mere, the clearing the log flume jumps into, its trails (the
dojo's to the south-west; the way under the dam by the ford; the way round to the lodge), then
the wood the beavers cut over some 850 px round it.

Laid after every other place with its own random numbers (SEED + 41000), so that nothing else
moves. What stands there (the dam, its crest, the flume, the lodge, the giant beavers) is the
game's own: src/app/engine/hub/dam/, whose dam-ground.json is read here too: one set of numbers
(offsets from its middle, x to the east, y to the south). One new prop type, `beaverwood`
(props/beaverwood.ts; a variant a piece).
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense
from canopy_village import BOUQUETS, SOLID, _noise
from east_coast import _Land, _Sower, A_BRIDGE, A_LAVA, A_ROAD, A_WATER, LIGHT_PAD

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "dam",
                       "dam-ground.json"), encoding="utf-8") as _f:
    G = json.load(_f)
CX, CY = G["center"]
LOW, HIGH, FOOT, TOP = G["low"], G["high"], G["foot"], G["crest"]["top"]
WINDOW = (5840, 6260, 8480, 8620)
KIND = "beaverwood"
STUMP, PILE, STICKS, CHIPS = 1, 2, 4, 8
#: The wood dressed as far as that from the dam, thinner over the last px
REACH, FADE = 900.0, 300.0
STEP, SIZES, BARE, FULL = 62.0, (460.0, 190.0), 0.32, 0.66
#: The cut places: x, y (offsets), how far: stumps, chips and piles, few trees left
CUTS = [(-560, 330, 150), (-300, 480, 110), (520, 330, 130), (420, -160, 120), (-560, -260, 120),
        (120, -520, 110), (-40, 760, 110)]
FIRE = (255, 184, 104)
#: No road's light there (px: x0, y0, x1, y1): the dam has its own, and its ramps' feet stay clear
UNLIT = [(6750, 6980, 7870, 8010)]
DECK_UNDER = 7.0


def at(p):
    return CX + p[0], CY + p[1]


def trails():
    return [dense([at(p) for p in line]) for line in G["trails"]]


def _climbed(gone):
    """dam-layout.ts climbed: the ramps' height won, 0..1"""
    long, ease = G["crest"]["ramp"], 70.0
    s, full = np.clip(gone, 0, long), long - ease
    return np.where(s < ease, s * s / (2 * ease) / full,
                    np.where(s > long - ease, 1 - (long - s) ** 2 / (2 * ease) / full,
                             (s - ease / 2) / full))


def crest():
    """The crest's line on the map and its heights (dam-layout.ts crestLine)"""
    line = np.array(dense([at(p) for p in G["crest"]["way"]], 9.0), float)
    gone = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    whole, west = gone[-1], gone < gone[-1] / 2
    low = np.where(west, LOW, FOOT) + 0.3
    return line, low + (TOP - low) * _climbed(np.where(west, gone, whole - gone))


def flume():
    way = np.array(G["flume"]["way"], float)
    line = np.array(dense([at(p[:2]) for p in way], 9.0), float)
    marks = np.array([at(p[:2]) for p in way])
    near = [int(np.hypot(*(line - m).T).argmin()) for m in marks]
    return line, np.interp(np.arange(len(line)), near, way[:, 2])


def _oval(o, x, y):
    """How far past a pool's edge (px, about; < 0: in it), a little uneven"""
    a = math.radians(o.get("turn", 0))
    dx, dy = x - CX - o["x"], y - CY - o["y"]
    p, q = dx * math.cos(a) + dy * math.sin(a), dy * math.cos(a) - dx * math.sin(a)
    t = np.arctan2(q, p)
    k = 1 + 0.06 * np.sin(3 * t + 1) + 0.035 * np.sin(5 * t)
    return (np.hypot(p / o["along"], q / o["across"]) / k - 1) * o["across"]


def _smooth_oval(o, x, y):
    return (np.hypot((x - CX - o["x"]) / o["along"], (y - CY - o["y"]) / o["across"]) - 1) * \
        o["across"]


def _nearest(line, z, x, y):
    """For each point: how far from the line, its height there, which side (> 0: south of a
    line going east)"""
    best = np.full(x.shape, np.inf)
    high, side = np.zeros(x.shape), np.zeros(x.shape)
    for k in range(len(line) - 1):
        (ax, ay), (bx, by) = line[k], line[k + 1]
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        away = np.hypot(x - ax - dx * t, y - ay - dy * t)
        won = away < best
        best = np.where(won, away, best)
        high = np.where(won, z[k] + (z[k + 1] - z[k]) * t, high)
        side = np.where(won, dx * (y - ay) - dy * (x - ax), side)
    return best, high, side


def _hut(x, y):
    return np.hypot(x - CX - G["hut"]["x"], y - CY - G["hut"]["y"])


def runs():
    """What stays clear for the jump: its landing and its run out, west of the lip; the ways up
    the crest at both ends"""
    lip = at(G["flume"]["way"][-1][:2])
    way = G["crest"]["way"]
    return [([lip, at((-330, 482))], 58.0),
            ([at(way[0]), at((way[0][0] - 90, way[0][1] + 34))], 44.0),
            ([at(way[-1]), at((way[-1][0] + 100, way[-1][1] + 38))], 44.0)]


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The dam's land laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    lines = trails()
    land.trails(lines, [at(G["trails"][0][0])])
    line, high = crest()
    away, over, side = _nearest(line, high, x, y)
    bank, yard = _smooth_oval(G["bank"], x, y), _smooth_oval(G["yard"], x, y)
    if (land.flags[np.minimum(bank, yard) < 0] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("beaver dam: WARNING a road or water under it")
    # Two levels, the step between them under the dam's body
    land.level(np.where(side < 0, bank, np.inf), HIGH, G["bank"]["ease"])
    land.level(np.where(side >= 0, yard, np.inf), LOW, G["yard"]["ease"])
    clearing = G["clearing"]
    land.level(_smooth_oval(clearing, x, y), clearing["level"], clearing["ease"])
    # The crest's two feet
    for end, z in ((line[0], LOW), (line[-1], FOOT)):
        land.level(np.hypot(x - end[0], y - end[1]) - 48, z, 70.0)
    # The brook's bed, its banks just over the water, down to the mere
    course = np.array(G["brook"]["line"], float)
    brook = np.array(dense([at(p[:2]) for p in course], 12.0), float)
    marks = [int(np.hypot(brook[:, 0] - CX - p[0], brook[:, 1] - CY - p[1]).argmin())
             for p in course]
    top_line = np.interp(np.arange(len(brook)), marks, course[:, 2])
    bed, top, _ = _nearest(brook, top_line, x, y)
    bed = bed - G["brook"]["half"]
    pool, mere = _oval(G["pool"], x, y), _oval(G["mere"], x, y)
    own = away > G["crest"]["half"] + 8
    w = np.where(land.was_wet | ~own, 0, 1 - _ease((np.minimum(bed, mere) - 14) / 60.0))
    land.h = land.h * (1 - w) + (top + 1.6) * w
    # The ground kept under the ramps and the flume
    chute, chute_z = flume()
    near, floor, _ = _nearest(chute, chute_z, x, y)
    for off, z, half in ((away, over, G["crest"]["half"]), (near, floor, G["flume"]["half"])):
        foot = np.where(x < CX, LOW, FOOT) if z is over else 0
        most = np.where(z > foot + DECK_UNDER, np.maximum(z - DECK_UNDER, foot), z)
        w = np.where(land.was_wet, 0, 1 - _ease((off - half - 12) / 50.0))
        land.h = np.where(land.h > most, land.h * (1 - w) + most * w, land.h)
    pond = np.maximum(_oval(G["pond"], x, y), G["hut"]["r"] + 6 - _hut(x, y))
    pond = np.where(side < 0, pond, np.inf)
    land.pool(pond, HIGH - G["pond"]["deep"])
    land.pool(np.minimum(mere, bed), top)
    land.pool(np.where(own & (side > 0), pool, np.inf), G["pool"]["top"])
    land.write(shore_field, wade_bits)

    decks = [(line, G["crest"]["half"]), (chute, G["flume"]["half"])]
    solids = [(*at((o["x"], o["y"])), o["r"] + 16) for k, o in G["beavers"].items() if "r" in o]
    solids += [(*at((G["tree"]["x"], G["tree"]["y"])), 46),
               (*at((G["hut"]["x"], G["hut"]["y"])), G["hut"]["r"] + 20)]
    chief = at((G["beavers"]["chief"]["x"], G["beavers"]["chief"]["y"]))
    solids.append((*chief, 52))
    nook, a = G["nook"], math.radians(G["nook"]["way"])
    den = [at((nook["x"] - math.sin(a) * 40, nook["y"] - math.cos(a) * 40)),
           at((nook["x"] + math.sin(a) * 66, nook["y"] + math.cos(a) * 66))]
    free = runs()

    def clear(px, py, crown=34.0):
        return all(float(_off(one, px, py)) - half > crown for one, half in decks) and \
            all(math.hypot(px - tx, py - ty) > r for tx, ty, r in solids) and \
            float(_off(den, px, py)) > 40 and \
            all(float(_off(way, px, py)) > half + 14 for way, half in free)

    x0, y0, x1, y1 = WINDOW

    def inner(px, py):
        return min(float(_smooth_oval(G[k], px, py)) for k in ("bank", "yard", "clearing"))

    def stays(p):
        if not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if land.spot(land.wet, p[1], p[2]):
            return False
        if math.hypot(p[1] - CX, p[2] - CY) < 800 and not clear(p[1], p[2]):
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or \
            min(float(_off(one, p[1], p[2])) for one in lines) > 30

    kept = [p for p in props if stays(p)]
    sow = _Sower(land, prop_types, rng, lines, clear, kept)
    put = sow.put
    wood = names.index("forest")

    def bwood(what, px, py, scale, turn=None, apart=22.0, gate=40, **more):
        return put(KIND, px, py, scale, turn=turn, hue=what, apart=apart, gate=gate, **more)

    # Where they cut: stumps like pencils, chips round them, the logs piled up
    for ox, oy, r in CUTS:
        ox, oy = at((ox, oy))
        for _ in range(int(r / 7)):
            t, d = rng.uniform(0, 2 * math.pi), r * math.sqrt(rng.random())
            px, py = ox + math.cos(t) * d, oy + math.sin(t) * d
            if bwood(STUMP, px, py, rng.uniform(80, 175), apart=30):
                bwood(CHIPS, px + rng.normal(0, 5), py + rng.normal(0, 5), rng.uniform(80, 130),
                      apart=0, gate=24)
        for _ in range(int(rng.integers(1, 4))):
            t, d = rng.uniform(0, 2 * math.pi), r * rng.uniform(0.3, 1.05)
            bwood(PILE, ox + math.cos(t) * d, oy + math.sin(t) * d, rng.uniform(95, 150), apart=36)
        for _ in range(4):
            t, d = rng.uniform(0, 2 * math.pi), r * rng.uniform(0.2, 1.2)
            bwood(STICKS, ox + math.cos(t) * d, oy + math.sin(t) * d, rng.uniform(80, 130),
                  apart=16, gate=24)
        for _ in range(5):
            t, d = rng.uniform(0, 2 * math.pi), r * rng.uniform(0.4, 1.1)
            put(("flowers", "fern", "mushroom")[int(rng.integers(3))], ox + math.cos(t) * d,
                oy + math.sin(t) * d, rng.uniform(70, 120), hue=0, apart=14, gate=22)
    # Along the ways: a stump here, a pile there
    for one in lines:
        for k in range(5, len(one) - 5, 5):
            way = one[k + 1] - one[k - 1]
            way = way / max(np.hypot(*way), 1e-9)
            s, d = rng.choice((-1, 1)), rng.uniform(42, 100)
            px, py = one[k] + np.array([-way[1], way[0]]) * s * d
            if rng.random() < 0.55:
                bwood((STUMP, STUMP, STICKS, PILE)[int(rng.integers(4))], px, py,
                      rng.uniform(85, 140), apart=30)
            elif rng.random() < 0.5:
                put("log", px, py, rng.uniform(90, 130), hue=1, apart=30, gate=42)
    # The undergrowth: thick in places, bare in others, thinner far away
    noise = 0.6 * _noise(x.shape, cell, SIZES[0], rng) + 0.4 * _noise(x.shape, cell, SIZES[1], rng)
    ranks = np.empty(noise.size)
    ranks[noise.ravel().argsort()] = np.linspace(0, 1, noise.size)
    thick = np.clip((ranks.reshape(x.shape) - BARE) / (FULL - BARE), 0, 1)
    thin_w, thick_w = (np.array([b[k] for b in BOUQUETS], float) for k in (0, 1))
    small = ("fern", "flowers", "mushroom", "pebbles", "butterflies")
    for gy in np.arange(CY - REACH, CY + REACH, STEP):
        for gx in np.arange(CX - REACH, CX + REACH, STEP):
            draw = rng.random(4)
            bx, by = gx + (draw[0] - 0.5) * 0.9 * STEP, gy + (draw[1] - 0.5) * 0.9 * STEP
            off = math.hypot(bx - CX, by - CY)
            if off > REACH or land.spot(biomes[land.win], bx, by) != wood:
                continue
            deep = float(land.spot(thick, bx, by))
            if any(math.hypot(bx - CX - ox, by - CY - oy) < r for ox, oy, r in CUTS):
                deep = 0.0
            keep = (0.08 if deep <= 0 else 0.26 + 0.6 * deep) * \
                min(1.0, 0.12 + (REACH - off) / FADE)
            # (the yards themselves: bare earth, trodden)
            if inner(bx, by) < 0:
                keep *= 0.45
            if draw[2] > keep:
                continue
            weights = thin_w * (1 - deep) + thick_w * deep
            for kind, variant, (n0, n1), (s0, s1), spread in \
                    BOUQUETS[int(np.searchsorted(np.cumsum(weights) / weights.sum(), draw[3]))][2]:
                for _ in range(int(rng.integers(n0, n1 + 1))):
                    put(kind, bx + rng.normal(0, spread), by + rng.normal(0, spread),
                        rng.uniform(s0, s1), hue=variant, apart=SOLID.get(kind, 11.0),
                        gate=40 if kind in SOLID else 20)
    # The water's edges: reeds, lilies and their frogs, stones by the brook
    for o, reeds, lilies in ((G["pond"], 90, 13), (G["mere"], 60, 11), (G["pool"], 12, 0)):
        ox, oy = at((o["x"], o["y"]))
        for _ in range(reeds):
            t, r = rng.uniform(0, 2 * math.pi), rng.uniform(1.0, 1.16)
            px = ox + math.cos(t) * (o["along"] + 6) * r
            py = oy + math.sin(t) * (o["across"] + 6) * r
            put("reeds", px, py, rng.uniform(60, 110), hue=rng.integers(3), apart=9, dry=1, gate=24)
        for _ in range(lilies):
            px, py = ox + rng.normal(0, o["along"] * 0.45), oy + rng.normal(0, o["across"] * 0.45)
            scale, turn = int(rng.uniform(75, 115)), int(rng.integers(360))
            if put("lilypads", px, py, scale, turn=turn, hue=rng.integers(3), apart=24,
                   afloat=True) and rng.random() < 0.5:
                put("frog", px, py, scale, turn=turn, hue=rng.integers(3), apart=0, afloat=True,
                    gate=0)
    for k in range(3, len(brook) - 2, 2):
        way = brook[k + 1] - brook[k - 1]
        way = way / max(np.hypot(*way), 1e-9)
        for s in (-1, 1):
            if rng.random() < 0.6:
                px, py = brook[k] + np.array([-way[1], way[0]]) * s * rng.uniform(22, 36)
                put(("reeds", "fern", "pebbles")[int(rng.integers(3))], px, py,
                    rng.uniform(70, 110), hue=0, apart=9, dry=1, gate=24)
    # Its beasts: squirrels on the oaks, owls on the firs, a fox, ducks' birds over the pond
    ridden = {(p[1], p[2]) for p in kept if prop_types[p[0]] in ("squirrel", "owl")}
    near = [p for p in kept + sow.new if math.hypot(p[1] - CX, p[2] - CY) < 880 and
            70 <= p[3] <= 150]
    for host, rider, share, most in (("oak", "squirrel", 0.25, 9), ("pine", "owl", 0.25, 6)):
        for p in near:
            if most and prop_types[p[0]] == host and (p[1], p[2]) not in ridden and \
                    rng.random() < share:
                most -= 1
                ridden.add((p[1], p[2]))
                sow.new.append([prop_types.index(rider), p[1], p[2], p[3], p[4],
                                int(rng.integers(3 if rider == "squirrel" else 2))])
    for px, py in ((40, -260), (-330, 380), (420, 60)):
        put("birds", *at((px, py)), rng.uniform(95, 115), hue=1, apart=0, free=False, gate=0)
    for px, py in ((-60, -150), (120, -90), (-230, 650), (380, 300), (-480, -190)):
        put("butterflies", *at((px, py)), rng.uniform(50, 64), hue=0, apart=0, free=False, gate=0,
            dry=-1)
    print("beaver dam: %d props removed, %d laid (%s), %d points of water; trails %s px" % (
        len(props) - len(kept), len(sow.new), ", ".join(
            "%s %d" % (prop_types[t], n) for t, n in enumerate(np.bincount(
                [p[0] for p in sow.new], minlength=len(prop_types))) if n), land.wet.sum(),
        ", ".join("%d" % np.hypot(*np.diff(one, axis=0).T).sum() for one in lines)))
    return land.out(kept + sow.new, lines)


def light(cell, exposure, strongest):
    """Its lanterns on the ground at night: along the dam's foot, at the lodge's doors, round
    the target"""
    from neon_rooftop import splash_light
    line, _ = crest()
    spots = [(px + 4, py + s * 52, FIRE, 0.36, 3.0) for px, py in line[8:-8:9] for s in (-1, 1)]
    hut, pond = G["hut"], G["pond"]
    dx, dy = pond["x"] - hut["x"], pond["y"] - hut["y"]
    far = math.hypot(dx, dy)
    spots += [(*at((hut["x"] + dx / far * s, hut["y"] + dy / far * s)), FIRE, 0.7, 4.0)
              for s in (-112, 0, 112)]
    spots += [(*at((G["target"]["x"], G["target"]["y"])), FIRE, 0.55, 5.0)]
    spots += [(px, py, FIRE, 0.3, 2.6) for px, py in flume()[0][12::10]]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's dam: (problems, report)"""
    from boost_pads import height_at
    cell, types, problems = info["cell"], info["propTypes"], []

    def flag(px, py):
        return attrs[int(round(py / cell)), int(round(px / cell))]

    def level(p, z, what):
        got = float(height_at(h, cell, *at(p)))
        if abs(got - z) > 0.6:
            problems.append("beaver dam: %s at %.1f, not %.1f" % (what, got, z))

    way = G["crest"]["way"]
    level(way[0], LOW, "the crest's west foot")
    level(way[-1], FOOT, "the crest's east foot")
    level((G["hut"]["x"], G["hut"]["y"]), HIGH, "the lodge's floor")
    level((G["nook"]["x"], G["nook"]["y"]), HIGH, "the larder")
    level((-90, 482), G["clearing"]["level"], "the landing")
    for name in ("pond", "pool", "mere"):
        if not flag(*at((G[name]["x"], G[name]["y"]))) & A_WATER:
            problems.append("beaver dam: no %s" % name)
    # The ground under the crest and the flume, never through the boards
    for (line, high), what in ((crest(), "crest"), (flume(), "flume")):
        for (px, py), z in zip(line, high):
            got = float(height_at(h, cell, px, py))
            if got > z + 0.4:
                problems.append("beaver dam: the ground through the %s at (%d, %d): %.1f > %.1f" % (
                    what, px, py, got, z))
                break
    solid = {types.index(k) for k in ("oak", "birch", "pine", "log", "woodland", "rock", "boulder",
                                      "mushroom", "sakura", "hedge", "bush", "deadwood",
                                      "roadlight")}
    wood = types.index(KIND)

    def on(way, half):
        lo, hi = np.min(way, axis=0) - half, np.max(way, axis=0) + half
        return [(types[p[0]], p[1], p[2]) for p in props if
                (p[0] in solid or (p[0] == wood and p[5] in (STUMP, PILE))) and
                lo[0] < p[1] < hi[0] and lo[1] < p[2] < hi[1] and _off(way, p[1], p[2]) < half]

    for way, half in runs():
        found = on(way, half)
        if found:
            problems.append("beaver dam: in the jump's way: %s" % found[:6])
    steepest = 0.0
    for n, line in enumerate(trails()):
        way = dense(line, 8.0)
        wet = [math.hypot(px - CX, py - CY - 230) for px, py in way if flag(px, py) & A_WATER]
        if wet and (n != 1 or max(wet) > 60):
            problems.append("beaver dam: trail %d in the water" % n)
        up = [float(height_at(h, cell, px, py)) for px, py in way]
        steepest = max(steepest, max(abs(b - a) / max(1, math.hypot(*(q - p))) for a, b, p, q in
                                     zip(up, up[3:], way, way[3:])))
        found = on(way, 18)
        if found:
            problems.append("beaver dam: on trail %d: %s" % (n, found[:6]))
    if steepest > 0.35:
        problems.append("beaver dam: a trail %.0f %% steep" % (steepest * 100))
    end = trails()[0][0]
    others = sorted(min(math.hypot(px - end[0], py - end[1]) for px, py in r) for r in info["roads"])
    if others[1] > 45:
        problems.append("beaver dam: its trail joins nothing (%d px)" % others[1])
    return problems, {"beaver dam": "%d pieces of gnawed wood, trails %.0f %% at the steepest" % (
        sum(1 for p in props if p[0] == wood), steepest * 100)}
