"""
Gorge rouage's pixel-art materials (an essay on a few pieces: the mine's timbers and
wagons, the great gears and their iron, the foundry's bricks): the six 32 x 32 motifs
(PixelLab, tools/hub/textures/src/) packed in one image the engine reads as a texture
array (hub-materials.ts: a layer per motif, in MATERIALS' order).

Only their grain is kept, not their colors: each texel is its motif's luminance over the
motif's mean (a factor round 1, clamped to 0..2), stored as 127.5 x it in a grey image,
the layers one under the other (32 wide, 32 x 6 high). The shader multiplies the
facets' own colors by it (mixed toward 1 by its strength): the pieces keep their colors,
lighter and darker by the motif.

    .venv/bin/python tools/hub/gorge_textures.py   # -> src/assets/hub/textures/gorge-materials.png
"""

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "tools/hub/textures/src"
OUT = ROOT / "src/assets/hub/textures/gorge-materials.png"

# The layers, in the engine's order (hub-materials.ts: material id = layer + 1)
MATERIALS = ["wood", "brass", "copper", "iron", "brick", "rock"]
SIZE = 32
# The factor's bounds (a motif's darkest seams, its brightest glints)
LOW, HIGH = 0.0, 2.0


def grain(path: Path) -> np.ndarray:
    """A motif's luminance over its mean, clamped to LOW..HIGH"""
    image = Image.open(path).convert("RGB")
    if image.size != (SIZE, SIZE):
        raise SystemExit(f"{path.name}: {image.size}, not {SIZE} x {SIZE}")
    rgb = np.asarray(image, dtype=np.float64) / 255
    luma = rgb @ np.array([0.299, 0.587, 0.114])
    return np.clip(luma / max(luma.mean(), 1e-3), LOW, HIGH)


def main():
    layers = [grain(SOURCE / f"{name}.png") for name in MATERIALS]
    strip = np.concatenate(layers, axis=0)
    pixels = np.clip(np.round(strip * 127.5), 0, 255).astype(np.uint8)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(pixels).save(OUT, optimize=True)
    for name, layer in zip(MATERIALS, layers):
        print(f"{name:7s} grain {layer.min():.2f}..{layer.max():.2f} (sd {layer.std():.2f})")
    print(f"-> {OUT.relative_to(ROOT)} ({SIZE} x {SIZE * len(MATERIALS)})")


if __name__ == "__main__":
    main()
