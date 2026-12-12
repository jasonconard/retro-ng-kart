"""
The countryside's landmarks: two points of interest in the island's meadows and
forests, away from the sites.

- Water mills (`watermill`, up to MILLS): a mill house of stone below and half-timbering
  above, its great paddle wheel turning (hub-props.ts SPINNING: about the model's y axis)
  over a short stone-lined millrace along the model's x, its front (+y: the wheel, the
  race) facing a river. Laid where a river runs beside a road or a trail without
  touching either: on the land between them, WAY px from the road's or trail's edge,
  MILL_RIVER cells from the river, on ground nearly flat (levelled a little under it).
- A ruined castle (`castle`, its 6th number a bit per variant: PARTS, hub-props.ts
  castleParts), one, on a clear hilltop seen from afar (a landmark): its crumbled
  curtain wall with four chipped round towers and a breach in its front (1: the walls a
  list of boxes, island.ts SOLID_VARIANTS: the kart drives into the courtyard through
  the breach), its truncated keep (2) in the courtyard's back corner, a few fallen
  blocks (4) inside and outside; ivy on them. The hilltop is levelled gently into a
  plateau (no road, water, site or trail near it), the plants on it removed. A dirt
  trail climbs to the breach from the nearest road (trails.py's search: never steeper
  than its MAX_GRADE), added last to the trails.

island1_map.py's export calls place_country_landmarks after the sites are dressed (the
woods' variety) and before the footings: every other site, road, trail and prop stays
where it was; its own random numbers (SEED + 2033).
"""

import math

import numpy as np

from valhalla_crater import natural_heights
from scipy import ndimage
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

from trails import (BAND, CLEAR, DIG, MAX_GRADE, OBSTACLE_DEFAULT, OBSTACLE_MARGIN,
                    OBSTACLES, SOFT, TRAIL_HALF, _disc, _graph, _resample, _sample,
                    _smooth)

#: The biomes of the countryside
BIOMES = ("meadow", "forest")
#: The props that are plants or small things on the ground (removed under the
#: landmarks; the rest: buildings, made things, kept clear)
PLANTS = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
          "fern", "bamboo", "pebbles", "deadwood", "log", "bones", "reeds", "lilypads",
          "birds", "butterflies", "fish", "crabs", "woodland"}

# ---- The water mills ----
#: How many at most, px between two at least
MILLS = 3
MILL_APART = 2000
#: Their scales (%)
MILL_SCALE = (95, 110)
#: Cells from the river's water to the mill's centre (its race on the land between)
MILL_RIVER = (2.2, 5.0)
#: px from the road's or trail's edge to the mill's centre: at least, at most, best
WAY = (50, 420, 140)
#: px: the river's nearest water this close to a road or a trail (it runs beside one)
RIVER_WAY = 700
#: px from a bridge, from a site's centre, from a made thing
MILL_BRIDGE = 360
MILL_SITE = 700
MILL_MADE = 80
#: px: the most the ground may vary under a mill (it is levelled to its centre)
MILL_FLAT = 14
#: The mill's reach (model units: its house, race and wheel) and its levelled ground
#: (cells, then eased over MILL_EASE cells)
MILL_REACH = 24
MILL_LEVEL = 2.0
MILL_EASE = 2.0

# ---- The ruined castle ----
#: Its scale (%), its reach (model units: the curtain wall's corner towers)
CASTLE_SCALE = 125
CASTLE_REACH = 50
#: A hilltop: the highest point within HILL cells, rising RISE px above the lowest
#: within LOW cells, below TOO_HIGH px (not the mountain)
HILL = 61
LOW = 81
RISE = 45
TOO_HIGH = 520
#: The plateau levelled (cells beyond the castle's reach) and its easing (cells)
PLATEAU = 1.0
PLATEAU_EASE = 6.0
#: px: the most the ground may vary over the plateau (levelled to its mean)
CASTLE_FLAT = 70
#: px kept from the roads' and trails' edges, the water; the nearest road at most;
#: from a site's centre; from a made thing
CASTLE_WAY = 220
CASTLE_WATER = 260
CASTLE_ROAD_FAR = 2000
CASTLE_SITE = 1400
CASTLE_MADE = 260
#: The pieces (model units in the castle's frame, its front +y): (variant, x, y, turn
#: degrees, scale share); the keep in the courtyard's back corner, fallen blocks inside
#: and outside the walls
WALLS, KEEP, BLOCKS = 1, 2, 4
PIECES = [(WALLS, 0, 0, 0, 1.0), (KEEP, -17, -17, 0, 1.0),
          (BLOCKS, 17, -22, 35, 0.9), (BLOCKS, 24, 14, 160, 0.8),
          (BLOCKS, -22, 52, 80, 0.85), (BLOCKS, 28, 54, 250, 0.75),
          (BLOCKS, -52, -10, 120, 0.8)]
#: The torches (lit at night) flanking the breach outside the curtain wall (model units
#: in the castle's frame: x aside, y out; the breach between x -8 and 8 at y 40), their
#: scale (%)
BREACH_TORCHES = ([-12, 12], 45, 130)
#: The trail: from the breach's outside (model y) to the breach itself (model y): it
#: stops there, its round end (TRAIL_HALF) short of the courtyard's paving (half 38),
#: never showing between the flagstones
BREACH_OUT = 54
BREACH_IN = (47,)
#: The trail's search window (cells round the castle)
WINDOW = 160


def facing(dx, dy):
    """The rotation (degrees) turning a model's front (+y) toward map direction (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def to_map(x, y, rot, k, mx, my):
    """A model point (mx, my) of a prop at (x, y) px turned rot degrees, drawn k times
    bigger: its map position (px)"""
    r = math.radians(rot)
    c, s = math.cos(r), math.sin(r)
    return x + (mx * c - my * s) * k, y - (mx * s + my * c) * k


def _level(h, locked, x, y, cell, inner, ease, target):
    """The ground within `inner` cells of (x, y) px set to `target`, eased into the
    slope over `ease` cells (smoothstep); the locked points kept"""
    rows, cols = h.shape
    r = inner + ease
    j0, j1 = max(0, int(y / cell - r) - 1), min(rows, int(y / cell + r) + 2)
    i0, i1 = max(0, int(x / cell - r) - 1), min(cols, int(x / cell + r) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    d = np.hypot(ii - x / cell, jj - y / cell)
    t = np.clip((r - d) / ease, 0, 1)
    w = t * t * (3 - 2 * t)
    w[locked[j0:j1, i0:i1]] = 0
    sub = h[j0:j1, i0:i1]
    sub += w * (target - sub)


def place_country_landmarks(fin, names, props, prop_types, cell, sites, trails,
                            scale_k, seed):
    """The water mills and the ruined castle (see above). `sites`: [(name, (x, y))] px;
    `trails`: px polylines (the castle's trail appended last); `scale_k`: the props
    drawn this much bigger. fin["h"] levelled under them. Returns the props (the plants
    under the new ones removed, the new ones added) and the trails"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    by_index = {prop_types.index(t): t for t in prop_types}
    t_mill, t_castle = prop_types.index("watermill"), prop_types.index("castle")
    countryside = np.isin(fin["biome"], [names.index(b) for b in BIOMES if b in names])
    bad = fin["water"] | fin["road"] | fin["bridge"] | fin["circuit"] | fin["lava"] | \
        fin["sea"]
    river = fin["water"] & ~fin["lakes"] & ~fin["sea"] & ~fin["frozen"]
    # (the ways: the roads and the trails; px from their edges)
    ways = fin["road"] & ~fin["circuit"]
    for t in trails:
        for x, y in t:
            j, i = int(round(y / cell)), int(round(x / cell))
            if 0 <= j < rows and 0 <= i < cols:
                ways[j, i] = True
    way_px, (wy_, wx_) = ndimage.distance_transform_edt(~ways, return_indices=True)
    way_px = way_px * cell
    river_d, (ry_, rx_) = ndimage.distance_transform_edt(~river, return_indices=True)
    bridge_px = ndimage.distance_transform_edt(~fin["bridge"]) * cell
    water_px = ndimage.distance_transform_edt(~(fin["water"] | fin["sea"])) * cell
    site_px = np.full((rows, cols), np.inf)
    jj, ii = np.mgrid[0:rows, 0:cols]
    for _, (sx, sy) in sites:
        j0, j1 = max(0, int(sy / cell) - 120), min(rows, int(sy / cell) + 121)
        i0, i1 = max(0, int(sx / cell) - 120), min(cols, int(sx / cell) + 121)
        d = np.hypot(ii[j0:j1, i0:i1] * cell - sx, jj[j0:j1, i0:i1] * cell - sy)
        site_px[j0:j1, i0:i1] = np.minimum(site_px[j0:j1, i0:i1], d)
    made = [p for p in props if by_index[p[0]] not in PLANTS]
    made_tree = cKDTree(np.array([[p[1], p[2]] for p in made], float))
    locked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"] |
                                     fin["sea"], iterations=1) | fin["road"] | \
        fin["circuit"] | ways
    new, clear = [], []

    # ---- The water mills ----
    span = ndimage.maximum_filter(h, 5) - ndimage.minimum_filter(h, 5)
    ok = countryside & ~bad & (river_d >= MILL_RIVER[0]) & (river_d <= MILL_RIVER[1]) & \
        (way_px >= WAY[0]) & (way_px <= WAY[1]) & (bridge_px > MILL_BRIDGE) & \
        (site_px > MILL_SITE) & (span < MILL_FLAT)
    # (the river beside the way: its nearest water near a road or a trail)
    ok &= way_px[ry_, rx_] < RIVER_WAY
    cands = []
    for j, i in np.argwhere(ok):
        # (the way on the other side: the river between it and the mill, never)
        rx, ry = rx_[j, i] - i, ry_[j, i] - j
        wx, wy = wx_[j, i] - i, wy_[j, i] - j
        if rx * wx + ry * wy > 0.2 * math.hypot(rx, ry) * math.hypot(wx, wy):
            continue
        score = abs(way_px[j, i] - WAY[2]) + 4 * span[j, i] + rng.uniform(0, 20)
        cands.append((score, int(i), int(j)))
    cands.sort()
    mills = []
    for score, i, j in cands:
        if len(mills) >= MILLS:
            break
        x, y = i * cell, j * cell
        if any(math.hypot(x - mx, y - my) < MILL_APART for mx, my, _, _ in mills):
            continue
        if made_tree.query_ball_point((x, y), MILL_MADE):
            continue
        scale = int(rng.integers(MILL_SCALE[0], MILL_SCALE[1] + 1))
        rot = int(round(facing(rx_[j, i] - i, ry_[j, i] - j))) % 360
        k = scale_k * scale / 100
        # (its house, race and wheel all on dry land, off the ways)
        corners = [to_map(x, y, rot, k, mx, my) for mx in (-20, 0, 20)
                   for my in (-12, 0, 16)]
        if any(bad[min(rows - 1, int(round(cy / cell))), min(cols - 1, int(round(cx / cell)))]
               or way_px[min(rows - 1, int(round(cy / cell))),
                         min(cols - 1, int(round(cx / cell)))] < 24
               for cx, cy in corners):
            continue
        mills.append((x, y, scale, rot))
    for x, y, scale, rot in mills:
        _level(h, locked, x, y, cell, MILL_LEVEL, MILL_EASE,
               float(h[int(round(y / cell)), int(round(x / cell))]))
        new.append([t_mill, x, y, scale, rot])
        clear.append((x, y, MILL_REACH * scale_k * scale / 100 + 8))

    # ---- The ruined castle ----
    k = scale_k * CASTLE_SCALE / 100
    reach = CASTLE_REACH * k / cell  # cells
    # (the hills as they were before a crater's wall was raised on them: Valhalla's,
    # valhalla_crater.py, is no hill of the countryside, and no hilltop lower than it
    # within HILL cells would be one any more)
    hs = ndimage.uniform_filter(natural_heights(fin), 7)
    top = (hs == ndimage.maximum_filter(hs, HILL)) & countryside & ~bad & \
        (hs - ndimage.minimum_filter(hs, LOW) > RISE) & (hs < TOO_HIGH) & \
        (way_px > CASTLE_WAY) & (water_px > CASTLE_WATER) & (site_px > CASTLE_SITE) & \
        (fin["road_dist"] * cell < CASTLE_ROAD_FAR)
    best = None
    disc = int(math.ceil(reach + PLATEAU))
    for j, i in np.argwhere(top):
        j0, j1 = max(0, j - disc), min(rows, j + disc + 1)
        i0, i1 = max(0, i - disc), min(cols, i + disc + 1)
        inside = np.hypot(jj[j0:j1, i0:i1] - j, ii[j0:j1, i0:i1] - i) <= reach + PLATEAU
        sub = h[j0:j1, i0:i1][inside]
        if sub.max() - sub.min() > CASTLE_FLAT or bad[j0:j1, i0:i1][inside].any() or \
                countryside[j0:j1, i0:i1][inside].mean() < 0.9:
            continue
        if made_tree.query_ball_point((i * cell, j * cell), CASTLE_MADE):
            continue
        rise = hs[j, i] - hs[max(0, j - 40):j + 41, max(0, i - 40):i + 41].min()
        score = rise - 0.03 * fin["road_dist"][j, i] * cell + rng.uniform(0, 5)
        if best is None or score > best[0]:
            best = (score, int(i), int(j), float(rise))
    castle = None
    if best is not None:
        _, ci, cj, rise = best
        x, y = ci * cell, cj * cell
        # (its breach facing the nearest road)
        rot = int(round(facing(fin["road_x"][cj, ci] - ci, fin["road_y"][cj, ci] - cj))) % 360
        j0, j1 = max(0, cj - disc), min(rows, cj + disc + 1)
        i0, i1 = max(0, ci - disc), min(cols, ci + disc + 1)
        inside = np.hypot(jj[j0:j1, i0:i1] - cj, ii[j0:j1, i0:i1] - ci) <= reach + PLATEAU
        target = float(h[j0:j1, i0:i1][inside].mean())
        _level(h, locked, x, y, cell, reach + PLATEAU, PLATEAU_EASE, target)
        for variant, mx, my, turn, share in PIECES:
            px, py = to_map(x, y, rot, k, mx, my)
            scale = int(round(CASTLE_SCALE * share))
            jit = int(rng.integers(-12, 13)) if variant == BLOCKS else 0
            new.append([t_castle, int(round(px)), int(round(py)), scale,
                        (rot + turn + jit) % 360, variant])
        # (the torches at the breach: no random numbers, the rest stays as it was)
        t_torch = prop_types.index("torch")
        for mx in BREACH_TORCHES[0]:
            px, py = to_map(x, y, rot, k, mx, BREACH_TORCHES[1])
            new.append([t_torch, int(round(px)), int(round(py)), BREACH_TORCHES[2],
                        rot % 360])
        clear.append((x, y, (CASTLE_REACH + 12) * k))
        for _, mx, my, _, share in PIECES[2:]:
            px, py = to_map(x, y, rot, k, mx, my)
            clear.append((px, py, 9 * k))
        castle = (x, y, rot, rise, target)

    # The plants under the new props removed
    kept = []
    removed = 0
    for p in props:
        if by_index[p[0]] in PLANTS and any(
                math.hypot(p[1] - cx, p[2] - cy) < r for cx, cy, r in clear):
            removed += 1
            continue
        kept.append(p)
    props = kept + new

    # ---- The castle's trail, from the nearest road up to its breach ----
    trail = None
    if castle is not None:
        trail = _castle_trail(fin, cell, prop_types, props, sites, castle, k, locked)
        if trail is not None:
            props = _clear_trail(props, prop_types, trail, cell)
            trails = trails + [[[int(round(px)), int(round(py))]
                                for px, py in _resample(trail, 4.0) * cell]]
    print("country landmarks: %d water mills (%s); castle %s; %d plants cleared" % (
        len(mills), ", ".join("(%d, %d) rot %d" % (x, y, r) for x, y, _, r in mills),
        "(%d, %d) rot %d, rise %.0f px, plateau %.0f px, trail %s" % (
            castle[0], castle[1], castle[2], castle[3], castle[4],
            "%d px" % (np.hypot(*np.diff(trail, axis=0).T).sum() * cell)
            if trail is not None else "none") if castle else "none", removed))
    return props, trails


def _castle_trail(fin, cell, prop_types, props, sites, castle, k, locked):
    """The trail (cells polyline, from the road's centreline to the breach) climbing
    from the nearest road to the castle's breach, None when none is found; fin["h"]
    eased under it as trails.py's"""
    x, y, rot = castle[0], castle[1], castle[2]

    def reach(p, t):
        # (the castle's pieces: its keep and blocks; its curtain wall, the ring)
        if t == "castle":
            return 14 * 1.5 * p[3] / 100 if len(p) > 5 and p[5] != WALLS else 0
        return None

    return trail_to(fin, cell, prop_types, props, sites,
                    to_map(x, y, rot, k, 0, BREACH_OUT),
                    [to_map(x, y, rot, k, 0, my) for my in BREACH_IN],
                    (x, y, CASTLE_REACH * k), reach, "the castle's")


def trail_to(fin, cell, prop_types, props, sites, start, inner, ring, reach, name):
    """The trail (cells polyline, from the road's centreline to its end) from the
    nearest road (within WINDOW cells) to `start` (px), then on to the `inner` points
    (px), None when none is found or too steep; fin["h"] eased under it as trails.py's.
    `ring`: (x, y, r) px, a disc walked round (its edge and a cell more); `reach(p,
    type)`: a prop's obstacle radius (px), None for its default (trails.py's)"""
    h = fin["h"]
    rows, cols = h.shape
    si, sj = start[0] / cell, start[1] / cell
    j0, j1 = max(0, int(sj) - WINDOW), min(rows, int(sj) + WINDOW + 1)
    i0, i1 = max(0, int(si) - WINDOW), min(cols, int(si) + WINDOW + 1)
    road = (fin["road"] & ~fin["bridge"] & ~fin["circuit"])[j0:j1, i0:i1]
    if not road.any():
        return None
    hard = (fin["water"] | fin["lava"] | fin["bridge"] |
            ndimage.binary_dilation(fin["circuit"], iterations=3)).copy()
    for _, (px, py) in sites:
        _disc(hard, py / cell, px / cell, 360 / cell)
    soft = {prop_types.index(t) for t in SOFT if t in prop_types}
    for p in props:
        if p[0] in soft or not (0 <= p[2] / cell < rows and 0 <= p[1] / cell < cols):
            continue
        t = prop_types[p[0]]
        if t in ("birds", "butterflies", "fish", "crabs", "lilypads", "mist", "pier",
                 "waterfall", "foam"):
            continue
        r = reach(p, t)
        if r is None:
            r = OBSTACLES.get(t, OBSTACLE_DEFAULT) * 1.5 * p[3] / 100
        _disc(hard, p[2] / cell, p[1] / cell, (r + OBSTACLE_MARGIN) / cell)
    # (the ring walked round, the start's outside free)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    d = np.hypot(ii - ring[0] / cell, jj - ring[1] / cell)
    hard[j0:j1, i0:i1] |= d <= ring[2] / cell + 1.0
    free = (~hard[j0:j1, i0:i1]) | road
    start = (int(round(sj)) - j0, int(round(si)) - i0)
    free[max(0, start[0] - 1):start[0] + 2, max(0, start[1] - 1):start[1] + 2] = True
    gy, gx = np.gradient(h, cell)
    extra = 4.0 * np.maximum(np.hypot(gx, gy) - 0.25, 0)[j0:j1, i0:i1]
    graph = _graph(h[j0:j1, i0:i1], free, extra, cell)
    source = start[0] * free.shape[1] + start[1]
    cost, pred = dijkstra(graph, directed=False, indices=source,
                          return_predecessors=True)
    cost = cost.reshape(free.shape)
    reached = road & np.isfinite(cost)
    if not reached.any():
        return None
    node = int(np.argmin(np.where(reached, cost, np.inf)))
    cells = []
    while node >= 0:
        cells.append((node % free.shape[1] + i0, node // free.shape[1] + j0))
        node = pred[node]
    path = np.array(cells, float)  # from the road to the start
    rj, ri = int(path[0, 1]), int(path[0, 0])
    path = np.vstack([[fin["road_x"][rj, ri], fin["road_y"][rj, ri]], path])
    path = _resample(_smooth(_resample(path, 0.5), free_full(free, j0, i0, rows, cols)),
                     0.5)
    # (on to its end: into the castle's breach, stopping short of the courtyard's
    # paving)
    path = _resample(np.vstack([path, np.array(inner, float).reshape(-1, 2) / cell]),
                     0.5)
    if np.abs(np.diff(_sample(h, path[:, 0], path[:, 1]))).max() > MAX_GRADE * cell:
        print("landmarks: %s trail too steep, dropped" % name)
        return None
    # The ground: a narrow band eased toward the trail's smoothed profile
    prof = ndimage.gaussian_filter1d(_sample(h, path[:, 0], path[:, 1]), 6, mode="nearest")
    b0, b1 = max(0, int(path[:, 1].min()) - 3), min(rows, int(path[:, 1].max()) + 4)
    a0, a1 = max(0, int(path[:, 0].min()) - 3), min(cols, int(path[:, 0].max()) + 4)
    mask = np.ones((b1 - b0, a1 - a0), bool)
    idx = np.full(mask.shape, -1, np.int64)
    pj = np.clip(np.round(path[:, 1]).astype(int) - b0, 0, mask.shape[0] - 1)
    pi = np.clip(np.round(path[:, 0]).astype(int) - a0, 0, mask.shape[1] - 1)
    mask[pj, pi] = False
    idx[pj, pi] = np.arange(len(path))
    _, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
    near = idx[iy, ix]
    bj, bi = np.mgrid[b0:b1, a0:a1]
    dd = np.hypot(bi - path[near, 0], bj - path[near, 1])
    wgt = np.clip((BAND[1] - dd) / (BAND[1] - BAND[0]), 0, 1)
    no_touch = fin["water"] | fin["road"] | fin["bridge"] | fin["lava"] | fin["circuit"]
    wgt[no_touch[b0:b1, a0:a1]] = 0
    sub = h[b0:b1, a0:a1]
    sub += wgt * np.clip(prof[near] - sub, -DIG, DIG)
    return path


def free_full(free, j0, i0, rows, cols):
    """The crop's free cells as a whole map's mask (the rest free: _smooth's check)"""
    out = np.ones((rows, cols), bool)
    out[j0:j0 + free.shape[0], i0:i0 + free.shape[1]] = free
    return out


def _clear_trail(props, prop_types, path, cell):
    """The plants and small things along the trail removed (as trails.py's)"""
    soft = {prop_types.index(t): r for t, r in SOFT.items() if t in prop_types}
    segs = np.hstack([path[:-1], path[1:]]) * cell
    ax, ay, bx, by = segs.T
    dx, dy = bx - ax, by - ay
    kept = []
    for p in props:
        r = soft.get(p[0])
        if r is None:
            kept.append(p)
            continue
        reach = TRAIL_HALF + CLEAR + r * 1.5 * p[3] / 100
        tt = np.clip(((p[1] - ax) * dx + (p[2] - ay) * dy) /
                     np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
        if np.min(np.hypot(ax + dx * tt - p[1], ay + dy * tt - p[2])) < reach:
            continue
        kept.append(p)
    return kept
