"""Builds the Alien Ship circuit (Dark Bald's home): map, grounds, relief and JSON.

A lap through the parts of the ship, on three decks (heights 0, 24, 48):
    the north corridor (deck 0, the start, lasers) → the east corridor climbing to
    deck 1 → the energy hall crossed a first time on a catwalk (deck 1, north of the
    generator) → the west corridor climbing to deck 2 → the hall again, round the
    generator's south side close to its core (deck 2) → a long ramp down to deck 0 →
    the hall a third time, along its bottom (deck 0) → the cockpit, along its window
    onto space → the north-west corridor back to the start.
The energy hall is a huge shaft (the engine's "water": a kart falling in is fished
out) round the generator; its catwalks never cross each other seen from above (one
height per point of the map), each pass sees the others above or below it.

The floors come from a PixelLab Wang tileset (plates ↔ grating, 32px tiles); the walls
are boxes (low poly) with PixelLab facades, filling everything that is not a corridor
or a room; the props (world/props/alien.ts) are the ceilings, the generator, the
catwalks' rails, the cockpit and its window; the traps fire from the walls and the
ceilings (lasers, crushers).

usage: python3 tools/alien_ship_map.py [<tilesets dir> <textures dir>]
  (default: tools/alien-ship/tilesets and tools/alien-ship/textures)
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

TILE = 32
TILES = 48
SIZE = TILE * TILES  # 1536 px
D, G = "D", "G"  # deck plates, grating

HALF = 52  # the track's half width (the catwalks)
RAIL = 4  # the catwalks' rails, along their edges
DECKS = (0.0, 24.0, 48.0)
PIT_DEPTH = -64.0
HEIGHT_SCALE = 64.0  # world units for 127 grey levels (+ the green channel)
CEILING = 30  # above the floor, in the corridors

# The energy hall (map pixels: x0, y0, x1, y1), its generator
HALL = (416, 416, 1184, 1184)
CENTER = (800, 800)
CORE_R = 64
ARC_R = 160  # deck 2 goes round the core

# The cockpit (the window along the map's west edge)
COCKPIT = (32, 960, 352, 1344)
WINDOW = (960 + 48, 1344 - 48)  # y range of the opening

START = (416, 192)
DIRECTION = 90  # heading east

# ---- The racing line: points (x, y, floor height); corners rounded ----


def arc_points(center, radius, a0, a1, z, step=6):
    n = max(2, int(abs(a1 - a0) / step))
    return [
        (
            center[0] + radius * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
            center[1] + radius * math.sin(math.radians(a0 + (a1 - a0) * i / n)),
            z,
        )
        for i in range(n + 1)
    ]


B_IN = (CENTER[0] - math.sqrt(ARC_R**2 - 64**2), 864)
B_OUT = (CENTER[0] + math.sqrt(ARC_R**2 - 64**2), 864)
B_A0 = math.degrees(math.atan2(B_IN[1] - CENTER[1], B_IN[0] - CENTER[0]))
B_A1 = math.degrees(math.atan2(B_OUT[1] - CENTER[1], B_OUT[0] - CENTER[0]))

# (x, y, height, corner radius)
CORNERS = [
    (416, 192, 0, 0),  # the start
    (1376, 192, 0, 60),
    (1376, 300, 0, 0),  # the east corridor's ramp
    (1376, 470, 24, 0),
    (1376, 544, 24, 60),
    (288, 544, 24, 60),  # pass 1 (deck 1), on to the west corridor
    (288, 620, 24, 0),  # its ramp
    (288, 790, 48, 0),
    (288, 864, 48, 60),
    (B_IN[0] - 10, 864, 48, 0),  # pass 2 (deck 2): round the generator
    None,  # (the arc)
    (B_OUT[0] + 10, 864, 48, 0),
    (1376, 864, 48, 60),
    (1376, 920, 48, 0),  # the ramp down
    (1376, 1080, 0, 0),
    (1376, 1120, 0, 60),
    (128, 1120, 0, 70),  # pass 3 (deck 0), the cockpit
    (128, 192, 0, 60),  # the north-west corridor
]


def fillet_corner(p0, p1, p2, r):
    """The arc rounding p1 (between p0 and p2), as points"""
    d0 = (p1[0] - p0[0], p1[1] - p0[1])
    d1 = (p2[0] - p1[0], p2[1] - p1[1])
    l0, l1 = math.hypot(*d0), math.hypot(*d1)
    u0, u1 = (d0[0] / l0, d0[1] / l0), (d1[0] / l1, d1[1] / l1)
    turn = math.degrees(math.atan2(u0[0] * u1[1] - u0[1] * u1[0], u0[0] * u1[0] + u0[1] * u1[1]))
    if abs(turn) < 1 or r == 0:
        return [p1[:3]]
    cut = min(r * math.tan(math.radians(abs(turn)) / 2), l0 / 2, l1 / 2)
    r = cut / math.tan(math.radians(abs(turn)) / 2)
    a = (p1[0] - u0[0] * cut, p1[1] - u0[1] * cut)
    side = 1 if turn > 0 else -1
    center = (a[0] - u0[1] * r * side, a[1] + u0[0] * r * side)
    start = math.degrees(math.atan2(a[1] - center[1], a[0] - center[0]))
    return arc_points(center, r, start, start + turn, p1[2], 5)


def centerline():
    """The loop's points (x, y, z), every few pixels"""
    pts = []
    corners = CORNERS
    n = len(corners)
    for i, c in enumerate(corners):
        if c is None:
            pts += arc_points(CENTER, ARC_R, B_A0, B_A1 if B_A1 < B_A0 else B_A1 - 360, 48)[1:-1]
            continue
        p0 = corners[i - 1] if corners[i - 1] is not None else (B_OUT[0], B_OUT[1], 48, 0)
        p2 = corners[(i + 1) % n] if corners[(i + 1) % n] is not None else (B_IN[0], B_IN[1], 48, 0)
        pts += fillet_corner(p0, c, p2, c[3])
    # Densify (heights interpolated along the straights: the ramps)
    dense = []
    for (ax, ay, az), (bx, by, bz) in zip(pts, pts[1:] + pts[:1]):
        length = math.hypot(bx - ax, by - ay)
        steps = max(1, int(length / 4))
        for k in range(steps):
            t = k / steps
            dense.append((ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t))
    return dense


def in_hall(x, y, margin=0):
    return HALL[0] + margin <= x < HALL[2] - margin and HALL[1] + margin <= y < HALL[3] - margin


# ---- Rooms and corridors (tiles), the walls ----

CORRIDORS = [  # map pixels, aligned on the tiles: x0, y0, x1, y1
    (64, 128, 1440, 256),  # north
    (1312, 128, 1440, 608),  # east
    (1184, 480, 1440, 608),  # into the hall (deck 1)
    (224, 480, 416, 608),  # out of the hall, west
    (224, 480, 352, 928),  # west
    (224, 800, 416, 928),  # into the hall (deck 2)
    (1184, 800, 1440, 928),  # out of the hall, east
    (1312, 800, 1440, 1184),  # the ramp down
    (1184, 1056, 1440, 1184),  # into the hall (deck 0)
    (352, 1056, 416, 1184),  # out of the hall, to the cockpit
    COCKPIT,
    (64, 128, 192, 960),  # north-west
]


def open_tile(tx, ty):
    """Not a wall: a corridor, a room, the hall"""
    x, y = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    if in_hall(x, y):
        return True
    if any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in CORRIDORS):
        return True
    # The cockpit's window: an opening in the outer wall
    return tx == 0 and WINDOW[0] <= y < WINDOW[1]


def wall_kind(tx, ty):
    """hall: next to the hall; cockpit: next to the cockpit; else a corridor's"""
    x, y = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    if in_hall(x, y, -2 * TILE):
        return "hall"
    if COCKPIT[0] - TILE * 2 <= x < COCKPIT[2] + TILE and COCKPIT[1] - TILE <= y < COCKPIT[3] + TILE:
        return "cockpit"
    return "corridor"


def wall_boxes():
    """Walls merged into boxes, each of one kind"""
    kinds = [[None if open_tile(x, y) else wall_kind(x, y) for x in range(TILES)] for y in range(TILES)]
    solid = [[kinds[y][x] is not None for x in range(TILES)] for y in range(TILES)]
    used = [[False] * TILES for _ in range(TILES)]
    boxes = []
    for y in range(TILES):
        x = 0
        while x < TILES:
            if not solid[y][x] or used[y][x]:
                x += 1
                continue
            kind = kinds[y][x]
            x1 = x
            while x1 < TILES and kinds[y][x1] == kind and not used[y][x1]:
                x1 += 1
            y1 = y + 1
            while y1 < TILES and all(kinds[y1][i] == kind and not used[y1][i] for i in range(x, x1)):
                y1 += 1
            for j in range(y, y1):
                for i in range(x, x1):
                    used[j][i] = True
            boxes.append((x, y, x1, y1, kind))
            x = x1
    return boxes


def touches_hall(x0, y0, x1, y1):
    return x1 * TILE >= HALL[0] - TILE and x0 * TILE <= HALL[2] + TILE and \
        y1 * TILE >= HALL[1] - TILE and y0 * TILE <= HALL[3] + TILE


def facade_of(box):
    """The kind's facade, varied along the corridors"""
    x0, y0, x1, y1, kind = box
    if kind == "hall":
        return "hall" if (x0 + y0) % 2 == 0 else "hall2"
    if kind == "cockpit":
        return "cockpit" if (x0 + y0) % 2 == 0 else "cockpit2"
    return ("corridor", "corridor2", "corridor3")[(x0 * 3 + y0) % 3]


# ---- Ground ----


def load_tiles(folder: Path, name="deck-grate"):
    sheet = Image.open(folder / f"{name}.png").convert("RGBA")
    meta = json.loads((folder / f"{name}.json").read_text())
    table = {}
    for tile in meta["tileset_data"]["tiles"]:
        c = tile["corners"]
        key = tuple(D if c[k] == "lower" else G for k in ("NW", "NE", "SW", "SE"))
        box = tile["bounding_box"]
        table[key] = sheet.crop((box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"]))
    return table


def terrain(vx, vy):
    """Grating in the hall and the cockpit, plates in the corridors"""
    x, y = vx * TILE, vy * TILE
    inside = in_hall(x, y, -TILE) or (COCKPIT[0] - TILE <= x <= COCKPIT[2] and COCKPIT[1] <= y <= COCKPIT[3])
    return G if inside else D


def draw_ground(tiles):
    image = Image.new("RGBA", (SIZE, SIZE))
    for ty in range(TILES):
        for tx in range(TILES):
            corners = (terrain(tx, ty), terrain(tx + 1, ty), terrain(tx, ty + 1), terrain(tx + 1, ty + 1))
            image.paste(tiles[corners], (tx * TILE, ty * TILE))
    return image


PIT_COLORS = ["#020107", "#05030e", "#0a0618"]
RIM = (61, 255, 143, 255)


def hex_rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5))


def catwalk_mask(line):
    """The catwalks in the hall (the track's width, rails included)"""
    mask = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(mask)
    w = HALF + RAIL
    pts = [(x, y) for x, y, _ in line]
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        draw.line((ax, ay, bx, by), fill=255, width=w * 2)
        draw.ellipse((ax - w, ay - w, ax + w, ay + w), fill=255)
    hall = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(hall).rectangle((HALL[0], HALL[1], HALL[2] - 1, HALL[3] - 1), fill=255)
    out = Image.new("L", (SIZE, SIZE), 0)
    out.paste(mask, (0, 0), hall)
    return out


def catwalk_floor(catwalks):
    """The catwalks without their rails (eroded, but not at the hall's walls where they
    go on into the corridors)"""
    outside = Image.new("L", (SIZE, SIZE), 255)
    ImageDraw.Draw(outside).rectangle((HALL[0], HALL[1], HALL[2] - 1, HALL[3] - 1), fill=0)
    inner = ImageChops.lighter(catwalks, outside).filter(ImageFilter.MinFilter(2 * RAIL + 1))
    return ImageChops.multiply(inner, ImageChops.invert(outside))


def draw_hall(image, catwalks):
    """The shaft round the catwalks: dark, darker towards the core; the core's glow;
    a green edge along the catwalks"""
    draw = ImageDraw.Draw(image)
    draw.rectangle((HALL[0], HALL[1], HALL[2] - 1, HALL[3] - 1), fill=hex_rgb(PIT_COLORS[2]))
    cx, cy = CENTER
    for color, r in ((PIT_COLORS[1], 330), (PIT_COLORS[0], 230)):
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hex_rgb(color))
    # The catwalks back on (their grating), a glowing edge round them
    # (the catwalks' outer band stays dark: the flanks of the ground's mesh going down
    # the shaft are drawn with it)
    image.paste(hex_rgb(PIT_COLORS[0]), (0, 0), catwalks)
    return catwalks


def draw_markings(image):
    draw = ImageDraw.Draw(image)
    white, dark = (225, 255, 238, 255), (12, 14, 20, 255)
    sx = START[0] + 24
    for i, y in enumerate(range(START[1] - 60, START[1] + 60, 6)):
        for j in range(2):
            draw.rectangle((sx + j * 6, y, sx + j * 6 + 5, y + 5), fill=white if (i + j) % 2 else dark)
    # The generator's core (a solid column)
    cx, cy = CENTER
    draw.ellipse((cx - CORE_R, cy - CORE_R, cx + CORE_R, cy + CORE_R), fill=(30, 90, 60, 255))
    draw.ellipse((cx - CORE_R + 10, cy - CORE_R + 10, cx + CORE_R - 10, cy + CORE_R - 10), fill=(140, 255, 170, 255))


# ---- Grounds and relief ----


def draw_grounds(catwalks):
    """1 in the corridors, the rooms and on the catwalks, 0 for the walls, the rails,
    the shaft and the core"""
    grounds = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(grounds)
    for x0, y0, x1, y1 in CORRIDORS:
        draw.rectangle((x0, y0, x1 - 1, y1 - 1), fill=255)
    draw.rectangle((HALL[0], HALL[1], HALL[2] - 1, HALL[3] - 1), fill=0)
    # The catwalks without their rails
    grounds.paste(255, (0, 0), catwalk_floor(catwalks))
    cx, cy = CENTER
    draw.ellipse((cx - CORE_R, cy - CORE_R, cx + CORE_R, cy + CORE_R), fill=0)
    # The bridge's furniture (its dais), the pods
    dx, dy = COCKPIT_DESK
    draw.rectangle((dx - 32, dy - 38, dx + 32, dy + 38), fill=0)
    for x, y in ((320, 990), (320, 1030), (320, 1310)):
        draw.ellipse((x - 8, y - 8, x + 8, y + 8), fill=0)
    draw.rectangle((0, 0, SIZE - 1, SIZE - 1), outline=0, width=4)
    return grounds.convert("RGB")


def draw_heights(line, catwalks):
    """The floors' heights (the nearest point of the racing line), the shaft below"""
    heights = Image.new("F", (SIZE, SIZE), 0.0)
    draw = ImageDraw.Draw(heights)
    w = 70
    for (ax, ay, az), (bx, by, bz) in zip(line, line[1:] + line[:1]):
        z = (az + bz) / 2
        draw.line((ax, ay, bx, by), fill=z, width=w * 2)
        draw.ellipse((ax - w, ay - w, ax + w, ay + w), fill=z)
    # The cockpit: deck 0
    draw.rectangle(COCKPIT, fill=0.0)
    # The shaft everywhere in the hall but on the catwalks
    shaft = Image.new("F", (SIZE, SIZE), PIT_DEPTH)
    hall = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(hall).rectangle((HALL[0], HALL[1], HALL[2] - 1, HALL[3] - 1), fill=255)
    not_catwalk = Image.composite(Image.new("L", (SIZE, SIZE), 0), hall, catwalks)
    heights.paste(shaft, (0, 0), not_catwalk)
    # Grey levels: 128 = 0, the green channel adds 1/256 of a level
    rgb = Image.new("RGB", (SIZE, SIZE))
    src = heights.load()
    dst = rgb.load()
    for y in range(SIZE):
        for x in range(SIZE):
            level = 128 + src[x, y] / HEIGHT_SCALE * 127
            grey = max(0, min(255, int(level)))
            frac = max(0, min(255, int((level - grey) * 256)))
            dst[x, y] = (grey, frac, grey)
    return rgb


# ---- Decor ----


def pylons():
    """Lights against the corridors' walls"""
    spots = []
    for x in range(560, 1300, 180):
        spots.append((x, 136))
    for y in range(640, 940, 150):
        spots.append((72, y))
    for y in range(300, 940, 160):
        spots.append((184, y))
    return spots


CEILING_RUNS = [  # the corridors' axes (ceilings over them, corners included)
    ((64, 192), (1440, 192)),
    ((1376, 256), (1376, 608)),
    ((1184, 544), (1312, 544)),
    ((352, 544), (416, 544)),
    ((288, 480), (288, 928)),
    ((352, 864), (416, 864)),
    ((1184, 864), (1312, 864)),
    ((1376, 800), (1376, 1184)),
    ((1184, 1120), (1312, 1120)),
    ((352, 1120), (416, 1120)),
    ((128, 256), (128, 960)),
]
BULKHEADS = [  # open doors across the corridors: their two sides
    ((1184, 480), (1184, 608)),
    ((416, 480), (416, 608)),
    ((416, 800), (416, 928)),
    ((1184, 800), (1184, 928)),
    ((1184, 1056), (1184, 1184)),
    ((416, 1056), (416, 1184)),
    ((800, 128), (800, 256)),
    ((64, 640), (192, 640)),
]
GENERATOR = {"x": CENTER[0], "y": CENTER[1], "radius": 150, "bottom": PIT_DEPTH, "top": 130}
COCKPIT_DESK = (210, 1270)  # the bridge's furniture (off the racing line)
PYLONS = [(470, 700), (1130, 700), (470, 990), (1130, 990), (470, 450), (1130, 450)]

# Traps (engine/traps): lasers from the walls, crushers from the ceilings, sparking
# plates
TRAPS = [
    {"type": "laser", "a": [760, 130], "b": [760, 254], "z": 3, "period": 3200, "on": 1200, "phase": 0},
    # (against the north wall: the racing line stays clear, cutting it close isn't)
    {"type": "crusher", "x": 1200, "y": 154, "width": 60, "depth": 48, "top": CEILING - 2,
     "period": 3200, "phase": 400},
    {"type": "laser", "a": [1314, 1000], "b": [1438, 1000], "z": 3, "period": 2800, "on": 1000,
     "phase": 1200, "color": "#ff3b6b"},
    # (the north-west corridor's far from the start: the grid reaches into it)
    {"type": "crusher", "x": 98, "y": 840, "width": 48, "depth": 60, "top": CEILING - 2,
     "period": 3000, "phase": 0},
    {"type": "laser", "a": [66, 680], "b": [190, 680], "z": 3, "period": 3400, "on": 1200, "phase": 1700},
    {"type": "arc", "x": 640, "y": 525, "radius": 20, "period": 2800, "on": 1000, "phase": 0},
    {"type": "arc", "x": 980, "y": 565, "radius": 20, "period": 2800, "on": 1000, "phase": 1400},
]


def catwalk_rails(line):
    """The rails along both edges of the catwalks, in the hall (polylines)"""
    rails = []
    for side in (-1, 1):
        run = []
        for k, (x, y, _) in enumerate(line):
            px, py = line[k - 1][:2]
            nx, ny = line[(k + 1) % len(line)][:2]
            dx, dy = nx - px, ny - py
            n = math.hypot(dx, dy) or 1
            ox, oy = -dy / n * (HALF + 2) * side, dx / n * (HALF + 2) * side
            ex, ey = x + ox, y + oy
            if in_hall(ex, ey, 4):
                run.append([round(ex), round(ey)])
            elif run:
                rails.append(run)
                run = []
        if run:
            rails.append(run)
    # (a point every 12 px or so is plenty)
    return [r[::3] + ([r[-1]] if (len(r) - 1) % 3 else []) for r in rails if len(r) > 2]


def models():
    m = []
    for a, b in CEILING_RUNS:
        m.append({"type": "ship-ceiling", "x": (a[0] + b[0]) / 2, "y": (a[1] + b[1]) / 2,
                  "points": [list(a), list(b)], "scale": 128 / 120, "tops": [CEILING]})
    for a, b in BULKHEADS:
        m.append({"type": "bulkhead", "x": (a[0] + b[0]) / 2, "y": (a[1] + b[1]) / 2,
                  "points": [list(a), list(b)], "tops": [CEILING]})
    m.append({"type": "energy-generator", "x": CENTER[0], "y": CENTER[1], "scale": 1,
              "tops": [PIT_DEPTH, GENERATOR["top"]]})
    for x, y in PYLONS:
        m.append({"type": "support-pylon", "x": x, "y": y, "tops": [PIT_DEPTH, 236]})
    for rail in catwalk_rails(centerline()):
        m.append({"type": "catwalk-rail", "x": rail[0][0], "y": rail[0][1], "points": rail})
    # The cockpit: the bridge facing the window, pods and consoles in its corners
    m.append({"type": "cockpit", "x": COCKPIT_DESK[0], "y": COCKPIT_DESK[1], "rotation": 180})
    m.append({"type": "ship-window", "x": 16, "y": sum(WINDOW) / 2,
              "points": [[16, WINDOW[0]], [16, WINDOW[1]]]})
    for x, y in ((320, 990), (320, 1030), (320, 1310)):
        m.append({"type": "alien-pod", "x": x, "y": y, "rotation": 180, "color": "#5cff8a"})
    for x, y in ((250, 980), (290, 980)):
        m.append({"type": "alien-console", "x": x, "y": y, "rotation": 270})
    # Blinking lights along the corridors (on the walls, high)
    for x in range(260, 1300, 210):
        m.append({"type": "blink-light", "x": x, "y": 132, "tops": [22],
                  "color": "#ff3b3b" if x % 420 else "#4dff9a"})
    for y in range(330, 900, 190):
        m.append({"type": "blink-light", "x": 68, "y": y, "tops": [22], "color": "#ff3b3b"})
        m.append({"type": "blink-light", "x": 348, "y": y + 90, "tops": [22], "color": "#4dff9a"})
    return m


ARROWS = [(1420, 140), (1420, 175), (1420, 1150), (1420, 1110)]

# Lap: in order after the start, the last one just past the start line
CHECKPOINTS = [
    ((900, 128), (900, 256)),
    ((1312, 380), (1440, 380)),
    ((800, 480), (800, 608)),
    ((224, 700), (352, 700)),
    ((CENTER[0], CENTER[1] + CORE_R), (CENTER[0], 1040)),
    ((1312, 1000), (1440, 1000)),
    ((800, 1060), (800, 1184)),
    ((64, 700), (192, 700)),
    ((START[0] + 24, 128), (START[0] + 24, 256)),  # (just past the start line)
]


BUILDINGS = "assets/img/buildings/facade-alien-"
FACADES = {  # key: texture (tools/alien-ship/textures/wall-<name>.png)
    "corridor": "corridor-neon",
    "corridor2": "corridor-vents",
    "corridor3": "corridor-tubes",
    "hall": "hall-tubes",
    "hall2": "hall-pipes",
    "cockpit": "cockpit-consoles",
    "cockpit2": "cockpit-screens",
}


def circuit_json():
    def box(x0, y0, x1, y1, kind, facade):
        sx, sy = (x1 - x0) * TILE, (y1 - y0) * TILE
        # (whole textures high: the corridors' 2 panels (96 shown, the decks up to
        # 48 + a ceiling at 30), the hall's 3 (240 shown))
        height = 480 if kind == "hall" else 192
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
        "backgroundTop": "#020403",
        "backgroundBottom": "#020306",
        "bgColor": "#05070b",
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": START[0], "y": START[1]},
        "direction": DIRECTION,
        "mapGrounds": [],
        "three": {},
        "checkpoints": [
            {"a": {"x": a[0], "y": a[1]}, "b": {"x": b[0], "y": b[1]}} for a, b in CHECKPOINTS
        ],
        "items": [],
        "sprites": {
            "pylon": sprite("assets/img/sprites/alien-pylon.png", 6, 26, pylons()),
            "arrows": sprite("assets/img/sprites/arrow.png", 20, 20, ARROWS),
        },
        "buildings": [box(*b, facade_of(b)) for b in wall_boxes()],
        "models": models(),
        "generator": GENERATOR,
        "traps": TRAPS,
        "water": {"colors": PIT_COLORS, "tolerance": 0, "respawnDelay": 2200},
        "lighting": {
            "ambient": 0.45,
            "ambientColor": "#5f9a8a",
            "minKartLight": 0.5,
            "flicker": True,
            "lights": [
                {"sprite": "pylon", "color": "#4dffa0", "radius": 70, "intensity": 1.6,
                 "headX": 0, "headZ": 23, "glow": 10, "flicker": 0.6},
                {"sprite": "arrows", "color": "#ff5fa8", "radius": 28, "intensity": 0.7,
                 "headX": 0, "headZ": 10, "glow": 30, "glowColor": "#6a1a44"},
            ],
            "skyLight": 0.6,
        },
        "facades": {
            key: {"wall": f"{BUILDINGS}{name}.png", "roof": f"{BUILDINGS}roof.png", "fit": "tile"}
            for key, name in FACADES.items()
        },
        "heightmap": "assets/img/maps/alien-ship-heights.png",
        "heightScale": HEIGHT_SCALE,
        "heightPrecise": True,
        "terrainCell": 2,
        "meshHeightmap": "assets/img/maps/alien-ship-heights.png",
        "meshCell": 4,
    }


def main(tilesets: Path, textures: Path):
    root = Path(__file__).resolve().parent.parent / "src/assets"
    line = centerline()
    catwalks = catwalk_mask(line)
    ground = draw_ground(load_tiles(tilesets))
    edge = draw_hall(ground, catwalks)
    # The catwalks: glowing grating (all tiles of the upper terrain)
    glow = load_tiles(tilesets, "deck-glowgrate")[(G, G, G, G)]
    layer = Image.new("RGBA", (SIZE, SIZE))
    for y in range(0, SIZE, TILE):
        for x in range(0, SIZE, TILE):
            layer.paste(glow, (x, y))
    inner = catwalk_floor(catwalks)
    ground.paste(layer, (0, 0), inner)
    # A glowing edge along them, inside the rails
    edge = ImageChops.subtract(inner, inner.filter(ImageFilter.MinFilter(5)))
    ground.paste(RIM, (0, 0), edge)
    draw_markings(ground)
    ground.convert("RGB").save(root / "img/maps/alien-ship.png", optimize=True)
    draw_grounds(catwalks).save(root / "img/maps/alien-ship-grounds.png", optimize=True)
    draw_heights(line, catwalks).save(root / "img/maps/alien-ship-heights.png", optimize=True)

    Image.open(textures / "space-panorama.png").convert("RGB").save(
        root / "img/maps/alien-ship-background.png", optimize=True
    )
    for name in FACADES.values():
        Image.open(textures / f"wall-{name}.png").convert("RGB").save(
            root / f"img/buildings/facade-alien-{name}.png", optimize=True
        )
    Image.open(textures / "roof-dark.png").convert("RGB").save(
        root / "img/buildings/facade-alien-roof.png", optimize=True
    )
    Image.open(textures / "pylon.png").convert("RGBA").save(root / "img/sprites/alien-pylon.png", optimize=True)
    (root / "json/maps/alien-ship.json").write_text(json.dumps(circuit_json(), separators=(",", ":")))
    print("alien ship: map, grounds, relief, decor and circuit written")


if __name__ == "__main__":
    sources = Path(__file__).resolve().parent / "alien-ship"
    main(
        Path(sys.argv[1]) if len(sys.argv) > 1 else sources / "tilesets",
        Path(sys.argv[2]) if len(sys.argv) > 2 else sources / "textures",
    )
