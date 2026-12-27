"""
The big map's image (M), the island painted as seen from the sky: its relief, biomes,
waters, painted grounds, roads and its real props (trees, houses...: the game's own models,
map_models.mjs) and the places it builds itself (map_places.ts) under one low sun from the north-west, their shadows on the ground.
Reads the files exported by island1_map.py --export only: run it after, as far_terrain.py.

usage: .venv/bin/python tools/hub/painted_map.py [--box x0 y0 x1 y1 --out file]
  writes src/assets/hub/island1/map/ (`mapTiles`): the image cut in squares of SQUARE px at
  each of LEVELS (map px per pixel), <level>/<column>-<row>.webp, the empty sea's left out;
  index.json: the squares there are, the zones, their borders (map_zones.py)
  --zones: the zones and their borders alone written again
  --box: only that part (cells), into one image (a trial, the island's left as it is)

Painted by parts (JOBS at once), everything on the island's own grid (the noises, the
props' points) so they meet without a seam.
"""

import argparse
import glob
import json
import math
import os
import shutil
import subprocess
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

from gala_hall import BOX as GALA
from map_zones import zones

HERE = os.path.dirname(os.path.abspath(__file__))
ISLAND = os.path.join(HERE, "../../src/assets/hub/island1/")
MODELS = os.path.join(HERE, "out/map-models")
PLACES = os.path.join(HERE, "out/map-places.bin")
FLOOR = os.path.join(HERE, "out/map-ground.bin")
CELL = 16
P = 4  # map px per pixel painted
LEVELS = (32, 16, 8, 4)  # map px per pixel of each level (the last: as painted)
SQUARE = 512  # px
K = CELL // P
TILE = 256  # cells
MARGIN = 60  # cells round a tile: the shadows', the blurs' reach
JOBS = 3
QUALITY = 80
#: The open sea, plain: its squares not written (map-tiles.ts SEA)
DEEP_SEA = (32, 96, 164)
SEA_EDGE = 40  # cells: the sea even at the image's edges

#: The ground's colours on this map, where not the biome's own
GROUND = {
    "meadow": (142, 178, 92), "forest": (74, 124, 66), "taiga": (74, 120, 98),
    "snow": (238, 244, 252), "rock": (150, 138, 124), "mushroom": (82, 86, 124),
    "beach": (246, 222, 160), "jungle": (44, 122, 74), "city": (158, 152, 166),
}
#: Not painted: in the air, too small, or underground (the fauna is left out too)
SKIPPED = {
    "mist", "lightbeam", "dustdevil", "wisps", "helmist", "tunnelsection", "gorgesteam",
    "plungefall", "foam", "grass", "flowers", "pebbles", "aliendebris", "hintstele",
}
#: Drawn a bit bigger than they are: read from afar
TREES = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "swamptree",
         "bush", "woodland", "bamboogrove"}
TREE_SCALE, PROP_SCALE = 1.25, 1.1
HUB_PROP_SCALE = 1.5  # as the engine's
ROAD_INK, ROAD_RIM = (74, 68, 78, 255), (250, 236, 200, 255)
TRAIL_INK, TRAIL_RIM = (240, 214, 160, 255), (118, 84, 54, 190)
ROAD_LEAST = 64  # map px: a road's width at least
TRAIL_HALF = 9  # map px: the thinner ones (a house's path) not drawn
SUN = np.array((-0.62, -0.52, 0.59)) / math.hypot(0.62, 0.52, 0.59)
SUN_DROP = 0.8  # the sun's height over its distance: the shadows' length


def load():
    """The island's exported data: the points' heights, flags, biomes, its props"""
    info = json.load(open(ISLAND + "island.json"))
    rows, cols, size = info["rows"], info["cols"], info["region"]
    n = size + 1
    h = np.zeros((rows + 1, cols + 1), np.float32)
    flags, biome = np.zeros(h.shape, np.uint8), np.zeros(h.shape, np.uint8)
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = open(f"{ISLAND}r{rx}-{ry}.bin", "rb").read()
            at = np.s_[ry * size:ry * size + n, rx * size:rx * size + n]
            h[at] = np.frombuffer(raw, "<i2", n * n).reshape(n, n) * info["heightUnit"]
            flags[at] = np.frombuffer(raw, np.uint8, n * n, n * n * 2).reshape(n, n)
            biome[at] = np.frombuffer(raw, np.uint8, n * n, n * n * 3).reshape(n, n)
    props = []
    for path in sorted(glob.glob(ISLAND + "*.props.json")):
        props += json.load(open(path))
    return info, h, flags, biome, props


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b, np.float32) - a) * np.asarray(t, np.float32)[..., None]


def srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


#: The rocks standing in the sea that the game builds itself, not the island's relief
#: (x, y, half axes, height: px): Grotte engloutie (grotto-layout.ts ROCK)
SEA_ROCKS = ((9760, 830, 246, 192, 150),)


def sea_rocks(h, flags, biome, rock):
    """Those rocks raised in the painted relief: steep sides, a rough top"""
    for x, y, a, b, high in SEA_ROCKS:
        r0, r1 = int((y - b * 1.2) / CELL), int((y + b * 1.2) / CELL) + 2
        c0, c1 = int((x - a * 1.2) / CELL), int((x + a * 1.2) / CELL) + 2
        gy, gx = np.mgrid[r0:r1, c0:c1]
        u, v = (gx * CELL - x) / a, (gy * CELL - y) / b
        turn = np.arctan2(v, u)
        part = np.hypot(u, v) / (1 + 0.07 * np.sin(3 * turn + 1.3) + 0.04 * np.sin(7 * turn))
        inside, at = part < 1, np.s_[r0:r1, c0:c1]
        rough = nd.gaussian_filter(np.random.default_rng(x).standard_normal(u.shape), 1.5)
        top = high * (0.72 + 0.28 * np.sqrt(np.clip(1 - part ** 2, 0, 1))
                      + 0.22 * rough)
        h[at] = np.where(inside, top, h[at])
        flags[at] = np.where(inside, 0, flags[at])
        biome[at] = np.where(inside, rock, biome[at])


def prepare():
    """What the tiles share (inherited by the workers): the data by cell, the props by
    model, the painted grounds' pages"""
    info, h, flags, biome, props = load()
    ids = [b["id"] for b in info["biomes"]]
    sea_rocks(h, flags, biome, ids.index("rock"))
    sea = (biome == ids.index("sea")) & ((flags & 16) > 0)
    # (the sea and the nowheres take the nearest land's biome: no blue on the shores)
    near = nd.distance_transform_edt((biome == ids.index("sea")) | (biome == 255),
                                     return_distances=False, return_indices=True)
    wet = ((flags & 16) > 0) & ~sea
    # (the thin streams as well rounded as the rivers: against the widest beside)
    soft = nd.gaussian_filter(wet.astype(np.float32), 1.0)
    river = np.where(soft > 0.1, soft / np.maximum(nd.maximum_filter(soft, 5), 1e-3), 0)
    models = json.load(open(MODELS + ".json"))
    look = {(m["type"], m["hue"]): m for m in models}
    groups, unknown = {}, set()
    box = info["station"]["box"]  # (the space station: a secret, in the air)
    for type_, x, y, scale, rot, *rest in props:
        name, hue = info["propTypes"][type_], rest[0] if rest else 0
        if name in SKIPPED or (box[0] <= x <= box[2] and box[1] <= y <= box[3]):
            continue
        model = look.get((name, hue)) or look.get((name, None))
        if not model:
            unknown.add(name)
            continue
        if model["count"]:
            tint = hue % len(model["tints"]) if model["tints"] else 0
            groups.setdefault((model["at"], tint), (model, []))[1].append(
                (x, y, scale / 100 * HUB_PROP_SCALE, math.radians(rot)))
    pages = [Image.open(ISLAND + p["image"]).convert("RGBA") for p in info["decalPages"]]
    return {
        "info": info, "ids": ids, "h": nd.gaussian_filter(h, 0.7), "flags": flags,
        "biome": biome, "land": nd.gaussian_filter((~sea).astype(np.float32), 0.8),
        "ground": biome[near[0], near[1]], "river": river, "wet": wet,
        "offshore": nd.distance_transform_edt(sea).astype(np.float32),
        "groups": {k: (m, np.array(v, np.float32)) for k, (m, v) in groups.items()},
        "tris": np.fromfile(MODELS + ".bin", np.float32).reshape(-1, 12), "pages": pages,
        "places": np.fromfile(PLACES, np.float32).reshape(-1, 12),
        "unknown": unknown,
    }


def place_tops(tris, cx0, cy0, w, hh, floor, top, color, normal):
    """The places' tops (map_places.ts), where they are: over the props under them"""
    v = tris[:, :9].reshape(-1, 3, 3) * (1 / P, 1 / P, 1) - (cx0 * K, cy0 * K, 0)
    low, high = v.min(1), v.max(1)
    here = (high[:, 0] >= 0) & (high[:, 1] >= 0) & (low[:, 0] < w) & (low[:, 1] < hh)
    v, ink = v[here], srgb(tris[here, 9:12]) * 255
    if not len(v):
        return
    e1, e2 = v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]
    # (the slopes in map px: x and y were brought to the image's)
    n = np.cross(e1 * (P, -P, 1), e2 * (P, -P, 1))
    n *= np.where(n[:, 2:] < 0, -1, 1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    area = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    count = np.clip(np.ceil(area * 6), 3, 200000).astype(int)
    k = np.repeat(np.arange(len(v)), count)
    u = np.random.default_rng(7).random((len(k), 2))
    u = np.where(u.sum(1, keepdims=True) > 1, 1 - u, u)
    q = v[k, 0] + e1[k] * u[:, :1] + e2[k] * u[:, 1:]
    ok = (q[:, 0] >= 0) & (q[:, 1] >= 0) & (q[:, 0] < w) & (q[:, 1] < hh)
    q, k = q[ok], k[ok]
    cell = q[:, 1].astype(np.int64) * w + q[:, 0].astype(np.int64)
    over = q[:, 2] > np.maximum(top[cell], floor[cell] - 1)
    q, k, cell = q[over], k[over], cell[over]
    order = np.argsort(q[:, 2], kind="stable")
    last = np.full(len(floor), -1, np.int64)
    last[cell[order]] = order
    js = np.nonzero(last >= 0)[0]
    q, k = q[last[js]], k[last[js]]
    top[js], color[js], normal[js] = q[:, 2], ink[k], n[k]


def splat(tile, h, cx0, cy0, w, hh):
    """The props' tops seen from above: their height, colour, normal per pixel. Each
    model a cloud of points on its faces, as dense for all its instances"""
    size = w * hh
    top = np.full(size, -1e9, np.float32)
    color, normal = np.zeros((size, 3), np.float32), np.zeros((size, 3), np.float32)
    floor = h.ravel()
    for (at, tint), (model, places) in tile["groups"].items():
        x, y = places[:, 0] / P - cx0 * K, places[:, 1] / P - cy0 * K
        here = (x > -60) & (x < w + 60) & (y > -60) & (y < hh + 60)
        big = TREE_SCALE if model["type"] in TREES else PROP_SCALE
        if not here.any():
            continue
        tri = tile["tris"][at:at + model["count"]]
        v = tri[:, :9].reshape(-1, 3, 3)
        e1, e2 = v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]
        n = np.cross(e1, e2)
        unit = float(places[:, 2].max()) * big / P
        count = np.clip(np.ceil(n[:, 2] / 2 * unit * unit * 3), 2, 60000).astype(int)
        rng = np.random.default_rng(at)
        k = np.repeat(np.arange(len(v)), count)
        u = rng.random((len(k), 2))
        u = np.where(u.sum(1, keepdims=True) > 1, 1 - u, u)
        pts = v[k, 0] + e1[k] * u[:, :1] + e2[k] * u[:, 1:]
        n = (n / np.linalg.norm(n, axis=1, keepdims=True))[k]
        ink = tri[:, 9:12] * np.array(model["tints"][tint] if model["tints"] else 1)
        ink = (srgb(ink) * 255)[k]
        xs, ys, own = x[here], y[here], places[here]
        chunk = max(1, 2_000_000 // len(k))
        for i in range(0, len(own), chunk):
            px, py = xs[i:i + chunk, None], ys[i:i + chunk, None]
            size_ = own[i:i + chunk, 2:3] * big
            co, si = np.cos(own[i:i + chunk, 3:4]), np.sin(own[i:i + chunk, 3:4])
            qx = px + (pts[:, 0] * co - pts[:, 1] * si) * size_ / P
            qy = py - (pts[:, 0] * si + pts[:, 1] * co) * size_ / P
            foot = h[np.clip(py, 0, hh - 1).astype(int), np.clip(px, 0, w - 1).astype(int)]
            qz = foot + pts[:, 2] * size_
            ok = (qx >= 0) & (qy >= 0) & (qx < w) & (qy < hh)
            if not ok.any():
                continue
            cell = qy[ok].astype(np.int32) * w + qx[ok].astype(np.int32)
            z = qz[ok]
            order = np.argsort(z, kind="stable")
            cell, z = cell[order], z[order]
            who, which = (a[order] for a in np.nonzero(ok))
            # (sorted by height: the last written on a pixel is the highest)
            last = np.zeros(size, np.int32)
            last[cell] = np.arange(1, len(cell) + 1)
            js = np.nonzero(last)[0]
            q = last[js] - 1
            over = z[q] > np.maximum(top[js], floor[js] - 1)
            js, q = js[over], q[over]
            top[js] = z[q]
            # (each its own shade a little: a forest, not a carpet)
            shade = 1 + 0.09 * np.sin(own[i:i + chunk, 0][who[q]] * 2.7)
            color[js] = ink[which[q]] * shade[:, None]
            a, c, s = n[which[q]], co[who[q], 0], si[who[q], 0]
            normal[js] = np.stack([a[:, 0] * c - a[:, 1] * s,
                                   -(a[:, 0] * s + a[:, 1] * c), a[:, 2]], 1)
    place_tops(tile["places"], cx0, cy0, w, hh, floor, top, color, normal)
    return top.reshape(hh, w), color.reshape(hh, w, 3), normal.reshape(hh, w, 3)


def palace(point):
    """Dans le domaine du gala (gala_hall.py BOX)"""
    x0, y0, x1, y1 = GALA
    return x0 <= point[0] <= x1 and y0 <= point[1] <= y1


def lines(info, cx0, cy0, w, hh):
    """The trails, the roads, the circuits on decks, the tunnels (dashed)"""
    layer = Image.new("RGBA", (w * 2, hh * 2), (0, 0, 0, 0))  # (halved: smooth edges)
    draw = ImageDraw.Draw(layer)

    def line(points, wide, ink):
        pts = [((p[0] / P - cx0 * K) * 2, (p[1] / P - cy0 * K) * 2) for p in points]
        wide *= 2
        draw.line(pts, fill=ink, width=round(wide), joint="curve")
        r = wide / 2
        for x, y in (pts[0], pts[-1]):
            draw.ellipse((x - r, y - r, x + r, y + r), fill=ink)

    roads = list(zip(info["roads"], info["roadHalves"], info["roadStyles"]))
    # (sous le palais du gala et sa cour, le jeu dessine son propre sol)
    roads = [(p, *how) for points, *how in roads
             if len(p := [q for q in points if not palace(q)]) > 1]
    trails = [p for p, half, style in roads if style == "trail" and half >= TRAIL_HALF]
    wide = [(p, max(2 * half, ROAD_LEAST) / P) for p, half, style in roads
            if style != "trail"]
    wide += [(d["line"], max(2 * d["half"], 40) / P) for d in info["decks"]
             if d["style"] != "orbital"]
    for ink, width in ((TRAIL_RIM, 8), (TRAIL_INK, 5)):
        for points in trails:
            line(points, width, ink)
    for points, width in wide:
        line(points, width + 5, ROAD_RIM)
    for points, width in wide:
        line(points, width, ROAD_INK)
    for t in info["tunnels"]:
        a, b = np.array(t["a"][:2]), np.array(t["b"][:2])
        dashes = max(2, int(np.hypot(*(b - a)) / 60))
        for k in range(0, dashes, 2):
            line([a + (b - a) * k / dashes, a + (b - a) * min(1, (k + 1) / dashes)], 9,
                 ROAD_INK)
    ink = np.asarray(layer, np.float32).reshape(hh, 2, w, 2, 4)
    alpha = ink[..., 3:].sum((1, 3))
    color = (ink[..., :3] * ink[..., 3:]).sum((1, 3)) / np.maximum(alpha, 1)
    return np.concatenate([color, alpha / 4], -1)


SHARED = {}


def paint(box):
    """A part of the island (cells), painted: its margin cut, halved"""
    data = SHARED
    x0, y0, x1, y1 = box
    cx0, cy0 = x0 - MARGIN, y0 - MARGIN
    w, hh = (x1 - x0 + 2 * MARGIN) * K, (y1 - y0 + 2 * MARGIN) * K
    info, ids = data["info"], data["ids"]
    # (each pixel's place on the island, in cells)
    gy = (np.arange(hh, dtype=np.float32) + cy0 * K)[:, None] / K
    gx = (np.arange(w, dtype=np.float32) + cx0 * K)[None] / K
    gy, gx = np.broadcast_to(gy, (hh, w)), np.broadcast_to(gx, (hh, w))

    def at(a, order=1):
        return nd.map_coordinates(a.astype(np.float32), [gy, gx], order=order, mode="nearest")

    def noise(size, seed):
        """Smooth, its bumps `size` pixels wide, the same whatever the tile"""
        far = 64
        rows = (info["rows"] + 2 * far) * K // size + 4
        cols = (info["cols"] + 2 * far) * K // size + 4
        grid = np.random.default_rng(seed).standard_normal((rows, cols)).astype(np.float32)
        top_, left = int((cy0 + far) * K / size), int((cx0 + far) * K / size)
        a, b = max(0, top_ - 6), max(0, left - 6)
        part = nd.gaussian_filter(grid[a:top_ + hh // size + 10, b:left + w // size + 10], 0.7)
        return nd.map_coordinates(part, [(gy + far) * K / size - a, (gx + far) * K / size - b],
                                  order=3, mode="nearest") * 1.6

    broad, mid, fine = noise(60, 6), noise(18, 7), noise(6, 8)
    h = at(data["h"])
    # ---- the ground: the biomes, their edges ragged, their stains
    ragx, ragy = noise(26, 1) * 0.9 + noise(9, 2) * 0.45, noise(26, 3) * 0.9 + noise(9, 4) * 0.45
    rows, cols = data["ground"].shape
    biome = data["ground"][np.clip((gy + ragy).round().astype(int), 0, rows - 1),
                           np.clip((gx + ragx).round().astype(int), 0, cols - 1)]
    palette = np.array([GROUND.get(b["id"], b["color"]) for b in info["biomes"]], np.float32)
    ground = palette[biome]
    ground = np.stack([nd.gaussian_filter(ground[..., k], 1.6) for k in range(3)], -1)
    ground *= (1 + 0.07 * broad + 0.055 * mid + 0.035 * fine)[..., None]
    ground = mix(ground, (214, 196, 110), np.clip(broad * 0.5 + mid * 0.4 - 0.35, 0, 0.22)
                 * (biome == ids.index("meadow")))
    # (the steep slopes bare: the biome's rock, bluish under the snow)
    sy, sx = np.gradient(h, P)
    snow = nd.gaussian_filter((biome == ids.index("snow")).astype(np.float32), 3)
    rock = mix(mix(ground * 0.72, (138, 122, 108), np.full(h.shape, 0.6)),
               (158, 164, 188), snow * 0.9)
    bare = smooth(0.6, 1.15, np.hypot(sx, sy) + 0.08 * mid) * (1 - 0.35 * snow)
    ground = ground + (rock - ground) * bare[..., None]
    # ---- the painted grounds (circuits, fields, streets)
    decals = Image.new("RGBA", (w, hh), (0, 0, 0, 0))
    for d in info["decals"]:
        x, y, s = d["x"] / P - cx0 * K, d["y"] / P - cy0 * K, d["size"] / P
        if x > w or y > hh or x + s < 0 or y + s < 0:
            continue
        rx, ry, rw, rh = d["rect"]
        page = data["pages"][d["page"]].crop((rx, ry, rx + rw, ry + rh))
        page = np.array(page.resize((round(s), round(s)), Image.LANCZOS), np.float32)
        # (its edges faded into the ground, wider than in the game where they are there)
        side = np.minimum(np.arange(len(page)), np.arange(len(page))[::-1]) + 0.5
        fade = max(1, d["fade"] * 1.5 / P)
        page[..., 3] *= smooth(0, fade, np.minimum(side[:, None], side[None]))
        one = Image.new("RGBA", (w, hh), (0, 0, 0, 0))
        one.paste(Image.fromarray(page.astype(np.uint8)), (round(x), round(y)))
        decals = Image.alpha_composite(decals, one)
    decals = np.asarray(decals, np.float32)
    ground = mix(ground, decals[..., :3], decals[..., 3] / 255 * 0.95)
    # ---- the fresh waters, the ice, the lava
    river = at(data["river"]) > 0.55
    ice = at(data["wet"] & (data["biome"] == ids.index("snow"))) > 0.5
    depth = nd.distance_transform_edt(river) / K
    water = mix(np.full((hh, w, 3), (92, 196, 214), np.float32), (38, 120, 190),
                smooth(0.6, 4.5, depth + 0.5 * mid))
    for t in info["waterTints"]:
        inside = ((gx * CELL >= t["x"]) & (gx * CELL <= t["x"] + t["width"])
                  & (gy * CELL >= t["y"]) & (gy * CELL <= t["y"] + t["height"]))
        water = mix(water, t["color"], inside * 0.55)
    water = mix(water * (1 + 0.05 * fine)[..., None], (235, 250, 250), (depth < 0.45) * 0.55)
    water = np.where(ice[..., None], np.array((206, 230, 244)) * (1 + 0.03 * mid)[..., None],
                     water)
    ground = np.where(river[..., None], water, ground)
    lava = at((data["flags"] & 128) > 0) > 0.5
    melt = np.full((hh, w, 3), info["lavaColor"], np.float32)
    for t in info["lavaTints"]:
        inside = ((gx * CELL >= t["x"]) & (gx * CELL <= t["x"] + t["width"])
                  & (gy * CELL >= t["y"]) & (gy * CELL <= t["y"] + t["height"]))
        melt = np.where(inside[..., None], np.array(t["color"], np.float32), melt)
    ground = np.where(lava[..., None], melt * (1 + 0.08 * mid)[..., None], ground)
    # ---- the roads, then the props over them
    road = lines(info, cx0, cy0, w, hh)
    ground = mix(ground, road[..., :3], road[..., 3] / 255)
    top, color, normal = splat(data, h, cx0, cy0, w, hh)
    built = top > h - 1
    high = np.where(built, np.maximum(top, h), h)
    # ---- the light: one low sun, its shadows, the hollows darker
    n = np.stack([-sx, -sy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    n = np.where(river[..., None], (0, 0, 1), n)
    n = np.where(built[..., None], normal * np.array((1, 1, 1.15)), n)
    lit = np.clip((n * SUN).sum(-1) / SUN[2], 0, 1.75)
    ux, uy = SUN[:2] / np.hypot(*SUN[:2])
    shadow = np.zeros((hh, w), np.float32)
    for away in [*range(2, 40, 2), *range(40, 220, 6)]:
        caster = nd.shift(high, (-uy * away, -ux * away), order=0, mode="nearest")
        shadow = np.maximum(shadow, np.clip((caster - high - 1.2 - away * P * SUN_DROP) / 3,
                                            0, 1))
    shadow = nd.gaussian_filter(shadow, 0.7)
    hollow = (np.clip((nd.gaussian_filter(high, 9) - high) / 40, -0.6, 1)
              + np.clip((nd.gaussian_filter(h, 45) - h) / 220, -0.5, 0.6))
    light = (0.66 + 0.36 * lit) * (1 - 0.34 * shadow) * (1 - 0.12 * hollow)
    # (the lava lights itself)
    light = np.where(lava & ~built, 1.05, light)
    warm, cool = np.array((1.06, 1.01, 0.90)), np.array((0.92, 0.98, 1.14))
    sunny = np.clip(lit * (1 - shadow) / 1.2, 0, 1)[..., None]
    out = np.where(built[..., None], color, ground) * light[..., None] * (
        cool + (warm - cool) * sunny)
    # (an inked line at the foot of what stands: the drawn style's)
    edge = np.clip((nd.maximum_filter(high, 3) - high - 7) / 16, 0, 1) * ~river
    out = mix(out, (34, 30, 52), edge * 0.42)
    # (the roads readable through the shadows and the leaves)
    out = mix(out, np.where(road[..., 3:] > 0, road[..., :3], out), road[..., 3] / 255 * 0.62)
    # ---- the sea: pale on the shores, a line of foam, deep and even at the edges
    land = at(data["land"]) + noise(10, 5) * 0.05
    isle = land > 0.5
    off = np.where(isle, 0, np.maximum(at(data["offshore"]), 0))
    close = nd.distance_transform_edt(~isle) / K
    off = np.where(close < 12, close, np.maximum(off, 12))
    reach = off + noise(24, 9) * 1.1 + noise(8, 10) * 0.4
    sea = mix(np.full((hh, w, 3), (116, 214, 208), np.float32), (46, 150, 192),
              smooth(1, 8, reach))
    sea = mix(sea, (38, 116, 180), smooth(7, 24, reach))
    sea = mix(sea, DEEP_SEA, smooth(24, 70, reach))
    sea *= 1 + ((0.035 * mid + 0.03 * broad) * (1 - smooth(24, 66, reach)))[..., None]
    sea = mix(sea, (240, 252, 250), np.clip(1 - np.abs(close - 0.5) / 0.45, 0, 1) * 0.9)
    sea = mix(sea, (225, 248, 248), np.clip(1 - np.abs(close - 2.6 - noise(14, 11) * 0.8)
                                            / 0.28, 0, 1) * 0.45 * (noise(12, 12) > -0.2))
    sea *= (1 - 0.35 * shadow)[..., None]
    out = np.where((~isle & ~built)[..., None], sea, out)
    rim = np.minimum(np.minimum(gx, info["cols"] - gx), np.minimum(gy, info["rows"] - gy))
    out = np.where((isle | built)[..., None], out, mix(out, DEEP_SEA,
                                                       1 - smooth(1, SEA_EDGE, rim)))
    m = MARGIN * K
    return box, np.clip(out[m:hh - m, m:w - m] + 0.5, 0, 255).astype(np.uint8)


def write_index(folder, levels, info, biome):
    index = {"size": SQUARE, "levels": levels, **zones(info, biome)}
    with open(os.path.join(folder, "index.json"), "w") as f:
        json.dump(index, f, separators=(",", ":"), ensure_ascii=False)


def cut(image, info, folder):
    """The image's squares at each level, and their index"""
    shutil.rmtree(folder, ignore_errors=True)
    levels, weight = [], 0
    for scale in LEVELS:
        size = (image.width * P // scale, image.height * P // scale)
        level = image if size == image.size else image.resize(size, Image.LANCZOS)
        os.makedirs(os.path.join(folder, str(scale)))
        there = []
        for row in range(math.ceil(level.height / SQUARE)):
            for column in range(math.ceil(level.width / SQUARE)):
                x, y = column * SQUARE, row * SQUARE
                part = level.crop((x, y, min(x + SQUARE, level.width),
                                   min(y + SQUARE, level.height)))
                if np.abs(np.asarray(part, int) - DEEP_SEA).max() <= 3:
                    continue
                path = os.path.join(folder, str(scale), f"{column}-{row}.webp")
                part.save(path, quality=QUALITY, method=6)
                weight += os.path.getsize(path)
                there.append(f"{column}-{row}")
        levels.append({"scale": scale, "tiles": there})
        print(f"niveau {scale} : {len(there)} tuiles")
    write_index(folder, levels, info, SHARED["biome"])
    print(weight // 1024, "Ko de tuiles")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--box", type=int, nargs=4)
    parser.add_argument("--out")
    parser.add_argument("--zones", action="store_true")
    args = parser.parse_args()
    if bool(args.box) != bool(args.out):
        parser.error("--box and --out go together")
    folder = os.path.join(ISLAND, "map")
    if args.zones:
        info, _, _, biome, _ = load()
        old = json.load(open(os.path.join(folder, "index.json")))
        write_index(folder, old["levels"], info, biome)
        return
    os.makedirs(os.path.dirname(FLOOR), exist_ok=True)
    load()[1].astype(np.float32).tofile(FLOOR)
    subprocess.run(["node", os.path.join(HERE, "map_models.mjs")], check=True)
    SHARED.update(prepare())
    if SHARED["unknown"]:
        print("sans modèle (non peints) :", ", ".join(sorted(SHARED["unknown"])))
    info = SHARED["info"]
    x0, y0, x1, y1 = args.box or (0, 0, info["cols"], info["rows"])
    tiles = [(x, y, min(x + TILE, x1), min(y + TILE, y1))
             for y in range(y0, y1, TILE) for x in range(x0, x1, TILE)]
    image = np.zeros(((y1 - y0) * K, (x1 - x0) * K, 3), np.uint8)
    with Pool(JOBS) as pool:
        for (ax, ay, bx, by), part in pool.imap_unordered(paint, tiles):
            image[(ay - y0) * K:(by - y0) * K, (ax - x0) * K:(bx - x0) * K] = part
    image = Image.fromarray(image)
    if args.out:
        image.save(args.out)
    else:
        cut(image, info, folder)


if __name__ == "__main__":
    import multiprocessing
    multiprocessing.set_start_method("fork")
    main()
