"""
Two biomes cut out of the immense desert, after its ruins, oases, statues and camps
are placed (they stay where they were, never under water nor on a cliff):

- Gorge rouage's zone (`gorge`): the ground evened out (its relief brought to its own
  heavy blur, eased back at the edge: the salt flat it was), on which gorge.py then
  lays the canyon's plateau and its gorge (island1_map.py's export, after the props);
- the red canyon (`redcanyon`): red plateaus in terraces cut by winding gorges (the
  relief sculpted over the old mesas), banded by height in the ground's shader, natural
  stone arches (`stonearch`), fairy chimneys (`hoodoo`) in clusters, red rocks, a few
  dry bushes and dead trees (its dry grass is the engine's).

Each zone is an ellipse with a noisy edge (its own smooth noise), only over the desert
(the other biomes keep their cells). The relief fades out (to the ground as it was)
at the zone's edge and near the roads, the water (an oasis' pond and its basin), the
lava, the bridges, the circuits and the race sites. In the canyon the places already
there (many taken cells together: a ruined site, a caravanserai, a statue, a camp)
keep their ground too, and a lone ruined piece gets a level shelf; the gorge's zone
levels them all (and gorge.py empties it).

island1_map.py's place_props calls carve_desert_biomes right after the desert's sites
(the biome and the heights changed in fin, the desert's plants then keep out of them:
their draws unchanged), then place_desert_biome_props (its own random numbers: the
other props keep their places).
"""

import math

import numpy as np
from scipy import ndimage

#: The zones: centre and radii (cells), the edge's noise (a share of the radius)
GORGE_ZONE = {"center": (1235, 1105), "radius": (165, 88), "edge": 0.2}
REDCANYON = {"center": (1440, 848), "radius": (152, 100), "edge": 0.2}
#: The gorge's zone's ground: brought to its blur over this many cells (very flat)
ZONE_BLUR = 40
#: The canyon: its floor (the ground's blur, cells), its plateaus' levels (the noise's
#: thresholds, each step's height px), the cliffs' half width (cells: the distance to
#: a level's contour, the noise over its slope, whatever the noise's slope)
CANYON_FLOOR_BLUR = 25
TERRACES = ((0.40, 46), (0.56, 40), (0.70, 34))
CLIFF = 1.8
#: The gorges: where the gorge noise is near 0 (its width in noise units), the
#: plateaus step down into them
GORGE = (0.03, 0.2)
#: Cells: the relief fades in from the protected things (taken cells, water, lava,
#: bridges, circuits) over this range; from the roads; from the race sites
PROTECT = (2, 16)
#: A place already there (cells): taken cells this close together, this many of them
SITE_GAP = 6
SITE_CELLS = 40
#: Cells: the relief eased in from the zone's edge (the ground as it was there)
EDGE_FADE = 24
ROAD_FADE = (8, 28)
SITE_FADE = (28, 52)
#: The props: (type, grid spacing px, keep probability, (min, max scale), tint index)
#: (tints: hub-props.ts PROP_TINTS: rock / boulder 1 white, 2 red)
#: (the gorge's zone's: the salt flat's rare rocks' draws kept, the cells they take
#: too: every prop placed after them stays where it was; gorge.py then empties the
#: zone and places its own)
ZONE_PROPS = [("rock", 440, 0.14, (60, 140), 2), ("boulder", 800, 0.1, (70, 120), 2)]
CANYON_PROPS = [("rock", 240, 0.35, (60, 140), 2), ("boulder", 420, 0.3, (70, 140), 2),
                ("bush", 300, 0.25, (60, 100), None),
                ("deadtree", 520, 0.25, (80, 120), None)]
#: The fairy chimneys: clusters on a grid (spacing px, keep), 2..5 each within CLUSTER px
HOODOO_GRID = (340, 0.55)
HOODOO_CLUSTER = 70
#: The stone arches: how many at most, px apart, the ground's range under one (px)
ARCHES = 9
ARCH_APART = 1100
ARCH_FLAT = 14
#: Half extents (model units, as SOLID_PROPS in island.ts): a hoodoo's trunk radius;
#: an arch's two legs (half width, half depth) at +-ARCH_LEG along its x
HOODOO_RADIUS = 6
ARCH_LEG = 25
ARCH_FOOT = (6, 5)
#: The ground's range (px over 5 x 5 cells) where a prop may stand
MAX_ROUGH = 30
ROAD_CLEAR = 48  # px from a road's centerline


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def smooth_noise(rng, shape, scale):
    """A smooth noise (about -1..1), features about `scale` cells wide"""
    H, W = shape
    g = rng.uniform(-1, 1, (H // scale + 4, W // scale + 4))
    return ndimage.zoom(g, scale, order=3)[:H, :W]


def zone_mask(rng, shape, zone, desert):
    """The zone's cells (desert only) and how deep inside it each cell is (0..1)"""
    H, W = shape
    yy, xx = np.mgrid[0:H, 0:W]
    cx, cy = zone["center"]
    rx, ry = zone["radius"]
    r = np.hypot((xx - cx) / rx, (yy - cy) / ry)
    wobble = smooth_noise(rng, shape, 48) * 0.75 + smooth_noise(rng, shape, 14) * 0.25
    inside = (r * (1 + zone["edge"] * wobble) < 1) & desert
    depth = smoothstep(0, EDGE_FADE, ndimage.distance_transform_edt(inside))
    return inside, depth


def carve_desert_biomes(fin, names, taken, sites, cell, seed):
    """The gorge's zone and the red canyon: their biome, their relief (fin changed in
    place). Returns their masks {name: cells}"""
    rng = np.random.default_rng(seed)
    biome = fin["biome"]
    h = fin["h"]
    shape = biome.shape
    H, W = shape
    desert = biome == names.index("desert")
    yy, xx = np.mgrid[0:H, 0:W]
    hard = fin["water"] | fin["lava"] | fin["bridge"] | fin["circuit"]
    free = smoothstep(*PROTECT, ndimage.distance_transform_edt(~hard))
    free *= smoothstep(*ROAD_FADE, fin["road_dist"])
    d_site = np.full(shape, np.inf)
    for sx, sy in np.asarray(sites, float) / cell:
        d_site = np.minimum(d_site, np.hypot(xx - sx, yy - sy))
    free *= smoothstep(*SITE_FADE, d_site)
    # The places already there: a ruined site, an oasis, a statue, a camp (many taken
    # cells together) keep their ground in the canyon; a lone piece gets a level shelf
    lab, n = ndimage.label(ndimage.binary_dilation(taken, iterations=SITE_GAP))
    sizes = ndimage.sum(taken, lab, np.arange(n + 1))
    places = taken & (sizes[lab] >= SITE_CELLS)
    lone = taken & ~places
    masks = {}

    # --- The gorge's zone: the ground brought to its heavy blur (the places too: level)
    salt, depth = zone_mask(rng, shape, GORGE_ZONE, desert)
    w = depth * free
    target = ndimage.gaussian_filter(h, ZONE_BLUR)
    h += (target - h) * w
    biome[salt] = names.index("gorge")
    masks["gorge"] = salt

    # --- The red canyon: terraced plateaus over a smoothed floor, gorges through them
    canyon, depth = zone_mask(rng, shape, REDCANYON, desert & ~salt)
    floor = ndimage.gaussian_filter(h, CANYON_FLOOR_BLUR)
    p = 0.5 + 0.5 * (smooth_noise(rng, shape, 46) * 0.75 +
                     smooth_noise(rng, shape, 18) * 0.25)
    # (higher toward the zone's heart, gorges winding through)
    p = p * 0.85 + 0.22 * depth - 0.08
    gorge = 1 - smoothstep(*GORGE, np.abs(smooth_noise(rng, shape, 52)))
    p -= 0.45 * gorge
    slope = np.maximum(np.hypot(*np.gradient(p)), 1e-3)
    terr = np.zeros(shape)
    for level, step in TERRACES:
        terr += smoothstep(-CLIFF, CLIFF, (p - level) / slope) * step
    # (the tops not dead flat, a little roughness)
    terr += smooth_noise(rng, shape, 9) * 3 * (terr > 1)
    w = depth * free * smoothstep(*PROTECT, ndimage.distance_transform_edt(~places))
    h += (floor + terr - h) * w
    square = np.ones((3, 3), bool)
    shelves = ndimage.binary_dilation(lone & canyon, structure=square)
    lab, n = ndimage.label(shelves, structure=square)
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        m = lab[sl] == k
        h[sl][m] = np.median(h[sl][m])
    # (a shelf on a cliff's edge would stand as a step: its rim eased into the slope)
    rim = ndimage.binary_dilation(shelves, structure=square, iterations=2) & ~shelves
    for _ in range(2):
        h[rim] = ndimage.uniform_filter(h, 3)[rim]
    biome[canyon] = names.index("redcanyon")
    masks["redcanyon"] = canyon

    for name, m in masks.items():
        js, is_ = np.nonzero(m)
        print("%s: %d cells, x %d..%d, y %d..%d px, heights %.0f..%.0f px" % (
            name, m.sum(), is_.min() * cell, is_.max() * cell, js.min() * cell,
            js.max() * cell, h[m].min(), h[m].max()))
    return masks


def place_desert_biome_props(fin, masks, taken, prop_types, cell, sites, site_clear,
                             scale_k, seed):
    """[type, x, y, scale, rot(, tint)] for the gorge's zone's and the canyon's props
    (their cells marked in `taken`: the small things keep out)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    H, W = h.shape
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"] |
                                      fin["circuit"], iterations=2)
    blocked |= fin["road_dist"] * cell < ROAD_CLEAR
    rough = ndimage.maximum_filter(h, size=5) - ndimage.minimum_filter(h, size=5)
    sites = np.asarray(sites, float)
    out = []

    def cell_of(x, y):
        return min(H - 1, max(0, int(round(y / cell)))), min(W - 1, max(0, int(round(x / cell))))

    def ok_at(x, y, zone, max_rough=MAX_ROUGH):
        j, i = cell_of(x, y)
        if not zone[j, i] or blocked[j, i] or taken[j, i] or rough[j, i] > max_rough:
            return False
        return np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) >= site_clear

    def put(kind, x, y, scale, rot, tint=None, mark=True):
        prop = [prop_types.index(kind), int(x), int(y), int(scale), int(rot) % 360]
        if tint is not None:
            prop.append(int(tint))
        out.append(prop)
        if mark:
            j, i = cell_of(x, y)
            taken[j, i] = True

    def scatter(zone, rules):
        for kind, spacing, keep, (s0, s1), tint in rules:
            for y in np.arange(spacing / 2, H * cell, spacing):
                for x in np.arange(spacing / 2, W * cell, spacing):
                    x1 = x + rng.uniform(-0.45, 0.45) * spacing
                    y1 = y + rng.uniform(-0.45, 0.45) * spacing
                    roll, u, rot = rng.uniform(), rng.uniform(), rng.integers(360)
                    if roll < keep and ok_at(x1, y1, zone):
                        put(kind, x1, y1, s0 + (s1 - s0) * u, rot, tint)

    salt, canyon = masks["gorge"], masks["redcanyon"]
    # --- The canyon's arches: on flat ground, apart, both legs free
    js, is_ = np.nonzero(canyon & ~blocked & ~taken & (rough < ARCH_FLAT))
    arches = []
    for k in rng.permutation(len(js)):
        if len(arches) >= ARCHES:
            break
        x, y = is_[k] * cell + 8.0, js[k] * cell + 8.0
        if any(math.hypot(x - ax, y - ay) < ARCH_APART for ax, ay in arches):
            continue
        rot = rng.uniform(0, 360)
        scale = rng.uniform(90, 135)
        a = math.radians(rot)
        reach = ARCH_LEG * scale_k * scale / 100
        # (the model's x turned by rot: the map's x and -y)
        feet = [(x + math.cos(a) * reach * s, y - math.sin(a) * reach * s) for s in (-1, 1)]
        if not all(ok_at(fx, fy, canyon, ARCH_FLAT) for fx, fy in feet + [(x, y)]):
            continue
        hs = [h[cell_of(fx, fy)] for fx, fy in feet]
        if abs(hs[0] - hs[1]) > ARCH_FLAT:
            continue
        put("stonearch", x, y, scale, rot)
        for fx, fy in feet:
            j, i = cell_of(fx, fy)
            taken[max(0, j - 1):j + 2, max(0, i - 1):i + 2] = True
        arches.append((x, y))
    # --- The fairy chimneys, in clusters
    spacing, keep = HOODOO_GRID
    hoodoos = 0
    for y in np.arange(spacing / 2, H * cell, spacing):
        for x in np.arange(spacing / 2, W * cell, spacing):
            cx = x + rng.uniform(-0.4, 0.4) * spacing
            cy = y + rng.uniform(-0.4, 0.4) * spacing
            roll, n = rng.uniform(), int(rng.integers(2, 6))
            offsets = rng.uniform(-1, 1, (n, 2)) * HOODOO_CLUSTER
            scales = rng.uniform(70, 140, n)
            rots = rng.integers(0, 360, n)
            tints = rng.integers(0, 3, n)
            if roll >= keep or not ok_at(cx, cy, canyon):
                continue
            for (dx, dy), s, r, t in zip(offsets, scales, rots, tints):
                if ok_at(cx + dx, cy + dy, canyon):
                    put("hoodoo", cx + dx, cy + dy, s, r, t)
                    hoodoos += 1
    # --- Rocks, bushes, dead trees; the gorge's zone's rare rocks
    scatter(canyon, CANYON_PROPS)
    scatter(salt, ZONE_PROPS)

    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("desert biomes: arches %s, hoodoos %d (%s)" % (
        [(int(x), int(y)) for x, y in arches], hoodoos,
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return out
