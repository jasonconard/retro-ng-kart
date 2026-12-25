"""
« Le Relais des Quatre Vents », in the empty land west of the island's central crossroads
(16 056, 10 650), between the forest's road and the village's, which everyone drives past. Laid
here:

- its level ground (relay-ground.json, read by the game too: one set of numbers), eased into the
  forest's floor, never within ROAD_CLEAR px of the roads' own ground: they are not touched;
- its three lanes: two from the village's road (in by one, out by the other), one from the
  forest's: a way through, not a dead end;
- the parked cars, vans and the bus in the car park's bays (`homeprop`, `tourplace`);
- the four lands that meet there, over 900 px, in uneven groups, never past x = 14 720: groves
  and mushrooms to the north, two fields, hay, herds and fences to the west, ferns and boulders
  to the east, dead trees, bones, cactus and rocks to the south-east; their animals;
- its light at night (light()).

The great signpost, the inn, the service station, the garage, the winds and their gardens are the
game's own: src/app/engine/hub/relay/ (relay.spec.ts compares them with the exported ground). Its
own random numbers (SEED + 39000), after every other place and trail: nothing else moves.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "relay",
                       "relay-ground.json"), encoding="utf-8") as _f:
    GROUND = json.load(_f)
X, Y, TURN, LEVEL = GROUND["x"], GROUND["y"], GROUND["turn"], GROUND["level"]
FLAT, HALF = GROUND["flat"], GROUND["half"]
COS, SIN = math.cos(TURN), math.sin(TURN)


def on_map(u, v):
    """The relay's frame (u along the village's road, eastward; v to the north) on the map"""
    return X + u * COS - v * SIN, Y - u * SIN - v * COS


def in_frame(x, y):
    dx, dy = x - X, y - Y
    return dx * COS - dy * SIN, -(dx * SIN + dy * COS)


LANES = [[tuple(lane["join"])] + [on_map(u, v) for u, v in lane["way"]]
         for lane in GROUND["lanes"]]
#: The roads' ground is theirs: the level ground's share over so many px from their edge
ROAD_CLEAR, ROAD_EASE = 6.0, 40.0
SMOOTH, SMOOTH_EDGE = 5.0, 40.0
GATE = 24.0
WINDOW = (14720, 9560, 16840, 11520)
#: As far as its lands are dressed (px), from (15 640, 10 540)
REACH, MIDDLE = 900.0, (15640, 10540)
#: The fields: x, y, half sizes, turn (radians), croprow's variant (None: a paddock)
FIELDS = [(15110, 11085, 104, 58, 0.24, 1), (14866, 11172, 70, 74, 0.24, 2),
          (15005, 10828, 86, 52, 0.24, 0), (15390, 11060, 92, 62, -0.06, None),
          (15120, 10440, 78, 54, 0.4, None)]
#: The Old Tree, drawn by the game (oldtree/old-tree.ts): nothing changes round it (px)
OLD_TREE, TREE_CLEAR = (14880, 10624), 150
#: The car park's bays (frame): u, v, heading (degrees, the frame's), what stands there
CARS, VAN, BUS = (64, 128, 256), 512, 8
PARKED = [(-287, 6, 0, 64), (-287, -14, 0, VAN), (-287, -34, 180, 128), (-287, -74, 0, 256),
          (-252, 26, 180, VAN), (-252, 6, 180, 256), (-252, -54, 0, 64), (-252, -74, 180, VAN)]
COACH = (-270, 66, 4)
#: What would hide the relay from the roads
TALL = ("oak", "birch", "pine", "glowgiant", "glowtall", "mushroom", "deadtree", "boulder")
#: No road's light there (px: x0, y0, x1, y1)
UNLIT = [(15190, 10330, 15700, 10760)]
WARM, NEON, TEAL = (255, 206, 128), (255, 120, 150), (110, 230, 230)
#: The lights: u, v, sRGB, strength, spread (cells)
LIGHTS = [(0, 0, WARM, 0.8, 5.0), (-118, -168, TEAL, 0.9, 3.6), (-60, -222, NEON, 0.6, 3.0),
          (104, -140, WARM, 0.8, 3.6), (70, -140, WARM, 0.4, 2.4), (-272, -118, WARM, 0.6, 2.6),
          (-270, -30, WARM, 0.35, 3.4), (60, 178, WARM, 0.25, 2.4)] + [
    (GROUND["gardens"] * a, GROUND["gardens"] * b, c, 0.45, 3.2)
    for a, b, c in ((1, 0, (150, 235, 150)), (0, 1, (190, 150, 255)), (-1, 0, WARM),
                    (0, -1, (255, 190, 110)))]
LIGHT_PAD = 8
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def past_flat(x, y):
    """How far past the level ground (a rounded rectangle; < 0: on it)"""
    u, v = in_frame(x, y)
    c = FLAT["corner"]
    du = np.abs(u - (FLAT["u0"] + FLAT["u1"]) / 2) - (FLAT["u1"] - FLAT["u0"]) / 2 + c
    dv = np.abs(v - (FLAT["v0"] + FLAT["v1"]) / 2) - (FLAT["v1"] - FLAT["v0"]) / 2 + c
    return np.hypot(np.maximum(du, 0), np.maximum(dv, 0)) + np.minimum(np.maximum(du, dv), 0) - c


def _off_field(field, x, y):
    fx, fy, a, b, turn, _ = field
    c, s = math.cos(turn), math.sin(turn)
    p = np.abs((x - fx) * c - (y - fy) * s) - a
    q = np.abs((x - fx) * s + (y - fy) * c) - b
    return np.hypot(np.maximum(p, 0), np.maximum(q, 0)) + np.minimum(np.maximum(p, q), 0)


def build(fin, hq, attrs, biomes, props, prop_types, names, cell, unit, seed, roads, halves):
    """The relay's ground laid: {hq, biomes, props, ways: [(points, half, look)]}"""
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = WINDOW
    win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, biomes = hq.copy(), biomes.copy()
    ground = hq[win] * unit
    flags = attrs[win]
    # (the forest's road cuts a corner of it: `free` leaves the roads as they are)
    under = (past_flat(x, y) < 0) & ((flags & (A_WATER | A_BRIDGE | A_LAVA)) > 0)
    if under.any():
        print("wind relay: WARNING water or a bridge under it, %d cells, first at %d, %d" % (
            under.sum(), x[under][0], y[under][0]))
    lines = [dense(points, 16.0) for points in LANES]
    # The roads there, off their edge
    near = [(np.asarray(r, float), half) for r, half in zip(roads, halves)
            if half >= 20 and any(x0 - 80 < p[0] < x1 + 80 and y0 - 80 < p[1] < y1 + 80 for p in r)]
    road = np.minimum.reduce([_off(line, x, y) - half for line, half in near])
    free = _ease((road - ROAD_CLEAR) / ROAD_EASE)
    lane = np.minimum.reduce([_off(line, x, y) for line in lines]) - HALF
    # The level ground, then the lanes smoothed from it to the roads
    w = (1 - _ease(past_flat(x, y) / FLAT["ease"])) * free
    h = ground * (1 - w) + LEVEL * w
    soft = ndimage.gaussian_filter(h, 2.2)
    w = (1 - _ease((lane - SMOOTH) / SMOOTH_EDGE)) * _ease(past_flat(x, y) / 30) * \
        _ease((road - 2) / 30)
    h = h * (1 - w) + soft * w
    border = np.minimum.reduce([x - x0, y - y0, x1 - x, y1 - y])
    own = (np.abs(h - ground) > unit / 2) & \
        ((flags & (A_ROAD | A_BRIDGE | A_WATER | A_LAVA)) == 0) & (border > 3 * cell) & (road > 0)
    hq[win] = np.where(own, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own, h, fin["h"][win])
    # The village's meadow comes up to it, ragged
    rough = ndimage.zoom(rng.uniform(-1, 1, (x.shape[0] // 5 + 5, x.shape[1] // 5 + 5)), 5,
                         order=3)[:x.shape[0], :x.shape[1]]
    u, _ = in_frame(x, y)
    grass = past_flat(x, y) + 46 * rough < np.where(u < -100, 70, 10)
    for grid in (biomes, fin["biome"]):
        grid[win] = np.where(grass, names.index("meadow"), grid[win]).astype(grid.dtype)

    def clear(px, py, more=0.0):
        """Off the relay, its lanes"""
        return float(past_flat(px, py)) > 6 + more and \
            min(float(_off(line, px, py)) for line in lines) > GATE + more

    def screens(px, py):
        """Tall, between the relay and the roads: it would hide the signs from who drives by"""
        a, b = in_frame(px, py)
        return float(past_flat(px, py)) < 320 and ((b < -120 and -330 < a < 260) or a > 200) and \
            -300 < b < 330

    in_window = [x0 < p[1] < x1 and y0 < p[2] < y1 for p in props]
    # (the crossroads' own signposts stay; so does what stands off its ground and its fields)
    kept = [p for p, inside in zip(props, in_window) if not inside or _by_tree(p[1], p[2]) or (
        clear(p[1], p[2]) and not (prop_types[p[0]] in TALL and screens(p[1], p[2])) and min(float(_off_field(f, p[1], p[2])) for f in FIELDS) > 14)]
    final = hq[win] * unit
    steep = np.hypot(*np.gradient(final, cell))
    spot = (lambda px, py: (min(x.shape[0] - 1, max(0, int(round(py / cell)) - y0 // cell)),
                            min(x.shape[1] - 1, max(0, int(round(px / cell)) - x0 // cell))))
    out = _dress(prop_types, kept, rng, clear, screens,
                 lambda px, py: min(float(_off(line, px, py)) - half for line, half in near),
                 lambda px, py: float(steep[spot(px, py)]))
    print("wind relay: level at %.0f px, %d props removed, %d laid; its lanes %s px" % (
        LEVEL, len(props) - len(kept), len(out),
        ", ".join("%d" % np.hypot(*np.diff(line, axis=0).T).sum() for line in lines)))
    return {"hq": hq, "biomes": biomes, "props": kept + out,
            "ways": [([[int(round(a)), int(round(b))] for a, b in line], HALF, "stone")
                     for line in lines]}


def _by_tree(x, y):
    return math.hypot(x - OLD_TREE[0], y - OLD_TREE[1]) < TREE_CLEAR


def _dress(prop_types, props, rng, clear, screens, road, steep):
    """The car park, then the four lands round it, never evenly"""
    t = prop_types.index
    out = []
    x0, y0, x1, y1 = WINDOW
    solid = [(p[1], p[2]) for p in props if x0 - 60 < p[1] < x1 + 60 and y0 - 60 < p[2] < y1 + 60
             and prop_types[p[0]] not in ("flowers", "grass", "pebbles", "butterflies", "birds")]
    degrees = math.degrees(TURN)

    def lay(kind, x, y, scale, turn, hue=None):
        out.append([t(kind), int(round(x)), int(round(y)), int(round(scale)),
                    int(round(turn)) % 360] + ([] if hue is None else [int(hue)]))

    def put(kind, x, y, scale, turn=None, hue=None, apart=20.0, gate=0.0, slope=0.45, by=16.0):
        if not (x0 < x < x1 and y0 < y < y1) or \
                math.hypot(x - MIDDLE[0], y - MIDDLE[1]) > REACH or not clear(x, y, gate):
            return False
        if _by_tree(x, y) or (kind in TALL and screens(x, y)) or road(x, y) < by or steep(x, y) > slope or \
                min(float(_off_field(f, x, y)) for f in FIELDS) < 12:
            return False
        if apart and any(abs(a - x) < apart and math.hypot(a - x, b - y) < apart
                         for a, b in solid):
            return False
        lay(kind, x, y, scale, rng.integers(360) if turn is None else turn, hue)
        if apart:
            solid.append((x, y))
        return True

    for u, v, turn, hue in PARKED:
        lay("homeprop", *on_map(u, v), 100, turn + degrees, hue)
    lay("tourplace", *on_map(*COACH[:2]), 78, COACH[2] + degrees, BUS)

    # The fields: their rows, the paddocks' herds, a fence round all with a gate
    for n, (fx, fy, a, b, turn, crop) in enumerate(FIELDS):
        c, s = math.cos(turn), math.sin(turn)

        def at(p, q):
            return fx + p * c + q * s, fy - p * s + q * c
        if crop is not None:
            q = -b + 10
            while q < b - 6:
                p = -a + 12 + rng.uniform(0, 6)
                while p < a - 8:
                    if rng.uniform() > 0.05:
                        lay("croprow", *at(p, q), rng.uniform(62, 80), math.degrees(turn), crop)
                    p += 15.5
                q += 13
            lay("potager", *at(rng.uniform(-30, 30), b - 4), 88, math.degrees(turn), 2)
        else:
            for _ in range(int(rng.integers(5, 8))):
                p, q = rng.uniform(-a + 16, a - 16), rng.uniform(-b + 16, b - 16)
                lay("livestock", *at(p, q), rng.uniform(92, 106), rng.integers(360),
                    (1, 1, 2)[int(rng.integers(3))] if n == 3 else 0)
        step = 16.6
        for side, (long, off, more) in enumerate(((a, b, 0), (b, a, 90), (a, -b, 0), (b, -a, 90))):
            count = int(2 * long // step)
            gap = int(rng.integers(2, count - 3))
            for k in range(count):
                if side == n % 4 and k in (gap, gap + 1):
                    continue
                along = -long + (k + 0.5) * 2 * long / count
                x, y = at(along, off) if more == 0 else at(off, along)
                if road(x, y) > 14 and clear(x, y, -6):
                    lay("fence", x, y, 72, math.degrees(turn) + more)
    # The hay, in rows that bend, by the fields
    for hx, hy in ((15250, 11150), (15010, 11240), (15020, 10715), (15240, 10560), (15280, 10990),
                   (14830, 11020), (15130, 10330)):
        a, bend = rng.uniform(0, 2 * math.pi), rng.uniform(-0.3, 0.3)
        for _ in range(int(rng.integers(2, 6))):
            put("haystack", hx, hy, rng.uniform(85, 124), apart=21)
            step = rng.uniform(26, 44)
            hx, hy, a = hx + math.cos(a) * step, hy + math.sin(a) * step, a + bend

    def around(cx, cy, wide):
        a, r = rng.uniform(0, 2 * math.pi), wide * math.sqrt(rng.uniform())
        return cx + math.cos(a) * r, cy + math.sin(a) * r

    def somewhere(box):
        return rng.uniform(box[0], box[2]), rng.uniform(box[1], box[3])

    # North: thick groves, the forest's great mushrooms in rings and families
    north = (14760, 9640, 16500, 10480)
    for _ in range(30):
        cx, cy = somewhere(north)
        wide = rng.uniform(26, 88)
        lead = ("oak", "oak", "birch", "pine")[int(rng.integers(4))]
        for _ in range(int(rng.integers(3, 11))):
            put(lead if rng.uniform() < 0.72 else "oak", *around(cx, cy, wide),
                rng.uniform(82, 150), apart=24)
        for _ in range(int(rng.integers(4, 11))):
            put(("bush", "fern", "fern")[int(rng.integers(3))], *around(cx, cy, wide * 1.4),
                rng.uniform(70, 125), apart=12)
    for _ in range(24):
        cx, cy = somewhere((14900, 9680, 16250, 10420))
        hue = int(rng.integers(1, 7))
        if rng.uniform() < 0.6:
            put("glowgiant" if rng.uniform() < 0.5 else "glowtall", cx, cy, rng.uniform(88, 135),
                hue=hue, apart=26, by=26)
        for _ in range(int(rng.integers(3, 9))):
            put(("mushroom", "glowshroom", "glowcluster")[int(rng.integers(3))],
                *around(cx, cy, 46), rng.uniform(62, 128), hue=hue, apart=11, by=12)
    # (a ring of them at the relay's own edge, round the north's garden)
    for a in np.linspace(-0.9, 0.9, 9):
        gx, gy = on_map(math.sin(a) * 74, GROUND["gardens"] + math.cos(a) * 82)
        put(("mushroom", "glowtall", "glowcluster")[int(rng.integers(3))], gx, gy,
            rng.uniform(80, 130), hue=int(rng.integers(1, 7)), apart=11, gate=-4)
    # West: lone oaks, bushes along the fences, flowering patches
    west = (14760, 10250, 15480, 11440)
    for _ in range(18):
        cx, cy = somewhere(west)
        for _ in range(int(rng.integers(1, 5))):
            put("oak" if rng.uniform() < 0.6 else "birch", *around(cx, cy, 48),
                rng.uniform(85, 145), apart=26)
        for _ in range(int(rng.integers(2, 8))):
            put("bush", *around(cx, cy, 74), rng.uniform(66, 118), apart=13)
    for _ in range(34):
        cx, cy = somewhere((14760, 10250, 15900, 11440))
        wide = rng.uniform(22, 70)
        for _ in range(int(rng.integers(5, 18))):
            put("flowers", *around(cx, cy, wide), rng.uniform(78, 138), apart=0, by=6, gate=-14)
        if rng.uniform() < 0.45:
            put("butterflies", cx, cy, rng.uniform(84, 108), hue=rng.integers(5), apart=0)
    # East, under the jungle's hills: boulders, ferns, a few great trees
    for _ in range(16):
        cx, cy = somewhere((16080, 10180, 16540, 10960))
        for k in range(int(rng.integers(2, 6))):
            put("boulder" if k == 0 else "rock", *around(cx, cy, 30), rng.uniform(56, 142),
                apart=17, slope=0.7)
        for _ in range(int(rng.integers(4, 11))):
            put("fern", *around(cx, cy, 60), rng.uniform(80, 150), apart=9, slope=0.7)
        if rng.uniform() < 0.55:
            put("oak", *around(cx, cy, 60), rng.uniform(110, 160), apart=28, slope=0.6)
    # South-east, where the desert begins: dry wood, bones, rocks, the first cactus
    for _ in range(26):
        cx, cy = somewhere((15640, 10860, 16420, 11440))
        kinds = (("deadtree", 80, 122), ("rock", 50, 130), ("bush", 50, 74), ("pebbles", 70, 150),
                 ("deadwood", 84, 118), ("cactus", 70, 120))
        lead = kinds[int(rng.integers(6))]
        for _ in range(int(rng.integers(2, 7))):
            kind, s0, s1 = lead if rng.uniform() < 0.6 else kinds[int(rng.integers(6))]
            if kind == "cactus" and cy < 10980:
                kind, s0, s1 = kinds[1]
            put(kind, *around(cx, cy, 52), rng.uniform(s0, s1),
                hue=int(rng.integers(4)) if kind == "deadwood" else None, apart=17, slope=0.6)
    for x, y in ((15962, 10900), (16130, 10990), (15900, 11080)):
        put("bones", x, y, 100, hue=0, apart=12)
    # Their animals
    for kind, box, count, (s0, s1), hues in (
            ("squirrel", north, 7, (90, 118), 3), ("fox", north, 3, (38, 41), 1),
            ("owl", north, 3, (92, 118), 3), ("hare", west, 7, (35, 39), 1),
            ("fox", west, 1, (38, 41), 1), ("lizard", (15700, 10880, 16400, 11400), 5, (24, 29), 3),
            ("lizard", (15760, 11050, 16400, 11400), 3, (24, 29), 2),
            ("butterflies", north, 6, (84, 106), 5)):
        for _ in range(count):
            for _ in range(20):
                if put(kind, *somewhere(box), rng.uniform(s0, s1), hue=rng.integers(hues),
                       apart=14, slope=0.5):
                    break
    for x, y, hue in ((15300, 10240, 1), (15850, 10860, 2), (14980, 11060, 0)):
        lay("birds", x, y, 96, 0, hue)
    return out


def light(cell, exposure, strongest):
    """The relay's light on its ground at night: (light, box), as island1_map.py's glow maps"""
    from neon_rooftop import splash_light
    return splash_light([(*on_map(u, v), tint, power, wide) for u, v, tint, power, wide in LIGHTS],
                        cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's relay: (problems, report): its ground level, nothing on it but the
    car park, its lanes dry, clear, gentle and joined to the roads, the roads left clear"""
    from boost_pads import height_at
    cell = info["cell"]
    problems = []
    uneven = 0.0
    roads = [(np.asarray(r, float), half) for r, half in zip(info["roads"], info["roadHalves"])
             if half >= 20 and any(WINDOW[0] < a < WINDOW[2] and WINDOW[1] < b < WINDOW[3]
                                   for a, b in r)]

    def road(x, y):
        return min(float(_off(line, x, y)) - half for line, half in roads)
    for u in range(int(FLAT["u0"]) + 20, int(FLAT["u1"]) - 10, 24):
        for v in range(int(FLAT["v0"]) + 20, int(FLAT["v1"]) - 20, 24):
            x, y = on_map(u, v)
            if past_flat(x, y) < -20 and road(x, y) > ROAD_CLEAR + ROAD_EASE:
                uneven = max(uneven, abs(float(height_at(h, cell, x, y)) - LEVEL))
    if uneven > 1.6:
        problems.append("wind relay: its ground %.1f px uneven" % uneven)
    types = info["propTypes"]
    small = {types.index(k) for k in ("flowers", "grass", "pebbles", "butterflies", "birds", "fern",
                                      "roadlight", "homeprop", "tourplace")}
    near = [p for p in props if p[0] not in small and WINDOW[0] < p[1] < WINDOW[2] and
            WINDOW[1] < p[2] < WINDOW[3]]
    on = sorted({types[p[0]] for p in near if past_flat(p[1], p[2]) < 0})
    if on:
        problems.append("wind relay: on its ground: %s" % on)
    steepest = 0.0
    for lane, points in zip(GROUND["lanes"], LANES):
        line = dense(points, 8.0)
        if any(attrs[int(round(b / cell)), int(round(a / cell))] & A_WATER for a, b in line):
            problems.append("wind relay: the %s lane in the water" % lane["id"])
        up = [float(height_at(h, cell, *p)) for p in line]
        for a, b, p, q in zip(up, up[3:], line, line[3:]):
            steepest = max(steepest, abs(b - a) / max(1, math.hypot(*(q - p))))
        barred = [types[p[0]] for p in near if _off(line, p[1], p[2]) < HALF + 4]
        if barred:
            problems.append("wind relay: on its %s lane: %s" % (lane["id"], barred))
        ends = sorted(min(math.hypot(a - points[0][0], b - points[0][1]) for a, b in r)
                      for r in info["roads"])
        if ends[1] > 34:
            problems.append("wind relay: its %s lane joins nothing (%d px)" % (lane["id"], ends[1]))
    if steepest > 0.34:
        problems.append("wind relay: a lane %.0f %% steep" % (steepest * 100))
    solid = [p for p in near if types[p[0]] not in ("signpost", "glowshroom")]
    over = [types[p[0]] for p in solid
            if road(p[1], p[2]) < 6]
    return problems, {"wind relay": "ground %.1f px uneven, lanes %.0f %% at most; by the roads: %s"
                                    % (uneven, steepest * 100, sorted(set(over)) or "nothing")}
