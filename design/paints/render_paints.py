"""
Les peintures posées sur les vrais karts du jeu, sans navigateur : le code de
src/app/engine/kart3d réuni par esbuild, dessiné par render_karts.ts.

  python design/paints/render_paints.py planche.png [--paints a,b] [--vehicles kart,carpe]
"""

import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
HUES = ROOT / "src" / "app" / "engine" / "kart3d" / "kart-paint.ts"


def hues():
    """Les teintes de chaque peinture, lues dans le jeu"""
    text = HUES.read_text()
    block = text[text.index("PAINT_HUES") :]
    block = block[: block.index("};")]
    return {
        name.strip('"'): tuple(re.findall(r"#[0-9a-f]{6}", colors))
        for name, colors in re.findall(r'("[\w-]+"|\w+): \[([^\]]+)\]', block)
    }


def decode(url, folder):
    """Une image du jeu en pixels bruts, pour render_karts.ts"""
    path = ROOT / "src" / url
    out = folder / (url.replace("/", "_") + ".rgba")
    if out.exists() or not path.exists():
        return
    image = Image.open(path).convert("RGBA")
    head = image.width.to_bytes(4, "little") + image.height.to_bytes(4, "little")
    out.write_bytes(head + image.tobytes())


def render(views):
    """Chaque vue (dict, voir render_karts.ts) dessinée : une image RGBA par vue"""
    with tempfile.TemporaryDirectory() as name:
        folder = Path(name)
        for i, view in enumerate(views):
            look = view["look"]
            decode(f"assets/img/emblems/{look['driver']}.png", folder)
            if look.get("paint"):
                decode(f"assets/img/paints/{look['paint']}.webp", folder)
            view["out"] = str(folder / f"{i}.raw")
        (folder / "views.json").write_text(json.dumps(views))
        subprocess.run(
            [
                ROOT / "node_modules" / ".bin" / "esbuild",
                "design/paints/render_karts.ts",
                "--bundle",
                "--platform=node",
                "--log-level=error",
                f"--outfile={folder / 'karts.cjs'}",
            ],
            cwd=ROOT,
            check=True,
        )
        subprocess.run(
            ["node", folder / "karts.cjs", folder / "views.json", folder],
            cwd=ROOT,
            check=True,
        )
        return [
            Image.frombytes("RGBA", (v["w"], v["h"]), Path(v["out"]).read_bytes())
            for v in views
        ]


def font(size):
    try:
        return ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", size)
    except OSError:
        return ImageFont.load_default()


# (son pilote, la largeur de l'image et son milieu, en mètres)
SHOWN = {
    "kart": ("turbo-tina", 2.5, 0.62),
    "carpe": ("hat-trick", 3.1, 0.7),
    "drakkar": ("loki", 3.7, 0.85),
    "carotte": ("tooney", 2.9, 0.7),
    "kaminari": ("ninja-drift", 3.0, 0.6),
    "tsubame": ("luna-star", 3.0, 0.6),
    "monoplace": ("captain-bolt", 3.4, 0.55),
    "tracteur": ("rex-rumble", 3.0, 0.8),
    "rover": ("luna-star", 3.2, 0.75),
    "traineau": ("chef-pepper", 3.6, 0.8),
    "moto-neon": ("punk-fox", 2.8, 0.7),
    "nuage": ("turbo-tina", 3.1, 0.75),
    "fusee": ("captain-bolt", 3.2, 0.75),
}


def view(vehicle, paint, w, h, yaw=35, pitch=24, zoom=1, **more):
    driver, wide, at = SHOWN[vehicle]
    look = {"driver": driver, "vehicle": vehicle}
    if paint:
        look["paint"] = paint
    return {
        "look": look,
        "yaw": yaw,
        "pitch": pitch,
        "w": w,
        "h": h,
        "wide": wide * zoom,
        "at": at,
        **more,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("out")
    parser.add_argument("--paints", default="")
    parser.add_argument("--vehicles", default="kart,carpe,kaminari")
    parser.add_argument("--size", type=int, default=260)
    parser.add_argument("--columns", type=int, default=2)
    options = parser.parse_args()
    names = [n for n in options.paints.split(",") if n] or list(hues())
    vehicles = options.vehicles.split(",")
    w = options.size
    h = round(w * 0.8)
    views = []
    for name in names:
        for vehicle in vehicles:
            views.append(view(vehicle, name, w, h))
        views.append(view(vehicles[0], name, w, h, yaw=195, pitch=30))
        # (de loin : comme derrière un adversaire en course)
        for vehicle in (vehicles[0], vehicles[-1]):
            views.append(view(vehicle, name, w // 2, h // 2, yaw=200, zoom=1.7))
    images = render(views)
    big = len(vehicles) + 1
    each = big + 2
    cell = w * big + w // 2
    label = 22
    rows = -(-len(names) // options.columns)
    sheet = Image.new("RGB", (cell * options.columns, (h + label) * rows), (52, 74, 92))
    pen = ImageDraw.Draw(sheet)
    for i, name in enumerate(names):
        x = i % options.columns * cell
        y = i // options.columns * (h + label)
        pen.text((x + 8, y + 4), name, font=font(15), fill=(255, 255, 255))
        for k in range(each):
            image = images[i * each + k]
            far = k - big
            place = (
                (x + k * w, y + label)
                if far < 0
                else (x + big * w, y + label + far * h // 2)
            )
            sheet.paste(image, place, image)
    sheet.save(options.out)


if __name__ == "__main__":
    main()
