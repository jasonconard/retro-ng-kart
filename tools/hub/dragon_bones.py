"""
A player's idea: lost in the pale rock waste north-east of Frost Peak (around 21 441,
4 235), the skeleton of a gigantic dragon lying in the snow, ~600 px from its skull to
the end of its tail, half sunk here and there. The kart drives right through its rib
cage, under its arches, as through a tunnel.

One prop type, `dragonbone`, drawn in variants (hub-props.ts dragonBoneParts, the
prop's 6th number's low bits), placed in several instances to make up the skeleton:

- 1: the skull (~100 long, horned, its jaw ajar on the ground, its orbits empty);
- 2: a segment of the rib cage: a vertebra on top (its spine along the model's x) and
  a pair of ribs arching down either side to the ground (along its y, the kart under
  them). RIBS segments in a row along the skeleton's axis, RIB_STEP px apart, a little
  smaller toward both ends (RIB_SIZES);
- 4: the spine going down from the cage's top to the ground (along its y, curving):
  the neck (to the skull) at the cage's front, the tail's root at its back;
- 8: the pelvis on the cage's last segment;
- 16: a segment of the tail lying on the ground (along -y, tapering): TAIL_TURNS, each
  smaller (TAIL_SHRINK) and turned from the last (the tail snakes);
- 32: the tail's bony tip;
- 64: a wing's bones (arm raised, fingers fanning to the ground, rags of membrane):
  one spread out, one folded back;
- 128: a clawed leg lying outward from the body: four.

The ground is rough there (the waste's slope, ~0.3): each piece follows it as the
mountain roads' pieces do (island.ts SLOPED_PROPS `dragonbone` DRAGON_SPAN): its hue
over the span carries its grade along its model's y (each rib's feet on their own
ground, the neck's and the tail's ends down on theirs) and its lift (the cage's arches
level with their feet's middle). The skeleton's axis runs along the slope (across its
gradient, GRADE_REACH round TARGET): the cage's floor level from end to end, the kart
through it in a straight line.

What stops the kart (island.ts SOLID_VARIANTS): the ribs' feet, the skull and the legs;
nothing between the feet (the passage, ~110 px wide, ~90 px under the vertebrae), the
spine, the tail and the wings (low, driven over). The props in the way (the waste's
pebbles, boulders, rocks, firs) are taken away: within CLEAR px of the skeleton's bones
and in the cage's passage, PASSAGE_END px beyond its ends.

The landmarks (island1_map.py LANDMARK_VARIANTS): the skull, the cage, the spine, the
pelvis and the wings, seen from afar. The engine draws each piece in its variant's own
mesh (hub-props.ts SPLIT_VARIANTS): each instance runs its own piece's vertices only.

The snow waste round it (snow_waste): the pale rock round the skeleton turned to snow
(the snow biome: its ground, its weather, the frost on the props) over SNOW_RADIUS px,
its edge pushed in and out by smooth noises (SNOW_WARP: no round line), broken into
patches as it thins out into the rock (SNOW_FADE, SNOW_PATCH), the hollows and flats
keeping more of it; only on the rock and the taiga (SNOWABLE), never on the water, a
road, a bridge, the lava nor a circuit. On it: the waste's pines snowed under
(`snowpine`), a few snowed firs and boulders scattered (FIRS, BOULDERS: by position,
away from the bones, the passage and the roads), and snowdrifts (`frostprop` 1, Frost
Peak's: the kart drives over them) half burying the tail, the legs' claws, the wings'
fingers and the ribs' feet outside the cage, all lying with the wind (DRIFT_WIND); none
in the passage.

Random numbers: `np.random.default_rng(SEED + 2640)` (which side the neck turns to, the
small turns of the neck, the tail and the wings), `SEED + 2645` for the snow (its
noises, the drifts; the firs and boulders by position, local_random.py).
island1_map.py's place_props calls place_dragon_bones last (after the dinosaur egg):
nothing else moved.
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_uniform

#: The player's point (map px): the cage's middle
TARGET = (21441, 4235)
#: The props' scale (a model unit ~1 px: 0.67 x 1.5)
SCALE = 67
HUB_PROP_SCALE = 1.5
#: The slope's direction read over this far round TARGET (px)
GRADE_REACH = 320
#: The rib cage: segments, px between them, their size (share of SCALE)
RIBS = 8
RIB_STEP = 26
RIB_SIZES = (0.92, 0.97, 1.0, 1.02, 1.02, 1.0, 0.97, 0.92)
#: The models' sizes (model units, hub-props.ts DRAGON_BONE): a rib's foot from the
#: spine (along y), the spine's piece going down (its chord along y), the tail's
#: segment, the skull's, the wing's and the leg's length (along y)
RIB_FOOT = 58
SPINE_LENGTH = 120
TAIL_LENGTH = 85
SKULL_LENGTH = 100
WING_LENGTH = 170
LEG_LENGTH = 80
#: The tail's segments: their turn from the last (degrees), each smaller by this
TAIL_TURNS = (24, -32, 26)
#: The skull's size (share of SCALE): bigger than the cage's bones
SKULL_SIZE = 1.25
TAIL_SHRINK = 0.74
#: The variants' bits
SKULL, RIB, SPINE, PELVIS, TAIL, TAIL_TIP, WING, LEG = 1, 2, 4, 8, 16, 32, 64, 128
#: The slope's span (island.ts SLOPED_PROPS: the bits under it), its codes (as
#: mountain_roads.py: grade in hundredths + SLOPE_ZERO, lift in tenths of px +
#: LIFT_ZERO)
DRAGON_SPAN = 256
SLOPE_ZERO = 64
SLOPE_CODES = 128
LIFT_ZERO = 32
GRADE_MAX = 0.6
LIFT_MAX = 20.0
#: The props taken away: within CLEAR px of a bone's point, in the cage's passage (its
#: half width) and PASSAGE_END px beyond its ends; the birds left flying
CLEAR = 44
PASSAGE_HALF = 80
PASSAGE_END = 200
KEEP = {"birds", "butterflies"}
#: The snow waste: its radius round TARGET (px), its edge moved in and out by smooth
#: noises ((px at most, features in cells)), the snow full SNOW_FADE[0] px inside the
#: edge, gone SNOW_FADE[1] px outside it, patches (a finer noise, features in cells,
#: its weight) breaking it up there; the relief (hollows: the ground under its blur over
#: HOLLOW_BLUR cells, px for a full share; steep: px of height per cell) and weights
SNOW_RADIUS = 560
SNOW_WARP = ((150, 14), (60, 5))
SNOW_FADE = (-230, 210)
SNOW_PATCH = ((2, 0.45), (5, 0.55))
SNOW_PATCH_W = 0.55
HOLLOW_BLUR, HOLLOW_PX, HOLLOW_W = 5, 14, 0.25
STEEP_SNOW, STEEP_W = (8, 22), 0.3
SNOWABLE = ("rock", "taiga")
#: The firs and boulders on the snow: per million px² (on a GRID px grid, jittered),
#: within FIRS_REACH px of TARGET; their scales (%); their clearance (px) from a bone,
#: the passage's axis (beyond its ends too), a road, another prop; no fir steeper
#: (px per cell)
GRID = 60
FIRS, BOULDERS = 26, 16
FIRS_REACH = 560
FIR_SCALE, BOULDER_SCALE = (70, 135), (80, 150)
BONE_KEEP = 70
PASSAGE_KEEP = 130
ROAD_KEEP = 3
PROP_KEEP = 26
STEEP = 17
#: The drifts (`frostprop` 1): their scale (%), the wind's direction (degrees on the
#: map, the drifts' long side along it, a little spread)
DRIFT = 1
DRIFT_SCALE = (190, 290)
DRIFT_WIND = 35
DRIFT_SPREAD = 14


def _ground(h, cell, x, y):
    """The ground's height at (x, y) (map px), bilinear"""
    gi, gj = x / cell, y / cell
    i0 = int(np.clip(math.floor(gi), 0, h.shape[1] - 2))
    j0 = int(np.clip(math.floor(gj), 0, h.shape[0] - 2))
    fi, fj = min(1.0, max(0.0, gi - i0)), min(1.0, max(0.0, gj - j0))
    top = h[j0, i0] * (1 - fi) + h[j0, i0 + 1] * fi
    bottom = h[j0 + 1, i0] * (1 - fi) + h[j0 + 1, i0 + 1] * fi
    return float(top * (1 - fj) + bottom * fj)


def _turn(d, degrees):
    """A direction (map px, y down) turned by `degrees` (counterclockwise as seen on the
    map with north up)"""
    a = math.radians(degrees)
    # (map y down: a turn to the left on the map is clockwise in its numbers)
    return (d[0] * math.cos(a) + d[1] * math.sin(a), -d[0] * math.sin(a) + d[1] * math.cos(a))


def _rotation(d):
    """The prop's turn (degrees) putting its model's +y along d (map px, y down):
    island.ts solidEntries, its y along map (-sin, -cos)"""
    return int(round(math.degrees(math.atan2(-d[0], -d[1])))) % 360


def _hue(bit, grade=0.0, lift=0.0):
    """A variant's bit and its slope (island.ts propSlope) in its hue"""
    g = int(round(max(-GRADE_MAX, min(GRADE_MAX, grade)) * 100)) + SLOPE_ZERO
    lf = int(round(max(-3.2, min(LIFT_MAX, lift)) * 10)) + LIFT_ZERO
    return (lf * SLOPE_CODES + g) * DRAGON_SPAN + bit


def dragon_pieces(h, cell, seed):
    """The skeleton's pieces: (bit, x, y, scale, rot, hue) and its bones' points (x, y)
    with the cage's passage (its middle, axis, half length)"""
    rng = np.random.default_rng(seed)
    cx, cy = TARGET
    r = GRADE_REACH
    gx = (_ground(h, cell, cx + r, cy) - _ground(h, cell, cx - r, cy)) / (2 * r)
    gy = (_ground(h, cell, cx, cy + r) - _ground(h, cell, cx, cy - r)) / (2 * r)
    n = math.hypot(gx, gy) or 1.0
    up = (gx / n, gy / n)  # uphill
    # (the axis across the slope, toward the east)
    u = (-up[1], up[0])
    if u[0] < 0:
        u = (-u[0], -u[1])
    k = SCALE / 100 * HUB_PROP_SCALE
    at = lambda x, y: _ground(h, cell, x, y)  # noqa: E731
    pieces = []
    bones = []
    # (the drifts' spots: where they half bury a bone)
    drifts = []

    def along(d, length, x, y):
        """grade along d over `length` px from (x, y), and the end"""
        ex, ey = x + d[0] * length, y + d[1] * length
        return (at(ex, ey) - at(x, y)) / length, (ex, ey)

    def put(bit, x, y, size, d, grade=0.0, lift=0.0):
        pieces.append((bit, int(round(x)), int(round(y)), int(round(SCALE * size)),
                       _rotation(d), _hue(bit, grade, lift)))

    # The rib cage: its spine along the axis (the model's x), its ribs across (its y)
    across = (u[1], -u[0])
    cage = []
    for i in range(RIBS):
        s = (i - (RIBS - 1) / 2) * RIB_STEP
        x, y = cx + u[0] * s, cy + u[1] * s
        size = RIB_SIZES[i]
        foot = RIB_FOOT * k * size
        a = at(x + across[0] * foot, y + across[1] * foot)
        b = at(x - across[0] * foot, y - across[1] * foot)
        grade = (a - b) / (2 * foot)
        lift = (a + b) / 2 - at(x, y)
        put(RIB, x, y, size, across, grade, lift)
        cage.append((x, y, size, grade, lift))
        for t in np.linspace(-1, 1, 7):
            bones.append((x + across[0] * foot * t, y + across[1] * foot * t))
    # The neck: from the cage's front down to the ground, to one side (drawn), the
    # skull beyond it; the tail's root from its back to the other side
    side = 1 if rng.random() < 0.5 else -1
    fx, fy, fsize, _, flift = cage[-1]
    neck = _turn(u, side * (34 + rng.uniform(-6, 6)))
    length = SPINE_LENGTH * k * fsize
    grade, (nx, ny) = along(neck, length, fx, fy)
    put(SPINE, fx, fy, fsize, neck, grade - flift / length, flift)
    skull = _turn(neck, side * (16 + rng.uniform(-6, 6)))
    length = SKULL_LENGTH * k
    grade, _ = along(skull, length * SKULL_SIZE, nx, ny)
    put(SKULL, nx, ny, SKULL_SIZE, skull, grade)
    for t in np.linspace(0, 1, 6):
        bones.append((fx + (nx - fx) * t, fy + (ny - fy) * t))
        bones.append((nx + skull[0] * length * SKULL_SIZE * t,
                      ny + skull[1] * length * SKULL_SIZE * t))
    bx, by, bsize, bgrade, blift = cage[0]
    put(PELVIS, bx, by, bsize, across, bgrade, blift)
    root = _turn((-u[0], -u[1]), side * (30 + rng.uniform(-6, 6)))
    length = SPINE_LENGTH * k * bsize
    grade, (tx, ty) = along(root, length, bx, by)
    put(SPINE, bx, by, bsize, root, grade - blift / length, blift)
    for t in np.linspace(0, 1, 6):
        bones.append((bx + (tx - bx) * t, by + (ty - by) * t))
    # The tail snaking on the ground: each segment from its big end (the model's y 0)
    # along its -y
    heading, size = root, 0.9
    for turn in TAIL_TURNS:
        heading = _turn(heading, side * (turn + rng.uniform(-5, 5)))
        length = TAIL_LENGTH * k * size
        ex, ey = tx + heading[0] * length, ty + heading[1] * length
        grade = (at(tx, ty) - at(ex, ey)) / length
        put(TAIL, tx, ty, size, (-heading[0], -heading[1]), grade)
        for t in np.linspace(0, 1, 5):
            bones.append((tx + (ex - tx) * t, ty + (ey - ty) * t))
        drifts.append((tx + (ex - tx) * 0.55, ty + (ey - ty) * 0.55))
        tx, ty, size = ex, ey, size * TAIL_SHRINK
    heading = _turn(heading, -side * 18)
    put(TAIL_TIP, tx, ty, size, (-heading[0], -heading[1]))
    bones.append((tx + heading[0] * 20 * size, ty + heading[1] * 20 * size))
    drifts.append((tx + heading[0] * 12 * size, ty + heading[1] * 12 * size))
    # The wings: from the cage's shoulders, one spread out and back on the neck's side,
    # the other folded back along the body; the legs lying outward, clawed
    shoulder = (RIBS - 3 - (RIBS - 1) / 2) * RIB_STEP
    for w, (spread, size) in enumerate(((58 + rng.uniform(-6, 6), 1.0),
                                        (22 + rng.uniform(-5, 5), 0.8))):
        lateral = side if w == 0 else -side
        out = (across[0] * lateral, across[1] * lateral)
        x = cx + u[0] * shoulder + out[0] * (RIB_FOOT + 10) * k
        y = cy + u[1] * shoulder + out[1] * (RIB_FOOT + 10) * k
        # (turned from straight out toward the tail)
        d = _toward(out, (-u[0], -u[1]), math.radians(90 - spread))
        length = WING_LENGTH * k * size
        grade, _ = along(d, length, x, y)
        put(WING, x, y, size, d, grade)
        for t in np.linspace(0, 1, 9):
            bones.append((x + d[0] * length * t, y + d[1] * length * t))
        drifts.append((x + d[0] * length * 0.85, y + d[1] * length * 0.85))
    for s, toward in (((RIBS - 1.5 - (RIBS - 1) / 2) * RIB_STEP, 1),
                      ((0.5 - (RIBS - 1) / 2) * RIB_STEP, -1)):
        for lateral in (1, -1):
            out = (across[0] * lateral, across[1] * lateral)
            x = cx + u[0] * s + out[0] * (RIB_FOOT + 8) * k
            y = cy + u[1] * s + out[1] * (RIB_FOOT + 8) * k
            # (its foot turned forward or back, 20 to 30 degrees from straight out)
            lean = (20 + rng.uniform(0, 10)) * toward
            d = _toward(out, u, math.radians(lean))
            length = LEG_LENGTH * k
            grade, _ = along(d, length, x, y)
            put(LEG, x, y, 1.0, d, grade)
            for t in np.linspace(0, 1, 5):
                bones.append((x + d[0] * length * t, y + d[1] * length * t))
            drifts.append((x + d[0] * length * 0.9, y + d[1] * length * 0.9))
    half = (RIBS - 1) / 2 * RIB_STEP
    # (the ribs' feet outside the cage, every other one, both sides: never in the
    # passage)
    for i in range(1, RIBS, 3):
        x, y, size = cage[i][:3]
        for lateral in (1, -1):
            out = (RIB_FOOT * k * size + 18) * lateral
            drifts.append((x + across[0] * out, y + across[1] * out))
    return pieces, bones, ((cx, cy), u, half), drifts


def _toward(d, t, angle):
    """d turned by `angle` (rad) toward t (both unit, perpendicular)"""
    return (d[0] * math.cos(angle) + t[0] * math.sin(angle),
            d[1] * math.cos(angle) + t[1] * math.sin(angle))


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _noise(rng, shape, feature):
    """A smooth noise in -1..1 over `shape` cells, features of `feature` cells"""
    g = rng.uniform(-1, 1, (shape[0] // feature + 3, shape[1] // feature + 3))
    return np.clip(ndimage.zoom(g, feature, order=3)[:shape[0], :shape[1]], -1, 1)


def snow_waste(fin, names, cell, rng):
    """The rock round the skeleton turned to snow (see above): the points snowed (bool,
    cells, in the window) and the window"""
    rows, cols = fin["h"].shape
    cx, cy = TARGET[0] / cell, TARGET[1] / cell
    m = int((SNOW_RADIUS + max(a for a, _ in SNOW_WARP) + SNOW_FADE[1]) / cell) + 4
    win = (slice(max(0, int(cy) - m), min(rows, int(cy) + m + 1)),
           slice(max(0, int(cx) - m), min(cols, int(cx) + m + 1)))
    biome = fin["biome"][win]
    shape = biome.shape
    J, I = np.mgrid[win[0], win[1]]
    d = np.hypot(I - cx, J - cy) * cell
    warp = sum(a * _noise(rng, shape, f) for a, f in SNOW_WARP)
    patches = sum(w * _noise(rng, shape, f) for f, w in SNOW_PATCH)
    score = 1 - _smoothstep(SNOW_FADE[0], SNOW_FADE[1], d - SNOW_RADIUS + warp)
    # (the patches where it thins out only: full snow round the skeleton)
    edge = _smoothstep(SNOW_RADIUS * 0.55, SNOW_RADIUS, d)
    score += SNOW_PATCH_W * patches * edge
    h = fin["h"][win]
    gy, gx = np.gradient(h)
    slope = np.hypot(gx, gy)
    hollow = np.clip((ndimage.gaussian_filter(h, HOLLOW_BLUR) - h) / HOLLOW_PX, -1, 1)
    score += (HOLLOW_W * hollow - STEEP_W * _smoothstep(*STEEP_SNOW, slope)) * edge
    hard = fin["water"] | fin["sea"] | fin["lava"] | fin["bridge"] | fin["road"]
    for key in ("circuit", "hole"):
        if key in fin:
            hard = hard | fin[key]
    snowable = np.isin(biome, [names.index(b) for b in SNOWABLE])
    snow = (score > 0.5) & snowable & ~hard[win]
    fin["biome"][win] = np.where(snow, names.index("snow"), biome)
    return snow, win, slope


def _dress_snow(fin, props, prop_types, cell, seed, rng, snow, win, slope, bones,
                passage, drifts):
    """The props on the snow (see above): the pines snowed under, the firs, boulders
    and drifts added; the props, the count of pines snowed and of each type added"""
    (cx, cy), u, half = passage
    j0, i0 = win[0].start, win[1].start

    def snowed(x, y):
        j, i = int(round(y / cell)) - j0, int(round(x / cell)) - i0
        return 0 <= j < snow.shape[0] and 0 <= i < snow.shape[1] and bool(snow[j, i])

    def in_passage(x, y, keep):
        dx, dy = x - cx, y - cy
        s = dx * u[0] + dy * u[1]
        t = -dx * u[1] + dy * u[0]
        return abs(s) <= half + PASSAGE_END and abs(t) <= keep

    pine, snowpine = prop_types.index("pine"), prop_types.index("snowpine")
    boulder = prop_types.index("boulder")
    out, n_snowed = [], 0
    for p in props:
        if p[0] == pine and snowed(p[1], p[2]):
            p = [snowpine, *p[1:]]
            n_snowed += 1
        out.append(p)
    hard = fin["road"] | fin["bridge"] | fin["water"] | fin["lava"]
    if "circuit" in fin:
        hard = hard | fin["circuit"]
    hard = ndimage.binary_dilation(hard, iterations=ROAD_KEEP)
    near = np.array([p[1:3] for p in out if abs(p[1] - cx) < 900 and abs(p[2] - cy) < 900]
                    or np.zeros((0, 2)), float)
    taken = [tuple(q) for q in near]

    def free(x, y, keep):
        return all(math.hypot(x - q[0], y - q[1]) >= keep for q in taken)

    added = []
    g0x, g0y = int((cx - FIRS_REACH) // GRID), int((cy - FIRS_REACH) // GRID)
    g1x, g1y = int((cx + FIRS_REACH) // GRID), int((cy + FIRS_REACH) // GRID)
    for gy in range(g0y, g1y + 1):
        for gx in range(g0x, g1x + 1):
            r = local_uniform(seed, gx, gy, n=5)
            x = (gx + 0.15 + 0.7 * r[0]) * GRID
            y = (gy + 0.15 + 0.7 * r[1]) * GRID
            if math.hypot(x - cx, y - cy) > FIRS_REACH:
                continue
            per = GRID * GRID / 1e6
            if r[2] < FIRS * per:
                kind, scale = snowpine, FIR_SCALE
            elif r[2] < (FIRS + BOULDERS) * per:
                kind, scale = boulder, BOULDER_SCALE
            else:
                continue
            j, i = int(round(y / cell)), int(round(x / cell))
            if not snowed(x, y) or hard[j, i] or slope[j - j0, i - i0] > STEEP:
                continue
            if in_passage(x, y, PASSAGE_KEEP) or \
                    np.hypot(bones[:, 0] - x, bones[:, 1] - y).min() < BONE_KEEP:
                continue
            if not free(x, y, PROP_KEEP):
                continue
            taken.append((x, y))
            added.append([kind, int(round(x)), int(round(y)),
                          int(scale[0] + (scale[1] - scale[0]) * r[3]), int(r[4] * 360)])
    frost = prop_types.index("frostprop")
    for x, y in drifts:
        if in_passage(x, y, PASSAGE_HALF - 12) or hard[int(round(y / cell)),
                                                       int(round(x / cell))]:
            continue
        rot = int(DRIFT_WIND + rng.uniform(-DRIFT_SPREAD, DRIFT_SPREAD)) % 360
        added.append([frost, int(round(x)), int(round(y)),
                      int(rng.uniform(*DRIFT_SCALE)), rot, DRIFT])
    kinds = [prop_types[a[0]] for a in added]
    counts = {t: kinds.count(t) for t in ("snowpine", "boulder", "frostprop")}
    return out + added, n_snowed, counts


def place_dragon_bones(fin, names, props, prop_types, cell, seed, snow_seed):
    """The props with the dragon's skeleton added (those in its way taken away), the
    snow waste round it (`snow_seed`'s random numbers: see above)"""
    pieces, bones, ((cx, cy), u, half), drifts = dragon_pieces(fin["h"], cell, seed)
    bones = np.array(bones)
    kind = prop_types.index("dragonbone")

    def in_way(p):
        if prop_types[p[0]] in KEEP:
            return False
        dx, dy = p[1] - cx, p[2] - cy
        s = dx * u[0] + dy * u[1]
        t = -dx * u[1] + dy * u[0]
        if abs(s) <= half + PASSAGE_END and abs(t) <= PASSAGE_HALF:
            return True
        return bool((np.hypot(bones[:, 0] - p[1], bones[:, 1] - p[2]) < CLEAR).any())

    near = [p for p in props if abs(p[1] - cx) < 800 and abs(p[2] - cy) < 800]
    gone = {id(p) for p in near if in_way(p)}
    kept = [p for p in props if id(p) not in gone]
    print("dragon bones: %d pieces round (%d, %d), axis (%.2f, %.2f), %d props taken "
          "away" % (len(pieces), cx, cy, u[0], u[1], len(gone)))
    rng = np.random.default_rng(snow_seed)
    snow, win, slope = snow_waste(fin, names, cell, rng)
    kept, n_snowed, counts = _dress_snow(fin, kept, prop_types, cell, snow_seed, rng, snow, win,
                                 slope, bones, ((cx, cy), u, half), drifts)
    print("dragon's snow waste: %d points snowed, %d pines snowed; %d firs, %d boulders, "
          "%d drifts added" % (int(snow.sum()), n_snowed, counts["snowpine"],
                               counts["boulder"], counts["frostprop"]))
    return kept + [[kind, x, y, scale, rot, hue] for _, x, y, scale, rot, hue in pieces]
