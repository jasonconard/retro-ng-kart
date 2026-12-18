"""
Gorge rouage, step 4: the track of « Cité rouage » laid on the canyon and driven in a
stroll, all of it but the climb up the west wall (step 5). The plan's lap
(docs/nuit/gorge-rouage/releve.md, trace.png) fitted to the relief as laid (gorge.py)
and to the decks (decks.py), clockwise on the map, the start heading west:

    the grid's straight on the low terrace -> the stone bridge over the river -> the
    west wall's foot | (the wall: step 5) | the wall's top -> the west plateau's
    cornice north -> the north-west viaduct -> the tunnel through the massif -> the
    north-east viaduct -> the lacets' head -> the lacets -> the great south-east bend
    -> the grid

- On the ground (PIECES): the road's flag over HALF px either side of each piece's
  centre line (control points rounded by a radius, decks.py centre_line), its bed (the
  ground brought to the piece's own smooth profile across its width and eased into the
  relief beside it: a few px at most, never a cliff's point), its ribbon (island.json's
  roads, 52 px half) and its stone (`decal`: grey-brown setts in a jittered grid, a
  border of dressed stones, red and white kerbs in the bends, the start line's
  chequers and the grid's eight boxes; drawn here by position, no race map), one decal
  of DECAL_TEXELS texels over the circuit's square (a texel a px), read `smooth`.
- On the decks (decks.py DECKS): the stone bridge `gorge-pont`, the north-west viaduct
  `gorge-viaduc-no` (iron and wood), `gorge-viaduc-ne` and `gorge-lacets` of step 3; a
  piece ends where a deck begins, at the ground's height (the decks' ends are the
  ground's).
- The tunnel through the central massif (`lay_tunnel`, as Valhalla's lap's,
  valhalla_detour.py): level at FLOOR px, between the massif's two sheer faces (its
  portals against the rock, the rock's facets behind them left out: tunnels.py's
  flags), `open` (nothing drives on the massif: the race's karts will be on its floor
  as the player's); the west portal a great stone and brass gear round the mouth
  (`tunnel`, variant GORGE | GEAR), the east one plain (GORGE); its sections at their
  own size (`tunnelsection`, GORGE: setts on the floor), a lantern every other one.
- The wall is not laid: the track stops at its foot (WALL_FOOT) and starts again at
  its top (WALL_TOP). The way up is the wall (gorge_wall.py, step 5) or the lacets;
  the provisional ramp on the plateau's west flank and its stakes are gone (step 7).
- Low stone walls (the mountain roads' `parapet`) where a fall would be a long way
  back: inside the bend at the wall's top, and before the lacets' head.

island1_map.py's export: `lay_gorge_track` (the bed and the flags, after the gorge's
late roads), `lay_tunnel` (after Valhalla's passages), `decal` (with the circuits'),
then decks.py lays the decks on the heights as written. check_island.py runs `check`.
Its random numbers: SEED + 3200 (the setts' sites and shades).

`python tools/hub/gorge_track.py [island dir] [--views DIR]` checks an exported
island's track and draws etape4-dessus.png (the track as laid on the relief) and
etape4-profil.png (the lap's long section).
"""

import math
import os
import sys

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from boost_pads import height_at
from decks import _along, _frame, centre_line, radius_at
from tunnels import (A_PORTAL, A_TUNNEL, AIRBORNE, CLEAR, DRIVE_HALF, RIBBON_STOP,
                     SECTION, STRIP, TUBE_HALF)

#: Half the track's width (px)
HALF = 52.0
#: The circuit's square (gorge.py SQUARE): the decal's
SQUARE = (19008, 16768, 1792)
#: The tunnel's portals (px: its axis from west to east), its floor's height (px)
TUNNEL = ((19762.0, 17001.0), (20014.0, 17001.0))
FLOOR = 270.0
#: The west wall's foot and top, where the track stops and starts again (px)
WALL_FOOT = (19292.0, 18327.0)
WALL_TOP = (19256.0, 17987.0)
#: The track's first px at the wall's top under the wall's flat end (gorge_wall.py
#: AFTER less the 8 px from the rim to WALL_TOP): the lap's line starts there
WALL_STUB = 24.0
#: The pieces on the ground, in the lap's order from the lacets' foot: their centre
#: line's control points (x, y, a corner's radius), half their width if not HALF;
#: `start`, `end`: their first or last point's height (px: the ground brought to it
#: over PIN px, a dip at a viaduct's abutment filled); `flat`: a straight grade
#: between their ends
PIECES = [
    {"id": "low-east", "line": [(20692, 18094), (20692, 18327, 150), (19680, 18327)]},
    {"id": "low-west", "line": [(19430, 18327), WALL_FOOT]},
    {"id": "high-west", "line": [WALL_TOP, (19132, 17987, 100), (19132, 17001, 150),
                                 (19440, 17001)], "end": 270.5},
    {"id": "high-mid-west", "line": [(19680, 17001), TUNNEL[0]], "flat": True},
    {"id": "high-mid-east", "line": [TUNNEL[1], (20080, 17001, 100),
                                     (20135, 16960, 100), (20190, 16960)],
     "flat": True},
    # (the bend before the lacets' head: tight, between the viaduct's end and the
    # head as laid at step 3, so wider)
    {"id": "high-east", "line": [(20600, 16960), (20675, 16960, 74), (20675, 17150)],
     "half": 64.0, "start": 270.0, "flat": True},
]
#: The access road's end joined to the track on the river's west bank (gorge.py
#: ACCESS ends at (19 400, 18 432)): a paved spur, its half width
SPUR = {"id": "access", "line": [(19400, 18440), (19386, 18372)], "half": 30.0}
#: The lap's order (the decks by their id, `wall`: the gap of step 5)
LAP = ["low-east", "gorge-pont", "low-west", "wall", "high-west", "gorge-viaduc-no",
       "high-mid-west", "tunnel", "high-mid-east", "gorge-viaduc-ne", "high-east",
       "gorge-lacets"]
#: The bed: a piece's profile is the ground along it smoothed over this (px), level
#: at FLOOR within MOUTH px of a portal; the ground brought to it over the piece's
#: width + BED px, eased out over EASE px more (and UNDER_DECK px beyond its ends,
#: under a deck's abutment); a point further than CLIFF px from it (the gorge's void, a
#: cliff) left alone
SMOOTH = 40.0
PIN = 140.0
MOUTH = 64.0
BED = 8.0
EASE = 32.0
UNDER_DECK = 26.0
CLIFF = 14.0
#: A portal's approach cut level (px out of its face, half across) whatever stands
#: there (the massif's nose before the east portal)
CUT = (48.0, 64.0)
#: px out of a portal: the kart is on the tunnel's floor (hub-tunnels.ts TUNNEL_APRON)
APRON = 40.0
#: The props removed this far beyond the track's edge (px)
CLEAR_EDGE = 20.0
#: The variants (hub-props.ts tunnelParts, tunnelSectionParts): a lamp, the gorge's
#: setts, the gear round the mouth
LAMP, GORGE, GEAR = 1, 8, 16
#: ...a section's dark lining (sooty brick: the tube dark at noon; a section's bit,
#: the gear's on a portal)
SOOT = 16
#: The start line (its x on the low terrace's straight: the plan's) and the grid
#: behind it, as a race lays its own (circuits.py start_grid, GRID_BOX: the first
#: place the pole's, on the left; a row every GRID_ROW px, the right-hand place
#: GRID_OFFSET px further back, GRID_SIDE px either side of the axis); a place's box:
#: its half width, its front bar ahead of the kart, its sides' length, its lines (px)
START = 20119.0
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
#: The low walls: (piece, from, to: px along it (negative: from its end), side: 1 the
#: right of its way, -1 the left); a section's length (mountain_roads.py SECTION)
#: (at the wall's top it starts well round the bend, 112 px along: a kart coming out
#: of the wall straight west, anywhere across its lane (y 17 935..18 039), passes south
#: of its end (y 17 921 at most) and drives on over the plateau; from 52 px its end
#: stood at (19 230, 17 936), in the way of a kart out along the lane's north border,
#: stopped dead against it)
#: (step 7, the race: the OUTER side of the bend before the lacets' head too, and of
#: the cornice's north bend on to the north-west viaduct: an AI kart running wide
#: there (a boost taken on the cornice) drove back to its line across the plateau,
#: straight over the cliff beside the deck's first px; the wall takes the kart round)
#: (none at the wall's top any more: the player hit the one inside the bend there,
#: north of a kart out of the wall, unexpectedly; the plateau is wide enough)
WALLS = [("high-east", 122.0, -4.0, 1),
         ("high-east", 8.0, -4.0, -1), ("high-west", -410.0, -4.0, -1)]
#: ...the band a kart out of the wall straight west drives through, clear of them:
#: from x, to x, from y, to y (px: the lane's width and a margin, west of the rim)
WALL_EXIT = (19150.0, 19264.0, 17927.0, 18047.0)
WALL_SECTION = 30.0
#: The decal: its texels a side (a multiple of 64: decal_atlas.py; a texel a px, as
#: the circuits': a kart is 8 px wide, a sett must be about its size), drawn AA times
#: finer; the setts' grid (px), jitter, joint (px); the border's width and its blocks'
#: length (px); a bend: where the line's radius is under KERB_RADIUS px, its kerbs
#: KERB_WIDE px wide, their blocks KERB px long; the start line's chequers (px)
DECAL_TEXELS = 1792
AA = 1
SETT = 12.0
SETT_JITTER = 0.26
JOINT = 1.0
BORDER = 4.0
BLOCK = 10.0
KERB_RADIUS = 400.0
KERB_WIDE = 6.0
KERB = 12.0
CHEQUER = 4.0
SETT_SHADES = [(134, 122, 106), (116, 106, 93), (150, 137, 118), (104, 95, 85),
               (141, 131, 117)]
JOINT_SHADE = (62, 56, 51)
BORDER_SHADES = [(164, 155, 138), (152, 143, 127), (172, 164, 148)]
KERB_SHADES = [(196, 56, 46), (236, 231, 220)]
PAINT = (240, 236, 226)
#: The checks: a step along a piece (px between two points 16 px apart), its grade,
#: a joint's step (px)
STEP_MAX = 2.0
GRADE_MAX = 0.16
JOINT_STEP = 2.0
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD = 0x10, 0x20


def _dense(control, step=2.0):
    """A control polygon's line every `step` px (decks.py centre_line, finer)"""
    xy = centre_line(control)
    s = _along(xy)
    at = np.arange(0, s[-1] + step / 2, step)
    at[-1] = s[-1]
    return np.stack([np.interp(at, s, xy[:, 0]), np.interp(at, s, xy[:, 1])], 1), at


def pieces(spur=True):
    """The pieces on the ground: their id, half width, line (a point every 2 px) and
    the distance along it"""
    out = []
    for piece in PIECES + ([SPUR] if spur else []):
        xy, s = _dense(piece["line"])
        out.append({"id": piece["id"], "half": piece.get("half", HALF), "xy": xy,
                    "s": s, "start": piece.get("start"), "end": piece.get("end"),
                    "flat": piece.get("flat", False)})
    return out


def _mouths(xy):
    """Each point's distance to the nearest portal (px)"""
    return np.minimum(*(np.hypot(xy[:, 0] - p[0], xy[:, 1] - p[1]) for p in TUNNEL))


def profile(piece, h, cell):
    """A piece's long section: the ground along it smoothed, level at FLOOR at the
    portals (px at each of its points)"""
    xy = piece["xy"]
    ground = np.array([height_at(h, cell, x, y) for x, y in xy])
    z = ndimage.gaussian_filter1d(ground, SMOOTH / 2.0, mode="nearest")
    s = piece["s"]
    for key, along in (("start", s), ("end", s[-1] - s)):
        if piece.get(key) is not None:
            share = np.clip(1 - along / PIN, 0, 1)
            z = z + (piece[key] - z) * share * share * (3 - 2 * share)
    near = np.clip(1.5 - _mouths(xy) / MOUTH, 0, 1)
    near = near * near * (3 - 2 * near)
    z = z + (FLOOR - z) * near
    if piece.get("flat"):
        # (a straight grade between its two ends, level before a portal)
        level = z[0] + (z[-1] - z[0]) * s / s[-1]
        z = level + (FLOOR - level) * near
    return z


def ribbon(piece):
    """A piece's ribbon for island.json's roads: its points every 24 px (int px), its
    two ends as they are, stopping RIBBON_STOP px before a portal's face (its apron:
    the portal's model's)"""
    xy = piece["xy"][_mouths(piece["xy"]) >= RIBBON_STOP]
    pts = xy[::12]
    if not np.allclose(pts[-1], xy[-1]):
        pts = np.vstack([pts, xy[-1]])
    return [[int(round(x)), int(round(y))] for x, y in pts]


def lay_bed(h, attrs, cell):
    """The track's bed in the heights `h` (px, changed) and its road: returns the
    points of the road (bool), the points its props are removed from, and its pieces
    with their profile (`z`), for island1_map.py lay_gorge_track"""
    rows, cols = h.shape
    road = np.zeros((rows, cols), bool)
    gone = np.zeros((rows, cols), bool)
    laid = pieces()
    moved = 0.0
    for piece in laid:
        xy, half = piece["xy"], piece["half"]
        piece["z"] = z = profile(piece, h, cell)
        reach = half + BED + EASE
        j0 = max(0, int((xy[:, 1].min() - reach) // cell))
        j1 = min(rows, int((xy[:, 1].max() + reach) // cell) + 2)
        i0 = max(0, int((xy[:, 0].min() - reach) // cell))
        i1 = min(cols, int((xy[:, 0].max() + reach) // cell) + 2)
        jj, ii = np.mgrid[j0:j1, i0:i1]
        d, k = cKDTree(xy).query(np.stack([ii.ravel() * cell, jj.ravel() * cell], 1))
        d, k = d.reshape(jj.shape), k.reshape(jj.shape)
        # (beyond a piece's end: not its ground, a deck's or the wall's)
        ends = ((k == 0) | (k == len(xy) - 1)) & (d > 1.0)
        tangent = np.where((k == 0)[..., None], xy[1] - xy[0], xy[-1] - xy[-2])
        beyond = ends & (((ii * cell - xy[k][..., 0]) * tangent[..., 0] +
                          (jj * cell - xy[k][..., 1]) * tangent[..., 1]) *
                         np.where(k == 0, -1, 1) > 0.5)
        target = z[k]
        now = h[j0:j1, i0:i1]
        wet = (attrs[j0:j1, i0:i1] & A_WATER) > 0
        # (its bed a little under the deck beyond its end: the abutment's ground)
        firm = (np.abs(now - target) < CLIFF) & ~wet & ~(beyond & (d > UNDER_DECK))
        share = np.clip((half + BED + EASE - d) / EASE, 0, 1)
        share = share * share * (3 - 2 * share)
        new = np.where(firm, now + (target - now) * share, now)
        moved = max(moved, float(np.abs(new - now).max()))
        h[j0:j1, i0:i1] = new
        road[j0:j1, i0:i1] |= firm & ~beyond & (d <= half)
        gone[j0:j1, i0:i1] |= ~beyond & (d <= half + CLEAR_EDGE)
    # The portals' approaches: level whatever stands there
    (ax, ay), (bx, by) = TUNNEL
    u = np.array([bx - ax, by - ay]) / math.hypot(bx - ax, by - ay)
    jj, ii = np.mgrid[0:rows, 0:cols]
    for (px, py), sign in ((TUNNEL[0], -1.0), (TUNNEL[1], 1.0)):
        j0, j1 = int((py - 96) // cell), int((py + 96) // cell) + 1
        i0, i1 = int((px - 96) // cell), int((px + 96) // cell) + 1
        x, y = ii[j0:j1, i0:i1] * cell - px, jj[j0:j1, i0:i1] * cell - py
        out = (x * u[0] + y * u[1]) * sign
        cut = (out > 0) & (out <= CUT[0]) & (np.abs(y * u[0] - x * u[1]) <= CUT[1])
        moved = max(moved, float(np.abs(h[j0:j1, i0:i1][cut] - FLOOR).max(initial=0)))
        h[j0:j1, i0:i1][cut] = FLOOR
    print("gorge track: %d pieces on the ground, %d px, %d road points, the ground "
          "moved %.1f px at most" % (
              len(laid), sum(p["s"][-1] for p in laid), int(road.sum()), moved))
    return road, gone, laid


def lay_tunnel(fin, cell, prop_types, props):
    """The tunnel through the massif (see the module): its tube's points and its
    portals' strips flagged (tunnels.py), kept as they are, its two portals and its
    sections, the plants before its mouths removed. Returns (props, its tunnel for
    island.json)"""
    pa, pb = (np.array(p, float) for p in TUNNEL)
    bored = float(np.hypot(*(pb - pa)))
    u = (pb - pa) / bored
    rows, cols = fin["h"].shape
    reach = 6 * cell
    win = (slice(max(0, int((pa[1] - reach) // cell)),
                 min(rows, int((pa[1] + reach) // cell) + 2)),
           slice(max(0, int((pa[0] - reach) // cell)),
                 min(cols, int((pb[0] + reach) // cell) + 2)))
    jj, ii = np.mgrid[win]
    x, y = ii * cell - pa[0], jj * cell - pa[1]
    along, across = x * u[0] + y * u[1], y * u[0] - x * u[1]
    tube = (along >= 0) & (along <= bored) & (np.abs(across) <= TUBE_HALF)
    before, after, half = STRIP
    strip = (np.abs(across) <= half) & (
        ((along >= -before) & (along <= after)) |
        ((along >= bored - after) & (along <= bored + before)))
    fin["attrs"][win] |= (np.where(tube, A_TUNNEL, 0) |
                          np.where(strip, A_PORTAL, 0)).astype(np.uint8)
    mine = np.zeros((rows, cols), bool)
    mine[win] = tube | strip
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    keep = np.zeros((rows, cols), bool)
    keep[win] = (along >= -CUT[0] - cell) & (along <= bored + CUT[0] + cell) & \
        (np.abs(across) <= CUT[1] + cell)
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep

    def cleared(px, py):
        r = np.array([px, py], float) - pa
        tt, ss = float(r @ u), float(r[1] * u[0] - r[0] * u[1])
        return abs(ss) <= CUT[1] + CLEAR and -CUT[0] <= tt <= bored + CUT[0] and \
            not after < tt < bored - after

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    rot_in = math.degrees(math.atan2(-u[0], -u[1])) % 360
    rot_out = (rot_in + 180) % 360
    portal, section = prop_types.index("tunnel"), prop_types.index("tunnelsection")
    new = [[portal, int(round(pa[0])), int(round(pa[1])), 100, int(round(rot_out)) % 360,
            GORGE | GEAR],
           [portal, int(round(pb[0])), int(round(pb[1])), 100, int(round(rot_in)) % 360,
            GORGE]]
    # (the sections at their own size, the first and the last flush with the portals'
    # faces, a little into one another: no slit of daylight; a lantern every other)
    count = max(2, int(math.ceil(bored / SECTION)))
    for k in range(count):
        c = pa + (SECTION / 2 + k * (bored - SECTION) / (count - 1)) * u
        new.append([section, int(round(c[0])), int(round(c[1])), 100,
                    int(round(rot_in)) % 360,
                    GORGE | SOOT | (LAMP if k % 2 == 0 else 0)])
    cover = fin["h"][win][tube] - FLOOR
    print("gorge track: the tunnel (%d, %d) to (%d, %d), %d px at %.0f px (the massif "
          "%.0f..%.0f px over it), %d sections, %d props removed" % (
              *pa, *pb, bored, FLOOR, cover.min(), cover.max(), count,
              len(props) - len(kept)))
    tunnel = {"a": [int(round(pa[0])), int(round(pa[1])), FLOOR],
              "b": [int(round(pb[0])), int(round(pb[1])), FLOOR],
              "half": DRIVE_HALF, "width": TUBE_HALF, "open": True}
    return kept + new, tunnel


def low_walls(prop_types):
    """The low stone walls along the track's edge (WALLS): the mountain roads'
    `parapet` sections, [type, x, y, scale, turn, 0]"""
    kind = prop_types.index("parapet")
    by_id = {p["id"]: p for p in pieces()}
    out = []
    for name, start, end, side in WALLS:
        piece = by_id[name]
        xy, s = piece["xy"], piece["s"]
        end = end if end > 0 else s[-1] + end
        start = start if start >= 0 else s[-1] + start
        tangent, normal = _frame(xy)
        for at in np.arange(start + WALL_SECTION / 2, end, WALL_SECTION):
            k = int(np.argmin(np.abs(s - at)))
            # (the right of its way: the normal is its left)
            x, y = xy[k] - normal[k] * side * (piece["half"] + 3)
            turn = math.degrees(math.atan2(-tangent[k][0], -tangent[k][1]))
            out.append([kind, int(round(x)), int(round(y)), 100, int(round(turn)) % 360,
                        0])
    return out


def grid_boxes():
    """The start line's place and the grid's 8 places on the first piece: (the line's
    x, y, [(x, y)] the karts' places), the karts heading west (the pole on the left:
    the south side)"""
    y = PIECES[0]["line"][-1][1]
    return (START, y), [
        (START + GRID_FIRST + (k // 2) * GRID_ROW + (k % 2) * GRID_OFFSET,
         y + (GRID_SIDE if k % 2 == 0 else -GRID_SIDE)) for k in range(8)]


def decal(seed):
    """The track's stone on the ground (see the module): (its image, RGBA, DECAL_TEXELS
    a side over the circuit's square; its decal entry)"""
    from PIL import Image
    rng = np.random.default_rng(seed)
    x0, y0, size = SQUARE
    n = DECAL_TEXELS * AA
    px = size / n
    yy, xx = np.mgrid[0:n, 0:n]
    x, y = x0 + (xx + 0.5) * px, y0 + (yy + 0.5) * px
    pts = np.stack([x.ravel(), y.ravel()], 1)
    # Each point's piece: its distance to the line, the distance along it, its side
    best = np.full(n * n, np.inf)
    edge = np.full(n * n, np.inf)
    along = np.zeros(n * n)
    bend = np.zeros(n * n, bool)
    offset = 0.0
    for piece in pieces():
        xy, s, half = piece["xy"], piece["s"], piece["half"]
        box = (pts[:, 0] > xy[:, 0].min() - half - 4) & \
            (pts[:, 0] < xy[:, 0].max() + half + 4) & \
            (pts[:, 1] > xy[:, 1].min() - half - 4) & \
            (pts[:, 1] < xy[:, 1].max() + half + 4)
        idx = np.nonzero(box)[0]
        d, k = cKDTree(xy).query(pts[idx], distance_upper_bound=half + 4)
        ok = np.isfinite(d)
        idx, d, k = idx[ok], d[ok], k[ok]
        # (square ends: nothing beyond a piece's last point)
        tangent, _ = _frame(xy)
        t = (pts[idx, 0] - xy[k, 0]) * tangent[k, 0] + (pts[idx, 1] - xy[k, 1]) * \
            tangent[k, 1]
        inside = ~(((k == 0) & (t < -0.5)) | ((k == len(xy) - 1) & (t > 0.5)))
        idx, d, k = idx[inside], d[inside], k[inside]
        nearer = (half - d) > np.where(np.isfinite(best[idx]), edge[idx], -np.inf)
        idx, d, k = idx[nearer], d[nearer], k[nearer]
        best[idx] = d
        edge[idx] = half - d
        along[idx] = offset + s[k]
        radius = np.r_[np.inf, radius_at(xy[::8]), np.inf]
        curved = np.repeat(radius < KERB_RADIUS, 8)[:len(xy)]
        curved = np.r_[curved, np.zeros(len(xy) - len(curved), bool)]
        # (the kerbs a little before and beyond the bend itself)
        curved = ndimage.binary_dilation(curved, iterations=12)
        bend[idx] = curved[k] & (piece["id"] != SPUR["id"])
        offset += s[-1] + 1000.0
    on = np.isfinite(best).reshape(n, n)
    inner = edge.reshape(n, n)
    along = along.reshape(n, n)
    bend = bend.reshape(n, n)
    # The setts: the cells of a jittered grid of sites, a joint between two
    gi, gj = np.floor(x / SETT).astype(int), np.floor(y / SETT).astype(int)
    cols, rows = int(size / SETT) + 4, int(size / SETT) + 4
    i0, j0 = int(x0 / SETT) - 2, int(y0 / SETT) - 2
    jitter = rng.uniform(0.5 - SETT_JITTER, 0.5 + SETT_JITTER, (rows, cols, 2))
    shade = rng.integers(0, len(SETT_SHADES), (rows, cols))
    wear = rng.uniform(-1, 1, (rows, cols))
    first = np.full((n, n), np.inf)
    second = np.full((n, n), np.inf)
    site = np.zeros((n, n), int)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            cj, ci = gj + dj - j0, gi + di - i0
            # (rows of setts: every other row half a sett along)
            sx = (gi + di + jitter[cj, ci, 0] + 0.5 * ((gj + dj) % 2)) * SETT
            sy = (gj + dj + jitter[cj, ci, 1]) * SETT
            d = np.hypot(x - sx, y - sy)
            nearer = d < first
            second = np.where(nearer, first, np.minimum(second, d))
            site = np.where(nearer, cj * cols + ci, site)
            first = np.where(nearer, d, first)
    rgb = np.array(SETT_SHADES, float)[shade.ravel()[site]]
    rgb *= (1 + 0.05 * wear.ravel()[site])[..., None]
    joint = np.clip(((second - first) / 2 - JOINT) / px + 0.5, 0, 1)
    rgb = rgb * joint[..., None] + np.array(JOINT_SHADE, float) * (1 - joint[..., None])
    # The border: dressed blocks along the edge; red and white kerbs in the bends
    border = on & (inner <= np.where(bend, KERB_WIDE, BORDER))
    block = np.floor(along / BLOCK).astype(int)
    kerb = np.floor(along / KERB).astype(int)
    stone = np.array(BORDER_SHADES, float)[block % len(BORDER_SHADES)]
    paint = np.array(KERB_SHADES, float)[kerb % 2]
    edge_rgb = np.where(bend[..., None], paint, stone)
    gap = np.where(bend, np.abs((along / KERB) % 1 - 0.5), np.abs((along / BLOCK) % 1 - 0.5))
    lines = ~bend & ((gap > 0.5 - 0.5 / BLOCK) | (np.abs(inner - BORDER) < 0.5))
    edge_rgb = np.where(lines[..., None], np.array(JOINT_SHADE, float), edge_rgb)
    rgb = np.where(border[..., None], edge_rgb, rgb)
    # The start line (two rows of chequers across the road) and the grid's boxes
    (lx, ly), boxes = grid_boxes()
    across = y - ly
    line = on & (np.abs(x - lx) <= CHEQUER) & (np.abs(across) <= HALF - BORDER)
    chequer = ((np.floor((x - lx + CHEQUER) / CHEQUER) +
                np.floor((across + 400) / CHEQUER)) % 2) > 0
    rgb = np.where(line[..., None], np.where(chequer[..., None], 236.0, 28.0), rgb)
    half, ahead, back, wide = GRID_BOX
    for bx, by in boxes:
        # (a bar across ahead of the kart, to the west, its two sides going back)
        inside = np.abs(y - by) <= half
        front = inside & (x >= bx - ahead) & (x < bx - ahead + wide)
        sides = inside & (np.abs(y - by) > half - wide) & (x >= bx - ahead) & \
            (x < bx - ahead + back)
        rgb = np.where((on & (front | sides))[..., None], np.array(PAINT, float), rgb)
    alpha = np.where(on, np.clip(inner / px + 0.5, 0, 1), 0.0) * 255
    rgba = np.concatenate([rgb, alpha[..., None]], 2)
    # (averaged down: the colours weighted by their alpha)
    a = rgba[..., 3].reshape(DECAL_TEXELS, AA, DECAL_TEXELS, AA)
    weight = np.maximum(a.sum(axis=(1, 3)), 1e-6)
    out = np.empty((DECAL_TEXELS, DECAL_TEXELS, 4))
    for c in range(3):
        out[..., c] = (rgba[..., c].reshape(DECAL_TEXELS, AA, DECAL_TEXELS, AA) *
                       a).sum(axis=(1, 3)) / weight
    out[..., 3] = a.mean(axis=(1, 3))
    image = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), "RGBA")
    # (`crisp`: read between its texels, but sharp up close: hub-decals.ts)
    return image, {"x": x0, "y": y0, "size": size, "fade": 0, "bare": True,
                   "smooth": True, "crisp": True}


def lap(info, h, cell, wall=None):
    """The lap as laid on an exported island: [(name, kind, xy, z)] in its order (the
    ground's pieces: the ground's heights; the decks: their line; the tunnel: its
    floor; the wall: its foot and its top, or with its fold (`wall`: features.json's,
    gorge_wall.py) its lane's line where the physics has it, in its unfolded sheet
    under the plateau at the terrace's height; the lap goes on from its end moved by
    the seam, `seam(wall)`, WALL_STUB px along the next piece)"""
    by_id = {p["id"]: p for p in pieces(spur=False)}
    decks = {d["id"]: d for d in info.get("decks", [])}
    out = []
    for name in LAP:
        if name in by_id:
            full = by_id[name]["xy"]
            if wall is not None and out and out[-1][1] == "wall":
                # (the wall's flat end lies over the piece's first straight px)
                full = full[by_id[name]["s"] >= WALL_STUB - 1e-6]
            xy = full[::8]
            if not np.allclose(xy[-1], full[-1]):
                xy = np.vstack([xy, full[-1]])
            # (out of a portal the kart is on the tunnel's floor: hub-tunnels.ts
            # TUNNEL_APRON; the ground's facets there are the portal's, left out)
            z = np.array([height_at(h, cell, x, y) for x, y in xy])
            out.append((name, "ground", xy, np.where(_mouths(xy) < APRON, FLOOR, z)))
        elif name in decks:
            line = np.asarray(decks[name]["line"], float)
            # (the lacets are laid from their head down, the others west to east or
            # east to west: turned to the lap's way)
            if out and np.hypot(*(line[0, :2] - out[-1][2][-1])) > \
                    np.hypot(*(line[-1, :2] - out[-1][2][-1])):
                line = line[::-1]
            out.append((name, "deck", line[:, :2], line[:, 2]))
        elif name == "tunnel":
            xy = np.array(TUNNEL)
            out.append((name, "tunnel", xy, np.array([FLOOR, FLOOR])))
        elif name == "wall" and wall is not None:
            from gorge_wall import line as wall_line
            full = wall_line(wall)[0]
            xy = full[::4]
            if not np.allclose(xy[-1], full[-1]):
                xy = np.vstack([xy, full[-1]])
            out.append((name, "wall", xy, np.full(len(xy), float(wall["base"]))))
        elif name == "wall":
            xy = np.array([WALL_FOOT, WALL_TOP])
            out.append((name, "wall", xy,
                        np.array([height_at(h, cell, *p) for p in xy])))
    return out


def seam(wall):
    """The move of a kart at the wall's sheet's end onto the plateau (px, height)"""
    from gorge_wall import line as wall_line
    dx, dy = wall_line(wall)[1]
    return np.array([dx, dy]), float(wall["rise"])


def check(info, h, attrs, groups=None, props=None):
    """An exported island's track: (problems, report). The whole lap unbroken (each
    piece, deck, the tunnel and the wall ending where the next begins, JOINT_STEP px
    apart at most in height, the wall's seam counted), the road's flag all along the
    pieces, no step nor grade over the limits, the tunnel there with its portals'
    approaches level; the wall itself (gorge_wall.py check; `groups`: features.json's)"""
    from gorge_wall import check as check_wall, group_fold
    cell = info["cell"]
    problems, report = [], {}
    wall = group_fold(groups)
    more, wall_report = check_wall(wall, h, cell, props, info.get("propTypes"))
    problems += more
    course = lap(info, h, cell, wall)
    names = [c[0] for c in course]
    missing = [n for n in LAP if n not in names]
    if missing:
        problems.append("the gorge's track without %s" % ", ".join(missing))
    length = 0.0
    worst_joint = 0.0
    for k, (name, kind, xy, z) in enumerate(course):
        if kind == "wall" and wall is None:
            continue
        length += float(_along(xy)[-1])
        nxt = course[(k + 1) % len(course)]
        if nxt[1] != "wall" or wall is not None:
            # (out of the wall's sheet: moved by its seam onto the plateau)
            move, up = seam(wall) if kind == "wall" else (np.zeros(2), 0.0)
            gap = float(np.hypot(*(nxt[2][0] - xy[-1] - move)))
            step = abs(float(nxt[3][0] - z[-1] - up))
            worst_joint = max(worst_joint, step)
            if gap > 1.5 or step > JOINT_STEP:
                problems.append("the gorge's track: %s ends %.1f px from %s, %.1f px "
                                "apart in height" % (name, gap, nxt[0], step))
        if kind != "ground":
            continue
        s = _along(xy)
        steps = np.abs(np.diff(z))
        grade = steps / np.maximum(np.diff(s), 1e-6)
        if steps.max() > STEP_MAX or grade.max() > GRADE_MAX:
            at = xy[int(steps.argmax())]
            problems.append("the gorge's track: %s steps %.1f px (%.0f %%) at (%d, %d)"
                            % (name, steps.max(), 100 * grade.max(), at[0], at[1]))
        off = [p for p, m in zip(xy[1:-1], _mouths(xy)[1:-1])
               if m >= APRON and not attrs[int(round(p[1] / cell)),
                                           int(round(p[0] / cell))] & A_ROAD]
        if off:
            problems.append("the gorge's track: %s off the road at %d points, first "
                            "(%d, %d)" % (name, len(off), off[0][0], off[0][1]))
    # (out of the wall straight west: no low wall's section in the way)
    if props is not None and "parapet" in info.get("propTypes", []):
        kind = info["propTypes"].index("parapet")
        x0, x1, y0, y1 = WALL_EXIT
        for p in props:
            if p[0] != kind:
                continue
            a = math.radians(p[4])
            for along in (-WALL_SECTION / 2, 0.0, WALL_SECTION / 2):
                x, y = p[1] - math.sin(a) * along, p[2] - math.cos(a) * along
                if x0 <= x <= x1 and y0 <= y <= y1:
                    problems.append("the gorge's track: a low wall's end at (%d, %d) "
                                    "in the way out of the wall" % (x, y))
                    break
    tunnels = [t for t in info.get("tunnels", [])
               if abs(t["a"][0] - TUNNEL[0][0]) < 2 and abs(t["a"][1] - TUNNEL[0][1]) < 2]
    if len(tunnels) != 1 or not tunnels[0].get("open"):
        problems.append("the gorge's tunnel is not in island.json")
    report["track"] = "%d px round (%s), %d pieces on the " \
        "ground, %d decks, a tunnel of %d px; joints %.1f px apart at most" % (
            length, "the wall's lane %d px in it, its seam counted" % wall_report["length"]
            if wall is not None else "the wall left out",
            sum(c[1] == "ground" for c in course),
            sum(c[1] == "deck" for c in course),
            np.hypot(TUNNEL[1][0] - TUNNEL[0][0], TUNNEL[1][1] - TUNNEL[0][1]),
            worst_joint)
    return problems, report


def views(info, heights, attrs, out_dir):
    """The track drawn from an exported island: etape4-dessus.png (the relief, the
    road's points, the decks, the tunnel, the lap's line and distances) and
    etape4-profil.png (the lap's long section)"""
    from PIL import Image, ImageDraw, ImageFont
    from gorge import _shade
    cell = info["cell"]
    h = np.asarray(heights, float)
    x0, y0, x1, y1 = 18700, 16560, 21000, 18760
    k = 2
    gx, gy = np.meshgrid(np.arange(x0, x1, k) / cell, np.arange(y0, y1, k) / cell)
    z = ndimage.map_coordinates(h, [gy, gx], order=1, mode="nearest")
    flags = ndimage.map_coordinates(np.asarray(attrs), [gy, gx], order=0, mode="nearest")
    rgb = np.empty(z.shape + (3,))
    rgb[:] = (124, 152, 84)
    rgb[np.hypot(*np.gradient(z, k)) > 0.9] = (176, 104, 70)
    rgb *= (0.45 + 0.75 * _shade(z, k))[..., None]
    rgb[(flags & A_WATER) > 0] = (64, 170, 200)
    rgb[(flags & A_ROAD) > 0] = (150, 140, 124)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img, "RGBA")
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 15)
        small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 12)
    except OSError:
        font = small = ImageFont.load_default()

    def at(x, y):
        return ((x - x0) / k, (y - y0) / k)

    course = lap(info, h, cell)
    colours = {"ground": (60, 50, 44, 255), "deck": (200, 120, 50, 255),
               "tunnel": (20, 20, 24, 255), "wall": (0, 200, 230, 255)}
    done = 0.0
    for name, kind, xy, zz in course:
        if kind == "deck":
            deck = next(d for d in info["decks"] if d["id"] == name)
            _, normal = _frame(xy)
            left, right = xy + normal * deck["half"], xy - normal * deck["half"]
            draw.polygon([at(*p) for p in left] + [at(*p) for p in right[::-1]],
                         fill=(186, 140, 86, 255) if deck["style"] != "stone"
                         else (176, 172, 160, 255))
        if kind == "tunnel":
            draw.line([at(*p) for p in xy], fill=(30, 28, 30, 255), width=26)
        draw.line([at(*p) for p in xy], fill=colours[kind],
                  width=2 if kind != "wall" else 3)
        if kind != "wall":
            mid = xy[len(xy) // 2]
            draw.text(at(mid[0] + 30, mid[1] - 22), "%s  %d px, %d à %d" % (
                name, _along(xy)[-1], zz[0], zz[-1]), fill="white", font=small,
                stroke_width=2, stroke_fill="black")
            done += _along(xy)[-1]
    (lx, ly), boxes = grid_boxes()
    draw.line([at(lx, ly - 46), at(lx, ly + 46)], fill="white", width=3)
    for bx, by in boxes:
        draw.rectangle([at(bx - 10, by - 11), at(bx, by + 11)], outline="white")
    draw.text((12, img.height - 26), "Gorge rouage — étape 4 : le tracé posé (%d px "
              "hors mur) ; brun : piste au sol, orange : tabliers, noir : tunnel, "
              "cyan : le mur (étape 5)" % done, fill="white", font=font, stroke_width=2,
              stroke_fill="black")
    os.makedirs(out_dir, exist_ok=True)
    img.save(os.path.join(out_dir, "etape4-dessus.png"))

    # The lap's long section, from the wall's top round to its foot
    start = names_index = [c[0] for c in course].index("wall")
    order = course[start + 1:] + course[:names_index]
    wide, tall, pad = 1700, 420, 60
    total = sum(_along(c[2])[-1] for c in order)
    img = Image.new("RGB", (wide, tall), (250, 248, 240))
    draw = ImageDraw.Draw(img)
    kx = (wide - 2 * pad) / total
    kz = (tall - 2 * pad) / 320.0

    def to(d, v):
        return (pad + d * kx, tall - pad - v * kz)

    for level in range(0, 301, 50):
        draw.line([to(0, level), to(total, level)], fill=(210, 205, 195))
        draw.text((8, to(0, level)[1] - 7), "%d" % level, fill="black", font=small)
    done = 0.0
    shades = {"ground": (120, 100, 80), "deck": (200, 110, 40), "tunnel": (30, 30, 36)}
    for name, kind, xy, zz in order:
        s = done + _along(xy)
        ground = [height_at(h, cell, x, y) for x, y in xy]
        if kind != "tunnel":
            draw.polygon([to(s[0], 0)] + [to(d, v) for d, v in zip(s, ground)] +
                         [to(s[-1], 0)], fill=(214, 198, 170))
        else:
            draw.polygon([to(s[0], 0), to(s[0], 300), to(s[-1], 300), to(s[-1], 0)],
                         fill=(190, 170, 146))
        draw.line([to(d, v) for d, v in zip(s, zz)], fill=shades[kind], width=4)
        draw.line([to(s[0], 0), to(s[0], 300)], fill=(170, 165, 155))
        draw.text((to(s[0], 0)[0] + 3, pad - 34 + 14 * (order.index((name, kind, xy, zz))
                                                       % 2)), name, fill="black",
                  font=small)
        done = s[-1]
    for d in range(0, int(total), 500):
        draw.text((to(d, 0)[0] - 10, tall - pad + 6), "%d" % d, fill="black", font=small)
    draw.text((pad, 6), "Cité rouage — profil en long du tour, du haut du mur au pied "
              "du mur : %d px (échelle des hauteurs x %.1f)" % (total, kz / kx),
              fill="black", font=font)
    img.save(os.path.join(out_dir, "etape4-profil.png"))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    from check_island import load
    argv = sys.argv[1:]
    out_dir = None
    if "--views" in argv:
        k = argv.index("--views")
        out_dir = argv[k + 1]
        del argv[k:k + 2]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    from check_island import _features
    info, heights, attrs, _, props = load(base)
    problems, report = check(info, heights, attrs, _features(base), props)
    for key, value in report.items():
        print("%s: %s" % (key, value))
    if out_dir:
        views(info, heights, attrs, out_dir)
        print("views: %s" % out_dir)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
