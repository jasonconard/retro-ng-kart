"""
Gorge rouage's back way in: from the desert road north of the gorge (the oasis of
Saffraya's side), a road south to the foot of the east plateau's stepped flank, a
tunnel climbing up through the plateau, out on its top east of the lacets' head.

    the desert road (JUNCTION, ~89 px) -> south past the oasis of Saffraya (the
    island's road generator: a late road of island1_map.py's ROADS, BACK_ROAD) ->
    FOOT on the bench at the flank's foot (~144 px) -> the low approach, a cutting
    up across the flank's lowest tiers -> the low portal -> the tube, climbing under
    the flank and the plateau -> the high portal in a knoll of rock -> the high
    approach, a cutting up onto the plateau (~270 px)

- One straight axis from FOOT toward TOWARD, one grade (GRADE) from FOOT to the
  plateau: the low approach, the tube and the high approach are a single slope, the
  floor of the tube the approaches' own line (no step, no level stretch at the
  mouths: the engine reads a tunnel's floor on along its grade out of its portals,
  hub-tunnels.ts tunnelFloor). The high approach ends where that line meets the
  plateau (the head: `head`).
- The tube (`tunnels.py`'s kind, not `open`: the plateau over it is driven, a kart is
  on its floor once it has entered by a portal): its portals LOW and HIGH px along
  the axis from FOOT. Over it, the ground at least COVER px above its floor: where the
  relief is lower (the knoll over the high portal, the flank's tiers over the low
  one), it is raised to that, at full height over the tube's band and RAISE_PAD px
  beyond, sloping down RAISE_SIDE px per px round it (a knoll, a spur of rock). The
  portals' faces as tunnels.py's: the ground over them at most HEAD px over the floor
  (the headwall), the strips' facets left out (A_PORTAL).
- The approaches: the ground brought to the line over CUT_HALF px either side of the
  axis, its sides SIDE px per px up or down to the ground beside (a cutting, a fill);
  the road's flag over ROAD_HALF px; their ribbons (island.json's roads) stop
  RIBBON_STOP px before the portals. At FOOT the low approach meets the road from the
  north (laid before: its ground smoothed round the meeting, the cut relaxed into it,
  tunnels.py's way).
- The props: the portals (`tunnel`: the high one Gorge rouage's gear round the mouth,
  GORGE | GEAR; the low one plain, GORGE), the sections (`tunnelsection`: setts,
  sooty lining, a lantern every other one: GORGE | SOOT | LAMP), all leaning with the
  grade (island.ts SLOPED_PROPS: the grade in their hue over the variant's bits); the
  plants and small things on the cuttings and in the strips removed, and wherever the
  ground moved more than MOVED px.
- The route as a road for the signposts (`route`): the crossroads on the desert road
  gets an arrow to « Gorge rouage » (the site `gorge` reached at the head: signposts.py
  `road_places`).

Its footprint (TUNNEL_BAND): the axis and the band of the tube and its portals, for
any later tunnel to keep off (the mine planned from (19 620, 17 242), far west).

island1_map.py's export lays BACK_ROAD with the late roads (after the late circuits),
then calls `lay` after Gorge rouage's own tunnel (its random numbers: SEED + 4000:
which section carries the first lantern); check_island.py calls `check`.
`python tools/hub/gorge_back.py [island dir]` checks an exported island.
"""

import math
import sys

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from tunnels import (A_PORTAL, A_TUNNEL, AIRBORNE, CLEAR, DRIVE_HALF, HEAD, HEAD_HALF,
                     RIBBON_STOP, SECTION, SIDE, STRIP, TUBE_HALF)

#: The road from the desert road north of the gorge (its point on that road, px) to
#: FOOT, through these points (px; a late road of island1_map.py's ROADS, drawn
#: through them without a meander: east of the oasis of Saffraya's pond, round its
#: south shore, along the bench at the flank's foot)
JUNCTION = (21720.0, 15509.0)
FOOT = (21077.0, 16470.0)
BACK_ROAD = [JUNCTION, (21742.0, 15700.0), (21748.0, 15960.0), (21722.0, 16210.0),
             (21660.0, 16352.0), (21540.0, 16384.0), (21400.0, 16372.0),
             (21270.0, 16345.0), (21165.0, 16352.0), (21105.0, 16388.0),
             (21082.0, 16430.0), FOOT]
#: The low approach's foot (px: the road's end, FOOT above), the way up the axis
#: (px: toward)
TOWARD = (21020.0, 17370.0)
#: The grade from FOOT to the plateau (rise per px)
GRADE = 0.14
#: The portals (px along the axis from FOOT)
LOW = 240.0
HIGH = 662.0
#: px: the ground over the tube at least this above its floor (raised to it), at full
#: height this far beyond the tube's band, sloping down this much a px round it
COVER = 60.0
RAISE_PAD = 16.0
RAISE_SIDE = 0.75
#: The approaches' flat core (half, px), the road's flag (half, px), the cut's reach
#: (px from the axis)
CUT_HALF = 40.0
ROAD_HALF = 28.0
REACH = 220.0
#: px past the head the high approach's cut goes on (its sides eased out)
HEAD_PAST = 24.0
#: The meeting with the road at FOOT: the road smoothed within JOIN_ROAD px (each of
#: its points the mean of its points within JOIN_AROUND), the cut relaxed into it
#: within JOIN px (so many passes), never closer to the low portal than KEEP_GRADE px
#: (the kart enters on the grade: hub-tunnels.ts TUNNEL_ENTRY)
JOIN_ROAD = 48.0
JOIN_AROUND = 24.0
JOIN = 96.0
RELAX_PASSES = 300
KEEP_GRADE = 110.0
#: px: a prop where the ground moved more than this removed
MOVED = 3.0
#: The variants (hub-props.ts tunnelParts, tunnelSectionParts): a lantern, Gorge
#: rouage's setts, the gear round the mouth (a portal's), the sooty lining (a
#: section's)
LAMP, GORGE, GEAR, SOOT = 1, 8, 16, 16
#: A sloped prop's code (island.ts SLOPED_PROPS, propSlope): the span of its
#: variants' bits, the grade's zero, the codes a lift, the lift's zero
SLOPE_SPAN = 32
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32
#: The checks: the grade at most, the ground over the tube at least (px), the
#: approaches' ground off their line at most (px), the road's grade at most over
#: ROAD_RUN px, the road's ends this close to FOOT and to the desert road (px)
GRADE_MAX = 0.15
COVER_MIN = 50.0
LINE_TOL = 3.0
ROAD_GRADE_MAX = 0.32
ROAD_RUN = 48.0
ROAD_END = 40.0


def axis():
    """The axis: FOOT (px), its unit vector up toward the plateau"""
    foot = np.array(FOOT, float)
    up = np.array(TOWARD, float) - foot
    return foot, up / np.hypot(*up)


def _height(h, cell, x, y):
    """The ground's height (px) at map px points (bilinear)"""
    return ndimage.map_coordinates(h, [np.atleast_1d(np.asarray(y, float)) / cell,
                                       np.atleast_1d(np.asarray(x, float)) / cell],
                                   order=1, mode="nearest")


def head(h, cell, z_foot):
    """px along the axis from FOOT where the line from FOOT (z_foot) at GRADE meets the
    plateau (the high approach's top)"""
    foot, up = axis()
    d = np.arange(HIGH, HIGH + 800.0, 2.0)
    p = foot + np.outer(d, up)
    above = _height(h, cell, p[:, 0], p[:, 1]) - (z_foot + GRADE * d)
    k = int(np.argmax(above <= 0))
    assert above[k] <= 0, "the line never meets the plateau"
    return float(d[k])


def slope_hue(variant, grade):
    """A sloped prop's hue: its variant, its grade along its model's +y (no lift)"""
    code = SLOPE_ZERO + int(round(grade * 100)) + SLOPE_CODES * LIFT_ZERO
    return variant + SLOPE_SPAN * code


def lay(fin, cell, prop_types, props, a_road, seed, own=None):
    """The tunnel and its approaches (see above) laid into fin (its heights, flags,
    fin["road"], fin["keep"], fin["tunnel"]), BACK_ROAD already laid. Returns (props:
    those on the cuttings or moved ground removed, the portals and sections added;
    the approaches (px polylines: island.json's roads); the tunnel (island.json's
    `tunnels`); the route for the signposts (px polyline: FOOT to the head); the
    head (px)). `own`: the gorge's relief (lay_gorge's points: fin["circuit"] for the
    modules after it, shaped here as the rest)"""
    h = fin["h"]
    rows, cols = h.shape
    foot, up = axis()
    across = np.array([-up[1], up[0]])
    z_foot = float(_height(h, cell, *foot)[0])
    top = head(h, cell, z_foot)
    line = lambda d: z_foot + GRADE * np.asarray(d, float)  # noqa: E731
    # The window round the axis
    ends = np.array([foot - REACH * up, foot + (top + REACH) * up])
    x0, y0 = ends.min(axis=0) - REACH
    x1, y1 = ends.max(axis=0) + REACH
    win = (slice(max(0, int(y0 // cell)), min(rows, int(y1 // cell) + 2)),
           slice(max(0, int(x0 // cell)), min(cols, int(x1 // cell) + 2)))
    jj, ii = np.mgrid[win]
    px, py = ii * cell, jj * cell
    rx, ry = px - foot[0], py - foot[1]
    d = rx * up[0] + ry * up[1]
    s = rx * across[0] + ry * across[1]
    ground = h[win].copy()
    new = ground.copy()
    circuit = fin["circuit"] if own is None else fin["circuit"] & ~own
    fixed = (fin["road"] | fin["water"] | fin["lava"] | circuit |
             fin["bridge"] | fin["sea"])[win]
    # The rock over the tube: COVER px over its floor at least, its skirts round it
    along = np.maximum(0.0, np.maximum(LOW - d, d - HIGH))
    off = np.maximum(0.0, np.abs(s) - (TUBE_HALF + RAISE_PAD))
    need = line(np.clip(d, LOW, HIGH)) + COVER - np.hypot(along, off) * RAISE_SIDE
    raised = ~fixed & (need > new)
    new = np.where(raised, need, new)
    # The approaches: the line over their core, their sides SIDE px per px to the
    # ground beside; outside the portals' faces only, from FOOT to past the head
    outside = ((d <= LOW) | (d >= HIGH)) & (d >= -CUT_HALF) & (d <= top + HEAD_PAST)
    reach = np.where(d < 0, np.hypot(d, s), np.where(d > top, np.hypot(d - top, s),
                                                       np.abs(s)))
    z = line(np.clip(d, 0, top))
    lim = np.maximum(0.0, reach - CUT_HALF) * SIDE
    near = outside & ~fixed & (reach <= REACH)
    new = np.where(near, np.clip(new, z - lim, z + lim), new)
    core = outside & (reach <= ROAD_HALF) & (d >= 0) & (d <= top)
    # The meeting at FOOT: the road smoothed round it, the cut relaxed into it
    road_pts = (fin["road"] & ~fin["bridge"] & ~fin["water"])[win]
    meet = np.hypot(px - foot[0], py - foot[1])
    if road_pts.any():
        pts = np.c_[px[road_pts], py[road_pts]]
        tree = cKDTree(pts)
        road_h = ground[road_pts]
        ease = road_pts & (meet <= JOIN_ROAD)
        around = tree.query_ball_point(np.c_[px[ease], py[ease]], JOIN_AROUND)
        new[ease] = [road_h[k].mean() for k in around]
    relax = near & (meet <= JOIN) & (d <= LOW - KEEP_GRADE)
    grid = new
    for _ in range(RELAX_PASSES):
        pad = np.pad(grid, 1, mode="edge")
        mean = (pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]) / 4
        grid = np.where(relax, mean, grid)
    new = grid
    # The portals' faces: the ground over each at most HEAD px over the floor, rising
    # behind its strip and beyond its headwall SIDE px per px
    before, after, half = STRIP
    for inward, at in ((d - LOW, LOW), (HIGH - d, HIGH)):
        cap = line(at) + HEAD + (np.maximum(0, inward - after) +
                                 np.maximum(0, np.abs(s) - HEAD_HALF)) * SIDE
        face = (inward >= 0) & ~fixed & (new > cap)
        new = np.where(face, cap, new)
    h[win] = new
    moved = np.abs(new - ground)
    fin["road"][win] |= core
    fin["attrs"][win] |= np.where(core, a_road, 0).astype(fin["attrs"].dtype)
    # The tube's points, the portals' strips
    tube = (d >= LOW) & (d <= HIGH) & (np.abs(s) <= TUBE_HALF)
    strip = (np.abs(s) <= half) & (((d >= LOW - before) & (d <= LOW + after)) |
                                   ((d >= HIGH - after) & (d <= HIGH + before)))
    fin["attrs"][win] |= (np.where(tube, A_TUNNEL, 0) |
                          np.where(strip, A_PORTAL, 0)).astype(fin["attrs"].dtype)
    mine = np.zeros((rows, cols), bool)
    mine[win] = tube | strip
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    keep = np.zeros((rows, cols), bool)
    keep[win] = (moved > 0.05) | tube | strip | core
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep

    # The props on the cuttings, in the strips and on moved ground removed
    def cleared(x, y):
        if not (x0 <= x <= x1 and y0 <= y <= y1):
            return False
        r = np.array([x, y], float) - foot
        dd, ss = float(r @ up), float(r @ across)
        if abs(ss) <= half + CLEAR and (LOW - before - CLEAR <= dd <= LOW + after or
                                        HIGH - after <= dd <= HIGH + before + CLEAR):
            return True
        if (dd <= LOW or dd >= HIGH) and -CLEAR <= dd <= top + HEAD_PAST and \
                abs(ss) <= CUT_HALF + CLEAR:
            return True
        j = min(rows - 1, max(0, int(round(y / cell)))) - win[0].start
        i = min(cols - 1, max(0, int(round(x / cell)))) - win[1].start
        return 0 <= j < moved.shape[0] and 0 <= i < moved.shape[1] and moved[j, i] > MOVED

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    # The portals (their front out of the rock), the sections (a lantern every other)
    pa, pb = foot + HIGH * up, foot + LOW * up
    za, zb = float(line(HIGH)), float(line(LOW))
    down = -up
    rot_in = math.degrees(math.atan2(-down[0], -down[1])) % 360
    rot_out = (rot_in + 180) % 360
    portal, section = prop_types.index("tunnel"), prop_types.index("tunnelsection")
    new_props = [
        [portal, int(round(pa[0])), int(round(pa[1])), 100, int(round(rot_out)) % 360,
         slope_hue(GORGE | GEAR, GRADE)],
        [portal, int(round(pb[0])), int(round(pb[1])), 100, int(round(rot_in)) % 360,
         slope_hue(GORGE, -GRADE)]]
    bored = HIGH - LOW
    count = max(2, int(math.ceil(bored / SECTION)))
    first = int(np.random.default_rng(seed).integers(0, 2))
    for k in range(count):
        c = pa + (SECTION / 2 + k * (bored - SECTION) / (count - 1)) * down
        new_props.append([section, int(round(c[0])), int(round(c[1])), 100,
                          int(round(rot_in)) % 360,
                          slope_hue(GORGE | SOOT | (LAMP if k % 2 == first else 0),
                                    -GRADE)])
    # The approaches' ribbons (stopped before the portals), the route
    low = [foot + t * up for t in np.arange(0.0, LOW - RIBBON_STOP, 32.0)] + \
        [foot + (LOW - RIBBON_STOP) * up]
    high = [foot + t * up for t in np.arange(top, HIGH + RIBBON_STOP, -32.0)] + \
        [foot + (HIGH + RIBBON_STOP) * up]
    approaches = [[[int(round(x)), int(round(y))] for x, y in pts] for pts in (low, high)]
    route = [[int(round(x)), int(round(y))] for x, y in
             (foot + t * up for t in np.arange(0.0, top + 1, 32.0))]
    tunnel = {"a": [int(round(pa[0])), int(round(pa[1])), round(za, 1)],
              "b": [int(round(pb[0])), int(round(pb[1])), round(zb, 1)],
              "half": DRIVE_HALF, "width": TUBE_HALF}
    cover = (new - line(np.clip(d, LOW, HIGH)))[tube & ~strip]
    print("gorge back way: the tunnel (%d, %d, %.1f) to (%d, %d, %.1f), %d px at %.1f %% "
          "(ground over it %.0f..%.0f px), the head (%d, %d) %d px up the axis, "
          "%d sections; %d points raised (up to %.0f px), %d cut (down to %.0f px); "
          "%d props removed" % (
              pa[0], pa[1], za, pb[0], pb[1], zb, bored, GRADE * 100, cover.min(),
              cover.max(), *(foot + top * up), top, count, int((new - ground > 0.05).sum()),
              (new - ground).max(), int((ground - new > 0.05).sum()), (ground - new).max(),
              len(props) - len(kept)))
    return kept + new_props, approaches, tunnel, route, [float(v) for v in foot + top * up]


#: A dirt path on the east plateau from the high approach's head (its end on the
#: plateau, ~(21 019, 17 370)) west to the Belvédère des Lacets, then north-west along
#: the rim (60 px off it at least) to the lacets' head, ending at the track's east edge
#: south of its parapet (the gap a kart takes onto the track: px points). A trail's
#: ribbon (trails.py TRAIL_HALF, style "trail"), exported after the approaches (no
#: road's index moves); the ground not cut (the plateau is even there); the plants and
#: stones on it removed
PLATEAU_PATH = [(21019.0, 17370.0), (20960.0, 17392.0), (20900.0, 17392.0),
                (20872.0, 17360.0), (20856.0, 17300.0), (20830.0, 17245.0),
                (20795.0, 17196.0), (20760.0, 17160.0)]
#: px: a plant or stone this close to the path's line removed (its half and a margin)
PATH_CLEAR = 22.0


def plateau_path(props, prop_types):
    """The path on the plateau (PLATEAU_PATH): (props: the plants and stones on it
    removed; its points, px, every 16 px or so)"""
    from gorge_works import NATURAL
    pts = np.asarray(PLATEAU_PATH, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    u = np.append(np.arange(0, s[-1], 16.0), s[-1])
    line = np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])]
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    tree = cKDTree(line)
    kept = [p for p in props if p[0] not in natural or
            tree.query([p[1], p[2]])[0] > PATH_CLEAR]
    print("gorge plateau path: %d px, %d plants and stones removed" % (
        s[-1], len(props) - len(kept)))
    return kept, [[int(round(x)), int(round(y))] for x, y in line]


#: The tunnel's footprint for any later tunnel to keep off: its axis (px, from FOOT
#: up), its portals along it (px), the band (px half: the portals' strips' width)
TUNNEL_BAND = {"foot": FOOT, "toward": TOWARD, "from": LOW - STRIP[0], "to": HIGH + STRIP[0],
               "half": STRIP[2]}


def _polyline_len(pts):
    pts = np.asarray(pts, float)
    return float(np.hypot(*np.diff(pts, axis=0).T).sum())


def check(info, h, attrs, props, types, cell):
    """An exported island's back way in: (problems, report). The tunnel there (its
    portals on the axis, LOW and HIGH px up it), its grade, the ground over its tube,
    its mouths and approaches on its line; the road from the desert road to FOOT, its
    grade, joined at both ends; no other tunnel's band across its own"""
    problems = []
    foot, up = axis()
    tunnels = info.get("tunnels", [])
    mine = [t for t in tunnels if np.hypot(t["a"][0] - (foot + HIGH * up)[0],
                                           t["a"][1] - (foot + HIGH * up)[1]) < 4 and
            np.hypot(t["b"][0] - (foot + LOW * up)[0], t["b"][1] - (foot + LOW * up)[1]) < 4]
    if len(mine) != 1:
        return ["gorge back way: its tunnel not found"], {}
    t = mine[0]
    (ax, ay, az), (bx, by, bz) = t["a"], t["b"]
    length = math.hypot(bx - ax, by - ay)
    grade = (az - bz) / length
    if grade > GRADE_MAX or grade < 0:
        problems.append("gorge back way: the tunnel's grade %.1f %%" % (grade * 100))
    # (the ground over the tube, its portals' strips aside)
    dd = np.arange(LOW + STRIP[1], HIGH - STRIP[1], 8.0)
    ss = np.linspace(-TUBE_HALF, TUBE_HALF, 9)
    D, S = np.meshgrid(dd, ss)
    across = np.array([-up[1], up[0]])
    X = foot[0] + D * up[0] + S * across[0]
    Y = foot[1] + D * up[1] + S * across[1]
    floor = bz + (D - LOW) * grade
    cover = _height(h, cell, X.ravel(), Y.ravel()) - floor.ravel()
    if cover.min() < COVER_MIN:
        problems.append("gorge back way: the ground %.0f px over its tube at least" %
                        cover.min())
    # (the approaches' ground on the tube's line: the kart enters on its grade; from
    # FOOT's meeting to the low portal, from the high portal to the head)
    z_foot = bz - LOW * grade
    # (the head: where the line rises over the plateau beside the cutting's end)
    dd = np.arange(HIGH, HIGH + 800.0, 8.0)
    p = foot + np.outer(dd, up)
    under = _height(h, cell, p[:, 0], p[:, 1]) - (z_foot + grade * dd) < -LINE_TOL
    top = float(dd[int(np.argmax(under))]) if under.any() else HIGH
    off = 0.0
    # (a cell off each face: the face cell itself is the capped rock's edge, bilinear)
    for d0, d1 in ((JOIN, LOW - cell), (HIGH + cell, top - 8.0)):
        dd = np.arange(d0, d1, 8.0)
        for s0 in (-ROAD_HALF, 0.0, ROAD_HALF):
            p = foot + np.outer(dd, up) + s0 * across
            off = max(off, float(np.abs(_height(h, cell, p[:, 0], p[:, 1]) -
                                        (z_foot + grade * dd)).max()))
    if off > LINE_TOL:
        problems.append("gorge back way: its approaches %.1f px off the tube's line" % off)
    # (its portals, their sections)
    kinds = [types[p[0]] if 0 <= p[0] < len(types) else "" for p in props]
    portals = sum(1 for p, k in zip(props, kinds) if k == "tunnel" and
                  min(math.hypot(p[1] - ax, p[2] - ay), math.hypot(p[1] - bx, p[2] - by)) < 2)
    if portals != 2:
        problems.append("gorge back way: %d portals" % portals)
    # (no other tunnel's band across its own)
    for other in tunnels:
        if other is t:
            continue
        a, b = np.array(other["a"][:2], float), np.array(other["b"][:2], float)
        q = a + np.outer(np.linspace(0, 1, 64), b - a)
        r = q - foot
        dq, sq = r @ up, r @ across
        if ((dq >= TUNNEL_BAND["from"] - other["width"]) &
                (dq <= TUNNEL_BAND["to"] + other["width"]) &
                (np.abs(sq) <= TUNNEL_BAND["half"] + other["width"])).any():
            problems.append("gorge back way: the tunnel (%d, %d)-(%d, %d) across its own" %
                            (*a, *b))
    # The road from the desert road: an island road from near JUNCTION to near FOOT
    roads = info.get("roads", [])
    road = None
    for pts in roads:
        e0, e1 = np.array(pts[0], float), np.array(pts[-1], float)
        for a, b in ((e0, e1), (e1, e0)):
            if np.hypot(*(a - JUNCTION)) < ROAD_END and np.hypot(*(b - foot)) < ROAD_END:
                road = np.asarray(pts, float) if a is e0 else np.asarray(pts[::-1], float)
    road_report = "none"
    if road is None:
        problems.append("gorge back way: no road from (%d, %d) to (%d, %d)" % (
            *JUNCTION, *foot))
    else:
        seg = np.hypot(*np.diff(road, axis=0).T)
        s_along = np.concatenate([[0], np.cumsum(seg)])
        u = np.arange(0, s_along[-1], 8.0)
        p = np.c_[np.interp(u, s_along, road[:, 0]), np.interp(u, s_along, road[:, 1])]
        z = _height(h, cell, p[:, 0], p[:, 1])
        k = int(ROAD_RUN / 8)
        steep = float(np.abs(z[k:] - z[:-k]).max() / ROAD_RUN) if len(z) > k else 0.0
        if steep > ROAD_GRADE_MAX:
            problems.append("gorge back way: its road %.0f %% steep" % (steep * 100))
        water = (attrs & 0x10) > 0
        jw = np.clip(np.round(p[:, 1] / cell).astype(int), 0, h.shape[0] - 1)
        iw = np.clip(np.round(p[:, 0] / cell).astype(int), 0, h.shape[1] - 1)
        if water[jw, iw].any():
            problems.append("gorge back way: its road over the water")
        # (its start on the desert road: another road's centreline within its half)
        others = [np.asarray(r, float) for r in roads if r is not None and
                  not (len(r) == len(road) and np.allclose(np.asarray(r, float), road))]
        near = min((float(np.hypot(*(o - road[0]).T).min()) for o in others
                    if len(o) > 1 and _polyline_len(o) > 1000), default=math.inf)
        if near > 40:
            problems.append("gorge back way: its road %.0f px off the desert road" % near)
        road_report = "%d px, %.0f %% at most, %.0f..%.0f px high" % (
            s_along[-1], steep * 100, z.min(), z.max())
    report = {"back way": "tunnel (%d, %d, %.1f)-(%d, %d, %.1f) %d px at %.1f %%, ground "
                          "%.0f px over it at least, approaches %.1f px off its line; "
                          "road %s" % (ax, ay, az, bx, by, bz, length, grade * 100,
                                        cover.min(), off, road_report)}
    return problems, report


def main():
    sys.path.insert(0, "tools/hub")
    from check_island import load
    out = sys.argv[1] if len(sys.argv) > 1 else "src/assets/hub/island1"
    info, h, attrs, _, props = load(out)
    problems, report = check(info, np.asarray(h, float), np.asarray(attrs), props,
                             info["propTypes"], info["cell"])
    for k, v in report.items():
        print("%s: %s" % (k, v))
    for p in problems:
        print("PROBLEM: " + p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
