"""
« La Plage du Château de sable », the giant sandcastle (17 100, 18 830), on the empty south coast
of the desert: the beach levelled round it (never against the sea: its slope there stays its
own), the rake's furrows, three tide pools, its trails (to the desert's trails in the
north-east and in the north-west, and the promenade round the towel), then the beach dressed
some 850 px round it.

Laid after every other place with its own random numbers (SEED + 42000), so that nothing else
moves. What stands there (the castle, its ramp and its wall walk, the shovel, the towel, the
rake, the bucket, the cabins, the holidaymakers) is the game's own: src/app/engine/hub/beach/,
whose beach-ground.json is read here too: one set of numbers (offsets from the castle's middle,
x to the east, y to the south). One new prop type, `beachprop` (props/beachprop.ts; a variant a
piece).
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense
from east_coast import _Land, _Sower, A_BRIDGE, A_LAVA, A_ROAD, A_WATER, LIGHT_PAD

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "beach",
                       "beach-ground.json"), encoding="utf-8") as _f:
    G = json.load(_f)
CX, CY = G["center"]
LEVEL = G["level"]
WINDOW = (15984, 17504, 18480, 19504)
KIND = "beachprop"
PARASOL, BOARD, SHELL, FAILED, DRIFT, STAR = 1, 2, 4, 8, 16, 32
#: The beach dressed as far as that from the castle, thinner over the last px
REACH, FADE = 880.0, 380.0
#: The levelled sand stops short of the sea (px), eased over
SHORE, SHORE_EASE = 24.0, 110.0
#: What may be cleared for it, and nothing else (the desert's colossus is no pebble)
SMALL = ("palm", "cactus", "rock", "boulder", "pebbles", "bones", "deadtree", "grass", "bush",
         "oak", "birch", "crabs", "turtle", "jerboa", "scorpion", "lizard", "birds", "roadlight")
FIRE = (255, 184, 104)
#: No road's light there (px: x0, y0, x1, y1): the beach has its own
UNLIT = [(16640, 18480, 17940, 19200)]


def at(p):
    return CX + p[0], CY + p[1]


def trails():
    return [dense([at(p) for p in line]) for line in G["trails"]]


def _oval(o, x, y):
    """How far past an oval's edge (px, about; < 0: in it)"""
    a, b = o.get("along", o.get("r")), o.get("across", o.get("r"))
    return (np.hypot((x - CX - o["x"]) / a, (y - CY - o["y"]) / b) - 1) * b


def runs():
    """What stays clear: the way in under the shovel; its run-up on the sand, the flight, the
    landing and its run out, to the promenade"""
    y = G["towel"]["y"]
    return [([at((200, y)), at((752, y))], 62.0), ([at((8, -142)), at((72, -86))], 40.0)]


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The beach laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    lines = trails()
    land.trails(lines, [at(G["trails"][0][0]), at(G["trails"][1][0])])
    flat, furrows = _oval(G["flat"], x, y), _oval(G["furrows"], x, y)
    if (land.flags[np.minimum(flat, furrows) < -60] & (A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("sand castle: WARNING a road under it")
    sea = ndimage.distance_transform_edt(~land.was_wet) * cell
    inland = _ease((sea - SHORE) / SHORE_EASE)
    for past, ease in ((flat, G["flat"]["ease"]), (furrows, 90.0)):
        w = np.where(land.was_wet, 0, 1 - _ease(past / ease)) * inland
        land.h = land.h * (1 - w) + LEVEL * w
    # The rake's furrows: soft bumps, fading at their edges
    f = G["furrows"]
    deep = np.where(land.was_wet, 0, 1 - _ease((furrows + 50) / 50.0)) * inland
    land.h = land.h + deep * f["high"] * np.cos((x - CX - G["rake"]["from"]) / f["every"] *
                                                2 * math.pi + math.pi)
    # Where things stand: level
    shell = G["shell"]
    for px, py, r in ((shell["x"], shell["y"] + 28, 48), (G["bar"]["x"], G["bar"]["y"], 46)):
        land.level(np.hypot(x - CX - px, y - CY - py) - r, LEVEL, 60.0)
    for o in G["pools"]:
        past = _oval(o, x, y)
        land.level(past - 12, o["top"] + 1.4, 46.0)
        land.pool(past, o["top"])
    land.write(shore_field, wade_bits)
    # The beach's pale sand all round the castle, its edge frayed
    knots = rng.uniform(-1, 1, (x.shape[0] // 5 + 5, x.shape[1] // 5 + 5))
    rough = ndimage.zoom(knots, 5, order=3)[:x.shape[0], :x.shape[1]]
    sand = (np.minimum(flat, furrows) + 70 * rough < 40) & ~land.was_wet & \
        (biomes[land.win] == names.index("desert"))
    land.paint(sand, names.index("beach"))

    solids = [(*at((0, 0)), 168), (*at((G["bucket"]["x"], G["bucket"]["y"])), 58),
              (*at((G["bar"]["x"], G["bar"]["y"])), 66), (*at((G["ice"]["x"], G["ice"]["y"])), 46),
              (*at((G["chair"]["x"], G["chair"]["y"])), 34)]
    solids += [(*at(p), 34) for p in G["cabins"]] + [(*at(p), 34) for p in G["camps"]]
    rake = G["rake"]
    fence = [at((rake["from"] - 50, rake["y"])),
             at((rake["from"] + rake["every"] * (rake["tines"] - 1) + 50, rake["y"]))]
    den = [at((shell["x"], shell["y"] - 60)), at((shell["x"], shell["y"] + 66))]
    free = runs()

    def clear(px, py):
        return all(math.hypot(px - tx, py - ty) > r for tx, ty, r in solids) and \
            float(_off(den, px, py)) > 40 and float(_off(fence, px, py)) > 60 and \
            float(_oval(f, px, py)) > 6 and \
            all(float(_off(way, px, py)) > half + 14 for way, half in free)

    x0, y0, x1, y1 = WINDOW

    small = {prop_types.index(k) for k in SMALL}

    def stays(p):
        if p[0] not in small or not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if land.spot(land.wet, p[1], p[2]):
            return False
        if math.hypot(p[1] - CX, p[2] - CY) < 780 and not clear(p[1], p[2]):
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or \
            min(float(_off(one, p[1], p[2])) for one in lines) > 30

    kept = [p for p in props if stays(p)]
    sow = _Sower(land, prop_types, rng, lines, clear, kept)
    put = sow.put

    def bprop(what, px, py, scale, turn=None, apart=22.0, gate=34, **more):
        return put(KIND, px, py, scale, turn=turn, hue=what, apart=apart, gate=gate, **more)

    def height(px, py):
        return float(land.spot(land.h, px, py))

    # Palms in clumps, never in rows: at the beach's back and here and there on it
    for ox, oy, n, spread in ((-150, -330, 7, 46), (60, -360, 5, 34), (430, -330, 8, 52),
                              (820, -120, 7, 44), (780, 170, 5, 40), (-500, -230, 8, 56),
                              (-330, -300, 4, 30), (560, 150, 3, 26), (-560, 10, 3, 30),
                              (640, -480, 5, 40), (-330, -640, 4, 40), (940, 60, 6, 50)):
        px, py = at((ox, oy))
        for _ in range(n):
            put("palm", px + rng.normal(0, spread), py + rng.normal(0, spread),
                rng.uniform(85, 150), apart=26, gate=36)
        for _ in range(3):
            put(("bush", "grass", "pebbles")[int(rng.integers(3))], px + rng.normal(0, spread * 1.3),
                py + rng.normal(0, spread * 1.3), rng.uniform(60, 100), hue=0, apart=12, gate=24)
    # Parasols and boards on the open sand, in little groups
    for ox, oy in ((-240, 90), (300, 262), (520, 270), (700, 230), (640, -210), (-60, 250),
                   (200, -330), (-420, 110)):
        for _ in range(int(rng.integers(2, 5))):
            bprop(PARASOL, *(np.array(at((ox, oy))) + rng.normal(0, 38, 2)), rng.uniform(92, 118),
                  apart=26, dry=26)
        if rng.random() < 0.7:
            bprop(BOARD, *(np.array(at((ox, oy))) + rng.normal(0, 44, 2)), rng.uniform(92, 112),
                  apart=18, dry=20)
    # The rest scattered after a slow noise: shells and stars by the water, castles that failed
    # here and there, driftwood along the shore, the desert's own further up
    noise = ndimage.zoom(rng.uniform(0, 1, (x.shape[0] // 14 + 5, x.shape[1] // 14 + 5)), 14,
                         order=1)[:x.shape[0], :x.shape[1]]
    for _ in range(2600):
        t, d = rng.uniform(0, 2 * math.pi), REACH * math.sqrt(rng.random())
        px, py = CX + math.cos(t) * d, CY + math.sin(t) * d
        draw = rng.random(2)
        if land.spot(land.was_wet, px, py) or \
                draw[0] > (0.12 + 0.8 * float(land.spot(noise, px, py)) ** 2) * \
                min(1.0, 0.15 + (REACH - d) / FADE):
            continue
        sea_far = float(land.spot(sea, px, py))
        if sea_far < 150:
            what = SHELL if draw[1] < 0.42 else STAR if draw[1] < 0.72 else \
                DRIFT if draw[1] < 0.9 else FAILED
            bprop(what, px, py, rng.uniform(75, 150), apart=20, gate=24, dry=10)
        elif height(px, py) < 13:
            if draw[1] < 0.36:
                bprop(FAILED, px, py, rng.uniform(80, 150), apart=30)
            elif draw[1] < 0.72:
                bprop(SHELL, px, py, rng.uniform(70, 170), apart=18, gate=26)
            elif draw[1] < 0.84:
                bprop(DRIFT, px, py, rng.uniform(80, 120), apart=26)
            else:
                put("pebbles", px, py, rng.uniform(70, 110), hue=0, apart=14, gate=24)
        else:
            kind = ("grass", "pebbles", "cactus", "rock", "bush")[int(rng.integers(5))]
            put(kind, px, py, rng.uniform(65, 115), hue=0, apart=26, gate=36)
    # Its beasts: crabs by the pools, turtles on the sand, gulls over the water
    for ox, oy, kind, n in ((-190, 150, "crabs", 2), (110, 232, "crabs", 2), (-30, 208, "crabs", 1),
                            (-330, 170, "turtle", 3), (600, 290, "turtle", 2)):
        for _ in range(n * 3):
            if n and put(kind, *(np.array(at((ox, oy))) + rng.normal(0, 52, 2)),
                         rng.uniform(*((46, 53) if kind == "turtle" else (35, 46))), hue=0, apart=16,
                         dry=8, gate=24):
                n -= 1
    for ox, oy in ((60, 330), (-330, 60), (520, 330)):
        put("birds", *at((ox, oy)), rng.uniform(95, 115), hue=1, apart=0, free=False, gate=0,
            dry=-1)
    print("sand castle: %d props removed, %d laid (%s); trails %s px" % (
        len(props) - len(kept), len(sow.new), ", ".join(
            "%s %d" % (prop_types[t], n) for t, n in enumerate(np.bincount(
                [p[0] for p in sow.new], minlength=len(prop_types))) if n),
        ", ".join("%d" % np.hypot(*np.diff(one, axis=0).T).sum() for one in lines)))
    return land.out(kept + sow.new, lines)


def light(cell, exposure, strongest):
    """Its candles, its paper lanterns and its cabins' lamps on the sand at night"""
    from neon_rooftop import splash_light
    spots = [(CX + math.cos(a) * 150, CY + math.sin(a) * 150, FIRE, 0.42, 4.0)
             for a in np.arange(0, 2 * math.pi, 0.52)]
    spots += [(*at((G["bar"]["x"] + dx, G["bar"]["y"] + dy)), FIRE, 0.7, 4.6)
              for dx, dy in ((0, 0), (-60, -20), (50, 30))]
    towel = G["towel"]
    spots += [(*at((towel["x"] + dx, towel["y"] + dy)), FIRE, 0.42, 3.4)
              for dx in (-84, 0, 84) for dy in (-60, 60)]
    spots += [(*at((p[0], p[1] + 26)), FIRE, 0.36, 2.8) for p in G["cabins"]]
    spots += [(*at((G["ice"]["x"], G["ice"]["y"])), FIRE, 0.5, 3.2)]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's beach: (problems, report)"""
    from boost_pads import height_at
    cell, types, problems = info["cell"], info["propTypes"], []

    def flag(px, py):
        return attrs[int(round(py / cell)), int(round(px / cell))]

    def level(p, z, what, within=0.6):
        got = float(height_at(h, cell, *at(p)))
        if abs(got - z) > within:
            problems.append("sand castle: %s at %.1f, not %.1f" % (what, got, z))

    castle, towel = G["castle"], G["towel"]
    for a in range(0, 360, 30):
        far = castle["ramp"] + castle["half"] + 6
        level((math.cos(math.radians(a)) * far, math.sin(math.radians(a)) * far), LEVEL,
              "the castle's foot (%d deg)" % a, 1.2)
    for dx in range(200, 751, 50):
        level((dx, towel["y"]), LEVEL, "the jump's way (%d)" % dx)
    level((G["shell"]["x"], G["shell"]["y"]), LEVEL, "the shell's mouth")
    level((G["bar"]["x"], G["bar"]["y"]), LEVEL, "the bar")
    for o in G["pools"]:
        if not flag(*at((o["x"], o["y"]))) & A_WATER:
            problems.append("sand castle: a dry tide pool at (%d, %d)" % (o["x"], o["y"]))
    solid = {types.index(k) for k in ("palm", "rock", "boulder", "cactus", "deadtree", "bush",
                                      "log", "roadlight", "oak", "birch")}
    beach = types.index(KIND)

    def on(way, half):
        lo, hi = np.min(way, axis=0) - half, np.max(way, axis=0) + half
        return [(types[p[0]], p[1], p[2]) for p in props if
                (p[0] in solid or (p[0] == beach and p[5] in (PARASOL, BOARD, FAILED))) and
                lo[0] < p[1] < hi[0] and lo[1] < p[2] < hi[1] and _off(way, p[1], p[2]) < half]

    for way, half in runs():
        found = on(way, half)
        if found:
            problems.append("sand castle: in the jump's way: %s" % found[:6])
        for px, py in dense(way, 16.0):
            if flag(px, py) & A_WATER:
                problems.append("sand castle: water in the jump's way (%d, %d)" % (px, py))
                break
    steepest = 0.0
    for n, line in enumerate(trails()):
        way = dense(line, 8.0)
        if any(flag(px, py) & A_WATER for px, py in way):
            problems.append("sand castle: trail %d in the water" % n)
        up = [float(height_at(h, cell, px, py)) for px, py in way]
        steepest = max(steepest, max(abs(b - a) / max(1, math.hypot(*(q - p))) for a, b, p, q in
                                     zip(up, up[3:], way, way[3:])))
        found = on(way, 18)
        if found:
            problems.append("sand castle: on trail %d: %s" % (n, found[:6]))
    if steepest > 0.35:
        problems.append("sand castle: a trail %.0f %% steep" % (steepest * 100))
    for n in (0, 1):
        end = trails()[n][0]
        others = sorted(min(math.hypot(px - end[0], py - end[1]) for px, py in r)
                        for r in info["roads"])
        if others[1] > 45:
            problems.append("sand castle: trail %d joins nothing (%d px)" % (n, others[1]))
    return problems, {"sand castle": "%d beach things, trails %.0f %% at the steepest" % (
        sum(1 for p in props if p[0] == beach), steepest * 100)}
