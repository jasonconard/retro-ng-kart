"""Builds the Neon Harbour circuit: the map (pixel art ground), its grounds and its JSON.

The ground is laid out on a grid of 32px tiles from 4 Wang tilesets made with PixelLab
(one palette, the blues only in the water so the engine finds it):
    water ↔ concrete quay, water ↔ wooden pier, concrete ↔ asphalt, concrete ↔ pier.
Each vertex of the grid gets a terrain; each tile is picked by its 4 corners. A tile
with 3 terrains (where a pier meets a quay) is cut in two: each part from the tileset
joining the common terrain to the nearest other one.

The decor (low poly, like Retro City): containers and warehouses are boxes with
PixelLab facades, the lamps are the city's sprites.

usage: python3 tools/harbour_map.py [<tilesets dir> <textures dir>]
  (default: tools/harbour/tilesets and tools/harbour/textures, the PixelLab sources)
  <tilesets dir>/<water-concrete|water-planks|concrete-asphalt|concrete-planks>.png/.json
  <textures dir>/<background|container-*|warehouse|warehouse-ground|lighthouse>.png
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

TILE = 32
TILES = 40
SIZE = TILE * TILES  # 1280 px
W, C, P, A = "W", "C", "P", "A"  # water, concrete, pier planks, asphalt
SETS = {  # tileset: (lower, upper)
    "water-concrete": (W, C),
    "water-planks": (W, P),
    "concrete-asphalt": (C, A),
    "concrete-planks": (C, P),
}

# ---- Layout (vertex coordinates, inclusive ranges) ----


def terrain(x, y):
    """Terrain of a vertex of the grid (0..40)"""

    def inside(x0, x1, y0, y1):
        return x0 <= x <= x1 and y0 <= y <= y1

    roads = [
        (4, 34, 4, 6),  # north road, along the warehouses
        (4, 6, 4, 30),  # west road
        (4, 13, 28, 30),  # south-west road
        (11, 13, 18, 30),  # container yard, going south
        (11, 21, 18, 20),  # container yard, crossing
        (19, 21, 18, 30),  # down to the boardwalk
    ]
    if any(inside(*r) for r in roads):
        return A
    if inside(32, 34, 9, 30) or inside(24, 34, 28, 30):  # the pier, the boardwalk
        return P
    if inside(0, 37, 0, 8) or inside(0, 23, 0, 34):  # the quays
        return C
    return W


# The racing line through the middle of the roads (tile units), driven clockwise
CENTERLINE = [(5, 5), (33, 5), (33, 29), (20, 29), (20, 19), (12, 19), (12, 29), (5, 29)]
TRACK_HALF_WIDTH = 52  # px: the ground is fast up to here from the centerline
START = (12 * TILE, 5 * TILE)
DIRECTION = 90  # heading east

# Containers: (x, y, sizeX, sizeY, height, color), map pixels, centers
CONTAINERS = [
    # The yard between the north road and the crossing
    (300, 270, 128, 52, 64, "red"),
    (450, 270, 128, 52, 32, "blue"),
    (600, 270, 128, 52, 64, "orange"),
    (300, 350, 128, 52, 32, "green"),
    (450, 350, 128, 52, 64, "red"),
    (600, 350, 128, 52, 32, "blue"),
    (300, 430, 128, 52, 64, "blue"),
    (450, 430, 128, 52, 32, "orange"),
    (600, 430, 128, 52, 64, "green"),
    (330, 510, 128, 40, 32, "orange"),
    (520, 510, 128, 40, 64, "red"),
    (690, 510, 64, 40, 32, "green"),
    # Between the west road and the yard's road going south
    (272, 640, 52, 128, 64, "green"),
    (272, 790, 52, 128, 32, "red"),
    # Between the two roads going south
    (512, 730, 52, 128, 64, "blue"),
    (512, 880, 52, 100, 32, "orange"),
    # Along the south quay
    (200, 1050, 128, 52, 32, "blue"),
    (360, 1050, 128, 52, 64, "orange"),
    (520, 1050, 128, 52, 32, "red"),
    (680, 1050, 96, 52, 64, "green"),
]
WAREHOUSES = [  # (x, y, sizeX, sizeY, height)
    (170, 50, 260, 84, 96),
    (470, 50, 280, 84, 80),
    (780, 50, 280, 84, 96),
    (1050, 50, 180, 84, 72),
    (50, 330, 84, 300, 96),
    (50, 720, 84, 380, 80),
]
LIGHTHOUSE = (1175, 50, 44, 44, 190)

# Sprites (map pixels)
LAMPS = [(1008, y) for y in range(330, 900, 140)] + [
    (1104, y) for y in range(400, 900, 140)
] + [(x, 978) for x in range(800, 1000, 140)] + [(x, 878) for x in range(800, 1000, 140)]
LIGHTS = [(x, 100) for x in range(260, 1100, 170)] + [
    (100, y) for y in range(260, 900, 170)
] + [(x, 1000) for x in range(200, 420, 170)]
# On the outside of the right turns (the arrow points right)
ARROWS = [(1135, 140), (1135, 180), (590, 1000), (440, 1000), (110, 1000), (110, 110)]

# Lap: in order after the start, the last one just past the start line
CHECKPOINTS = [
    ((832, 80), (832, 240)),
    ((986, 544), (1126, 544)),
    ((864, 858), (864, 998)),
    ((570, 768), (710, 768)),
    ((512, 538), (512, 678)),
    ((314, 768), (454, 768)),
    ((256, 858), (256, 998)),
    ((90, 544), (230, 544)),
    ((414, 80), (414, 240)),
]


# ---- Tiles ----


def load_sets(folder: Path):
    """tiles[(lower, upper)][(NW, NE, SW, SE) terrains] = 32×32 image"""
    tiles = {}
    for name, (lower, upper) in SETS.items():
        sheet = Image.open(folder / f"{name}.png").convert("RGBA")
        meta = json.loads((folder / f"{name}.json").read_text())
        table = {}
        for tile in meta["tileset_data"]["tiles"]:
            c = tile["corners"]
            key = tuple(lower if c[k] == "lower" else upper for k in ("NW", "NE", "SW", "SE"))
            box = tile["bounding_box"]
            table[key] = sheet.crop(
                (box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"])
            )
        tiles[(lower, upper)] = table
    return tiles


def pick(tiles, corners):
    """The tile of these corners (1 or 2 terrains)"""
    kinds = set(corners)
    for pair, table in tiles.items():
        if kinds <= set(pair) and tuple(corners) in table:
            return table[tuple(corners)]
    raise ValueError(f"no tile for {corners}")


def draw_ground(tiles):
    image = Image.new("RGBA", (SIZE, SIZE))
    corners_at = [(0, 0), (TILE - 1, 0), (0, TILE - 1), (TILE - 1, TILE - 1)]
    for ty in range(TILES):
        for tx in range(TILES):
            corners = [
                terrain(tx, ty),
                terrain(tx + 1, ty),
                terrain(tx, ty + 1),
                terrain(tx + 1, ty + 1),
            ]
            kinds = set(corners)
            if len(kinds) <= 2:
                image.paste(pick(tiles, corners), (tx * TILE, ty * TILE))
                continue
            # 3 terrains: the common one (pairs with both others), each other one
            # drawn from its own tileset where its corner is the nearest
            common = next(
                k for k in kinds if all(
                    any({k, o} <= set(pair) for pair in tiles) for o in kinds - {k}
                )
            )
            others = kinds - {common}
            parts = {
                o: pick(tiles, [o if c != common else common for c in corners])
                for o in others
            }
            tile = Image.new("RGBA", (TILE, TILE))
            for py in range(TILE):
                for px in range(TILE):
                    nearest = min(
                        (i for i, c in enumerate(corners) if c != common),
                        key=lambda i: (px - corners_at[i][0]) ** 2
                        + (py - corners_at[i][1]) ** 2,
                    )
                    tile.putpixel((px, py), parts[corners[nearest]].getpixel((px, py)))
            image.paste(tile, (tx * TILE, ty * TILE))
    return image


# ---- Markings ----


def segments():
    points = [(x * TILE, y * TILE) for x, y in CENTERLINE]
    return list(zip(points, points[1:] + points[:1]))


def distance_to_line(px, py):
    best = math.inf
    for (ax, ay), (bx, by) in segments():
        dx, dy = bx - ax, by - ay
        t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        best = min(best, math.hypot(px - ax - t * dx, py - ay - t * dy))
    return best


def draw_markings(image):
    draw = ImageDraw.Draw(image)
    white, yellow, dark = (232, 232, 240, 255), (255, 200, 61, 255), (16, 16, 24, 255)
    # Dashed center lines on the asphalt
    for (ax, ay), (bx, by) in segments():
        length = math.hypot(bx - ax, by - ay)
        # (not in the turns)
        for d in range(64, int(length) - 64, 32):
            t0, t1 = d / length, min(1, (d + 14) / length)
            x0, y0 = ax + (bx - ax) * t0, ay + (by - ay) * t0
            x1, y1 = ax + (bx - ax) * t1, ay + (by - ay) * t1
            if terrain(round(x0 / TILE), round(y0 / TILE)) != A:
                continue
            if abs(bx - ax) > abs(by - ay):
                draw.rectangle((min(x0, x1), y0 - 1, max(x0, x1), y0), fill=white)
            else:
                draw.rectangle((x0 - 1, min(y0, y1), x0, max(y0, y1)), fill=white)
    # The start: a checkered line across the north road
    sx = START[0] + 24
    for i, y in enumerate(range(5 * TILE - 48, 5 * TILE + 48, 6)):
        for j in range(2):
            draw.rectangle(
                (sx + j * 6, y, sx + j * 6 + 5, y + 5),
                fill=white if (i + j) % 2 else dark,
            )
    # Hazard stripes where the road meets the pier
    for x in range(32 * TILE - 48, 34 * TILE + 48, 8):
        draw.polygon(
            [(x, 252), (x + 4, 252), (x + 8, 260), (x + 4, 260)], fill=yellow
        )


# ---- Grounds ----


def draw_grounds(ground, water):
    """1 on the track, 0.6 on the quays around (slow), 0 for the water and walls"""
    grounds = Image.new("L", (SIZE, SIZE), 153)
    pixels = grounds.load()
    for y in range(SIZE):
        for x in range(SIZE):
            if water[y * SIZE + x]:
                pixels[x, y] = 0
            elif distance_to_line(x, y) <= TRACK_HALF_WIDTH:
                pixels[x, y] = 255
    draw = ImageDraw.Draw(grounds)
    for x, y, sx, sy, *_ in CONTAINERS + [(*w, None) for w in WAREHOUSES] + [
        (*LIGHTHOUSE, None)
    ]:
        draw.rectangle((x - sx / 2, y - sy / 2, x + sx / 2 - 1, y + sy / 2 - 1), fill=0)
    draw.rectangle((0, 0, SIZE - 1, SIZE - 1), outline=0, width=4)
    return grounds.convert("RGB")


WATER_COLORS = ["#0b1433", "#0d183d", "#121e51", "#182561", "#1f3170", "#2a4488"]


def water_mask(image):
    targets = {tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in WATER_COLORS}
    return [1 if p[:3] in targets else 0 for p in image.getdata()]


# ---- Circuit ----


def circuit_json():
    def box(x, y, sx, sy, h, facade):
        return {
            "x": x, "y": y, "sizeX": sx, "sizeY": sy, "height": h,
            "color": 3215387, "opacity": 1, "facade": facade,
        }

    def sprite(texfile, width, height, positions):
        return {
            "texfile": texfile, "width": width, "height": height, "autorotate": True,
            "positions": [{"x": x, "y": y} for x, y in positions],
        }

    return {
        "id": "harbour",
        "name": "Neon Harbour",
        "map": "assets/img/maps/harbour.png",
        "normales": "assets/img/maps/harbour-grounds.png",
        "background": "assets/img/maps/harbour-background.png",
        "backgroundTop": "#03011c",  # the image's top, darkened by skyLight
        "backgroundBottom": "#03011c",
        "bgColor": "#0b0f2a",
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
            "lamp": sprite("assets/img/sprites/lamp.png", 6, 28, LAMPS),
            "light": sprite("assets/img/sprites/light.png", 18, 42, LIGHTS),
            "arrows": sprite("assets/img/sprites/arrow.png", 20, 20, ARROWS),
        },
        "buildings": [box(*c[:5], f"container-{c[5]}") for c in CONTAINERS]
        + [box(*w, "warehouse") for w in WAREHOUSES]
        + [box(*LIGHTHOUSE, "lighthouse")],
        "weather": {"type": "rain", "density": 0.35, "grip": 0.5},
        "water": {"colors": WATER_COLORS, "tolerance": 0, "respawnDelay": 2200},
        "lighting": {
            "ambient": 0.4,
            "ambientColor": "#6f7ac8",
            "minKartLight": 0.55,
            "lights": [
                {"sprite": "lamp", "color": "#ff9ccf", "radius": 48, "intensity": 1.3,
                 "headX": 0, "headZ": 24, "glow": 9},
                {"sprite": "light", "color": "#ffe2b8", "radius": 56, "intensity": 1.6,
                 "headX": -6, "headZ": 38, "glow": 12},
                {"sprite": "arrows", "color": "#ff5fa8", "radius": 28, "intensity": 0.7,
                 "headX": 0, "headZ": 10, "glow": 30, "glowColor": "#6a1a44"},
            ],
            "skyLight": 0.5,
        },
        "facades": {
            **{
                f"container-{c}": {"wall": f"assets/img/buildings/facade-container-{c}.png"}
                for c in ("red", "blue", "green", "orange")
            },
            "warehouse": {
                "wall": "assets/img/buildings/facade-warehouse.png",
                "ground": "assets/img/buildings/facade-warehouse-ground.png",
            },
            "lighthouse": {"wall": "assets/img/buildings/facade-lighthouse.png"},
        },
    }


def main(tilesets: Path, textures: Path):
    root = Path(__file__).resolve().parent.parent / "src/assets"
    ground = draw_ground(load_sets(tilesets))
    water = water_mask(ground)
    draw_markings(ground)
    ground.convert("RGB").save(root / "img/maps/harbour.png", optimize=True)
    draw_grounds(ground, water).save(root / "img/maps/harbour-grounds.png", optimize=True)

    Image.open(textures / "background.png").convert("RGB").save(
        root / "img/maps/harbour-background.png", optimize=True
    )
    for name in ("red", "blue", "green", "orange"):
        Image.open(textures / f"container-{name}.png").convert("RGB").save(
            root / f"img/buildings/facade-container-{name}.png", optimize=True
        )
    for name in ("warehouse", "warehouse-ground", "lighthouse"):
        Image.open(textures / f"{name}.png").convert("RGB").save(
            root / f"img/buildings/facade-{name}.png", optimize=True
        )
    (root / "json/maps/harbour.json").write_text(
        json.dumps(circuit_json(), separators=(",", ":"))
    )
    print("harbour: map, grounds, decor and circuit written")


if __name__ == "__main__":
    sources = Path(__file__).resolve().parent / "harbour"
    main(
        Path(sys.argv[1]) if len(sys.argv) > 1 else sources / "tilesets",
        Path(sys.argv[2]) if len(sys.argv) > 2 else sources / "textures",
    )
