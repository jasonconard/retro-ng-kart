"""Dédale Ninja: a Japanese-style castle in relief, climbed floor by floor (Nintendo 64
style like Frost Peak: low-poly ground, low-poly props, drawn here).

The castle is a pyramid of square floors (the engine has one height per point: no
floor over another), each one set back on the one below: a stone base standing in its
moat, then four floors, each one's face a white wall with dark timbers under a tiled
roof skirt with turned-up corners. The lap:

- the start in the low court (raked gravel, cherry trees), going east;
- through the gate and up the stone base onto the first floor;
- north along the east rampart (chemin de ronde), the moat below on the right: gaps in
  the parapet (a kart may fall in), stone lanterns breathing fire, shuriken launchers;
- a covered stair up to the second floor, then the long north corridor inside (dark,
  paper lanterns): swinging blades, trapdoors in the floor, a waxed floor (slippery);
- a covered stair up to the third floor, out on its west rampart (shurikens), a gate
  up to the top;
- the summit: a loop round the keep's pavilion, the view all round;
- the big run down: a chute of roof tiles straight down the south-west face, over the
  floors, a jump off the stone base into the court.

Everything is drawn here (numpy, no service): the map (each low-poly face lit by the
low sun), the grounds (red: speed, 0 a wall; green: the grip, `gripMap`), a precise
heightmap, the sky, the lantern sprite and the JSON (props, traps, shelters, lights).

usage: <python with numpy, scipy, pillow> tools/ninja_castle_map.py [--preview out.png]
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent / "src/assets"
CID = "ninja-maze"

SIZE = 1536
#: The castle's middle (the keep), on the 8 px grid of the ground's mesh
CX, CY = 768, 648
#: The floors' edges (half sizes of their squares, from the middle) and heights
HALVES = [520, 400, 288, 168]
LEVELS = [40.0, 76.0, 112.0, 148.0]
COURT = 8.0
#: A floor's face, outside its edge: a white wall rising WALL_RISE over the last 8 px
#: (its foot), a tiled roof up to the edge over the rest
FACE = 24
WALL_RISE = 20.0
#: The first floor's stone base, down to the court or into the moat
BASE = 32
#: The moat (east, north, west: at the base's foot; south: past the court)
MOAT_IN = 552
MOAT_OUT = 608
MOAT_SOUTH = (1440, 1492)
#: The east rampart's gaps in its parapet (map y)
GAPS = (1140, 880, 620)
WATER_Z = -14.0
#: World units for 127 grey levels
HEIGHT_SCALE = 220.0

HALF = 30
CURB = 5
SHOULDER = 8
#: The court's lanterns: this far out of the curb (px). At 3, as the ramparts' (their
#: walls close by), their feet stood on the shoulder by the road: the AIs running wide
#: out of the turn into the court (checkpoint 16, 200cc) hit them, off into the grass
COURT_LANTERN_OUT = 12
#: Low-poly ground: the faces' size (map pixels), as the mesh
FACET = 8
#: The covered parts: their ceiling above the floor
CEILING = 26.0
#: The sun: low in the south-west (dusk), world axes (y up = map north)
SUN = np.array([-0.55, -0.5, 0.55])
SUN = SUN / np.linalg.norm(SUN)
#: The moat (the engine's water: the karts fall in)
WATER = [(34, 70, 96), (44, 84, 112), (60, 104, 130)]
#: Grounds: the court's gravel off the road (slow), the waxed floor's grip
COURT_SPEED, COURT_GRIP = 200, 230
WAX_GRIP = 80

rng = random.Random(41)
nrng = np.random.default_rng(41)


# ---- Noise ----


def value_noise(cells, amplitude=1.0, seed=0):
    g = np.random.default_rng(seed).random((cells + 3, cells + 3))
    big = ndimage.zoom(g, (SIZE + 3 * SIZE / cells) / (cells + 3), order=3)
    return (big[:SIZE, :SIZE] - 0.5) * 2 * amplitude


def chunky(seed, block=2):
    cells = -(-SIZE // block)
    small = np.random.default_rng(seed).random((cells, cells))
    return np.kron(small, np.ones((block, block)))[:SIZE, :SIZE]


def smoothstep(v):
    v = np.clip(v, 0, 1)
    return v * v * (3 - 2 * v)


def palette_pick(noise, colors):
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


# ---- The track ----

#: The layout below is drawn on a larger sketch (its middle OX, OY), squeezed
#: round the castle's middle by SQUEEZE (a shorter lap)
OX, OY = 800, 704
SQUEEZE = 0.9
R1 = 520    # the east rampart's axis (first floor), from the middle
R2 = 396    # the north corridor's (second floor)
R3 = 264    # the west rampart's (third floor)
RS = 116    # the summit loop's, round the keep
COURT_Y = 1430

#: (x, y, height, kind, half width), in lap order: the court (going east), the east
#: rampart (north), the north corridor (west), the west rampart (south), the summit
#: loop (clockwise), the chute (south-west, down)
CONTROL = [
    # The court, the start on it
    (440, COURT_Y, COURT, "court", 40), (740, COURT_Y, COURT, "court", 40),
    (1020, COURT_Y - 2, COURT, "court", 40), (1220, COURT_Y - 22, COURT, "court", 38),
    # Through the gate, up the stone base
    (OX + R1 - 6, 1352, COURT + 2, "gate", 32), (OX + R1, 1262, 36, "gate", 32),
    (OX + R1, 1190, 40, "rampart", 32),
    # The east rampart: bastions (the road weaves a little)
    (OX + R1 - 6, 1060, 40, "rampart", 32), (OX + R1 + 4, 920, 40, "rampart", 32),
    (OX + R1 - 6, 780, 40, "rampart", 32), (OX + R1 + 4, 640, 40, "rampart", 32),
    (OX + R1 - 4, 520, 40, "rampart", 32),
    # The covered stair up to the second floor (turning west)
    (OX + R1, 420, 42, "stair", 28), (OX + R1 - 10, OY - R2 + 36, 56, "stair", 28),
    (OX + R1 - 74, OY - R2, 70, "stair", 27), (OX + 430, OY - R2, 76, "corridor", 25),
    # The north corridor: a chicane, blades, trapdoors, the waxed floor
    (OX + 330, OY - R2 + 2, 76, "corridor", 25), (OX + 230, OY - R2 - 12, 76, "corridor", 25),
    (OX + 130, OY - R2 + 12, 76, "corridor", 25), (OX + 30, OY - R2 - 4, 76, "corridor", 25),
    (OX - 70, OY - R2 + 10, 76, "corridor", 25), (OX - 180, OY - R2, 76, "corridor", 25),
    # The covered stair up to the third floor (turning south)
    (OX - 240, OY - R2 + 20, 84, "stair", 27), (OX - R3, OY - 326, 98, "stair", 28),
    (OX - R3, OY - 272, 112, "wall3", 30),
    # The west rampart, then up through the gate to the top
    (OX - R3, OY - 210, 113, "wall3", 30), (OX - R3 + 22, OY - 150, 122, "wall3", 30),
    (OX - 160, OY - RS - 4, 140, "summit", 30), (OX - 86, OY - RS, LEVELS[3], "summit", 30),
    # The summit loop round the keep (clockwise)
    (OX + 20, OY - RS, LEVELS[3], "summit", 30), (OX + RS - 6, OY - RS + 6, LEVELS[3], "summit", 30),
    (OX + RS, OY - 10, LEVELS[3], "summit", 30), (OX + RS - 6, OY + RS - 6, LEVELS[3], "summit", 30),
    (OX + 10, OY + RS, LEVELS[3], "summit", 30), (OX - 76, OY + RS, LEVELS[3], "summit", 30),
    # The chute: down the south-west face, over the floors
    (OX - 150, OY + 150, 143, "chute", 30), (OX - 218, OY + 235, 124, "chute", 30),
    (OX - 296, OY + 350, 96, "chute", 31), (OX - 372, OY + 460, 70, "chute", 32),
    (OX - 432, OY + 548, 48, "chute", 33), (OX - 466, OY + 600, 30, "kick", 34),
    # Landing in the court, round into the start straight
    (OX - 490, 1366, COURT, "court", 40), (OX - 450, COURT_Y - 6, COURT, "court", 40),
]



def sq(x, y):
    """A sketch point on the map"""
    return (round(CX + (x - OX) * SQUEEZE, 1), round(CY + (y - OY) * SQUEEZE, 1))


CONTROL = [(*sq(x, y), h, kind, w) for x, y, h, kind, w in CONTROL]
GAPS = tuple(sq(0, g)[1] for g in GAPS)
START = sq(700, COURT_Y)

INTERIOR = ("stair", "corridor")


def catmull(points, step=3.0):
    n = len(points)
    xy = []
    seg = []
    for i in range(n):
        p0, p1, p2, p3 = (np.array(points[(i + k) % n][:2], float) for k in (-1, 0, 1, 2))
        length = np.linalg.norm(p2 - p1)
        count = max(2, int(length / step))
        for k in range(count):
            t = k / count
            t2, t3 = t * t, t * t * t
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                       + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            xy.append(q)
            seg.append(i + t)
    return np.array(xy), np.array(seg)


def smooth(values, window):
    if window <= 1:
        return values
    kernel = np.ones(window) / window
    padded = np.concatenate([values[-window:], values, values[:window]])
    return np.convolve(padded, kernel, mode="same")[window:-window]


def track():
    xy, seg = catmull(CONTROL)
    n = len(xy)
    nc = len(CONTROL)
    kinds = np.array([CONTROL[int(s) % nc][3] for s in seg])
    arc = np.zeros(n)
    arc[1:] = np.cumsum(np.hypot(*(xy[1:] - xy[:-1]).T))
    total = arc[-1] + math.hypot(*(xy[0] - xy[-1]))
    starts = [int(np.argmax(seg >= i)) for i in range(nc)]
    ctrl_arc = np.array([arc[i] for i in starts] + [total])
    ctrl_h = np.array([c[2] for c in CONTROL] + [CONTROL[0][2]], float)
    ctrl_w = np.array([c[4] for c in CONTROL] + [CONTROL[0][4]], float)
    hs = np.interp(arc, ctrl_arc, ctrl_h)
    half = np.interp(arc, ctrl_arc, ctrl_w)
    hs = smooth(smooth(hs, 11), 9)
    half = smooth(half, 21)
    # The kicker at the chute's foot: a lip, then the drop into the court
    kick = int(np.argmax(kinds == "kick"))
    s_kick = arc[kick] + 6
    for i in range(n):
        s = arc[i]
        if s_kick - 40 <= s < s_kick:
            hs[i] += 6 * ((s - s_kick + 40) / 40) ** 2
    return {"xy": xy, "arc": arc, "total": total, "hs": hs, "kinds": kinds,
            "half": half, "kick": kick, "s_kick": s_kick}


# ---- The castle ----


def castle_heights(xs, ys):
    """The floors, their faces, the stone base, the court and the moat (no road)"""
    dx = np.abs(xs - CX)
    dy = np.abs(ys - CY)
    cheb = np.maximum(dx, dy)
    south = (ys > CY) & (dy > MOAT_IN) & (dx <= MOAT_IN)
    h = np.full(xs.shape, COURT)
    # Outside: the moat, its bank, the land beyond
    moat = ((dx <= MOAT_OUT) & (ys >= CY - MOAT_OUT) & (ys <= MOAT_SOUTH[1])
            & ~((dx <= MOAT_IN) & (ys >= CY - MOAT_IN) & (ys <= MOAT_SOUTH[0])))
    outer = np.maximum(dx - MOAT_OUT, np.maximum(CY - MOAT_OUT - ys, ys - MOAT_SOUTH[1]))
    land = COURT + 2 + value_noise(9, 3, 11)
    h = np.where(outer > 0, WATER_Z + (land - WATER_Z) * smoothstep(outer / 18), h)
    h = np.where(moat, WATER_Z, h)
    # The court (south)
    h = np.where(south & (ys <= MOAT_SOUTH[0]), COURT, h)
    bank = south & (ys > MOAT_SOUTH[0] - 10) & (ys <= MOAT_SOUTH[0])
    h = np.where(bank, COURT - (COURT - WATER_Z) * smoothstep((ys - MOAT_SOUTH[0] + 10) / 10), h)
    # The stone base: concave (steep at its top), into the moat or down to the court
    foot = np.where(ys > CY + HALVES[0], COURT, WATER_Z)
    k = np.clip((cheb - HALVES[0]) / BASE, 0, 1)
    base = foot + (LEVELS[0] - foot) * (1 - k) ** 1.6
    h = np.where(cheb <= HALVES[0] + BASE, base, h)
    # The floors, each face a wall (its foot) and a tiled roof up to the edge
    for f in range(1, 4):
        lower, upper = LEVELS[f - 1], LEVELS[f]
        edge = HALVES[f]
        footline = edge + FACE
        wall = lower + WALL_RISE * np.clip((footline - cheb) / 8, 0, 1)
        roof = lower + WALL_RISE + (upper - lower - WALL_RISE) * np.clip(
            (footline - 8 - cheb) / (FACE - 8), 0, 1)
        face = np.where(cheb >= footline - 8, wall, roof)
        h = np.where(cheb <= footline, np.where(cheb <= edge, upper, face), h)
    return h


def floor_of(xs, ys):
    """Which floor (0: the court and outside, 1..4) each point is on (its terrace)"""
    cheb = np.maximum(np.abs(xs - CX), np.abs(ys - CY))
    f = np.zeros(xs.shape, int)
    for k, edge in enumerate(HALVES):
        f = np.where(cheb <= edge, k + 1, f)
    return f


def build():
    tr = track()
    ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    xy, arc, total, hs = tr["xy"], tr["arc"], tr["total"], tr["hs"]
    tree = cKDTree(xy)
    d, idx = tree.query(np.stack([xs.ravel(), ys.ravel()], axis=1))
    d = d.reshape(SIZE, SIZE)
    idx = idx.reshape(SIZE, SIZE)
    nxt = (idx + 1) % len(xy)
    tx = xy[nxt, 0] - xy[idx, 0]
    ty = xy[nxt, 1] - xy[idx, 1]
    tl = np.hypot(tx, ty) + 1e-9
    along = ((xs - xy[idx, 0]) * tx + (ys - xy[idx, 1]) * ty) / tl
    side = ((xs - xy[idx, 0]) * ty - (ys - xy[idx, 1]) * tx) / tl
    position = (arc[idx] + along) % total
    arc_ext = np.concatenate([arc - total, arc, arc + total])
    road_h = np.interp(position, arc_ext, np.concatenate([hs, hs, hs]))
    half = tr["half"][idx]
    kind = tr["kinds"][idx]

    castle = castle_heights(xs, ys)
    edge = half + CURB
    blend = smoothstep((d - edge) / SHOULDER)
    ground = road_h * (1 - blend) + castle * blend
    # The covered parts: their walls up to the ceiling (a building round the road),
    # not over the floor below
    interior = np.isin(kind, INTERIOR)
    near = interior & (d < edge + 56)
    raised = road_h + (CEILING + 1) * smoothstep((d - edge - 12) / 8)
    ground = np.where(near & (castle >= road_h - 3), np.maximum(ground, raised), ground)
    in_cover = interior & (d < edge + 3)
    # The chute: its sides straight down (an embankment of timber) or cut in the roofs
    chute = np.isin(kind, ("chute", "kick")) & (d < edge + SHOULDER)

    return {
        "xs": xs, "ys": ys, "d": d, "idx": idx, "side": side, "half": half, "kind": kind,
        "track": tr, "heights": ground, "castle": castle, "road_h": road_h,
        "edge": edge, "position": position, "near": near, "in_cover": in_cover,
        "chute": chute, "floor": floor_of(xs, ys),
    }


def shade_of(heights):
    gy, gx = np.gradient(heights)
    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    light = (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / norm
    return 0.6 + 0.5 * np.clip(light, 0, 1)


# ---- Painting ----


def roof_tiles(t, n1, base=((84, 94, 120), (92, 102, 128), (100, 110, 136))):
    """Grey-blue tiles in rows along the nearest floor edge, round ridges between"""
    xs, ys = t["xs"], t["ys"]
    dx = np.abs(xs - CX)
    dy = np.abs(ys - CY)
    across = np.where(dx > dy, dx, dy)
    along = np.where(dx > dy, ys, xs)
    tiles = palette_pick(np.clip(n1 * 0.6 + 0.2, 0, 0.999), base)
    rows = (np.floor(across).astype(int) % 5)
    tiles[rows == 0] *= 0.72
    tiles[rows == 1] *= 1.08
    joints = (np.floor(along).astype(int) % 7 == 0)
    tiles[joints] *= 0.86
    return tiles


def paint(t, models, wax, marks):
    xs, ys, d = t["xs"], t["ys"], t["d"]
    half, kind, side = t["half"], t["kind"], t["side"]
    edge = t["edge"]
    castle = t["castle"]
    n1 = chunky(1, 2)
    n2 = chunky(2, 4)
    n3 = value_noise(60, 0.5, 4) + 0.5
    dx = np.abs(xs - CX)
    dy = np.abs(ys - CY)
    cheb = np.maximum(dx, dy)

    # Outside: grass, darker under the trees
    grass = palette_pick(np.clip(n1 * 0.35 + n3 * 0.65, 0, 0.999),
                         [(58, 92, 52), (66, 102, 56), (74, 112, 60), (84, 122, 66)])
    image = grass.copy()
    # The court: raked gravel (ripples round the stones), moss beds
    gravel = palette_pick(np.clip(n1 * 0.5 + n3 * 0.5, 0, 0.999),
                          [(196, 184, 160), (206, 194, 170), (214, 204, 182)])
    ripple = (np.floor((xs * 0.15 + np.sin(ys * 0.07) * 3)).astype(int) % 2 == 0)
    gravel[ripple] *= 0.95
    court = (ys > CY + HALVES[0] + BASE) & (ys < MOAT_SOUTH[0] - 6) & (dx < MOAT_IN)
    image = np.where(court[..., None], gravel, image)
    moss = court & (value_noise(14, 0.5, 21) + n2 * 0.2 > 0.38)
    image[moss] = palette_pick(np.clip(n1[moss], 0, 0.999), [(76, 110, 58), (86, 120, 62)])

    # The floors' terraces seen from above: tiled roofs
    tiles = roof_tiles(t, n1)
    on_castle = cheb <= HALVES[0]
    image = np.where(on_castle[..., None], tiles, image)
    # Ridges along the floors' edges (a white plaster cap, dark tiles)
    for f, e in enumerate(HALVES):
        ridge = on_castle & (np.abs(cheb - (e - 3)) < 2)
        image[ridge] = (60, 64, 80)
        cap = on_castle & (np.abs(cheb - (e - 1)) < 1)
        image[cap] = (226, 222, 212)
    # The faces: a white wall with dark timber (its foot), the roof skirt above
    for f in range(1, 4):
        footline = HALVES[f] + FACE
        wall = (cheb > footline - 8) & (cheb <= footline)
        plaster = np.full((SIZE, SIZE, 3), (232, 226, 214), float)
        post = (np.floor(np.where(dx > dy, ys, xs)).astype(int) % 16 < 2)
        plaster[post] = (52, 40, 34)
        band = np.abs(cheb - (footline - 4)) < 1
        plaster[band] = (52, 40, 34)
        image = np.where(wall[..., None], plaster, image)
    # The stone base (rough blocks, mortar lines), the moat's walls
    blocks = palette_pick(np.clip(n2 * 0.6 + n3 * 0.4, 0, 0.999),
                          [(112, 110, 104), (124, 120, 112), (136, 132, 122), (148, 142, 130)])
    course = np.floor((cheb - HALVES[0]) / 5).astype(int)
    stagger = np.where(course % 2 == 0, 0, 5)
    joint = ((np.floor(np.where(dx > dy, ys, xs) + stagger).astype(int) % 10) == 0) | (
        (cheb - HALVES[0]) % 5 < 1)
    blocks[joint] = (78, 76, 72)
    base = (cheb > HALVES[0]) & (cheb <= HALVES[0] + BASE)
    image = np.where(base[..., None], blocks, image)

    # The road
    pos = t["position"]
    on_road = d < half
    border = (d >= half) & (d < edge)
    # Court: packed sand; ramparts and summit: stone slabs; inside: planks; the
    # chute: roof tiles going down
    sand = palette_pick(np.clip(n1 * 0.3 + n3 * 0.7, 0, 0.999),
                        [(180, 160, 128), (188, 168, 136), (196, 176, 144)])
    slabs = palette_pick(np.clip(n2 * 0.5 + n3 * 0.5, 0, 0.999),
                         [(138, 136, 132), (148, 146, 140), (158, 154, 148)])
    slab_joint = (np.floor(pos).astype(int) % 18 == 0) | (
        (np.floor(side + 100).astype(int) % 15 == 0))
    slabs[slab_joint] *= 0.78
    planks = palette_pick(np.clip(n1 * 0.5 + n3 * 0.5, 0, 0.999),
                          [(128, 86, 52), (140, 96, 58), (150, 104, 64)])
    plank_line = (np.floor(side + 100).astype(int) % 6 == 0)
    planks[plank_line] *= 0.7
    plank_end = (np.floor(pos + np.floor((side + 100) / 6) * 13).astype(int) % 40 == 0)
    planks[plank_end] *= 0.8
    steps = palette_pick(np.clip(n1 * 0.5 + n3 * 0.5, 0, 0.999),
                         [(122, 82, 50), (134, 92, 56)])
    steps[(np.floor(pos).astype(int) % 6) == 0] *= 0.62
    chute_tiles = palette_pick(np.clip(n1 * 0.5 + 0.25, 0, 0.999),
                               [(76, 86, 114), (86, 96, 124), (96, 106, 134)])
    chute_tiles[(np.floor(side + 100).astype(int) % 7) == 0] *= 0.7
    chute_tiles[(np.floor(pos).astype(int) % 5) == 0] *= 1.12
    surface = sand
    surface = np.where(np.isin(kind, ("rampart", "wall3", "summit", "gate"))[..., None], slabs, surface)
    surface = np.where((kind == "corridor")[..., None], planks, surface)
    surface = np.where((kind == "stair")[..., None], steps, surface)
    surface = np.where(np.isin(kind, ("chute", "kick"))[..., None], chute_tiles, surface)
    image = np.where(on_road[..., None], surface, image)
    # The waxed floor: lighter, glossy streaks
    gloss = palette_pick(np.clip(n3, 0, 0.999), [(176, 128, 80), (190, 140, 88), (204, 152, 96)])
    gloss[(np.abs(((xs * 0.5 + ys * 0.8) % 11) - 5.5) < 0.7)] = (236, 206, 160)
    gloss[plank_line] *= 0.75
    image = np.where(wax[..., None], gloss, image)
    # Curbs: red lacquer and black on the turns and the chute, dark timber elsewhere
    stripe = (pos // 10).astype(int) % 2 == 0
    image[border] = np.array((70, 52, 40)) * (0.9 + 0.2 * n1[border, None])
    curbed = border & np.isin(kind, ("chute", "kick", "summit", "gate", "court"))
    image[curbed & stripe] = (186, 40, 36)
    image[curbed & ~stripe] = (34, 30, 30)

    # Trap marks on the floor (blade slots, hatch frames, scorch)
    for kind_, mask in marks.items():
        if kind_ == "slot":
            image[mask] = (30, 22, 20)
        elif kind_ == "slot-warn":
            image[mask] = (176, 42, 34)
        elif kind_ == "frame":
            image[mask] = (52, 50, 54)
        elif kind_ == "scorch":
            image[mask] = image[mask] * 0.55
        elif kind_ == "aim":
            image[mask] = image[mask] * 0.75 + np.array((90, 20, 20)) * 0.25

    # The start line
    tr = t["track"]
    start = tr["start_index"]
    xy = tr["xy"]
    sx, sy = xy[start]
    ddx, ddy = xy[(start + 1) % len(xy)] - xy[start]
    dl = math.hypot(ddx, ddy)
    ux, uy = ddx / dl, ddy / dl
    a_ = (xs - sx) * ux + (ys - sy) * uy
    c_ = (xs - sx) * -uy + (ys - sy) * ux
    line = (np.abs(a_ - 14) < 7) & (np.abs(c_) < half)
    checker = ((np.floor(c_ / 5) + np.floor((a_ - 14) / 5)) % 2) == 0
    image[line & checker] = (240, 236, 228)
    image[line & ~checker] = (26, 24, 30)

    # Blob shadows under the props
    shadow = np.ones((SIZE, SIZE))
    for m in models:
        radius = {"castle-sakura": 12, "castle-pine": 10, "castle-toro": 4, "castle-keep": 56,
                  "rock": 5}.get(m["type"])
        if not radius:
            continue
        radius *= m.get("scale", 1)
        x0, x1 = int(max(0, m["x"] - radius - 4)), int(min(SIZE, m["x"] + radius + 5))
        y0, y1 = int(max(0, m["y"] - radius - 4)), int(min(SIZE, m["y"] + radius + 5))
        sub = np.hypot(xs[y0:y1, x0:x1] - m["x"] - 3, (ys[y0:y1, x0:x1] - m["y"] + 2) * 1.3)
        shadow[y0:y1, x0:x1] = np.minimum(shadow[y0:y1, x0:x1], np.where(sub < radius, 0.8, 1))
    # Fallen petals under the cherry trees
    petals = (chunky(13, 1) > 0.985) & (value_noise(20, 0.5, 13) > 0.1) & court & (d > edge)
    image[petals] = (240, 176, 196)

    # Lit by the low sun (warm), the shadows
    shade = shade_of(t["heights"]) * shadow
    image = image * shade[..., None]
    image *= np.array([1.04, 0.98, 0.94])

    # The moat: its exact colors (the engine finds them), not shaded
    image = np.clip(np.round(image), 0, 255)
    flat = image.reshape(-1, 3)
    for color in WATER:
        same = np.all(flat == color, axis=1)
        flat[same, 2] = color[2] - 1
    image = flat.reshape(SIZE, SIZE, 3)
    ripple = np.clip(chunky(7, 3) * 0.5 + n3 * 0.5, 0, 0.999)
    image = np.where(t["water"][..., None], palette_pick(ripple, WATER), image)
    return image.astype(np.uint8)


# ---- Decor ----


def place(count, ok, apart, tries=40000, seed=0, box=(20, 20, SIZE - 20, SIZE - 20)):
    g = random.Random(seed)
    spots = []
    for _ in range(tries):
        if len(spots) >= count:
            break
        x, y = g.uniform(box[0], box[2]), g.uniform(box[1], box[3])
        if not ok(x, y):
            continue
        if any(math.hypot(x - a, y - b) < apart for a, b in spots):
            continue
        spots.append((round(x), round(y)))
    return spots


def offset(xy, i, dist):
    """The point `dist` left of the track's sample i (map pixels; < 0: right)"""
    x, y = xy[i]
    dx, dy = xy[(i + 1) % len(xy)] - xy[i]
    dl = math.hypot(dx, dy) or 1
    return x + dy / dl * dist, y - dx / dl * dist


def runs_of(tr, names):
    """The samples of these kinds, in lap order (one run)"""
    xy, kinds, arc = tr["xy"], tr["kinds"], tr["arc"]
    ids = [i for i in range(len(xy)) if kinds[i] in names]
    base = arc[ids[0]]
    ids.sort(key=lambda i: (arc[i] - base) % tr["total"])
    return ids


def at_arc(tr, s):
    return int(np.searchsorted(tr["arc"], s % tr["total"])) % len(tr["xy"])


def square(e):
    """A floor's outline (map points, closed)"""
    return [(CX - e, CY - e), (CX + e, CY - e), (CX + e, CY + e), (CX - e, CY + e), (CX - e, CY - e)]


def cut(points, keep, step=6):
    """The polyline resampled, split where `keep` is false"""
    out = []
    run = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        for k in range(n):
            p = (x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)
            if keep(*p):
                run.append([round(p[0], 1), round(p[1], 1)])
            else:
                if len(run) > 1:
                    out.append(run)
                run = []
    p = points[-1]
    if keep(*p):
        run.append([round(p[0], 1), round(p[1], 1)])
    if len(run) > 1:
        out.append(run)
    return out


def corners_of(run, step=6):
    """Simplified: keep the ends and the corners of a resampled straight-sided run"""
    if len(run) <= 2:
        return run
    keep = [run[0]]
    for a, b, c in zip(run, run[1:], run[2:]):
        u = (b[0] - a[0], b[1] - a[1])
        v = (c[0] - b[0], c[1] - b[1])
        if abs(u[0] * v[1] - u[1] * v[0]) > 1e-6:
            keep.append(b)
    keep.append(run[-1])
    return keep


def decor(t):
    d, half = t["d"], t["half"]
    tr = t["track"]
    xy, kinds, arc, hs = tr["xy"], tr["kinds"], tr["arc"], tr["hs"]

    def at(a, x, y):
        return a[int(min(SIZE - 1, max(0, y))), int(min(SIZE - 1, max(0, x)))]

    def clear(x, y, margin):
        return at(d, x, y) > at(half, x, y) + CURB + margin

    models = []
    taken = []

    def free(x, y, apart):
        return all(math.hypot(x - a, y - b) > apart for a, b in taken)

    # The floors' faces: white walls and their roof skirts (turned-up corners), cut
    # where the road goes through
    for f in range(1, 4):
        footline = HALVES[f] + FACE
        for run in cut(square(footline), lambda x, y: clear(x, y, 4)):
            pts = corners_of(run)
            models.append({"type": "castle-face", "x": CX, "y": CY, "points": pts,
                           "tops": [LEVELS[f - 1], LEVELS[f - 1] + WALL_RISE]})
    # The first floor's parapet: east (gaps over the moat), round the rest
    para = HALVES[0] - 4
    gaps = []
    for gy in GAPS:
        gaps.append((CX + para, gy))

    def parapet_ok(x, y):
        if not clear(x, y, 2):
            return False
        return all(math.hypot(x - gx, y - gy) > 22 for gx, gy in gaps)

    for run in cut(square(para), parapet_ok):
        models.append({"type": "castle-parapet", "x": CX, "y": CY, "points": corners_of(run)})
    # The upper floors' parapets (along their edges, on the ramparts' outer side)
    for f in (2, 3):
        e = HALVES[f] - 3
        for run in cut(square(e), lambda x, y: clear(x, y, 2)):
            models.append({"type": "castle-parapet", "x": CX, "y": CY, "points": corners_of(run),
                           "scale": 0.8})

    # The covered parts: one gallery per run (the stairs and the corridor)
    lamps = []
    ids = runs_of(tr, INTERIOR)
    pts = [xy[i] for i in ids[::6]] + [xy[ids[-1]]]
    w = float(np.mean([at(half, x, y) for x, y in pts]))
    models.append({"type": "castle-gallery", "x": round(pts[0][0], 1), "y": round(pts[0][1], 1),
                   "points": [[round(x, 1), round(y, 1)] for x, y in pts],
                   "scale": round((w + CURB + 2) / 44, 3), "tops": [CEILING]})
    for k, i in enumerate(ids[8:-8:20]):
        p = offset(xy, i, (1 if k % 2 else -1) * (at(half, *xy[i]) + 2.5))
        lamps.append((round(p[0]), round(p[1])))

    # The gates: the court's (up the base), the summit's
    for name, s_off in (("gate", 30), ("summit", 0)):
        ids_ = runs_of(tr, (name,))
        i = ids_[0] if name == "summit" else ids_[len(ids_) // 2]
        w_ = at(half, *xy[i]) + CURB + 4
        a = offset(xy, i, w_)
        b = offset(xy, i, -w_)
        models.append({"type": "castle-gate", "x": round(a[0], 1), "y": round(a[1], 1),
                       "points": [[round(b[0], 1), round(b[1], 1)]]})
        taken += [a, b]
    # The start: a banner across the road at the finish line
    finish = tr["finish_index"]
    w_ = at(half, *xy[finish]) + 10
    a = offset(xy, finish, w_)
    b = offset(xy, finish, -w_)
    models.append({"type": "frost-arch", "x": round(a[0], 1), "y": round(a[1], 1),
                   "points": [[round(b[0], 1), round(b[1], 1)]]})
    taken += [a, b]

    # The keep's pavilion on the summit, lanterns round the loop
    models.append({"type": "castle-keep", "x": CX, "y": CY, "scale": 1})
    taken.append((CX, CY))
    for i in runs_of(tr, ("summit",))[10::24]:
        for sgn in (-1, 1):
            p = offset(xy, i, sgn * (at(half, *xy[i]) + 6))
            if math.hypot(p[0] - CX, p[1] - CY) < 70 or max(abs(p[0] - CX), abs(p[1] - CY)) > HALVES[3] - 4:
                continue
            lamps.append((round(p[0]), round(p[1])))

    # The chute's rails (red lacquer), both sides
    cid = runs_of(tr, ("chute", "kick"))
    for sgn in (-1, 1):
        rail = []
        for i in cid[2:-2:5]:
            p = offset(xy, i, sgn * (at(half, *xy[i]) + CURB + 1.5))
            rail.append([round(p[0], 1), round(p[1], 1)])
        models.append({"type": "castle-rail", "x": rail[0][0], "y": rail[0][1], "points": rail,
                       "tops": [round(float(hs[i]), 1) for i in cid[2:-2:5]]})

    # Lanterns: along the east rampart (inner side), the court, the west rampart
    for name, every, lateral, out in (("rampart", 40, 1, 3), ("wall3", 30, -1, 3),
                                      ("court", 50, 0, COURT_LANTERN_OUT)):
        for k, i in enumerate(runs_of(tr, (name,))[6::every]):
            sgn = lateral or (1 if k % 2 else -1)
            p = offset(xy, i, sgn * (at(half, *xy[i]) + CURB + out))
            if free(*p, 10):
                lamps.append((round(p[0]), round(p[1])))
                taken.append(p)

    # Nobori banners on the ramparts' outer side, the court
    colors = ["#c8322c", "#f0e8d8", "#2a2a3a"]
    for k, i in enumerate(runs_of(tr, ("rampart",))[20::46]):
        p = offset(xy, i, -(at(half, *xy[i]) + CURB + 4))
        if free(*p, 12):
            models.append({"type": "castle-nobori", "x": round(p[0]), "y": round(p[1]),
                           "color": colors[k % len(colors)]})
            taken.append(p)

    # The court: cherry trees, stone lanterns, a few rocks; pines outside the moat
    court_box = (CX - MOAT_IN + 20, CY + HALVES[0] + BASE + 14, CX + MOAT_IN - 20, MOAT_SOUTH[0] - 14)

    def court_ok(x, y):
        return clear(x, y, 14) and free(x, y, 26)

    for x, y in place(26, court_ok, 46, seed=3, box=court_box):
        models.append({"type": "castle-sakura", "x": x, "y": y,
                       "scale": round(rng.uniform(0.9, 1.3), 2)})
        taken.append((x, y))
    for x, y in place(10, lambda x, y: clear(x, y, 8) and free(x, y, 20), 60, seed=4, box=court_box):
        models.append({"type": "castle-toro", "x": x, "y": y})
        taken.append((x, y))
    for x, y in place(14, lambda x, y: clear(x, y, 8) and free(x, y, 16), 50, seed=5, box=court_box):
        models.append({"type": "rock", "x": x, "y": y, "scale": round(rng.uniform(0.6, 1.1), 2),
                       "color": "#6e6a66"})
        taken.append((x, y))

    def outside_ok(x, y):
        dx, dy = abs(x - CX), abs(y - CY)
        beyond = dx > MOAT_OUT + 22 or y < CY - MOAT_OUT - 22 or y > MOAT_SOUTH[1] + 22
        return beyond and free(x, y, 20)

    for x, y in place(110, outside_ok, 36, seed=6, box=(14, 14, SIZE - 14, SIZE - 14)):
        kind_ = "castle-pine" if rng.random() < 0.7 else "castle-sakura"
        models.append({"type": kind_, "x": x, "y": y, "scale": round(rng.uniform(1.0, 1.6), 2)})
        taken.append((x, y))
    return models, {"lantern": lamps}


# ---- Traps ----


def traps_and_marks(t):
    """The traps (the engine's `traps`), the marks they leave on the floor, the waxed
    floor's mask"""
    tr = t["track"]
    xy, kinds, arc = tr["xy"], tr["kinds"], tr["arc"]
    xs, ys = t["xs"], t["ys"]
    half = tr["half"]
    traps = []
    marks = {k: np.zeros((SIZE, SIZE), bool) for k in ("slot", "slot-warn", "frame", "scorch", "aim")}

    def normal(i):
        dx, dy = xy[(i + 2) % len(xy)] - xy[i - 2]
        dl = math.hypot(dx, dy) or 1
        return dx / dl, dy / dl, -dy / dl, dx / dl

    def first(name):
        return arc[runs_of(tr, (name,))[0]]

    # The east rampart: stone lanterns breathing fire across half the road (the inner
    # side, the outer side, in turn), shuriken launchers in the inner wall
    s0 = first("rampart")
    for k, (ds, sgn, phase) in enumerate(((150, 1, 0), (300, -1, 900), (450, 1, 1800))):
        i = at_arc(tr, s0 + ds)
        ux, uy, nx, ny = normal(i)
        w = half[i]
        # (left of the way: + normal; the inner side is on the left going north)
        lx, ly = xy[i][0] + nx * sgn * (w + CURB + 2), xy[i][1] + ny * sgn * (w + CURB + 2)
        tx, ty = xy[i][0] - nx * sgn * 4, xy[i][1] - ny * sgn * 4
        traps.append({"type": "flame", "x": round(lx, 1), "y": round(ly, 1),
                      "to": [round(tx, 1), round(ty, 1)], "width": 12,
                      "period": 2700, "on": 1000, "phase": phase})
        marks["scorch"] |= seg_mask(xs, ys, (lx, ly), (tx, ty), 6) & (t["d"] < t["half"])
    for ds, phase in ((560, 0), (700, 1200)):
        i = at_arc(tr, s0 + ds)
        ux, uy, nx, ny = normal(i)
        w = half[i]
        a = (xy[i][0] + nx * (w + CURB + 3), xy[i][1] + ny * (w + CURB + 3))
        b = (xy[i][0] - nx * (w + CURB + 4), xy[i][1] - ny * (w + CURB + 4))
        traps.append({"type": "shuriken", "a": [round(a[0], 1), round(a[1], 1)],
                      "b": [round(b[0], 1), round(b[1], 1)], "period": 2400, "phase": phase,
                      "count": 3, "gap": 260})
        marks["aim"] |= seg_mask(xs, ys, a, b, 1.2) & (np.floor(t["position"]).astype(int) % 4 < 2)

    # The north corridor: three blades swinging across it (a wave), two trapdoors (one
    # side, then the other), the waxed floor
    s1 = first("corridor")
    for ds, phase in ((70, 0), (130, 730), (190, 1460)):
        i = at_arc(tr, s1 + ds)
        ux, uy, nx, ny = normal(i)
        w = half[i]
        traps.append({"type": "pendulum", "x": round(xy[i][0], 1), "y": round(xy[i][1], 1),
                      "angle": round(math.degrees(math.atan2(ny, nx)), 1), "reach": round(w - 4, 1),
                      "period": 2200, "phase": phase})
        p0 = (xy[i][0] + nx * (w - 2), xy[i][1] + ny * (w - 2))
        p1 = (xy[i][0] - nx * (w - 2), xy[i][1] - ny * (w - 2))
        marks["slot"] |= seg_mask(xs, ys, p0, p1, 1.6)
        marks["slot-warn"] |= seg_mask(xs, ys, (p0[0] - ux * 5, p0[1] - uy * 5),
                                       (p1[0] - ux * 5, p1[1] - uy * 5), 0.9) & (
            np.floor(xs + ys).astype(int) % 6 < 3)
    for ds, sgn, phase in ((290, 1, 0), (350, -1, 1500)):
        i = at_arc(tr, s1 + ds)
        ux, uy, nx, ny = normal(i)
        w = half[i]
        cx_, cy_ = xy[i][0] + nx * sgn * w * 0.48, xy[i][1] + ny * sgn * w * 0.48
        # (axis-aligned: the corridor runs west)
        width, depth = 30, round(w * 0.95)
        ex = xy[at_arc(tr, s1 + ds + 34)]
        traps.append({"type": "trapdoor", "x": round(cx_, 1), "y": round(cy_, 1),
                      "width": width, "depth": depth, "period": 3000, "open": 1200,
                      "phase": phase, "exit": [round(ex[0], 1), round(ex[1], 1)]})
        frame = (np.abs(xs - cx_) < width / 2 + 2) & (np.abs(ys - cy_) < depth / 2 + 2) & ~(
            (np.abs(xs - cx_) < width / 2) & (np.abs(ys - cy_) < depth / 2))
        marks["frame"] |= frame
    s_wax = s1 + 420
    wax = np.zeros((SIZE, SIZE), bool)
    pos = t["position"]
    in_wax = ((pos - s_wax) % tr["total"] < 110) & (t["d"] < t["half"]) & (t["kind"] == "corridor")
    wax |= in_wax

    # The west rampart: a launcher in the top floor's wall
    s3 = first("wall3")
    i = at_arc(tr, s3 + 40)
    ux, uy, nx, ny = normal(i)
    w = half[i]
    a = (xy[i][0] + nx * (w + CURB + 3), xy[i][1] + ny * (w + CURB + 3))
    b = (xy[i][0] - nx * (w + CURB + 4), xy[i][1] - ny * (w + CURB + 4))
    traps.append({"type": "shuriken", "a": [round(a[0], 1), round(a[1], 1)],
                  "b": [round(b[0], 1), round(b[1], 1)], "period": 2200, "phase": 500,
                  "count": 2, "gap": 300})
    marks["aim"] |= seg_mask(xs, ys, a, b, 1.2) & (np.floor(t["position"]).astype(int) % 4 < 2)

    # The summit: a lantern by the keep, on the loop's east side
    ids = runs_of(tr, ("summit",))
    i = ids[int(len(ids) * 0.55)]
    ux, uy, nx, ny = normal(i)
    w = half[i]
    # (the keep is on the right going round clockwise)
    lx, ly = xy[i][0] - nx * (w + CURB + 2), xy[i][1] - ny * (w + CURB + 2)
    tx, ty = xy[i][0] + nx * 4, xy[i][1] + ny * 4
    traps.append({"type": "flame", "x": round(lx, 1), "y": round(ly, 1),
                  "to": [round(tx, 1), round(ty, 1)], "width": 12,
                  "period": 3000, "on": 1100, "phase": 400})
    marks["scorch"] |= seg_mask(xs, ys, (lx, ly), (tx, ty), 6) & (t["d"] < t["half"])
    return traps, marks, wax


def seg_mask(xs, ys, a, b, r):
    ax, ay = a
    bx, by = b
    x0, x1 = int(max(0, min(ax, bx) - r - 2)), int(min(SIZE, max(ax, bx) + r + 3))
    y0, y1 = int(max(0, min(ay, by) - r - 2)), int(min(SIZE, max(ay, by) + r + 3))
    mask = np.zeros((SIZE, SIZE), bool)
    sx = xs[y0:y1, x0:x1]
    sy = ys[y0:y1, x0:x1]
    ex, ey = bx - ax, by - ay
    l2 = ex * ex + ey * ey or 1
    u = np.clip(((sx - ax) * ex + (sy - ay) * ey) / l2, 0, 1)
    mask[y0:y1, x0:x1] = np.hypot(sx - ax - u * ex, sy - ay - u * ey) < r
    return mask


# ---- Grounds ----


def grounds_image(t, models, sprites, wax, traps):
    d, half = t["d"], t["half"]
    edge = t["edge"]
    xs, ys = t["xs"], t["ys"]
    red = np.zeros((SIZE, SIZE), np.uint8)
    green = np.full((SIZE, SIZE), 255, np.uint8)
    dx = np.abs(xs - CX)
    # The court off the road: gravel (slow)
    court = (ys > CY + HALVES[0] + BASE - 2) & (ys < MOAT_SOUTH[0] + 4) & (dx < MOAT_IN + 4)
    red[court] = COURT_SPEED
    green[court] = COURT_GRIP
    # The east rampart's gaps: the edge and the base, down into the moat
    for gy in GAPS:
        gap = (np.abs(ys - gy) < 20) & (xs > CX + HALVES[0] - 30) & (xs < CX + MOAT_OUT)
        red[gap] = 255
    road = d < edge
    red[road] = 255
    green[wax] = WAX_GRIP
    red[t["water"]] = 0
    # Props: their feet are walls
    feet = {"castle-sakura": 4, "castle-pine": 4, "castle-toro": 4, "rock": 4,
            "castle-nobori": 1.5, "castle-keep": 50}
    for m in models:
        if m["type"] in ("castle-parapet",):
            pts = m["points"]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                n = max(1, int(math.hypot(x1 - x0, y1 - y0)))
                for k in range(n + 1):
                    x = int(x0 + (x1 - x0) * k / n)
                    y = int(y0 + (y1 - y0) * k / n)
                    red[max(0, y - 2):y + 3, max(0, x - 2):x + 3] = 0
            continue
        if m["type"] in ("castle-gate", "frost-arch"):
            for x, y in [(m["x"], m["y"])] + [tuple(p) for p in m["points"]]:
                stamp(red, x, y, 3)
            continue
        radius = feet.get(m["type"])
        if radius:
            if m["type"] == "castle-keep":
                x0, y0 = int(CX - 48), int(CY - 48)
                red[y0:y0 + 96, x0:x0 + 96] = 0
            else:
                stamp(red, m["x"], m["y"], radius * m.get("scale", 1))
    for spots in sprites.values():
        for x, y in spots:
            stamp(red, x, y, 1.5)
    for trap in traps:
        if trap["type"] == "flame":
            stamp(red, trap["x"], trap["y"], 3.5)
    red[:6, :] = 0
    red[-6:, :] = 0
    red[:, :6] = 0
    red[:, -6:] = 0
    # The road always open
    keep = road & ~t["water"]
    red[keep] = 255
    return np.stack([red, green, np.zeros_like(red)], axis=-1)


def stamp(g, x, y, radius):
    x0, x1 = int(max(0, x - radius)), int(min(SIZE, x + radius + 1))
    y0, y1 = int(max(0, y - radius)), int(min(SIZE, y + radius + 1))
    yy, xx = np.mgrid[y0:y1, x0:x1]
    g[y0:y1, x0:x1][np.hypot(xx - x, yy - y) <= radius] = 0


def shelters(t):
    mask = t["in_cover"]
    cell = 16
    n = SIZE // cell
    cells = mask[: n * cell, : n * cell].reshape(n, cell, n, cell).any(axis=(1, 3))
    runs = {}
    for j in range(n):
        i = 0
        while i < n:
            if not cells[j, i]:
                i += 1
                continue
            k = i
            while k < n and cells[j, k]:
                k += 1
            runs.setdefault((i, k), []).append(j)
            i = k
    rects = []
    for (i, k), rows in runs.items():
        rows.sort()
        top = rows[0]
        prev = top
        for j in rows[1:] + [None]:
            if j is not None and j == prev + 1:
                prev = j
                continue
            rects.append([i * cell, top * cell, (k - i) * cell, (prev - top + 1) * cell])
            if j is not None:
                top = prev = j
    return rects


# ---- Checkpoints, start ----


def heading(dx, dy):
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def across(xy, i, length):
    x, y = xy[i]
    dx, dy = xy[(i + 1) % len(xy)] - xy[i]
    dl = math.hypot(dx, dy) or 1
    nx, ny = -dy / dl, dx / dl
    return {"a": {"x": round(x - nx * length), "y": round(y - ny * length)},
            "b": {"x": round(x + nx * length), "y": round(y + ny * length)}}


def checkpoints(t):
    tr = t["track"]
    xy, arc, total = tr["xy"], tr["arc"], tr["total"]
    s0 = arc[tr["start_index"]]
    out = []
    step = 220
    k = 1
    while k * step < total - 120:
        i = int(np.searchsorted(arc, (s0 + k * step) % total)) % len(xy)
        k += 1
        x, y = xy[i]
        w = t["half"][int(y), int(x)]
        out.append(across(xy, i, w + 16))
    out.append(across(xy, tr["finish_index"], 40 + 22))
    return out


# ---- Images: the sky, the lantern ----


def sky_image():
    """Dusk: indigo above, a band of orange at the horizon (2/3 down), far blue
    mountains, a pale moon, pixel art"""
    w, h = 400, 224
    img = np.zeros((h, w, 3), float)
    stops = [(0, (34, 30, 74)), (70, (92, 62, 120)), (118, (214, 112, 96)), (150, (250, 178, 108))]
    for y in range(h):
        for (y0, c0), (y1, c1) in zip(stops, stops[1:]):
            if y0 <= y <= y1:
                k = (y - y0) / (y1 - y0)
                img[y] = np.array(c0) * (1 - k) + np.array(c1) * k
        if y > 150:
            img[y] = stops[-1][1]
    g = np.random.default_rng(9)
    # A few faint stars up high
    stars = (g.random((h, w)) > 0.9975)
    stars[60:] = False
    img[stars] = img[stars] * 0.5 + np.array((200, 196, 230)) * 0.5
    # The moon
    yy, xx = np.mgrid[0:h, 0:w]
    moon = np.hypot(xx - 300, yy - 40) < 9
    img[moon] = (250, 240, 214)
    img[moon & (np.hypot(xx - 304, yy - 37) < 8)] = (236, 224, 196)
    # Clouds: long thin bands, lit from below
    for cy, x0, length, color in ((96, 30, 120, (236, 150, 120)), (104, 220, 140, (226, 136, 116)),
                                  (84, 120, 80, (180, 110, 130))):
        for x in range(x0, min(w, x0 + length)):
            th = 2 + int(2 * math.sin((x - x0) / length * math.pi))
            img[cy:cy + th, x] = color
    xs = np.arange(w)

    def ridge(base, amp, cells, seed):
        r = np.random.default_rng(seed).random(cells + 3)
        line = np.interp(xs, np.linspace(0, w, cells + 3), r)
        return base - amp * line

    for base, amp, cells, seed, color in [
        (150, 46, 7, 1, (116, 84, 132)),
        (152, 30, 12, 2, (84, 62, 108)),
        (154, 16, 20, 3, (56, 44, 80)),
    ]:
        line = ridge(base, amp, cells, seed)
        for x in range(w):
            img[int(line[x]):, x] = color
    img[150:] = (50, 40, 70)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def lantern_image():
    """A red paper lantern on a short dark post: 8 x 16, lit"""
    img = np.zeros((16, 8, 4), np.uint8)
    img[9:16, 3:5] = (44, 34, 30, 255)
    img[1:9, 1:7] = (220, 60, 40, 255)
    img[2:8, 2:6] = (255, 130, 70, 255)
    img[3:7, 3:5] = (255, 210, 140, 255)
    img[1, 1:7] = (30, 24, 24, 255)
    img[8, 1:7] = (30, 24, 24, 255)
    img[4, 1:7] = (180, 40, 30, 255)
    img[0, 3:5] = (30, 24, 24, 255)
    return Image.fromarray(img)


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    tr = t["track"]
    xy, arc = tr["xy"], tr["arc"]
    # The start: in the court, going east; the finish line just ahead
    start = int(np.argmin(np.hypot(xy[:, 0] - START[0], xy[:, 1] - START[1])))
    tr["start_index"] = start
    tr["finish_index"] = int(np.searchsorted(arc, (arc[start] + 70) % tr["total"])) % len(xy)
    t["water"] = (t["heights"] <= WATER_Z + 0.5) & (t["d"] > t["edge"])
    models, sprites = decor(t)
    traps, marks, wax = traps_and_marks(t)
    image = paint(t, models, wax, marks)
    grounds = grounds_image(t, models, sprites, wax, traps)

    level = 128 + t["heights"] / HEIGHT_SCALE * 127
    level = np.clip(level, 0, 255.99)
    red = np.floor(level)
    green = np.clip(np.round((level - red) * 256), 0, 255)
    hm = np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(hm).save(maps / f"{CID}-heights.png", optimize=True)
    sky_image().save(maps / f"{CID}-background.png", optimize=True)
    lantern_image().save(ROOT / f"img/sprites/{CID}-lantern.png", optimize=True)
    if preview:
        Image.fromarray(image).resize((768, 768), Image.LANCZOS).save(preview)

    sx, sy = xy[start]
    dx, dy = xy[(start + 3) % len(xy)] - xy[start]
    data = {
        "id": CID,
        "name": "Dédale Ninja",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#221e4a",
        "backgroundBottom": "#fab26c",
        "bgColor": "#5c3e78",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": round(sx), "y": round(sy)},
        "direction": round(heading(dx, dy)),
        "mapGrounds": [],
        "three": {},
        "checkpoints": checkpoints(t),
        "items": [],
        "sprites": {
            "lantern": {
                "texfile": f"assets/img/sprites/{CID}-lantern.png", "width": 5, "height": 10,
                "autorotate": True,
                "positions": [{"x": x, "y": y} for x, y in sprites["lantern"]],
            },
        },
        "buildings": [],
        "gripMap": True,
        "water": {
            "colors": ["#%02x%02x%02x" % c for c in WATER],
            "tolerance": 0,
            "respawnDelay": 2200,
        },
        "lighting": {
            "ambient": 0.92,
            "ambientColor": "#ffe2cc",
            "shelterAmbient": 0.4,
            "minKartLight": 0.45,
            "skyLight": 1,
            "lights": [{"sprite": "lantern", "color": "#ffa860", "radius": 44, "intensity": 1.0,
                        "headX": 0, "headZ": 6, "glow": 5, "glowColor": "#904020"}],
        },
        "shelters": shelters(t),
        "heightmap": f"assets/img/maps/{CID}-heights.png",
        "heightScale": HEIGHT_SCALE,
        "heightPrecise": True,
        "terrainCell": FACET,
        "models": models,
        "traps": traps,
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":"),
                                                           ensure_ascii=False))
    kinds = tr["kinds"]
    hs = tr["hs"]
    seglen = np.hypot(*(xy - np.roll(xy, 1, axis=0)).T)
    dh = hs - np.roll(hs, 1)
    up = float(np.sum(seglen[dh > 0.02]))
    down = float(np.sum(seglen[dh < -0.02]))
    covered = float(np.sum(seglen[np.isin(kinds, INTERIOR)]))
    print(f"{CID}: lap {tr['total']:.0f} px, heights {hs.min():.0f}..{hs.max():.0f}, "
          f"up {up:.0f} px, down {down:.0f} px, covered {covered:.0f} px, {len(models)} props, "
          f"{len(traps)} traps, {len(sprites['lantern'])} lanterns, "
          f"{len(data['checkpoints'])} checkpoints, {len(data['shelters'])} shelters")


if __name__ == "__main__":
    main()
