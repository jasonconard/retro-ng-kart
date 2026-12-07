"""
The glowing swamp: the swamp's ponds (island1_map.py, the swamp biome's hollows) made
mysterious, beautiful at night, without a new biome:

- swamp trees (`swamptree`: mangroves / bald cypresses on arched aerial roots, Spanish
  moss hanging from their crowns; olive, grey-blue or russet by the 6th number, an
  index in hub-props.ts PROP_TINTS), thick by the ponds, sparse away from them;
- glowing reeds (`glowreed`: cattails whose heads glow green or cyan, the 6th number an
  index in GLOW_TINTS) and small glowing mushrooms (`glowshroom`, `glowcluster`, the
  forest's) on the ponds' banks and at the trees' feet: they light the ground, the
  grass and the water around them at night (the island's glow map, its 3rd box);
- will-o'-the-wisps (`wisps`: 3 to 5 glowing balls drifting over the water, moved in
  their vertex shader as the wildlife, hub-props.ts FAUNA; only at night), a soft glow
  under them on the glow map;
- boardwalks of planks on piles (the coast's `pier` segments) across the narrow
  ponds, from bank to bank; a swamp cabin on stilts (`fishhut`) at the end of a few.

The ponds are the swamp's (island1_map.py `ponds`): no river, no lake, no sea; the
banks' heights are not changed. island1_map.py's place_props calls place_swamp_glow
after the banks are shaped around the buildings (its own random numbers: SEED + 2025);
the swamp's own plants (PROP_RULES) then fill the cells left, the others unchanged.
"""

import math

import numpy as np
from scipy import ndimage

from desert_biomes import smooth_noise, smoothstep

#: The trees: (grid spacing px, keep near a pond, keep far from one, (min, max scale));
#: "near" fades out from TREE_NEAR[0] to TREE_NEAR[1] cells from a pond
TREES = (130, 0.8, 0.12, (85, 140))
TREE_NEAR = (2, 12)
#: Their hues (PROP_TINTS: 0 olive, 1 grey-blue, 2 russet), in patches; russet rarer
TREE_HUES = (0, 1, 0, 2)
#: The glowing reeds on the banks (land 1 to BANK cells from a pond): (spacing, keep,
#: (min, max scale), their light: power, spread in cells)
BANK = 3
REEDS = (40, 0.55, (70, 135), 0.2, 2.4)
#: Small glowing mushrooms on the banks (BANK + 2 cells) and at the trees' feet:
#: (type, spacing, keep, (min, max scale), power; spread: the reeds')
SHROOMS = [("glowshroom", 90, 0.3, (60, 110), 0.16),
           ("glowcluster", 120, 0.3, (60, 105), 0.12)]
TREE_SHROOMS = 0.45  # a tree's chance of a cluster at its foot
#: Their colors: GLOW_TINTS indices (green, cyan), in patches
GLOW_HUES = (1, 2)
#: The wisps: over the ponds (water WISP_REACH cells from the land at least),
#: (spacing, keep), their soft glow on the water (power, spread in cells)
WISPS = (170, 0.85)
WISP_REACH = 1.0
WISP_HUES = 3
WISP_LIGHT = (0.35, 3.0)
#: The boardwalks: at most this many, this far apart (px), across this much water (px)
BOARDWALKS = 16
BOARDWALK_APART = 520
BOARDWALK_SPAN = (40, 210)
#: A pier segment's length (model units, as coast_sites.PIER_SEGMENT)
PIER_SEGMENT = 20
#: The cabins at a boardwalk's end: at most this many, this far apart (px), the
#: ground's range under them (px)
CABINS = 5
CABIN_APART = 1400
CABIN_FOOT = (10, 9)  # half extents, model units (as SOLID_PROPS)
CABIN_SLOPE = 30
#: The glow map (as island1_map.py's): its margin (cells), exposure, strongest
GLOW_MARGIN = 10
GLOW_EXPOSURE = 1.6
GLOW_MAX = 0.5
ROAD_CLEAR = 52  # px from a road's centerline


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def place_swamp_glow(fin, names, ponds, taken, prop_types, cell, sites, site_clear,
                     footprint, scale_k, glow_tints, seed):
    """[type, x, y, scale, rot(, hue)] for the swamp's trees, glowing reeds and
    mushrooms, wisps, boardwalks and cabins (their cells marked in `taken`), the light
    they cast (linear RGB, a pixel per cell) and its box (cells: x, y, width, height).
    `ponds`: the swamp's pond cells; `footprint(x, y, rot, hx, hy, margin)`: the cells
    under a footprint"""
    rng = np.random.default_rng(seed)
    biome = fin["biome"]
    h = fin["h"]
    H, W = biome.shape
    swamp = biome == names.index("swamp")
    ponds = ponds & fin["water"] & ~fin["sea"]
    if not swamp.any() or not ponds.any():
        return [], None, None
    js, is_ = np.nonzero(swamp)
    j0, j1 = max(0, js.min() - GLOW_MARGIN), min(H, js.max() + GLOW_MARGIN + 1)
    i0, i1 = max(0, is_.min() - GLOW_MARGIN), min(W, is_.max() + GLOW_MARGIN + 1)
    win = (slice(j0, j1), slice(i0, i1))
    shape = (j1 - j0, i1 - i0)
    # (cells, over the window: from the ponds on land, from the land in the ponds)
    d_pond = np.full((H, W), np.inf)
    d_pond[win] = ndimage.distance_transform_edt(~ponds[win])
    d_land = np.zeros((H, W))
    d_land[win] = ndimage.distance_transform_edt(ponds[win])
    hard = fin["water"] | fin["lava"] | fin["bridge"] | fin["circuit"] | fin["road"]
    # (right by the ponds' edge allowed: the reeds stand in the mud)
    blocked = fin["water"] | ndimage.binary_dilation(hard & ~fin["water"], iterations=1)
    blocked |= fin["road_dist"] * cell < ROAD_CLEAR
    sites = np.asarray(sites, float)
    patches = np.zeros((H, W))
    patches[win] = smooth_noise(rng, shape, 28) * 0.5 + 0.5
    tints = (np.array(glow_tints, float) / 255) ** 2.2
    wisp_tint = tints[[1, 2]].mean(axis=0)
    # (the plants' light, the wisps' softer and wider)
    light = np.zeros((2,) + shape + (3,))
    out = []
    counts = {}

    def cell_of(x, y):
        # (as the props are exported: whole px, then the nearest cell)
        return min(H - 1, max(0, round(int(y) / cell))), \
            min(W - 1, max(0, round(int(x) / cell)))

    def far_from_sites(x, y):
        return not len(sites) or \
            np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) >= site_clear

    def free(x, y):
        j, i = cell_of(x, y)
        return swamp[j, i] and not blocked[j, i] and not taken[j, i] and \
            far_from_sites(x, y)

    def put(kind, x, y, scale, rot, hue=None, mark=0):
        p = [prop_types.index(kind), int(x), int(y), int(scale), int(rot) % 360]
        if hue is not None:
            p.append(int(hue))
        out.append(p)
        j, i = cell_of(x, y)
        taken[max(0, j - mark):j + mark + 1, max(0, i - mark):i + mark + 1] = True
        counts[kind] = counts.get(kind, 0) + 1

    def shine(x, y, hue_rgb, power, layer=0):
        j, i = cell_of(x, y)
        if j0 <= j < j1 and i0 <= i < i1:
            light[layer, j - j0, i - i0] += hue_rgb * power

    def glow_hue(j, i, jitter):
        return GLOW_HUES[int(patches[j, i] * len(GLOW_HUES) * 1.6 + jitter) %
                         len(GLOW_HUES)]

    def grid(spacing, jitter=0.45):
        ys = np.arange(j0 * cell + spacing / 2, j1 * cell, spacing)
        xs = np.arange(i0 * cell + spacing / 2, i1 * cell, spacing)
        for y in ys:
            for x in xs:
                yield (x + rng.uniform(-jitter, jitter) * spacing,
                       y + rng.uniform(-jitter, jitter) * spacing,
                       rng.uniform(), rng.uniform(), int(rng.integers(360)),
                       rng.uniform(0, 1))

    # --- The boardwalks across the narrow ponds, a cabin at the end of a few
    walks = []
    cabins = []
    banks = np.argwhere(swamp & (d_pond >= 1) & (d_pond <= 2) & ~blocked & ~taken)
    gy, gx = np.gradient(ndimage.gaussian_filter(np.where(np.isfinite(d_pond),
                                                          d_pond, 0), 1.5))
    for k in rng.permutation(len(banks)):
        if len(walks) >= BOARDWALKS:
            break
        j, i = banks[k]
        x, y = i * cell, j * cell
        if not free(x, y) or any(math.hypot(x - wx, y - wy) < BOARDWALK_APART
                                 for wx, wy in walks):
            continue
        base = math.atan2(-gy[j, i], -gx[j, i])
        for turn in (0, 0.35, -0.35, 0.7, -0.7):
            dx, dy = math.cos(base + turn), math.sin(base + turn)
            span = cross(x, y, dx, dy, ponds, fin["water"], hard, cell, H, W)
            if span is None:
                continue
            a, b = span
            if not BOARDWALK_SPAN[0] <= b - a <= BOARDWALK_SPAN[1]:
                continue
            ex, ey = x + dx * (b + cell), y + dy * (b + cell)
            if not free(ex, ey):
                continue
            # (the planks from bank to bank, a little onto the land at each end)
            a, b = a - 6, b + 6
            step = PIER_SEGMENT * scale_k
            n = max(1, int(round((b - a) / step)))
            scale = min(125, max(80, (b - a) / n / step * 100))
            rot = facing(dx, dy)
            # (a cabin on the far bank, its front and ladder toward the water)
            if len(cabins) < CABINS and all(
                    math.hypot(ex - cx, ey - cy) >= CABIN_APART for cx, cy in cabins):
                hx, hy = (v * scale_k for v in CABIN_FOOT)
                cx, cy = ex + dx * (hy + 4), ey + dy * (hy + 4)
                jj, ii = footprint(cx, cy, facing(-dx, -dy), hx, hy, cell * 0.5)
                if len(jj) and not hard[jj, ii].any() and not taken[jj, ii].any() and \
                        swamp[jj, ii].all() and far_from_sites(cx, cy) and \
                        np.ptp(h[jj, ii]) <= CABIN_SLOPE:
                    taken[jj, ii] = True
                    put("fishhut", cx, cy, 100, facing(-dx, -dy))
                    cabins.append((cx, cy))
            for s in range(n):
                t = a + (s + 0.5) * (b - a) / n
                put("pier", x + dx * t, y + dy * t, scale, rot)
            for t in np.arange(a, b, cell / 2):
                jj, ii = cell_of(x + dx * t, y + dy * t)
                taken[jj, ii] = True
            walks.append((x + dx * (a + b) / 2, y + dy * (a + b) / 2))
            break

    # --- The swamp trees: thick by the ponds, a few beyond
    spacing, keep_near, keep_far, (s0, s1) = TREES
    trees = []
    for x, y, roll, u, rot, jitter in grid(spacing):
        j, i = cell_of(x, y)
        near = smoothstep(TREE_NEAR[1], TREE_NEAR[0], d_pond[j, i])
        if roll >= keep_far + (keep_near - keep_far) * near or not free(x, y) or \
                d_pond[j, i] < 1.5:
            continue
        hue = TREE_HUES[int(patches[j, i] * len(TREE_HUES) + jitter * 0.8) %
                        len(TREE_HUES)]
        put("swamptree", x, y, s0 + (s1 - s0) * u, rot, hue, mark=1)
        trees.append((x, y, jitter))
    # --- Glowing reeds on the banks
    spacing, keep, (s0, s1), power, _ = REEDS
    for x, y, roll, u, rot, jitter in grid(spacing):
        j, i = cell_of(x, y)
        if roll >= keep or not 1 <= d_pond[j, i] <= BANK or not free(x, y):
            continue
        hue = glow_hue(j, i, jitter)
        scale = s0 + (s1 - s0) * u
        put("glowreed", x, y, scale, rot, hue)
        shine(x, y, tints[hue], power * scale / 100)
    # --- Small glowing mushrooms: on the banks, at the trees' feet
    for kind, spacing, keep, (s0, s1), power in SHROOMS:
        for x, y, roll, u, rot, jitter in grid(spacing):
            j, i = cell_of(x, y)
            if roll >= keep or not 1 <= d_pond[j, i] <= BANK + 2 or not free(x, y):
                continue
            hue = glow_hue(j, i, jitter)
            scale = s0 + (s1 - s0) * u
            put(kind, x, y, scale, rot, hue)
            shine(x, y, tints[hue], power * scale / 100)
    kind, _, _, (s0, s1), power = SHROOMS[1]
    for x, y, jitter in trees:
        if rng.uniform() >= TREE_SHROOMS:
            continue
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(14, 22)
        cx, cy = x + math.cos(a) * d, y + math.sin(a) * d
        j, i = cell_of(cx, cy)
        scale = s0 + (s1 - s0) * rng.uniform()
        rot = int(rng.integers(360))
        if not free(cx, cy):
            continue
        hue = glow_hue(j, i, jitter)
        put(kind, cx, cy, scale, rot, hue)
        shine(cx, cy, tints[hue], power * scale / 100)
    # --- The wisps over the water (nothing taken: they float)
    spacing, keep = WISPS
    for x, y, roll, u, rot, jitter in grid(spacing, 0.5):
        j, i = cell_of(x, y)
        if roll >= keep or not ponds[j, i] or d_land[j, i] < WISP_REACH or \
                not far_from_sites(x, y):
            continue
        put("wisps", x, y, 85 + 30 * u, rot, int(jitter * WISP_HUES) % WISP_HUES)
        shine(x, y, wisp_tint, WISP_LIGHT[0], 1)

    total = np.zeros(shape + (3,))
    # (one blur for the plants: their spreads are close; a splash's peak is its power)
    for layer, spread in enumerate((REEDS[4], WISP_LIGHT[1])):
        for c in range(3):
            total[..., c] += ndimage.gaussian_filter(light[layer, ..., c], spread) * \
                (2 * math.pi * spread * spread)
    glow = GLOW_MAX * (1 - np.exp(-total * GLOW_EXPOSURE))
    # (the box cropped to its light)
    lit = np.argwhere(glow.max(axis=2) > 1 / 255)
    if len(lit):
        (a0, b0), (a1, b1) = lit.min(axis=0), lit.max(axis=0) + 1
        a0, b0 = max(0, a0 - 2), max(0, b0 - 2)
        a1, b1 = min(shape[0], a1 + 2), min(shape[1], b1 + 2)
        glow = glow[a0:a1, b0:b1]
        j0, i0 = j0 + a0, i0 + b0
    print("swamp glow: %s; boardwalks %s, cabins %s; glow %d x %d" % (
        ", ".join("%s %d" % kv for kv in sorted(counts.items())),
        [(int(x), int(y)) for x, y in walks], [(int(x), int(y)) for x, y in cabins],
        glow.shape[1], glow.shape[0]))
    return out, glow, (int(i0), int(j0), int(glow.shape[1]), int(glow.shape[0]))


def cross(x, y, dx, dy, ponds, water, hard, cell, H, W):
    """From a bank point along (dx, dy): where the pond starts and ends (px along), if
    the water met within 3 cells is the swamp's pond all the way to the far bank (no
    river, no lake, no bridge, no road), else None"""
    t, start = 0.0, None
    while t < 400:
        j = int(round((y + dy * t) / cell))
        i = int(round((x + dx * t) / cell))
        if not (0 <= j < H and 0 <= i < W):
            return None
        wet = water[j, i]
        if start is None:
            if wet:
                if not ponds[j, i]:
                    return None
                start = t
            elif t > 3 * cell or hard[j, i]:
                return None
        elif not wet:
            return None if hard[j, i] else (start, t)
        elif not ponds[j, i]:
            return None
        t += 4
    return None
