"""
The small things on the island's ground, by biome, so it looks less bare between the
trees: pebbles and gravel (beaches, river banks, mountains, desert), dead wood and dead
leaves, felled trees (a stump, its trunk beside it) and ferns (the forests, denser on
their edges and by the rivers), bleached bones (the desert). Low: not obstacles, but
the felled trees (SOLID_PROPS). The engine draws them near the kart only and tints
each one by its 6th number (DETAIL_TINTS, hub-props.ts).

island1_map.py's place_props calls place_details last: its own random numbers, the
cells already taken (buildings, ruins, glowing giants) left alone, the trees' trunks
too, nothing on the roads, the water, the lava, the circuits or around the sites.
"""

import numpy as np
from scipy import ndimage

#: biome -> [(type, grid spacing px, keep probability, (min scale, max scale), hues)]
#: (hues: the tints drawn from, DETAIL_TINTS in hub-props.ts)
DETAILS = {
    "forest": [("deadwood", 110, 0.3, (80, 125), (0, 1, 3)),
               ("log", 340, 0.45, (75, 110), (0, 1)),
               ("fern", 150, 0.2, (70, 120), None)],
    "taiga": [("deadwood", 120, 0.28, (80, 120), (0, 2)),
              ("log", 380, 0.45, (75, 110), (0, 1)),
              ("fern", 220, 0.12, (60, 100), None)],
    "jungle": [("fern", 130, 0.25, (80, 140), None),
               ("deadwood", 240, 0.12, (80, 120), (2, 0)),
               ("log", 480, 0.3, (80, 115), (1,))],
    "swamp": [("deadwood", 140, 0.25, (80, 120), (2,)),
              ("log", 420, 0.4, (75, 105), (1,)),
              ("fern", 180, 0.2, (70, 110), None)],
    "meadow": [("pebbles", 420, 0.12, (60, 100), (0,))],
    "sakura": [("deadwood", 360, 0.1, (70, 100), (3,))],
    "wasteland": [("deadwood", 300, 0.15, (70, 110), (3,)),
                  ("bones", 700, 0.15, (80, 110), (0,)),
                  ("pebbles", 300, 0.2, (70, 120), (0, 4))],
    "beach": [("pebbles", 220, 0.25, (60, 120), (1, 4))],
    "rock": [("pebbles", 160, 0.4, (80, 150), (0, 2))],
    "snow": [("pebbles", 320, 0.15, (70, 130), (0, 4))],
    "volcano": [("pebbles", 220, 0.35, (80, 150), (2,)),
                ("bones", 900, 0.12, (80, 110), (2,))],
    "desert": [("pebbles", 200, 0.3, (60, 120), (1,)),
               ("bones", 400, 0.3, (80, 115), (0, 1))],
    # (the gorge's zone: the salt flat's draws kept, the others after it stay where
    # they were; gorge.py then empties the zone)
    "gorge": [("pebbles", 380, 0.15, (60, 110), (0,)),
              ("bones", 1200, 0.15, (80, 110), (0,))],
    "redcanyon": [("pebbles", 190, 0.35, (70, 140), (5,)),
                  ("bones", 700, 0.15, (80, 110), (1,))],
    # (dark basalt grit and pale shards)
    "crystalwaste": [("pebbles", 170, 0.4, (60, 130), (2, 2, 4))],
}
#: The biomes added later (desert_biomes.py): drawn after the rivers' banks, so the
#: other small things keep their places
LATE_DETAILS = ("gorge", "redcanyon", "crystalwaste")
#: By the rivers and lakes (the sea's shore is the beach's), every land biome but
#: these: (type, grid spacing px, keep probability, scales, hues)
RIVER_DETAILS = [("pebbles", 56, 0.55, (60, 130), (3, 0))]
RIVER_SKIP = ("city", "mushroom", "sea")
RIVER_REACH = 4  # cells from the water
#: The forests' edges: denser within about EDGE_REACH cells of another biome (the
#: keep probability times up to 1 + EDGE_BOOST), and by the water for the ferns
EDGE_BIOMES = ("forest", "taiga", "jungle", "swamp")
EDGE_REACH = 6.0
EDGE_BOOST = 1.6
FERN_WATER_REACH = 8.0  # cells
FERN_WATER_BOOST = 1.5
#: The props whose trunk (or bulk) the small things keep off (their cell, and around
#: it for the felled trees)
TRUNKS = ("pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "rock", "boulder", "mushroom", "reed", "bush", "basalt", "spire")
LOG_CLEAR = 1  # cells around a trunk, another felled tree, a building
ROAD_CLEAR = 44  # px from a road's centerline


def place_details(fin, names, taken, props, prop_types, cell, sites, site_clear, seed):
    """[type, x, y, scale, rot, hue] for every small thing on the ground (`props`: the
    ones placed before, their trunks avoided; `taken` is read, never changed)"""
    rng = np.random.default_rng(seed)
    H, W = fin["biome"].shape
    biome = fin["biome"]
    fresh = fin["water"] & ~fin["sea"]
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"],
                                      iterations=1)
    blocked |= fin["road_dist"] * cell < ROAD_CLEAR
    blocked |= ndimage.binary_dilation(fin["circuit"], iterations=2)
    blocked |= taken
    trunks = np.zeros((H, W), bool)
    solid = {prop_types.index(t) for t in TRUNKS if t in prop_types}
    for p in props:
        if p[0] in solid:
            trunks[min(H - 1, round(p[2] / cell)), min(W - 1, round(p[1] / cell))] = True
    logs_blocked = ndimage.binary_dilation(trunks | taken, iterations=LOG_CLEAR)
    water_dist = ndimage.distance_transform_edt(~fresh)
    edge = np.zeros((H, W))
    for name in EDGE_BIOMES:
        inside = biome == names.index(name)
        d = ndimage.distance_transform_edt(inside)
        edge = np.where(inside, np.exp(-d / EDGE_REACH), edge)
    sites = np.asarray(sites, float)

    out = []

    def scatter(kind, spacing, keep, scales, hues, where, boost):
        gx, gy = np.meshgrid(np.arange(spacing / 2, W * cell, spacing),
                             np.arange(spacing / 2, H * cell, spacing))
        x = (gx + rng.uniform(-0.5, 0.5, gx.shape) * spacing).ravel()
        y = (gy + rng.uniform(-0.5, 0.5, gy.shape) * spacing).ravel()
        x = np.clip(np.floor(x), 0, W * cell - 1)
        y = np.clip(np.floor(y), 0, H * cell - 1)
        i = np.clip(np.round(x / cell).astype(int), 0, W - 1)
        j = np.clip(np.round(y / cell).astype(int), 0, H - 1)
        roll = rng.uniform(0, 1, x.shape)
        u = rng.uniform(0, 1, x.shape)
        rot = rng.integers(0, 360, x.shape)
        hue = rng.integers(0, 1 << 16, x.shape)
        ok = where[j, i] & ~blocked[j, i] & ~trunks[j, i]
        ok &= roll < keep * boost[j, i]
        d = np.min(np.hypot(x[:, None] - sites[:, 0], y[:, None] - sites[:, 1]), axis=1)
        ok &= d >= site_clear
        t = prop_types.index(kind)
        for k in np.nonzero(ok)[0]:
            if kind == "log":
                if logs_blocked[j[k], i[k]]:
                    continue
                logs_blocked[max(0, j[k] - LOG_CLEAR - 1):j[k] + LOG_CLEAR + 2,
                             max(0, i[k] - LOG_CLEAR - 1):i[k] + LOG_CLEAR + 2] = True
            scale = int(scales[0] + (scales[1] - scales[0]) * u[k])
            prop = [t, int(x[k]), int(y[k]), scale, int(rot[k])]
            if hues:
                prop.append(int(hues[hue[k] % len(hues)]))
            out.append(prop)

    one = np.ones((H, W))

    def by_biome(late):
        for name, rules in DETAILS.items():
            if name not in names or (name in LATE_DETAILS) != late:
                continue
            where = biome == names.index(name)
            for kind, spacing, keep, scales, hues in rules:
                boost = one + EDGE_BOOST * edge
                if kind == "fern":
                    boost = boost + FERN_WATER_BOOST * np.exp(-water_dist / FERN_WATER_REACH)
                scatter(kind, spacing, keep, scales, hues, where, boost)

    by_biome(False)
    banks = (water_dist <= RIVER_REACH) & ~fresh
    for name in RIVER_SKIP:
        if name in names:
            banks &= biome != names.index(name)
    for kind, spacing, keep, scales, hues in RIVER_DETAILS:
        scatter(kind, spacing, keep, scales, hues, banks, one)
    by_biome(True)

    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("ground details: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out
