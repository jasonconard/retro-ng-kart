"""The ground decals' images packed into atlas pages (hub-decals.ts).

Each decal (a circuit's ground, a group of farms' fields, the village's paths, the
city's streets) used to be its own image, a sampler each in the ground's fragment
shader: 8 at most. They are now packed into a few big images (`decals-<k>.png`), each
decal keeping its rectangle there (`page`, `rect`: x, y, width, height texels), so the
shader reads one sampler per page whatever the number of decals.

- The pages are ATLAS_MAX texels a side at most (4096: what every WebGL 2 phone and
  tablet takes; 2048 would hold one 1280 px circuit a page, too many samplers), cut
  down to what they hold (a page needs not be square or a power of two in WebGL 2).
- Each image is put at a multiple of ATLAS_ALIGN texels and padded up to one by
  repeating its last row and column: the mipmaps (2 x 2 averages) do not mix two
  decals up to level log2(ATLAS_ALIGN) = 6, as each image alone; the shader keeps its
  reads half a texel (of the mip level read) inside the rectangle, so the bilinear
  filter does not reach a neighbour either.
- Packing: the biggest first, each at the lowest place along the page's skyline (then
  the leftmost), on the ATLAS_ALIGN grid; a new page when none is left.

MAX_DECALS (32) and MAX_DECAL_PAGES (4) are hub-decals.ts' limits (check_island.py
checks them): the ground's fragment shader reads its noise, the glow map and its index
(3 texture units) and the pages (4 at most): 7 of the 16 units every WebGL 2 device
has (iPhone and iPad included).
"""

import glob
import os

import numpy as np
from PIL import Image

#: A page's side at most (texels)
ATLAS_MAX = 4096
#: The images' place and size on the page: a multiple of this (texels)
ATLAS_ALIGN = 64
#: hub-decals.ts: the decals at most, the pages at most (a sampler each)
MAX_DECALS = 32
MAX_DECAL_PAGES = 4
#: The images the decals were written as before the atlas (removed on export)
OLD_DECAL_IMAGES = ("circuit-*.png", "fields-*.png", "paths-*.png", "streets-*.png")


def _units(n):
    return -(-n // ATLAS_ALIGN)


def pack(decals):
    """`decals`: [(RGBA Image, entry)]. Returns (pages: [RGBA arrays], entries: each
    entry given its `page` and `rect` [x, y, width, height] texels), in their order."""
    grid = ATLAS_MAX // ATLAS_ALIGN
    order = sorted(range(len(decals)), key=lambda k: (-max(decals[k][0].size),
                                                      -min(decals[k][0].size), k))
    skylines = []  # per page: each grid column's height (grid units)
    places = [None] * len(decals)
    for k in order:
        w, h = decals[k][0].size
        if w > ATLAS_MAX or h > ATLAS_MAX:
            raise ValueError("decal %d: %d x %d texels, more than %d" % (
                k, w, h, ATLAS_MAX))
        gw, gh = _units(w), _units(h)
        for page, sky in enumerate(skylines + [None]):
            if sky is None:
                skylines.append(np.zeros(grid, int))
                sky = skylines[-1]
            best = None
            for x in range(grid - gw + 1):
                y = int(sky[x:x + gw].max())
                if y + gh <= grid and (best is None or y < best[1]):
                    best = (x, y)
            if best is not None:
                x, y = best
                sky[x:x + gw] = y + gh
                places[k] = (page, x * ATLAS_ALIGN, y * ATLAS_ALIGN)
                break
    sizes = [[0, 0] for _ in skylines]
    for (img, _), (page, x, y) in zip(decals, places):
        sizes[page][0] = max(sizes[page][0], x + _units(img.size[0]) * ATLAS_ALIGN)
        sizes[page][1] = max(sizes[page][1], y + _units(img.size[1]) * ATLAS_ALIGN)
    pages = [np.zeros((h, w, 4), np.uint8) for w, h in sizes]
    entries = []
    for (img, entry), (page, x, y) in zip(decals, places):
        rgba = np.asarray(img.convert("RGBA"))
        h, w = rgba.shape[:2]
        padded = np.pad(rgba, ((0, _units(h) * ATLAS_ALIGN - h),
                               (0, _units(w) * ATLAS_ALIGN - w), (0, 0)), mode="edge")
        pages[page][y:y + padded.shape[0], x:x + padded.shape[1]] = padded
        entries.append({**entry, "page": page, "rect": [x, y, w, h]})
    return pages, entries


def half_name(name):
    """`decals-0.png` -> `decals-0-half.png` (hub-decals.ts: the same rule)"""
    return name[:-len(".png")] + "-half.png"


def half_page(page):
    """A page at half its texels a side: each the average of the four it covers, their
    colours weighed by their alpha (no dark fringe)"""
    image = page if isinstance(page, Image.Image) else Image.fromarray(page)
    return image.convert("RGBA").convert("RGBa").reduce(2).convert("RGBA")


def write_halves(out_dir):
    """The half pages of the ones there, for the phones and tablets: never the whole
    ones decoded there (170 MB at once: an iPad's Safari let its graphics go). To run
    again (`python tools/hub/decal_atlas.py`) after a page is painted over."""
    for path in sorted(glob.glob(os.path.join(out_dir, "decals-*.png"))):
        if not path.endswith("-half.png"):
            half_page(Image.open(path)).save(half_name(path), optimize=True)


def write_atlas(decals, out_dir):
    """Packs the decals (pack), writes their pages (`decals-<k>.png`, the older
    single images removed). Returns (the pages' entries, the decals' entries)."""
    if len(decals) > MAX_DECALS:
        raise ValueError("%d decals, %d at most (hub-decals.ts)" % (len(decals),
                                                                    MAX_DECALS))
    pages, entries = pack(decals)
    if len(pages) > MAX_DECAL_PAGES:
        raise ValueError("%d decal pages, %d at most (hub-decals.ts)" % (
            len(pages), MAX_DECAL_PAGES))
    for pattern in OLD_DECAL_IMAGES + ("decals-*.png",):
        for path in glob.glob(os.path.join(out_dir, pattern)):
            os.remove(path)
    infos = []
    for k, page in enumerate(pages):
        name = "decals-%d.png" % k
        Image.fromarray(page).save(os.path.join(out_dir, name), optimize=True)
        infos.append({"image": name, "width": page.shape[1], "height": page.shape[0]})
    write_halves(out_dir)
    used = sum(e["rect"][2] * e["rect"][3] for e in entries)
    print("decals: %d in %d atlas page(s) (%s), %.0f%% filled" % (
        len(entries), len(pages), ", ".join("%d x %d" % (p["width"], p["height"])
                                            for p in infos),
        100.0 * used / max(1, sum(p["width"] * p["height"] for p in infos))))
    return infos, entries


if __name__ == "__main__":
    write_halves(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                              "../../src/assets/hub/island1"))
