"""
The north-west heights peopled (the western half of the north's mountain band, x
4 000-13 000, y < 5 500: the sakura hills' northern slopes, the taiga, the rock and
snow round Valhalla's crater; its eastern half: alpine_north.py): four named places
where it was the emptiest (the squares of 512 px with the fewest props, off the
circuits, the roads, the water and the crater), each reached by a path of its own, a
new species for the notebook, cherry groves in the sakura hills' emptiest squares
(`groves`), and more of the band's own animals in its empty corners.

The places (island.json's sites, kind `place`, `unsigned`, `quiet`: as
alpine_north.py's, found by driving round: the « LIEU » panel, the big map, the
notebook's page, carnet-catalog.ts), each on a platform levelled into the slope
(alpine_north.py's _platform), each facing the way its path comes in:

- « Sanctuaire du Renard blanc », a mountain fox shrine on the sakura hills north of
  the road: its hall raised on vermilion posts (crossed boards and logs on its bark
  roof, the twisted rope over its door), two white foxes on their pedestals, the
  purification fountain, the wishes' rack, stone lanterns lit at night, and its path
  climbing under a row of vermilion torii (Dojo Sakura's own, `dojohall` 32: TORII);
- « Sémaphore de la Crête », a semaphore on the sakura crest east of it: its tall mast,
  its ladder and railed platform, its regulator beam and arms; the keeper's stone
  cottage (`chalet` 2), a cairn;
- « Scierie des Grands Pins », a woodcutters' camp in a clearing of the taiga: the
  sawmill (an open shed, its circular saw, a log on its carriage, sawdust, planks), log
  piles, the woodcutter's stump and sawhorse, the log cabin (`chalet` 0), a lantern,
  crates and barrels, stumps where the pines were cut (`log`, `deadwood`);
- « Sources chaudes des Macaques », hot springs in the rock above Valhalla's crater,
  by the snow: terraced pools in raised basins of dressed stone (their rims at the
  kart's eye, their turquoise water seen over them), the upper one on its plinth
  spilling into the pool below it, steam rising off their water by day and by night
  (Gorge rouage's `gorgesteam`, its variants of theirs: STEAM), the bathhouse (its
  indigo curtain, its paper lantern), a bamboo fence, stone lanterns, and snow
  macaques at the pools (`macaque`: one bathing, two on the rim's sitting stone).

Each place's path: alpine_north.py's (a shortest path no steeper than its PATH_GRADE
from the platform's edge to the nearest road or path laid before it, its plants
removed, a narrow band of ground eased under it).

The pieces: `highsite`, the only new prop type (hub-props.ts highSiteParts, one mesh
per variant: SPLIT_VARIANTS; its solids island.ts SOLID_VARIANTS), a bit of its 6th
number each: 1 the shrine's hall, 2 its fountain, 4 a white fox on its pedestal, 8 the
wishes' rack (along x), 16 a hot spring's pool (its raised basin, hub-props.ts
HIGH_SITE.pool), 32 the bathhouse, 64 the sawmill (along x), 128 a log pile (along
x), 256 the woodcutter's stump and sawhorse, 512 the semaphore, 1024 the hot springs'
upper basin on its plinth (HIGH_SITE.terrace, its spill at its front). And the
island's own types: `dojohall` 32 (a torii), `dojowall` 2 (a stone lantern, lit) and 4
(a bamboo fence), `chalet`, `alpinesite` (512 a cairn, 1024 a lantern on its post),
`gorgesteam` (512 a pool's steam, 1024 the upper basin's), `log`, `deadwood`,
`crate`, `barrel`, `rock`, `boulder`, `pine`, `snowpine`, `sakura`. A prop's turn: as
alpine_north.py's (to_map).

The wildlife (wildlife.py's way, hub-wildlife.ts): `macaque` (a group of three round
each pool: the prop at the pool's middle, its turn the pool's, its scale MACAQUE_SCALE
of the pool's so that the two on the rim sit on its sitting stone: hub-wildlife.ts
MACAQUE_RING, MACAQUE_SEAT); and where the band is empty (DENSER, BAND, off the roads, the paths,
the circuits, the sites and anything built, APART from the other animals): foxes on
the sakura hills, reindeer in the taiga, hares, ibex on the rock, wolves, yaks on the
high rock and snow, an eagle over the peaks, owls on the taiga's pines.

Its random numbers: `np.random.default_rng(SEED + 5500 + n)` (n: 0 the scattered
rocks, trees and stumps round the places, 1 the animals' grids, 2 their turns and
scales, 3 the owls' pines, 4 the sakura groves).

island1_map.py's export calls `lay` right after alpine_north.py's (after the
crossroads' signposts: every other site, road, trail, post and prop stays where it
was), `wildlife` after alpine_north.py's, `sites` with the island's sites;
check_island.py calls `check`.
"""

import math

import numpy as np
from scipy import ndimage

from alpine_north import (_ease, _off_path, _path, _platform, place_turn, to_map,
                          DRAWN, NATURAL)
from trails import TRAIL_HALF, _resample, facing

SITE = "highsite"
FAUNA = ("macaque",)
#: highsite's variants
SHRINE, FOUNTAIN, FOX, WISHES, POOL, BATHHOUSE, SAWMILL, LOGPILE, CHOPPING, \
    SEMAPHORE, TERRACE = 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024
#: The island's types used as pieces, their variants (dojohall: Dojo Sakura's
#: buildings, a torii its 32, its feet ±26 units along x; dojowall: its small pieces)
TORII, TORO, BAMBOO = ("dojohall", 32), ("dojowall", 2), ("dojowall", 4)
CAIRN, LANTERN = ("alpinesite", 512), ("alpinesite", 1024)
#: The steam over a pool's water and over the upper basin's (Gorge rouage's type,
#: hub-props.ts GORGE_STEAM pool, terrace: placed as their basin)
STEAM = {POOL: ("gorgesteam", 512), TERRACE: ("gorgesteam", 1024)}
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40

#: The pieces' drawn boxes (model units: x0, x1, y0, y1) by variant (their solids:
#: island.ts SOLID_VARIANTS)
SHAPES = {
    SHRINE: (-9.0, 9.0, -7.0, 10.5),
    FOUNTAIN: (-4.0, 4.0, -2.8, 2.8),
    FOX: (-1.7, 1.7, -1.7, 1.7),
    WISHES: (-4.4, 4.4, -0.8, 0.8),
    POOL: (-12.0, 14.0, -10.0, 10.0),
    BATHHOUSE: (-8.0, 8.0, -5.5, 5.5),
    SAWMILL: (-12.5, 12.5, -6.0, 6.0),
    LOGPILE: (-6.8, 6.8, -3.2, 3.2),
    CHOPPING: (-3.4, 3.4, -2.0, 2.0),
    SEMAPHORE: (-3.8, 3.8, -3.8, 3.8),
    TERRACE: (-9.5, 13.0, -7.5, 9.5),
}
#: The pieces left out of the level ground's check (small, on their own feet)
LOOSE = (FOX, WISHES, CHOPPING)

#: The places: id, name, the site's point (x, y px), the platform's radius (px), its
#: pieces: (type, variant, x, y px from the point in the place's own frame (its +y its
#: front: toward where its path comes in), turn from the place's, scale %)
PLACES = [
    {
        "id": "hw-sanctuaire", "name": "Sanctuaire du Renard blanc",
        "at": (6950, 2500), "platform": 66,
        "pieces": [
            (SITE, SHRINE, 0, -18, 0, 170),
            (SITE, FOX, -16, 18, 90, 130),
            (SITE, FOX, 16, 18, 270, 130),
            (SITE, FOUNTAIN, -40, -4, 90, 120),
            (SITE, WISHES, 38, -10, 270, 120),
            # (the stone lanterns framing the foxes, not in front of them)
            (TORO[0], TORO[1], -30, 34, 0, 60),
            (TORO[0], TORO[1], 30, 34, 0, 60),
            (TORO[0], TORO[1], -34, -36, 0, 60),
            (TORO[0], TORO[1], 34, -36, 0, 60),
            (TORII[0], TORII[1], 0, 50, 0, 48),
        ],
    },
    {
        "id": "hw-semaphore", "name": "Sémaphore de la Crête",
        "at": (7728, 3264), "platform": 52,
        "pieces": [
            (SITE, SEMAPHORE, 4, -6, 0, 140),
            ("chalet", 2, -26, -16, 0, 80),
            (CAIRN[0], CAIRN[1], 26, 18, 0, 110),
            (LANTERN[0], LANTERN[1], -10, 16, 0, 100),
            ("crate", 0, 22, -20, 20, 65),
            ("barrel", 0, 28, -10, 0, 55),
        ],
    },
    {
        "id": "hw-scierie", "name": "Scierie des Grands Pins",
        "at": (10000, 2450), "platform": 80,
        "pieces": [
            (SITE, SAWMILL, -4, -18, 0, 115),
            (SITE, LOGPILE, -46, 10, 80, 100),
            (SITE, LOGPILE, -34, 34, 100, 90),
            (SITE, CHOPPING, 26, 26, 30, 110),
            ("chalet", 0, 44, -30, 270, 90),
            (LANTERN[0], LANTERN[1], 14, 12, 0, 100),
            ("crate", 0, 34, 6, 15, 65),
            ("barrel", 0, 40, 14, 0, 55),
            ("log", 0, 6, 40, 80, 90),
            ("log", 0, -10, 46, 95, 85),
        ],
    },
    {
        "id": "hw-onsen", "name": "Sources chaudes des Macaques",
        "at": (12530, 2880), "platform": 74,
        "pieces": [
            # (in terraces: the upper basin on its plinth at the back, spilling into
            # the pool in front of it, the second pool lower on its right; the
            # macaques at the pools, the steam over all three)
            (SITE, TERRACE, -12, -14, 0, 115),
            (SITE, POOL, -12, 18, 180, 110),
            (SITE, POOL, 30, 12, 20, 105),
            (SITE, BATHHOUSE, 22, -42, 0, 110),
            (BAMBOO[0], BAMBOO[1], 50, -12, 70, 100),
            (BAMBOO[0], BAMBOO[1], -48, -20, 110, 100),
            (TORO[0], TORO[1], -46, 26, 0, 65),
            # (off the way in: on it, it hid the bathhouse)
            (TORO[0], TORO[1], 44, 44, 0, 65),
            (LANTERN[0], LANTERN[1], 4, -34, 0, 100),
        ],
    },
]
#: The macaques' group at each pool (hub-wildlife.ts MACAQUE_SCALE, MACAQUE_RING: their
#: rim's sitting stone this share of the pool's scale; ~6 px high at a pool's 110 %,
#: before 0.55: ~3.5 px, lost from the kart)
MACAQUE_SCALE = 0.8
#: The torii along the shrine's path (from its platform's edge toward the road): one
#: every TORII_EVERY px from TORII_FROM, TORII_MOST at most, none within TORII_ROAD px
#: of the road; their scale: their feet (±26 units) TORII_CLEAR px off the path's edge
TORII_FROM = 34.0
TORII_EVERY = 46.0
TORII_MOST = 9
TORII_ROAD = 60.0
TORII_CLEAR = 6.0
#: The plants and stones removed this far round a piece (px)
CLEAR_AROUND = 12.0
#: The trees, rocks and stumps scattered round a place (from, to px off its platform's
#: edge), how many
SCATTER = (8.0, 130.0)
SCATTER_COUNT = (8, 12)
#: ...by biome: the kinds drawn from
SCATTER_KINDS = {
    "sakura": ("sakura", "sakura", "sakura", "rock", "bush"),
    "taiga": ("pine", "pine", "log", "deadwood", "rock"),
    "rock": ("rock", "boulder", "pine", "rock"),
    "snow": ("snowpine", "rock", "boulder", "snowpine"),
}

#: The sakura groves added where the hills are the emptiest: in each GROVE_SQUARE px
#: square of the band mostly sakura with fewer than GROVE_EMPTY trees, rocks and
#: things, one grove of GROVE_TREES cherry trees (and a rock or two) within GROVE_REACH
#: px of a point, none on ground steeper than GROVE_STEEP, nearer than GROVE_CLEAR px to
#: a road or a path, nor GROVE_SITE px to a site
GROVE_SQUARE = 512
GROVE_EMPTY = 14
GROVE_TREES = (3, 6)
GROVE_REACH = 90.0
GROVE_STEEP = 0.5
GROVE_CLEAR = 40.0
GROVE_SITE = 260.0
#: The band (px: x0, y0, x1, y1) the animals keep to, the biomes they live in
BAND = (3800, 1400, 13000, 5600)
LIVED = ("sakura", "taiga", "rock", "snow")
#: The animals added where the band is empty: kind -> (biome -> keep, grid px,
#: steepest (px per px), (scale from, to), hues, along the contour), as alpine_north.py
#: DENSER (the same scales as wildlife.py's and alpine_north.py's)
DENSER = {
    "fox": ({"sakura": 0.55, "taiga": 0.2}, 620, 0.3, (37, 43), (0,), True),
    "reindeer": ({"taiga": 0.6, "snow": 0.4}, 520, 0.5, (49, 56), (0, 1), True),
    "hare": ({"sakura": 0.15, "taiga": 0.2, "rock": 0.35, "snow": 0.6}, 540, 0.7,
             (34, 40), (0,), True),
    "ibex": ({"rock": 0.7, "snow": 0.35}, 460, 0.8, (44, 50), (0, 1), True),
}
#: The north mountain's own (alpine_north.py's grids): wolves in the taiga and the
#: rock, yaks on the high gentle rock and snow (this high at least, px), an eagle over
#: the peaks (this high at least)
WOLVES = (1200, 0.6, (45, 50), (0, 1), 0.35)
YAKS = (700, 0.7, (52, 58), (0, 1), 0.6)
YAK_HIGH = 200.0
EAGLES = (1600, 0.8, (48, 54), (0,))
PEAK_HIGH = 260.0
#: The owls: on the taiga's pines (at their place, scale and turn), one per square of
#: this size at most, kept so often (wildlife.py RIDERS)
OWLS = (900, 0.5, (0, 1), (85, 135))
#: Empty: fewer trees, rocks and things than this within EMPTY_REACH px of the point
#: (the grass, the flowers and the like not counted)
EMPTY = 40
EMPTY_REACH = 260
UNCOUNTED = ("grass", "flowers", "pebbles", "fern", "butterflies", "birds", "reeds",
             "lilypads")
#: What the animals keep off (px): a road's or a path's edge, a site, anything built;
#: between two animals
ROAD_CLEAR = 40.0
SITE_CLEAR = 300.0
BUILT_CLEAR = 96.0
APART = 200.0
#: The props an animal does not mind
SOFT_PROPS = ("pine", "snowpine", "oak", "birch", "sakura", "rock", "boulder", "bush",
              "grass", "flowers", "pebbles", "deadwood", "fern", "bones", "log",
              "woodland", "deadtree", "reeds", "birds", "butterflies", "owl", "ibex",
              "hare", "reindeer", "fox", "bat", "squirrel", "yak", "wolf", "eagle",
              "frog", "lilypads") + FAUNA
ANIMALS = ("ibex", "hare", "reindeer", "fox", "owl", "bat", "squirrel", "yak", "wolf",
           "eagle", "frog") + FAUNA


def drawn(p):
    """A highsite piece's drawn box's edge points on the map"""
    x0, x1, y0, y1 = SHAPES[p[5]]
    return [to_map(p[1], p[2], p[4], p[3], u, v)
            for u in np.linspace(x0, x1, 5) for v in np.linspace(y0, y1, 4)]


def sites(heights, cell):
    """island.json's sites of the places (after the island's own: `unsigned`, the
    signposts' indexes hold; `quiet`: no column of light, hub-markers.ts)"""
    from boost_pads import height_at
    return [{"id": place["id"], "name": place["name"], "kind": "place",
             "x": int(place["at"][0]), "y": int(place["at"][1]),
             "h": round(float(height_at(heights, cell, *place["at"])), 1),
             "unsigned": True, "quiet": True} for place in PLACES]


def pieces(prop_types, place, turn):
    """A place's pieces: [type, x, y, scale, turn(, variant)], and its macaques'
    groups ([macaque, x, y, scale, turn, hue], one per pool)"""
    px, py = place["at"]
    out, monkeys = [], []
    for k, (name, variant, x, y, dturn, scale) in enumerate(place["pieces"]):
        mx, my = to_map(px, py, turn, 100.0 / DRAWN, x, y)
        p = [prop_types.index(name), int(round(mx)), int(round(my)), int(scale),
             int(turn + dturn) % 360]
        if variant:
            p.append(int(variant))
        out.append(p)
        if name == SITE and variant in STEAM and STEAM[variant][0] in prop_types:
            out.append([prop_types.index(STEAM[variant][0])] + p[1:5] +
                       [STEAM[variant][1]])
        if name == SITE and variant == POOL and "macaque" in prop_types:
            monkeys.append([prop_types.index("macaque"), p[1], p[2],
                            int(round(scale * MACAQUE_SCALE)), p[4], k % 2])
    return out, monkeys


def _torii(fin, cell, prop_types, path):
    """The torii along the shrine's path (cells, from the road to the platform): from
    the platform's edge down toward the road, straddling it"""
    if TORII[0] not in prop_types:
        return []
    pts = path[::-1] * cell
    seg = np.hypot(*np.diff(pts, axis=0).T)
    run = np.concatenate([[0.0], np.cumsum(seg)])
    total = run[-1]
    scale = int(round(100 * (TRAIL_HALF + TORII_CLEAR) / (26 * DRAWN)))
    rows, cols = fin["h"].shape
    out = []
    for n in range(TORII_MOST):
        d = TORII_FROM + n * TORII_EVERY
        if d > total - TORII_ROAD:
            break
        k = min(len(pts) - 2, int(np.searchsorted(run, d)))
        x, y = np.interp(d, run, pts[:, 0]), np.interp(d, run, pts[:, 1])
        dx, dy = pts[k + 1] - pts[max(0, k - 1)]
        turn = int(round(facing(dx, dy))) % 360
        feet = [to_map(x, y, turn, scale, u, 0) for u in (-26, 26)]
        if any(not (0 <= int(fy / cell) < rows and 0 <= int(fx / cell) < cols) or
               fin["water"][int(fy / cell), int(fx / cell)] or
               fin["road"][int(fy / cell), int(fx / cell)] for fx, fy in feet):
            continue
        out.append([prop_types.index(TORII[0]), int(round(x)), int(round(y)), scale,
                    turn, TORII[1]])
    return out


def _cells(lines, cell, shape):
    """The cells under polylines (map px), sampled every half cell"""
    out = np.zeros(shape, bool)
    for line in lines:
        pts = np.asarray(line, float)
        if len(pts) < 2:
            continue
        pts = _resample(pts / cell, 0.5)
        j = np.clip(np.round(pts[:, 1]).astype(int), 0, shape[0] - 1)
        i = np.clip(np.round(pts[:, 0]).astype(int), 0, shape[1] - 1)
        out[j, i] = True
    return out


def groves(fin, names, props, prop_types, cell, lines, rng):
    """The sakura groves in the hills' emptiest squares (`lines`: every road and path,
    map px): [type, x, y, scale, turn] each"""
    if "sakura" not in prop_types or "sakura" not in names:
        return []
    biome = fin["biome"]
    rows, cols = biome.shape
    sakura = biome == names.index("sakura")
    off = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | \
        ndimage.binary_dilation(fin["circuit"], iterations=3)
    off |= ndimage.distance_transform_edt(~_cells(lines, cell, (rows, cols))) * cell < \
        GROVE_CLEAR
    far = np.ones((rows, cols), bool)
    for x, y in [place["at"] for place in PLACES]:
        far[int(y / cell), int(x / cell)] = False
    gy, gx = np.gradient(fin["h"])
    steep = np.hypot(gx, gy) / cell > GROVE_STEEP
    uncounted = {prop_types.index(t) for t in UNCOUNTED if t in prop_types}
    count = {}
    sites = []
    for p in props:
        if p[0] not in uncounted:
            key = (int(p[1] // GROVE_SQUARE), int(p[2] // GROVE_SQUARE))
            count[key] = count.get(key, 0) + 1
    built = {prop_types.index(t) for t in ("signpost", "dojohall", "watchtower",
                                           "chalet", "lighthouse", "cottage")
             if t in prop_types}
    for p in props:
        if p[0] in built:
            sites.append((p[1], p[2]))
    sites += [place["at"] for place in PLACES]
    sites = np.asarray(sites, float)
    out = []
    x0, y0, x1, y1 = BAND
    tree = prop_types.index("sakura")
    for sy in range(y0 // GROVE_SQUARE, y1 // GROVE_SQUARE + 1):
        for sx in range(x0 // GROVE_SQUARE, x1 // GROVE_SQUARE + 1):
            j0, i0 = sy * GROVE_SQUARE // cell, sx * GROVE_SQUARE // cell
            sub = sakura[j0:j0 + GROVE_SQUARE // cell, i0:i0 + GROVE_SQUARE // cell]
            cx, cy = (sx + rng.uniform(0.25, 0.75)) * GROVE_SQUARE, \
                (sy + rng.uniform(0.25, 0.75)) * GROVE_SQUARE
            n = int(rng.integers(GROVE_TREES[0], GROVE_TREES[1] + 1))
            if not sub.size or sub.mean() < 0.6 or \
                    count.get((sx, sy), 0) >= GROVE_EMPTY or (len(sites) and np.min(
                        np.hypot(sites[:, 0] - cx, sites[:, 1] - cy)) < GROVE_SITE):
                continue
            for k in range(n + int(rng.integers(0, 3))):
                a = rng.uniform(0, 2 * math.pi)
                d = GROVE_REACH * math.sqrt(rng.uniform())
                tx, ty = cx + math.cos(a) * d, cy + math.sin(a) * d
                scale, turn = rng.uniform(80, 125), rng.uniform(0, 360)
                j, i = int(ty / cell), int(tx / cell)
                if not (0 <= j < rows and 0 <= i < cols) or off[j, i] or steep[j, i] \
                        or not sakura[j, i]:
                    continue
                name = tree if k < n else prop_types.index("rock")
                out.append([name, int(round(tx)), int(round(ty)), int(round(scale)),
                            int(round(turn)) % 360])
    return out


def lay(fin, names, props, prop_types, cell, seed, trails=()):
    """The places on their platforms and their paths: (the props (the plants under the
    pieces and along the paths removed, the pieces, the macaques, the torii and the
    trees and rocks round them added, the sakura groves), the paths (map px
    polylines, from their road to the place)). fin's heights levelled under the
    platforms, eased under the paths. `trails`: the paths laid before (map px), which
    a place's path may join"""
    if SITE not in prop_types:
        return props, []
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    biome = fin["biome"]
    natural = {prop_types.index(t) for t in NATURAL + ("sakura",) if t in prop_types}
    cores = np.asarray([place["at"] for place in PLACES], float)
    radii = np.asarray([place["platform"] for place in PLACES], float)
    # The platforms (their ground set), their cores cleared of plants
    levels = [_platform(fin, cell, *place["at"], place["platform"]) for place in PLACES]
    kept = [p for p in props if p[0] not in natural or not np.any(
        np.hypot(cores[:, 0] - p[1], cores[:, 1] - p[2]) < radii)]
    removed = len(props) - len(kept)
    # Their paths, each to the nearest road or path laid before it; each place then
    # facing where its path comes in, its pieces on its platform
    joined = _cells(trails, cell, (rows, cols)) & ~fin["water"] & ~fin["bridge"]
    paths, report, new, monkeys, torii = [], [], [], [], []
    for place in PLACES:
        path = _path(fin, cell, kept, prop_types, place["at"], place["platform"],
                     joined)
        if path is None:
            report.append("%s: no path" % place["id"])
            turn = place_turn(h, cell, dict(place, face="down"))
        else:
            _ease(fin, path)
            pj = np.clip(np.round(path[:, 1]).astype(int), 0, rows - 1)
            pi = np.clip(np.round(path[:, 0]).astype(int), 0, cols - 1)
            joined[pj, pi] = True
            paths.append(path)
            length = np.hypot(*np.diff(path, axis=0).T).sum() * cell
            report.append("%s from (%d, %d) %d px" % (place["id"], path[0, 0] * cell,
                                                       path[0, 1] * cell, length))
            end = path[-1] * cell
            turn = int(round(facing(end[0] - place["at"][0],
                                    end[1] - place["at"][1]))) % 360
            if place["id"] == "hw-sanctuaire":
                # (along the path as drawn: its polyline, island.json's)
                torii = _torii(fin, cell, prop_types, _resample(path, 4.0))
        mine, groups = pieces(prop_types, place, turn)
        new += mine
        monkeys += groups
    new += torii
    # (the plants under the pieces and round them)
    site = prop_types.index(SITE)
    spots = []
    for q in new:
        if q[0] == site:
            spots += drawn(q)
        else:
            spots.append((q[1], q[2]))
    spots = np.asarray(spots, float)

    def cleared(p):
        if p[0] not in natural:
            return False
        near = np.abs(spots[:, 0] - p[1]) + np.abs(spots[:, 1] - p[2]) < 80
        return bool(near.any()) and np.min(np.hypot(
            spots[near, 0] - p[1], spots[near, 1] - p[2])) < CLEAR_AROUND
    before = len(kept)
    kept = [p for p in kept if not cleared(p)]
    removed += before - len(kept)
    kept += new + monkeys
    # The trees, rocks and stumps round each place, off its platform
    extra = []
    for place in PLACES:
        x, y = place["at"]
        for _ in range(int(rng.integers(SCATTER_COUNT[0], SCATTER_COUNT[1] + 1))):
            a = rng.uniform(0, 2 * math.pi)
            d = place["platform"] + rng.uniform(*SCATTER)
            tx, ty = x + math.cos(a) * d, y + math.sin(a) * d
            j, i = int(round(ty / cell)), int(round(tx / cell))
            pick = rng.uniform()
            turn, scale = rng.uniform(0, 360), rng.uniform(70, 125)
            if not (0 <= j < rows and 0 <= i < cols) or fin["water"][j, i] or \
                    fin["road"][j, i] or fin["circuit"][j, i]:
                continue
            kinds = SCATTER_KINDS.get(names[biome[j, i]], SCATTER_KINDS["rock"])
            name = kinds[int(pick * len(kinds))]
            if name not in prop_types:
                continue
            extra.append([prop_types.index(name), int(round(tx)), int(round(ty)),
                          int(round(scale)), int(round(turn)) % 360])
    kept += extra
    segs = np.concatenate([np.hstack([p[:-1], p[1:]]) for p in paths]) * cell \
        if paths else np.zeros((0, 4))
    kept, along = _off_path(kept, prop_types, segs)
    mine = [[[x * cell, y * cell] for x, y in p] for p in paths]
    grove = groves(fin, names, kept, prop_types, cell, list(trails) + mine,
                   np.random.default_rng(seed + 4))
    kept += grove
    print("north-west heights places: %d places (platforms at %s px), %d pieces (%d "
          "torii), %d macaques' groups, %d trees and rocks round them, %d plants "
          "removed under them, %d along their paths, %d trees and rocks in sakura "
          "groves; paths: %s" % (
              len(PLACES), ", ".join("%d" % v for v in levels), len(new), len(torii),
              len(monkeys), len(extra), removed, along, len(grove),
              "; ".join(report)))
    return kept, [[[int(round(x * cell)), int(round(y * cell))]
                   for x, y in _resample(p, 4.0)] for p in paths]


def wildlife(fin, names, props, prop_types, cell, roads, road_halves, sites, seed):
    """The north-west heights' animals where the band is empty: [type, x, y, scale,
    turn, hue] (`props`: the island's others, read: what they keep off, the empty
    corners, the pines the owls perch on; `roads`: every road and path, map px,
    `road_halves` their half widths)"""
    from wildlife import _road_mask
    rng = np.random.default_rng(seed)
    turns = np.random.default_rng(seed + 1)
    perch = np.random.default_rng(seed + 2)
    biome = fin["biome"]
    h = fin["h"]
    rows, cols = biome.shape
    is_biome = {n: biome == k for k, n in enumerate(names)}
    lived = np.any([is_biome[n] for n in LIVED if n in is_biome], axis=0)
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
    animals = {prop_types.index(t) for t in ANIMALS if t in prop_types}
    uncounted = {prop_types.index(t) for t in UNCOUNTED if t in prop_types}
    built = np.zeros((rows, cols), bool)
    count = np.zeros((rows, cols))
    placed = []
    for p in props:
        j = min(rows - 1, max(0, int(round(p[2] / cell))))
        i = min(cols - 1, max(0, int(round(p[1] / cell))))
        if p[0] in animals:
            placed.append((p[1], p[2]))
        if p[0] not in soft:
            built[j, i] = True
        if p[0] not in uncounted:
            count[j, i] += 1
    off |= ndimage.distance_transform_edt(~built) * cell < BUILT_CLEAR
    k = 2 * int(EMPTY_REACH / cell) + 1
    empty = ndimage.uniform_filter(count, k, mode="constant") * k * k < EMPTY
    gy, gx = np.gradient(h)
    slope = ndimage.maximum_filter(np.hypot(gx, gy) / cell, size=3)
    land = band & lived & ~wet & ~off
    out = []
    counts = {}

    def scatter(kind, spacing, keep, where, scales, hues, along=False):
        """One at most per square of a jittered grid over the band, where `where`
        holds (`keep`: a probability, or one per cell)"""
        if kind not in prop_types:
            return
        gxs, gys = np.meshgrid(np.arange(x0 + spacing / 2, x1, spacing),
                               np.arange(y0 + spacing / 2, y1, spacing))
        x = np.floor(gxs + rng.uniform(-0.5, 0.5, gxs.shape) * spacing).ravel()
        y = np.floor(gys + rng.uniform(-0.5, 0.5, gys.shape) * spacing).ravel()
        roll = rng.uniform(0, 1, x.shape)
        j = np.clip(np.round(y / cell).astype(int), 0, rows - 1)
        i = np.clip(np.round(x / cell).astype(int), 0, cols - 1)
        p_keep = keep[j, i] if isinstance(keep, np.ndarray) else keep
        for n in np.nonzero(where[j, i] & (roll < p_keep))[0]:
            if placed and np.min(np.hypot(*(np.asarray(placed) -
                                             [x[n], y[n]]).T)) < APART:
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

    for kind, (by_biome, spacing, steep, scales, hues, along) in DENSER.items():
        keep = np.zeros((rows, cols))
        for n, v in by_biome.items():
            if n in is_biome:
                keep[is_biome[n]] = v
        scatter(kind, spacing, keep, land & empty & (slope < steep), scales, hues,
                along=along)
    spacing, keep, scales, hues, steep = WOLVES
    scatter("wolf", spacing, keep, land & (is_biome["taiga"] | is_biome["rock"]) &
            (slope < steep), scales, hues)
    spacing, keep, scales, hues, steep = YAKS
    scatter("yak", spacing, keep, land & (is_biome["rock"] | is_biome["snow"]) &
            (h > YAK_HIGH) & (slope < steep), scales, hues, along=True)
    spacing, keep, scales, hues = EAGLES
    scatter("eagle", spacing, keep, band & lived & ~wet & ~off & (h > PEAK_HIGH),
            scales, hues)
    # The owls on the taiga's pines (at their own place, scale and turn)
    if "owl" in prop_types and "pine" in prop_types:
        spacing, keep, hues, scales = OWLS
        pine = prop_types.index("pine")
        owls = [(p[1], p[2]) for p in props if prop_types[p[0]] == "owl"]
        taken = {(int(x // spacing), int(y // spacing)) for x, y in owls}
        found = [p for p in props if p[0] == pine and x0 <= p[1] < x1 and
                 y0 <= p[2] < y1 and scales[0] <= p[3] <= scales[1]]
        for n in perch.permutation(len(found)):
            p = found[n]
            j = min(rows - 1, int(round(p[2] / cell)))
            i = min(cols - 1, int(round(p[1] / cell)))
            square = (int(p[1] // spacing), int(p[2] // spacing))
            if square in taken or not is_biome["taiga"][j, i] or off[j, i]:
                continue
            taken.add(square)
            if perch.uniform() >= keep:
                continue
            out.append([prop_types.index("owl"), p[1], p[2], p[3], p[4],
                        int(hues[perch.integers(len(hues))])])
            counts["owl"] = counts.get("owl", 0) + 1
    print("north-west heights wildlife: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out


def check(info, h, attrs, biomes, props):
    """An exported island's north-west heights' places and macaques: (problems,
    report). Every place a site with its pieces near it; no piece nor macaque on a
    road or in the water; the buildings on level ground; every place reached by a
    path; macaques at the pools; the torii along the shrine's path"""
    from boost_pads import height_at
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if any(t not in types for t in (SITE,) + FAUNA):
        return ["the north-west heights: no %s among the island's prop types" %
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
        mine = [p for p in found
                if math.hypot(p[1] - x, p[2] - y) < 2 * place["platform"]]
        want = sum(1 for q in place["pieces"] if q[0] == SITE)
        if len(mine) != want:
            problems.append("the place %s: %d pieces, %d wanted" % (place["id"],
                                                                    len(mine), want))
        for p in mine:
            pts = drawn(p)
            if any(flag(px, py) & (A_WATER | A_ROAD | A_BRIDGE) for px, py in pts):
                problems.append("%s %d at (%d, %d): on a road or in the water" % (
                    SITE, p[5], p[1], p[2]))
            if p[5] not in LOOSE:
                g = [height_at(h, cell, px, py) for px, py in pts]
                uneven.append(max(g) - min(g))
                if max(g) - min(g) > 12:
                    problems.append("%s %d at (%d, %d): the ground %.1f px uneven" % (
                        SITE, p[5], p[1], p[2], max(g) - min(g)))
    roads = info.get("roads", [])
    styles = info.get("roadStyles", [])
    for place in PLACES:
        x, y = place["at"]
        near = min((math.hypot(px - x, py - y) for r, st in zip(roads, styles)
                    if st == "trail" for px, py in r), default=1e9)
        if near > place["platform"] + 30:
            problems.append("the place %s: no path reaching it (nearest %d px)" % (
                place["id"], near))
    pools = [p for p in found if p[5] == POOL]
    macaques = [p for p in props if types[p[0]] == "macaque"]
    for p in macaques:
        if flag(p[1], p[2]) & (A_ROAD | A_BRIDGE):
            problems.append("macaque at (%d, %d): on a road" % (p[1], p[2]))
        if not any(math.hypot(p[1] - q[1], p[2] - q[2]) < 2 for q in pools):
            problems.append("macaque at (%d, %d): not at a pool" % (p[1], p[2]))
    if len(macaques) != len(pools):
        problems.append("the hot springs: %d macaques' groups for %d pools" % (
            len(macaques), len(pools)))
    shrine = PLACES[0]["at"]
    torii = [p for p in props if types[p[0]] == TORII[0] and len(p) > 5 and
             p[5] == TORII[1] and math.hypot(p[1] - shrine[0], p[2] - shrine[1]) < 700]
    if len(torii) < 3:
        problems.append("the fox shrine: %d torii, 3 at least wanted" % len(torii))
    report["north-west"] = "%d places, %d pieces (the ground %.1f px uneven at most " \
        "under one), %d torii by the shrine, %d macaques' groups" % (
            len(PLACES), len(found), max(uneven) if uneven else 0, len(torii),
            len(macaques))
    return problems, report
