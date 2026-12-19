"""
The island's emptiest lands peopled (a player's wish: « encore quelques animaux et
bâtiments »). Measured first (tools/hub/README.md, « The emptiest lands »): the props
standing out (not the grass, the flowers, the pebbles, the ferns, the reeds, the bushes,
the crop rows nor the animals) per square of 512 px over the whole island, off the sea,
the roads, the circuits' squares, 700 px round every race's and arena's site, and the
lands already peopled (the north's mountain band: alpine_north.py, highlands_west.py;
the south-west's Mars: mars_base.py; Gorge rouage; Retro City), smoothed over 3 x 3
squares; the land squares within 700 px of a road or a path ranked. The three holes
kept, each of another biome:

- the south desert (x 14 600-16 900, y 16 000-18 400: dunes between the glowing swamp
  and Gorge rouage, on the road between them; ~1.5 props a square), where travellers
  stop: « Relais du Mirage », a roadside diner and filling station on the road's south
  side (its chrome diner and its big windows lit at night, two pumps under their
  canopy, a tall neon sign of a star and an arrow, a water tower on its legs), and
  « Les Voitures plantées », six old cars planted nose down in a row in the sand, their
  bodies tagged all over (a path of their own);
- the meadow round the lake between Circuit Tina and the Soirée de Gala (x 6 900-9 300,
  y 12 900-15 000; ~2 props a square): « Guinguette du Lac », an open-air dance hall on
  the lake's south-west shore facing the water (its timber pavilion, its dance floor and
  bar, strings of bulbs lit at night, bistro tables under their parasols, a rowboat
  pulled up on the bank), and « Rucher des Prés », a beekeeper's apiary in the meadow
  south-east of it (his honey hut, three rows of painted hives);
- the volcano (x 22 600-25 600, y 3 600-7 600; ~2 props a square): « Observatoire du
  Volcan », the volcanologists' station on the great crater's north-east rim, where
  the view plunges into it (volcano_crater.py; its hut on steel legs, its instruments
  on the roof, a tall mast with its red beacon lit at night).

Each place: island.json's site (kind `place`, `unsigned`, `quiet`: as alpine_north.py's,
found by driving round: the « LIEU » panel, the big map, the notebook's page,
carnet-catalog.ts), on a platform levelled into the ground (alpine_north.py
_platform), a path of its own to the nearest road or path (alpine_north.py _path, its
mountain grade), facing where its path comes in, or the way it says (the guinguette:
its lake).

The pieces: `opensite`, the only new prop type for all of them (hub-props.ts
openSiteParts, one mesh per variant: SPLIT_VARIANTS; its solids island.ts
SOLID_VARIANTS), a bit of its 6th number each: 1 the diner, 2 the pumps under their
canopy (the kart drives under it, round the pumps' island), 4 the neon sign (lit:
`bright`), 8 the water tower (the kart drives between its legs), 16 a car planted nose
down, 32 the guinguette's pavilion (the kart drives onto its dance floor, round its
posts and its bar), 64 a string of bulbs between two poles along x (lit), 128 a bistro
table under its parasol, 256 a rowboat pulled up, 512 a row of hives, 1024 the honey
hut, 2048 the observatory's hut, 4096 its mast and beacon (lit). And the island's own
types round them: `crate`, `barrel`, `cactus`, `rock`, `boulder`, `oak`, `birch`,
`flowers`, `deadtree`, `alpinesite` (1024: a lantern on its post).

The wildlife: one new species for the notebook, the `duck` (a mallard and her two
ducklings swimming slow rounds on the guinguette's lake, hub-wildlife.ts), and more of
the existing ones where each hole is empty (DENSER): scorpions and lizards in the south
desert, foxes and butterflies round the lake, lizards and bats on the
volcano.

Their light at night (the island's glow map, a box per land: LIGHTS): the diner's
windows and its sign, the guinguette's bulbs, the observatory's window and beacon.

Its random numbers: `np.random.default_rng(SEED + 6000 + n)` (n: 0 the trees, rocks and
cacti scattered round the places, 1 the animals' grids, 2 their turns and scales, 3 the
ducks).

island1_map.py's export calls `lay` after highlands_west.py's (after the crossroads'
signposts: every other site, road, trail, post and prop stays where it was),
`wildlife` after highlands_west.py's animals, `sites` with the island's sites, `light`
with the other far places' lights; check_island.py calls `check`.
"""

import math

import numpy as np
from scipy import ndimage

from alpine_north import _ease, _off_path, _path, _platform, to_map, DRAWN, NATURAL
from trails import _resample, facing
from volcano_crater import observatory_px

SITE = "opensite"
FAUNA = ("duck",)
#: opensite's variants
DINER, PUMPS, SIGN, TANK, CAR, PAVILION, BULBS, TABLE, BOAT, HIVES, HONEY, \
    OBSERVATORY, MAST = 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096
LANTERN = ("alpinesite", 1024)
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40

#: The pieces' drawn boxes (model units: x0, x1, y0, y1) by variant (their solids:
#: island.ts SOLID_VARIANTS)
SHAPES = {
    DINER: (-12.0, 12.0, -6.5, 7.0),
    PUMPS: (-9.0, 9.0, -6.0, 6.0),
    SIGN: (-1.0, 1.0, -1.0, 1.0),
    TANK: (-4.5, 4.5, -4.5, 4.5),
    CAR: (-2.4, 2.4, -4.0, 4.0),
    PAVILION: (-12.0, 12.0, -9.0, 9.0),
    BULBS: (-12.0, 12.0, -0.4, 0.4),
    TABLE: (-2.6, 2.6, -2.6, 2.6),
    BOAT: (-2.2, 2.2, -6.0, 6.0),
    HIVES: (-7.5, 7.5, -1.8, 1.8),
    HONEY: (-6.0, 6.0, -5.0, 5.0),
    OBSERVATORY: (-8.0, 8.0, -6.0, 6.0),
    MAST: (-1.2, 1.2, -1.2, 1.2),
}
#: The pieces left out of the level ground's check (small, on their own feet, or
#: planted crooked on purpose)
LOOSE = (SIGN, CAR, BULBS, TABLE, BOAT, MAST)

#: The places: id, name, its land (ZONES), the site's point (x, y px), the platform's
#: radius (px), where it faces (absent: where its path comes in; "to": toward that
#: point), its pieces: (type, variant, x, y px from the point in the place's own frame
#: (its +y its front), turn from the place's, scale %)
PLACES = [
    {
        # (on the road's south side, its front square to the road (its path comes in
        # askew), its platform's edge ~60 px off the road's (its ground eased up to
        # it, ~17 px over the road): the station seen as the kart comes along the
        # road from the swamp)
        "id": "open-relais", "name": "Relais du Mirage", "land": "desert",
        "at": (16050, 17320), "platform": 76, "to": (16060, 17000),
        "pieces": [
            (SITE, DINER, 0, -36, 0, 125),
            (SITE, PUMPS, 4, 16, 0, 115),
            (SITE, SIGN, -50, 30, 0, 125),
            (SITE, TANK, 50, -42, 0, 120),
            ("crate", 0, 34, -18, 15, 80),
            ("crate", 0, 40, -10, 50, 70),
            ("barrel", 0, -34, -16, 0, 70),
            ("barrel", 0, -38, -8, 0, 65),
            ("cactus", 0, -56, -40, 30, 95),
            ("cactus", 0, 60, 10, 200, 85),
        ],
    },
    {
        # (a row along x, every car leaning the same way: their rear wheels to the sky)
        "id": "open-voitures", "name": "Les Voitures plantées", "land": "desert",
        "at": (15600, 17728), "platform": 70,
        "pieces": [
            (SITE, CAR, -45, 0, 0, 120),
            (SITE, CAR, -27, 0, 0, 120),
            (SITE, CAR, -9, 0, 0, 120),
            (SITE, CAR, 9, 0, 0, 120),
            (SITE, CAR, 27, 0, 0, 120),
            (SITE, CAR, 45, 0, 0, 120),
            ("barrel", 0, -30, 26, 0, 60),
            ("barrel", 0, 36, -24, 0, 55),
            ("bones", 0, 14, 30, 40, 90),
        ],
    },
    {
        # (its front to the lake: the pavilion's dance floor and its tables on the
        # bank, the rowboat at the water's edge)
        "id": "open-guinguette", "name": "Guinguette du Lac", "land": "meadow",
        "at": (7968, 13856), "platform": 68, "to": (8300, 13500),
        "pieces": [
            (SITE, PAVILION, 0, -14, 0, 125),
            (SITE, BULBS, 0, 22, 0, 105),
            (SITE, BULBS, -34, 2, 90, 95),
            (SITE, BULBS, 34, 2, 90, 95),
            (SITE, TABLE, -18, 32, 0, 115),
            (SITE, TABLE, 16, 34, 40, 115),
            (SITE, TABLE, -2, 46, 70, 110),
            (SITE, BOAT, 40, 50, 60, 110),
            (LANTERN[0], LANTERN[1], -40, 34, 0, 100),
            ("barrel", 0, 30, -34, 0, 60),
            ("crate", 0, 38, -26, 20, 60),
        ],
    },
    {
        "id": "open-rucher", "name": "Rucher des Prés", "land": "meadow",
        "at": (8560, 14420), "platform": 60,
        "pieces": [
            (SITE, HONEY, 0, -22, 0, 115),
            (SITE, HIVES, -22, 14, 0, 110),
            (SITE, HIVES, 16, 20, 340, 110),
            (SITE, HIVES, 36, -4, 290, 105),
            ("crate", 0, -26, -20, 10, 65),
            ("flowers", 0, -2, 34, 0, 120),
            ("flowers", 0, -40, 30, 90, 110),
            ("flowers", 0, 42, 22, 180, 115),
        ],
    },
    {
        # (on the great crater's north-east rim, over the plunge down its inner wall:
        # volcano_crater.py)
        "id": "open-observatoire", "name": "Observatoire du Volcan", "land": "volcano",
        "at": observatory_px(), "platform": 60,
        "pieces": [
            (SITE, OBSERVATORY, 0, -12, 0, 120),
            (SITE, MAST, 30, -26, 0, 125),
            ("crate", 0, -28, 12, 25, 70),
            ("crate", 0, -34, 4, 60, 65),
            ("barrel", 0, 24, 14, 0, 60),
        ],
    },
]
#: The plants and stones removed this far round a piece (px)
CLEAR_AROUND = 12.0
#: The trees, rocks and cacti scattered round a place (from, to px off its platform's
#: edge), how many
SCATTER = (10.0, 120.0)
SCATTER_COUNT = (6, 10)
#: ...by land: the kinds drawn from
SCATTER_KINDS = {
    "desert": ("cactus", "cactus", "rock", "boulder", "deadtree"),
    "meadow": ("oak", "birch", "oak", "bush", "rock"),
    "volcano": ("rock", "boulder", "rock", "deadtree"),
}

#: The lands (px: x0, y0, x1, y1) and their biome (the animals keep to it)
ZONES = {
    "desert": ((14600, 16000, 16900, 18400), "desert"),
    "meadow": ((6900, 12900, 9300, 15000), "meadow"),
    "volcano": ((22600, 3600, 25600, 7600), "volcano"),
}
#: The animals added where a land is empty: land -> kind -> (keep, grid px, steepest
#: (px per px), (scale from, to), hues, along the contour) (the same scales as
#: wildlife.py's; not the jerboas: mars_base.py keeps them to the red ground)
DENSER = {
    "desert": {
        "scorpion": (0.6, 340, 0.25, (40, 48), (0, 1, 2), False),
        "lizard": (0.6, 380, 0.4, (44, 50), (0, 1), False),
    },
    "meadow": {
        "fox": (0.6, 480, 0.25, (37, 43), (0,), True),
    },
    "volcano": {
        "lizard": (0.6, 360, 0.6, (44, 50), (0, 1), False),
    },
}
#: In the air: butterflies round the lake (by the apiary's flowers most), bats over the
#: volcano at night: land -> kind -> (keep, grid px, (scale from, to), hues)
FLYING = {
    "meadow": {"butterflies": (0.5, 260, (80, 110), (0, 1, 2, 3, 4))},
    "volcano": {"bat": (0.6, 520, (32, 40), (0, 1))},
}
#: The ducks: a mother and two ducklings per prop (hub-wildlife.ts), on the meadow's
#: fresh water this many px from the bank at least, one per grid square kept so often,
#: DUCK_MOST groups at most; their scale (a mallard ~4 px long, bigger than life as
#: the other animals: seen from the kart)
DUCKS = (150, 0.9, (56, 62), (0, 1))
DUCK_BANK = 40.0
DUCK_MOST = 4
#: Empty: fewer props standing out than this within EMPTY_REACH px of the point
EMPTY = 14
EMPTY_REACH = 260
UNCOUNTED = ("grass", "flowers", "pebbles", "fern", "butterflies", "birds", "reeds",
             "reed", "lilypads", "bush", "croprow", "fish")
#: What the animals keep off (px): a road's or a path's edge, a site, anything built;
#: between two animals
ROAD_CLEAR = 40.0
SITE_CLEAR = 260.0
BUILT_CLEAR = 90.0
APART = 140.0
#: The props an animal does not mind
SOFT_PROPS = ("pine", "oak", "birch", "palm", "cactus", "rock", "boulder", "bush",
              "grass", "flowers", "pebbles", "deadwood", "fern", "bones", "log",
              "woodland", "deadtree", "reeds", "reed", "birds", "butterflies", "fox",
              "bat", "squirrel", "lizard", "scorpion", "jerboa", "frog", "lilypads",
              "flamingo", "fish", "croprow") + FAUNA
ANIMALS = ("fox", "squirrel", "lizard", "scorpion", "jerboa", "frog", "flamingo",
           "turtle", "crocodile", "marsbot") + FAUNA

#: Their light on the island's glow map (a box per land): by variant, (sRGB, strength
#: before the exposure, spread in cells at scale 100, px off the piece's foot along its
#: front): the diner's big windows (warm white, in front of it), its neon sign (pink),
#: the guinguette's bulbs (warm amber), the observatory's window (warm) and its mast's
#: beacon (red, high: wide and soft); the posts' lanterns as alpine_north.py's; the
#: boxes' margin (cells)
LIGHTS = {
    DINER: ((255, 226, 170), 0.55, 2.6, 14.0),
    SIGN: ((255, 92, 190), 0.6, 2.2, 0.0),
    BULBS: ((255, 196, 110), 0.5, 2.4, 0.0),
    OBSERVATORY: ((255, 214, 150), 0.45, 1.8, 10.0),
    MAST: ((255, 70, 60), 0.35, 3.0, 0.0),
}
LANTERN_LIGHT = ((255, 184, 92), 0.6, 1.7)
LIGHT_PAD = 8


def drawn(p):
    """An opensite piece's drawn box's edge points on the map"""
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
    """A place's pieces: [type, x, y, scale, turn(, variant)]"""
    px, py = place["at"]
    out = []
    for name, variant, x, y, dturn, scale in place["pieces"]:
        if name not in prop_types:
            continue
        mx, my = to_map(px, py, turn, 100.0 / DRAWN, x, y)
        p = [prop_types.index(name), int(round(mx)), int(round(my)), int(scale),
             int(turn + dturn) % 360]
        if variant:
            p.append(int(variant))
        out.append(p)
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


def lay(fin, names, props, prop_types, cell, seed, trails=()):
    """The places on their platforms and their paths: (the props (the plants under the
    platforms, the pieces and along the paths removed, the pieces and the trees, rocks
    and cacti round them added), the paths (map px polylines, from their road to the
    place)). fin's heights levelled under the platforms, eased under the paths.
    `trails`: the paths laid before (map px), which a place's path may join"""
    if SITE not in prop_types:
        return props, []
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    natural = {prop_types.index(t) for t in NATURAL + ("cactus", "bush", "palm")
               if t in prop_types}
    cores = np.asarray([place["at"] for place in PLACES], float)
    radii = np.asarray([place["platform"] for place in PLACES], float)
    levels = [_platform(fin, cell, *place["at"], place["platform"]) for place in PLACES]
    kept = [p for p in props if p[0] not in natural or not np.any(
        np.hypot(cores[:, 0] - p[1], cores[:, 1] - p[2]) < radii)]
    removed = len(props) - len(kept)
    joined = _cells(trails, cell, (rows, cols)) & ~fin["water"] & ~fin["bridge"]
    paths, report, new = [], [], []
    for place in PLACES:
        path = _path(fin, cell, kept, prop_types, place["at"], place["platform"],
                     joined)
        turn = None
        if path is None:
            report.append("%s: no path" % place["id"])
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
            turn = facing(end[0] - place["at"][0], end[1] - place["at"][1])
        if "to" in place:
            turn = facing(place["to"][0] - place["at"][0],
                          place["to"][1] - place["at"][1])
        new += pieces(prop_types, place, int(round(turn or 0)) % 360)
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
    kept += new
    # The trees, rocks and cacti round each place, off its platform
    extra = []
    for place in PLACES:
        x, y = place["at"]
        kinds = SCATTER_KINDS[place["land"]]
        for _ in range(int(rng.integers(SCATTER_COUNT[0], SCATTER_COUNT[1] + 1))):
            a = rng.uniform(0, 2 * math.pi)
            d = place["platform"] + rng.uniform(*SCATTER)
            tx, ty = x + math.cos(a) * d, y + math.sin(a) * d
            j, i = int(round(ty / cell)), int(round(tx / cell))
            name = kinds[int(rng.uniform() * len(kinds))]
            turn, scale = rng.uniform(0, 360), rng.uniform(75, 120)
            if not (0 <= j < rows and 0 <= i < cols) or fin["water"][j, i] or \
                    fin["road"][j, i] or fin["circuit"][j, i] or fin["lava"][j, i] or \
                    joined[j, i] or name not in prop_types:
                continue
            extra.append([prop_types.index(name), int(round(tx)), int(round(ty)),
                          int(round(scale)), int(round(turn)) % 360])
    kept += extra
    segs = np.concatenate([np.hstack([p[:-1], p[1:]]) for p in paths]) * cell \
        if paths else np.zeros((0, 4))
    kept, along = _off_path(kept, prop_types, segs)
    print("open lands places: %d places (platforms at %s px), %d pieces, %d trees, "
          "rocks and cacti round them, %d plants removed under them, %d along their "
          "paths; paths: %s" % (
              len(PLACES), ", ".join("%d" % v for v in levels), len(new), len(extra),
              removed, along, "; ".join(report)))
    return kept, [[[int(round(x * cell)), int(round(y * cell))]
                   for x, y in _resample(p, 4.0)] for p in paths]


def wildlife(fin, names, props, prop_types, cell, roads, road_halves, sites, seed):
    """The open lands' animals where each is empty, and the guinguette lake's ducks:
    [type, x, y, scale, turn, hue] (`props`: the island's others, read: what they keep
    off, the empty corners; `roads`: every road and path, map px, `road_halves` their
    half widths)"""
    from wildlife import _road_mask
    rng = np.random.default_rng(seed)
    turns = np.random.default_rng(seed + 1)
    ducks = np.random.default_rng(seed + 2)
    biome = fin["biome"]
    h = fin["h"]
    rows, cols = biome.shape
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
    near_site = ndimage.distance_transform_edt(far) * cell < SITE_CLEAR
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
        if p[0] not in uncounted and p[0] not in animals:
            count[j, i] += 1
    off |= ndimage.distance_transform_edt(~built) * cell < BUILT_CLEAR
    k = 2 * int(EMPTY_REACH / cell) + 1
    empty = ndimage.uniform_filter(count, k, mode="constant") * k * k < EMPTY
    gy, gx = np.gradient(h)
    slope = ndimage.maximum_filter(np.hypot(gx, gy) / cell, size=3)
    out = []
    counts = {}

    def scatter(box, kind, spacing, keep, where, scales, hues, along=False,
                apart=True, limit=None, draw=rng):
        """One at most per square of a jittered grid over the box, where `where`
        holds (`keep`: a probability)"""
        if kind not in prop_types:
            return
        x0, y0, x1, y1 = box
        gxs, gys = np.meshgrid(np.arange(x0 + spacing / 2, x1, spacing),
                               np.arange(y0 + spacing / 2, y1, spacing))
        x = np.floor(gxs + draw.uniform(-0.5, 0.5, gxs.shape) * spacing).ravel()
        y = np.floor(gys + draw.uniform(-0.5, 0.5, gys.shape) * spacing).ravel()
        roll = draw.uniform(0, 1, x.shape)
        j = np.clip(np.round(y / cell).astype(int), 0, rows - 1)
        i = np.clip(np.round(x / cell).astype(int), 0, cols - 1)
        n_added = 0
        for n in np.nonzero(where[j, i] & (roll < keep))[0]:
            if limit is not None and n_added >= limit:
                break
            if apart:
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
            n_added += 1

    for land, (box, home) in ZONES.items():
        inside = np.zeros((rows, cols), bool)
        x0, y0, x1, y1 = box
        inside[y0 // cell:y1 // cell, x0 // cell:x1 // cell] = True
        mine = inside & (biome == names.index(home)) if home in names else inside
        ground = mine & ~wet & ~off & ~near_site
        for kind, (keep, spacing, steep, scales, hues, along) in \
                DENSER.get(land, {}).items():
            scatter(box, kind, spacing, keep, ground & empty & (slope < steep), scales,
                    hues, along=along)
        for kind, (keep, spacing, scales, hues) in FLYING.get(land, {}).items():
            scatter(box, kind, spacing, keep, mine & ~wet & ~off, scales, hues,
                    apart=False)
        if land == "meadow" and "duck" in prop_types:
            # The ducks on the lake (fresh water, calm, away from its bank)
            fresh = fin["water"] & ~fin["sea"] & ~fin["frozen"] & ~fin["bridge"] & \
                ~fin["lava"] & inside
            calm = ndimage.binary_erosion(np.hypot(gx, gy) < 1.5, iterations=1)
            water = fresh & calm & (ndimage.distance_transform_edt(fresh) * cell >=
                                    DUCK_BANK)
            spacing, keep, scales, hues = DUCKS
            scatter(box, "duck", spacing, keep, water, scales, hues, apart=False,
                    limit=DUCK_MOST, draw=ducks)
    print("open lands wildlife: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out


def light(props, prop_types, cell, exposure, strongest):
    """The light the places cast round them at night (linear RGB, a pixel per cell, as
    island1_map.py's glow maps): [(light, box (cells: x, y, width, height))], one per
    land"""
    from neon_rooftop import splash_light
    if SITE not in prop_types:
        return []
    kind = prop_types.index(SITE)
    lantern = prop_types.index(LANTERN[0]) if LANTERN[0] in prop_types else -1
    layers = []
    for box, _ in ZONES.values():
        x0, y0, x1, y1 = box
        spots = []
        for p in props:
            if not (x0 <= p[1] < x1 and y0 <= p[2] < y1) or len(p) < 6:
                continue
            if p[0] == kind and p[5] in LIGHTS:
                color, power, spread, ahead = LIGHTS[p[5]]
                x, y = to_map(p[1], p[2], p[4], p[3], 0, ahead)
                spots.append((x, y, color, power, spread * p[3] / 100))
            elif p[0] == lantern and p[5] == LANTERN[1] and any(
                    math.hypot(p[1] - q["at"][0], p[2] - q["at"][1]) < 2 * q["platform"]
                    for q in PLACES):
                color, power, spread = LANTERN_LIGHT
                spots.append((p[1], p[2], color, power, spread * p[3] / 100))
        lit, where = splash_light(spots, cell, exposure, strongest, LIGHT_PAD)
        if lit is not None:
            layers.append((lit, where))
    return layers


def check(info, h, attrs, biomes, props):
    """An exported island's open lands' places and ducks: (problems, report). Every
    place a site with its pieces near it; no piece on a road or in the water; the
    buildings on level ground; every place reached by a path; ducks on the lake's
    water"""
    from boost_pads import height_at
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if any(t not in types for t in (SITE,) + FAUNA):
        return ["the open lands: no %s among the island's prop types" %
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
                if max(g) - min(g) > 10:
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
    ducks = [p for p in props if types[p[0]] == "duck"]
    for p in ducks:
        if not flag(p[1], p[2]) & A_WATER or flag(p[1], p[2]) & A_BRIDGE:
            problems.append("duck at (%d, %d): not on the water" % (p[1], p[2]))
    if not ducks:
        problems.append("the open lands: no duck on the guinguette's lake")
    report["open lands"] = "%d places, %d pieces (the ground %.1f px uneven at most " \
        "under one), %d ducks' families" % (len(PLACES), len(found),
                                             max(uneven) if uneven else 0, len(ducks))
    return problems, report
