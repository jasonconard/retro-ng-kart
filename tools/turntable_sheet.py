"""Adds a driver's 32 views (360°) to its sprite sheet, for the driver choice menu.

The views come from PixelLab: the 8 rotations of the character, and between each two
neighbours 3 views made by animate_image (first and last frames pinned: the rotation in
between). The 32 views go in rows 4 to 7 of the 1280px sheet (cells of 128px), 8 per
row, from the front (south) turning right: south, ..., south-east, ..., east...
All at the same offset in their cell (no jitter while turning).

usage: python3 tools/turntable_sheet.py <views dir> <driver id>...
  <views dir>/<driver>/<00..31>.png: the 32 views (64x64), in order
"""
import sys
from pathlib import Path

from PIL import Image

CELL = 128
FIRST_ROW = 4
PER_ROW = 8
COUNT = 32
BOTTOM = 96  # the karts' bottom line in the cells (as the race views)


def clean(image: Image.Image) -> int:
    """Removes the generation's stray bits: 1px thick lines, small specks."""
    W, H = image.size
    P = image.load()
    removed = 0

    def empty(x, y):
        return not (0 <= y < H) or P[x, y][3] == 0

    for y in range(H):
        x = 0
        while x < W:
            c = P[x, y]
            if c[3] > 0 and empty(x, y - 1) and empty(x, y + 1):
                x1 = x
                while (x1 + 1 < W and P[x1 + 1, y] == c and empty(x1 + 1, y - 1)
                       and empty(x1 + 1, y + 1)):
                    x1 += 1
                if x1 - x + 1 >= 4:
                    for i in range(x, x1 + 1):
                        P[i, y] = (0, 0, 0, 0)
                        removed += 1
                x = x1 + 1
            else:
                x += 1

    seen, parts = set(), []
    for y in range(H):
        for x in range(W):
            if P[x, y][3] > 0 and (x, y) not in seen:
                stack, part = [(x, y)], []
                seen.add((x, y))
                while stack:
                    q = stack.pop()
                    part.append(q)
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            r = (q[0] + dx, q[1] + dy)
                            if (0 <= r[0] < W and 0 <= r[1] < H and r not in seen
                                    and P[r][3] > 0):
                                seen.add(r)
                                stack.append(r)
                parts.append(part)
    parts.sort(key=len, reverse=True)
    for part in parts[1:]:
        if len(part) < 40:
            for q in part:
                P[q] = (0, 0, 0, 0)
                removed += 1
    return removed


def add_turntable(views_dir: Path, driver: str):
    views = [Image.open(views_dir / driver / f"{k:02d}.png").convert("RGBA")
             for k in range(COUNT)]
    for k, view in enumerate(views):
        if k % 4 and clean(view):
            print(f"  {driver} view {k}: cleaned")
    # One offset for all: centered, the lowest view on the bottom line
    bottom = max(view.getbbox()[3] for view in views)
    dx = (CELL - views[0].width) // 2
    dy = BOTTOM - bottom

    path = Path("src/assets/players") / driver / "sprite.png"
    sheet = Image.open(path).convert("RGBA")
    for k, view in enumerate(views):
        x = (k % PER_ROW) * CELL
        y = (FIRST_ROW + k // PER_ROW) * CELL
        sheet.paste((0, 0, 0, 0), (x, y, x + CELL, y + CELL))
        sheet.alpha_composite(view, (x + dx, y + dy))
    sheet.save(path, optimize=True)
    print("turntable added:", path)


if __name__ == "__main__":
    for name in sys.argv[2:]:
        add_turntable(Path(sys.argv[1]), name)
