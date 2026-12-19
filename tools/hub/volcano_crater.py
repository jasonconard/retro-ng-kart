"""
Lava Works in the volcano, step 1: the terrain (docs/nuit/lava-works/cahier.md, its
plans 0-situation.png and 1-trace.png). The volcano grown (its foot ~1.3x wider) round a
great crater with a flat floor, where the race will be laid (its track over the floor,
the next step: none here):

- the volcano (`relief`, called by island1_map.py's generate in place of its old cone):
  a broad low cone round VOLCANO_CENTRE (BASE_R, BASE_H), its flanks' ravines as they
  were; on it the crater's ring, round CENTRE (north-west of the cone's middle: the
  valley of forges, forge_valley.py, stays at its south-east foot, below the ring's
  outer wall): the floor (FLOOR_R, flat at FLOOR_H), the wall (steep, a ledge part way
  up: WALL, LEDGE), the crest (level to CREST_R at RIM_H, uneven by CREST_ROUGH), the
  outer wall falling back to the cone over OUTER px (wider on the west, where the rim
  road climbs it in lacets: OUTER_WEST); the wall's foot and crest wander a little
  round (WANDER);
- the lava (`lava_mask`, the island's lava: finalize sets it level at LAVA_H, a kart
  falling in is fished out): POOLS dug into the floor (the great lake round the
  chimney, its south-east basin, the north-west ravine, the low west zone of
  1-trace.png), their banks easing down to them (BANK px); the chimney (VENT) a cone of
  rock in the lake, its mouth dipped. A ring FREE px wide along the wall's foot and the
  floor's south (the stands') left dry and flat;
- the rim road (`RIM_ROAD`: one of island1_map.py's ROADS, in place of the old spur
  road to Lava Works' causeway, so no other road's meander moves): off the island's
  road south-west of the volcano, north up its foot, three legs of lacets up the west
  outer wall (two hairpins), then along the crest to the belvedere on the north rim
  (BELVEDERE: parapets and a bench, `dress`);
- the plunge (`lay_plunge`): from the belvedere a ramp cut into the inner wall, down
  along it clockwise to the floor (PLUNGE: a steep one, ~38 %), the wall above it, a
  cliff below it to the floor; its road's flag, its ribbon (an approach of
  island.json's roads), parapets along its edge;
- the forges' tunnel (`lay_tunnel`): from the island's road at the valley of forges'
  mouth (the nearest point to TUNNEL_FOOT) straight toward the crater's middle,
  through the ring to its floor (south-south-east), one grade from the road to the
  floor; bored where the ground stands HEAD_ROOM px over its floor (tunnels.py's kind,
  no roof: the island's light as under any tunnel, the mine's box untouched), its
  approaches cut, its portals industrial (`tunnel`, Gorge rouage's setts and gear
  round the mouth), its sections sooty, a lantern every other;
- the crater's floor, the plunge and the tunnel a circuit's ground to the modules after
  them (fin["circuit"]: no plant, stone, trail, stream nor animal on them: the track
  comes next);
- the glow (`light`): the lava's light on the crater's walls and floor at night, a box
  of the island's glow map (an orange halo seen from far over the rim).

Lava Works' former causeway (circuits.py) is no longer laid into the island; its
race's own map stays the game's. The site `lava-works` is on the floor, south, by the
future stands (SITE).

Its random numbers: the island's SEED + 7100 (the wall's and crest's wander, a noise
read by angle round the crater; the tunnel's first lantern).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from tunnels import (A_PORTAL, A_TUNNEL, AIRBORNE, DRIVE_HALF, HEAD, HEAD_HALF,
                     RIBBON_STOP, SECTION, SIDE, STRIP, TUBE_HALF)

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 7100
SEED = 1987 + 7100

# --- The volcano's cone
#: Its middle (map px: island1_map.py VOLCANO's), its foot's radius (px: 1.3x the old
#: 2 150), its height at the middle (px; buried under the crater), its profile's power
VOLCANO_CENTRE = (24084.0, 5939.0)
BASE_R = 2795.0
BASE_H = 450.0
BASE_POW = 1.6

# --- The crater
#: Its middle (map px): 750 px north-west of the cone's, the valley of forges at the
#: ring's south-east foot (its forges off the outer wall)
CENTRE = (23547.0, 5417.0)
#: The floor's radius (px: 2 640 across), the wall's top (the crest begins), the
#: crest's outer edge (px)
FLOOR_R = 1320.0
WALL_R = 1520.0
CREST_R = 1600.0
#: Heights (px): the floor, the crest, the lava's surface
FLOOR_H = 170.0
RIM_H = 640.0
LAVA_H = 145.0
#: The wall's profile (shares of its width, of its rise): steep to the ledge, the ledge
#: (a corniche, rising a little), steep again to the crest
LEDGE = ((0.34, 0.42), (0.48, 0.48))
#: The outer wall's width (px) all round, on the west (the lacets' side) and on the
#: south-east (the valley of forges at its foot): (width, its middle and half spread,
#: degrees, 0 east, 90 south)
OUTER = 700.0
OUTER_WEST = (1700.0, 150.0, 70.0)
OUTER_FORGES = (300.0, 40.0, 40.0)
#: The ring's wander (px, the wall's foot and crest moved in and out by angle) and the
#: crest's unevenness (px up and down), their features (lobes round)
WANDER = 22.0
CREST_ROUGH = 16.0
LOBES = (5, 9, 14)

# --- The lava (px, from CENTRE: dx, dy, radius along, across, angle degrees); its
#: banks: px from the lava's edge up to the floor
POOLS = [
    # the great lake round the chimney, its south-east basin
    (109.0, 146.0, 400.0, 400.0, 0.0),
    (273.0, 546.0, 215.0, 200.0, 30.0),
    # the ravine under the rings' jump (north-west: across its flight, lava_track.py
    # FLIGHT, its ramp and its landing on dry ground beyond its banks)
    (-311.0, -772.0, 90.0, 150.0, 162.0),
    # the low west zone along the twisted ribbons (lava_track.py S7: their two lanes
    # over it, the lava round them)
    (-886.0, -36.0, 300.0, 210.0, 118.0),
]
BANK = 60.0
#: The chimney in the lake (px from CENTRE: dx, dy; its foot's radius, height over the
#: lava, its mouth's radius and dip)
VENT = (109.0, 146.0, 95.0, 70.0, 26.0, 18.0)
#: px along the wall's foot kept dry and flat (the track's ring)
FREE = 250.0

#: The site: on the floor, south, by the future stands (px from CENTRE): on the
#: track's start straight (lava_track.py S1), its arch over its start line (S1's
#: start + START: the race launched from there, lava_race.py)
SITE = (-70.0, 960.0)
#: The volcano observatory (open_lands.py): on the north-east rim, over the plunge
#: (degrees, radius px)
OBSERVATORY = (305.0, CREST_R - 20.0)

# --- The rim road (degrees round CENTRE, 0 east, 90 south; px from it)
#: Its start on the island's road south-west of the volcano (map px: a point of that
#: road), its way north up the volcano's foot (map px)
RIM_START = (22527.0, 9102.0)
RIM_FOOT = [(22420.0, 8620.0)]
#: The legs: (from degrees, height px) -> (to degrees, height px), each point at the
#: radius where the outer wall (its noise left out) stands that high: a steady climb
#: across the wall; a hairpin between two (half a circle, climbing the rest); the last
#: one onto the crest
LEGS = [((126.0, 110.0), (166.0, 300.0)),
        ((166.0, 360.0), (126.0, 530.0)),
        ((126.0, 590.0), (185.0, None))]
#: The crest road on to the belvedere (degrees, radius px)
BELVEDERE = (258.0, CREST_R - 40.0)
#: px between two points of its line
ROAD_STEP = 48.0

# --- The plunge: from the belvedere along the inner wall down to the floor (degrees,
#: radius px at its top and at its foot), its half width (px: the road's flag, its
#: flat core), the wall above it and the cliff below it (px per px), how far (px) out
#: of its edge each is cut
PLUNGE = ((262.0, WALL_R + 10.0), (322.0, FLOOR_R - 70.0))
PLUNGE_HALF = 34.0
#: px level on the crest at its top
PLUNGE_TOP = 64.0
ROAD_HALF = 28.0
PLUNGE_UP = 3.0
#: The crest's slope (px per px) down to its level top (lay_plunge)
PLUNGE_SADDLE = 0.35
PLUNGE_DOWN = 2.2
PLUNGE_REACH = 260.0
#: Its parapets along its inner edge (px apart, px out of its line)
PARAPET_STEP = 34.0
PARAPET_OUT = 40.0

# --- The tunnel
#: Its foot: the island's road's point nearest this (map px: the valley of forges'
#: mouth, the road climbing to its end); the axis toward CENTRE, the tube's floor one
#: grade from the road to the crater's floor (met where the axis crosses FLOOR_R)
TUNNEL_FOOT = (24687.0, 7689.0)
#: Bored where the ground stands this far over the floor's line (px; the rock over
#: the tube at least COVER px)
HEAD_ROOM = 90.0
COVER = 60.0
#: px past the floor's edge the grade meets the floor (the engine reads a tunnel's
#: floor on along its grade out of its portals: no level stretch at its mouth)
MEET = 80.0
#: The approaches' flat core (half, px), the cut's reach (px), the inner approach on
#: across the floor (px past FLOOR_R)
CUT_HALF = 40.0
REACH = 220.0
INNER_RUN = 120.0
#: The portals' and sections' variants (hub-props.ts tunnelParts, tunnelSectionParts):
#: a lantern, Gorge rouage's setts, the gear round the mouth (an industrial portal),
#: the sooty lining
LAMP, GORGE, GEAR, SOOT = 1, 8, 16, 16
#: A sloped prop's code (island.ts SLOPED_PROPS: gorge_back.py's)
SLOPE_SPAN = 32
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32
#: px: a prop where the ground moved more than this removed
MOVED = 3.0

# --- The glow: spots along the lava's edge (px apart), their colour, strength,
#: spread (cells); the box's margin (cells)
GLOW_STEP = 160.0
GLOW_COLOR = (255, 120, 40)
GLOW_POWER = 0.55
GLOW_SPREAD = 9.0
GLOW_PAD = 14


def _ease(t, ends=0.12):
    """0..1 along t (0..1), its slope eased in and out over `ends` of it at each end"""
    t = np.clip(np.asarray(t, float), 0, 1)
    out = np.where(t < ends, t * t / (2 * ends),
                   np.where(t > 1 - ends, 1 - ends - (1 - t) ** 2 / (2 * ends),
                            t - ends / 2))
    return out / (1 - ends)


def _smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _wave(angle, amplitude, seed):
    """A smooth noise round the crater (by angle, radians): a few lobes, their phases
    drawn from `seed`"""
    rng = np.random.default_rng(seed)
    out = np.zeros_like(angle)
    for k, lobes in enumerate(LOBES):
        out += np.sin(angle * lobes + rng.uniform(0, 2 * math.pi)) / (k + 1)
    return out * amplitude / sum(1.0 / (k + 1) for k in range(len(LOBES)))


def outer_width(angle):
    """The outer wall's width (px) at an angle round CENTRE (radians)"""
    out = np.full(np.shape(angle), OUTER)
    for width, middle, spread in (OUTER_WEST, OUTER_FORGES):
        d = np.abs((np.degrees(angle) - middle + 180.0) % 360.0 - 180.0)
        w = np.where(d < spread, np.cos(d / spread * math.pi / 2) ** 2, 0.0)
        out = out + (width - OUTER) * w
    return out


def wall_profile(u):
    """The wall's rise (0 at its foot, 1 at the crest) at u (0..1 across it)"""
    (u0, g0), (u1, g1) = LEDGE
    low = g0 * _smooth(u / u0) ** 0.8
    ledge = g0 + (g1 - g0) * np.clip((u - u0) / (u1 - u0), 0, 1)
    high = g1 + (1 - g1) * (1 - (1 - np.clip((u - u1) / (1 - u1), 0, 1)) ** 1.6)
    return np.where(u < u0, low, np.where(u < u1, ledge, high))


def polar(px, py):
    """(radius px, angle radians) round CENTRE"""
    dx, dy = px - CENTRE[0], py - CENTRE[1]
    return np.hypot(dx, dy), np.arctan2(dy, dx)


def at(deg, radius):
    """The map px point at (degrees, radius px) round CENTRE"""
    a = math.radians(deg)
    return CENTRE[0] + radius * math.cos(a), CENTRE[1] + radius * math.sin(a)


def relief(px, py, n_wide, n_ravine, n_fine):
    """The volcano (px over 0, map px points `px`, `py`) and the crater's ring's mask
    (its crest and all inside: the island's own ground replaced there, not raised).
    `n_wide`, `n_ravine`, `n_fine`: the island's noises its old cone was drawn with
    (fbm(60, 3), fbm(30, 2), fbm(16, 3)): the flanks' ravines and roughness"""
    # The cone, its ravines (the old cone's)
    rv = np.hypot(px - VOLCANO_CENTRE[0], py - VOLCANO_CENTRE[1]) * (1 + 0.12 * n_wide)
    base = np.clip(1 - rv / BASE_R, 0, 1) ** BASE_POW * BASE_H
    angle_v = np.arctan2(py - VOLCANO_CENTRE[1], px - VOLCANO_CENTRE[0])
    ravines = np.abs(np.sin(angle_v * 9 + n_ravine * 3)) ** 0.5
    rough = 1 + 0.06 * n_fine
    base *= (1 - 0.14 * (1 - ravines)) * rough
    # The ring
    r, a = polar(px, py)
    r = r - _wave(a, WANDER, SEED)
    crest = RIM_H + _wave(a, CREST_ROUGH, SEED + 1)
    u = (r - FLOOR_R) / (WALL_R - FLOOR_R)
    # (the wall's benches, each held level across it: lava_walls.py)
    from lava_walls import benches
    u = benches(u, a)
    wall = FLOOR_H + (crest - FLOOR_H) * wall_profile(np.clip(u, 0, 1))
    t = (r - CREST_R) / outer_width(a)
    fall = 1 - _smooth(t)
    # (the outer wall's gullies: the old cone's ravines, deeper down)
    fall_h = base + (crest - base) * fall * (1 - 0.10 * (1 - ravines) * _smooth(t * 2))
    h = np.where(r < FLOOR_R, FLOOR_H, np.where(r < WALL_R, wall,
                 np.where(r < CREST_R, crest, np.maximum(base, fall_h))))
    return h, r < CREST_R


def lava_mask(px, py):
    """The crater's lava (map px points) and the floor's depth under FLOOR_H (px: the
    pools dug, their banks): (mask, depth)"""
    depth = np.zeros(np.shape(px))
    lava = np.zeros(np.shape(px), bool)
    for dx, dy, ra, rb, deg in POOLS:
        c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        x, y = px - CENTRE[0] - dx, py - CENTRE[1] - dy
        e = np.hypot((x * c + y * s) / ra, (-x * s + y * c) / rb)
        # (px from the edge, along the shorter radius: the banks as wide all round)
        d = (e - 1) * min(ra, rb)
        lava |= d < 0
        depth = np.maximum(depth, (FLOOR_H - LAVA_H) * (1 - _smooth(d / BANK)))
    vx, vy, vr, vh, mr, md = VENT
    dv = np.hypot(px - CENTRE[0] - vx, py - CENTRE[1] - vy)
    cone = vh * (1 - np.clip(dv / vr, 0, 1)) ** 1.3 - md * (1 - _smooth(dv / mr))
    rock = (dv < vr) & (cone > 4.0)
    depth = np.where(rock, np.minimum(depth, (FLOOR_H - LAVA_H) - cone), depth)
    lava &= ~rock
    # (the falls' pools at the wall's foot: lava_walls.py)
    from lava_walls import pools
    fall_lava, fall_depth = pools(px, py)
    return lava | fall_lava, np.maximum(depth, fall_depth)


def site_px():
    """The site `lava-works` (map px)"""
    return CENTRE[0] + SITE[0], CENTRE[1] + SITE[1]


def observatory_px():
    """The volcano observatory's place (map px, whole)"""
    a = math.radians(OBSERVATORY[0])
    return (int(round(CENTRE[0] + OBSERVATORY[1] * math.cos(a))),
            int(round(CENTRE[1] + OBSERVATORY[1] * math.sin(a))))


def _arc(a0, r0, a1, r1):
    """A leg round CENTRE (degrees, radius px), a point every ROAD_STEP px"""
    n = max(2, int(abs(math.radians(a1 - a0)) * (r0 + r1) / 2 / ROAD_STEP))
    return [at(a0 + (a1 - a0) * k / n, r0 + (r1 - r0) * k / n) for k in range(n + 1)]


def radius_at(deg, height):
    """The radius (px) where the outer wall (its noise left out) stands `height` px
    at an angle (degrees); None: the crest's road (CREST_R - 40)"""
    if height is None:
        return CREST_R - 40.0
    rs = np.arange(CREST_R, CREST_R + 2600.0, 4.0)
    a = math.radians(deg)
    zero = np.zeros(len(rs))
    h, _ = relief(CENTRE[0] + rs * math.cos(a), CENTRE[1] + rs * math.sin(a), zero, zero,
                  zero)
    return float(rs[int(np.argmax(h <= height))])


def _leg(a0, z0, a1, z1):
    """A leg climbing steadily from (a0 degrees, z0 px high) to (a1, z1)"""
    n = 24
    out = []
    for k in range(n + 1):
        t = k / n
        z = None if z1 is None and k == n else \
            z0 + ((RIM_H if z1 is None else z1) - z0) * t
        r = radius_at(a0 + (a1 - a0) * t, z)
        out.append((a0 + (a1 - a0) * t, r))
    pts = []
    for (ua, ur), (va, vr) in zip(out, out[1:]):
        pts += _arc(ua, ur, va, vr)[:-1]
    return pts + [at(*out[-1])]


def _hairpin(p, q, ahead):
    """A hairpin from p to q (map px), bulging `ahead` (the way the leg ran): a half
    circle round their middle"""
    p, q = np.asarray(p), np.asarray(q)
    m = (p + q) / 2
    radius = np.hypot(*(p - m))
    b = np.asarray(ahead) / np.hypot(*ahead) * radius
    return [tuple(m + (p - m) * math.cos(f) + b * math.sin(f))
            for f in np.linspace(0, math.pi, 7)[1:-1]]


def rim_road():
    """The rim road (map px points): from the island's road up the foot, the lacets,
    the crest road to the belvedere"""
    pts = [RIM_START] + RIM_FOOT
    for k, ((a0, z0), (a1, z1)) in enumerate(LEGS):
        leg = _leg(a0, z0, a1, z1)
        if k:
            prev = np.asarray(pts[-1]) - np.asarray(pts[-2])
            pts += _hairpin(pts[-1], leg[0], prev)
        pts += leg
    pts += _arc(LEGS[-1][1][0], CREST_R - 40.0, *BELVEDERE)[1:]
    return pts


RIM_ROAD = rim_road()


def plunge_line(top_h=RIM_H):
    """The plunge's centreline (map px, every 8 px) and its height along it (px): from
    the crest at the belvedere down to the floor, one grade. `top_h`: its level on the
    crest, the belvedere's road's (`belvedere_h`: a step up to the crest's RIM_H
    between them stopped the karts)"""
    (a0, r0), (a1, r1) = PLUNGE
    n = 400
    t = np.linspace(0, 1, n)
    ang = np.radians(a0 + (a1 - a0) * t)
    rad = r0 + (r1 - r0) * t
    pts = np.c_[CENTRE[0] + rad * np.cos(ang), CENTRE[1] + rad * np.sin(ang)]
    # (its line from the belvedere's road on: no crest left between them)
    bx, by = at(*BELVEDERE)
    lead = np.linspace(0, 1, 16, endpoint=False)[:, None]
    pts = np.r_[np.array([bx, by]) + (pts[0] - np.array([bx, by])) * lead, pts]
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    u = np.arange(0, s[-1], 8.0)
    line = np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])]
    # (level at the floor over its last stretch, past the wall's foot)
    r_line = np.hypot(line[:, 0] - CENTRE[0], line[:, 1] - CENTRE[1])
    foot = int(np.argmax(r_line <= FLOOR_R - 20.0))
    z = np.full(len(line), FLOOR_H)
    # (level on the crest over its first PLUNGE_TOP px, then down eased in and out)
    top = plunge_top(line)
    t = np.linspace(0, 1, foot + 1 - top)
    z[:top] = top_h
    z[top:foot + 1] = top_h + (FLOOR_H - top_h) * _ease(t)
    return line, z


def plunge_top(line):
    """The plunge's level stretch on the crest (points of its line): to the arc's start
    from the belvedere, then PLUNGE_TOP px"""
    start = np.array(at(*PLUNGE[0]))
    return int(np.argmin(np.hypot(*(line - start).T))) + int(PLUNGE_TOP // 8)


def belvedere_h(fin, cell):
    """The belvedere's road's height (px; fin["h"] as the roads left it)"""
    bx, by = at(*BELVEDERE)
    return float(fin["h"][int(round(by / cell)), int(round(bx / cell))])


def _window(fin, x0, y0, x1, y1, cell):
    rows, cols = fin["h"].shape
    return (slice(max(0, int(y0 // cell)), min(rows, int(y1 // cell) + 2)),
            slice(max(0, int(x0 // cell)), min(cols, int(x1 // cell) + 2)))


def lay_plunge(fin, cell, a_road):
    """The plunge cut into the inner wall (heights, road flags in fin; fin["keep"]).
    Returns (its ribbon: px points, its heights' mask: the points it shaped)"""
    h = fin["h"]
    line, z = plunge_line(belvedere_h(fin, cell))
    x0, y0 = line.min(axis=0) - PLUNGE_REACH
    x1, y1 = line.max(axis=0) + PLUNGE_REACH
    win = _window(fin, x0, y0, x1, y1, cell)
    jj, ii = np.mgrid[win]
    pts = np.c_[(ii * cell).ravel(), (jj * cell).ravel()]
    tree = cKDTree(line)
    dist, k = tree.query(pts)
    dist, k = dist.reshape(ii.shape), k.reshape(ii.shape)
    # (which side: out toward the wall, in toward the floor)
    r_pt = np.hypot(ii * cell - CENTRE[0], jj * cell - CENTRE[1])
    r_ln = np.hypot(line[k, 0] - CENTRE[0], line[k, 1] - CENTRE[1])
    outward = r_pt >= r_ln
    zz = z[k]
    ground = h[win].copy()
    beyond = np.maximum(0.0, dist - PLUNGE_HALF)
    core = dist <= PLUNGE_HALF
    # (the ends: the crest at its top, the floor at its foot, eased in)
    near = dist <= PLUNGE_REACH
    # (by its level top, under the crest: a gentle saddle, the observatory's trail
    # beside it on a smooth slope, no trench's edge)
    rise = np.where(k < plunge_top(line), PLUNGE_SADDLE, PLUNGE_UP)
    up = np.where(outward, np.minimum(ground, zz + beyond * rise), ground)
    down = np.where(~outward, np.minimum(ground, np.maximum(FLOOR_H, zz - beyond *
                                                              PLUNGE_DOWN)), ground)
    new = np.where(core, zz, np.where(near, np.where(outward, up, down), ground))
    # (its top on the crest: the crest round it not lowered under the ramp's start)
    new = np.where(~core & (k == 0), ground, new)
    h[win] = new
    road = dist <= ROAD_HALF
    fin["road"][win] |= road
    fin["attrs"][win] |= np.where(road, a_road, 0).astype(fin["attrs"].dtype)
    shaped = np.zeros(h.shape, bool)
    shaped[win] = (np.abs(new - ground) > 0.05) | core
    fin["keep"] = fin["keep"] | shaped if "keep" in fin else shaped
    print("volcano crater: the plunge %d px from (%d, %d, %.0f) to (%d, %d, %.0f), "
          "%.0f %%; %d points cut (up to %.0f px)" % (
              len(line) * 8, line[0, 0], line[0, 1], z[0], line[-1, 0], line[-1, 1],
              z[-1], (z[0] - z[-1]) / ((np.argmax(z <= FLOOR_H) - plunge_top(line)) * 8) * 100,
              int((ground - new > 0.05).sum()), (ground - new).max()))
    ribbon = [[int(round(x)), int(round(y))] for x, y in line[::4]]
    return ribbon, shaped


def reserved(fin, cell):
    """The crater's floor (and its wall's foot) a circuit's ground: (mask) to be OR-ed
    into fin["circuit"] (no plant, trail, stream, animal on it: the track comes)"""
    rows, cols = fin["h"].shape
    jj, ii = np.mgrid[0:rows, 0:cols]
    r = np.hypot(ii * cell - CENTRE[0], jj * cell - CENTRE[1])
    return r < FLOOR_R + 24.0


def rim(fin, cell):
    """The crater's ring out to its crest (mask): no lookout of the trails' on it (its
    belvedere is the rim's: trails.py fin["no_lookout"])"""
    rows, cols = fin["h"].shape
    jj, ii = np.mgrid[0:rows, 0:cols]
    return np.hypot(ii * cell - CENTRE[0], jj * cell - CENTRE[1]) < CREST_R + 80.0


def _height(h, cell, x, y):
    return ndimage.map_coordinates(h, [np.atleast_1d(np.asarray(y, float)) / cell,
                                       np.atleast_1d(np.asarray(x, float)) / cell],
                                   order=1, mode="nearest")


def slope_hue(variant, grade):
    """A sloped prop's hue: its variant, its grade along its model's +y (no lift)"""
    code = SLOPE_ZERO + int(round(grade * 100)) + SLOPE_CODES * LIFT_ZERO
    return variant + SLOPE_SPAN * code


def tunnel_axis(roads):
    """The tunnel's foot (the island's road's point nearest TUNNEL_FOOT, px), its unit
    vector toward the crater, its length to the floor's edge (px)"""
    best = None
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - TUNNEL_FOOT[0], pts[:, 1] - TUNNEL_FOOT[1])
        k = int(np.argmin(d))
        if best is None or d[k] < best[0]:
            best = (d[k], pts[k])
    foot = best[1]
    v = np.asarray(CENTRE) - foot
    dist = np.hypot(*v)
    return foot, v / dist, dist - FLOOR_R


def lay_tunnel(fin, cell, prop_types, props, roads, a_road, seed):
    """The forges' tunnel (see above) laid into fin (heights, flags, fin["road"],
    fin["keep"], fin["tunnel"], fin["circuit"]: its band). `roads`: the island's roads
    (px polylines). Returns (props: those on its cuttings or moved ground removed, its
    portals and sections added; its approaches (px polylines: island.json's roads);
    the tunnel (island.json's `tunnels`); its route for the signposts (px polyline)"""
    h = fin["h"]
    rows, cols = h.shape
    foot, up, length = tunnel_axis(roads)
    across = np.array([-up[1], up[0]])
    z_foot = float(_height(h, cell, *foot)[0])
    end = length + INNER_RUN
    grade = (FLOOR_H - z_foot) / (length + MEET)

    def line(d):
        return np.where(np.asarray(d) >= length + MEET, FLOOR_H,
                        z_foot + grade * np.asarray(d, float))

    # The portals: where the ground first stands HEAD_ROOM px over the line, from each end
    d_s = np.arange(0.0, length, 4.0)
    p_s = foot + np.outer(d_s, up)
    over = _height(h, cell, p_s[:, 0], p_s[:, 1]) - line(d_s)
    high = over >= HEAD_ROOM
    low_p = float(d_s[int(np.argmax(high))])
    high_p = float(d_s[len(d_s) - 1 - int(np.argmax(high[::-1]))])
    ends = np.array([foot - REACH * up, foot + (end + REACH) * up])
    x0, y0 = ends.min(axis=0) - REACH
    x1, y1 = ends.max(axis=0) + REACH
    win = _window(fin, x0, y0, x1, y1, cell)
    jj, ii = np.mgrid[win]
    px, py = ii * cell, jj * cell
    rx, ry = px - foot[0], py - foot[1]
    d = rx * up[0] + ry * up[1]
    s = rx * across[0] + ry * across[1]
    ground = h[win].copy()
    new = ground.copy()
    fixed = (fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"])[win] | \
        (fin["road"][win] & (d < 0))
    # The rock over the tube: COVER px over its floor at least
    off = np.maximum(0.0, np.abs(s) - (TUBE_HALF + 16.0))
    along = np.maximum(0.0, np.maximum(low_p - d, d - high_p))
    need = line(np.clip(d, low_p, high_p)) + COVER - np.hypot(along, off) * 0.75
    new = np.where(~fixed & (need > new) & (d > low_p - 200) & (d < high_p + 200),
                   need, new)
    # The approaches: the line over their core, their sides SIDE px per px to the
    # ground beside, from the foot to the floor
    outside = ((d <= low_p) | (d >= high_p)) & (d >= -CUT_HALF) & (d <= end + CUT_HALF)
    reach = np.where(d < 0, np.hypot(d, s), np.where(d > end, np.hypot(d - end, s),
                                                       np.abs(s)))
    z = line(np.clip(d, 0, end))
    lim = np.maximum(0.0, reach - CUT_HALF) * SIDE
    near = outside & ~fixed & (reach <= REACH)
    new = np.where(near, np.clip(new, z - lim, z + lim), new)
    core = outside & (reach <= ROAD_HALF) & (d >= 0) & (d <= end)
    # (the meeting at the foot: the cut relaxed into the road's ground)
    relax = near & (np.hypot(px - foot[0], py - foot[1]) <= 96) & (d <= low_p - 110)
    grid = new
    for _ in range(200):
        pad = np.pad(grid, 1, mode="edge")
        mean = (pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]) / 4
        grid = np.where(relax, mean, grid)
    new = grid
    # The portals' faces: the ground over each at most HEAD px over the floor
    before, after, half = STRIP
    for inward, a0 in ((d - low_p, low_p), (high_p - d, high_p)):
        cap = line(a0) + HEAD + (np.maximum(0, inward - after) +
                                 np.maximum(0, np.abs(s) - HEAD_HALF)) * SIDE
        face = (inward >= 0) & ~fixed & (new > cap)
        new = np.where(face, cap, new)
    h[win] = new
    moved = np.abs(new - ground)
    fin["road"][win] |= core
    fin["attrs"][win] |= np.where(core, a_road, 0).astype(fin["attrs"].dtype)
    tube = (d >= low_p) & (d <= high_p) & (np.abs(s) <= TUBE_HALF - 2.0)
    strip = (np.abs(s) <= half) & (((d >= low_p - before) & (d <= low_p + after)) |
                                   ((d >= high_p - after) & (d <= high_p + before)))
    fin["attrs"][win] |= (np.where(tube, A_TUNNEL, 0) |
                          np.where(strip, A_PORTAL, 0)).astype(fin["attrs"].dtype)
    mine = np.zeros((rows, cols), bool)
    mine[win] = tube | strip
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    keep = np.zeros((rows, cols), bool)
    keep[win] = (moved > 0.05) | tube | strip | core
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    band = np.zeros((rows, cols), bool)
    band[win] = (reach <= CUT_HALF + 16) & (d >= 0) & (d <= end)
    fin["circuit"] |= band

    def cleared(x, y):
        r = np.array([x, y], float) - foot
        dd, ss = float(r @ up), float(r @ across)
        if abs(ss) <= half + 12 and (low_p - before - 12 <= dd <= low_p + after or
                                     high_p - after <= dd <= high_p + before + 12):
            return True
        if (dd <= low_p or dd >= high_p) and -12 <= dd <= end + 12 and \
                abs(ss) <= CUT_HALF + 12:
            return True
        j = int(round(y / cell)) - win[0].start
        i = int(round(x / cell)) - win[1].start
        return 0 <= j < moved.shape[0] and 0 <= i < moved.shape[1] and moved[j, i] > MOVED

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    # The portals (their front out of the rock: the low one facing down the axis, the
    # high one up it), the sections between (a lantern every other)
    pa, pb = foot + low_p * up, foot + high_p * up
    za, zb = float(line(low_p)), float(line(high_p))
    rot_out_low = math.degrees(math.atan2(up[0], up[1])) % 360
    rot_out_high = (rot_out_low + 180) % 360
    portal, section = prop_types.index("tunnel"), prop_types.index("tunnelsection")
    new_props = [
        [portal, int(round(pa[0])), int(round(pa[1])), 100, int(round(rot_out_low)) % 360,
         slope_hue(GORGE | GEAR, -grade)],
        [portal, int(round(pb[0])), int(round(pb[1])), 100,
         int(round(rot_out_high)) % 360, slope_hue(GORGE | GEAR, grade)]]
    bored = high_p - low_p
    count = max(2, int(math.ceil(bored / SECTION)))
    first = int(np.random.default_rng(seed).integers(0, 2))
    for k in range(count):
        c = pa + (SECTION / 2 + k * (bored - SECTION) / (count - 1)) * up
        new_props.append([section, int(round(c[0])), int(round(c[1])), 100,
                          int(round(rot_out_high)) % 360,
                          slope_hue(GORGE | SOOT | (LAMP if k % 2 == first else 0),
                                    grade)])
    low = [foot + t * up for t in np.arange(0.0, low_p - RIBBON_STOP, 32.0)] + \
        [foot + (low_p - RIBBON_STOP) * up]
    inner = [foot + t * up for t in np.arange(end, high_p + RIBBON_STOP, -32.0)] + \
        [foot + (high_p + RIBBON_STOP) * up]
    approaches = [[[int(round(x)), int(round(y))] for x, y in pts] for pts in (low, inner)]
    route = [[int(round(x)), int(round(y))] for x, y in
             (foot + t * up for t in np.arange(0.0, end + 1, 32.0))]
    tunnel = {"a": [int(round(pa[0])), int(round(pa[1])), round(za, 1)],
              "b": [int(round(pb[0])), int(round(pb[1])), round(zb, 1)],
              "half": DRIVE_HALF, "width": TUBE_HALF}
    cover = (new - line(np.clip(d, low_p, high_p)))[tube & ~strip]
    print("volcano crater: the forges' tunnel from (%d, %d, %.0f) on the road, portals "
          "(%d, %d, %.1f) and (%d, %d, %.1f), %d px bored at %.1f %% (rock over it "
          "%.0f..%.0f px), out on the floor at (%d, %d); %d sections; %d props removed" % (
              foot[0], foot[1], z_foot, pa[0], pa[1], za, pb[0], pb[1], zb, bored,
              grade * 100, cover.min() if cover.size else 0,
              cover.max() if cover.size else 0, *(foot + end * up), count,
              len(props) - len(kept)))
    return kept + new_props, approaches, tunnel, route


def dress(fin, cell, prop_types, props, footprint):
    """The belvedere's parapets and bench on the crest, the plunge's parapets along its
    inner edge (the plants and stones there removed). Returns the props"""
    rows, cols = fin["h"].shape
    t_parapet, t_bench = prop_types.index("parapet"), prop_types.index("gardenprop")
    out = []
    # (the belvedere: an arc of parapets on the crater's side, a bench facing it)
    bx, by = at(*BELVEDERE)
    for k in (-2, -1, 1, 2):
        a = math.radians(BELVEDERE[0] + k * 1.6)
        r = BELVEDERE[1] - 46.0
        px, py = CENTRE[0] + r * math.cos(a), CENTRE[1] + r * math.sin(a)
        out.append([t_parapet, int(round(px)), int(round(py)), 100,
                    int(round(math.degrees(math.atan2(-math.sin(a + math.pi / 2),
                                                      math.cos(a + math.pi / 2))))) % 360,
                    0])
    vx, vy = CENTRE[0] - bx, CENTRE[1] - by
    n = math.hypot(vx, vy)
    out.append([t_bench, int(round(bx + vx / n * 20)), int(round(by + vy / n * 20)), 100,
                int(round(math.degrees(math.atan2(-vx, -vy)))) % 360, 2])
    # (the plunge: its inner edge, from below the crest to above the floor)
    line, z = plunge_line(belvedere_h(fin, cell))
    seg = np.hypot(*np.diff(line, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    foot = s[int(np.argmax(z <= FLOOR_H + 30))]
    # (from 120 px past the crest's arc's start: the belvedere's lead left free)
    arc0 = s[plunge_top(line) - int(PLUNGE_TOP // 8)]
    for u in np.arange(arc0 + 120.0, foot, PARAPET_STEP):
        k = int(np.searchsorted(s, u))
        p = line[k]
        tx, ty = line[min(k + 1, len(line) - 1)] - line[max(k - 1, 0)]
        tn = math.hypot(tx, ty)
        tx, ty = tx / tn, ty / tn
        nx, ny = CENTRE[0] - p[0], CENTRE[1] - p[1]
        nn = math.hypot(nx, ny)
        q = p + np.array([nx, ny]) / nn * PARAPET_OUT
        out.append([t_parapet, int(round(q[0])), int(round(q[1])), 100,
                    int(round(math.degrees(math.atan2(-tx, ty)))) % 360, 0])
    # (the plants, stones and small things under them removed)
    tree = cKDTree([[p[1], p[2]] for p in out])
    solid = {prop_types.index(t) for t in ("rock", "boulder", "deadtree", "bush",
                                           "pebbles", "deadwood", "grass", "flowers")
             if t in prop_types}
    kept = [p for p in props if p[0] not in solid or tree.query([p[1], p[2]])[0] > 30]
    print("volcano crater: the belvedere at (%d, %d), %d parapets and a bench; %d props "
          "removed" % (bx, by, len(out) - 1, len(props) - len(kept)))
    return kept + out


def light(fin, cell, exposure, strongest):
    """The lava's light on the crater's walls and floor at night (linear RGB, a pixel
    per cell, as island1_map.py's glow maps) and its box (cells): spots along the
    crater's lava's edges, round its chimney"""
    from neon_rooftop import splash_light
    rows, cols = fin["h"].shape
    r_cells = int((CREST_R + 200) // cell)
    ci, cj = int(CENTRE[0] // cell), int(CENTRE[1] // cell)
    win = (slice(max(0, cj - r_cells), min(rows, cj + r_cells)),
           slice(max(0, ci - r_cells), min(cols, ci + r_cells)))
    lava = fin["lava"][win]
    edge = lava & ~ndimage.binary_erosion(lava)
    jj, ii = np.nonzero(edge)
    spots = []
    taken = []
    for j, i in zip(jj, ii):
        x, y = (i + win[1].start) * cell, (j + win[0].start) * cell
        if all(math.hypot(x - a, y - b) >= GLOW_STEP for a, b in taken):
            taken.append((x, y))
            spots.append((x, y, GLOW_COLOR, GLOW_POWER, GLOW_SPREAD))
    vx, vy = CENTRE[0] + VENT[0], CENTRE[1] + VENT[1]
    spots.append((vx, vy, GLOW_COLOR, GLOW_POWER * 2, GLOW_SPREAD * 2.5))
    # (the walls' falls, furnaces and workshops: lava_walls.py)
    from lava_walls import light_spots
    spots += light_spots()
    # (the cracks of the rock arch over the track's tunnel: lava_arch.py)
    from lava_arch import light_spots as arch_spots
    spots += arch_spots()
    # (the floor's workshops, welders, lamp posts, timing board, ladles: lava_floor.py)
    from lava_floor import light_spots as floor_spots
    spots += floor_spots()
    print("volcano crater: the lava's light, %d spots" % len(spots))
    return splash_light(spots, cell, exposure, strongest, GLOW_PAD)


def main():
    """The crater's relief alone (no island: flat ground round it), to look at:
    `python tools/hub/volcano_crater.py [out.png]`"""
    import sys
    from PIL import Image
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/volcano_crater.png"
    cell = 16
    yy, xx = np.mgrid[2000:9600:cell, 20000:27600:cell].astype(float)
    zero = np.zeros(xx.shape)
    h, inside = relief(xx, yy, zero, zero, zero)
    lava, depth = lava_mask(xx, yy)
    h = np.where(inside, h - depth, h)
    gy, gx = np.gradient(h)
    shade = np.clip(0.7 - (gx + gy) / 40, 0.2, 1.2)
    t = np.clip(h / RIM_H, 0, 1)
    rgb = np.stack([90 + 120 * t, 80 + 70 * t, 70 + 50 * t], -1) * shade[..., None]
    rgb[lava] = (255, 100, 20)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(out)
    print(out, h.min(), h.max())


if __name__ == "__main__":
    main()
