"""
Les vignettes du garage (src/assets/img/garage) : les véhicules, les roues, les accessoires
et les peintures, dessinés avec les vrais modèles du jeu, sans navigateur.

  python design/garage/render_thumbs.py [--only vehicles,wheels,parts,paints]

À relancer quand un véhicule, une roue, un accessoire ou une peinture change ou s'ajoute.
"""

import argparse
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "design" / "paints"))
from render_paints import SHOWN, hues, render  # noqa: E402

OUT = ROOT / "src" / "assets" / "img" / "garage"
# (l'image d'une vignette d'ordinateur, 134 × 118, deux fois plus fine)
BOX = (268, 236)
CATALOG = (ROOT / "src/app/menu/catalog.ts").read_text()


def drivers():
    folder = ROOT / "src/assets/img/emblems"
    return sorted(p.stem for p in folder.glob("*.png"))


def accessories():
    """Chaque accessoire qui se voit : son id, son modèle, sa teinte"""
    block = CATALOG.split("KART_GADGETS: GaragePart[] = [")[1].split("\n];")[0]
    for part in block.split("\n  {")[1:]:
        found = {
            key: re.search(rf'\b{key}: "([^"]+)"', part)
            for key in ("id", "model", "tint")
        }
        if found["model"]:
            yield {k: m.group(1) for k, m in found.items() if m}


def view(look, wide, at, yaw=35, pitch=18, w=560, h=440, **more):
    look = {"driver": "loki", "vehicle": "kart", **look}
    return {
        "look": look,
        "yaw": yaw,
        "pitch": pitch,
        "w": w,
        "h": h,
        "wide": wide,
        "at": at,
        "alone": True,
        **more,
    }


def jobs(only):
    if "vehicles" in only:
        for vehicle, (driver, wide, at) in SHOWN.items():
            look = {"driver": driver, "vehicle": vehicle}
            yield f"v-{vehicle}", view(look, wide * 1.15, at * 0.8), None
    if "wheels" in only:
        for path in sorted((ROOT / "src/assets/models").glob("wheel-*.glb")):
            name = path.stem.removeprefix("wheel-")
            if name.endswith(("-eco", "-mini")):
                continue
            turned = view(
                {"wheel": name}, 2.2, 0.4, yaw=62, pitch=8, w=1800, h=1400
            )
            yield f"r-{name}", turned, WHEEL
    if "parts" in only:
        for part in accessories():
            look = {"accessory": part["model"]}
            if "tint" in part:
                look["tint"] = part["tint"]
            # (devant : le pare-choc, le fer à cheval ; derrière : les autres)
            yaw = 35 if part["model"] in ("pare-choc", "fer") else 205
            yield f"a-{part['id']}", view(look, 2.6, 0.55, yaw=yaw), None
    if "paints" in only:
        for driver in drivers():
            yield f"p-{driver}", view({"driver": driver}, 2.6, 0.5), None
        for paint in hues():
            yield f"p-{paint}", view({"paint": paint}, 2.6, 0.5), None
        yield "p-legende", view({"legend": True}, 2.6, 0.5), None


# (la roue avant dans l'image du kart entier, vu de côté)
WHEEL = (0.225, 0.425, 0.525, 0.81)


def fit(image, crop):
    if crop:
        w, h = image.size
        x0, y0, x1, y1 = crop
        image = image.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
    image = image.crop(image.getbbox())
    image.thumbnail(BOX, Image.LANCZOS)
    return image


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="vehicles,wheels,parts,paints")
    parser.add_argument("--sheet", help="une planche de contrôle, à côté")
    parser.add_argument("--names", help="celles-là seulement : a-wing,p-pois")
    options = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    todo = list(jobs(options.only.split(",")))
    if options.names:
        todo = [one for one in todo if one[0] in options.names.split(",")]

    def run(part):
        for (name, _, crop), image in zip(part, render([v for _, v, _ in part])):
            fit(image, crop).save(OUT / f"{name}.webp", quality=84, method=6)

    with ThreadPoolExecutor(3) as pool:
        list(pool.map(run, [todo[k::3] for k in range(3)]))
    if options.sheet:
        w, h, columns = 150, 130, 10
        rows = (len(todo) + columns - 1) // columns
        sheet = Image.new("RGB", (w * columns, h * rows), (19, 42, 64))
        for i, (name, _, _) in enumerate(todo):
            image = Image.open(OUT / f"{name}.webp").convert("RGBA")
            image.thumbnail((w - 10, h - 10))
            sheet.paste(image, (i % columns * w + 5, i // columns * h + 5), image)
        sheet.save(options.sheet)


main()
