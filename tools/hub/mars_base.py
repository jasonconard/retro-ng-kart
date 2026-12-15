"""
The « Mars » of the south-west: the biome `wasteland` (the dry reddish land south of
« Usine de robots », between the city's plains, the sea and the swamp), found rather
empty by the player, given a Mars outpost, its sights, its red rocks, its craters and
its creatures. Original, in the island's low-poly toon way.

The places (island.json's sites, kind `place`, `unsigned`, `quiet`: as Gorge rouage's
places, gorge_places.py; their notebook pages, carnet-catalog.ts):

- « Base Tharsis », south of the trail to the lookout over the sea, on the lip of
  the high ground over it (read from the trail): a tall command dome in the middle
  (its glass lookout, its airlock facing the trail, its door framed in lights), three
  habitat domes gathered round it, each joined to it by a pressurised tube (orange
  collars), a radio tower over them (a landmark, its red lights blinking), the base's
  rover parked by the airlock, crates and barrels, two greenhouses (their glass lit
  at night, their grow lights glowing), rows of solar panels, light masts blinking
  red at night; the knoll west of it, which hid it from the trail, lowered (BUTTE);
- « Aire d'atterrissage », south-east of the base on the high ground: two landing
  pads, a rocket standing on one, a landing module on its legs on the other, their
  edge lights;
- « La Grande Oreille », on the wasteland's highest ground: a giant dish antenna on
  its lattice tower, looking up at the sky, its red light blinking (seen from afar: a
  landmark);
- « Rover ensablé », west of the trail: a six-wheeled rover abandoned half sunk in
  the red sand, a solar panel fallen beside it;
- « Cratère de l'Étoile filante », between the trail's end and the sea: a meteorite
  crater dug into the ground, its raised rim, the meteorite in its middle, its cracks
  glowing orange.

The pieces: `marsbase`, the only new prop type (a draw call; hub-props.ts
marsBaseParts; its solids island.ts SOLID_VARIANTS, its pads island.ts FLOOR_PROPS),
a bit of its 6th number each: 1 a habitat dome, 2 a pressurised tube (along its x,
scaled to the gap it spans), 4 a greenhouse, 8 the giant dish, 16 the sunken rover, 32
the landing module, 64 the rocket, 128 a landing pad (a floor, driven over), 256 a
row of solar panels, 512 the meteorite, 1024 a light mast, 2048 the command dome,
4096 the radio tower, 8192 the parked rover; and existing types: `crate`,
`barrel` by the base, `hoodoo` (fairy chimneys in clusters), `rock` and `boulder` (red
sandstone, their hue 2), `pebbles`. A prop's turn: 0 its front (+y of its model) to
the north, 90 to the west.

The relief: the meteorite's crater and smaller craters dug into the ground (a bowl,
its rim raised: CRATER), the knoll hiding the base from the trail lowered (BUTTE), the
ground flattened under the pieces (a ring blending in), off the roads, the water and
the circuits.

The wildlife (wildlife.py's way, laid in the export as exported: lay_fauna): `marsbot`
(a little six-wheeled explorer robot driving its loop, stopping to scan round, its
eyes and its antenna's light lit), `jerboa` (a desert jerboa hopping in bursts, sitting
up to look round); the wasteland's scorpions and lizards made more numerous (existing
types). On the wasteland and its red ground (mars_ground.py mars_land: the wasteland
as it was) only, off the roads, the water and the pieces.

The ground: most of the wasteland given to the red canyon's biome (mars_ground.py,
before the pieces: their ground flattened, the craters dug over its dunes); the rocks
and boulders a dusty rust (their hue 5, MARS) or grey, the pebbles the canyon's rust
ones (hue 5), matching it.

Its random numbers: `np.random.default_rng(SEED + 5200 + n)` (the island's SEED; n: 0
the small craters, 1 the natural decor, 2 the animals, 3 their turns and scales).

island1_map.py's place_props calls `place_mars_base` last (after Skjaldvik: nothing
else moved); its export calls `lay_fauna` after Gorge rouage's sky, `sites` with the
island's sites; check_island.py calls `check`. `python tools/hub/mars_base.py [island
dir]` checks an exported island.
"""

import math
import os
import sys

import numpy as np
from scipy import ndimage

from mars_ground import FACTORY, mars_land, red_ground

BASE = "marsbase"
FAUNA = ("marsbot", "jerboa")
#: marsbase's variants
DOME, TUBE, GREENHOUSE, DISH, ROVER, LANDER, ROCKET, PAD, SOLAR, METEOR, MAST = \
    1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024
HUB, TOWER, BUGGY = 2048, 4096, 8192
#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: Dusty rust: the rocks' and the boulders' hue (hub-props.ts PROP_TINTS), matching
#: the red ground (mars_ground.py); the pebbles' rust (DETAIL_TINTS: the red canyon's)
MARS = 5

#: The pieces' drawn boxes (model units: x0, x1, y0, y1) by (type, variant); their
#: solids are island.ts SOLID_VARIANTS' (marsbase)
SHAPES = {
    (BASE, DOME): (-14.6, 14.6, -14.6, 17.0),
    (BASE, TUBE): (-20.0, 20.0, -3.8, 3.8),
    (BASE, GREENHOUSE): (-16.0, 16.0, -7.6, 7.6),
    (BASE, DISH): (-24.0, 24.0, -20.0, 24.0),
    (BASE, ROVER): (-9.0, 9.0, -6.0, 6.0),
    (BASE, LANDER): (-9.0, 9.0, -9.0, 9.0),
    (BASE, ROCKET): (-7.0, 7.0, -7.0, 7.0),
    (BASE, PAD): (-22.0, 22.0, -22.0, 22.0),
    (BASE, SOLAR): (-12.6, 12.6, -3.4, 3.4),
    (BASE, METEOR): (-6.0, 6.0, -6.0, 6.0),
    (BASE, MAST): (-1.2, 1.2, -1.2, 1.2),
    (BASE, HUB): (-21.0, 21.0, -21.0, 29.2),
    (BASE, TOWER): (-6.0, 6.0, -6.0, 11.2),
    (BASE, BUGGY): (-8.0, 8.0, -5.0, 5.0),
    ("crate", 0): (-2.5, 2.5, -2.5, 2.5),
    ("barrel", 0): (-1.8, 1.8, -1.8, 1.8),
}
#: A tube's length (model units, hub-props.ts MARS_BASE.tube): scaled to its gap
TUBE_LENGTH = 40.0
#: The radius (model units) a tube starts from, by the piece it meets: a dome's wall
#: (MARS_BASE.dome), the command dome's (MARS_BASE.hub), a greenhouse's short end
WALL = {DOME: 14.0, HUB: 20.0, GREENHOUSE: 15.0}

#: The places: id, name, the site's point (x, y), its pieces (type, variant, x, y,
#: turn, scale %); the tubes from dome to dome (their two ends: indexes of the
#: place's pieces) laid by `pieces`
PLACES = [
    {
        "id": "mars-base", "name": "Base Tharsis", "at": (5250, 16820),
        "pieces": [
            # (the command dome in the middle, its airlock facing the trail (north),
            # three domes round it: west, east, south (its airlock to the
            # greenhouses))
            (BASE, HUB, 5250, 16820, 0, 120),
            (BASE, DOME, 5145, 16858, 0, 100),
            (BASE, DOME, 5355, 16858, 0, 100),
            (BASE, DOME, 5250, 16934, 180, 100),
            # (the radio tower north-west of it, its hut facing the trail: seen
            # beside the command dome, not over it, from the trail coming from the
            # road (north-east))
            (BASE, TOWER, 5128, 16770, 0, 110),
            # (the rover parked by the airlock, crates by it, barrels on the other
            # side)
            (BASE, BUGGY, 5338, 16768, 200, 110),
            # (kart-sized at most: not as big as the airlock)
            ("crate", 0, 5292, 16772, 15, 55),
            ("crate", 0, 5299, 16780, 40, 50),
            ("crate", 0, 5284, 16762, 30, 45),
            ("barrel", 0, 5218, 16776, 0, 60),
            ("barrel", 0, 5224, 16770, 0, 55),
            ("barrel", 0, 5212, 16769, 0, 55),
            # (the greenhouses south-west and south-east, along x)
            (BASE, GREENHOUSE, 5110, 16962, 0, 110),
            (BASE, GREENHOUSE, 5392, 16962, 0, 110),
            # (the solar panels in rows east and west)
            (BASE, SOLAR, 5500, 16830, 0, 120),
            (BASE, SOLAR, 5500, 16870, 0, 120),
            (BASE, SOLAR, 5500, 16910, 0, 120),
            (BASE, SOLAR, 5000, 16890, 0, 115),
            (BASE, SOLAR, 5000, 16928, 0, 115),
            # (the light masts round it)
            (BASE, MAST, 5050, 16822, 0, 110),
            (BASE, MAST, 5432, 16790, 0, 110),
            (BASE, MAST, 5250, 17032, 0, 110),
        ],
        "tubes": [(0, 1), (0, 2), (0, 3)],
        # (its ground set down to this level (px), below the high ground's top: the
        # trail climbing past it sees the base whole, not its domes' tops over the lip)
        "level": 85.0,
    },
    {
        "id": "mars-pad", "name": "Aire d'atterrissage", "at": (5900, 17330),
        "pieces": [
            (BASE, PAD, 5960, 17300, 0, 120),
            (BASE, ROCKET, 5960, 17300, 20, 130),
            (BASE, PAD, 5850, 17390, 0, 110),
            (BASE, LANDER, 5850, 17390, 35, 120),
            (BASE, MAST, 6030, 17240, 0, 110),
            (BASE, MAST, 5780, 17330, 0, 110),
            ("crate", 0, 5900, 17260, 10, 100),
            ("barrel", 0, 5914, 17250, 0, 100),
        ],
    },
    {
        "id": "mars-dish", "name": "La Grande Oreille", "at": (6650, 17250),
        "pieces": [
            (BASE, DISH, 6650, 17250, 200, 140),
            (BASE, MAST, 6590, 17320, 0, 110),
            (BASE, SOLAR, 6720, 17320, 20, 100),
        ],
    },
    {
        "id": "mars-rover", "name": "Rover ensablé", "at": (3760, 16560),
        "pieces": [
            (BASE, ROVER, 3760, 16560, 125, 170),
            (BASE, SOLAR, 3816, 16632, 70, 90),
        ],
    },
    {
        "id": "mars-crater", "name": "Cratère de l'Étoile filante", "at": (4700, 17650),
        "pieces": [
            (BASE, METEOR, 4700, 17650, 40, 170),
        ],
    },
]
#: The knoll north-west of the base that hid it from the trail, lowered: its middle
#: (x, y), its reach (px), the level (px) the ground above is pulled toward, the share
#: of its height over that level taken away at its middle (eased out to its reach)
BUTTE = (5035, 16680, 135, 84.0, 0.75)
#: The meteorite's crater (x, y, radius px, depth px); its rim raised round it
CRATER = (4700, 17650, 125, 24)
#: The rim's height (a share of the depth) and width (a share of the radius)
RIM = (0.3, 0.28)
#: The small craters: how many at most, their radius (px), depth (share of the
#: radius), px apart from each other and from the pieces, off the roads (px), the
#: water (px), the sea (px)
SMALL_CRATERS = (9, (34, 72), (0.12, 0.2), 260, 70, 120, 260)
#: The trail to the lookout over the sea (trails.py, laid after: its route as it is,
#: past the base's airlock since the knoll was lowered and the base set down; map
#: px): the pieces, the craters and the decor kept off it so it keeps its way
TRAIL = [(5911, 16228), (5757, 16339), (5620, 16476), (5482, 16614), (5310, 16672),
         (5120, 16692), (4945, 16751), (4808, 16888), (4649, 16984), (4467, 17024),
         (4294, 17082), (4157, 17219), (3984, 17296)]
TRAIL_CLEAR = 70.0

#: The plants and stones removed under a piece and this far round it (px); the
#: pieces and the decor this far off a road's centreline (px)
NATURAL = ("bush", "flowers", "boulder", "rock", "birch", "oak", "pebbles", "grass",
           "deadwood", "deadtree", "bones", "reed", "swamptree", "glowreed",
           "glowcluster")
CLEAR = 14.0
ROAD_CLEAR = 70.0
#: The ground flattened under a piece: this far round it (px), a ring blending in
FLAT_MARGIN = 8.0
FLAT_RINGS = ((40.0, 0.35), (22.0, 0.65))
#: A place set down to its "level": the gaps between its pieces closed this many
#: cells wide (its yard flattened whole)
YARD_CLOSE = 6

#: The natural decor (on the wasteland, in its emptiest tiles first): kind -> (how
#: many, scales, hues); the fairy chimneys in clusters (how many, 2..5 each within
#: HOODOO_CLUSTER px), px off the pieces, between two decor props
DECOR = {
    "rock": (46, (60, 130), (MARS, MARS, 0)),
    "boulder": (16, (50, 90), (MARS, MARS, 0)),
    "pebbles": (34, (60, 110), (MARS,)),
}
HOODOO_CLUSTERS = (7, (70, 135), (0, 1, 2))
HOODOO_CLUSTER = 60
DECOR_CLEAR = 60.0
DECOR_APART = 50.0
#: The tile (px) the decor's emptiness is counted in
TILE = 512

#: The animals: kind -> (how many, (scale from, to), hues); the extra scorpions and
#: lizards (existing types: wildlife.py's sizes and hues). The robots bigger than life
#: (a model ~4.2 long: ~6 px at 95 %, about the kart's length)
ANIMALS = {
    "marsbot": (9, (88, 100), (0, 1)),
    "jerboa": (12, (58, 66), (0, 1)),
    "scorpion": (8, (40, 48), (0, 1, 2)),
    "lizard": (6, (38, 46), (0, 1, 2)),
}
#: ...px between two of them, off the roads (beyond the ribbon), the water, the built
#: pieces; the robots' loop's reach (px at 100 %) kept off the roads and the water;
#: the robots this far from a place at most (half of them)
ANIMAL_APART = 150.0
ANIMAL_ROAD = 60.0
ANIMAL_WET = 50.0
ANIMAL_BUILT = 60.0
ROBOT_NEAR = 420.0
#: The steepest ground they stand on (px per px)
ANIMAL_STEEP = 0.3
#: The props an animal stands by (as wildlife.py's TRUNKS and SOFT)
SOFT = ("grass", "flowers", "pebbles", "deadwood", "bones", "reeds", "lilypads",
        "glowreed", "birds", "butterflies", "fish", "crabs", "wisps", "rock",
        "boulder", "bush", "deadtree", "reed", "hoodoo")
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40
#: The checks: the ground's unevenness under a piece (px); a place reached driving:
#: the steepest step between two points (px per px), within this many px of its site
UNEVEN = 6.0
CLIMB = 0.8
REACH = 2600
#: The red ground: this many cells at least (mars_ground.py); the plants never on it
RED_MIN = 15000
GREEN = ("bush", "oak", "birch", "pine", "flowers", "fern", "grass")


def _frame(turn):
    a = math.radians(turn)
    return (math.cos(a), -math.sin(a)), (-math.sin(a), -math.cos(a))


def to_map(x, y, turn, scale, u, v):
    """A model point (u along its x, v along its y) of a piece at (x, y) on the map"""
    side, front = _frame(turn)
    k = DRAWN * scale / 100.0
    return (x + (side[0] * u + front[0] * v) * k, y + (side[1] * u + front[1] * v) * k)


def _tubes(place):
    """A place's tubes from dome to dome: (BASE, TUBE, x, y, turn, scale), along the
    line between their centres, scaled to span the gap between their walls"""
    out = []
    for a, b in place.get("tubes", ()):
        ends = [place["pieces"][a], place["pieces"][b]]
        radii = [WALL[q[1]] * DRAWN * q[5] / 100.0 for q in ends]
        (x0, y0), (x1, y1) = ends[0][2:4], ends[1][2:4]
        d = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / d, (y1 - y0) / d
        gap = d - radii[0] - radii[1] + 8.0
        cx = x0 + ux * (radii[0] - 4.0 + gap / 2)
        cy = y0 + uy * (radii[0] - 4.0 + gap / 2)
        scale = int(round(100.0 * gap / (TUBE_LENGTH * DRAWN)))
        # (its x along the line: the model's x is the map's (cos t, -sin t))
        turn = int(round(math.degrees(math.atan2(-uy, ux)))) % 360
        out.append((BASE, TUBE, int(round(cx)), int(round(cy)), turn, scale))
    return out


def place_pieces(place):
    """A place's pieces, its tubes among them: (type, variant, x, y, turn, scale)"""
    return list(place["pieces"]) + _tubes(place)


def pieces(prop_types):
    """Every place's pieces: [type, x, y, scale, turn, variant]"""
    out = []
    for place in PLACES:
        for name, variant, x, y, turn, scale in place_pieces(place):
            out.append([prop_types.index(name), x, y, scale, turn, variant])
    return out


def is_mine(p, prop_types, mine=None):
    """A prop one of the places' pieces (`mine`: their (type, x, y, variant))"""
    if mine is None:
        mine = {(q[0], q[1], q[2], q[5]) for q in pieces(prop_types)}
    return (p[0], p[1], p[2], p[5] if len(p) > 5 else 0) in mine


def drawn(p, types, n=5):
    """A piece's drawn box's points on the map (a grid of n x n)"""
    key = (types[p[0]], p[5] if len(p) > 5 else 0)
    x0, x1, y0, y1 = SHAPES[key]
    return [to_map(p[1], p[2], p[4], p[3], u, v)
            for u in np.linspace(x0, x1, n) for v in np.linspace(y0, y1, n)]


def _box_mask(shape, cell, p, types, margin):
    """The grid points within a piece's drawn box and `margin` px round it"""
    rows, cols = shape
    key = (types[p[0]], p[5] if len(p) > 5 else 0)
    x0, x1, y0, y1 = SHAPES[key]
    k = DRAWN * p[3] / 100.0
    side, front = _frame(p[4])
    reach = math.hypot(max(abs(x0), abs(x1)), max(abs(y0), abs(y1))) * k + margin
    j0, j1 = max(0, int((p[2] - reach) // cell)), min(rows, int((p[2] + reach) // cell) + 2)
    i0, i1 = max(0, int((p[1] - reach) // cell)), min(cols, int((p[1] + reach) // cell) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    dx, dy = ii * cell - p[1], jj * cell - p[2]
    u = (dx * side[0] + dy * side[1]) / k
    v = (dx * front[0] + dy * front[1]) / k
    m = margin / k
    inside = (u >= x0 - m) & (u <= x1 + m) & (v >= y0 - m) & (v <= y1 + m)
    out = np.zeros(shape, bool)
    out[jj[inside], ii[inside]] = True
    return out


#: Their light on the island's glow map (a box of its own round them all): per kind,
#: the splash's sRGB colour, its strength before the exposure, its spread (cells at
#: scale 100): the greenhouses' grow lights a pale green-white, the masts' lamps a
#: cold white-blue, the meteorite's cracks a red-orange, the command dome's windows
#: and its airlock's lights a warm white; the box's margin (cells)
LIGHTS = {GREENHOUSE: ((196, 255, 222), 0.9, 2.4),
          HUB: ((255, 228, 178), 0.8, 3.2),
          MAST: ((206, 226, 255), 0.45, 1.5),
          METEOR: ((255, 104, 40), 1.1, 2.2)}
LIGHT_PAD = 7


def light(cell, exposure, strongest):
    """The light the places cast round them at night (linear RGB, a pixel per cell, as
    island1_map.py's glow maps) and its box (cells: x, y, width, height): the
    greenhouses, the masts, the meteorite, the command dome (PLACES: their places are
    fixed)"""
    from neon_rooftop import splash_light
    spots = [(x, y, LIGHTS[variant][0], LIGHTS[variant][1],
              LIGHTS[variant][2] * scale / 100)
             for place in PLACES
             for name, variant, x, y, turn, scale in place["pieces"]
             if name == BASE and variant in LIGHTS]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def sites(heights, cell):
    """island.json's sites of the places (after the island's own: `unsigned`, the
    signposts' indexes hold; `quiet`: no column of light, hub-markers.ts)"""
    from boost_pads import height_at
    out = []
    for place in PLACES:
        x, y = place["at"]
        out.append({"id": place["id"], "name": place["name"], "kind": "place",
                    "x": int(x), "y": int(y),
                    "h": round(float(height_at(heights, cell, x, y)), 1),
                    "unsigned": True, "quiet": True})
    return out


def _trail_distance(x, y):
    """px from (x, y) (arrays) to the trail's route"""
    pts = np.asarray(TRAIL, float)
    x, y = np.asarray(x, float), np.asarray(y, float)
    best = np.full(np.broadcast(x, y).shape, np.inf)
    for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]):
        abx, aby = bx - ax, by - ay
        t = np.clip(((x - ax) * abx + (y - ay) * aby) / (abx * abx + aby * aby), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - abx * t, y - ay - aby * t))
    return best


def _dig(h, cell, x, y, radius, depth, keep):
    """A crater dug at (x, y): a bowl `depth` px deep at its middle, its rim raised
    round it (RIM), easing out to nothing (not where `keep`)"""
    rows, cols = h.shape
    reach = radius * (1 + 3 * RIM[1])
    j0, j1 = max(0, int((y - reach) // cell)), min(rows, int((y + reach) // cell) + 2)
    i0, i1 = max(0, int((x - reach) // cell)), min(cols, int((x + reach) // cell) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    r = np.hypot(ii * cell - x, jj * cell - y) / radius
    bowl = -np.clip(1 - r * r, 0, 1) ** 1.5 * depth
    rim = RIM[0] * depth * np.exp(-((r - 1) / RIM[1]) ** 2)
    delta = bowl + rim
    delta[keep[jj, ii]] = 0
    # (around the bowl, eased toward the ground's own level: no step at its edge)
    level = float(np.median(h[jj[(r > 0.9) & (r < 1.1)], ii[(r > 0.9) & (r < 1.1)]]))
    blend = np.clip(1.2 - r, 0, 1) ** 0.5
    base = h[jj, ii] * (1 - blend * 0.6) + level * blend * 0.6
    base[keep[jj, ii]] = h[jj, ii][keep[jj, ii]]
    h[jj, ii] = base + delta


def place_mars_base(fin, names, props, prop_types, cell, seed):
    """The props with the places' pieces and the natural decor added (the plants and
    stones in their way taken away); the craters dug and the ground flattened under the
    pieces (fin["h"] changed)"""
    if BASE not in prop_types:
        return props
    h = fin["h"]
    shape = h.shape
    rows, cols = shape
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    road_px = fin["road_dist"] * cell
    from_water = ndimage.distance_transform_edt(~(fin["water"] | fin["lava"])) * cell
    from_sea = ndimage.distance_transform_edt(~fin["sea"]) * cell
    waste = mars_land(fin["biome"], names, cell)
    new = pieces(prop_types)
    # --- The knoll hiding the base from the trail lowered (its top pulled down toward
    # the level round it, eased out to its reach)
    bx, by, br, level, share = BUTTE
    j0, j1 = max(0, int((by - br) // cell)), min(rows, int((by + br) // cell) + 2)
    i0, i1 = max(0, int((bx - br) // cell)), min(cols, int((bx + br) // cell) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    ease = np.clip(1 - (np.hypot(ii * cell - bx, jj * cell - by) / br) ** 2, 0, 1) ** 2
    ease[hard[jj, ii]] = 0
    patch = h[jj, ii]
    h[jj, ii] = patch - ease * share * np.maximum(0, patch - level)
    # --- The meteorite's crater, then the small ones (their own random numbers)
    cx, cy, cr, cd = CRATER
    _dig(h, cell, cx, cy, cr, cd, hard)
    rng = np.random.default_rng(seed)
    count, radii, depths, apart, road_clear, wet_clear, sea_clear = SMALL_CRATERS
    craters = [(cx, cy, cr)]
    js, is_ = np.nonzero(waste[::4, ::4])
    order = rng.permutation(len(js))
    pick_r = rng.uniform(*radii, len(js))
    pick_d = rng.uniform(*depths, len(js))
    jitter = rng.uniform(-24, 24, (len(js), 2))
    centres = np.array([(q[1], q[2]) for q in new], float)
    for k in order:
        if len(craters) > count:
            break
        x, y = is_[k] * 4 * cell + jitter[k, 0], js[k] * 4 * cell + jitter[k, 1]
        r = pick_r[k]
        j, i = int(round(y / cell)), int(round(x / cell))
        if not (0 <= j < rows and 0 <= i < cols) or not waste[j, i]:
            continue
        if road_px[j, i] < road_clear + r or from_water[j, i] < wet_clear + r or \
                from_sea[j, i] < sea_clear + r:
            continue
        if _trail_distance(x, y) < TRAIL_CLEAR + r * 1.3:
            continue
        if np.min(np.hypot(centres[:, 0] - x, centres[:, 1] - y)) < apart + r:
            continue
        if any(math.hypot(x - a, y - b) < apart + r + c for a, b, c in craters):
            continue
        _dig(h, cell, x, y, r, r * pick_d[k], hard)
        craters.append((x, y, r))
    # (kept for mars_relief.py: its own craters and hills off these)
    fin["mars_craters"] = list(craters)
    # --- The ground flattened under the pieces (each place's pieces on its own level:
    # its median, or its "level"), a ring blending in (not the roads, the water)
    for place in PLACES:
        mine = [[prop_types.index(t), x, y, s, rot, v]
                for t, v, x, y, rot, s in place_pieces(place)]
        if place["id"] == "mars-crater":
            continue
        under = np.zeros(shape, bool)
        for q in mine:
            under |= _box_mask(shape, cell, q, prop_types, FLAT_MARGIN)
        target = place.get("level", float(np.median(h[under])))
        if "level" in place:
            # (set down as a whole: the gaps between its pieces too, no knoll left
            # standing among them; its rings round the whole yard)
            under = ndimage.binary_closing(under, np.ones((3, 3), bool),
                                           iterations=YARD_CLOSE)
            reach = ndimage.distance_transform_edt(~under) * cell
        for ring, keep in FLAT_RINGS:
            if "level" in place:
                band = reach <= ring
            else:
                band = np.zeros(shape, bool)
                for q in mine:
                    band |= _box_mask(shape, cell, q, prop_types, ring)
            band &= ~hard & ~under
            h[band] = h[band] * (1 - keep) + target * keep
        under &= ~hard
        h[under] = target
    # --- The props in the way taken away: the natural ones under a piece and round it,
    # every one in the meteorite's crater
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    spots = np.asarray([xy for q in new for xy in drawn(q, prop_types, 7)])

    def in_way(p):
        if math.hypot(p[1] - cx, p[2] - cy) < cr * 1.2:
            return True
        if p[0] not in natural:
            return False
        near = np.abs(spots[:, 0] - p[1]) + np.abs(spots[:, 1] - p[2]) < 200
        return bool(near.any()) and float(np.min(np.hypot(
            spots[near, 0] - p[1], spots[near, 1] - p[2]))) < CLEAR + 6 * p[3] / 100

    near = [p for p in props if 2400 <= p[1] <= 9000 and 15000 <= p[2] <= 19000]
    gone = {id(p) for p in near if in_way(p)}
    kept = [p for p in props if id(p) not in gone]
    # --- The natural decor (its own random numbers): the emptiest tiles first
    decor = _decor(fin, names, kept + new, prop_types, cell, craters, road_px,
                   from_water, from_sea, np.random.default_rng(seed + 1))
    print("mars base: %d places, %d pieces, %d craters, %d decor props, %d props "
          "taken away" % (len(PLACES), len(new), len(craters), len(decor), len(gone)))
    return kept + new + decor


def _decor(fin, names, props, prop_types, cell, craters, road_px, from_water,
           from_sea, rng):
    """The red rocks, boulders, pebbles and fairy chimneys over the wasteland, the
    emptiest of its tiles first: [type, x, y, scale, rot, hue]"""
    waste = mars_land(fin["biome"], names, cell)
    rows, cols = waste.shape
    gy, gx = np.gradient(fin["h"])
    steep = np.hypot(gx, gy) / cell
    # (the tiles' emptiness: props per tile)
    count = {}
    for p in props:
        key = (int(p[1] // TILE), int(p[2] // TILE))
        count[key] = count.get(key, 0) + 1
    built = np.array([(p[1], p[2]) for p in props
                      if prop_types[p[0]] in (BASE, "crate", "barrel")], float)
    out = []
    placed = []

    def ok(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        if not (0 <= j < rows and 0 <= i < cols) or not waste[j, i]:
            return False
        if road_px[j, i] < ROAD_CLEAR or from_water[j, i] < 40 or from_sea[j, i] < 60:
            return False
        if steep[j, i] > 0.35 or _trail_distance(x, y) < TRAIL_CLEAR * 0.6:
            return False
        if len(built) and np.min(np.hypot(built[:, 0] - x, built[:, 1] - y)) < \
                DECOR_CLEAR + 40:
            return False
        if placed and np.min(np.hypot(*(np.asarray(placed) - (x, y)).T)) < DECOR_APART:
            return False
        return True

    # (candidates: the wasteland's points, weighted to the empty tiles)
    js, is_ = np.nonzero(waste[::3, ::3])
    xs = is_ * 3 * cell + rng.uniform(-20, 20, len(js))
    ys = js * 3 * cell + rng.uniform(-20, 20, len(js))
    weight = np.array([1.0 / (1 + count.get((int(x // TILE), int(y // TILE)), 0))
                       for x, y in zip(xs, ys)])
    weight /= weight.sum()

    def draw(n):
        return rng.choice(len(xs), size=min(len(xs), n), replace=False, p=weight)

    # --- The fairy chimneys, in clusters
    n, scales, hues = HOODOO_CLUSTERS
    clusters = 0
    for k in draw(n * 6):
        if clusters >= n:
            break
        x, y = xs[k], ys[k]
        if not ok(x, y) or any(math.hypot(x - a, y - b) < c * 1.3 + 40
                               for a, b, c in craters):
            continue
        clusters += 1
        for _ in range(int(rng.integers(2, 6))):
            hx = x + rng.uniform(-1, 1) * HOODOO_CLUSTER
            hy = y + rng.uniform(-1, 1) * HOODOO_CLUSTER
            if ok(hx, hy):
                placed.append((hx, hy))
                out.append([prop_types.index("hoodoo"), int(hx), int(hy),
                            int(rng.uniform(*scales)), int(rng.integers(0, 360)),
                            int(rng.choice(hues))])
    # --- The red rocks, boulders and pebbles; some round the craters' rims
    for kind, (n, scales, hues) in DECOR.items():
        done = 0
        for k in draw(n * 4):
            if done >= n:
                break
            x, y = xs[k], ys[k]
            if done < n // 4 and craters:
                # (a few on a crater's rim)
                a, b, c = craters[done % len(craters)]
                t = rng.uniform(0, 2 * math.pi)
                x, y = a + math.cos(t) * c * 1.05, b + math.sin(t) * c * 1.05
            if not ok(x, y):
                continue
            placed.append((x, y))
            done += 1
            out.append([prop_types.index(kind), int(x), int(y),
                        int(rng.uniform(*scales)), int(rng.integers(0, 360)),
                        int(rng.choice(hues))])
    return out


def lay_fauna(props, prop_types, heights, attrs, biomes, names, cell, seed):
    """The wasteland's animals on the island as exported: [type, x, y, scale, turn,
    hue] added (`props`: the island's others, read: what they keep off)"""
    if any(t not in prop_types for t in FAUNA):
        return props
    rng = np.random.default_rng(seed)
    turns = np.random.default_rng(seed + 1)
    shape = heights.shape
    rows, cols = shape
    waste = mars_land(biomes, names, cell)
    water = (attrs & A_WATER) > 0
    road = (attrs & (A_ROAD | A_BRIDGE)) > 0
    from_road = ndimage.distance_transform_edt(~road) * cell
    from_water = ndimage.distance_transform_edt(~water) * cell
    soft = {prop_types.index(t) for t in SOFT if t in prop_types}
    built = np.zeros(shape, bool)
    for p in props:
        if p[0] not in soft and 2000 <= p[1] <= 9600 and 14500 <= p[2] <= 19500:
            j = min(rows - 1, max(0, int(round(p[2] / cell))))
            i = min(cols - 1, max(0, int(round(p[1] / cell))))
            built[j, i] = True
    from_built = ndimage.distance_transform_edt(~built) * cell
    gy, gx = np.gradient(heights)
    slope = ndimage.maximum_filter(np.hypot(gx, gy) / cell, size=3)
    where = waste & ~water & (slope < ANIMAL_STEEP) & (from_built > ANIMAL_BUILT)
    out = []
    placed = []
    places = np.array([place["at"] for place in PLACES], float)
    js, is_ = np.nonzero(where)
    for kind, (n, scales, hues) in ANIMALS.items():
        if kind not in prop_types:
            continue
        # (the robots' loop reaches out: kept further off the roads and the water)
        reach = 12.0 * DRAWN * scales[1] / 100.0 if kind == "marsbot" else 0.0
        order = rng.permutation(len(js))
        x = is_ * cell + rng.uniform(-cell / 2, cell / 2, len(js))
        y = js * cell + rng.uniform(-cell / 2, cell / 2, len(js))
        done = 0
        for k in order:
            if done >= n:
                break
            jj, ii = int(round(int(y[k]) / cell)), int(round(int(x[k]) / cell))
            if not where[min(jj, rows - 1), min(ii, cols - 1)]:
                continue
            if from_road[jj, ii] < ANIMAL_ROAD + 26 + reach or \
                    from_water[jj, ii] < ANIMAL_WET + reach:
                continue
            here = np.array([x[k], y[k]])
            if placed and np.min(np.hypot(*(np.asarray(placed) - here).T)) < ANIMAL_APART:
                continue
            # (half the robots near the places: the base's helpers)
            if kind == "marsbot" and done < n // 2 and np.min(np.hypot(
                    places[:, 0] - x[k], places[:, 1] - y[k])) > ROBOT_NEAR:
                continue
            placed.append((x[k], y[k]))
            done += 1
            scale = int(round(scales[0] + (scales[1] - scales[0]) * turns.uniform()))
            out.append([prop_types.index(kind), int(x[k]), int(y[k]), scale,
                        int(turns.integers(0, 360)),
                        int(hues[turns.integers(len(hues))])])
    count = {k: sum(1 for q in out if prop_types[q[0]] == k) for k in ANIMALS}
    print("mars wildlife: %s" % ", ".join("%s %d" % kv for kv in count.items()))
    return props + out


def _reached(heights, attrs, cell, x, y):
    """Driven from (x, y) to a road or a trail: the ground's steps between neighbouring
    points no steeper than CLIMB, within REACH px. The road's point reached, or None"""
    rows, cols = heights.shape
    road = (attrs & A_ROAD) > 0
    j0, i0 = int(round(y / cell)), int(round(x / cell))
    n = int(REACH // cell)
    seen = np.zeros(heights.shape, bool)
    seen[j0, i0] = True
    todo = [(j0, i0)]
    step = CLIMB * cell
    while todo:
        j, i = todo.pop()
        if road[j, i]:
            return i * cell, j * cell
        for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            jj, ii = j + dj, i + di
            if not (0 <= jj < rows and 0 <= ii < cols) or seen[jj, ii]:
                continue
            if abs(jj - j0) > n or abs(ii - i0) > n:
                continue
            if abs(heights[jj, ii] - heights[j, i]) > step:
                continue
            seen[jj, ii] = True
            todo.append((jj, ii))
    return None


def check(info, h, attrs, biomes, props):
    """An exported island's Mars places and animals: (problems, report). Every piece
    there; no piece nor animal on a road or in the water; the pieces on even ground
    (the meteorite apart: in its crater); every place a site, on the red ground
    (mars_ground.py), reached by driving from a road; each species there, on the
    wasteland or its red ground (the jerboas: or the desert, biome_fauna.py's); the
    red ground big enough, no green plant on it, the robot factory left on the
    wasteland"""
    cell = info["cell"]
    types = info["propTypes"]
    names = [b["id"] for b in info["biomes"]]
    problems, report = [], {}
    if any(t not in types for t in (BASE,) + FAUNA):
        return ["the Mars base: no %s among the island's prop types" %
                " nor ".join((BASE,) + FAUNA)], report
    want = pieces(types)
    mine = {(q[0], q[1], q[2], q[5]) for q in want}
    found = [p for p in props if is_mine(p, types, mine)]
    base = types.index(BASE)
    if len(found) != len(want) or sum(p[0] == base for p in props) != \
            sum(q[0] == base for q in want):
        problems.append("the Mars base: %d pieces on the island, %d wanted" % (
            len(found), len(want)))
    rows, cols = np.asarray(attrs).shape
    waste = mars_land(biomes, names, cell)
    red = red_ground(biomes, names, cell)

    def bad_spot(x, y):
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        f = int(attrs[j, i])
        if f & (A_ROAD | A_BRIDGE):
            return "on a road"
        if f & A_WATER:
            return "in the water"
        return None

    uneven = []
    for p in found:
        what = "%s %d at (%d, %d)" % (types[p[0]], p[5] if len(p) > 5 else 0, p[1], p[2])
        pts = drawn(p, types)
        for x, y in pts:
            fault = bad_spot(x, y)
            if fault:
                problems.append("%s: drawn %s at (%d, %d)" % (what, fault, x, y))
                break
        if types[p[0]] == BASE and p[5] != METEOR:
            from boost_pads import height_at
            g = [height_at(h, cell, x, y) for x, y in pts]
            uneven.append(max(g) - min(g))
            if max(g) - min(g) > UNEVEN:
                problems.append("%s: the ground %.1f px uneven under it" % (
                    what, max(g) - min(g)))
    count = {k: 0 for k in FAUNA}
    for p in props:
        kind = types[p[0]]
        if kind not in FAUNA:
            continue
        count[kind] += 1
        what = "%s at (%d, %d)" % (kind, p[1], p[2])
        fault = bad_spot(p[1], p[2])
        if fault:
            problems.append("%s: %s" % (what, fault))
        j = min(rows - 1, int(round(p[2] / cell)))
        i = min(cols - 1, int(round(p[1] / cell)))
        # (the desert's own jerboas: biome_fauna.py's, the red lands' cousins)
        if not waste[j, i] and not (kind == "jerboa" and "desert" in names and
                                    biomes[j, i] == names.index("desert")):
            problems.append("%s: off the wasteland and its red ground" % what)
    for kind, n in count.items():
        if not n:
            problems.append("the Mars wildlife: no %s" % kind)
    by_id = {s["id"]: s for s in info["sites"]}
    reached = []
    for place in PLACES:
        site = by_id.get(place["id"])
        if not site or site.get("kind") != "place" or (site["x"], site["y"]) != \
                tuple(place["at"]):
            problems.append("the place %s: no site" % place["id"])
            continue
        j, i = int(round(site["y"] / cell)), int(round(site["x"] / cell))
        if not red[j, i]:
            problems.append("the place %s: off the red ground" % place["id"])
        fault = bad_spot(site["x"], site["y"])
        if fault:
            problems.append("the place %s: its site %s" % (place["id"], fault))
        road = _reached(h, attrs, cell, site["x"], site["y"])
        if road is None:
            problems.append("the place %s: no road reached by driving from it" %
                            place["id"])
        else:
            reached.append("%s (%d, %d)" % (place["id"], road[0], road[1]))
    # The red ground: big enough, no green plant on it, the factory off it
    if red.sum() < RED_MIN:
        problems.append("the Mars red ground: %d cells, %d wanted at least" % (
            red.sum(), RED_MIN))
    green = {types.index(t) for t in GREEN if t in types}
    greens = 0
    for p in props:
        if p[0] in green:
            j = min(rows - 1, max(0, int(round(p[2] / cell))))
            i = min(cols - 1, max(0, int(round(p[1] / cell))))
            greens += bool(red[j, i])
    if greens:
        problems.append("the Mars red ground: %d green plants on it" % greens)
    fj, fi = int(round(FACTORY[1] / cell)), int(round(FACTORY[0] / cell))
    if red[fj, fi]:
        problems.append("the robot factory: on the Mars red ground")
    js, is_ = np.nonzero(red)
    report["ground"] = "the red ground %d cells, x %d..%d, y %d..%d px" % (
        red.sum(), is_.min() * cell, is_.max() * cell, js.min() * cell,
        js.max() * cell) if len(js) else "no red ground"
    report["places"] = "%d places, %d pieces (the ground %.1f px uneven at most under " \
        "one), reached from the roads at %s; animals: %s" % (
            len(PLACES), len(found), max(uneven) if uneven else 0, ", ".join(reached),
            ", ".join("%s %d" % kv for kv in count.items()))
    return problems, report


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    from check_island import load
    argv = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    info, heights, attrs, biomes, props = load(base)
    problems, report = check(info, heights, attrs, biomes, props)
    for line in report.values():
        print(line)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
