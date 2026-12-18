"""
Gorge rouage's copper mine, « Mine de la Veine rousse »: a remarkable place dug into
the rock between the gorge's two arms, its mouth on the west arm's east bank at the
water's level (the point asked: ENTRY, on the bank, 56 px in front of the mouth's face
in the cliff), its galleries level under the plateau's south edge and its spur's
tiers (222 and 172 px): never deep, never a maze, each branch short and ending in a
room or a clear dead end, the trunk's rails and lanterns leading back to the mouth.

    the bank (ENTRY, ~102 px) -> the mouth in the cliff (MOUTH: a timber frame, a
    rough rock headwall, two lanterns, the mine's board, rails out onto the bank, a
    wagon of ore beside them) -> the trunk east (432 px, a lantern every other set of
    timbers) -> three junctions:
      - south: « le puits », a gallery (171 px) ending under an air shaft, a ray of
        daylight down to the floor;
      - north: « la salle du filon », a room (72 x 120 px) whose walls hold small
        clusters of copper ore (dull nuggets, a little verdigris), a loaded wagon,
        picks;
      - south: « la salle des wagonnets », a short gallery then a room with three
        wagons on their sidings;
    -> the trunk's end, the working face (ore on each wall), fallen in, in part

Its life (no new type, nothing solid, moved by the engine on the hub's clock): a wagon
rolling to and fro on the wagon room's east siding (ROLLING, off the lane), the air
shaft's lift (LIFT: a cage on its cable over the kart's camera, its pulley), drops
falling from three segments' roofs into puddles (DRIPS), and its bats (COLONIES: `bat`
props, the island's species, hung under the trunk's end's roof and the vein room's,
flying off when a kart comes near; their random numbers SEED + 4500).

Rubble here and there (RUBBLE): heaps at the walls' feet, blocks in the junctions'
corners, rock fallen in the rooms' back corners, the trunk's end caved in at its
corners; their high parts (over 2 px) all off the lanes (RUBBLE_CLEAR), only their
low gravel reaches them: nothing stops the kart (no solid in the mine).

The galleries are `open` tunnels (hub-tunnels.ts): a kart in their band is on their
floor (FLOOR, level everywhere), but only within ROOF px of it (`roof`): the karts on
the rock over them (the tiers, the plateau) drive on as if they were not there. Their
ends are `shut` (the rock), but the trunk's mouth; where their bands overlap (a
junction, a room off its gallery) a kart is on any of their lanes (`galleryGround`).
The rock over every band at least COVER px over the floor (the relief is not raised:
the plan keeps under it); the mouth's face as tunnels.py's portals: the strip's facets
left out (A_PORTAL), the ground over it capped at HEAD px over the floor (its headwall's
top), rising SIDE px per px behind it (the cliff is sheer there: a small scar over the
mouth); the bank in front brought to the floor (APPROACH); no water touched.

The pieces: `gorgemine`, the only new prop type (hub-props.ts gorgeMineParts), a bit
of its 6th number each (BITS), all standing on the galleries' floor (hub-tunnels.ts
TUNNEL_PROPS): segments of gallery (rough rock walls, a flat roof of planks on its
timber set, rails, a lantern, ore, rubble), junctions
(the trunk's walls open on a side, the rails' switch, a board « sortie » with an
arrow to the mouth), rooms, the mouth, wagons (loaded with ore or empty), tools; no
solid but the wagon outside on the bank (SOLID_VARIANTS: the galleries' walls are
their lanes' edges; a solid has no height, the karts on the rock over a room would
hit it). The lanterns are real lights in the game (hub-lamps.ts: a few lights hung
on those nearest the kart in the mine, GORGE_MINE.lanterns), not the glow map (one
map for every height: it would light the plateau over the mine).

island1_map.py's export calls `lay` right after Gorge rouage's back way (the last of
the tunnels: the others keep their indexes; its random numbers SEED + 4100 to 4190,
the rubble's and the more ore's SEED + 4200),
`site` with the gorge's places' sites; gorge_places.py keeps its animals off the mine
(`footprint`); check_island.py calls `check`. `python tools/hub/gorge_mine.py [island
dir]` checks an exported island.
"""

import math
import sys

import numpy as np
from scipy import ndimage

from tunnels import A_PORTAL, A_TUNNEL, AIRBORNE

#: The point asked (px): on the bank, the site (the « Lieu » panel, the big map)
ENTRY = (19620.0, 17242.0)
NAME = "Mine de la Veine rousse"
SITE_ID = "gorge-mine"
#: The mine's floor (px: the bank's level at its mouth), the engine's roof over it (a
#: kart higher by more is on the rock over it, hub-tunnels.ts `roof`)
FLOOR = 102.0
ROOF = 40.0
#: The mouth's face in the cliff (px), the trunk going in east from it
MOUTH = (19676.0, 17242.0)
#: The lanes (half, px: the drawn walls 33 px out, their timber sets' posts 30, a kart
#: 4 px wide each side) and the bands (half, px: the floor under the camera, 8 px
#: behind the kart; the pieces off the lane), a gallery's, a room's (drawn walls 66 px
#: out, its wagons beyond the lane, 46 px out and more)
LANE, BAND = 26.0, 40.0
ROOM_LANE, ROOM_BAND = 40.0, 72.0
#: The galleries (engine tunnels, map px): name, a, b, lane, band, shut ends. Their
#: ends 6 px short of the drawn walls (a kart's nose); a room's way in (`-acces`) 5 px
#: into the room's lane
GALLERIES = [
    ("tronc", (19676.0, 17242.0), (20090.0, 17242.0), LANE, BAND, (False, True)),
    ("filon-acces", (19922.0, 17242.0), (19922.0, 17198.0), LANE, BAND, (True, True)),
    ("filon", (19922.0, 17203.0), (19922.0, 17143.0), ROOM_LANE, ROOM_BAND, (True, True)),
    ("puits", (19790.0, 17242.0), (19790.0, 17413.0), LANE, BAND, (True, True)),
    ("wagons-acces", (20006.0, 17242.0), (20006.0, 17334.0), LANE, BAND, (True, True)),
    ("wagons", (20006.0, 17329.0), (20006.0, 17389.0), ROOM_LANE, ROOM_BAND,
     (True, True)),
]
#: The pieces' variant bits (hub-props.ts GORGE_MINE.bits)
#: (a segment; its lantern, its end shut, a vein on its left / right wall; a segment
#: under the air shaft; a junction (its gap on its left), its board's arrow to its
#: front / back; a room, its veins; the mouth; a wagon, its ore, tools; the wagon
#: outside: its solid)
#: (the rubble: a heap at a segment's left / right wall's foot, blocks in a junction's
#: corners, a room's rubble, a gallery's end fallen in)
#: (its life, moved on the hub's clock by the engine (hub-props.ts mineMaterial): a
#: wagon rolling to and fro on a siding with its load, the air shaft's lift (its cage
#: on its cable, its pulley), drops falling from the roof into puddles)
SEG, LAMP, END, VEIN_L, VEIN_R, SHAFT, JUNCTION, ARROW_FWD, ARROW_BACK, ROOM, \
    ROOM_VEINS, MOUTH_BIT, CART, ORE, TOOLS, OUTSIDE, HEAP_L, HEAP_R, BLOCKS, \
    ROOM_RUBBLE, CAVE_IN, ROLLING, LIFT, DRIPS = (1 << k for k in range(24))
#: The rubble's high parts (over 2 px, model units: hub-props.ts GORGE_MINE.rubble):
#: capsules (bit, x0, y0, x1, y1, radius) in their piece's frame; their low gravel only
#: reaches a lane
RUBBLE = [
    (HEAP_L, -20.7, -14, -20.7, -3, 2),
    (HEAP_R, 20.7, 3, 20.7, 14, 2),
    (BLOCKS, 20.4, -24, 20.4, -24, 1.7),
    (BLOCKS, 20.4, 22.5, 20.4, 22.5, 1.7),
    (BLOCKS, -20.4, -25.6, -20.4, -25.6, 1.7),
    (BLOCKS, -20.4, 25.8, -20.4, 25.8, 1.7),
    (ROOM_RUBBLE, -44, -24, -44, -24, 9.5),
    (ROOM_RUBBLE, 44, -24, 44, -24, 9.5),
    (ROOM_RUBBLE, -41.5, 20, -41.5, 20, 2.3),
    (ROOM_RUBBLE, 41.5, -8, 41.5, -8, 2.3),
    (CAVE_IN, -22, -16, -22, -16, 4.5),
    (CAVE_IN, 22, -16, 22, -16, 4.5),
    (CAVE_IN, -20.7, -14, -20.7, -5, 2),
    (CAVE_IN, 20.7, -14, 20.7, -5, 2),
]
#: px: the rubble's high parts this far at least off every lane (a kart's side on it)
RUBBLE_CLEAR = 1.5
#: The openings of the pieces' shells (model units, hub-props.ts GORGE_MINE.ports): (bit,
#: x, y, nx, ny), the middle of the opening on the floor and its way out, `WALL` either
#: side, up to the roof: a segment's two ends (its -y one shut by END), the shaft's way
#: in, a junction's two ends and its branch, a room's way in (its front wall's opening,
#: flush with its floor's edge), the mouth's way in (its front: the open air). Each
#: meets another piece's, facing it: the check measures the gap between them
PORTS = [
    (SEG, 0, 16, 0, 1),
    (SEG, 0, -16, 0, -1),
    (SHAFT, 0, 16, 0, 1),
    (JUNCTION, 0, 28, 0, 1),
    (JUNCTION, 0, -28, 0, -1),
    (JUNCTION, -22, 0, -1, 0),
    (ROOM, 0, 24, 0, 1),
    (MOUTH_BIT, 0, -16, 0, -1),
]
#: px: the most gap between two pieces' openings meeting (their walls, floor and roof
#: continuous: no slit seen through); px within which two openings are a joint
JOINT_GAP = 0.05
JOINT_NEAR = 6.0
#: The pieces (model units drawn 1.5 px at scale 100: hub-props.ts GORGE_MINE): a
#: gallery's walls 22 out, a segment 32 long, a junction 56, a room 48 (its walls 44
#: out), the mouth's hood 16 deep
DRAWN = 1.5
WALL = 22 * DRAWN
SEG_LEN, JUNCTION_LEN, ROOM_LEN, HOOD = 32 * DRAWN, 56 * DRAWN, 48 * DRAWN, 16 * DRAWN
#: The mouth's lining (model units, hub-props.ts GORGE_MINE.lining): its face at FACE
#: out of the trunk's face line, out to `side` either side, up to `top`; a cheek either
#: side of the way in from `cheek[0]` to `cheek[1]` out, from the face to `out` in front
#: of it, its top sloping from `top` to `low` there; a lid over the face's top back to
#: `lid` behind it. The island's facets left out round the face (STRIP) must have their
#: rims within it (`lining`): in front of the face within a cheek, under its top (or on
#: the floor, under the apron: APRON); behind it under the lid; the lid's and the face's
#: edges in the relief (its ground over `top` there): no sky, no cliff's back seen
#: between the mouth and the cliff
LINING = dict(side=48.0, top=50.0, cheek=(25.3, 33.0), out=8.4, low=14.0, lid=20.0)
FACE = 0.4
#: The apron in front of the face (model units, GORGE_MINE.apron: half wide, out)
APRON = (31.0, 9.0)
#: px: a rim on the floor within this of it (under the apron)
RIM_FLOOR = 1.0
#: The mouth's face: its strip of left-out facets (px along the trunk: before, after
#: the face; half), the ground over it at most HEAD px over the floor within HEAD_HALF
#: px of the axis, rising SIDE px per px beyond (behind it, beside it)
STRIP = (16.0, 20.0, 44.0)
HEAD = 72.0
HEAD_HALF = 52.0
SIDE = 4.0
#: The bank in front of the mouth: brought to the floor over APPROACH px out of the
#: face, CORE px either side of the axis, its sides SLOPE px per px to the ground beside
#: (within REACH px)
APPROACH = 60.0
CORE = 40.0
SLOPE = 1.3
REACH = 100.0
#: px: a prop this close to the approach or the strip removed
CLEAR = 12.0
#: The checks: the rock over every band at least COVER px over the floor (past the
#: mouth's strip), nothing of the track, its decks, its wall's sheet, a road or another
#: tunnel within MARGIN px of the mine's footprint, the bank in front of the mouth
#: within LEVEL px of the floor
COVER = 60.0
MARGIN = 48.0
LEVEL = 3.0
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40


def _frame(a, b):
    a, b = np.asarray(a, float), np.asarray(b, float)
    length = float(np.hypot(*(b - a)))
    u = (b - a) / length
    return a, u, np.array([-u[1], u[0]]), length


def _turn(front):
    """A piece's turn (degrees: 0 its front (+y) to the north, 90 to the west) for its
    front toward `front` (a map direction)"""
    return int(round(math.degrees(math.atan2(-front[0], -front[1])))) % 360


def pieces(prop_types, seed):
    """The mine's pieces: [type, x, y, scale, turn, variant] (map px). Every gallery
    piece's front (+y) toward the mouth (the trunk's) or the trunk (a branch's); its
    model's +x is then its front turned a quarter clockwise on the map"""
    kind = prop_types.index("gorgemine")
    rng = np.random.default_rng(seed)
    # (the rubble's and the more ore's choices: their own numbers, SEED + 4200, the
    # others' kept)
    more = np.random.default_rng(seed + 100)
    heap = lambda: (HEAP_L, HEAP_R)[int(more.integers(0, 2))]  # noqa: E731
    out = []

    def put(x, y, front, variant):
        out.append([kind, int(round(x)), int(round(y)), 100, _turn(front), int(variant)])

    # The trunk east from the face, its front west: the model's +x the north
    a, u, n, _ = _frame(MOUTH, (MOUTH[0] + 1, MOUTH[1]))
    west = -u
    put(*a, west, MOUTH_BIT)
    at = lambda t: a + t * u  # noqa: E731
    # (its pieces along it: px from the face, what each is)
    t = HOOD
    # (a junction's gap on its model's left (-x): south for a front to the west, north
    # for a front to the east (its board's arrow then to its back, the mouth))
    # (its end fallen in, in part; a heap by the mouth's first segment, off its lantern's
    # wall; blocks in the corners of two of its three junctions)
    trunk = [("seg", LAMP | HEAP_R), ("south", 0), ("seg", 0), ("north", 0), ("south", 0),
             ("seg", LAMP | END | VEIN_L | VEIN_R | CAVE_IN)]
    bare = int(more.integers(0, 3))
    junctions = []
    for k, (what, bits) in enumerate(trunk):
        length = SEG_LEN if what == "seg" else JUNCTION_LEN
        c = at(t + length / 2)
        blocks = BLOCKS if len(junctions) != bare else 0
        if what == "seg":
            # (ore now and then on its walls, never at the mouth; a heap)
            if k == 2:
                # (drops falling from its roof into two puddles)
                bits |= (VEIN_L, VEIN_R)[int(rng.integers(0, 2))] | heap() | DRIPS
            put(*c, west, SEG | bits)
        elif what == "south":
            put(*c, west, JUNCTION | ARROW_FWD | blocks)
            junctions.append(c)
        else:
            put(*c, u, JUNCTION | ARROW_BACK | blocks)
            junctions.append(c)
        t += length
    # The branches: their front toward the trunk (north for the south ones)
    wall = WALL
    s1, north, s2 = junctions
    # (« le puits », south: two segments, the third under the shaft)
    south = np.array([0.0, 1.0])
    # (ore on the first's right wall (its lantern on its left), a heap on each)
    for k, bits in enumerate((SEG | LAMP | VEIN_R | HEAP_R,
                              SEG | (VEIN_R if rng.integers(0, 2) else VEIN_L) | heap()
                              | DRIPS,
                              SHAFT | END | HEAP_L | LIFT)):
        c = s1 + south * (wall + SEG_LEN * (k + 0.5))
        put(*c, -south, bits)
    # (« la salle du filon », north: the room on the trunk's wall)
    up = np.array([0.0, -1.0])
    room = north + up * (wall + ROOM_LEN / 2)
    put(*room, -up, ROOM | ROOM_VEINS | ROOM_RUBBLE)
    put(room[0] - 52, room[1] + 8, -up, CART | ORE)
    put(room[0] + 50, room[1] + 14, -up, TOOLS)
    # (« la salle des wagonnets », south: a segment, the room)
    c = s2 + south * (wall + SEG_LEN / 2)
    put(*c, -south, SEG | LAMP | VEIN_R | HEAP_L | DRIPS)
    room = s2 + south * (wall + SEG_LEN + ROOM_LEN / 2)
    put(*room, -south, ROOM | ROOM_RUBBLE)
    put(room[0] - 52, room[1] - 14, -south, CART | ORE)
    put(room[0] - 52, room[1] + 16, -south, CART)
    # (the one on the east siding rolling to and fro on it, off the lane: ROLLING)
    put(room[0] + 52, room[1] + 3, -south, ROLLING)
    put(room[0] + 50, room[1] - 22, -south, TOOLS)
    # The wagon outside, on its rails beside the mouth's (on the bank, south)
    put(MOUTH[0] - 36, MOUTH[1] + 36, west, CART | ORE | OUTSIDE)
    return out


#: The bats' colonies (wildlife.py's `bat`, the same species in the notebook: four
#: to a prop, hung head down from the roof, flying off in a cloud when a kart comes
#: within ~50 px, back to their roost after a few seconds, hub-mine-bats.ts): their
#: hue CAVE_BAT (grey, under a gallery's roof) or CAVE_BAT + 1 (brown, a room's), its
#: roof's height and the box they fly in (hub-wildlife.ts CAVE_BATS); (x, y, hue,
#: turn): the trunk's end (along it), the vein room's two bays between its beams
CAVE_BAT = 2
COLONIES = [
    (20060.0, 17242.0, CAVE_BAT, 0),
    (19922.0, 17162.5, CAVE_BAT + 1, 90),
    (19922.0, 17183.5, CAVE_BAT + 1, 90),
]
#: px: a colony's foot moved by up to this across its gallery (its random numbers);
#: their props' scale (a bat 4.5 to 5 px across: seen hung in the dark)
COLONY_JITTER = 4.0
COLONY_SCALES = (58, 64)


def colony(prop_types, seed):
    """The mine's bats: [type, x, y, scale, turn, hue] (map px), their own random
    numbers (SEED + 4500)"""
    if "bat" not in prop_types:
        return []
    kind = prop_types.index("bat")
    rng = np.random.default_rng(seed)
    out = []
    for x, y, hue, turn in COLONIES:
        jitter = float(rng.uniform(-COLONY_JITTER, COLONY_JITTER))
        # (across its gallery: y for the trunk's, x for the room's)
        dx, dy = (0.0, jitter) if turn == 0 else (jitter, 0.0)
        scale = int(rng.integers(COLONY_SCALES[0], COLONY_SCALES[1] + 1))
        out.append([kind, int(round(x + dx)), int(round(y + dy)), scale, turn, hue])
    return out


def rubble(props, kind):
    """The rubble's high parts of the mine's pieces (map px): [(x0, y0, x1, y1, radius)]
    (RUBBLE in each piece's frame, turned and scaled as hub-props.ts places it)"""
    out = []
    for p in props:
        if p[0] != kind:
            continue
        r = math.radians(p[4])
        c, s = math.cos(r), math.sin(r)
        k = DRAWN * p[3] / 100

        def place(mx, my):
            # (the scene's y up: the map's down)
            return p[1] + k * (mx * c - my * s), p[2] - k * (mx * s + my * c)

        for bit, x0, y0, x1, y1, radius in RUBBLE:
            if int(p[5]) & bit:
                out.append((*place(x0, y0), *place(x1, y1), radius * k))
    return out


def ports(props, kind):
    """The openings of the mine's pieces (map px): [(piece, x, y, nx, ny)] (PORTS in
    each piece's frame, turned and scaled as hub-props.ts places it; a segment's far
    end shut by END left out)"""
    out = []
    for k, p in enumerate(props):
        if p[0] != kind:
            continue
        r = math.radians(p[4])
        c, s = math.cos(r), math.sin(r)
        scale = DRAWN * p[3] / 100
        for bit, mx, my, nx, ny in PORTS:
            if not int(p[5]) & bit:
                continue
            if bit == SEG and my < 0 and int(p[5]) & END:
                continue
            # (the scene's y up: the map's down)
            out.append((k, p[1] + scale * (mx * c - my * s), p[2] - scale * (mx * s + my * c),
                        nx * c - ny * s, -(nx * s + ny * c)))
    return out


def joints(props, kind):
    """The joints between the mine's pieces: (gaps (px, one per opening: to the
    nearest other piece's opening facing it), openings with none within JOINT_NEAR px
    (but the mouth's way in... none: the mouth's front is not an opening))"""
    openings = ports(props, kind)
    gaps, alone = [], []
    for k, x, y, nx, ny in openings:
        best = math.inf
        for k2, x2, y2, nx2, ny2 in openings:
            if k2 == k or nx * nx2 + ny * ny2 > -0.99:
                continue
            best = min(best, math.hypot(x2 - x, y2 - y))
        if best > JOINT_NEAR:
            alone.append((round(x), round(y)))
        else:
            gaps.append(best)
    return gaps, alone


def rubble_clearance(capsules):
    """px: the least room between the rubble's high parts and the galleries' lanes
    (negative: on one)"""
    least = math.inf
    for x0, y0, x1, y1, radius in capsules:
        steps = max(1, int(math.hypot(x1 - x0, y1 - y0)))
        for i in range(steps + 1):
            q = np.array([x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps])
            for _, a, b, lane, _, shut in GALLERIES:
                a, u, n, length = _frame(a, b)
                t, s = float((q - a) @ u), float((q - a) @ n)
                lo = 0.0 if shut[0] else -APPROACH
                d = math.hypot(max(0.0, lo - t, t - length), max(0.0, abs(s) - lane))
                least = min(least, d - radius)
    return least


def footprint(shape, cell, margin=0.0):
    """The mine's points (bool, the island's grid): its bands (|across| <= band, from
    APPROACH px out of the mouth to past each end), `margin` px round them"""
    rows, cols = shape
    out = np.zeros(shape, bool)
    for _, a, b, _, band, shut in GALLERIES:
        a, u, n, length = _frame(a, b)
        reach = band + margin
        ends = np.array([a - (0 if shut[0] else APPROACH) * u - reach * u,
                         a + (length + reach) * u])
        x0, y0 = ends.min(axis=0) - reach
        x1, y1 = ends.max(axis=0) + reach
        win = (slice(max(0, int(y0 // cell)), min(rows, int(y1 // cell) + 2)),
               slice(max(0, int(x0 // cell)), min(cols, int(x1 // cell) + 2)))
        jj, ii = np.mgrid[win]
        rx, ry = ii * cell - a[0], jj * cell - a[1]
        t, s = rx * u[0] + ry * u[1], rx * n[0] + ry * n[1]
        lo = -(0 if shut[0] else APPROACH)
        dt = np.maximum(0.0, np.maximum(lo - t, t - length))
        ds = np.maximum(0.0, np.abs(s) - band)
        out[win] |= np.hypot(dt, ds) <= margin
    return out


def tunnels():
    """island.json's `tunnels` of the mine (the galleries, level, open under a roof)"""
    out = []
    for _, a, b, lane, band, shut in GALLERIES:
        out.append({"a": [int(round(a[0])), int(round(a[1])), FLOOR],
                    "b": [int(round(b[0])), int(round(b[1])), FLOOR],
                    "half": lane, "width": band, "open": True, "roof": ROOF,
                    "shut": list(shut)})
    return out


def lay(fin, cell, prop_types, props, seed, own=None):
    """The mine laid into fin (its heights in front of the mouth and over its face, its
    flags: A_PORTAL, A_TUNNEL, fin["tunnel"], fin["keep"]). Returns (props: those on
    the approach and in the strip removed (but the birds), the pieces added;
    the galleries, island.json's `tunnels`). `own`: the gorge's relief (its points in
    fin["circuit"], shaped here)"""
    h = fin["h"]
    rows, cols = h.shape
    a, u, n, _ = _frame(MOUTH, (MOUTH[0] + 1, MOUTH[1]))
    pad = REACH + APPROACH
    win = (slice(max(0, int((a[1] - pad) // cell)), min(rows, int((a[1] + pad) // cell) + 2)),
           slice(max(0, int((a[0] - pad) // cell)), min(cols, int((a[0] + pad) // cell) + 2)))
    jj, ii = np.mgrid[win]
    rx, ry = ii * cell - a[0], jj * cell - a[1]
    t, s = rx * u[0] + ry * u[1], rx * n[0] + ry * n[1]
    circuit = fin["circuit"] if own is None else fin["circuit"] & ~own
    fixed = (fin["road"] | fin["water"] | fin["lava"] | circuit | fin["bridge"] |
             fin["sea"])[win]
    ground = h[win].copy()
    new = ground.copy()
    # The bank in front of the mouth at the floor's level, its sides eased
    out = np.hypot(np.maximum(0.0, -APPROACH - t), np.maximum(0.0, np.abs(s) - CORE))
    near = (t <= 0) & (out <= REACH) & ~fixed
    lim = out * SLOPE
    new = np.where(near, np.clip(new, FLOOR - lim, FLOOR + lim), new)
    # The face: the ground over the strip and behind it capped
    cap = FLOOR + HEAD + (np.maximum(0.0, t - STRIP[1]) +
                          np.maximum(0.0, np.abs(s) - HEAD_HALF)) * SIDE
    face = (t >= 0) & ~fixed & (new > cap)
    new = np.where(face, cap, new)
    h[win] = new
    moved = np.abs(new - ground)
    before, after, half = STRIP
    strip = (np.abs(s) <= half) & (t >= -before) & (t <= after)
    flags = np.zeros((rows, cols), np.uint8)
    flags[win] |= np.where(strip, A_PORTAL, 0).astype(np.uint8)
    keep = np.zeros((rows, cols), bool)
    keep[win] = (moved > 0.05) | strip
    # The galleries' bands: A_TUNNEL (their tube's points, check_island.py's cover)
    bands = footprint((rows, cols), cell)
    tube = np.zeros((rows, cols), bool)
    for _, ga, gb, _, band, _ in GALLERIES:
        ga, gu, gn, length = _frame(ga, gb)
        reach = band + length
        w = (slice(max(0, int((min(ga[1], gb[1]) - reach) // cell)),
                   min(rows, int((max(ga[1], gb[1]) + reach) // cell) + 2)),
             slice(max(0, int((min(ga[0], gb[0]) - reach) // cell)),
                   min(cols, int((max(ga[0], gb[0]) + reach) // cell) + 2)))
        wj, wi = np.mgrid[w]
        gx, gy = wi * cell - ga[0], wj * cell - ga[1]
        gt, gs = gx * gu[0] + gy * gu[1], gx * gn[0] + gy * gn[1]
        tube[w] |= (gt >= 0) & (gt <= length) & (np.abs(gs) <= band)
    flags |= np.where(tube & ~(flags.astype(bool)), A_TUNNEL, 0).astype(np.uint8)
    fin["attrs"] |= flags.astype(fin["attrs"].dtype)
    mine = tube | (flags > 0)
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    keep |= bands
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    # The props: the plants and stones (anything on the ground) on the approach, in the
    # strip, by a piece removed
    new_props = pieces(prop_types, seed)

    def cleared(x, y):
        r = np.array([x, y], float) - a
        tt, ss = float(r @ u), float(r @ n)
        return -APPROACH - CLEAR <= tt <= after + CLEAR and \
            abs(ss) <= max(CORE, half) + CLEAR

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    # (its bats: their own random numbers, SEED + 4500)
    new_props += colony(prop_types, seed + 400)
    galleries = tunnels()
    length = sum(math.hypot(g["b"][0] - g["a"][0], g["b"][1] - g["a"][1])
                 for g in galleries)
    print("gorge mine: %d galleries (%d px), %d pieces, floor %.0f px; %d points moved "
          "(up to %.0f px), %d props removed" % (
              len(galleries), length, len(new_props), FLOOR,
              int((moved > 0.05).sum()), moved.max(), len(props) - len(kept)))
    return kept + new_props, galleries


def _triangles(attrs, win):
    """The island's facets in `win` (rows, cols slices) as chunks.ts draws them: two per
    cell ((i, j), (i+1, j), (i+1, j+1)) and ((i, j), (i+1, j+1), (i, j+1)), each with its
    three points (j, i) and whether it is left out (its three points A_PORTAL)"""
    out = []
    for j in range(win[0].start, win[0].stop - 1):
        for i in range(win[1].start, win[1].stop - 1):
            for tri in (((j, i), (j, i + 1), (j + 1, i + 1)),
                        ((j, i), (j + 1, i + 1), (j + 1, i))):
                out.append((tri, all(int(attrs[q]) & A_PORTAL for q in tri)))
    return out


def lining(h, attrs, cell):
    """The mouth's lining against the relief (px): (the rims' points out of it, the
    worst of them (t, s, z over the floor), the least ground over the lid's and the
    face's edges (px over `top`)). t: into the rock from the trunk's face line, s across
    it; the rims: the edges between a facet left out and one drawn"""
    a, u, n, _ = _frame(MOUTH, (MOUTH[0] + 1, MOUTH[1]))
    rows, cols = h.shape
    pad = 8
    j0, i0 = int(a[1] // cell), int(a[0] // cell)
    win = (slice(max(0, j0 - pad), min(rows, j0 + pad)),
           slice(max(0, i0 - pad), min(cols, i0 + pad)))
    tris = _triangles(attrs, win)
    edges = {}
    for tri, out in tris:
        for k in range(3):
            e = tuple(sorted((tri[k], tri[(k + 1) % 3])))
            edges.setdefault(e, set()).add(out)
    rims = [e for e, kinds in edges.items() if len(kinds) == 2]
    side, top = LINING["side"] * DRAWN, LINING["top"] * DRAWN
    inner, outer = (c * DRAWN for c in LINING["cheek"])
    face, out, low = -FACE * DRAWN, -LINING["out"] * DRAWN, LINING["low"] * DRAWN
    lid = LINING["lid"] * DRAWN
    ax, ay = APRON[0] * DRAWN, -APRON[1] * DRAWN

    def lined(t, s, z):
        if z <= RIM_FLOOR and ay <= t <= face and abs(s) <= ax:
            return True
        if t <= face:
            cap = low + (top - low) * (t - out) / (face - out)
            return out <= t and inner - 0.05 <= abs(s) <= outer and z <= cap
        return t <= lid and abs(s) <= side and z <= top

    misses, worst = 0, None
    for p, q in rims:
        for f in np.linspace(0, 1, 9):
            x = (p[1] + (q[1] - p[1]) * f) * cell
            y = (p[0] + (q[0] - p[0]) * f) * cell
            z = h[p] + (h[q] - h[p]) * f - FLOOR
            r = np.array([x, y]) - a
            t, s = float(r @ u), float(r @ n)
            if not lined(t, s, z):
                misses += 1
                worst = worst or (round(t, 1), round(s, 1), round(z, 1))

    def ground(x, y):
        # (the drawn facet's height at (x, y), as chunks.ts and Island.heightAt)
        fi, fj = x / cell, y / cell
        i, j = int(fi), int(fj)
        di, dj = fi - i, fj - j
        if di >= dj:
            return h[j, i] + (h[j, i + 1] - h[j, i]) * di + (h[j + 1, i + 1] - h[j, i + 1]) * dj
        return h[j, i] + (h[j + 1, i + 1] - h[j + 1, i]) * di + (h[j + 1, i] - h[j, i]) * dj

    # (the lid's back edge, the lid's and the face's sides: in the relief)
    edge = []
    for t in np.arange(face, lid + 0.01, 2.0):
        edge += [(t, -side), (t, side)]
    for s in np.arange(-side, side + 0.01, 2.0):
        edge.append((lid, s))
    over = min(ground(*(a + t * u + s * n)) - FLOOR - top for t, s in edge)
    return misses, worst, over


def site(heights, cell):
    """island.json's site of the mine (after the gorge's places: `unsigned`, `quiet`)"""
    from boost_pads import height_at
    x, y = ENTRY
    return {"id": SITE_ID, "name": NAME, "kind": "place", "x": int(x), "y": int(y),
            "h": round(float(height_at(heights, cell, x, y)), 1), "unsigned": True,
            "quiet": True}


def _height(h, cell, x, y):
    return ndimage.map_coordinates(h, [np.atleast_1d(np.asarray(y, float)) / cell,
                                       np.atleast_1d(np.asarray(x, float)) / cell],
                                   order=1, mode="nearest")


def check(info, h, attrs, props, types, cell):
    """An exported island's mine: (problems, report). Its galleries in island.json
    (level, under a roof, shut but the mouth); the rock over every band; the bank in
    front of the mouth at the floor; its footprint off the track, the decks, the
    wall's sheet, the roads, the water and every other tunnel (MARGIN px); its pieces
    on its floor, no animal in it"""
    problems = []
    tunnels = info.get("tunnels", [])
    # (its galleries: the roofed tunnels round its mouth, not the pirates' cave,
    # pirate_cove.py)
    mine = [t for t in tunnels if t.get("roof") is not None and
            math.hypot(t["a"][0] - MOUTH[0], t["a"][1] - MOUTH[1]) < 1000]
    if len(mine) != len(GALLERIES):
        return ["gorge mine: %d galleries of %d" % (len(mine), len(GALLERIES))], {}
    for t in mine:
        if t["a"][2] != FLOOR or t["b"][2] != FLOOR or not t.get("open"):
            problems.append("gorge mine: a gallery off its floor or not open")
    # (the rock over each band, past the mouth's strip)
    cover = math.inf
    for _, a, b, _, band, shut in GALLERIES:
        a, u, n, length = _frame(a, b)
        tt = np.arange(0 if shut[0] else STRIP[1] + cell, length + 0.1, 4.0)
        ss = np.linspace(-band, band, 9)
        T, S = np.meshgrid(tt, ss)
        x = a[0] + T * u[0] + S * n[0]
        y = a[1] + T * u[1] + S * n[1]
        cover = min(cover, float((_height(h, cell, x.ravel(), y.ravel()) - FLOOR).min()))
    if cover < COVER:
        problems.append("gorge mine: the rock %.0f px over a gallery" % cover)
    # (the bank in front of the mouth: the floor)
    a, u, n, _ = _frame(MOUTH, (MOUTH[0] + 1, MOUTH[1]))
    T, S = np.meshgrid(np.arange(-APPROACH + 8, -8, 4.0), np.linspace(-16, 16, 5))
    bank = _height(h, cell, (a[0] + T * u[0] + S * n[0]).ravel(),
                   (a[1] + T * u[1] + S * n[1]).ravel())
    level = float(np.abs(bank - FLOOR).max())
    if level > LEVEL:
        problems.append("gorge mine: the bank %.1f px off the floor at its mouth" % level)
    # (its footprint off everything: the track and the roads, the water, the decks, the
    # wall's sheet, the other tunnels)
    shape = h.shape
    room = footprint(shape, cell, MARGIN)
    own = footprint(shape, cell)
    near = []
    if ((attrs & (A_ROAD | A_BRIDGE)) > 0)[room].any():
        near.append("a road")
    if ((attrs & A_WATER) > 0)[own].any():
        near.append("the water")
    from gorge_places import SHEET_MARGIN, _deck_mask, _sheet_mask
    if _deck_mask(shape, cell, info.get("decks", []), 0)[room].any():
        near.append("a deck")
    if _sheet_mask(shape, cell, SHEET_MARGIN)[room].any():
        near.append("the wall's sheet")
    rows, cols = shape
    jj, ii = np.nonzero(room)
    for other in tunnels:
        if other.get("roof") is not None:
            continue
        oa, ou, on, length = _frame(other["a"][:2], other["b"][:2])
        rx, ry = ii * cell - oa[0], jj * cell - oa[1]
        t, s = rx * ou[0] + ry * ou[1], rx * on[0] + ry * on[1]
        if ((t >= -48) & (t <= length + 48) & (np.abs(s) <= other["width"])).any():
            near.append("the tunnel (%d, %d)-(%d, %d)" % (*other["a"][:2], *other["b"][:2]))
    if near:
        problems.append("gorge mine: %s within %.0f px of it" % (", ".join(near), MARGIN))
    # (its pieces on its floor: in a band; no animal in it)
    kind = types.index("gorgemine") if "gorgemine" in types else -1
    mine_props = [p for p in props if p[0] == kind]

    def in_band(x, y):
        for _, ga, gb, _, band, shut in GALLERIES:
            ga, gu, gn, length = _frame(ga, gb)
            r = np.array([x, y], float) - ga
            tt, ss = r @ gu, r @ gn
            if abs(ss) <= band and -40 <= tt <= length + 40:
                return True
        return False

    off = [p for p in mine_props if not in_band(p[1], p[2])]
    if len(mine_props) < 20 or off:
        problems.append("gorge mine: %d pieces, %d off its floor" % (len(mine_props),
                                                                      len(off)))
    # (the rubble off the lanes: its high parts RUBBLE_CLEAR px off them at least)
    heaps = rubble(mine_props, kind)
    clear = rubble_clearance(heaps) if heaps else math.inf
    if not heaps or clear < RUBBLE_CLEAR:
        problems.append("gorge mine: %d heaps of rubble, %.1f px off the lanes" % (
            len(heaps), clear))
    # (the joints: every opening of a piece meets another's, no gap between them)
    gaps, alone = joints(mine_props, kind)
    gap = max(gaps) if gaps else math.inf
    if alone or not gaps or gap > JOINT_GAP:
        problems.append("gorge mine: %d joints, the widest %.2f px, %d openings alone %s" % (
            len(gaps), gap, len(alone), alone[:4]))
    # (the mouth's lining: the rims of the facets left out within it, its edges in the
    # relief)
    misses, worst, over = lining(h, attrs, cell)
    if misses or over < 0:
        problems.append("gorge mine: %d points of the rims round the mouth out of its "
                        "lining (the first at t, s, z %s), its edges %.1f px in the "
                        "relief" % (misses, worst, over))
    def inside(p):
        return own[min(rows - 1, int(round(p[2] / cell))),
                   min(cols - 1, int(round(p[1] / cell)))]

    # (no animal of the outside in it; its own bats: COLONIES, in its bands)
    bats = [p for p in props if 0 <= p[0] < len(types) and types[p[0]] == "bat" and
            int(p[5]) >= CAVE_BAT]
    animals = [p for p in props if 0 <= p[0] < len(types) and inside(p) and
               (types[p[0]] in ("marmot", "dipper", "falcon") or
                (types[p[0]] == "bat" and int(p[5]) < CAVE_BAT))]
    if animals:
        problems.append("gorge mine: %d animals in it" % len(animals))
    if len(bats) != len(COLONIES) or any(not in_band(p[1], p[2]) for p in bats):
        problems.append("gorge mine: %d colonies of bats (%d wanted), %d off its floor" % (
            len(bats), len(COLONIES), sum(not in_band(p[1], p[2]) for p in bats)))
    life = {bit: sum(1 for p in mine_props if int(p[5]) & bit)
            for bit in (ROLLING, LIFT, DRIPS)}
    if life[ROLLING] != 1 or life[LIFT] != 1 or life[DRIPS] < 3:
        problems.append("gorge mine: its life (rolling wagon, lift, drips) %s" % life)
    sites = [s for s in info.get("sites", []) if s.get("id") == SITE_ID]
    if len(sites) != 1:
        problems.append("gorge mine: its site missing")
    length = sum(math.hypot(t["b"][0] - t["a"][0], t["b"][1] - t["a"][1]) for t in mine)
    report = {"mine": "%d galleries, %d px, floor %.0f px, rock %.0f px over them at "
                      "least, the bank %.1f px off the floor, %d pieces, %d heaps of rubble "
                      "%.1f px off the lanes, %d joints (the widest %.2f px), the "
                      "rims round the mouth in its lining (%d out), its edges %.1f px "
                      "in the relief; %d colonies of bats (%d), a rolling wagon, a "
                      "lift, %d pieces dripping" % (
                          len(mine), length, FLOOR, cover, level, len(mine_props),
                          len(heaps), clear, len(gaps), gap, misses, over, len(bats),
                          4 * len(bats), life[DRIPS])}
    return problems, report


def main():
    sys.path.insert(0, "tools/hub")
    from check_island import load
    out = sys.argv[1] if len(sys.argv) > 1 else "src/assets/hub/island1"
    info, h, attrs, _, props = load(out)
    problems, report = check(info, np.asarray(h, float), np.asarray(attrs), props,
                             info["propTypes"], info["cell"])
    for k, v in report.items():
        print("%s: %s" % (k, v))
    for p in problems:
        print("PROBLEM: " + p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
