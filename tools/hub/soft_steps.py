"""
The relief's steps: where the ground went abruptly from one level to another (the
edges of the sites' plateaus, the banks of the flattened bands, the mesas' and the
terraces' rims), the ground's facets made angular steps: a sharp edge at the top of
the slope and another at its foot. Once every prop is laid (before the footings), those
edges are rounded off over a cell or two above and below the slope (no random numbers:
the rest of the island unchanged).

- A "step": along a row or a column, a rise of STEP_MIN px or more over one or two
  cells, the ground FLAT on both sides (at most FLAT_SHARE of the rise per cell); an
  "edge": a point where the ground goes from flat (FLAT px per cell or less) to steep
  (STEP_MIN or more) from one cell to the next (a step has two: its top and its foot).
- Rounded: the points of the edges and steps, and those within REACH cells of them,
  eased toward their 3x3 neighbours' mean, PASSES times (most on the edge, less
  further out); each point kept between the lowest and the highest of its neighbours
  (no spike). The slope never grows beyond the steepest within the rounding's reach
  (nor beyond CLIFF): the points where it would are left out and the rounding done
  again (CHECKS), the last ones put back.
- Never: the roads and their shoulders, the trails, the tunnel's cut and portals
  (fin["keep"]), the bridges, the water, the lava and their banks, the sea, the circuits laid into the island and their blend, the
  dressed sites kept (their plateaus, walls and terraces wanted: recorded by their
  module's call, dressed_site, no list to keep up), the big solid props'
  footprints (FOOTINGS: none floats nor sinks), the ground round the other props but
  those following the ground (LOOSE: plants, stones, wildlife), and the cliffs (a slope
  steeper than CLIFF px per cell: wanted).

island1_map.py's export calls soften_steps after every site is dressed, before
lay_footings; `python tools/hub/soft_steps.py [island dir]` counts the steps and edges of
an exported island (and lists a few).
"""

import os
import sys

import numpy as np
from scipy import ndimage

from footings import FOOTING_VARIANTS, FOOTINGS

#: px per cell: a rise this steep from one cell to the next is a step (or an edge)
STEP_MIN = 10.0
#: px per cell: the ground this flat beside it is flat (an edge)
FLAT = 3.0
#: A step's sides: at most this share of its rise per cell (flat round it)
FLAT_SHARE = 0.25
#: px per cell: a slope this steep is a cliff (wanted: left as it is)
CLIFF = 48.0
#: Cells round an edge eased too (the rounding: a cell or two above and below the slope)
REACH = 2
#: The easing's passes, and its share by distance from the edge (cells: 0, 1, 2)
PASSES = 6
SHARE = (0.9, 0.6, 0.3)
#: The rounding done again at most this many times (the points whose slope grew left
#: out each time)
CHECKS = 6
#: Cells kept round the water, the lava, the bridges and the sea (their banks)
BANK_KEEP = 5
#: Cells kept round the roads' centrelines (their half width and their shoulders)
ROAD_KEEP = 9
#: px kept round the trails' centrelines (their half width, their eased band, a margin)
TRAIL_KEEP = 48
#: Cells kept round the circuits' squares (their blend into the island, circuits.py)
CIRCUIT_KEEP = 22
#: px kept round a dressed site's centre (its valley, garden, village, hall...)
SITE_KEEP = 1600
#: px kept round a big solid prop's footprint
PROP_KEEP = 24
#: Cells kept round the other props (fences, walls, lamps, stalls...), but for those
#: that follow the ground wherever they stand (LOOSE)
PROP_RING = 2
#: The props following the ground (plants, stones, the small things on the ground, the
#: wildlife; the dinosaur egg in its nest, its hay going down under the ground,
#: dino_egg.py): their ground may be rounded
LOOSE = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
         "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
         "fern", "bamboo", "glowgiant", "glowtall", "glowshroom", "glowcluster",
         "pebbles", "deadwood", "log", "bones", "birds", "butterflies", "fish", "crabs",
         "crystal", "petrified", "reeds", "lilypads", "swamptree", "glowreed", "wisps",
         "woodland", "dinoegg"}


def dressed_site(fin, sid, site, kept=True):
    """A site being dressed by its module, recorded in fin["dressed_sites"] (id: (x, y)
    px, kept): `kept`, its ground left as the module laid it (SITE_KEEP px round it: its
    plateaus, terraces and walls wanted); otherwise rounded like the rest. Returns
    `site` (the position handed to the module). Each site dressed once"""
    sites = fin.setdefault("dressed_sites", {})
    assert sid not in sites, "site %s dressed twice" % sid
    sites[sid] = (site, kept)
    return site


def kept_sites(fin):
    """The dressed sites whose ground is kept: [(id, (x, y) px)] (dressed_site)"""
    return [(sid, site) for sid, (site, kept) in fin.get("dressed_sites", {}).items()
            if kept]


def _diffs(h):
    """The rises from each point to the next along the columns (axis 1) and the rows
    (axis 0)"""
    return np.diff(h, axis=1), np.diff(h, axis=0)


def find_steps(h, ignore=None):
    """The steps and edges of a heightmap (px): (steps, edges) boolean masks, a step's
    points (the one or two cells of its slope and its top and foot) and the edges' (the
    top and the foot of a slope). Cliffs (CLIFF) and `ignore` points are left out"""
    steps = np.zeros(h.shape, bool)
    edges = np.zeros(h.shape, bool)
    for axis in (1, 0):
        d = np.moveaxis(np.diff(h, axis=axis), axis, 0)
        a = np.abs(d)
        st = np.moveaxis(steps, axis, 0)
        ed = np.moveaxis(edges, axis, 0)
        n = len(a)
        # one cell: the rise d[k] (points k, k+1), flat before and after
        k = np.arange(1, n - 1)
        rise = a[k]
        one = (rise >= STEP_MIN) & (rise <= CLIFF) & \
            (a[k - 1] <= rise * FLAT_SHARE) & (a[k + 1] <= rise * FLAT_SHARE)
        for o in (0, 1):
            st[k + o] |= one
        # two cells: d[k], d[k+1] the same way, flat before and after
        k = np.arange(1, n - 2)
        rise = np.abs(d[k] + d[k + 1])
        two = (np.sign(d[k]) == np.sign(d[k + 1])) & (rise >= STEP_MIN) & \
            (np.maximum(a[k], a[k + 1]) <= CLIFF) & \
            (a[k - 1] <= rise / 2 * FLAT_SHARE) & (a[k + 2] <= rise / 2 * FLAT_SHARE)
        for o in (0, 1, 2):
            st[k + o] |= two
        # edges: point k+1 between d[k] and d[k+1], one flat, the other steep
        k = np.arange(0, n - 1)
        lo, hi = np.minimum(a[k], a[k + 1]), np.maximum(a[k], a[k + 1])
        ed[k + 1] |= (lo <= FLAT) & (hi >= STEP_MIN) & (hi <= CLIFF)
    if ignore is not None:
        steps &= ~ignore
        edges &= ~ignore
    return steps, edges


def slope(h):
    """Each point's steepest rise (px per cell) to its 8 neighbours (diagonals over their
    length)"""
    out = np.zeros_like(h)
    p = np.pad(h, 1, mode="edge")
    rows, cols = h.shape
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            if dj or di:
                n = p[1 + dj:1 + dj + rows, 1 + di:1 + di + cols]
                out = np.maximum(out, np.abs(n - h) / np.hypot(dj, di))
    return out


def _trail_band(shape, trails, cell):
    """The points within TRAIL_KEEP px of the trails' centrelines"""
    rows, cols = shape
    on = np.zeros(shape, bool)
    for t in trails:
        pts = np.asarray(t, float)
        if len(pts) < 2:
            continue
        # (a point every half cell along the trail)
        seg = np.hypot(*np.diff(pts, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        u = np.arange(0, s[-1] + 1, cell / 2)
        x, y = np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])
        on[np.clip(np.round(y / cell).astype(int), 0, rows - 1),
           np.clip(np.round(x / cell).astype(int), 0, cols - 1)] = True
    return ndimage.distance_transform_edt(~on) * cell < TRAIL_KEEP


def locked_mask(fin, props, prop_types, cell, trails, footprint, footprints, scale_k):
    """The points the rounding never moves (see above)"""
    h = fin["h"]
    rows, cols = h.shape
    wet = fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"]
    locked = ndimage.binary_dilation(wet, iterations=BANK_KEEP)
    locked |= fin["road"] | (fin["road_dist"] < ROAD_KEEP)
    locked |= ndimage.binary_dilation(fin["circuit"], iterations=CIRCUIT_KEEP)
    locked |= _trail_band(h.shape, trails, cell)
    # (the ground kept as it was laid: the tunnel's cut and portals, tunnels.py)
    if "keep" in fin:
        locked |= fin["keep"]
    jj, ii = np.mgrid[0:rows, 0:cols]
    for _, (x, y) in kept_sites(fin):
        locked |= np.hypot(ii * cell - x, jj * cell - y) < SITE_KEEP
    # (the big solid props' footprints: their ground as it is)
    shapes = {**footprints, **FOOTINGS}
    ring = np.zeros_like(locked)
    for p in props:
        kind = prop_types[p[0]]
        hue = p[5] if len(p) > 5 else 0
        half = FOOTING_VARIANTS[kind].get(hue) if kind in FOOTING_VARIANTS else \
            shapes.get(kind)
        if half is None:
            if kind not in LOOSE:
                ring[min(rows - 1, max(0, round(p[2] / cell))),
                     min(cols - 1, max(0, round(p[1] / cell)))] = True
            continue
        k = scale_k * p[3] / 100
        fj, fi = footprint(p[1], p[2], p[4], half[0] * k, half[1] * k, cell + PROP_KEEP)
        locked[fj, fi] = True
    locked |= ndimage.binary_dilation(ring, structure=np.ones((3, 3)),
                                      iterations=PROP_RING)
    # (the cliffs and the points round them)
    locked |= ndimage.binary_dilation(slope(h) > CLIFF, iterations=1)
    return locked


def round_steps(h, locked):
    """The heights (px) with the steps' and edges' points off `locked` rounded off (see
    above): (new heights, the points moved)"""
    steps, edges = find_steps(h, locked)
    seed = steps | edges
    dist = ndimage.distance_transform_cdt(~seed, metric="chessboard")
    share = np.zeros_like(h)
    for d, s in enumerate(SHARE[:REACH + 1]):
        share[dist == d] = s
    share[locked] = 0
    # (the steepest slope round each point, within the rounding's reach of it, never
    # beyond a cliff's: never exceeded; a point already steeper keeps its own; the flat
    # ground stays below FLAT)
    s0 = slope(h)
    cap = np.maximum(np.minimum(ndimage.maximum_filter(s0, size=2 * REACH + 3), CLIFF),
                     np.maximum(s0, FLAT)) + 0.01
    k = np.ones((3, 3)) / 9
    for _ in range(CHECKS):
        out = h.copy()
        for _ in range(PASSES):
            mean = ndimage.convolve(out, k, mode="nearest")
            lo = ndimage.minimum_filter(out, size=3)
            hi = ndimage.maximum_filter(out, size=3)
            out = np.clip(out + (mean - out) * share, lo, hi)
        # (a point whose slope grew beyond that: it and its neighbours left as they
        # were, the rounding done again)
        bad = slope(out) > cap
        if not bad.any():
            break
        share[ndimage.binary_dilation(bad)] = 0
    # (still too steep after the last check: put back, until none)
    for _ in range(CHECKS):
        bad = slope(out) > cap
        if not bad.any():
            break
        back =ndimage.binary_dilation(bad)
        out[back] = h[back]
    moved = np.abs(out - h) > 0.05
    return out, moved


def soften_steps(fin, props, prop_types, cell, trails, footprint, footprints, scale_k):
    """The relief's steps rounded off (fin["h"] changed in place, see above). `trails`:
    px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a footprint;
    `footprints`: the buildings' and ruins' own (type: half extents, model units);
    `scale_k`: the props drawn this much bigger; the dressed sites kept: those recorded
    by dressed_site. Returns the counts (steps, edges) before and after"""
    h = fin["h"]
    locked = locked_mask(fin, props, prop_types, cell, trails, footprint, footprints,
                         scale_k)
    land = ~(fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"])
    s0, e0 = find_steps(h, ~land)
    out, moved = round_steps(h, locked)
    # (no point moved round a kept site)
    rows, cols = h.shape
    jj, ii = np.mgrid[0:rows, 0:cols]
    for sid, (x, y) in kept_sites(fin):
        assert not (moved & (np.hypot(ii * cell - x, jj * cell - y) < SITE_KEEP)).any(), \
            "site %s rounded off" % sid
    print("steps: dressed sites kept %s, rounded %s" % (
        ", ".join(sid for sid, _ in kept_sites(fin)),
        ", ".join(sid for sid, (_, kept) in fin.get("dressed_sites", {}).items()
                  if not kept) or "none"))
    s1, e1 = find_steps(out, ~land)
    free = land & ~locked
    sl0, sl1 = slope(h), slope(out)
    print("steps: %d step points, %d edges before; %d, %d after (off the kept ground: "
          "%d, %d before; %d, %d after); %d points moved (up to %.1f px); steepest slope "
          "%.0f -> %.0f px per cell (moved points %.0f -> %.0f)" % (
              s0.sum(), e0.sum(), s1.sum(), e1.sum(), (s0 & free).sum(),
              (e0 & free).sum(), (s1 & free).sum(), (e1 & free).sum(), moved.sum(),
              np.abs(out - h).max(), sl0[land].max(), sl1[land].max(),
              sl0[moved].max() if moved.any() else 0, sl1[moved].max() if moved.any() else 0))
    fin["h"][:] = out
    return (int(s0.sum()), int(e0.sum())), (int(s1.sum()), int(e1.sum()))


def main():
    """The steps and edges of an exported island: their counts by size, a few listed"""
    from check_island import load
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = args[0] if args else os.path.join(os.path.dirname(__file__), "..", "..",
                                             "src", "assets", "hub", "island1")
    info, h, a, _, _ = load(base)
    cell = info["cell"]
    # (water, roads, bridges, lava)
    wet = (a & 0xf0) > 0
    near = ndimage.binary_dilation(wet, iterations=2)
    steps, edges = find_steps(h, near)
    sl = slope(h)
    print("step points: %d, edges: %d (off the water, roads, bridges, lava and 2 cells "
          "round them)" % (steps.sum(), edges.sum()))
    for lo, hi in ((STEP_MIN, 20), (20, 32), (32, CLIFF + 1)):
        m = steps & (sl >= lo) & (sl < hi)
        print("  steepest %2.0f..%2.0f px per cell: %d step points" % (lo, hi, m.sum()))
    lab, n = ndimage.label(steps, structure=np.ones((3, 3)))
    sizes = np.bincount(lab.ravel())[1:]
    print("  %d steps (groups), the biggest:" % n)
    for k in np.argsort(-sizes)[:8]:
        j, i = np.argwhere(lab == k + 1).mean(axis=0)
        print("    (%d, %d) %d points" % (i * cell, j * cell, sizes[k]))


if __name__ == "__main__":
    main()
