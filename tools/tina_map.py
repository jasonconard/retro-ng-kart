"""Circuit Tina: a modern racing circuit (its classic look kept: red and white kerbs,
green meadow, chequered flags, tyre stacks, grandstands) with three anti-gravity
sections, where the road curls up into a banked wall and the karts ride it (the
engine's `antiGravity`, src/app/engine/world/antigravity.ts: the physics stays on the
flat map, the drawing lays the road, the karts and the camera on the curled surface).

The lap (clockwise, its start straight along the north side heading east):

- the start straight, the grandstand along its north side, the pits in its infield;
- « La Paroi »: a long right-hander round the east side whose outer half curls up
  into a near-vertical wall (88°), a grandstand in its infield facing it;
- « Les Esses »: a quick left-right kink back west across the middle;
- « Le Toboggan »: a banked left-hander (55°) down the middle;
- a short straight east, then « L'Épingle Magnétique »: a banked hairpin (75°) round
  the south-east corner;
- the back straight west along the south side (a grandstand in its infield), the last
  corner up the west side and the diagonal into the start straight (the island's spur
  road meets it there: tools/hub, its site).

Everything is drawn here (numpy, Pillow; the theme's textures: tools/circuits/assets/
tina/): the map (meadow, asphalt, kerbs, the sections' blue road, neon edges and
chevrons), the grounds (red: speed; 0 the walls: the curled walls' back, the
buildings, the sprites), the pits' facade and the JSON (checkpoints, sprites,
buildings, the anti-gravity sections).

usage: <python with numpy, scipy, pillow> tools/tina_map.py [--preview out.png]
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent / "src/assets"
SOURCES = Path(__file__).resolve().parent / "circuits/assets/tina"
CID = "tina"
SIZE = 1280

#: The road's half width, its kerbs (px)
HALF = 54
CURB = 6
#: The anti-gravity sections' wall: its back's thickness in the grounds (a wall, px)
WALL_BACK = 6
#: Kerb blocks along the track (px)
CURB_BLOCK = 14
#: Chevrons on the sections' road: their spacing along it (px)
CHEVRON = 56

#: The colours (the theme's asphalt and kerbs; the sections' blue road and neon)
ASPHALT = [(32, 36, 42), (38, 41, 48), (42, 46, 53), (47, 51, 57)]
LINE = (232, 232, 236)
KERB = [(220, 30, 40), (245, 245, 245)]
GRAV_ROAD = [(30, 38, 66), (34, 44, 74), (38, 48, 80), (42, 54, 88)]
NEON = (56, 232, 255)
NEON_DIM = (40, 120, 170)
GRAV_KERB = [(20, 26, 48), (56, 232, 255)]
CHEQUER = [(16, 16, 20), (235, 235, 240)]

#: The lap's control points (x, y, section: None or its name), a closed Catmull-Rom
#: spline through them, in driving order from the west side's middle
CONTROL = [
    (128, 900, None), (128, 640, None), (134, 450, None), (178, 330, None),
    (250, 266, None), (420, 256, None), (700, 256, None), (930, 258, None),
    # « La Paroi » (right-hander round the east side, its outer side (left) curled up)
    (1060, 286, "paroi"), (1140, 400, "paroi"), (1130, 540, "paroi"),
    (1020, 618, "paroi"),
    # « Les Esses »
    (870, 612, None), (740, 548, None), (600, 540, None), (480, 600, None),
    # « Le Toboggan » (left-hander, its outer side (right) curled up)
    (404, 716, "toboggan"), (428, 860, "toboggan"), (560, 922, "toboggan"),
    (780, 930, None),
    # « L'Épingle Magnétique » (right-hand hairpin, its left curled up)
    (980, 944, "epingle"), (1112, 1020, "epingle"), (1124, 1140, "epingle"),
    (1000, 1196, "epingle"),
    # The back straight, the last corner
    (720, 1186, None), (420, 1176, None), (232, 1140, None), (144, 1040, None),
]
#: The sections: the side that rises (1 the driving direction's right, -1 its left),
#: the greatest angle (degrees), the flat share of the road from its low edge, the
#: ramps in and out (px along the track)
SECTIONS = {
    "paroi": {"side": -1, "angle": 88, "flat": 0.3, "ramp": 120},
    "toboggan": {"side": 1, "angle": 55, "flat": 0.4, "ramp": 100},
    "epingle": {"side": -1, "angle": 75, "flat": 0.3, "ramp": 100},
}
#: The start (map px: the karts' grid behind it) and the finish line ahead of it (px)
START = (340, 256)
FINISH_AHEAD = 48
#: Checkpoints: about this far apart along the lap (px), their reach past the road
CHECK_STEP = 230
CHECK_REACH = 34

#: The buildings (x0, y0, x1, y1 map px, height, facade): the grandstands (the
#: theme's walled stands: the hub's grandstands too, but those along the start
#: straight, `stand`, and the pits: the hub lays the venue's own there, tina_ring.py)
BUILDINGS = [
    ((420, 136, 660, 178), 48, "stand"),
    ((720, 140, 900, 178), 40, "stand"),
    ((930, 380, 990, 520), 44, "wall"),
    ((520, 1050, 780, 1092), 40, "wall"),
    ((380, 338, 700, 376), 22, "pits"),
]
#: Decor sprites: name, image, size, how many, their spread off the kerbs (px)
DECOR = [
    {"name": "flag", "image": "flag", "width": 7, "height": 20, "count": 26,
     "spread": (16, 46)},
    {"name": "tires", "image": "tires", "width": 12, "height": 12, "count": 34,
     "spread": (14, 40)},
]

rng = random.Random(2026)


# ---- The track ----


def catmull(points, step=2.0):
    """Closed Catmull-Rom spline: samples (x, y), the control segment of each"""
    n = len(points)
    xy, seg = [], []
    for i in range(n):
        p0, p1, p2, p3 = (np.array(points[(i + k) % n][:2], float) for k in (-1, 0, 1, 2))
        count = max(2, int(np.linalg.norm(p2 - p1) / step))
        for k in range(count):
            t = k / count
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                       + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            xy.append(q)
            seg.append(i + t)
    return np.array(xy), np.array(seg)


def track():
    """The lap's samples (~2 px apart), from the start: xy, arc, ways, sections"""
    xy, seg = catmull(CONTROL)
    start = int(np.argmin(np.hypot(xy[:, 0] - START[0], xy[:, 1] - START[1])))
    xy = np.roll(xy, -start, axis=0)
    seg = np.roll(seg, -start)
    steps = np.hypot(*(np.roll(xy, -1, axis=0) - xy).T)
    arc = np.concatenate([[0], np.cumsum(steps)[:-1]])
    total = float(steps.sum())
    way = np.roll(xy, -2, axis=0) - np.roll(xy, 2, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    # The sections: from their first control point's arc to their last's, the ramps
    # on both sides
    sections = []
    n = len(CONTROL)
    for name, spec in SECTIONS.items():
        idx = [i for i, c in enumerate(CONTROL) if c[2] == name]
        first = np.argmin(np.abs(seg - idx[0]))
        last = np.argmin(np.abs(seg - idx[-1]))
        a = arc[first] - spec["ramp"]
        b = arc[last] + spec["ramp"]
        sections.append(dict(spec, name=name, a=a, b=b))
    del n
    return {"xy": xy, "arc": arc, "total": total, "way": way, "sections": sections}


def section_of(t, s):
    """The section at arc s (px from the start), None"""
    for sec in t["sections"]:
        if sec["a"] <= s <= sec["b"]:
            return sec
    return None


def fields(t):
    """For every map pixel: its nearest sample, its signed offset (px, + right of the
    driving direction), its arc"""
    xy, way = t["xy"], t["way"]
    tree = cKDTree(xy)
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    pts = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], axis=1)
    dist, idx = tree.query(pts)
    w = way[idx]
    rel = pts - xy[idx]
    # right of the way (map y down): (-wy, wx)
    side = rel[:, 0] * -w[:, 1] + rel[:, 1] * w[:, 0]
    along = rel[:, 0] * w[:, 0] + rel[:, 1] * w[:, 1]
    s = (t["arc"][idx] + along) % t["total"]
    shape = (SIZE, SIZE)
    return {"dist": dist.reshape(shape), "d": side.reshape(shape), "s": s.reshape(shape),
            "idx": idx.reshape(shape)}


# ---- Painting ----


def tiled(image, size=SIZE):
    tex = np.array(image.convert("RGB"))
    reps = (size // tex.shape[0] + 1, size // tex.shape[1] + 1, 1)
    return np.tile(tex, reps)[:size, :size]


def chunky(seed, block=2):
    cells = -(-SIZE // block)
    small = np.random.default_rng(seed).random((cells, cells))
    return np.kron(small, np.ones((block, block)))[:SIZE, :SIZE]


def pick(noise, colors):
    colors = np.array(colors, np.uint8)
    k = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    return colors[k]


def section_masks(t, f):
    """Per pixel: its section's index (-1 none), its offset toward the rising side"""
    sec = np.full(f["s"].shape, -1)
    u = np.zeros(f["s"].shape)
    for k, spec in enumerate(t["sections"]):
        a, b = spec["a"], spec["b"]
        inside = (f["s"] >= a) & (f["s"] <= b) & (f["dist"] < HALF + CURB + 40)
        sec[inside] = k
        u[inside] = f["d"][inside] * spec["side"]
    return sec, u


def paint(t, f):
    d, s = f["d"], f["s"]
    ad = np.abs(d)
    sec, u = section_masks(t, f)
    grav = sec >= 0
    image = tiled(Image.open(SOURCES / "off.png"))
    road = ad <= HALF
    kerb = (ad > HALF) & (ad <= HALF + CURB)
    noise = chunky(11)
    image[road] = pick(noise, ASPHALT)[road]
    image[road & grav] = pick(noise, GRAV_ROAD)[road & grav]
    # Kerbs: red and white blocks along the lap; on the sections dark and neon
    block = (np.floor(s / CURB_BLOCK).astype(int) % 2)
    image[kerb] = np.array(KERB, np.uint8)[block][kerb]
    image[kerb & grav] = np.array(GRAV_KERB, np.uint8)[block][kerb & grav]
    # The edge lines (white; neon on the sections, a dimmer line where the road curls)
    edge = (ad > HALF - 4) & (ad <= HALF - 2)
    image[edge & ~grav] = LINE
    image[edge & grav] = NEON
    for k, spec in enumerate(t["sections"]):
        u0 = -HALF + spec["flat"] * 2 * HALF
        here = sec == k
        image[here & (np.abs(u - u0) < 1.2) & road] = NEON_DIM
        # Chevrons pointing the way, on the curled part (its middle)
        mid = (u0 + HALF) / 2
        phase = ((s - spec["a"]) % CHEVRON)
        across = np.abs(u - mid)
        chevron = here & road & (across < 16) & (np.abs(phase - 30 + across * 0.6) < 2.5)
        image[chevron] = NEON
    # The start line (on the grid's first place) and the chequered finish line
    xy = t["xy"]
    finish = int(np.searchsorted(t["arc"], FINISH_AHEAD))
    fs = t["arc"][finish]
    across = (d + HALF) // 6
    along = (s - fs) // 6
    cheq = road & (s >= fs) & (s < fs + 12)
    image[cheq] = np.array(CHEQUER, np.uint8)[((across + along) % 2).astype(int)][cheq]
    line = road & (np.abs(s - 0) < 1.5)
    image[line] = LINE
    # (the grid's places behind the start (race.service.ts: two columns 22 px either
    # side, rows 20 px apart, the right one 10 px further back): a short white mark
    # across in front of each)
    for k in range(8):
        back = (k // 2) * 20 + (k % 2) * 10 - 6
        lateral = -22 if k % 2 == 0 else 22
        gs = (t["total"] - back) % t["total"]
        mark = road & (np.abs(s - gs) < 1.2) & (np.abs(d - lateral) < 8)
        image[mark] = LINE
    del xy
    return image, sec, u


def check_buildings(f):
    """The buildings off the road and its kerbs (12 px at least)"""
    for (x0, y0, x1, y1), _, facade in BUILDINGS:
        near = f["dist"][y0:y1, x0:x1].min()
        if near < HALF + CURB + 12:
            raise SystemExit(f"{facade} box {(x0, y0, x1, y1)}: {near:.0f} px from the "
                             "centreline")


def grounds_image(t, f, sec, u, sprites):
    ad = np.abs(f["d"])
    g = np.zeros((SIZE, SIZE, 3), np.uint8)
    g[..., 0] = 153
    g[ad <= HALF + CURB, 0] = 255
    # The curled walls' back: a wall just past their kerbs
    for k in range(len(t["sections"])):
        here = (sec == k) & (u > HALF + CURB) & (u <= HALF + CURB + WALL_BACK)
        g[here, 0] = 0
    for (x0, y0, x1, y1), _, _ in BUILDINGS:
        g[y0:y1, x0:x1, 0] = 0
    for spots in sprites.values():
        for x, y in spots:
            g[max(0, y - 3):y + 4, max(0, x - 3):x + 4, 0] = 0
    # The map's border: walls
    g[:4, :, 0] = g[-4:, :, 0] = g[:, :4, 0] = g[:, -4:, 0] = 0
    # (grey: its red the speed, as the built circuits' grounds; the road white)
    g[..., 1] = g[..., 2] = g[..., 0]
    return g


def pits_facade():
    """The pits' wall (64 px: 2 texture px per map px): white, a red band on top, the
    garages' grey roller doors, small windows over them"""
    w, h = 64, 48
    img = Image.new("RGB", (w, h), (236, 236, 240))
    dr = ImageDraw.Draw(img)
    dr.rectangle((0, 0, w - 1, 7), fill=(210, 32, 44))
    dr.rectangle((0, 8, w - 1, 9), fill=(250, 250, 250))
    for x in (4, 36):
        dr.rectangle((x, 22, x + 23, h - 1), fill=(118, 124, 136))
        for y in range(24, h, 4):
            dr.line((x, y, x + 23, y), fill=(98, 104, 116))
        dr.rectangle((x + 2, 13, x + 21, 18), fill=(70, 110, 150))
        dr.line((x + 2, 13, x + 21, 13), fill=(150, 190, 220))
    dr.rectangle((0, h - 2, w - 1, h - 1), fill=(60, 60, 66))
    return img


# ---- Decor, checkpoints ----


def decor(t, f, sec):
    """The flags and tyre stacks off the kerbs: not on the sections' rising side (the
    walls), off the buildings, apart"""
    xy, way = t["xy"], t["way"]
    sprites = {}
    taken = []
    for item in DECOR:
        spots = []
        tries = 0
        while len(spots) < item["count"] and tries < 6000:
            tries += 1
            i = rng.randrange(len(xy))
            sgn = rng.choice((-1, 1))
            off = HALF + CURB + rng.uniform(*item["spread"])
            x = xy[i][0] + -way[i][1] * off * sgn
            y = xy[i][1] + way[i][0] * off * sgn
            xi, yi = int(round(x)), int(round(y))
            if not (12 < xi < SIZE - 12 and 12 < yi < SIZE - 12):
                continue
            if f["dist"][yi, xi] < HALF + CURB + 12:
                continue
            spec = section_of(t, t["arc"][i])
            if spec is not None and sgn == spec["side"]:
                continue
            if sec[yi, xi] >= 0 and f["dist"][yi, xi] < HALF + CURB + WALL_BACK + 20:
                continue
            if any(x0 - 10 <= xi <= x1 + 10 and y0 - 10 <= yi <= y1 + 10
                   for (x0, y0, x1, y1), _, _ in BUILDINGS):
                continue
            if any(math.hypot(xi - a, yi - b) < 24 for a, b in taken):
                continue
            spots.append((xi, yi))
            taken.append((xi, yi))
        sprites[item["name"]] = spots
    return sprites


def across(t, i, length):
    x, y = t["xy"][i]
    wx, wy = t["way"][i]
    nx, ny = -wy, wx
    return {"a": {"x": round(x - nx * length), "y": round(y - ny * length)},
            "b": {"x": round(x + nx * length), "y": round(y + ny * length)}}


def checkpoints(t):
    arc, total = t["arc"], t["total"]
    out = []
    k = 1
    while k * CHECK_STEP < total - 140:
        i = int(np.searchsorted(arc, k * CHECK_STEP))
        out.append(across(t, i, HALF + CHECK_REACH))
        k += 1
    out.append(across(t, int(np.searchsorted(arc, FINISH_AHEAD)), HALF + 22))
    return out


def zones(t):
    """The engine's anti-gravity sections: their centreline (~8 px apart), road"""
    xy, arc, total = t["xy"], t["arc"], t["total"]
    out = []
    for spec in t["sections"]:
        pts = []
        s = spec["a"]
        while s <= spec["b"]:
            i = int(np.searchsorted(arc, s % total)) % len(xy)
            pts.append([round(float(xy[i][0]), 1), round(float(xy[i][1]), 1)])
            s += 8
        out.append({"points": pts, "half": HALF, "curb": CURB, "side": spec["side"],
                    "angle": spec["angle"], "flat": spec["flat"], "ramp": spec["ramp"]})
    return out


def centerline():
    """The lap's centreline (map px, a closed loop in driving order): the hub lays the
    track with it (tools/hub/circuits.py)"""
    t = track()
    return [(float(x), float(y)) for x, y in t["xy"][::4]]


def heading(dx, dy):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(dx, dy)) + 360) % 360


def main():
    preview = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--preview" else None
    t = track()
    f = fields(t)
    check_buildings(f)
    image, sec, u = paint(t, f)
    sprites = decor(t, f, sec)
    grounds = grounds_image(t, f, sec, u, sprites)
    maps = ROOT / "img/maps"
    Image.fromarray(image).save(maps / f"{CID}.png", optimize=True)
    Image.fromarray(grounds).save(maps / f"{CID}-grounds.png", optimize=True)
    Image.open(SOURCES / "background.png").convert("RGB").save(
        maps / f"{CID}-background.png", optimize=True)
    Image.open(SOURCES / "wall.png").convert("RGB").save(
        ROOT / f"img/buildings/facade-{CID}-wall.png", optimize=True)
    pits_facade().save(ROOT / f"img/buildings/facade-{CID}-pits.png", optimize=True)
    for item in DECOR:
        Image.open(SOURCES / f"{item['image']}.png").convert("RGBA").save(
            ROOT / f"img/sprites/{CID}-{item['image']}.png", optimize=True)
    if preview:
        Image.fromarray(image).resize((800, 800), Image.LANCZOS).save(preview)

    xy = t["xy"]
    dx, dy = xy[3] - xy[0]
    data = {
        "id": CID,
        "name": "Circuit Tina",
        "map": f"assets/img/maps/{CID}.png",
        "normales": f"assets/img/maps/{CID}-grounds.png",
        "background": f"assets/img/maps/{CID}-background.png",
        "backgroundTop": "#86c3f0",
        "backgroundBottom": "#86c3f0",
        "bgColor": "#86c3f0",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": round(float(xy[0][0])), "y": round(float(xy[0][1]))},
        "direction": round(heading(dx, dy)),
        "mapGrounds": [],
        "three": {},
        "checkpoints": checkpoints(t),
        "items": [],
        "sprites": {
            item["name"]: {
                "texfile": f"assets/img/sprites/{CID}-{item['image']}.png",
                "width": item["width"], "height": item["height"], "autorotate": True,
                "positions": [{"x": x, "y": y} for x, y in sprites[item["name"]]],
            }
            for item in DECOR
        },
        "buildings": [
            {"x": (x0 + x1) / 2, "y": (y0 + y1) / 2, "sizeX": x1 - x0, "sizeY": y1 - y0,
             "height": height, "color": 3215387, "opacity": 1, "facade": facade}
            for (x0, y0, x1, y1), height, facade in BUILDINGS
        ],
        "facades": {
            "wall": {"wall": f"assets/img/buildings/facade-{CID}-wall.png"},
            "stand": {"wall": f"assets/img/buildings/facade-{CID}-wall.png"},
            "pits": {"wall": f"assets/img/buildings/facade-{CID}-pits.png"},
        },
        "antiGravity": zones(t),
    }
    (ROOT / f"json/maps/{CID}.json").write_text(json.dumps(data, separators=(",", ":")))
    lengths = ", ".join(f"{s['name']} {s['b'] - s['a']:.0f} px ({s['angle']}°)"
                        for s in t["sections"])
    print(f"{CID}: lap {t['total']:.0f} px, sections {lengths}, "
          f"{len(data['checkpoints'])} checkpoints, "
          f"{sum(len(v) for v in sprites.values())} sprites")


if __name__ == "__main__":
    main()
