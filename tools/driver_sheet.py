"""Makes a driver's images from the views of its 3D model (design/vehicles/blender/driver_views.py):
its sprite sheet (the 32 turntable views, the race frames, the drifts' smoke and sparks taken
from another driver's sheet), its plain background colour, its portrait and its head.

usage: python3 tools/driver_sheet.py <views dir> <driver id> <#background> [<effects' driver id>]
  → src/assets/players/<driver id>/sprite.png, bg.png, head.png; src/assets/img/portraits/<driver id>.png
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PLAYERS = ROOT / "src/assets/players"
CELL, SIZE, BOTTOM, COLOURS = 128, 64, 96, 64
OUTLINE = (14, 14, 22, 255)


def small(image, size):
    """Shrinks a render: a hard edge, livelier colours, a dark outline"""
    image = image.convert("RGBA")
    alpha = image.getchannel("A").resize((size, size), Image.BOX).point(lambda a: 255 if a > 110 else 0)
    edge = Image.new("L", (size, size), 0)  # (offset wraps round: nothing on the borders)
    edge.paste(255, (1, 1, size - 1, size - 1))
    # (premultiplied, or the empty pixels darken the edges)
    flat = Image.new("RGBA", image.size, (0, 0, 0, 0))
    flat.alpha_composite(image)
    premul = Image.merge("RGB", [ImageChops.multiply(flat.getchannel(c), flat.getchannel("A")) for c in "RGB"]).resize((size, size), Image.BOX)
    soft = image.getchannel("A").resize((size, size), Image.BOX)
    p, a = premul.load(), soft.load()
    for y in range(size):
        for x in range(size):
            if a[x, y]:
                p[x, y] = tuple(min(255, round(c * 255 / a[x, y])) for c in p[x, y])
    rgb = ImageEnhance.Brightness(ImageEnhance.Color(premul).enhance(1.3)).enhance(1.35)
    rgb = rgb.filter(ImageFilter.UnsharpMask(0.8, 70, 0))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    grown = ImageChops.lighter(alpha, ImageChops.lighter(
        ImageChops.lighter(ImageChops.offset(alpha, 1, 0), ImageChops.offset(alpha, -1, 0)),
        ImageChops.lighter(ImageChops.offset(alpha, 0, 1), ImageChops.offset(alpha, 0, -1))))
    out.paste(OUTLINE, (0, 0), ImageChops.multiply(grown, edge))
    out.paste(rgb, (0, 0), alpha)
    return out


def palette(images):
    """The same few colours for all the views"""
    strip = Image.new("RGB", (sum(i.width for i in images), images[0].height))
    x = 0
    for image in images:
        strip.paste(image.convert("RGB"), (x, 0))
        x += image.width
    table = strip.quantize(COLOURS, method=Image.MEDIANCUT, kmeans=3)
    out = []
    for image in images:
        plain = image.convert("RGB").quantize(palette=table, dither=Image.Dither.NONE).convert("RGBA")
        plain.putalpha(image.getchannel("A"))
        out.append(plain)
    return out


def effect(sheet, row, col):
    """What a drift frame adds to the kart: the pixels the two other rows do not have"""
    cells = [sheet.crop((col * CELL, r * CELL, (col + 1) * CELL, (r + 1) * CELL)) for r in (1, 2, 3)]
    P = [c.load() for c in cells]
    out = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    o, mine = out.load(), P[row - 1]
    others = [p for i, p in enumerate(P) if i != row - 1]
    for y in range(CELL):
        for x in range(CELL):
            if mine[x, y][3] and all(p[x, y] != mine[x, y] for p in others):
                o[x, y] = mine[x, y]
    return out


def main():
    views_dir, driver, background = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    model = sys.argv[4] if len(sys.argv) > 4 else "loki"
    views = palette([small(Image.open(views_dir / f"{i:02d}.png"), SIZE) for i in range(32)])
    low = max(v.getbbox()[3] for v in views)
    sheet = Image.new("RGBA", (CELL * 10, CELL * 10), (0, 0, 0, 0))

    def put(view, col, row, under=None):
        cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        if under:
            cell.alpha_composite(under)
        cell.alpha_composite(views[view], ((CELL - SIZE) // 2, BOTTOM - low))
        sheet.paste(cell, (col * CELL, row * CELL))

    for col, view in enumerate((16, 20, 16, 12, 16, 16, 16, 16, 16)):
        put(view, col, 0)
    effects = Image.open(PLAYERS / model / "sprite.png").convert("RGBA")
    for row in (1, 2, 3):
        for col in range(6):
            put(20 if col < 3 else 12, col, row, effect(effects, row, col))
    for i in range(32):
        put(i, i % 8, 4 + i // 8)
    out = PLAYERS / driver
    out.mkdir(parents=True, exist_ok=True)
    sheet.save(out / "sprite.png", optimize=True)
    Image.new("RGBA", (5, 5), background).save(out / "bg.png")
    bust = palette([small(Image.open(views_dir / "bust.png"), 128)])[0]
    bust.save(ROOT / f"src/assets/img/portraits/{driver}.png", optimize=True)
    head = bust.crop((6, 14, 118, 126)).resize((64, 64), Image.LANCZOS)
    solid = head.getchannel("A").point(lambda a: 255 if a > 120 else 0)
    head = head.convert("RGB").quantize(32, kmeans=2).convert("RGBA")
    head.putalpha(solid)
    head.save(out / "head.png", optimize=True)


main()
