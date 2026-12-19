"""
Gorge rouage, the enriched decor (after step 8): more machinery round « Cité rouage »'s
lap, seen from the track at each of its sections. Great gears flat against the rock
and meshing in trains, pipes hung on the cliffs and down them, two... three gantries
of pipes over the track, stacks, a beam engine, boilers, horizontal engines, valves
and vents, and their steam. All of it laid off line on the island as exported (after
gorge_works.py), nothing on the track, its decks, the wall's sheet nor in the water.

No prop type but one: the pieces are variants of gorge_works.py's two types (hub-props.ts
gorgeWorksParts, gorgePropParts; their solids island.ts SOLID_VARIANTS), the steam a
type of its own, `gorgesteam` (translucent, its puffs moved in the shader on the hub's
clock: hub-props.ts steamMaterial), placed as the piece it rises from (its place,
turn and scale; its variant the mouth's):

- `gorgeworks` 64 a great gear against the rock (its bearing block in it), 128 its
  pinion, 256 its idler (meshing with it, turning the other way), 512 the iron frame
  carrying it off the rock, 1024 a tall stack, 2048 a beam engine (its beam rocking,
  its rods going up and down, its flywheel turning), 4096 a gantry of pipes over the
  track (its towers either side of it, its lowest pipe 68 px over the road at 100 %);
- `gorgeprop` 128 a pipe hung on the rock (over the kart), 256 a pipe down a cliff
  (its top scaled to the cliff), 512 a valve and its gauge (its needle swinging), 1024
  a steam vent, 2048 a boiler, 4096 a horizontal steam engine (its rod sliding, its
  flywheel turning);
- `gorgesteam` 1 a stack's plume, 2 the tower's, 4 the gear block's, 8 a valve's jet,
  16 a vent's, 32 a boiler's (its dome's jet, its stack's plume), 64 a beam engine's,
  128 a gantry's valve's jet, 256 a pipe's foot's cock (a side jet).

A prop's turn: 0 its front (+y of its model) to the north, 90 to the west. A piece
against a cliff: its front away from the rock, its place fitted at the cliff's foot
(`_foot`: from the point given, toward the rock while the ground stays level).

Its random numbers: `np.random.default_rng(seed)` (the island's SEED + 3700: the
vents' and valves' turns).

`python tools/hub/gorge_machines.py [island dir]` checks an exported island's pieces;
`--write` lays them on it without an export (gorge_works.py --write first).
"""

import json
import math
import os
import sys

import numpy as np

from boost_pads import height_at
from decks import deck_at

TYPES = ("gorgeworks", "gorgeprop", "gorgesteam")
WORKS, PROP, STEAM = TYPES
# gorgeworks
CLIFF, PINION, IDLER, FRAME, STACK, ENGINE, GANTRY = 64, 128, 256, 512, 1024, 2048, 4096
#: (gorge_sky.py's airship: a `gorgeworks` variant too, not this decor's)
AIRSHIP = 8192
TRAIN = CLIFF | PINION | IDLER
# gorgeprop
WALLPIPE, DROP, GAUGE, VENT, BOILER, PISTON = 128, 256, 512, 1024, 2048, 4096
PIPE = 1
# gorgesteam: the mouth's variant of each host
S_STACK, S_TOWER, S_BLOCK, S_GAUGE, S_VENT, S_BOILER, S_ENGINE, S_GANTRY, S_DROP = \
    1, 2, 4, 8, 16, 32, 64, 128, 256
#: ...not this decor's: the north-west heights' hot springs' steam (highlands_west.py
#: STEAM: over a pool's water, over the upper basin's)
S_SPRINGS = 512 | 1024
#: ...nor Lava Works' smoke and sparks (lava_walls.py: its stacks', its furnaces'; the
#: welders' sparks)
S_LAVA = 2048 | 4096 | 8192 | 16384
#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40

#: The pieces' drawn boxes (model units: x0, x1, y0, y1, their lowest point's height)
#: and their solids (island.ts SOLID_VARIANTS: boxes x, y, half x, half y; or a radius;
#: None: none, the piece over the kart)
SHAPES = {
    (WORKS, CLIFF): ([(-24.2, 24.2, -12.0, 2.6, 11.8)], None),
    (WORKS, PINION): ([(13.8, 40.3, -10.0, 2.6, 41.7)], None),
    (WORKS, IDLER): ([(-47.3, -16.5, -10.0, 2.6, 35.5)], None),
    (WORKS, FRAME): ([(-17.0, 17.0, -11.0, 3.0, 0.0)], [(0, -4, 17, 7)]),
    (WORKS, STACK): ([(-7.5, 7.5, -7.5, 7.5, 0.0)], 7.5),
    (WORKS, ENGINE): ([(-18.0, 18.0, -10.2, 6.0, 0.0)], [(0, -1.9, 18, 8)]),
    (WORKS, GANTRY): ([(-50.7, -44.5, -3.0, 3.0, 0.0), (44.5, 50.7, -3.0, 3.0, 0.0)],
                      [(-47.6, 0, 3.6, 3), (47.6, 0, 3.6, 3)]),
    (PROP, PIPE): ([(-12.0, 12.0, -2.6, 2.6, 0.0)], [(0, 0, 12, 2.6)]),
    (PROP, WALLPIPE): ([(-36.0, 36.0, -5.0, 4.1, 18.2)], None),
    (PROP, DROP): ([(-2.5, 2.5, -8.0, 5.1, 0.0)], [(0, 2.6, 2.5, 2.5)]),
    (PROP, GAUGE): ([(-3.4, 5.8, -2.2, 3.0, 0.0)], 1.6),
    (PROP, VENT): ([(-2.4, 2.4, -2.4, 2.4, 0.0)], 2.4),
    (PROP, BOILER): ([(-13.6, 10.0, -4.5, 4.5, 0.0)], [(-1.75, 0, 11.75, 4.5)]),
    (PROP, PISTON): ([(-11.0, 11.0, -3.0, 4.0, 0.0)], [(0, 0.5, 11, 3.5)]),
}
#: The gantry's lowest pipe over its road (model units, hub-props.ts GORGE_WORKS.gantry)
GANTRY_UNDER = 45.4
#: A pipe down a cliff's top (model units, GORGE_PROP.drop.top)
DROP_TOP = 100.0
#: The great gear's centre's height, its radius with its teeth (model units): the share
#: of its face out of the rock is checked
GEAR = (36.0, 24.2)

#: The pieces against the cliffs: (variant, x, y, turn, scale %): (x, y) a point at the
#: cliff's foot or a little out of it, its front (turn) away from the rock: the place
#: fitted to the foot (_foot). The gear trains each seen from a section of the lap:
#: the east cliff from the lacets' lower run and the great bend (two), the same cliff
#: over the tributary from the lacets' head, the west arm's west cliff from the
#: stone bridge and the wall's foot, the wall's south corner beside its sheet (from
#: the grid and the bridge), the machinery's terrace's south cliff from the start
#: straight, the massif south of the tunnel's west mouth
CLIFF_PIECES = [
    (TRAIN, 20775, 17900, 90, 150),
    (TRAIN, 20775, 18235, 90, 140),
    (CLIFF | IDLER, 20775, 17360, 90, 130),
    (TRAIN, 19352, 17740, 270, 150),
    (CLIFF | PINION, 19300, 18462, 270, 120),
    (TRAIN, 19870, 17845, 180, 105),
    (CLIFF | PINION, 19770, 17128, 90, 105),
]
#: Pipes down the cliffs (DROP: the scale fitted so its top meets the rim, at least
#: DROP_MIN %): (x, y, turn) at the foot
DROPS = [
    (19352, 17560, 270),
    (20775, 18010, 90),
    (20775, 18330, 90),
    (19912, 17860, 180),
    (19768, 16905, 90),
]
DROP_MIN = 45
#: Pipes hung on the rock along a cliff's foot (WALLPIPE: from, to, turn, scale %:
#: sections of the model's length at that scale, fitted to the foot each)
WALL_RUNS = [
    ((19352, 17590), (19352, 17690), 270, 95),
    ((20775, 17960), (20775, 18190), 90, 105),
]
#: The pieces on the ground: (variant, x, y, turn, scale %): the stacks (the massif's
#: summit, the low terrace north of the start straight, the east plateau past the
#: tight bend, the plateau west of the cornice), the beam engines by two of them, the
#: gantries over the start straight, the tunnel's west approach and the cornice, the
#: iron frame's great gear on the east plateau, the boilers, the horizontal engines
GROUND_WORKS = [
    (STACK, 19890, 16930, 0, 150),
    (STACK, 20330, 18070, 0, 140),
    (STACK, 20900, 16880, 0, 150),
    (STACK, 19010, 17540, 0, 140),
    (ENGINE, 20440, 18110, 180, 130),
    (ENGINE, 20880, 17000, 90, 130),
    (GANTRY, 19840, 18327, 90, 100),
    (GANTRY, 19714, 17001, 90, 100),
    (GANTRY, 19132, 17620, 0, 100),
    (TRAIN | FRAME, 20900, 17140, 90, 120),
]
GROUND_PROPS = [
    (BOILER, 19040, 17600, 0, 120),
    (BOILER, 20250, 18100, 0, 120),
    (BOILER, 20080, 17100, 0, 110),
    (PISTON, 20200, 18160, 0, 130),
    (PISTON, 20860, 17080, 90, 120),
    (PISTON, 19060, 17650, 0, 120),
]
#: The cornice's pipe run on its trestles (gorge_works.py's PIPE): from the gantry's
#: east tower to the plateau's rim over the west arm, where the pipe goes down
CORNICE_RUN = ((19212, 17620), (19290, 17620), 0)
#: The valves (their gauge, their safety valve's jet) and the vents (their steam),
#: at the lap's edge: (x, y)
GAUGES = [(19376, 17600), (20770, 18040), (19924, 17884), (19760, 16900),
          (19900, 18245)]
VENTS = [(20000, 18245), (20520, 18245), (19720, 18250), (20760, 17760),
         (20066, 17086), (19210, 17470)]
SECTION = 36.0
#: A pipe hung on the rock's length (px at 100 %: GORGE_PROP.wallpipe.length drawn)
WALL_SECTION = 108.0
#: The plants and stones removed under a piece and this far round it (px)
NATURAL = ("bush", "flowers", "boulder", "rock", "birch", "oak", "pebbles", "reeds",
           "grass", "fern", "deadwood", "cactus", "deadtree")
CLEAR = 8.0
#: The checks: the ground's unevenness under a piece on the ground (px), a piece over
#: the kart's lowest point over its ground (px), a gantry's pipes over its road (px:
#: a kart, 14, and a wide margin), a great gear's face out of the rock (share at
#: least), the wall's sheet's box's margin (px), a cliff piece's rock behind it (px
#: over its foot)
UNEVEN = 9.0
OVER_KART = 18.0
GANTRY_CLEAR = 40.0
GEAR_OUT = 0.5
SHEET_MARGIN = 12.0
ROCK = 30.0


def _frame(turn):
    a = math.radians(turn)
    return (math.cos(a), -math.sin(a)), (-math.sin(a), -math.cos(a))


def to_map(x, y, turn, scale, u, v):
    """A model point (u along its x, v along its y) of a piece at (x, y) on the map"""
    side, front = _frame(turn)
    k = DRAWN * scale / 100.0
    return (x + (side[0] * u + front[0] * v) * k, y + (side[1] * u + front[1] * v) * k)


def _foot(h, cell, x, y, turn, gap=3.0):
    """A cliff piece's place: from (x, y) toward the rock while the ground keeps within
    2 px of its level there, then `gap` px back out (its origin on the level foot)"""
    _, front = _frame(turn)
    level = height_at(h, cell, x, y)
    d = 0.0
    while d < 120 and abs(height_at(h, cell, x - front[0] * (d + 1),
                                    y - front[1] * (d + 1)) - level) < 2.0:
        d += 1
    d -= gap
    return int(round(x - front[0] * d)), int(round(y - front[1] * d))


def _rise_behind(h, cell, x, y, turn, at=ROCK):
    _, front = _frame(turn)
    return height_at(h, cell, x - front[0] * at, y - front[1] * at) - height_at(h, cell, x, y)


def hosts(prop_types, h, cell, seed):
    """The pieces but the steam: [type, x, y, scale, turn, variant]"""
    rng = np.random.default_rng(seed)
    works, prop = prop_types.index(WORKS), prop_types.index(PROP)
    out = []
    for variant, x, y, turn, scale in CLIFF_PIECES:
        fx, fy = _foot(h, cell, x, y, turn)
        out.append([works, fx, fy, scale, turn, variant])
    for x, y, turn in DROPS:
        fx, fy = _foot(h, cell, x, y, turn)
        rise = _rise_behind(h, cell, fx, fy, turn)
        scale = max(DROP_MIN, int(round(100 * rise / (DROP_TOP * DRAWN))))
        out.append([prop, fx, fy, scale, turn, DROP])
    for a, b, turn, scale in WALL_RUNS:
        a, b = np.array(a, float), np.array(b, float)
        length = float(np.hypot(*(b - a)))
        step = WALL_SECTION * scale / 100.0
        n = max(1, int(round(length / step)))
        way = (b - a) / length
        for k in range(n):
            px, py = a + way * (k + 0.5) * length / n
            fx, fy = _foot(h, cell, px, py, turn)
            out.append([prop, fx, fy, scale, turn, WALLPIPE])
    for variant, x, y, turn, scale in GROUND_WORKS:
        out.append([works, x, y, scale, turn, variant])
    for variant, x, y, turn, scale in GROUND_PROPS:
        out.append([prop, x, y, scale, turn, variant])
    (a, b, turn) = CORNICE_RUN
    a, b = np.array(a, float), np.array(b, float)
    length = float(np.hypot(*(b - a)))
    n = max(1, int(round(length / SECTION)))
    way = (b - a) / length
    for k in range(n):
        px, py = a + way * (k + 0.5) * length / n
        out.append([prop, int(round(px)), int(round(py)),
                    int(round(100 * length / n / SECTION)), turn, PIPE])
    for x, y in GAUGES:
        out.append([prop, x, y, int(rng.integers(105, 121)), int(rng.integers(0, 360)),
                    GAUGE])
    for x, y in VENTS:
        out.append([prop, x, y, int(rng.integers(110, 131)), int(rng.integers(0, 360)),
                    VENT])
    return out


#: Each host's steam: (type, its variant's bit) -> the steam's variant
STEAM_OF = {(WORKS, STACK): S_STACK, (WORKS, ENGINE): S_ENGINE,
            (WORKS, GANTRY): S_GANTRY, (PROP, GAUGE): S_GAUGE, (PROP, VENT): S_VENT,
            (PROP, BOILER): S_BOILER, (PROP, DROP): S_DROP}
#: gorge_works.py's pieces given steam: the tower (gorgeworks 4) and the gear block (8)
OLD_STEAM = {4: S_TOWER, 8: S_BLOCK}


def steam(prop_types, pieces_, old):
    """The steam over the pieces (`old`: gorge_works.py's, the tower's and the gear
    block's): [gorgesteam, x, y, scale, turn, variant] each at its host's place"""
    steam_t = prop_types.index(STEAM)
    out = []
    for p in pieces_:
        name = prop_types[p[0]]
        for (t, bit), s in STEAM_OF.items():
            if t == name and p[5] & bit and not (t == WORKS and p[5] & TRAIN):
                out.append([steam_t, p[1], p[2], p[3], p[4], s])
    for p in old:
        if prop_types[p[0]] == WORKS and p[5] in OLD_STEAM:
            out.append([steam_t, p[1], p[2], p[3], p[4], OLD_STEAM[p[5]]])
    return out


def pieces(prop_types, h, cell, seed, old=()):
    """Every piece of the enriched decor and its steam"""
    out = hosts(prop_types, h, cell, seed)
    return out + steam(prop_types, out, old)


def _parts(name, variant):
    """The shapes of a piece's variant's parts (SHAPES' keys)"""
    if name == STEAM:
        return []
    return [(name, bit) for (t, bit) in SHAPES if t == name and (
        variant & bit if bit != PIPE or name != PROP else variant == PIPE)]


def drawn(p, types):
    """A piece's drawn boxes' corners and edge points on the map, each with its lowest
    point's height (px over its ground)"""
    name = types[p[0]]
    out = []
    for key in _parts(name, p[5]):
        for x0, x1, y0, y1, z in SHAPES[key][0]:
            for u in np.linspace(x0, x1, 4):
                for v in np.linspace(y0, y1, 3):
                    out.append(to_map(p[1], p[2], p[4], p[3], u, v) +
                               (z * DRAWN * p[3] / 100.0,))
    return out


def _solid(p, types):
    """A piece's solid (island.ts SOLID_VARIANTS as its variant has it): points"""
    name = types[p[0]]
    keys = _parts(name, p[5])
    shapes = [SHAPES[k][1] for k in keys if SHAPES[k][1] is not None]
    pts = []
    for shape in shapes:
        if isinstance(shape, (int, float)):
            for a in np.linspace(0, 2 * math.pi, 9)[:-1]:
                pts.append(to_map(p[1], p[2], p[4], p[3], shape * math.cos(a),
                                  shape * math.sin(a)))
            pts.append((p[1], p[2]))
        else:
            for bx, by, hx, hy in shape:
                for u in (-1, 0, 1):
                    for v in (-1, 0, 1):
                        pts.append(to_map(p[1], p[2], p[4], p[3], bx + u * hx,
                                          by + v * hy))
    return pts


def lay(props, prop_types, h, attrs, cell, seed):
    """The enriched decor on the island as exported (after gorge_works.py): the plants
    and stones under a piece removed, the pieces added"""
    if any(t not in prop_types for t in TYPES):
        return props
    old = [p for p in props if prop_types[p[0]] == WORKS]
    new = pieces(prop_types, h, cell, seed, old)
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    spots = [(x, y) for q in new for x, y, _ in drawn(q, prop_types)]
    spots = np.asarray(spots) if spots else np.zeros((0, 2))
    kept = []
    for p in props:
        if p[0] in natural and len(spots) and \
                np.min(np.hypot(spots[:, 0] - p[1], spots[:, 1] - p[2])) < CLEAR:
            continue
        kept.append(p)
    count = {t: sum(prop_types[q[0]] == t for q in new) for t in TYPES}
    print("gorge machines: %d pieces (%d gorgeworks, %d gorgeprop, %d gorgesteam), %d "
          "plants and stones removed under them" % (
              len(new), count[WORKS], count[PROP], count[STEAM], len(props) - len(kept)))
    return kept + new


def light_spots():
    """The enriched decor's lanterns and fires warming the ground at night (map px):
    the gantries' two lanterns, the boilers' fireboxes (gorge_works.py light)"""
    out = []
    for variant, x, y, turn, scale in GROUND_WORKS:
        if variant == GANTRY:
            for sx in (-1, 1):
                out.append(to_map(x, y, turn, scale, sx * 43.0, 0.0))
    for variant, x, y, turn, scale in GROUND_PROPS:
        if variant == BOILER:
            out.append(to_map(x, y, turn, scale, -13.6, 0.0))
    return out


def check(info, h, attrs, props, features=None):
    """An exported island's enriched decor: (problems, report). Every piece there; no
    piece's drawn box on the track, a deck, the wall's sheet nor in the water; the
    pieces on the ground on even ground, those with no solid over the kart; the
    gantries' pipes high over their road; the great gears out of their rock and set
    in it; the steam on its hosts"""
    from gorge_wall import EDGE_X, SHEET_Y
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if any(t not in types for t in TYPES):
        return ["the gorge's machines: no %s among the island's prop types" %
                " nor ".join(TYPES)], report
    decks = info.get("decks", [])
    old = [p for p in props if types[p[0]] == WORKS and p[5] & 63]
    want = pieces(types, h, cell, 0, old)
    key = lambda p: (p[0], p[1], p[2], p[5])  # noqa: E731
    wanted = sorted(key(p) for p in want)
    # (this decor's pieces: the variants of its own, gorge_works.py's 6 bits and
    # gorge_sky.py's airship apart)
    mine = [p for p in props if (types[p[0]] == STEAM and not p[5] & (S_SPRINGS | S_LAVA)) or (
        types[p[0]] == WORKS and 64 <= p[5] < AIRSHIP) or (
        types[p[0]] == PROP and p[5] >= 128) or (
        types[p[0]] == PROP and p[5] == PIPE and (p[0], p[1], p[2], p[5]) in set(wanted))]
    if sorted(key(p) for p in mine) != wanted:
        problems.append("the gorge's machines: %d pieces on the island, %d wanted (or "
                        "elsewhere)" % (len(mine), len(want)))
    rows, cols = np.asarray(attrs).shape
    sheet = (EDGE_X - 310.3 - SHEET_MARGIN, EDGE_X + SHEET_MARGIN,
             SHEET_Y[0] - SHEET_MARGIN, SHEET_Y[1] + SHEET_MARGIN)

    def flag(x, y):
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        return int(attrs[j, i])

    hosts_at = {(p[1], p[2]) for p in mine if types[p[0]] != STEAM}
    hosts_at |= {(p[1], p[2]) for p in old}
    seen = {"on track": 0, "gantry": [], "gear out": []}
    for p in mine:
        name, variant = types[p[0]], p[5]
        what = "%s %d at (%d, %d)" % (name, variant, p[1], p[2])
        if name == STEAM:
            if (p[1], p[2]) not in hosts_at:
                problems.append("%s: no piece under it" % what)
            continue
        ground = height_at(h, cell, p[1], p[2])
        pts = drawn(p, types)
        gantry = name == WORKS and variant & GANTRY
        for x, y, z in pts:
            f = flag(x, y)
            if f & (A_ROAD | A_BRIDGE):
                problems.append("%s: drawn on the track at (%d, %d)" % (what, x, y))
                break
            if sheet[0] <= x <= sheet[1] and sheet[2] <= y <= sheet[3]:
                problems.append("%s: on the wall's sheet at (%d, %d)" % (what, x, y))
                break
            if any(deck_at(d, x, y) is not None for d in decks):
                problems.append("%s: on or under a deck at (%d, %d)" % (what, x, y))
                break
            if f & A_WATER and z < 1.0:
                problems.append("%s: stands in the water at (%d, %d)" % (what, x, y))
                break
        solid = _solid(p, types)
        if solid:
            g = [height_at(h, cell, x, y) for x, y in solid]
            if max(g) - min(g) > UNEVEN:
                problems.append("%s: the ground %.1f px uneven under it" % (
                    what, max(g) - min(g)))
        lowest = min(z for _, _, z in pts)
        if not solid and lowest < OVER_KART:
            problems.append("%s: no solid, %.1f px over the ground (%d wanted)" % (
                what, lowest, OVER_KART))
        if gantry:
            # (its pipes over the road between its towers: the road's height under them)
            top = ground + GANTRY_UNDER * DRAWN * p[3] / 100.0
            road = max(height_at(h, cell, *to_map(p[1], p[2], p[4], p[3], u, 0))
                       for u in np.linspace(-44, 44, 23))
            seen["gantry"].append(top - road)
            if top - road < GANTRY_CLEAR:
                problems.append("%s: its pipes %.0f px over the road (%d wanted)" % (
                    what, top - road, GANTRY_CLEAR))
        if name == WORKS and variant & CLIFF:
            # (the great gear's face out of the rock, its bearing set in it)
            k = DRAWN * p[3] / 100.0
            out = 0
            n = 0
            for r in (0.0, 0.5, 1.0):
                for a in np.linspace(0, 2 * math.pi, 13)[:-1]:
                    u, w = r * GEAR[1] * math.cos(a), GEAR[0] + r * GEAR[1] * math.sin(a)
                    x, y = to_map(p[1], p[2], p[4], p[3], u, 2.6)
                    out += ground + w * k > height_at(h, cell, x, y) + 1.0
                    n += 1
            seen["gear out"].append(out / n)
            if out / n < GEAR_OUT:
                problems.append("%s: %.0f %% of its gear out of the rock" % (
                    what, 100 * out / n))
            if not variant & FRAME and _rise_behind(h, cell, p[1], p[2], p[4]) < ROCK:
                problems.append("%s: no rock behind it" % what)
    count = {t: sum(types[q[0]] == t for q in mine) for t in TYPES}
    report["machines"] = "%d pieces (%d gorgeworks, %d gorgeprop, %d gorgesteam); the " \
        "gantries' pipes %s px over their road; the great gears %s %% out of the " \
        "rock" % (len(mine), count[WORKS], count[PROP], count[STEAM],
                  "/".join("%.0f" % g for g in seen["gantry"]),
                  "/".join("%.0f" % (100 * g) for g in seen["gear out"]))
    return problems, report


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    from check_island import load
    argv = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    info, heights, attrs, _, props = load(base)
    if "--write" in sys.argv:
        # (the island as exported, gorge_works.py's pieces laid (--write) before: this
        # decor's taken out and laid again in its regions' props: no export)
        from island1_map import SEED
        types = info["propTypes"]
        for t in TYPES:
            if t not in types:
                types.append(t)
        mine = {types.index(t) for t in TYPES}
        steam_t = types.index(STEAM)
        props = [p for p in props if not ((p[0] == steam_t and not p[5] & (S_SPRINGS | S_LAVA)) or (
            p[0] in mine and types[p[0]] == WORKS and 64 <= p[5] < AIRSHIP) or (
            p[0] in mine and types[p[0]] == PROP and p[5] >= 128))]
        wanted = {(q[1], q[2]) for q in hosts(types, heights, info["cell"], 0)
                  if q[5] == PIPE}
        props = [p for p in props if not (types[p[0]] == PROP and p[5] == PIPE and
                                          (p[1], p[2]) in wanted)]
        props = lay(props, types, heights, attrs, info["cell"], SEED + 3700)
        raw = json.load(open(os.path.join(base, "island.json")))
        raw["propTypes"] = types
        json.dump(raw, open(os.path.join(base, "island.json"), "w"),
                  separators=(",", ":"))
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
        info, heights, attrs, _, props = load(base)
        print("written: %s" % base)
    problems, report = check(info, heights, attrs, props)
    for line in report.values():
        print(line)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
