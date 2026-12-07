"""
A third biome cut out of the immense desert, east of the red canyon, between it and the
eastern coast (after the desert's sites, the salt flat, the canyon, the coast's and
the mountain's sites: they stay where they were):

- the crystal waste (`crystalwaste`, « Désert de cristaux »): a plateau of dark rock
  (violet grey, anthracite: its ground cracked in polygons, light shards, the ground's
  shader, hub-ground.ts), raised gently over its edge, bristling with clusters of giant
  crystals (`crystal`: amethyst, cyan or pink by the 6th number, an index in
  hub-props.ts GLOW_TINTS; they glow and light the ground around them at night, on the
  island's glow map), a petrified forest round its edge (`petrified`: fallen trunks or
  broken stumps of mineralised wood, rust, ochre or amethyst), dark rocks and shards.

The zone is an ellipse with a noisy edge (desert_biomes.zone_mask), only over the
desert left (the salt flat and the canyon keep their cells). The relief fades out at
its edge and near the roads, the water, the lava, the bridges, the circuits, the race
sites and every taken cell (the ruins, the statue, the lighthouse keep their ground).

island1_map.py's place_props calls carve_crystal_waste after the mountain's sites (the
biome and the heights changed in fin: the desert's plants then keep out, their draws
unchanged), then place_crystal_waste_props (its own random numbers: SEED + 2019).
"""

import math

import numpy as np
from scipy import ndimage

from desert_biomes import smooth_noise, smoothstep, zone_mask

#: The zone: centre and radii (cells), the edge's noise (a share of the radius)
CRYSTALWASTE = {"center": (1650, 915), "radius": (100, 78), "edge": 0.2}
#: The plateau: the ground's blur (cells), its lift (px, eased in over the zone's edge),
#: a little roughness (px, features in cells)
PLATEAU_BLUR = 16
PLATEAU_LIFT = 26
ROUGH = (5, 7)
#: Cells: the relief fades in from the protected things (as desert_biomes)
PROTECT = (2, 14)
ROAD_FADE = (8, 28)
SITE_FADE = (28, 52)
#: The crystal clusters: (grid spacing px, keep, (min, max scale), depth from, their
#: light: power, spread in cells). The giants rare (crystal is no landmark)
CRYSTALS = [(440, 0.6, (150, 210), 0.3, 0.9, 6.0),
            (150, 0.45, (70, 135), 0.22, 0.28, 2.6),
            (95, 0.3, (40, 70), 0.15, 0.1, 1.6)]
#: Their colors: GLOW_TINTS indices (amethyst, cyan, pink), in patches
CRYSTAL_HUES = (3, 2, 4)
#: The petrified forest: in the ring where the zone's depth is below this, (spacing px,
#: keep, (min, max scale)); a standing stump's share; the hues (0 rust, 1 ochre,
#: 2 amethyst: hub-props.ts PROP_TINTS), +3 standing (its PARTS bit)
PETRIFIED_RING = 0.75
PETRIFIED = (80, 0.55, (75, 130))
STANDING = 0.4
#: Dark rocks and boulders (PROP_TINTS index 3: dark violet grey)
ROCKS = [("rock", 260, 0.35, (60, 130), 3), ("boulder", 520, 0.3, (70, 120), 3)]
#: The glow map (as island1_map.py's): its margin (cells), exposure, strongest
GLOW_MARGIN = 12
GLOW_EXPOSURE = 1.6
GLOW_MAX = 0.5
#: The ground's range (px over 5 x 5 cells) where a prop may stand
MAX_ROUGH = 28
ROAD_CLEAR = 52  # px from a road's centerline


def carve_crystal_waste(fin, names, taken, sites, cell, seed):
    """The crystal waste: its biome, its plateau (fin changed in place). Returns its
    cells and how deep inside each cell is (0..1)"""
    rng = np.random.default_rng(seed)
    biome = fin["biome"]
    h = fin["h"]
    shape = biome.shape
    H, W = shape
    desert = biome == names.index("desert")
    zone, depth = zone_mask(rng, shape, CRYSTALWASTE, desert)
    yy, xx = np.mgrid[0:H, 0:W]
    hard = fin["water"] | fin["lava"] | fin["bridge"] | fin["circuit"] | taken
    free = smoothstep(*PROTECT, ndimage.distance_transform_edt(~hard))
    free *= smoothstep(*ROAD_FADE, fin["road_dist"])
    d_site = np.full(shape, np.inf)
    for sx, sy in np.asarray(sites, float) / cell:
        d_site = np.minimum(d_site, np.hypot(xx - sx, yy - sy))
    free *= smoothstep(*SITE_FADE, d_site)
    target = ndimage.gaussian_filter(h, PLATEAU_BLUR) + PLATEAU_LIFT
    target += smooth_noise(rng, shape, ROUGH[1]) * ROUGH[0]
    w = depth * free
    h += (target - h) * w
    biome[zone] = names.index("crystalwaste")
    js, is_ = np.nonzero(zone)
    print("crystalwaste: %d cells, x %d..%d, y %d..%d px, heights %.0f..%.0f px" % (
        zone.sum(), is_.min() * cell, is_.max() * cell, js.min() * cell,
        js.max() * cell, h[zone].min(), h[zone].max()))
    return zone, depth


def place_crystal_waste_props(fin, zone, depth, taken, prop_types, cell, sites,
                              site_clear, glow_tints, seed):
    """[type, x, y, scale, rot, hue] for the crystal waste's props (their cells marked
    in `taken`), the light its crystals cast (linear RGB, a pixel per cell) and its box
    (cells: x, y, width, height)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    H, W = h.shape
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"] |
                                      fin["circuit"], iterations=2)
    blocked |= fin["road_dist"] * cell < ROAD_CLEAR
    rough = ndimage.maximum_filter(h, size=5) - ndimage.minimum_filter(h, size=5)
    sites = np.asarray(sites, float)
    js, is_ = np.nonzero(zone)
    j0, j1 = max(0, js.min() - GLOW_MARGIN), min(H, js.max() + GLOW_MARGIN + 1)
    i0, i1 = max(0, is_.min() - GLOW_MARGIN), min(W, is_.max() + GLOW_MARGIN + 1)
    g = rng.uniform(0, 1, ((j1 - j0) // 30 + 3, (i1 - i0) // 30 + 3))
    patches = ndimage.zoom(g, 30, order=3)[:j1 - j0, :i1 - i0]
    tints = (np.array(glow_tints, float) / 255) ** 2.2
    light = np.zeros((len(CRYSTALS), j1 - j0, i1 - i0, 3))
    out = []

    def cell_of(x, y):
        return min(H - 1, max(0, int(round(y / cell)))), min(W - 1, max(0, int(round(x / cell))))

    def ok_at(x, y, d0=0.0, d1=1.01):
        j, i = cell_of(x, y)
        if not zone[j, i] or blocked[j, i] or taken[j, i] or rough[j, i] > MAX_ROUGH:
            return False
        if not d0 <= depth[j, i] < d1:
            return False
        return np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) >= site_clear

    def put(kind, x, y, scale, rot, hue):
        out.append([prop_types.index(kind), int(x), int(y), int(scale), int(rot) % 360,
                    int(hue)])
        j, i = cell_of(x, y)
        taken[j, i] = True

    def grid(spacing):
        for y in np.arange(j0 * cell + spacing / 2, j1 * cell, spacing):
            for x in np.arange(i0 * cell + spacing / 2, i1 * cell, spacing):
                yield (x + rng.uniform(-0.45, 0.45) * spacing,
                       y + rng.uniform(-0.45, 0.45) * spacing,
                       rng.uniform(), rng.uniform(), int(rng.integers(360)),
                       rng.uniform(0, 1.6))

    counts = {"crystal": 0, "giant": 0, "petrified": 0, "standing": 0}
    # --- The crystal clusters, the giants first; their colors in patches
    for k, (spacing, keep, (s0, s1), d0, power, _) in enumerate(CRYSTALS):
        for x, y, roll, u, rot, jitter in grid(spacing):
            if roll >= keep or not ok_at(x, y, d0):
                continue
            j, i = cell_of(x, y)
            pick = int(patches[j - j0, i - i0] * len(CRYSTAL_HUES) + jitter)
            hue = CRYSTAL_HUES[pick % len(CRYSTAL_HUES)]
            scale = s0 + (s1 - s0) * u
            put("crystal", x, y, scale, rot, hue)
            light[k, j - j0, i - i0] += tints[hue] * power * scale / 100
            counts["crystal"] += 1
            counts["giant"] += k == 0
    # --- The petrified forest round the edge: fallen trunks and broken stumps
    spacing, keep, (s0, s1) = PETRIFIED
    for x, y, roll, u, rot, jitter in grid(spacing):
        if roll >= keep or not ok_at(x, y, 0.0, PETRIFIED_RING):
            continue
        # (its trunk along the model's x, turned by rot: both its ends free)
        a = math.radians(rot)
        reach = 13 * 1.5 * (s0 + (s1 - s0) * u) / 100
        ends = [(x + math.cos(a) * reach * s, y - math.sin(a) * reach * s) for s in (-1, 1)]
        if not all(ok_at(ex, ey, 0.0) for ex, ey in ends):
            continue
        standing = jitter < STANDING * 1.6
        hue = int(jitter * 7) % 3 + (3 if standing else 0)
        put("petrified", x, y, s0 + (s1 - s0) * u, rot, hue)
        for ex, ey in ends:
            j, i = cell_of(ex, ey)
            taken[j, i] = True
        counts["petrified"] += 1
        counts["standing"] += standing
    # --- Dark rocks and boulders
    for kind, spacing, keep, (r0, r1), tint in ROCKS:
        for x, y, roll, u, rot, _ in grid(spacing):
            if roll < keep and ok_at(x, y):
                put(kind, x, y, r0 + (r1 - r0) * u, rot, tint)
                counts[kind] = counts.get(kind, 0) + 1

    total = np.zeros((j1 - j0, i1 - i0, 3))
    for k, (_, _, _, _, _, spread) in enumerate(CRYSTALS):
        for c in range(3):
            # (a splash's peak is its power: the blur times its area)
            total[..., c] += ndimage.gaussian_filter(light[k, ..., c], spread) * \
                (2 * math.pi * spread * spread)
    glow = GLOW_MAX * (1 - np.exp(-total * GLOW_EXPOSURE))
    print("crystal waste: %s, glow %d x %d" % (
        ", ".join("%s %d" % kv for kv in counts.items()), i1 - i0, j1 - j0))
    return out, glow, (int(i0), int(j0), int(i1 - i0), int(j1 - j0))
