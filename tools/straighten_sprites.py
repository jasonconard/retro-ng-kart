"""Straightens drivers' sprite sheets whose generated rotations are a little turned.

PixelLab doesn't turn every character the same: for some, the turntable's view 16
("from behind") shows the kart a bit from the side, and so do the race frames drawn
from it. Given the view that is really straight from behind, this:
  - turns the 32 views (rows 4 to 7) so that it becomes view 16 (and its opposite,
    view 0, the front);
  - redraws the race frames of row 0 from the turntable: straight (view 16, columns
    0, 2, 4 to 8), turning left (view 20, column 1) and right (view 12, column 3),
    their bottom on the race line;
  - redraws the drifts (rows 1 to 3: smoke, blue and red sparks) with the new
    turning frames, keeping their effects (drawn around the kart, under it).
Run it once per sheet (a second run would turn it again).

usage: python3 tools/straighten_sprites.py <driver>=<straight rear view>...
  e.g. python3 tools/straighten_sprites.py hat-trick=18 captain-bolt=14
"""
import sys
from pathlib import Path

from PIL import Image

CELL = 128
FIRST_ROW = 4
PER_ROW = 8
COUNT = 32
REAR = 16
LEFT = 20  # 45° to the left: the race's TURN_LEFT frame
RIGHT = 12
BOTTOM = 96  # the karts' bottom line in the race cells
STRAIGHT_COLUMNS = (0, 2, 4, 5, 6, 7, 8)
DRIFT_ROWS = (1, 2, 3)
DRIFT_COLUMNS = 6  # 0-2: drifting left (TURN_LEFT kart), 3-5: right


def box(column: int, row: int):
    return (column * CELL, row * CELL, (column + 1) * CELL, (row + 1) * CELL)


def view_box(k: int):
    return box(k % PER_ROW, FIRST_ROW + k // PER_ROW)


def on_race_line(view: Image.Image) -> Image.Image:
    """The view moved down (or up) so that its bottom is on the race line."""
    bottom = view.getbbox()[3]
    cell = Image.new("RGBA", (CELL, CELL))
    cell.alpha_composite(view, (0, BOTTOM - bottom))
    return cell


def straighten(driver: str, rear: int):
    path = Path("src/assets/players") / driver / "sprite.png"
    sheet = Image.open(path).convert("RGBA")
    old = sheet.copy()

    # The turntable, turned: new view k = old view k + (rear - 16)
    shift = rear - REAR
    views = [old.crop(view_box((k + shift) % COUNT)) for k in range(COUNT)]
    for k, view in enumerate(views):
        sheet.paste(view, view_box(k))

    # The race frames, from the turntable
    straight = on_race_line(views[REAR])
    left = on_race_line(views[LEFT])
    right = on_race_line(views[RIGHT])
    for column in STRAIGHT_COLUMNS:
        sheet.paste(straight, box(column, 0))
    old_left, old_right = old.crop(box(1, 0)), old.crop(box(3, 0))
    sheet.paste(left, box(1, 0))
    sheet.paste(right, box(3, 0))

    # The drifts: their effects (what isn't the old kart) under the new kart
    for row in DRIFT_ROWS:
        for column in range(DRIFT_COLUMNS):
            to_left = column < 3
            old_kart = (old_left if to_left else old_right).getchannel("A")
            frame = old.crop(box(column, row))
            effect = Image.new("RGBA", (CELL, CELL))
            effect.paste(frame, (0, 0), old_kart.point(lambda a: 255 if a == 0 else 0))
            effect.alpha_composite(left if to_left else right)
            sheet.paste(effect, box(column, row))

    sheet.save(path, optimize=True)
    print(f"straightened: {path} (rear view {rear})")


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        name, view = arg.split("=")
        straighten(name, int(view))
