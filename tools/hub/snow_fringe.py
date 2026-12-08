"""
The snow's edge round Frost Peak's run and Patinoire Glacier made natural: their snow
(Frost Peak's square and the snow spilt round it, circuits.py `spill`; the arena's
square) no longer stops in a hard line on the bare rock, it thins out over the slope,
and their firs spill out round them.

- the snow: within ZONE cells of their cores (Frost Peak's square, drawn by its decal;
  the arena's disc up to its rim's crest, its decal's, its square's corners beyond
  free), each point's snow scored by its signed distance to the snow as it was (inside
  the snow's edge: mostly snow; outside: less and less), the edge pushed in and out by
  a smooth noise (WARP: no straight nor round line left), a finer noise breaking it
  into patches (névés) as it thins out, and the relief: more snow in the hollows (the
  ground under its own blur) and on the flats, less on the steep slopes. The points
  beside the cores stay snow (their decals' edge never on the rock). The score eased
  into the snow as it was toward the zone's edge (no line where the zone stops). Never
  on the water (the snow biome's water is ice: Island.isIce unchanged), the sea, the
  lava, a bridge, another circuit nor a hole; new snow only on the rock and the
  taiga (SNOWABLE), the snow taken off giving back the nearest bare point's biome. The
  island's pines left on the new snow are snowed under (`snowpine`), as frost_pass.py's;
- the firs: snowed firs (`snowpine`, the type of Frost Peak's own forest) round both
  sites, as dense as its forest (DENSITY per million px², FIRS: full within its first
  px, none beyond its second) by their distance to the cores, in groves (a smooth
  noise: CLUMPS), on a jittered GRID px grid (a fir per point at most), never on a
  steep slope (STEEP), near the water, a road, a trail, a circuit's track or square,
  a site, a building, nor too near another prop. Frost Peak's nets and vaults and
  the sites' arches are cleared after it (clear_run, clear_arches).

island1_map.py's export calls snow_fringe once every road, trail and site is laid
(after the roads are evened, before the arches and the run are cleared); its own
random numbers (SEED + 2130): the noise over its fixed window, the firs drawn by
position (local_random.py: a fir's place depends on its grid point only).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from circuits import CIRCUITS, map_size
from local_random import local_uniform
from woodland import PLANTS

#: The sites whose snow is eased: circuit id -> its core ("square": the whole square,
#: "disc": its rim's crest and the decal's fade, px beyond)
CORES = {"frost-peak": ("square", 0), "ice-arena": ("disc", 16)}
#: Cells: the snow eased within ZONE of a core, the last ZONE_FADE eased back to the
#: snow as it was
ZONE = 60
ZONE_FADE = 14
#: Cells: the snow's score from full INSIDE its edge to none OUTSIDE it (signed
#: distance to the snow as it was), the edge moved in and out by smooth noises (WARP:
#: [(cells at most, features in cells)])
INSIDE, OUTSIDE = 12, 14
WARP = [(22, 18), (8, 6)]
#: The patches: two noises (features in cells) and their weight on the score
PATCH_FEATURES = ((3, 0.6), (7, 0.4))
PATCH = 0.42
#: The relief: the hollows (ground under its blur over HOLLOW_BLUR cells, px for a
#: full share), the flats and the steep slopes (px of height per cell); their weights
HOLLOW_BLUR, HOLLOW_PX, HOLLOW_W = 5, 14, 0.28
FLAT, FLAT_W = (2, 7), 0.10
STEEP_SNOW, STEEP_W = (8, 22), 0.30
#: Cells: beside a core the snow kept (its decal's edge in the snow), over a band from
#: CORE_SNOW[0] to CORE_SNOW[1] wide (a smooth noise, features of CORE_FEATURE cells:
#: no band of an even width along a square's side)
CORE_SNOW = (2, 14)
CORE_FEATURE = 8
#: The biomes the snow may cover (the rest keep theirs)
SNOWABLE = ("rock", "taiga", "snow")

#: The firs: per million px² as Frost Peak's forest (~220 over its whole square), full
#: within FIRS[0] px of a core, none beyond FIRS[1]; on a GRID px grid, jittered
DENSITY = 200
FIRS = (160, 760)
GRID = 44
#: Their groves: a smooth noise (features in cells), the density times 1 + CLUMPS * it
CLUMP_FEATURE, CLUMPS = 12, 1.6
#: px of height per cell: no fir steeper; px: their clearance from a road's or a
#: trail's edge, the water, a site, a building, another plant
STEEP = 17
ROAD_KEEP = 34
WATER_KEEP = 20
SITE_KEEP = 260
BUILDING_KEEP = 70
PLANT_KEEP = 20
#: Their scales (%): most, and a share of saplings
SCALE = (80, 140)
SAPLINGS = (0.12, (55, 78))


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _noise(rng, shape, feature):
    """A smooth noise in -1..1 over `shape` cells, features of `feature` cells"""
    g = rng.uniform(-1, 1, (shape[0] // feature + 3, shape[1] // feature + 3))
    return np.clip(ndimage.zoom(g, feature, order=3)[:shape[0], :shape[1]], -1, 1)


def _cores(cell, shape):
    """The cores (bool, cells) and each circuit's square (rows, cols slices)"""
    core = np.zeros(shape, bool)
    squares = {}
    J, I = np.mgrid[0:shape[0], 0:shape[1]]
    for cid, (kind, pad) in CORES.items():
        spec = next(c for c in CIRCUITS if c["id"] == cid)
        n = map_size(spec)
        i0, j0 = spec["x0"] // cell, spec["y0"] // cell
        sl = (slice(j0, j0 + n // cell + 1), slice(i0, i0 + n // cell + 1))
        squares[cid] = sl
        if kind == "square":
            core[sl] = True
        else:
            cx, cy = (spec["x0"] + n / 2) / cell, (spec["y0"] + n / 2) / cell
            core[sl] |= np.hypot(I[sl] - cx, J[sl] - cy) <= (spec["rim"] + pad) / cell
    return core, squares


def _ease_snow(fin, names, cell, core, squares, rng):
    """The snow's edge eased round the cores (see above): the points changed (cells, in
    the window), the window"""
    rows, cols = fin["h"].shape
    jj, ii = np.nonzero(core)
    m = ZONE + 8
    win = (slice(max(0, jj.min() - m), min(rows, jj.max() + m + 1)),
           slice(max(0, ii.min() - m), min(cols, ii.max() + m + 1)))
    biome = fin["biome"][win]
    snow_id = names.index("snow")
    wet = fin["water"][win] | fin["sea"][win] | fin["lava"][win] | fin["bridge"][win]
    # (the other circuits' squares as they are; the arena's corners free)
    others = fin["circuit"].copy()
    for sl in squares.values():
        others[sl] = False
    fixed = core[win] | others[win] | wet
    if "hole" in fin:
        fixed |= fin["hole"][win]
    snow0 = (biome == snow_id) & ~wet
    # (the signed distance to the snow's edge, cells: < 0 inside)
    sd = ndimage.distance_transform_edt(~snow0) - ndimage.distance_transform_edt(snow0)
    shape = biome.shape
    warp = sum(a * _noise(rng, shape, f) for a, f in WARP)
    patches = sum(w * _noise(rng, shape, f) for f, w in PATCH_FEATURES)
    score = 1 - _smoothstep(-INSIDE, OUTSIDE, sd + warp) + PATCH * patches
    # (the relief: the hollows and flats keep it, the steep slopes shed it)
    h = fin["h"][win]
    gy, gx = np.gradient(h)
    slope = np.hypot(gx, gy)
    hollow = np.clip((ndimage.gaussian_filter(h, HOLLOW_BLUR) - h) / HOLLOW_PX, -1, 1)
    score += HOLLOW_W * hollow + FLAT_W * (1 - _smoothstep(*FLAT, slope)) - \
        STEEP_W * _smoothstep(*STEEP_SNOW, slope)
    # (beside a core: snow; toward the zone's edge: the snow as it was)
    d_core = ndimage.distance_transform_edt(~core[win])
    band = CORE_SNOW[0] + (CORE_SNOW[1] - CORE_SNOW[0]) * \
        (0.5 + 0.5 * _noise(rng, shape, CORE_FEATURE))
    score = np.maximum(score, 1 - _smoothstep(0.5 * band, band, d_core))
    w = 1 - _smoothstep(ZONE - ZONE_FADE, ZONE, d_core)
    score = w * score + (1 - w) * snow0
    snowable = np.isin(biome, [names.index(b) for b in SNOWABLE])
    snow = np.where(fixed, snow0, (score > 0.5) & (snowable | snow0))
    # (the snow taken off: the nearest bare dry point's biome)
    bare = ~snow0 & ~wet
    _, (nj, ni) = ndimage.distance_transform_edt(~bare, return_indices=True)
    under = biome[nj, ni]
    gone = snow0 & ~snow
    added = snow & ~snow0
    biome = np.where(added, snow_id, np.where(gone, under, biome))
    fin["biome"][win] = biome
    return added, gone, win, d_core, slope


def _road_points(roads, halves, box, step=8.0):
    """The roads' (and trails', tracks') points within the box (px), every `step` px,
    and their half widths"""
    x0, y0, x1, y1 = box
    pts, hs = [], []
    for line, half in zip(roads, halves):
        line = np.asarray(line, float)
        if len(line) < 2:
            continue
        if line[:, 0].max() < x0 or line[:, 0].min() > x1 or \
                line[:, 1].max() < y0 or line[:, 1].min() > y1:
            continue
        for a, b in zip(line[:-1], line[1:]):
            n = max(1, int(math.ceil(np.hypot(*(b - a)) / step)))
            t = np.arange(n) / n
            pts.append(a + (b - a) * t[:, None])
            hs.append(np.full(n, float(half)))
        pts.append(line[-1:])
        hs.append(np.array([float(half)]))
    if not pts:
        return np.zeros((0, 2)), np.zeros(0)
    return np.concatenate(pts), np.concatenate(hs)


def _plant_firs(fin, props, prop_types, cell, core, win, d_core, slope, roads, halves,
                sites, seed):
    """The snowed firs round the cores (see above): the firs ([type, x, y, scale,
    rot])"""
    rows, cols = fin["h"].shape
    j0, i0 = win[0].start, win[1].start
    x0, y0 = i0 * cell, j0 * cell
    x1, y1 = win[1].stop * cell, win[0].stop * cell
    hard = fin["water"] | fin["sea"] | fin["lava"] | fin["bridge"] | fin["road"] | \
        fin["circuit"]
    if "hole" in fin:
        hard = hard | fin["hole"]
    hard = ndimage.binary_dilation(hard, iterations=1)
    wet_d = ndimage.distance_transform_edt(~(fin["water"] | fin["sea"])[win]) * cell
    road_pts, road_half = _road_points(roads, halves, (x0 - 200, y0 - 200, x1 + 200,
                                                      y1 + 200))
    road_tree = cKDTree(road_pts) if len(road_pts) else None
    reach = (road_half.max() if len(road_half) else 0) + ROAD_KEEP
    plants = {prop_types.index(t) for t in PLANTS if t in prop_types}
    near = [p for p in props if x0 - 200 <= p[1] <= x1 + 200 and y0 - 200 <= p[2] <= y1 + 200]
    plant_xy = np.array([p[1:3] for p in near if p[0] in plants] or np.zeros((0, 2)), float)
    built_xy = np.array([p[1:3] for p in near if p[0] not in plants] or np.zeros((0, 2)),
                        float)
    plant_tree = cKDTree(plant_xy) if len(plant_xy) else None
    built_tree = cKDTree(built_xy) if len(built_xy) else None
    site_xy = np.array([(s["x"], s["y"]) for s in sites], float)
    rng = np.random.default_rng(seed + 1)
    clumps = _noise(rng, d_core.shape, CLUMP_FEATURE)
    snowpine = prop_types.index("snowpine")
    out, placed = [], {}
    gx = np.arange(x0 // GRID, x1 // GRID + 1)
    gy = np.arange(y0 // GRID, y1 // GRID + 1)
    GX, GY = np.meshgrid(gx, gy)
    u = local_uniform(seed, GX, GY, n=6)
    for a in range(GX.shape[0]):
        for b in range(GX.shape[1]):
            r = u[a, b]
            x = (GX[a, b] + 0.15 + 0.7 * r[0]) * GRID
            y = (GY[a, b] + 0.15 + 0.7 * r[1]) * GRID
            i, j = int(round(x / cell)), int(round(y / cell))
            wi, wj = i - i0, j - j0
            if not (0 <= wj < d_core.shape[0] and 0 <= wi < d_core.shape[1]):
                continue
            d = d_core[wj, wi] * cell
            if d <= 0 or d >= FIRS[1]:
                continue
            dens = DENSITY * (1 - _smoothstep(FIRS[0], FIRS[1], d)) * \
                max(0.0, 1 + CLUMPS * clumps[wj, wi])
            if r[2] >= dens * GRID * GRID / 1e6:
                continue
            if hard[j, i] or slope[wj, wi] > STEEP or wet_d[wj, wi] < WATER_KEEP:
                continue
            if len(site_xy) and np.hypot(*(site_xy - (x, y)).T).min() < SITE_KEEP:
                continue
            if road_tree is not None:
                k = road_tree.query_ball_point((x, y), reach)
                if k and (np.hypot(*(road_pts[k] - (x, y)).T) - road_half[k]).min() < \
                        ROAD_KEEP:
                    continue
            if built_tree is not None and built_tree.query_ball_point((x, y), BUILDING_KEEP):
                continue
            if plant_tree is not None and plant_tree.query_ball_point((x, y), PLANT_KEEP):
                continue
            g = (GX[a, b], GY[a, b])
            if any(math.hypot(x - q[0], y - q[1]) < PLANT_KEEP
                   for q in (placed.get((g[0] + di, g[1] + dj)) for di in (-1, 0, 1)
                             for dj in (-1, 0, 1)) if q is not None):
                continue
            lo, hi = SAPLINGS[1] if r[3] < SAPLINGS[0] else SCALE
            scale = int(lo + (hi - lo) * r[4])
            out.append([snowpine, int(round(x)), int(round(y)), scale, int(r[5] * 360)])
            placed[g] = (x, y)
    return out


def snow_fringe(fin, names, props, prop_types, cell, roads, halves, sites, seed):
    """Frost Peak's and Patinoire Glacier's snow eased into the rock, their firs round
    them (see above). `roads`, `halves`: every road the engine knows (px polylines, half
    widths px: the island's, the circuits' tracks, the trails, the tunnel's approaches);
    `sites`: the sites ({x, y} px). Returns the props (the pines on the new snow snowed,
    the firs added)"""
    rng = np.random.default_rng(seed)
    core, squares = _cores(cell, fin["h"].shape)
    added, gone, win, d_core, slope = _ease_snow(fin, names, cell, core, squares, rng)
    j0, i0 = win[0].start, win[1].start
    pine, snowpine = prop_types.index("pine"), prop_types.index("snowpine")
    snowed = 0
    kept = []
    for p in props:
        if p[0] == pine:
            j, i = round(p[2] / cell) - j0, round(p[1] / cell) - i0
            if 0 <= j < added.shape[0] and 0 <= i < added.shape[1] and added[j, i]:
                p = [snowpine, *p[1:]]
                snowed += 1
        kept.append(p)
    firs = _plant_firs(fin, kept, prop_types, cell, core, win, d_core, slope, roads,
                       halves, sites, seed)
    print("snow fringe: %d points snowed, %d bared; %d pines snowed, %d firs added" % (
        added.sum(), gone.sum(), snowed, len(firs)))
    return kept + firs
