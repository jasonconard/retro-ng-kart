"""
The tunnel under Frost Peak's pass: the road to Patinoire Glacier climbs over the pass
(~580 px); a straight tunnel bored through the high shoulder south of it joins the
valley west of the pass to the rink's road on the other side, level all the way.

The island's relief is a height field (one height per point: no overhang), so the
tunnel is a floor of its own under the ground, as the bridges' decks are a height of
their own over the water:

- its axis (straight, from portal to portal) and its floor (level: the height of the
  road it joins east) are exported in island.json's "tunnels" ([{a: [x, y, z], b: [x,
  y, z], half, width}], map px): the engine (hub-tunnels.ts) drives the kart on that
  floor once it has entered by a portal (the ground above stays drawn and solid for a
  kart on top), its walls stopping it, the camera kept inside;
- the approaches: an open cut from the roads to each portal (the ground cut down or
  filled to the approach's profile over its width, its sides sloping SIDE px per px up
  or down to the ground beside), road points (the road bit), exported as roads after
  the trails (their ribbons, hub-junctions.ts finds where they meet the roads); the
  west one leaves the pass road in the valley and turns into the axis, the east one
  is the axis' end on the rink's road; where each meets its road (on a slope), the
  road smoothed round the meeting and the cut relaxed into it (JOIN: no crease), the
  level stretch out of the portal (MOUTH_LEVEL) kept;
- the portals: where the ground over the tube's whole width rises COVER px above the
  floor; the cut stops at the portal's face (the ground beyond untouched), the facets
  between the floor of the cut and the slope above it (they would fill the portal's
  mouth) left out: the points of that strip get the PORTAL bit (2), the engine's
  chunks drop the facets whose three points have it; the portal's model (masonry:
  its headwall, wing walls, an apron in front, a hood behind) hides the strip;
- the tube: its points get the TUNNEL bit (1) (check_island.py: the ground over them
  COVER px above the floor at least); sections of a low-poly tube (`tunnelsection`,
  SECTION px long, stretched to fit by their scale: floor, walls, vault, lamps
  glowing every other one) laid along the axis on the floor (the engine stands the
  tunnel's props on the floor, not the ground: island.ts `propGround`);
- the plants and small things on the cut and in the portals' strips removed; the cut,
  the tube's band and the strips kept as they are by the softened steps (fin["keep"]).

island1_map.py's export calls lay_tunnel after the hill landmarks, before the steps are
softened and the footings laid (every other site, road, trail and prop stays where it
was); its own random numbers (SEED + 2051: which sections carry the lamps first).
"""

import math

import numpy as np
from scipy.spatial import cKDTree

#: The route (map px): the pass road left near WEST, down the valley's east side by
#: VIA into the tunnel's axis at AXIS_WEST, the axis on to the rink's road met near EAST
WEST = (17700, 5150)
VIA = (17770, 5440)
AXIS_WEST = (17900, 5700)
EAST = (19040, 5790)
#: px: the approach runs straight along the axis this far before AXIS_WEST
#: The kart's lane in the tube (half, px: walls beyond), the tube's band (half, px: the
#: floor under the camera, the TUNNEL points)
DRIVE_HALF = 30
TUBE_HALF = 48
#: px: the ground over the tube at least this above its floor (its vault's top ~47)
COVER = 56
#: The approaches: their flat core (half, px), their sides' slope (px per px), the
#: band cut at most (px from the centreline), the approach's grade at most
CUT_HALF = 40
SIDE = 1.3
REACH = 180
GRADE = 0.12
STRAIGHT = 120
#: The road bit over this half width (px) of an approach (the roads' 26)
ROAD_HALF = 28
#: The junctions: the road met smoothed within this (px) of their meeting (each of its
#: points the mean of its points this close, px); the cut relaxed into it within this
#: (px), so many passes
JOIN_ROAD = 48
JOIN_AROUND = 24
JOIN = 96
RELAX_PASSES = 300
#: px out of a portal (along the axis) the approach stays level with the floor (the
#: floor is read there: hub-tunnels.ts TUNNEL_APRON; check_island.py MOUTH_ALONG)
MOUTH_LEVEL = 48
#: The portal's strip (px along the axis: before, after the portal's face; half
#: width): its facets dropped (the model hides it)
STRIP = (24, 26, 56)
#: The portal's face: the ground over it at most this above the floor (px: its
#: headwall's top) over this half width (px: its headwall's)
HEAD = 64
HEAD_HALF = 75
#: The approaches' ribbons stop this far (px) before the portal's face (the apron)
RIBBON_STOP = 26
#: A section of the tube (px, the model's 32 units drawn x1.5)
SECTION = 48
#: The props removed: this far (px) beyond the cut's core, in the strips
CLEAR = 12
#: Props never removed (the birds fly over)
AIRBORNE = ("birds", "butterflies")
#: Flags: the tube's points, the portals' strips (bits 0..3 of the flags byte)
A_TUNNEL, A_PORTAL = 1, 2


def _densify(points, step=8.0):
    pts = np.asarray(points, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    u = np.arange(0, s[-1] + 1e-6, step)
    return np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])], u


def _nearest_on(roads, p):
    """The nearest point to p on the roads (px polylines): (road, point, unit tangent)"""
    best = None
    for r, road in enumerate(roads):
        pts, _ = _densify(road, 4.0)
        d = np.hypot(pts[:, 0] - p[0], pts[:, 1] - p[1])
        k = int(d.argmin())
        if best is None or d[k] < best[0]:
            a, b = pts[max(0, k - 2)], pts[min(len(pts) - 1, k + 2)]
            tan = (b - a) / max(1e-9, np.hypot(*(b - a)))
            best = (d[k], r, pts[k], tan)
    return best[1], best[2], best[3]


def _chaikin(points, passes=4):
    """A polyline's corners cut (its ends kept)"""
    pts = np.asarray(points, float)
    for _ in range(passes):
        q = 0.75 * pts[:-1] + 0.25 * pts[1:]
        r = 0.25 * pts[:-1] + 0.75 * pts[1:]
        pts = np.r_[pts[:1], np.c_[q, r].reshape(-1, 2), pts[-1:]]
    return pts


def _height(fin, cell, x, y):
    """The ground's height (px) at map px points (bilinear)"""
    h = fin["h"]
    gx = np.clip(np.asarray(x, float) / cell, 0, h.shape[1] - 1.001)
    gy = np.clip(np.asarray(y, float) / cell, 0, h.shape[0] - 1.001)
    i, j = gx.astype(int), gy.astype(int)
    fx, fy = gx - i, gy - j
    return (h[j, i] * (1 - fx) * (1 - fy) + h[j, i + 1] * fx * (1 - fy) +
            h[j + 1, i] * (1 - fx) * fy + h[j + 1, i + 1] * fx * fy)


def _profile(ground, u, z0, z1):
    """An approach's profile from z0 to z1 along u (px): the ground smoothed, kept
    within GRADE of both ends"""
    k = np.exp(-0.5 * (np.arange(-12, 13) * 8.0 / 48) ** 2)
    pad = np.r_[np.full(12, ground[0]), ground, np.full(12, ground[-1])]
    smooth = np.convolve(pad, k / k.sum(), mode="valid")
    span = u[-1]
    upper = np.minimum(z0 + GRADE * u, z1 + GRADE * (span - u))
    lower = np.maximum(z0 - GRADE * u, z1 - GRADE * (span - u))
    return np.clip(smooth, lower, upper)


def lay_tunnel(fin, cell, prop_types, props, roads, a_road, seed):
    """The tunnel (see above): fin's heights, flags (fin["road"], fin["attrs"]: the
    road bit, A_TUNNEL, A_PORTAL), fin["keep"] changed; returns (props: the plants on
    the cut removed, the portals and sections added; the approaches (px polylines,
    island.json roads); the tunnels (island.json "tunnels")). `roads`: the roads (px
    polylines), `a_road`: the road bit"""
    h = fin["h"]
    rows, cols = h.shape
    # The junctions on the roads, the axis
    _, jw, _ = _nearest_on(roads, WEST)
    _, je, _ = _nearest_on(roads, EAST)
    start = np.array(AXIS_WEST, float)
    axis = je - start
    length = float(np.hypot(*axis))
    u = axis / length
    n = np.array([-u[1], u[0]])
    floor = float(_height(fin, cell, je[0], je[1]))
    # The portals: where the ground over the tube's whole width rises COVER px above
    # the floor (the bored stretch in one piece)
    t = np.arange(0, length + 1, 8.0)
    cover = np.full(len(t), np.inf)
    for s in np.linspace(-TUBE_HALF, TUBE_HALF, 7):
        p = start + np.outer(t, u) + s * n
        cover = np.minimum(cover, _height(fin, cell, p[:, 0], p[:, 1]) - floor)
    deep = np.flatnonzero(cover >= COVER)
    assert len(deep), "no ground over the tunnel"
    k0, k1 = deep[0], deep[-1]
    assert (cover[k0:k1 + 1] >= COVER).all(), "the tunnel's ground is not in one piece"
    ta, tb = float(t[k0]), float(t[k1])
    pa, pb = start + ta * u, start + tb * u
    # The approaches: west, the valley's curve from the road into the axis, then the
    # axis up to the portal; east, the axis from the portal to the road
    curve = _chaikin([jw, VIA, start - STRAIGHT * u, start])
    west, wu = _densify(np.r_[curve, [pa + 2 * u]], 8.0)
    east, eu = _densify([pb - 2 * u, je], 8.0)
    on_axis_w = np.dot(west - start, u) >= -1e-6
    z_w = _profile(_height(fin, cell, west[:, 0], west[:, 1]), wu,
                   float(_height(fin, cell, jw[0], jw[1])), floor)
    # (the axis' stretch level with the floor: the kart enters on it)
    first = int(np.argmax(on_axis_w))
    z_w[first:] = floor
    ramp = max(0, first - int(STRAIGHT / 8))
    z_w[ramp:first] = np.linspace(z_w[ramp], floor, first - ramp + 1)[:-1]
    z_e = np.full(len(east), floor)
    # The cut: each point near an approach brought to its profile (the core) or within
    # SIDE px per px of it (the sides), not beyond the portal's face; never the roads,
    # the water, the circuits
    jj, ii = np.mgrid[0:rows, 0:cols]
    x0, x1 = min(west[:, 0].min(), east[:, 0].min()) - REACH, \
        max(west[:, 0].max(), east[:, 0].max()) + REACH
    y0, y1 = min(west[:, 1].min(), east[:, 1].min()) - REACH, \
        max(west[:, 1].max(), east[:, 1].max()) + REACH
    win = (slice(max(0, int(y0 // cell)), min(rows, int(y1 // cell) + 2)),
           slice(max(0, int(x0 // cell)), min(cols, int(x1 // cell) + 2)))
    px, py = ii[win] * cell, jj[win] * cell
    pts = np.c_[px.ravel(), py.ravel()]
    rel = pts - start
    ta_pt = rel[:, 0] * u[0] + rel[:, 1] * u[1]
    s_pt = rel[:, 0] * n[0] + rel[:, 1] * n[1]
    fixed = (fin["road"] | fin["water"] | fin["lava"] | fin["circuit"] |
             fin["bridge"] | fin["sea"])[win].ravel()
    hw = h[win].ravel().copy()
    new = hw.copy()
    cut = np.zeros(len(pts), bool)
    core = np.zeros(len(pts), bool)
    reached = np.zeros(len(pts), bool)
    # (not beyond the junctions: the points nearest the road's end of an approach)
    for route, prof, keep, end in ((west, z_w, ta_pt <= ta + 2, 0),
                                   (east, z_e, ta_pt >= tb - 2, len(east) - 1)):
        d, k = cKDTree(route).query(pts, distance_upper_bound=REACH)
        kk = np.minimum(k, len(route) - 1)
        near = np.isfinite(d) & keep & ~fixed & (kk != end)
        z = prof[kk]
        lim = np.maximum(0.0, d - CUT_HALF) * SIDE
        moved = np.clip(new - z, -lim, lim) + z
        new = np.where(near, moved, new)
        cut |= near & (np.abs(moved - hw) > 0.05)
        core |= near & (d <= ROAD_HALF)
        reached |= near
    # The junctions: a road on a slope met by a level cut made a crease there (a kart
    # on it half sunk under the ground beside it, the ribbons over it). The road met
    # smoothed round the meeting (each of its points there the mean of its points
    # around: a bump of its shoulder left a steep slope beside the approach's end)
    others = (fin["road"] & ~fin["bridge"] & ~fin["water"])[win].ravel()
    if others.any():
        road_tree = cKDTree(pts[others])
        road_h = hw[others]
        for junction in (jw, je):
            meet = np.hypot(*(pts - junction).T)
            ease = others & (meet <= JOIN_ROAD)
            around = road_tree.query_ball_point(pts[ease], JOIN_AROUND)
            new[ease] = [road_h[k].mean() for k in around]
            cut |= ease
    # (the cut near each junction relaxed between the road and the rest of the cut, both
    # kept: each point the mean of its four neighbours until it settles, a smooth
    # twist from the approach's profile to the road's slope; never the level stretch
    # out of a portal: the kart enters there)
    out = np.maximum(ta - ta_pt, ta_pt - tb)
    relax = np.zeros(len(pts), bool)
    for junction in (jw, je):
        relax |= reached & ~fixed & (out > MOUTH_LEVEL) & \
            (np.hypot(*(pts - junction).T) <= JOIN)
    grid = new.reshape(px.shape)
    zone = relax.reshape(px.shape)
    for _ in range(RELAX_PASSES):
        pad = np.pad(grid, 1, mode="edge")
        mean = (pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]) / 4
        grid = np.where(zone, mean, grid)
    new = grid.ravel()
    cut |= relax
    # The portals' faces: the ground over each portal brought down to its headwall's
    # top (HEAD px over the floor), rising behind its strip and beyond its sides
    # SIDE px per px into the mountain (its hood flush with the ground behind it)
    for inward in (ta_pt - ta, tb - ta_pt):
        cap = floor + HEAD + (np.maximum(0, inward - STRIP[1]) +
                              np.maximum(0, np.abs(s_pt) - HEAD_HALF)) * SIDE
        face = (inward >= 0) & ~fixed & (new > cap)
        new = np.where(face, cap, new)
        cut |= face
    h[win] = new.reshape(px.shape)
    road_pts = core.reshape(px.shape)
    fin["road"][win] |= road_pts
    fin["attrs"][win] |= np.where(road_pts, a_road, 0).astype(np.uint8)
    # The tube's points, the portals' strips
    tube = (ta_pt >= ta) & (ta_pt <= tb) & (np.abs(s_pt) <= TUBE_HALF)
    before, after, half = STRIP
    strip = (np.abs(s_pt) <= half) & (
        ((ta_pt >= ta - before) & (ta_pt <= ta + after)) |
        ((ta_pt >= tb - after) & (ta_pt <= tb + before)))
    flags = np.where(tube, A_TUNNEL, 0) | np.where(strip, A_PORTAL, 0)
    fin["attrs"][win] |= flags.reshape(px.shape).astype(np.uint8)
    tunnel_pts = np.zeros(h.shape, bool)
    tunnel_pts[win] = (tube | strip).reshape(px.shape)
    keep = np.zeros(h.shape, bool)
    keep[win] = (cut | tube | strip | core).reshape(px.shape)
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    fin["tunnel"] = tunnel_pts

    # The props on the cut and in the strips removed
    def cleared(x, y):
        if not (x0 <= x <= x1 and y0 <= y <= y1):
            return False
        r = np.array([x, y], float) - start
        tt, ss = r @ u, r @ n
        if abs(ss) <= half + CLEAR and (ta - before - CLEAR <= tt <= ta + after or
                                        tb - after <= tt <= tb + before + CLEAR):
            return True
        for route in (west, east):
            if np.hypot(route[:, 0] - x, route[:, 1] - y).min() <= CUT_HALF + CLEAR and \
                    ((route is west and tt <= ta + 2) or (route is east and tt >= tb - 2)):
                return True
        return False

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    removed = len(props) - len(kept)
    # The portals (their front facing out of the mountain), the tube's sections
    rot_in = math.degrees(math.atan2(-u[0], -u[1])) % 360
    rot_out = (rot_in + 180) % 360
    new_props = [[prop_types.index("tunnel"), int(round(pa[0])), int(round(pa[1])), 100,
                  int(round(rot_out)) % 360],
                 [prop_types.index("tunnel"), int(round(pb[0])), int(round(pb[1])), 100,
                  int(round(rot_in)) % 360]]
    count = max(1, int(math.ceil((tb - ta) / SECTION)))
    step = (tb - ta) / count
    rng = np.random.default_rng(seed)
    first_lamp = int(rng.integers(0, 2))
    for k in range(count):
        c = pa + (k + 0.5) * step * u
        new_props.append([prop_types.index("tunnelsection"), int(round(c[0])),
                          int(round(c[1])), int(round(100 * step / SECTION)),
                          int(round(rot_in)) % 360, 1 if k % 2 == first_lamp else 0])
    stop_w = int(np.searchsorted(wu, wu[-1] - RIBBON_STOP - 2))
    approaches = [[[int(round(x)), int(round(y))] for x, y in west[:stop_w + 1:4]] +
                  [[int(round(x)), int(round(y))] for x, y in west[stop_w:stop_w + 1]],
                  [[int(round(x)), int(round(y))] for x, y in
                   _densify([pb + RIBBON_STOP * u, je], 32.0)[0]] +
                  [[int(round(je[0])), int(round(je[1]))]]]
    tunnels = [{"a": [int(round(pa[0])), int(round(pa[1])), round(floor, 1)],
                "b": [int(round(pb[0])), int(round(pb[1])), round(floor, 1)],
                "half": DRIVE_HALF, "width": TUBE_HALF}]
    print("tunnel: (%d, %d) to (%d, %d), %d px bored at %.0f px (ground over it %.0f.."
          "%.0f px), approaches %d + %d px, %d sections, %d points cut (up to %.0f px), "
          "%d props removed" % (
              pa[0], pa[1], pb[0], pb[1], tb - ta, floor, cover[k0:k1 + 1].min(),
              cover[k0:k1 + 1].max(), wu[-1], eu[-1], count, cut.sum(),
              np.abs(new - hw).max(), removed))
    return kept + new_props, approaches, tunnels
