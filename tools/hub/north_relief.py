"""
The north massif's relief softened (Frost Peak's range, the snow and rock north of
the island: BOX): its ridged noise (island1_map.py RIDGES, `ridged` squared) creased
the ground every 2 or 3 cells, and the facets (one per 16 px cell, lit flat: the
low-poly look) showed as big angular triangles, the slopes broken into steps steeper
than the range itself.

Here, right after the ranges are raised (generate(), before the volcano, the roads,
the sites and everything laid onto the relief), the massif's ground is drawn toward
its own blur (a gaussian of SIGMA cells: the noise's finest octaves, wavelengths
under ~6 cells, smoothed out; the range's shape, its peaks and valleys, kept), as
much as it is mountain (MOUNTAIN: from the foothills' height up) and inside BOX
(eased over FEATHER px at its sides; not round KEPT, a place drawn by hand on the
old relief), STRENGTH at most. The steepest slopes are eased
a little more (STEEP: past it, the blur's share rises to 1): the cliffs of the
noise's creases go, the range's own walls (steeper than the karts can climb: the
70° rule, racer.service.ts WALL_SLOPE) stay where the range is steep as a whole.

The facets stay flat (low poly); only their angles from one to the next are softer.
No random numbers (its slot, SEED + 6800, is kept for it).
"""

import numpy as np
from scipy import ndimage

# The massif's box (map px: x0, y0, x1, y1), eased over FEATHER px inside its sides
BOX = (11800, 0, 25200, 6200)
FEATHER = 900
# The blur (cells), the share of it taken at most
SIGMA = 2.0
STRENGTH = 0.85
# Places whose ground was drawn by hand round them, kept as they were (x, y, radius px,
# eased over FEATHER / 2 beyond): the Tour de guet des Cimes' shoulder, its rope
# bridge over the hollow (decks.py cimes-passerelle: its deck's height set for that
# hollow) and its trail's signpost
KEPT = [(20480, 3740, 520)]
# Height (in HEIGHT_MAX shares) from which the ground is mountain (fully past the 2nd)
MOUNTAIN = (0.10, 0.24)
# A slope (height / distance, HEIGHT_MAX shares per cell) past which the blur is
# taken whole: the creases' cliffs
STEEP = (0.10, 0.22)


def _ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def weight(height, xx, yy, cell):
    """Each cell's share of the blur (0..1): inside the box, on the mountain, more on
    its steep creases"""
    x0, y0, x1, y1 = BOX
    px, py = xx * cell, yy * cell
    inside = (_ease(x0, x0 + FEATHER, px) * (1 - _ease(x1 - FEATHER, x1, px)) *
              (1 - _ease(y1 - FEATHER, y1, py)) * _ease(y0 - 1, y0, py))
    for kx, ky, radius in KEPT:
        inside = inside * _ease(radius, radius + FEATHER / 2, np.hypot(px - kx, py - ky))
    mountain = _ease(MOUNTAIN[0], MOUNTAIN[1], height)
    gy, gx = np.gradient(height)
    steep = _ease(STEEP[0], STEEP[1], np.hypot(gx, gy))
    share = STRENGTH + (1 - STRENGTH) * steep
    return inside * mountain * share


def soften(height, xx, yy, cell):
    """The relief (HEIGHT_MAX shares, the island's grid) with the massif softened"""
    blur = ndimage.gaussian_filter(height, SIGMA, mode="nearest")
    w = weight(height, xx, yy, cell)
    return height + (blur - height) * w


# --- The check (check_island.py): every site of the massif reached driving from a road

# A step between two neighbouring points (height / distance) every kart drives up from
# a stop (~37°: the slope's pull, racer.service.ts SLOPE_PULL x (0.75 - SLOPE_FREE)
# = 1.5 a tick, under the weakest engine's 1.6; the trails are laid no steeper than
# 0.62). A hop gains nothing more on it (the slope pulls a hopping kart back too)
CLIMB = 0.75
# How far (px) from a site its search goes, in each direction
REACH = 4200
A_WATER, A_ROAD, A_BRIDGE = 16, 32, 64


def _roads(info, rows, cols, cell):
    """The cells of the island's roads (not its trails: a trail must lead to one)"""
    out = np.zeros((rows, cols), bool)
    for road, style in zip(info.get("roads", []), info.get("roadStyles", [])):
        if style == "trail":
            continue
        for x, y in road:
            j, i = int(round(y / cell)), int(round(x / cell))
            if 0 <= j < rows and 0 <= i < cols:
                out[j, i] = True
    return ndimage.binary_dilation(out, iterations=1)


def reached(info, heights, attrs, x, y):
    """Driven from (x, y) to a road, the steps between neighbouring points no steeper
    than CLIMB, round the water (its bridges crossed): (px driven, its steepest step)
    or None"""
    from collections import deque
    cell = info["cell"]
    rows, cols = heights.shape
    road = _roads(info, rows, cols, cell)
    wet = ((attrs & A_WATER) > 0) & ((attrs & A_BRIDGE) == 0)
    n = int(REACH // cell)
    j0, i0 = int(round(y / cell)), int(round(x / cell))
    lo_j, hi_j = max(0, j0 - n), min(rows, j0 + n + 1)
    lo_i, hi_i = max(0, i0 - n), min(cols, i0 + n + 1)
    dist = {(j0, i0): (0, 0.0)}
    todo = deque([(j0, i0)])
    step = CLIMB * cell
    while todo:
        j, i = todo.popleft()
        d, worst = dist[(j, i)]
        if road[j, i]:
            return d * cell, worst
        for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            jj, ii = j + dj, i + di
            if not (lo_j <= jj < hi_j and lo_i <= ii < hi_i) or (jj, ii) in dist:
                continue
            rise = abs(heights[jj, ii] - heights[j, i])
            if rise > step or wet[jj, ii]:
                continue
            dist[(jj, ii)] = (d + 1, max(worst, rise / cell))
            todo.append((jj, ii))
    return None


def check(info, heights, attrs):
    """An exported island's north massif: (problems, report). Every site in BOX
    reached driving from a road; the facets' creases there (their slopes' change from
    one cell to the next, p99)"""
    problems, ways = [], []
    x0, y0, x1, y1 = BOX
    for s in info["sites"]:
        if not (x0 <= s["x"] <= x1 and y0 <= s["y"] <= y1):
            continue
        way = reached(info, heights, attrs, s["x"], s["y"])
        if way is None:
            problems.append("the north massif: %s (%d, %d) not reached driving from a "
                            "road" % (s["id"], s["x"], s["y"]))
        else:
            ways.append("%s %d px (%.2f)" % (s["id"], way[0], way[1]))
    cell = info["cell"]
    box = heights[int(y0 // cell):int(y1 // cell), int(x0 // cell):int(x1 // cell)]
    gy, gx = np.gradient(box, cell)
    crease = np.maximum(np.abs(np.diff(gx, axis=1))[:-1], np.abs(np.diff(gy, axis=0))[:, :-1])
    land = box[:-1, :-1] > 30
    p99 = float(np.percentile(crease[land], 99)) if land.any() else 0.0
    return problems, {"north massif": "sites reached: %s; creases p99 %.2f" % (
        ", ".join(ways), p99)}
