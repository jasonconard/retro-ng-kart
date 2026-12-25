"""
« Le Grand Dormeur », the giant sand worm asleep in the bare desert of the island's centre
(x 16 800-18 400, y 13 200-14 520, no road within 1 000 px). Laid here:

- its ground: a wide basin of level sand (sandworm-ground.json, read by the game too: one set of
  numbers) under the mesa's edge, eased back to the desert's own; two lines of crescent dunes to
  be jumped one after another, smooth on both sides; LEVEL is the ground of the old launch
  ramp to the crashed ship, kept at the end of the longer line;
- its two trails: west to the caravanserai of the oasis, east under the worm's great arch then
  south to the crashed ship's trail: a way across the desert instead of a dead end;
- the desert round it, over 2 000 px: three small oases (a wadeable pond, its green ground, palms
  and reeds, their animals), cactus, half buried ruins, the bones of lesser worms, dead trees,
  rocks, animals, all in uneven groups, nothing on the way of the desert's time trial;
- the lanterns' light at night (light()).

The worm itself, its flags, the nomads' camp and their lanterns are the game's own:
src/app/engine/hub/sandworm/ (sandworm.spec.ts compares them with the exported ground). Its own
random numbers (SEED + 37000), after every other place and trail: nothing else moves.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "sandworm",
                       "sandworm-ground.json"), encoding="utf-8") as _f:
    GROUND = json.load(_f)
LEVEL = GROUND["level"]
BASIN, DUNE = GROUND["basin"], GROUND["dune"]
#: The basin back to the desert's own over so many px, its edge pushed out by a noise (px)
FADE, FADE_NOISE = 400.0, 190.0
#: No ground changed past here: the mothership's domain (x, from y down), the time trial's way
#: (challenge-courses.data.ts "trial-desert"; px each side: nothing changed, back to it over)
DOME_X, DOME_Y = 18484, 13560
TRIAL = [(20283, 13144), (19801, 13093), (19102, 13093), (18718, 13013), (18381, 12873),
         (17903, 12822), (17438, 12688), (17050, 12590), (16749, 12514)]
TRIAL_CLEAR, TRIAL_EASE = 84.0, 80.0

#: The trails (px), from the network to the camp; their half width
WEST = [(16397, 12727), (16436, 12800), (16486, 12900), (16530, 13010), (16584, 13130),
        (16664, 13250), (16736, 13380), (16776, 13520), (16840, 13650), (16950, 13744),
        (17090, 13796), (17240, 13826), (17390, 13860), (17500, 13900), (17600, 13914)]
EAST = [(17600, 13914), (17720, 13912), (17850, 13870), (17996, 13836), (18130, 13846),
        (18260, 13862), (18364, 13926), (18418, 14050), (18424, 14250), (18418, 14450),
        (18408, 14600), (18436, 14760), (18520, 14900), (18660, 14985), (18830, 15040),
        (18960, 15075), (19020, 15078)]
TRAILS = (WEST, EAST)
HALF = 12
SMOOTH, SMOOTH_EDGE = 18.0, 50.0
GATE = 30.0
#: The oases: x, y, the pond's radii, turn (deg); its broken edge, the green ground round it
OASES = [(17770, 12330, 74, 50, 25), (17150, 11960, 62, 44, -35), (18190, 14820, 66, 46, 60)]
POND_NOISE, GREEN = 13.0, 58.0
WINDOW = (16320, 11600, 19120, 15200)
#: The desert dressed (px)
DESERT = (16480, 11720, 18470, 15060)
#: The nook's foot, the camp's, the tail's (x, y, r): nothing laid there
FREE = [(17590, 13810, 170), (17020, 13640, 90), (17215, 13620, 80), (17335, 13960, 110)]
#: The lights: x, y, sRGB, strength, spread (cells)
WARM, FIRE, TEAL = (255, 206, 128), (255, 150, 70), (90, 230, 210)
LIGHTS = [(17590, 13812, FIRE, 1.0, 5.0), (17600, 13756, WARM, 0.5, 3.0),
          (17672, 13800, WARM, 0.5, 3.0), (17068, 13728, WARM, 0.8, 5.0)]
LIGHT_PAD = 8
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: What a dune's flags, the worm's flanks keep clear of any plant (px)
WORM_CLEAR, LINE_CLEAR = 78.0, 100.0
SPINE = dense(GROUND["worm"]["path"], 12.0)
#: (with the caravans' line's run-up, west of its first dune, and the old jump onto the crashed
#: ship at its end: nothing solid on them)
RUN_UP, RUN_OUT = 340, 640
RUNS = [dense([(line["crests"][0][0] - RUN_UP, line["crests"][0][1]),
               (line["crests"][-1][0] + RUN_OUT, line["crests"][-1][1])]
              if line["id"] == "caravane" else [line["crests"][0], line["crests"][-1]])
        for line in GROUND["lines"]]


def sand_ground(x, y):
    """The basin's ground (px), the same as sandworm-layout.ts groundZ"""
    z = np.full(np.shape(x), float(LEVEL))
    for line in GROUND["lines"]:
        wx, wy = line["way"]
        for cx, cy in line["crests"]:
            dx, dy = x - cx, y - cy
            v = np.abs(dy * wx - dx * wy)
            u = dx * wx + dy * wy - DUNE["bow"] * v * v
            up = np.clip(1 + u / DUNE["up"], 0, 1) ** 1.5
            down = 0.5 + 0.5 * np.cos(np.pi * np.clip(u / DUNE["down"], 0, 1))
            z = z + DUNE["tall"] * np.where(u < 0, up, down) * \
                (1 - _ease((v - DUNE["half"]) / DUNE["fade"]))
    for cx, cy, rx, ry, turn, tall in GROUND["mounds"]:
        a = math.radians(turn)
        u = ((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) / rx
        w = ((y - cy) * math.cos(a) - (x - cx) * math.sin(a)) / ry
        z = z + tall * (0.5 + 0.5 * np.cos(np.pi * np.minimum(np.hypot(u, w), 1)))
    return z


def in_basin(x, y):
    """1 at the basin's edge, less inside (sandworm-layout.ts inBasin)"""
    p = BASIN["power"]
    return (np.abs((x - BASIN["x"]) / BASIN["rx"]) ** p +
            np.abs((y - BASIN["y"]) / BASIN["ry"]) ** p) ** (1 / p)


def _pond(x, y, one):
    """How far past a pond's edge (px, about; < 0: in it)"""
    cx, cy, rx, ry, turn = one
    a = math.radians(turn)
    u = (x - cx) * math.cos(a) + (y - cy) * math.sin(a)
    v = (y - cy) * math.cos(a) - (x - cx) * math.sin(a)
    return (np.hypot(u / rx, v / ry) - 1) * min(rx, ry)


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed,
          shore_field, wade_bits):
    """The sleeper's desert: {hq, attrs, biomes, shore, props, ways: [(points, half, style)]}"""
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = WINDOW
    win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, attrs, biomes, shore = hq.copy(), attrs.copy(), biomes.copy(), shore.copy()
    ground = hq[win] * unit
    flags = attrs[win].copy()
    was_wet = (flags & A_WATER) != 0
    inside = in_basin(x, y)
    if (flags[inside < 1] & (A_ROAD | A_BRIDGE | A_LAVA | A_WATER)).any():
        print("sandworm: WARNING a road or water under the basin")
    knots = rng.uniform(-1, 1, (x.shape[0] // 6 + 5, x.shape[1] // 6 + 5))
    rough = ndimage.zoom(knots, 6, order=3)[:x.shape[0], :x.shape[1]]
    trial = _off(dense(TRIAL), x, y)
    keep = _ease((trial - TRIAL_CLEAR) / TRIAL_EASE)
    keep = keep * np.where(y > DOME_Y - 160, 1 - (1 - _ease((DOME_X - x) / 60)) *
                           _ease((y - DOME_Y + 160) / 160), 1)
    # The basin: level sand, the desert's own back beyond its edge
    past = (inside - 1) * 730 - FADE_NOISE * np.clip(0.4 + 0.75 * rough, 0, 1)
    w = (1 - _ease(past / FADE)) * keep
    h = ground * (1 - w) + LEVEL * w
    # The dunes on it (whole in the basin, never cut)
    h = h + (sand_ground(x, y) - LEVEL) * w * (1 - _ease((inside - 1) * 6))
    # The trails' beds past the basin, smoothed
    lines = [dense(t) for t in TRAILS]
    off = np.minimum.reduce([_off(line, x, y) for line in lines])
    soft = ndimage.gaussian_filter(h, 3.4)
    w = np.where(was_wet, 0, 1 - _ease((off - SMOOTH) / SMOOTH_EDGE)) * _ease((inside - 1) * 8)
    for jx, jy in (WEST[0], EAST[-1]):
        w = w * _ease((np.hypot(x - jx, y - jy) - 40) / 90)
    w = w * np.where((x > DOME_X) & (y < 14821), 0, 1)
    h = h * (1 - w) + soft * w
    # The oases
    wet = np.zeros(x.shape, bool)
    green = np.zeros(x.shape, bool)
    pond_past = np.full(x.shape, 1e9)
    for one in OASES:
        edge = _pond(x, y, one) + POND_NOISE * rough
        water = (edge < 0) & (off > 40)
        level = float(np.min(h[edge < 34])) - 1.5
        w = np.where(edge < 18, 1.0, 1 - _ease((edge - 18) / 130)) * _ease((off - 14) / 40)
        h = h * (1 - w) + (level + 2.6) * w
        h = np.where(water, level, h)
        wet |= water
        green |= edge < GREEN + 26 * rough
        pond_past = np.minimum(pond_past, edge)
    # Into the island's grids
    own = (np.abs(h - ground) > unit / 2) & ((flags & (A_ROAD | A_BRIDGE)) == 0) & ~was_wet
    border = np.minimum.reduce([x - x0, y - y0, x1 - x, y1 - y])
    own &= border > 3 * cell
    hq[win] = np.where(own, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own, h, fin["h"][win])
    fin["water"][win] = fin["water"][win] | wet
    # (shallow everywhere: a kart drives through)
    wade = np.zeros(x.shape, np.uint8)
    deep_in = ndimage.distance_transform_edt(wet) - 0.5
    for n, limit in enumerate((99.0, 2.0, 1.0)):
        wade[wet & (deep_in <= limit)] = n + 1
    for grid in (attrs, fin["attrs"]):
        new = np.where(wet, (grid[win] & ~np.uint8(0x0c)) | A_WATER | wade_bits(wade), grid[win])
        grid[win] = new.astype(grid.dtype)
    fin["wade"][win] = np.where(wet, wade, fin["wade"][win])
    local = {key: v[win] for key, v in fin.items()
             if key in ("water", "deck", "quay", "bridge", "frozen") and
             isinstance(v, np.ndarray) and v.shape[:2] == hq.shape}
    near = ndimage.binary_dilation(wet, iterations=4)
    shore[win] = np.where(near, shore_field(local), shore[win]).astype(shore.dtype)
    desert, meadow = names.index("desert"), names.index("meadow")
    for grid in (biomes, fin["biome"]):
        part = grid[win]
        part = np.where(inside < 1.05, desert, part)
        grid[win] = np.where(green & ~wet | wet, meadow, part).astype(grid.dtype)

    def spot(px, py):
        return (min(x.shape[0] - 1, int(round(py / cell)) - y0 // cell),
                min(x.shape[1] - 1, int(round(px / cell)) - x0 // cell))

    runs = np.minimum.reduce([_off(line, x, y) for line in RUNS])
    worm = _off(SPINE, x, y)

    def clear(px, py, more=0.0):
        """Off the worm, the dunes' lines, the camp"""
        s = spot(px, py)
        return worm[s] > WORM_CLEAR + more and runs[s] > LINE_CLEAR + more and \
            all(math.hypot(px - fx, py - fy) > r + more for fx, fy, r in FREE)

    # (the old jump onto the crashed ship, at the end of the caravans' line: kept as it is)
    ramp = prop_types.index("launchramp")

    def stays(q):
        px, py = q[1], q[2]
        if not (x0 < px < x1 and y0 < py < y1):
            return True
        s = spot(px, py)
        if q[0] == ramp:
            return True
        if inside[s] < 1 or wet[s] or pond_past[s] < 12 or not clear(px, py):
            return False
        return off[s] > 44 or min(float(_off(line, px, py)) for line in lines) > GATE

    kept = [q for q in props if stays(q)]
    away = ndimage.distance_transform_edt((flags & (A_ROAD | A_WATER)) == 0) * cell
    final = hq[win] * unit
    gy, gx = np.gradient(final, cell)
    steep = np.hypot(gx, gy)
    out = _dress(prop_types, kept, rng, lines, biomes, names, cell, {
        "clear": clear, "wet": lambda px, py, n=0: wet[
            max(0, spot(px, py)[0] - n):spot(px, py)[0] + n + 1,
            max(0, spot(px, py)[1] - n):spot(px, py)[1] + n + 1],
        "pond": lambda px, py: pond_past[spot(px, py)],
        "away": lambda px, py: away[spot(px, py)], "trial": lambda px, py: trial[spot(px, py)],
        "steep": lambda px, py: steep[spot(px, py)]})
    print("sandworm: %d points level, %d of water, %d props removed, %d laid; its trails %s px" %
          ((inside < 1).sum(), wet.sum(), len(props) - len(kept), len(out),
           ", ".join("%d" % np.hypot(*np.diff(line, axis=0).T).sum() for line in lines)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore, "props": kept + out,
            "ways": [([[int(a), int(b)] for a, b in line], HALF, "trail") for line in lines]}


def _dress(prop_types, props, rng, lines, biomes, names, cell, land):
    """The desert peopled, never evenly: oases, cactus, ruins, bones, rocks, animals"""
    t = prop_types.index
    out = []
    x0, y0, x1, y1 = DESERT
    desert, meadow = names.index("desert"), names.index("meadow")
    taken = [(q[1], q[2]) for q in props if x0 - 200 < q[1] < x1 + 200 and
             y0 - 200 < q[2] < y1 + 200]

    def put(kind, x, y, scale, turn=None, hue=None, apart=20.0, gate=GATE + 6, biome=desert,
            edge=False, more=0.0, slope=0.42):
        x, y = int(round(x)), int(round(y))
        if not (x0 < x < x1 and y0 < y < y1):
            return False
        if edge and (land["wet"](x, y).any() or not land["wet"](x, y, 1).any()):
            return False
        if not edge and land["wet"](x, y, 1).any():
            return False
        if not land["clear"](x, y, more) or land["away"](x, y) < 60:
            return False
        if land["trial"](x, y) < 74 or land["steep"](x, y) > slope:
            return False
        if biome is not None and \
                biomes[int(round(y / cell)), int(round(x / cell))] != biome:
            return False
        if min(float(_off(line, x, y)) for line in lines) < gate:
            return False
        if apart and any(abs(a - x) < apart and math.hypot(a - x, b - y) < apart
                         for a, b in taken):
            return False
        row = [t(kind), x, y, int(round(scale)),
               int(rng.integers(360) if turn is None else round(turn)) % 360]
        if hue is not None:
            row.append(int(hue))
        out.append(row)
        if apart:
            taken.append((x, y))
        return True

    def free():
        return rng.uniform(x0, x1), rng.uniform(y0, y1)

    # The oases: palms leaning in bouquets, reeds, bushes and flowers, who comes to drink
    for n, (cx, cy, rx, ry, turn) in enumerate(OASES):
        def bank(b, k):
            a = math.radians(turn)
            u, v = math.cos(b) * rx * k, math.sin(b) * ry * k
            return cx + u * math.cos(a) - v * math.sin(a), cy + u * math.sin(a) + v * math.cos(a)
        for _ in range((5, 4, 4)[n]):
            b = rng.uniform(0, 2 * math.pi)
            px, py = bank(b, rng.uniform(1.35, 1.8))
            for _ in range(int(rng.integers(2, 6))):
                put("palm", px + rng.normal(0, 17), py + rng.normal(0, 17), rng.uniform(70, 124),
                    apart=13, biome=None)
        for _ in range(26):
            px, py = bank(rng.uniform(0, 2 * math.pi), rng.uniform(0.8, 1.3))
            for _ in range(int(rng.integers(2, 6))):
                put("reeds", px + rng.normal(0, 10), py + rng.normal(0, 10), rng.uniform(60, 98),
                    hue=rng.integers(3), apart=0, edge=True, biome=None)
        for _ in range(30):
            px, py = bank(rng.uniform(0, 2 * math.pi), rng.uniform(1.15, 2))
            kind = ("bush", "flowers", "fern", "flowers")[int(rng.integers(4))]
            put(kind, px, py, rng.uniform(78, 115), apart=11, biome=meadow)
        for kind, scale, hue in ((("flamingo", 34, 0), ("flamingo", 35, 0), ("flamingo", 33, 1)),
                                 (("turtle", 49, 0), ("lizard", 27, 2)),
                                 (("fox", 39, 0), ("turtle", 50, 1)))[n]:
            for _ in range(30):
                px, py = bank(rng.uniform(0, 2 * math.pi), rng.uniform(1.05, 1.4))
                if put(kind, px, py, scale, hue=hue, apart=12, biome=None):
                    break
        put("birds", cx + 30, cy - 20, 96, hue=n % 3, apart=0, biome=None) or \
            put("birds", *bank(1.0, 1.6), 96, hue=n % 3, apart=0, biome=None)
    # Ruins half sunk in the sand: what is left of two courts and of a colonnade
    for cx, cy, turn, plan in (
            (16930, 13010, 20, (("ruinwall", -34, 0, 0), ("ruincolumn", -8, -26, 0),
                                ("ruinbroken", 22, -26, 0), ("ruinfallen", 44, 6, 60),
                                ("ruinblock", 6, 18, 25), ("ruincolumn", 50, -26, 0))),
            (18330, 13160, -35, (("ruinbroken", -40, 0, 0), ("ruincolumn", -14, 0, 0),
                                 ("ruincolumn", 12, 0, 0), ("ruinfallen", 44, 12, 15),
                                 ("ruinblock", -20, 28, 40))),
            (17430, 12080, 65, (("ruinwall", 0, -30, 0), ("ruinwall", -36, 0, 90),
                                ("ruinbroken", 34, -28, 0), ("ruinblock", 12, 10, 10),
                                ("ruinpillar", 34, 24, 0))),
            (17380, 14900, 10, (("ruincolumn", 0, 0, 0), ("ruinfallen", 30, 16, 100),
                                ("ruinbroken", -30, 8, 0)))):
        a = math.radians(turn)
        for kind, u, v, more in plan:
            put(kind, cx + u * math.cos(a) - v * math.sin(a),
                cy + u * math.sin(a) + v * math.cos(a), rng.uniform(88, 112), turn=more - turn,
                apart=14, slope=0.3)
        for _ in range(9):
            put("pebbles", cx + rng.normal(0, 40), cy + rng.normal(0, 40), rng.uniform(70, 130),
                hue=0, apart=14)
    # Cactus in families, dead trees, bones where something stopped, rocks in heaps
    for lead, count, spread, (s0, s1), hues, group in (
            ("cactus", 26, 46, (70, 128), None, (2, 8)), ("deadtree", 8, 34, (82, 122), None, (1, 4)),
            ("bones", 11, 30, (82, 112), (0, 1), (1, 4)), ("rock", 15, 26, (44, 116), None, (2, 7)),
            ("deadwood", 9, 40, (84, 118), (0, 1, 2, 3), (1, 5)),
            ("pebbles", 24, 38, (70, 165), (0, 0, 2, 3), (2, 6)),
            ("palm", 5, 20, (66, 112), None, (2, 4))):
        for _ in range(count):
            for _ in range(20):
                cx, cy = free()
                if land["clear"](cx, cy, 20) and land["trial"](cx, cy) > 90:
                    break
            for _ in range(int(rng.integers(*group))):
                put(lead, cx + rng.normal(0, spread), cy + rng.normal(0, spread * 0.6),
                    rng.uniform(s0, s1), hue=None if hues is None else
                    hues[int(rng.integers(len(hues)))], apart=17)
    for _ in range(12):
        put("boulder", *free(), rng.uniform(50, 120), apart=40)
    # The animals: gerboas by the camp's way, scorpions, lizards on the warm stones, two birds
    # of prey over the dunes
    for kind, count, (s0, s1), hues in (("jerboa", 15, (30, 32), 2), ("scorpion", 9, (20, 23), 3),
                                        ("lizard", 11, (24, 30), 3), ("fox", 3, (38, 41), 1)):
        for _ in range(count):
            for _ in range(12):
                cx, cy = free()
                if put(kind, cx, cy, rng.uniform(s0, s1), hue=rng.integers(hues), apart=16):
                    break
    # (the lone pieces by the trails: someone passed by)
    for x, y, kind, scale in ((16716, 13270, "obelisk", 112), (18476, 14700, "bones", 104),
                              (16880, 13610, "cactus", 118), (17120, 13850, "cactus", 96),
                              (18310, 13920, "deadtree", 104)):
        put(kind, x, y, scale, hue=0 if kind == "bones" else None, apart=12, slope=0.6)
    for x, y in ((16760, 13980), (17960, 12200)):
        put("birds", x, y, 96, hue=1, apart=0, biome=None, slope=9)
    return out


def light(cell, exposure, strongest):
    """The camp's and the lanterns' light on the sand: (light, box), as island1_map.py's"""
    from neon_rooftop import splash_light
    line = SPINE[14::14]
    return splash_light(LIGHTS + [(float(a), float(b), WARM if n % 2 else TEAL, 0.34, 4.0)
                                  for n, (a, b) in enumerate(line)] +
                        [(cx, cy + s * 66, WARM, 0.3, 2.6)
                         for cx, cy in GROUND["lines"][0]["crests"] for s in (-1, 1)],
                        cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's sleeper: (problems, report): its ground as the game reads it, its
    trails dry, clear, gentle and joined to the network, the time trial's way left free"""
    from boost_pads import height_at
    cell = info["cell"]
    problems = []
    x0, y0, x1, y1 = 16800, 13200, 18410, 14530
    jj, ii = np.mgrid[y0 // cell:y1 // cell, x0 // cell:x1 // cell]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    z = np.asarray(h)[jj, ii]
    clear = np.minimum.reduce([_off(dense(t), x, y) for t in TRAILS]) > 70
    apart = np.abs(z - sand_ground(x, y))[(in_basin(x, y) < 0.99) & clear]
    if apart.max() > 0.3:
        problems.append("sandworm: its ground %.1f px off" % apart.max())
    for cx, cy, *_ in OASES:
        if not attrs[int(round(cy / cell)), int(round(cx / cell))] & A_WATER:
            problems.append("sandworm: no water at the oasis %d, %d" % (cx, cy))
    types = info["propTypes"]
    solid = {types.index(k) for k in ("cactus", "deadtree", "palm", "rock", "boulder", "obelisk",
                                      "ruinwall", "ruincolumn", "ruinbroken", "ruinfallen",
                                      "ruinblock", "ruinpillar", "deadwood")}
    near = [q for q in props if q[0] in solid and WINDOW[0] < q[1] < WINDOW[2] and
            WINDOW[1] < q[2] < WINDOW[3]]
    steepest = 0.0
    for name, trail in zip(("west", "east"), TRAILS):
        line = dense(trail, 8.0)
        if any(attrs[int(round(b / cell)), int(round(c / cell))] & A_WATER for c, b in line):
            problems.append("sandworm: the %s trail in the water" % name)
        up = [float(height_at(h, cell, *q)) for q in line]
        for u, v, q, r in zip(up, up[3:], line, line[3:]):
            steepest = max(steepest, abs(v - u) / max(1, math.hypot(*(r - q))))
        on = [types[q[0]] for q in near if _off(line, q[1], q[2]) < 18]
        if on:
            problems.append("sandworm: on the %s trail: %s" % (name, on))
        end = trail[0] if name == "west" else trail[-1]
        others = sorted(min(math.hypot(px - end[0], py - end[1]) for px, py in r)
                        for r in info["roads"])
        if others[1] > 45:
            problems.append("sandworm: its %s trail joins nothing (%d px)" % (name, others[1]))
    for line in RUNS:
        on = [types[q[0]] for q in near if _off(line, q[1], q[2]) < 40]
        if on:
            problems.append("sandworm: on a line of dunes: %s" % on)
    if steepest > 0.4:
        problems.append("sandworm: a trail %.0f %% steep" % (steepest * 100))
    return problems, {"sandworm": "its ground %.2f px off at most, trails %.0f %% at most" % (
        apart.max(), steepest * 100)}
