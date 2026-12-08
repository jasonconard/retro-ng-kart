"""
The crystal waste's two trails (« Désert de cristaux », crystal_waste.py): from a fork
inside the waste, a dirt trail (trails.py's style) to each of its two neighbours:

- north to Jungle Volcanique: over the jungle's river on a wooden footbridge (the
  forest trails' `bridgewood` spans, stretched to fit, as the swamp's boardwalks:
  swamp_glow.py), then up through the jungle to the road beside the race's start (an
  island road's point within JUNGLE_END px of its site, off its circuit);
- south-west to Station orbitale: down through the desert to the road arriving at the
  space centre (a point of it within STATION_END px of the site, short of its arch).

The fork: the waste's cell (CORE cells inside its edge at least) where the two
trails' costs added up are the least (the shortest way to both): a wooden signpost
(signposts.py's `signpost`: its post, an arrow per trail, the site's name on it,
its distance in km when far) stands beside it, in the widest corner between the
two trails.

The trails are found as trails.py's (a shortest path over the cells, 8 neighbours,
never steeper than MAX_GRADE, the slopes across them, the trees, the water's edge
costing more; never over the lava, the circuits, the race sites, the bridges, the
dressed ground nor the solid props, walked round; the plants and small things along
them removed), and the jungle's over the river where its crossing is the shortest
(WATER_COST per px of water: one crossing, its banks no more than BANK px above the
water, no fall nor rapid there, away from the other bridges): its crossing made
straight, RUNOUT px of straight approach on each bank, the trail leaving each
approach on a wide curve (EASE: a cubic from the approach, along the footbridge, to
the trail further on, along it; the longest staying on free cells). The deck (bridges.py
lay_walkway: the water and the bridge bits) at the banks' mean height (above the
water by WALK_CLEARANCE at least), the land at its ends and beside it eased to it
(as the swamp's boardwalks); a narrow band of ground eased under the trails (as
trails.py: DIG px at most).

island1_map.py's export calls lay_crystal_trails after the half tunnels, before the
signposts (their posts where the trails meet the roads: signposts.py), the steps
softened and the footings laid: every other site, road, trail and prop stays where
it was. No random numbers but the fork's post's lean (drawn at its place:
local_random.py, SEED + 2680).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

from bridges import BRIDGE_TYPES, lay_walkway, walkway_strip
from local_random import local_rng
from signposts import KM, KM_FROM, KM_MAX, KM_SHIFT, LEVELS, POST, SCALE, SITE_SHIFT, \
    TURN
from trails import (AIRBORNE, BAND, CLEAR, DIG, GRADE_COST, MAX_GRADE, OBSTACLE_DEFAULT,
                    OBSTACLE_MARGIN, OBSTACLES, SIDE_COST, SIDE_FREE, SITE_CLEAR, SOFT,
                    TRAIL_HALF, TREE_COST, WET_COST, _disc, _resample, _sample, _smooth,
                    facing)

#: The search's window (cells: columns, rows), round the waste and its neighbours
WINDOW = ((1380, 1792), (480, 1100))
#: The fork: this many cells inside the waste's edge at least
CORE = 20
#: The trails' ends: an island road's point (map px from the site) within this reach
#: of Jungle Volcanique's start (off its circuit), of Station orbitale's site (short of
#: its arch: SITE_CLEAR beyond it), END_APART px from the other trails' ends
JUNGLE_END = (200, 1100)
STATION_END = (SITE_CLEAR + 40, 1100)
#: px kept between a trail's end on the road and another trail's
END_APART = 300
#: The river: a px of water costs this many of land; the banks at most this far above
#: the water (px); its surface stepping more than FALL px (a fall, a rapid) kept clear
#: (FALL_CLEAR cells round it), the other bridges (BRIDGE_CLEAR cells round them)
WATER_COST = 30.0
BANK = 22.0
FALL = 3.0
FALL_CLEAR = 4
BRIDGE_CLEAR = 8
#: px of straight approach to the footbridge on each bank
RUNOUT = 80.0
#: px along the trail the curve leaving each approach joins it (the longest first that
#: stays on free cells), its tangents' pull (a share of that length: at the approach,
#: along the footbridge, longer, the turn spread over the curve; where it joins)
EASE = (800, 700, 600, 500, 420, 340, 260, 180, 100)
EASE_PULL = (1.5, 0.75)
#: The footbridge (as the swamp's boardwalks): its spans, their stretch, the deck's
#: half width (px at scale 100), above the water at least (px), the ramp beyond its
#: ends and the band beside it eased to its floor (px), past each bank onto the land
WALK_TYPE = "bridgewood"
WALK_STRETCH = (0.85, 1.15)
WALK_HALF = 34
WALK_CLEARANCE = 2
WALK_RAMP = 64
WALK_SIDE = 24
WALK_ONTO = 8
#: px kept from a trail's edge for the fork's post, its distance from the fork (first
#: try, last, step), its arrows' direction read this far along each trail
POST_KEEP = TRAIL_HALF + 14
POST_FROM = (34.0, 90.0, 4.0)
AIM = 110.0
#: The crystal waste's own props: its petrified trunks (lying across the way: removed
#: along the trails as the plants, their reach in model units), its crystals (walked
#: round, their reach: the engine's SOLID_PROPS)
SOFT_HERE = {**SOFT, "petrified": 13}
OBSTACLES_HERE = {**OBSTACLES, "crystal": 7}
#: The sites the trails lead to (their ids), in the order of the post's arrows
DESTINATIONS = ("volcano-jungle", "orbital-station")


def _graph(hc, land, river, extra, cell):
    """The window's cells as an undirected graph: the moves between free land
    neighbours no steeper than MAX_GRADE (trails.py's cost), and over the river's
    water (WATER_COST per px; its surface level, its banks no more than BANK above
    it)"""
    rows, cols = hc.shape
    idx = np.arange(rows * cols).reshape(rows, cols)
    a_all, b_all, w_all = [], [], []
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
        ja, jb = slice(0, rows - dj), slice(dj, rows)
        if di >= 0:
            ia, ib = slice(0, cols - di), slice(di, cols)
        else:
            ia, ib = slice(-di, cols), slice(0, cols + di)
        d = math.hypot(dj, di) * cell
        dh = hc[jb, ib] - hc[ja, ia]
        grade = np.abs(dh) / d
        la, lb, ra, rb = land[ja, ia], land[jb, ib], river[ja, ia], river[jb, ib]
        dry = la & lb & (grade <= MAX_GRADE)
        wet = ra & rb & (np.abs(dh) <= FALL)
        onto = (la & rb & (dh <= 0) & (-dh <= BANK)) | (ra & lb & (dh >= 0) & (dh <= BANK))
        w = np.where(dry, d * (1 + GRADE_COST * grade + 0.5 * (extra[ja, ia] +
                                                                extra[jb, ib])),
                     d * WATER_COST)
        valid = dry | wet | onto
        a_all.append(idx[ja, ia][valid])
        b_all.append(idx[jb, ib][valid])
        w_all.append(w[valid])
    a, b, w = np.concatenate(a_all), np.concatenate(b_all), np.concatenate(w_all)
    return coo_matrix((w, (a, b)), shape=(rows * cols, rows * cols)).tocsr()


def _walk(pred, node, cols):
    """The cells (column, row: the window's) from `node` back along `pred`"""
    cells = []
    while node >= 0:
        cells.append((node % cols, node // cols))
        node = pred[node]
    return np.array(cells, float)


def _shortest(graph, sources, cols):
    """The costs from the nearest of `sources` (window's node indices) and the
    predecessors (toward them)"""
    cost, pred, _ = dijkstra(graph, directed=False, indices=sources, min_only=True,
                             return_predecessors=True)
    return cost, pred


def lay_crystal_trails(fin, cell, names, prop_types, props, sites, a_bits, trails, seed):
    """The crystal waste's trails (see above): (the props (the plants along them
    removed, the footbridge's spans and the fork's signpost added), the trails (map px
    polylines, from their road to the fork)). fin's heights, water, bridge and deck
    changed at the footbridge, eased under the trails. `sites`: [(id, px)] in the
    island's sites' order; `a_bits`: (A_WATER, A_BRIDGE); `trails`: the trails laid
    before (px polylines, kept clear of the new ones' crossings as their road)."""
    h = fin["h"]
    rows, cols = h.shape
    (i0, i1), (j0, j1) = WINDOW
    i1, j1 = min(cols, i1), min(rows, j1)
    site_px = dict(sites)
    waste = fin["biome"] == names.index("crystalwaste")
    lab, n = ndimage.label(waste)
    if not n:
        print("crystal trails: no crystal waste")
        return props, []
    # (the waste's main body: a stray cell of its biome elsewhere left out)
    waste = lab == 1 + int(np.argmax(ndimage.sum(waste, lab, range(1, n + 1))))

    # Where a trail never goes (as trails.py): the water, the lava, the circuits, the
    # bridges, the race sites, the dressed ground, the solid props (walked round)
    road = fin["road"] & ~fin["bridge"] & ~fin["circuit"]
    hard = fin["lava"] | fin["bridge"] | fin["sea"] | \
        ndimage.binary_dilation(fin["circuit"], iterations=3)
    if "keep" in fin:
        hard |= fin["keep"] & ~fin["road"]
    for _, (sx, sy) in sites:
        _disc(hard, sy / cell, sx / cell, SITE_CLEAR / cell)
    trees = np.zeros((rows, cols), bool)
    soft = {prop_types.index(t): r for t, r in SOFT_HERE.items() if t in prop_types}
    air = {prop_types.index(t) for t in AIRBORNE if t in prop_types}
    for p in props:
        if p[0] in air:
            continue
        j, i = p[2] / cell, p[1] / cell
        if not (j0 - 20 <= j < j1 + 20 and i0 - 20 <= i < i1 + 20):
            continue
        if not (0 <= j < rows and 0 <= i < cols):
            continue
        if p[0] in soft:
            if soft[p[0]] > 0:
                trees[int(round(j)), int(round(i))] = True
            continue
        reach = OBSTACLES_HERE.get(prop_types[p[0]], OBSTACLE_DEFAULT) * 1.5 * p[3] / 100
        _disc(hard, j, i, (reach + OBSTACLE_MARGIN) / cell)
    # (the trails laid before: crossed, not followed)
    laid = np.zeros((rows, cols), bool)
    for t in trails:
        for x, y in t:
            jj, ii = int(round(y / cell)), int(round(x / cell))
            if 0 <= jj < rows and 0 <= ii < cols:
                laid[jj, ii] = True
    laid = ndimage.binary_dilation(laid, iterations=2)
    wet = ndimage.binary_dilation(fin["water"], iterations=2) & ~fin["water"]
    gy, gx = np.gradient(h, cell)
    extra = SIDE_COST * np.maximum(np.hypot(gx, gy) - SIDE_FREE, 0) + \
        TREE_COST * trees + WET_COST * wet + 2.0 * laid
    land = (~hard & ~fin["water"]) | road
    # The river's water a footbridge may cross: liquid, not the sea, a lake nor the
    # lava, away from the falls and rapids, the other bridges, the circuits
    river = fin["water"] & ~fin["sea"] & ~fin["lava"] & ~hard
    if "lakes" in fin:
        river &= ~fin["lakes"]
    if "frozen" in fin:
        river &= ~fin["frozen"]
    step = np.zeros((rows, cols), bool)
    for axis in (0, 1):
        diff = np.abs(np.diff(h, axis=axis))
        if axis == 0:
            both = fin["water"][:-1] & fin["water"][1:] & (diff > FALL)
            step[:-1] |= both
            step[1:] |= both
        else:
            both = fin["water"][:, :-1] & fin["water"][:, 1:] & (diff > FALL)
            step[:, :-1] |= both
            step[:, 1:] |= both
    river &= ~ndimage.binary_dilation(step, iterations=FALL_CLEAR)
    river &= ~ndimage.binary_dilation(fin["bridge"], iterations=BRIDGE_CLEAR)

    win = (slice(j0, j1), slice(i0, i1))
    wcols = i1 - i0
    hc = h[win]
    g_wet = _graph(hc, land[win], river[win], extra[win], cell)
    g_dry = _graph(hc, land[win], np.zeros_like(river[win]), extra[win], cell)
    jj, ii = np.mgrid[j0:j1, i0:i1]

    def ends(site, reach):
        sx, sy = site_px[site]
        d = np.hypot(ii * cell - sx, jj * cell - sy)
        m = road[win] & (d >= reach[0]) & (d <= reach[1])
        for t in trails:
            for ex, ey in (t[0], t[-1]):
                m &= np.hypot(ii * cell - ex, jj * cell - ey) >= END_APART
        return np.flatnonzero(m)

    jungle_ends = ends("volcano-jungle", JUNGLE_END)
    station_ends = ends("orbital-station", STATION_END)
    if not len(jungle_ends) or not len(station_ends):
        print("crystal trails: no road to end on")
        return props, []
    cost_j, pred_j = _shortest(g_wet, jungle_ends, wcols)
    cost_s, pred_s = _shortest(g_dry, station_ends, wcols)
    core = (ndimage.distance_transform_edt(waste) >= CORE) & land
    total = np.where(core[win].ravel(), cost_j + cost_s, np.inf)
    fork = int(np.argmin(total))
    if not np.isfinite(total[fork]):
        print("crystal trails: no way out of the waste")
        return props, []
    fx, fy = fork % wcols + i0, fork // wcols + j0

    # The jungle's trail: its crossing made straight, a straight approach each side
    first = _walk(pred_j, fork, wcols) + [i0, j0]
    over = river[first[:, 1].astype(int), first[:, 0].astype(int)]
    runs = np.flatnonzero(np.diff(np.concatenate([[0], over.astype(int), [0]])))
    paths = []
    bridge = None
    if len(runs) == 2:
        a, b = runs[0] - 1, runs[1]
        pa, pb = first[a], first[b]
        u = (pb - pa) / np.hypot(*(pb - pa))
        run = RUNOUT / cell
        qa, qb = pa - u * run, pb + u * run
        # (the straight line from approach to approach: land or crossable water)
        ok = True
        for t in np.arange(0, 1.0001, 0.25 / np.hypot(*(qb - qa))):
            q = qa + (qb - qa) * t
            jq, iq = int(round(q[1])), int(round(q[0]))
            if not (land[jq, iq] or river[jq, iq]):
                ok = False
                break
        node_a = (int(round(qa[1])) - j0) * wcols + int(round(qa[0])) - i0
        node_b = (int(round(qb[1])) - j0) * wcols + int(round(qb[0])) - i0
        # (each bank's leg on the land only: to the fork, to the road)
        ca, pra = dijkstra(g_dry, directed=False, indices=node_a,
                              return_predecessors=True)
        cb, prb = _shortest(g_dry, jungle_ends, wcols)
        if ok and np.isfinite(ca[fork]) and np.isfinite(cb[node_b]):
            leg_a = _walk(pra, fork, wcols)[::-1] + [i0, j0]  # (approach .. fork)
            leg_b = _walk(prb, node_b, wcols) + [i0, j0]  # (approach .. road)
            bridge = (qa, qb, pa, pb, u)
            paths.append(("volcano-jungle", leg_b[::-1], leg_a))
    if not paths:
        print("crystal trails: no crossing of the river to the jungle")
    station = _walk(pred_s, fork, wcols) + [i0, j0]  # (fork .. road)
    paths.append(("orbital-station", station[::-1], None))

    # The footbridge: its deck over the water, its land eased to its floor
    out = list(props)
    t_walk = prop_types.index(WALK_TYPE)
    if bridge is not None:
        qa, qb, pa, pb, u = bridge
        # (the water along the crossing, map px from the south approach)
        sa, sb = qa * cell, qb * cell
        length = np.hypot(*(sb - sa))
        dx, dy = u
        ts = np.arange(0, length, cell / 4)
        js = np.clip(np.round((sa[1] + dy * ts) / cell).astype(int), 0, rows - 1)
        is_ = np.clip(np.round((sa[0] + dx * ts) / cell).astype(int), 0, cols - 1)
        on = fin["water"][js, is_]
        wa, wb = ts[on][0], ts[on][-1]
        level = float(h[js[on], is_[on]].max())
        fa = float(_sample(h, *(sa + u * (wa - cell)) / cell)[0])
        fb = float(_sample(h, *(sa + u * (wb + cell)) / cell)[0])
        floor = max((fa + fb) / 2, level + WALK_CLEARANCE)
        a, b = wa - WALK_ONTO - 8, wb + WALK_ONTO + 8
        span = BRIDGE_TYPES[WALK_TYPE]
        n = max(1, int(round((b - a) / span)))
        scale = 100 * min(WALK_STRETCH[1], max(WALK_STRETCH[0], (b - a) / n / span))
        half = WALK_HALF * scale / 100
        strip, _ = walkway_strip((rows, cols), cell, tuple(sa + u * (a - 2)), (dx, dy),
                                 b - a + 4, half)
        deck = lay_walkway(fin, a_bits, strip & fin["water"], np.full((rows, cols), floor))
        reach = WALK_RAMP + 2
        ground, along, off = walkway_strip(
            (rows, cols), cell, tuple(sa + u * (a - reach)), (dx, dy), b - a + 2 * reach,
            half + WALK_SIDE, across=True)
        ground &= ~fin["water"] & ~fin["bridge"] & ~fin["lava"] & ~fin["road"] & \
            ~fin["circuit"]
        tt = along[ground] - reach
        past = np.maximum(np.maximum(-tt, tt - (b - a)), 0)
        k = np.maximum(_smoothstep(0, WALK_RAMP, past),
                       _smoothstep(half, half + WALK_SIDE, off[ground]))
        h[ground] = floor + (h[ground] - floor) * k
        rot = facing(dx, dy)
        for s in range(n):
            t = a + (s + 0.5) * (b - a) / n
            x, y = sa + u * t
            out.append([t_walk, int(round(x)), int(round(y)), int(round(scale)),
                        int(round(rot)) % 360])
        print("crystal trails: footbridge (%d, %d) -> (%d, %d), %d px over the water, "
              "%d spans, floor %.0f px (banks %.0f, %.0f, water %.0f), %d deck points" % (
                  *(sa + u * a), *(sa + u * b), wb - wa, n, floor, fa, fb, level,
                  deck.sum()))

    # The trails: smoothed (their crossing kept straight), their road end on the road's
    # centreline
    free = land | fin["bridge"]
    made = []
    for site, leg, leg2 in paths:
        sj, si = int(leg[0, 1]), int(leg[0, 0])
        start = [fin["road_x"][sj, si], fin["road_y"][sj, si]]
        if leg2 is None:
            path = np.vstack([[start], leg])
            path = _resample(_smooth(_resample(path, 0.5), free), 0.5)
        else:
            one = _resample(_smooth(_resample(np.vstack([[start], leg]), 0.5), free), 0.5)
            two = _resample(_smooth(_resample(leg2, 0.5), free), 0.5)
            # (each approach left on a wide curve along the footbridge: no sharp turn)
            way = (two[0] - one[-1]) / max(np.hypot(*(two[0] - one[-1])), 1e-9)
            one = _ease(one[::-1], -way, free, cell)[::-1]
            two = _ease(two, way, free, cell)
            path = _resample(np.vstack([one, two]), 0.5)
        made.append((site, path))

    # The ground: a narrow band eased toward each trail's smoothed profile (as
    # trails.py), not on the footbridge's deck
    no_touch = fin["water"] | fin["road"] | fin["bridge"] | fin["lava"] | fin["circuit"]
    for _, path in made:
        prof = ndimage.gaussian_filter1d(_sample(h, path[:, 0], path[:, 1]), 6,
                                         mode="nearest")
        b0, b1 = max(0, int(path[:, 1].min()) - 3), min(rows, int(path[:, 1].max()) + 4)
        c0, c1 = max(0, int(path[:, 0].min()) - 3), min(cols, int(path[:, 0].max()) + 4)
        mask = np.ones((b1 - b0, c1 - c0), bool)
        idx = np.full(mask.shape, -1, np.int64)
        pj = np.clip(np.round(path[:, 1]).astype(int) - b0, 0, mask.shape[0] - 1)
        pi = np.clip(np.round(path[:, 0]).astype(int) - c0, 0, mask.shape[1] - 1)
        mask[pj, pi] = False
        idx[pj, pi] = np.arange(len(path))
        _, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
        near = idx[iy, ix]
        mj, mi = np.mgrid[b0:b1, c0:c1]
        d = np.hypot(mi - path[near, 0], mj - path[near, 1])
        wgt = np.clip((BAND[1] - d) / (BAND[1] - BAND[0]), 0, 1)
        wgt[no_touch[b0:b1, c0:c1]] = 0
        sub = h[b0:b1, c0:c1]
        sub += wgt * np.clip(prof[near] - sub, -DIG, DIG)

    # The plants and small things along the trails removed
    segs = np.concatenate([np.hstack([p[:-1], p[1:]]) for _, p in made]) * cell
    ax, ay, bx, by = segs.T
    sx, sy = bx - ax, by - ay
    kept, removed = [], 0
    for p in out:
        r = soft.get(p[0])
        if r is None:
            kept.append(p)
            continue
        reach = TRAIL_HALF + CLEAR + r * 1.5 * p[3] / 100
        if abs(p[1] - fx * cell) > 7000 or abs(p[2] - fy * cell) > 7000:
            kept.append(p)
            continue
        tt = np.clip(((p[1] - ax) * sx + (p[2] - ay) * sy) / np.maximum(sx * sx + sy * sy,
                                                                        1e-9), 0, 1)
        if np.min(np.hypot(ax + sx * tt - p[1], ay + sy * tt - p[2])) < reach:
            removed += 1
            continue
        kept.append(p)

    # The fork's signpost: beside the fork, in the widest corner between its trails,
    # an arrow along each toward its site (the nearest on top)
    fork_px = np.array([fx, fy], float) * cell
    arrows = []
    for site, path in made:
        px = path * cell
        dist = np.hypot(*(px - fork_px).T)
        # (the trail from the fork: its far end is the fork's)
        if dist[0] < dist[-1]:
            px = px[::-1]
        along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(px[::-1], axis=0).T))])
        back = px[::-1]
        aim = back[min(len(back) - 1, int(np.searchsorted(along, AIM)))] - fork_px
        far = along[-1] + np.hypot(*(px[0] - site_px[site]))
        arrows.append((far, [s for s, _ in sites].index(site), aim / np.hypot(*aim),
                       site))
    arrows.sort()
    trail_px = np.concatenate([p for _, p in made]) * cell
    angles = sorted(math.atan2(v[1], v[0]) for _, _, v, _ in arrows)
    gaps = [((angles[(k + 1) % len(angles)] - a) % (2 * math.pi), a)
            for k, a in enumerate(angles)]
    gap, a0 = max(gaps)
    spot = None
    for r in np.arange(*POST_FROM):
        for turn in (0, 0.15, -0.15, 0.3, -0.3):
            a = a0 + gap / 2 + turn * gap
            c = fork_px + r * np.array([math.cos(a), math.sin(a)])
            j, i = int(round(c[1] / cell)), int(round(c[0] / cell))
            if hard[j - 1:j + 2, i - 1:i + 2].any() or fin["water"][j, i] or \
                    np.min(np.hypot(*(trail_px - c).T)) < POST_KEEP:
                continue
            if any(p[0] not in soft and p[0] not in air and
                   math.hypot(p[1] - c[0], p[2] - c[1]) < 14 + OBSTACLES_HERE.get(
                       prop_types[p[0]], OBSTACLE_DEFAULT) * 1.5 * p[3] / 100
                   for p in kept if abs(p[1] - c[0]) < 200 and abs(p[2] - c[1]) < 200):
                continue
            spot = c
            break
        if spot is not None:
            break
    if spot is not None:
        x, y = int(round(spot[0])), int(round(spot[1]))
        kept = [p for p in kept if not (p[0] in soft and
                                        math.hypot(p[1] - x, p[2] - y) < 12)]
        rng = local_rng(seed, x, y)
        scale = int(rng.integers(SCALE[0], SCALE[1] + 1))
        t_sign = prop_types.index("signpost")
        kept.append([t_sign, x, y, scale, int(rng.integers(-TURN, TURN + 1)) % 360, POST])
        for level, (far, k, v, _) in zip(LEVELS, arrows):
            rot = math.degrees(math.atan2(-v[0], -v[1])) % 360
            km = int(round(far / KM)) if far > KM_FROM else 0
            kept.append([t_sign, x, y, scale, int(round(rot)) % 360,
                         level + SITE_SHIFT * k + KM_SHIFT * (km if km <= KM_MAX else 0)])
    out_trails = [[[int(round(x * cell)), int(round(y * cell))]
                   for x, y in _resample(p, 4.0)] for _, p in made]
    print("crystal trails: fork (%d, %d), %s; post %s; %d plants cleared" % (
        fx * cell, fy * cell, "; ".join(
            "%s (%d, %d) -> (%d, %d) %d px" % (
                s, p[0, 0] * cell, p[0, 1] * cell, p[-1, 0] * cell, p[-1, 1] * cell,
                np.hypot(*np.diff(p, axis=0).T).sum() * cell) for s, p in made),
        "(%d, %d)" % tuple(spot) if spot is not None else "none", removed))
    return kept, out_trails


def _ease(leg, way, free, cell):
    """`leg` (cells, from a footbridge's approach) leaving it on a cubic curve: from
    its first point along `way` (unit) to its point EASE px further, along it there;
    the longest staying on free cells, else the leg as it was"""
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(leg, axis=0).T))])
    for reach in EASE:
        d = reach / cell
        if s[-1] < d * 1.2:
            continue
        k = int(np.searchsorted(s, d))
        a, b = leg[max(0, k - 6)], leg[min(len(leg) - 1, k + 6)]
        tan = (b - a) / max(np.hypot(*(b - a)), 1e-9)
        pull0, pull1 = EASE_PULL[0] * d, EASE_PULL[1] * d
        t = np.linspace(0, 1, int(d * 2) + 2)[:, None]
        curve = (2 * t ** 3 - 3 * t ** 2 + 1) * leg[0] + \
            (t ** 3 - 2 * t ** 2 + t) * pull0 * np.asarray(way) + \
            (-2 * t ** 3 + 3 * t ** 2) * leg[k] + (t ** 3 - t ** 2) * pull1 * tan
        jj = np.clip(np.round(curve[:, 1]).astype(int), 0, free.shape[0] - 1)
        ii = np.clip(np.round(curve[:, 0]).astype(int), 0, free.shape[1] - 1)
        if free[jj, ii].all():
            print("crystal trails: approach (%d, %d) eased over %d px" % (
                *(leg[0] * cell), reach))
            return np.vstack([curve[:-1], leg[k:]])
    return leg


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
