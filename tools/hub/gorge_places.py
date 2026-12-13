"""
Gorge rouage, its places and its wildlife (after the enriched decor): five named
places to find in a stroll, each with something to see on the spot, and three species
for the notebook, all over the biome `gorge` (the old salt flat), off « Cité rouage »'s
lap. Laid on the island as exported (after gorge_machines.py), nothing on the track,
its decks (the shortcut's planks among them), the wall's sheet nor in the water.

The places (island.json's sites, kind `place`, `unsigned`: not a signpost's
destination, the signposts' indexes hold; `quiet`: no column of light, found by
driving round: the « LIEU » panel within the hub's SITE_RANGE, the big map, the
notebook's page of its own, carnet-catalog.ts):

- « Les Tourelles », a hamlet of tower-houses at the foot of the plateau's west flank,
  its terraced gardens (gorge.py GRADINS) rising behind them: tall stone and timber
  towers with pointed roofs (one on the first tier, one higher up), two cottages,
  footbridges from the towers to the first tier, kitchen gardens, amber lanterns
  along the lane, a canvas wind turbine; on the low foreland the island's road crosses
  (from the crossroads east of Cratère, north-east up the lane);
- « Source de Laiton », on the plateau's north rim over the cleft the west arm's
  spring comes out of (gorge.py SPRINGS): a brass spring-house over its basin, its
  pump's wheel and gauge, brass railings round the cleft, lanterns (from the
  cornice's north bend, north over the grass, then east);
- « Belvédère des Lacets », on the east plateau's rim over the void the lacets go
  down: a flagstone lookout, a bench, a brass spyglass, its railing along the rim; the
  east cliff's fall under it, the lacets, the hairpin, the planks, the massif (from
  the lacets' head, east then south along the rim);
- « Fonderie froide », on the east plateau's south part, far from the lap: a ruined
  foundry hall, its cold chimney, its broken trusses, rusty wagons on their rails,
  heaps of scrap gears;
- « Moulin à toile », three wind turbines with canvas blades on the north-east
  butte (gorge.py BUTTES), a keeper's cottage, its lantern.

The pieces: `gorgehouse`, the only new prop type (a draw call; hub-props.ts
gorgeHouseParts; its solids island.ts SOLID_VARIANTS), a bit of its 6th number each:
1 a tower-house, 2 a cottage, 4 a footbridge, 8 a kitchen garden, 16 a lookout, 32
the spring-house, 64 the foundry hall, 128 a rusty wagon (on a `minecart` rail
alone), 256 a heap of scrap, 512 an amber lantern on its post, 1024 a brass railing;
and existing types: `gorgeworks` 2 (a propeller with canvas blades, gorge_works.py's),
`minecart` 1 (a rail alone), `crate`, `barrel`. A prop's turn: 0 its front (+y of its
model) to the north, 90 to the west.

The wildlife (wildlife.py's way: a prop each, moved in its vertex shader,
hub-wildlife.ts): `marmot` (a pair on the plateaus' grass: one standing up on its
mound, whistling, the other grazing, running to its burrow, gone, peeking out),
`dipper` (on a stone at the torrent's edge, bobbing, a quick flight low along the
bank and back), `falcon` (a copper falcon gliding in wide circles over the gorge's
rims, banking, a few beats now and then; by day). None on the track, a deck, the
wall's sheet nor in the water; on the biome `gorge` only.

Its random numbers: `np.random.default_rng(SEED + 3800 + n)` (the island's SEED; n:
0 the animals' grids, 1 their turns and scales).

island1_map.py's export calls `lay` after the enriched decor and the scree painted
(the animals on the biome as exported), `sites` with the island's sites;
check_island.py calls `check`. `python tools/hub/gorge_places.py [island dir]` checks
an exported island; `--write` lays them on it without an export (2 s).
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

from boost_pads import height_at
from decks import deck_at

HOUSE = "gorgehouse"
WORKS = "gorgeworks"
FAUNA = ("marmot", "dipper", "falcon")
#: gorgehouse's variants
TOWER, COTTAGE, WALKWAY, GARDEN, LOOKOUT, SPRING, FOUNDRY, WAGON, SCRAP, LANTERN, RAIL = \
    1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024
#: gorgeworks' propeller (gorge_works.py PROPELLER), minecart's rail alone
PROPELLER = 2
RAIL_ALONE = 1
#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40

#: The pieces' drawn boxes (model units: x0, x1, y0, y1) by (type, variant); their
#: solids are island.ts SOLID_VARIANTS' (gorgehouse) and SOLID_PROPS'
SHAPES = {
    (HOUSE, TOWER): (-8.6, 8.6, -8.6, 9.0),
    (HOUSE, COTTAGE): (-7.0, 7.0, -7.0, 7.4),
    (HOUSE, WALKWAY): (-16.0, 16.0, -2.4, 2.4),
    (HOUSE, GARDEN): (-10.4, 10.4, -2.0, 3.2),
    (HOUSE, LOOKOUT): (-11.0, 11.0, -5.0, 6.0),
    (HOUSE, SPRING): (-7.2, 7.2, -7.2, 7.2),
    (HOUSE, FOUNDRY): (-13.4, 13.4, -9.4, 9.4),
    (HOUSE, WAGON): (-4.0, 4.0, -5.2, 5.2),
    (HOUSE, SCRAP): (-5.6, 5.6, -5.6, 5.6),
    (HOUSE, LANTERN): (-1.2, 1.2, -1.2, 3.4),
    (HOUSE, RAIL): (-12.0, 12.0, -0.6, 0.6),
    (WORKS, PROPELLER): (-6.0, 6.0, -12.0, 8.0),
    ("minecart", RAIL_ALONE): (-4.5, 4.5, -12.0, 12.0),
    ("crate", 0): (-2.5, 2.5, -2.5, 2.5),
    ("barrel", 0): (-1.8, 1.8, -1.8, 1.8),
}

#: The places: id, name, the site's point (x, y), a point to look from (x, y, the
#: kart's heading: 0 south, 90 east), its pieces (type, variant, x, y, turn, scale %)
PLACES = [
    {
        "id": "gorge-tourelles", "name": "Les Tourelles", "at": (17960, 17150),
        "view": (17790, 17060, 75),
        "pieces": [
            # (the towers at the flank's foot, their backs to the first tier; one on
            # the first tier, one on the third)
            (HOUSE, TOWER, 17992, 17000, 90, 120),
            (HOUSE, TOWER, 17994, 17165, 88, 128),
            (HOUSE, TOWER, 17990, 17318, 92, 116),
            (HOUSE, TOWER, 18066, 17085, 90, 104),
            (HOUSE, TOWER, 18160, 17252, 90, 96),
            (HOUSE, COTTAGE, 17926, 17082, 80, 112),
            (HOUSE, COTTAGE, 17930, 17246, 102, 106),
            # (the footbridges from the foot's towers up to the first tier)
            (HOUSE, WALKWAY, 18032, 17012, 0, 100),
            (HOUSE, WALKWAY, 18032, 17306, 0, 100),
            # (kitchen gardens along the lane)
            (HOUSE, GARDEN, 17948, 17030, 90, 100),
            (HOUSE, GARDEN, 17952, 17296, 90, 100),
            (HOUSE, GARDEN, 17890, 17165, 90, 90),
            # (the lane's lanterns)
            (HOUSE, LANTERN, 17905, 16985, 270, 115),
            (HOUSE, LANTERN, 17905, 17120, 270, 115),
            (HOUSE, LANTERN, 17908, 17212, 270, 115),
            (HOUSE, LANTERN, 17905, 17350, 270, 115),
            (HOUSE, LANTERN, 18000, 17085, 270, 100),
            # (a wind turbine at the lane's north end, crates and barrels)
            (WORKS, PROPELLER, 17872, 16955, 300, 105),
            ("crate", 0, 17962, 17118, 20, 100),
            ("crate", 0, 17958, 17104, 5, 90),
            ("barrel", 0, 17966, 17208, 0, 100),
            ("barrel", 0, 17960, 17200, 0, 95),
        ],
    },
    {
        "id": "gorge-source", "name": "Source de Laiton", "at": (19570, 16650),
        "view": (19420, 16700, 120),
        "pieces": [
            (HOUSE, SPRING, 19604, 16646, 200, 110),
            # (the railings round the cleft's head)
            (HOUSE, RAIL, 19536, 16692, 0, 100),
            (HOUSE, RAIL, 19490, 16736, 90, 100),
            (HOUSE, RAIL, 19600, 16740, 90, 100),
            (HOUSE, LANTERN, 19632, 16618, 0, 110),
            (HOUSE, LANTERN, 19478, 16676, 0, 110),
            (HOUSE, GARDEN, 19650, 16660, 90, 80),
        ],
    },
    {
        "id": "gorge-belvedere", "name": "Belvédère des Lacets", "at": (20850, 17408),
        "view": (20870, 17330, 20),
        "pieces": [
            (HOUSE, LOOKOUT, 20846, 17408, 90, 110),
            (HOUSE, RAIL, 20810, 17372, 90, 100),
            (HOUSE, RAIL, 20810, 17408, 90, 100),
            (HOUSE, RAIL, 20810, 17444, 90, 100),
            (HOUSE, LANTERN, 20836, 17350, 90, 110),
            (HOUSE, LANTERN, 20836, 17466, 90, 110),
        ],
    },
    {
        "id": "gorge-fonderie", "name": "Fonderie froide", "at": (21420, 18010),
        "view": (21300, 18130, 140),
        "pieces": [
            (HOUSE, FOUNDRY, 21440, 17985, 200, 125),
            # (the rails out of the hall, south-west, two rusty wagons on them)
            ("minecart", RAIL_ALONE, 21396, 18048, 200, 100),
            ("minecart", RAIL_ALONE, 21384, 18082, 200, 100),
            ("minecart", RAIL_ALONE, 21372, 18116, 200, 100),
            (HOUSE, WAGON, 21384, 18082, 200, 100),
            (HOUSE, WAGON, 21372, 18116, 205, 100),
            (HOUSE, SCRAP, 21505, 18058, 0, 110),
            (HOUSE, SCRAP, 21352, 17940, 120, 100),
            ("crate", 0, 21492, 17930, 30, 100),
            ("barrel", 0, 21500, 17945, 0, 100),
            ("barrel", 0, 21330, 18010, 0, 95),
        ],
    },
    {
        "id": "gorge-moulin", "name": "Moulin à toile", "at": (21360, 17470),
        "view": (21220, 17560, 125),
        "pieces": [
            # (two on the butte's top (its sides sheer: seen, not driven up), one at
            # its foot by the keeper's cottage)
            (WORKS, PROPELLER, 21442, 17290, 45, 150),
            (WORKS, PROPELLER, 21524, 17250, 45, 120),
            (WORKS, PROPELLER, 21420, 17505, 45, 115),
            (HOUSE, COTTAGE, 21300, 17478, 60, 100),
            (HOUSE, LANTERN, 21334, 17500, 0, 110),
            (HOUSE, GARDEN, 21290, 17530, 60, 85),
        ],
    },
]

#: The plants and stones removed under a piece and this far round it (px)
NATURAL = ("bush", "flowers", "boulder", "rock", "birch", "oak", "pebbles", "reeds",
           "grass", "fern", "deadwood", "cactus", "deadtree", "croprow", "palm")
CLEAR = 10.0
#: The checks: the ground's unevenness under a piece (px; the towers on the tiers'
#: treads: their foot), a place reached by driving: the steepest step between two
#: points (px per px: features.json's `slopes`, gorge.py CLIMB), within this many px of
#: its site (a flood that far at most); the wall's sheet's box's margin (px)
UNEVEN = 12.0
CLIMB = 0.8
REACH = 2600
SHEET_MARGIN = 12.0

#: The animals (wildlife.py's way): kind -> (grid px, keep, (scale from, to), hues).
#: The marmots bigger than life to be seen from the kart on the wide plateaus (a
#: marmot ~5.4 model units long: ~4.6 px at 57 %, about a fox's body; standing up on
#: its watch, about the kart's height; at 40-46 % they were lost in the grass)
MARMOTS = (520, 0.6, (54, 60), (0, 1))
DIPPERS = (260, 0.7, (44, 50), (0,))
FALCONS = (900, 0.55, (46, 52), (0, 1))
#: ...where: the marmots on the plateaus' gentle grass (px per px; this high at least,
#: px), this far off a road, a deck, the
#: built pieces and the water (px); the dippers on dry ground within this many px of
#: the torrent (its edge), off the roads and decks by this (px), not over this steep;
#: the falcons on the rims (a drop of at least RIM_DROP px within RIM_REACH px), off
#: the roads and decks by FALCON_CLEAR px (their circles over the void, not the lap)
GENTLE = 0.22
PLATEAUS = 230.0
ROAD_CLEAR = 96.0
BUILT_CLEAR = 90.0
WET_CLEAR = 40.0
BANK = (10.0, 28.0)
DIPPER_STEEP = 0.5
DIPPER_ROAD = 70.0
RIM_DROP = 90.0
RIM_REACH = 56.0
FALCON_CLEAR = 120.0
APART = 90.0
#: The built props the animals keep off (and the natural ones they don't mind)
TRUNKS = ("oak", "birch", "bush", "rock", "boulder", "pebbles", "grass", "flowers",
          "croprow", "reeds", "cactus", "palm", "foam", "mist", "bones", "lilypads")


def _frame(turn):
    a = math.radians(turn)
    return (math.cos(a), -math.sin(a)), (-math.sin(a), -math.cos(a))


def to_map(x, y, turn, scale, u, v):
    """A model point (u along its x, v along its y) of a piece at (x, y) on the map"""
    side, front = _frame(turn)
    k = DRAWN * scale / 100.0
    return (x + (side[0] * u + front[0] * v) * k, y + (side[1] * u + front[1] * v) * k)


def light_spots():
    """The places' lanterns warming the ground at night: (x, y map px: the lamp under
    its arm, hub-props.ts houseLantern), scale % each (gorge_works.py light)"""
    return [to_map(x, y, turn, scale, 0.0, 2.4) + (scale,)
            for place in PLACES
            for name, variant, x, y, turn, scale in place["pieces"]
            if (name, variant) == (HOUSE, LANTERN)]


def pieces(prop_types):
    """Every place's pieces: [type, x, y, scale, turn, variant]"""
    out = []
    for place in PLACES:
        for name, variant, x, y, turn, scale in place["pieces"]:
            out.append([prop_types.index(name), x, y, scale, turn, variant])
    return out


def is_mine(p, prop_types, mine=None):
    """A prop one of the places' pieces (`mine`: their (type, x, y, variant))"""
    if mine is None:
        mine = {(q[0], q[1], q[2], q[5]) for q in pieces(prop_types)}
    return (p[0], p[1], p[2], p[5] if len(p) > 5 else 0) in mine


def drawn(p, types):
    """A piece's drawn box's edge points on the map"""
    key = (types[p[0]], p[5] if len(p) > 5 else 0)
    x0, x1, y0, y1 = SHAPES[key]
    return [to_map(p[1], p[2], p[4], p[3], u, v)
            for u in np.linspace(x0, x1, 5) for v in np.linspace(y0, y1, 4)]


def sites(heights, cell):
    """island.json's sites of the places (after the island's own: `unsigned`, the
    signposts' indexes hold; `quiet`: no column of light, hub-markers.ts)"""
    out = []
    for place in PLACES:
        x, y = place["at"]
        out.append({"id": place["id"], "name": place["name"], "kind": "place",
                    "x": int(x), "y": int(y),
                    "h": round(float(height_at(heights, cell, x, y)), 1),
                    "unsigned": True, "quiet": True})
    return out


def _cells(shape, cell, x, y):
    rows, cols = shape
    return (np.clip(np.round(np.asarray(y) / cell).astype(int), 0, rows - 1),
            np.clip(np.round(np.asarray(x) / cell).astype(int), 0, cols - 1))


def _deck_mask(shape, cell, decks, margin):
    """The points within `margin` px of a deck (its roadway and rims)"""
    rows, cols = shape
    out = np.zeros(shape, bool)
    for deck in decks:
        line = np.asarray(deck["line"], float)
        reach = deck["half"] + deck.get("rim", 4) + margin
        x0, y0 = line[:, :2].min(axis=0) - reach
        x1, y1 = line[:, :2].max(axis=0) + reach
        for j in range(max(0, int(y0 // cell)), min(rows, int(y1 // cell) + 2)):
            for i in range(max(0, int(x0 // cell)), min(cols, int(x1 // cell) + 2)):
                x, y = i * cell, j * cell
                d = np.hypot(line[:, 0] - x, line[:, 1] - y)
                if d.min() <= reach:
                    out[j, i] = True
    return out


def _sheet_mask(shape, cell, margin):
    from gorge_wall import EDGE_X, SHEET_Y
    rows, cols = shape
    out = np.zeros(shape, bool)
    j0, j1 = int((SHEET_Y[0] - margin) // cell), int((SHEET_Y[1] + margin) // cell) + 1
    i0, i1 = int((EDGE_X - 310.3 - margin) // cell), int((EDGE_X + margin) // cell) + 1
    out[max(0, j0):min(rows, j1 + 1), max(0, i0):min(cols, i1 + 1)] = True
    return out


def wildlife(heights, attrs, biomes, names, props, prop_types, decks, cell, seed):
    """The gorge's animals: [type, x, y, scale, turn, hue] (`props`: the island's
    others, the places' pieces among them, read: what they keep off)"""
    rng = np.random.default_rng(seed)
    turns = np.random.default_rng(seed + 1)
    shape = heights.shape
    rows, cols = shape
    gorge = biomes == names.index("gorge")
    water = (attrs & A_WATER) > 0
    road = (attrs & (A_ROAD | A_BRIDGE)) > 0
    from_road = ndimage.distance_transform_edt(~road) * cell
    from_water = ndimage.distance_transform_edt(~water) * cell
    decked = _deck_mask(shape, cell, decks, 0) | _sheet_mask(shape, cell, SHEET_MARGIN)
    # (none in the mine nor over it: gorge_mine.py's footprint and a margin)
    from gorge_mine import MARGIN, footprint
    mined = footprint(shape, cell, MARGIN)
    from_deck = ndimage.distance_transform_edt(~decked) * cell
    soft = {prop_types.index(t) for t in TRUNKS if t in prop_types}
    built = np.zeros(shape, bool)
    for p in props:
        if p[0] not in soft:
            j, i = _cells(shape, cell, p[1], p[2])
            built[j, i] = True
    from_built = ndimage.distance_transform_edt(~built) * cell
    gy, gx = np.gradient(heights)
    own = np.hypot(gx, gy) / cell
    slope = ndimage.maximum_filter(own, size=3)
    # (a rim: a drop of RIM_DROP px within RIM_REACH px, the point itself level)
    low = ndimage.minimum_filter(heights, size=2 * int(RIM_REACH // cell) + 1)
    rim = (heights - low >= RIM_DROP) & (own < 0.3)
    out = []
    placed = []

    def scatter(kind, spec, where, along=None):
        """The points where `where` holds, in a random order, each kept (`keep`) if
        `spacing` px from the others of its kind and APART from every animal"""
        spacing, keep, scales, hues = spec
        j, i = np.nonzero(where)
        order = rng.permutation(len(j))
        roll = rng.uniform(0, 1, len(j))
        x = i * cell + rng.uniform(-cell / 2, cell / 2, len(j))
        y = j * cell + rng.uniform(-cell / 2, cell / 2, len(j))
        mine = []
        for k in order:
            # (its foot as stored, whole px, in a cell of `where`: not jittered over a
            # cell's edge into the water or onto the road)
            jj, ii = int(round(int(y[k]) / cell)), int(round(int(x[k]) / cell))
            if not where[min(jj, where.shape[0] - 1), min(ii, where.shape[1] - 1)]:
                continue
            here = np.array([x[k], y[k]])
            if mine and np.min(np.hypot(*(np.array(mine) - here).T)) < spacing:
                continue
            if placed and np.min(np.hypot(*(np.array(placed) - here).T)) < APART:
                continue
            mine.append((x[k], y[k]))
            if roll[k] >= keep:
                continue
            placed.append((x[k], y[k]))
            scale = int(round(scales[0] + (scales[1] - scales[0]) * turns.uniform()))
            turn = int(turns.integers(0, 360))
            if along is not None:
                turn = along(j[k], i[k], turn)
            out.append([prop_types.index(kind), int(x[k]), int(y[k]), scale, turn,
                        int(hues[turns.integers(len(hues))])])

    # --- The marmots: on the gentle grass, off everything
    where = gorge & ~water & ~mined & (heights >= PLATEAUS) & (slope < GENTLE) & \
        (from_road > ROAD_CLEAR) & (from_deck > ROAD_CLEAR) & \
        (from_built > BUILT_CLEAR) & (from_water > WET_CLEAR)
    scatter("marmot", MARMOTS, where)
    # --- The dippers: on the torrent's bank, along it (their model's x along the
    # water's edge: across the distance's gradient)
    wy, wx = np.gradient(from_water)
    bank = gorge & ~water & ~mined & (from_water >= BANK[0]) & (from_water <= BANK[1]) & \
        (slope < DIPPER_STEEP) & (from_road > DIPPER_ROAD) & (from_deck > DIPPER_ROAD) & \
        (from_built > 40)

    def along_bank(j, i, turn):
        a = math.degrees(math.atan2(-wx[j, i], -wy[j, i]))
        return int(round(a + 180 * (turn % 2))) % 360

    scatter("dipper", DIPPERS, bank, along_bank)
    # --- The falcons: on the rims, their circles over the void
    where = gorge & ~water & ~mined & rim & (from_road > FALCON_CLEAR) & \
        (from_deck > FALCON_CLEAR)
    scatter("falcon", FALCONS, where)
    count = {k: sum(1 for q in out if prop_types[q[0]] == k) for k in FAUNA}
    print("gorge wildlife: %s" % ", ".join("%s %d" % kv for kv in count.items()))
    return out


def lay(props, prop_types, heights, attrs, biomes, names, decks, cell, seed):
    """The places' pieces and the gorge's animals on the island as exported: the
    plants and stones under a piece removed, the pieces and the animals added"""
    if any(t not in prop_types for t in (HOUSE,) + FAUNA):
        return props
    new = pieces(prop_types)
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    spots = np.asarray([xy for q in new for xy in drawn(q, prop_types)])
    kept = [p for p in props if not (p[0] in natural and np.min(np.hypot(
        spots[:, 0] - p[1], spots[:, 1] - p[2])) < CLEAR)]
    removed = len(props) - len(kept)
    kept += new
    animals = wildlife(heights, attrs, biomes, names, kept, prop_types, decks, cell, seed)
    print("gorge places: %d places, %d pieces, %d plants and stones removed under them" %
          (len(PLACES), len(new), removed))
    return kept + animals


def _reached(heights, attrs, cell, x, y):
    """Driven from (x, y) to a road (the track or the island's): the ground's steps
    between neighbouring points no steeper than CLIMB, within REACH px. The road's
    point reached, or None"""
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
    """An exported island's places and gorge animals: (problems, report). Every piece
    there; no piece nor animal on the track, a deck (the planks), the wall's sheet nor
    in the water; the pieces on even ground; every place a site, in the gorge, reached
    by driving from a road; each species there"""
    cell = info["cell"]
    types = info["propTypes"]
    names = [b["id"] for b in info["biomes"]]
    problems, report = [], {}
    if any(t not in types for t in (HOUSE,) + FAUNA):
        return ["the gorge's places: no %s among the island's prop types" %
                " nor ".join((HOUSE,) + FAUNA)], report
    decks = info.get("decks", [])
    want = pieces(types)
    mine = {(q[0], q[1], q[2], q[5]) for q in want}
    found = [p for p in props if is_mine(p, types, mine)]
    house = types.index(HOUSE)
    if len(found) != len(want) or sum(p[0] == house for p in props) != \
            sum(q[0] == house for q in want):
        problems.append("the gorge's places: %d pieces on the island, %d wanted" % (
            len(found), len(want)))
    rows, cols = np.asarray(attrs).shape
    sheet = _sheet_mask((rows, cols), cell, SHEET_MARGIN)
    gorge = names.index("gorge")

    def bad_spot(x, y):
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        f = int(attrs[j, i])
        if f & (A_ROAD | A_BRIDGE):
            return "on the track or a road"
        if sheet[j, i]:
            return "on the wall's sheet"
        if f & A_WATER:
            return "in the water"
        if any(deck_at(d, x, y) is not None for d in decks):
            return "on or under a deck"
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
        if types[p[0]] == HOUSE and p[5] not in (WALKWAY, RAIL):
            g = [height_at(h, cell, x, y) for x, y in pts]
            uneven.append(max(g) - min(g))
            if max(g) - min(g) > UNEVEN:
                problems.append("%s: the ground %.1f px uneven under it" % (
                    what, max(g) - min(g)))
    # (the animals: each one's foot and its reach round it (model units, its scale))
    reach = {"marmot": 9.0, "dipper": 14.0, "falcon": 0.0}
    count = {k: 0 for k in FAUNA}
    for p in props:
        kind = types[p[0]]
        if kind not in FAUNA:
            continue
        count[kind] += 1
        what = "%s at (%d, %d)" % (kind, p[1], p[2])
        r = reach[kind] * DRAWN * p[3] / 100.0
        for a in [None] + list(np.linspace(0, 2 * math.pi, 9)[:-1]):
            x, y = (p[1], p[2]) if a is None else (p[1] + r * math.cos(a),
                                                     p[2] + r * math.sin(a))
            fault = bad_spot(x, y)
            # (its foot on dry ground; its runs and flights round it may go over a
            # stream, never over the track, a deck nor the wall)
            if fault and (a is None or fault != "in the water"):
                problems.append("%s: %s at (%d, %d)" % (what, fault, x, y))
                break
        j = min(rows - 1, int(round(p[2] / cell)))
        i = min(cols - 1, int(round(p[1] / cell)))
        if biomes[j, i] != gorge:
            problems.append("%s: off the gorge's biome" % what)
    for kind, n in count.items():
        if not n:
            problems.append("the gorge's wildlife: no %s" % kind)
    # (the places: a site each, in the gorge, reached by driving from a road)
    by_id = {s["id"]: s for s in info["sites"]}
    reached = []
    for place in PLACES:
        site = by_id.get(place["id"])
        if not site or site.get("kind") != "place" or (site["x"], site["y"]) != \
                tuple(place["at"]):
            problems.append("the place %s: no site" % place["id"])
            continue
        j, i = int(round(site["y"] / cell)), int(round(site["x"] / cell))
        if biomes[j, i] != gorge:
            problems.append("the place %s: off the gorge's biome" % place["id"])
        fault = bad_spot(site["x"], site["y"])
        if fault:
            problems.append("the place %s: its site %s" % (place["id"], fault))
        road = _reached(h, attrs, cell, site["x"], site["y"])
        if road is None:
            problems.append("the place %s: no road reached by driving from it" %
                            place["id"])
        else:
            reached.append("%s (%d, %d)" % (place["id"], road[0], road[1]))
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
    if "--write" in sys.argv:
        # (the island as exported: the places' pieces and the animals taken out and
        # laid again in its regions' props, the sites put in island.json: no export)
        from island1_map import SEED
        types = info["propTypes"]
        for t in (HOUSE,) + FAUNA:
            if t not in types:
                types.append(t)
        drop = {types.index(t) for t in (HOUSE,) + FAUNA}
        mine = {(q[0], q[1], q[2], q[5]) for q in pieces(types)}
        props = [p for p in props if p[0] not in drop and not is_mine(p, types, mine)]
        names = [b["id"] for b in info["biomes"]]
        props = lay(props, types, heights, attrs, biomes, names, info.get("decks", []),
                    info["cell"], SEED + 3800)
        raw = json.load(open(os.path.join(base, "island.json")))
        raw["propTypes"] = types
        ids = {place["id"] for place in PLACES}
        raw["sites"] = [s for s in raw["sites"] if s["id"] not in ids] + \
            sites(heights, info["cell"])
        with open(os.path.join(base, "island.json"), "w", encoding="utf-8") as f:
            json.dump(raw, f, ensure_ascii=False, separators=(",", ":"))
        size = info["region"] * info["cell"]
        per_region = {}
        for p in props:
            key = (min(info["regionCols"] - 1, p[1] // size),
                   min(info["regionRows"] - 1, p[2] // size))
            per_region.setdefault(key, []).append(p)
        for ry in range(info["regionRows"]):
            for rx in range(info["regionCols"]):
                with open(os.path.join(base, "r%d-%d.props.json" % (rx, ry)), "w") as f:
                    json.dump(per_region.get((rx, ry), []), f, separators=(",", ":"))
        info, heights, attrs, biomes, props = load(base)
        print("written: %s" % base)
    problems, report = check(info, heights, attrs, biomes, props)
    for line in report.values():
        print(line)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
