"""
Lava Works (« une vallée ouverte de forges », an outdoor race not laid into the island:
no relief of its own to stamp, the decals all used) dressed at its site so it reads as
its map on arriving (src/assets/json/maps/lava-works.json: its background, a valley of
dark hills under a red sky, smoking foundries on both sides, a lava river winding down
the middle; its dark brick walls, its lamps):

- the relief: a valley sunk at the end of its road, along it (SW, its mouth, where the
  road comes in, to NE, its head, past the site): its floor lowered a little and
  levelled across (the volcano's slope taken out of it, LEVEL), descending gently
  toward the head, its flanks raised round it (a cirque at its head), eased into the
  island beyond; the roads cross only its floor (the walls opened round them: the
  road's profile follows the floor's smooth drop, never a fill), a notch for the trail
  climbing out of it;
- its ground: `forgevalley` (« Vallée des forges »), black cinders and slag, embers in
  the air (hub-weather.ts BIOME_EMBERS: the weather's own particles, nothing more);
- the lava, one network flowing downhill: a spring on the volcano's flank (NW of the
  road's end), a canal down onto the floor and along its NW side into the cooling
  basin; a second canal branching off it past the road's end, across the floor and
  along its SE side into a small pool; both ending either side of the foundry, the
  floor's low end. Their surface never rising downstream, a little under their banks,
  the banks eased down to it (BANK_BAND: a gentle cut, no trench); never within
  LAVA_CLEAR px of a road, a trail or the site (the lava bit, as the crater's);
- the forges (`forge`: dark brick halls, tall smoking chimneys, a glowing furnace mouth,
  a landmark) on the floor beyond the canals, facing the axis, a great foundry at the
  head between the canals' ends; crucibles of molten metal by them (`crucible`); rails:
  a main line down the axis from the road's end to the foundry, a spur from each forge
  to it crossing its canal on iron girders (`minecart`, a wagon of glowing ore on some,
  never by the lava; its 6th number 1: the rails alone); slag heaps (rocks and
  boulders, dark: hub-props.ts PROP_TINTS index 4); lampposts along the road (the map's
  lamps); whatever stood where the lava runs removed (LAVA_NEAR).

island1_map.py's export calls dress_forge_valley last, after the trails: every other
site, road, trail and prop is laid before and stays where it was (the plants of the
valley removed); its own random numbers (SEED + 2024).
"""

import math

import numpy as np
from scipy import ndimage

#: The valley: its centre this far past the site along the road (px), its half length
#: along the road and half width across it (px)
SHIFT = 260
HALF_LENGTH = 1050
HALF_WIDTH = 620
#: How far back along the road its axis is taken from (px)
AXIS_LOOK = 900
#: The floor lowered (px) inside this share of the ellipse, eased out to its edge
FLOOR_DROP = 16
FLOOR = (0.6, 1.0)
#: The floor levelled across (the volcano's slope taken out of it: its forges on the
#: floor, not perched on the flank) inside this share of the ellipse, eased out to the
#: second; its height along the axis the floor's median there (in steps of this share
#: of the half length), never rising toward the head (the lava flows down to it)
LEVEL = (0.62, 0.86)
LEVEL_STEP = 0.05
#: The flanks: raised (px, by a noise between the two shares) from the floor's edge to
#: their crest, eased out beyond (shares of the ellipse)
WALL_RISE = 130
WALL_NOISE = (0.7, 1.3)
WALL_UP = (0.6, 1.0)
WALL_OUT = (1.15, 1.75)
#: The mouth: the walls fade out this far down the road (shares of the half length)
MOUTH = (-1.5, -1.0)
#: px: the walls opened round the roads, notched round the trails
ROAD_GAP = (90, 340)
TRAIL_GAP = (50, 220)
#: Cells: the relief fades in from the circuits laid into the island
CIRCUIT_FADE = (4, 14)
#: The ground: inside this share of the ellipse (its edge noisy by this share)
GROUND = 1.0
GROUND_NOISE = 0.12
#: The lava (in the valley's frame: along, across, shares of the half length and width;
#: across < 0 the volcano's side, the high one; along > 0 down the floor toward the
#: head, its low end): a spring on the volcano's flank (radius px) feeding a canal down
#: onto the floor and along its NW side into the cooling basin; the second canal
#: branching off it past the road's end (its first point taken on the first canal),
#: across the floor and along its SE side into a small pool; both ending either side
#: of the foundry, the floor's lowest ground
SOURCE = ((-0.42, -0.64), 64)
CANALS = [
    [(-0.42, -0.66), (-0.28, -0.48), (-0.02, -0.44), (0.24, -0.42), (0.44, -0.32)],
    [(0.0, -0.44), (0.06, -0.14), (0.14, 0.22), (0.28, 0.42), (0.44, 0.32)],
]
#: The canals' ends: (canal, radius px): the cooling basin, the small pool
END_POOLS = [(0, 70), (1, 52)]
CANAL_HALF = 26
#: Their winding: across (px), its wavelength along (px)
MEANDER = (24, 300)
#: px: the surface under the ground along the canal (never rising downstream), the
#: banks at least this far above it
LAVA_DROP = 5
LAVA_BANK = 3
#: The banks eased down to the lava within this many px of it, rising this much (px
#: per px) away from it: a canal running below the ground around it sits in a gentle
#: cut, not a trench whose walls the lava's facets climbed (in teeth)
BANK_BAND = 112
BANK_SLOPE = 0.55
#: px kept from the roads, trails and the site
LAVA_CLEAR = 80
#: px: no prop kept nor wagon laid this close to the lava (the rails alone cross it)
LAVA_NEAR = 32
SITE_KEEP = 170
#: The forges: (along, across, scale %), along the canals beyond them; the foundry at
#: the head between the two canals' ends, facing down the valley
FORGES = [(0.60, 0.0, 150), (-0.02, -0.66, 130), (0.21, -0.64, 125), (0.42, -0.60, 120),
          (0.12, 0.66, 135), (0.36, 0.64, 120)]
#: The forge's half extents (model units: its stone slab; island.ts SOLID_PROPS stops
#: the kart at its walls and furnace, 32 x 22), px kept free round
#: it (water, roads, lava), the tries round its place (px)
FORGE_HALF = (34, 23)
MARGIN = 20
JITTER = [(0, 0), (40, 0), (-40, 0), (0, 40), (0, -40), (60, 60), (-60, 60), (60, -60),
          (-60, -60), (90, 0), (-90, 0)]
#: The crucibles: by each forge's front corners (radius 10 model units), scale range
CRUCIBLE = (10, (95, 130))
#: The rails (model units 24 long, at RAIL_SCALE %): a main line down the valley's
#: axis from the road's end (this share along) to the foundry's front, and a spur from
#: each forge's front to it (at most RAIL_MAX segments), crossing the canals on their
#: girders; a wagon's share (never over the lava)
RAIL_FROM = -0.06
RAIL_LENGTH = 24
RAIL_SCALE = 100
RAIL_MAX = 12
WAGON = 0.35
#: The slag heaps: (along, across) shares, rocks per heap, their spread (px)
SLAG = [(-0.70, 0.30), (-0.30, 0.62), (0.18, -0.55), (0.75, 0.40), (-0.55, -0.50),
        (0.75, -0.42)]
SLAG_ROCKS = (4, 7)
SLAG_SPREAD = 60
SLAG_TINT = 4
#: The lampposts along the valley's road: every (px), beside it (px), inside this share
LAMPS = (170, 50, 0.9)
#: The props removed from the valley (inside this share of the ellipse): its plants and
#: small things (the rocks kept: slag and stones)
CLEAR = 1.05
CLEARED = {"pine", "oak", "birch", "palm", "jungletree", "bush", "fern", "bamboo",
           "flowers", "grass", "deadtree", "mushroom", "deadwood", "log", "butterflies",
           "reed", "tiki", "torch"}


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _noise(rng, shape, feature):
    """A smooth noise in -1..1 over `shape` cells, features of `feature` cells"""
    g = rng.uniform(-1, 1, (shape[0] // feature + 3, shape[1] // feature + 3))
    return ndimage.zoom(g, feature, order=3)[:shape[0], :shape[1]]


def _polyline_dist(pts, X, Y):
    """The distance (px) from each (X, Y) px to the polyline, and the share along it"""
    pts = np.asarray(pts, float)
    best = np.full(X.shape, np.inf)
    along = np.zeros(X.shape)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s0 = np.concatenate([[0], np.cumsum(seg)])
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        d = b - a
        t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        dist = np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1])
        closer = dist < best
        best = np.where(closer, dist, best)
        along = np.where(closer, s0[k] + t * seg[k], along)
    return best, along


def _axis(site, roads):
    """The valley's axis: the unit direction the road comes in along to the site"""
    best = None
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])
        k = int(np.argmin(d))
        if d[k] < 64 and (best is None or d[k] < best[0]):
            best = (d[k], pts, k)
    _, pts, k = best
    # (walked back along the road from the site, the way that leaves it)
    step = -1 if k > len(pts) // 2 else 1
    j = k
    while 0 <= j + step < len(pts) and math.hypot(*(pts[j] - site)) < AXIS_LOOK:
        j += step
    v = np.asarray(site, float) - pts[j]
    return v / np.hypot(*v)


def dress_forge_valley(fin, names, props, prop_types, cell, site, roads, trails,
                       footprint, scale_k, a_lava, seed):
    """Lava Works' valley at its site (map px): the relief, the ground, the lava, the
    forges and the rest (see above). `roads`, `trails`: px polylines; `footprint(x, y,
    rot, hx, hy, margin)`: the cells under a footprint; `scale_k`: the props drawn this
    much bigger. Returns the props (the valley's plants removed, its own added)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)
    u = _axis(site, roads)
    v = np.array([-u[1], u[0]])
    centre = site + u * SHIFT

    def frame_to_px(a, b):
        return centre + u * a * HALF_LENGTH + v * b * HALF_WIDTH

    # --- The window round the valley (cells), its frame
    reach = HALF_LENGTH * WALL_OUT[1] + cell
    i0, i1 = max(0, int((centre[0] - reach) // cell)), min(cols, int((centre[0] + reach) // cell) + 1)
    j0, j1 = max(0, int((centre[1] - reach) // cell)), min(rows, int((centre[1] + reach) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    X, Y = I * cell, J * cell
    a = ((X - centre[0]) * u[0] + (Y - centre[1]) * u[1]) / HALF_LENGTH
    b = ((X - centre[0]) * v[0] + (Y - centre[1]) * v[1]) / HALF_WIDTH
    r = np.hypot(a, b)

    # --- The relief: the floor's drop, the flanks' rise
    wall_n = WALL_NOISE[0] + (WALL_NOISE[1] - WALL_NOISE[0]) * \
        (0.5 + 0.5 * _noise(rng, r.shape, 10))
    ring = smoothstep(*WALL_UP, r) * (1 - smoothstep(*WALL_OUT, r)) * \
        smoothstep(*MOUTH, a)
    road_px = fin["road_dist"][win] * cell
    trail_px = np.full(r.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - centre[0], pts[:, 1] - centre[1])) > reach + 400:
            continue
        trail_px = np.minimum(trail_px, _polyline_dist(pts, X, Y)[0])
    ring *= smoothstep(*ROAD_GAP, road_px) * smoothstep(*TRAIL_GAP, trail_px)
    delta = -FLOOR_DROP * (1 - smoothstep(*FLOOR, r)) + WALL_RISE * wall_n * ring
    circuit_d = ndimage.distance_transform_edt(~fin["circuit"][win])
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win]
    delta *= smoothstep(*CIRCUIT_FADE, circuit_d)
    h[win] = np.where(keep_out, h[win], h[win] + delta)
    # (the floor levelled across, descending toward the head)
    inner = (r < LEVEL[0]) & ~keep_out
    steps = np.arange(-1.0, 1.0 + LEVEL_STEP, LEVEL_STEP)
    prof = []
    for k, a0 in enumerate(steps):
        m = inner & (np.abs(a - a0) < LEVEL_STEP)
        prof.append(float(np.median(h[win][m])) if m.sum() > 4 else np.nan)
    prof = np.array(prof)
    ok = ~np.isnan(prof)
    prof = np.interp(steps, steps[ok], prof[ok])
    prof = np.minimum.accumulate(prof)
    floor_h = np.interp(a, steps, prof)
    w = 1 - smoothstep(*LEVEL, r)
    h[win] = np.where(keep_out, h[win], h[win] * (1 - w) + floor_h * w)

    # --- The ground
    ground = (r * (1 + GROUND_NOISE * _noise(rng, r.shape, 6)) < GROUND) & ~keep_out
    fin["biome"][win] = np.where(ground, names.index("forgevalley"), fin["biome"][win])

    # --- The lava: the spring and the canals (never near a road, a trail, the site)
    near_site = np.hypot(X - site[0], Y - site[1]) < SITE_KEEP
    blocked = (road_px < LAVA_CLEAR) | (trail_px < LAVA_CLEAR) | near_site | keep_out
    lava = np.zeros(r.shape, bool)
    level = np.full(r.shape, np.inf)
    sp, sr = SOURCE
    spring = frame_to_px(*sp)
    spring_m = (np.hypot(X - spring[0], Y - spring[1]) < sr) & ~blocked
    spring_level = float(np.percentile(h[win][spring_m], 30)) - LAVA_DROP \
        if spring_m.any() else None
    paths = []
    for k, canal in enumerate(CANALS):
        pts = np.array([frame_to_px(p, q) for p, q in canal])
        branch = None
        if k > 0:
            # (a branch: its first point on the first canal as wound, its surface there)
            path0, surf0 = paths[0]
            n0 = int(np.argmin(np.hypot(*(path0 - pts[0]).T)))
            pts[0] = path0[n0]
            branch = surf0[n0]
        # (densified every 8 px, winding: the surface along, never rising downstream)
        seg = np.hypot(*np.diff(pts, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        t = np.arange(0, s[-1], 8.0)
        path = np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], 1)
        tangent = np.gradient(path, axis=0)
        tangent /= np.maximum(np.hypot(*tangent.T), 1e-9)[:, None]
        amp, wave = MEANDER
        wind = amp * np.sin(t / wave * 2 * math.pi + rng.uniform(0, 2 * math.pi)) * \
            smoothstep(0, wave * 0.5, t) * smoothstep(0, wave * 0.5, t[-1] - t)
        path = path + np.stack([-tangent[:, 1], tangent[:, 0]], 1) * wind[:, None]
        ground_h = ndimage.map_coordinates(h, [path[:, 1] / cell, path[:, 0] / cell],
                                           order=1, mode="nearest")
        surf = ndimage.uniform_filter1d(ground_h, 5, mode="nearest") - LAVA_DROP
        if k == 0 and spring_level is not None:
            surf[0] = min(surf[0], spring_level)
        if branch is not None:
            surf[0] = min(surf[0], branch)
        surf = np.minimum.accumulate(surf)
        paths.append((path, surf))
        dist, along = _polyline_dist(path, X, Y)
        idx = np.clip(np.round(along / 8.0).astype(int), 0, len(surf) - 1)
        wet = (dist < CANAL_HALF) & ~blocked
        for kk, rad in END_POOLS:
            if kk == k:
                end = path[-1]
                pool = np.hypot(X - end[0], Y - end[1]) < rad
                wet |= pool & ~blocked
                idx = np.where(pool, len(surf) - 1, idx)
        level = np.where(wet, np.minimum(level, surf[idx]), level)
        lava |= wet
    if spring_level is not None:
        level = np.where(spring_m, np.minimum(level, spring_level), level)
        lava |= spring_m
    # (no specks)
    lab, n = ndimage.label(lava)
    sizes = np.bincount(lab.ravel())
    lava &= (sizes >= 6)[lab] & (lab > 0)
    h[win] = np.where(lava, level, h[win])
    # (the banks eased down to the lava: a gentle cut, never a trench; not the roads)
    d_lava, (nj, ni) = ndimage.distance_transform_edt(~lava, return_indices=True)
    near_level = np.where(lava[nj, ni], level[nj, ni], np.inf)
    cap = near_level + LAVA_BANK + np.maximum(0, d_lava * cell - cell) * BANK_SLOPE
    cut = ~lava & (d_lava * cell < BANK_BAND) & ~fin["road"][win] & ~keep_out & \
        (trail_px > LAVA_CLEAR / 2)
    h[win] = np.where(cut, np.minimum(h[win], cap), h[win])
    l_max = ndimage.grey_dilation(np.where(lava, level, -1e9), size=5)
    bank_ok = ~lava & (l_max > -1e8) & ~fin["road"][win] & ~keep_out

    def banks():
        # (the banks just above the lava, never the roads)
        hw = h[win]
        h[win] = np.where(bank_ok & (hw < l_max + LAVA_BANK), l_max + LAVA_BANK, hw)

    banks()
    fin["lava"][win] |= lava
    fin["attrs"][win] |= np.where(lava, a_lava, 0).astype(np.uint8)

    # --- The props: the valley's plants removed
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}

    def in_valley(x, y, share):
        aa = ((x - centre[0]) * u[0] + (y - centre[1]) * u[1]) / HALF_LENGTH
        bb = ((x - centre[0]) * v[0] + (y - centre[1]) * v[1]) / HALF_WIDTH
        return math.hypot(aa, bb) < share

    props = [p for p in props if not (p[0] in cleared and in_valley(p[1], p[2], CLEAR))]
    # (and whatever stood where the lava now runs: its rocks and stones, LAVA_NEAR px)
    near_lava = np.zeros_like(fin["lava"])
    near_lava[win] = ndimage.binary_dilation(lava, iterations=LAVA_NEAR // cell)

    def dry(x, y):
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        return not near_lava[j, i]

    props = [p for p in props if not in_valley(p[1], p[2], CLEAR) or dry(p[1], p[2])]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    taken = np.zeros_like(hard)
    out = []

    # The forges, flattened ground under each
    forges = []
    for k, (fa, fb, scale) in enumerate(FORGES):
        hx, hy = (q * scale_k * scale / 100 for q in FORGE_HALF)
        base = frame_to_px(fa, fb)
        # (its front toward the valley's axis; the foundry's down the valley)
        look = -u if fb == 0 else -v * np.sign(fb)
        rot = facing(*look)
        placed = None
        for dx, dy in JITTER:
            x, y = base + u * dx + v * dy
            if math.hypot(x - site[0], y - site[1]) < SITE_KEEP + hy:
                continue
            jj, ii = footprint(x, y, rot, hx, hy, MARGIN)
            if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
                continue
            placed = (x, y)
            break
        if placed is None:
            print("forge valley: no room for forge %d" % k)
            forges.append(None)
            continue
        x, y = placed
        jj, ii = footprint(x, y, rot, hx, hy, cell)
        target = float(np.median(h[jj, ii]))
        for ring_px, keep in ((cell * 5, 0.3), (cell * 3, 0.6)):
            rj, ri = footprint(x, y, rot, hx, hy, ring_px)
            free = ~hard[rj, ri]
            h[rj[free], ri[free]] = h[rj[free], ri[free]] * (1 - keep) + target * keep
        h[jj, ii] = target
        taken[jj, ii] = True
        out.append([prop_types.index("forge"), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360])
        forges.append((x, y, rot, hx, hy, look))

    def free_disc(x, y, radius):
        jj, ii = footprint(x, y, 0, radius, radius, 0)
        return len(jj) > 0 and not hard[jj, ii].any() and not taken[jj, ii].any()

    def take_disc(x, y, radius):
        jj, ii = footprint(x, y, 0, radius, radius, 0)
        taken[jj, ii] = True

    # The rails: a main line down the axis from the road's end to the foundry, a spur
    # from each forge to it, crossing the canals on their girders
    rail = prop_types.index("minecart")
    seg_px = RAIL_LENGTH * scale_k * RAIL_SCALE / 100
    rail_hard = fin["water"] | fin["road"] | fin["bridge"] | fin["circuit"]

    def lay_rails(start, way, most, stop=None):
        """Segments from `start` (px) along `way` (unit), at most `most`, until a
        taken or hard point, the site, or `stop(x, y)`; returns how many"""
        rot = int(round(facing(*way))) % 360
        for n in range(most):
            px, py = start + way * seg_px * n
            i = min(cols - 1, max(0, int(round(px / cell))))
            j = min(rows - 1, max(0, int(round(py / cell))))
            if rail_hard[j, i] or taken[j, i] or (stop and stop(px, py)) or \
                    math.hypot(px - site[0], py - site[1]) < SITE_KEEP:
                return n
            # (over the lava: the rails alone, on their girders)
            wagon = dry(px, py) and rng.uniform() < WAGON
            out.append([rail, int(px), int(py), RAIL_SCALE, rot, 0 if wagon else 1])
            take_disc(px, py, seg_px * 0.4)
        return most

    main = frame_to_px(RAIL_FROM, 0) + u * seg_px * 0.5
    lay_rails(main, u, int((FORGES[0][0] - RAIL_FROM) * HALF_LENGTH / seg_px) + 1)

    def on_main(x, y):
        return abs((x - centre[0]) * v[0] + (y - centre[1]) * v[1]) < seg_px * 0.7

    for f in forges[1:]:
        if f is None:
            continue
        x, y, rot, hx, hy, look = f
        # (from just past the flattened ground before its front)
        start = np.array([x, y]) + look * (hy + seg_px * 0.5 + cell * 1.5)
        lay_rails(start, look, RAIL_MAX, on_main)

    # The crucibles by the forges: before their front corners, else beside them
    for f in forges:
        if f is None:
            continue
        x, y, rot, hx, hy, look = f
        side = np.array([-look[1], look[0]])
        for s in (-1, 1):
            scale = int(rng.uniform(*CRUCIBLE[1]))
            rad = CRUCIBLE[0] * scale_k * scale / 100
            # (clear of the forge's flattened ground, its margin and the disc's own)
            for spot in (look * (hy + rad + 24) + side * s * hx * 0.7,
                         side * s * (hx + rad + 24) + look * hy * 0.4,
                         side * s * (hx + rad + 24) - look * hy * 0.4):
                cx, cy = np.array([x, y]) + spot
                if math.hypot(cx - site[0], cy - site[1]) < SITE_KEEP or \
                        not free_disc(cx, cy, rad + 6):
                    continue
                take_disc(cx, cy, rad)
                out.append([prop_types.index("crucible"), int(cx), int(cy), scale,
                            int(rng.integers(360))])
                break

    # The slag heaps: dark rocks and boulders in a clump
    rock, boulder = prop_types.index("rock"), prop_types.index("boulder")
    for sa, sb in SLAG:
        cx, cy = frame_to_px(sa, sb)
        for _ in range(int(rng.integers(*SLAG_ROCKS))):
            d = rng.uniform(0, SLAG_SPREAD)
            ang = rng.uniform(0, 2 * math.pi)
            x, y = cx + math.cos(ang) * d, cy + math.sin(ang) * d
            if math.hypot(x - site[0], y - site[1]) < SITE_KEEP or not free_disc(x, y, 14) \
                    or not dry(x, y):
                continue
            big = rng.uniform() < 0.45
            scale = int(rng.uniform(90, 160) if big else rng.uniform(70, 140))
            out.append([boulder if big else rock, int(x), int(y), scale,
                        int(rng.integers(360)), SLAG_TINT])

    # The lampposts along the valley's road (the map's lamps)
    lamp = prop_types.index("lamppost")
    step, offset, share = LAMPS
    for road in roads:
        pts = np.asarray(road, float)
        if np.min(np.hypot(pts[:, 0] - centre[0], pts[:, 1] - centre[1])) > HALF_LENGTH:
            continue
        seg = np.hypot(*np.diff(pts, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        for d in np.arange(step / 2, s[-1], step):
            cx, cy = np.interp(d, s, pts[:, 0]), np.interp(d, s, pts[:, 1])
            if not in_valley(cx, cy, share):
                continue
            dx = np.interp(d + 8, s, pts[:, 0]) - np.interp(d - 8, s, pts[:, 0])
            dy = np.interp(d + 8, s, pts[:, 1]) - np.interp(d - 8, s, pts[:, 1])
            norm = math.hypot(dx, dy) or 1
            nx, ny = -dy / norm, dx / norm
            heading = math.degrees(math.atan2(dx, dy)) % 360
            for sd in (1, -1):
                x, y = cx + nx * offset * sd, cy + ny * offset * sd
                i = min(cols - 1, max(0, int(round(x / cell))))
                j = min(rows - 1, max(0, int(round(y / cell))))
                if hard[j, i] or taken[j, i] or \
                        math.hypot(x - site[0], y - site[1]) < SITE_KEEP:
                    continue
                out.append([lamp, int(x), int(y), 100,
                            int(heading + (90 if sd > 0 else 270)) % 360])

    # (the ground flattened under the forges never sinks the banks under the lava)
    banks()
    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("forge valley: centre (%d, %d), lava %d points, %s" % (
        centre[0], centre[1], int(lava.sum()),
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return props + out
