"""
The jungle's undergrowth, over its whole biome: a plain lawn under spaced trees before. Sown in
uneven bouquets, thick in places and bare in others (a slow noise: `thick`), the last of the
props so that nothing else moves:

- `undergrowth`, the only new prop type (hub-props.ts, props/undergrowth.ts; a variant a piece):
  a clump of great leaves (LEAF), heliconias in flower (BLOOM), a thicket (THICKET), a mossy
  rock and its ferns (ROCK, the only one stopping the kart);
- the types already there: ferns, bamboo, trees closer together, fallen trunks, flowers.

Kept clear: the roads, trails and lanes (their edge; the trunks, rocks and logs farther), the
challenges' courses, starts and people, the circuits, the arenas, the decks and platforms, the
doors, the steles, the rare animals' spots, the water, the steep slopes and PLACES (what the
game itself lays there). Its own random numbers (SEED + 34500).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

LEAF, BLOOM, THICKET, ROCK = 1, 2, 4, 8
KIND = "undergrowth"
#: The bouquets' grid (px, moved by ±45 %); the share kept at its thickest
STEP, KEEP = 92.0, 0.95
#: The slow noise: its two sizes (px); under BARE (0..1) a clearing, over FULL the thickest
SIZES, BARE, FULL = (900.0, 330.0), 0.36, 0.62
#: The bouquets: their weight in thin and thick jungle, [(type, variant, how many, scale %,
#: how far from its middle px)]
BOUQUETS = [
    # (a thicket and its leaves)
    (2, 6, [(KIND, THICKET, (1, 2), (65, 115), 16), (KIND, LEAF, (2, 4), (55, 110), 30),
            ("fern", 0, (1, 3), (100, 170), 36)]),
    # (a bed of ferns)
    (5, 4, [("fern", 0, (4, 8), (90, 170), 30), (KIND, LEAF, (0, 1), (55, 85), 20)]),
    # (flowers in the light)
    (4, 2, [(KIND, BLOOM, (2, 4), (60, 95), 24), ("flowers", 0, (1, 3), (90, 140), 34)]),
    # (trees standing together, their foot hidden)
    (1, 5, [("jungletree", 0, (2, 4), (75, 150), 44), (KIND, THICKET, (0, 1), (65, 100), 30),
            (KIND, LEAF, (1, 3), (55, 100), 40)]),
    # (bamboo)
    (1, 1.6, [("bamboo", 0, (3, 6), (80, 130), 28), ("fern", 0, (1, 3), (100, 160), 34)]),
    # (a fallen trunk, a mossy rock)
    (1, 1, [("log", 0, (1, 1), (85, 125), 4), ("fern", 0, (2, 4), (100, 170), 26),
            (KIND, BLOOM, (0, 1), (60, 85), 26)]),
    (1, 1.4, [(KIND, ROCK, (1, 2), (70, 170), 22), ("fern", 0, (1, 3), (100, 160), 32),
              (KIND, LEAF, (0, 2), (55, 85), 32)]),
]
#: What stops the kart: kept farther from the ways and the courses, apart from each other
SOLID = {"jungletree": 30.0, "bamboo": 22.0, "log": 34.0, KIND: 24.0}
#: px from a way's edge: the soft plants (drawn on its verge), the solid ones
VERGE, TRUNK_VERGE = 9.0, 22.0
#: px from a course's point, a door, a stele, a rare animal: soft, solid
COURSE, COURSE_SOLID, DOOR, STELE, RARE = 30.0, 62.0, 44.0, 34.0, 46.0
#: The steepest ground sown (px a px)
STEEP = 0.55
#: Places the game lays by itself, or already dressed: x, y, r
PLACES = [(20876, 9000, 340), (19950, 10560, 470), (20033, 11150, 150), (20033, 11240, 160),
          (19500, 11170, 116), (20490, 10080, 90), (19420, 10860, 76), (20560, 10630, 100),
          (20310, 11180, 58), (19829, 9700, 66), (20640, 10469, 60), (19580, 10226, 62), (24521, 8850, 420),
          (25827, 10631, 330), (25493, 10833, 150), (25540, 10110, 46), (25905, 11090, 46),
          (26560, 10075, 46), (25300, 10540, 46)]
#: At most so many of a type on the island (hub-props.ts MAX_PER_TYPE: 12 000)
MOST = 11000
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _noise(shape, cell, size, rng):
    """A smooth noise, 0..1 (its ranks: as much of it under 0.3 as over 0.7)"""
    step = size / cell
    knots = rng.uniform(0, 1, (int(shape[0] / step) + 5, int(shape[1] / step) + 5))
    jj, ii = np.mgrid[0:shape[0], 0:shape[1]]
    return ndimage.map_coordinates(knots, [jj / step + 1, ii / step + 1], order=3)


def _axes(roads, halves, step=12.0):
    """Every way's axis: a tree of its points for each half width"""
    by = {}
    for road, half in zip(roads, halves):
        p = np.asarray(road, float)
        for a, b in zip(p[:-1], p[1:]):
            n = max(1, int(np.hypot(*(b - a)) // step))
            by.setdefault(float(half), []).append(a + (b - a) * np.linspace(0, 1, n + 1)[:, None])
    return [(half, cKDTree(np.vstack(points))) for half, points in by.items()]


def sow(props, prop_types, h, attrs, biomes, names, circuit, roads, halves, lines, doors, rares,
        arenas, cell, seed):
    """The bouquets, added to the island's props. `lines`: the decks' axes; `rares`: the rare
    animals' spots; `arenas`: (x, y, radius)"""
    from bare_slopes import course_points
    rng = np.random.default_rng(seed)
    jungle = biomes == names.index("jungle")
    jj, ii = np.nonzero(jungle)
    j0, i0, j1, i1 = jj.min(), ii.min(), jj.max() + 1, ii.max() + 1
    win = (slice(j0, j1), slice(i0, i1))
    shape = (j1 - j0, i1 - i0)
    noise = 0.62 * _noise(shape, cell, SIZES[0], rng) + 0.38 * _noise(shape, cell, SIZES[1], rng)
    ranks = np.empty(noise.size)
    ranks[noise.ravel().argsort()] = np.linspace(0, 1, noise.size)
    thick = np.clip((ranks.reshape(shape) - BARE) / (FULL - BARE), 0, 1)
    gy, gx = np.gradient(h[win], cell)
    free = jungle[win] & (np.hypot(gx, gy) < STEEP)
    flat = attrs[win]
    free &= ~ndimage.binary_dilation((flat & (A_WATER | A_BRIDGE | A_LAVA)) != 0, iterations=1)
    free &= ~ndimage.binary_dilation(circuit[win], iterations=3)
    ways = _axes(roads, halves)
    course = cKDTree(course_points())
    decks = cKDTree(np.vstack([np.asarray(line, float)[:, :2] for line in lines]))
    doors = cKDTree(np.asarray(list(doors) or [(-1e6, -1e6)], float))
    steles = [p[1:3] for p in props if prop_types[p[0]] in ("hintstele", "signpost")]
    steles = cKDTree(np.asarray(steles or [(-1e6, -1e6)], float))
    rare = cKDTree(np.asarray(list(rares) or [(-1e6, -1e6)], float))
    # (what already stands there: no trunk in a trunk)
    small = {prop_types.index(k) for k in ("grass", "flowers", "pebbles", "fern", "birds",
                                           "butterflies", "bush", "deadwood", "parrot")}
    x0, y0, x1, y1 = i0 * cell, j0 * cell, i1 * cell, j1 * cell
    stood = np.array([p[1:3] for p in props if p[0] not in small and
                      x0 - 200 < p[1] < x1 + 200 and y0 - 200 < p[2] < y1 + 200], float)
    stood = cKDTree(stood)
    counts = np.bincount([p[0] for p in props], minlength=len(prop_types))
    out = []
    laid = {}

    def fits(kind, variant, x, y):
        j, i = int(round(y / cell)) - j0, int(round(x / cell)) - i0
        if not (0 <= j < shape[0] and 0 <= i < shape[1] and free[j, i]):
            return False
        solid = kind in SOLID and (kind != KIND or variant == ROCK)
        if min(tree.query((x, y))[0] - half for half, tree in ways) < \
                (TRUNK_VERGE if solid else VERGE):
            return False
        if course.query((x, y))[0] < (COURSE_SOLID if solid else COURSE):
            return False
        if doors.query((x, y))[0] < DOOR or steles.query((x, y))[0] < STELE or \
                rare.query((x, y))[0] < RARE or decks.query((x, y))[0] < 60:
            return False
        if any(math.hypot(x - px, y - py) < r for px, py, r in PLACES) or \
                any(math.hypot(x - px, y - py) < r + 30 for px, py, r in arenas):
            return False
        if stood.query((x, y))[0] < (SOLID[kind] if solid else 9):
            return False
        # (apart from the bouquets' own: by a coarse grid)
        reach = SOLID[kind] if solid else 11
        a, b = int(x // 48), int(y // 48)
        return all(math.hypot(x - q[0], y - q[1]) >= max(reach if q[2] else 11, 11)
                   for da in (-1, 0, 1) for db in (-1, 0, 1)
                   for q in laid.get((a + da, b + db), ()))

    thin_w = np.array([b[0] for b in BOUQUETS], float)
    thick_w = np.array([b[1] for b in BOUQUETS], float)
    for y in np.arange(y0 + STEP / 2, y1, STEP):
        for x in np.arange(x0 + STEP / 2, x1, STEP):
            draw = rng.random(4)
            bx, by = x + (draw[0] - 0.5) * 0.9 * STEP, y + (draw[1] - 0.5) * 0.9 * STEP
            j, i = int(round(by / cell)) - j0, int(round(bx / cell)) - i0
            if not (0 <= j < shape[0] and 0 <= i < shape[1] and jungle[win][j, i]):
                continue
            deep = thick[j, i]
            # (a clearing: a flower here and there)
            if draw[2] > (0.06 if deep <= 0 else 0.25 + (KEEP - 0.25) * deep):
                continue
            weights = thin_w * (1 - deep) + thick_w * deep
            pick = int(np.searchsorted(np.cumsum(weights) / weights.sum(), draw[3]))
            for kind, variant, (n0, n1), (s0, s1), spread in BOUQUETS[pick][2]:
                for _ in range(int(rng.integers(n0, n1 + 1))):
                    px, py = int(bx + rng.normal(0, spread)), int(by + rng.normal(0, spread))
                    scale, turn = int(rng.uniform(s0, s1)), int(rng.integers(360))
                    t = prop_types.index(kind)
                    if counts[t] >= MOST or not fits(kind, variant, px, py):
                        continue
                    counts[t] += 1
                    solid = kind in SOLID and (kind != KIND or variant == ROCK)
                    laid.setdefault((px // 48, py // 48), []).append((px, py, solid))
                    hue = variant if kind == KIND else 0
                    if kind == "log":
                        # (moussu, comme ceux de la jungle : ground_details.py)
                        hue = 1
                    out.append([t, px, py, scale, turn, hue])
    print("sous-bois de la jungle : %d pièces (%s)" % (len(out), ", ".join(
        "%s %d" % (prop_types[t], n) for t, n in enumerate(np.bincount(
            [p[0] for p in out], minlength=len(prop_types))) if n)))
    return props + out


def check(info, h, attrs, biomes, props):
    """An exported island's undergrowth: (problems, report): enough of it, in the jungle only,
    none in the water nor on a way, no type over the engine's limit"""
    types = info["propTypes"]
    if KIND not in types:
        return ["jungle floor: no undergrowth"], {}
    cell, t = info["cell"], types.index(KIND)
    names = [b["id"] if isinstance(b, dict) else b for b in info["biomes"]]
    jungle = names.index("jungle")
    own = [p for p in props if p[0] == t]
    problems = []
    if len(own) < 2000:
        problems.append("jungle floor: %d pieces only" % len(own))
    ways = _axes(info["roads"], info["roadHalves"])
    out = wet = on = 0
    for p in own:
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        out += int(biomes[j, i] != jungle)
        wet += bool(attrs[j, i] & (A_WATER | A_LAVA))
        on += min(tree.query(p[1:3])[0] - half for half, tree in ways) < 0
    if out or wet or on:
        problems.append("jungle floor: %d out of the jungle, %d in the water, %d on a way" % (
            out, wet, on))
    most = np.bincount([p[0] for p in props])
    if most.max() > 12000:
        problems.append("jungle floor: %d %s, over the engine's limit" % (
            most.max(), types[int(most.argmax())]))
    return problems, {"jungle floor": "%d undergrowth pieces" % len(own)}
