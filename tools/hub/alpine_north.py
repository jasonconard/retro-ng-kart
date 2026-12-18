"""
The north mountain peopled (the massif north of Frost Peak, x 13 000-24 000, y < 5 500:
rock, snow and taiga, until now nearly empty): five named places off the roads, each
reached by a mountain path of its own, and three species for the notebook, with more of
the mountain's own animals in its empty corners.

The places (island.json's sites, kind `place`, `unsigned`: not a signpost's
destination, the signposts' indexes hold; `quiet`: no column of light, found by driving
round: the « LIEU » panel, the big map, the notebook's page, carnet-catalog.ts), each on
a platform levelled into the slope (PLATFORM: a disc set at its ground's median, a ring
eased into the relief round it):

- « Ermitage des Nuées », a hermitage clinging to the snowed cliff north of Frost
  Peak's road: a whitewashed stone hall with its stepped roofs and a gilded finial, its
  belfry, prayer-flag lines across its terrace, lanterns, cairns;
- « Refuge du Grand Névé », a high mountain refuge in the middle of the snowed
  massif: the island's stone chalet (its roof snowed under), prayer flags, a lantern,
  cairns, its woodpile;
- « Tour de guet des Cimes », a stone watchtower with its timber lookout on a snowed
  shoulder east of it, over the lake and the dragon's skeleton, a cairn, flags;
- « Mine du Filon gris », an abandoned mine at the foot of the rock slopes toward the
  north-east coast: its timbered mouth dug into a rock escarpment raised behind it
  (SCARP: the ground there was a gentle slope), its gallery going into the dark, rusty
  wagons on the rails running out of it, its spoil heap, a lantern by its door and
  one on a post, a shed, crates, a barrel, logs, boulders fallen at the rock's foot;
- « Bergerie des Estives », a shepherd's stone hut on the alpine pasture north-west of
  the massif, its dry-stone fold, sheep (`livestock`, the farms' own) in it, a
  lantern by the hut's door.

Each place's path (a trail, TRAIL_HALF wide, trails.py's way: a shortest path no
steeper than PATH_GRADE from the platform's edge to the nearest road or path laid
before it, its plants removed, a narrow band of ground eased under it): the refuge's
joins the hermitage's, the mine's the tower's.

The pieces: `alpinesite`, the only new prop type (hub-props.ts alpineSiteParts, one
mesh per variant: SPLIT_VARIANTS; its solids island.ts SOLID_VARIANTS), a bit of its 6th
number each: 1 the hermitage's hall, 2 its belfry, 4 a prayer-flag line (between two
poles along x), 8 the watchtower, 16 the mine's mouth in its rock (its back sunk in
the escarpment), 32 a shed, 64 a wagon on its rails (along y), 128 the shepherd's hut,
256 a dry-stone wall's section (along x), 512 a cairn, 1024 a lantern on its post (lit
at night: `bright`), 2048 the mine's spoil heap. And the
island's own types round them: `rock`, `boulder`, `pine`, `snowpine`, `log`, `crate`,
`barrel`, `livestock` (its sheep: hue 0). A prop's turn: 0 its front (+y of its model)
to the north, 90 to the west (gorge_places.py to_map).

The wildlife (wildlife.py's way: a prop each, moved in its vertex shader,
hub-wildlife.ts): `yak` (a pair grazing on the high gentle snow and rock, raising their
heads), `wolf` (two trotting one behind the other round a wide loop, in the taiga,
the snow and the rock), `eagle` (a golden eagle soaring in wide slow circles high over
the peaks; by day); and more of the mountain's own where it is empty (DENSER: ibex on
the rock, snow hares, reindeer on the snowed shelves), all in the band (BAND) only,
none on a road, a path, a circuit, round a site nor by anything built, APART from the
other animals.

Its random numbers: `np.random.default_rng(SEED + 5100 + n)` (the island's SEED; n: 0
the places' scattered rocks and trees, 1 the animals' grids, 2 their turns and
scales).

island1_map.py's export calls `lay` after the crystal waste's trails (every other road,
trail and prop laid: the plants under the platforms and along the paths removed, the
paths one trail more each), `wildlife` after wildlife.py's animals, `sites` with the
island's sites; check_island.py calls `check`.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

from trails import (BAND as EASE_BAND, CLEAR, DIG, GRADE_COST, SIDE_COST, SIDE_FREE, SOFT,
                    TRAIL_HALF, TREE_COST, _resample, _sample, _smooth, facing)

SITE = "alpinesite"
FAUNA = ("yak", "wolf", "eagle")
#: alpinesite's variants
HERMITAGE, BELFRY, FLAGS, WATCHTOWER, MINE, SHED, WAGON, FOLD, WALL, CAIRN, LANTERN, \
    SPOIL = 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048
#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40
#: The mountain biomes
MOUNTAIN = ("rock", "snow", "taiga")

#: The pieces' drawn boxes (model units: x0, x1, y0, y1) by variant (their solids:
#: island.ts SOLID_VARIANTS)
SHAPES = {
    HERMITAGE: (-15.0, 15.0, -11.0, 11.0),
    BELFRY: (-4.0, 4.0, -4.0, 4.0),
    FLAGS: (-12.0, 12.0, -0.6, 0.6),
    WATCHTOWER: (-6.5, 6.5, -6.5, 6.5),
    # (the mine's portal and the rock either side of it on the platform: the rest of
    # its rock sunk in the escarpment behind)
    MINE: (-14.0, 14.0, -2.0, 4.0),
    SHED: (-7.0, 7.0, -5.0, 5.0),
    WAGON: (-3.0, 3.0, -9.0, 9.0),
    FOLD: (-10.0, 10.0, -7.0, 7.0),
    WALL: (-9.0, 9.0, -1.2, 1.2),
    CAIRN: (-1.6, 1.6, -1.6, 1.6),
    LANTERN: (-0.6, 0.6, -0.6, 0.6),
    SPOIL: (-7.0, 7.0, -7.0, 7.0),
}

#: The places: id, name, the site's point (x, y px), the platform's radius (px), where
#: its front faces ("down": down the slope, its view; "up": its back to the rock; a
#: number: that turn, its front on the gentlest ground round it, where the kart can
#: back off to see it), its
#: pieces: (type, variant, x, y px from the point in the place's own frame (its +y its
#: front), turn from the place's, scale %)
PLACES = [
    {
        "id": "alpine-ermitage", "name": "Ermitage des Nuées", "at": (17952, 3792),
        # (its back to the drop, its front to the gentle shelf north-east of it: down
        # the slope, the kart saw only the platform's edge over it)
        "platform": 78, "face": 325,
        "pieces": [
            (SITE, HERMITAGE, 0, -8, 0, 112),
            (SITE, BELFRY, -40, -18, 0, 115),
            (SITE, FLAGS, -6, 30, 0, 100),
            (SITE, FLAGS, 34, 6, 90, 90),
            (SITE, LANTERN, -18, 22, 0, 110),
            (SITE, LANTERN, 18, 22, 0, 110),
            (SITE, CAIRN, 44, 30, 20, 100),
            (SITE, CAIRN, -46, 26, 0, 90),
            ("barrel", 0, 30, -26, 0, 90),
            ("log", 0, -30, -40, 80, 80),
        ],
    },
    {
        "id": "alpine-refuge", "name": "Refuge du Grand Névé", "at": (16080, 2976),
        "platform": 62, "face": "down",
        "pieces": [
            # (the island's stone chalet, its roof snowed under: mountain_sites.py's
            # refuges' variant)
            ("chalet", 3, 0, -6, 0, 125),
            (SITE, FLAGS, 0, 26, 0, 90),
            (SITE, LANTERN, 16, 14, 0, 105),
            (SITE, CAIRN, -30, 18, 0, 110),
            (SITE, CAIRN, 32, -22, 0, 95),
            ("log", 0, -28, -10, 90, 80),
            ("barrel", 0, 28, -2, 0, 90),
        ],
    },
    {
        "id": "alpine-tour", "name": "Tour de guet des Cimes", "at": (20656, 3776),
        "platform": 56, "face": "down",
        "pieces": [
            (SITE, WATCHTOWER, 0, 0, 0, 120),
            (SITE, FLAGS, 0, 28, 0, 85),
            (SITE, CAIRN, 26, -14, 0, 110),
            (SITE, WALL, -24, -22, 60, 90),
            (SITE, LANTERN, -14, 16, 0, 100),
            ("crate", 0, 20, 14, 30, 90),
        ],
    },
    {
        # (its front to the south, toward its path coming up from the south-west: the
        # mouth seen from the path's end; its escarpment behind it to the north, the
        # rising rock north-west of it)
        "id": "alpine-mine", "name": "Mine du Filon gris", "at": (22144, 3040),
        "platform": 72, "face": 180,
        "pieces": [
            # (its portal at the escarpment's foot, SCARP's face)
            (SITE, MINE, 0, -22, 0, 145),
            # (the rails out of its mouth, two wagons left on them, the second at the
            # spoil heap)
            (SITE, WAGON, 0, -8, 0, 100),
            (SITE, WAGON, 0, 19, 0, 100),
            (SITE, SPOIL, -30, 16, 30, 125),
            (SITE, SHED, 42, 2, 270, 105),
            (SITE, LANTERN, 14, 10, 0, 100),
            ("crate", 0, 27, -14, 15, 100),
            ("crate", 0, 33, -20, 50, 90),
            ("barrel", 0, 20, -18, 0, 100),
            ("log", 0, -30, 42, 10, 90),
            ("log", 0, -38, 46, 14, 85),
            # (fallen from the rock: at the escarpment's foot either side of the mouth)
            ("boulder", 0, -40, -24, 30, 130),
            ("rock", 0, -26, -32, 200, 120),
            ("rock", 0, 50, -24, 90, 140),
        ],
        # (the escarpment raised behind it, SCARP)
        "scarp": True,
    },
    {
        "id": "alpine-bergerie", "name": "Bergerie des Estives", "at": (13840, 2080),
        "platform": 82, "face": "down",
        "pieces": [
            (SITE, FOLD, -26, -18, 0, 110),
            # (the fold: two sections a side, a gap at its front to go in)
            (SITE, WALL, 14, -26, 0, 100),
            (SITE, WALL, 40, -26, 0, 100),
            (SITE, WALL, 54, -12, 90, 100),
            (SITE, WALL, 54, 14, 90, 100),
            (SITE, WALL, 40, 28, 0, 100),
            (SITE, WALL, 2, -12, 90, 100),
            (SITE, WALL, 2, 14, 90, 100),
            # (sheep at the hut's scale: ~a third of its walls' height, ~1.4 karts;
            # at 100 % they stood half as high as the hut)
            ("livestock", 0, 22, -10, 30, 40),
            ("livestock", 0, 36, 4, 200, 40),
            ("livestock", 0, 20, 14, 110, 37),
            ("livestock", 0, 40, -14, 300, 40),
            ("livestock", 0, 30, 18, 160, 38),
            ("livestock", 0, 44, 0, 250, 36),
            ("log", 0, -46, 8, 90, 85),
            (SITE, CAIRN, -10, 40, 0, 100),
            # (a lantern by the hut's door, lit at night as the other places')
            (SITE, LANTERN, -12, 8, 0, 105),
        ],
    },
]
#: Their paths: the place joined to the nearest road or path laid before it (in this
#: order), its end this far beyond the platform's edge (px), the search's window round
#: the place (cells), the longest path (px); the steepest step between two cells (a
#: mountain path: steeper than the island's trails, trails.py MAX_GRADE 0.4; the kart
#: climbs it, a wall only beyond 70°)
PATH_FROM = 6.0
PATH_GRADE = 0.62
WINDOW = 260
LONGEST = 4800
#: The plants and stones removed under a piece and this far round it (px); and on a
#: platform's core
NATURAL = ("pine", "snowpine", "oak", "birch", "bush", "rock", "boulder", "pebbles",
           "grass", "flowers", "fern", "deadwood", "log", "deadtree", "woodland",
           "bones")
CLEAR_AROUND = 12.0
#: The island's buildings taken away on a platform's core (mountain_sites.py's stone
#: refuge stood where the Refuge du Grand Névé's chalet goes: two roofs in each other)
REPLACED = ("chalet",)
#: The mine's escarpment (the ground behind its mouth raised into a rock face: before,
#: a gentle slope, the mine on the flat): in its place's frame (u along its side, v
#: along its front, px), its face's foot at v = FACE + COVE u² (a cove round the
#: mouth), RISE px over its platform within FACE_RUN px (a wall to the kart: steeper
#: than 70°, a cliff soft_steps.py keeps), the full height along |u| <= HALF, down to
#: nothing at HALF + TAPER; behind the face, its top held DEPTH px, then eased into the
#: ground over FADE px (the natural ground kept where higher: the rock rising
#: north-west of the mine)
SCARP = {"face": -34.0, "cove": 0.003, "rise": 46.0, "run": 12.0, "half": 72.0,
         "taper": 40.0, "depth": 60.0, "fade": 90.0}
#: ...checked: the ground 16 units behind the mine's portal this high over its door
#: at least (px)
SCARP_MIN = 30.0
#: The rocks and trees scattered round a place (from, to px off its platform's edge)
SCATTER = (10.0, 120.0)
SCATTER_COUNT = (5, 9)

#: The band of the north mountain (px: x0, y0, x1, y1) the animals keep to
BAND = (12500, 900, 24600, 5600)
#: The animals (wildlife.py's way): kind -> (grid px, keep, (scale from, to), hues).
#: A yak's withers ~1.7 karts high (its model's ~7 units at 55 %: ~5.8 px), a wolf's
#: back 0.8 (its ~4 units at 47 %), an eagle ~14 px across (bigger than life, seen
#: from the kart as the falcon)
YAKS = (620, 0.7, (52, 58), (0, 1))
WOLVES = (1000, 0.65, (45, 50), (0, 1))
EAGLES = (1500, 0.75, (48, 54), (0,))
#: ...where: the yaks on the high gentle snow and rock (this high at least, px; no
#: steeper, px per px), the wolves on gentle ground of the three biomes, the eagles
#: over the high ground (this high at least, px)
YAK_HIGH = 200.0
YAK_STEEP = 0.6
WOLF_STEEP = 0.35
PEAK_HIGH = 450.0
#: The mountain's own animals added where it is empty: kind -> (biome -> keep, grid px,
#: steepest, (scale from, to), hues, along the contour) as wildlife.py's WALKERS
DENSER = {
    "ibex": ({"rock": 0.6, "snow": 0.35}, 520, 0.8, (44, 50), (0, 1), True),
    "hare": ({"snow": 0.6, "rock": 0.2}, 460, 0.7, (34, 40), (0,), True),
    "reindeer": ({"snow": 0.5, "taiga": 0.3}, 640, 0.55, (49, 56), (0, 1), True),
}
#: Empty: fewer props than this within EMPTY_REACH px of the point
EMPTY = 10
EMPTY_REACH = 260
#: What the animals keep off (px): a road's or a path's edge, a site, anything built;
#: between two animals
ROAD_CLEAR = 40.0
SITE_CLEAR = 320.0
BUILT_CLEAR = 96.0
APART = 80.0
#: The props an animal does not mind (the plants, the stones, the small things, the
#: other animals)
SOFT_PROPS = ("pine", "snowpine", "oak", "birch", "rock", "boulder", "bush", "grass",
              "flowers", "pebbles", "deadwood", "fern", "bones", "log", "woodland",
              "deadtree", "reeds", "birds", "butterflies", "owl", "ibex", "hare",
              "reindeer", "fox", "bat", "squirrel") + FAUNA


def _frame(turn):
    a = math.radians(turn)
    return (math.cos(a), -math.sin(a)), (-math.sin(a), -math.cos(a))


def to_map(x, y, turn, scale, u, v):
    """A model point (u along its x, v along its y) of a piece at (x, y) on the map"""
    side, front = _frame(turn)
    k = DRAWN * scale / 100.0
    return (x + (side[0] * u + front[0] * v) * k, y + (side[1] * u + front[1] * v) * k)


def place_turn(h, cell, place):
    """The place's turn: its front down the slope round its point (or up it, or the
    place's own)"""
    if not isinstance(place["face"], str):
        return int(place["face"]) % 360
    x, y = place["at"]
    hs = ndimage.gaussian_filter(h, 4)
    j, i = int(round(y / cell)), int(round(x / cell))
    r = 8
    gx = (hs[j, min(i + r, hs.shape[1] - 1)] - hs[j, max(i - r, 0)]) / (2 * r)
    gy = (hs[min(j + r, hs.shape[0] - 1), i] - hs[max(j - r, 0), i]) / (2 * r)
    sign = -1 if place["face"] == "down" else 1
    return int(round(facing(sign * gx, sign * gy))) % 360


def pieces(prop_types, turns):
    """Every place's pieces: [type, x, y, scale, turn(, variant)] (`turns`: the places'
    turns, place_turn)"""
    out = []
    for place, turn in zip(PLACES, turns):
        px, py = place["at"]
        for name, variant, x, y, dturn, scale in place["pieces"]:
            mx, my = to_map(px, py, turn, 100.0 / DRAWN, x, y)
            p = [prop_types.index(name), int(round(mx)), int(round(my)), int(scale),
                 int(turn + dturn) % 360]
            if variant:
                p.append(int(variant))
            out.append(p)
    return out


def drawn(p, types):
    """An alpinesite piece's drawn box's edge points on the map"""
    x0, x1, y0, y1 = SHAPES[p[5]]
    return [to_map(p[1], p[2], p[4], p[3], u, v)
            for u in np.linspace(x0, x1, 5) for v in np.linspace(y0, y1, 4)]


#: Their light on the island's glow map (a box of its own round them all): the
#: lanterns' warm amber splash (sRGB, strength before the exposure, spread in cells
#: at scale 100: the posts' and the one hung by the mine's door), the watchtower's
#: fire in its lookout (hub-props.ts alpineWatchtower: high up, a wider, softer one);
#: the box's margin (cells)
LANTERN_LIGHT = ((255, 184, 92), 0.6, 1.7)
FIRE_LIGHT = ((255, 150, 70), 0.55, 3.2)
LIGHT_PAD = 8


def light(props, prop_types, cell, exposure, strongest):
    """The light the places' lanterns and the watchtower's fire cast round them at
    night (linear RGB, a pixel per cell, as island1_map.py's glow maps) and its box
    (cells: x, y, width, height); (None, None) without one"""
    from neon_rooftop import splash_light
    if SITE not in prop_types:
        return None, None
    kind = prop_types.index(SITE)
    lit = {LANTERN: LANTERN_LIGHT, WATCHTOWER: FIRE_LIGHT, MINE: LANTERN_LIGHT}
    spots = [(p[1], p[2], lit[p[5]][0], lit[p[5]][1], lit[p[5]][2] * p[3] / 100)
             for p in props if p[0] == kind and len(p) > 5 and p[5] in lit]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def sites(heights, cell):
    """island.json's sites of the places (after the island's own: `unsigned`, the
    signposts' indexes hold; `quiet`: no column of light, hub-markers.ts)"""
    from boost_pads import height_at
    return [{"id": place["id"], "name": place["name"], "kind": "place",
             "x": int(place["at"][0]), "y": int(place["at"][1]),
             "h": round(float(height_at(heights, cell, *place["at"])), 1),
             "unsigned": True, "quiet": True} for place in PLACES]


def _platform(fin, cell, x, y, radius):
    """The ground round (x, y) levelled: a disc of `radius` px set at its median, a
    ring of as much again eased into the relief (never the water, a road nor a
    circuit). Its height (px)"""
    h = fin["h"]
    rows, cols = h.shape
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    reach = int(2 * radius / cell) + 2
    j0, j1 = max(0, int(y / cell) - reach), min(rows, int(y / cell) + reach + 1)
    i0, i1 = max(0, int(x / cell) - reach), min(cols, int(x / cell) + reach + 1)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    d = np.hypot(ii * cell - x, jj * cell - y)
    sub = h[j0:j1, i0:i1]
    core = d <= radius
    target = float(np.median(sub[core]))
    w = np.clip((2 * radius - d) / radius, 0, 1)
    w = w * w * (3 - 2 * w)
    w[hard[j0:j1, i0:i1]] = 0
    sub += w * (target - sub)
    return target


def _scarp(fin, cell, x, y, turn, level):
    """The escarpment raised behind the place at (x, y) (its turn, its platform's
    height `level`): SCARP. The points raised"""
    h = fin["h"]
    rows, cols = h.shape
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    s = SCARP
    reach = s["half"] + s["taper"] + s["depth"] + s["fade"] + abs(s["face"])
    j0, j1 = max(0, int((y - reach) / cell)), min(rows, int((y + reach) / cell) + 2)
    i0, i1 = max(0, int((x - reach) / cell)), min(cols, int((x + reach) / cell) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    dx, dy = ii * cell - x, jj * cell - y
    side, front = _frame(turn)
    u = dx * side[0] + dy * side[1]
    v = dx * front[0] + dy * front[1]
    foot = s["face"] + s["cove"] * u * u
    behind = foot - v
    up = np.clip(behind / s["run"], 0, 1)
    up = up * up * (3 - 2 * up)
    wide = np.clip((s["half"] + s["taper"] - np.abs(u)) / s["taper"], 0, 1)
    wide = wide * wide * (3 - 2 * wide)
    back = np.clip(1 - (behind - s["run"] - s["depth"]) / s["fade"], 0, 1)
    want = level + s["rise"] * up * wide * back
    sub = h[j0:j1, i0:i1]
    raise_ = (want > sub) & ~hard[j0:j1, i0:i1]
    sub[raise_] = want[raise_]
    return int(raise_.sum())


def _graph(hc, ok, extra, cell):
    """The window's cells as an undirected graph (trails.py's, PATH_GRADE the steepest
    move)"""
    rows, cols = hc.shape
    idx = np.arange(rows * cols).reshape(rows, cols)
    a_all, b_all, w_all = [], [], []
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
        ja, jb = slice(0, rows - dj), slice(dj, rows)
        if di >= 0:
            ia, ib = slice(0, cols - di), slice(di, cols)
        else:
            ia, ib = slice(-di, cols), slice(0, cols + di)
        d = math.hypot(dj, di) * cell
        grade = np.abs(hc[jb, ib] - hc[ja, ia]) / d
        valid = ok[ja, ia] & ok[jb, ib] & (grade <= PATH_GRADE)
        w = d * (1 + GRADE_COST * grade + 0.5 * (extra[ja, ia] + extra[jb, ib]))
        a_all.append(idx[ja, ia][valid])
        b_all.append(idx[jb, ib][valid])
        w_all.append(w[valid])
    a, b, w = np.concatenate(a_all), np.concatenate(b_all), np.concatenate(w_all)
    return coo_matrix((w, (a, b)), shape=(rows * cols, rows * cols)).tocsr()


def _path(fin, cell, props, prop_types, start, radius, joined):
    """A path from the platform round `start` (px) to the nearest road or path of
    `joined` (cells): its cells (column, row) from the road to the place, or None"""
    h = fin["h"]
    rows, cols = h.shape
    x, y = start[0] / cell, start[1] / cell
    j0, j1 = max(0, int(y) - WINDOW), min(rows, int(y) + WINDOW + 1)
    i0, i1 = max(0, int(x) - WINDOW), min(cols, int(x) + WINDOW + 1)
    road = (fin["road"] & ~fin["bridge"] & ~fin["circuit"]) | joined
    hard = fin["water"] | fin["lava"] | fin["bridge"] | \
        ndimage.binary_dilation(fin["circuit"], iterations=3)
    # (the built props walked round, the plants gone through at a cost)
    trees = np.zeros((rows, cols), bool)
    soft = {prop_types.index(t) for t in SOFT if t in prop_types}
    free_types = {prop_types.index(t) for t in SOFT_PROPS + ("birds", "butterflies")
                  if t in prop_types}
    for p in props:
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if not (j0 <= j < j1 and i0 <= i < i1):
            continue
        if p[0] in soft:
            trees[j, i] = True
        elif p[0] not in free_types:
            r = max(1, int(round(10 * p[3] / 100 / cell)))
            hard[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1] = True
    gy, gx = np.gradient(h, cell)
    side = np.hypot(gx, gy)
    extra = SIDE_COST * np.maximum(side - SIDE_FREE, 0) + TREE_COST * trees
    free = ~hard | road
    ok = free[j0:j1, i0:i1]
    crop_road = road[j0:j1, i0:i1]
    if not crop_road.any():
        return None
    jj, ii = np.mgrid[j0:j1, i0:i1]
    dist = np.hypot(jj - y, ii - x) * cell
    ring = (dist >= radius - 4) & (dist <= radius + PATH_FROM) & ok & ~crop_road
    if not ring.any():
        return None
    graph = _graph(h[j0:j1, i0:i1], ok, extra[j0:j1, i0:i1], cell)
    cost, pred, _ = dijkstra(graph, directed=False, indices=np.flatnonzero(ring),
                             min_only=True, return_predecessors=True)
    cost = cost.reshape(ok.shape)
    reached = crop_road & np.isfinite(cost)
    if not reached.any():
        return None
    node = int(np.argmin(np.where(reached, cost, np.inf)))
    cells = []
    while node >= 0:
        cells.append((node % ok.shape[1] + i0, node // ok.shape[1] + j0))
        node = pred[node]
    path = np.array(cells, float)
    if np.hypot(*np.diff(path, axis=0).T).sum() * cell > LONGEST:
        return None
    sj, si = int(path[0, 1]), int(path[0, 0])
    if fin["road"][sj, si]:
        # (its start on the road's centreline)
        path = np.vstack([[fin["road_x"][sj, si], fin["road_y"][sj, si]], path])
    return _resample(_smooth(_resample(path, 0.5), free), 0.5)


def _ease(fin, path):
    """The ground eased toward the path's smoothed profile in a narrow band (trails.py)"""
    h = fin["h"]
    rows, cols = h.shape
    no_touch = fin["water"] | fin["road"] | fin["bridge"] | fin["lava"] | fin["circuit"]
    prof = ndimage.gaussian_filter1d(_sample(h, path[:, 0], path[:, 1]), 6, mode="nearest")
    j0, j1 = max(0, int(path[:, 1].min()) - 3), min(rows, int(path[:, 1].max()) + 4)
    i0, i1 = max(0, int(path[:, 0].min()) - 3), min(cols, int(path[:, 0].max()) + 4)
    mask = np.ones((j1 - j0, i1 - i0), bool)
    idx = np.full(mask.shape, -1, np.int64)
    pj = np.clip(np.round(path[:, 1]).astype(int) - j0, 0, mask.shape[0] - 1)
    pi = np.clip(np.round(path[:, 0]).astype(int) - i0, 0, mask.shape[1] - 1)
    mask[pj, pi] = False
    idx[pj, pi] = np.arange(len(path))
    _, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
    near = idx[iy, ix]
    jj, ii = np.mgrid[j0:j1, i0:i1]
    d = np.hypot(ii - path[near, 0], jj - path[near, 1])
    wgt = np.clip((EASE_BAND[1] - d) / (EASE_BAND[1] - EASE_BAND[0]), 0, 1)
    wgt[no_touch[j0:j1, i0:i1]] = 0
    sub = h[j0:j1, i0:i1]
    sub += wgt * np.clip(prof[near] - sub, -DIG, DIG)


def _off_path(props, prop_types, segs):
    """The props kept: the plants and small things along the paths (segments px)
    removed"""
    if not len(segs):
        return props, 0
    soft = {prop_types.index(t): r for t, r in SOFT.items() if t in prop_types}
    ax, ay, bx, by = segs.T
    dx, dy = bx - ax, by - ay
    lo = np.minimum(segs[:, [0, 1]], segs[:, [2, 3]]).min(axis=0) - 80
    hi = np.maximum(segs[:, [0, 1]], segs[:, [2, 3]]).max(axis=0) + 80
    kept, removed = [], 0
    for p in props:
        r = soft.get(p[0])
        if r is None or not (lo[0] <= p[1] <= hi[0] and lo[1] <= p[2] <= hi[1]):
            kept.append(p)
            continue
        reach = TRAIL_HALF + CLEAR + r * DRAWN * p[3] / 100
        tt = np.clip(((p[1] - ax) * dx + (p[2] - ay) * dy) /
                     np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
        if np.min(np.hypot(ax + dx * tt - p[1], ay + dy * tt - p[2])) < reach:
            removed += 1
            continue
        kept.append(p)
    return kept, removed


def lay(fin, names, props, prop_types, cell, seed):
    """The places on their platforms and their paths: (the props (the plants under the
    pieces and along the paths removed, the pieces and the rocks and trees round them
    added), the paths (map px polylines, from their road to the place)). fin's heights
    levelled under the platforms, eased under the paths"""
    if SITE not in prop_types:
        return props, []
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    snow = fin["biome"] == names.index("snow")
    # The places' turns (down the slope as it was), their platforms (their ground
    # set), then the pieces on them
    turns = [place_turn(h, cell, place) for place in PLACES]
    levels = [_platform(fin, cell, *place["at"], place["platform"]) for place in PLACES]
    # (the mine's escarpment behind it, on its platform's back)
    scarps = ["%s %d points" % (place["id"], _scarp(fin, cell, *place["at"], turn, level))
              for place, turn, level in zip(PLACES, turns, levels) if place.get("scarp")]
    new = pieces(prop_types, turns)
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    replaced = {prop_types.index(t) for t in REPLACED if t in prop_types}
    spots = []
    site = prop_types.index(SITE)
    for q in new:
        if q[0] == site:
            spots += drawn(q, prop_types)
        else:
            spots.append((q[1], q[2]))
    spots = np.asarray(spots, float)
    cores = np.asarray([place["at"] for place in PLACES], float)
    radii = np.asarray([place["platform"] for place in PLACES], float)

    def cleared(p):
        if p[0] in replaced:
            return bool(np.any(np.hypot(cores[:, 0] - p[1], cores[:, 1] - p[2]) < radii))
        if p[0] not in natural:
            return False
        if np.any(np.hypot(cores[:, 0] - p[1], cores[:, 1] - p[2]) < radii):
            return True
        near = np.abs(spots[:, 0] - p[1]) + np.abs(spots[:, 1] - p[2]) < 80
        return bool(near.any()) and np.min(np.hypot(
            spots[near, 0] - p[1], spots[near, 1] - p[2])) < CLEAR_AROUND
    kept = [p for p in props if not cleared(p)]
    removed = len(props) - len(kept)
    kept += new
    # The rocks and trees round each place, off its platform
    extra = []
    for place in PLACES:
        x, y = place["at"]
        for _ in range(int(rng.integers(SCATTER_COUNT[0], SCATTER_COUNT[1] + 1))):
            a = rng.uniform(0, 2 * math.pi)
            d = place["platform"] + rng.uniform(*SCATTER)
            tx, ty = x + math.cos(a) * d, y + math.sin(a) * d
            j, i = int(round(ty / cell)), int(round(tx / cell))
            kind = int(rng.integers(4))
            turn, scale = rng.uniform(0, 360), rng.uniform(70, 125)
            if not (0 <= j < rows and 0 <= i < cols) or fin["water"][j, i] or \
                    fin["road"][j, i]:
                continue
            name = ("snowpine" if snow[j, i] else "pine") if kind < 2 else \
                ("rock", "boulder")[kind - 2]
            extra.append([prop_types.index(name), int(round(tx)), int(round(ty)),
                          int(round(scale)), int(round(turn)) % 360])
    kept += extra
    # Their paths, each to the nearest road or path laid before it
    joined = np.zeros((rows, cols), bool)
    paths, report = [], []
    for place in PLACES:
        path = _path(fin, cell, kept, prop_types, place["at"], place["platform"], joined)
        if path is None:
            report.append("%s: no path" % place["id"])
            continue
        _ease(fin, path)
        pj = np.clip(np.round(path[:, 1]).astype(int), 0, rows - 1)
        pi = np.clip(np.round(path[:, 0]).astype(int), 0, cols - 1)
        joined[pj, pi] = True
        length = np.hypot(*np.diff(path, axis=0).T).sum() * cell
        paths.append(path)
        report.append("%s from (%d, %d) %d px" % (place["id"], path[0, 0] * cell,
                                                   path[0, 1] * cell, length))
    segs = np.concatenate([np.hstack([p[:-1], p[1:]]) for p in paths]) * cell \
        if paths else np.zeros((0, 4))
    kept, along = _off_path(kept, prop_types, segs)
    print("north mountain places: %d places (platforms at %s px), %d pieces, %d rocks "
          "and trees round them, %d plants removed under them, %d along their paths; "
          "paths: %s; escarpments raised: %s" % (
              len(PLACES), ", ".join("%d" % v for v in levels), len(new), len(extra),
              removed, along, "; ".join(report), ", ".join(scarps) or "none"))
    return kept, [[[int(round(x * cell)), int(round(y * cell))]
                   for x, y in _resample(p, 4.0)] for p in paths]


def wildlife(fin, names, props, prop_types, cell, roads, road_halves, sites, seed):
    """The north mountain's animals: [type, x, y, scale, turn, hue] (`props`: the
    island's others, read: what they keep off, the empty corners; `roads`: every road
    and path, map px, `road_halves` their half widths)"""
    from wildlife import _road_mask
    if any(t not in prop_types for t in FAUNA):
        return []
    rng = np.random.default_rng(seed)
    turns = np.random.default_rng(seed + 1)
    biome = fin["biome"]
    h = fin["h"]
    rows, cols = biome.shape
    is_biome = {n: biome == k for k, n in enumerate(names)}
    mountain = np.any([is_biome[n] for n in MOUNTAIN], axis=0)
    band = np.zeros((rows, cols), bool)
    x0, y0, x1, y1 = BAND
    band[y0 // cell:y1 // cell, x0 // cell:x1 // cell] = True
    wet = fin["water"] | fin["lava"]
    off = _road_mask((rows, cols), roads, road_halves, cell, ROAD_CLEAR)
    off |= ndimage.binary_dilation(fin["road"] | fin["bridge"], iterations=2)
    off |= ndimage.binary_dilation(fin["circuit"], iterations=3)
    if "hole" in fin:
        off |= fin["hole"]
    far = np.ones((rows, cols), bool)
    for s in sites:
        far[min(rows - 1, int(round(s["y"] / cell))),
            min(cols - 1, int(round(s["x"] / cell)))] = False
    off |= ndimage.distance_transform_edt(far) * cell < SITE_CLEAR
    soft = {prop_types.index(t) for t in SOFT_PROPS if t in prop_types}
    built = np.zeros((rows, cols), bool)
    count = np.zeros((rows, cols))
    animals = {prop_types.index(t) for t in ("ibex", "hare", "reindeer", "fox", "owl",
                                             "bat", "squirrel") + FAUNA
               if t in prop_types}
    placed = []
    for p in props:
        j = min(rows - 1, max(0, int(round(p[2] / cell))))
        i = min(cols - 1, max(0, int(round(p[1] / cell))))
        if p[0] in animals:
            placed.append((p[1], p[2]))
        if p[0] not in soft:
            built[j, i] = True
        count[j, i] += 1
    off |= ndimage.distance_transform_edt(~built) * cell < BUILT_CLEAR
    k = 2 * int(EMPTY_REACH / cell) + 1
    empty = ndimage.uniform_filter(count, k, mode="constant") * k * k < EMPTY
    gy, gx = np.gradient(h)
    slope = ndimage.maximum_filter(np.hypot(gx, gy) / cell, size=3)
    land = band & mountain & ~wet & ~off
    out = []
    counts = {}

    def scatter(kind, spacing, keep, where, scales, hues, along=False):
        """One at most per square of a jittered grid over the band, where `where`
        holds (`keep`: a probability, or one per cell)"""
        gxs, gys = np.meshgrid(np.arange(x0 + spacing / 2, x1, spacing),
                               np.arange(y0 + spacing / 2, y1, spacing))
        x = np.floor(gxs + rng.uniform(-0.5, 0.5, gxs.shape) * spacing).ravel()
        y = np.floor(gys + rng.uniform(-0.5, 0.5, gys.shape) * spacing).ravel()
        roll = rng.uniform(0, 1, x.shape)
        j = np.clip(np.round(y / cell).astype(int), 0, rows - 1)
        i = np.clip(np.round(x / cell).astype(int), 0, cols - 1)
        p_keep = keep[j, i] if isinstance(keep, np.ndarray) else keep
        for n in np.nonzero(where[j, i] & (roll < p_keep))[0]:
            if placed and np.min(np.hypot(*(np.asarray(placed) - [x[n], y[n]]).T)) < APART:
                continue
            placed.append((x[n], y[n]))
            scale = scales[0] + (scales[1] - scales[0]) * turns.uniform()
            turn = int(turns.integers(0, 360))
            if along:
                gxx, gyy = gx[j[n], i[n]], gy[j[n], i[n]]
                if math.hypot(gxx, gyy) > 1e-6:
                    turn = int(round(math.degrees(math.atan2(-gxx, -gyy)) +
                                     180 * (turn % 2))) % 360
            out.append([prop_types.index(kind), int(x[n]), int(y[n]),
                        int(round(scale)), turn, int(hues[turns.integers(len(hues))])])
            counts[kind] = counts.get(kind, 0) + 1

    high = is_biome["snow"] | is_biome["rock"]
    spacing, keep, scales, hues = YAKS
    scatter("yak", spacing, keep, land & high & (h > YAK_HIGH) & (slope < YAK_STEEP),
            scales, hues, along=True)
    spacing, keep, scales, hues = WOLVES
    scatter("wolf", spacing, keep, land & (slope < WOLF_STEEP), scales, hues)
    spacing, keep, scales, hues = EAGLES
    scatter("eagle", spacing, keep, band & mountain & ~wet & ~off & (h > PEAK_HIGH),
            scales, hues)
    for kind, (by_biome, spacing, steep, scales, hues, along) in DENSER.items():
        keep = np.zeros((rows, cols))
        for n, v in by_biome.items():
            keep[is_biome[n]] = v
        scatter(kind, spacing, keep, land & empty & (slope < steep), scales, hues,
                along=along)
    print("north mountain wildlife: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out


def check(info, h, attrs, biomes, props):
    """An exported island's north mountain places and animals: (problems, report).
    Every place a site with its pieces near it; no piece nor animal on a road or in
    the water; the buildings on level ground; every place reached by a path; each
    species there"""
    from boost_pads import height_at
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if any(t not in types for t in (SITE,) + FAUNA):
        return ["the north mountain: no %s among the island's prop types" %
                " nor ".join((SITE,) + FAUNA)], report
    rows, cols = np.asarray(attrs).shape
    site = types.index(SITE)

    def flag(x, y):
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        return int(attrs[j, i])

    found = [p for p in props if p[0] == site]
    by_id = {s["id"]: s for s in info["sites"]}
    uneven = []
    for place in PLACES:
        s = by_id.get(place["id"])
        if not s or s.get("kind") != "place" or (s["x"], s["y"]) != tuple(place["at"]):
            problems.append("the place %s: no site" % place["id"])
        x, y = place["at"]
        mine = [p for p in found if math.hypot(p[1] - x, p[2] - y) < 2 * place["platform"]]
        want = sum(1 for q in place["pieces"] if q[0] == SITE)
        if len(mine) != want:
            problems.append("the place %s: %d pieces, %d wanted" % (place["id"],
                                                                    len(mine), want))
        for p in mine:
            pts = drawn(p, types)
            if any(flag(px, py) & (A_WATER | A_ROAD | A_BRIDGE) for px, py in pts):
                problems.append("%s %d at (%d, %d): on a road or in the water" % (
                    SITE, p[5], p[1], p[2]))
            if p[5] not in (FLAGS, LANTERN, CAIRN, SPOIL):
                g = [height_at(h, cell, px, py) for px, py in pts]
                uneven.append(max(g) - min(g))
                if max(g) - min(g) > 14:
                    problems.append("%s %d at (%d, %d): the ground %.1f px uneven" % (
                        SITE, p[5], p[1], p[2], max(g) - min(g)))
    # (the mine's mouth in its rock: the escarpment standing behind it)
    for place in PLACES:
        if not place.get("scarp"):
            continue
        x, y = place["at"]
        for p in found:
            if p[5] != MINE or math.hypot(p[1] - x, p[2] - y) > place["platform"]:
                continue
            base = height_at(h, cell, p[1], p[2])
            rise = min(height_at(h, cell, *to_map(p[1], p[2], p[4], p[3], u, -16))
                       for u in (-6, 0, 6)) - base
            report["mine's rock"] = "%.0f px over its door" % rise
            if rise < SCARP_MIN:
                problems.append("%s %d at (%d, %d): its rock %.0f px over its door (%d "
                                "wanted)" % (SITE, p[5], p[1], p[2], rise, SCARP_MIN))
    # (a path's ribbon reaching each platform)
    roads = info.get("roads", [])
    styles = info.get("roadStyles", [])
    for place in PLACES:
        x, y = place["at"]
        near = min((math.hypot(px - x, py - y) for r, st in zip(roads, styles)
                    if st == "trail" for px, py in r), default=1e9)
        if near > place["platform"] + 30:
            problems.append("the place %s: no path reaching it (nearest %d px)" % (
                place["id"], near))
    count = {k: 0 for k in FAUNA}
    for p in props:
        kind = types[p[0]]
        if kind in count:
            count[kind] += 1
            if flag(p[1], p[2]) & (A_WATER | A_ROAD | A_BRIDGE):
                problems.append("%s at (%d, %d): on a road or in the water" % (
                    kind, p[1], p[2]))
    for kind, n in count.items():
        if not n:
            problems.append("the north mountain: no %s" % kind)
    report["north"] = "%d places, %d pieces (the ground %.1f px uneven at most under " \
        "one); animals: %s" % (len(PLACES), len(found), max(uneven) if uneven else 0,
                               ", ".join("%s %d" % kv for kv in count.items()))
    return problems, report
