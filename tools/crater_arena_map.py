"""Cratère: a battle arena in relief, Nintendo 64 style. A desert crater: a sandy bowl
whose banks rise to its rock walls, a mesa in the middle (two ramps up, its other edges
drop off: jumps), four tables with their own ramp, two kickers, low-poly cacti, crates
and barrels to hide behind.

The cliffs are ledges (the engine's `ledges`): a kart drives off them, never up them
(the AIs' paths find them in the relief).

Writes the map (its faces shaded), the grounds, a precise heightmap (red: grey level,
green: 1/256), the background and the JSON (low-poly props, item boxes, spawns).

usage: <python with numpy, scipy, pillow> tools/crater_arena_map.py [--preview out.png]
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
CID = "crater-arena"

SIZE = 768
C = (SIZE / 2, SIZE / 2)
#: The bowl: flat floor, then its banks, then the rock wall (not drivable)
FLOOR_R = 288.0
WALL_R = 334.0
BANK_TOP = 26.0
RIM_TOP = 64.0
#: The mesa in the middle, its ramps (east, west)
MESA_R = 58.0
MESA_TOP = 24.0
RAMP_LENGTH = 92.0
RAMP_HALF = 19.0
#: The tables (on the diagonals) and their ramps (along the way round, clockwise)
TABLE_R = 196.0
TABLE_HALF = 27.0
TABLE_TOP = 13.0
TABLE_RAMP = 58.0
TABLE_RAMP_HALF = 16.0
#: The kickers (north, south): a wedge, its high end drops off
KICKER_R = 236.0
KICKER_HALF_LENGTH = 22.0
KICKER_HALF_WIDTH = 17.0
KICKER_TOP = 6.5
#: World units for 127 grey levels
HEIGHT_SCALE = 100.0
FACET = 16
SUN = np.array([-0.45, -0.55, 0.7])
SUN = SUN / np.linalg.norm(SUN)

rng = random.Random(77)

ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float)
DX = xs - C[0]
DY = ys - C[1]
R = np.hypot(DX, DY)
THETA = np.degrees(np.arctan2(DY, DX)) % 360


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
    return np.where(inside, top * along / length, -np.inf), inside, along


def structures():
    out = []
    # The mesa and its two ramps
    mesa = R <= MESA_R
    out.append(("mesa", np.where(mesa, MESA_TOP, -np.inf)))
    for side in (-1, 1):
        start = C[0] + side * (MESA_R + RAMP_LENGTH - 2)
        h, inside, along = ramp(start, C[1], -side, 0, RAMP_LENGTH, RAMP_HALF, MESA_TOP)
        out.append(("ramp", h))
    # The tables (rounded squares) and their ramps
    tables = []
    for angle in (45, 135, 225, 315):
        tx, ty = polar(angle, TABLE_R)
        rot = math.radians(angle)
        along, across = local(tx, ty, math.cos(rot), math.sin(rot))
        d = np.maximum(np.abs(along), np.abs(across))
        corner = np.hypot(np.maximum(np.abs(along) - TABLE_HALF + 8, 0),
                          np.maximum(np.abs(across) - TABLE_HALF + 8, 0))
        inside = (d <= TABLE_HALF) & (corner <= 8)
        out.append(("table", np.where(inside, TABLE_TOP, -np.inf)))
        # Its ramp: on the side the karts come from going round clockwise
        tx_, ty_ = -math.sin(rot), math.cos(rot)
        sx = tx - tx_ * (TABLE_HALF + TABLE_RAMP - 2)
        sy = ty - ty_ * (TABLE_HALF + TABLE_RAMP - 2)
        h, _, _ = ramp(sx, sy, tx_, ty_, TABLE_RAMP, TABLE_RAMP_HALF, TABLE_TOP)
        out.append(("ramp", h))
        tables.append((tx, ty, angle))
    # The kickers: rising the clockwise way
    for angle in (90, 270):
        kx, ky = polar(angle, KICKER_R)
        rot = math.radians(angle)
        ux, uy = -math.sin(rot), math.cos(rot)
        h, _, _ = ramp(kx - ux * KICKER_HALF_LENGTH, ky - uy * KICKER_HALF_LENGTH, ux, uy,
                       2 * KICKER_HALF_LENGTH, KICKER_HALF_WIDTH, KICKER_TOP)
        out.append(("kicker", h))
    return out, tables


def build():
    dunes = value_noise(10, 1.4, seed=3) + value_noise(26, 0.5, seed=4)
    floor = dunes * smoothstep((FLOOR_R - 10 - R) / 40)
    # The banks: up to the wall's foot, then the rock wall (faceted)
    bank = BANK_TOP * smoothstep((R - FLOOR_R) / (WALL_R - FLOOR_R)) ** 1.3
    rim = RIM_TOP * smoothstep((R - WALL_R) / 34) + value_noise(12, 6, seed=9) * (R > WALL_R + 10)
    ground = floor + bank + np.maximum(rim, 0)
    parts, tables = structures()
    heights = ground.copy()
    kinds = np.zeros((SIZE, SIZE), dtype="<U6")
    for kind, h in parts:
        top = h > heights - 0.01
        top &= np.isfinite(h)
        heights = np.where(top, np.maximum(heights, h), heights)
        kinds[np.isfinite(h)] = kind

    # ---- Low-poly: the rock wall's faces (a grid of FACET pixels, rough) ----
    n = SIZE // FACET + 1
    gy, gx = np.mgrid[0:n, 0:n] * FACET
    gx = np.minimum(gx, SIZE - 1)
    gy = np.minimum(gy, SIZE - 1)
    gh = heights[gy, gx].copy()
    gr = R[gy, gx]
    gh += np.random.default_rng(5).uniform(-3, 3, gh.shape) * (gr > WALL_R + 6)
    facets = facet_interpolate(gh)
    wall = smoothstep((R - WALL_R - 2) / 10)
    heights = heights * (1 - wall) + facets * wall
    return {"heights": heights, "kinds": kinds, "grid": gh, "tables": tables}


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
    return 0.52 + 0.6 * np.clip(light, 0, 1)


def baked_light(t):
    """The light painted into the map (the hub's decal takes it out: tools/hub/circuits.py)"""
    return shade_of(t["heights"])


def cliffs(heights):
    """Where the ground is too steep to drive up: the cliffs' pixels"""
    gy, gx = np.gradient(heights)
    steep = np.hypot(gx, gy) > 0.9
    return ndimage.binary_dilation(steep, iterations=1)


# ---- Painting ----


def pick(noise, colors):
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


SAND = [(232, 190, 128), (224, 180, 118), (238, 198, 138), (218, 172, 110)]
SAND_DARK = [(206, 156, 98), (196, 146, 90), (214, 164, 104)]
ROCK = [(178, 92, 56), (160, 78, 46), (190, 106, 64), (146, 70, 42)]
STRATA = [(196, 108, 62), (168, 84, 50), (214, 140, 84), (140, 64, 40), (186, 98, 58)]
SLAB = [(214, 178, 128), (204, 166, 116), (222, 188, 138)]
WOOD = [(160, 104, 56), (136, 86, 44)]


def paint(t, models):
    heights, kinds = t["heights"], t["kinds"]
    n1 = np.clip(chunky(11, 2) * 0.6 + value_noise(40, 0.25, seed=12) + 0.2, 0, 0.999)
    n2 = np.clip(chunky(13, 3) * 0.7 + value_noise(20, 0.2, seed=14) + 0.15, 0, 0.999)
    image = pick(n1, SAND)
    # Darker sand up the banks, rock above
    bank = (R > FLOOR_R - 6) & (R <= WALL_R)
    image = np.where(bank[..., None], pick(n2, SAND_DARK), image)
    rock = R > WALL_R - 2
    image = np.where(rock[..., None], pick(n2, ROCK), image)

    # Tyre tracks: rings and loops on the floor
    tracks = np.zeros((SIZE, SIZE), bool)
    for radius, width in ((248, 1.2), (262, 1.2), (128, 1.0), (140, 1.0)):
        tracks |= np.abs(R - radius - value_noise(6, 4, seed=int(radius))) < width
    floor = R < FLOOR_R - 4
    image = np.where((tracks & floor)[..., None], image * 0.86, image)

    # A painted ring around the mesa (the arena's circle)
    ring = (np.abs(R - 168) < 3) & floor
    dashes = (np.floor(THETA / 6) % 2) == 0
    image = np.where((ring & dashes)[..., None], np.array([246, 236, 214], float), image)

    # The mesa: stone slabs, a red and white target on top
    mesa = kinds == "mesa"
    slab = pick(n1, SLAB)
    grout = ((np.abs((DX + 3) % 14) < 1) | (np.abs((DY + 5) % 14) < 1))
    slab = np.where(grout[..., None], slab * 0.8, slab)
    image = np.where(mesa[..., None], slab, image)
    for radius, color in ((40, (204, 52, 48)), (30, (246, 236, 214)), (20, (204, 52, 48)),
                          (10, (246, 236, 214))):
        disc = mesa & (R < radius)
        image[disc] = color

    # Tables: slabs too, a star in the middle
    tables = kinds == "table"
    image = np.where(tables[..., None], slab, image)
    for tx, ty, _ in t["tables"]:
        d = np.hypot(xs - tx, ys - ty)
        image[(d < 8) & tables] = (246, 206, 70)

    # Ramps and kickers: wooden planks across, yellow chevrons
    for kind in ("ramp", "kicker"):
        sel = kinds == kind
        gy, gx = np.gradient(heights)
        # (planks across the slope: stripes along the height)
        stripe = (np.floor(heights * (2.2 if kind == "ramp" else 3.5)) % 2) == 0
        wood = np.where(stripe[..., None], np.array(WOOD[0], float), np.array(WOOD[1], float))
        image = np.where(sel[..., None], wood * (0.92 + 0.16 * chunky(21, 2))[..., None], image)
        chevron = sel & (np.abs((heights * (1.1 if kind == "ramp" else 2.2)) % 4 - 2) < 0.45)
        image[chevron] = (250, 206, 60)

    # Cliffs: the rock's layers (stretched up the faces: strata)
    cl = cliffs(heights) & (R < WALL_R)
    level = np.floor(heights / 3.2).astype(int) % len(STRATA)
    strata = np.array(STRATA, float)[level]
    image = np.where(cl[..., None], strata, image)

    # Blob shadows under the props
    shadow = np.ones((SIZE, SIZE))
    for m in models:
        radius = {"cactus": 6, "crate": 8, "barrel": 5, "boulder": 10, "rock": 6,
                  "spire": 10, "banner": 2}.get(m["type"])
        if not radius:
            continue
        radius *= m.get("scale", 1)
        x0, x1 = int(max(0, m["x"] - radius - 4)), int(min(SIZE, m["x"] + radius + 5))
        y0, y1 = int(max(0, m["y"] - radius - 4)), int(min(SIZE, m["y"] + radius + 5))
        sub = np.hypot(xs[y0:y1, x0:x1] - m["x"] - 3, (ys[y0:y1, x0:x1] - m["y"] + 2) * 1.2)
        shadow[y0:y1, x0:x1] = np.minimum(shadow[y0:y1, x0:x1], np.where(sub < radius, 0.66, 1))
    image = image * (shade_of(heights) * shadow)[..., None]
    return np.clip(np.round(image), 0, 255).astype(np.uint8)


# ---- Decor ----


def decor(t):
    heights, kinds = t["heights"], t["kinds"]
    models = []
    flat = kinds == ""

    def free(x, y, apart=0):
        ix, iy = int(x), int(y)
        if not (0 <= ix < SIZE and 0 <= iy < SIZE) or not flat[iy, ix]:
            return False
        return all(math.hypot(x - m["x"], y - m["y"]) > apart for m in models)

    # Cover on the floor: crates stacks and barrels, between the tables and the kickers
    for angle in (0, 180):
        x, y = polar(angle + 35, 258)
        models.append({"type": "crate", "x": round(x), "y": round(y), "rotation": angle + 35})
        x2, y2 = polar(angle + 40, 270)
        models.append({"type": "crate", "x": round(x2), "y": round(y2), "rotation": angle + 50,
                       "scale": 0.8})
        x3, y3 = polar(angle - 35, 262)
        models.append({"type": "barrel", "x": round(x3), "y": round(y3)})
        x4, y4 = polar(angle - 30, 252)
        models.append({"type": "barrel", "x": round(x4), "y": round(y4), "scale": 0.9})
    for angle in (90, 270):
        for da, r in ((28, 150), (-28, 150)):
            x, y = polar(angle + da, r)
            models.append({"type": "crate", "x": round(x), "y": round(y),
                           "rotation": angle + da})
    # Cacti: on the floor by the banks, many more up on the rim
    for _ in range(400):
        if sum(m["type"] == "cactus" for m in models) >= 10:
            break
        a, r = rng.uniform(0, 360), rng.uniform(274, 290)
        x, y = polar(a, r)
        if free(x, y, 40) or (kinds[int(y), int(x)] == "" and all(
                math.hypot(x - m["x"], y - m["y"]) > 40 for m in models)):
            models.append({"type": "cactus", "x": round(x), "y": round(y),
                           "scale": round(rng.uniform(0.9, 1.2), 2), "rotation": rng.randrange(360)})
    for _ in range(3000):
        if sum(1 for m in models if m.get("rim")) >= 70:
            break
        x, y = rng.uniform(10, SIZE - 10), rng.uniform(10, SIZE - 10)
        r = math.hypot(x - C[0], y - C[1])
        if r < WALL_R + 18:
            continue
        if any(math.hypot(x - m["x"], y - m["y"]) < 24 for m in models):
            continue
        kind = rng.choices(["cactus", "boulder", "rock", "spire"], [4, 3, 3, 1])[0]
        m = {"type": kind, "x": round(x), "y": round(y), "rim": True,
             "scale": round(rng.uniform(0.8, 1.4), 2), "rotation": rng.randrange(360)}
        if kind in ("boulder", "rock", "spire"):
            m["color"] = rng.choice(["#a85a36", "#8e4a2e", "#b86a40", "#7a3e28"])
        models.append(m)
    # Banners on the mesa (north and south edges) and on each table's far corner
    for angle in (90, 270):
        x, y = polar(angle, MESA_R - 7)
        models.append({"type": "banner", "x": round(x), "y": round(y), "color": "#d8342f"})
    for tx, ty, angle in t["tables"]:
        x, y = tx + math.cos(math.radians(angle)) * 18, ty + math.sin(math.radians(angle)) * 18
        models.append({"type": "banner", "x": round(x), "y": round(y), "color": "#2f7fd8",
                       "scale": 0.8})
    for m in models:
        m.pop("rim", None)
    return models


# ---- Cliffs: rock walls in layers (low-poly), round the raised parts ----


#: The walls stand right on the raised parts' edge (the physics' cliff: its heightmap
#: is crisp, a pixel a cell); the ground's mesh slopes down inside them (MESH_SINK in,
#: a cell wide): their stone border covers it, this far in
OUT = 0.6
MESH_SINK = 6
IN = 11.0


def skirt(points, tops, inner):
    """A cliff along the points (map pixels), its top at each one (world units), its
    border's inner edge"""
    r1 = lambda v: round(float(v), 1)
    return {"type": "cliff", "x": r1(points[0][0]), "y": r1(points[0][1]),
            "points": [[r1(x), r1(y)] for x, y in points],
            "inner": [[r1(x), r1(y)] for x, y in inner],
            "tops": [round(float(h), 2) for h in tops]}


def ramp_sides(sx, sy, ux, uy, length, half, top, end):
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
            tops.append(min(top, top * a / length))
        out.append(skirt(pts, tops, inner))
    return out


def cliff_models(t):
    models = []
    # The mesa: round it, but where its ramps join
    r = MESA_R + OUT
    gap = math.degrees(math.asin((RAMP_HALF + OUT) / r))
    for a0, a1 in ((gap, 180 - gap), (180 + gap, 360 - gap)):
        n = int((a1 - a0) / 6) + 1
        angles = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
        models.append(skirt([polar(a, r) for a in angles], [MESA_TOP] * len(angles),
                            [polar(a, MESA_R - IN) for a in angles]))
    join = math.sqrt(r * r - (RAMP_HALF + OUT) ** 2)
    for side in (-1, 1):
        sx = C[0] + side * (MESA_R + RAMP_LENGTH - 2)
        end = abs(sx - (C[0] + side * join))
        models += ramp_sides(sx, C[1], -side, 0, RAMP_LENGTH, RAMP_HALF, MESA_TOP, end)
    # The tables: a rounded square, open on their ramp's side
    for tx, ty, angle in t["tables"]:
        rot = math.radians(angle)
        u = (math.cos(rot), math.sin(rot))
        v = (-math.sin(rot), math.cos(rot))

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
        models.append(skirt(outer, [TABLE_TOP] * len(outer), inner))
        sx = tx - v[0] * (TABLE_HALF + TABLE_RAMP - 2)
        sy = ty - v[1] * (TABLE_HALF + TABLE_RAMP - 2)
        models += ramp_sides(sx, sy, v[0], v[1], TABLE_RAMP, TABLE_RAMP_HALF, TABLE_TOP,
                             TABLE_RAMP - 2 - OUT)
    # The kickers: their sides and their high end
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
                # (its high end: across, a bit out)
                for q in np.linspace(KICKER_HALF_WIDTH + OUT, -(KICKER_HALF_WIDTH + OUT), 4):
                    pts.append((sx + ux * (length + OUT) + nx * q, sy + uy * (length + OUT) + ny * q))
                    qi = max(-(KICKER_HALF_WIDTH - IN), min(KICKER_HALF_WIDTH - IN, q))
                    inner.append((sx + ux * (length - IN) + nx * qi, sy + uy * (length - IN) + ny * qi))
                    tops.append(KICKER_TOP)
        models.append(skirt(pts, tops, inner))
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


def grounds_image(t, models):
    heights = t["heights"]
    g = np.full((SIZE, SIZE), 255, np.uint8)
    g[R > WALL_R - 6] = 0
    feet = {"cactus": 3, "crate": 7, "barrel": 4, "boulder": 9, "rock": 5, "spire": 9,
            "banner": 1.5}
    for m in models:
        radius = feet.get(m["type"])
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


# ---- Background: a desert sky, far buttes ----


def background():
    w, h = 200, 112
    img = Image.new("RGB", (w, h))
    px = img.load()
    top, horizon = (92, 170, 222), (250, 206, 150)
    for y in range(h):
        k = min(1, y / 60)
        color = tuple(round(top[c] * (1 - k) + horizon[c] * k) for c in range(3))
        for x in range(w):
            px[x, y] = color
    d = ImageDraw.Draw(img)
    d.ellipse((140, 18, 156, 34), fill=(255, 238, 190))
    g = random.Random(5)
    # Far buttes (pale), near ones (darker): flat tops, steep sides
    for layer, (color, base, low, high) in enumerate(
            [((206, 142, 128), 66, 6, 18), ((168, 96, 80), 72, 4, 12)]):
        x = -10
        while x < w:
            width = g.randint(14, 40)
            height = g.randint(low, high)
            topw = width - g.randint(4, 10)
            x0 = x + (width - topw) // 2
            d.polygon([(x, base), (x0, base - height), (x0 + topw, base - height),
                       (x + width, base)], fill=color)
            x += width + g.randint(-4, 16)
        d.rectangle((0, base, w, 75), fill=color)
    d.rectangle((0, 75, w, h), fill=(214, 164, 104))
    return img.resize((400, 224), Image.NEAREST)


# ---- Spawns, items, the AIs' patrol ----


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    models = decor(t) + cliff_models(t)
    image = paint(t, models)
    grounds = grounds_image(t, models)

    def encode(heights):
        level = np.clip(128 + heights / HEIGHT_SCALE * 127, 0, 255.99)
        red = np.floor(level)
        green = np.clip(np.round((level - red) * 256), 0, 255)
        return np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    hm = encode(t["heights"])
    mesh_hm = encode(mesh_heights(t["heights"]))

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).convert("RGB").save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(hm).save(maps / f"{CID}-heights.png", optimize=True)
    Image.fromarray(mesh_hm).save(maps / f"{CID}-mesh-heights.png", optimize=True)
    background().save(maps / f"{CID}-background.png", optimize=True)
    if preview:
        Image.fromarray(image).save(preview)

    # Spawns: on a circle, facing the middle (the player first)
    spawns = []
    for k in range(8):
        angle = 112.5 + 45 * k
        x, y = polar(angle, 250)
        spawns.append({"x": round(x), "y": round(y),
                       "direction": round(heading(C[0] - x, C[1] - y))})
    # Item boxes: on the mesa, the tables, around the floor
    spots = [polar(a, 22) for a in (0, 90, 180, 270)]
    spots += [(tx, ty) for tx, ty, _ in t["tables"]]
    spots += [polar(a, 140) for a in (22.5 + 45 * k for k in range(8))]
    spots += [polar(a, 272) for a in (0, 90, 180, 270)]
    spots = [{"x": round(x), "y": round(y)} for x, y in spots]
    # The AIs' patrol: round the floor, clockwise (a racing line through these)
    patrol = []
    for k in range(8):
        a = 45 * k
        x, y = polar(a, 255 if k % 2 == 0 else 262)
        ux, uy = math.cos(math.radians(a)), math.sin(math.radians(a))
        patrol.append({"a": {"x": round(x - ux * 14), "y": round(y - uy * 14)},
                       "b": {"x": round(x + ux * 14), "y": round(y + uy * 14)}})
    start = spawns[0]
    data = {
        "id": CID,
        "name": "Cratère",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#5caade",
        "backgroundBottom": "#d6a468",
        "bgColor": "#5caade",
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
        "models": models,
        "spawns": spawns,
        "itemSpots": spots,
        # The floor (the arena's games), two bases far apart (capture the flag)
        "arena": {"x": C[0], "y": C[1], "radius": FLOOR_R - 8},
        "bases": [{"x": round(x), "y": round(y)} for x, y in (polar(180, 236), polar(0, 236))],
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"{CID}: {len(models)} props, {len(spots)} item boxes, "
          f"top {t['heights'].max():.0f}")


if __name__ == "__main__":
    main()
