"""
« Ixcalune, la cité perdue », in the centre-east jungle's emptiness (x 19 300-20 600,
y 10 000-11 400), where nothing stood. Laid here:

- its level ground (PLAZA), the sun disc's clearing (DISC), the sacred well (WELL: a deep round
  water, its banks steep but to the north, where one drives out);
- its ways: a paved avenue from the north road to the foot of the pyramid's ramp, a loop
  round the pyramid, a trail east to the jungle river's trail (the city on a loop);
- the trees grown round it, none on the pyramid, under the great jump nor before the ruins;
  torches, the archaeologists' camp, monkeys, parrots, butterflies; its light at night (light()).

The city itself (its pyramid and ramps, temple, disc, heads, arches, tower) is the game's own:
src/app/engine/hub/ixcalune/ixcalune-layout.ts, the same numbers (ixcalune.spec.ts compares them
with the exported ground). Its own random numbers (SEED + 34000), after every other place and
trail: nothing else moves. The whole jungle's undergrowth: jungle_floor.py.
"""

import math

import numpy as np
from scipy import ndimage

from brumevase import dense, _ease, _off
from trails import facing

#: The pyramid's middle, the plaza's height (px)
X, Y, GROUND = 19950, 10560, 79.0
#: Level round it: half its side, its corners' radius, eased back over EASE px
PLAZA, CORNER, EASE = 500.0, 180.0, 130.0
#: Other level places: x, y, r, height: the sun disc's clearing, the tower's foot, the stone
#: head's mouth, the camp
DISC = (20033, 11222)
ROUNDS = [(*DISC, 150, 82.0), (20470, 10080, 90, 79.0), (19440, 10860, 60, 79.0),
          (20560, 10630, 120, 79.0), (19500, 11170, 130, 79.0)]
#: The sacred well: x, y, its radius, its level; its banks' width, the gentle one's (north)
WELL = (19500, 11170, 84.0, 65.0)
BANK, SLOPE = 20.0, 78.0
#: The ways (px), their half width; the avenue is paved
AVENUE = [(19905, 9480), (19885, 9560), (19840, 9680), (19770, 9800), (19700, 9920), (19655, 10020),
          (19636, 10110), (19648, 10172), (19690, 10204), (19722, 10207)]
LOOP = [(19660, 10010), (19570, 10110), (19505, 10240), (19482, 10420), (19480, 10640),
        (19492, 10840), (19545, 10975), (19660, 11045), (19830, 11068), (20050, 11062),
        (20250, 11036), (20385, 10950), (20440, 10800), (20450, 10620), (20445, 10440),
        (20415, 10290), (20335, 10185), (20200, 10136), (20000, 10112), (19830, 10080),
        (19730, 10020), (19684, 9950)]
EAST = [(20450, 10590), (20545, 10510), (20720, 10440), (20920, 10400), (21150, 10370), (21400, 10330),
        (21650, 10270), (21900, 10200), (22120, 10140), (22340, 10070), (22480, 10030), (22567, 10013)]
WAYS = [(AVENUE, 20, "stone"), (LOOP, 13, "earth"), (EAST, 13, "earth")]
#: Their ground smoothed this far past their edge, back to its own over so many px
SMOOTH, SMOOTH_EDGE = 6.0, 44.0
#: No trunk this near a way's edge
GATE = 13.0
#: Nothing grown there (x, y, r): under the great jump's end, the disc, the well, the tower and
#: its run-up, the heads, the camp, the arch
FREE = [(20033, 11080, 74), (20033, 11222, 150), (19500, 11170, 118), (20500, 10080, 84),
        (20420, 10080, 50), (19420, 10860, 74), (20560, 10630, 96), (20310, 11180, 58),
        (19700, 9700, 40), (19300, 10440, 60), (19360, 10250, 60)]
#: … nor in the plaza: half its side
BARE = 440.0
WINDOW = (19000, 9400, 22700, 11600)
#: The lights: x, y, sRGB, strength, spread (cells): the braziers, the disc, the camp
FIRE, JADE = (255, 170, 84), (84, 240, 214)
LIGHTS = [(19690, 10170, FIRE, 0.6, 3.0), (19690, 10246, FIRE, 0.5, 2.6),
          (20320, 10190, FIRE, 0.5, 2.8), (20310, 10930, FIRE, 0.5, 2.8),
          (19590, 10930, FIRE, 0.5, 2.8), (20033, 11222, JADE, 0.55, 5.0),
          (19500, 11170, JADE, 0.5, 4.6), (19446, 10860, JADE, 0.45, 1.8),
          (20548, 10640, FIRE, 0.6, 3.4), (20500, 10080, JADE, 0.4, 3.0)]
LIGHT_PAD = 8

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _square(x, y):
    """How far past the plaza's level ground (a rounded square; < 0: on it)"""
    dx = np.maximum(np.abs(x - X) - (PLAZA - CORNER), 0)
    dy = np.maximum(np.abs(y - Y) - (PLAZA - CORNER), 0)
    return np.hypot(dx, dy) - CORNER


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed,
          shore_field, wade_bits):
    """The city's ground laid: {hq, attrs, biomes, shore, props, ways: [(points, half, look)]}"""
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = WINDOW
    win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, attrs, biomes, shore = hq.copy(), attrs.copy(), biomes.copy(), shore.copy()
    ground = hq[win] * unit
    flags = attrs[win]
    was_wet = (flags & A_WATER) != 0
    if (flags[_square(x, y) < 0] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("ixcalune: WARNING a road or water under the city")
    lines = [dense(points) for points, _, _ in WAYS]
    past = np.minimum.reduce([_off(line, x, y) - half
                              for line, (_, half, _) in zip(lines, WAYS)])
    # The ways' ground smoothed along them (where they join the others', those keep theirs)
    soft = ndimage.gaussian_filter(ground, 2.6)
    w = np.where(was_wet, 0, 1 - _ease((past - SMOOTH) / SMOOTH_EDGE))
    for jx, jy in (AVENUE[0], EAST[-1]):
        w = w * _ease((np.hypot(x - jx, y - jy) - 40) / 80)
    h = ground * (1 - w) + soft * w
    # The level ground
    for d, top, ease in [(_square(x, y), GROUND, EASE)] + [
            (np.hypot(x - cx, y - cy) - r, top, 80.0) for cx, cy, r, top in ROUNDS]:
        w = np.where(was_wet, 0, 1 - _ease(d / ease))
        h = h * (1 - w) + top * w
    # The well
    wx, wy, wr, level = WELL
    d = np.hypot(x - wx, y - wy)
    turn = np.arctan2(x - wx, wy - y)
    rim = wr + 5 * np.sin(3 * turn + 1) + 3 * np.sin(7 * turn)
    wet = d < rim
    gentle = 1 - _ease((np.abs(turn - 0.35) - 0.35) / 0.35)
    bank = BANK + (SLOPE - BANK) * gentle
    rise = np.clip((d - rim) / bank, 0, 1)
    h = np.where(wet, level, np.where(rise < 1, level + (h - level) * rise, h))
    # Into the island's grids
    border = np.minimum.reduce([x - x0, y - y0, x1 - x, y1 - y])
    own = (np.abs(h - ground) > unit / 2) & ((flags & (A_ROAD | A_BRIDGE)) == 0) & \
        ~was_wet & (border > 3 * cell)
    hq[win] = np.where(own, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own, h, fin["h"][win])
    fin["water"][win] = fin["water"][win] | wet
    deep_in = ndimage.distance_transform_edt(wet) - 0.5
    wade = np.zeros(x.shape, np.uint8)
    for n, limit in enumerate((3.0, 2.0, 1.0)):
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
    # The jungle all round, over the strip of rock and sand its edge had there
    jungle = names.index("jungle")
    green = (_square(x, y) < 60) | (np.hypot(x - DISC[0], y - DISC[1]) < 220)
    for grid in (biomes, fin["biome"]):
        grid[win] = np.where(green, jungle, grid[win]).astype(grid.dtype)

    def clear(px, py, more=0.0):
        if max(abs(px - X), abs(py - Y)) < BARE:
            return False
        if any(math.hypot(px - fx, py - fy) < r + more for fx, fy, r in FREE):
            return False
        return all(float(_off(line, px, py)) > half + GATE + more
                   for line, (_, half, _) in zip(lines, WAYS))

    kept = [p for p in props if not (x0 < p[1] < x1 and y0 < p[2] < y1) or clear(p[1], p[2])]
    out = _dress(prop_types, props, rng, clear, lines)
    print("ixcalune: %d props removed, %d laid; its ways %s px" % (
        len(props) - len(kept), len(out),
        ", ".join("%d" % np.hypot(*np.diff(line, axis=0).T).sum() for line in lines)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore, "props": kept + out,
            "ways": [([[int(a), int(b)] for a, b in line], half, look)
                     for line, (_, half, look) in zip(lines, WAYS)]}


def _dress(prop_types, props, rng, clear, lines):
    """The great trees round the city, the torches, the camp, its beasts"""
    t = prop_types.index
    out = []
    known = {}
    for p in props:
        known.setdefault(prop_types[p[0]], []).append(p)

    def put(kind, x, y, scale=None, turn=None, apart=24.0, free=True, hue=None):
        x, y = int(round(x)), int(round(y))
        if free and not clear(x, y):
            return False
        if apart and any(math.hypot(q[1] - x, q[2] - y) < apart for q in out):
            return False
        rows = known.get(kind) or [[0, 0, 0, 100, 0, 0]]
        one = rows[int(rng.integers(len(rows)))]
        out.append([t(kind), x, y, int(scale or one[3]),
                    int(rng.integers(360) if turn is None else turn % 360),
                    int((one[5] if len(one) > 5 else 0) if hue is None else hue)])
        return True

    # The great trees: a broken ring round the city, thicker at its corners, groups past it
    for _ in range(150):
        a = rng.uniform(0, 2 * math.pi)
        r = 560 + 330 * rng.beta(1.2, 2.6)
        x, y = X + math.sin(a) * r * 1.06, Y + 60 + math.cos(a) * r
        for _ in range(int(rng.integers(1, 4))):
            put("jungletree", x + rng.normal(0, 42), y + rng.normal(0, 42),
                rng.uniform(105, 175), apart=36)
    for _ in range(26):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(540, 820)
        put("palm", X + math.sin(a) * r, Y + 60 + math.cos(a) * r, rng.uniform(95, 140), apart=30)
    # The torches: in pairs along the avenue, then at the plaza's corners
    avenue = lines[0]
    for k in range(7, len(avenue) - 8, 8):
        way = avenue[k + 1] - avenue[k - 1]
        way = way / max(np.hypot(*way), 1e-9)
        for s in (-1, 1):
            put("torch", *(avenue[k] + np.array([way[1], -way[0]]) * s * 35), 100, free=False,
                apart=0)
    for x, y in ((20310, 10170), (20318, 10940), (19585, 10950), (19420, 11100), (19585, 11090),
                 (19930, 11130), (20136, 11130)):
        put("torch", x, y, 100, free=False, apart=0)
    # The camp: three tents round their fire, what they dug up in crates
    for x, y, tx, ty in ((20610, 10590, 20550, 10636), (20622, 10672, 20556, 10640),
                         (20548, 10706, 20552, 10645)):
        put("tent", x, y, 78, facing(tx - x, ty - y), free=False, apart=0)
    for x, y in ((20586, 10555), (20596, 10548), (20584, 10543), (20580, 10700), (20590, 10710)):
        put("crate", x, y, rng.uniform(60, 85), free=False, apart=0)
    for x, y in ((20500, 10676), (20508, 10684)):
        put("barrel", x, y, 80, free=False, apart=0)
    # Its beasts
    for x, y in ((19400, 10560), (20040, 10150), (20330, 11190), (19420, 11040), (20520, 10900),
                 (19610, 9860)):
        put("monkey", x + rng.normal(0, 8), y + rng.normal(0, 8), free=False, apart=0)
    for x, y in ((19420, 10260), (20470, 10350), (20180, 11200), (19700, 11200), (19800, 9850)):
        put("parrot", x, y, free=False, apart=0)
    for x, y in ((19360, 10700), (20130, 11300), (19560, 11290), (20560, 10820), (19950, 10040),
                 (20350, 10040)):
        put("butterflies", x, y, free=False, apart=0)
    put("birds", X - 40, Y + 30, free=False, apart=0)
    return out


def light(cell, exposure, strongest):
    """The city's lights on its ground at night: (light, box), as island1_map.py's glow maps"""
    from neon_rooftop import splash_light
    return splash_light(LIGHTS, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's Ixcalune: (problems, report): its ground level, its well deep and
    left on its north side, its ways dry, clear and gentle"""
    from boost_pads import height_at
    cell = info["cell"]

    def at(x, y):
        return int(round(y / cell)), int(round(x / cell))
    wx, wy, wr, level = WELL
    if not attrs[at(wx, wy)] & A_WATER:
        return ["ixcalune: no sacred well"], {}
    problems = []
    if attrs[at(wx, wy)] & 0x0c or abs(h[at(wx, wy)] - level) > 0.3:
        problems.append("ixcalune: its well not deep")
    for dx in (-420, -340, 0, 340, 420):
        for dy in (-420, -340, 0, 340, 420):
            if abs(height_at(h, cell, X + dx, Y + dy) - GROUND) > 1.8:
                problems.append("ixcalune: not level at (%d, %d)" % (X + dx, Y + dy))
    for x, y, r, top in ROUNDS[:-1]:
        if abs(height_at(h, cell, x, y) - top) > 1.8:
            problems.append("ixcalune: not level at (%d, %d)" % (x, y))
    types = info["propTypes"]
    solid = {types.index(k) for k in ("jungletree", "palm", "rock", "boulder", "log", "tent",
                                      "crate", "barrel", "oak", "torch", "undergrowth")}
    steepest = 0.0
    for name, (points, half, _) in zip(("avenue", "loop", "east trail"), WAYS):
        line = dense(points, 8.0)
        if any(attrs[at(*p)] & A_WATER for p in line):
            problems.append("ixcalune: the %s in the water" % name)
        up = [float(height_at(h, cell, *p)) for p in line]
        for a, b, p, q in zip(up, up[3:], line, line[3:]):
            steepest = max(steepest, abs(b - a) / max(1, math.hypot(*(q - p))))
        near = [types[p[0]] for p in props if p[0] in solid and
                (types[p[0]] != "undergrowth" or p[5] == 8) and
                WINDOW[0] < p[1] < WINDOW[2] and WINDOW[1] < p[2] < WINDOW[3] and
                _off(line, p[1], p[2]) < half + 4]
        if near:
            problems.append("ixcalune: on its %s: %s" % (name, near))
    if steepest > 0.4:
        problems.append("ixcalune: a way %.0f %% steep" % (steepest * 100))
    return problems, {"ixcalune": "level at %.0f px, its well at %.0f, its ways %.0f %% at most" % (
        GROUND, level, steepest * 100)}
