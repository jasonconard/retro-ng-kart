"""
The pirates' hideout on the north-east coast, « Repaire des Forbans » (a player's idea:
« une grotte dans la montagne, un navire pirate caché dans un canal qui rejoint la mer
au nord »): on the north massif's seaward flank east of the Mine du Filon gris, where
the rock climbs from the shore (~40 px) to ~190 px within 800 px.

    the sea (y ~1 650) -> the canal (CANAL: cut south into the flank, its water the
    sea's, at its level, 140 to 180 px wide, its banks rock walls rising RISE px per px
    to the slope: a narrow gorge, the ship's masts under its rims) -> its head, a round
    basin (y ~2 310) -> the landing (LANDING: a flat shelf of rock at FLOOR, between the
    basin and the cliff) -> the cave's mouth in the cliff (MOUTH) -> the cave, straight
    south under the rock (CAVE px), shut at its end, the treasure there

The cave is an `open` tunnel under a `roof`, as Gorge rouage's mine's galleries
(gorge_mine.py, hub-tunnels.ts): a kart in its band within ROOF px of its floor is on
its floor, the karts on the rock over it drive on; its end `shut` (a wall), its mouth
open. Its mouth's face as the mine's: the strip's facets left out (A_PORTAL), the cliff
behind it rising CLIFF px per px from the floor (its rock face, its lid over the strip:
the hole hidden); the rock over the band at least check_island.py's TUNNEL_COVER over
the floor (the relief is only lowered: the plan keeps under it); the landing in front
at the floor (the tunnels' mouths' check).

The way down: a ramp (RAMP) cut into the gorge's east wall from the landing up to the
slope, then a path of its own (alpine_north.py _path, its mountain grade) to the
nearest road or path (the mine's).

The pieces: `pirateship`, the ship moored in the canal near its head, its bow to the
sea (hub-props.ts pirateShip: hull, two masts, dark sails, the skull flag, gun ports;
a poorer model afar, FAR_MODELS; solid, island.ts SOLID_PROPS; check_island.py SHIPS:
all of it on the water); `pirateprop`, the cave's and the landing's pieces (hub-props.ts
PIRATE_PROP, one mesh per variant, SPLIT_VARIANTS; none solid: the cave's walls are its
lane's edges), a bit of its 6th number each: 1 the mouth (its rock face, its lid, its
apron, two lanterns), 2 a cave segment (rough walls and roof, a lantern on a wall), 4
the cave's end (its back wall, rubble), 8 the treasure chest (open, its gold glowing),
16 the ropes and the net on the landing. The cave's pieces stand on its floor
(hub-tunnels.ts TUNNEL_PROPS). And the island's own types round them: `pier` (the
landing stage along the ship), `barrel`, `crate`, `alpinesite` 1024 (a lantern on its
post).

Their light at night (the island's glow map, a box of its own: LIGHTS): the lanterns
on the landing and at the mouth (not the cave's: one map for every height).

island1_map.py's export calls `lay` after open_lands.py's (every other site, road,
trail, tunnel and prop stays where it was; the props in the carved ground removed),
`site` with the island's sites, `light` with the far places' lights; check_island.py
calls `check`. Its random numbers: `np.random.default_rng(SEED + 7000 + n)` (n: 0 the
rocks scattered on the landing).
"""

import math

import numpy as np

from alpine_north import _ease, _off_path, _path, DRAWN, NATURAL
from tunnels import A_PORTAL, A_TUNNEL, AIRBORNE
from trails import _resample, facing

SITE_ID = "pirate-repaire"
NAME = "Repaire des Forbans"
SHIP = "pirateship"
PROP = "pirateprop"
#: pirateprop's variants (hub-props.ts PIRATE_PROP.bits)
MOUTH_BIT, SEG, END, CHEST, ROPES = 1, 2, 4, 8, 16
LANTERN = ("alpinesite", 1024)
#: The island's flags (island1_map.py A_*)
A_WATER = 0x10

#: The canal's axis from the open sea to its head (map px) and its water's half width
#: there (px)
CANAL = [(22236.0, 1600.0, 96.0), (22214.0, 1800.0, 86.0), (22190.0, 1980.0, 72.0),
         (22184.0, 2120.0, 70.0), (22184.0, 2240.0, 70.0)]
#: The rock walls round the water, the landing and the ramp: px per px up to the slope
#: (~58°), their foot this much over the water (px)
RISE = 1.6
LIP = 3.0
#: The cave's mouth in the cliff (its face's middle, map px), its way in (south: into
#: the rock), its floor (px) and the landing's: flat in front of the face (t from
#: LANDING[0] to 0, |s| up to LANDING[1] px), the water's basin over its north part
MOUTH = (22184.0, 2440.0)
INTO = (0.0, 1.0)
FLOOR = 10.0
LANDING = (-180.0, 70.0)
#: The cave (px along its axis from the face: the drawn back wall), its lane and band
#: (half, px: the drawn walls 39 px out, a kart 4 px wide each side), the engine's roof
#: over its floor; its tunnel's end 6 px short of the back wall (a kart's nose)
CAVE = 180.0
LANE, BAND = 30.0, 44.0
ROOF = 40.0
#: The mouth's face: its strip of left-out facets (px along the axis: before, after the
#: face; half); the cliff behind it rising CLIFF px per px into the rock (~75°: 82 px
#: over the floor at the strip's back, the mouth's lid over it, check_island.py's
#: TUNNEL_COVER beyond), the landing's walls' RISE beside it
STRIP = (14.0, 20.0, 48.0)
CLIFF = 3.6
#: The ramp up the gorge's east wall: from the landing's edge east (map px), its half
#: width; its top at the ground there (its grade so)
RAMP = ((22250.0, 2380.0), (22500.0, 2380.0))
RAMP_HALF = 24.0
#: The pieces (map px: x, y), their turn (degrees: facing() of a map direction), scale
#: %, variant. The cave's along its axis: its mouth at the face, three segments of 60
#: px (40 model units at scale 100), its end at the back wall
OUT = facing(-INTO[0], -INTO[1])
PIECES = [
    (PROP, MOUTH_BIT, 22184, 2440, OUT, 100),
    (PROP, SEG, 22184, 2470, OUT, 100),
    (PROP, SEG, 22184, 2530, OUT, 100),
    (PROP, SEG, 22184, 2590, OUT, 100),
    (PROP, END, 22184, 2620, OUT, 100),
    (PROP, CHEST, 22200, 2598, OUT + 20, 100),
    (PROP, ROPES, 22238, 2330, 250, 100),
    (SHIP, 0, 22184, 2150, 90, 100),
    ("pier", 0, 22232, 2302, facing(0, -1), 100),
    (LANTERN[0], LANTERN[1], 22128, 2418, 0, 100),
    (LANTERN[0], LANTERN[1], 22240, 2418, 0, 100),
    (LANTERN[0], LANTERN[1], 22246, 2300, 0, 100),
    ("barrel", 0, 22132, 2352, 0, 70),
    ("barrel", 0, 22142, 2342, 40, 68),
    ("barrel", 0, 22126, 2336, 80, 66),
    ("barrel", 0, 22264, 2398, 10, 64),
    ("crate", 0, 22150, 2390, 15, 52),
    ("crate", 0, 22140, 2398, 50, 46),
    ("crate", 0, 22226, 2346, 30, 44),
]
#: (the ship: along its model's x, its bow +x, turned 90: to the sea. Its footprint
#: (model units: stern, bow along x; half its beam), hub-props.ts PIRATE_SHIP,
#: check_island.py SHIPS: all of it on the water)
SHIP_FOOT = ((-52.0, 56.0), 15.0)
#: The plants and stones on the landing, the ramp, the water and the cut walls removed
#: (the ground moved by more than this, px), and this close to a piece (px)
MOVED = 2.0
CLEAR_AROUND = 14.0
#: Their light on the island's glow map: (sRGB, strength before the exposure, spread in
#: cells at scale 100) of the lanterns' posts and of the mouth's two lanterns
LANTERN_LIGHT = ((255, 184, 92), 0.6, 1.7)
MOUTH_LIGHT = ((255, 170, 80), 0.6, 2.4)
LIGHT_PAD = 8


def _frame():
    u = np.array(INTO, float)
    return np.array(MOUTH, float), u, np.array([-u[1], u[0]])


def _canal_distance(xs, ys):
    """The points' distance to the canal's axis (px) and its half width there"""
    best = np.full(xs.shape, np.inf)
    half = np.zeros(xs.shape)
    for (ax, ay, ah), (bx, by, bh) in zip(CANAL[:-1], CANAL[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((xs - ax) * dx + (ys - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(xs - ax - t * dx, ys - ay - t * dy)
        closer = d < best
        best = np.where(closer, d, best)
        half = np.where(closer, ah + (bh - ah) * t, half)
    return best, half


def tunnels():
    """island.json's `tunnels` of the cave (level, open under a roof, shut at its end)"""
    a, u, _ = _frame()
    b = a + u * (CAVE - 6.0)
    return [{"a": [int(round(a[0])), int(round(a[1])), FLOOR],
             "b": [int(round(b[0])), int(round(b[1])), FLOOR],
             "half": LANE, "width": BAND, "open": True, "roof": ROOF,
             "shut": [False, True]}]


def _carve(fin, cell, win, ramp_top):
    """The heights wanted in `win` (rows, cols slices): (heights, water, the face's
    strip, the cave's band)"""
    h = fin["h"]
    jj, ii = np.mgrid[win]
    xs, ys = ii * cell, jj * cell
    ground = h[win].copy()
    hard = (fin["road"] | fin["bridge"] | fin["lava"] | fin["circuit"])[win]
    lo = np.full(ground.shape, -np.inf)
    hi = np.full(ground.shape, np.inf)
    # The canal: its water at the sea's level, its walls rising from its lip
    d, half = _canal_distance(xs, ys)
    water = (d <= half) & ~hard
    hi = np.minimum(hi, np.where(water, 0.0, LIP + (d - half) * RISE))
    # The landing at the floor in front of the face, its walls rising round it
    a, u, n = _frame()
    t = (xs - a[0]) * u[0] + (ys - a[1]) * u[1]
    s = (xs - a[0]) * n[0] + (ys - a[1]) * n[1]
    out = np.hypot(np.maximum(0.0, LANDING[0] - t), np.maximum(0.0, np.abs(s) - LANDING[1]))
    front = t < 0
    lo = np.maximum(lo, np.where(front, FLOOR - out * RISE, -np.inf))
    # (behind the face line the cliff: CLIFF px per px into the rock, its walls' slope
    # beside the landing: the same at the face line, no step)
    cliff = np.hypot(np.maximum(0.0, t) * CLIFF, np.maximum(0.0, np.abs(s) - LANDING[1]) * RISE)
    hi = np.minimum(hi, FLOOR + np.where(front, out * RISE, cliff))
    # The ramp up the east wall, its top at the ground there
    (rx0, ry0), (rx1, ry1) = RAMP
    rdx, rdy = rx1 - rx0, ry1 - ry0
    length = math.hypot(rdx, rdy)
    rt = np.clip(((xs - rx0) * rdx + (ys - ry0) * rdy) / (length * length), 0, 1)
    rd = np.hypot(xs - rx0 - rt * rdx, ys - ry0 - rt * rdy)
    level = FLOOR + (ramp_top - FLOOR) * rt
    rout = np.maximum(0.0, rd - RAMP_HALF)
    # (its walls cut beside it; the ground under it raised where it dips: never by much)
    lo = np.maximum(lo, np.where(rout <= 0, level, level - rout * RISE))
    hi = np.minimum(hi, level + rout * RISE)
    new = np.clip(ground, lo, np.maximum(lo, hi))
    new = np.where(water, 0.0, new)
    new = np.where(hard, ground, new)
    strip = (np.abs(s) <= STRIP[2]) & (t >= -STRIP[0]) & (t <= STRIP[1])
    band = (t >= 0) & (t <= CAVE - 6.0) & (np.abs(s) <= BAND)
    return new, water, strip, band


def pieces(prop_types):
    """The hideout's pieces: [type, x, y, scale, turn(, variant)]"""
    out = []
    for name, variant, x, y, turn, scale in PIECES:
        if name not in prop_types:
            continue
        p = [prop_types.index(name), int(round(x)), int(round(y)), int(scale),
             int(round(turn)) % 360]
        if variant:
            p.append(int(variant))
        out.append(p)
    return out


def lay(fin, names, props, prop_types, cell, seed, trails=()):
    """The hideout carved into fin (its heights, its water: fin["water"], fin["sea"],
    the biome; its flags: A_WATER, A_PORTAL, A_TUNNEL; fin["tunnel"], fin["keep"]).
    Returns (props: those in the carved ground and by the pieces removed, the pieces
    added; its path (map px polylines, from its road to the landing); the cave's
    `tunnels`)"""
    if SHIP not in prop_types or PROP not in prop_types:
        return props, [], []
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    xs = [p[0] for p in CANAL] + [MOUTH[0] - 200, MOUTH[0] + 200, RAMP[1][0] + 200]
    ys = [p[1] for p in CANAL] + [MOUTH[1] + CAVE + 300]
    pad = 320
    win = (slice(max(0, int((min(ys) - pad) // cell)), min(rows, int((max(ys) + pad) // cell) + 2)),
           slice(max(0, int((min(xs) - pad) // cell)), min(cols, int((max(xs) + pad) // cell) + 2)))
    rx, ry = RAMP[1]
    ramp_top = float(h[int(round(ry / cell)), int(round(rx / cell))])
    before = h[win].copy()
    new, water, strip, band = _carve(fin, cell, win, ramp_top)
    h[win] = new
    # The way down: the ramp, then a path from its top to the nearest road or path
    joined = np.zeros((rows, cols), bool)
    for line in trails:
        pts = _resample(np.asarray(line, float) / cell, 0.5)
        joined[np.clip(np.round(pts[:, 1]).astype(int), 0, rows - 1),
               np.clip(np.round(pts[:, 0]).astype(int), 0, cols - 1)] = True
    joined &= ~fin["water"] & ~fin["bridge"]
    path = _path(fin, cell, props, prop_types, RAMP[1], 8.0, joined)
    report = "no path"
    ramp = _resample(np.array([RAMP[1], RAMP[0], (MOUTH[0] + 30, RAMP[0][1])]) / cell, 0.5)
    if path is not None:
        _ease(fin, path)
        # (the carving again over the eased ground: the ramp and the landing as cut)
        again, _, _, _ = _carve(fin, cell, win, ramp_top)
        h[win] = again
        report = "from (%d, %d) %d px" % (path[0, 0] * cell, path[0, 1] * cell,
                                          np.hypot(*np.diff(path, axis=0).T).sum() * cell)
        way = np.vstack([path, ramp])
    else:
        way = ramp
    moved = np.abs(h[win] - before)
    # The water: the sea's (its biome, its flags)
    wet = np.zeros((rows, cols), bool)
    wet[win] = water
    fin["water"] |= wet
    fin["sea"] |= wet
    fin["biome"][wet] = names.index("sea")
    fin["attrs"] |= np.where(wet, A_WATER, 0).astype(fin["attrs"].dtype)
    # The mouth's strip and the cave's band (check_island.py's cover, the chunks)
    flags = np.zeros((rows, cols), np.uint8)
    flags[win] = np.where(strip, A_PORTAL, np.where(band, A_TUNNEL, 0)).astype(np.uint8)
    fin["attrs"] |= flags.astype(fin["attrs"].dtype)
    tube = flags > 0
    fin["tunnel"] = fin["tunnel"] | tube if "tunnel" in fin else tube
    keep = np.zeros((rows, cols), bool)
    keep[win] = (moved > 0.05) | strip | band
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    # The props: anything on the ground moved, in the water, by a piece removed
    new_props = pieces(prop_types)
    spots = np.array([(p[1], p[2]) for p in new_props], float)
    gone = keep | wet

    def cleared(p):
        if prop_types[p[0]] in AIRBORNE:
            return False
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if 0 <= j < rows and 0 <= i < cols and gone[j, i]:
            return True
        return bool(np.min(np.hypot(spots[:, 0] - p[1], spots[:, 1] - p[2])) <
                    CLEAR_AROUND + 60 * (prop_types[p[0]] == SHIP))

    kept = [p for p in props if not cleared(p)]
    removed = len(props) - len(kept)
    # A few rocks fallen at the walls' feet round the landing (not on its middle)
    natural = [t for t in ("rock", "boulder") if t in prop_types]
    rocks = []
    for _ in range(8):
        side = rng.choice([-1, 1])
        x = MOUTH[0] + side * rng.uniform(LANDING[1] - 6, LANDING[1] + 4)
        y = MOUTH[1] + rng.uniform(-110, -40)
        j, i = int(round(y / cell)), int(round(x / cell))
        if fin["water"][j, i] or np.min(np.hypot(spots[:, 0] - x, spots[:, 1] - y)) < 24:
            continue
        rocks.append([prop_types.index(natural[int(rng.integers(len(natural)))]),
                      int(round(x)), int(round(y)), int(rng.uniform(45, 80)),
                      int(rng.uniform(0, 360))])
    kept += new_props + rocks
    segs = np.hstack([way[:-1], way[1:]]) * cell
    kept, along = _off_path(kept, prop_types, segs)
    galleries = tunnels()
    print("pirate cove: canal %d water points, landing at %.0f px, ramp to %.0f px; cave "
          "%d px; %d pieces, %d rocks; %d points moved (up to %.0f px), %d props removed, "
          "%d along the path; path %s" % (
              int(wet.sum()), FLOOR, ramp_top, CAVE, len(new_props), len(rocks),
              int((moved > 0.05).sum()), moved.max(), removed, along, report))
    return kept, [[[int(round(x * cell)), int(round(y * cell))]
                   for x, y in _resample(way, 4.0)]], galleries


def site(heights, cell):
    """island.json's site of the hideout (after the island's own: `unsigned`, `quiet`)"""
    from boost_pads import height_at
    x, y = MOUTH[0], MOUTH[1] - 70
    return {"id": SITE_ID, "name": NAME, "kind": "place", "x": int(x), "y": int(y),
            "h": round(float(height_at(heights, cell, x, y)), 1), "unsigned": True,
            "quiet": True}


def light(props, prop_types, cell, exposure, strongest):
    """The light the landing's lanterns and the mouth's cast round them at night
    (linear RGB, a pixel per cell, as island1_map.py's glow maps) and its box (cells: x,
    y, width, height); (None, None) without one"""
    from neon_rooftop import splash_light
    if PROP not in prop_types:
        return None, None
    lantern = prop_types.index(LANTERN[0]) if LANTERN[0] in prop_types else -1
    mouth = prop_types.index(PROP)
    x0, x1 = MOUTH[0] - 400, MOUTH[0] + 400
    y0, y1 = MOUTH[1] - 400, MOUTH[1] + 100
    spots = []
    for p in props:
        if not (x0 <= p[1] <= x1 and y0 <= p[2] <= y1) or len(p) < 6:
            continue
        if p[0] == lantern and p[5] == LANTERN[1]:
            c, k, r = LANTERN_LIGHT
            spots.append((p[1], p[2], c, k, r * p[3] / 100))
        elif p[0] == mouth and p[5] == MOUTH_BIT:
            c, k, r = MOUTH_LIGHT
            spots.append((p[1], p[2] - 12, c, k, r * p[3] / 100))
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's hideout: (problems, report). Its site; the canal's water at
    the sea's level, joined to the open sea; the ship on it (check_island.py SHIPS); the
    cave's tunnel and its chest on its floor"""
    from scipy import ndimage
    problems = []
    types = info["propTypes"]
    cell = info["cell"]
    if SHIP not in types:
        return problems, {}
    if not any(s["id"] == SITE_ID for s in info["sites"]):
        problems.append("the pirate cove: no site %s" % SITE_ID)
    water = ((attrs & A_WATER) > 0) & ((attrs & 0x40) == 0)
    labels, _ = ndimage.label(water)
    head = CANAL[-1]
    sea = labels[0, 0]
    at_head = labels[int(head[1] // cell), int(head[0] // cell)]
    if not at_head or at_head != sea:
        problems.append("the pirate cove: its canal's head (%d, %d) off the open sea" % (
            head[0], head[1]))
    ships = [p for p in props if types[p[0]] == SHIP]
    if len(ships) != 1:
        problems.append("the pirate cove: %d ships (1 wanted)" % len(ships))
    caves = [t for t in info.get("tunnels", []) if
             abs(t["a"][0] - MOUTH[0]) < 2 and abs(t["a"][1] - MOUTH[1]) < 2]
    if len(caves) != 1:
        problems.append("the pirate cove: its cave not in the tunnels")
    chest = [p for p in props if types[p[0]] == PROP and len(p) > 5 and p[5] == CHEST]
    if len(chest) != 1:
        problems.append("the pirate cove: %d treasure chests (1 wanted)" % len(chest))
    landing = float(h[int((MOUTH[1] - 70) // cell), int(MOUTH[0] // cell)])
    if abs(landing - FLOOR) > 1.5:
        problems.append("the pirate cove: its landing at %.1f px, not %.0f" % (
            landing, FLOOR))
    return problems, {"pirate cove": "landing %.0f px, %d pieces" % (
        landing, sum(1 for p in props if types[p[0]] in (SHIP, PROP)))}
