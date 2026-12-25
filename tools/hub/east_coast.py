"""
The empty east coast peopled: two places, laid after every other one, each with its own random
numbers (SEED + 36000 and SEED + 36100), so that nothing else moves.

- `cargo`, the stranded cargo plane (« Le Pélican posé », 25 800, 10 650) in the jungle between
  the volcano's race and the basalt coast: its yard level, the furrow it ploughed (its east
  trail runs down it), the pond its nose stopped by, the knolls of its lost parcels, its two
  trails (the volcano's road to the north, the basalt coast's to the east), the trees it threw
  down, the beasts that came to look.
- `black`, the Black Coast (26 300, 4 600), under the volcano: the shore repainted in black sand
  (biome `blacksand`, the last of BIOMES), its hot pools, the level ground of its geysers, of its
  lighthouse and of its cabins, its lava veins' beds, its trail (from Roc-Vigie to the north
  coast's trail: a way round the volcano), its organs, stones and beasts.

What stands there (the plane, the arches, the lighthouse, the geysers...) is the game's own:
src/app/engine/hub/eastcoast/, whose cargo-ground.json and black-ground.json are read here too:
one set of numbers.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense

HERE = os.path.dirname(os.path.abspath(__file__))
_DIR = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "eastcoast")


def _read(name):
    with open(os.path.join(_DIR, name), encoding="utf-8") as f:
        return json.load(f)


CARGO, BLACK = _read("cargo-ground.json"), _read("black-ground.json")
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: A trail's half width, its ground smoothed that far then eased back (px)
HALF, SMOOTH, SMOOTH_EDGE = 12, 16.0, 40.0
#: No plant nearer a trail than this (px)
GATE = 30.0
CARGO_WINDOW = (24900, 7650, 27760, 11500)
BLACK_WINDOW = (24100, 2000, 27300, 6900)
#: The black sand: that far inland (px, ± its slow noise), between these y, their ends frayed
SAND_DEEP, SAND_WOBBLE = 330.0, 110.0
#: Fewer points of jungle than this against the black sand: no wood, sand too
SCRAP = 90
SAND_FROM, SAND_TO, SAND_END = 3860, 5950, 170.0
#: Along a vein, the ground made its own that far each side, eased back over (px)
VEIN_BED, VEIN_EASE = 22.0, 26.0
FIRE, EMBER, RED = (255, 184, 104), (255, 110, 40), (255, 70, 50)
LIGHT_PAD = 8


def at(u, v):
    """The plane's own frame (u toward its nose, v to its left) on the map"""
    (cx, cy), (a, b) = CARGO["center"], CARGO["heading"]
    return cx + a * u + b * v, cy + b * u - a * v


def _frame(x, y):
    (cx, cy), (a, b) = CARGO["center"], CARGO["heading"]
    return (x - cx) * a + (y - cy) * b, (x - cx) * b - (y - cy) * a


class _Land:
    """A window of the island's grids, changed then written back"""

    def __init__(self, window, fin, hq, attrs, biomes, shore, cell, unit):
        x0, y0, x1, y1 = window
        self.box, self.cell, self.unit, self.fin = window, cell, unit, fin
        self.win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
        jj, ii = np.mgrid[self.win]
        self.x, self.y = ii * cell + 0.0, jj * cell + 0.0
        self.hq, self.attrs, self.biomes, self.shore = (
            hq.copy(), attrs.copy(), biomes.copy(), shore.copy())
        self.ground = hq[self.win] * unit
        self.flags = attrs[self.win]
        self.was_wet = (self.flags & A_WATER) != 0
        self.h = self.ground.copy()
        self.wet = np.zeros(self.x.shape, bool)

    def trails(self, lines, joins):
        """The ground smoothed along the trails (the others' roads they join keep theirs)"""
        off = np.minimum.reduce([_off(line, self.x, self.y) for line in lines])
        w = np.where(self.was_wet, 0, 1 - _ease((off - SMOOTH) / SMOOTH_EDGE))
        for jx, jy in joins:
            w = w * _ease((np.hypot(self.x - jx, self.y - jy) - 40) / 80)
        soft = ndimage.gaussian_filter(self.ground, 2.6)
        self.h = self.h * (1 - w) + soft * w
        self.off = off

    def level(self, past, top, ease):
        """Level at `top` where `past` < 0, eased back over `ease` px"""
        w = np.where(self.was_wet, 0, 1 - _ease(past / ease))
        self.h = self.h * (1 - w) + top * w

    def pool(self, past, top):
        inside = (past < 0) & ~self.was_wet
        self.h = np.where(inside, top, self.h)
        self.wet |= inside

    def write(self, shore_field, wade_bits):
        x0, y0, x1, y1 = self.box
        x, y, cell, unit, win, fin = self.x, self.y, self.cell, self.unit, self.win, self.fin
        border = np.minimum.reduce([x - x0, y - y0, x1 - x, y1 - y])
        own = (np.abs(self.h - self.ground) > unit / 2) & ~self.was_wet & \
            ((self.flags & (A_ROAD | A_BRIDGE)) == 0) & (border > 3 * cell)
        self.hq[win] = np.where(own, np.round(self.h / unit), self.hq[win]).astype(self.hq.dtype)
        fin["h"][win] = np.where(own, self.h, fin["h"][win])
        wet = self.wet
        fin["water"][win] = fin["water"][win] | wet
        # (shallow everywhere: a kart drives through)
        wade = np.zeros(x.shape, np.uint8)
        deep_in = ndimage.distance_transform_edt(wet) - 0.5
        for n, limit in enumerate((99.0, 2.0, 1.0)):
            wade[wet & (deep_in <= limit)] = n + 1
        for grid in (self.attrs, fin["attrs"]):
            new = np.where(wet, (grid[win] & ~np.uint8(0x0c)) | A_WATER | wade_bits(wade),
                           grid[win])
            grid[win] = new.astype(grid.dtype)
        fin["wade"][win] = np.where(wet, wade, fin["wade"][win])
        local = {key: v[win] for key, v in fin.items()
                 if key in ("water", "deck", "quay", "bridge", "frozen") and
                 isinstance(v, np.ndarray) and v.shape[:2] == self.hq.shape}
        near = ndimage.binary_dilation(wet, iterations=4)
        self.shore[win] = np.where(near, shore_field(local),
                                   self.shore[win]).astype(self.shore.dtype)

    def paint(self, where, biome):
        for grid in (self.biomes, self.fin["biome"]):
            grid[self.win] = np.where(where, biome, grid[self.win]).astype(grid.dtype)

    def spot(self, grid, px, py):
        x0, y0 = self.box[:2]
        j = int(round(py / self.cell)) - y0 // self.cell
        i = int(round(px / self.cell)) - x0 // self.cell
        return grid[min(max(j, 0), grid.shape[0] - 1), min(max(i, 0), grid.shape[1] - 1)]

    def out(self, props, lines):
        return {"hq": self.hq, "attrs": self.attrs, "biomes": self.biomes, "shore": self.shore,
                "props": props, "ways": [([[int(a), int(b)] for a, b in line], HALF, "trail")
                                         for line in lines]}


class _Sower:
    """Props laid one by one where they fit"""

    def __init__(self, land, prop_types, rng, lines, clear, props):
        self.land, self.t, self.rng, self.lines = land, prop_types.index, rng, lines
        self.clear, self.new = clear, []
        # (the challenges' courses stay as clear as they were)
        from scipy.spatial import cKDTree
        from bare_slopes import course_points
        self.course = cKDTree(course_points())
        x0, y0, x1, y1 = land.box
        soft = {prop_types.index(k) for k in ("grass", "flowers", "pebbles", "birds", "fern",
                                              "butterflies", "bush", "parrot")}
        self.soft = soft
        self.taken = {}
        for p in props:
            if p[0] not in soft and x0 < p[1] < x1 and y0 < p[2] < y1:
                self._take(p[1], p[2])
        self.dry = ndimage.distance_transform_edt(~(land.wet | land.was_wet)) * land.cell

    def _take(self, x, y):
        self.taken.setdefault((int(x) // 64, int(y) // 64), []).append((x, y))

    def put(self, kind, x, y, scale, turn=None, hue=None, apart=20.0, gate=GATE, free=True,
            dry=20.0, afloat=False):
        x, y = int(round(x)), int(round(y))
        x0, y0, x1, y1 = self.land.box
        if not (x0 + 60 < x < x1 - 60 and y0 + 60 < y < y1 - 60):
            return False
        water = self.land.spot(self.dry, x, y)
        if (water > 0) if afloat else (water < dry):
            return False
        if self.land.spot(self.land.flags, x, y) & (A_ROAD | A_BRIDGE | A_LAVA):
            return False
        if free and not self.clear(x, y):
            return False
        if self.course.query((x, y))[0] < (30.0 if self.t(kind) in self.soft else 64.0):
            return False
        if gate and min(float(_off(line, x, y)) for line in self.lines) < gate:
            return False
        a, b = x // 64, y // 64
        if apart and any(math.hypot(p - x, q - y) < apart for da in (-1, 0, 1)
                         for db in (-1, 0, 1) for p, q in self.taken.get((a + da, b + db), ())):
            return False
        row = [self.t(kind), x, y, int(round(scale)),
               int(self.rng.integers(360) if turn is None else round(turn)) % 360]
        if hue is not None:
            row.append(int(hue))
        self.new.append(row)
        if apart:
            self._take(x, y)
        return True


# ---- The cargo plane ----

def cargo_lines():
    return [dense(CARGO["north"]), dense(CARGO["east"])]


def _yard(x, y):
    """How far past the plane's level yard (px, < 0: on it)"""
    u, v = _frame(x, y)
    yard, pond = CARGO["yard"], CARGO["pond"]
    past = (np.hypot((u - yard["u"]) / yard["along"], (v - yard["v"]) / yard["across"]) - 1) * \
        yard["across"]
    return np.minimum(past, np.hypot(u - pond["u"], v - pond["v"]) - pond["along"] - 56)


def _pond(x, y):
    pond = CARGO["pond"]
    u, v = _frame(x, y)
    a = math.radians(pond["turn"])
    p = (u - pond["u"]) * math.cos(a) + (v - pond["v"]) * math.sin(a)
    q = (v - pond["v"]) * math.cos(a) - (u - pond["u"]) * math.sin(a)
    turn = np.arctan2(q, p)
    k = 1 + 0.07 * np.sin(3 * turn + 1) + 0.04 * np.sin(5 * turn)
    return (np.hypot(p / pond["along"], q / pond["across"]) / k - 1) * pond["across"]


def cargo(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The plane's land laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(CARGO_WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    lines = cargo_lines()
    land.trails(lines, [CARGO["north"][0], CARGO["east"][-1]])
    level = CARGO["level"]
    # The furrow, deeper and deeper from where it touched down, its banks thrown aside
    furrow = CARGO["furrow"]
    line = dense(furrow["line"], 12.0)
    off = _off(line, x, y)
    end, start = line[0], line[-1]
    fade = _ease(np.hypot(x - start[0], y - start[1]) / 220)
    dug = 1 - _ease((off - furrow["half"]) / 14)
    bank = np.exp(-((off - furrow["half"] - 20) / 11) ** 2)
    land.h = land.h + fade * (bank * furrow["berm"] - dug * furrow["deep"])
    past = _yard(x, y)
    if (land.flags[past < 0] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("cargo plane: WARNING a road or water under it")
    land.level(past, level, CARGO["yard"]["ease"])
    for one in CARGO["parcels"][1:]:
        land.level(np.hypot(x - one["x"], y - one["y"]) - 34, one["level"], 70.0)
    pond = _pond(x, y)
    land.pool(pond, level - CARGO["pond"]["deep"])
    land.write(shore_field, wade_bits)
    knots = rng.uniform(-1, 1, (x.shape[0] // 4 + 4, x.shape[1] // 4 + 4))
    rough = ndimage.zoom(knots, 4, order=3)[:x.shape[0], :x.shape[1]]
    # (the pond's own little beach, under the nose, as far as the wing's landing)
    land.paint((pond < 74 + 30 * rough) & ~land.was_wet, names.index("beach"))

    near_end = tuple(end)
    # (its nose, the crab's hole, the torn engines, the word in pillows; the lying wing, its run-up, its flight: no crown over them)
    bare = [([at(165, 12), at(345, 92)], 56), ([at(290, -20), at(350, -20)], 48),
            ([at(-430, 128), at(190, 128)], 66), ([at(-66, -209), at(66, -209)], 48)]
    bare += [([at(u, v), at(u + 1, v)], 36) for u, v in ((-14, 196), (232, -84))]

    def bare_of(px, py):
        return all(float(_off(way, px, py)) > gap for way, gap in bare)

    def clear(px, py):
        if not bare_of(px, py) or float(_yard(px, py)) < -30 or math.hypot(px - near_end[0], py - near_end[1]) < 60:
            return False
        if any(math.hypot(px - one["x"], py - one["y"]) < 46 for one in CARGO["parcels"]):
            return False
        # (nothing left standing where it slid)
        return float(_off(line, px, py)) > 62

    x0, y0, x1, y1 = CARGO_WINDOW

    def stays(p):
        if not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if not clear(p[1], p[2]):
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or \
            min(float(_off(one, p[1], p[2])) for one in lines) > GATE

    kept = [p for p in props if stays(p)]
    sow = _Sower(land, prop_types, rng, lines, clear, kept)
    put = sow.put
    # The trees it threw down, along the furrow, away from its way
    for k in range(0, len(line) - 1):
        way = line[k + 1] - line[k]
        way = way / max(np.hypot(*way), 1e-9)
        for s in (-1, 1):
            if rng.random() < 0.72:
                d = rng.uniform(56, 104)
                px, py = line[k] + np.array([way[1], -way[0]]) * s * d
                put("log", px, py, rng.uniform(95, 150),
                    turn=math.degrees(math.atan2(-way[1], way[0])) + s * rng.uniform(10, 55), hue=1,
                    apart=17, gate=44, free=False)
            if rng.random() < 0.5:
                d = rng.uniform(70, 150)
                px, py = line[k] + np.array([way[1], -way[0]]) * s * d
                put(("deadtree", "undergrowth", "bush")[int(rng.integers(3))], px, py,
                    rng.uniform(60, 105), hue=1, apart=18, gate=44)
    # The great trees round the yard: a broken ring, thicker to the south
    for _ in range(170):
        a, r = rng.uniform(0, 2 * math.pi), 1.05 + 0.75 * rng.beta(1.2, 2.4)
        px, py = at(-30 + math.cos(a) * 420 * r, 10 + math.sin(a) * 290 * r)
        for _ in range(int(rng.integers(1, 4))):
            put("jungletree", px + rng.normal(0, 38), py + rng.normal(0, 38), rng.uniform(95, 165),
                apart=34, gate=38)
    # The pond's edge: palms, reeds, lilies, its flamingos, its sleepy crocodile
    cx, cy = at(CARGO["pond"]["u"], CARGO["pond"]["v"])
    for _ in range(34):
        a, r = rng.uniform(0, 2 * math.pi), rng.uniform(1.5, 2.3)
        px, py = cx + math.cos(a) * 78 * r, cy + math.sin(a) * 74 * r
        if bare_of(px, py):
            put("palm", px, py, rng.uniform(85, 140), apart=26, free=float(_yard(px, py)) > -40)
    for _ in range(80):
        a = rng.uniform(-0.6, 2.6)
        px, py = cx + math.cos(a) * rng.uniform(60, 110), cy + math.sin(a) * rng.uniform(50, 100)
        put("reeds", px, py, rng.uniform(65, 110), hue=rng.integers(3), apart=9, free=False, dry=1)
    for _ in range(12):
        put("lilypads", cx + rng.normal(0, 40), cy + rng.normal(0, 30), rng.uniform(75, 115),
            hue=rng.integers(3), apart=24, free=False, afloat=True)
    for dx, dy in ((-52, 12), (-40, 26), (-60, 30)):
        put("flamingo", cx + dx, cy + dy, 34, hue=0, apart=0, free=False, afloat=True)
    put("crocodile", cx - 84, cy + 52, 50, turn=40, hue=0, apart=0, free=False, dry=0)
    # What came to look, what fell out along the way
    for _ in range(9):
        a, r = rng.uniform(0, 2 * math.pi), rng.uniform(1.0, 1.5)
        px, py = at(-30 + math.cos(a) * 400 * r, 10 + math.sin(a) * 270 * r)
        put(("monkey", "parrot", "parrot")[int(rng.integers(3))], px, py, rng.uniform(85, 118),
            hue=rng.integers(3), apart=16)
    for _ in range(16):
        k = int(rng.integers(len(lines[1])))
        put(("crate", "barrel", "crate")[int(rng.integers(3))],
            *(lines[1][k] + rng.normal(0, 70, 2)), rng.uniform(55, 85), hue=0, apart=20, gate=36,
            free=False)
    for _ in range(46):
        k, way = int(rng.integers(2)), None
        line_ = lines[k]
        px, py = line_[int(rng.integers(len(line_)))] + rng.normal(0, 130, 2)
        kind = ("flowers", "fern", "butterflies", "pebbles", "bamboo")[int(rng.integers(5))]
        for _ in range(1 if kind == "butterflies" else int(rng.integers(3, 8))):
            put(kind, px + rng.normal(0, 26), py + rng.normal(0, 26),
                rng.uniform(50, 64) if kind == "butterflies" else rng.uniform(80, 135),
                hue=rng.integers(3) if kind == "butterflies" else 0, apart=12)
    put("birds", *at(120, -60), 105, hue=1, apart=0, free=False, gate=0)
    print("cargo plane: %d props removed, %d laid; its trails %s px" % (
        len(props) - len(kept), len(sow.new),
        ", ".join("%d" % np.hypot(*np.diff(one, axis=0).T).sum() for one in lines)))
    return land.out(kept + sow.new, lines)


def cargo_light(cell, exposure, strongest):
    """Its fires, its flares and its hold's lamps on the ground at night"""
    from neon_rooftop import splash_light
    spots = [(*at(48, -112), FIRE, 0.7, 3.6), (*at(106, 0), FIRE, 0.45, 3.0),
             (*at(-122, -3), FIRE, 0.4, 2.6), (*at(-300, -42), FIRE, 0.45, 3.2),
             (*at(0, 0), FIRE, 0.4, 2.4), (*at(-60, 0), FIRE, 0.4, 2.4),
             (*at(-90, -150), RED, 0.4, 5.0)]
    spots += [(x, y, RED, 0.45, 3.0) for x, y, _ in CARGO["flares"]]
    spots += [(one["x"], one["y"], FIRE, 0.4, 2.4) for one in CARGO["parcels"]]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


# ---- The Black Coast ----

def black_line():
    return dense(BLACK["trail"])


def black(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed, shore_field,
          wade_bits):
    """The Black Coast laid: {hq, attrs, biomes, shore, props, ways}"""
    rng = np.random.default_rng(seed)
    land = _Land(BLACK_WINDOW, fin, hq, attrs, biomes, shore, cell, unit)
    x, y = land.x, land.y
    line = black_line()
    land.trails([line], [BLACK["trail"][0], BLACK["trail"][-1]])
    # The veins' beds: the ground made theirs along them
    veins = np.full(x.shape, 1e9)
    for vein in BLACK["veins"]:
        best, top = np.full(x.shape, 1e9), np.zeros(x.shape)
        for (ax, ay, az), (bx, by, bz) in zip(vein, vein[1:]):
            dx, dy = bx - ax, by - ay
            t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
            d = np.hypot(ax + dx * t - x, ay + dy * t - y)
            top = np.where(d < best, az + (bz - az) * t, top)
            best = np.minimum(best, d)
        land.level(best - VEIN_BED, top, VEIN_EASE)
        veins = np.minimum(veins, best)
    light = BLACK["light"]
    pads = [(light["x"], light["y"], light["r"], light["level"], 50.0)]
    pads += [(g["x"], g["y"], g["r"], g["level"], 60.0) for g in BLACK["geysers"]]
    pads += [(hx, hy, 24, z, 40.0) for hx, hy, z in BLACK["huts"]]
    for cx, cy, r, top, ease in pads:
        land.level(np.hypot(x - cx, y - cy) - r, top, ease)
    for px, py, rx, ry, turn, top in BLACK["pools"]:
        a = math.radians(turn)
        u = (x - px) * math.cos(a) + (y - py) * math.sin(a)
        v = (y - py) * math.cos(a) - (x - px) * math.sin(a)
        past = (np.hypot(u / rx, v / ry) - 1) * min(rx, ry)
        land.level(past - 14, top + 1.6, 34.0)
        land.pool(past, top)
    land.write(shore_field, wade_bits)
    # The black sand, its ends and its inland edge frayed
    knots = rng.uniform(-1, 1, (x.shape[0] // 6 + 5, x.shape[1] // 6 + 5))
    rough = ndimage.zoom(knots, 6, order=3)[:x.shape[0], :x.shape[1]]
    sea = names.index("sea")
    was = biomes[land.win]
    inland = ndimage.distance_transform_edt(was != sea) * cell
    deep = (SAND_DEEP + SAND_WOBBLE * rough) * np.clip(
        np.minimum(y - SAND_FROM, SAND_TO - y) / SAND_END + rough * 0.5, 0, 1) ** 0.5
    sand = (inland < deep) & np.isin(was, [names.index(k) for k in (
        "beach", "jungle", "volcano", "wasteland", "rock")]) & (land.ground < 95)
    sand = ndimage.binary_opening(sand, iterations=1)
    # (a scrap of jungle left in the middle of it: sand too)
    wood, _ = ndimage.label((was == names.index("jungle")) & ~sand)
    size = np.bincount(wood.ravel())
    by = np.isin(wood, np.unique(wood[ndimage.binary_dilation(sand)]))
    sand |= (wood > 0) & by & (size[wood] < SCRAP)
    land.paint(sand, names.index("blacksand"))
    gone = {prop_types.index(k) for k in (
        "jungletree", "palm", "bush", "fern", "grass", "flowers", "reed", "reeds", "log",
        "mushroom", "parrot", "monkey", "butterflies", "bamboo", "rock", "lizard") if k in prop_types}
    organ = BLACK["organ"]
    keep_off = [(light["x"], light["y"], 74), (organ["x"], organ["y"], organ["r"] + 26)] + \
        [(g["x"], g["y"], 60) for g in BLACK["geysers"]] + \
        [(p[0], p[1], max(p[2], p[3]) + 14) for p in BLACK["pools"]] + \
        [(hx, hy, 34) for hx, hy, _ in BLACK["huts"]] + \
        [(a["x"], a["y"], 70) for a in BLACK["arches"]] + [(26400, 4790, 34)]
    #: (the geyser's flight to the organ stays clear)
    flight = [(BLACK["geysers"][0]["x"], BLACK["geysers"][0]["y"]), (organ["x"], organ["y"])]

    def clear(px, py):
        return all(math.hypot(px - cx, py - cy) > r for cx, cy, r in keep_off) and \
            float(_off(flight, px, py)) > 46

    x0, y0, x1, y1 = BLACK_WINDOW

    def stays(p):
        if not (x0 < p[1] < x1 and y0 < p[2] < y1):
            return True
        if land.spot(sand, p[1], p[2]) and (p[0] in gone or not clear(p[1], p[2])):
            return False
        return land.spot(land.off, p[1], p[2]) > 60 or float(_off(line, p[1], p[2])) > GATE

    kept = [p for p in props if stays(p)]
    sow = _Sower(land, prop_types, rng, [line], clear, kept)
    put, B = sow.put, "basaltprop"
    ORGAN, STUMPS, TUFT, LICHEN, NETS = 1, 2, 8, 16, 32
    spots = np.argwhere(sand)

    def anywhere():
        j, i = spots[int(rng.integers(len(spots)))]
        return x0 // cell * cell + i * cell, y0 // cell * cell + j * cell

    # The organs: curtains of columns in broken rows, some great, some worn
    for _ in range(26):
        px, py = anywhere()
        a, big = rng.uniform(0, math.pi), rng.uniform(0.7, 1.35)
        for k in range(int(rng.integers(3, 11))):
            a += rng.normal(0, 0.22)
            px, py = px + math.cos(a) * 19 * big, py + math.sin(a) * 19 * big
            if rng.random() < 0.16:
                continue
            tall = rng.uniform(80, 190) * big
            put(B, px, py, tall, hue=ORGAN, apart=15 * big, gate=40)
            if rng.random() < 0.5:
                put(B, px + rng.normal(0, 16), py + rng.normal(0, 16), rng.uniform(70, 125),
                    hue=STUMPS, apart=11, gate=34)
    # The stones: black pebbles in drifts, lichens, worn columns, driftwood on the shore
    for _ in range(90):
        px, py = anywhere()
        for _ in range(int(rng.integers(2, 8))):
            put("pebbles", px + rng.normal(0, 22), py + rng.normal(0, 22), rng.uniform(70, 140),
                hue=2, apart=11, gate=16)
    for kind, count, (s0, s1), hue in ((B, 60, (70, 130), LICHEN), (B, 46, (80, 140), STUMPS),
                                       (B, 60, (75, 120), TUFT), ("rock", 34, (45, 110), 0),
                                       ("deadwood", 26, (80, 120), 2), ("deadtree", 16, (60, 100), 0)):
        for _ in range(count):
            put(kind, *anywhere(), rng.uniform(s0, s1), hue=hue, apart=17, gate=32)
    # The rest of its trail, north and south of the black sand: something every few hundred px
    for k in range(4, len(line) - 4, 7):
        if land.spot(sand, *line[k]):
            continue
        px, py = line[k] + rng.normal(0, 62, 2)
        kind, hue, n = [("pebbles", 2, 5), (B, STUMPS, 3), ("deadwood", 0, 2), (B, TUFT, 4),
                        ("rock", 0, 3)][int(rng.integers(5))]
        for _ in range(n):
            put(kind, px + rng.normal(0, 24), py + rng.normal(0, 24), rng.uniform(70, 125), hue=hue,
                apart=13)
    # The fishermen's cabins, face to the sea, their nets, their crates
    from trails import facing
    for n, (hx, hy, _) in enumerate(BLACK["huts"]):
        put("fishhut", hx, hy, (112, 104, 118)[n], turn=facing(60, (-18, 6, 22)[n]), apart=0,
            free=False, gate=0)
        for dx, dy, turn in ((26, -34, 80), (30, 30, 110))[:1 + n % 2]:
            put(B, hx + dx, hy + dy, 105, turn=turn, hue=NETS, apart=0, free=False)
        for dx, dy, kind in ((-20, 22, "crate"), (-24, 14, "barrel"), (22, 20, "barrel"))[n % 2:]:
            put(kind, hx + dx, hy + dy, rng.uniform(52, 66), hue=0, apart=0, free=False)
    # The beasts: puffins in small crowds by the water, seals, crabs, salamanders by the lava
    shore_d = ndimage.distance_transform_edt(~(land.was_wet | land.wet)) * cell
    low = np.argwhere(sand & (shore_d > 24) & (shore_d < 120))

    def beach():
        j, i = low[int(rng.integers(len(low)))]
        return x0 // cell * cell + i * cell, y0 // cell * cell + j * cell

    inner = ndimage.binary_erosion(sand)

    def home(kind, px, py, scale, **more):
        if land.spot(inner, px, py):
            put(kind, px, py, scale, **more)

    for _ in range(9):
        px, py = beach()
        for _ in range(int(rng.integers(1, 4))):
            home("puffin", px + rng.normal(0, 26), py + rng.normal(0, 26), rng.uniform(80, 94),
                 hue=0, apart=15)
    for px, py in ((26548, 4674), (26570, 4690), (26500, 4672)):
        put("puffin", px, py, 88, hue=0, apart=0, free=False)
    for _ in range(7):
        home("seal", *beach(), rng.uniform(86, 100), hue=rng.integers(2), apart=40)
    for _ in range(12):
        put("crabs", *beach(), rng.uniform(80, 100), hue=rng.integers(3), apart=26)
    for n in range(14):
        vein = BLACK["veins"][n % len(BLACK["veins"])]
        px, py, _ = vein[int(rng.integers(len(vein)))]
        home("salamander", px + rng.choice((-1, 1)) * 16, py + rng.choice((-1, 1)) * 12,
             rng.uniform(80, 100), hue=0, apart=10)
    for px, py in ((26560, 4640), (26180, 4330), (26640, 5240), (26560, 5640), (25960, 4060)):
        put("birds", px, py, rng.uniform(95, 120), hue=0, apart=0, free=False, gate=0)
    print("black coast: %d points of black sand, %d of hot water, %d props removed, %d laid; its "
          "trail %d px" % (sand.sum(), land.wet.sum(), len(props) - len(kept), len(sow.new),
                           np.hypot(*np.diff(line, axis=0).T).sum()))
    return land.out(kept + sow.new, [line])


def black_light(cell, exposure, strongest):
    """Its veins, its lantern, its cabins on the ground at night"""
    from neon_rooftop import splash_light
    spots = [(x, y, EMBER, 0.42, 1.7) for vein in BLACK["veins"] for x, y, _ in vein]
    spots += [(a["x"], a["y"], EMBER, 0.4, 3.0) for a in BLACK["arches"]]
    spots += [(BLACK["light"]["x"], BLACK["light"]["y"], EMBER, 0.7, 6.0)]
    spots += [(x + 14, y, FIRE, 0.5, 2.8) for x, y, _ in BLACK["huts"]]
    spots += [(p[0], p[1], (120, 220, 255), 0.35, 2.6) for p in BLACK["pools"]]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


# ---- The checks ----

def check(info, h, attrs, biomes, props):
    """An exported island's two places: (problems, report)"""
    from boost_pads import height_at
    cell, types, problems = info["cell"], info["propTypes"], []

    def top(x, y):
        return float(height_at(h, cell, x, y))

    def flag(x, y):
        return attrs[int(round(y / cell)), int(round(x / cell))]

    level = CARGO["level"]
    for u, v in ((-300, -40), (-200, 0), (-95, 30), (0, 0), (95, 0), (0, 130), (-90, -150), (60, -110),
                 (150, 130)):
        if abs(top(*at(u, v)) - level) > 0.4:
            problems.append("cargo plane: not level at (%d, %d): %.1f" % (u, v, top(*at(u, v))))
    if not flag(*at(CARGO["pond"]["u"], CARGO["pond"]["v"])) & A_WATER:
        problems.append("cargo plane: no pond")
    for g in BLACK["geysers"] + [BLACK["light"]]:
        if abs(top(g["x"], g["y"]) - g["level"]) > 0.6:
            problems.append("black coast: not level at (%d, %d): %.1f" % (
                g["x"], g["y"], top(g["x"], g["y"])))
    for x, y, *_ in BLACK["pools"]:
        if not flag(x, y) & A_WATER:
            problems.append("black coast: no pool at (%d, %d)" % (x, y))
    apart = max(abs(top(x, y) - z) for vein in BLACK["veins"] for x, y, z in vein)
    if apart > 1.6:
        problems.append("black coast: a vein %.1f px off its ground" % apart)
    names = [b["id"] for b in info["biomes"]]
    sand = int((biomes == names.index("blacksand")).sum())
    if sand < 1500:
        problems.append("black coast: %d points of black sand only" % sand)
    solid = {types.index(k) for k in ("jungletree", "palm", "rock", "boulder", "log", "crate",
                                      "barrel", "deadtree", "bamboo", "deadwood", "fishhut")}
    big = types.index("basaltprop")
    steepest = {}
    for name, line, ends in (("north trail", CARGO["north"], (0,)), ("east trail", CARGO["east"], (1,)),
                             ("black trail", BLACK["trail"], (0, 1))):
        way = dense(line, 8.0)
        if any(flag(x, y) & A_WATER for x, y in way):
            problems.append("east coast: the %s in the water" % name)
        up = [top(x, y) for x, y in way]
        steepest[name] = max(abs(b - a) / max(1, math.hypot(*(q - p)))
                             for a, b, p, q in zip(up, up[3:], way, way[3:]))
        if steepest[name] > 0.4:
            problems.append("east coast: the %s %.0f %% steep" % (name, steepest[name] * 100))
        x0, y0 = way.min(axis=0) - 40
        x1, y1 = way.max(axis=0) + 40
        on = [(types[p[0]], p[1], p[2]) for p in props
              if (p[0] in solid or p[0] == big and p[5] in (1, 2)) and
              x0 < p[1] < x1 and y0 < p[2] < y1 and _off(way, p[1], p[2]) < 18]
        if on:
            problems.append("east coast: on the %s: %s" % (name, on[:6]))
        for end in ends:
            ex, ey = line[-end]
            others = sorted(min(math.hypot(px - ex, py - ey) for px, py in r) for r in info["roads"])
            if others[1] > 45:
                problems.append("east coast: the %s joins nothing (%d px)" % (name, others[1]))
    return problems, {"east coast": "%d points of black sand, trails %s" % (sand, ", ".join(
        "%s %.0f %%" % (n, k * 100) for n, k in steepest.items()))}
