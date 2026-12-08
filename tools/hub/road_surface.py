"""
The roads' surface as the kart sees it: their ribbons (chunks.ts `ribbons`) over the
ground the kart drives on (island.ts heightAt, the facets).

The engine draws each road (the island's roads, the circuits' tracks, the trails, the
tunnel's approaches: island.json `roads`, `roadHalves`, `roadStyles`) as a ribbon: a
row of 5 points across every RIBBON_SAMPLE px along it (its edges, its rims' inner
side, its middle), each on the ground, raised as much as the ground bulges over the
straight line between two of them (RIBBON_BULGE), lifted ROAD_LIFT. The kart rolls on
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
- `even_roads` (island1_map.py's export, last of the relief's steps): where a road's
  gap goes over EVEN_TOL, its ground across the ribbon (and a cell beyond its edges)
  set to a straight cross-section, smooth along the road (its middle's height and its
  slope across fitted every EVEN_STEP px, outliers out, then smoothed along), eased
  in over EVEN_EASE px along the road; never the water, the lava, the bridges and
  their ramps, the tunnels' tubes and portals, the ground round KEEP_PROPS.
  Repeated (a junction's two roads) until no gap is left or EVEN_PASSES. No random
  numbers.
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
#: At most this many passes (the gaps measured again after each: two roads meeting)
EVEN_PASSES = 10
#: A bridge's ramps kept as they are this far (px) from its deck
BRIDGE_KEEP = 40.0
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
    rim = TRAIL_EDGE if trail else ROAD_EDGE
    return np.array([-half, -half + rim, 0.0, half - rim, half])


def _ribbon(h, cell, road, half, trail):
    """A road's ribbon as the engine draws it (chunks.ts): its rows' middles (x, y),
    their 5 points across (px, py), the ground under them and each point's raise over
    it (its bulges', without the lift)"""
    x, y, dx, dy = sample_road(road)
    offs = _offsets(half, trail)
    nx, ny = -dy, dx
    px = x[:, None] + nx[:, None] * offs
    py = y[:, None] + ny[:, None] * offs
    g = facets(h, cell, px, py)
    # (the ribbon's points: on the ground, raised as much as it bulges between two)
    bulge = np.zeros((len(x), len(offs) - 1))
    for s in range(len(offs) - 1):
        for share in RIBBON_BULGE:
            o = offs[s] + (offs[s + 1] - offs[s]) * share
            line = g[:, s] + (g[:, s + 1] - g[:, s]) * share
            bulge[:, s] = np.maximum(bulge[:, s], facets(
                h, cell, x + nx * o, y + ny * o) - line)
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
        # (each quad's two triangles' upward normals: (p00, p10, p11), (p00, p11, p01))
        normals = np.zeros((len(x) - 1, strips, 2, 3))
        for s in range(strips):
            p00, p01, p10, p11 = p[:-1, s], p[:-1, s + 1], p[1:, s], p[1:, s + 1]
            for t, (u, v, w) in enumerate(((p00, p10, p11), (p00, p11, p01))):
                n = np.cross(v - u, w - u)
                n = n * np.where(n[:, 2:3] < 0, -1.0, 1.0)
                normals[:, s, t] = n / np.maximum(np.linalg.norm(n, axis=1,
                                                                 keepdims=True), 1e-9)

        def bend(a, b):
            return np.degrees(np.arccos(np.clip((a * b).sum(-1), -1.0, 1.0)))

        for s in range(strips):
            # (its own diagonal; the next quad along, the row between: the first
            # triangle's (p10, p11), the next quad's second's (p00, p01); the next
            # strip across, their side between: the second triangle's (p01, p11), the
            # next strip's first one's (p00, p10))
            for c, rows in ((bend(normals[:, s, 0], normals[:, s, 1]), (0, 1)),
                            (bend(normals[:-1, s, 0], normals[1:, s, 1]), (1, 1)),
                            (bend(normals[:, s, 1], normals[:, s + 1, 0])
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


def even_roads(h, attrs, cell, roads, halves, styles, props=(), prop_types=()):
    """The roads' ground made smooth where their ribbons leave a gap over EVEN_TOL
    (see above): `h` (px) changed; `attrs`: the points' flags; returns (points moved,
    the most moved px, the worst gap before, after)"""
    frozen = frozen_points(attrs, cell)
    skip = frozen_rows(frozen, cell)
    frozen = frozen | kept_points(h.shape, cell, props, prop_types)

    before = h.copy()
    first = None
    for _ in range(EVEN_PASSES):
        gaps = ribbon_gaps(h, cell, roads, halves, styles, skip)
        worst = max(float(np.abs(g).max()) for _, _, g in gaps if len(g))
        first = worst if first is None else first
        if worst <= EVEN_TOL:
            break
        target = np.zeros(h.shape)
        weight = np.zeros(h.shape)
        for road, half, style, (x, y, gap) in zip(roads, halves, styles, gaps):
            bad = np.abs(gap) > EVEN_TOL
            if not bad.any():
                continue
            _even_road(h, cell, road, half, style == "trail", x, y, bad, frozen,
                       target, weight)
        moved = weight > 0
        h[moved] = h[moved] + (target[moved] / weight[moved] - h[moved]) * \
            np.minimum(weight[moved], 1.0)
    gaps = ribbon_gaps(h, cell, roads, halves, styles, skip)
    after = max(float(np.abs(g).max()) for _, _, g in gaps if len(g))
    diff = np.abs(h - before)
    return int((diff > 0.05).sum()), float(diff.max()), first, after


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
    reach = half + cell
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
    # (its own road's band: a cell beyond the ribbon's edges, the facets under them)
    w_across = (across <= half + cell).astype(float)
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
