"""
« Les Pilotis de Brumevase », the fishermen's village on stilts in the south-west's marsh,
where nothing stood (x 7 700-9 100, y 18 200-19 200, no road within 1 200 px). Laid here:

- its lagoon (LAGOON), at the level of the old pond at its north-east, which it joins: deep in
  its middle (only the amphibious kart crosses it), wadeable along its banks and under the
  walkways' jumps, its banks eased to the water;
- the heron's islet in the old pond, deep water all round it;
- the frogs' rock's level foot on the west bank;
- three trails: north to the swamp cabin's trail, east past the Labo toxique's south wall to the
  other cabin's trail (the village on a loop), and west down to the boats' graveyard on the beach;
- great swamp trees, reeds, water lilies and their frogs, flamingos, wisps, lone cabins, wrecks
  off the beach, all in uneven groups; the lanterns' light at night (light()).

The village itself (its houses, walkways, watchtower, boats, lanterns) is the game's own:
src/app/engine/hub/brumevase/brumevase-layout.ts, the same numbers (brumevase.spec.ts compares
them with the exported ground). Its own random numbers (SEED + 32000), after every other place
and trail: nothing else moves.
"""

import math

import numpy as np
from scipy import ndimage

#: The water's level (px: the old pond's own)
LEVEL = 12.3
#: The lagoon: ellipses (x, y, rx, ry) joined; its edge broken by a noise (px)
LAGOON = [(8400, 18680, 330, 156), (8130, 18655, 190, 122), (8690, 18634, 185, 156),
          (8770, 18480, 105, 95)]
EDGE_NOISE = 27.0
#: Its banks: this high over the water, level this far, back to the ground's own over EASE px
BANK, BANK_FLAT, BANK_EASE = 3.2, 18.0, 84.0
#: Wadeable round here (x, y, r): under the jumps, down to the south-east bank
FORD = [(8470, 18795, 70), (8540, 18765, 84), (8620, 18725, 90), (8700, 18690, 80),
        (8650, 18790, 70)]
#: The old pond joined, and the islet in it: x, y, its radius, its height; no shallows between
#: them within MOAT px of its shore
POND = (8620, 18140, 9010, 18490)
ISLET, MOAT = (8806, 18300, 30, 15.6), 84.0
#: Level places: x, y, r, height (px): the frogs' rock and its run-up, the walkways' three ends
ROUNDS = [(7856, 18636, 88, 21.0), (8316, 18440, 26, 17.0), (8936, 18575, 26, 17.0),
          (7970, 18814, 26, 16.0)]
#: The walkways, about (brumevase-layout.ts has their real lines): no plant pokes through them
WALKS = [[(8316, 18446), (8324, 18520), (8340, 18612)], [(8258, 18634), (8442, 18634)],
         [(8272, 18634), (8210, 18620), (8140, 18636), (8078, 18684), (7976, 18806)],
         [(8428, 18634), (8505, 18650), (8590, 18634), (8668, 18588), (8760, 18566), (8928, 18575)],
         [(8350, 18676), (8354, 18720), (8376, 18764), (8424, 18800), (8480, 18803), (8703, 18686),
          (8768, 18610), (8772, 18572)]]
#: The trails (px), from the network to the village; their half width
NORTH = [(8640, 17200), (8662, 17290), (8640, 17400), (8590, 17520), (8510, 17640), (8430, 17750),
         (8362, 17880), (8346, 18010), (8352, 18140), (8330, 18270), (8312, 18380), (8316, 18446)]
EAST = [(8936, 18574), (9010, 18560), (9100, 18480), (9190, 18378), (9290, 18316), (9400, 18290),
        (9520, 18318), (9650, 18410), (9770, 18530), (9900, 18588), (10060, 18584), (10240, 18590),
        (10420, 18572), (10560, 18556), (10660, 18560), (10737, 18583)]
WEST = [(7976, 18812), (7952, 18872), (7868, 18886), (7760, 18858), (7640, 18806), (7520, 18770),
        (7410, 18738)]
TRAILS = (NORTH, EAST, WEST)
HALF = 11
#: Their ground smoothed this far, back to its own over so many px
SMOOTH, SMOOTH_EDGE = 16.0, 40.0
#: No plant this near a trail's axis; round the walkways' ends and the rock (x, y, r)
GATE = 27.0
FREE = [(8316, 18450, 46), (8925, 18575, 46), (7976, 18806, 46), (7856, 18636, 118),
        (8470, 18862, 30)]
WINDOW = (7280, 17130, 10800, 19400)
#: The zone dressed (px)
MARSH = (7760, 18180, 9240, 19230)
#: The lone cabins: x, y, what they look at (x, y); the piers off the coast: x, y, way; the wrecks
CABINS = [(9070, 18742, 8960, 18640), (8090, 18330, 8200, 18440), (7452, 18672, 7500, 18900),
          (8540, 19040, 8480, 19300)]
WRECKS = [(7560, 18946, 200, 116), (7716, 19004, 310, 128), (7402, 18930, 75, 104),
          (8210, 19160, 20, 110)]
#: The lights: x, y, sRGB, strength, spread (cells): the houses' windows, the walkways' lanterns
WARM, GREEN = (255, 190, 104), (120, 255, 176)
LIGHTS = [(8262, 18562, WARM, 0.5, 2.6), (8392, 18565, WARM, 0.5, 2.6), (8240, 18752, WARM, 0.5, 2.8),
          (8130, 18594, WARM, 0.45, 2.4), (8030, 18670, WARM, 0.45, 2.4),
          (8470, 18596, WARM, 0.5, 2.6), (8572, 18592, WARM, 0.45, 2.4),
          (8450, 18735, WARM, 0.45, 2.4), (8840, 18610, WARM, 0.45, 2.4),
          (8720, 18528, WARM, 0.45, 2.4), (8350, 18640, WARM, 0.55, 3.4),
          (8316, 18450, WARM, 0.55, 2.2), (8930, 18575, WARM, 0.55, 2.2),
          (7976, 18806, WARM, 0.55, 2.2), (8304, 18812, GREEN, 0.6, 5.0),
          (8806, 18300, GREEN, 0.45, 2.4)]
LIGHT_PAD = 8

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def dense(points, step=22.0):
    """A smooth line through the points (Catmull-Rom), a point every `step` px about"""
    p = np.asarray(points, float)
    out = []
    for k in range(len(p) - 1):
        a, b, c, d = p[max(0, k - 1)], p[k], p[k + 1], p[min(len(p) - 1, k + 2)]
        n = max(1, int(math.hypot(*(c - b)) // step))
        for i in range(n):
            t = i / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t +
                              (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def _off(line, x, y):
    """The distance from a dense line, arrays or not"""
    best = np.full(np.shape(x), 1e9)
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(ax + dx * t - x, ay + dy * t - y))
    return best


def _lagoon(x, y, rough):
    """How far past the lagoon's edge (px, about; < 0: in it)"""
    best = np.full(np.shape(x), 1e9)
    for cx, cy, rx, ry in LAGOON:
        r = np.hypot((x - cx) / rx, (y - cy) / ry)
        best = np.minimum(best, (r - 1) * np.minimum(rx, ry))
    return best + EDGE_NOISE * rough


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed,
          shore_field, wade_bits):
    """The marsh laid: {hq, attrs, biomes, shore, props, ways: [(points, half, style)]}"""
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = WINDOW
    win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, attrs, biomes, shore = hq.copy(), attrs.copy(), biomes.copy(), shore.copy()
    ground = hq[win] * unit
    flags = attrs[win]
    was_wet = (flags & A_WATER) != 0
    if (flags[_lagoon(x, y, 0) < 60] & (A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("brumevase: WARNING a road under the lagoon")
    knots = rng.uniform(-1, 1, (x.shape[0] // 5 + 4, x.shape[1] // 5 + 4))
    rough = ndimage.zoom(knots, 5, order=3)[:x.shape[0], :x.shape[1]]
    lines = [dense(t) for t in TRAILS]
    off = np.minimum.reduce([_off(line, x, y) for line in lines])
    # The trails' ground first: smoothed along them
    soft = ndimage.gaussian_filter(ground, 2.6)
    w = np.where(was_wet, 0, 1 - _ease((off - SMOOTH) / SMOOTH_EDGE))
    # (where they join the others' trails, those keep their own ground)
    for jx, jy in (NORTH[0], EAST[-1]):
        w = w * _ease((np.hypot(x - jx, y - jy) - 60) / 90)
    h = ground * (1 - w) + soft * w
    # The lagoon, joined to the old pond; its banks
    past = _lagoon(x, y, rough)
    px0, py0, px1, py1 = POND
    pond = was_wet & (x >= px0) & (x <= px1) & (y >= py0) & (y <= py1)
    rock = ROUNDS[0]
    lagoon = (past < 0) & (np.hypot(x - rock[0], y - rock[1]) > rock[2] + 8)
    # (the small ponds it takes: at its own level)
    label, _ = ndimage.label(was_wet)
    for k in set(np.unique(label[lagoon | (past < 30) & was_wet])) - {0}:
        if (label == k).sum() < 60:
            lagoon |= label == k
    ix, iy, ir, ih = ISLET
    islet = np.hypot(x - ix, y - iy)
    wet = (lagoon | pond) & (islet > ir)
    apart = ndimage.distance_transform_edt(~(wet | (islet <= ir))) * cell
    w = np.where(was_wet & ~wet, 0, 1 - _ease((apart - BANK_FLAT) / BANK_EASE))
    h = np.where(wet, LEVEL, h * (1 - w) + (LEVEL + BANK + 1.2 * rough) * w)
    h = np.where(islet <= ir, LEVEL + (ih - LEVEL) * np.clip((ir + 8 - islet) / 18, 0, 1), h)
    for cx, cy, r, top in ROUNDS:
        w = np.where(wet, 0, 1 - _ease((np.hypot(x - cx, y - cy) - r) / 60))
        h = h * (1 - w) + top * w
    # Into the island's grids
    own = (np.abs(h - ground) > unit / 2) & ((flags & (A_ROAD | A_BRIDGE)) == 0) & \
        (~was_wet | wet | (islet <= ir))
    border = np.minimum.reduce([x - x0, y - y0, x1 - x, y1 - y])
    own &= border > 3 * cell
    hq[win] = np.where(own, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own, h, fin["h"][win])
    dry = (islet <= ir) & was_wet
    fin["water"][win] = (fin["water"][win] | wet) & ~dry
    # (the shallows: three rings along the banks, more round the jumps; none by the islet)
    deep_in = ndimage.distance_transform_edt(wet | (islet <= ir)) - 0.5
    wade = np.zeros(x.shape, np.uint8)
    for n, limit in enumerate((3.0, 2.0, 1.0)):
        wade[wet & (deep_in <= limit)] = n + 1
    ford = np.zeros(x.shape, bool)
    for cx, cy, r in FORD:
        ford |= np.hypot(x - cx, y - cy) < r
    wade[wet & ford] = np.maximum(wade[wet & ford], 1)
    wade[wet & (islet < ir + MOAT)] = 0
    for grid in (attrs, fin["attrs"]):
        new = np.where(wet, (grid[win] & ~np.uint8(0x0c)) | A_WATER | wade_bits(wade), grid[win])
        new = np.where(dry, new & ~np.uint8(0x0c | A_WATER), new)
        grid[win] = new.astype(grid.dtype)
    fin["wade"][win] = np.where(wet, wade, np.where(dry, 0, fin["wade"][win]))
    local = {key: v[win] for key, v in fin.items()
             if key in ("water", "deck", "quay", "bridge", "frozen") and
             isinstance(v, np.ndarray) and v.shape[:2] == hq.shape}
    near = ndimage.binary_dilation(wet | dry, iterations=4)
    shore[win] = np.where(near, shore_field(local), shore[win]).astype(shore.dtype)
    # The marsh's own ground round it all
    swamp, sea = names.index("swamp"), names.index("sea")
    green = (apart < 60 + 26 * rough) & (biomes[win] != sea)
    for grid in (biomes, fin["biome"]):
        grid[win] = np.where(green, swamp, grid[win]).astype(grid.dtype)
    # What stood there, gone: in the lagoon and on its banks, on the trails, in the free places
    water = (attrs & A_WATER) != 0

    def stays(p):
        px, py = p[1], p[2]
        if not (x0 < px < x1 and y0 < py < y1):
            return True
        j, i = int(round(py / cell)) - y0 // cell, int(round(px / cell)) - x0 // cell
        if lagoon[j, i] or past[j, i] < 14 or islet[j, i] < ir + 60:
            return False
        if any(math.hypot(px - fx, py - fy) < r for fx, fy, r in FREE):
            return False
        return off[j, i] > 40 or min(_off(line, px, py) for line in lines) > GATE

    kept = [p for p in props if stays(p)]
    out = _dress(prop_types, props, rng, water, attrs, lines, hq * unit, cell)
    print("brumevase: a lagoon of %d points at %.1f px, %d props removed, %d laid; its trails "
          "%s px" % (wet.sum(), LEVEL, len(props) - len(kept), len(out),
                     ", ".join("%d" % np.hypot(*np.diff(line, axis=0).T).sum() for line in lines)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore, "props": kept + out,
            "ways": [([[int(a), int(b)] for a, b in line], HALF, "trail") for line in lines]}


def _dress(prop_types, props, rng, water, attrs, lines, h, cell):
    """The marsh's trees in uneven groups, the water's plants and beasts, the cabins, the wrecks"""
    t = prop_types.index
    out = []
    # (each kind as the island already has it: its scale, its hue, from one of its own)
    known = {}
    for p in props:
        known.setdefault(prop_types[p[0]], []).append(p)

    def look(kind):
        rows = known.get(kind) or [[0, 0, 0, 100, 0, 0]]
        one = rows[int(rng.integers(len(rows)))]
        return one[3], one[5] if len(one) > 5 else 0

    def wet(x, y, reach=0):
        j, i = int(round(y / cell)), int(round(x / cell))
        return water[j - reach:j + reach + 1, i - reach:i + reach + 1]

    def put(kind, x, y, scale=None, hue=None, turn=None, apart=22.0, afloat=False, gate=GATE,
            edge=False):
        x, y = int(x), int(y)
        if edge and (wet(x, y).any() or not wet(x, y, 1).any()):
            return False
        if not edge and (afloat and not wet(x, y).all() or not afloat and wet(x, y, 1).any()):
            return False
        if min(_off(line, x, y) for line in lines) < gate:
            return False
        if min(float(_off(walk, x, y)) for walk in WALKS) < 40:
            return False
        if any(math.hypot(x - fx, y - fy) < r for fx, fy, r in FREE):
            return False
        if any(math.hypot(q[1] - x, q[2] - y) < apart for q in out):
            return False
        own, tint = look(kind)
        out.append([t(kind), int(x), int(y), int(scale or own),
                    int(rng.integers(360) if turn is None else turn % 360),
                    int(tint if hue is None else hue)])
        return True

    from trails import facing
    for x, y, tx, ty in CABINS:
        put("fishhut", x, y, 104, 0, facing(tx - x, ty - y), apart=60)
        for _ in range(3):
            put("barrel" if rng.random() < 0.5 else "crate", x + rng.normal(0, 30),
                y + rng.normal(0, 30), rng.uniform(55, 80), 0, apart=16)
    for x, y, turn, scale in WRECKS:
        put("wreck", x, y, scale, 0, turn, apart=60, afloat=True)
    # The great trees, on the lagoon's banks: a few giants, then groups of two to five
    x0, y0, x1, y1 = MARSH
    spots = []
    for _ in range(4000):
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        spots.append((x, y, float(_lagoon(x, y, 0))))
    shoreline = [s for s in spots if s[2] < 90]
    rim = [s for s in spots if 26 < s[2] < 90]
    for x, y, _ in rim[:26]:
        put("swamptree", x, y, rng.uniform(150, 215), apart=92)
    spots = [s for s in spots if s[2] > 60]
    for x, y, d in spots[:34]:
        for _ in range(int(rng.integers(2, 6))):
            put("swamptree", x + rng.normal(0, 46), y + rng.normal(0, 46), rng.uniform(70, 135),
                apart=30)
    for kind, count, spread, (s0, s1), apart in (
            ("deadtree", 9, 30, (90, 150), 34), ("log", 10, 0, (80, 120), 40),
            ("deadwood", 16, 26, (70, 120), 26), ("fern", 40, 34, (80, 130), 15),
            ("glowshroom", 14, 26, (70, 120), 18), ("flowers", 26, 30, (80, 120), 18)):
        for x, y, _ in [spots[int(rng.integers(len(spots)))] for _ in range(count)]:
            for _ in range(int(rng.integers(1, 4)) if spread else 1):
                put(kind, x + rng.normal(0, spread or 1), y + rng.normal(0, spread or 1),
                    rng.uniform(s0, s1), apart=apart)
    # The water: reeds in tufts by the banks, lilies and their frogs, wisps, fish, flamingos
    banks = [s for s in shoreline if -30 < s[2] < 40 and
             wet(s[0], s[1], 1).any() and not wet(s[0], s[1]).any()]
    for x, y, _ in banks[:60]:
        for _ in range(int(rng.integers(3, 9))):
            put("glowreed" if rng.random() < 0.4 else "reeds", x + rng.normal(0, 13),
                y + rng.normal(0, 13), rng.uniform(75, 135), apart=8, edge=True)
    pool = [(rng.uniform(7950, 8900), rng.uniform(18420, 18840)) for _ in range(300)]
    pool = [p for p in pool if _lagoon(p[0], p[1], 0) < -34]
    for x, y in pool[:20]:
        if put("lilypads", x, y, rng.uniform(80, 120), apart=36, afloat=True) and \
                rng.random() < 0.45:
            put("frog", x, y, apart=0, afloat=True)
    for kind, count, apart in (("wisps", 7, 120), ("fish", 5, 150)):
        for x, y in pool[20:20 + 4 * count]:
            if sum(q[0] == t(kind) for q in out) < count and \
                    all(q[0] != t(kind) or math.hypot(q[1] - x, q[2] - y) > apart for q in out):
                put(kind, x, y, apart=0, afloat=True)
    for x, y in ((8846, 18420), (8010, 18560), (8660, 18170), (8600, 18830), (9340, 18420)):
        put("flamingo", x + rng.normal(0, 8), y + rng.normal(0, 8), apart=30, afloat=True)
    for x, y in ((8210, 18420), (8700, 18900), (7700, 18800)):
        put("birds", x, y, apart=30)
    for x, y in ((8826, 18310), (8790, 18287)):
        out.append([t("reeds"), x, y, 100, int(rng.integers(360)), 0])
    # (along the trails, now and then: something that grew there)
    for line in lines:
        for k in range(6, len(line) - 6, 9):
            way = line[k + 1] - line[k - 1]
            side = np.array([way[1], -way[0]]) / max(np.hypot(*way), 1e-9)
            side *= (1 if rng.random() < 0.5 else -1) * rng.uniform(34, 74)
            kind = ("swamptree", "log", "bush", "deadtree", "glowcluster")[int(rng.integers(5))]
            put(kind, *(line[k] + side), rng.uniform(75, 130), apart=34)
    return out


def light(cell, exposure, strongest):
    """The village's lights on the water and the banks at night: (light, box), as
    island1_map.py's glow maps"""
    from neon_rooftop import splash_light
    return splash_light(LIGHTS, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's Brumevase: (problems, report): its lagoon level, deep in its middle,
    wadeable under the jumps, the islet dry and cut off; the trails dry, clear and gentle"""
    cell = info["cell"]

    def at(x, y):
        return int(round(y / cell)), int(round(x / cell))

    def deep(x, y):
        a = attrs[at(x, y)]
        return bool(a & A_WATER) and not a & 0x0c
    if not attrs[at(8400, 18665)] & A_WATER:
        return ["brumevase: no lagoon"], {}
    problems = []
    for x, y in ((8250, 18650), (8420, 18680), (8780, 18470)):
        if not deep(x, y) or abs(h[at(x, y)] - LEVEL) > 0.3:
            problems.append("brumevase: not deep at (%d, %d)" % (x, y))
    for x, y, _ in FORD:
        if deep(x, y):
            problems.append("brumevase: no ford at (%d, %d)" % (x, y))
    ix, iy, ir, ih = ISLET
    if attrs[at(ix, iy)] & A_WATER or abs(h[at(ix, iy)] - ih) > 1:
        problems.append("brumevase: no islet")
    ring = [(ix + math.cos(a) * d, iy + math.sin(a) * d)
            for a in np.linspace(0, 6.28, 25) for d in (ir + 24, ir + 40, ir + 56)]
    if not all(deep(*p) for p in ring):
        problems.append("brumevase: the islet reached without the floats")
    steepest = 0.0
    types = info["propTypes"]
    solid = {types.index(k) for k in ("swamptree", "deadtree", "rock", "boulder", "log",
                                      "fishhut", "crate", "barrel", "oak", "birch")}
    from boost_pads import height_at
    for name, trail in zip(("north", "east", "west"), TRAILS):
        line = dense(trail, 8.0)
        if any(attrs[at(*p)] & A_WATER for p in line):
            problems.append("brumevase: the %s trail in the water" % name)
        up = [float(height_at(h, cell, *p)) for p in line]
        for a, b, p, q in zip(up, up[3:], line, line[3:]):
            steepest = max(steepest, abs(b - a) / max(1, math.hypot(*(q - p))))
        near = [types[p[0]] for p in props if p[0] in solid and
                WINDOW[0] < p[1] < WINDOW[2] and WINDOW[1] < p[2] < WINDOW[3] and
                _off(line, p[1], p[2]) < 18]
        if near:
            problems.append("brumevase: on the %s trail: %s" % (name, near))
    if steepest > 0.4:
        problems.append("brumevase: a trail %.0f %% steep" % (steepest * 100))
    return problems, {"brumevase": "lagoon at %.1f px, trails %.0f %% at most" % (
        LEVEL, steepest * 100)}
