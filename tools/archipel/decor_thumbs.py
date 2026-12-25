"""Les vignettes des décors qu'on pose sur une île construite (écran « Mon archipel »).
Lit le catalogue (decor-catalog.ts) et les vrais modèles (hub-props.ts), les dessine ici (ni navigateur ni jeu), écrit src/assets/hub/archipel/decor/<id>-<variante>.webp et ôte celles qui ne servent plus.
À relancer après un décor ajouté ou changé : .venv/bin/python tools/archipel/decor_thumbs.py [--sheet planche.png] [id…]
"""

import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/assets/hub/archipel/decor"
# Le cadre d'une vignette (px), sa marge ; dessinée d'abord tant de fois plus grande
SIZE = (256, 192)
PAD = 3
OVER = 3
QUALITY = 84
# Ce qui brille, un peu plus clair que dans le jeu : la tuile n'a pas de nuit
BRIGHT = 1.3
# L'œil : tourné d'autant depuis la façade, au-dessus de l'horizon (degrés)
TURN, RISE = 35, 28
# Des décors mieux vus d'ailleurs : leur (TURN, RISE)
VIEWS = {
    "bones": (20, 52),
    "pebbles": (35, 46),
    "lilyPads": (35, 42),
    "jungleHut": (35, 12),
    "tent": (-40, 22),
    "tallGrass": (0, 14),
}

# Lancé par Node une fois assemblé par esbuild : un fichier de triangles, son sommaire
EXPORT = """
import { writeFileSync } from "node:fs";
import { DECORS } from "./src/app/engine/hub/archipel/decor-catalog";
import { GLOW_TINTS, TINTED, propModel, propTints } from "./src/app/engine/hub/hub-props";
const [folder] = process.argv.slice(2);
const parts = [];
const list = [];
let at = 0;
for (const { id, type, variants, family } of DECORS) {
  for (const [rank, hue] of variants.entries()) {
    const model = propModel(type, false, hue);
    const [p, c] = ["position", "color"].map((name) => model.getAttribute(name));
    const out = new Float32Array(p.count * 6);
    for (let k = 0; k < p.count; k++) {
      out.set([p.getX(k), p.getY(k), p.getZ(k), c.getX(k), c.getY(k), c.getZ(k)], k * 6);
    }
    const tints = propTints(type);
    list.push({
      id, rank, family, at, count: p.count,
      tint: tints ? [...tints[hue % tints.length]] : null,
      glow: TINTED.has(type) ? GLOW_TINTS[hue % GLOW_TINTS.length].toArray() : null,
    });
    parts.push(Buffer.from(out.buffer));
    at += p.count;
  }
}
writeFileSync(folder + "/models.bin", Buffer.concat(parts));
writeFileSync(folder + "/models.json", JSON.stringify(list));
"""


def models():
    """Les modèles du catalogue : leur fiche, leurs triangles (n, 3, xyz), leurs couleurs"""
    with tempfile.TemporaryDirectory() as folder:
        script = f"{folder}/export.mjs"
        subprocess.run(
            [
                str(ROOT / "node_modules/.bin/esbuild"),
                "--bundle",
                "--platform=node",
                "--format=esm",
                "--loader=ts",
                "--log-level=warning",
                f"--outfile={script}",
            ],
            input=EXPORT,
            text=True,
            cwd=ROOT,
            check=True,
        )
        subprocess.run(["node", script, folder], cwd=ROOT, check=True)
        raw = np.fromfile(f"{folder}/models.bin", dtype=np.float32).reshape(-1, 6)
        sheet = json.loads(Path(f"{folder}/models.json").read_text())
    for one in sheet:
        part = raw[one["at"] : one["at"] + one["count"]].reshape(-1, 3, 6).astype(float)
        yield one, part[..., :3], paint(part[:, 0, 3:], one)


def paint(color, one):
    """La couleur de chaque face et si elle brille (le rouge des modèles : +2 une lueur,
    +4 et au-delà une fenêtre de nuit, éteinte ici)"""
    color = color.copy()
    glow = (color[:, 0] > 1.5) & (color[:, 0] < 3.5)
    color[glow, 0] -= 2
    lamp = color[:, 0] >= 3.5
    color[lamp, 0] = (color[lamp, 0] - 4) % 2
    if one["glow"]:
        color[glow] *= np.array(one["glow"]) * BRIGHT
    elif one["tint"]:
        color *= one["tint"]
    return np.clip(color, 0, 1), glow


def draw(shape, paints, view):
    """Un modèle vu de trois quarts, au plus près dans le cadre ; rien sous le sol"""
    color, glow = paints
    turn, rise = map(math.radians, view)
    eye = np.array(
        [math.sin(turn) * math.cos(rise), math.cos(turn) * math.cos(rise), math.sin(rise)]
    )
    right = np.array([-math.cos(turn), math.sin(turn), 0])
    up = np.cross(right, eye)
    up = up if up[2] > 0 else -up
    kept = shape[..., 2].max(1) > 0.02
    shape, color, glow = shape[kept], color[kept], glow[kept]
    # (le cadre : ce qui dépasse du sol)
    seen = np.maximum(shape, [-1e9, -1e9, 0])
    flat = np.stack([seen @ right, seen @ up], -1).reshape(-1, 2)
    low, high = flat.min(0), flat.max(0)
    room = [(side - 2 * PAD) * OVER for side in SIZE]
    zoom = min(room[0] / (high[0] - low[0]), room[1] / (high[1] - low[1]))
    wide, tall = [math.ceil(span * zoom / OVER) + 2 * PAD for span in high - low]
    wide, tall = min(wide, SIZE[0]), min(tall, SIZE[1])
    x = (shape @ right - low[0]) * zoom + PAD * OVER
    y = (high[1] - shape @ up) * zoom + PAD * OVER
    depth = shape @ eye

    normal = np.cross(shape[:, 1] - shape[:, 0], shape[:, 2] - shape[:, 0])
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
    normal *= np.where(normal @ eye < 0, -1, 1)[:, None]
    sun = -0.75 * right + 0.55 * up + 0.6 * eye
    sun /= np.linalg.norm(sun)
    light = 0.62 + 0.12 * normal[:, 2] + 0.42 * np.maximum(0, normal @ sun)
    light = np.where(glow, 1.08, light)[:, None]
    color = np.clip(color * light, 0, 1)

    near = np.full((tall * OVER, wide * OVER), -np.inf)
    image = np.zeros((tall * OVER, wide * OVER, 4))
    for k in range(len(shape)):
        ax, bx, cx = x[k]
        ay, by, cy = y[k]
        area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(area) < 1e-9:
            continue
        x0, x1 = max(0, math.floor(min(ax, bx, cx))), math.ceil(max(ax, bx, cx))
        y0, y1 = max(0, math.floor(min(ay, by, cy))), math.ceil(max(ay, by, cy))
        px = np.arange(x0, min(x1, wide * OVER)) + 0.5
        py = np.arange(y0, min(y1, tall * OVER))[:, None] + 0.5
        a = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / area
        b = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / area
        c = 1 - a - b
        at = a * depth[k, 0] + b * depth[k, 1] + c * depth[k, 2]
        ground = a * shape[k, 0, 2] + b * shape[k, 1, 2] + c * shape[k, 2, 2]
        part = near[y0:y1, x0:x1]
        hit = (a >= 0) & (b >= 0) & (c >= 0) & (at > part) & (ground > -0.05)
        part[hit] = at[hit]
        image[y0:y1, x0:x1][hit] = [*color[k], 1]
    # (réduite avec la transparence dans les couleurs : pas de liseré sombre)
    small = image.reshape(tall, OVER, wide, OVER, 4).mean((1, 3))
    small[..., :3] /= np.maximum(small[..., 3:], 1e-6)
    return Image.fromarray((small * 255 + 0.5).astype(np.uint8))


def contact(images, path):
    """La planche : toutes les vignettes, leur nom dessous"""
    across, wide, tall = 12, 140, 122
    rows = math.ceil(len(images) / across)
    sheet = Image.new("RGB", (across * wide, rows * tall), "#d8d2bd")
    pen = ImageDraw.Draw(sheet)
    for k, (name, image) in enumerate(images):
        x, y = k % across * wide, k // across * tall
        small = image.copy()
        small.thumbnail((wide - 10, tall - 20), Image.LANCZOS)
        spot = (x + (wide - small.width) // 2, y + tall - 16 - small.height)
        sheet.paste(small, spot, small)
        pen.text((x + 4, y + tall - 14), name, fill="#222")
    sheet.save(path)


def main():
    # (numpy sur Mac signale à tort des divisions par zéro dans ses produits)
    np.seterr(all="ignore")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sheet", help="écrire aussi une planche de toutes les images")
    parser.add_argument("ids", nargs="*", help="ces décors seulement")
    asked = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    images, names, weight = [], set(), 0
    for one, shape, paints in models():
        name = f"{one['id']}-{one['rank']}"
        names.add(f"{name}.webp")
        if asked.ids and one["id"] not in asked.ids:
            continue
        image = draw(shape, paints, VIEWS.get(one["id"], (TURN, RISE)))
        path = OUT / f"{name}.webp"
        image.save(path, quality=QUALITY, method=6)
        weight += path.stat().st_size
        images.append((name, image))
    for old in OUT.glob("*.webp"):
        if old.name not in names:
            old.unlink()
    if asked.sheet:
        contact(images, asked.sheet)
    print(f"{len(images)} vignettes, {weight / 1024:.0f} Ko")


if __name__ == "__main__":
    main()
