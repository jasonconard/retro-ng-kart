"""
The roads' surface as the kart sees it: their ribbons (chunks.ts `ribbons`) over the
ground the kart drives on (island.ts heightAt, the facets).

The engine draws each road (the island's roads, the circuits' tracks, the trails, the
tunnel's approaches: island.json `roads`, `roadHalves`, `roadStyles`) as a ribbon: a
row of 5 points across every RIBBON_SAMPLE px along it (its edges, its rims' inner
side, its middle), each on the ground, raised as much as the ground bulges over the
straight line between two of them (RIBBON_BULGE), lifted ROAD_LIFT; on the inner side
of a turn tighter than its half width its points stand no further than the turn's
centre (`turn_limits`: a fan round it, no ribbon folded over itself). The kart rolls on
the ground. Where the ground under a road is not smooth at the kart's scale (a crease
across it, a staircase along it, a cliff or a groove under its edge), the ribbon is
raised over the ground the kart rolls on (the kart sinks into a bump of asphalt), or
the ground pokes through the ribbon between two rows (a bump of grass or snow on the
road). Seen from the kart's camera, 8 px over the road, a couple of px is a wall.

- `ribbon_gaps`: per road, the gap (px) between the ribbon (without its lift) and the
  ground under its lane (its rims' inner sides and between), at its rows (the bulges'
  raise) and between them (the ribbon's straight strips over the ground: positive the
  kart under the ribbon, negative the ground through it); check_island.py's "road
  bumps".
- `ribbon_creases`: per road, each row's sharpest bend between two neighbouring
  triangles of its ribbon (an edge across the road: its edge on a bank, a crown, a
  twist), folded triangles left out; check_island.py's "road kinks".
- `embank_roads` (island1_map.py's export, before `even_roads`): the water and the
  lava under a ribbon bending over EVEN_CREASE, and beyond its edges, filled at its
  lane's height where the road runs beside them (not near a crossing).
- `even_roads` (island1_map.py's export, last of the relief's steps): where a road's
  gap goes over EVEN_TOL or its ribbon bends over EVEN_CREASE, its ground across the
  ribbon (and BAND_CELLS beyond its edges)
  set to a straight cross-section, smooth along the road (its middle's height and its
  slope across fitted every EVEN_STEP px, outliers out, then smoothed along), eased
  in over EVEN_EASE px along the road; never the water, the lava, the bridges and
  their ramps, the tunnels' tubes and portals, the ground round KEEP_PROPS, a
  building's walls (`keep`: Dédale Ninja's castle's terraces and faces).
  Repeated (a junction's two roads) until no gap is left or EVEN_PASSES; the rows
  still bending then rounded (`_round_creases`, a gaussian over the roads' ground). No
  random numbers.
"""

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

#: The engine's ribbons (chunks.ts): a row every RIBBON_SAMPLE px, its rims' width
#: (roads, trails), its bulges' shares between two points, its lift (px)
RIBBON_SAMPLE = 12
ROAD_EDGE = 4
TRAIL_EDGE = 3
RIBBON_BULGE = (0.25, 0.5, 0.75)
ROAD_LIFT = 1.2
#: A ribbon's points on the inner side of a turn tighter than its half width
#: (turn_limits; chunks.ts): no limit between two rows turning less than this (the
#: sine of their angle: a turn's centre thousands of px away) or less than its square
#: root apart (px: a road's last point on its last sample)
TURN_MIN = 1e-6
#: The gap (px) a road's ribbon may leave over (or under) the ground in its lane
EVEN_TOL = 1.0
#: The even cross-sections: one every EVEN_STEP px along the road, fitted over its
#: lane every EVEN_ACROSS px (points off the line by more than EVEN_OUTLIER px left out
#: of a second fit), smoothed along (gaussian, px)
EVEN_STEP = 4.0
EVEN_ACROSS = 4.0
EVEN_OUTLIER = 1.5
EVEN_SMOOTH = 12.0
#: The ground set to them over a stretch this far (px) beyond the bumps (eased in over
#: its last half), up to a cell beyond the ribbon's edges (the facets under them)
EVEN_EASE = 36.0
#: A ribbon's triangle smaller than this seen from above (px², signed the ribbon's way:
#: a rim's are 24) is folded over (ribbon_creases: no slope measured at its edges)
FOLD_AREA = 2.0
#: The ground under a ribbon's edges: the facets they cross, their corners up to this
#: many cells beyond them (a cell's diagonal: a road running across the grid)
BAND_CELLS = 1.5
#: At most this many passes (the gaps measured again after each: two roads meeting)
EVEN_PASSES = 10
#: A row whose ribbon bends more than this (degrees, ribbon_creases: its edge on a
#: bank, a crown, a twist) evened too, as a gap over EVEN_TOL (check_island.py's
#: ROAD_KINK 25° the limit)
EVEN_CREASE = 15.0
#: The rows still bending over EVEN_CREASE after them rounded (_round_creases): a
#: gaussian of this (px) over the roads' ground, at most this many passes
ROUND_SIGMA = 12.0
ROUND_PASSES = 6
#: The water under a road's ribbon where the road runs beside it (embank_roads): filled
#: up to a cell beyond the ribbon's edges, but within this far (px, beyond the ribbon's
#: half width) of a row whose middle is wet (a crossing: a ford, a bridge's deck, the
#: tunnel)
EMBANK_CLEAR = 48.0
#: A bridge's ramps kept as they are this far (px) from its deck; their rows not evened
#: nor rounded for their bends (EVEN_CREASE) this many cells further (the ramp's join
#: to its deck's level: Neon Harbour's bridge's south end (1 629, 9 431) 0.9 px lower)
BRIDGE_KEEP = 40.0
CREASE_BRIDGE = 2
#: The props laid on the ground as it is (leaning with the road, their walls against
#: the rock): the ground kept this far (px) round them, by type and variant (bits, None:
#: all): Frost Peak's vaults and portals (frost_run.py SECTION, LAMP, PORTAL), its nets
#: (NET: their feet only), the half tunnels, the tunnel's portals and sections
KEEP_PROPS = {"frostvault": ((1 | 2 | 4, 40.0),),
              "tunnel": ((None, 60.0),), "tunnelsection": ((None, 60.0),)}
#: A prop's variant: the low bits of its hue (its slope's code above, island.ts)
VARIANT_BITS = 31
#: The points' flags (island.json): the tunnel's tube and portals' strips, water,
#: bridge, lava
A_TUBE, A_PORTAL, A_WATER, A_BRIDGE, A_LAVA = 0x01, 0x02, 0x10, 0x40, 0x80


def facets(h, cell, x, y):
    """The ground's height (px) at (x, y) px arrays on the facets the engine draws
    (island.ts facetAt: each cell cut along its diagonal from (i, j) to (i+1, j+1))"""
    rows, cols = h.shape
    gx = np.clip(np.asarray(x, float) / cell, 0, cols - 1.001)
    gy = np.clip(np.asarray(y, float) / cell, 0, rows - 1.001)
    i, j = gx.astype(int), gy.astype(int)
    fx, fy = gx - i, gy - j
    return np.where(fx >= fy,
                    (1 - fx) * h[j, i] + (fx - fy) * h[j, i + 1] + fy * h[j + 1, i + 1],
                    (1 - fy) * h[j, i] + fx * h[j + 1, i + 1] + (fy - fx) * h[j + 1, i])


def sample_road(road, step=RIBBON_SAMPLE):
    """A road's points every `step` px (its last point added) and their unit
    directions (chunks.ts sampleRoad)"""
    xs, ys, carry = [], [], 0.0
    for (ax, ay), (bx, by) in zip(road[:-1], road[1:]):
        length = float(np.hypot(bx - ax, by - ay))
        d = carry
        while d < length:
            xs.append(ax + (bx - ax) * d / length)
            ys.append(ay + (by - ay) * d / length)
            d += step
        carry = d - length
    xs.append(road[-1][0])
    ys.append(road[-1][1])
    x, y = np.array(xs, float), np.array(ys, float)
    k = np.arange(len(x))
    a, b = np.maximum(k - 1, 0), np.minimum(k + 1, len(x) - 1)
    dx, dy = x[b] - x[a], y[b] - y[a]
    norm = np.hypot(dx, dy)
    norm[norm == 0] = 1
    return x, y, dx / norm, dy / norm


def _offsets(half, trail):
    rim = min(TRAIL_EDGE, half * 0.3) if trail else ROAD_EDGE
    return np.array([-half, -half + rim, 0.0, half - rim, half])


def turn_limits(x, y, dx, dy):
    """Per row of a ribbon (its middles x, y, its unit directions dx, dy): how far
    across its points may stand on either side (lo <= 0 <= hi, px along its normal
    (-dy, dx)): no further than where its line across meets the next row's or the one
    before's, the centre of their turn (chunks.ts turnLimits, the same sums). Past
    it, on the inner side of a turn tighter than the ribbon's half width, the rows'
    points would cross, the ribbon folded over itself"""
    n = len(x)
    lo = np.full(n, -np.inf)
    hi = np.full(n, np.inf)
    for a in range(n - 1):
        b = a + 1
        # (the two normals' cross product: the sine of the turn between the rows)
        turn = dx[a] * dy[b] - dy[a] * dx[b]
        sx, sy = x[b] - x[a], y[b] - y[a]
        if abs(turn) < TURN_MIN or sx * sx + sy * sy < TURN_MIN:
            continue
        oa = (sx * dx[b] + sy * dy[b]) / turn
        ob = (sx * dx[a] + sy * dy[a]) / turn
        # (a point at o across goes forward from a to b, along either row's way, up
        # to o = oa, ob on the turn's inner side: the left of the road's way for a
        # turn to the left; a row whose neighbour is behind it, a bend back on
        # itself: its inner side on its middle)
        if turn > 0:
            hi[a], hi[b] = min(hi[a], max(oa, 0.0)), min(hi[b], max(ob, 0.0))
        else:
            lo[a], lo[b] = max(lo[a], min(oa, 0.0)), max(lo[b], min(ob, 0.0))
    return lo, hi


def _ribbon(h, cell, road, half, trail):
    """A road's ribbon as the engine draws it (chunks.ts): its rows' middles (x, y),
    their 5 points across (px, py: no further than the centre of a tight turn,
    turn_limits), the ground under them and each point's
    raise over it (its bulges', without the lift)"""
    x, y, dx, dy = sample_road(road)
    offs = _offsets(half, trail)
    nx, ny = -dy, dx
    lo, hi = turn_limits(x, y, dx, dy)
    across = np.clip(offs[None, :], lo[:, None], hi[:, None])
    px = x[:, None] + nx[:, None] * across
    py = y[:, None] + ny[:, None] * across
    g = facets(h, cell, px, py)
    # (the ribbon's points: on the ground, raised as much as it bulges between two)
    bulge = np.zeros((len(x), len(offs) - 1))
    for s in range(len(offs) - 1):
        for share in RIBBON_BULGE:
            line = g[:, s] + (g[:, s + 1] - g[:, s]) * share
            bulge[:, s] = np.maximum(bulge[:, s], facets(
                h, cell, px[:, s] + (px[:, s + 1] - px[:, s]) * share,
                py[:, s] + (py[:, s + 1] - py[:, s]) * share) - line)
    raised = np.zeros_like(g)
    raised[:, :-1] = bulge
    raised[:, 1:] = np.maximum(raised[:, 1:], bulge)
    return x, y, px, py, g, raised


def ribbon_creases(h, cell, roads, halves, styles):
    """Per road: (its rows' x, y, each row's sharpest crease: the most two neighbouring
    triangles of its ribbon touching the row bend at their common edge, degrees; the
    ribbon as the engine draws it, rims included, each quad of two rows cut along its
    diagonal from the first row's point to the next row's next point: chunks.ts quad).
    A slope that breaks at a row (an edge across the road, a dihedral: the ribbon's
    edge diving to the water beside a bridge's ramp), not its height off the ground
    (ribbon_gaps); measured everywhere, the bridges, their ramps and the water's side
    included; check_island.py's "road kinks"."""
    out = []
    for road, half, style in zip(roads, halves, styles):
        x, y, px, py, g, raised = _ribbon(h, cell, road, half, style == "trail")
        crease = np.zeros(len(x))
        if len(x) < 2:
            out.append((x, y, crease))
            continue
        p = np.stack([px, py, g + raised], -1)
        strips = p.shape[1] - 1
        # (each quad's two triangles' upward normals: (p00, p10, p11), (p00, p11, p01);
        # a triangle folded over (seen from above, turned the other way round than the
        # ribbon's, or flat: its inner side at a turn tighter than its half width, the
        # rows' points there crossing) is no slope: no bend measured at its edges)
        normals = np.zeros((len(x) - 1, strips, 2, 3))
        area = np.zeros((len(x) - 1, strips, 2))
        for s in range(strips):
            p00, p01, p10, p11 = p[:-1, s], p[:-1, s + 1], p[1:, s], p[1:, s + 1]
            for t, (u, v, w) in enumerate(((p00, p10, p11), (p00, p11, p01))):
                n = np.cross(v - u, w - u)
                area[:, s, t] = n[:, 2] / 2
                n = n * np.where(n[:, 2:3] < 0, -1.0, 1.0)
                normals[:, s, t] = n / np.maximum(np.linalg.norm(n, axis=1,
                                                                 keepdims=True), 1e-9)
        way = 1.0 if np.median(area) >= 0 else -1.0
        whole = area * way > FOLD_AREA

        def bend(a, b, ok):
            return np.where(ok, np.degrees(np.arccos(np.clip((a * b).sum(-1), -1.0, 1.0))),
                            0.0)

        for s in range(strips):
            # (its own diagonal; the next quad along, the row between: the first
            # triangle's (p10, p11), the next quad's second's (p00, p01); the next
            # strip across, their side between: the second triangle's (p01, p11), the
            # next strip's first one's (p00, p10))
            for c, rows in ((bend(normals[:, s, 0], normals[:, s, 1],
                                  whole[:, s, 0] & whole[:, s, 1]), (0, 1)),
                            (bend(normals[:-1, s, 0], normals[1:, s, 1],
                                  whole[:-1, s, 0] & whole[1:, s, 1]), (1, 1)),
                            (bend(normals[:, s, 1], normals[:, s + 1, 0],
                                  whole[:, s, 1] & whole[:, s + 1, 0])
                             if s + 1 < strips else None, (0, 1))):
                if c is None:
                    continue
                a, b = rows
                n = len(c)
                crease[a:a + n] = np.maximum(crease[a:a + n], c)
                crease[b:b + n] = np.maximum(crease[b:b + n], c)
        out.append((x, y, crease))
    return out


def ribbon_gaps(h, cell, roads, halves, styles, skip=None):
    """Per road: (its rows' x, y, each row's gap: the most the ribbon, without its lift,
    is off the ground in its lane, px, signed: + over it, - under it). `skip(x, y,
    half)`: a mask of the rows not measured (frozen_rows)"""
    out = []
    for road, half, style in zip(roads, halves, styles):
        x, y, px, py, g, raised = _ribbon(h, cell, road, half, style == "trail")
        ribbon = g + raised
        lane = slice(1, px.shape[1] - 1)
        gap = raised[:, lane].max(1)
        # (between two rows: the strips' straight lines along the lane's points)
        for share in RIBBON_BULGE:
            line = ribbon[:-1, lane] + (ribbon[1:, lane] - ribbon[:-1, lane]) * share
            gx = px[:-1, lane] + (px[1:, lane] - px[:-1, lane]) * share
            gy = py[:-1, lane] + (py[1:, lane] - py[:-1, lane]) * share
            off = line - facets(h, cell, gx, gy)
            # (each row: the worst of the stretches on either side)
            worst = off[np.arange(len(off)), np.abs(off).argmax(1)]
            for k in (0, 1):
                rows = np.arange(len(worst)) + k
                pick = np.abs(worst) > np.abs(gap[rows])
                gap[rows[pick]] = worst[pick]
        if skip is not None:
            gap = np.where(skip(x, y, half), 0.0, gap)
        out.append((x, y, gap))
    return out


def frozen_rows(frozen, cell):
    """The rows of a road's ribbon not measured nor evened: their band (a cell beyond
    its edges) over a frozen point (`frozen`: a mask of the points; the ribbon's edge
    over a bank, a deck, a portal: the shore's, the bridge's, the tunnel's)"""
    rows, cols = frozen.shape
    near = {}

    def skip(x, y, half):
        reach = int(np.ceil(half / cell)) + 1
        if reach not in near:
            r = np.arange(-reach, reach + 1)
            near[reach] = ndimage.binary_dilation(
                frozen, structure=np.hypot(*np.meshgrid(r, r)) <= reach)
        i = np.clip(np.round(x / cell).astype(int), 0, cols - 1)
        j = np.clip(np.round(y / cell).astype(int), 0, rows - 1)
        return near[reach][j, i]
    return skip


def frozen_points(attrs, cell):
    """The points never moved, the rows over them never measured: water, lava, the
    bridges and their ramps, the tunnels' tubes and portals (`attrs`: the points'
    flags as exported, island.json's format)"""
    bridge = (attrs & A_BRIDGE) > 0
    near_bridge = ndimage.binary_dilation(bridge, iterations=int(BRIDGE_KEEP // cell) + 1)
    return ((attrs & (A_WATER | A_LAVA | A_TUBE | A_PORTAL)) > 0) | near_bridge


def kept_points(shape, cell, props, prop_types):
    """The points never moved round the props laid on the ground as it is
    (KEEP_PROPS: their type, its variants' bits, px)"""
    kept = np.zeros(shape, bool)
    rows, cols = shape
    for p in props:
        if not 0 <= p[0] < len(prop_types) or prop_types[p[0]] not in KEEP_PROPS:
            continue
        bits = (p[5] if len(p) > 5 else 0) & VARIANT_BITS
        reach = max([r for mask, r in KEEP_PROPS[prop_types[p[0]]]
                     if mask is None or bits & mask] + [0])
        if not reach:
            continue
        r = int(np.ceil(reach / cell))
        i, j = int(round(p[1] / cell)), int(round(p[2] / cell))
        jj, ii = np.mgrid[max(0, j - r):min(rows, j + r + 1),
                          max(0, i - r):min(cols, i + r + 1)]
        kept[jj, ii] |= np.hypot(ii * cell - p[1], jj * cell - p[2]) <= reach
    return kept


def embank_roads(h, attrs, cell, roads, halves, styles):
    """The water and the lava under the roads' ribbons (and beyond their edges, the
    facets under them: BAND_CELLS) where a road runs beside it, its middle dry: filled at the height of
    the road's lane next to it (`h` px changed); not within EMBANK_CLEAR px beyond the
    ribbon of a row whose middle is wet or on a bridge, a lava stream or the tunnel (a
    crossing); only round the rows whose ribbon bends over EVEN_CREASE (Lava Works'
    lava a little under its track's edges all along, its ribbon not bent by it, as it
    is). Returns the mask of the points filled (their water and lava flags to clear)"""
    rows, cols = h.shape
    bent = _near_roads(h.shape, cell, roads, halves, [
        c > EVEN_CREASE for _, _, c in ribbon_creases(h, cell, roads, halves, styles)],
        RIBBON_SAMPLE)
    water = ((attrs & (A_WATER | A_LAVA)) > 0) & ((attrs & (A_BRIDGE | A_TUBE | A_PORTAL))
                                                 == 0)
    wet_any = (attrs & (A_WATER | A_BRIDGE | A_LAVA | A_TUBE | A_PORTAL)) > 0
    filled = np.zeros(h.shape, bool)
    for road, half in zip(roads, halves):
        x, y, dx, dy = sample_road(road, EVEN_STEP)
        i = np.clip(np.round(x / cell).astype(int), 0, cols - 1)
        j = np.clip(np.round(y / cell).astype(int), 0, rows - 1)
        crossing = wet_any[j, i]
        reach = half + cell * BAND_CELLS
        x0 = max(0, int((x.min() - reach) // cell))
        x1 = min(cols - 1, int((x.max() + reach) // cell) + 1)
        y0 = max(0, int((y.min() - reach) // cell))
        y1 = min(rows - 1, int((y.max() + reach) // cell) + 1)
        jj, ii = np.nonzero((water & bent)[y0:y1 + 1, x0:x1 + 1])
        if not len(jj):
            continue
        jj, ii = jj + y0, ii + x0
        pts = np.c_[ii * cell, jj * cell].astype(float)
        d, k = cKDTree(np.c_[x, y]).query(pts, distance_upper_bound=reach)
        ok = np.isfinite(d)
        if crossing.any():
            near, _ = cKDTree(np.c_[x[crossing], y[crossing]]).query(pts)
            ok &= near > reach + EMBANK_CLEAR
        if not ok.any():
            continue
        jj, ii, pts, k = jj[ok], ii[ok], pts[ok], k[ok]
        nx, ny = -dy[k], dx[k]
        off = (pts[:, 0] - x[k]) * nx + (pts[:, 1] - y[k]) * ny
        lane = np.clip(off, -(half - ROAD_EDGE), half - ROAD_EDGE)
        level = facets(h, cell, x[k] + nx * lane, y[k] + ny * lane)
        middle = facets(h, cell, x[k], y[k])
        # (the lane's point itself over the water: the middle's height)
        li = np.clip(np.round((x[k] + nx * lane) / cell).astype(int), 0, cols - 1)
        lj = np.clip(np.round((y[k] + ny * lane) / cell).astype(int), 0, rows - 1)
        h[jj, ii] = np.where(water[lj, li], middle, level)
        filled[jj, ii] = True
    return filled


def even_roads(h, attrs, cell, roads, halves, styles, props=(), prop_types=(),
               keep=None):
    """The roads' ground made smooth where their ribbons leave a gap over EVEN_TOL or
    bend more than EVEN_CREASE (see above): `h` (px) changed; `attrs`: the points'
    flags; `keep`: a mask of the points never moved either, their rows measured (a
    building's walls and floors off its road: Dédale Ninja's castle, ninja_castle.py);
    returns (points moved, the most moved px, the worst gap before, after, the rows
    bending over EVEN_CREASE before, after)"""
    frozen = frozen_points(attrs, cell)
    skip = frozen_rows(frozen, cell)
    frozen = frozen | kept_points(h.shape, cell, props, prop_types)
    if keep is not None:
        frozen = frozen | keep
    # (the rows by a bridge's ramps not evened nor rounded for their bends: the ramp's
    # join to its deck's level as it is, check_island.py's DECK_STEP)
    by_bridge = frozen_rows(ndimage.binary_dilation(
        (attrs & A_BRIDGE) > 0, iterations=int(BRIDGE_KEEP // cell) + 1 + CREASE_BRIDGE),
        cell)

    def bends(creases):
        return [np.where(by_bridge(x, y, half), 0.0, c)
                for (x, y, c), half in zip(creases, halves)]

    before = h.copy()
    first = None
    creased = []
    for _ in range(EVEN_PASSES):
        gaps = ribbon_gaps(h, cell, roads, halves, styles, skip)
        creases = bends(ribbon_creases(h, cell, roads, halves, styles))
        worst = max(float(np.abs(g).max()) for _, _, g in gaps if len(g))
        first = worst if first is None else first
        bent = sum(int((c > EVEN_CREASE).sum()) for c in creases)
        creased.append(bent)
        if worst <= EVEN_TOL and not bent:
            break
        target = np.zeros(h.shape)
        weight = np.zeros(h.shape)
        for road, half, style, (x, y, gap), crease in zip(
                roads, halves, styles, gaps, creases):
            bad = (np.abs(gap) > EVEN_TOL) | (crease > EVEN_CREASE)
            if not bad.any():
                continue
            _even_road(h, cell, road, half, style == "trail", x, y, bad, frozen,
                       target, weight)
        moved = weight > 0
        h[moved] = h[moved] + (target[moved] / weight[moved] - h[moved]) * \
            np.minimum(weight[moved], 1.0)
    _round_creases(h, cell, roads, halves, styles, frozen, bends, keep)
    gaps = ribbon_gaps(h, cell, roads, halves, styles, skip)
    after = max(float(np.abs(g).max()) for _, _, g in gaps if len(g))
    bent = sum(int((c > EVEN_CREASE).sum())
               for c in bends(ribbon_creases(h, cell, roads, halves, styles)))
    diff = np.abs(h - before)
    return int((diff > 0.05).sum()), float(diff.max()), first, after, creased[0], bent


def _near_roads(shape, cell, roads, halves, rows=None, beyond=0.0):
    """The points within a road's half width + BAND_CELLS cells (+ `beyond` px) of its
    centreline (`rows`: per road, a mask of its ribbon's rows: those rows' middles
    only)"""
    mask = np.zeros(shape, bool)
    n_rows, n_cols = shape
    for k, (road, half) in enumerate(zip(roads, halves)):
        if rows is None:
            x, y, _, _ = sample_road(road, EVEN_STEP)
        else:
            if not rows[k].any():
                continue
            x, y, _, _ = sample_road(road)
            x, y = x[rows[k]], y[rows[k]]
        reach = half + cell * BAND_CELLS + beyond
        x0 = max(0, int((x.min() - reach) // cell))
        x1 = min(n_cols - 1, int((x.max() + reach) // cell) + 1)
        y0 = max(0, int((y.min() - reach) // cell))
        y1 = min(n_rows - 1, int((y.max() + reach) // cell) + 1)
        jj, ii = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        d, _ = cKDTree(np.c_[x, y]).query(np.c_[ii.ravel() * cell, jj.ravel() * cell],
                                          distance_upper_bound=reach)
        mask[jj.ravel()[np.isfinite(d)], ii.ravel()[np.isfinite(d)]] = True
    return mask


def _round_creases(h, cell, roads, halves, styles, frozen, bends, keep=None):
    """The rows still bending over EVEN_CREASE after the cross-sections (a turn
    tighter than the ribbon's half width: its inner side's points on several rows'
    lines, at odds): the ground under them and a row on either side rounded, a
    gaussian of ROUND_SIGMA px over the roads' own ground (their bands: no cliff
    beside them averaged in), ROUND_PASSES times at most; never the frozen points
    (`bends`: the rows' creases, those by a bridge's ramps left out; `keep`:
    even_roads': walls, not the roads' ground: left out of the gaussian too)"""
    band = _near_roads(h.shape, cell, roads, halves)
    if keep is not None:
        band &= ~keep
    weight = ndimage.gaussian_filter(band.astype(float), ROUND_SIGMA / cell)
    for _ in range(ROUND_PASSES):
        bad = [c > EVEN_CREASE for c in bends(ribbon_creases(h, cell, roads, halves,
                                                              styles))]
        if not any(b.any() for b in bad):
            break
        near = _near_roads(h.shape, cell, roads, halves, bad, RIBBON_SAMPLE) & band & \
            ~frozen
        smooth = ndimage.gaussian_filter(np.where(band, h, 0.0), ROUND_SIGMA / cell)
        h[near] = smooth[near] / np.maximum(weight[near], 1e-9)


def _even_road(h, cell, road, half, trail, rx, ry, bad, frozen, target, weight):
    """One road's stretches round its bad rows (`rx`, `ry`, `bad`: its ribbon's rows)
    set to straight cross-sections smooth along it: their heights and weights added to
    `target`, `weight`"""
    rows, cols = h.shape
    x, y, dx, dy = sample_road(road, EVEN_STEP)
    nx, ny = -dy, dx
    # (its dense samples' distance along the road; the bad rows' too)
    arc = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
    rarc = np.r_[0, np.cumsum(np.hypot(np.diff(rx), np.diff(ry)))]
    bad_arc = rarc[bad]
    near = np.abs(arc[:, None] - bad_arc[None, :]).min(1)
    # (1 within EVEN_EASE / 2 of a bad row, down to 0 at EVEN_EASE)
    w_along = np.clip((EVEN_EASE - near) / (EVEN_EASE / 2), 0, 1)
    w_along = w_along * w_along * (3 - 2 * w_along)
    use = w_along > 0
    # The cross-sections: a line fitted over the lane, outliers out
    lane = half - (TRAIL_EDGE if trail else ROAD_EDGE)
    s = np.arange(-lane, lane + 0.01, EVEN_ACROSS)
    g = facets(h, cell, x[:, None] + nx[:, None] * s, y[:, None] + ny[:, None] * s)
    level, slope = _fit(s, g)
    resid = np.abs(g - (level[:, None] + slope[:, None] * s))
    level, slope = _fit(s, g, resid <= EVEN_OUTLIER)
    # (smoothed along: over the whole road, so the stretch joins its ends smoothly)
    sigma = EVEN_SMOOTH / EVEN_STEP
    level = ndimage.gaussian_filter1d(level, sigma, mode="nearest")
    slope = ndimage.gaussian_filter1d(slope, sigma, mode="nearest")
    # The points near the stretch: their nearest sample, their offset across
    reach = half + cell * BAND_CELLS
    idx = np.flatnonzero(use)
    x0 = max(0, int((x[idx].min() - reach) // cell))
    x1 = min(cols - 1, int((x[idx].max() + reach) // cell) + 1)
    y0 = max(0, int((y[idx].min() - reach) // cell))
    y1 = min(rows - 1, int((y[idx].max() + reach) // cell) + 1)
    jj, ii = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    pts = np.c_[ii.ravel() * cell, jj.ravel() * cell].astype(float)
    d, k = cKDTree(np.c_[x, y]).query(pts, distance_upper_bound=reach + EVEN_STEP)
    ok = np.isfinite(d)
    k = np.where(ok, k, 0)
    off = (pts[:, 0] - x[k]) * nx[k] + (pts[:, 1] - y[k]) * ny[k]
    across = np.abs(off)
    # (its own road's band: the facets under the ribbon's edges, their corners up to a
    # cell's diagonal beyond them)
    w_across = (across <= half + cell * BAND_CELLS).astype(float)
    # (the points past the road's ends left out)
    along = (pts[:, 0] - x[k]) * dx[k] + (pts[:, 1] - y[k]) * dy[k]
    inside = ((k > 0) | (along >= -1)) & ((k < len(x) - 1) | (along <= 1))
    w = np.where(ok & inside, w_along[k] * w_across, 0.0)
    fj, fi = jj.ravel(), ii.ravel()
    w = np.where(frozen[fj, fi], 0.0, w)
    z = level[k] + slope[k] * np.clip(off, -half, half)
    pick = w > 0
    np.add.at(target, (fj[pick], fi[pick]), (w * z)[pick])
    np.add.at(weight, (fj[pick], fi[pick]), w[pick])


def _fit(s, g, mask=None):
    """Per row of g (heights at offsets s): the least squares line's level (at s = 0)
    and slope, over the points of `mask`"""
    m = np.ones_like(g, bool) if mask is None else mask
    n = np.maximum(m.sum(1), 1)
    sx = (m * s).sum(1)
    sxx = (m * s * s).sum(1)
    sy = (m * g).sum(1)
    sxy = (m * g * s).sum(1)
    den = n * sxx - sx * sx
    slope = np.where(den > 1e-9, (n * sxy - sx * sy) / np.where(den > 1e-9, den, 1), 0.0)
    level = (sy - slope * sx) / n
    return level, slope
