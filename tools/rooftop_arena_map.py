"""Toit Néon: a battle arena in relief, Nintendo 64 style. The rooftop car park on top
of an immense tower at night, high over the neon city of Retro City: a concrete deck
(painted bays, arrows, puddles), a higher deck to the north (two car-park ramps up,
its other edges drop off: jumps), a raised helipad in the middle (two steel ramps),
two kickers, parked cars, AC units, a stairwell, a water tower and antennas to hide
behind, a parapet with neon tubes all round, neon signs on its rim, the void all
round: the tower's façades straight down to the city far below (its streets, its
skyscrapers' roofs), a few taller ones on the skyline.

« La Façade »: through two gaps in the south parapet, two lanes run over the tower's
edge and down its south façade (the engine's anti-gravity fold, `antiGravity` with
`kind: "fold"`, src/app/engine/world/antigravity.ts: the physics stays on the flat
map, the road past the edge drawn down the wall, the karts and the camera pitched
with it), a U-turn on the wall ~200 units under the roof (the city scrolling past),
and back up: a loop off the deck down the façade and up it again. The façade's road
on a neon panel standing out of the wall (its own image: the map there is the city far
below).

The map is the arena's frame (its 768 px, the deck's square) widened by OFF px on
every side (the void and the façade's road): the coordinates below are the arena's,
the files' are OFF px further (`shift`).

The night lighting (the lamps' pools, the neon's glow) is baked in the map; the props
are dark but for their lights (bright, unshaded colours).

The cliffs are ledges (the engine's `ledges`): a kart drives off them, never up them.

Writes the map, the grounds, a precise heightmap (red: grey level, green: 1/256), the
ground mesh's heightmap, the background and the JSON (low-poly props, item boxes,
spawns).

usage: <python with numpy, scipy, pillow> tools/rooftop_arena_map.py [--preview out.png]
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent / "src/assets"
CID = "rooftop-arena"

#: The arena's frame (px), the map's margin round it on every side (the void, the
#: façade's road), the map's size
OLD = 768
OFF = 256
SIZE = OLD + 2 * OFF
#: The drivable deck: a square inside the parapet
IN0, IN1 = 64, 704
PARAPET = 8
#: The tower's rim: its edge this far past the parapet's outer face (a ledge), then
#: the void down to the city (world units under the deck)
LEDGE = 20
TOWER0, TOWER1 = IN0 - PARAPET - LEDGE, IN1 + PARAPET + LEDGE
CITY = -300.0
#: « La Façade »: its two lanes (their middles' x, their half width), down from the
#: deck through the south parapet, over the tower's edge (the fold's line, from
#: FOLD_X0 to FOLD_X1 along it), down the wall `FACADE_DROP` px to the U-turn's
#: middle (its centreline's radius: the lanes' half spread), the fold's depth past
#: its edge, its quarter pipe's radius
LANES = (320.0, 448.0)
LANE_HALF = 22.0
FOLD_X0, FOLD_X1 = 240.0, 528.0
FACADE_DROP = 110.0
U_TURN = (LANES[1] - LANES[0]) / 2
FOLD_RADIUS = 16.0
FOLD_DEPTH = FACADE_DROP + U_TURN + LANE_HALF + 14
U_MIDDLE = ((LANES[0] + LANES[1]) / 2, TOWER1 + FACADE_DROP)
#: The middle: the helipad, the arena's circle, the AIs' patrol
C = (384.0, 430.0)
#: The upper deck (north), its two ramps down to the south
DECK = (150, 618, 0, 200)
DECK_TOP = 18.0
DECK_RAMPS = (270, 498)
DECK_RAMP_HALF = 17.0
DECK_RAMP_LENGTH = 66.0
#: The helipad and its ramps (east, west)
PAD_R = 52.0
PAD_TOP = 10.0
PAD_RAMP = 42.0
PAD_RAMP_HALF = 15.0
#: The kickers: a steel wedge, its high end drops off
KICKER_R = 190.0
KICKER_ANGLES = (150, 30)
KICKER_HALF_LENGTH = 20.0
KICKER_HALF_WIDTH = 15.0
KICKER_TOP = 6.0
#: The AIs' patrol (round the helipad)
PATROL_R = 190.0
#: World units for 127 grey levels (the city down there within them)
HEIGHT_SCALE = 320.0

rng = random.Random(42)

ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float) - OFF
DX = xs - C[0]
DY = ys - C[1]
R = np.hypot(DX, DY)
THETA = np.degrees(np.arctan2(DY, DX)) % 360
INSIDE = (xs >= IN0) & (xs <= IN1) & (ys >= IN0) & (ys <= IN1)
#: The tower's top (out to its edge)
TOWER = (xs >= TOWER0) & (xs <= TOWER1) & (ys >= TOWER0) & (ys <= TOWER1)


def ij(x, y):
    """An arena point's (px) row and column in the map's arrays"""
    return (int(min(SIZE - 1, max(0, round(y) + OFF))),
            int(min(SIZE - 1, max(0, round(x) + OFF))))


def facade_road():
    """« La Façade »'s road (a mask): its two lanes from the deck through the parapet
    and over the edge down the wall, the U-turn joining them"""
    road = np.zeros((SIZE, SIZE), bool)
    for lane in LANES:
        road |= (np.abs(xs - lane) <= LANE_HALF) & (ys >= IN1 - 2) & (ys <= U_MIDDLE[1])
    r = np.hypot(xs - U_MIDDLE[0], ys - U_MIDDLE[1])
    road |= (np.abs(r - U_TURN) <= LANE_HALF) & (ys >= U_MIDDLE[1])
    return road


ROAD = facade_road()
#: Past the fold's edge (the wall's part of the map)
WALL = (ys > TOWER1) & (xs >= FOLD_X0) & (xs <= FOLD_X1) & (ys <= TOWER1 + FOLD_DEPTH)


def value_noise(cells, amplitude=1.0, seed=0):
    g = np.random.default_rng(seed).random((cells + 3, cells + 3))
    big = ndimage.zoom(g, (SIZE + 3 * SIZE / cells) / (cells + 3), order=3)
    return (big[:SIZE, :SIZE] - 0.5) * 2 * amplitude


def chunky(seed, block=2):
    cells = -(-SIZE // block)
    small = np.random.default_rng(seed).random((cells, cells))
    return np.kron(small, np.ones((block, block)))[:SIZE, :SIZE]


def smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def polar(angle, r, c=C):
    a = math.radians(angle)
    return c[0] + math.cos(a) * r, c[1] + math.sin(a) * r


def facing(dx, dy):
    """A prop's rotation (degrees) for its front (local x) to face this map direction
    (world y is up: map y down)"""
    return round(-math.degrees(math.atan2(dy, dx))) % 360


# ---- The structures ----


def local(cx, cy, ux, uy):
    along = (xs - cx) * ux + (ys - cy) * uy
    across = -(xs - cx) * uy + (ys - cy) * ux
    return along, across


def ramp(cx, cy, ux, uy, length, half, top):
    """A ramp from (cx, cy) going up along u to `top` after `length`"""
    along, across = local(cx, cy, ux, uy)
    inside = (along >= 0) & (along <= length) & (np.abs(across) <= half)
    return np.where(inside, top * along / length, -np.inf)


def deck_ramp_foot(cx):
    return cx, DECK[3] + DECK_RAMP_LENGTH


def pad_ramp_foot(side):
    return C[0] + side * (PAD_R + PAD_RAMP - 2), C[1]


def kicker_frame(angle):
    kx, ky = polar(angle, KICKER_R)
    rot = math.radians(angle)
    ux, uy = -math.sin(rot), math.cos(rot)
    return kx - ux * KICKER_HALF_LENGTH, ky - uy * KICKER_HALF_LENGTH, ux, uy


def build():
    x0, x1, y0, y1 = DECK
    parts = [("deck", np.where((xs >= x0) & (xs <= x1) & (ys >= y0) & (ys <= y1), DECK_TOP,
                               -np.inf))]
    for cx in DECK_RAMPS:
        fx, fy = deck_ramp_foot(cx)
        parts.append(("ramp", ramp(fx, fy, 0, -1, DECK_RAMP_LENGTH, DECK_RAMP_HALF, DECK_TOP)))
    parts.append(("pad", np.where(R <= PAD_R, PAD_TOP, -np.inf)))
    for side in (-1, 1):
        fx, fy = pad_ramp_foot(side)
        parts.append(("padramp", ramp(fx, fy, -side, 0, PAD_RAMP, PAD_RAMP_HALF, PAD_TOP)))
    for angle in KICKER_ANGLES:
        sx, sy, ux, uy = kicker_frame(angle)
        parts.append(("kicker", ramp(sx, sy, ux, uy, 2 * KICKER_HALF_LENGTH,
                                     KICKER_HALF_WIDTH, KICKER_TOP)))
    heights = np.zeros((SIZE, SIZE))
    kinds = np.zeros((SIZE, SIZE), dtype="<U8")
    for kind, h in parts:
        top = np.isfinite(h) & (h > heights - 0.01)
        heights = np.where(top, np.maximum(heights, h), heights)
        kinds[np.isfinite(h)] = kind
    return {"heights": heights, "kinds": kinds}


def cliffs(heights):
    gy, gx = np.gradient(heights)
    return ndimage.binary_dilation(np.hypot(gx, gy) > 0.9, iterations=1)


# ---- Walls (low-poly concrete, on the raised parts' crisp edges) ----

OUT = 0.6
MESH_SINK = 6
IN = 11.0


def r1(v):
    return round(float(v), 1)


def wall(points, tops, inner, color="#28e0ff"):
    """A concrete wall (`rooftop-wall`) along the points, its top at each one, its
    border's inner edge, a neon strip under its top"""
    return {"type": "rooftop-wall", "x": r1(points[0][0]), "y": r1(points[0][1]),
            "points": [[r1(x), r1(y)] for x, y in points],
            "inner": [[r1(x), r1(y)] for x, y in inner],
            "tops": [round(float(h), 2) for h in tops], "color": color}


def ramp_sides(sx, sy, ux, uy, length, half, top, end, color):
    nx, ny = -uy, ux
    out = []
    for side in (-1, 1):
        steps = max(2, int(end / 8))
        pts, inner, tops = [], [], []
        for k in range(steps + 1):
            a = end * k / steps
            for lst, off in ((pts, half + OUT), (inner, half - IN)):
                lst.append((sx + ux * a + nx * off * side, sy + uy * a + ny * off * side))
            tops.append(min(top, top * a / length))
        out.append(wall(pts, tops, inner, color))
    return out


def wall_models():
    models = []
    x0, x1, y0, y1 = DECK
    # The upper deck: its west and east ends, its south edge but where the ramps join
    gaps = [(cx - DECK_RAMP_HALF - OUT, cx + DECK_RAMP_HALF + OUT) for cx in DECK_RAMPS]
    south = y1 + OUT
    si = y1 - IN
    models.append(wall([(x0 - OUT, y0), (x0 - OUT, south), (gaps[0][0], south)],
                       [DECK_TOP] * 3, [(x0 + IN, y0), (x0 + IN, si), (gaps[0][0], si)]))
    models.append(wall([(gaps[0][1], south), (gaps[1][0], south)], [DECK_TOP] * 2,
                       [(gaps[0][1], si), (gaps[1][0], si)]))
    models.append(wall([(gaps[1][1], south), (x1 + OUT, south), (x1 + OUT, y0)],
                       [DECK_TOP] * 3, [(gaps[1][1], si), (x1 - IN, si), (x1 - IN, y0)]))
    for cx in DECK_RAMPS:
        fx, fy = deck_ramp_foot(cx)
        models += ramp_sides(fx, fy, 0, -1, DECK_RAMP_LENGTH, DECK_RAMP_HALF, DECK_TOP,
                             DECK_RAMP_LENGTH - OUT, "#28e0ff")
    # The helipad: round it, but where its ramps join
    r = PAD_R + OUT
    gap = math.degrees(math.asin((PAD_RAMP_HALF + OUT) / r))
    for a0, a1 in ((gap, 180 - gap), (180 + gap, 360 - gap)):
        n = int((a1 - a0) / 8) + 1
        angles = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
        models.append(wall([polar(a, r) for a in angles], [PAD_TOP] * len(angles),
                           [polar(a, PAD_R - IN) for a in angles], "#ffd23a"))
    join = math.sqrt(r * r - (PAD_RAMP_HALF + OUT) ** 2)
    for side in (-1, 1):
        fx, fy = pad_ramp_foot(side)
        end = abs(fx - (C[0] + side * join))
        models += ramp_sides(fx, fy, -side, 0, PAD_RAMP, PAD_RAMP_HALF, PAD_TOP, end, "#ffd23a")
    # The kickers: their sides and their high end
    for angle in KICKER_ANGLES:
        sx, sy, ux, uy = kicker_frame(angle)
        nx, ny = -uy, ux
        length = 2 * KICKER_HALF_LENGTH
        pts, inner, tops = [], [], []
        for side, along in ((1, np.linspace(0, length, 6)), (-1, np.linspace(length, 0, 6))):
            for a in along:
                pts.append((sx + ux * a + nx * (KICKER_HALF_WIDTH + OUT) * side,
                            sy + uy * a + ny * (KICKER_HALF_WIDTH + OUT) * side))
                inner.append((sx + ux * a + nx * (KICKER_HALF_WIDTH - IN) * side,
                              sy + uy * a + ny * (KICKER_HALF_WIDTH - IN) * side))
                tops.append(KICKER_TOP * a / length)
            if side == 1:
                for q in np.linspace(KICKER_HALF_WIDTH + OUT, -(KICKER_HALF_WIDTH + OUT), 4):
                    pts.append((sx + ux * (length + OUT) + nx * q, sy + uy * (length + OUT) + ny * q))
                    qi = max(-(KICKER_HALF_WIDTH - IN), min(KICKER_HALF_WIDTH - IN, q))
                    inner.append((sx + ux * (length - IN) + nx * qi, sy + uy * (length - IN) + ny * qi))
                    tops.append(KICKER_TOP)
        models.append(wall(pts, tops, inner, "#ff3fa8"))
    return models


def mesh_heights(heights):
    """The ground's mesh: as the physics, but near the cliffs lowered to their foot (its
    slopes, a cell wide, stay inside the walls, under their border)"""
    size = 2 * MESH_SINK + 1
    low = ndimage.minimum_filter(heights, size=size)
    near = heights - low > 3
    return np.where(near, low, heights)


# ---- Decor ----

NEON = {"pink": "#ff3fa8", "cyan": "#28e0ff", "violet": "#b45cff", "yellow": "#ffd23a",
        "green": "#4dff7a", "orange": "#ff8a2a", "red": "#ff3344"}
CAR_COLORS = ["#7a1f3a", "#1f3a7a", "#1f6a6a", "#4a2a7a", "#8a6a1a", "#2a2a34", "#6a6e7a"]

#: The props' feet in the grounds (walls): circles (radius) or rectangles (size)
FEET = {"crate": ("box", 11, 11), "barrel": ("circle", 4.5), "rooftop-ac": ("box", 17, 13),
        "rooftop-vent": ("circle", 4), "rooftop-car": ("box", 23, 12),
        "rooftop-barrier": ("box", 20, 5), "rooftop-lamp": ("circle", 2),
        "rooftop-stairwell": ("box", 36, 28), "rooftop-antenna": ("circle", 4),
        "rooftop-water-tower": ("legs", 9, 1.6), "rooftop-cone": ("circle", 2)}


def decor():
    models = []

    def add(kind, x, y, **kw):
        m = {"type": kind, "x": round(x, 1), "y": round(y, 1)}
        m.update(kw)
        models.append(m)
        return m

    # Parked cars: in the bays along the south parapet (nose to the wall) and the sides
    for x in (100, 132, 196, 260, 508, 572, 604, 668):
        add("rooftop-car", x, 684, rotation=facing(0, 1),
            color=rng.choice(CAR_COLORS), scale=1)
    for y in (268, 300, 364, 524, 588):
        add("rooftop-car", 84, y, rotation=facing(-1, 0), color=rng.choice(CAR_COLORS))
    for y in (268, 332, 524, 556, 620):
        add("rooftop-car", 684, y, rotation=facing(1, 0), color=rng.choice(CAR_COLORS))
    # On the upper deck: two cars in its bays
    for x in (236, 532):
        add("rooftop-car", x, 84, rotation=facing(0, -1), color=rng.choice(CAR_COLORS))
    # Cover round the helipad: concrete barriers and crates
    for angle in (45, 135, 225, 315):
        x, y = polar(angle, 128)
        add("rooftop-barrier", x, y, rotation=facing(-math.sin(math.radians(angle)),
                                                     math.cos(math.radians(angle))))
    for angle, dx in ((90, 0), (270, 0)):
        x, y = polar(angle, 126)
        add("crate", x - 7, y, rotation=10)
        add("crate", x + 6, y + 3, rotation=40, scale=0.8)
        add("barrel", x + 16, y - 6)
    # The stairwell (south-east corner), AC units, vents, barrels in the corners
    add("rooftop-stairwell", 652, 664, rotation=facing(-1, 0))
    for x, y, rot in ((112, 640, 0), (112, 662, 0), (138, 646, 90),
                      (100, 100, 0), (100, 124, 0), (122, 96, 90),
                      (650, 98, 90), (668, 120, 0), (330, 100, 0), (438, 100, 0),
                      (436, 124, 0)):
        add("rooftop-ac", x, y, rotation=rot)
    for x, y, s in ((84, 160, 1.0), (96, 176, 0.8), (680, 170, 1.0), (660, 186, 0.8),
                    (164, 688, 0.9), (540, 690, 1.0), (380, 150, 0.9), (400, 160, 1.1)):
        add("rooftop-vent", x, y, scale=s)
    for x, y in ((140, 610), (150, 620), (628, 692), (690, 640), (690, 652), (200, 120),
                 (568, 160)):
        add("barrel", x, y, scale=0.9)
    add("crate", 610, 616, rotation=20)
    add("crate", 168, 200 + 46, rotation=5, scale=0.9)
    add("crate", 600, 246, rotation=-15, scale=0.9)
    # Traffic cones by the ramps' feet
    for cx in DECK_RAMPS:
        for side in (-1, 1):
            add("rooftop-cone", cx + side * (DECK_RAMP_HALF + 7), 272)
    # The water tower (on the upper deck, north-east: drive under it), the antennas
    add("rooftop-water-tower", 590, 128, rotation=20)
    add("rooftop-antenna", 172, 92, scale=1.1)
    add("rooftop-antenna", 690, 690, scale=0.9)
    # Lamp posts (their light pools baked in the map)
    lamps = [(100, 220, facing(1, 0), "#ffd9a0"), (668, 220, facing(-1, 0), "#ffd9a0"),
             (100, 470, facing(1, 0), "#ff9ccf"), (668, 470, facing(-1, 0), "#9cefff"),
             (228, 684, facing(0, -1), "#ffd9a0"), (540, 660, facing(0, -1), "#ffd9a0"),
             (300, 166, facing(0, 1), "#ffd9a0"), (468, 166, facing(0, 1), "#ffd9a0")]
    for x, y, rot, color in lamps:
        add("rooftop-lamp", x, y, rotation=rot, color=color)
    # The helipad's lights, round its rim
    for k in range(12):
        a = 15 + 30 * k
        if min(abs(a - 0), abs(a - 180), abs(a - 360)) < 20:
            continue
        x, y = polar(a, PAD_R - 4)
        add("rooftop-bulb", x, y, color="#7dff6a" if k % 2 else "#ffd23a", scale=0.8)
    return models, lamps


def edge_decor(heights):
    """The tower's rim: the parapet (cut where « La Façade »'s lanes go through it),
    neon signs and antennas on the ledge round it, the tower's façades down to the city,
    the city's skyscrapers round it far below (a few taller ones farther out)"""
    models = []
    lo, hi = IN0 - PARAPET / 2, IN1 + PARAPET / 2
    # The parapet: a square loop, cut where the upper deck meets it (another base) and
    # where the façade's lanes go through its south side
    x0, x1 = DECK[0], DECK[1]

    def parapet(points, color):
        base = [float(heights[ij(x, y)]) for x, y in points]
        models.append({"type": "rooftop-parapet", "x": r1(points[0][0]), "y": r1(points[0][1]),
                       "points": [[r1(x), r1(y)] for x, y in points],
                       "tops": [round(b, 2) for b in base], "color": color})

    gaps = [(lane - LANE_HALF - 1, lane + LANE_HALF + 1) for lane in LANES]
    parapet([(x0 - 1, lo), (lo, lo), (lo, hi), (gaps[0][0], hi)], NEON["pink"])
    parapet([(gaps[0][1], hi), (gaps[1][0], hi)], NEON["pink"])
    parapet([(gaps[1][1], hi), (hi, hi), (hi, lo), (x1 + 1, lo)], NEON["pink"])
    parapet([(x0 + 1, lo), (x1 - 1, lo)], NEON["cyan"])
    # The lanes' sides across the ledge, to the edge (cyan: the façade's colour)
    for a, b in gaps:
        for x in (a, b):
            parapet([(x, hi + 2), (x, TOWER1 - 1)], NEON["cyan"])
    # Neon signs on the ledge, facing in
    rim = (TOWER0 + IN0 - PARAPET) / 2, (TOWER1 + IN1 + PARAPET) / 2
    signs = [("NEON", 384, rim[0], 0, 1, 1.5, NEON["pink"]),
             ("RAMEN", 150, rim[1], 0, -1, 1.0, NEON["orange"]),
             ("HOTEL", rim[0], 420, 1, 0, 1.1, NEON["cyan"]),
             ("KART", rim[1], 420, -1, 0, 1.2, NEON["violet"]),
             ("24H", 620, rim[1], 0, -1, 0.9, NEON["green"]),
             ("BAR", rim[1], 120, -1, 0, 0.9, NEON["yellow"])]
    for text, x, y, dx, dy, s, color in signs:
        models.append({"type": "rooftop-sign", "x": x, "y": y, "rotation": facing(dx, dy),
                       "scale": s, "color": color, "text": text})
    for x, y, s in ((rim[0], rim[0], 1.3), (rim[1], 300, 1.0), (rim[0], 560, 0.9)):
        models.append({"type": "rooftop-antenna", "x": x, "y": y, "scale": s})
    # The tower's façades: its four sides down to the city (outward: their right)
    corners = [(TOWER0, TOWER0), (TOWER1, TOWER0), (TOWER1, TOWER1), (TOWER0, TOWER1)]
    for k in range(4):
        (ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
        models.append({"type": "rooftop-facade", "x": ax, "y": ay,
                       "points": [[ax, ay], [bx, by]], "tops": [0, CITY - 40],
                       "color": NEON["cyan"] if k == 2 else NEON["pink"]})
    # The skyscrapers round the tower, far below (their roofs), the farther ring higher
    g = random.Random(9)
    towers = []
    for ring, (near, far, levels) in enumerate((
            (70, 170, [(-280, -200), (-220, -140), (-160, -90)]),
            (260, 420, [(-250, -150), (-120, -20), (-30, 120)]))):
        for side in range(4):
            t = -far
            while t < OLD + far:
                w = g.uniform(50, 95) * (1 + ring * 0.4)
                gapw = g.uniform(8, 30)
                depth = g.uniform(50, 90) * (1 + ring * 0.4)
                off = g.uniform(near, far - depth)
                mid = t + w / 2
                if side == 0:
                    x, y = mid, TOWER0 - off - depth / 2
                elif side == 1:
                    x, y = TOWER1 + off + depth / 2, mid
                elif side == 2:
                    x, y = mid, TOWER1 + off + depth / 2
                else:
                    x, y = TOWER0 - off - depth / 2, mid
                sx, sy = (w, depth) if side in (0, 2) else (depth, w)
                top = g.uniform(*g.choice(levels))
                # (none in front of the façade's panel: the view down it clear)
                if not (side == 2 and ring == 0 and FOLD_X0 - 60 < mid < FOLD_X1 + 60):
                    towers.append({"type": "rooftop-tower", "x": round(x), "y": round(y),
                                   "points": [[round(sx), round(sy)]], "tops": [round(top)],
                                   "color": g.choice(list(NEON.values()))})
                t += w + gapw
    return models + towers, signs


def footprint(m):
    """The prop's feet: circles [(x, y, r)] and polygons (map pixels)"""
    foot = FEET.get(m["type"])
    if not foot:
        return [], []
    s = m.get("scale", 1)
    if foot[0] == "circle":
        return [(m["x"], m["y"], foot[1] * s)], []
    rot = math.radians(m.get("rotation", 0))
    c, sn = math.cos(rot), math.sin(rot)

    def at(dx, dy):
        # (world: rotated counter-clockwise, y up)
        wx, wy = dx * c - dy * sn, dx * sn + dy * c
        return m["x"] + wx, m["y"] - wy

    if foot[0] == "legs":
        d = foot[1] * s
        return [(*at(dx, dy), foot[2] * s) for dx, dy in ((d, d), (-d, d), (d, -d), (-d, -d))], []
    hx, hy = foot[1] * s / 2, foot[2] * s / 2
    return [], [[at(-hx, -hy), at(hx, -hy), at(hx, hy), at(-hx, hy)]]


def shift(points):
    """Arena points (px) in the map's pixels"""
    return [(x + OFF, y + OFF) for x, y in points]


def grounds_image(models):
    g = np.full((SIZE, SIZE), 255, np.uint8)
    g[~(INSIDE | ROAD)] = 0
    img = Image.fromarray(g)
    d = ImageDraw.Draw(img)
    for m in models:
        circles, polys = footprint(m)
        for poly in polys:
            d.polygon(shift(poly), fill=0)
        for x, y, r in circles:
            x, y = x + OFF, y + OFF
            d.ellipse((x - r, y - r, x + r, y + r), fill=0)
    g = np.array(img)
    g[:4, :] = 0
    g[-4:, :] = 0
    g[:, :4] = 0
    g[:, -4:] = 0
    return g


# ---- Painting ----

FONT = {
    "P": ["111", "101", "111", "100", "100"], "4": ["101", "101", "111", "001", "001"],
    "5": ["111", "100", "111", "001", "111"], "H": ["101", "101", "111", "101", "101"],
    "E": ["111", "100", "110", "100", "111"], "X": ["101", "101", "010", "101", "101"],
    "I": ["111", "010", "010", "010", "111"], "T": ["111", "010", "010", "010", "010"],
    "U": ["101", "101", "101", "101", "111"], "N": ["111", "101", "101", "101", "101"],
    "O": ["111", "101", "101", "101", "111"], "L": ["100", "100", "100", "100", "111"],
    "S": ["111", "100", "111", "001", "111"], "W": ["101", "101", "101", "111", "101"],
    "Y": ["101", "101", "010", "010", "010"], "A": ["111", "101", "111", "101", "101"],
}


def text_mask(text, x, y, block, rotate=0):
    """A chunky text (3x5 font) as a mask, its middle at (x, y)"""
    w = len(text) * 4 - 1
    small = np.zeros((5, w), bool)
    for i, ch in enumerate(text):
        for row, bits in enumerate(FONT.get(ch, ["000"] * 5)):
            for col, b in enumerate(bits):
                small[row, i * 4 + col] = b == "1"
    small = np.rot90(small, rotate)
    big = np.kron(small, np.ones((block, block), bool))
    mask = np.zeros((SIZE, SIZE), bool)
    h, w = big.shape
    y0, x0 = int(y - h / 2) + OFF, int(x - w / 2) + OFF
    mask[y0:y0 + h, x0:x0 + w] = big
    return mask


def pick(noise, colors):
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


CONCRETE = [(112, 116, 132), (104, 108, 124), (118, 122, 138), (98, 102, 118)]
DECK_CONCRETE = [(120, 118, 136), (112, 110, 128), (126, 124, 142), (106, 104, 122)]
GRAVEL = [(58, 56, 66), (50, 48, 58), (66, 64, 74), (44, 42, 52)]
PAINT = np.array((226, 222, 206), float)
YELLOW = np.array((236, 196, 52), float)
DARK = np.array((34, 34, 40), float)


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def line_mask(x0, y0, x1, y1, width):
    """A painted segment (map pixels)"""
    vx, vy = x1 - x0, y1 - y0
    length = math.hypot(vx, vy)
    ux, uy = vx / length, vy / length
    along = (xs - x0) * ux + (ys - y0) * uy
    across = -(xs - x0) * uy + (ys - y0) * ux
    return (along >= 0) & (along <= length) & (np.abs(across) <= width / 2)


def arrow_mask(x, y, dx, dy, length=34, width=5):
    """A painted arrow pointing along (dx, dy)"""
    n = math.hypot(dx, dy)
    ux, uy = dx / n, dy / n
    along = (xs - x) * ux + (ys - y) * uy
    across = -(xs - x) * uy + (ys - y) * ux
    shaft = (along >= -length / 2) & (along <= length / 2 - 10) & (np.abs(across) <= width / 2)
    head = (along > length / 2 - 12) & (along <= length / 2) & (
        np.abs(across) <= (length / 2 - along) * 0.9)
    return shaft | head


def paint(t, models, lamps, signs):
    heights, kinds = t["heights"], t["kinds"]
    n1 = np.clip(chunky(11, 2) * 0.6 + value_noise(40, 0.25, seed=12) + 0.2, 0, 0.999)
    n2 = np.clip(chunky(13, 3) * 0.7 + value_noise(20, 0.2, seed=14) + 0.15, 0, 0.999)
    image = pick(n1, CONCRETE)
    # Concrete slabs: expansion joints every 64 px
    joints = ((xs - IN0) % 64 < 1) | ((ys - IN0) % 64 < 1)
    image = np.where(joints[..., None], image * 0.8, image)
    # Stains (oil, water)
    stains = value_noise(18, 1, seed=21) + value_noise(50, 0.4, seed=22)
    image = image * (1 - 0.12 * smoothstep((stains - 0.3) / 0.4))[..., None]

    # Outside the parapet (the ledge): gravel and roofing felt, tar seams
    out = ~INSIDE
    gravel = pick(n2, GRAVEL)
    seams = ((xs % 40) < 1.2) | ((ys % 40) < 1.2)
    gravel = np.where(seams[..., None], gravel * 0.7, gravel)
    image = np.where(out[..., None], gravel, image)
    par = out & (xs >= IN0 - PARAPET) & (xs <= IN1 + PARAPET) & (ys >= IN0 - PARAPET) & (
        ys <= IN1 + PARAPET)
    image = np.where(par[..., None], np.array((92, 94, 108), float), image)
    # « La Façade »'s lanes: from a lead-in painted on the deck, through the parapet
    # and over the ledge to the edge (the panel's road beyond: facade_image)
    road, edge, chevron = road_marks(xs, ys)
    lead = (ys >= IN1 - LEAD_IN) & np.any([np.abs(xs - lane) <= LANE_HALF for lane in LANES],
                                          axis=0)
    on = (road | lead) & TOWER & (ys >= IN1 - LEAD_IN)
    asphalt = pick(n1, FACADE_ROAD)
    asphalt = np.where((on & lead & ~road)[..., None], image * 0.55 + asphalt * 0.45, asphalt)
    image = np.where(on[..., None], asphalt, image)
    image = np.where((on & edge)[..., None], hex_rgb(NEON["cyan"]), image)
    image = np.where((on & chevron)[..., None], np.array(FACADE_CHEVRON, float), image)

    floor = INSIDE & (kinds == "")
    paint_mask = np.zeros((SIZE, SIZE), bool)
    yellow_mask = np.zeros((SIZE, SIZE), bool)
    # The bays: along the south parapet, the west and east ones
    for x in range(84, 300, 32):
        paint_mask |= line_mask(x, 668, x, IN1, 2)
    for x in range(484, 700, 32):
        paint_mask |= line_mask(x, 668, x, IN1, 2)
    paint_mask |= line_mask(84, 668, 296, 668, 1.5) | line_mask(484, 668, 692, 668, 1.5)
    for y in list(range(252, 400, 32)) + list(range(508, 640, 32)):
        paint_mask |= line_mask(IN0, y, 100, y, 2) | line_mask(668, y, IN1, y, 2)
    # Circulation: a ring of arrows round the helipad (clockwise), a dashed lane
    for k in range(12):
        a = 15 + 30 * k
        x, y = polar(a, 232)
        if not (IN0 + 30 < x < IN1 - 30 and DECK[3] + 30 < y < IN1 - 60):
            continue
        ra = math.radians(a)
        paint_mask |= arrow_mask(x, y, -math.sin(ra), math.cos(ra))
    lane = (np.abs(R - 158) < 1.6) & ((np.floor(THETA / 5) % 2) == 0)
    yellow_mask |= lane
    # Floor numbers
    paint_mask |= text_mask("P4", 384, 610, 6)
    paint_mask |= text_mask("P4", 150, 430, 5, rotate=1) | text_mask("P4", 618, 430, 5, rotate=3)
    # Hatched no-parking zone in front of the stairwell and by the ramps' feet
    hatch = ((xs + ys) % 12 < 3)
    zone = (xs > 600) & (xs < 628) & (ys > 640) & (ys < 690)
    yellow_mask |= hatch & zone
    for cx in DECK_RAMPS:
        z = (np.abs(xs - cx) < DECK_RAMP_HALF) & (ys > 268) & (ys < 290)
        yellow_mask |= z & (((xs - ys) % 12) < 3)
    image = np.where((paint_mask & floor)[..., None], PAINT * (0.85 + 0.15 * n1)[..., None], image)
    image = np.where((yellow_mask & floor)[..., None], YELLOW * (0.85 + 0.15 * n1)[..., None], image)

    # Upper deck: its own concrete, bays along the parapet, "P5"
    deck = (kinds == "deck") & INSIDE
    dimg = pick(n1, DECK_CONCRETE)
    dimg = np.where(joints[..., None], dimg * 0.8, dimg)
    dmask = np.zeros((SIZE, SIZE), bool)
    for x in range(204, 580, 32):
        dmask |= line_mask(x, IN0, x, 108, 2)
    dmask |= text_mask("P5", 384, 160, 6)
    for cx in DECK_RAMPS:
        dmask |= arrow_mask(cx, 172, 0, 1, 30, 5)
    dimg = np.where(dmask[..., None], PAINT, dimg)
    edge = deck & (ys > DECK[3] - 16) & (ys <= DECK[3] - 12) & (((xs // 6) % 2) == 0)
    dimg = np.where(edge[..., None], YELLOW, dimg)
    image = np.where(deck[..., None], dimg, image)

    # Ramps: grooved concrete, hazard stripes along their sides, chevrons up
    for kind, half in (("ramp", DECK_RAMP_HALF), ("padramp", PAD_RAMP_HALF)):
        sel = kinds == kind
        grooves = (np.floor(heights * 3) % 2) == 0
        rimg = np.where(grooves[..., None], np.array((116, 118, 132), float),
                        np.array((96, 98, 112), float))
        image = np.where(sel[..., None], rimg, image)
        chev = sel & (np.abs((heights * 1.1) % 4 - 2) < 0.4)
        image[chev] = PAINT
    for cx in DECK_RAMPS:
        sel = (kinds == "ramp") & (np.abs(np.abs(xs - cx) - DECK_RAMP_HALF + 2.5) < 2.5)
        stripe = ((xs + ys) // 5) % 2 == 0
        image[sel & stripe] = YELLOW
        image[sel & ~stripe] = DARK
    for side in (-1, 1):
        sel = (kinds == "padramp") & (np.abs(np.abs(ys - C[1]) - PAD_RAMP_HALF + 2.5) < 2.5)
        stripe = ((xs + ys) // 5) % 2 == 0
        image[sel & stripe] = YELLOW
        image[sel & ~stripe] = DARK

    # Kickers: steel plates, yellow and black chevrons
    sel = kinds == "kicker"
    stripe = (np.floor(heights * 2.5) % 2) == 0
    image = np.where(sel[..., None], np.where(stripe[..., None], YELLOW, DARK), image)

    # The helipad: dark green deck, a yellow ring, a big white H in a circle
    pad = kinds == "pad"
    pimg = pick(n1, [(52, 74, 66), (48, 68, 62), (56, 80, 70)])
    pimg = np.where(((np.abs(R - (PAD_R - 15)) < 2.2) & ((np.floor(THETA / 10) % 2) == 0))[..., None],
                    YELLOW, pimg)
    pimg = np.where((np.abs(R - 30) < 1.6)[..., None], PAINT, pimg)
    hmask = (np.abs(DY) < 17) & ((np.abs(DX + 9) < 3.2) | (np.abs(DX - 9) < 3.2) | (
        (np.abs(DX) < 9) & (np.abs(DY) < 3)))
    pimg = np.where(hmask[..., None], PAINT, pimg)
    image = np.where(pad[..., None], pimg, image)

    # Puddles (the neon in them)
    puddle = (value_noise(26, 1, seed=31) + value_noise(70, 0.35, seed=32) > 0.78) & floor
    puddle &= ~paint_mask & ~yellow_mask
    image = np.where(puddle[..., None], np.array((38, 44, 70), float), image)
    streak = puddle & ((ys % 3) == 0) & (chunky(33, 2) > 0.55)
    image = np.where(streak[..., None], np.array((90, 70, 140), float), image)

    # Tyre marks
    tracks = np.zeros((SIZE, SIZE), bool)
    for radius in (176, 182, 214, 220):
        tracks |= np.abs(R - radius - value_noise(6, 5, seed=int(radius))) < 1.0
    image = np.where((tracks & floor & ~puddle)[..., None], image * 0.75, image)

    # Grime at the walls' feet (the parapet, the decks)
    raised = heights > 0.5
    near_raised = ndimage.distance_transform_edt(~raised)
    near_wall = ndimage.distance_transform_edt(INSIDE)
    grime = np.clip(1 - np.minimum(near_raised, near_wall) / 10, 0, 1) * (~raised) * INSIDE
    image = image * (1 - 0.35 * grime)[..., None]

    # Slopes lit as the mesh (ramps): their side to the light a little brighter
    gy, gx = np.gradient(ndimage.uniform_filter(heights, 3))
    tilt = np.clip(1 + 0.8 * (-gx * -0.45 + gy * -0.55), 0.8, 1.2)
    image = image * tilt[..., None]

    # ---- The night: ambient, the lamps' pools, the neon's glow ----
    ambient = np.array((0.34, 0.36, 0.5))
    light = np.zeros((SIZE, SIZE, 3)) + ambient
    for x, y, rot, color in lamps:
        # (the head hangs 5 px in front of the post)
        a = math.radians(rot)
        hx, hy = x + math.cos(a) * 5, y - math.sin(a) * 5
        d = np.hypot(xs - hx, ys - hy)
        pool = np.clip(1 - d / 70, 0, 1) ** 1.6
        level = heights[ij(x, y)]
        pool *= np.abs(heights - level) < 3
        light += pool[..., None] * hex_rgb(color)[None, None] / 255 * 1.0
    for text, x, y, dx, dy, s, color in signs:
        n = math.hypot(dx, dy)
        cx, cy = x + dx / n * 60, y + dy / n * 60
        d = np.hypot(xs - cx, ys - cy)
        glow = np.clip(1 - d / (110 * s), 0, 1) ** 2
        light += glow[..., None] * hex_rgb(color)[None, None] / 255 * 0.75
    # The parapet's neon tubes: a strip of light along the walls
    tube = np.clip(1 - near_wall / 14, 0, 1) ** 2 * INSIDE
    pink = np.where(((xs > DECK[0]) & (xs < DECK[1]) & (ys < DECK[3]))[..., None],
                    hex_rgb(NEON["cyan"]), hex_rgb(NEON["pink"]))
    light += tube[..., None] * pink / 255 * 0.45
    # The helipad's lights, the deck walls' neon
    for m in models:
        if m["type"] == "rooftop-bulb":
            d = np.hypot(xs - m["x"], ys - m["y"])
            light += (np.clip(1 - d / 14, 0, 1) ** 2)[..., None] * hex_rgb(m["color"]) / 255 * 0.6
    pad_glow = np.clip(1 - np.abs(R - PAD_R) / 18, 0, 1) ** 2 * (R > PAD_R)
    light += pad_glow[..., None] * hex_rgb(NEON["yellow"]) / 255 * 0.25
    deck_glow = np.clip(1 - np.abs(ys - DECK[3]) / 22, 0, 1) ** 2 * (ys > DECK[3]) * (
        xs > DECK[0]) * (xs < DECK[1])
    light += deck_glow[..., None] * hex_rgb(NEON["cyan"]) / 255 * 0.35
    # Shadows under the props (soft, dark)
    shadow = np.ones((SIZE, SIZE))
    sh = Image.fromarray(np.full((SIZE, SIZE), 255, np.uint8))
    sd = ImageDraw.Draw(sh)
    for m in models:
        circles, polys = footprint(m)
        for poly in polys:
            sd.polygon([(x + 2, y + 2) for x, y in shift(poly)], fill=120)
        for x, y, r in circles:
            x, y = x + OFF, y + OFF
            sd.ellipse((x - r + 1, y - r + 1, x + r + 2, y + r + 2), fill=140)
    shadow = ndimage.uniform_filter(np.array(sh, float) / 255, 3)
    # (the light painted in, and the lamps' and the neon's alone, for the hub:
    # baked_light, night_light)
    t["light"] = light * shadow[..., None]
    t["lamps"] = light - ambient
    image = image * t["light"]
    # The city far below round the tower (its own lights)
    image = np.where((~TOWER)[..., None], city_ground(), image)
    return np.clip(np.round(image), 0, 255).astype(np.uint8)


# ---- « La Façade » and the city far below ----

#: The lanes' lead-in painted on the deck (px before the parapet); their asphalt, their
#: chevrons (every CHEVRON_STEP px along), the façade's glass and its windows
LEAD_IN = 64
FACADE_ROAD = [(28, 30, 64), (32, 34, 70), (36, 38, 78), (30, 32, 68)]
FACADE_CHEVRON = (150, 240, 255)
CHEVRON_STEP = 26
GLASS = [(22, 18, 44), (26, 20, 50), (20, 16, 40)]
WINDOWS = [(255, 210, 120), (120, 230, 255), (255, 120, 200), (255, 240, 200)]


def road_marks(X, Y):
    """« La Façade »'s road at the arena points (X, Y px: arrays): its mask, its neon
    edges, its chevrons pointing the way round (down the west lane, round the U-turn,
    up the east one)"""
    road = np.zeros(np.shape(X), bool)
    across = np.full(np.shape(X), np.inf)
    along = np.zeros(np.shape(X))
    for k, lane in enumerate(LANES):
        on = (np.abs(X - lane) <= LANE_HALF) & (Y <= U_MIDDLE[1])
        road |= on
        across = np.where(on, X - lane, across)
        # (the west lane down, the east one up: their distance along the way round)
        u_end = U_MIDDLE[1]
        along = np.where(on, (Y - u_end) if k == 0 else (u_end - Y) + math.pi * U_TURN,
                         along)
    r = np.hypot(X - U_MIDDLE[0], Y - U_MIDDLE[1])
    angle = np.arctan2(Y - U_MIDDLE[1], X - U_MIDDLE[0])
    on = (np.abs(r - U_TURN) <= LANE_HALF) & (Y > U_MIDDLE[1])
    road |= on
    across = np.where(on, r - U_TURN, across)
    along = np.where(on, U_TURN * (math.pi - angle), along)
    edge = road & (np.abs(across) >= LANE_HALF - 2.5)
    chevron = road & (np.abs(across) <= LANE_HALF - 6) & (
        (along + np.abs(across) * 0.8) % CHEVRON_STEP < 4)
    return road, edge, chevron


def facade_image():
    """« La Façade »'s panel (the fold's image: its columns along the tower's edge from
    FOLD_X0, its rows down the wall from the edge): the road on a glass façade with lit
    windows, a neon frame, hazard stripes round the edge's curve off the road"""
    w, h = int(FOLD_X1 - FOLD_X0), int(round(FOLD_DEPTH))
    J, I = np.mgrid[0:h, 0:w].astype(float)
    X, Y = I + FOLD_X0 + 0.5, J + TOWER1 + 0.5
    g = np.random.default_rng(2040)
    small = g.random((h // 2 + 1, w // 2 + 1))
    noise = np.kron(small, np.ones((2, 2)))[:h, :w]
    img = pick(noise, GLASS)
    # The floors' windows: 6 x 8 px cells, a pane each, some lit
    cells = g.random((h // 8 + 1, w // 6 + 1))
    tint = g.integers(0, len(WINDOWS), cells.shape)
    cy, cx = (J // 8).astype(int), (I // 6).astype(int)
    pane = ((J % 8) >= 2) & ((J % 8) <= 6) & ((I % 6) >= 1) & ((I % 6) <= 4)
    lit = pane & (cells[cy, cx] < 0.22)
    colors = np.array(WINDOWS, float)[tint[cy, cx]]
    img = np.where(pane[..., None], img * 1.5, img)
    img = np.where(lit[..., None], colors * 0.8, img)
    # The edge's curve off the road: hazard stripes; the panel's neon frame
    arc = FOLD_RADIUS * math.pi / 2
    stripe = ((I + J) // 6) % 2 == 0
    cornice = J < arc
    img = np.where((cornice & stripe)[..., None], np.array((200, 170, 50), float), img)
    img = np.where((cornice & ~stripe)[..., None], np.array((30, 30, 36), float), img)
    frame = (I < 3) | (I >= w - 3) | (J >= h - 3)
    img = np.where(frame[..., None], hex_rgb(NEON["cyan"]), img)
    # The road
    road, edge, chevron = road_marks(X, Y)
    img = np.where(road[..., None], pick(noise, FACADE_ROAD), img)
    img = np.where(edge[..., None], hex_rgb(NEON["cyan"]), img)
    img = np.where(chevron[..., None], np.array(FACADE_CHEVRON, float), img)
    return np.clip(np.round(img), 0, 255).astype(np.uint8)


def city_ground():
    """The city far below (seen from the roof): its blocks' dark roofs, its streets
    (a grid), their lamps and the cars' lights"""
    g = np.random.default_rng(2041)
    block = 72
    street = 14
    bx, by = (xs + 20) % block, (ys + 44) % block
    is_street = (bx < street) | (by < street)
    roofs = pick(np.clip(chunky(41, 4) * 0.8 + 0.1, 0, 0.999),
                 [(20, 16, 34), (26, 20, 40), (16, 14, 28), (30, 24, 44)])
    asphalt = np.array((40, 36, 56), float)
    img = np.where(is_street[..., None], asphalt, roofs)
    # (the lines down the streets' middles, the lamps at the crossings, the cars)
    mid = ((np.abs(bx - street / 2) < 0.8) & (by >= street)) | (
        (np.abs(by - street / 2) < 0.8) & (bx >= street))
    img = np.where((mid & ((xs + ys) % 10 < 5))[..., None], np.array((120, 100, 60), float), img)
    lamp = (bx < street) & (by < street) & (np.hypot(bx - 1, by - 1) < 2.5)
    img = np.where(lamp[..., None], np.array((255, 214, 140), float), img)
    cars = is_street & (g.random((SIZE, SIZE)) < 0.006)
    car_color = np.where((g.random((SIZE, SIZE)) < 0.5)[..., None],
                         np.array((255, 60, 60), float), np.array((255, 250, 220), float))
    img = np.where(cars[..., None], car_color, img)
    return img


def baked_light(t):
    """The night's light painted into the map (RGB: the ambient, the lamps' pools, the
    neon's glow, the props' shadows; the hub's decal takes it out and lights it by the
    hour: tools/hub/circuits.py), the decor drawn again from its seed as main() does"""
    rng.seed(42)
    props, lamps = decor()
    _, signs = edge_decor(t["heights"])
    paint(t, props, lamps, signs)
    return t["light"]


def night_light(t):
    """The lamps' pools and the neon's glow alone (RGB, the ambient taken off: the
    hub's glow map at night, tools/hub/circuits.py), after baked_light"""
    if "lamps" not in t:
        baked_light(t)
    return t["lamps"]


# ---- Background: the night sky, the city's skyline ----


def background():
    w, h = 200, 112
    img = Image.new("RGB", (w, h))
    px = img.load()
    top, horizon = (12, 8, 34), (96, 26, 84)
    for y in range(h):
        k = min(1, y / 74) ** 1.6
        color = tuple(round(top[c] * (1 - k) + horizon[c] * k) for c in range(3))
        for x in range(w):
            px[x, y] = color
    g = random.Random(4)
    # (no stars nor moon: the sky is stretched over a cylinder, they would streak;
    # the stars' draws kept: the same skyline)
    for _ in range(70):
        g.randrange(w), g.randrange(0, 50), g.random()
    d = ImageDraw.Draw(img)
    # Far towers (violet), near ones (dark, lit windows, red bulbs on their antennas)
    for color, base, low, high, lit in (((54, 24, 74), 78, 14, 40, 0.18),
                                        ((24, 12, 38), 80, 8, 30, 0.32)):
        x = -6
        while x < w:
            width = g.randint(6, 16)
            height = g.randint(low, high)
            d.rectangle((x, base - height, x + width, base), fill=color)
            if g.random() < 0.3:
                d.line((x + width // 2, base - height - g.randint(3, 8), x + width // 2,
                        base - height), fill=color)
                px[min(w - 1, x + width // 2), max(0, base - height - 8)] = (255, 50, 70)
            for wy in range(base - height + 2, base - 1, 3):
                for wx in range(x + 1, x + width - 1, 2):
                    if 0 <= wx < w and g.random() < lit:
                        px[wx, wy] = g.choice([(255, 210, 120), (120, 230, 255),
                                               (255, 110, 200), (255, 240, 200)])
            if g.random() < 0.25 and height > 16:
                neon = g.choice([(255, 63, 168), (40, 224, 255), (180, 92, 255)])
                yy = base - height + g.randint(3, 8)
                d.line((x + 1, yy, x + width - 1, yy), fill=neon)
            x += width + g.randint(-1, 3)
    d.rectangle((0, 80, w, h), fill=(18, 10, 26))
    return img.resize((400, 224), Image.NEAREST)


# ---- Spawns, items, the AIs' patrol ----


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def spawn_points():
    spawns = []
    for angle, r in ((90, 232), (135, 232), (45, 232), (180, 232), (0, 232), (215, 232),
                     (325, 232), (270, 168)):
        x, y = polar(angle, r)
        spawns.append({"x": round(x), "y": round(y),
                       "direction": round(heading(C[0] - x, C[1] - y))})
    return spawns


def item_spots():
    spots = [polar(a, 20) for a in (45, 135, 225, 315)]
    spots += [(240, 150), (384, 120), (528, 150)]
    spots += [polar(a, 190) for a in (0, 60, 120, 180, 240, 300)]
    spots += [polar(a, 95) for a in (90, 270)]
    spots += [(104, 612), (668, 400), (100, 400), (384, 680), (594, 128)]
    return [{"x": round(x), "y": round(y)} for x, y in spots]


def patrol():
    out = []
    for k in range(12):
        a = 30 * k
        x, y = polar(a, PATROL_R)
        ux, uy = math.cos(math.radians(a)), math.sin(math.radians(a))
        out.append({"a": {"x": round(x - ux * 12), "y": round(y - uy * 12)},
                    "b": {"x": round(x + ux * 12), "y": round(y + uy * 12)}})
    return out


# ---- Checks ----


def check(heights, grounds, spawns, spots, bases, checkpoints, arena):
    ok = True
    drivable = grounds == 255
    clear = ndimage.binary_erosion(drivable, iterations=5)

    def on(x, y):
        return clear[ij(x, y)]

    named = ([("spawn", s) for s in spawns] + [("item", s) for s in spots]
             + [("base", b) for b in bases])
    # (« La Façade »: the bottom of its U-turn on the wall)
    named.append(("facade", {"x": U_MIDDLE[0], "y": U_MIDDLE[1] + U_TURN}))
    for cp in checkpoints:
        named.append(("checkpoint", {"x": (cp["a"]["x"] + cp["b"]["x"]) / 2,
                                     "y": (cp["a"]["y"] + cp["b"]["y"]) / 2}))
    for kind, p in named:
        if not on(p["x"], p["y"]):
            print(f"  ! {kind} at {p['x']},{p['y']} not on clear drivable ground")
            ok = False
    for s in spawns:
        if heights[ij(s["x"], s["y"])] > 0.01:
            print(f"  ! spawn {s} not on the floor")
            ok = False
    # Reachability: flood from spawns[0], never climbing more than 1 per pixel
    seen = np.zeros((SIZE, SIZE), bool)
    sy, sx = ij(spawns[0]["x"], spawns[0]["y"])
    seen[sy, sx] = True
    stack = [(sx, sy)]
    while stack:
        x, y = stack.pop()
        h = heights[y, x]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < SIZE and 0 <= ny < SIZE and not seen[ny, nx] and drivable[ny, nx] \
                    and heights[ny, nx] - h <= 1.0:
                seen[ny, nx] = True
                stack.append((nx, ny))
    for kind, p in named:
        if not seen[ij(p["x"], p["y"])]:
            print(f"  ! {kind} at {p['x']},{p['y']} unreachable")
            ok = False
    circle = np.hypot(xs - arena["x"], ys - arena["y"]) <= 0.8 * arena["radius"]
    share = (seen & circle).sum() / circle.sum()
    print(f"  arena circle (0.8 r) reachable: {share:.0%}; drivable reachable "
          f"{seen.sum() / drivable.sum():.0%}")
    print("  checks:", "OK" if ok else "FAILED")
    return ok


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    props, lamps = decor()
    edges, signs = edge_decor(t["heights"])
    models = props + wall_models() + edges
    image = paint(t, props, lamps, signs)
    grounds = grounds_image(props)

    def encode(heights):
        level = np.clip(128 + heights / HEIGHT_SCALE * 127, 0, 255.99)
        red = np.floor(level)
        green = np.clip(np.round((level - red) * 256), 0, 255)
        return np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    hm = encode(t["heights"])
    # (the ground's mesh: the city far below round the tower; the physics keeps the
    # deck's level there, its walls the grounds')
    mesh_hm = encode(np.where(TOWER, mesh_heights(t["heights"]), CITY))

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).convert("RGB").save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(hm).save(maps / f"{CID}-heights.png", optimize=True)
    Image.fromarray(mesh_hm).save(maps / f"{CID}-mesh-heights.png", optimize=True)
    background().save(maps / f"{CID}-background.png", optimize=True)
    Image.fromarray(facade_image()).save(maps / f"{CID}-facade.png", optimize=True)
    if preview:
        Image.fromarray(image).save(preview)
        over = image.copy()
        over[grounds == 0] = (over[grounds == 0] * 0.4 + np.array((255, 0, 0)) * 0.6).astype(np.uint8)
        Image.fromarray(over).save(preview.replace(".png", "-grounds.png"))

    spawns = spawn_points()
    spots = item_spots()
    checkpoints = patrol()
    arena = {"x": C[0], "y": C[1], "radius": 272.0}
    bases = [{"x": 104, "y": 440}, {"x": 664, "y": 440}]
    check(t["heights"], grounds, spawns, spots, bases, checkpoints, arena)
    # (the files' coordinates: the map's, OFF px further than the arena's)
    for m in models:
        m["x"], m["y"] = r1(m["x"] + OFF), r1(m["y"] + OFF)
        for key in ("points", "inner"):
            if key in m and m["type"] != "rooftop-tower":
                m[key] = [[r1(x + OFF), r1(y + OFF)] for x, y in m[key]]
    for p in spawns + spots + bases:
        p["x"], p["y"] = p["x"] + OFF, p["y"] + OFF
    for cp in checkpoints:
        for end in ("a", "b"):
            cp[end] = {"x": cp[end]["x"] + OFF, "y": cp[end]["y"] + OFF}
    arena = {"x": C[0] + OFF, "y": C[1] + OFF, "radius": arena["radius"]}
    fold = {"kind": "fold", "from": [FOLD_X0 + OFF, TOWER1 + OFF],
            "to": [FOLD_X1 + OFF, TOWER1 + OFF], "radius": FOLD_RADIUS,
            "depth": round(FOLD_DEPTH, 1), "angle": 90,
            "texture": f"assets/img/maps/{CID}-facade.png", "neon": NEON["cyan"]}
    start = spawns[0]
    data = {
        "id": CID,
        "name": "Toit Néon",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#0c0822",
        "backgroundBottom": "#120a1a",
        "bgColor": "#0c0822",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": start["x"], "y": start["y"]},
        "direction": start["direction"],
        "mapGrounds": [],
        "three": {},
        "checkpoints": checkpoints,
        "items": [],
        "sprites": {},
        "buildings": [],
        "heightmap": f"assets/img/maps/{CID}-heights.png",
        "heightScale": HEIGHT_SCALE,
        "heightPrecise": True,
        "terrainCell": 1,
        "meshHeightmap": f"assets/img/maps/{CID}-mesh-heights.png",
        "meshCell": 4,
        "ledges": True,
        "antiGravity": [fold],
        "models": models,
        "spawns": spawns,
        "itemSpots": spots,
        "arena": arena,
        "bases": bases,
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":"),
                                                           ensure_ascii=False))
    print(f"{CID}: {len(models)} props, {len(spots)} item boxes")


if __name__ == "__main__":
    main()
