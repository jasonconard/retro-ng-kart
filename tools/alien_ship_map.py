"""Builds the Alien Ship circuit (Dark Bald's home): map, grounds, heights and JSON.

Indoors: gloomy corridors of metal plates, a reactor hall around a bottomless pit, a lab
full of pillars. The floors come from a PixelLab Wang tileset (plates ↔ grating, 32px
tiles); the walls are boxes (low poly, like the other circuits) with PixelLab facades,
filling everything that is not a corridor or a room. The pit is drawn here, in colors of
its own (the engine's "water": the karts fall in), lower than the floor (the heightmap:
the karts fly over its edge before falling). Green slime puddles slow the karts down.

usage: python3 tools/alien_ship_map.py [<tilesets dir> <textures dir>]
  (default: tools/alien-ship/tilesets and tools/alien-ship/textures)
  <tilesets dir>/plates-grating.png/.json
  <textures dir>/<background|wall-panels|wall-bulkhead|wall-alien|pillar|pylon>.png
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

TILE = 32
TILES = 40
SIZE = TILE * TILES  # 1280 px
D, G = "D", "G"  # deck plates, grating

# ---- Layout (tile units: x0, y0, x1, y1, the end excluded) ----

CORRIDORS = [
    (3, 3, 37, 7),  # north, from the start to the east
    (33, 3, 37, 19),  # east, down to the reactor
    (3, 33, 17, 37),  # south, from the reactor to the west
    (3, 3, 7, 37),  # west, back up to the start
]
ROOMS = [  # grating floors
    (17, 19, 37, 37),  # the reactor hall
    (3, 13, 15, 27),  # the lab
]
# Walls jutting out (a chicane in the north corridor), pillars of the lab
CHICANE = [(14, 3, 17, 5), (22, 5, 25, 7)]
PILLARS = [(4, 15, 6, 17), (9, 18, 11, 20), (4, 21, 6, 23), (9, 24, 11, 26)]

# The pit in the middle of the reactor hall (map pixels)
PIT_CENTER = (27 * TILE, 28 * TILE)
PIT_RADIUS = 138
PIT_DEPTH = -4.0  # world units under the floor
HEIGHT_SCALE = 4
# Its colors (only there: the engine's water), the glowing rim around
PIT_COLORS = ["#04010a", "#090216", "#110422"]
PIT_RIM = (61, 255, 143)

# Slime puddles: (x, y, radius) map pixels, slow (0.6)
SLIME = [(560, 150, 22), (1110, 300, 20), (300, 1110, 24), (150, 900, 18)]
SLIME_COLORS = [(54, 140, 34), (86, 196, 46), (140, 238, 80)]

START = (8 * TILE, 5 * TILE)
DIRECTION = 90  # heading east

# Lap: in order after the start, the last one just past the start line
CHECKPOINTS = [
    ((640, 96), (640, 224)),
    ((1056, 384), (1184, 384)),
    ((PIT_CENTER[0] + PIT_RADIUS, 896), (1184, 896)),
    ((864, PIT_CENTER[1] + PIT_RADIUS), (864, 1184)),
    ((320, 1056), (320, 1184)),
    ((96, 640), (480, 640)),
    ((96, 288), (224, 288)),
    ((288, 96), (288, 224)),
]

WALL_HEIGHTS = [84, 96, 110]


def inside(rects, x, y):
    return any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in rects)


def drivable_tile(tx, ty):
    """The tile can be driven on (a corridor or a room, not a wall jutting out)"""
    return inside(CORRIDORS + ROOMS, tx, ty) and not inside(CHICANE + PILLARS, tx, ty)


def terrain(vx, vy):
    """Terrain of a vertex: grating in the rooms (all 4 tiles around), else plates"""
    tiles = [(vx - 1, vy - 1), (vx, vy - 1), (vx - 1, vy), (vx, vy)]
    return G if all(inside(ROOMS, tx, ty) for tx, ty in tiles) else D


# ---- Ground ----


def load_tiles(folder: Path):
    sheet = Image.open(folder / "plates-grating.png").convert("RGBA")
    meta = json.loads((folder / "plates-grating.json").read_text())
    table = {}
    for tile in meta["tileset_data"]["tiles"]:
        c = tile["corners"]
        key = tuple(D if c[k] == "lower" else G for k in ("NW", "NE", "SW", "SE"))
        box = tile["bounding_box"]
        table[key] = sheet.crop(
            (box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"])
        )
    return table


def draw_ground(tiles):
    image = Image.new("RGBA", (SIZE, SIZE))
    for ty in range(TILES):
        for tx in range(TILES):
            corners = (
                terrain(tx, ty),
                terrain(tx + 1, ty),
                terrain(tx, ty + 1),
                terrain(tx + 1, ty + 1),
            )
            image.paste(tiles[corners], (tx * TILE, ty * TILE))
    return image


def hex_rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5))


def draw_pit(image):
    """The bottomless pit: dark rings, darker inside, a glowing green rim"""
    draw = ImageDraw.Draw(image)
    cx, cy = PIT_CENTER
    r = PIT_RADIUS
    draw.ellipse((cx - r - 5, cy - r - 5, cx + r + 5, cy + r + 5), fill=PIT_RIM)
    for color, share in zip(PIT_COLORS[::-1], (1, 0.72, 0.42)):
        rr = r * share
        draw.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=hex_rgb(color))


def draw_slime(image):
    draw = ImageDraw.Draw(image)
    rng = random.Random(7)
    for x, y, r in SLIME:
        # A blob: a few overlapping discs, lighter inside
        for color, share in zip(SLIME_COLORS, (1, 0.7, 0.35)):
            for _ in range(5):
                ox = rng.uniform(-r, r) * 0.35
                oy = rng.uniform(-r, r) * 0.35
                rr = r * share * rng.uniform(0.6, 0.9)
                draw.ellipse((x + ox - rr, y + oy - rr, x + ox + rr, y + oy + rr), fill=color)


def draw_markings(image):
    draw = ImageDraw.Draw(image)
    white, dark = (225, 255, 238, 255), (12, 14, 20, 255)
    # The start: a checkered line across the north corridor
    sx = START[0] + 24
    for i, y in enumerate(range(3 * TILE, 7 * TILE, 6)):
        for j in range(2):
            draw.rectangle(
                (sx + j * 6, y, sx + j * 6 + 5, y + 5),
                fill=white if (i + j) % 2 else dark,
            )


def is_slime(p):
    return p[:3] in SLIME_COLORS


def draw_grounds(image):
    """1 in the corridors and rooms, 0.6 on the slime, 0 for the walls and the pit"""
    grounds = Image.new("L", (SIZE, SIZE), 0)
    pixels = grounds.load()
    source = image.load()
    pit = {hex_rgb(c) for c in PIT_COLORS}
    for y in range(SIZE):
        for x in range(SIZE):
            if not drivable_tile(x // TILE, y // TILE):
                continue
            p = source[x, y][:3]
            if p in pit:
                continue
            pixels[x, y] = 153 if p in SLIME_COLORS else 255
    return grounds.convert("RGB")


def draw_heights():
    """128 = the floor; the pit goes down to PIT_DEPTH (a slope of a few pixels)"""
    heights = Image.new("L", (SIZE, SIZE), 128)
    pixels = heights.load()
    cx, cy = PIT_CENTER
    bottom = max(0, round(128 + PIT_DEPTH / HEIGHT_SCALE * 127))
    for y in range(cy - PIT_RADIUS - 2, cy + PIT_RADIUS + 3):
        for x in range(cx - PIT_RADIUS - 2, cx + PIT_RADIUS + 3):
            d = math.hypot(x - cx, y - cy)
            t = min(1, max(0, (PIT_RADIUS + 1 - d) / 4))
            pixels[x, y] = round(128 + (bottom - 128) * t)
    return heights


# ---- Walls: every tile that can't be driven on, merged into boxes ----


def wall_boxes():
    solid = [[not drivable_tile(x, y) for x in range(TILES)] for y in range(TILES)]
    used = [[False] * TILES for _ in range(TILES)]
    boxes = []
    for y in range(TILES):
        x = 0
        while x < TILES:
            if not solid[y][x] or used[y][x]:
                x += 1
                continue
            x1 = x
            while x1 < TILES and solid[y][x1] and not used[y][x1]:
                x1 += 1
            y1 = y + 1
            while y1 < TILES and all(
                solid[y1][i] and not used[y1][i] for i in range(x, x1)
            ):
                y1 += 1
            for j in range(y, y1):
                for i in range(x, x1):
                    used[j][i] = True
            boxes.append((x, y, x1, y1))
            x = x1
    return boxes


def facade_of(x0, y0, x1, y1):
    """The pillars, the walls of the reactor hall (alien), the doors, the panels"""
    if (x0, y0, x1, y1) in PILLARS:
        return "pillar"
    if x1 > 16 and y1 > 18:
        return "alien"
    return "bulkhead" if (x0 + y0) % 3 == 0 else "panels"


# ---- Decor ----


def pylons():
    """Lights along the corridors (against the walls) and around the pit"""
    spots = []
    for x in range(10 * TILE, 33 * TILE, 150):  # north corridor
        spots.append((x, 3 * TILE + 8))
    for y in range(9 * TILE, 19 * TILE, 150):  # east corridor
        spots.append((37 * TILE - 8, y))
    for x in range(4 * TILE, 17 * TILE, 150):  # south corridor
        spots.append((x, 37 * TILE - 8))
    for y in range(29 * TILE, 33 * TILE, 150):  # west corridor
        spots.append((3 * TILE + 8, y))
    cx, cy = PIT_CENTER
    for i in range(6):
        a = i * math.pi / 3
        spots.append(
            (round(cx + math.cos(a) * (PIT_RADIUS + 14)), round(cy + math.sin(a) * (PIT_RADIUS + 14)))
        )
    return spots


ARROWS = [(1150, 130), (1150, 175), (120, 1150), (120, 1110)]


def circuit_json():
    def box(x0, y0, x1, y1, facade):
        sx, sy = (x1 - x0) * TILE, (y1 - y0) * TILE
        height = 40 if facade == "pillar" else WALL_HEIGHTS[(x0 * 7 + y0 * 3) % 3]
        return {
            "x": x0 * TILE + sx / 2, "y": y0 * TILE + sy / 2, "sizeX": sx, "sizeY": sy,
            "height": height, "color": 3215387, "opacity": 1, "facade": facade,
        }

    def sprite(texfile, width, height, positions):
        return {
            "texfile": texfile, "width": width, "height": height, "autorotate": True,
            "positions": [{"x": x, "y": y} for x, y in positions],
        }

    return {
        "id": "alien-ship",
        "name": "Vaisseau alien",
        "map": "assets/img/maps/alien-ship.png",
        "normales": "assets/img/maps/alien-ship-grounds.png",
        "background": "assets/img/maps/alien-ship-background.png",
        "backgroundTop": "#020306",
        "backgroundBottom": "#020306",
        "bgColor": "#05070b",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": START[0], "y": START[1]},
        "direction": DIRECTION,
        "mapGrounds": [],
        "three": {},
        "checkpoints": [
            {"a": {"x": a[0], "y": a[1]}, "b": {"x": b[0], "y": b[1]}}
            for a, b in CHECKPOINTS
        ],
        "items": [],
        "sprites": {
            "pylon": sprite("assets/img/sprites/alien-pylon.png", 6, 26, pylons()),
            "arrows": sprite("assets/img/sprites/arrow.png", 20, 20, ARROWS),
        },
        "buildings": [box(*b, facade_of(*b)) for b in wall_boxes()],
        "water": {"colors": PIT_COLORS, "tolerance": 0, "respawnDelay": 2200},
        "lighting": {
            "ambient": 0.5,
            "ambientColor": "#5f9a8a",
            "minKartLight": 0.5,
            "flicker": True,
            "lights": [
                {"sprite": "pylon", "color": "#4dffa0", "radius": 70, "intensity": 1.6,
                 "headX": 0, "headZ": 23, "glow": 10, "flicker": 0.6},
                {"sprite": "arrows", "color": "#ff5fa8", "radius": 28, "intensity": 0.7,
                 "headX": 0, "headZ": 10, "glow": 30, "glowColor": "#6a1a44"},
            ],
            "skyLight": 0.55,
        },
        "facades": {
            "panels": {"wall": "assets/img/buildings/facade-alien-panels.png"},
            "bulkhead": {"wall": "assets/img/buildings/facade-alien-bulkhead.png"},
            "alien": {"wall": "assets/img/buildings/facade-alien-flesh.png"},
            "pillar": {"wall": "assets/img/buildings/facade-alien-pillar.png"},
        },
        "heightmap": "assets/img/maps/alien-ship-heights.png",
        "heightScale": HEIGHT_SCALE,
    }


def main(tilesets: Path, textures: Path):
    root = Path(__file__).resolve().parent.parent / "src/assets"
    ground = draw_ground(load_tiles(tilesets))
    draw_pit(ground)
    draw_slime(ground)
    draw_markings(ground)
    ground.convert("RGB").save(root / "img/maps/alien-ship.png", optimize=True)
    draw_grounds(ground).save(root / "img/maps/alien-ship-grounds.png", optimize=True)
    draw_heights().save(root / "img/maps/alien-ship-heights.png", optimize=True)

    Image.open(textures / "background.png").convert("RGB").save(
        root / "img/maps/alien-ship-background.png", optimize=True
    )
    for name, out in (
        ("wall-panels", "panels"),
        ("wall-bulkhead", "bulkhead"),
        ("wall-alien", "flesh"),
        ("pillar", "pillar"),
    ):
        Image.open(textures / f"{name}.png").convert("RGB").save(
            root / f"img/buildings/facade-alien-{out}.png", optimize=True
        )
    Image.open(textures / "pylon.png").convert("RGBA").save(
        root / "img/sprites/alien-pylon.png", optimize=True
    )
    (root / "json/maps/alien-ship.json").write_text(
        json.dumps(circuit_json(), separators=(",", ":"))
    )
    print("alien ship: map, grounds, heights, decor and circuit written")


if __name__ == "__main__":
    sources = Path(__file__).resolve().parent / "alien-ship"
    main(
        Path(sys.argv[1]) if len(sys.argv) > 1 else sources / "tilesets",
        Path(sys.argv[2]) if len(sys.argv) > 2 else sources / "textures",
    )
