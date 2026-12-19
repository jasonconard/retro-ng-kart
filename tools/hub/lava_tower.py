"""
Lava Works in the volcano, step 2 (docs/nuit/lava-works/plan-etape2.md, sub-tasks 7
and 8): the track's anti-gravity, its two pieces after the spiral (lava_track.py lays
their ground):

- 7, the twisted ribbons: the right lane (`lw-rubans-droite`, the one by the crater's
  west wall) twisted up on its right side (an AntiGravityZone on a rock wall, `wall`:
  world/antigravity.ts, hub-antigravity.ts), up to ZONE_ANGLE degrees, eased in and out
  over ZONE_RAMP px, while the low lane stays flat by the lava. The rock it climbs
  (`ridge`): a ridge of basalt along its right edge, rising from under its curled
  half (circuits.py zone_wall_foot, as Valhalla's crater's wall), its crest RIDGE_RISE
  px over the lane, falling back into the west pool's lava behind;
- 8, the furnace tower's wall: a block of the relief (TOWER, its top at the plans' 130
  over the lava: lava_track.py WALL_TOP) at the end of the ribbons, its north face
  climbed by the lap as Gorge rouage's west wall (wall_fold.py: the sheet folded up
  the face, unfolded under the tower's top for the karts at the foot's height; one
  seam, at the top). The lane comes in from the ribbons' end (lava_track.py's
  `lw-rubans-sortie`, heading south-south-west) on a level forecourt at the lane's
  height (APRON: the ribbons' 157 against the floor's 170, no step at their end), sweeps
  left through the foot's quarter pipe and back right up the face (an S), straight
  over the rim onto the top; there the roof's road (`roof_line`, a steel deck painted
  as the wall's lane, `decal`) bends left to the descent on grates (lava_track.py
  `lw-grilles`, a deck laid by its own sub-task): from DESCENT, heading its way,
  the tower's corner cut square to it there (the deck leaves the roof's edge).
  On the top: a blast furnace (`lavaworks` 4) and its smoke, cyan neon lamp posts
  (`roofprop` 32) along the roof's road, the forecourt's corners.

island1_map.py's export: `lay` (the ridge, the forecourt and the tower in the heights,
the lava taken out under them, the roads' flags: after lava_track.py's bed), `dress`
(the props in the way removed, the tower's own placed), `group` (features.json's
`lava-works` group: the zone and the fold, from the heights as exported; the lava
rising over the low lane, lava_track.py `lava_rise`), `decal`;
check_island.py runs `check`. Its random numbers: the island's SEED + 8300 (the wall's
image's grain).

usage: .venv/bin/python tools/hub/lava_tower.py            (the wall's image)
       .venv/bin/python tools/hub/lava_tower.py --write [island dir]
           (the group written into an exported island's features.json: no export)
       .venv/bin/python tools/hub/lava_tower.py --views DIR [island dir]
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from lava_track import (DECK_SPECS, HALF, LANE_HALF, PART, RIGHT_LANE, S7, WALL,
                        WALL_TOP, _abs, _deck_line, check_rise, lava_rise, pieces,
                        squares)
from volcano_crater import LAVA_H
from wall_fold import AFTER, RADIUS, WallFold, _resampled, turtle, turtle_lane

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8300
SEED = 1987 + 8300
#: features.json's group (a circuit's id: the race laid later on the island,
#: lava_race.py, reads it)
GROUP = "lava-works"
NAME = "Lava Works"
#: The anti-gravity's neon (the gorge's wall's blue)
NEON = "#3aa8ff"

# --- 7: the twisted ribbons' right lane
#: The zone along the right lane: from and to (px along it from its start and from its
#: end: the lanes apart between), its bank's greatest angle, its flat share, its ease
#: (px), a point every ZONE_STEP px
ZONE_FROM = PART - 40.0
ZONE_ANGLE = 60
ZONE_FLAT = 0.25
ZONE_RAMP = 120.0
ZONE_STEP = 6.0
#: The ridge: its crest over the lane (px), its crest's width (px), its back's slope
#: down to the lava (px per px), how far past the zone's ends it goes on (px)
RIDGE_RISE = 56.0
RIDGE_TOP = 12.0
RIDGE_BACK = 2.0
RIDGE_PAST = 40.0

# --- 8: the furnace tower
#: The lane's foot's level, the tower's top (px: the right lane's end, the plans' 130)
BASE = RIGHT_LANE[1]
TOP = WALL_TOP
#: The fold's edge (map y: the quarter pipe's start, RADIUS px out from the face's
#: foot) and its ends along it (map x: the sheet's, west to east)
EDGE_Y = 5776.0
SHEET_X = (22352.0, 22528.0)
FOOT_Y = EDGE_Y + RADIUS
#: The tower's top's points (map px: west, north, east, south): the north row its
#: rim's (its face between the foot's row and it, one cell), its corners off (a cell
#: each) and its south-east corner cut square to the descent's way, a cell past its
#: start
TOWER = (22336.0, FOOT_Y + RADIUS, 22624.0, 6032.0)
#: Where the lap comes in (the ribbons' end, lava_track.py: their last control point)
#: and its way there; the lane's flat start from BEFORE px before the edge; the lane's
#: bends' radius (an S: left through the foot's pipe, back right up the face)
ENTRY = _abs(S7[-1:])[0]
_W = np.array(S7[-1][:2], float) - np.array(S7[-2][:2], float)
ENTRY_WAY = tuple(_W / np.hypot(*_W))
BEFORE = 80.0
LANE_R = 95.0
#: Where the descent on grates starts (lava_track.py: the wall's end, the deck's
#: first point) and its way there
DESCENT = tuple(float(v) for v in WALL[-1][:2])

#: The forecourt: the lane's level over the sheet's ends and APRON_SIDE px more, from
#: the edge APRON_BACK px back, eased into the floor over APRON_EASE px
APRON_SIDE = 24.0
APRON_BACK = 110.0
APRON_EASE = 32.0
#: The roof's road's points' step (px), its ribbon's
ROOF_STEP = 2.0
#: The props: removed this far round the tower, the forecourt, the ridge (px); the
#: lamp posts along the roof's road (px from its line, their spacing) and at the
#: forecourt's corners; the furnace (map px, its turn, scale %)
PROPS_CLEAR = 16.0
POST_OFF = HALF + 14.0
POST_EVERY = 56.0
POSTS_APRON = [(22336.0, EDGE_Y - 16.0), (22560.0, EDGE_Y - 16.0)]
FURNACE = (22590.0, 5880.0, 90, 100)
#: `lavaworks` (lava_walls.py), `roofprop` (hub-props.ts roofPropParts: its neon lamp
#: post, its concrete barrier), `gorgesteam` (the furnace's smoke)
FURNACE_BIT, POST_BIT, BARRIER_BIT, SMOKE_BIT = 4, 32, 8, 8192
#: The roof's rail: Toit Néon's concrete barriers (`roofprop` 8, its neon tube on top;
#: a solid of 12 x 2 model units, drawn x1.5: BARRIER px long at scale 100) end to end
#: along the roof's edge, RAIL_INSET px in from it (on the roof's level), but where the
#: lap comes in (the wall's sheet over the north rim, RAIL_SHEET px beyond its ends)
#: and where it leaves (the descent's mouth on the cut, RAIL_ROAD px either side of
#: its line), and never on the roof's road; a kart driving straight on from
#: the wall's top is stopped at the south edge, not dropped under the grates
BARRIER = 18.0
RAIL_INSET = 8.0
RAIL_ROAD = HALF + 8.0
RAIL_SHEET = 8.0
#: The decal over the roof's road: its margin (px), a texel a px
DECAL_MARGIN = 8.0
#: The island's flags (island1_map.py A_*)
A_ROAD, A_LAVA = 0x20, 0x80

#: The wall's image: its served path, its file
TEXTURE = "assets/img/maps/lava-tower-wall.png"
TEXTURE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src",
                            "assets", "img", "maps", "lava-tower-wall.png")
#: Its look: the furnace's soot-dark iron, its steel deck, the blue neons
LOOK = {
    "plate_shades": [(58, 50, 50), (52, 45, 46), (64, 55, 54), (47, 41, 42)],
    "plate_seam": (26, 22, 23),
    "rivet": (150, 118, 80),
    "deck_shades": [(44, 50, 66), (48, 55, 72), (40, 46, 60), (52, 58, 76)],
}


def _frame_point(x, y):
    """A map point in the sheet's frame (t along the edge from its west end, d past it)"""
    return (x - SHEET_X[0], y - EDGE_Y)


def _lane_moves():
    """The lane as a turtle (wall_fold.py turtle_lane): from its flat start's first
    point, the lap's way at the ribbons' end, through the S"""
    heading = math.degrees(math.atan2(ENTRY_WAY[0], ENTRY_WAY[1]))
    d_entry = ENTRY[1] - EDGE_Y
    lead = (BEFORE + d_entry) / ENTRY_WAY[1]
    start = _frame_point(ENTRY[0] - ENTRY_WAY[0] * lead, ENTRY[1] - ENTRY_WAY[1] * lead)
    return start, heading, [("line", lead), ("arc", LANE_R, -2 * heading),
                            ("arc", LANE_R, heading)]


#: The tower's wall: its edge from west to east (the tower, south, on its right)
WALL_FOLD = WallFold(
    "Lava Works' tower wall", (SHEET_X[0], EDGE_Y), (SHEET_X[1], EDGE_Y),
    turtle_lane(*_lane_moves()), (TEXTURE, TEXTURE_FILE), SEED, top="the tower's top",
    before=BEFORE, line_from=ENTRY[1] - EDGE_Y, neon=NEON, look=LOOK)


def descent_way():
    """The descent's way at its start (its deck's line, lava_track.py)"""
    spec = next(d for d in DECK_SPECS if d["id"] == "lw-grilles")
    xy, _, _ = _deck_line(spec)
    w = xy[1] - xy[0]
    return w / np.hypot(*w)


def roof_line(rise=TOP - BASE):
    """The roof's road (map px, a point every ROOF_STEP px): from the lane's flat end
    where it is drawn (straight up the wall there) a bend left, then straight to the
    descent's start on its way; its bend's radius"""
    td, _, _ = WALL_FOLD.lane(rise)
    seen = WALL_FOLD.drawn(td[-1], rise)
    start = _frame_point(seen[0], seen[1])
    end = _frame_point(*DESCENT)
    way = descent_way()
    phi = math.atan2(way[0], way[1])
    dt, dd = end[0] - start[0], end[1] - start[1]
    # (r (1 - cos) + L sin = dt, r sin + L cos = dd)
    a = np.array([[1 - math.cos(phi), math.sin(phi)], [math.sin(phi), math.cos(phi)]])
    radius, run = np.linalg.solve(a, [dt, dd])
    pts, _, _ = turtle(start, 0.0, [("arc", float(radius), math.degrees(phi)),
                                    ("line", float(run))])
    (tdr, _) = _resampled(pts, ROOF_STEP)
    xy = np.stack([tdr[:, 0] + SHEET_X[0], tdr[:, 1] + EDGE_Y], 1)
    return xy, float(radius), float(run)


def _right_lane():
    """The right lane's centre line (lava_track.py pieces: map px), its distance along
    it, its height"""
    lane = next(p for p in pieces() if p["id"] == "lw-rubans-droite")
    return lane["xy"], lane["s"], lane["z"]


def ribbon_zone():
    """The twisted ribbons' zone (features.json, world/antigravity.ts AntiGravityZone),
    and its heights at its points"""
    xy, s, z = _right_lane()
    at = np.arange(ZONE_FROM, s[-1] - ZONE_FROM + ZONE_STEP / 2, ZONE_STEP)
    at[-1] = min(at[-1], s[-1] - ZONE_FROM)
    pts = np.stack([np.interp(at, s, xy[:, 0]), np.interp(at, s, xy[:, 1])], 1)
    zone = {"points": [[round(float(x), 1), round(float(y), 1)] for x, y in pts],
            "half": LANE_HALF, "curb": 0, "side": 1, "angle": ZONE_ANGLE,
            "flat": ZONE_FLAT, "ramp": ZONE_RAMP, "wall": True, "neon": NEON}
    return zone, np.interp(at, s, z)


def ribbons(piece_id, ribbon):
    """A ground piece's ribbon (island.json's roads, lava_track.py ribbon) as laid:
    the right lane's cut where the ridge's rock stands under its edge (as Valhalla's
    crater's, circuits.py ZONE_RIBBON: its curled road's mesh is the road there; the
    roads' evening, road_surface.py, leaves the rock as it is). A list of ribbons"""
    if piece_id != "lw-rubans-droite":
        return [ribbon]
    from circuits import ZONE_RIBBON, zone_frame, zone_wall_foot
    zone, _ = ribbon_zone()
    pts = np.array(ribbon, float)
    dist, s, _ = zone_frame(zone, pts[:, 0], pts[:, 1])
    under = (dist < 3) & (zone_wall_foot(zone, s) < LANE_HALF + ZONE_RIBBON)
    if not under.any():
        return [ribbon]
    k0, k1 = np.flatnonzero(under)[[0, -1]]
    # (a point short of it either side: the evening's band beyond the ribbon's edges
    # off the rock)
    return [r for r in (ribbon[:max(0, k0 - 1)], ribbon[k1 + 2:]) if len(r) >= 2]


def box():
    """The group's square (the twisted ribbons' decal's: the zone's surface is drawn
    from it, hub-antigravity.ts decalSurface)"""
    x, y, side = squares()[0]
    return [x, y, x + side, y + side]


def group(heights, cell):
    """features.json's group: the ribbons' zone and the tower's fold, from the island's
    heights as laid; the lava rising over the low lane (lava_track.py lava_rise)"""
    zone, _ = ribbon_zone()
    return {"id": GROUP, "name": NAME, "box": box(), "traps": [], "conveyors": [],
            "antiGravity": [zone, WALL_FOLD.fold(heights, cell, TOP - BASE)],
            "lavaRise": lava_rise(np.asarray(heights, float), cell)}


def group_parts(groups):
    """The zone and the fold in features.json's groups (None for either without)"""
    zone = fold = None
    for g in groups or ():
        if g.get("id") == GROUP:
            for section in g.get("antiGravity", []):
                if section.get("kind") == "fold" and "lane" in section:
                    fold = section
                elif "points" in section:
                    zone = section
    return zone, fold


# --- The relief
def _ridge_height(xx, yy):
    """The ridge's height at map points (NaN off it): the lane's height there plus the
    rock rising from its foot (circuits.py zone_wall_foot: under the curled half's top
    edge), its crest, its back down"""
    from circuits import ZONE_WALL_SLOPE, zone_frame, zone_wall_foot
    zone, z = ribbon_zone()
    pts = np.asarray(zone["points"], float)
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    _, s, u = zone_frame(zone, xx, yy)
    foot = zone_wall_foot(zone, s)
    up = (u - foot) * ZONE_WALL_SLOPE
    crest = RIDGE_RISE / ZONE_WALL_SLOPE + RIDGE_TOP
    back = RIDGE_RISE - (u - foot - crest) * RIDGE_BACK
    rise = np.minimum(np.minimum(up, RIDGE_RISE), back)
    inside = (u > foot) & (rise > 0) & (s >= -RIDGE_PAST) & (s <= arc[-1] + RIDGE_PAST)
    return np.where(inside, np.interp(s, arc, z) + rise, np.nan)


def _tower_mask(cols, rows, cell):
    """The tower's top's points (bool, the island's grid): TOWER's rectangle, its
    south-east corner cut square to the descent's way a cell past its start, every
    point with as many of its 3 x 3 inside as out (a median: no lone corner)"""
    x0, y0, x1, y1 = TOWER
    jj, ii = np.mgrid[0:rows, 0:cols]
    x, y = ii * cell, jj * cell
    way = descent_way()
    past = (x - DESCENT[0]) * way[0] + (y - DESCENT[1]) * way[1]
    mask = (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1) & (past <= cell)
    j0, j1 = int(y0 // cell) - 2, int(y1 // cell) + 3
    i0, i1 = int(x0 // cell) - 2, int(x1 // cell) + 3
    part = mask[j0:j1, i0:i1].astype(np.uint8)
    for _ in range(8):
        smooth = ndimage.median_filter(part, 3, mode="constant")
        if (smooth == part).all():
            break
        part = smooth
    mask[:] = False
    mask[j0:j1, i0:i1] = part > 0
    return mask


def _apron(h, lava, cell):
    """The forecourt: the lane's level over its flat start and the foot, eased into the
    floor round it (not the lava). Returns the points set level"""
    rows, cols = h.shape
    t0, t1 = -APRON_SIDE, SHEET_X[1] - SHEET_X[0] + APRON_SIDE
    d0, d1 = -APRON_BACK, RADIUS
    j0, j1 = int((EDGE_Y + d0 - APRON_EASE) // cell), int((EDGE_Y + d1) // cell) + 1
    i0 = int((SHEET_X[0] + t0 - APRON_EASE) // cell)
    i1 = int((SHEET_X[0] + t1 + APRON_EASE) // cell) + 2
    jj, ii = np.mgrid[j0:j1, i0:i1]
    t, d = ii * cell - SHEET_X[0], jj * cell - EDGE_Y
    out = np.hypot(np.maximum(0, np.maximum(t0 - t, t - t1)), np.maximum(0, d0 - d))
    out = np.where(d > d1, np.inf, out)
    share = np.clip(1 - out / APRON_EASE, 0, 1)
    share = share * share * (3 - 2 * share)
    wet = lava[j0:j1, i0:i1]
    patch = h[j0:j1, i0:i1]
    h[j0:j1, i0:i1] = np.where(wet, patch, patch + (BASE - patch) * share)
    level = np.zeros(h.shape, bool)
    level[j0:j1, i0:i1] = (out <= 0) & ~wet
    return level


def lay(fin, cell):
    """The ridge, the forecourt and the tower in the heights (fin["h"], px; the lava
    taken out under them), the roads' flags (the roof's road, the lane's flat start):
    after lava_track.py's bed (island1_map.py lay_lava_track). Returns the points
    the props are removed from, the roof's road's ribbon (px), its half width"""
    h, lava, attrs = fin["h"], fin["lava"], fin["attrs"]
    rows, cols = h.shape
    jj, ii = np.mgrid[0:rows, 0:cols]
    # The ridge (over its box only)
    zone, _ = ribbon_zone()
    pts = np.asarray(zone["points"], float)
    reach = 2 * LANE_HALF + RIDGE_RISE + RIDGE_PAST
    j0 = max(0, int((pts[:, 1].min() - reach) // cell))
    j1 = min(rows, int((pts[:, 1].max() + reach) // cell) + 2)
    i0 = max(0, int((pts[:, 0].min() - reach) // cell))
    i1 = min(cols, int((pts[:, 0].max() + reach) // cell) + 2)
    rock = _ridge_height(ii[j0:j1, i0:i1] * cell, jj[j0:j1, i0:i1] * cell)
    patch = h[j0:j1, i0:i1]
    up = np.isfinite(rock) & (np.nan_to_num(rock) > patch)
    patch[up] = rock[up]
    ridge = np.zeros(h.shape, bool)
    ridge[j0:j1, i0:i1] = up
    # (the rock and the curled lane's ground as laid: no road's ribbon there to even
    # them (`ribbons`), the low lane's would pull the lane's edge down to its level;
    # road_surface.py even_roads' `keep`)
    from circuits import zone_frame
    dist, along, u = zone_frame(zone, ii[j0:j1, i0:i1] * cell, jj[j0:j1, i0:i1] * cell)
    length = float(np.hypot(*np.diff(pts, axis=0).T).sum())
    # (from a cell in from its low edge: the ground beyond it the low lane's slope,
    # circuit_features.py's check the same)
    lane = (dist <= LANE_HALF + cell) & (u >= cell - LANE_HALF) & (along >= 0) & \
        (along <= length)
    if "walls_kept" not in fin:
        fin["walls_kept"] = np.zeros(h.shape, bool)
    fin["walls_kept"][j0:j1, i0:i1] |= up | lane
    # The forecourt, then the tower (over the forecourt's foot: its face's row)
    level = _apron(h, lava, cell)
    tower = _tower_mask(cols, rows, cell)
    h[tower] = np.maximum(h[tower], TOP)
    # (the lava out of the rock)
    dry = (ridge & (h > LAVA_H + 0.5)) | tower
    taken = int((lava & dry).sum())
    lava &= ~dry
    attrs &= np.where(dry, ~A_LAVA & 0xff, 0xff).astype(attrs.dtype)
    # The roads' flags: the roof's road, the lane's flat start on the forecourt
    roof, _, _ = roof_line()
    td, _, _ = WALL_FOLD.lane(TOP - BASE)
    start = WALL_FOLD.to_map(td[td[:, 1] <= 0])
    road = np.zeros(h.shape, bool)
    for line in (roof, start):
        b0 = max(0, int((line[:, 1].min() - HALF) // cell))
        b1 = min(rows, int((line[:, 1].max() + HALF) // cell) + 2)
        a0 = max(0, int((line[:, 0].min() - HALF) // cell))
        a1 = min(cols, int((line[:, 0].max() + HALF) // cell) + 2)
        d, _ = cKDTree(line).query(np.stack([ii[b0:b1, a0:a1].ravel() * cell,
                                             jj[b0:b1, a0:a1].ravel() * cell], 1))
        road[b0:b1, a0:a1] |= d.reshape(b1 - b0, a1 - a0) <= HALF
    road &= ~lava
    fin["road"] |= road
    attrs |= np.where(road, A_ROAD, 0).astype(attrs.dtype)
    gone = ridge | level | ndimage.binary_dilation(tower, iterations=1) | road
    print("lava tower: the ridge %d points (its crest %.0f px), the forecourt %d at %.0f, "
          "the tower %d at %.0f, %d lava points under them, the roads' flags %d" % (
              int(ridge.sum()), float(np.nanmax(np.where(ridge, h, np.nan))),
              int(level.sum()), BASE, int(tower.sum()), TOP, taken, int(road.sum())))
    ribbon = [[int(round(x)), int(round(y))] for x, y in roof[::12]]
    if ribbon[-1] != [int(round(roof[-1][0])), int(round(roof[-1][1]))]:
        ribbon.append([int(round(roof[-1][0])), int(round(roof[-1][1]))])
    return gone, ribbon, int(HALF), roof


def dress(fin, cell, prop_types, props):
    """The props in the way removed (on the tower and round it, the forecourt, the
    ridge and the zone's road, the wall's sheet's foot and ends: wall_fold.py clear),
    the tower's own placed (the furnace and its smoke, the lamp posts). Returns the
    props"""
    h = fin["h"]
    rows, cols = h.shape
    tower = _tower_mask(cols, rows, cell)
    near = ndimage.binary_dilation(tower, iterations=int(math.ceil(PROPS_CLEAR / cell)))
    x0, y0 = SHEET_X[0] - APRON_SIDE - PROPS_CLEAR, EDGE_Y - APRON_BACK - PROPS_CLEAR
    x1 = SHEET_X[1] + APRON_SIDE + PROPS_CLEAR
    zone, _ = ribbon_zone()
    pts = np.asarray(zone["points"], float)
    ridge = cKDTree(pts)
    reach = LANE_HALF + RIDGE_RISE + PROPS_CLEAR
    kept = []
    for p in props:
        x, y = p[1], p[2]
        j, i = min(rows - 1, max(0, round(y / cell))), min(cols - 1, max(0, round(x / cell)))
        if near[j, i] or (x0 <= x <= x1 and y0 <= y <= FOOT_Y):
            continue
        if ridge.query((x, y))[0] <= reach:
            continue
        kept.append(p)
    kept, foot = WALL_FOLD.clear(kept, prop_types)
    removed = len(props) - len(kept)
    # The tower's own: the furnace and its smoke, the lamp posts
    works, steam = prop_types.index("lavaworks"), prop_types.index("gorgesteam")
    post = prop_types.index("roofprop")
    fx, fy, turn, scale = FURNACE
    out = [[works, int(round(fx)), int(round(fy)), scale, turn, FURNACE_BIT],
           [steam, int(round(fx)), int(round(fy)), scale, turn, SMOKE_BIT]]
    roof, _, _ = roof_line()
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(roof, axis=0).T))]
    way = np.gradient(roof, axis=0)
    way /= np.hypot(way[:, 0], way[:, 1])[:, None]
    spots = list(POSTS_APRON)
    for at in np.arange(POST_EVERY / 2, s[-1] - POST_EVERY / 4, POST_EVERY):
        k = int(np.argmin(np.abs(s - at)))
        for side in (-1, 1):
            spots.append((roof[k][0] - way[k][1] * POST_OFF * side,
                          roof[k][1] + way[k][0] * POST_OFF * side))
    for x, y in spots:
        j, i = round(y / cell), round(x / cell)
        if not tower[j, i] and y > EDGE_Y:
            continue
        out.append([post, int(round(x)), int(round(y)), 100, 0, POST_BIT])
    lamps = len(out) - 2
    # (the roof's rail, clear of the lamp posts)
    for x, y, turn in roof_rails(cell):
        if any(math.hypot(x - px, y - py) < BARRIER / 2 + 2 for px, py in spots):
            continue
        out.append([post, int(round(x)), int(round(y)), 100, turn, BARRIER_BIT])
    print("lava tower: %d props removed (%d at the wall's foot and on its lane's ends), "
          "the furnace, %d lamp posts, %d barriers on the roof's edge" % (
              removed, foot, lamps, len(out) - 2 - lamps))
    return kept + out


def roof_rails(cell):
    """The roof's rail: its barriers (x, y, turn: degrees, the model's length along the
    edge), along the tower's top's outline (TOWER cut square to the descent's way a
    cell past its start, `_tower_mask`), RAIL_INSET px in"""
    x0, y0, x1, y1 = TOWER
    way = descent_way()
    # (the rectangle clipped by the cut: (p - DESCENT) . way <= cell)
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    poly = []
    for a, b in zip(corners, corners[1:] + corners[:1]):
        pa = (a[0] - DESCENT[0]) * way[0] + (a[1] - DESCENT[1]) * way[1] - cell
        pb = (b[0] - DESCENT[0]) * way[0] + (b[1] - DESCENT[1]) * way[1] - cell
        if pa <= 0:
            poly.append(a)
        if (pa <= 0) != (pb <= 0):
            t = pa / (pa - pb)
            poly.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    # (its edges moved in: each edge's inward normal, the corners where two meet)
    n = len(poly)
    lines = []
    for k in range(n):
        a, b = np.array(poly[k], float), np.array(poly[(k + 1) % n], float)
        e = (b - a) / np.hypot(*(b - a))
        inward = np.array([-e[1], e[0]])
        lines.append((a + inward * RAIL_INSET, e, inward))
    inset = []
    for k in range(n):
        (p, e, _), (q, f, _) = lines[k - 1], lines[k]
        t = np.linalg.solve(np.array([e, -f]).T, q - p)[0]
        inset.append(p + e * t)
    roof, _, _ = roof_line()
    road = cKDTree(roof)
    out = []
    for k in range(n):
        a, b = inset[k], inset[(k + 1) % n]
        length = float(np.hypot(*(b - a)))
        e = (b - a) / length
        inward = lines[k][2]
        turn = int(round(math.degrees(math.atan2(-inward[0], -inward[1])))) % 360
        count = int(math.ceil(length / BARRIER))
        for m in range(count):
            c = a + e * (m + 0.5) * length / count
            # (the north rim over the wall's sheet: the lane comes in there)
            if abs(c[1] - y0 - RAIL_INSET) < 1 and \
                    SHEET_X[0] - RAIL_SHEET <= c[0] <= SHEET_X[1] + RAIL_SHEET:
                continue
            # (the descent's mouth on the cut; nothing on the roof's road itself)
            mouth = abs((c[0] - DESCENT[0]) * way[1] - (c[1] - DESCENT[1]) * way[0])
            if abs(np.dot(e, way)) < 1e-3 and mouth < RAIL_ROAD:
                continue
            if road.query(c)[0] < HALF + 2:
                continue
            out.append((float(c[0]), float(c[1]), turn))
    return out


# --- The roof's decal
def decal(seed):
    """The roof's road painted as the wall's lane (a steel deck in strips, its neon
    borders, chevrons up its way): (its image, RGBA, a texel a px; its decal entry)"""
    from PIL import Image
    look = dict(WALL_FOLD.look)
    roof, _, _ = roof_line()
    reach = HALF + DECAL_MARGIN
    lo, hi = roof.min(axis=0) - reach, roof.max(axis=0) + reach
    size = int(math.ceil(max(hi - lo) / 64.0)) * 64
    mid = (lo + hi) / 2
    x0, y0 = int(round(mid[0] - size / 2)), int(round(mid[1] - size / 2))
    yy, xx = np.mgrid[0:size, 0:size]
    x, y = x0 + xx + 0.5, y0 + yy + 0.5
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(roof, axis=0).T))]
    dist, k = cKDTree(roof).query(np.stack([x.ravel(), y.ravel()], 1))
    dist, k = dist.reshape(x.shape), k.reshape(x.shape)
    way = np.gradient(roof, axis=0)
    way /= np.hypot(way[:, 0], way[:, 1])[:, None]
    side = (x - roof[k, 0]) * -way[k, 1] + (y - roof[k, 1]) * way[k, 0]
    # (past its two ends: not on it)
    t = (x - roof[k, 0]) * way[k, 0] + (y - roof[k, 1]) * way[k, 1]
    on = (dist <= HALF) & ~((k == 0) & (t < -0.5)) & ~((k == len(roof) - 1) & (t > 0.5))
    along = s[k] + np.where((k == 0) | (k == len(roof) - 1), t, 0)
    g = np.random.default_rng(seed)
    grain = g.random(x.shape)
    step = look["deck_step"]
    strip = np.floor(np.maximum(along, 0) / step).astype(int)
    tone = g.integers(0, len(look["deck_shades"]), strip.max() + 2)
    rgb = np.array(look["deck_shades"], float)[tone[strip]] * \
        (0.92 + 0.16 * grain)[..., None]
    rgb[(along % step) < 1.0] = look["deck_joint"]
    chevron = (np.abs(side) <= look["chevron_half"]) & \
        ((along + np.abs(side) * 0.8) % look["chevron_step"] < look["chevron_wide"])
    rgb[chevron] = look["chevron"]
    # (the hazard stripes at the descent's start)
    end = along > s[-1] - look["stripe_end"]
    stripe = np.floor((side + along) / 6) % 2 == 0
    rgb[end & stripe] = look["stripes"][0]
    rgb[end & ~stripe] = look["stripes"][1]
    wide = look["edge_wide"]
    rgb[dist >= HALF - wide] = look["edge"]
    rgb[np.abs(dist - (HALF - wide / 2)) < 1.0] = look["edge_core"]
    alpha = np.where(on, np.clip(HALF - dist + 0.5, 0, 1), 0.0) * 255
    image = Image.fromarray(np.clip(np.round(np.dstack([rgb, alpha])), 0, 255)
                            .astype(np.uint8), "RGBA")
    return image, {"x": x0, "y": y0, "size": size, "fade": 0, "bare": True,
                   "smooth": True, "crisp": True}


# --- Its check
def check(info, h, attrs, props, groups):
    """An exported island's: (problems, report). The zone and the fold in
    features.json as this module has them; the wall (wall_fold.py check: its foot and
    rim level, the forecourt, the lane in its sheet, nothing in its way) and the lap
    across it (from the ribbons' end, the seam, the roof's road to the descent's
    start); the roof level under its road; the ridge under the zone's curled half and
    standing over it beyond; no prop on the roof's road"""
    from boost_pads import height_at
    from circuits import zone_frame, zone_wall_foot
    cell = info["cell"]
    types = info.get("propTypes")
    problems, report = [], {}
    zone, fold_ = group_parts(groups)
    mine, _ = ribbon_zone()
    if zone is None or zone["points"] != mine["points"] or \
            any(zone.get(k) != mine[k] for k in ("half", "side", "angle", "flat", "ramp")):
        problems.append("lava tower: features.json's ribbons' zone is not this module's")
    roof, radius, run = roof_line()

    def lap(f):
        xy, (sx, sy) = WALL_FOLD.line(f)
        td, _, _ = WALL_FOLD.lane(f["rise"])
        seen = WALL_FOLD.drawn(td[-1], f["rise"], f["base"])
        gaps = (float(np.hypot(*(xy[0] - np.array(ENTRY)))),
                float(np.hypot(xy[-1][0] + sx - roof[0][0], xy[-1][1] + sy - roof[0][1])),
                float(np.hypot(*(roof[-1] - np.array(DESCENT)))))
        more = []
        if max(gaps) > 2.0 or abs(seen[1] - (xy[-1][1] + sy)) > 0.5:
            more.append("lava tower: its line %.1f px from the ribbons' end, %.1f from "
                        "the roof's road past the seam, the road %.1f from the "
                        "descent" % gaps)
        return more, max(gaps), (math.hypot(sx, sy), 0.0)

    more, wall = WALL_FOLD.check(fold_, h, cell, props, types, lap)
    problems += more
    report["wall"] = wall.get("wall", "")
    # The roof under its road, level
    way = np.gradient(roof, axis=0)
    way /= np.hypot(way[:, 0], way[:, 1])[:, None]
    side = np.stack([-way[:, 1], way[:, 0]], 1)
    under = np.concatenate([roof[::4] + side[::4] * a
                            for a in np.arange(-HALF, HALF + 1, 13)])
    ground = np.array([height_at(h, cell, x, y) for x, y in under])
    if np.abs(ground - TOP).max() > 0.5:
        k = int(np.abs(ground - TOP).argmax())
        problems.append("lava tower: the roof not level under its road at (%.0f, %.0f): "
                        "%.1f px" % (under[k][0], under[k][1], ground[k]))
    flags = np.array([attrs[int(round(y / cell)), int(round(x / cell))] for x, y in roof])
    if (flags & A_ROAD == 0).any():
        problems.append("lava tower: the roof's road off the road's flag")
    # The ridge: under the curled half (its foot inside its top edge), over it beyond
    if zone is not None:
        pts = np.asarray(zone["points"], float)
        _, z = ribbon_zone()
        way = np.gradient(pts, axis=0)
        way /= np.hypot(way[:, 0], way[:, 1])[:, None]
        right = np.stack([-way[:, 1], way[:, 0]], 1)
        arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
        strong = (arc >= ZONE_RAMP) & (arc <= arc[-1] - ZONE_RAMP)
        lane_h = np.array([height_at(h, cell, x, y) for x, y in pts])
        if np.abs(lane_h - z).max() > 1.0:
            problems.append("lava tower: the right lane %.1f px off its profile" %
                            np.abs(lane_h - z).max())
        crest = np.array([max(height_at(h, cell, *(p + r * u)) for u in (56, 64, 72))
                          for p, r in zip(pts[strong], right[strong])])
        low = float((crest - z[strong]).min()) if strong.any() else 0.0
        if low < RIDGE_RISE * 0.6:
            problems.append("lava tower: the ridge only %.0f px over the lane" % low)
        _, s_pts, _ = zone_frame(zone, pts[:, 0], pts[:, 1])
        foot = zone_wall_foot(zone, s_pts)
        report["ridge"] = "its crest %.0f px over the twisted lane at least (its foot " \
            "%.0f..%.0f px right of the lane's centre)" % (low, foot.min(), foot.max())
    # The roof's rail: a barrier all along its edge but where the lap comes and goes
    rails = [(p[1], p[2]) for p in props or ()
             if types and types[p[0]] == "roofprop" and p[5] == BARRIER_BIT and
             TOWER[0] <= p[1] <= TOWER[2] and TOWER[1] <= p[2] <= TOWER[3]]
    wanted = roof_rails(cell)
    missing = [w for w in wanted
               if not any(math.hypot(w[0] - x, w[1] - y) < 1.5 for x, y in rails)]
    if props is not None and len(missing) > 2:
        problems.append("lava tower: %d of the roof's %d barriers missing, first at "
                        "(%.0f, %.0f)" % (len(missing), len(wanted), *missing[0][:2]))
    south = [w for w in wanted if abs(w[1] - TOWER[3] + RAIL_INSET) < 1]
    for x, y, _ in south:
        if height_at(h, cell, x, y) < TOP - 0.5:
            problems.append("lava tower: a barrier off the roof at (%.0f, %.0f)" % (x, y))
            break
    report["rail"] = "%d barriers on the roof's edge (%d on its south side)" % (
        len(rails), len(south))
    if props:
        xy = np.array([[p[1], p[2]] for p in props], float)
        d, _ = cKDTree(roof).query(xy)
        for k in np.flatnonzero(d <= HALF):
            problems.append("lava tower: a prop (%s) at (%.0f, %.0f) on the roof's road" % (
                types[props[k][0]] if types else props[k][0], *xy[k]))
    # The lava rising over the low lane (lava_track.py check_rise)
    more, rise = check_rise(h, cell, groups)
    problems += more
    report.update(rise)
    report["roof"] = "its road %.0f px (a bend of %.0f px, %.0f straight) at %.0f px from " \
        "(%.0f, %.0f) to the descent (%.0f, %.0f)" % (
            radius * math.atan2(*descent_way()) + run, radius, run, TOP, roof[0][0],
            roof[0][1], *DESCENT)
    return problems, report


def views(out_dir, info, heights, attrs, groups):
    """etape2-antigrav-dessus.png: the relief from above round the ribbons' end and the
    tower, the zone, the wall's sheet where it is seen and where the physics has it,
    the roof's road"""
    from PIL import Image, ImageDraw, ImageFont
    cell = info["cell"]
    x0, y0, x1, y1 = 22150, 4850, 22850, 6150
    k = 0.5
    h = np.asarray(heights, float)
    gx, gy = np.meshgrid(np.arange(x0, x1, 1 / k), np.arange(y0, y1, 1 / k))
    z = ndimage.map_coordinates(h, [gy / cell, gx / cell], order=1, mode="nearest")
    flags = ndimage.map_coordinates(np.asarray(attrs), [gy / cell, gx / cell], order=0,
                                    mode="nearest")
    shade = np.clip(0.75 + 0.5 * (np.gradient(z, axis=1) - np.gradient(z, axis=0)) * k,
                    0.3, 1.4)
    v = np.clip((z - LAVA_H) / 160.0, 0, 1)
    rgb = np.stack([70 + 120 * v, 60 + 110 * v, 56 + 100 * v], -1) * shade[..., None]
    rgb[(flags & A_ROAD) > 0] *= np.array([0.8, 0.85, 1.1])
    rgb[(flags & A_LAVA) > 0] = (236, 96, 24)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).convert("RGBA")
    over = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(over)

    def at(x, y):
        return ((x - x0) * k, (y - y0) * k)

    zone, fold_ = group_parts(groups)
    if zone:
        pts = np.asarray(zone["points"], float)
        draw.line([at(*p) for p in pts], fill=(58, 168, 255, 255), width=2)
    if fold_:
        td, _, _ = WALL_FOLD.lane(fold_["rise"])
        phys = WALL_FOLD.to_map(td)
        draw.line([at(*p) for p in phys], fill=(255, 255, 255, 200), width=2)
        seen = WALL_FOLD.drawn(td, fold_["rise"])
        draw.line([at(p[0], p[1]) for p in seen], fill=(255, 220, 60, 255), width=3)
        depth = fold_["depth"]
        draw.rectangle([at(SHEET_X[0], EDGE_Y), at(SHEET_X[1], EDGE_Y + depth)],
                       outline=(255, 255, 255, 160))
    roof, _, _ = roof_line()
    draw.line([at(*p) for p in roof], fill=(255, 220, 60, 255), width=3)
    img = Image.alpha_composite(img, over).convert("RGB")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 12)
    except OSError:
        font = ImageFont.load_default()
    for text, (x, y) in (("fin des rubans", ENTRY), ("départ des grilles", DESCENT)):
        draw.text(at(x + 10, y), text, fill="white", font=font, stroke_width=2,
                  stroke_fill="black")
    draw.text((6, 6), "Lava Works — rubans tordus (bleu) et mur de la tour (jaune : vu, "
              "blanc : physique)", fill="white", font=font, stroke_width=2,
              stroke_fill="black")
    os.makedirs(out_dir, exist_ok=True)
    img.save(os.path.join(out_dir, "etape2-antigrav-dessus.png"))


def selftest():
    """The lane from the ribbons' end through the S to the sheet's end, its bends'
    radius; the roof's road from the seam to the descent"""
    rise = TOP - BASE
    td, s, radius = WALL_FOLD.lane(rise)
    xy, _ = WALL_FOLD.line({"rise": rise})
    assert np.hypot(*(xy[0] - np.array(ENTRY))) < 1.0, xy[0]
    assert abs(td[0][1] + BEFORE) < 1e-6 and abs(td[-1][1] - WALL_FOLD.depth_of(rise)) < 1e-6
    assert radius - HALF >= 40, radius
    assert td[:, 0].min() - HALF >= 8 and td[:, 0].max() + HALF <= SHEET_X[1] - SHEET_X[0] - 8
    # (the S's second bend over before the rim's bend)
    pts, _, _ = turtle(*_lane_moves())
    assert pts[-1][1] < math.pi * RADIUS / 2 + rise - 2 * RADIUS, pts[-1]
    roof, r, run = roof_line(rise)
    assert r - HALF >= 40 and run >= 0, (r, run)
    assert np.hypot(*(roof[-1] - np.array(DESCENT))) < 0.5
    seen = WALL_FOLD.drawn(td[-1], rise)
    assert np.hypot(seen[0] - roof[0][0], seen[1] - roof[0][1]) < 1e-6
    assert abs(seen[1] - (EDGE_Y + 2 * RADIUS + AFTER)) < 1e-6
    zone, z = ribbon_zone()
    assert len(zone["points"]) > 50 and z.max() - z.min() < 12
    tex = WALL_FOLD.texture(rise)
    assert tex.shape[2] == 4 and tex[0, 0, 3] == 0
    print("lava tower: OK (lane %.0f px, bends %.0f px; the roof's road %.0f px, its "
          "bend %.0f px)" % (s[-1], radius, run + r * math.atan2(*descent_way()), r))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    argv = sys.argv[1:]
    if "--test" in argv:
        selftest()
        return
    out_dir = None
    if "--views" in argv:
        k = argv.index("--views")
        out_dir = argv[k + 1]
        del argv[k:k + 2]
    write = "--write" in argv
    argv = [a for a in argv if a != "--write"]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    if not write and not out_dir:
        print("wrote %s" % WALL_FOLD.write_texture(TOP - BASE))
        return
    from check_island import load
    info, heights, attrs, _, props = load(base)
    path = os.path.join(base, "features.json")
    data = json.load(open(path))
    if write:
        data["circuits"] = [g for g in data["circuits"] if g["id"] != GROUP] + \
            [group(heights, info["cell"])]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print("wrote the ribbons' zone and the tower's fold into %s" % path)
    problems, report = check(info, np.asarray(heights, float), attrs, props,
                             data["circuits"])
    for key, value in report.items():
        print("%s: %s" % (key, value))
    if out_dir:
        views(out_dir, info, heights, attrs, data["circuits"])
        print("views: %s" % out_dir)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
