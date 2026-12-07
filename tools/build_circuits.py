"""Builds the drivers' circuits from short specs (tools/circuit_specs.py): map, grounds,
heights and JSON, from PixelLab textures and sprites (tools/circuits/assets/<theme>/).

A circuit is a loop (its centerline, in 32px tiles on a 40×40 grid) and a width:
  - "walls": indoors, everything off the track is walls (boxes with facades), the
    corridors follow the grid;
  - "open": the track crosses a slow ground (grass, snow), decor sprites around;
  - "void": off the track is a void the karts fall into (lava, space, the sky).
Regions (rectangles) can change the floor, the facade or the off-track ground.
Extras: conveyor belts (push the karts), toxic puddles (poison), fake walls (boxes
you drive through) and fake roads (they look like the track, you fall).

usage: python3 tools/build_circuits.py [<circuit id>...]   (default: all)
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from circuit_specs import SPECS  # noqa: E402

TILE = 32
TILES = 40
SIZE = TILE * TILES
ROOT = Path(__file__).resolve().parent.parent / "src/assets"
SOURCES = Path(__file__).resolve().parent / "circuits/assets"
HEIGHT_SCALE = 4
VOID_DEPTH = -4.0
POISON_COLORS = [(70, 200, 40), (120, 240, 70), (40, 140, 30)]


def px(point):
    return (point[0] * TILE, point[1] * TILE)


def texture(theme, name, crop=None):
    image = Image.open(SOURCES / theme / f"{name}.png").convert("RGB")
    if crop:
        w, h = image.size
        image = image.crop((int(w * crop[0]), int(h * crop[1]), int(w * crop[2]), int(h * crop[3])))
        image = image.resize((64, 64), Image.NEAREST)
    return image


def tiled(tex, size=SIZE):
    out = Image.new("RGB", (size, size))
    for y in range(0, size, tex.height):
        for x in range(0, size, tex.width):
            out.paste(tex, (x, y))
    return out


def polyline_mask(points, width, closed=True):
    """L mask of a thick polyline with round joints"""
    mask = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(mask)
    pts = [px(p) for p in points] + ([px(points[0])] if closed else [])
    draw.line(pts, fill=255, width=int(width))
    r = width / 2
    for x, y in pts:
        draw.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return mask


def rect_mask(rects):
    mask = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(mask)
    for x0, y0, x1, y1 in rects:
        draw.rectangle((x0, y0, x1 - 1, y1 - 1), fill=255)
    return mask


def quantize(image, colors):
    """The image with only these colors (the nearest one for each pixel)"""
    palette = Image.new("P", (1, 1))
    flat = [c for color in colors for c in color]
    palette.putpalette(flat + flat[:3] * (256 - len(colors)))
    return image.quantize(palette=palette, dither=Image.Dither.NONE).convert("RGB")


def void_image(spec, rng):
    """The void: noise in its own colors only (the engine's water)"""
    colors = [tuple(c) for c in spec["void"]["colors"]]
    # (with stars: the last color is theirs only)
    base = colors[:-1] if spec["void"].get("stars") else colors
    small = Image.new("RGB", (SIZE // 16, SIZE // 16))
    pix = small.load()
    for y in range(small.height):
        for x in range(small.width):
            pix[x, y] = base[rng.randrange(len(base))]
    big = small.resize((SIZE, SIZE), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))
    image = quantize(big, base)
    # Stars (in the void's colors too, the last one)
    if spec["void"].get("stars"):
        draw = ImageDraw.Draw(image)
        for _ in range(900):
            x, y = rng.randrange(SIZE), rng.randrange(SIZE)
            draw.point((x, y), fill=colors[-1])
    return image


def segments(points):
    pts = [px(p) for p in points]
    return list(zip(pts, pts[1:] + pts[:1]))


def heading(a, b):
    """Engine direction: the karts head to (sin r, cos r)"""
    return (math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])) + 360) % 360


def checkpoints(points, half):
    """Across the track: one in each segment, the last just past the start"""
    segs = segments(points)
    out = []
    length = half + 22

    def across(x, y, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 1
        nx, ny = -dy / d, dx / d
        return ((round(x - nx * length), round(y - ny * length)), (round(x + nx * length), round(y + ny * length)))

    for i, (a, b) in enumerate(segs):
        t = 0.6 if i == 0 else 0.5
        if i == 0 and math.hypot(b[0] - a[0], b[1] - a[1]) < 260:
            continue
        out.append(across(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a, b))
    a, b = segs[0]
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    t = 96 / d
    out.append(across(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a, b))
    return out


def start_of(points):
    a, b = px(points[0]), px(points[1])
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    t = 48 / d
    return (round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t)), heading(a, b)


def in_rect(rect, x, y):
    return rect[0] <= x < rect[2] and rect[1] <= y < rect[3]


def region_value(spec, key, x, y, default):
    for region in spec.get("regions", []):
        if key in region and in_rect(region["rect"], x, y):
            return region[key]
    return default


def wall_boxes(open_tile):
    used = [[False] * TILES for _ in range(TILES)]
    boxes = []
    for y in range(TILES):
        x = 0
        while x < TILES:
            if open_tile[y][x] or used[y][x]:
                x += 1
                continue
            x1 = x
            while x1 < TILES and not open_tile[y][x1] and not used[y][x1] and x1 - x < 8:
                x1 += 1
            y1 = y + 1
            while y1 < TILES and y1 - y < 8 and all(
                not open_tile[y1][i] and not used[y1][i] for i in range(x, x1)
            ):
                y1 += 1
            for j in range(y, y1):
                for i in range(x, x1):
                    used[j][i] = True
            boxes.append((x, y, x1, y1))
            x = x1
    return boxes


def build(spec):
    cid, theme = spec["id"], spec["theme"]
    rng = random.Random(cid)
    kind = spec["kind"]
    half = spec["half"]
    points = spec["centerline"]
    track_mask = polyline_mask(points, half * 2)
    sprites = {}
    buildings = []
    water_colors = []

    floor = tiled(texture(theme, "track", spec.get("track_crop")))
    for region in spec.get("regions", []):
        if "track" in region:
            alt = tiled(texture(theme, region["track"], region.get("crop")))
            floor.paste(alt.crop(region["rect"]), region["rect"][:2])

    grounds = Image.new("L", (SIZE, SIZE), 0)

    if kind == "walls":
        wide = polyline_mask(points, (half + spec.get("gap", 14)) * 2)
        open_tile = [
            [wide.crop((x * TILE, y * TILE, x * TILE + TILE, y * TILE + TILE)).getbbox() is not None
             for x in range(TILES)]
            for y in range(TILES)
        ]
        drivable = Image.new("L", (SIZE, SIZE), 0)
        dd = ImageDraw.Draw(drivable)
        for y in range(TILES):
            for x in range(TILES):
                if open_tile[y][x]:
                    dd.rectangle((x * TILE, y * TILE, x * TILE + TILE - 1, y * TILE + TILE - 1), fill=255)
        ground = floor
        grounds.paste(255, mask=drivable)
        for x0, y0, x1, y1 in wall_boxes(open_tile):
            cx, cy = (x0 + x1) / 2 * TILE, (y0 + y1) / 2 * TILE
            facade = region_value(spec, "facade", cx, cy, "wall")
            buildings.append({
                "x": cx, "y": cy, "sizeX": (x1 - x0) * TILE, "sizeY": (y1 - y0) * TILE,
                "height": rng.choice(spec.get("heights", [80, 96, 110])),
                "color": 3215387, "opacity": 1, "facade": facade,
            })
        # Lights along the walls, inside the corridors
        if "lamp" in spec:
            spots = []
            for y in range(TILES):
                for x in range(TILES):
                    if not open_tile[y][x]:
                        continue
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < TILES and 0 <= ny < TILES and not open_tile[ny][nx]:
                            spots.append((x * TILE + 16 + dx * 10, y * TILE + 16 + dy * 10))
                            break
            rng.shuffle(spots)
            kept = []
            for s in spots:
                if all(math.hypot(s[0] - k[0], s[1] - k[1]) > spec["lamp"].get("spacing", 150) for k in kept):
                    kept.append(s)
            sprites["lamp"] = kept
    else:
        off_kind = spec.get("off", "slow")
        # Off the track: a slow ground, or the void, by region
        ground = Image.new("RGB", (SIZE, SIZE))
        slow_mask = Image.new("L", (SIZE, SIZE), 0)
        void_mask = Image.new("L", (SIZE, SIZE), 0)
        sd, vd = ImageDraw.Draw(slow_mask), ImageDraw.Draw(void_mask)
        default_rect = (0, 0, SIZE, SIZE)
        sd.rectangle(default_rect, fill=255 if off_kind == "slow" else 0)
        vd.rectangle(default_rect, fill=255 if off_kind == "void" else 0)
        for region in spec.get("regions", []):
            if "off" in region:
                x0, y0, x1, y1 = region["rect"]
                sd.rectangle((x0, y0, x1 - 1, y1 - 1), fill=255 if region["off"] == "slow" else 0)
                vd.rectangle((x0, y0, x1 - 1, y1 - 1), fill=255 if region["off"] == "void" else 0)
        if "off_texture" in spec:
            ground.paste(tiled(texture(theme, spec["off_texture"], spec.get("off_crop"))), mask=slow_mask)
        if spec.get("void"):
            ground.paste(void_image(spec, rng), mask=void_mask)
            water_colors = [tuple(c) for c in spec["void"]["colors"]]
        # The track, its edges (curbs or a line)
        edge = spec.get("edge")
        if edge:
            edge_mask = polyline_mask(points, half * 2 + 8)
            ground.paste(edge[0], mask=edge_mask)
            if len(edge) > 1:
                stripes = Image.new("RGB", (SIZE, SIZE), edge[0])
                sdraw = ImageDraw.Draw(stripes)
                for k in range(-SIZE, SIZE * 2, 24):
                    sdraw.polygon([(k, 0), (k + 12, 0), (k + 12 + SIZE, SIZE), (k + SIZE, SIZE)], fill=edge[1])
                ground.paste(stripes, mask=edge_mask)
        ground.paste(floor, mask=track_mask)
        grounds.paste(153, mask=slow_mask)
        grounds.paste(0, mask=void_mask)
        if spec.get("edge"):
            grounds.paste(255, mask=polyline_mask(points, half * 2 + 8))
        grounds.paste(255, mask=track_mask)

    # Fake roads: like the track, but the void (falls): the track's colors shifted by 1
    if spec.get("fake_roads"):
        quantized = floor.quantize(colors=8, dither=Image.Dither.NONE)
        raw = quantized.getpalette()[: 8 * 3]
        base = [tuple(raw[i : i + 3]) for i in range(0, len(raw), 3)]
        fake = [(r, g, b ^ 1) for r, g, b in base]
        # The real track: its palette only (never a void color); the fakes: shifted
        ground.paste(quantize(floor, base), mask=track_mask)
        fake_mask = Image.new("L", (SIZE, SIZE), 0)
        for road in spec["fake_roads"]:
            fake_mask.paste(255, mask=polyline_mask(road, half * 2, closed=False))
        fake_mask.paste(0, mask=track_mask)
        ground.paste(quantize(floor, fake), mask=fake_mask)
        grounds.paste(0, mask=fake_mask)
        water_colors = water_colors + fake

    # Conveyor belts: their texture turned the way they push
    conveyors = []
    for x0, y0, x1, y1, dx, dy in spec.get("conveyors", []):
        belt = texture(theme, "conveyor")
        if abs(dx) > abs(dy):
            belt = belt.rotate(90)
        ground.paste(tiled(belt).crop((x0, y0, x1, y1)), (x0, y0))
        conveyors.append({"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0, "dx": dx, "dy": dy})

    # Toxic puddles: they poison (the view blurs)
    poison = []
    draw = ImageDraw.Draw(ground)
    for x, y, r in spec.get("poison", []):
        for color, share in zip(POISON_COLORS, (1, 0.7, 0.35)):
            for _ in range(4):
                ox, oy = rng.uniform(-r, r) * 0.3, rng.uniform(-r, r) * 0.3
                rr = r * share * rng.uniform(0.7, 0.95)
                draw.ellipse((x + ox - rr, y + oy - rr, x + ox + rr, y + oy + rr), fill=color)
        poison.append({"x": x, "y": y, "radius": r})

    # Start line
    (sx, sy), direction = start_of(points)
    a, b = px(points[0]), px(points[1])
    vertical = abs(b[1] - a[1]) > abs(b[0] - a[0])
    for i in range(-half, half, 6):
        for j in range(2):
            color = (235, 235, 240) if ((i // 6) + j) % 2 else (16, 16, 20)
            if vertical:
                draw.rectangle((sx + i, sy + 20 + j * 6, sx + i + 5, sy + 25 + j * 6), fill=color)
            else:
                draw.rectangle((sx + 20 + j * 6, sy + i, sx + 25 + j * 6, sy + i + 5), fill=color)

    # Decor: sprites off the track (open / void: only where the ground is solid),
    # boxes (buildings) away from it
    decor_mask = polyline_mask(points, half * 2 + 30)
    gdraw = ImageDraw.Draw(grounds)
    for item in spec.get("decor", []):
        spots = []
        tries = 0
        while len(spots) < item["count"] and tries < 4000:
            tries += 1
            seg = rng.choice(segments(points))
            t = rng.random()
            x = seg[0][0] + (seg[1][0] - seg[0][0]) * t
            y = seg[0][1] + (seg[1][1] - seg[0][1]) * t
            dx, dy = seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]
            d = math.hypot(dx, dy) or 1
            side = rng.choice((-1, 1)) * (half + rng.uniform(22, item.get("spread", 90)))
            x, y = round(x - dy / d * side), round(y + dx / d * side)
            if not (8 < x < SIZE - 8 and 8 < y < SIZE - 8):
                continue
            if decor_mask.getpixel((x, y)) or grounds.getpixel((x, y)) == 0:
                continue
            if any(math.hypot(x - s[0], y - s[1]) < item.get("apart", 26) for s in spots):
                continue
            spots.append((x, y))
        for x, y in spots:
            gdraw.ellipse((x - 3, y - 3, x + 3, y + 3), fill=0)
        sprites[item["name"]] = spots
    for item in spec.get("boxes", []):
        placed = 0
        tries = 0
        while placed < item["count"] and tries < 3000:
            tries += 1
            w = rng.choice(item["sizes"])
            h = rng.choice(item["sizes"])
            x, y = rng.randrange(40, SIZE - 40 - w), rng.randrange(40, SIZE - 40 - h)
            area = polyline_mask(points, half * 2 + item.get("clearance", 70)).crop((x, y, x + w, y + h))
            if area.getbbox() is not None:
                continue
            if any(abs(bx["x"] - (x + w / 2)) < (bx["sizeX"] + w) / 2 + 8 and abs(bx["y"] - (y + h / 2)) < (bx["sizeY"] + h) / 2 + 8 for bx in buildings):
                continue
            buildings.append({
                "x": x + w / 2, "y": y + h / 2, "sizeX": w, "sizeY": h,
                "height": rng.choice(item["heights"]), "color": 3215387, "opacity": 1,
                "facade": item.get("facade", "wall"),
            })
            if not item.get("floating"):
                gdraw.rectangle((x, y, x + w - 1, y + h - 1), fill=0)
            placed += 1
    for fx, fy, fw, fh in spec.get("fake_walls", []):
        # Drawn, but the karts drive through (the ground under them stays as it is)
        buildings.append({
            "x": fx * TILE + fw * TILE / 2, "y": fy * TILE + fh * TILE / 2,
            "sizeX": fw * TILE, "sizeY": fh * TILE, "height": 70,
            "color": 3215387, "opacity": 1, "facade": "wall",
        })

    # Open circuits: lamps along the track's edges, on both sides in turn
    if kind != "walls" and "lamp" in spec:
        spots = []
        spacing = spec["lamp"].get("spacing", 150)
        for i, (a0, b0) in enumerate(segments(points)):
            dx, dy = b0[0] - a0[0], b0[1] - a0[1]
            d = math.hypot(dx, dy) or 1
            for k in range(int(d // spacing)):
                t = (k + 0.5) * spacing / d
                side = (half - 6) * (1 if (i + k) % 2 else -1)
                x = round(a0[0] + dx * t - dy / d * side)
                y = round(a0[1] + dy * t + dx / d * side)
                spots.append((x, y))
                gdraw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=0)
        sprites["lamp"] = spots

    # Heights: the void lower than the ground (the karts fly over its edge)
    heights = None
    if water_colors:
        heights = Image.new("L", (SIZE, SIZE), 128)
        bottom = max(0, round(128 + VOID_DEPTH / HEIGHT_SCALE * 127))
        low = Image.new("L", (SIZE, SIZE), 0)
        lpix = low.load()
        gpix = ground.load()
        targets = set(water_colors)
        for y in range(SIZE):
            for x in range(SIZE):
                if gpix[x, y] in targets:
                    lpix[x, y] = 255
        # (fake roads stay at the ground's level: they must look real)
        if spec.get("fake_roads"):
            for road in spec["fake_roads"]:
                low.paste(0, mask=polyline_mask(road, half * 2, closed=False))
        low = low.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(2))
        heights.paste(bottom, mask=low)

    # Write
    ground.save(ROOT / f"img/maps/{cid}.png", optimize=True)
    grounds.convert("RGB").save(ROOT / f"img/maps/{cid}-grounds.png", optimize=True)
    texture(theme, "background").save(ROOT / f"img/maps/{cid}-background.png", optimize=True)
    facades = {}
    for name in ("wall", "wall2"):
        path = SOURCES / theme / f"{name}.png"
        if path.exists():
            Image.open(path).convert("RGB").save(ROOT / f"img/buildings/facade-{cid}-{name}.png", optimize=True)
            facades[name] = {"wall": f"assets/img/buildings/facade-{cid}-{name}.png"}
    sprite_defs = {}
    for item in spec.get("decor", []) + ([dict(spec["lamp"], name="lamp")] if "lamp" in spec else []):
        source = item.get("source", f"{theme}/{item['image']}")
        out = f"img/sprites/{cid}-{item['image']}.png"
        Image.open(SOURCES / f"{source}.png").convert("RGBA").save(ROOT / out, optimize=True)
        sprite_defs[item["name"]] = {
            "texfile": f"assets/{out}", "width": item["width"], "height": item["height"],
            "autorotate": True,
            "positions": [{"x": x, "y": y} for x, y in sprites.get(item["name"], [])],
        }
    data = {
        "id": cid,
        "name": spec["name"],
        "map": f"assets/img/maps/{cid}.png",
        "normales": f"assets/img/maps/{cid}-grounds.png",
        "background": f"assets/img/maps/{cid}-background.png",
        "backgroundTop": spec.get("sky", "#101018"),
        "backgroundBottom": spec.get("sky", "#101018"),
        "bgColor": spec.get("sky", "#101018"),
        "music": "assets/m4a/pixel-speedster.m4a",
        "musicVolume": 0.5,
        "startPosition": {"x": sx, "y": sy},
        "direction": round(direction),
        "mapGrounds": [],
        "three": {},
        "checkpoints": [{"a": {"x": a[0], "y": a[1]}, "b": {"x": b[0], "y": b[1]}} for a, b in checkpoints(points, half)],
        "items": [],
        "sprites": sprite_defs,
        "buildings": buildings,
        "facades": facades,
    }
    if water_colors:
        data["water"] = {
            "colors": ["#%02x%02x%02x" % c for c in water_colors],
            "tolerance": 0,
            "respawnDelay": 2200,
        }
        data["heightmap"] = f"assets/img/maps/{cid}-heights.png"
        data["heightScale"] = HEIGHT_SCALE
        heights.save(ROOT / f"img/maps/{cid}-heights.png", optimize=True)
    if spec.get("lighting"):
        lighting = dict(spec["lighting"])
        lights = []
        for light in lighting.pop("lights", []):
            lights.append(light)
        lighting["lights"] = lights
        data["lighting"] = lighting
    if spec.get("weather"):
        data["weather"] = spec["weather"]
    if conveyors:
        data["conveyors"] = conveyors
    if poison:
        data["poisonZones"] = poison
    (ROOT / f"json/maps/{cid}.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"{cid}: {len(buildings)} boxes, {sum(len(v) for v in sprites.values())} sprites")


def main(ids):
    for spec in SPECS:
        if spec.get("built_by"):
            # (built by its own script)
            if spec["id"] in ids:
                print(f"{spec['id']}: built by {spec['built_by']}")
            continue
        if not ids or spec["id"] in ids:
            build(spec)


if __name__ == "__main__":
    main(sys.argv[1:])
