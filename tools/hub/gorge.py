"""
A player's idea: « Gorge rouage : un grand canyon en relief, un plateau en hauteur
visible de loin, pas un trou dans le sol, entaillé d'une gorge avec rivières et grandes
cascades ; il contiendra le circuit Cité rouage. »

The gorge's relief on the island, in place of the salt flat (its zone: desert_biomes.py's
`gorge`, the same ellipse cut out of the desert): the first two of the project's eight
steps, the canyon's relief then its water (no track, no bridge, no machinery: the next
steps'), to be driven through and looked at. Everything is drawn here from the numbers
below (island px; a point of the relief every 16 px):

- the plateau: PLATEAU px high inside OUTLINE (its rim uneven: promontories, ravines),
  never nearer the zone's edge than EDGE_MIN; outside it the flank falls back to the
  island's own ground: a cliff, a bench, a second cliff, then scree (the desert's sand,
  `scree`) at TALUS px per px or steeper where the zone is narrow; in tiers of
  cultivated terraces on two sides (GRADINS); the ground as it was at the zone's edge
  and along the island's two roads to the crossroads on its west foreland;
- the gorge cut into it, sheer: the west arm (W_ARM) down from its head to the low
  basin, the east arm (E_ARM) and the wide floor east of the massif (UPPER: the void the
  future lacets will cross on trestles, left empty), the low basin (LOW, LOW_LEVEL px:
  the south terrace of the future grid and paddock, open to the south: the gorge's
  mouth); their floors follow the river beds (RW, RE_UP, TE, RE_LOW: their water's
  levels, a channel BED_HALF px wide, its banks), with sheer steps where the great
  falls are: the springs' ledges (SPRINGS, SPRING px: 65 px under
  the rim, the falls keep the heights and the river the levels of the plan), UPPER's
  south side (50 px), the two small sills of the confluence;
- the west wall: the basin's west side, a face between the columns x = WALL_X - 8 and
  + 8, from the low level to the plateau, WALL_Y long: dead straight and even (no
  unevenness within CALM px of it), the future anti-gravity wall;
- the central massif (MASSIF: SUMMIT px, a butte the future tunnel will go through at
  the plateau's level, its shoulders left at it either side), its south spur stepping
  down in benches (SPUR) to the machinery's terrace (MACHINE px);
- ledges half-way up the gorge's walls here and there, rock pillars (PILLARS);
- the water (step 2): it springs in the gorge, out of a cleft in the cliff behind each
  of the four ledges (CLEFT, BASIN), runs across the ledge and falls from its lip; the
  beds are the island's fresh water (their points' height the surface; waded from
  bank to bank, their pools too), a pool at each fall's foot (POOLS), the west
  cliff's fall's own short bed (TW); the river goes on from the zone's south edge to
  the sea through the desert's band and the beach (MOUTH: its bed cut, its water never
  rising, level with the sea where it meets it); a fall wherever the water steps
  down (`waters`, waterfalls.py lay_fall: the five high falls, one jet each, the
  confluence's two sills), the rapids' foam, the banks' reeds; a clear blue green
  tint (`tints`, island.json's waterTints);
- the access road's end on the low terrace (ACCESS). The way up onto the plateau is
  the track's own: its west wall (gorge_wall.py, both ways in a stroll) or its lacets
  (decks.py); the provisional ramp of the first steps (a cutting through the west
  rim) is gone with step 7.

Nobody is ever stuck: every floor drains down its bed to the mouth and the beach,
a kart fallen from the plateau drives out by the south (the gorge's water is
shallow all the way, pools and all: waded; only the sea at its mouth is deep, where a
kart is put back on the beach as anywhere on the island) (`trapped` finds the points
with no way out and no fall: none; they would go into features.json's `pit`, as
Valhalla's gulf); the cliffs are too steep to climb (features.json's `slopes`, as
Valhalla's crater's: no invisible wall, the rock is there).

Its random numbers: the island's SEED + 3000 to + 3090 (the rims' and the walls'
unevenness, the flanks' shapes: noises read at each point's place; its falls' foam
and mist, its rapids, its reeds: + 3020 to + 3023; its plants and rocks: + 3050 to
+ 3090).

island1_map.py's export calls lay_gorge after the props (the gorge's zone emptied of
them: the salt flat's leftovers, the ruins), before its two late roads; then
paint_scree (the flanks' scree given back to the desert, once the wildlife is placed);
circuit_features.write_features adds `features` (its `slopes`, its `pit` if any).
`python tools/hub/gorge.py [island dir] [--views DIR [--step N]]` checks an exported
island's gorge and draws it (etapeN-dessus.png: its top view with the plan's track
over it; etape1-coupes.png: the plan's two sections; from step 2, etapeN-coupes.png:
the two rivers' long sections).
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 3000
SEED = 1987 + 3000
#: The levels (px): the plateau and the track's high level, the low level, the massif's
#: summit, the machinery's terrace, the springs' ledges in the cliffs
PLATEAU = 270.0
LOW_LEVEL = 50.0
SUMMIT = 360.0
MACHINE = 120.0
SPRING = 205.0
#: The future circuit's square (Cité rouage: its corner, its side, px)
SQUARE = (19008, 16768, 1792)
#: The west wall: the face's x (between two columns of points), its ends (y), the
#: relief even within CALM px of it (eased back over CALM_EASE px)
WALL_X = 19272.0
WALL_Y = (17927.0, 18387.0)
CALM = 170.0
CALM_EASE = 170.0
#: The plateau's outline (clockwise from its south-west corner; the low basin's south
#: side, the mouth, between its last points), never this close to the zone's edge (px)
OUTLINE = [(18560, 18300), (18400, 18060), (18330, 17700), (18310, 17300),
           (18380, 16950), (18560, 16720), (18950, 16560), (19500, 16520),
           (20300, 16530), (21000, 16640), (21300, 16800), (21800, 17100),
           (22040, 17480), (21960, 17950), (21650, 18300), (21200, 18470),
           (20790, 18500), (20400, 18520), (19800, 18510), (19272, 18500),
           (19272, 18440), (18900, 18440)]
EDGE_MIN = 250.0
#: Its rim's unevenness (px: the large and the middle noises, the ravines' depth), the
#: plateau kept this far round the gorge whatever the rim does (px)
RIM_BIG = 60.0
RIM_MID = 24.0
RAVINE = 85.0
RAVINE_WIDTH = 0.1
GORGE_GUARD = 130.0
#: The gorge's arms: (x, y, half width px) along them
W_ARM = [(19564, 16880, 82), (19563, 17001, 124), (19535, 17250, 140),
         (19505, 17431, 165), (19520, 17650, 175), (19545, 17850, 205),
         (19560, 17960, 240)]
E_ARM = [(20370, 16880, 82), (20370, 16983, 140), (20365, 17120, 150)]
#: The wide floor east of the massif (the lacets' void), the low basin (its west side
#: the wall, its south side beyond the outline: open)
UPPER = [(20225, 17110), (20500, 17095), (20570, 17150), (20590, 17230),
         (20790, 17250), (20790, 17650), (20150, 17650), (20137, 17560),
         (20150, 17430), (20205, 17280)]
LOW = [(WALL_X, 17880), (19700, 17890), (19760, 17835), (19990, 17835),
       (20100, 17745), (20132, 17650), (20790, 17650), (20790, 18700),
       (WALL_X, 18700)]
#: The gorge's walls' unevenness (px: the middle and the small noises)
WALL_MID = 30.0
WALL_SMALL = 10.0
#: The dry beds: (x, y, level px) along them; a bed's flat half width, its banks' width
#: (px), the floor this far over its bed beside it (px)
RW = [(19564, 16850, 105), (19563, 17001, 103), (19535, 17250, 95),
      (19505, 17431, 86), (19520, 17650, 76), (19548, 17850, 64), (19572, 17898, 61.5),
      (19574, 17914, 46), (19620, 18020, 45.5), (19653, 18094, 45), (19648, 18140, 44),
      (19644, 18158, 30), (19600, 18240, 26), (19546, 18327, 22), (19540, 18480, 17),
      (19500, 18700, 11), (19470, 18900, 6), (19450, 19060, 3)]
RE_UP = [(20370, 16850, 112), (20370, 16983, 111.5), (20350, 17120, 111),
         (20250, 17330, 110), (20215, 17500, 109), (20215, 17640, 108)]
TE = [(20780, 17540, 110), (20500, 17545, 109.3), (20240, 17545, 108.7)]
RE_LOW = [(20215, 17668, 58), (20140, 17770, 55.5), (20040, 17850, 53),
          (19900, 17965, 49.5), (19760, 18050, 46.5), (19653, 18094, 45)]
BED_HALF = 34.0
BANK = 58.0
BANK_RISE = 6.0
#: The west arm's bed in the low basin never over this (px: its first sill stands on
#: the basin's north side, wherever the wall's unevenness puts it)
SILL = 46.0
#: The low basin's floor raised round the east arm's lower bed (its fan: px over the
#: bed, fading out between these distances from it, px)
FAN_RISE = 7.0
FAN = (70.0, 280.0)
#: The way down from the west arm's floor to the low basin, driven both ways (a strip
#: along its east wall: x from, to; y from, to; px)
LINK = (19660, 19745, 17790, 17905)
#: The springs' ledges in the cliffs: (x, y) on the gorge's rim, their reach along it
#: and their depth into the rock (px)
#: ...and the way their water goes (dx, dy)
SPRINGS = [(19562, 16800, 0, 1), (20370, 16800, 0, 1), (19340, 17431, 1, 0),
           (20790, 17540, -1, 0)]
SPRING_REACH = 62.0
SPRING_DEPTH = 52.0
#: The water (step 2). A spring: its water comes out of a cleft in the cliff behind its
#: ledge (CLEFT: its length, its half width, px; a small round basin at its end:
#: BASIN, how far back, its radius), runs across the ledge (STREAM_HALF px either
#: side of its axis, SPRING_WATER px under the ledge's rock) and falls from its lip
CLEFT = (40.0, 22.0)
BASIN = (30.0, 30.0)
STREAM_HALF = 26.0
SPRING_WATER = 2.0
#: The west cliff's fall's own short bed, from its pool to the west arm's
TW = [(19372, 17431, 88), (19480, 17433, 86.6)]
#: The pools at the falls' feet: (x, y on a bed, radius px; x, y behind the fall's
#: face: the pool reaches back to the face's foot, wherever the wall's unevenness
#: puts it, POOL_NECK px either side of that line), at their bed's level there
#: (waded as the beds, from bank to bank: shallows.py)
POOLS = [(19564, 16856, 50, 19562, 16740), (20370, 16856, 50, 20370, 16740),
         (19394, 17431, 44, 19280, 17431), (20748, 17540, 46, 20850, 17540),
         (20215, 17694, 50, 20215, 17600)]
POOL_NECK = 44.0
#: The river on from the zone's south edge to the sea (after RW's last point: x, y,
#: level), its water this far under the ground it runs through at least (px)
MOUTH = [(19445, 19200, 1.5), (19440, 19330, 0.5), (19436, 19500, 0.0)]
MOUTH_DEPTH = 3.0
#: The torrent's tint (sRGB, hub-water.ts: island.json's waterTints): a clear blue
#: green; its boxes' margin round the water (px)
TINT = (64, 190, 172)
TINT_MARGIN = 48
#: The rapids: foam patches along the beds between these y (the confluence's sills),
#: one every RAPID_STEP px or so, kept this often; the banks' reeds likewise
RAPIDS = (17914, 18330)
RAPID_STEP = 44.0
RAPID_KEEP = 0.7
REED_STEP = 60.0
REED_KEEP = 0.5
#: The massif: its centre, its radii (px: its cliff at MASSIF_RIM of them), its top's
#: fall from its summit to its rim (px), the strata's ledge on its north and south
#: sides (px over the plateau, out to this share of its radii)
MASSIF = (19886, 17005, 237, 300)
MASSIF_RIM = 0.54
MASSIF_FALL = 20.0
MASSIF_LEDGE = (36.0, 0.66)
#: The buttes on the plateaus: (x, y, px over the plateau, radii px)
BUTTES = [(21450, 17300, 46, 170, 120), (18760, 16960, 34, 120, 90),
          (21150, 18150, 30, 110, 140)]
#: Its south spur's benches: (from y, level px), down to the machinery's terrace,
#: between these x (px); their edges' unevenness (px)
SPUR = [(17270, 222.0), (17370, 172.0), (17480, MACHINE)]
SPUR_X = (19600, 20270)
SPUR_UNEVEN = 26.0
#: The ledges half-way up the gorge's walls: their width (px), where a noise (its
#: feature px) is over this; none this close to the plan's high track (px)
LEDGE = 48.0
LEDGE_FEATURE = 260.0
LEDGE_OVER = 0.22
LEDGE_CLEAR = 150.0
#: ...and none in these boxes (x0, y0, x1, y1 px): the east cliff's under the
#: Belvédère des Lacets (a notch 80 px under the rim a kart fell into from the plateau
#: and never drove out of: the cliff sheer there, as beside it)
NO_LEDGE = [(20770, 17230, 20870, 17350)]
#: The flank outside the rim: its first cliff (a share of the drop: least, more by a
#: noise), the bench under it (px wide: least, more; its slope px per px), the second
#: cliff (as the first), the scree (px per px at least)
CLIFF_1 = (0.34, 0.12)
BENCH = (36.0, 40.0, 0.1)
CLIFF_2 = (0.20, 0.08)
TALUS = 0.5
#: ...its tiers of cultivated terraces: (x0, y0, x1, y1) px boxes of the rim's points
#: whose flank is in tiers, each tier's rise and tread (px)
GRADINS = [(18200, 16900, 18700, 18150), (20500, 16400, 21400, 16900)]
TIER = (26.0, 48.0)
#: The mouth's own flank (the low basin's south side: px per px, no cliff)
MOUTH_SLOPE = 0.28
#: The relief eased in from the zone's edge over this (px), from the island's roads
#: kept between these distances (px)
EDGE_EASE = 80.0
ROAD_KEEP = (36.0, 126.0)
#: The rock pillars: (x, y, top px, radius px), sheer
PILLARS = [(19455, 17560, 178, 30), (19625, 17330, 160, 26), (19392, 18580, 96, 28),
           (20270, 18590, 104, 30), (21520, 18560, 176, 44), (18330, 18330, 150, 36)]
#: The access road from the crossroads (island1_map.py GORGE_JUNCTION: 17 777, 17 408)
#: round the plateau's foot to the mouth and the low terrace, its end the gorge's
#: site (RAMP: the provisional ramp of steps 1 to 6 from it up through the west rim
#: onto the plateau, none since step 7: no cutting, no road)
ACCESS = [(17960, 17760), (18180, 18150), (18560, 18540), (19000, 18650),
          (19300, 18600), (19400, 18432)]
SITE = ACCESS[-1]
RAMP = []
#: The ramp's cutting: its floor's half width, its sides eased out to this (px); level
#: over this far at its two ends (px)
RAMP_HALF = 40.0
RAMP_SIDE = 104.0
RAMP_ENDS = 60.0
#: A late road's shoulders never cut the gorge's relief down by more than this (px:
#: `settle_roads`)
ROAD_CUT = 10.0
#: features.json's `slopes` (hub-features.ts SLOPE_CLIMB is 0.5): the ground steeper
#: than this (px per px), its mask's cell (px), off the roads' edge by this (px)
CLIMB = 0.8
SLOPE_CELL = 8
SLOPE_ROAD = 20.0
#: No lone point more than this off its neighbours' median (px: check_island.py's
#: SPIKE is 60)
DESPIKE = 48.0
#: The plants and rocks (existing types only; grid px, keep, (scale from, to)): trees
#: in clumps on the plateaus and the foreland, bushes on every level, red rocks at the
#: cliffs' feet, crops along the tiers, flowers on the low terraces
TREES = (120, 0.6, (85, 125))
BUSHES = (110, 0.3, (70, 115))
ROCKS = (80, 0.4, (60, 135))
CROPS = (40, 0.55, (52, 60))
FLOWERS = (110, 0.2, (45, 90))
#: The plan's track (docs/nuit/gorge-rouage/releve.md: its 30 vertices, px; 4 to 18
#: on the high level, 18 to 27 the lacets, the rest on the low level), for the views
#: and the ledges kept off the high level
PLAN = [(20119, 18327), (19689, 18327), (19402, 18327), (19280, 18327),
        (19248, 17987), (19170, 17975), (19132, 17890), (19132, 17200),
        (19200, 17090), (19295, 17019), (19438, 17001), (19689, 17001),
        (19761, 17001), (20012, 17001), (20119, 17037), (20227, 16983),
        (20513, 16983), (20639, 17037), (20675, 17198), (20657, 17359),
        (20549, 17467), (20262, 17485), (20173, 17539), (20173, 17664),
        (20262, 17718), (20549, 17736), (20675, 17843), (20692, 18094),
        (20621, 18273), (20477, 18327)]
PLAN_HIGH = (4, 18)
#: The tunnel through the massif as laid (gorge_track.py TUNNEL: its portals)
TUNNEL_LAID = ((19762, 17001), (20014, 17001))
#: ...its stretches on the plateau's ground (between its viaducts' abutments), the rock
#: kept this far round them (px)
PLAN_GROUND = ((4, 10), (11, 15), (16, 18))
ABUTMENT = 60.0
#: The noises' lattice covers this box (px)
BOX = (16000.0, 15000.0, 24000.0, 20500.0)


def _smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _noise(k, feature, x, y):
    """A smooth noise (-1..1, about) read at island px points: a lattice of `feature`
    px drawn once over BOX (SEED + k: the same whatever the points asked)"""
    n = (int((BOX[3] - BOX[1]) / feature) + 4, int((BOX[2] - BOX[0]) / feature) + 4)
    lattice = np.random.default_rng(SEED + k).uniform(-1, 1, n)
    u = (np.asarray(x, float) - BOX[0]) / feature + 1
    v = (np.asarray(y, float) - BOX[1]) / feature + 1
    return ndimage.map_coordinates(lattice, [v, u], order=3, mode="nearest") * 1.4


def _segments(points, x, y):
    """Each point's distance (px) to a polyline's segments, in turn: (distance, the
    share along the segment, its index)"""
    pts = [np.asarray(p[:2], float) for p in points]
    for k, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
        ab = b - a
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) /
                    max(float(ab @ ab), 1e-9), 0, 1)
        yield np.hypot(x - a[0] - t * ab[0], y - a[1] - t * ab[1]), t, k


def _distance(points, x, y):
    """Each point's distance (px) to a polyline and how far along it its nearest
    point is (px)"""
    pts = np.asarray([p[:2] for p in points], float)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    best = np.full(np.shape(x), np.inf)
    along = np.zeros(np.shape(x))
    for dist, t, k in _segments(points, x, y):
        nearer = dist < best
        best = np.where(nearer, dist, best)
        along = np.where(nearer, run[k] + t * (run[k + 1] - run[k]), along)
    return best, along


def _level(nodes, x, y):
    """Each point's distance (px) to a line of (x, y, value) nodes and the value at its
    nearest point"""
    best = np.full(np.shape(x), np.inf)
    value = np.zeros(np.shape(x))
    for dist, t, k in _segments(nodes, x, y):
        nearer = dist < best
        best = np.where(nearer, dist, best)
        value = np.where(nearer, nodes[k][2] + t * (nodes[k + 1][2] - nodes[k][2]),
                         value)
    return best, value


def _corridor(nodes, x, y):
    """A corridor's signed distance (px, < 0 inside): (x, y, half width) nodes"""
    best = np.full(np.shape(x), np.inf)
    for dist, t, k in _segments(nodes, x, y):
        best = np.minimum(best, dist - (nodes[k][2] + t * (nodes[k + 1][2] - nodes[k][2])))
    return best


def _polygon(poly, x, y):
    """A polygon's signed distance (px, < 0 inside)"""
    pts = np.asarray(poly, float)
    inside = np.zeros(np.shape(x), bool)
    for a, b in zip(pts, np.roll(pts, -1, axis=0)):
        if a[1] == b[1]:
            continue
        cross = ((a[1] > y) != (b[1] > y)) & \
            (x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
        inside ^= cross
    dist = np.full(np.shape(x), np.inf)
    for d, _, _ in _segments(list(poly) + [poly[0]], x, y):
        dist = np.minimum(dist, d)
    return np.where(inside, -dist, dist)


def _in_boxes(boxes, x, y):
    out = np.zeros(np.shape(x), bool)
    for x0, y0, x1, y1 in boxes:
        out |= (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1)
    return out


def despike(h, free, limit=DESPIKE):
    """The lone points of a sheer edge brought within `limit` px of their 3x3
    neighbours' median (`free`: the points that may move)"""
    for _ in range(6):
        med = ndimage.median_filter(h, 3, mode="nearest")
        h = np.where(free, np.clip(h, med - limit, med + limit), h)
    return h


def relief(x, y, ground, edge, road, cell=16, sea=None):
    """The gorge's relief at island px points (`x`, `y`: a window of the island's
    points, `cell` px apart). `ground`: the island's heights there (px), `edge`: how far
    inside the gorge's zone each point is (px, 0 outside), `road`: its distance to the
    island's roads kept (px). Returns a dict: `h` (px), `inside` (the plateau's
    outline: the plateau, the gorge, the low basin), `void` (the gorge's floors),
    `region` (0 rock, 1 the west arm, 2 the east arm and the lacets' void, 3 the low
    basin), `scree` (the flank's scree, the desert's sand), `tiers` (the cultivated
    terraces' treads), `cut` (the ramp's cutting), `bed` (the beds), `water` (the
    water's points: their height its surface), `mouth` (the points of the river's bed
    beyond the outline, off the zone too), `springs` (each spring's line across its
    ledge to its lip), `shore` (where the river meets the sea). `sea`: the sea's
    points (none given: the ground at 0)"""
    x, y = np.asarray(x, float), np.asarray(y, float)
    shape = x.shape
    # No unevenness by the west wall
    d_wall = next(iter(_segments([(WALL_X, WALL_Y[0] - 30), (WALL_X, WALL_Y[1] + 30)],
                                 x, y)))[0]
    calm = _smoothstep((d_wall - CALM) / CALM_EASE)
    big, mid, small = (_noise(1, 520, x, y), _noise(2, 180, x, y), _noise(3, 64, x, y))

    # --- The gorge: its arms, the lacets' void, the low basin
    warp = calm * (WALL_MID * mid + WALL_SMALL * small)
    sd_w = _corridor(W_ARM, x, y)
    sd_e = np.minimum(_corridor(E_ARM, x, y), _polygon(UPPER, x, y))
    sd_l = _polygon(LOW, x, y)
    # (their walls uneven as one shape, its own distance: no rib of rock left between
    # two of them)
    union = (sd_w < 0) | (sd_e < 0) | (sd_l < 0)
    sd_void = np.where(union, 0.5 - ndimage.distance_transform_edt(union),
                       ndimage.distance_transform_edt(~union) - 0.5) * cell + warp

    # --- The plateau's outline: uneven, with ravines, never near the zone's edge nor
    # into the gorge
    sd = _polygon(OUTLINE, x, y)
    ravine = np.clip(1 - np.abs(_noise(4, 340, x, y)) / RAVINE_WIDTH, 0, 1)
    sd = sd + calm * (RIM_BIG * big + RIM_MID * mid + RAVINE * ravine)
    inside = ((sd < 0) | ((sd_void < GORGE_GUARD) & (_polygon(OUTLINE, x, y) < -40))) & \
        (edge > EDGE_MIN)
    # (the plan's high track on the rock, but over its two viaducts: the gorge's
    # walls' unevenness never under its abutments)
    d_ground = np.minimum.reduce([_distance(PLAN[a:b + 1], x, y)[0]
                                  for a, b in PLAN_GROUND])
    void = (sd_void < 0) & inside & ((d_ground > ABUTMENT) | (calm < 1))
    region = np.where(sd_l < 0, 3, np.where(sd_e < 0, 2, np.where(
        sd_w < 0, 1, np.where(sd_l <= np.minimum(sd_e, sd_w), 3,
                              np.where(sd_e <= sd_w, 2, 1))))) * void

    # --- The plateau, the massif, its spur's benches
    h = PLATEAU + calm * (4 * mid + 2 * small)
    # (the far east plateau, off the plan's track: gentle swells)
    d_plan, _ = _distance(PLAN, x, y)
    h += calm * 6 * big * _smoothstep((d_plan - 250) / 300) * (x > 20900)
    mx, my, rx, ry = MASSIF
    rho = np.hypot((x - mx) / rx, (y - my) / ry) * (1 + 0.05 * mid)
    top = SUMMIT - MASSIF_FALL * (rho / MASSIF_RIM) ** 2 + 3 * small
    massif = rho < MASSIF_RIM
    h = np.where(massif, top, h)
    strata = (rho >= MASSIF_RIM) & (rho < MASSIF_LEDGE[1]) & (np.abs(y - my) > 70) & \
        (_noise(5, 150, x, y) > -0.25)
    h = np.where(strata, PLATEAU + MASSIF_LEDGE[0], h)
    yb = y + SPUR_UNEVEN * mid
    in_spur = (x > SPUR_X[0]) & (x < SPUR_X[1]) & ~massif & ~strata
    for y0, level in SPUR:
        h = np.where(in_spur & (yb >= y0), np.minimum(h, level + 2 * small), h)
    # (the buttes on the plateaus: low mesas, sheer)
    for bx, by, rise, brx, bry in BUTTES:
        r = np.hypot((x - bx) / brx, (y - by) / bry) * (1 + 0.12 * mid)
        h = np.where((r < 1) & ~massif, PLATEAU + rise + 3 * small - 8 * r * r, h)
        h = np.where((r >= 1) & (r < 1.22) & ~massif & (_noise(5, 150, x, y) > 0),
                     np.maximum(h, PLATEAU + rise * 0.45), h)

    # --- The floors: along the dry beds
    d_rw, bed_rw = _level(RW, x, y)
    d_up = np.full(shape, np.inf)
    bed_up = np.zeros(shape)
    for line in (RE_UP, TE):
        d, lev = _level(line, x, y)
        bed_up = np.where(d < d_up, lev, bed_up)
        d_up = np.minimum(d_up, d)
    d_el, bed_el = _level(RE_LOW, x, y)
    floor_w = bed_rw + BANK_RISE + 1.5 * small
    # (the way down to the low basin along its east wall)
    lx0, lx1, ly0, ly1 = LINK
    link = _smoothstep((x - lx0 + 24) / 24) * (y > ly0) * (y < ly1 + 40)
    floor_w = np.where(link > 0, floor_w + (np.minimum(
        floor_w, LOW_LEVEL + np.clip(ly1 - y, 0, None) * (floor_w - LOW_LEVEL) /
        (ly1 - ly0)) - floor_w) * link, floor_w)
    floor_up = bed_up + BANK_RISE + 1.5 * small
    fan = np.maximum(0, bed_el + FAN_RISE - LOW_LEVEL) * \
        (1 - _smoothstep((d_el - FAN[0]) / (FAN[1] - FAN[0])))
    floor_l = LOW_LEVEL + fan
    floor = np.where(region == 3, floor_l, np.where(region == 2, floor_up, floor_w))
    h = np.where(void, floor, h)

    # --- Ledges half-way up the gorge's walls, the springs' ledges
    void_d, (vj, vi) = ndimage.distance_transform_edt(~void, return_indices=True)
    void_d = void_d * cell
    d_high, _ = _distance(PLAN[PLAN_HIGH[0]:PLAN_HIGH[1] + 1], x, y)
    ledge = inside & ~void & (void_d <= LEDGE) & (calm >= 1) & ~massif & ~strata & \
        ~in_spur & (d_high > LEDGE_CLEAR) & (_noise(6, LEDGE_FEATURE, x, y) > LEDGE_OVER) & \
        ~_in_boxes(NO_LEDGE, x, y)
    foot = floor[vj, vi]
    h = np.where(ledge, np.round((foot + 0.5 * (h - foot)) / 10) * 10, h)
    spring = np.zeros(shape, bool)
    source = np.zeros(shape, bool)
    lines = []
    for sx, sy, ux, uy in SPRINGS:
        one = (np.hypot(x - sx, y - sy) < SPRING_REACH) & inside & ~void & \
            (void_d <= SPRING_DEPTH)
        spring |= one
        # (its water: out of a cleft cut into the cliff behind the ledge, a basin at
        # its end, across the ledge to its lip)
        along, across = (x - sx) * ux + (y - sy) * uy, (y - sy) * ux - (x - sx) * uy
        axis = one & (np.abs(across) < 10)
        if not axis.any():
            continue
        lip, back = float(along[axis].max()), float(along[axis].min())
        cleft = inside & ~void & (
            ((np.abs(across) <= CLEFT[1]) & (along < back) & (along >= back - CLEFT[0]))
            | (np.hypot(along - (back - BASIN[0]), across) < BASIN[1]))
        spring |= cleft
        source |= cleft | (one & (np.abs(across) <= STREAM_HALF))
        lines.append([(sx + ux * (back - BASIN[0]), sy + uy * (back - BASIN[0])),
                      (sx + ux * lip, sy + uy * lip)])
    h = np.where(spring, np.minimum(h, SPRING), h)
    h = np.where(source, SPRING - SPRING_WATER, h)

    # --- The flank outside the rim, down to the island's ground
    out_d, (oj, oi) = ndimage.distance_transform_edt(~inside, return_indices=True)
    out_d = out_d * cell
    rim = h[oj, oi]
    rx_, ry_ = x[oj, oi], y[oj, oi]
    drop = np.maximum(rim - ground, 0)
    c1 = drop * (CLIFF_1[0] + CLIFF_1[1] * (0.5 + 0.5 * np.clip(_noise(7, 300, rx_, ry_), -1, 1)))
    w1 = BENCH[0] + BENCH[1] * (0.5 + 0.5 * np.clip(_noise(8, 220, rx_, ry_), -1, 1))
    c2 = drop * (CLIFF_2[0] + CLIFF_2[1] * (0.5 + 0.5 * np.clip(_noise(9, 260, rx_, ry_), -1, 1)))
    start = cell + np.ceil(w1 / cell) * cell
    left = drop - c1 - c2 - BENCH[2] * (start - cell)
    room = np.maximum((out_d + edge - 24) * 0.8 - start, 30)
    slope = np.maximum(TALUS, left / room)
    flank = np.where(out_d <= start, rim - c1 - BENCH[2] * (out_d - cell),
                     rim - c1 - BENCH[2] * (start - cell) - c2 - slope * (out_d - start))
    tiered = _in_boxes(GRADINS, rx_, ry_) & (rim > 200)
    rise, tread = TIER
    steps = np.floor((out_d - cell) / tread)
    flank = np.where(tiered, rim - c1 - rise * steps, flank)
    mouth = rim < 150
    flank = np.where(mouth, rim - MOUTH_SLOPE * out_d, flank)
    outside = ~inside
    h = np.where(outside, np.maximum(ground, flank), h)
    # (the sand: the scree and the ground beyond it, but before the tiers (the west
    # foreland, the crossroads) and down the mouth)
    scree = outside & ~tiered & ~mouth & (out_d > start)
    tiers = outside & (h - ground > 1.0) & tiered

    # --- The pillars
    for px_, py_, top_, radius in PILLARS:
        r = np.hypot(x - px_, y - py_) + 5 * small
        h = np.where(r < radius, np.maximum(h, top_ + 3 * small), h)

    # --- The dry beds' channels: in the gorge and down the mouth, never into the rock
    bed = np.zeros(shape, bool)
    free = void | outside
    d_tw, bed_tw = _level(TW, x, y)
    for d, lev, where in ((d_rw, np.where(region == 3, np.minimum(bed_rw, SILL), bed_rw),
                           free & (region != 2)),
                          (d_up, bed_up, region == 2), (d_el, bed_el, region == 3),
                          (d_tw, bed_tw, region == 1)):
        t = _smoothstep((d - BED_HALF) / BANK)
        cut = lev + (h - lev) * t
        h = np.where(where & (d < BED_HALF + BANK), np.minimum(h, cut), h)
        bed |= where & (d < BED_HALF)
    # (the pools at the falls' feet: level, up to the cliff's foot)
    for px_, py_, radius, bx, by in POOLS:
        d = np.hypot(x - px_, y - py_)
        at = int(np.argmin(d))
        d = np.minimum(d, next(iter(_segments([(px_, py_), (bx, by)], x, y)))[0]
                       + radius - POOL_NECK)
        lev, own = float(h.ravel()[at]), region == region.ravel()[at]
        t = _smoothstep((d - radius) / BANK)
        h = np.where(void & own & (d < radius + BANK),
                     np.minimum(h, lev + (h - lev) * t), h)
        bed |= void & own & (d < radius)

    # --- Eased into the island's ground at the zone's edge and along its roads
    w = _smoothstep(edge / EDGE_EASE) * \
        _smoothstep((road - ROAD_KEEP[0]) / (ROAD_KEEP[1] - ROAD_KEEP[0]))
    h = ground + (h - ground) * w

    # --- The provisional ramp: a cutting through the west rim, its floor at an even
    # grade from the access road's level to the plateau's
    cut = np.zeros(np.shape(h), bool)
    ramp_grade = 0.0
    if RAMP:
        d_ramp, s_ramp = _distance(RAMP, x, y)
        length = float(np.hypot(*np.diff(np.asarray(RAMP, float), axis=0).T).sum())
        foot_j = int(np.argmin(np.hypot(x - RAMP[0][0], y - RAMP[0][1])))
        h0 = float(h.ravel()[foot_j])
        grade = np.clip((s_ramp - RAMP_ENDS) / (length - 2 * RAMP_ENDS), 0, 1)
        target = h0 + (PLATEAU - h0) * grade
        t = _smoothstep((d_ramp - RAMP_HALF) / (RAMP_SIDE - RAMP_HALF))
        h = np.where(d_ramp < RAMP_SIDE, target + (h - target) * t, h)
        cut = d_ramp < RAMP_HALF + 16
        ramp_grade = (PLATEAU - h0) / (length - 2 * RAMP_ENDS)

    # --- The river on from the plateau's outline to the sea: its bed cut into the
    # ground it runs through (the zone's south edge, the desert, the beach), its water
    # never rising on the way, level with the sea where it meets it
    if sea is None:
        sea = ground <= 0.05
    k0 = next(k for k, p in enumerate(RW) if p[1] >= 18327)
    nodes = np.asarray(RW[k0:] + MOUTH, float)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(nodes[:, :2], axis=0).T))])
    s = np.arange(0, run[-1], 8.0)
    px_, py_, prof = (np.interp(s, run, nodes[:, k]) for k in range(3))
    ji = np.clip(np.round((py_ - y[0, 0]) / cell).astype(int), 0, shape[0] - 1)
    ii = np.clip(np.round((px_ - x[0, 0]) / cell).astype(int), 0, shape[1] - 1)
    level = prof.copy()
    end = len(s)
    for k in range(len(s)):
        if sea[ji[k], ii[k]]:
            end = k
            break
        if not inside[ji[k], ii[k]]:
            under = MOUTH_DEPTH if edge[ji[k], ii[k]] <= 0 else 0.0
            level[k] = max(0.0, min(level[k - 1] if k else prof[k], prof[k],
                                    h[ji[k], ii[k]] - under))
    level[end:] = 0.0
    d_m, lev_m = _level([(px_[k], py_[k], level[k]) for k in range(0, min(end + 4, len(s)))],
                        x, y)
    reach = outside & ~sea & (d_m < BED_HALF + BANK)
    t = _smoothstep((d_m - BED_HALF) / BANK)
    h = np.where(reach, np.minimum(h, lev_m + (h - lev_m) * t), h)
    mouth = outside & ~sea & (d_m < BED_HALF)
    water = (bed & inside) | source | mouth
    wet = h.copy()

    # --- No lone point on the sheer edges (but the wall's own face: straight; nor the
    # water: its surface as laid)
    face = (np.abs(x - WALL_X) < 40) & (y > WALL_Y[0] - 24) & (y < WALL_Y[1] + 24)
    h = despike(h, ~face & (np.abs(h - ground) > 0.5))
    # (a point of water left lone in the rock, a cleft's end: rock again)
    for _ in range(3):
        lone = water & (np.abs(wet - ndimage.median_filter(
            np.where(water, wet, h), 3, mode="nearest")) > DESPIKE)
        water &= ~lone
    h = np.where(water, wet, h)
    return {"h": h, "inside": inside, "void": void, "region": region, "scree": scree,
            "calm": calm < 1, "water": water, "mouth": reach, "springs": lines,
            "shore": (float(px_[min(end, len(s) - 1)]), float(py_[min(end, len(s) - 1)])),
            "tiers": tiers, "cut": cut, "bed": bed, "grade": ramp_grade}


def window(zone, cell, pad=6, south=None):
    """The zone's box (slices of the island's points), `pad` cells round it; down to
    `south` (y px: the river's mouth, off the zone)"""
    js, is_ = np.nonzero(zone)
    rows, cols = zone.shape
    last = js.max() + pad + 1
    if south is not None:
        last = max(last, int(south // cell) + pad + 1)
    return (slice(max(0, js.min() - pad), min(rows, last)),
            slice(max(0, is_.min() - pad), min(cols, is_.max() + pad + 1)))


def _road_distance(roads, x, y):
    """Each point's distance (px) to the nearest of `roads` (polylines, px)"""
    best = np.full(np.shape(x), np.inf)
    for pts in roads:
        pts = np.asarray(pts, float)
        if len(pts) < 2:
            continue
        near = (pts[:, 0] > x.min() - 400) & (pts[:, 0] < x.max() + 400) & \
            (pts[:, 1] > y.min() - 400) & (pts[:, 1] < y.max() + 400)
        if not near.any():
            continue
        k0, k1 = np.flatnonzero(near)[[0, -1]]
        best = np.minimum(best, _distance(pts[max(0, k0 - 1):k1 + 2], x, y)[0])
    return best


def lay_gorge(fin, cell, names, props, prop_types, roads, late_roads, scale_k,
              a_water):
    """The gorge laid into fin: its relief over its zone (the cells of its biome), its
    water (the island's fresh water: the flags' `a_water` bit, its points' height its
    surface) and its river's bed on to the sea, the props there removed (the salt
    flat's, the ruins: all of them), its own placed (plants and rocks, its falls,
    their foam and mist, the rapids' foam, the banks' reeds). `roads`: the island's
    roads laid before it (px polylines: their ground kept), `late_roads`: its own,
    laid after it (the access road: px polylines; its plants keep off them). Returns (the props, the points its relief changed)"""
    zone = fin["biome"] == names.index("gorge")
    win = window(zone, cell, south=MOUTH[-1][1])
    jj, ii = np.mgrid[win]
    x, y = ii * cell, jj * cell
    ground = fin["h"][win].copy()
    edge = ndimage.distance_transform_edt(zone)[win] * cell
    road = _road_distance(roads, x, y)
    fixed = (fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"] | fin["circuit"])[win]
    f = relief(x, y, ground, edge, road, cell, fin["sea"][win])
    changed = (np.abs(f["h"] - ground) > 0.05) & (zone[win] | f["mouth"])
    assert not (fixed & (changed | f["water"])).any(), \
        "the gorge over the island's water or a circuit"
    assert (road[f["mouth"]] > 80).all(), "the gorge's river across a road"
    fin["h"][win] = np.where(changed, f["h"], ground)
    print("gorge: %d points of a ledge's stream beside its fall dried (its rock)" %
          trim_lips(fin["h"][win], f["water"], x, y))
    fin["water"][win] |= f["water"]
    fin["attrs"][win] |= np.where(f["water"], a_water, 0).astype(fin["attrs"].dtype)
    rows, cols = fin["h"].shape
    keep = np.zeros((rows, cols), bool)
    keep[win] = changed
    # (its relief kept as laid by the steps' rounding, the streams, the trails and
    # the landmarks' placers: a circuit's square to them all; the ground as it was
    # for those looking for the countryside's hilltops, valhalla_crater.py
    # natural_heights)
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    fin.setdefault("made_relief", []).append((win, changed, ground))
    fin["gorge"] = {"win": win, "scree": f["scree"] & zone[win],
                    "h": fin["h"][win].copy(), "laid": changed, "calm": f["calm"],
                    "tints": tints(f["water"], f["inside"], x, y, f["shore"])}
    # The props: the zone and the river's bed emptied, then its own
    gone = np.zeros((rows, cols), bool)
    gone[win] = zone[win] | f["mouth"]
    kept = [p for p in props if not gone[min(rows - 1, max(0, int(round(p[2] / cell)))),
                                         min(cols - 1, max(0, int(round(p[1] / cell))))]]
    # (its plants on the zone's own box, as before its river went on to the sea: the
    # same draws, the same places)
    n = window(zone, cell)[0].stop - win[0].start
    own = plants({k: v[:n] if isinstance(v, np.ndarray) else v for k, v in f.items()},
                 x[:n], y[:n], fin["h"][win][:n], zone[win][:n], road[:n],
                 _road_distance(late_roads, x, y)[:n], prop_types, cell)
    wet, falls = waters(f, fin["h"], fin["water"], prop_types, cell)
    counts = {}
    for p in own + wet:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    hz = fin["h"][win]
    print("gorge: %d points laid (%d of plateau, %d of gorge floor), heights %.0f..%.0f "
          "px, the ramp at %.0f %%; %d props removed, %d placed (%s)" % (
              int(changed.sum()), int((f["inside"] & ~f["void"]).sum()),
              int(f["void"].sum()), hz[changed].min(), hz[changed].max(),
              f["grade"] * 100, len(props) - len(kept), len(own) + len(wet),
              ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    print("gorge: %d points of water, its river into the sea at (%d, %d); falls: %s" % (
        int(f["water"].sum()), f["shore"][0], f["shore"][1],
        ", ".join("(%d, %d) %d px %s" % fall for fall in falls)))
    return kept + own + wet, keep


def trim_lips(h, water, x, y):
    """A spring's stream is as wide as STREAM_HALF across its ledge, but the ledge's
    lip is the cliff's own line, uneven. At the stream's edge (the ledge's dry rock
    on one side ACROSS the stream), a lone point of its water off the fall's line
    was drawn as a sliver of water down the face beside the veils (a turquoise band
    beside the two cliffs' falls): either standing out past the lip (the pool's
    water next to it on its other side: the west cliff's), or a lip's point set back
    behind it (the stream's water next to it on its other side going on a point
    further before it falls: the east cliff's). Such a point is the ledge's rock
    again, dry: the fall's lip is one line, the veils cover all of it. `h`, `water`
    (changed in place): the zone's window; returns the points dried"""
    dry = np.zeros(h.shape, bool)

    def beside(a, dj, di):
        return np.roll(a, (-dj, -di), axis=(0, 1))

    for sx, sy, ux, uy in SPRINGS:
        ledge = water & (np.hypot(x - sx, y - sy) < SPRING_REACH + 48) & \
            (np.abs(h - (SPRING - SPRING_WATER)) < 1)
        # (a lip's point: the pool's water next to it down the stream's way)
        ahead = (int(uy), int(ux))
        lip = ledge & beside(water, *ahead) & (beside(h, *ahead) < h - 40)
        for side in (1, -1):
            # (the neighbours across the stream: the way turned a quarter)
            dj, di = int(ux) * side, -int(uy) * side
            rock = ~beside(water, -dj, -di)
            pool = beside(water, dj, di) & (beside(h, dj, di) < h - 40)
            runs_on = beside(ledge, dj, di) & ~beside(lip, dj, di)
            dry |= ledge & rock & (pool | (lip & runs_on))
    h[dry] = SPRING
    water[dry] = False
    return int(dry.sum())


def tints(water, inside, x, y, shore):
    """The torrent's tint's boxes for island.json's waterTints (hub-water.ts): the
    gorge's water, and its river's from the plateau's outline to the shore (a narrow
    box: the sea either side keeps its own colour)"""
    out = []
    for part, south in ((water & inside, None), (water & ~inside, shore[1])):
        if not part.any():
            continue
        x0, x1 = x[part].min() - TINT_MARGIN, x[part].max() + TINT_MARGIN
        y0, y1 = y[part].min() - TINT_MARGIN, y[part].max() + TINT_MARGIN
        if south is not None:
            # (the tint eased out over the box's last 24 px: at the shore)
            y0, y1 = y0 + TINT_MARGIN - 24, south + 24
        out.append({"x": int(x0), "y": int(y0), "width": int(x1 - x0),
                    "height": int(y1 - y0), "color": list(TINT)})
    return out


def water_tints(fin):
    """island.json's waterTints' entries for the gorge's water (lay_gorge's)"""
    return fin["gorge"]["tints"] if "gorge" in fin else []


def _walk(points, step=4.0):
    """A polyline's points every `step` px"""
    pts = np.asarray([p[:2] for p in points], float)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    at = np.arange(0, run[-1] + 0.01, step)
    return np.stack([np.interp(at, run, pts[:, 0]), np.interp(at, run, pts[:, 1])], 1)


def water_lines(springs):
    """The water's lines from its springs down (px polylines): the west arm's to the
    sea, the east arm's to the confluence, the two cliffs' falls' to their beds"""
    tail = [p[:2] for p in RW] + [p[:2] for p in MOUTH]
    return [springs[0] + tail, springs[1] + [p[:2] for p in RE_UP + RE_LOW],
            springs[2] + [p[:2] for p in TW], springs[3] + [p[:2] for p in TE]]


def waters(f, h, water, prop_types, cell):
    """The water's props, on the island's heights as laid: a fall wherever the water
    steps down along its lines (waterfalls.py lay_fall: the five high falls, one jet
    each; the confluence's two sills, the rivers' low veil), their foam and mist; the
    rapids' foam between the sills; reeds and wet pebbles on the low basin's banks
    (banks.py's). [type, x, y, scale, rot(, hue)] and the falls (x, y, drop, kind)"""
    from banks import PEBBLE_HUES, PEBBLE_SCALES, REED_HUES, REED_SCALES
    from waterfalls import _wet, ground_at, lay_fall
    rng, mist_rng = (np.random.default_rng(SEED + k) for k in (20, 21))
    props, falls = [], []
    lines = water_lines(f["springs"])
    for line in lines:
        pts = _walk(line)
        g = np.array([ground_at(h, cell, px_, py_) for px_, py_ in pts])
        k = 0
        while k < len(pts) - 6:
            if g[k] - g[k + 5] < 8:
                k += 1
                continue
            way = pts[k + 5] - pts[k]
            way = way / np.hypot(*way)
            # (straight down the map's axes where the line is: the faces are)
            if abs(way[0]) > 0.94 or abs(way[1]) > 0.94:
                way = np.round(way)
            placed, fall = lay_fall(h, water, cell, pts[k], way, prop_types, rng,
                                    mist_rng)
            props += placed
            if fall:
                falls.append(fall)
            k += 24
    # The rapids: foam between the sills, on the beds (level water under each patch)
    rng = np.random.default_rng(SEED + 22)
    foam = prop_types.index("foam")
    for line in (RW, RE_LOW):
        pts = _walk(line, RAPID_STEP)
        for px_, py_ in pts:
            ox, oy, roll, size, turn = (rng.uniform(-0.6, 0.6) * BED_HALF,
                                        rng.uniform(-0.4, 0.4) * RAPID_STEP,
                                        rng.uniform(), rng.uniform(35, 70),
                                        rng.integers(360))
            u, v = px_ + ox, py_ + oy
            if not RAPIDS[0] < v < RAPIDS[1] or roll > RAPID_KEEP or \
                    not _wet(water, cell, u, v):
                continue
            around = [ground_at(h, cell, u + dx, v + dy)
                      for dx in (-8, 0, 8) for dy in (-8, 0, 8)]
            if max(around) - min(around) < 2 and not any(
                    np.hypot(p[1] - u, p[2] - v) < 40 for p in props):
                props.append([foam, int(u), int(v), int(size), int(turn)])
    # The banks' reeds and wet pebbles: the low basin's and the mouth's
    rng = np.random.default_rng(SEED + 23)
    reeds, pebbles = prop_types.index("reeds"), prop_types.index("pebbles")
    for line in (RW + MOUTH, RE_LOW):
        pts = _walk(line, REED_STEP)
        way = np.gradient(pts, axis=0)
        way /= np.hypot(*way.T)[:, None] + 1e-9
        for (px_, py_), (tx, ty) in zip(pts, way):
            side, out, roll, pick, u1, u2, turn = (
                rng.choice((-1, 1)), rng.uniform(4, 14), rng.uniform(), rng.uniform(),
                rng.uniform(), rng.integers(1 << 16), rng.integers(360))
            u = px_ - ty * side * (BED_HALF + out)
            v = py_ + tx * side * (BED_HALF + out)
            if v < RAPIDS[0] or roll > REED_KEEP or _wet(water, cell, u, v) or \
                    ground_at(h, cell, u, v) - ground_at(h, cell, px_, py_) > 8:
                continue
            if pick < 0.7:
                scales, hues, kind = REED_SCALES, REED_HUES, reeds
            else:
                scales, hues, kind = PEBBLE_SCALES, PEBBLE_HUES, pebbles
            props.append([kind, int(u), int(v),
                          int(scales[0] + (scales[1] - scales[0]) * u1), int(turn),
                          int(hues[u2 % len(hues)])])
    return props, falls


def settle_roads(fin):
    """After a late road is laid over the gorge (island1_map.py lay_late_roads: its
    shoulders eased into the ground over 8 cells): the gorge's relief put back beside
    it where the shoulders cut a cliff down (more than ROAD_CUT px) and all round
    the west wall (its face, its top and its foot as laid); the road's own points
    and those beside them left to it. Returns the points put back"""
    g = fin["gorge"]
    win = g["win"]
    now = fin["h"][win]
    by_road = ndimage.binary_dilation(fin["road"][win], iterations=1)
    back = g["laid"] & ~by_road & (
        (g["h"] - now > ROAD_CUT) | (g["calm"] & (np.abs(g["h"] - now) > 0.01)))
    fin["h"][win] = np.where(back, g["h"], now)
    return int(back.sum())


def plants(f, x, y, h, zone, road, late_road, prop_types, cell):
    """Its own plants and rocks: [type, x, y, scale, rot(, hue)] (SEED + 3050..3090)"""
    gy, gx = np.gradient(h, cell)
    slope = np.hypot(gx, gy)
    level = ndimage.maximum_filter(slope, 3) < 0.16
    clear = zone & (road > 60) & (late_road > 60) & ~f["bed"] & ~f["cut"] & \
        ~ndimage.binary_dilation(f["water"], iterations=1)
    out = []

    def scatter(seed, kinds, rule, where, hue=None, turn=None):
        rng = np.random.default_rng(SEED + seed)
        spacing, keep, (s0, s1) = rule
        gx_, gy_ = np.meshgrid(np.arange(x.min() + spacing / 2, x.max(), spacing),
                               np.arange(y.min() + spacing / 2, y.max(), spacing))
        px_ = (gx_ + rng.uniform(-0.45, 0.45, gx_.shape) * spacing).ravel()
        py_ = (gy_ + rng.uniform(-0.45, 0.45, gy_.shape) * spacing).ravel()
        roll, u = rng.uniform(0, 1, px_.shape), rng.uniform(0, 1, px_.shape)
        rot, pick = rng.integers(0, 360, px_.shape), rng.integers(0, len(kinds), px_.shape)
        i = np.clip(np.round((px_ - x.min()) / cell).astype(int), 0, x.shape[1] - 1)
        j = np.clip(np.round((py_ - y.min()) / cell).astype(int), 0, x.shape[0] - 1)
        ok = where[j, i] & (roll < (keep[j, i] if isinstance(keep, np.ndarray) else keep))
        for k in np.flatnonzero(ok):
            prop = [prop_types.index(kinds[pick[k]]), int(px_[k]), int(py_[k]),
                    int(s0 + (s1 - s0) * u[k]),
                    int(turn[j[k], i[k]]) % 360 if turn is not None else int(rot[k])]
            if hue is not None:
                prop.append(hue)
            out.append(prop)

    grass = clear & level & ~f["scree"]
    high = f["inside"] & ~f["void"]
    # Trees in clumps on the plateaus and the foreland, a few on the gorge's floors
    clumps = _noise(50, 300, x, y)
    scatter(50, ("oak", "oak", "birch"), (TREES[0], np.where(
        clumps > 0.15, TREES[1], np.where(f["void"], 0.06, 0.03)), TREES[2]),
            grass & ~f["tiers"])
    scatter(60, ("bush",), BUSHES, grass & ~f["tiers"])
    # Brown sandstone rocks at the cliffs' feet (rock, boulder: hub-props.ts
    # PROP_TINTS 6, the cliffs' own brown; the red 2 was a bright orange in the sun)
    cliff = ndimage.maximum_filter(slope, 7) > 1.2
    scatter(70, ("rock", "rock", "boulder"), ROCKS,
            clear & cliff & (slope < 0.5) & ~high, hue=6)
    # Crops along the tiers, turned along them
    along = np.degrees(np.arctan2(-gx, gy)) + 90
    d_out = ndimage.distance_transform_edt(~f["inside"]) * cell
    ty, tx = np.gradient(d_out, cell)
    scatter(80, ("croprow",), CROPS, clear & (slope < 0.3) & f["tiers"],
            turn=np.degrees(np.arctan2(tx, ty)) + 90 + 0 * along)
    scatter(90, ("flowers",), FLOWERS, grass & (f["void"] | f["tiers"]))
    return out


def paint_scree(biome, fin, names):
    """The island's biomes with the gorge's flanks' scree given back to the desert (the
    sand climbing to the cliffs' feet; once the wildlife is placed: none there)"""
    g = fin.get("gorge")
    if g is None:
        return biome
    out = biome.copy()
    part = out[g["win"]]
    part[g["scree"] & (part == names.index("gorge"))] = names.index("desert")
    return out


# ---------------------------------------------------------------------------
# features.json: the cliffs too steep to climb, the points with no way out
# ---------------------------------------------------------------------------

def _box(info_or_zone, cell):
    """The gorge's box (island px, multiples of 64) round its zone's cells"""
    js, is_ = np.nonzero(info_or_zone)
    x0, y0 = (is_.min() * cell) // 64 * 64 - 64, (js.min() * cell) // 64 * 64 - 64
    x1, y1 = -(-(is_.max() * cell) // 64) * 64 + 64, -(-(js.max() * cell) // 64) * 64 + 64
    return int(x0), int(y0), int(x1), int(y1)


def steep_mask(heights, cell, box, roads):
    """The ground steeper than CLIMB (bool, SLOPE_CELL px a cell) over `box`, off the
    island's roads (`roads`: [(points px, half px)])"""
    from scipy.spatial import cKDTree
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:(y1 - y0) // SLOPE_CELL, 0:(x1 - x0) // SLOPE_CELL] * SLOPE_CELL \
        + SLOPE_CELL / 2
    ground = ndimage.map_coordinates(np.asarray(heights, float),
                                     [(yy + y0) / cell, (xx + x0) / cell], order=1,
                                     mode="nearest")
    sy, sx = np.gradient(ground, SLOPE_CELL)
    steep = np.hypot(sx, sy) > CLIMB
    points = np.stack([(xx + x0).ravel(), (yy + y0).ravel()], axis=1)
    for pts, half in roads:
        pts = np.asarray(pts, float)
        near = (pts[:, 0] > x0 - 64) & (pts[:, 0] < x1 + 64) & (pts[:, 1] > y0 - 64) & \
            (pts[:, 1] < y1 + 64)
        if near.sum() < 2:
            continue
        # (every 4 px along it)
        line = pts[near]
        seg = np.hypot(*np.diff(line, axis=0).T)
        at = np.concatenate([[0], np.cumsum(seg)])
        s = np.arange(0, at[-1], 4.0)
        dense = np.stack([np.interp(s, at, line[:, 0]), np.interp(s, at, line[:, 1])], 1)
        d = cKDTree(dense).query(points, distance_upper_bound=half + SLOPE_ROAD + 8)[0]
        steep &= ~(d.reshape(steep.shape) < half + SLOPE_ROAD)
    return steep


#: A deck's abutment: under its roadway and ABUT_SIDE px beside it, the cells where the
#: ground comes up to within ABUT px under the deck (px)
ABUT = 4.0
ABUT_SIDE = 8.0


def clear_abutments(steep, heights, cell, box, decks):
    """`steep` (steep_mask's) without the cells at the decks' abutments (`decks`:
    island.json's): where the ground comes up to a deck's roadway a kart on the deck
    rides the ground itself (hub-tunnels.ts: the higher of the two), and the cliff's
    edge there, steeper than CLIMB, stopped it dead (the north-west viaduct's east end,
    18 px off its axis: step 7's opponents, on their racing line). Returns (the mask,
    the cells cleared)"""
    from scipy.spatial import cKDTree
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:(y1 - y0) // SLOPE_CELL, 0:(x1 - x0) // SLOPE_CELL] * SLOPE_CELL \
        + SLOPE_CELL / 2
    ground = ndimage.map_coordinates(np.asarray(heights, float),
                                     [(yy + y0) / cell, (xx + x0) / cell], order=1,
                                     mode="nearest")
    # (the highest ground within a point of the relief: the rim itself is a facet
    # from the plateau's last point down to the gorge's first)
    ground = ndimage.maximum_filter(ground, size=2 * (cell // SLOPE_CELL) + 1)
    points = np.stack([(xx + x0).ravel(), (yy + y0).ravel()], axis=1)
    out = steep.copy()
    for deck in decks or ():
        line = np.asarray(deck["line"], float)
        at = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
        s = np.arange(0, at[-1] + 2.0, 4.0)
        dense = np.stack([np.interp(s, at, line[:, 0]), np.interp(s, at, line[:, 1])], 1)
        z = np.interp(s, at, line[:, 2])
        reach = deck["half"] + ABUT_SIDE
        d, k = cKDTree(dense).query(points, distance_upper_bound=reach)
        near = d < reach
        level = np.where(near, z[np.minimum(k, len(z) - 1)], np.inf).reshape(steep.shape)
        out &= ~(ground >= level - ABUT)
    return out, int(steep.sum() - out.sum())


def trapped(heights, zone, cell):
    """The zone's points a kart can neither drive out of nor fall from (bool): from
    each point it goes to a neighbour unless that one is on ground steeper than CLIMB
    and higher by more than hub-features.ts' SLOPE_CLIMB (0.5) of the way (it never
    climbs the masked cliffs, it falls down any); out: any point off the zone"""
    h = np.asarray(heights, float)
    gy, gx = np.gradient(h, cell)
    steep = np.hypot(gx, gy) > CLIMB
    free = ~zone
    moves = [(dj, di) for dj in (-1, 0, 1) for di in (-1, 0, 1) if dj or di]
    while True:
        grown = free.copy()
        for dj, di in moves:
            # (from a point to its neighbour at (dj, di): allowed?)
            to_h = np.roll(h, (-dj, -di), axis=(0, 1))
            to_steep = np.roll(steep, (-dj, -di), axis=(0, 1))
            to_free = np.roll(free, (-dj, -di), axis=(0, 1))
            ok = ~(to_steep & (to_h - h > 0.5 * cell * math.hypot(dj, di)))
            grown |= to_free & ok
        if (grown == free).all():
            return zone & ~free
        free = grown


def encode(mask, x0, y0, cell):
    """A mask for features.json (frost_run.py encode_walls: each row its runs of cells
    from its west side, alternately open and walled)"""
    rows = []
    for row in mask:
        change = np.flatnonzero(np.diff(np.r_[0, row.astype(np.int8), 0]))
        rows.append(np.diff(np.r_[0, change]).astype(int).tolist())
    return {"x": int(x0), "y": int(y0), "cell": int(cell), "cols": int(mask.shape[1]),
            "rows": rows}


def features(heights, biomes, names, cell, roads, decks=()):
    """The gorge's group for features.json: its box, its `slopes` (the cliffs too steep
    to climb; none at its decks' abutments: `decks`, island.json's), its `pit` if a
    point has no way out (none as laid). `heights`, `biomes`: the island's points as
    exported; `roads`: [(points px, half px)]"""
    zone = _zone(biomes, names)
    if not zone.any():
        return None
    box = _box(zone, cell)
    steep = steep_mask(heights, cell, box, roads)
    steep, cleared = clear_abutments(steep, heights, cell, box, decks)
    print("features: the gorge, %d steep cells left open at its decks' abutments" %
          cleared)
    # (no `slopes` mask: the physics' slopes are hard to climb, a wall over 70°,
    # racer.service.ts; `steep` still tells where a kart could be stuck)
    group = {"id": "gorge", "name": "Gorge rouage", "box": list(box), "traps": [],
             "conveyors": []}
    win = window(zone, cell, 8)
    stuck = trapped(np.asarray(heights, float)[win], zone[win], cell)
    if stuck.any():
        # (a point with no way out: a kart there is put back where it came from)
        pit = np.zeros(((box[3] - box[1]) // cell, (box[2] - box[0]) // cell), bool)
        js, is_ = np.nonzero(stuck)
        pit[js + win[0].start - box[1] // cell, is_ + win[1].start - box[0] // cell] = True
        group["pit"] = encode(pit, box[0] - cell // 2, box[1] - cell // 2, cell)
    print("features: the gorge, %d cells too steep to climb, %d points with no way out" % (
        int(steep.sum()), int(stuck.sum())))
    return group


def _zone(biomes, names):
    """The gorge's zone on an exported island: its biome's points and its scree's (the
    desert's, paint_scree) inside it (the holes of its biome's mask filled)"""
    own = np.asarray(biomes) == names.index("gorge")
    return ndimage.binary_fill_holes(ndimage.binary_closing(own, iterations=2)) | own


# ---------------------------------------------------------------------------
# The checks and the views of an exported island
# ---------------------------------------------------------------------------

#: The checks' tolerances (px): the plateau's, the low level's, the beds', the wall's
#: face (its top and foot columns), the massif's summit
TOL_LEVEL = 8.0
TOL_BED = 6.0
TOL_WALL = 0.5
#: The plateau's and the low level's points checked along the plan's track (px either
#: side of its line)
CHECK_HALF = 40.0
#: The beds' key points: (name, x, y, level px)
BED_POINTS = (("west head's pool", 19564, 16864, 105), ("east head's pool", 20370, 16864, 112),
              ("west cliff fall's foot", 19505, 17431, 86),
              ("east cliff fall's foot", 20752, 17540, 110),
              ("under the hairpin", 20212, 17700, 58), ("confluence", 19653, 18094, 45),
              ("under the stone bridge", 19546, 18327, 22))


def check(info, heights, biomes, groups=(), attrs=None, props=None):
    """An exported island's gorge checked: (problems, report). Its plateau's and its
    low level's heights along the plan's track, its beds' at their key points, the
    falls' steps, the west wall's face (level top, level foot, sheer, straight), the
    massif over the future tunnel, no point without a way out but in its `pit`; with
    the island's flags (`attrs`): its water at the beds' key points, never rising
    along its lines, joined to the sea; with its props: its five high falls"""
    names = [b["id"] for b in info["biomes"]]
    cell = info["cell"]
    problems, report = [], {}
    if "gorge" not in names:
        return ["no gorge biome"], report
    zone = _zone(biomes, names)
    h = np.asarray(heights, float)

    def at(px_, py_):
        return float(ndimage.map_coordinates(h, [[py_ / cell], [px_ / cell]], order=1)[0])

    def along(points, step=16.0):
        pts = np.asarray(points, float)
        out = []
        for a, b in zip(pts[:-1], pts[1:]):
            n = max(1, int(np.hypot(*(b - a)) // step))
            out += [a + (b - a) * k / n for k in range(n)]
        return np.array(out + [pts[-1]])

    # The plateau along the plan's high level (but its viaducts and its tunnel: the
    # gorge's arms and the massif), the low level along its low straight (but the
    # stone bridge)
    high = along(PLAN[PLAN_HIGH[0]:PLAN_HIGH[1] + 1])
    skip = [(19438, 19689), (19761, 20012), (20227, 20513)]
    high = np.array([p for p in high if not any(a - 24 <= p[0] <= b + 24 and p[1] < 17100
                                                for a, b in skip)])
    hs = np.array([at(*p) for p in high])
    report["plateau"] = "%.0f..%.0f px along the plan's high level" % (hs.min(), hs.max())
    if np.abs(hs - PLATEAU).max() > TOL_LEVEL:
        k = int(np.argmax(np.abs(hs - PLATEAU)))
        problems.append("gorge: its plateau %.0f px at (%d, %d) (expected %.0f)" % (
            hs[k], high[k][0], high[k][1], PLATEAU))
    low = along([PLAN[29], PLAN[0], PLAN[1]] + [(19689, 18327)])
    low = np.concatenate([low, along([PLAN[2], PLAN[3]]), along(PLAN[27:30])])
    ls = np.array([at(*p) for p in low])
    report["low level"] = "%.0f..%.0f px along the plan's low level" % (ls.min(), ls.max())
    if np.abs(ls - LOW_LEVEL).max() > TOL_LEVEL:
        k = int(np.argmax(np.abs(ls - LOW_LEVEL)))
        problems.append("gorge: its low level %.0f px at (%d, %d) (expected %.0f)" % (
            ls[k], low[k][0], low[k][1], LOW_LEVEL))
    # The beds
    beds = []
    for name, bx, by, level in BED_POINTS:
        got = at(bx, by)
        beds.append("%s %.0f" % (name, got))
        if abs(got - level) > TOL_BED:
            problems.append("gorge: its bed at the %s (%d, %d) %.0f px (expected %.0f)"
                            % (name, bx, by, got, level))
    report["beds"] = ", ".join(beds)
    # The falls' steps: from the springs' ledges to the beds, the hairpin's
    falls = []
    for (name, bx, by, level), (sx, sy, _, _), want in zip(
            BED_POINTS[:4], SPRINGS, (100, 100, 120, 95)):
        j, i = int(round(sy / cell)), int(round(sx / cell))
        patch = h[j - 4:j + 5, i - 4:i + 5]
        ledge = patch[np.abs(patch - SPRING) < 3]
        fall = (float(ledge.mean()) if len(ledge) else float("nan")) - at(bx, by)
        falls.append("%s %.0f" % (name.split("'")[0], fall))
        if not len(ledge) or abs(fall - want) > 12:
            problems.append("gorge: the %s's fall %.0f px (expected %d)" % (
                name, fall, want))
    step = at(20215, 17616) - at(20212, 17700)
    falls.append("hairpin %.0f" % step)
    if abs(step - 50) > 10:
        problems.append("gorge: the fall under the hairpin %.0f px (expected 50)" % step)
    report["falls"] = ", ".join(falls)
    # The water: at the beds' key points, down its lines to the sea
    if attrs is not None:
        from waterfalls import ground_at
        wet = (np.asarray(attrs) & 0x10) > 0
        dry = [name for name, bx, by, _ in BED_POINTS
               if not wet[int(round(by / cell)), int(round(bx / cell))]]
        springs = [[(sx - ux * 56, sy - uy * 56), (sx - ux * 8, sy - uy * 8)]
                   for sx, sy, ux, uy in SPRINGS]
        rises, gaps = 0.0, 0
        for line in water_lines(springs):
            pts = _walk(line, 8.0)
            on = np.array([wet[int(round(q[1] / cell)), int(round(q[0] / cell))]
                           for q in pts])
            lev = np.array([ground_at(h, cell, q[0], q[1]) for q in pts])
            gaps += int((~on[2:]).sum())
            rises = max(rises, float(np.max(lev[3:] - lev[2:-1], initial=0.0)))
        sea = np.asarray(biomes) == names.index("sea")
        gaps = 0
        for line in water_lines(springs):
            on = np.array([(wet | sea)[int(round(q[1] / cell)), int(round(q[0] / cell))]
                           for q in _walk(line, 8.0)])
            first, last = np.flatnonzero(on)[[0, -1]] if on.any() else (0, len(on) - 1)
            gaps += int((~on[first:last + 1]).sum()) + (0 if on.any() else len(on))
        lab, _ = ndimage.label(wet | sea, structure=np.ones((3, 3), bool))
        here = lab[int(round(18094 / cell)), int(round(19653 / cell))]
        joined = bool(here) and bool((sea & (lab == here)).any())
        report["water"] = "%d points in its zone, %d points of its lines dry, rising " \
            "%.1f px at most along them, %s the sea" % (
                int((wet & zone).sum()), gaps, rises,
                "joined to" if joined else "NOT joined to")
        if dry or gaps or rises > 1.0 or not joined:
            problems.append("gorge: its water (%s%s)" % (
                report["water"], "; dry at: " + ", ".join(dry) if dry else ""))
    if props is not None and "plungefall" in info.get("propTypes", ()):
        jet = info["propTypes"].index("plungefall")
        box = _box(zone, cell)
        jets = [p for p in props if p[0] == jet and box[0] < p[1] < box[2]
                and box[1] < p[2] < box[3]]
        heights_ = sorted(round(p[3] / 100 * 30) for p in jets)
        report["high falls"] = "%d veils (%s px)" % (len(jets), ", ".join(
            "%d" % v for v in heights_))
        wanted = [p[:2] for p in SPRINGS] + [(20215, 17650)]
        missing = [w for w in wanted
                   if not any(np.hypot(p[1] - w[0], p[2] - w[1]) < 90 for p in jets)]
        if missing:
            problems.append("gorge: no high fall at %s" % ", ".join(
                "(%d, %d)" % w for w in missing))
    # The west wall
    i_top, i_foot = int(WALL_X // cell), int(WALL_X // cell) + 1
    j0, j1 = int(math.floor(WALL_Y[0] / cell)), int(math.ceil(WALL_Y[1] / cell))
    top, foot = h[j0:j1 + 1, i_top], h[j0:j1 + 1, i_foot]
    behind, before = h[j0:j1 + 1, i_top - 2:i_top], h[j0:j1 + 1, i_foot + 1:i_foot + 3]
    report["west wall"] = "top %.1f..%.1f px, foot %.1f..%.1f px, %.0f px high, %d px " \
        "long" % (top.min(), top.max(), foot.min(), foot.max(),
                  top.mean() - foot.mean(), (j1 - j0) * cell)
    if max(np.abs(top - PLATEAU).max(), np.abs(behind - PLATEAU).max()) > TOL_WALL or \
            max(np.abs(foot - LOW_LEVEL).max(), np.abs(before - LOW_LEVEL).max()) > TOL_WALL:
        problems.append("gorge: its west wall not even (%s)" % report["west wall"])
    # The massif over the tunnel (50 px of rock over its floor, tunnels.py; the tunnel
    # as laid at step 4, between the massif's two faces: gorge_track.py TUNNEL)
    tube = along([TUNNEL_LAID[0], TUNNEL_LAID[1]], 8.0)
    cover = min(at(px_, py_ + s) for px_, py_ in tube[2:-2] for s in (-30, 0, 30)) - PLATEAU
    peak = float(h[int(MASSIF[1] // cell) - 12:int(MASSIF[1] // cell) + 13,
                   int(MASSIF[0] // cell) - 12:int(MASSIF[0] // cell) + 13].max())
    report["massif"] = "summit %.0f px, %.0f px of rock over the tunnel" % (
        peak, cover)
    if abs(peak - SUMMIT) > 12 or cover < 50:
        problems.append("gorge: its massif (%s)" % report["massif"])
    # Nobody stuck
    win = window(zone, cell, 8)
    stuck = trapped(h[win], zone[win], cell)
    group = next((g for g in groups if g.get("id") == "gorge"), None)
    if stuck.any():
        pit = _unpack(group["pit"]) if group and "pit" in group else None
        js, is_ = np.nonzero(stuck)
        left = 0
        for j, i in zip(js + win[0].start, is_ + win[1].start):
            px_, py_ = i * cell, j * cell
            if pit is None:
                left += 1
                continue
            u = int((px_ - group["pit"]["x"]) // group["pit"]["cell"])
            v = int((py_ - group["pit"]["y"]) // group["pit"]["cell"])
            left += not (0 <= v < pit.shape[0] and 0 <= u < pit.shape[1] and pit[v, u])
        if left:
            problems.append("gorge: %d points with no way out and no pit, first (%d, %d)"
                            % (left, (is_[0] + win[1].start) * cell,
                               (js[0] + win[0].start) * cell))
    report["stuck"] = "%d points with no way out" % int(stuck.sum())
    return problems, report


def _unpack(walls):
    out = np.zeros((len(walls["rows"]), walls["cols"]), bool)
    for j, runs in enumerate(walls["rows"]):
        at, on = 0, False
        for n in runs:
            if on:
                out[j, at:at + n] = True
            at += n
            on = not on
    return out


def _shade(h, cell):
    gy, gx = np.gradient(h, cell)
    light = np.array([-0.5, -0.6, 0.62])
    light = light / np.linalg.norm(light)
    lit = (-gx * light[0] - gy * light[1] + light[2]) / np.sqrt(gx * gx + gy * gy + 1)
    return np.clip(lit, 0, 1)


def river_sections(info, heights, attrs, out_dir, name):
    """The two rivers' long sections (`name`.png): the ground and the water along the
    west arm's line from its spring to the sea, and the east arm's to the confluence;
    the falls named with their drop"""
    from PIL import Image, ImageDraw, ImageFont
    from waterfalls import ground_at
    cell = info["cell"]
    h = np.asarray(heights, float)
    wet = (np.asarray(attrs) & 0x10) > 0
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 15)
        small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 13)
    except OSError:
        font = small = ImageFont.load_default()
    springs = [[(sx - ux * 110, sy - uy * 110), (sx - ux * 8, sy - uy * 8)]
               for sx, sy, ux, uy in SPRINGS]
    lines = water_lines(springs)
    wide, high, pad = 1100, 380, 60
    out = Image.new("RGB", (wide, 2 * high), (250, 248, 242))
    draw = ImageDraw.Draw(out)
    for n, (title, line) in enumerate((
            ("Rivière ouest : de sa source à la mer", lines[0]),
            ("Rivière est : de sa source au confluent", lines[1]))):
        pts = _walk(line, 4.0)
        run = np.arange(len(pts)) * 4.0
        lev = np.array([ground_at(h, cell, q[0], q[1]) for q in pts])
        on = np.array([wet[int(round(q[1] / cell)), int(round(q[0] / cell))] for q in pts])
        # (from its first water: its cleft)
        first = int(np.argmax(on))
        pts, lev, on, run = pts[first:], lev[first:], on[first:], run[:len(pts) - first]
        v0, w, top, bottom = n * high, wide - 2 * pad, 50, high - 45
        scale = (bottom - top) / 300.0

        def to(si, zi):
            return (pad + w * si / run[-1], v0 + bottom - zi * scale)

        for level in range(0, 301, 50):
            draw.line([to(0, level), to(run[-1], level)], fill=(215, 212, 204))
            draw.text((pad - 34, v0 + bottom - level * scale - 7), "%d" % level,
                      fill=(60, 60, 60), font=small)
        draw.polygon([to(0, 0)] + [to(si, zi) for si, zi in zip(run, lev)] +
                     [to(run[-1], 0)], fill=(190, 160, 128), outline=(96, 66, 44))
        for k in range(len(pts) - 1):
            if on[k] and on[k + 1]:
                draw.line([to(run[k], lev[k]), to(run[k + 1], lev[k + 1])],
                          fill=(40, 150, 210), width=4)
        k = 0
        while k < len(pts) - 8:
            if lev[k] <= SPRING and lev[k] - lev[k + 6] >= 8:
                foot = lev[min(len(lev) - 1, k + 12)]
                draw.text((to(run[k], lev[k])[0] + 6, to(run[k], lev[k])[1] - 4),
                          "chute %.0f px (%.0f → %.0f)" % (lev[k] - foot, lev[k], foot),
                          fill=(20, 60, 120), font=small)
                k += 30
            else:
                k += 1
        for tick in range(0, int(run[-1]), 250):
            draw.line([to(tick, 0), (to(tick, 0)[0], v0 + bottom + 5)], fill=(60, 60, 60))
            draw.text((to(tick, 0)[0] - 12, v0 + bottom + 8), "%d" % tick,
                      fill=(60, 60, 60), font=small)
        draw.text((pad, v0 + 14), title + " (px le long de la rivière, vertical × %.1f ; "
                  "en bleu : l'eau)" % (scale * run[-1] / w), fill=(20, 20, 20), font=font)
    out.save(os.path.join(out_dir, name + ".png"))


def views(info, heights, biomes, out_dir, before=None, attrs=None, step=1):
    """The gorge drawn from an exported island: etape1-dessus.png (its relief shaded,
    its contours every 25 px, the plan's track over it) and etape1-coupes.png (the
    plan's two sections: west-east at y = 18 100, north-south at x = 19 886; `before`:
    the heights it had, drawn as a line)"""
    from PIL import Image, ImageDraw, ImageFont
    names = [b["id"] for b in info["biomes"]]
    cell = info["cell"]
    h = np.asarray(heights, float)
    x0, y0, x1, y1 = 16800, 15900, 23000, 19500
    k = 4  # (px of the island per pixel)
    xs, ys = np.arange(x0, x1, k), np.arange(y0, y1, k)
    gx, gy = np.meshgrid(xs / cell, ys / cell)
    z = ndimage.map_coordinates(h, [gy, gx], order=1, mode="nearest")
    b = ndimage.map_coordinates(np.asarray(biomes), [gy, gx], order=0, mode="nearest")
    colors = np.array([bi["color"] for bi in info["biomes"]] + [[62, 140, 210]], float)
    rgb = colors[np.minimum(b, len(colors) - 1)]
    steep = np.hypot(*np.gradient(z, k)) > 0.9
    rgb = np.where(steep[..., None] & (b == names.index("gorge"))[..., None],
                   np.array([176.0, 104, 70]), rgb)
    rgb = rgb * (0.45 + 0.75 * _shade(z, k))[..., None]
    sea = z <= 0.5
    rgb[sea] = (62, 110, 170)
    if attrs is not None:
        wet = ndimage.map_coordinates((np.asarray(attrs) & 0x10) > 0, [gy, gx], order=0,
                                      mode="nearest")
        rgb[wet & ~sea] = (64, 170, 200)
    for level in range(25, 400, 25):
        line = (z >= level) ^ ndimage.binary_erosion(z >= level)
        rgb[line & ~steep] *= 0.72 if level % 100 else 0.5
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 15)
        small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 13)
    except OSError:
        font = small = ImageFont.load_default()

    def pt(px_, py_):
        return ((px_ - x0) / k, (py_ - y0) / k)

    def label(px_, py_, text, fill=(255, 255, 255), f=None):
        u, v = pt(px_, py_)
        f = f or small
        for du, dv in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            draw.text((u + du, v + dv), text, fill=(20, 20, 24), font=f)
        draw.text((u, v), text, fill=fill, font=f)

    sx, sy, side = SQUARE
    draw.rectangle([pt(sx, sy), pt(sx + side, sy + side)], outline=(40, 90, 230), width=2)
    for k0, k1, color in ((0, 4, (255, 150, 20)), (PLAN_HIGH[0], PLAN_HIGH[1], (190, 60, 200)),
                          (18, 27, (230, 50, 40)), (27, 29, (255, 150, 20))):
        draw.line([pt(*p) for p in PLAN[k0:k1 + 1]], fill=color, width=3)
    draw.line([pt(*PLAN[29]), pt(*PLAN[0])], fill=(255, 150, 20), width=3)
    draw.line([pt(WALL_X, WALL_Y[0]), pt(WALL_X, WALL_Y[1])], fill=(0, 220, 255), width=5)
    if attrs is None:
        for line in (RW, RE_UP, TE, RE_LOW):
            draw.line([pt(*p[:2]) for p in line], fill=(70, 150, 255), width=2)
    for road, color in ((ACCESS, (40, 40, 40)),) + (
            ((RAMP, (40, 40, 40)),) if RAMP else ()):
        draw.line([pt(*p) for p in road], fill=color, width=2)
    draw.line([pt(x0, 18100), pt(x1, 18100)], fill=(255, 255, 255), width=1)
    draw.line([pt(19886, y0), pt(19886, y1)], fill=(255, 255, 255), width=1)
    for px_, py_, text in (
            (18600, 17050, "plateau ouest"), (21200, 17600, "plateau est"),
            (19700, 16620, "plateau nord"), (19800, 16960, "massif"),
            (19830, 17640, "terrasse machinerie"), (20330, 17380, "vide des lacets"),
            (19900, 18230, "terrasse du niveau bas"), (19285, 18120, "mur"),
            (18300, 18420, "route d'accès"),
            (19480, 18640, "bouche")):
        label(px_, py_, "%s %.0f" % (text, z[int((py_ - y0) / k), int((px_ - x0) / k)]))
    label(x0 + 40, 18100 - 70, "coupe O–E (y 18 100)")
    label(19886 + 20, y0 + 30, "coupe N–S (x 19 886)")
    for gxv in range(17000, x1, 1000):
        label(gxv, y0 + 8, "x %d" % gxv, f=small)
        draw.line([pt(gxv, y0), pt(gxv, y0 + 24)], fill=(255, 255, 255))
    for gyv in range(16000, y1, 1000):
        label(x0 + 8, gyv, "y %d" % gyv, f=small)
        draw.line([pt(x0, gyv), pt(x0 + 24, gyv)], fill=(255, 255, 255))
    label(x0 + 40, y1 - 120, "Gorge rouage — étape %d : le relief généré (courbes tous "
          "les 25 px, falaises en ocre%s), le tracé du plan en surimpression" % (
              step, ", l'eau en bleu" if attrs is not None else ""), f=font)
    os.makedirs(out_dir, exist_ok=True)
    img.save(os.path.join(out_dir, "etape%d-dessus.png" % step))
    if step >= 2:
        river_sections(info, heights, attrs, out_dir, "etape%d-coupes" % step)
        return

    # The two sections
    wide, high, pad = 900, 420, 60
    out = Image.new("RGB", (2 * wide, high), (250, 248, 242))
    draw = ImageDraw.Draw(out)
    for n, (title, a, b_, axis) in enumerate((
            ("Coupe ouest–est à y = 18 100", (17400, 18100), (22700, 18100), 0),
            ("Coupe nord–sud à x = 19 886", (19886, 15900), (19886, 19400), 1))):
        s = np.arange(0, np.hypot(b_[0] - a[0], b_[1] - a[1]), 4.0)
        px_ = a[0] + (b_[0] - a[0]) * s / s[-1]
        py_ = a[1] + (b_[1] - a[1]) * s / s[-1]
        zs = ndimage.map_coordinates(h, [py_ / cell, px_ / cell], order=1)
        u0, w, top, bottom = n * wide + pad, wide - 2 * pad, 50, high - 50
        scale = (bottom - top) / 400.0

        def to(si, zi):
            return (u0 + w * si / s[-1], bottom - zi * scale)

        for level in range(0, 401, 50):
            draw.line([to(0, level), to(s[-1], level)], fill=(215, 212, 204))
            draw.text((u0 - 34, bottom - level * scale - 7), "%d" % level,
                      fill=(60, 60, 60), font=small)
        draw.polygon([to(0, 0)] + [to(si, max(zi, 0)) for si, zi in zip(s, zs)] +
                     [to(s[-1], 0)], fill=(190, 160, 128), outline=(96, 66, 44))
        if before is not None:
            zb = ndimage.map_coordinates(np.asarray(before, float),
                                         [py_ / cell, px_ / cell], order=1)
            draw.line([to(si, zi) for si, zi in zip(s, zb)], fill=(200, 40, 40), width=1)
        for level, text, color in ((PLATEAU, "plateau 270", (150, 50, 170)),
                                   (LOW_LEVEL, "niveau bas 50", (230, 130, 20))):
            draw.line([to(0, level), to(s[-1], level)], fill=color)
            draw.text((u0 + w - 96, bottom - level * scale - 16), text, fill=color,
                      font=small)
        coords = px_ if axis == 0 else py_
        for tick in range(int(coords[0] // 500 + 1) * 500, int(coords[-1]), 500):
            si = (tick - coords[0]) / (coords[-1] - coords[0]) * s[-1]
            draw.line([to(si, 0), (to(si, 0)[0], bottom + 5)], fill=(60, 60, 60))
            draw.text((to(si, 0)[0] - 18, bottom + 8), "%d" % tick, fill=(60, 60, 60),
                      font=small)
        draw.text((u0, 14), title + " — relief généré (vertical × %.1f)" % (
            scale * s[-1] / w), fill=(20, 20, 20), font=font)
        if before is not None:
            draw.text((u0, 32), "trait rouge : le terrain d'avant (désert de sel)",
                      fill=(200, 40, 40), font=small)
    out.save(os.path.join(out_dir, "etape1-coupes.png"))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    from check_island import _features, load
    argv = sys.argv[1:]
    options = {}
    for name in ("--views", "--before", "--step"):
        if name in argv:
            k = argv.index(name)
            options[name] = argv[k + 1]
            del argv[k:k + 2]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    info, heights, attrs, biomes, props = load(base)
    problems, report = check(info, heights, biomes, _features(base), attrs, props)
    for key, value in report.items():
        print("%s: %s" % (key, value))
    if "--views" in options:
        before = load(options["--before"])[1] if "--before" in options else None
        step = int(options.get("--step", 2))
        views(info, heights, biomes, options["--views"], before,
              attrs if step >= 2 else None, step)
        print("views: %s" % options["--views"])
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
