"""Patinoire Glacier: a battle arena in relief, Nintendo 64 style. A frozen ice rink at
the foot of a glacier: an oval of blue-white ice (skate scratches, cracks, painted
hockey lines, two goals) inside low boards (six gaps onto the snowy surroundings, also
drivable), a snow mound in the middle with an igloo on top (two ramps up, its other
edges drop off: jumps), two ice kickers, ice-block pillars, two snow decks with their
ramp out in the snow, a wooden chalet with warm windows, frozen pines, snowmen, crystal
spires, string lights, and the glacier's faceted walls all round. The whole arena is
slippery (the weather's grip).

The cliffs are ledges (the engine's `ledges`): a kart drives off them, never up them.

Writes the map (its faces shaded), the grounds, a precise heightmap (red: grey level,
green: 1/256), the ground mesh's heightmap, the background and the JSON (low-poly props
from world/props/ice.ts, item boxes, spawns), then checks the layout.

usage: <python with numpy, scipy, pillow> tools/ice_arena_map.py [--preview out.png]
"""
import json
import math
import random
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent / "src/assets"
CID = "ice-arena"

SIZE = 768
C = (SIZE / 2, SIZE / 2)
#: The rink: an oval (its half axes), the snow round it a little higher
RINK_A = 236.0
RINK_B = 178.0
SNOW_H = 2.0
#: The six gaps in the boards (angles on the oval), their width (px)
GAPS = (30, 90, 150, 210, 270, 330)
GAP_WIDTH = 50.0
#: The snow bank up to the glacier (not drivable past WALL_R)
BANK_R = 298.0
WALL_R = 338.0
BANK_TOP = 18.0
RIM_TOP = 84.0
#: The snow mound in the middle (an igloo on top), its ramps (east, west)
MOUND_R = 52.0
MOUND_TOP = 20.0
RAMP_LENGTH = 82.0
RAMP_HALF = 19.0
IGLOO_R = 15.0
#: The snow decks out in the snow (north-east, south-west) and their ramps
TABLE_ANGLES = (315, 135)
TABLE_R = 262.0
TABLE_HALF = 24.0
TABLE_TOP = 15.0
TABLE_RAMP = 60.0
TABLE_RAMP_HALF = 15.0
#: The ice kickers (north, south): a wedge, its high end drops off
KICKER_R = 104.0
KICKER_HALF_LENGTH = 22.0
KICKER_HALF_WIDTH = 16.0
KICKER_TOP = 6.0
#: The goals (west, east), their mouth towards the middle
GOAL_X = 214.0
#: World units for 127 grey levels
HEIGHT_SCALE = 100.0
FACET = 16
SUN = np.array([-0.45, -0.55, 0.7])
SUN = SUN / np.linalg.norm(SUN)

rng = random.Random(41)

ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float)
DX = xs - C[0]
DY = ys - C[1]
R = np.hypot(DX, DY)
THETA = np.degrees(np.arctan2(DY, DX)) % 360
#: Distance to the boards (px, < 0 on the ice): the oval's, roughly
E = np.hypot(DX / RINK_A, DY / RINK_B)
BOARD_D = (E - 1) * R / np.maximum(E, 1e-6)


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


def polar(angle, r):
    a = math.radians(angle)
    return C[0] + math.cos(a) * r, C[1] + math.sin(a) * r


def oval(angle, k=1.0):
    """A point of the rink's oval (its parameter angle), k times its size"""
    a = math.radians(angle)
    return C[0] + math.cos(a) * RINK_A * k, C[1] + math.sin(a) * RINK_B * k


def r1(v):
    return round(float(v), 1)


# ---- The structures (each: its height where it stands, -inf elsewhere) ----


def local(cx, cy, ux, uy):
    """Coordinates along (u) and across a direction, from a point"""
    along = (xs - cx) * ux + (ys - cy) * uy
    across = -(xs - cx) * uy + (ys - cy) * ux
    return along, across


def ramp(cx, cy, ux, uy, length, half, top):
    """A ramp from (cx, cy) going up along u to `top` after `length`"""
    along, across = local(cx, cy, ux, uy)
    inside = (along >= 0) & (along <= length) & (np.abs(across) <= half)
    return np.where(inside, top * along / length, -np.inf)


def table_frame(angle):
    tx, ty = polar(angle, TABLE_R)
    rot = math.radians(angle)
    u = (math.cos(rot), math.sin(rot))
    v = (-math.sin(rot), math.cos(rot))
    return tx, ty, u, v


def structures():
    out = []
    out.append(("mound", np.where(R <= MOUND_R, MOUND_TOP, -np.inf)))
    for side in (-1, 1):
        start = C[0] + side * (MOUND_R + RAMP_LENGTH - 2)
        out.append(("ramp", ramp(start, C[1], -side, 0, RAMP_LENGTH, RAMP_HALF, MOUND_TOP)))
    tables = []
    for angle in TABLE_ANGLES:
        tx, ty, u, v = table_frame(angle)
        along, across = local(tx, ty, *u)
        d = np.maximum(np.abs(along), np.abs(across))
        corner = np.hypot(np.maximum(np.abs(along) - TABLE_HALF + 8, 0),
                          np.maximum(np.abs(across) - TABLE_HALF + 8, 0))
        inside = (d <= TABLE_HALF) & (corner <= 8)
        out.append(("table", np.where(inside, TABLE_TOP, -np.inf)))
        sx = tx - v[0] * (TABLE_HALF + TABLE_RAMP - 2)
        sy = ty - v[1] * (TABLE_HALF + TABLE_RAMP - 2)
        out.append(("tramp", ramp(sx, sy, v[0], v[1], TABLE_RAMP, TABLE_RAMP_HALF, TABLE_TOP)))
        tables.append((tx, ty, angle))
    for angle in (90, 270):
        kx, ky = polar(angle, KICKER_R)
        rot = math.radians(angle)
        ux, uy = -math.sin(rot), math.cos(rot)
        out.append(("kicker", ramp(kx - ux * KICKER_HALF_LENGTH, ky - uy * KICKER_HALF_LENGTH,
                                   ux, uy, 2 * KICKER_HALF_LENGTH, KICKER_HALF_WIDTH, KICKER_TOP)))
    return out, tables


def build():
    # The ice: dead flat. The snow: a little higher, soft drifts, then the bank
    drifts = value_noise(12, 1.0, seed=3) + value_noise(30, 0.35, seed=4)
    snow = (SNOW_H + drifts * smoothstep((BOARD_D - 8) / 30)) * smoothstep((BOARD_D + 3) / 10)
    bank = BANK_TOP * smoothstep((R - BANK_R) / (WALL_R - BANK_R)) ** 1.4
    rim = RIM_TOP * smoothstep((R - WALL_R) / 40) + value_noise(12, 9, seed=9) * (R > WALL_R + 12)
    ground = np.maximum(snow, 0) + bank + np.maximum(rim, 0)
    parts, tables = structures()
    heights = ground.copy()
    kinds = np.zeros((SIZE, SIZE), dtype="<U6")
    for kind, h in parts:
        top = (h > heights - 0.01) & np.isfinite(h)
        heights = np.where(top, np.maximum(heights, h), heights)
        kinds[np.isfinite(h)] = kind

    # ---- Low-poly: the glacier's faces (a grid of FACET pixels, rough seracs) ----
    n = SIZE // FACET + 1
    gy, gx = np.mgrid[0:n, 0:n] * FACET
    gx = np.minimum(gx, SIZE - 1)
    gy = np.minimum(gy, SIZE - 1)
    gh = heights[gy, gx].copy()
    gr = R[gy, gx]
    gh += np.random.default_rng(5).uniform(-5, 5, gh.shape) * (gr > WALL_R + 6)
    facets = facet_interpolate(gh)
    wall = smoothstep((R - WALL_R - 2) / 10)
    heights = heights * (1 - wall) + facets * wall
    return {"heights": heights, "kinds": kinds, "tables": tables}


def facet_interpolate(gh):
    i = (xs // FACET).astype(int)
    j = (ys // FACET).astype(int)
    fx = (xs % FACET) / FACET
    fy = (ys % FACET) / FACET
    h00 = gh[j, i]
    h10 = gh[j, i + 1]
    h01 = gh[j + 1, i]
    h11 = gh[j + 1, i + 1]
    low = fx + fy <= 1
    return np.where(low, h00 + (h10 - h00) * fx + (h01 - h00) * fy,
                    h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fy))


def shade_of(heights):
    """Light of each pixel: its slope lit by the sun (as the engine's mesh, 4 px)"""
    gy, gx = np.gradient(ndimage.uniform_filter(heights, 3))
    nx, ny, nz = -gx, gy, np.ones_like(gx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    light = (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / norm
    return 0.55 + 0.6 * np.clip(light, 0, 1)


def baked_light(t):
    """The light painted into the map (the hub's decal takes it out: tools/hub/circuits.py)"""
    return shade_of(t["heights"])


def steepness(heights):
    gy, gx = np.gradient(heights)
    return np.hypot(gx, gy)


# ---- The boards: the oval's polylines between the gaps ----


def board_segments():
    """The boards' posts (map px), a list per stretch between two gaps"""
    perimeter = math.pi * (3 * (RINK_A + RINK_B) - math.sqrt((3 * RINK_A + RINK_B) * (RINK_A + 3 * RINK_B)))
    half_gap = GAP_WIDTH / 2 / perimeter * 360
    segments = []
    for k, g in enumerate(GAPS):
        nxt = GAPS[(k + 1) % len(GAPS)] + (360 if k + 1 == len(GAPS) else 0)
        a0, a1 = g + half_gap, nxt - half_gap
        n = max(2, int((a1 - a0) / 4))
        segments.append([oval(a0 + (a1 - a0) * i / n) for i in range(n + 1)])
    return segments


# ---- Painting ----


def pick(noise, colors):
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


ICE = [(198, 230, 242), (188, 222, 238), (208, 236, 246), (180, 216, 234)]
ICE_DEEP = [(150, 200, 228), (140, 192, 224), (160, 208, 232)]
SNOW = [(246, 250, 254), (238, 244, 252), (252, 253, 255), (230, 238, 248)]
SNOW_SHADE = [(230, 238, 250), (224, 234, 248), (236, 242, 252)]
SERAC = [(150, 204, 232), (118, 178, 220), (184, 224, 242), (98, 156, 204), (136, 194, 228)]
ROCK = [(132, 144, 164), (118, 130, 152), (146, 158, 178)]
PACKED = [(226, 236, 248), (214, 226, 242)]
RED = (214, 58, 66)
BLUE = (58, 104, 204)


def scratches(seed, count, rmin, rmax, inside):
    """Skate scratches: arcs of circles, thin"""
    g = np.random.default_rng(seed)
    out = np.zeros((SIZE, SIZE), bool)
    for _ in range(count):
        cx, cy = g.uniform(100, SIZE - 100), g.uniform(140, SIZE - 140)
        radius = g.uniform(rmin, rmax)
        a0 = g.uniform(0, 360)
        span = g.uniform(30, 110)
        x0, x1 = int(max(0, cx - radius - 2)), int(min(SIZE, cx + radius + 3))
        y0, y1 = int(max(0, cy - radius - 2)), int(min(SIZE, cy + radius + 3))
        d = np.hypot(xs[y0:y1, x0:x1] - cx, ys[y0:y1, x0:x1] - cy)
        a = (np.degrees(np.arctan2(ys[y0:y1, x0:x1] - cy, xs[y0:y1, x0:x1] - cx)) - a0) % 360
        out[y0:y1, x0:x1] |= (np.abs(d - radius) < 0.6) & (a < span)
    return out & inside


def cracks(seed, count, inside):
    """Cracks in the ice: random walks branching"""
    g = random.Random(seed)
    img = Image.new("L", (SIZE, SIZE), 0)
    d = ImageDraw.Draw(img)
    for _ in range(count):
        a = g.uniform(0, 360)
        x, y = oval(a, g.uniform(0.2, 0.9))
        heading = g.uniform(0, 2 * math.pi)
        stack = [(x, y, heading, g.randint(5, 9))]
        while stack:
            x, y, h, steps = stack.pop()
            for _ in range(steps):
                h += g.uniform(-0.7, 0.7)
                nx, ny = x + math.cos(h) * g.uniform(4, 8), y + math.sin(h) * g.uniform(4, 8)
                d.line((x, y, nx, ny), fill=255, width=1)
                if g.random() < 0.18:
                    stack.append((nx, ny, h + g.choice((-1, 1)) * g.uniform(0.6, 1.2), 3))
                x, y = nx, ny
    return (np.array(img) > 0) & inside


def paint(t, models):
    heights, kinds = t["heights"], t["kinds"]
    n1 = np.clip(chunky(11, 2) * 0.6 + value_noise(40, 0.25, seed=12) + 0.2, 0, 0.999)
    n2 = np.clip(chunky(13, 3) * 0.7 + value_noise(20, 0.2, seed=14) + 0.15, 0, 0.999)
    rink = BOARD_D < -1
    flat = kinds == ""

    # Snow everywhere, the ice inside the boards (clear deep patches, frosty ones)
    image = pick(n1, SNOW)
    drift_shade = value_noise(14, 1, seed=21) > 0.35
    image = np.where(drift_shade[..., None], pick(n2, SNOW_SHADE), image)
    ice = pick(n1, ICE)
    deep = value_noise(9, 1, seed=22) + value_noise(30, 0.3, seed=23) > 0.45
    ice = np.where(deep[..., None], pick(n2, ICE_DEEP), ice)
    frost = value_noise(16, 1, seed=24) < -0.5
    ice = np.where(frost[..., None], ice * 0.4 + np.array([250, 252, 255]) * 0.6, ice)
    image = np.where(rink[..., None], ice, image)

    # Painted lines (under the scratches): red centre line, blue lines, circles
    on_ice = rink & flat
    lines = np.zeros((SIZE, SIZE, 3))
    paint_mask = np.zeros((SIZE, SIZE), bool)

    def lay(mask, color):
        nonlocal lines, paint_mask
        mask = mask & on_ice
        lines[mask] = color
        paint_mask |= mask

    lay(np.abs(DX) < 3, RED)
    lay(np.abs(np.abs(DX) - 96) < 3, BLUE)
    lay((np.abs(np.abs(DX) - GOAL_X) < 1) & (np.abs(DY) < 118), RED)
    lay(np.abs(R - 88) < 2, BLUE)
    for sx in (-1, 1):
        for sy in (-1, 1):
            fx, fy = C[0] + sx * 158, C[1] + sy * 82
            d = np.hypot(xs - fx, ys - fy)
            lay((np.abs(d - 26) < 1.5) | (d < 4), RED)
            # (the hash marks on the circle)
            lay((np.abs(np.abs(ys - fy) - 26) < 4) & (np.abs(np.abs(xs - fx) - 6) < 1), RED)
        # The goal crease: a blue half disc in front of the goal
        gx = C[0] + sx * GOAL_X
        d = np.hypot(xs - gx, ys - C[1])
        crease = (d < 26) & ((xs - gx) * sx < 0)
        image = np.where((crease & on_ice)[..., None], image * 0.55 + np.array([110, 170, 240]) * 0.45, image)
        lay(crease & (d > 24), RED)
    soft = 0.78 + 0.12 * chunky(31, 2)
    image = np.where(paint_mask[..., None], image * (1 - soft[..., None]) + lines * soft[..., None], image)

    # Skate scratches (light), cracks (dark blue)
    sc = scratches(41, 260, 20, 160, rink)
    image[sc] = image[sc] * 0.35 + np.array([252, 254, 255]) * 0.65
    cr = cracks(42, 26, rink & flat)
    image[cr] = (104, 156, 200)
    cr_light = ndimage.binary_dilation(cr) & ~cr & rink & flat
    image[cr_light] = image[cr_light] * 0.7 + np.array([236, 248, 255]) * 0.3

    # Kart tracks in the snow (soft grooves round the rink)
    tracks = np.zeros((SIZE, SIZE), bool)
    for k, width in ((1.12, 1.1), (1.17, 1.1), (1.24, 1.0)):
        tracks |= np.abs(E - k - value_noise(6, 0.015, seed=int(k * 100))) < width / 240
    snowy = (BOARD_D > 3) & (R < WALL_R - 4) & flat
    image = np.where((tracks & snowy)[..., None], image * 0.9, image)

    # The bank and the glacier: snow on the gentle faces, seracs on the steep ones
    steep = steepness(heights)
    glacier = R > WALL_R - 2
    serac = pick(n2, SERAC[:3]) * (0.94 + 0.1 * chunky(52, 2))[..., None]
    iced = glacier & (steep > 0.7 + value_noise(10, 0.25, seed=54))
    image = np.where(iced[..., None], serac, image)
    rock = glacier & (steep > 1.8) & (value_noise(18, 1, seed=53) > 0.6)
    image = np.where(rock[..., None], pick(n2, ROCK), image)

    # The mound: packed snow, a ring of ice blocks round the igloo
    mound = kinds == "mound"
    image = np.where(mound[..., None], pick(n1, PACKED), image)
    ring = mound & (np.abs(R - 34) < 3) & ((np.floor(THETA / 10) % 2) == 0)
    image[ring] = (150, 206, 236)
    # The decks: packed snow, a blue star in the middle
    tables = kinds == "table"
    image = np.where(tables[..., None], pick(n1, PACKED), image)
    for tx, ty, _ in t["tables"]:
        d = np.hypot(xs - tx, ys - ty)
        a = np.arctan2(ys - ty, xs - tx)
        star = d < 7 + 4 * np.cos(5 * a)
        image[star & tables] = (90, 150, 224)

    # Ramps: packed snow steps, ice-blue chevrons; kickers: clear ice, orange chevrons
    for kind in ("ramp", "tramp", "kicker"):
        sel = kinds == kind
        if kind == "kicker":
            stripe = (np.floor(heights * 3.0) % 2) == 0
            base = np.where(stripe[..., None], np.array(ICE_DEEP[0], float), np.array(ICE[2], float))
            chevron = sel & (np.abs((heights * 2.0) % 4 - 2) < 0.5)
            mark = (250, 146, 56)
        else:
            stripe = (np.floor(heights * 1.6) % 2) == 0
            base = np.where(stripe[..., None], np.array(PACKED[0], float), np.array(PACKED[1], float))
            chevron = sel & (np.abs((heights * 1.0) % 4 - 2) < 0.4)
            mark = (98, 172, 232)
        image = np.where(sel[..., None], base * (0.94 + 0.1 * chunky(21, 2))[..., None], image)
        image[chevron] = mark

    # Cliffs (in the texture, under the walls): ice layers
    cl = ndimage.binary_dilation(steep > 0.9, iterations=1) & (R < WALL_R - 4)
    image = np.where(cl[..., None], serac, image)

    # The boards' line on the ground (dark under them)
    board_line = (np.abs(BOARD_D) < 2.5)
    image = np.where(board_line[..., None], image * 0.75, image)

    # Blob shadows under the props (bluish)
    shadow = np.ones((SIZE, SIZE))
    radii = {"ice-pine": 8, "ice-snowman": 5, "ice-block": 8, "ice-crystal": 8, "ice-igloo": 17,
             "ice-cabin": 20, "ice-goal": 9, "ice-boulder": 9, "banner": 2}
    for m in models:
        radius = radii.get(m["type"])
        if not radius:
            continue
        radius *= m.get("scale", 1)
        x0, x1 = int(max(0, m["x"] - radius - 4)), int(min(SIZE, m["x"] + radius + 5))
        y0, y1 = int(max(0, m["y"] - radius - 4)), int(min(SIZE, m["y"] + radius + 5))
        sub = np.hypot(xs[y0:y1, x0:x1] - m["x"] - 3, (ys[y0:y1, x0:x1] - m["y"] + 2) * 1.2)
        shadow[y0:y1, x0:x1] = np.minimum(shadow[y0:y1, x0:x1], np.where(sub < radius, 0.8, 1))
    shaded = image * (shade_of(heights) * shadow)[..., None]
    # (the shadows a bit blue, as on snow)
    blue = (1 - shadow)[..., None] * np.array([-8, 0, 22])
    return np.clip(np.round(shaded + blue), 0, 255).astype(np.uint8)


# ---- Decor ----


def decor(t):
    kinds = t["kinds"]
    models = []

    def clear(x, y, apart):
        return all(math.hypot(x - m["x"], y - m["y"]) > apart for m in models
                   if m["type"] not in ("ice-boards", "ice-lights"))

    def snow_spot(x, y):
        ix, iy = int(x), int(y)
        return (0 <= ix < SIZE and 0 <= iy < SIZE and kinds[iy, ix] == ""
                and BOARD_D[iy, ix] > 14 and R[iy, ix] < BANK_R - 4)

    # The boards and the string lights on them
    for seg in board_segments():
        models.append({"type": "ice-boards", "x": r1(seg[0][0]), "y": r1(seg[0][1]),
                       "points": [[r1(x), r1(y)] for x, y in seg]})
        posts = seg[::3] if (len(seg) - 1) % 3 == 0 else seg[::3] + [seg[-1]]
        models.append({"type": "ice-lights", "x": r1(posts[0][0]), "y": r1(posts[0][1]),
                       "points": [[r1(x), r1(y)] for x, y in posts]})
    # Lights strung across the gaps, high over the karts
    segs = board_segments()
    for k, seg in enumerate(segs):
        a, b = seg[-1], segs[(k + 1) % len(segs)][0]
        models.append({"type": "ice-lights", "x": r1(a[0]), "y": r1(a[1]),
                       "points": [[r1(a[0]), r1(a[1])], [r1(b[0]), r1(b[1])]]})
    # The goals: their mouth to the middle
    for side in (-1, 1):
        models.append({"type": "ice-goal", "x": round(C[0] + side * GOAL_X), "y": round(C[1]),
                       "rotation": 180 if side > 0 else 0})
    # The igloo on the mound, its door to the south
    models.append({"type": "ice-igloo", "x": round(C[0]), "y": round(C[1]), "rotation": 90})
    # Cover on the ice: ice-block pillars, snowmen
    for sx in (-1, 1):
        for sy in (-1, 1):
            models.append({"type": "ice-block", "x": round(C[0] + sx * 118), "y": round(C[1] + sy * 66),
                           "rotation": rng.randrange(360), "scale": 1.0})
            models.append({"type": "ice-snowman", "x": round(C[0] + sx * 58), "y": round(C[1] + sy * 74),
                           "rotation": round(math.degrees(math.atan2(-sy, -sx)))})
    # The chalet (north-west, in the snow), facing the rink
    cx, cy = polar(225, 266)
    models.append({"type": "ice-cabin", "x": round(cx), "y": round(cy), "rotation": 45, "scale": 1.3})
    # A grove south-east: pines and snowmen; crystal spires and snowy boulders round
    grove = [(35, 258, "ice-pine", 1.1), (45, 280, "ice-pine", 1.3), (55, 262, "ice-pine", 0.9),
             (47, 246, "ice-snowman", 1.2), (28, 280, "ice-pine", 1.0)]
    for a, r, kind, s in grove:
        x, y = polar(a, r)
        models.append({"type": kind, "x": round(x), "y": round(y), "scale": s,
                       "rotation": round(math.degrees(math.atan2(C[1] - y, C[0] - x)))})
    for a, r, s in ((0, 272, 1.1), (180, 272, 1.1), (100, 258, 0.9), (260, 258, 0.9),
                    (205, 284, 0.8), (340, 282, 0.8)):
        x, y = polar(a, r)
        models.append({"type": "ice-crystal", "x": round(x), "y": round(y), "scale": s,
                       "rotation": rng.randrange(360)})
    for _ in range(600):
        if sum(m["type"] in ("ice-pine", "ice-boulder") for m in models) >= 12:
            break
        a, r = rng.uniform(0, 360), rng.uniform(270, 292)
        x, y = polar(a, r)
        if snow_spot(x, y) and clear(x, y, 38):
            kind = rng.choice(["ice-pine", "ice-pine", "ice-boulder"])
            models.append({"type": kind, "x": round(x), "y": round(y),
                           "scale": round(rng.uniform(0.8, 1.15), 2), "rotation": rng.randrange(360)})
    # Up on the glacier: pines, snowy boulders, crystals
    rim = []
    for _ in range(4000):
        if len(rim) >= 80:
            break
        x, y = rng.uniform(10, SIZE - 10), rng.uniform(10, SIZE - 10)
        if math.hypot(x - C[0], y - C[1]) < WALL_R + 20:
            continue
        if any(math.hypot(x - m["x"], y - m["y"]) < 26 for m in rim):
            continue
        kind = rng.choices(["ice-pine", "ice-boulder", "ice-crystal"], [6, 3, 1])[0]
        rim.append({"type": kind, "x": round(x), "y": round(y),
                    "scale": round(rng.uniform(0.9, 1.5), 2), "rotation": rng.randrange(360)})
    models += rim
    # Pennants on the decks' far corner and on the mound's edge (north, south)
    for tx, ty, angle in t["tables"]:
        x, y = tx + math.cos(math.radians(angle)) * 15, ty + math.sin(math.radians(angle)) * 15
        models.append({"type": "banner", "x": round(x), "y": round(y), "color": "#3a7be0", "scale": 0.8})
    for angle in (60, 240):
        x, y = polar(angle, MOUND_R - 7)
        models.append({"type": "banner", "x": round(x), "y": round(y), "color": "#e0343a"})
    return models


# ---- Cliffs: ice and packed-snow walls (low-poly), round the raised parts ----


#: The walls stand right on the raised parts' edge (the physics' cliff: its heightmap
#: is crisp, a pixel a cell); the ground's mesh slopes down inside them (MESH_SINK in,
#: a cell wide): their snow border covers it, this far in
OUT = 0.6
MESH_SINK = 6
IN = 11.0
MESH = None


def skirt(points, tops, inner, palette):
    """A wall along the points (map pixels), its top at each one (world units), its
    border's inner edge, its foot under the ground at each point"""
    bottoms = []
    for x, y in points:
        ix, iy = int(round(x)), int(round(y))
        sub = MESH[max(0, iy - 5):iy + 6, max(0, ix - 5):ix + 6]
        bottoms.append(round(float(sub.min()) - 1, 2))
    return {"type": "ice-wall", "x": r1(points[0][0]), "y": r1(points[0][1]),
            "points": [[r1(x), r1(y)] for x, y in points],
            "inner": [[r1(x), r1(y)] for x, y in inner],
            "tops": [round(float(h), 2) for h in tops],
            "bottoms": bottoms, "palette": palette}


def ramp_sides(sx, sy, ux, uy, length, half, top, end, base=0.0):
    """The two sides of a ramp (from its foot along u), up to `end` along it"""
    nx, ny = -uy, ux
    out = []
    for side in (-1, 1):
        steps = max(2, int(end / 8))
        pts, inner, tops = [], [], []
        for k in range(steps + 1):
            a = end * k / steps
            for lst, off in ((pts, half + OUT), (inner, half - IN)):
                lst.append((sx + ux * a + nx * off * side, sy + uy * a + ny * off * side))
            tops.append(min(top, max(base, top * a / length)))
        out.append(skirt(pts, tops, inner, "snow"))
    return out


def cliff_models(t):
    models = []
    r = MOUND_R + OUT
    gap = math.degrees(math.asin((RAMP_HALF + OUT) / r))
    for a0, a1 in ((gap, 180 - gap), (180 + gap, 360 - gap)):
        n = int((a1 - a0) / 6) + 1
        angles = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
        models.append(skirt([polar(a, r) for a in angles], [MOUND_TOP] * len(angles),
                            [polar(a, MOUND_R - IN) for a in angles], "snow"))
    join = math.sqrt(r * r - (RAMP_HALF + OUT) ** 2)
    for side in (-1, 1):
        sx = C[0] + side * (MOUND_R + RAMP_LENGTH - 2)
        end = abs(sx - (C[0] + side * join))
        models += ramp_sides(sx, C[1], -side, 0, RAMP_LENGTH, RAMP_HALF, MOUND_TOP, end)
    for tx, ty, angle in t["tables"]:
        _, _, u, v = table_frame(angle)

        def outline(h, radius):
            c = TABLE_HALF - 8
            pts = [(p, -h) for p in np.linspace(TABLE_RAMP_HALF + OUT, c, 3)]
            for cx, cy, a0 in ((c, -c, -90), (c, c, 0), (-c, c, 90), (-c, -c, 180)):
                pts += [(cx + radius * math.cos(math.radians(a0 + 90 * k / 4)),
                         cy + radius * math.sin(math.radians(a0 + 90 * k / 4))) for k in range(5)]
                if a0 == -90:
                    pts += [(h, q) for q in np.linspace(-c, c, 3)[1:-1]]
                elif a0 == 0:
                    pts += [(p, h) for p in np.linspace(c, -c, 3)[1:-1]]
                elif a0 == 90:
                    pts += [(-h, q) for q in np.linspace(c, -c, 3)[1:-1]]
            pts += [(p, -h) for p in np.linspace(-c, -(TABLE_RAMP_HALF + OUT), 3)]
            return [(tx + u[0] * p + v[0] * q, ty + u[1] * p + v[1] * q) for p, q in pts]

        outer = outline(TABLE_HALF + OUT, 8 + OUT)
        inner = outline(TABLE_HALF - IN, max(0.0, 8 - IN))
        models.append(skirt(outer, [TABLE_TOP] * len(outer), inner, "snow"))
        sx = tx - v[0] * (TABLE_HALF + TABLE_RAMP - 2)
        sy = ty - v[1] * (TABLE_HALF + TABLE_RAMP - 2)
        models += ramp_sides(sx, sy, v[0], v[1], TABLE_RAMP, TABLE_RAMP_HALF, TABLE_TOP,
                             TABLE_RAMP - 2 - OUT, base=SNOW_H + 1)
    for angle in (90, 270):
        kx, ky = polar(angle, KICKER_R)
        rot = math.radians(angle)
        ux, uy = -math.sin(rot), math.cos(rot)
        nx, ny = -uy, ux
        length = 2 * KICKER_HALF_LENGTH
        sx, sy = kx - ux * KICKER_HALF_LENGTH, ky - uy * KICKER_HALF_LENGTH
        pts, inner, tops = [], [], []
        for side, along in ((1, np.linspace(0, length, 7)), (-1, np.linspace(length, 0, 7))):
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
        models.append(skirt(pts, tops, inner, "ice"))
    return models


def mesh_heights(heights):
    """The ground's mesh: as the physics, but near the cliffs (a drop of more than 3
    within MESH_SINK pixels) lowered to the foot: its slopes (a cell wide) stay inside
    the walls, under their border"""
    size = 2 * MESH_SINK + 1
    low = ndimage.minimum_filter(heights, size=size)
    near = (heights - low > 3) & (R < WALL_R - 6)
    return np.where(near, low, heights)


# ---- Grounds ----

FEET = {"ice-pine": 4, "ice-snowman": 4.5, "ice-block": 8, "ice-crystal": 7, "ice-igloo": IGLOO_R,
        "ice-cabin": 19, "ice-goal": 8, "ice-boulder": 8, "banner": 1.5}


def grounds_image(models):
    g = np.full((SIZE, SIZE), 255, np.uint8)
    g[R > WALL_R - 6] = 0
    img = Image.fromarray(g)
    d = ImageDraw.Draw(img)
    for m in models:
        if m["type"] == "ice-boards":
            pts = [tuple(p) for p in m["points"]]
            d.line(pts, fill=0, width=4)
            for x, y in (pts[0], pts[-1]):
                d.ellipse((x - 2.5, y - 2.5, x + 2.5, y + 2.5), fill=0)
    g = np.array(img)
    for m in models:
        radius = FEET.get(m["type"])
        if radius:
            stamp(g, m["x"], m["y"], radius * m.get("scale", 1))
    g[:4, :] = 0
    g[-4:, :] = 0
    g[:, :4] = 0
    g[:, -4:] = 0
    return g


def stamp(g, x, y, radius):
    x0, x1 = int(max(0, x - radius)), int(min(SIZE, x + radius + 1))
    y0, y1 = int(max(0, y - radius)), int(min(SIZE, y + radius + 1))
    yy, xx = np.mgrid[y0:y1, x0:x1]
    g[y0:y1, x0:x1][np.hypot(xx - x, yy - y) <= radius] = 0


# ---- Background: a clear cold sky, snowy peaks ----


def background():
    w, h = 200, 112
    img = Image.new("RGB", (w, h))
    px = img.load()
    top, horizon = (56, 118, 206), (198, 228, 248)
    for y in range(h):
        k = min(1, y / 70) ** 1.2
        color = tuple(round(top[c] * (1 - k) + horizon[c] * k) for c in range(3))
        for x in range(w):
            px[x, y] = color
    d = ImageDraw.Draw(img)
    # (a plain sky: it is stretched over a cylinder, clouds or a sun would streak)
    g = random.Random(8)
    # Peaks: far (pale), then near (whiter); each lit on its left face, snow caps
    for color, shade, base, low, high, wmin, wmax in [
            ((150, 176, 210), (124, 150, 192), 74, 18, 40, 30, 54),
            ((176, 200, 228), (130, 160, 204), 80, 12, 30, 22, 44)]:
        x = -20
        while x < w + 10:
            width = g.randint(wmin, wmax)
            height = g.randint(low, high)
            peak = (x + width // 2 + g.randint(-5, 5), base - height)
            left, right = (x, base), (x + width, base)
            d.polygon([left, peak, (peak[0], base)], fill=color)
            d.polygon([(peak[0], base), peak, right], fill=shade)
            # snow cap: the top third, jagged
            cap = 0.38 + g.random() * 0.12
            def at(p, q, k):
                return (round(p[0] + (q[0] - p[0]) * k), round(p[1] + (q[1] - p[1]) * k))
            l1, r1_ = at(peak, left, cap), at(peak, right, cap)
            mid = (peak[0], round(peak[1] + height * cap * 0.8))
            d.polygon([peak, l1, at(l1, mid, 0.5), mid], fill=(250, 252, 255))
            d.polygon([peak, mid, at(mid, r1_, 0.5), r1_], fill=(214, 226, 246))
            x += width - g.randint(4, 14)
        d.rectangle((0, base, w, h), fill=shade)
    # The near snowfield, a line of dark pines
    d.rectangle((0, 84, w, h), fill=(232, 240, 250))
    x = 0
    while x < w:
        ph = g.randint(4, 9)
        d.polygon([(x, 85), (x + 2, 85 - ph), (x + 4, 85)], fill=(46, 92, 98))
        x += g.randint(3, 9)
    d.rectangle((0, 85, w, h), fill=(232, 240, 250))
    return img.resize((400, 224), Image.NEAREST)


# ---- Spawns, items, the AIs' patrol, checks ----


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def reachable(heights, grounds, start):
    """Pixels a kart reaches from `start`: never into a wall, never up more than 1 a px"""
    free = grounds > 0
    seen = np.zeros_like(free)
    sx, sy = start
    seen[sy, sx] = True
    q = deque([(sx, sy)])
    while q:
        x, y = q.popleft()
        h = heights[y, x]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < SIZE and 0 <= ny < SIZE and free[ny, nx] and not seen[ny, nx] \
                    and heights[ny, nx] - h <= 1:
                seen[ny, nx] = True
                q.append((nx, ny))
    return seen


def check(heights, grounds, spawns, spots, bases, patrol, arena):
    clear = ndimage.binary_erosion(grounds > 0, iterations=5)
    reach = reachable(heights, grounds, (spawns[0]["x"], spawns[0]["y"]))
    problems = []
    for name, pts in (("spawn", spawns), ("item", spots), ("base", bases),
                      ("checkpoint", [{"x": (c["a"]["x"] + c["b"]["x"]) // 2,
                                       "y": (c["a"]["y"] + c["b"]["y"]) // 2} for c in patrol])):
        for p in pts:
            x, y = p["x"], p["y"]
            if not clear[y, x]:
                problems.append(f"{name} {x},{y} near a wall")
            if not reach[y, x]:
                problems.append(f"{name} {x},{y} unreachable")
    for c in patrol:
        for p in (c["a"], c["b"]):
            if grounds[p["y"], p["x"]] == 0:
                problems.append(f"checkpoint end {p} in a wall")
    for s in spawns:
        sub = heights[s["y"] - 6:s["y"] + 7, s["x"] - 6:s["x"] + 7]
        if sub.max() - sub.min() > 0.5:
            problems.append(f"spawn {s} not flat")
    circle = R <= arena["radius"] * 0.8
    share = (reach & (grounds > 0) & circle).sum() / circle.sum()
    print(f"check: drivable share of the 0.8 r circle {share:.1%}; reached {reach.sum()} px")
    for p in problems:
        print("  PROBLEM:", p)
    return problems


def main():
    global MESH
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    MESH = mesh_heights(t["heights"])
    models = decor(t) + cliff_models(t)
    image = paint(t, models)
    grounds = grounds_image(models)

    def encode(heights):
        level = np.clip(128 + heights / HEIGHT_SCALE * 127, 0, 255.99)
        red = np.floor(level)
        green = np.clip(np.round((level - red) * 256), 0, 255)
        return np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).convert("RGB").save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(encode(t["heights"])).save(maps / f"{CID}-heights.png", optimize=True)
    Image.fromarray(encode(MESH)).save(maps / f"{CID}-mesh-heights.png", optimize=True)
    background().save(maps / f"{CID}-background.png", optimize=True)
    if preview:
        Image.fromarray(image).save(preview)

    # Spawns: round the rink, facing the middle (the player first)
    spawns = []
    for k in range(8):
        x, y = oval(112.5 + 45 * k, 0.74)
        spawns.append({"x": round(x), "y": round(y), "direction": round(heading(C[0] - x, C[1] - y))})
    # Item boxes: on the mound, the decks, the kickers' feet, round the ice, in the snow
    spots = [polar(a, 32) for a in (0, 180)] + [polar(a, 30) for a in (45, 135, 225, 315)]
    spots += [(tx, ty) for tx, ty, _ in t["tables"]]
    spots += [oval(a, 0.6) for a in (0, 180)]
    spots += [(C[0] + sx * 150, C[1] + sy * 118) for sx in (-1, 1) for sy in (-1, 1)]
    spots += [(C[0] + sx * 176, C[1] + sy * 40) for sx in (-1, 1) for sy in (-1, 1)]
    spots += [polar(a, 248) for a in (90, 270)] + [polar(a, 272) for a in (162, 342)]
    spots = [{"x": round(x), "y": round(y)} for x, y in spots]
    # The AIs' patrol: round the ice, clockwise (a racing line through these)
    patrol = []
    for k in range(12):
        a = 30 * k + 15
        x, y = oval(a, 0.8)
        nx, ny = math.cos(math.radians(a)) / RINK_A, math.sin(math.radians(a)) / RINK_B
        n = math.hypot(nx, ny)
        nx, ny = nx / n, ny / n
        patrol.append({"a": {"x": round(x - nx * 12), "y": round(y - ny * 12)},
                       "b": {"x": round(x + nx * 12), "y": round(y + ny * 12)}})
    bases = [{"x": round(C[0] + side * 176), "y": round(C[1])} for side in (-1, 1)]
    arena = {"x": C[0], "y": C[1], "radius": 284.0}
    start = spawns[0]
    data = {
        "id": CID,
        "name": "Patinoire Glacier",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#3876ce",
        "backgroundBottom": "#e8f0fa",
        "bgColor": "#3876ce",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": start["x"], "y": start["y"]},
        "direction": start["direction"],
        "mapGrounds": [],
        "three": {},
        "checkpoints": patrol,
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
        # Slippery everywhere (no snowfall drawn)
        "weather": {"type": "rain", "density": 0, "grip": 0.4},
        "models": models,
        "spawns": spawns,
        "itemSpots": spots,
        "arena": arena,
        "bases": bases,
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"{CID}: {len(models)} props, {len(spots)} item boxes, top {t['heights'].max():.0f}")
    check(t["heights"], grounds, spawns, spots, bases, patrol, arena)


if __name__ == "__main__":
    main()
