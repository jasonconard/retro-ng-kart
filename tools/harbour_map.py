"""Builds the Neon Harbour circuit: the map (pixel art ground), its grounds, its relief
(the bridge) and its JSON.

The quays and the water are laid out on a grid of 32px tiles from 4 Wang tilesets made
with PixelLab (one palette, the blues only in the water so the engine finds it):
    water ↔ concrete quay, water ↔ wooden pier, concrete ↔ asphalt, concrete ↔ pier.
Each vertex of the grid gets a terrain; each tile is picked by its 4 corners. A tile
with 3 terrains (where a pier meets a quay) is cut in two. The roads are painted over
it with the asphalt (curves, the roundabout's ring, the parking).

The lap (anticlockwise, the start heading west along the warehouses):
    the port's exit gates (3 lanes, booths) → the parking (an S between the parked
    cars) → the south road through containers (a tunnel) → the bridge over the channel
    (a hump) → the east quay under the cranes, through containers again → the
    roundabout (three quarters round, the island on the left) → the start.

The decor is low poly: the buildings are boxes with PixelLab facades, the props
(world/props/harbour.ts) are the tunnel's containers, the bridge, the gates, the
cranes, the cars, the roundabout's anchor, a cargo ship; the lamps are sprites.

usage: python3 tools/harbour_map.py [<tilesets dir> <textures dir>]
  (default: tools/harbour/tilesets and tools/harbour/textures, the PixelLab sources)
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

TILE = 32
TILES = 48
SIZE = TILE * TILES  # 1536 px
W, C, P, A = "W", "C", "P", "A"  # water, concrete, pier planks, asphalt
SETS = {  # tileset: (lower, upper)
    "water-concrete": (W, C),
    "water-planks": (W, P),
    "concrete-asphalt": (C, A),
    "concrete-planks": (C, P),
}

HALF = 52  # px: the track's half width (fast ground)
ROAD_Y_NORTH = 230
ROAD_X_WEST = 300
ROAD_Y_SOUTH = 1250
ROAD_X_EAST = 1330
START = (950, ROAD_Y_NORTH)
DIRECTION = 270  # heading west

# The roundabout (north-east): center, ring's centerline radius, island
RING = (ROAD_X_EAST, ROAD_Y_NORTH)
RING_R = 110
ISLAND_R = 50

# The exit gates on the north road: x, the road's half width there, lane islands
GATE_X = 700
GATE_HALF = 100
GATE_TAPER = 90
GATE_ISLANDS = [(GATE_X, ROAD_Y_NORTH - 34), (GATE_X, ROAD_Y_NORTH + 34)]
ISLAND_SIZE = (40, 14)

# The parking (west): its lot, the S through it
LOT = (170, 690, 640, 1196)  # x0, y0, x1, y1
PARK_Y = 960  # the aisle going east
PARK_X = 520  # the aisle going south

# The bridge over the channel (south road): the deck's ends, the hump
BRIDGE = (990, 1270)
BRIDGE_RISE = 12.0  # world units
HEIGHT_SCALE = 16.0  # world units for 127 grey levels

# The containers the road goes through: (x0, y0, x1, y1) of their axis, color
TUNNELS = [
    ((600, ROAD_Y_SOUTH), (780, ROAD_Y_SOUTH), "#c0392b"),
    ((800, ROAD_Y_SOUTH), (960, ROAD_Y_SOUTH), "#2471a3"),
    ((ROAD_X_EAST, 880), (ROAD_X_EAST, 710), "#d35400"),
    ((ROAD_X_EAST, 690), (ROAD_X_EAST, 530), "#1e8449"),
]
TUNNEL_INNER = 64  # half width inside (the prop's inner faces at 66): the walls
TUNNEL_OUTER = 72

# ---- The racing line ----


def arc(center, radius, a0, a1, step=6):
    """Points of an arc (degrees, screen: 0 east, 90 south), a0 to a1"""
    n = max(2, int(abs(a1 - a0) / step))
    return [
        (
            center[0] + radius * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
            center[1] + radius * math.sin(math.radians(a0 + (a1 - a0) * i / n)),
        )
        for i in range(n + 1)
    ]


def fillet(points, radius):
    """A polyline with its corners rounded (closed loop)"""
    out = []
    n = len(points)
    for i in range(n):
        p0, p1, p2 = points[i - 1], points[i], points[(i + 1) % n]
        d0 = (p1[0] - p0[0], p1[1] - p0[1])
        d1 = (p2[0] - p1[0], p2[1] - p1[1])
        l0, l1 = math.hypot(*d0), math.hypot(*d1)
        u0, u1 = (d0[0] / l0, d0[1] / l0), (d1[0] / l1, d1[1] / l1)
        turn = math.degrees(math.atan2(u0[0] * u1[1] - u0[1] * u1[0], u0[0] * u1[0] + u0[1] * u1[1]))
        r = radius.get(i, 0) if isinstance(radius, dict) else radius
        if abs(turn) < 1 or r == 0:
            out.append(p1)
            continue
        cut = min(r * math.tan(math.radians(abs(turn)) / 2), l0 / 2, l1 / 2)
        r = cut / math.tan(math.radians(abs(turn)) / 2)
        a = (p1[0] - u0[0] * cut, p1[1] - u0[1] * cut)
        side = 1 if turn > 0 else -1
        center = (a[0] - u0[1] * r * side, a[1] + u0[0] * r * side)
        start = math.degrees(math.atan2(a[1] - center[1], a[0] - center[0]))
        out += arc(center, r, start, start + turn, 5)
    return out


def centerline():
    """The racing line's centerline, a closed loop from the roundabout's exit"""
    corners = [
        (1180, ROAD_Y_NORTH),
        (ROAD_X_WEST, ROAD_Y_NORTH),
        (ROAD_X_WEST, PARK_Y),
        (PARK_X, PARK_Y),
        (PARK_X, ROAD_Y_SOUTH),
        (ROAD_X_EAST, ROAD_Y_SOUTH),
        (ROAD_X_EAST, 440),
    ]
    roads = fillet(corners, {1: 100, 2: 80, 3: 70, 4: 70, 5: 100, 0: 0, 6: 0})
    # (the loop's ends: the roundabout, from its south side round by the east and the
    # north, off to the west)
    roads = [p for p in roads if not (p[0] > 1200 and p[1] < 420)]
    ring = arc(RING, RING_R, 70, -140, 5)
    return roads + ring


def segments(points):
    return list(zip(points, points[1:] + points[:1]))


# ---- Decor ----

# Containers (buildings): (x, y, sizeX, sizeY, height, color)
# The yard: 3 rows of 2, lanes between them wide enough to drive (a challenge's maze)
YARD_ROWS = (380, 470, 560)
YARD_COLUMNS = (430, 610)
CONTAINERS = []
for row, y in enumerate(YARD_ROWS):
    for col, x in enumerate(YARD_COLUMNS):
        color = ("red", "blue", "orange", "green")[(row + col) % 4]
        CONTAINERS.append((x, y, 128, 52, 64, color))
# Along the south road, north of it, and by the basin
for i, x in enumerate((700, 850)):
    CONTAINERS.append((x, 1150, 128, 52, 64, ("green", "orange")[i]))
CONTAINERS += [
    (720, 760, 52, 128, 64, "blue"),
    (720, 910, 52, 128, 64, "red"),
]
WAREHOUSES = [  # (x, y, sizeX, sizeY, height): 96 = loading bays + a window band
    (260, 90, 240, 100, 96),
    (540, 90, 256, 100, 128),
    (830, 90, 256, 100, 96),
    (1080, 90, 192, 100, 96),
    (110, 360, 120, 224, 128),
    (110, 560, 120, 128, 96),
]
OFFICES = [(890, 360, 128, 84, 144)]  # the port's office by the gates: 2 floors
LIGHTHOUSE = (1490, 350, 44, 44, 190)

# Low-poly props (world/props/harbour.ts): type, fields
PARKED = []


def park_row(x0, y0, dx, dy, count, rotation):
    colors = ["#c0392b", "#f1c40f", "#ecf0f1", "#2e86c1", "#7d3c98", "#27ae60", "#e67e22"]
    for i in range(count):
        x, y = x0 + dx * i, y0 + dy * i
        PARKED.append((round(x), round(y), rotation, colors[(i * 3 + int(x0 + y0)) % len(colors)]))


# West of the west aisle (cars across, noses to the aisle), the lot's middle blocks
park_row(210, 730, 0, 24, 9, 0)
park_row(390, 728, 26, 0, 9, 90)
park_row(390, 870, 26, 0, 4, 270)
park_row(604, 1010, 0, 26, 7, 0)
park_row(400, 1030, 0, 26, 6, 180)
park_row(440, 1030, 0, 26, 6, 0)
park_row(210, 1010, 0, 26, 7, 180)

CRANES = [  # x, y (between the legs), rotation (the boom's way: 0 east, 90 north)
    (1424, 1000, 0),
    (1424, 1170, 0),
    (420, 1360, 270),
    (700, 1360, 270),
]


def models():
    m = []
    for (a, b, color) in TUNNELS:
        m.append({"type": "container-tunnel", "x": (a[0] + b[0]) / 2, "y": (a[1] + b[1]) / 2,
                  "points": [list(a), list(b)], "color": color})
    m.append({"type": "harbour-bridge", "x": sum(BRIDGE) / 2, "y": ROAD_Y_SOUTH,
              "points": [[BRIDGE[0], ROAD_Y_SOUTH], [BRIDGE[1], ROAD_Y_SOUTH]]})
    m.append({"type": "exit-gate", "x": GATE_X, "y": ROAD_Y_NORTH,
              "points": [[GATE_X, ROAD_Y_NORTH - GATE_HALF - 10],
                         [GATE_X, ROAD_Y_NORTH + GATE_HALF + 10]]})
    for x, y in GATE_ISLANDS:
        m.append({"type": "gate-booth", "x": x, "y": y, "rotation": 180})
    for x, y, r in CRANES:
        m.append({"type": "gantry-crane", "x": x, "y": y, "rotation": r})
    for x, y, r, color in PARKED:
        m.append({"type": "parked-car", "x": x, "y": y, "rotation": r, "color": color})
    m.append({"type": "roundabout-monument", "x": RING[0], "y": RING[1]})
    m.append({"type": "cargo-ship", "x": 560, "y": 1495, "rotation": 0})
    for x in range(380, 900, 90):
        m.append({"type": "bollard", "x": x, "y": 1428})
    # The roundabout's dead ends (north, east): closed by bollards
    for i in range(-2, 3):
        m.append({"type": "bollard", "x": RING[0] + i * 18, "y": 52})
        m.append({"type": "bollard", "x": 1514, "y": RING[1] + i * 18})
    return m


def shelters():
    """The tunnels' roofs: no rain under them"""
    rects = []
    for a, b, _ in TUNNELS:
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        if y0 == y1:
            rects.append([x0, y0 - TUNNEL_OUTER, x1 - x0, 2 * TUNNEL_OUTER])
        else:
            rects.append([x0 - TUNNEL_OUTER, y0, 2 * TUNNEL_OUTER, y1 - y0])
    return rects


# Sprites (map pixels)
LAMPS = (
    [(x, ROAD_Y_NORTH + 70) for x in range(380, 1180, 130) if abs(x - GATE_X) > 110]
    + [(ROAD_X_WEST + 70, y) for y in range(330, 690, 120)]
    + [(560, ROAD_Y_SOUTH - 70)]
    + [(ROAD_X_EAST - 70, y) for y in (960, 1080, 1180, 460)]
    + [(ROAD_X_EAST + 70, y) for y in (400, 1150)]
)
LIGHTS = (
    [(x, ROAD_Y_NORTH - 68) for x in range(360, 1180, 170) if abs(x - GATE_X) > 110]
    + [(ROAD_X_WEST - 68, y) for y in range(300, 680, 170)]
    + [(x, 940) for x in (360, 470)]
    + [(x, 1110) for x in (300, 470, 600)]
    + [(x, ROAD_Y_SOUTH + 70) for x in (560, 1320)]
)
# On the outside of the turns: all to the left (the lap is anticlockwise), the
# arrow points the way
ARROWS = [(232, 160), (232, 200), (470, 1322), (510, 1322), (1400, 1320), (1400, 1280)]

# Lap: in order after the start, the last one just past the start line
CHECKPOINTS = [
    # (wide: going a little off the road onto the quays doesn't miss them)
    ((820, ROAD_Y_NORTH - 110), (820, ROAD_Y_NORTH + 110)),
    ((ROAD_X_WEST - 110, 460), (ROAD_X_WEST + 60, 460)),
    # (the parking is all track: across the whole lot, going in and out)
    ((LOT[0] - 10, 760), (LOT[2] + 10, 760)),
    # (out: well above the lot's bottom edge, across the way down; along it, the
    # line hugging that edge out of the turn ran beside it, never through it)
    ((LOT[0] - 10, 1150), (LOT[2] + 20, 1150)),
    ((700, ROAD_Y_SOUTH - 60), (700, ROAD_Y_SOUTH + 60)),
    ((1130, ROAD_Y_SOUTH - 60), (1130, ROAD_Y_SOUTH + 60)),
    ((ROAD_X_EAST - 100, 1000), (ROAD_X_EAST + 60, 1000)),
    ((ROAD_X_EAST - 60, 610), (ROAD_X_EAST + 60, 610)),
    # (the roundabout: either way round, nothing to check there)
    ((1120, ROAD_Y_NORTH - 110), (1120, ROAD_Y_NORTH + 110)),
    ((930, ROAD_Y_NORTH - 110), (930, ROAD_Y_NORTH + 110)),
]

# ---- Quays and water (tiles) ----


def terrain(x, y):
    """Terrain of a vertex of the grid (0..48)"""

    def inside(x0, x1, y0, y1):
        return x0 <= x <= x1 and y0 <= y <= y1

    if inside(29, 30, 19, 26):  # a pier into the basin
        return P
    if inside(24, 37, 19, 34) or inside(33, 37, 34, 48):  # the basin, the channel
        return W
    if y >= 45 or (x >= 46 and y >= 13):  # the sea (south, east)
        return W
    return C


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


# ---- Roads ----


def thick_line(draw, points, half, fill, closed=True):
    pts = points + points[:1] if closed else points
    draw.line(pts, fill=fill, width=half * 2, joint="curve")
    for x, y in pts:
        draw.ellipse((x - half, y - half, x + half, y + half), fill=fill)


def track_mask():
    """The fast ground: the racing line's width, the gates' lanes, the whole ring"""
    mask = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(mask)
    thick_line(draw, centerline(), HALF, 255)
    cx, cy = RING
    outer = RING_R + HALF
    draw.ellipse((cx - outer, cy - outer, cx + outer, cy + outer), fill=255)
    # The gates: the road widens into 3 lanes
    y = ROAD_Y_NORTH
    draw.polygon(
        [
            (GATE_X - GATE_HALF - GATE_TAPER - 40, y - HALF),
            (GATE_X - GATE_HALF + 20, y - GATE_HALF),
            (GATE_X + GATE_HALF - 20, y - GATE_HALF),
            (GATE_X + GATE_HALF + GATE_TAPER + 40, y - HALF),
            (GATE_X + GATE_HALF + GATE_TAPER + 40, y + HALF),
            (GATE_X + GATE_HALF - 20, y + GATE_HALF),
            (GATE_X - GATE_HALF + 20, y + GATE_HALF),
            (GATE_X - GATE_HALF - GATE_TAPER - 40, y + HALF),
        ],
        fill=255,
    )
    return mask


def road_mask(track):
    """The asphalt: the track, the parking lot, the roundabout's dead ends"""
    mask = track.copy()
    draw = ImageDraw.Draw(mask)
    draw.rectangle(LOT, fill=255)
    cx, cy = RING
    draw.rectangle((cx - HALF, 0, cx + HALF, cy), fill=255)
    draw.rectangle((cx, cy - HALF, SIZE, cy + HALF), fill=255)
    return mask


def paint_roads(image, tiles, road):
    asphalt = pick(tiles, [A, A, A, A])
    layer = Image.new("RGBA", (SIZE, SIZE))
    for y in range(0, SIZE, TILE):
        for x in range(0, SIZE, TILE):
            layer.paste(asphalt, (x, y))
    image.paste(layer, (0, 0), road)
    # The curb: a light line all round the asphalt, a dark one inside it
    inner = road.filter(ImageFilter.MinFilter(3))
    inner2 = road.filter(ImageFilter.MinFilter(7))
    curb = ImageChops.subtract(road, inner)
    shade = ImageChops.subtract(inner, inner2)
    image.paste((176, 178, 190, 255), (0, 0), curb)
    image.paste((22, 22, 32, 255), (0, 0), shade)


# ---- Markings ----

WHITE = (232, 232, 240, 255)
YELLOW = (255, 200, 61, 255)
DARK = (16, 16, 24, 255)
DECK_SHADOW = (20, 24, 40, 255)  # under the bridge (not a water color)


def dashes(draw, a, b, gap=32, dash=14, margin=70, color=WHITE):
    length = math.hypot(b[0] - a[0], b[1] - a[1])
    ux, uy = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    for d in range(margin, int(length) - margin, gap):
        x0, y0 = a[0] + ux * d, a[1] + uy * d
        x1, y1 = a[0] + ux * (d + dash), a[1] + uy * (d + dash)
        draw.line((x0, y0, x1, y1), fill=color, width=2)


def draw_markings(image):
    draw = ImageDraw.Draw(image)
    y = ROAD_Y_NORTH
    # Dashed center lines on the straights (not in the gates, the tunnels, the bridge)
    dashes(draw, (1150, y), (GATE_X + GATE_HALF + GATE_TAPER + 40, y))
    dashes(draw, (GATE_X - GATE_HALF - GATE_TAPER - 40, y), (ROAD_X_WEST + 90, y))
    dashes(draw, (ROAD_X_WEST, y + 90), (ROAD_X_WEST, LOT[1] - 20))
    dashes(draw, (PARK_X + 80, ROAD_Y_SOUTH), (590, ROAD_Y_SOUTH), margin=10)
    dashes(draw, (ROAD_X_EAST, ROAD_Y_SOUTH - 90), (ROAD_X_EAST, 900), margin=20)
    dashes(draw, (ROAD_X_EAST, 510), (ROAD_X_EAST, 420), margin=10)
    # The gates: lane lines, arrows, a stop line past the booths
    for dy in (-34, 34):
        dashes(draw, (GATE_X - 160, y + dy), (GATE_X + 160, y + dy), gap=20, dash=10, margin=10)
    for lane in (-68, 0, 68):
        ax = GATE_X - 70
        draw.polygon([(ax, y + lane), (ax + 10, y + lane - 6), (ax + 10, y + lane + 6)], fill=WHITE)
        draw.rectangle((ax + 10, y + lane - 2, ax + 26, y + lane + 2), fill=WHITE)
    for i, yy in enumerate(range(y - GATE_HALF + 4, y + GATE_HALF - 4, 8)):
        draw.polygon([(GATE_X + 40, yy), (GATE_X + 46, yy), (GATE_X + 50, yy + 4), (GATE_X + 44, yy + 4)],
                     fill=YELLOW if i % 2 else DARK)
    # The start: a checkered line across the north road
    sx = START[0]
    for i, yy in enumerate(range(y - HALF, y + HALF, 6)):
        for j in range(2):
            draw.rectangle((sx + j * 6, yy, sx + j * 6 + 5, yy + 5),
                           fill=WHITE if (i + j) % 2 else DARK)
    # The roundabout: a dashed lane line, give-way lines at the entries, the island's
    # curb red and white
    cx, cy = RING
    for k in range(0, 360, 12):
        a0, a1 = math.radians(k), math.radians(k + 6)
        draw.line((cx + RING_R * math.cos(a0), cy + RING_R * math.sin(a0),
                   cx + RING_R * math.cos(a1), cy + RING_R * math.sin(a1)), fill=WHITE, width=2)
    for x0, y0, x1, y1 in (
        (cx - HALF + 4, cy + RING_R + HALF + 6, cx + HALF - 4, cy + RING_R + HALF + 6),
        (cx - RING_R - HALF - 6, cy - HALF + 4, cx - RING_R - HALF - 6, cy + HALF - 4),
    ):
        steps = 10
        for i in range(0, steps, 2):
            t0, t1 = i / steps, (i + 1) / steps
            draw.line((x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, x0 + (x1 - x0) * t1,
                       y0 + (y1 - y0) * t1), fill=WHITE, width=3)
    r = ISLAND_R + 6
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(150, 150, 160, 255))
    for k in range(0, 360, 15):
        draw.pieslice((cx - r, cy - r, cx + r, cy + r), k, k + 7.5, fill=(200, 40, 50, 255))
    draw.ellipse((cx - ISLAND_R, cy - ISLAND_R, cx + ISLAND_R, cy + ISLAND_R), fill=(46, 92, 52, 255))
    # The parking: the bays' lines
    for x, yy, rot, _ in PARKED:
        if rot in (0, 180):  # across: lines above and below
            for d in (-12, 12):
                draw.line((x - 16, yy + d, x + 16, yy + d), fill=WHITE, width=1)
        else:
            for d in (-13, 13):
                draw.line((x + d, yy - 16, x + d, yy + 16), fill=WHITE, width=1)
    # Hazard stripes along the quays' edges by the cranes (rails)
    for x, yy, rot in CRANES:
        if rot == 0:
            for dx in (-30, 30):
                draw.line((x + dx, yy - 160, x + dx, yy + 160), fill=(90, 90, 100, 255), width=2)
        else:
            for dy in (-30, 30):
                draw.line((x - 160, yy + dy, x + 160, yy + dy), fill=(90, 90, 100, 255), width=2)
    # Under the bridge: its shadow on the water (and not water: the karts don't sink)
    draw.rectangle((BRIDGE[0] + 40, ROAD_Y_SOUTH - 60, BRIDGE[1] - 40, ROAD_Y_SOUTH + 60),
                   fill=DECK_SHADOW)


# ---- Grounds ----


def draw_grounds(water, track):
    """1 on the track, 0.6 around (slow), 0 for the water and the walls"""
    grounds = Image.new("L", (SIZE, SIZE), 153)
    water_img = Image.new("L", (SIZE, SIZE))
    water_img.putdata([255 if w else 0 for w in water])
    grounds.paste(0, (0, 0), water_img)
    grounds.paste(255, (0, 0), track)
    # The parking is all track: around the parked cars too
    grounds.paste(255, LOT)
    draw = ImageDraw.Draw(grounds)

    def rect(x, y, sx, sy):
        draw.rectangle((x - sx / 2, y - sy / 2, x + sx / 2 - 1, y + sy / 2 - 1), fill=0)

    for x, y, sx, sy, *_ in CONTAINERS + [(*b, None) for b in WAREHOUSES + OFFICES] + [
        (*LIGHTHOUSE, None)
    ]:
        rect(x, y, sx, sy)
    # The tunnels' walls
    for a, b, _ in TUNNELS:
        if a[1] == b[1]:
            x0, x1 = sorted((a[0], b[0]))
            for s in (-1, 1):
                ya, yb = sorted((a[1] + s * TUNNEL_INNER, a[1] + s * TUNNEL_OUTER))
                draw.rectangle((x0, ya, x1, yb), fill=0)
        else:
            y0, y1 = sorted((a[1], b[1]))
            for s in (-1, 1):
                xa, xb = sorted((a[0] + s * TUNNEL_INNER, a[0] + s * TUNNEL_OUTER))
                draw.rectangle((xa, y0, xb, y1), fill=0)
    # The bridge's railings
    for s in (-1, 1):
        ya, yb = sorted((ROAD_Y_SOUTH + s * 58, ROAD_Y_SOUTH + s * 62))
        draw.rectangle((BRIDGE[0], ya, BRIDGE[1], yb), fill=0)
    # The gates: the booths' islands, the gantry's feet
    for x, y in GATE_ISLANDS:
        rect(x, y, *ISLAND_SIZE)
    for dy in (-GATE_HALF - 10, GATE_HALF + 10):
        rect(GATE_X, ROAD_Y_NORTH + dy, 12, 12)
    # The roundabout's island, its dead ends closed
    cx, cy = RING
    draw.ellipse((cx - ISLAND_R, cy - ISLAND_R, cx + ISLAND_R, cy + ISLAND_R), fill=0)
    draw.rectangle((cx - HALF, 0, cx + HALF, 56), fill=0)
    draw.rectangle((1510, cy - HALF, SIZE, cy + HALF), fill=0)
    # The parked cars
    for x, y, rot, _ in PARKED:
        if rot in (0, 180):
            rect(x, y, 22, 12)
        else:
            rect(x, y, 12, 22)
    # The cranes' legs
    for x, y, rot in CRANES:
        for i in (-1, 1):
            for j in (-1, 1):
                if rot == 0:
                    rect(x + 30 * i, y + 35 * j, 8, 8)
                else:
                    rect(x + 35 * i, y + 30 * j, 8, 8)
    draw.rectangle((0, 0, SIZE - 1, SIZE - 1), outline=0, width=4)
    return grounds.convert("RGB")


WATER_COLORS = ["#0b1433", "#0d183d", "#121e51", "#182561", "#1f3170", "#2a4488"]


def water_mask(image):
    targets = {tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in WATER_COLORS}
    return [1 if p[:3] in targets else 0 for p in image.getdata()]


# ---- Relief: the bridge ----


def bridge_height(x):
    t = (x - BRIDGE[0]) / (BRIDGE[1] - BRIDGE[0])
    if t <= 0 or t >= 1:
        return 0.0
    return BRIDGE_RISE * math.sin(math.pi * t) ** 0.8


def draw_heightmaps():
    """The physics' relief (the bridge's hump), the ground mesh's (flat)"""
    heights = Image.new("L", (SIZE, SIZE), 128)
    pixels = heights.load()
    for x in range(BRIDGE[0], BRIDGE[1] + 1):
        level = 128 + round(bridge_height(x) / HEIGHT_SCALE * 127)
        for y in range(ROAD_Y_SOUTH - 70, ROAD_Y_SOUTH + 71):
            pixels[x, y] = level
    return heights.convert("RGB"), Image.new("RGB", (SIZE, SIZE), (128, 128, 128))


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
        "backgroundTop": "#03011c",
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
            "arrows": sprite("assets/img/sprites/arrow-left.png", 20, 20, ARROWS),
        },
        "buildings": [box(*c[:5], f"container-{c[5]}") for c in CONTAINERS]
        + [box(*w, "warehouse") for w in WAREHOUSES]
        + [box(*o, "office") for o in OFFICES]
        + [box(*LIGHTHOUSE, "lighthouse")],
        "models": models(),
        "shelters": shelters(),
        "heightmap": "assets/img/maps/harbour-heights.png",
        "meshHeightmap": "assets/img/maps/harbour-mesh-heights.png",
        "heightScale": HEIGHT_SCALE,
        "terrainCell": 2,
        "meshCell": 32,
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
        "facades": FACADES,
    }


B = "assets/img/buildings/facade-"
FACADES = {
    **{
        f"container-{c}": {
            "wall": f"{B}container-{c}-side.png",
            "end": f"{B}container-{c}-end.png",
            "roof": f"{B}container-{c}-roof.png",
            "fit": "stretch",
        }
        for c in ("red", "blue", "green", "orange")
    },
    "warehouse": {
        "wall": f"{B}warehouse-upper.png",
        "ground": f"{B}warehouse-ground-bays.png",
        "roof": f"{B}warehouse-roof.png",
        "fit": "tile",
    },
    "office": {
        "wall": f"{B}office.png",
        "ground": f"{B}office-ground.png",
        "roof": f"{B}office-roof.png",
        "fit": "tile",
        "roofFit": "stretch",
    },
    "lighthouse": {"wall": f"{B}lighthouse.png"},
}
# The textures (tools/harbour/textures/<name>.png → facade-<name>.png)
FACADE_TEXTURES = [
    f"container-{c}-{part}" for c in ("red", "blue", "green", "orange")
    for part in ("side", "end", "roof")
] + [
    "warehouse-upper", "warehouse-ground-bays", "warehouse-roof",
    "office", "office-ground", "office-roof", "lighthouse",
]


def main(tilesets: Path, textures: Path):
    root = Path(__file__).resolve().parent.parent / "src/assets"
    tiles = load_sets(tilesets)
    ground = draw_ground(tiles)
    water = water_mask(ground)
    track = track_mask()
    paint_roads(ground, tiles, road_mask(track))
    draw_markings(ground)
    water = water_mask(ground)
    ground.convert("RGB").save(root / "img/maps/harbour.png", optimize=True)
    draw_grounds(water, track).save(root / "img/maps/harbour-grounds.png", optimize=True)
    heights, mesh = draw_heightmaps()
    heights.save(root / "img/maps/harbour-heights.png", optimize=True)
    mesh.save(root / "img/maps/harbour-mesh-heights.png", optimize=True)

    Image.open(textures / "background.png").convert("RGB").save(
        root / "img/maps/harbour-background.png", optimize=True
    )
    for name in FACADE_TEXTURES:
        Image.open(textures / f"{name}.png").convert("RGB").save(
            root / f"img/buildings/facade-{name}.png", optimize=True
        )
    (root / "json/maps/harbour.json").write_text(
        json.dumps(circuit_json(), separators=(",", ":"))
    )
    print("harbour: map, grounds, relief, decor and circuit written")


if __name__ == "__main__":
    sources = Path(__file__).resolve().parent / "harbour"
    main(
        Path(sys.argv[1]) if len(sys.argv) > 1 else sources / "tilesets",
        Path(sys.argv[2]) if len(sys.argv) > 2 else sources / "textures",
    )
