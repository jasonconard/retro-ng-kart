"""
The banks of the rivers and the calm lakes: reeds and bulrushes along the water
(`reeds`, swaying in the wind as the grass), water lilies on the lakes and the rivers'
calm stretches (`lilypads`, round leaves and a pink and white flower, lying on the
water: check_island.py's WET_OK), a few wet pebbles at the calm water's edge
(ground_details.py already lays a band of them along all the fresh water: a few more
only, right at the waterline). Low and small: not obstacles, drawn near the kart only
(DETAIL_TINTS, hub-props.ts: their 6th number picks their tint).

island1_map.py's place_props calls place_banks after place_details, before the
wildlife: its own random numbers (nothing else moves), the cells already taken left
alone, the trunks too, nothing on the roads, the bridges, the circuits or around the
sites; no bank in the swamp (dressed on its own), the glowing mushroom forest, the snow
(frozen water), the city, the sea's beaches, the volcano and around Lava Works. Nor by
the falls and the rapids (white water: waterfalls.py's veils and foam).
"""

import numpy as np
from scipy import ndimage

#: The biomes without banks (and the land near the swamp: SWAMP_MARGIN cells)
SKIP = ("sea", "beach", "city", "swamp", "mushroom", "snow", "volcano", "crystalwaste",
        "saltflat")
SWAMP_MARGIN = 14
#: Lava Works' site (map px, its own agent): no bank within this distance
LAVA_WORKS_CLEAR = 2600
#: No bank this close to a fall's veil or a rapid's foam (cells)
WHITE_WATER_CLEAR = 12
#: The water's surface is calm where it drops less than this (px) across a 5x5 window
CALM_DROP = 3.0
#: px from a road's centerline (the reeds; the lilies: farther, off the bridges' piers)
ROAD_CLEAR = 44
LILY_ROAD_CLEAR = 140
#: The reeds: on the land's first cells by the water (up to REED_REACH cells), on a
#: grid (px), kept with this chance where the bank's clump noise is high (in clumps)
REED_REACH = 2.2
REED_SPACING = 22
REED_KEEP = 0.7
REED_SCALES = (55, 100)
REED_HUES = (0, 0, 1, 2)
#: The lilies: on calm water within (LILY_NEAR, LILY_FAR) cells of the shore (lakes),
#: the rivers' calm stretches' edges only (up to RIVER_LILY_FAR)
LILY_NEAR, LILY_FAR = 1.4, 5.0
RIVER_LILY_FAR = 2.4
LILY_SPACING = 32
LILY_KEEP = 0.6
RIVER_LILY_KEEP = 0.4
LILY_SCALES = (85, 145)
LILY_HUES = (0, 0, 1, 2)
#: The pebbles: at the calm water's line only (land within this many cells), sparse
PEBBLE_REACH = 1.2
PEBBLE_SPACING = 140
PEBBLE_KEEP = 0.2
PEBBLE_SCALES = (55, 95)
PEBBLE_HUES = (3, 0)
#: The clumps: a smooth noise (cells per noise step), its threshold
CLUMP_STEP = 10
CLUMP_LEVEL = 0.1
#: The props whose trunk (or bulk) the banks keep off (their cell)
TRUNKS = ("pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "rock", "boulder", "mushroom", "reed", "bush", "basalt", "spire",
          "log", "bamboo", "pier", "fishhut", "wreck")
WHITE_WATER = ("waterfall", "foam")


def place_banks(fin, names, taken, props, prop_types, cell, sites, site_clear,
                lava_works, seed):
    """[type, x, y, scale, rot, hue] for the reeds, lilies and pebbles of the banks
    (`props`: the ones placed before, their trunks and the white water avoided;
    `taken` is read, never changed; `lava_works`: its site, map px)"""
    rng = np.random.default_rng(seed)
    H, W = fin["biome"].shape
    biome = fin["biome"]
    water = fin["water"]
    fresh = water & ~fin["sea"] & ~fin["frozen"] & ~fin["lava"] & ~fin["bridge"]
    lakes = fin["lakes"] & fresh

    # Where no bank goes
    skip = np.zeros((H, W), bool)
    for name in SKIP:
        if name in names:
            skip |= biome == names.index(name)
    if "swamp" in names:
        skip |= ndimage.binary_dilation(biome == names.index("swamp"),
                                        iterations=SWAMP_MARGIN)
    near = ndimage.binary_dilation(fin["circuit"], iterations=3) | taken
    near |= ndimage.binary_dilation(fin["lava"] | fin["bridge"], iterations=2)
    trunks = np.zeros((H, W), bool)
    white = np.zeros((H, W), bool)
    solid = {prop_types.index(t) for t in TRUNKS if t in prop_types}
    foamy = {prop_types.index(t) for t in WHITE_WATER if t in prop_types}
    for p in props:
        j, i = min(H - 1, round(p[2] / cell)), min(W - 1, round(p[1] / cell))
        if p[0] in solid:
            trunks[j, i] = True
        elif p[0] in foamy:
            white[j, i] = True
    near |= ndimage.distance_transform_edt(~white) < WHITE_WATER_CLEAR
    skip |= near

    # The calm water: its surface dropping little across a 5x5 window
    h = fin["h"]
    hi = ndimage.maximum_filter(np.where(fresh, h, -1e9), size=5)
    lo = ndimage.minimum_filter(np.where(fresh, h, 1e9), size=5)
    calm = fresh & (hi - lo < CALM_DROP)
    shore_in = ndimage.distance_transform_edt(fresh)
    shore_out = ndimage.distance_transform_edt(~fresh)
    calm_near = ndimage.binary_dilation(calm, iterations=2)

    # The clumps
    g = rng.uniform(-1, 1, (H // CLUMP_STEP + 3, W // CLUMP_STEP + 3))
    clumps = ndimage.zoom(g, CLUMP_STEP, order=3)[:H, :W]

    sites = np.asarray(sites, float)
    if lava_works is not None:
        sites_far = np.vstack([sites, [lava_works]])
        clears = np.r_[np.full(len(sites), site_clear), LAVA_WORKS_CLEAR]
    else:
        sites_far, clears = sites, np.full(len(sites), site_clear)
    road_px = fin["road_dist"] * cell

    out = []
    counts = {}

    def scatter(kind, spacing, keep, scales, hues, where, boost=None):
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
        ok = where[j, i] & ~skip[j, i] & ~trunks[j, i]
        ok &= roll < keep * (1 if boost is None else boost[j, i])
        idx = np.nonzero(ok)[0]
        if len(sites_far):
            d = np.hypot(x[idx, None] - sites_far[:, 0], y[idx, None] - sites_far[:, 1])
            idx = idx[np.all(d >= clears, axis=1)]
        t = prop_types.index(kind)
        for k in idx:
            scale = int(scales[0] + (scales[1] - scales[0]) * u[k])
            out.append([t, int(x[k]), int(y[k]), scale, int(rot[k]),
                        int(hues[hue[k] % len(hues)])])
        counts[kind] = counts.get(kind, 0) + len(idx)

    # The reeds: the land's first cells by calm water, in clumps
    land = ~water & ~fin["lava"] & (road_px >= ROAD_CLEAR)
    bank = land & (shore_out <= REED_REACH) & calm_near
    clump = np.where(clumps > CLUMP_LEVEL, 1.0, 0.25)
    scatter("reeds", REED_SPACING, REED_KEEP, REED_SCALES, REED_HUES, bank, clump)
    # The lilies: the lakes' calm water off the shore, the rivers' calm edges
    lily_ok = calm & (road_px >= LILY_ROAD_CLEAR) & (shore_in >= LILY_NEAR)
    lake_lily = lily_ok & lakes & (shore_in <= LILY_FAR)
    river_lily = lily_ok & ~lakes & (shore_in <= RIVER_LILY_FAR)
    lily_clump = np.where(clumps > -0.2, 1.0, 0.2)
    scatter("lilypads", LILY_SPACING, LILY_KEEP, LILY_SCALES, LILY_HUES, lake_lily,
            lily_clump)
    scatter("lilypads", LILY_SPACING, RIVER_LILY_KEEP, LILY_SCALES, LILY_HUES,
            river_lily, lily_clump)
    # A few wet pebbles at the calm water's line
    edge = land & (shore_out <= PEBBLE_REACH) & calm_near
    scatter("pebbles", PEBBLE_SPACING, PEBBLE_KEEP, PEBBLE_SCALES, PEBBLE_HUES, edge)

    print("banks: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out
