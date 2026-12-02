"""Jungle Volcanique: a circuit in relief, Nintendo 64 style (low-poly ground, flat
pixel-art sprites and low-poly props). The road leaves the jungle, climbs around a real
volcano, runs along its crater's rim (the lava down inside) and jumps off it, back down
a lava ridge into the jungle.

Writes the map (its faces shaded: the relief shows), the grounds, a precise heightmap
(red: grey level, green: 1/256), the background, the sprites and the JSON (low-poly
props, the volcano: its lava lake, smoke and eruptions).

usage: <python with numpy, scipy, pillow> tools/volcano_jungle_map.py [--preview out.png]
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
ASSETS = Path(__file__).resolve().parent / "circuits/assets/volcano"
CID = "volcano-jungle"

SIZE = 1792
#: The volcano's middle (map pixels)
C = (1060.0, 760.0)
HALF = 46
CURB = 6
SHOULDER = 34
#: Low-poly ground: the faces' size (map pixels)
FACET = 16
#: World units for 127 grey levels
HEIGHT_SCALE = 170.0
LAVA_HEIGHT = 97.0
CONE_BASE = 540.0
#: The sun (as the props': from the south-west, high), world axes (y up = map north)
SUN = np.array([-0.45, -0.55, 0.7])
SUN = SUN / np.linalg.norm(SUN)

WATER = [(38, 104, 186), (56, 132, 206), (84, 162, 222)]
LAVA = [(255, 146, 34), (232, 92, 18), (186, 48, 12)]

rng = random.Random(64)
nrng = np.random.default_rng(64)


# ---- Noise ----


def value_noise(cells, amplitude=1.0, seed=0):
    """Smooth noise over the map: `cells` random values per side, cubic in between"""
    g = np.random.default_rng(seed).random((cells + 3, cells + 3))
    big = ndimage.zoom(g, (SIZE + 3 * SIZE / cells) / (cells + 3), order=3)
    return (big[:SIZE, :SIZE] - 0.5) * 2 * amplitude


def chunky(seed, block=2):
    """Pixel noise in blocks (pixel art), 0..1"""
    cells = -(-SIZE // block)
    small = np.random.default_rng(seed).random((cells, cells))
    return np.kron(small, np.ones((block, block)))[:SIZE, :SIZE]


# ---- The track ----


def polar(theta, r):
    t = math.radians(theta)
    return (C[0] + math.cos(t) * r, C[1] + math.sin(t) * r)


def control_points():
    """(x, y, height or None: the jungle's own ground, kind)"""
    pts = []
    # The jungle, from the foot of the ridge to the volcano (west, then north)
    for x, y in [
        (330, 1262), (268, 1430), (170, 1560), (86, 1470), (80, 1250), (96, 1020),
        (180, 830), (150, 640), (118, 460), (200, 300), (370, 210), (580, 196),
        (760, 236),
    ]:
        pts.append((x, y, None, "jungle"))
    # Around the volcano, clockwise, climbing: 200 degrees
    steps = 10
    for i in range(steps + 1):
        u = i / steps
        theta = 250 + 200 * u
        r = 488 - 272 * u
        x, y = polar(theta, r)
        pts.append((x, y, 4 + 106 * u, "climb"))
    # Along the crater's rim (the lava on the right)
    for theta, r, h in [(466, 210, 111.5), (480, 206, 112.5), (492, 208, 113.5)]:
        x, y = polar(theta, r)
        pts.append((x, y, h, "rim"))
    # The kicker, then down the lava ridge
    for theta, r, h in [
        (138, 238, 115.5), (139, 268, 113), (141, 330, 94), (138, 410, 75),
        (142, 490, 55), (143, 530, 50), (145, 580, 38), (148, 650, 20), (150, 720, 8),
        (152, 778, 3),
    ]:
        x, y = polar(theta, r)
        pts.append((x, y, h, "descent"))
    return pts


def catmull(points, step=3.0):
    """Closed Catmull-Rom spline: samples (x, y), their control segment"""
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


def smooth(values, window, closed=True):
    if window <= 1:
        return values
    kernel = np.ones(window) / window
    if closed:
        padded = np.concatenate([values[-window:], values, values[:window]])
        return np.convolve(padded, kernel, mode="same")[window:-window]
    return np.convolve(values, kernel, mode="same")


# ---- Terrain ----


def cone_profile(r):
    """The volcano's height by the distance to its middle (the road's climb fits it)"""
    h = np.zeros_like(r)
    # Its flank: as the road climbs (r 488 -> 216: 4 -> 110), wider at its foot
    flank = (r >= 216) & (r < CONE_BASE)
    u = np.clip((488 - r[flank]) / 272, -0.25, 1)
    h[flank] = np.where(u >= 0, 4 + 106 * u, 4 * (1 + u / 0.25))
    # Up to the rim, then down inside the crater
    # (the lip right by the road's inner edge: the lava is seen from the road)
    rim = (r >= 168) & (r < 216)
    h[rim] = 110 + (216 - r[rim]) / 48 * 3
    inner = (r >= 118) & (r < 168)
    t = (r[inner] - 118) / 50
    h[inner] = LAVA_HEIGHT - 4 + (113 - LAVA_HEIGHT + 4) * t ** 1.25
    h[r < 118] = LAVA_HEIGHT - 4
    return h


def polyline_distance(lines, xs, ys):
    """Distance of each point to the nearest of these polylines (dense samples)"""
    samples = []
    for line in lines:
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 3))
            for k in range(n + 1):
                samples.append((x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n))
    tree = cKDTree(samples)
    d, _ = tree.query(np.stack([xs.ravel(), ys.ravel()], axis=1))
    return d.reshape(xs.shape)


RIVER = [(0, 700), (60, 680), (150, 652), (250, 690), (350, 676), (440, 628), (520, 610)]
POND = (560, 590, 70)
LAVA_RIVER = [polar(18, 222), polar(20, 270), polar(23, 330), polar(26, 400),
              polar(25, 470), (1590, 1010), (1700, 1060), (1792, 1110)]


def build():
    ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    r = np.hypot(xs - C[0], ys - C[1])
    theta = (np.degrees(np.arctan2(ys - C[1], xs - C[0])) + 360) % 360

    # The ground without the road: jungle hills, the volcano (rugged)
    hills = value_noise(9, 9, 1) + value_noise(26, 2.5, 2)
    cone = cone_profile(r)
    rugged = value_noise(40, 3.5, 3) * np.clip((CONE_BASE - r) / 200, 0, 1) * (r > 175)
    foot = np.clip((r - (CONE_BASE - 120)) / 140, 0, 1)
    terrain = cone + rugged + hills * foot

    # Water: a river and a pond (the karts fall in), carved
    river_d = polyline_distance([RIVER], xs, ys)
    pond_d = np.hypot(xs - POND[0], ys - POND[1]) - POND[2]
    water = (river_d < 19) | (pond_d < 0)
    bank = np.minimum(river_d - 19, pond_d)
    terrain = np.where(bank < 14, np.minimum(terrain, -9 + np.clip(bank, 0, 14) / 14 * 9 + 0.0), terrain)
    terrain = np.where(water, -9.0, terrain)

    # Lava running down the east flank, out of a fissure
    lava_d = polyline_distance([LAVA_RIVER], xs, ys)
    lava_river = lava_d < 16
    terrain = np.where(lava_d < 26, terrain - 8 * np.clip((26 - lava_d) / 10, 0, 1), terrain)

    # The track
    pts = control_points()
    xy, seg = catmull(pts)
    kinds = [pts[int(s) % len(pts)][3] for s in seg]
    tree = cKDTree(xy)
    # Its heights: given (the volcano), else the jungle's own ground (smoothed)
    given = np.array([np.nan if pts[int(s)][2] is None else 0.0 for s in seg])
    hs = []
    for i, s in enumerate(seg):
        a = pts[int(s) % len(pts)]
        b = pts[(int(s) + 1) % len(pts)]
        t = s - int(s)
        if a[2] is not None and b[2] is not None:
            hs.append(a[2] + (b[2] - a[2]) * t)
        else:
            x, y = xy[i]
            hs.append(float(terrain[int(min(SIZE - 1, max(0, y))), int(min(SIZE - 1, max(0, x)))]))
    hs = np.array(hs)
    jungle = np.isnan(given)
    hs[jungle] = np.maximum(hs[jungle], 2)
    # Smooth slopes (no kinks: the karts would hop all the way down), but the kicker
    # at the top of the descent stays sharp: one big jump
    kinds_list = np.array(kinds)
    first_descent = int(np.argmax(kinds_list == "descent"))
    crest = np.zeros(len(hs), bool)
    crest[max(0, first_descent - 8) : first_descent + 40] = True
    mixed = np.where(jungle, smooth(hs, 61), smooth(hs, 41))
    mixed = smooth(mixed, 21)
    weight = smooth(crest.astype(float), 15)
    hs = smooth(hs, 7) * weight + mixed * (1 - weight)

    d, idx = tree.query(np.stack([xs.ravel(), ys.ravel()], axis=1))
    d = d.reshape(SIZE, SIZE)
    idx = idx.reshape(SIZE, SIZE)
    # (bridges: the road crosses the water and the lava)
    deck = d < HALF + CURB + 3
    water = water & ~deck
    lava_river = lava_river & ~deck
    # The road's height: along the track (projected between its samples: no stairs)
    arc = np.zeros(len(xy))
    arc[1:] = np.cumsum(np.hypot(*(xy[1:] - xy[:-1]).T))
    total = arc[-1] + math.hypot(*(xy[0] - xy[-1]))
    nxt = (idx + 1) % len(xy)
    tx = xy[nxt, 0] - xy[idx, 0]
    ty = xy[nxt, 1] - xy[idx, 1]
    tl = np.hypot(tx, ty) + 1e-9
    along = ((xs - xy[idx, 0]) * tx + (ys - xy[idx, 1]) * ty) / tl
    position = (arc[idx] + along) % total
    arc_ext = np.concatenate([arc - total, arc, arc + total])
    hs_ext = np.concatenate([hs, hs, hs])
    road_h = np.interp(position, arc_ext, hs_ext)
    # The road (flat across), its shoulders blending into the ground
    blend = np.clip((d - HALF - CURB) / SHOULDER, 0, 1)
    blend = blend * blend * (3 - 2 * blend)
    ground = road_h * (1 - blend) + terrain * blend
    # Bumps down the ridge (natural ones, the karts hop)
    kind_arr = np.array(kinds)

    # ---- Low-poly: heights on a grid of FACET pixels, flat triangles in between ----
    n = SIZE // FACET + 1
    gy, gx = np.mgrid[0:n, 0:n] * FACET
    gx = np.minimum(gx, SIZE - 1)
    gy = np.minimum(gy, SIZE - 1)
    gh = ground[gy, gx].copy()
    gd = d[gy, gx]
    # Off the road, the faces are rough (they show)
    jitter = nrng.uniform(-1.6, 1.6, gh.shape) * np.clip((gd - HALF - CURB - 8) / 30, 0, 1)
    gh += jitter * (1 + (r[gy, gx] < CONE_BASE) * 1.2)
    heights = facet_interpolate(gh)
    # The road itself smooth (driven on), the faces around it
    smooth_road = np.clip((d - HALF - CURB) / 12, 0, 1)
    heights = ground * (1 - smooth_road) + heights * smooth_road

    return {
        "xs": xs, "ys": ys, "r": r, "theta": theta, "d": d, "idx": idx, "xy": xy,
        "hs": hs, "arc": arc, "kinds": kind_arr, "heights": heights, "grid": gh,
        "water": water, "lava_river": lava_river, "river_d": river_d, "pond_d": pond_d,
        "lava_d": lava_d, "terrain": terrain, "ground": ground,
    }


def facet_interpolate(gh):
    """Heights of each pixel from the grid: two flat triangles per cell (split along
    its anti-diagonal, as the ground's mesh)"""
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    i = xs // FACET
    j = ys // FACET
    fx = (xs % FACET) / FACET
    fy = (ys % FACET) / FACET
    h00 = gh[j, i]
    h10 = gh[j, i + 1]
    h01 = gh[j + 1, i]
    h11 = gh[j + 1, i + 1]
    low = fx + fy <= 1
    return np.where(
        low,
        h00 + (h10 - h00) * fx + (h01 - h00) * fy,
        h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fy),
    )


def facet_shade(gh):
    """Light of each pixel: its triangle's face lit by the sun"""
    n = gh.shape[0] - 1
    shade_low = np.zeros((n, n))
    shade_high = np.zeros((n, n))
    f = float(FACET)
    for low in (True, False):
        if low:
            a, b, c = gh[:-1, :-1], gh[:-1, 1:], gh[1:, :-1]
            # (x right, y down on the map: world y up = - map y)
            nx = -(b - a) / f
            ny = (c - a) / f
        else:
            a, b, c = gh[1:, 1:], gh[1:, :-1], gh[:-1, 1:]
            nx = (b - a) / f
            ny = -(c - a) / f
        nz = np.ones_like(nx)
        norm = np.sqrt(nx * nx + ny * ny + nz * nz)
        light = (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / norm
        value = 0.5 + 0.62 * np.clip(light, 0, 1)
        if low:
            shade_low = value
        else:
            shade_high = value
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    i = np.minimum(xs // FACET, n - 1)
    j = np.minimum(ys // FACET, n - 1)
    low = (xs % FACET) / FACET + (ys % FACET) / FACET <= 1
    return np.where(low, shade_low[j, i], shade_high[j, i])


# ---- Painting ----


def palette_pick(noise, colors):
    """Each pixel one of the colors, by its noise level"""
    colors = np.array(colors, float)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


def paint(t, models, sprites):
    xs, ys, r, d = t["xs"], t["ys"], t["r"], t["d"]
    n1 = chunky(1, 2)
    n2 = chunky(2, 4)
    n3 = (value_noise(60, 0.5, 4) + 0.5)

    # Jungle grass
    grass = palette_pick(np.clip(n1 * 0.45 + n3 * 0.55, 0, 0.999),
                         [(38, 92, 36), (47, 112, 41), (58, 133, 48), (72, 152, 56), (88, 168, 62)])
    flowers = (chunky(9, 1) > 0.993) & (n2 > 0.5)
    grass[flowers] = (232, 92, 104)
    # The volcano's rock, ash up high
    rock = palette_pick(np.clip(n1 * 0.5 + n3 * 0.5, 0, 0.999),
                        [(58, 46, 44), (74, 60, 54), (92, 74, 64), (108, 88, 74)])
    ash = palette_pick(np.clip(n1 * 0.6 + n3 * 0.4, 0, 0.999),
                       [(44, 38, 42), (56, 50, 54), (70, 62, 66), (84, 76, 78)])
    up = np.clip((CONE_BASE - 160 - r) / 160, 0, 1)[..., None]
    volcano = rock * (1 - up) + ash * up
    # Glowing cracks near the lava
    cracks = (n2 > 0.93) & (r < 340) & (n1 > 0.4)
    volcano[cracks] = (196, 70, 30)
    # Grass climbing a little up the foot (in patches)
    grassy = (value_noise(18, 0.5, 5) + 0.5) * 140 + CONE_BASE - 150 < r
    # (the lava ridge going down stands above the jungle: rock too)
    ridge = (t["ground"] - t["terrain"] > 3) & (d > HALF) & (t["kinds"][t["idx"]] != "jungle")
    image = np.where((grassy & ~ridge)[..., None], grass, volcano)

    # Banks: sand along the water
    bank = np.minimum(t["river_d"] - 19, t["pond_d"])
    sand = palette_pick(n1 * 0.999, [(176, 152, 104), (196, 172, 120), (160, 136, 92)])
    image = np.where(((bank >= 0) & (bank < 10))[..., None], sand, image)

    # The road: packed earth in the jungle, dark basalt on the volcano, wheel tracks
    xy = t["xy"]
    idx = t["idx"]
    nxt = (idx + 1) % len(xy)
    tx = xy[nxt, 0] - xy[idx, 0]
    ty = xy[nxt, 1] - xy[idx, 1]
    tl = np.hypot(tx, ty) + 1e-6
    side = ((xs - xy[idx, 0]) * ty - (ys - xy[idx, 1]) * tx) / tl
    fine = chunky(8, 1)
    grain = np.clip(fine * 0.3 + n3 * 0.7, 0, 0.999)
    dirt = palette_pick(grain, [(136, 102, 66), (146, 112, 72), (154, 120, 78), (164, 130, 86)])
    basalt = palette_pick(grain, [(72, 64, 70), (80, 72, 78), (88, 80, 85), (96, 88, 92)])
    volcanic = np.clip((CONE_BASE + 40 - r) / 120, 0, 1)[..., None]
    road = dirt * (1 - volcanic) + basalt * volcanic
    tracks = (np.abs(np.abs(side) - 17) < 3.2) & (n1 > 0.25)
    road[tracks] *= 0.82
    pebbles = fine > 0.985
    road[pebbles] *= 1.15
    on_road = d < HALF
    image = np.where(on_road[..., None], road, image)
    # Curbs: red and white (by the distance along the track)
    arc = t["arc"][idx]
    stripe = (arc // 10).astype(int) % 2 == 0
    curb = (d >= HALF) & (d < HALF + CURB)
    image[curb & stripe] = (204, 52, 44)
    image[curb & ~stripe] = (236, 232, 222)
    image[(d >= HALF + CURB) & (d < HALF + CURB + 1.2)] *= 0.7

    # Start line
    start = t["start_index"]
    sx, sy = xy[start]
    dx, dy = xy[(start + 1) % len(xy)] - xy[start]
    dl = math.hypot(dx, dy)
    ux, uy = dx / dl, dy / dl
    along = (xs - sx) * ux + (ys - sy) * uy
    across = (xs - sx) * -uy + (ys - sy) * ux
    line = (np.abs(along - 14) < 7) & (np.abs(across) < HALF)
    checker = ((np.floor(across / 5) + np.floor((along - 14) / 5)) % 2) == 0
    image[line & checker] = (240, 240, 244)
    image[line & ~checker] = (20, 20, 24)

    # Blob shadows under the props
    shadow = np.ones((SIZE, SIZE))
    for m in models:
        radius = {"palm": 9, "tree": 15, "hut": 13, "temple": 36, "boulder": 9,
                  "basalt": 8, "bush": 5, "rock": 5}.get(m["type"])
        if not radius:
            continue
        radius *= m.get("scale", 1)
        x0, x1 = int(max(0, m["x"] - radius - 3)), int(min(SIZE, m["x"] + radius + 4))
        y0, y1 = int(max(0, m["y"] - radius - 3)), int(min(SIZE, m["y"] + radius + 4))
        sub = np.hypot(xs[y0:y1, x0:x1] - m["x"] - 3, (ys[y0:y1, x0:x1] - m["y"] + 2) * 1.3)
        shadow[y0:y1, x0:x1] = np.minimum(shadow[y0:y1, x0:x1], np.where(sub < radius, 0.62, 1))
    for name, spots in sprites.items():
        for x, y in spots:
            x0, x1 = int(max(0, x - 8)), int(min(SIZE, x + 9))
            y0, y1 = int(max(0, y - 5)), int(min(SIZE, y + 6))
            sub = np.hypot(xs[y0:y1, x0:x1] - x, (ys[y0:y1, x0:x1] - y) * 1.6)
            shadow[y0:y1, x0:x1] = np.minimum(shadow[y0:y1, x0:x1], np.where(sub < 6, 0.7, 1))

    # The faces lit by the sun (the relief shows), the shadows
    shade = facet_shade(t["grid"]) * shadow
    image = image * shade[..., None]

    # Water and lava: their exact colors (the engine finds them), not shaded
    water_noise = np.clip(n2 * 0.5 + n3 * 0.5, 0, 0.999)
    image = np.clip(np.round(image), 0, 255)
    reserved = set(WATER + LAVA)
    flat = image.reshape(-1, 3)
    for color in reserved:
        same = np.all(flat == color, axis=1)
        flat[same, 2] = np.where(color[2] > 0, color[2] - 1, 1)
    image = flat.reshape(SIZE, SIZE, 3)
    image = np.where(t["water"][..., None], palette_pick(water_noise, WATER), image)
    lava_noise = np.clip(chunky(7, 3) * 0.5 + n3 * 0.5, 0, 0.999)
    lava = t["lava_river"] | (r < 126)
    image = np.where(lava[..., None], palette_pick(lava_noise, LAVA), image)
    return image.astype(np.uint8)


# ---- Decor ----


def place(t, count, ok, apart, tries=20000, seed=0):
    g = random.Random(seed)
    spots = []
    grid = {}
    for _ in range(tries):
        if len(spots) >= count:
            break
        x, y = g.uniform(20, SIZE - 20), g.uniform(20, SIZE - 20)
        if not ok(x, y):
            continue
        cx, cy = int(x // apart), int(y // apart)
        near = [s for i in range(cx - 1, cx + 2) for j in range(cy - 1, cy + 2) for s in grid.get((i, j), [])]
        if any(math.hypot(x - s[0], y - s[1]) < apart for s in near):
            continue
        grid.setdefault((cx, cy), []).append((x, y))
        spots.append((round(x), round(y)))
    return spots


def decor(t):
    d, r, water = t["d"], t["r"], t["water"]
    lava = t["lava_river"]

    def at(a, x, y):
        return a[int(min(SIZE - 1, y)), int(min(SIZE - 1, x))]

    def jungle_ok(margin):
        return lambda x, y: (at(d, x, y) > HALF + margin and at(r, x, y) > CONE_BASE - 60
                             and not at(water, x, y) and at(t["river_d"], x, y) > 30
                             and at(t["pond_d"], x, y) > 12)

    def flank_ok(margin, low, high):
        return lambda x, y: (at(d, x, y) > HALF + margin and low < at(r, x, y) < high
                             and at(t["lava_d"], x, y) > 30)

    models = []
    # The temple, inside the south-west hairpin; huts by the start
    # The temple: in the jungle by the road at the foot of the descent, its stairs
    # facing the road (off it: its base, stairs and torches)
    xy0 = t["xy"]
    best = None
    for cx in range(60, 700, 8):
        for cy in range(1150, SIZE - 60, 8):
            dd = at(d, cx, cy)
            if not 108 < dd < 128 or at(t["river_d"], cx, cy) < 90:
                continue
            score = math.hypot(cx - 420, cy - 1380)
            if best is None or score < best[0]:
                best = (score, cx, cy)
    _, tx_, ty_ = best
    near = xy0[t["idx"][ty_, tx_]]
    facing = math.degrees(math.atan2(-(near[1] - ty_), near[0] - tx_))
    models.append({"type": "temple", "x": tx_, "y": ty_, "scale": 0.85, "rotation": round(facing)})
    for x, y, rot in [(206, 1180, 0), (208, 1030, 20), (40, 880, 90)]:
        models.append({"type": "hut", "x": x, "y": y, "scale": 1, "rotation": rot})
    # A rock arch over the road (north-west)
    models.append({"type": "arch", "x": 60, "y": 470, "points": [[184, 436]], "scale": 0.75})

    taken = [(m["x"], m["y"]) for m in models]

    def free(x, y, apart=26):
        return all(math.hypot(x - a, y - b) > apart for a, b in taken)

    palms = place(t, 210, lambda x, y: jungle_ok(16)(x, y) and free(x, y), 34, seed=1)
    for x, y in palms:
        models.append({"type": "palm", "x": x, "y": y, "scale": round(rng.uniform(0.8, 1.3), 2),
                       "rotation": rng.randrange(360)})
    taken += palms
    trees = place(t, 70, lambda x, y: jungle_ok(70)(x, y) and free(x, y, 30), 46, seed=2)
    for x, y in trees:
        models.append({"type": "tree", "x": x, "y": y, "scale": round(rng.uniform(0.9, 1.5), 2),
                       "rotation": rng.randrange(360)})
    taken += trees
    bushes = place(t, 90, lambda x, y: jungle_ok(10)(x, y) and free(x, y, 14), 22, seed=3)
    for x, y in bushes:
        models.append({"type": "bush", "x": x, "y": y, "scale": round(rng.uniform(0.8, 1.4), 2)})
    taken += bushes
    basalt = place(t, 34, lambda x, y: flank_ok(26, 200, CONE_BASE - 40)(x, y) and free(x, y), 60, seed=4)
    for x, y in basalt:
        models.append({"type": "basalt", "x": x, "y": y, "scale": round(rng.uniform(0.8, 1.3), 2)})
    taken += basalt
    boulders = place(t, 40, lambda x, y: flank_ok(22, 190, CONE_BASE)(x, y) and free(x, y), 50, seed=5)
    for x, y in boulders:
        models.append({"type": "boulder", "x": x, "y": y, "scale": round(rng.uniform(0.6, 1.2), 2),
                       "rotation": rng.randrange(360)})
    taken += boulders
    rocks = place(t, 60, lambda x, y: flank_ok(14, 180, CONE_BASE + 60)(x, y) and free(x, y, 18), 30, seed=6)
    for x, y in rocks:
        models.append({"type": "rock", "x": x, "y": y, "scale": round(rng.uniform(0.6, 1.2), 2)})
    taken += rocks
    # Peaks on the summit's north side (no road there): the volcano's silhouette
    for k in range(9):
        theta_k = 205 + k * 17 + rng.uniform(-5, 5)
        radius_k = rng.uniform(178, 205)
        x, y = polar(theta_k, radius_k)
        models.append({"type": "spire", "x": round(x), "y": round(y),
                       "scale": round(rng.uniform(0.8, 1.35), 2)})
        taken.append((x, y))

    # Fences on the outer edge of the climb, bridges' rails
    xy, kinds, hs = t["xy"], t["kinds"], t["hs"]
    fence = []
    fences = []
    for i in range(0, len(xy), 5):
        kind = kinds[i]
        x, y = xy[i]
        nx_, ny_ = xy[(i + 1) % len(xy)] - xy[i]
        ln = math.hypot(nx_, ny_) or 1
        # (outward: away from the volcano's middle)
        ox, oy = -ny_ / ln, nx_ / ln
        if (x + ox - C[0]) ** 2 + (y + oy - C[1]) ** 2 < (x - C[0]) ** 2 + (y - C[1]) ** 2:
            ox, oy = -ox, -oy
        if kind == "climb" and math.hypot(x - C[0], y - C[1]) < 470:
            fence.append([round(x + ox * (HALF + CURB + 3), 1), round(y + oy * (HALF + CURB + 3), 1)])
        elif fence:
            fences.append(fence)
            fence = []
    if fence:
        fences.append(fence)
    # Over the water and the lava: rails on both sides
    for i in range(0, len(xy), 4):
        x, y = xy[i]
        if at(t["river_d"], x, y) < 34 or at(t["lava_d"], x, y) < 34:
            fences.append(None)
            nx_, ny_ = xy[(i + 1) % len(xy)] - xy[i]
            ln = math.hypot(nx_, ny_) or 1
            ox, oy = -ny_ / ln, nx_ / ln
            for k in (-1, 1):
                px_, py_ = x + ox * k * (HALF + 2), y + oy * k * (HALF + 2)
                # (on the climb, the fence already runs along the outer side)
                outward = math.hypot(px_ - C[0], py_ - C[1]) > math.hypot(x - C[0], y - C[1])
                if kinds[i] == "climb" and outward and math.hypot(x - C[0], y - C[1]) < 470:
                    continue
                fences.append(("rail", k, round(px_, 1), round(py_, 1)))
    rails = {-1: [], 1: []}
    for item in fences:
        if item is None:
            continue
        if isinstance(item, tuple):
            rails[item[1]].append([item[2], item[3]])
        elif len(item) > 1:
            models.append({"type": "fence", "x": item[0][0], "y": item[0][1], "points": item})
    for k, pts in rails.items():
        # (split where the rail jumps: two bridges)
        part = []
        for p in pts:
            if part and math.hypot(p[0] - part[-1][0], p[1] - part[-1][1]) > 30:
                if len(part) > 1:
                    models.append({"type": "fence", "x": part[0][0], "y": part[0][1], "points": part, "color": "#6b4a2a"})
                part = []
            part.append(p)
        if len(part) > 1:
            models.append({"type": "fence", "x": part[0][0], "y": part[0][1], "points": part, "color": "#6b4a2a"})
    # Torches along the rim (on its outer side), at the temple
    for i in range(0, len(xy), 18):
        if kinds[i] == "rim":
            x, y = xy[i]
            v = np.array([x - C[0], y - C[1]])
            v = v / np.linalg.norm(v)
            models.append({"type": "torch", "x": round(x + v[0] * (HALF + 12)), "y": round(y + v[1] * (HALF + 12))})

    # Flat sprites: ferns and flowers by the road, bamboo, tikis, warning signs, lanterns
    sprites = {}
    edge_ok = lambda x, y: (HALF + 10 < at(d, x, y) < HALF + 40 and at(r, x, y) > CONE_BASE - 40
                            and not at(water, x, y) and at(t["river_d"], x, y) > 26 and free(x, y, 14))
    sprites["fern"] = place(t, 90, edge_ok, 30, seed=11)
    taken += sprites["fern"]
    sprites["hibiscus"] = place(t, 60, edge_ok, 36, seed=12)
    taken += sprites["hibiscus"]
    sprites["bamboo"] = place(t, 50, lambda x, y: jungle_ok(30)(x, y) and free(x, y, 18), 40, seed=13)
    taken += sprites["bamboo"]
    tikis = []
    signs = []
    for i in range(0, len(xy)):
        kind = kinds[i]
        if i % 60 == 0 and kind == "jungle":
            x, y = xy[i]
            nx_, ny_ = xy[(i + 1) % len(xy)] - xy[i]
            ln = math.hypot(nx_, ny_) or 1
            k = 1 if (i // 60) % 2 else -1
            px, py = x - ny_ / ln * (HALF + 16) * k, y + nx_ / ln * (HALF + 16) * k
            if not at(water, px, py) and at(t["river_d"], px, py) > 24:
                tikis.append((round(px), round(py)))
    # Signs where the climb starts and before the rim
    for i in range(1, len(xy)):
        if kinds[i] != kinds[i - 1] and kinds[i] in ("climb", "rim"):
            x, y = xy[i]
            nx_, ny_ = xy[(i + 1) % len(xy)] - xy[i]
            ln = math.hypot(nx_, ny_) or 1
            for k in (-1, 1):
                signs.append((round(x - ny_ / ln * (HALF + 14) * k), round(y + nx_ / ln * (HALF + 14) * k)))
    sprites["tiki"] = tikis
    sprites["sign"] = signs
    lanterns = []
    for i in range(0, len(xy), 26):
        if kinds[i] == "descent":
            x, y = xy[i]
            nx_, ny_ = xy[(i + 1) % len(xy)] - xy[i]
            ln = math.hypot(nx_, ny_) or 1
            for k in (-1, 1):
                lanterns.append((round(x - ny_ / ln * (HALF + 12) * k), round(y + nx_ / ln * (HALF + 12) * k)))
    sprites["lantern"] = lanterns
    # Nothing solid on the road (the arch spans it, its feet off it)
    sizes = {"palm": 4, "tree": 6, "bush": 5, "rock": 6, "boulder": 11, "basalt": 10,
             "hut": 14, "temple": 50, "spire": 12, "torch": 2}
    models = [m for m in models
              if m["type"] not in sizes
              or at(d, m["x"], m["y"]) > HALF + CURB + sizes[m["type"]] * m.get("scale", 1)]
    temple = next(m for m in models if m["type"] == "temple")

    def clear_of_temple(x, y):
        return math.hypot(x - temple["x"], y - temple["y"]) > 46

    models = [m for m in models if m["type"] in ("temple", "fence", "arch", "torch")
              or clear_of_temple(m["x"], m["y"])]
    for name in sprites:
        sprites[name] = [(x, y) for x, y in sprites[name]
                         if at(d, x, y) > HALF + CURB + 3 and clear_of_temple(x, y)]
    return models, sprites


# ---- Grounds ----


def grounds_image(t, models, sprites):
    d, r = t["d"], t["r"]
    g = np.full((SIZE, SIZE), 153, np.uint8)
    g[d < HALF + CURB] = 255
    # Too steep: a wall (not into the crater: the karts may fall in the lava)
    gy, gx = np.gradient(t["heights"])
    steep = np.hypot(gx, gy) > 1.15
    g[steep & (d > HALF + CURB + 4) & (r > 200)] = 0
    # Water and lava: the engine's water (no wall: the karts fall in)
    g[t["water"] | t["lava_river"] | (r < 126)] = 0
    # Props: their feet are walls
    feet = {"palm": 3, "tree": 4, "hut": 10, "temple": 40, "boulder": 8, "basalt": 7,
            "rock": 4, "torch": 2, "spire": 10}
    xs, ys = t["xs"], t["ys"]
    for m in models:
        if m["type"] == "fence":
            pts = m["points"]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                n = max(1, int(math.hypot(x1 - x0, y1 - y0)))
                for k in range(n + 1):
                    x = int(x0 + (x1 - x0) * k / n)
                    y = int(y0 + (y1 - y0) * k / n)
                    g[max(0, y - 1):y + 2, max(0, x - 1):x + 2] = 0
            continue
        if m["type"] == "arch":
            for x, y in [(m["x"], m["y"])] + [tuple(p) for p in m["points"]]:
                stamp(g, x, y, 12)
            continue
        radius = feet.get(m["type"])
        if radius:
            stamp(g, m["x"], m["y"], radius * m.get("scale", 1))
    for spots in sprites.values():
        for x, y in spots:
            stamp(g, x, y, 3)
    # The map's edges
    g[:6, :] = 0
    g[-6:, :] = 0
    g[:, :6] = 0
    g[:, -6:] = 0
    # The road always open (props never on it, the steep test aside)
    g[(d < HALF + CURB) & ~(t["water"] | t["lava_river"])] = 255
    return g


def stamp(g, x, y, radius):
    x0, x1 = int(max(0, x - radius)), int(min(SIZE, x + radius + 1))
    y0, y1 = int(max(0, y - radius)), int(min(SIZE, y + radius + 1))
    yy, xx = np.mgrid[y0:y1, x0:x1]
    g[y0:y1, x0:x1][np.hypot(xx - x, yy - y) <= radius] = 0


# ---- Checkpoints, start ----


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def checkpoints(t, start):
    xy, arc = t["xy"], t["arc"]
    total = arc[-1]
    out = []
    length = HALF + 20
    step = 240
    s0 = arc[start]
    k = 1
    while k * step < total - 120:
        target = (s0 + k * step) % total
        i = int(np.searchsorted(arc, target)) % len(xy)
        out.append(across(xy, i, length))
        k += 1
    # The last one just past the start
    i = int(np.searchsorted(arc, (s0 + 70) % total)) % len(xy)
    out.append(across(xy, i, length))
    return out


def across(xy, i, length):
    x, y = xy[i]
    dx, dy = xy[(i + 1) % len(xy)] - xy[i]
    dl = math.hypot(dx, dy) or 1
    nx, ny = -dy / dl, dx / dl
    return {"a": {"x": round(x - nx * length), "y": round(y - ny * length)},
            "b": {"x": round(x + nx * length), "y": round(y + ny * length)}}


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = build()
    xy = t["xy"]
    # The start: on the west straight, going north
    start = int(np.argmin(np.hypot(xy[:, 0] - 84, xy[:, 1] - 1300)))
    t["start_index"] = start
    models, sprites = decor(t)
    image = paint(t, models, sprites)
    grounds = grounds_image(t, models, sprites)

    # Heights: grey level (red) + 1/256 (green)
    level = 128 + t["heights"] / HEIGHT_SCALE * 127
    level = np.clip(level, 0, 255.99)
    red = np.floor(level)
    green = np.clip(np.round((level - red) * 256), 0, 255)
    hm = np.stack([red, green, np.zeros_like(red)], axis=-1).astype(np.uint8)

    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).convert("RGB").save(maps / f"{CID}-grounds.png", optimize=True)
    Image.fromarray(hm).save(maps / f"{CID}-heights.png", optimize=True)
    # The sky: its far hills on the horizon (2/3 down the image, as the engine shows
    # it), lower; the sky's own top color above, the jungle's below
    sky = Image.open(ASSETS / "sky.png").convert("RGB")
    sky = sky.crop((0, 14, sky.width, sky.height))
    band = sky.resize((400, 84), Image.NEAREST)
    background = Image.new("RGB", (400, 224), (246, 162, 107))
    top = sky.getpixel((200, 2))
    bottom = band.getpixel((200, 0))
    for y in range(0, 66):
        k = y / 66
        background.paste(tuple(round(top[c] * (1 - k) + bottom[c] * k) for c in range(3)), (0, y, 400, y + 1))
    background.paste(band, (0, 66))
    background.paste((29, 59, 42), (0, 150, 400, 224))
    background.save(maps / f"{CID}-background.png", optimize=True)
    if preview:
        Image.fromarray(image).resize((896, 896), Image.LANCZOS).save(preview)

    sprite_defs = {}
    sizes = {"fern": (16, 16), "hibiscus": (12, 16), "bamboo": (14, 28), "tiki": (7, 18),
             "sign": (12, 16), "lantern": (8, 16)}
    for name, spots in sprites.items():
        out = f"img/sprites/{CID}-{name}.png"
        Image.open(ASSETS / f"{name}.png").convert("RGBA").save(ROOT / out, optimize=True)
        w, h = sizes[name]
        sprite_defs[name] = {
            "texfile": f"assets/{out}", "width": w, "height": h, "autorotate": True,
            "positions": [{"x": x, "y": y} for x, y in spots],
        }

    sx, sy = xy[start]
    dx, dy = xy[(start + 3) % len(xy)] - xy[start]
    kinds = t["kinds"]
    targets = []
    for i in range(0, len(xy), 8):
        x, y = xy[i]
        if kinds[i] in ("climb", "rim", "descent") and math.hypot(x - C[0], y - C[1]) < 470:
            targets.append([round(x), round(y)])
    data = {
        "id": CID,
        "name": "Jungle Volcanique",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#f6a26b",
        "backgroundBottom": "#1d3b2a",
        "bgColor": "#f6a26b",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": round(sx), "y": round(sy)},
        "direction": round(heading(dx, dy)),
        "mapGrounds": [],
        "three": {},
        "checkpoints": checkpoints(t, start),
        "items": [],
        "sprites": sprite_defs,
        "buildings": [],
        "water": {
            "colors": ["#%02x%02x%02x" % c for c in WATER + LAVA],
            "tolerance": 0,
            "respawnDelay": 2000,
        },
        "heightmap": f"assets/img/maps/{CID}-heights.png",
        "heightScale": HEIGHT_SCALE,
        "heightPrecise": True,
        "terrainCell": 8,
        "models": models,
        "volcano": {
            "x": C[0], "y": C[1], "craterRadius": 128, "lavaHeight": LAVA_HEIGHT - 2.5,
            "rimHeight": 124, "every": [6500, 11000], "bombs": 4, "targets": targets,
        },
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":")))
    climb = [i for i in range(len(xy)) if kinds[i] == "climb"]
    print(f"{CID}: lap {t['arc'][-1]:.0f} px, top {t['hs'].max():.0f}, {len(models)} props, "
          f"{sum(len(v) for v in sprites.values())} sprites, {len(data['checkpoints'])} checkpoints, "
          f"{len(targets)} bomb targets, climb {len(climb)} samples")


if __name__ == "__main__":
    main()
