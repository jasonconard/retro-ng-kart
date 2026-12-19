"""
The dirt trails: narrow ribbons of beaten earth leaving a road for the island's
interesting corners that no road reaches:

- lookouts (belvedères) on the high points with a view: a crest's top, a cliff over
  the sea; at the trail's end a little lookout: an arc of stone parapets (`parapet`,
  hue 0) on the view's side and a bench (`gardenprop`, variant 2) facing the view;
- the lone ruins in the desert, the rivers' falls (waterfalls.py), the lighthouses
  (coast_sites.py), the alien ship (alien_crash.py), the giant statues
  (desert_sites.py), the mountain refuges (mountain_sites.py);
- Skjaldvik, the Viking village (viking_village.py): its trail ends just outside its
  gate, in front of it (first of all: it always gets one).

A trail is found by a shortest path over the cells (8 neighbours) from the place to
the nearest road: never steeper than MAX_GRADE between two cells (steeper than the
roads': no cut nor fill), the slopes across it, the trees and the water's edge
costing more; never over the water (no bridge), the lava, the circuits, the race
sites, the buildings and the other solid props (the trees and the small things on
the ground along it removed instead). Its path is smoothed, its start pulled onto the
road's centreline (its ribbon starts under the road's).

The ground is NOT cut nor filled as the roads': only a very narrow band (the
trail's own points, within BAND cells of its line) eased toward its smoothed profile,
at most DIG px (the ribbon lies flat across it).

island1_map.py's export calls lay_trails last (after the mountain roads: every other
prop, road and bridge stays where it was): its own random numbers. island.json gets
the trails after the roads (and the circuits' roads), their half width (TRAIL_HALF)
in "roadHalves" and the style "trail" in "roadStyles": the engine draws them as
ribbons of their own colour (chunks.ts).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

#: A trail's half width (map px: the roads' 26) and its colour (beaten earth)
TRAIL_HALF = 13
TRAIL_COLOR = (150, 112, 74)
#: The steepest slope between two cells of a trail (the roads': 30 %, cut)
MAX_GRADE = 0.40
#: The cost of a path: its length (px) times 1 + GRADE_COST x its slope + SIDE_COST x
#: the slope across it beyond SIDE_FREE (the ground's own), plus per px through a
#: tree's cell, beside the water
GRADE_COST = 3.0
SIDE_COST = 4.0
SIDE_FREE = 0.25
TREE_COST = 2.0
WET_COST = 3.0
#: A trail's length (px): at least, at most
LENGTH = (240, 3600)
#: The search's window around a place (cells: the trails' reach)
WINDOW = 240
#: A place already served: a road's centreline within this many px of it
SERVED = 420
#: px: between two trails' ends; from a race site's centre (no trail there)
APART = 900
SITE_CLEAR = 360
#: How many of each kind of place at most (the lookouts: on crests, on sea cliffs)
QUOTAS = {"village": 1, "crest": 2, "cliff": 2, "ruins": 2, "fall": 2, "lighthouse": 4,
          "alien": 1, "statue": 2, "refuge": 2}
#: The trails at most (the Viking village's one more); px between two trails' starts on
#: the roads at least
TRAILS = 13
START_APART = 300
#: The lookouts: a crest's height (px) at least and how far above the ground around it
#: (px, 30 cells away); a cliff's height over the sea (px) within CLIFF_REACH cells
CREST_HEIGHT = (140, 760)
CREST_RISE = 110
CLIFF_HEIGHT = 45
CLIFF_REACH = (3, 9)
#: The lookouts' biomes left out (the city, the village's plains, the circuits)
NO_LOOKOUT = ("city", "sea", "beach")
#: The narrow band eased under a trail (cells from its line, full then fading) and the
#: most it moves (px)
BAND = (0.7, 1.4)
DIG = 6.0
#: The props removed along a trail (px beyond its half width, plus their own radius)
CLEAR = 6
#: The props a trail goes through (removed along it): the plants, the small things
SOFT = {"pine": 3, "snowpine": 3, "oak": 3, "birch": 2.5, "palm": 2.5, "jungletree": 4,
        "sakura": 3, "cactus": 3, "deadtree": 2.5, "bush": 0, "rock": 5, "reed": 0,
        "grass": 0, "flowers": 0, "fern": 0, "bamboo": 2, "pebbles": 0, "deadwood": 0,
        "log": 12.5, "bones": 0, "mushroom": 6, "reeds": 0}
#: The props never removed and walked round (model units, their reach at scale 100:
#: the engine's SOLID_PROPS) beyond OBSTACLE_MARGIN px; the others' default
OBSTACLES = {"tower": 31, "tower2": 28, "block": 32, "block2": 29, "shop": 25,
             "warehouse": 39, "house": 19, "house2": 19, "cottage": 16, "barn": 22,
             "stall": 10, "well": 5, "windmill": 9, "temple": 42, "hut": 13,
             "ruinsteps": 21, "ruinwall": 16, "ruinfallen": 10, "caravanserai": 50,
             "colossus": 26, "colossushead": 34, "tent": 13, "haystack": 12,
             "lighthouse": 9.5, "fishhut": 14, "wreck": 23, "alienship": 74,
             "stonearch": 31, "chalet": 14, "cablestation": 21, "igloo": 15,
             "hedge": 8, "fence": 8, "croprow": 12, "potager": 12, "parapet": 10, "gallery": 25,
             "bridgestone": 20, "bridgewood": 20, "bridgedeck": 28, "boulder": 9,
             "glowgiant": 4.5, "factory": 57, "toxiclab": 53, "launchbase": 50,
             "galapalace": 56, "dojohall": 113, "dojowall": 12}
OBSTACLE_DEFAULT = 5
OBSTACLE_MARGIN = 10
#: The props standing in the air or on the water (no obstacle)
AIRBORNE = ("birds", "butterflies", "fish", "crabs", "waterfall", "foam", "pier",
            "lilypads", "mist")
#: The lookout: its parapets (sections, cells from the end, degrees apart), the bench
LOOKOUT_RING = 2.0
LOOKOUT_SPREAD = 34
BENCH = 2  # (gardenprop's variant: the bench)
#: The Viking village's gate (`vikingvillage`'s variant) and how far out in front of it
#: its trail ends (px); its score (first of all)
VILLAGE_GATE = 16
GATE_OUT = 30
VILLAGE_FIRST = 1e9


def facing(dx, dy):
    """The rotation (degrees) turning a model's front (+y) toward map direction (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _sample(arr, x, y):
    """`arr` at points (cells) x, y: bilinear"""
    return ndimage.map_coordinates(arr, [np.atleast_1d(y), np.atleast_1d(x)], order=1,
                                   mode="nearest")


def _disc(mask, j, i, r):
    """Mark a disc of radius r (cells) around (j, i) in mask"""
    rows, cols = mask.shape
    r = max(0.5, r)
    j0, j1 = max(0, int(j - r) - 1), min(rows, int(j + r) + 2)
    i0, i1 = max(0, int(i - r) - 1), min(cols, int(i + r) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    mask[j0:j1, i0:i1] |= np.hypot(jj - j, ii - i) <= r


def _graph(hc, ok, extra, cell):
    """The crop's cells as an undirected graph: the moves between free neighbours no
    steeper than MAX_GRADE, weighted by their cost (px)"""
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
        grade = np.abs(hc[jb, ib] - hc[ja, ia]) / d
        valid = ok[ja, ia] & ok[jb, ib] & (grade <= MAX_GRADE)
        w = d * (1 + GRADE_COST * grade + 0.5 * (extra[ja, ia] + extra[jb, ib]))
        a_all.append(idx[ja, ia][valid])
        b_all.append(idx[jb, ib][valid])
        w_all.append(w[valid])
    a, b, w = np.concatenate(a_all), np.concatenate(b_all), np.concatenate(w_all)
    return coo_matrix((w, (a, b)), shape=(rows * cols, rows * cols)).tocsr()


def _smooth(path, free):
    """The cell path smoothed (its ends kept), as long as it stays on free cells"""
    for sigma in (3.0, 2.0, 1.2, 0.0):
        if sigma == 0:
            return path
        s = ndimage.gaussian_filter1d(path, sigma, axis=0, mode="nearest")
        s[0], s[-1] = path[0], path[-1]
        jj = np.clip(np.round(s[:, 1]).astype(int), 0, free.shape[0] - 1)
        ii = np.clip(np.round(s[:, 0]).astype(int), 0, free.shape[1] - 1)
        if free[jj, ii].all():
            return s
    return path


def _resample(pts, step):
    """A polyline (cells) a point every `step` cells"""
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(round(s[-1] / step)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], axis=1)


def _places(fin, names, prop_types, props, falls, cell, served):
    """The places a trail may lead to: (kind, x, y cells, the reach of the obstacle
    there (cells), score), the best first in each kind"""
    h = fin["h"]
    rows, cols = h.shape
    out = []
    kind_of = {"lighthouse": "lighthouse", "alienship": "alien", "colossus": "statue",
               "colossushead": "statue"}
    ruins = []
    for p in props:
        t = prop_types[p[0]]
        x, y = p[1] / cell, p[2] / cell
        scale = p[3] / 100
        if t in kind_of:
            out.append((kind_of[t], x, y, OBSTACLES[t] * 1.5 * scale / cell, 0.0))
        elif t == "vikingvillage" and len(p) > 5 and p[5] == VILLAGE_GATE:
            # (in front of the gate: its model's +y, outward)
            r = math.radians(p[4])
            out.append(("village", x - math.sin(r) * GATE_OUT / cell,
                        y - math.cos(r) * GATE_OUT / cell, 0.0, VILLAGE_FIRST))
        elif t == "chalet" and len(p) > 5 and p[5] & 2:
            out.append(("refuge", x, y, OBSTACLES[t] * 1.5 * scale / cell, 0.0))
        elif t.startswith("ruin") or t == "obelisk":
            ruins.append((x, y))
    # The ruins: their clusters (8 pieces at least), the biggest first
    if ruins:
        r = np.array(ruins)
        grid = np.zeros((rows, cols), bool)
        grid[np.clip(r[:, 1].astype(int), 0, rows - 1),
             np.clip(r[:, 0].astype(int), 0, cols - 1)] = True
        lab, n = ndimage.label(ndimage.binary_dilation(grid, iterations=6))
        for k in range(1, n + 1):
            inside = lab[np.clip(r[:, 1].astype(int), 0, rows - 1),
                         np.clip(r[:, 0].astype(int), 0, cols - 1)] == k
            if inside.sum() >= 8:
                cx, cy = r[inside].mean(axis=0)
                reach = np.hypot(*(r[inside] - [cx, cy]).T).max() + 2
                out.append(("ruins", cx, cy, reach, float(inside.sum())))
    # The falls: one per run (the middle one), beside its water
    seen = []
    for fx, fy, drop in falls:
        if any(math.hypot(fx - sx, fy - sy) < 1200 for sx, sy in seen):
            continue
        run = [f for f in falls if math.hypot(f[0] - fx, f[1] - fy) < 1200]
        mx, my, _ = run[len(run) // 2]
        seen.append((fx, fy))
        out.append(("fall", mx / cell, my / cell, 2.0, float(drop)))
    # The lookouts: crests (local tops well above the ground around), sea cliffs
    no = np.isin(fin["biome"], [names.index(b) for b in NO_LOOKOUT if b in names])
    bad = no | fin["water"] | fin["lava"] | fin["circuit"]
    # (nor where a lookout of its own stands: Lava Works' crater's rim, its belvedere,
    # volcano_crater.py)
    if "no_lookout" in fin:
        bad = bad | fin["no_lookout"]
    hs = ndimage.uniform_filter(h, 5)
    top = (hs == ndimage.maximum_filter(hs, 41)) & ~bad & \
        (hs > CREST_HEIGHT[0]) & (hs < CREST_HEIGHT[1])
    low = ndimage.minimum_filter(hs, 61)
    for j, i in np.argwhere(top & (hs - low > CREST_RISE)):
        out.append(("crest", float(i), float(j), 0.0, float(hs[j, i] - low[j, i])))
    d_sea = ndimage.distance_transform_edt(~fin["sea"])
    near_sea = (d_sea >= CLIFF_REACH[0]) & (d_sea <= CLIFF_REACH[1]) & ~bad & \
        (h > CLIFF_HEIGHT)
    hc = np.where(near_sea, h, 0)
    peak = near_sea & (hc == ndimage.maximum_filter(hc, 51))
    for j, i in np.argwhere(peak):
        out.append(("cliff", float(i), float(j), 0.0, float(h[j, i])))
    # (not where a road already goes)
    out = [p for p in out if served[min(rows - 1, int(round(p[2]))),
                                    min(cols - 1, int(round(p[1])))] > SERVED / cell]
    return sorted(out, key=lambda p: -p[4])


def _view(fin, x, y, kind):
    """The lookout's view: the unit direction (cells) where the ground falls away most
    (toward the sea for a cliff)"""
    h = fin["h"]
    best, view = None, (0.0, 1.0)
    for a in np.radians(np.arange(0, 360, 15)):
        dx, dy = math.cos(a), math.sin(a)
        far = [_sample(h, x + dx * r, y + dy * r)[0] for r in (6, 14, 24)]
        sea = [_sample(fin["sea"].astype(float), x + dx * r, y + dy * r)[0]
               for r in (6, 14, 24)]
        score = sum(far) - (400 * sum(sea) if kind == "cliff" else 0)
        if best is None or score < best:
            best, view = score, (dx, dy)
    return view


def lay_trails(fin, cell, names, prop_types, props, falls, site_px, seed):
    """The trails: (the props kept (the plants along the trails removed), the
    lookouts' props [type, x, y, scale, rot, hue], the trails (map px polylines)).
    fin["h"] eased under them (a narrow band). `falls`: the rivers' falls
    [(x, y, drop px)], `site_px`: the race sites' centres (map px)."""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    road = fin["road"] & ~fin["bridge"] & ~fin["circuit"]
    served = fin["road_dist"]
    # Where a trail never goes: water, lava, circuits, bridges, the race sites, the
    # solid props (walked round)
    hard = fin["water"] | fin["lava"] | fin["bridge"] | \
        ndimage.binary_dilation(fin["circuit"], iterations=3)
    for sx, sy in site_px:
        _disc(hard, sy / cell, sx / cell, SITE_CLEAR / cell)
    trees = np.zeros((rows, cols), bool)
    soft = {prop_types.index(t): r for t, r in SOFT.items() if t in prop_types}
    air = {prop_types.index(t) for t in AIRBORNE if t in prop_types}
    for p in props:
        if p[0] in air:
            continue
        j, i = p[2] / cell, p[1] / cell
        if not (0 <= j < rows and 0 <= i < cols):
            continue
        if p[0] in soft:
            if soft[p[0]] > 0:
                trees[int(round(j)), int(round(i))] = True
            continue
        reach = OBSTACLES.get(prop_types[p[0]], OBSTACLE_DEFAULT) * 1.5 * p[3] / 100
        _disc(hard, j, i, (reach + OBSTACLE_MARGIN) / cell)
    wet = ndimage.binary_dilation(fin["water"], iterations=2) & ~fin["water"]
    gy, gx = np.gradient(h, cell)
    side = np.hypot(gx, gy)
    extra = SIDE_COST * np.maximum(side - SIDE_FREE, 0) + TREE_COST * trees + \
        WET_COST * wet
    free = ~hard | road

    places = _places(fin, names, prop_types, props, falls, cell, served)
    counts = dict.fromkeys(QUOTAS, 0)
    ends, trails, report = [], [], []
    for kind, x, y, reach, _ in places:
        if counts[kind] >= QUOTAS[kind] or len(trails) >= TRAILS:
            continue
        if any(math.hypot(x - ex, y - ey) * cell < APART for ex, ey in ends):
            continue
        j0, j1 = max(0, int(y) - WINDOW), min(rows, int(y) + WINDOW + 1)
        i0, i1 = max(0, int(x) - WINDOW), min(cols, int(x) + WINDOW + 1)
        ok = free[j0:j1, i0:i1]
        crop_road = road[j0:j1, i0:i1]
        if not crop_road.any():
            continue
        # The trail's end: the place itself (a lookout), or a ring of free cells just
        # beyond the obstacle there
        jj, ii = np.mgrid[j0:j1, i0:i1]
        dist = np.hypot(jj - y, ii - x)
        if kind in ("crest", "cliff", "village"):
            ring = dist <= 1.5
        elif kind == "fall":
            ring = (dist >= 2) & (dist <= 12)
        else:
            ring = (dist >= reach + 1.0) & (dist <= reach + 3.5)
        ring &= ok & ~crop_road
        if not ring.any():
            continue
        graph = _graph(h[j0:j1, i0:i1], ok, extra[j0:j1, i0:i1], cell)
        sources = np.flatnonzero(ring)
        cost, pred, _ = dijkstra(graph, directed=False, indices=sources, min_only=True,
                                 return_predecessors=True)
        cost = cost.reshape(ok.shape)
        reached = crop_road & np.isfinite(cost)
        if not reached.any():
            continue
        start = int(np.argmin(np.where(reached, cost, np.inf)))
        node, cells = start, []
        while node >= 0:
            cells.append((node % ok.shape[1] + i0, node // ok.shape[1] + j0))
            node = pred[node]
        path = np.array(cells, float)  # from the road to the place
        length = np.hypot(*np.diff(path, axis=0).T).sum() * cell
        if not LENGTH[0] <= length <= LENGTH[1]:
            continue
        # (its start on the road's centreline, away from the other trails' starts)
        sj, si = int(path[0, 1]), int(path[0, 0])
        if any(math.hypot(si - t["path"][0, 0], sj - t["path"][0, 1]) * cell < START_APART
               for t in trails):
            continue
        path = np.vstack([[fin["road_x"][sj, si], fin["road_y"][sj, si]], path])
        path = _resample(_smooth(_resample(path, 0.5), free), 0.5)
        counts[kind] += 1
        ends.append((x, y))
        trails.append({"kind": kind, "path": path, "place": (x, y)})
        report.append("%s (%d, %d) -> %s (%d, %d) %d px" % (
            "road", path[0, 0] * cell, path[0, 1] * cell, kind, x * cell, y * cell,
            length))

    # The ground: a narrow band eased toward each trail's smoothed profile
    no_touch = fin["water"] | fin["road"] | fin["bridge"] | fin["lava"] | fin["circuit"]
    for t in trails:
        path = t["path"]
        prof = ndimage.gaussian_filter1d(_sample(h, path[:, 0], path[:, 1]), 6,
                                         mode="nearest")
        j0, j1 = max(0, int(path[:, 1].min()) - 3), min(rows, int(path[:, 1].max()) + 4)
        i0, i1 = max(0, int(path[:, 0].min()) - 3), min(cols, int(path[:, 0].max()) + 4)
        mask = np.ones((j1 - j0, i1 - i0), bool)
        idx = np.full(mask.shape, -1, np.int64)
        pj = np.clip(np.round(path[:, 1]).astype(int) - j0, 0, mask.shape[0] - 1)
        pi = np.clip(np.round(path[:, 0]).astype(int) - i0, 0, mask.shape[1] - 1)
        mask[pj, pi] = False
        idx[pj, pi] = np.arange(len(path))
        _, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
        near = idx[iy, ix]
        jj, ii = np.mgrid[j0:j1, i0:i1]
        d = np.hypot(ii - path[near, 0], jj - path[near, 1])
        wgt = np.clip((BAND[1] - d) / (BAND[1] - BAND[0]), 0, 1)
        wgt[no_touch[j0:j1, i0:i1]] = 0
        sub = h[j0:j1, i0:i1]
        sub += wgt * np.clip(prof[near] - sub, -DIG, DIG)

    # The props along the trails removed (the plants, the small things)
    kept = []
    segs = np.concatenate([np.hstack([t["path"][:-1], t["path"][1:]]) for t in trails]) \
        * cell if trails else np.zeros((0, 4))
    lo, hi = (segs[:, [0, 1]].min(axis=0), segs[:, [0, 1]].max(axis=0)) if len(segs) else (0, 0)
    removed = 0
    for p in props:
        r = soft.get(p[0])
        if r is None or not len(segs):
            kept.append(p)
            continue
        reach = TRAIL_HALF + CLEAR + r * 1.5 * p[3] / 100
        ax, ay, bx, by = segs.T
        dx, dy = bx - ax, by - ay
        tt = np.clip(((p[1] - ax) * dx + (p[2] - ay) * dy) / np.maximum(dx * dx + dy * dy,
                                                                        1e-9), 0, 1)
        if np.min(np.hypot(ax + dx * tt - p[1], ay + dy * tt - p[2])) < reach:
            removed += 1
            continue
        kept.append(p)

    # The lookouts: an arc of parapets on the view's side, a bench facing the view
    out = []
    t_parapet, t_bench = prop_types.index("parapet"), prop_types.index("gardenprop")
    for t in trails:
        if t["kind"] not in ("crest", "cliff"):
            continue
        ex, ey = t["path"][-1]
        vx, vy = _view(fin, ex, ey, t["kind"])
        for k in (-1, 0, 1):
            a = math.atan2(vy, vx) + math.radians(LOOKOUT_SPREAD * k)
            px, py = ex + math.cos(a) * LOOKOUT_RING, ey + math.sin(a) * LOOKOUT_RING
            if hard[min(rows - 1, int(round(py))), min(cols - 1, int(round(px)))]:
                continue
            out.append([t_parapet, int(round(px * cell)), int(round(py * cell)), 100,
                        int(round(facing(-math.sin(a), math.cos(a)))) % 360, 0])
        out.append([t_bench, int(round((ex + vx * 0.6) * cell)),
                    int(round((ey + vy * 0.6) * cell)), int(round(rng.uniform(95, 105))),
                    int(round(facing(vx, vy))), BENCH])
    print("trails: %d (%s), %d plants cleared, %d lookout props: %s" % (
        len(trails), ", ".join("%s %d" % (k, v) for k, v in counts.items() if v),
        removed, len(out), "; ".join(report)))
    return kept, out, [[[int(round(x * cell)), int(round(y * cell))]
                        for x, y in _resample(t["path"], 4.0)] for t in trails]
