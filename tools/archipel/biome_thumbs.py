"""Les vignettes des biomes de l'écran « Mon archipel » (onglet Biomes).
Lit BIOME_PLACE (land-catalog.ts) : le lieu du carnet dont la photo montre chaque biome ; réduit cette photo et écrit src/assets/hub/archipel/biomes/<biome>.webp.
À relancer après une photo du carnet refaite, un biome ajouté ou changé : .venv/bin/python tools/archipel/biome_thumbs.py
"""

import re
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
CATALOG = ROOT / "src/app/pages/hub/archipel/land-catalog.ts"
PHOTOS = ROOT / "src/assets/img/carnet"
OUT = ROOT / "src/assets/hub/archipel/biomes"
# Le double de la tuile la plus grande (190 × 76)
SIZE = (380, 176)
QUALITY = 78


def places() -> dict[str, str]:
    table = CATALOG.read_text().split("BIOME_PLACE: Record<Paint, string> = {")[1]
    return dict(re.findall(r'(\w+): "([\w-]+)"', table.split("};")[0]))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = places()
    total = 0
    for biome, place in wanted.items():
        out = OUT / f"{biome}.webp"
        with Image.open(PHOTOS / f"{place}.webp") as photo:
            small = ImageOps.fit(photo.convert("RGB"), SIZE, Image.Resampling.LANCZOS)
        small.save(out, quality=QUALITY, method=6)
        total += out.stat().st_size
    for old in OUT.glob("*.webp"):
        if old.stem not in wanted:
            old.unlink()
    print(f"{len(wanted)} vignettes, {total / 1024:.0f} Ko")


if __name__ == "__main__":
    main()
