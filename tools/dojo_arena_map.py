"""Dojo Sakura: a battle arena in relief, Nintendo 64 style. A Japanese temple courtyard
at golden hour: raked gravel and a ring of stone paving round a raised wooden stage
(step-ramps east and west, its other edges drop off: jumps), two small wooden decks with
their ramp, a koi pond (the karts fall in) under an arched red bridge, a zen garden with
its rocks, a big torii in the north and a tunnel of three torii in the south, sakura in
bloom, stone lanterns, strings of paper lanterns. Round the courtyard: its white walls
with their tiled caps, the dojo hall, side halls, a gate, a pagoda.

The raised parts are ledges (the engine's `ledges`): a kart drives off them, never up.

Writes the map (its faces shaded, long evening shadows), the grounds, a precise
heightmap (red: grey level, green: 1/256), the ground mesh's heightmap, the background
and the JSON (low-poly props: world/props/dojo.ts, item boxes, spawns).

usage: <python with numpy, scipy, pillow> tools/dojo_arena_map.py [--preview out.png]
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
CID = "dojo-arena"

SIZE = 768
C = (SIZE / 2, SIZE / 2)
#: The courtyard (a square, walls round it), the arena's circle in it
YARD0, YARD1 = 100.0, 668.0
ARENA_R = 270.0
#: The paved ring (the AIs' patrol runs on it), its middle and half width
RING_R = 252.0
RING_HALF = 20.0
#: The stage in the middle (a square), its step-ramps (east, west)
STAGE_HALF = 56.0
STAGE_TOP = 16.0
RAMP_LENGTH = 72.0
RAMP_HALF = 20.0
#: The small decks (south-east, north-west) and their ramps
DECK_R = 182.0
DECK_HALF = 28.0
DECK_TOP = 10.0
DECK_RAMP = 46.0
DECK_RAMP_HALF = 15.0
DECK_ANGLES = (45, 225)
#: The koi pond (south-west, on the ring) and its arched bridge (along the ring)
POND_ANGLE = 135.0
POND_DEPTH = -4.0
BRIDGE_HALF_LENGTH = 88.0
BRIDGE_HALF = 17.0
BRIDGE_TOP = 8.0
#: (the bridge's sides: walls, from this far from its middle)
RAIL_IN = 12.0
#: The zen garden (north-east): its rocks
GARDEN_ANGLE = 315.0
#: World units for 127 grey levels
HEIGHT_SCALE = 100.0
SUN = np.array([-0.45, -0.55, 0.7])
SUN = SUN / np.linalg.norm(SUN)
#: The evening sun's shadows: their direction (map), length per height
SHADOW_DIR = np.array([0.633, -0.774])
SHADOW_SLOPE = 0.55

rng = random.Random(1234)

ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float)
DX = xs - C[0]
DY = ys - C[1]
R = np.hypot(DX, DY)
THETA = np.degrees(np.arctan2(DY, DX)) % 360
YARD = (xs >= YARD0) & (xs <= YARD1) & (ys >= YARD0) & (ys <= YARD1)


def value_noise(cells, amplitude=1.0, seed=0):
    g = np.random.default_rng(seed).random((cells + 3, cells + 3))
    big = ndimage.zoom(g, (SIZE + 3 * SIZE / cells) / (cells + 3), order=3)
    return (big[:SIZE, :SIZE] - 0.5) * 2 * amplitude


def chunky(seed, block=2):
    cells = -(-SIZE // block)
    small = np.random.default_rng(seed).random((cells, cells))
    return np.kron(small, np.ones((block, block)))[:SIZE, :SIZE]


def polar(angle, r):
    a = math.radians(angle)
    return C[0] + math.cos(a) * r, C[1] + math.sin(a) * r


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


def rounded_square(cx, cy, angle, half, corner):
    rot = math.radians(angle)
    along, across = local(cx, cy, math.cos(rot), math.sin(rot))
    c = half - corner
    d = np.hypot(np.maximum(np.abs(along) - c, 0), np.maximum(np.abs(across) - c, 0))
    return d <= corner


# ---- The ground ----


def bridge_frame():
    """The bridge: its middle, its direction (along the ring, clockwise)"""
    mx, my = polar(POND_ANGLE, RING_R)
    a = math.radians(POND_ANGLE)
    return mx, my, -math.sin(a), math.cos(a)


def pond_mask():
    """A kidney of ellipses across the ring, its long side along the radius"""
    a = math.radians(POND_ANGLE)
    rx, ry = math.cos(a), math.sin(a)
    mask = np.zeros((SIZE, SIZE), bool)
    for off, side, ra, rb in ((6, 0, 70, 56), (46, -18, 44, 40), (-28, 20, 36, 34)):
        cx = C[0] + rx * (RING_R + off) - ry * side
        cy = C[1] + ry * (RING_R + off) + rx * side
        along, across = local(cx, cy, rx, ry)
        mask |= (along / ra) ** 2 + (across / rb) ** 2 <= 1
    return mask


def build():
    heights = np.zeros((SIZE, SIZE))
    kinds = np.zeros((SIZE, SIZE), dtype="<U6")
    # The pond and its bank (sloping down into it)
    mx, my, ux, uy = bridge_frame()
    s, q = local(mx, my, ux, uy)
    strip = (np.abs(s) <= BRIDGE_HALF_LENGTH) & (np.abs(q) <= BRIDGE_HALF)
    water = pond_mask() & ~strip
    d_out = ndimage.distance_transform_edt(~water)
    heights = np.where(d_out < 4, POND_DEPTH * (1 - np.clip(d_out / 4, 0, 1)), heights)
    heights[water] = POND_DEPTH
    kinds[(d_out < 4) & ~water] = "bank"
    kinds[water] = "water"
    # The bridge: a hump over it
    hump = BRIDGE_TOP * np.cos(np.clip(s / BRIDGE_HALF_LENGTH, -1, 1) * math.pi / 2)
    heights = np.where(strip, np.maximum(hump, np.where(kinds == "bank", 0, heights)), heights)
    kinds[strip] = "bridge"

    parts = []
    # The stage and its two ramps
    stage = rounded_square(C[0], C[1], 0, STAGE_HALF, 3)
    parts.append(("stage", np.where(stage, STAGE_TOP, -np.inf)))
    for side in (-1, 1):
        start = C[0] + side * (STAGE_HALF + RAMP_LENGTH - 2)
        parts.append(("ramp", ramp(start, C[1], -side, 0, RAMP_LENGTH, RAMP_HALF, STAGE_TOP)))
    # The decks, their ramp on the side the karts come from going round clockwise
    decks = []
    for angle in DECK_ANGLES:
        tx, ty = polar(angle, DECK_R)
        rot = math.radians(angle)
        parts.append(("deck", np.where(rounded_square(tx, ty, angle, DECK_HALF, 7),
                                       DECK_TOP, -np.inf)))
        vx, vy = -math.sin(rot), math.cos(rot)
        sx = tx - vx * (DECK_HALF + DECK_RAMP - 2)
        sy = ty - vy * (DECK_HALF + DECK_RAMP - 2)
        parts.append(("ramp", ramp(sx, sy, vx, vy, DECK_RAMP, DECK_RAMP_HALF, DECK_TOP)))
        decks.append((tx, ty, angle))
    for kind, h in parts:
        top = np.isfinite(h) & (h > heights - 0.01)
        heights = np.where(top, np.maximum(heights, h), heights)
        kinds[np.isfinite(h)] = kind
    return {"heights": heights, "kinds": kinds, "water": water, "decks": decks,
            "bridge_s": s, "bridge_q": q, "strip": strip}


def shade_of(heights):
    """Light of each pixel: its slope lit by the sun (as the engine's mesh, 4 px)"""
    gy, gx = np.gradient(ndimage.uniform_filter(heights, 3))
    nx, ny, nz = -gx, gy, np.ones_like(gx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    light = (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / norm
    return 0.52 + 0.6 * np.clip(light, 0, 1)


def evening_shadow(heights, kinds, models):
    """The long evening shadows (the relief and the props, cast north-east)"""
    tops, bottoms = prop_heights(models)
    occ = np.maximum(heights, tops)
    bottoms = np.where(tops > heights, bottoms, -np.inf)
    shadow = np.zeros((SIZE, SIZE), bool)
    for step in range(1, 160):
        ox = int(round(-SHADOW_DIR[0] * step))
        oy = int(round(-SHADOW_DIR[1] * step))
        src = np.full((SIZE, SIZE), -np.inf)
        low = np.full((SIZE, SIZE), np.inf)
        ys0, ys1 = max(0, -oy), min(SIZE, SIZE - oy)
        xs0, xs1 = max(0, -ox), min(SIZE, SIZE - ox)
        src[ys0:ys1, xs0:xs1] = occ[ys0 + oy:ys1 + oy, xs0 + ox:xs1 + ox]
        low[ys0:ys1, xs0:xs1] = bottoms[ys0 + oy:ys1 + oy, xs0 + ox:xs1 + ox]
        ray = step * SHADOW_SLOPE
        # (the ray towards the sun passes through something: under its top, over its
        # bottom, the canopies and beams up in the air)
        shadow |= (src - heights >= ray) & (low - heights <= ray)
    shadow &= ~(kinds == "water")
    # (pixel-art edges: on a 2 px grid)
    return np.kron(shadow[::2, ::2], np.ones((2, 2), bool))[:SIZE, :SIZE]


def baked_light(t):
    """The light painted into the map (the hub's decal takes it out, as the hub lights
    it by the hour: tools/hub/circuits.py): the slopes, the long evening shadows (their
    cool tint about), the low sun's glow"""
    global rng
    # (the props as main() lays them: the same random numbers)
    rng = random.Random(1234)
    props, _ = decor(t)
    shadow = evening_shadow(t["heights"], t["kinds"], props + deck_models(t))
    glow = np.clip(1 - np.hypot(xs - 0, ys - SIZE) / 1000, 0, 1)
    return shade_of(t["heights"]) * np.where(shadow, 0.65, 1.0) * (0.94 + 0.12 * glow)


# ---- Painting ----


def pick(noise, colors):
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


GRAVEL = [(226, 216, 196), (218, 207, 186), (232, 223, 204), (210, 198, 178)]
PAVING = [(178, 168, 156), (168, 158, 146), (188, 178, 164), (160, 150, 140)]
MOSS = [(104, 128, 64), (92, 116, 56), (118, 142, 72), (84, 104, 52)]
OUTER = [(86, 108, 62), (76, 98, 56), (98, 120, 68)]
HINOKI = [(214, 166, 108), (204, 154, 96), (222, 176, 118)]
DECK_WOOD = [(176, 112, 64), (164, 102, 58), (186, 122, 70)]
STEP = [(150, 96, 52), (196, 142, 86)]
LACQUER = (186, 46, 38)
PETALS = [(248, 184, 206), (240, 160, 190), (252, 214, 226)]
STONE = [(150, 146, 140), (128, 124, 120), (168, 164, 156)]
#: The pond: the engine's water (exact colors, kept nowhere else): water, koi, lily pads,
#: petals floating on it
WATER = [(40, 112, 138), (52, 130, 154), (70, 150, 170)]
KOI = [(240, 118, 40), (250, 244, 236), (216, 62, 34)]
LILY = [(66, 128, 70), (88, 150, 78)]
FLOATING = [(250, 196, 214)]
POND_COLORS = WATER + KOI + LILY + FLOATING


def ring_mask():
    return (np.abs(R - RING_R) <= RING_HALF) & YARD


def paths_mask():
    """The paved ring, the paths from it to the stage (and the decks)"""
    ring = ring_mask()
    axes = ((np.abs(DY) <= 18) | (np.abs(DX) <= 18)) & (R <= RING_R)
    return ring | axes


def paint(t, models, sakura):
    heights, kinds = t["heights"], t["kinds"]
    n1 = np.clip(chunky(11, 2) * 0.6 + value_noise(40, 0.25, seed=12) + 0.2, 0, 0.999)
    n2 = np.clip(chunky(13, 3) * 0.7 + value_noise(20, 0.2, seed=14) + 0.15, 0, 0.999)
    n3 = np.clip(chunky(17, 4) * 0.5 + value_noise(12, 0.35, seed=18) + 0.25, 0, 0.999)

    # Outside the courtyard: a dark garden of moss
    image = pick(n2, OUTER)
    floor = YARD & (kinds == "")

    # Raked gravel: lines round everything standing in it (paths, stage, rocks, trees)
    paths = paths_mask() & YARD
    obstacles = paths | (kinds != "") | ~YARD
    for m in models:
        if m["type"] in ("rock", "boulder", "dojo-sakura", "dojo-toro"):
            obstacles |= np.hypot(xs - m["x"], ys - m["y"]) < 9 * m.get("scale", 1)
    d = ndimage.distance_transform_edt(~obstacles)
    gravel = pick(n1, GRAVEL)
    rake = (np.floor(d / 2) % 3 == 0) & (d > 1.5)
    # (far from everything: straight lines, east-west)
    straight = np.floor(ys / 2) % 3 == 0
    lines = np.where(d < 34, rake, straight)
    gravel = np.where(lines[..., None], gravel * 0.86, gravel)
    gravel = np.where(((np.floor(d / 2) % 3 == 1) & (d < 34))[..., None], gravel * 1.03, gravel)
    image = np.where(YARD[..., None], gravel, image)

    # Moss along the walls and in patches in the corners
    edge = np.minimum.reduce([xs - YARD0, YARD1 - xs, ys - YARD0, YARD1 - ys])
    moss = YARD & (edge < 8 + value_noise(16, 6, seed=21) + 4) & ~paths
    moss |= YARD & (R > RING_R + RING_HALF + 8) & (value_noise(14, 1, seed=22) > 0.25) & ~paths
    image = np.where(moss[..., None], pick(n2, MOSS), image)

    # The paving: the ring in arcs of slabs, the paths in square slabs
    ring = ring_mask()
    slab = pick(n3, PAVING)
    arc_joint = (np.abs(((THETA * RING_R / 360 * 2 * math.pi) % 18)) < 1) | \
                (np.abs(R - RING_R) < 0.6)
    slab_ring = np.where(arc_joint[..., None], slab * 0.72, slab)
    image = np.where(ring[..., None], slab_ring, image)
    axes = paths & ~ring
    grid = ((xs + 4) % 12 < 1) | ((ys + 4) % 12 < 1)
    image = np.where(axes[..., None], np.where(grid[..., None], slab * 0.72, slab), image)
    # Curbs: darker stones along the paving's edges
    border = paths & ~ndimage.binary_erosion(paths, iterations=2) & YARD
    image = np.where(border[..., None], pick(n1, STONE) * 0.85, image)

    # The stage: hinoki planks east-west, a straw ring, a sakura crest in the middle
    stage = kinds == "stage"
    plank_row = np.floor((ys - C[1]) / 6)
    seam = (ys - C[1]) % 6 < 1
    joint = ((xs + plank_row * 23) % 46) < 1
    wood = pick(np.clip(chunky(31, 2) * 0.4 + ((plank_row * 0.37) % 1) * 0.6, 0, 0.999), HINOKI)
    wood = np.where((seam | joint)[..., None], wood * 0.78, wood)
    image = np.where(stage[..., None], wood, image)
    rope = stage & (np.abs(R - 40) < 2.2)
    image[rope] = (206, 190, 120)
    image[rope & ((np.floor(THETA / 5) % 2) == 0)] = (176, 158, 92)
    image[stage & (np.abs(R - 37) < 0.7)] = (236, 226, 200)
    # (the crest: five petals round a heart)
    for k in range(5):
        px, py = polar(-90 + 72 * k, 9)
        image[stage & (np.hypot(xs - px, ys - py) < 6)] = (236, 128, 160)
        px, py = polar(-90 + 72 * k, 13)
        image[stage & (np.hypot(xs - px, ys - py) < 2)] = (250, 196, 212)
    image[stage & (R < 4.5)] = (250, 220, 120)
    # (a lacquered band round its edge)
    lip = stage & ~ndimage.binary_erosion(stage, iterations=4)
    image[lip] = LACQUER

    # The decks: darker planks, a lacquered band, a golden circle
    deck = kinds == "deck"
    dwood = pick(np.clip(chunky(33, 2) * 0.4 + ((np.floor(xs / 5) * 0.41) % 1) * 0.6, 0, 0.999),
                 DECK_WOOD)
    dwood = np.where((xs % 5 < 1)[..., None], dwood * 0.78, dwood)
    image = np.where(deck[..., None], dwood, image)
    image[deck & ~ndimage.binary_erosion(deck, iterations=3)] = LACQUER
    for tx, ty, _ in t["decks"]:
        dd = np.hypot(xs - tx, ys - ty)
        image[deck & (np.abs(dd - 9) < 1.5)] = (240, 196, 80)

    # The ramps: steps (stripes along the height), their noses lighter
    sel = kinds == "ramp"
    stripe = (np.floor(heights * 0.9) % 2) == 0
    steps = np.where(stripe[..., None], np.array(STEP[0], float), np.array(STEP[1], float))
    nose = (heights * 0.9) % 1 > 0.85
    steps = np.where(nose[..., None], np.array((232, 190, 128), float), steps)
    image = np.where(sel[..., None], steps * (0.94 + 0.12 * chunky(21, 2))[..., None], image)

    # The bridge: red planks across (its props cover them, but the mini-map shows them)
    bridge = (kinds == "bridge") & (ndimage.distance_transform_edt(~t["water"]) < 30)
    planks = (np.floor(t["bridge_s"] / 3) % 2) == 0
    image = np.where(bridge[..., None], np.where(planks[..., None], np.array((172, 64, 44), float),
                                                 np.array((150, 52, 38), float)), image)

    # The pond's bank: round stones
    bank = kinds == "bank"
    image = np.where(bank[..., None], pick(n1, STONE), image)

    # Petals: thick under the sakura, a few blown all over
    petal_density = np.zeros((SIZE, SIZE))
    for x, y, s in sakura:
        petal_density = np.maximum(petal_density, np.clip(1 - np.hypot(xs - x - 4, ys - y + 3)
                                                          / (26 * s), 0, 1))
    petal_noise = chunky(41, 1)
    petals = (petal_noise < petal_density * 0.35 + 0.005) & ~bridge & (kinds != "water") & \
        ~stage & ~deck & ~sel
    image = np.where(petals[..., None], pick(chunky(43, 1), PETALS), image)

    # Long evening shadows (the relief and the props, cast north-east), cool tinted
    shadow = evening_shadow(heights, kinds, models)
    shade = shade_of(heights)[..., None]
    image = image * shade
    image = np.where(shadow[..., None], image * np.array([0.6, 0.6, 0.76]), image)
    # Golden hour: warm everything, a glow from the low sun (south-west)
    glow = np.clip(1 - np.hypot(xs - 0, ys - SIZE) / 1000, 0, 1)[..., None]
    image = image * np.array([1.06, 0.97, 0.84]) * (0.94 + 0.12 * glow)
    image = np.clip(np.round(image), 0, 255)

    # The pond: its exact colors (the engine finds them), not shaded
    flat = image.reshape(-1, 3)
    for color in POND_COLORS:
        same = np.all(flat == color, axis=1)
        flat[same, 2] = color[2] - 1 if color[2] > 0 else 1
    image = flat.reshape(SIZE, SIZE, 3)
    water = t["water"]
    wn = np.clip(chunky(51, 3) * 0.5 + value_noise(10, 0.35, seed=52) + 0.25, 0, 0.999)
    pond = pick(wn, WATER)
    # (darker deep in the middle, lighter by the bank)
    depth = ndimage.distance_transform_edt(water)
    pond = np.where((depth < 3)[..., None], np.array(WATER[2], float), pond)
    pond = np.where(((depth > 14) & (wn < 0.5))[..., None], np.array(WATER[0], float), pond)
    image = np.where(water[..., None], pond, image)
    lr = random.Random(9)
    # Lily pads, koi, petals afloat
    for _ in range(400):
        x, y = lr.uniform(0, SIZE), lr.uniform(0, SIZE)
        if not water[int(y), int(x)] or depth[int(y), int(x)] < 6:
            continue
        kind = lr.random()
        if kind < 0.18:
            pad = (np.hypot(xs - x, ys - y) < lr.uniform(3, 5)) & water
            notch = (np.abs(np.arctan2(ys - y, xs - x) - lr.uniform(-3, 3)) < 0.35)
            image[pad & ~notch] = LILY[0]
            image[pad & ~notch & (np.hypot(xs - x + 1, ys - y + 1) < 2)] = LILY[1]
        elif kind < 0.3:
            a = lr.uniform(0, math.pi * 2)
            for k in range(6):
                px, py = int(round(x + math.cos(a) * k)), int(round(y + math.sin(a) * k))
                if 0 <= px < SIZE and 0 <= py < SIZE and water[py, px]:
                    color = KOI[0] if k in (1, 2, 4) else (KOI[1] if k != 5 else KOI[2])
                    image[py, px] = color
                    if 1 <= k <= 3:
                        qx, qy = int(round(px - math.sin(a))), int(round(py + math.cos(a)))
                        if water[qy, qx]:
                            image[qy, qx] = color
        elif kind < 0.55:
            image[int(y), int(x)] = FLOATING[0]
    return np.clip(image, 0, 255).astype(np.uint8)


def prop_heights(models):
    """The props' tops and bottoms (for their shadows), roughly"""
    h = np.zeros((SIZE, SIZE))
    lo = np.zeros((SIZE, SIZE))

    def disc(x, y, radius, height, bottom=0.0):
        x0, x1 = int(max(0, x - radius)), int(min(SIZE, x + radius + 1))
        y0, y1 = int(max(0, y - radius)), int(min(SIZE, y + radius + 1))
        if x0 >= x1 or y0 >= y1:
            return
        sub = np.hypot(xs[y0:y1, x0:x1] - x, ys[y0:y1, x0:x1] - y) <= radius
        sub &= h[y0:y1, x0:x1] < height
        h[y0:y1, x0:x1][sub] = height
        lo[y0:y1, x0:x1][sub] = bottom

    def line(points, radius, height, bottom=0.0):
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 2))
            for k in range(n + 1):
                disc(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, radius, height, bottom)

    for m in models:
        s = m.get("scale", 1)
        kind = m["type"]
        if kind == "dojo-sakura":
            disc(m["x"], m["y"], 1.5 * s, 14 * s)
            disc(m["x"], m["y"], 13 * s, 28 * s, 13 * s)
        elif kind == "dojo-toro":
            disc(m["x"], m["y"], 3 * s, 15 * s)
        elif kind == "dojo-pagoda":
            disc(m["x"], m["y"], 18 * s, 92 * s)
        elif kind == "dojo-hall":
            w, dd = m["size"]
            rot = math.radians(m.get("rotation", 0))
            along, across = local(m["x"], m["y"], math.cos(rot), math.sin(rot))
            inside = (np.abs(along) <= dd / 2 + 6) & (np.abs(across) <= w / 2 + 6)
            h[inside] = np.maximum(h[inside], m.get("height", 40))
        elif kind == "dojo-wall":
            line(m["points"], 2.5, 15)
        elif kind == "dojo-torii":
            feet = torii_feet(m)
            for px, py in feet:
                disc(px, py, 2 * s, 30 * s)
            (ax, ay), (bx, by) = feet
            ex, ey = (bx - ax) * 0.2, (by - ay) * 0.2
            line([(ax - ex, ay - ey), (bx + ex, by + ey)], 2 * s, 33 * s, 27 * s)
        elif kind == "dojo-lanterns":
            for px, py in m["points"]:
                disc(px, py, 1.2, 24)
        elif kind == "dojo-bamboo":
            line(m["points"], 1, 8)
        elif kind in ("rock", "boulder"):
            disc(m["x"], m["y"], (5 if kind == "rock" else 9) * s, (6 if kind == "rock" else 12) * s)
    return h, lo


# ---- Decor ----


def torii_feet(m):
    s = m.get("scale", 1)
    rot = math.radians(m.get("rotation", 0))
    half = 26 * s
    return [(m["x"] + math.cos(rot) * half * k, m["y"] + math.sin(rot) * half * k) for k in (-1, 1)]


def decor(t):
    kinds = t["kinds"]
    models = []
    sakura = []

    def free(x, y, apart):
        ix, iy = int(x), int(y)
        if not (0 <= ix < SIZE and 0 <= iy < SIZE):
            return False
        return all(math.hypot(x - m["x"], y - m["y"]) > apart for m in models)

    def tree(x, y, s):
        models.append({"type": "dojo-sakura", "x": round(x), "y": round(y), "scale": round(s, 2),
                       "rotation": rng.randrange(360)})
        sakura.append((x, y, s))

    # Buildings round the courtyard: the dojo hall (north), side halls, the gate (south)
    models.append({"type": "dojo-hall", "x": 384, "y": 46, "rotation": 90, "size": [210, 72],
                   "height": 46})
    models.append({"type": "dojo-hall", "x": 42, "y": 384, "rotation": 0, "size": [150, 56],
                   "height": 38})
    models.append({"type": "dojo-hall", "x": 726, "y": 384, "rotation": 180, "size": [150, 56],
                   "height": 38})
    models.append({"type": "dojo-hall", "x": 384, "y": 724, "rotation": 270, "size": [96, 44],
                   "height": 34, "gate": True})
    models.append({"type": "dojo-pagoda", "x": 716, "y": 52, "scale": 1.0})
    models.append({"type": "dojo-hall", "x": 50, "y": 716, "rotation": 315, "size": [44, 44],
                   "height": 30, "bell": True})
    # The courtyard's walls (open where the hall stands)
    y0, y1 = YARD0 - 2, YARD1 + 2
    models.append({"type": "dojo-wall", "x": 274, "y": y0,
                   "points": [[274, y0], [y0, y0], [y0, y1], [334, y1]]})
    models.append({"type": "dojo-wall", "x": 434, "y": y1,
                   "points": [[434, y1], [y1, y1], [y1, y0], [494, y0]]})

    # The stage: four posts at its corners, strings of lanterns between them
    corners = [(C[0] + dx * 50, C[1] + dy * 50) for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    corners = [[round(x), round(y)] for x, y in corners]
    models.append({"type": "dojo-lanterns", "x": corners[0][0], "y": corners[0][1],
                   "points": corners + [corners[0]], "sag": 4})
    # Lanterns along the east and west walls, and the south one
    for x in (106, 662):
        pts = [[x, y] for y in (190, 290, 384, 478, 578)]
        models.append({"type": "dojo-lanterns", "x": pts[0][0], "y": pts[0][1], "points": pts})
    pts = [[x, 118] for x in (170, 250)] + [[x, 118] for x in (518, 598)]
    models.append({"type": "dojo-lanterns", "x": 170, "y": 118, "points": pts[:2]})
    models.append({"type": "dojo-lanterns", "x": 518, "y": 118, "points": pts[2:]})

    # The torii: a big one north, a tunnel of three south
    models.append({"type": "dojo-torii", "x": 384, "y": round(C[1] - RING_R), "rotation": 90,
                   "scale": 1.15})
    for angle in (76, 90, 104):
        x, y = polar(angle, RING_R)
        models.append({"type": "dojo-torii", "x": round(x), "y": round(y), "rotation": angle,
                       "scale": 1.0})

    # The bridge (its deck, rails and posts): points along its middle, the deck's heights
    mx, my, ux, uy = bridge_frame()
    pts, tops = [], []
    for k in range(-11, 12):
        sv = BRIDGE_HALF_LENGTH * k / 11
        pts.append([round(mx + ux * sv, 1), round(my + uy * sv, 1)])
        tops.append(round(BRIDGE_TOP * math.cos(sv / BRIDGE_HALF_LENGTH * math.pi / 2), 2))
    models.append({"type": "dojo-bridge", "x": pts[0][0], "y": pts[0][1], "points": pts,
                   "tops": tops, "half": 15.0, "water": POND_DEPTH,
                   "rails": rail_span(t)})

    # The zen garden: three rocks, moss at their feet
    gx, gy = polar(GARDEN_ANGLE, 192)
    for dx, dy, kind, s in ((0, 0, "boulder", 0.9), (18, -10, "rock", 1.1), (-14, 14, "rock", 0.8)):
        models.append({"type": kind, "x": round(gx + dx), "y": round(gy + dy), "scale": s,
                       "rotation": rng.randrange(360), "color": "#77736c"})
    # Stone lanterns: at the stage ramps' feet, round the floor, by the pond
    for side in (-1, 1):
        x = C[0] + side * (STAGE_HALF + RAMP_LENGTH + 6)
        for k in (-1, 1):
            models.append({"type": "dojo-toro", "x": round(x), "y": round(C[1] + k * 34)})
    for angle in (22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5):
        x, y = polar(angle, 300)
        if YARD[int(y), int(x)] and t["kinds"][int(y), int(x)] == "" and free(x, y, 20):
            models.append({"type": "dojo-toro", "x": round(x), "y": round(y), "scale": 1.1})
    # Sakura: in the courtyard's corners (round the ring), outside all round
    for cx, cy in ((YARD0, YARD0), (YARD1, YARD0), (YARD1, YARD1), (YARD0, YARD1)):
        sx = 1 if cx == YARD0 else -1
        sy = 1 if cy == YARD0 else -1
        for dx, dy, s in ((22, 22, 1.25), (58, 18, 0.95), (18, 60, 1.0)):
            x, y = cx + sx * dx, cy + sy * dy
            if t["kinds"][int(y), int(x)] == "" and \
                    ndimage_dist_water(t, x, y) > 14:
                tree(x, y, s)
    # (a bamboo fence closing each corner grove)
    for cx, cy in ((YARD0, YARD0), (YARD1, YARD1)):
        sx = 1 if cx == YARD0 else -1
        sy = 1 if cy == YARD0 else -1
        pts = [[round(cx + sx * 84), round(cy + sy * 4)], [round(cx + sx * 84), round(cy + sy * 36)],
               [round(cx + sx * 36), round(cy + sy * 84)], [round(cx + sx * 4), round(cy + sy * 84)]]
        models.append({"type": "dojo-bamboo", "x": pts[0][0], "y": pts[0][1], "points": pts})
    for _ in range(4000):
        if len(sakura) >= 34:
            break
        x, y = rng.uniform(12, SIZE - 12), rng.uniform(12, SIZE - 12)
        if YARD0 - 14 < x < YARD1 + 14 and YARD0 - 14 < y < YARD1 + 14:
            continue
        if not free(x, y, 34) or any(math.hypot(x - a, y - b) < 34 for a, b, _ in sakura):
            continue
        if any(m["type"] in ("dojo-hall", "dojo-pagoda") and
               abs(x - m["x"]) < (max(m.get("size", [50, 50])) / 2 + 14) and
               abs(y - m["y"]) < (max(m.get("size", [50, 50])) / 2 + 14) for m in models):
            continue
        tree(x, y, rng.uniform(0.9, 1.35))
    # Stone lanterns outside, here and there
    for _ in range(2000):
        if sum(1 for m in models if m["type"] == "dojo-toro" and m.get("out")) >= 8:
            break
        x, y = rng.uniform(14, SIZE - 14), rng.uniform(14, SIZE - 14)
        if YARD0 - 12 < x < YARD1 + 12 and YARD0 - 12 < y < YARD1 + 12:
            continue
        if not free(x, y, 26):
            continue
        if any(m["type"] in ("dojo-hall", "dojo-pagoda") and
               abs(x - m["x"]) < (max(m.get("size", [50, 50])) / 2 + 10) and
               abs(y - m["y"]) < (max(m.get("size", [50, 50])) / 2 + 10) for m in models):
            continue
        models.append({"type": "dojo-toro", "x": round(x), "y": round(y), "out": True,
                       "scale": 1.2})
    for m in models:
        m.pop("out", None)
    return models, sakura


def ndimage_dist_water(t, x, y):
    w = np.argwhere(t["water"])
    return float(np.min(np.hypot(w[:, 1] - x, w[:, 0] - y))) if len(w) else 1e9


def rail_span(t):
    """How far along the bridge its sides are walls: over the water and a bit beyond"""
    near = t["water"] & (np.abs(t["bridge_q"]) < BRIDGE_HALF + 8)
    return round(float(np.max(np.abs(t["bridge_s"][near]))) + 6, 1)


# ---- The raised parts' walls: wooden skirts (low-poly), on their crisp edges ----


#: The walls stand right on the raised parts' edge (the physics' cliff: its heightmap is
#: crisp, a pixel a cell); the ground's mesh slopes down inside them (MESH_SINK in, a
#: cell wide): their border covers it, this far in
OUT = 0.6
MESH_SINK = 6
IN = 11.0


def skirt(points, tops, inner):
    r1 = lambda v: round(float(v), 1)
    return {"type": "dojo-deck", "x": r1(points[0][0]), "y": r1(points[0][1]),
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
        out.append({**skirt(pts, tops, inner), "ramp": True})
    return out


def square_outline(cx, cy, angle, half, corner, top, openings, ramp_half):
    """Skirts round a rounded square (turned by angle), open on the sides listed (0: +u,
    1: +v, 2: -u, 3: -v) over the ramp's width"""
    rot = math.radians(angle)
    u = np.array([math.cos(rot), math.sin(rot)])
    v = np.array([-math.sin(rot), math.cos(rot)])
    normals = [u, v, -u, -v]
    c = half - corner
    samples = []
    for k in range(4):
        n, tdir = normals[k], normals[(k + 1) % 4]
        # (along this side, from the previous corner to the next)
        qs = list(np.linspace(-c, c, max(2, int(2 * c / 8)) + 1))
        if k in openings:
            g = ramp_half + OUT
            left = [q for q in qs if q < -g] + [-g]
            right = [g] + [q for q in qs if q > g]
            samples += [(n * c + tdir * q, n) for q in left]
            samples.append(None)
            samples += [(n * c + tdir * q, n) for q in right]
        else:
            samples += [(n * c + tdir * q, n) for q in qs]
        # (the corner: the normal turning to the next side's)
        n2 = normals[(k + 1) % 4]
        for j in range(1, 4):
            a = math.pi / 2 * j / 4
            nn = n * math.cos(a) + n2 * math.sin(a)
            samples.append((n * c + n2 * c, nn))
    # Runs between the openings (a closed loop if none)
    if None in samples:
        i = samples.index(None)
        samples = samples[i + 1:] + samples[:i + 1]
        runs, run = [], []
        for smp in samples:
            if smp is None:
                runs.append(run)
                run = []
            else:
                run.append(smp)
        if run:
            runs.append(run)
    else:
        runs = [samples + [samples[0]]]
    out = []
    for run in runs:
        pts = [(cx + p[0] + n[0] * (corner + OUT), cy + p[1] + n[1] * (corner + OUT)) for p, n in run]
        inner = [(cx + p[0] + n[0] * (corner - IN), cy + p[1] + n[1] * (corner - IN)) for p, n in run]
        out.append(skirt(pts, [top] * len(pts), inner))
    return out


def deck_models(t):
    models = square_outline(C[0], C[1], 0, STAGE_HALF, 3, STAGE_TOP, (0, 2), RAMP_HALF)
    for side in (-1, 1):
        sx = C[0] + side * (STAGE_HALF + RAMP_LENGTH - 2)
        models += ramp_sides(sx, C[1], -side, 0, RAMP_LENGTH, RAMP_HALF, STAGE_TOP,
                             RAMP_LENGTH - 2 - OUT)
    for tx, ty, angle in t["decks"]:
        rot = math.radians(angle)
        models += square_outline(tx, ty, angle, DECK_HALF, 7, DECK_TOP, (3,), DECK_RAMP_HALF)
        vx, vy = -math.sin(rot), math.cos(rot)
        sx = tx - vx * (DECK_HALF + DECK_RAMP - 2)
        sy = ty - vy * (DECK_HALF + DECK_RAMP - 2)
        models += ramp_sides(sx, sy, vx, vy, DECK_RAMP, DECK_RAMP_HALF, DECK_TOP,
                             DECK_RAMP - 2 - OUT)
    return models


def mesh_heights(t):
    """The ground's mesh: as the physics, but on the raised parts near their edge (a
    drop of more than 3 within MESH_SINK pixels) lowered to the foot: its slopes (a cell
    wide) stay inside the walls, under their border (the bridge: under its deck)"""
    heights = t["heights"]
    size = 2 * MESH_SINK + 1
    low = ndimage.minimum_filter(heights, size=size)
    raised = np.isin(t["kinds"], ("stage", "ramp", "deck")) | (t["strip"] & (heights > 2))
    near = (heights - low > 3) & raised
    return np.where(near, low, heights)


# ---- Grounds ----


FEET = {"dojo-sakura": 3.5, "dojo-toro": 3.5, "rock": 5, "boulder": 9}


def grounds_image(t, models):
    g = np.full((SIZE, SIZE), 255, np.uint8)
    g[~YARD] = 0
    # The pond: the engine's water (no wall: the karts fall in)
    g[t["water"]] = 0
    # The bridge's sides: walls over the water
    s, q = t["bridge_s"], t["bridge_q"]
    rails = (np.abs(q) >= RAIL_IN) & (np.abs(q) <= BRIDGE_HALF) & \
        (np.abs(s) <= next(m["rails"] for m in models if m["type"] == "dojo-bridge"))
    g[rails] = 0
    for m in models:
        s_ = m.get("scale", 1)
        if m["type"] == "dojo-torii":
            for x, y in torii_feet(m):
                stamp(g, x, y, 3 * s_)
        elif m["type"] == "dojo-lanterns":
            for x, y in m["points"]:
                stamp(g, x, y, 1.8)
        elif m["type"] == "dojo-bamboo":
            pts = m["points"]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                n = max(1, int(math.hypot(x1 - x0, y1 - y0)))
                for k in range(n + 1):
                    stamp(g, x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, 1.5)
        elif m["type"] in FEET:
            stamp(g, m["x"], m["y"], FEET[m["type"]] * s_)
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


# ---- Background: an evening sky, far mountains, a pagoda on a hill ----


def background():
    w, h = 200, 112
    img = Image.new("RGB", (w, h))
    px = img.load()
    stops = [(0, (58, 52, 112)), (26, (132, 76, 128)), (48, (232, 118, 96)),
             (64, (252, 176, 96)), (76, (255, 214, 140))]
    for y in range(h):
        for (y0, c0), (y1, c1) in zip(stops, stops[1:]):
            if y0 <= y <= y1:
                k = (y - y0) / (y1 - y0)
                break
        else:
            c0 = c1 = stops[-1][1]
            k = 0
        # (pixel-art bands: dithered between two colors)
        color0 = tuple(round(c0[i] * (1 - k) + c1[i] * k) for i in range(3))
        for x in range(w):
            jitter = ((x + y) % 2) * 0.04 - 0.02
            kk = min(1, max(0, k + jitter))
            px[x, y] = tuple(round(c0[i] * (1 - kk) + c1[i] * kk) for i in range(3))
    d = ImageDraw.Draw(img)
    # The low sun, its glow
    for radius, color in ((18, (255, 196, 120)), (13, (255, 222, 150)), (9, (255, 242, 196))):
        d.ellipse((128 - radius, 66 - radius, 128 + radius, 66 + radius), fill=color)
    # (no clouds nor birds up in the sky: it is stretched over a cylinder, they would
    # streak; their draws kept: the same hills)
    g = random.Random(8)
    for _ in range(7):
        g.randint(0, w), g.randint(18, 56), g.randint(16, 40)
    # Far mountains (a snowy peak), nearer hills, the pagoda and a torii on them
    d.polygon([(10, 76), (52, 34), (60, 36), (104, 76)], fill=(148, 104, 148))
    d.polygon([(45, 41), (52, 34), (60, 36), (66, 43), (59, 41), (53, 45)], fill=(250, 226, 230))
    x = -6
    while x < w:
        width = g.randint(20, 44)
        height = g.randint(8, 18)
        d.polygon([(x, 80), (x + width // 2, 80 - height), (x + width, 80)], fill=(124, 86, 132))
        x += width - g.randint(4, 12)
    d.rectangle((0, 78, w, 84), fill=(124, 86, 132))
    hills = (92, 64, 112)
    for x in range(w):
        top = 84 - round(5 * math.sin(x / 17) + 3 * math.sin(x / 7 + 1))
        d.line((x, top, x, h), fill=hills)
    # (the pagoda: five roofs)
    px0, base = 164, 80
    d.rectangle((px0 - 1, base - 34, px0, base), fill=hills)
    for k in range(5):
        y = base - 4 - k * 6
        half = 8 - k
        d.polygon([(px0 - half - 2, y), (px0 - half, y - 2), (px0 + half, y - 2),
                   (px0 + half + 2, y), (px0 + half + 3, y - 1), (px0 - half - 3, y - 1)], fill=hills)
        d.rectangle((px0 - half + 2, y, px0 + half - 2, y + 4), fill=hills)
    # (a torii)
    tx = 36
    d.rectangle((tx - 6, 74, tx - 5, 86), fill=hills)
    d.rectangle((tx + 5, 74, tx + 6, 86), fill=hills)
    d.rectangle((tx - 8, 73, tx + 8, 73), fill=hills)
    d.rectangle((tx - 9, 72, tx - 7, 72), fill=hills)
    d.rectangle((tx + 7, 72, tx + 9, 72), fill=hills)
    d.rectangle((tx - 7, 76, tx + 7, 76), fill=hills)
    # The near ground: dark trees
    d.rectangle((0, 96, w, h), fill=(64, 44, 80))
    for x in range(0, w, 6):
        d.ellipse((x - 4, 90 + (x * 7) % 5, x + 5, 100), fill=(64, 44, 80))
    return img.resize((400, 224), Image.NEAREST)


# ---- Spawns, items, the AIs' patrol, the checks ----


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def reachable(heights, grounds, water, start):
    """Pixels a kart can drive to from start (never up a step of more than 1)"""
    ok = (grounds > 0) & ~water
    seen = np.zeros((SIZE, SIZE), bool)
    sx, sy = start
    seen[sy, sx] = True
    queue = deque([(sx, sy)])
    while queue:
        x, y = queue.popleft()
        h = heights[y, x]
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < SIZE and 0 <= ny < SIZE and not seen[ny, nx] and ok[ny, nx] \
                    and heights[ny, nx] - h <= 1:
                seen[ny, nx] = True
                queue.append((nx, ny))
    return seen


def check(t, grounds, spawns, spots, bases, patrol):
    heights, water = t["heights"], t["water"]
    ok = (grounds == 255) & ~water
    # (away from the walls and the water: 6 px of open ground round each point)
    clear = ndimage.binary_erosion(ok, iterations=6)
    reach = reachable(heights, grounds, water, (spawns[0]["x"], spawns[0]["y"]))
    problems = []
    points = [("spawn", p) for p in spawns] + [("item", p) for p in spots] + \
        [("base", p) for p in bases]
    for cp in patrol:
        points.append(("checkpoint", {"x": round((cp["a"]["x"] + cp["b"]["x"]) / 2),
                                      "y": round((cp["a"]["y"] + cp["b"]["y"]) / 2)}))
    for kind, p in points:
        x, y = p["x"], p["y"]
        if not clear[y, x]:
            problems.append(f"{kind} {x},{y}: near a wall or the water")
        if not reach[y, x]:
            problems.append(f"{kind} {x},{y}: not reachable")
    for s in spawns:
        flat = heights[s["y"] - 4:s["y"] + 5, s["x"] - 4:s["x"] + 5]
        if np.ptp(flat) > 0.01:
            problems.append(f"spawn {s['x']},{s['y']}: not flat")
    wet = ndimage.distance_transform_edt(~water)
    print("spawns from the pond:", min(round(float(wet[p["y"], p["x"]])) for p in spawns), "px;",
          "from each other:", round(min(math.hypot(a["x"] - b["x"], a["y"] - b["y"])
                                        for a in spawns for b in spawns if a is not b)), "px")
    inner = R <= ARENA_R * 0.8
    drivable = ok & reach
    share = drivable[inner].mean()
    share_all = drivable[R <= ARENA_R].mean()
    print(f"drivable: {share * 100:.1f}% of 0.8 radius, {share_all * 100:.1f}% of the radius; "
          f"water {water[R <= ARENA_R].mean() * 100:.1f}% of the circle")
    for p in problems:
        print("PROBLEM:", p)
    return problems


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    props, sakura = decor(t)
    models = props + deck_models(t)
    image = paint(t, models, sakura)
    grounds = grounds_image(t, models)

    def encode(heights):
        level = np.clip(128 + heights / HEIGHT_SCALE * 127, 0, 255.99)
        red = np.floor(level)
        green = np.clip(np.round((level - red) * 256), 0, 255)
        return np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    hm = encode(t["heights"])
    mesh_hm = encode(mesh_heights(t))

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).convert("RGB").save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(hm).save(maps / f"{CID}-heights.png", optimize=True)
    Image.fromarray(mesh_hm).save(maps / f"{CID}-mesh-heights.png", optimize=True)
    background().save(maps / f"{CID}-background.png", optimize=True)
    if preview:
        Image.fromarray(image).save(preview)
        out = Path(preview).parent
        g = np.stack([grounds] * 3, -1).copy()
        g[t["water"]] = (40, 112, 200)
        Image.fromarray(g).save(out / "grounds.png")
        background().save(out / "background.png")

    # Spawns: on a circle inside the ring, facing the middle (the player first, north)
    spawns = []
    for k in range(8):
        angle = (292.5 + 45 * k) % 360
        # (the two by the pond: a little away from it)
        angle += {112.5: -3, 157.5: 7}.get(angle, 0)
        x, y = polar(angle, 214)
        spawns.append({"x": round(x), "y": round(y),
                       "direction": round(heading(C[0] - x, C[1] - y))})
    # Item boxes: on the stage, the decks, the bridge, round the floor, on the ring
    spots = [polar(a, 26) for a in (45, 135, 225, 315)]
    spots += [(tx, ty) for tx, ty, _ in t["decks"]]
    spots += [polar(POND_ANGLE, RING_R)]
    spots += [polar(a, 140) for a in (22.5 + 45 * k for k in range(8))]
    spots += [polar(a, RING_R) for a in (0, 90, 180, 270)]
    gx, gy = polar(GARDEN_ANGLE, 192)
    spots += [(gx - 30, gy - 4), (gx + 6, gy + 30)]
    spots = [{"x": round(x), "y": round(y)} for x, y in spots]
    # The AIs' patrol: round the ring, clockwise (over the bridge, through the torii)
    patrol = []
    for k in range(16):
        a = 22.5 * k
        x, y = polar(a, RING_R)
        ux, uy = math.cos(math.radians(a)), math.sin(math.radians(a))
        half = 9 if abs(a - POND_ANGLE) < 1 else 14
        patrol.append({"a": {"x": round(x - ux * half), "y": round(y - uy * half)},
                       "b": {"x": round(x + ux * half), "y": round(y + uy * half)}})
    bases = [{"x": round(x), "y": round(y)} for x, y in (polar(180, 222), polar(0, 222))]
    problems = check(t, grounds, spawns, spots, bases, patrol)

    start = spawns[0]
    data = {
        "id": CID,
        "name": "Dojo Sakura",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#3a3470",
        "backgroundBottom": "#402c50",
        "bgColor": "#3a3470",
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
        "water": {
            "colors": ["#%02x%02x%02x" % c for c in POND_COLORS],
            "tolerance": 0,
            "respawnDelay": 2000,
        },
        "models": models,
        "spawns": spawns,
        "itemSpots": spots,
        # The floor (the arena's games), two bases far apart (capture the flag)
        "arena": {"x": C[0], "y": C[1], "radius": ARENA_R},
        "bases": bases,
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"{CID}: {len(models)} props, {len(spots)} item boxes, {len(problems)} problems")


if __name__ == "__main__":
    main()
