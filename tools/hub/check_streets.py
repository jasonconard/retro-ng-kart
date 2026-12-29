"""
Checks the city's streets (city_streets.py) on the exported island: their decal read
back from its atlas page (its carriageways: its dark texels, the dashes and zebras
between them closed), then

- `wet`: the places a carriageway comes within WET_NEAR px of the water (a canal, a
  river, the sea; a bridge's deck is not water): a street running into the water;
- `orphans`: the pieces of carriageway joined to no road (the island's roads, the
  circuits' tracks, the bridges), not even through other streets; `networks`: the
  networks the streets are in (the streets and the roads joined: 1 when every street
  reaches every other by streets and roads);
- `near_misses`: the street ends stopping short of a road (a carriageway's end, along
  the grid, a road ahead within NEAR_MISS px, ground between: a street not joined to
  the road);
- `roads`: the island's roads (not the circuits' nor the trails) running at least
  ROAD_IN_CITY px through the city, and among them `roads_unjoined`: those no street
  joins;
- `steps`: the places where a street meets a road with a step (the ground rising or
  falling more than STEP px from one cell to the next, across the junction).

Prints a report (each place's coordinates, map px); `--png FILE` also writes a top
view of the city (the streets' decal over the ground, the water, the roads, the
places found ringed: wet red, orphans magenta, near misses orange, steps yellow);
`--max N` exits 1 when more than N places are found in all (the wet ones, the orphans,
the near misses, the roads not joined).

usage: .venv/bin/python tools/hub/check_streets.py [island dir] [--png FILE] [--json]
       [--max N]
"""

import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from airport import land as airport_land
from check_island import load
from city_streets import CARRIAGE, DECAL_FADE as STREET_FADE

#: px: a carriageway this near the water is a street running into it; the ponds (water
#: of fewer cells, inside a lot: Retro City's park, city_park.py) left out
WET_NEAR = 24
POND = 60
#: px: a carriageway ending this near a road (ground between) is a street stopping short
NEAR_MISS = 40
#: px a road's points run through the city at least to count
ROAD_IN_CITY = 300
#: px: a height difference from one cell to the next across a junction beyond this is a
#: step
STEP = 6.0
#: The carriageway's texels: dark (the asphalt, its gutter), their mean below this
DARK = 120
#: The island's own roads' half width (px, island.json's roadHalves; the circuits'
#: tracks are wider, the trails narrower)
BASE_HALF = 26


def street_decal(info, base, biomes):
    """The streets' decal: (RGBA image, x, y px, px a texel), or None"""
    city = [b["id"] for b in info["biomes"]].index("city")
    cell = info["cell"]
    for d in info.get("decals", []):
        if d.get("fade") != STREET_FADE or not d.get("soft"):
            continue
        page_file = os.path.join(base, info["decalPages"][d["page"]]["image"])
        page = np.array(Image.open(page_file).convert("RGBA"))
        rx, ry, rw, rh = d["rect"]
        img = page[ry:ry + rh, rx:rx + rw]
        texel = d["size"] / rw
        alpha = img[..., 3] > 0
        jj, ii = np.nonzero(alpha)
        if not len(jj):
            continue
        cj = np.clip(((d["y"] + jj * texel) / cell).astype(int), 0, biomes.shape[0] - 1)
        ci = np.clip(((d["x"] + ii * texel) / cell).astype(int), 0, biomes.shape[1] - 1)
        if np.mean(biomes[cj, ci] == city) > 0.5:
            return img, d["x"], d["y"], texel
    return None


def places(mask, X, Y, grow=3):
    """The places a mask's texels gather in (grown `grow` texels): [(x, y, texels)]"""
    grown = ndimage.binary_dilation(mask, iterations=grow) if grow else mask
    lab, n = ndimage.label(grown)
    out = []
    for k in range(1, n + 1):
        sel = (lab == k) & mask
        if sel.any():
            out.append((int(X[sel].mean()), int(Y[sel].mean()), int(sel.sum())))
    return out


def check(base):
    info, h, a, biomes, props = load(base)
    cell = info["cell"]
    rows, cols = h.shape
    bridge = (a & 0x40) > 0
    water = ((a & 0x10) > 0) & ~bridge
    found = street_decal(info, base, biomes)
    if found is None:
        return {"streets": 0}, None
    img, x0, y0, texel = found
    res_y, res_x = img.shape[:2]
    X = (x0 + (np.arange(res_x) + 0.5) * texel)[None, :].repeat(res_y, 0)
    Y = (y0 + (np.arange(res_y) + 0.5) * texel)[:, None].repeat(res_x, 1)
    ci = np.clip((X / cell).round().astype(int), 0, cols - 1)
    cj = np.clip((Y / cell).round().astype(int), 0, rows - 1)
    painted = img[..., 3] > 0
    dark = painted & (img[..., :3].astype(int).mean(-1) < DARK)
    asphalt = ndimage.binary_closing(dark, iterations=2) & painted
    # (the roads as the hub draws them: ribbons along island.json's roads, their half
    # widths roadHalves, chunks.ts; the bridges' decks)
    ribbons = Image.new("L", (res_x, res_y), 0)
    pen = ImageDraw.Draw(ribbons)
    for pts, half in zip(info["roads"], info["roadHalves"]):
        xy = [((x - x0) / texel, (y - y0) / texel) for x, y in pts]
        pen.line(xy, fill=255, width=max(1, int(round(2 * half / texel))), joint="curve")
        r = half / texel
        for u, v in (xy[0], xy[-1]):
            pen.ellipse((u - r, v - r, u + r, v + r), fill=255)
    road_t = (np.array(ribbons) > 0) | bridge[cj, ci]
    # (the carriageway seen: not under a road's ribbon)
    asphalt &= ~road_t
    lab_w, n_w = ndimage.label(water)
    sizes = np.bincount(lab_w.ravel(), minlength=n_w + 1)
    water_t = (water & (sizes[lab_w] >= POND))[cj, ci]
    # (the island's roads alone: their points within BASE_HALF of their centrelines)
    base_roads = [k for k, r in enumerate(info["roads"])
                  if info["roadStyles"][k] == "road" and
                  info["roadHalves"][k] <= BASE_HALF]
    report = {"streets": int(asphalt.sum() * texel * texel)}

    # Streets into the water
    wet_d = ndimage.distance_transform_edt(~water_t) * texel
    # (one that goes on over the water, a town bridge's deck: decks.py `river`)
    onto = np.zeros(asphalt.shape, bool)
    for deck in info["decks"]:
        if deck.get("river"):
            for x, y, _ in (deck["line"][0], deck["line"][-1]):
                onto |= np.hypot(X - x, Y - y) < deck["half"] + deck["rim"] + 8
    wet = places(asphalt & (wet_d < WET_NEAR) & ~onto, X, Y)
    # Orphans: the carriageway's pieces joined to no road
    lab, n = ndimage.label(asphalt | road_t, structure=np.ones((3, 3)))
    has_road = np.zeros(n + 1, bool)
    has_road[np.unique(lab[road_t])] = True
    orphans = places(asphalt & ~has_road[lab], X, Y, grow=0)
    # Near misses: a carriageway's end (its full width, the street behind it, along one
    # of the grid's axes) with a road ahead within NEAR_MISS, ground between
    lab2, _ = ndimage.label(asphalt, structure=np.ones((3, 3)))
    touching = ndimage.binary_dilation(road_t, iterations=2) & asphalt
    # (wider than a carriageway: not its flank)
    behind = int(2 * CARRIAGE / texel) + 3
    across = max(1, int((CARRIAGE - 6) / texel))
    ahead = int(NEAR_MISS / texel)

    def shifted(mask, dx, dy):
        out = np.zeros_like(mask)
        h_, w_ = mask.shape
        out[max(0, dy):h_ + min(0, dy), max(0, dx):w_ + min(0, dx)] = \
            mask[max(0, -dy):h_ + min(0, -dy), max(0, -dx):w_ + min(0, -dx)]
        return out

    miss = np.zeros(asphalt.shape, bool)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        # (shifted(m, dx, dy)[p]: m at p - (dx, dy))
        end = asphalt & ~shifted(asphalt, -dx, -dy) & ~shifted(road_t, -dx, -dy) & \
            ~shifted(road_t, -2 * dx, -2 * dy)
        for k in range(1, behind):
            end &= shifted(asphalt, k * dx, k * dy)
        for k in (-across, across):
            end &= shifted(asphalt, k * dy, k * dx)
        road_ahead = np.zeros(asphalt.shape, bool)
        for k in range(3, ahead + 1):
            road_ahead |= shifted(road_t, -k * dx, -k * dy)
        miss |= end & road_ahead
    # (an end whose street touches the road right beside it is a crossing's corner, its
    # pavement between two joined carriageways)
    corner = int((2 * CARRIAGE + NEAR_MISS / 2) / texel)
    miss &= ~ndimage.binary_dilation(touching, iterations=corner)
    near_misses = places(miss, X, Y)
    # Steps across the junctions: the ground's difference from cell to cell there
    junction = touching | ndimage.binary_dilation(road_t, iterations=2) & \
        ndimage.binary_dilation(asphalt, iterations=2)
    jc = np.zeros((rows, cols), bool)
    jc[cj[junction], ci[junction]] = True
    grad = np.maximum(np.abs(np.diff(h, axis=0, append=h[-1:])),
                      np.abs(np.diff(h, axis=1, append=h[:, -1:])))
    grad = np.maximum(grad, ndimage.shift(grad, (1, 0), order=0))
    grad = np.maximum(grad, ndimage.shift(grad, (0, 1), order=0))
    steps_c = jc & (grad > STEP)
    steps = []
    lab3, n3 = ndimage.label(ndimage.binary_dilation(steps_c, iterations=2))
    for k in range(1, n3 + 1):
        sel = (lab3 == k) & steps_c
        if sel.any():
            jj, ii = np.nonzero(sel)
            steps.append((int(ii.mean() * cell), int(jj.mean() * cell),
                          round(float(grad[sel].max()), 1)))
    # The island's roads through the city: joined by a street or not
    city = [b["id"] for b in info["biomes"]].index("city")
    in_city = biomes == city
    roads_in, unjoined = [], []
    bx0, by0 = x0, y0
    for k in base_roads:
        pts = np.array(info["roads"][k], float)
        # (l'aéroport : son pont le relie à la ville, airport.py)
        if (airport_land(pts[:, 0], pts[:, 1]) > 0).all():
            continue
        seg = np.hypot(*np.diff(pts, axis=0).T)
        pi = np.clip((pts[:, 0] / cell).round().astype(int), 0, cols - 1)
        pj = np.clip((pts[:, 1] / cell).round().astype(int), 0, rows - 1)
        inside = in_city[pj, pi]
        # (not under a hall's roof: the toxic lab's ramp down into its bunker, its
        # concrete floor no street, toxic_lab.py)
        for hx0, hy0, hx1, hy1 in info.get("halls", []):
            inside &= ~((pts[:, 0] >= hx0) & (pts[:, 0] <= hx1) &
                        (pts[:, 1] >= hy0) & (pts[:, 1] <= hy1))
        length = float(np.sum(seg[inside[:-1] & inside[1:]]))
        if length < ROAD_IN_CITY:
            continue
        roads_in.append(k)
        tx = ((pts[:, 0] - bx0) / texel).astype(int)
        ty = ((pts[:, 1] - by0) / texel).astype(int)
        ok = (tx >= 0) & (ty >= 0) & (tx < res_x) & (ty < res_y) & inside
        # (a street joins it: asphalt touching the road within BASE_HALF + 3 texels of
        # its points in the city)
        hit = False
        if ok.any():
            mask = np.zeros(asphalt.shape, bool)
            mask[ty[ok], tx[ok]] = True
            mask = ndimage.binary_dilation(mask, iterations=int(BASE_HALF / texel) + 3)
            hit = bool((mask & touching).any())
        if not hit:
            mid = pts[np.nonzero(inside)[0][len(np.nonzero(inside)[0]) // 2]]
            unjoined.append((k, int(mid[0]), int(mid[1]), int(length)))
    report.update({
        "wet": len(wet), "orphans": len(orphans), "near_misses": len(near_misses),
        "roads": len(roads_in), "roads_unjoined": len(unjoined), "steps": len(steps),
        "networks": len(np.unique(lab[asphalt])),
        "networks_at": [(int(X[sel].mean()), int(Y[sel].mean()),
                         int(sel.sum() * texel ** 2))
                        for sel in (asphalt & (lab == n_)
                                    for n_ in np.unique(lab[asphalt]))],
        "wet_at": [(x, y) for x, y, _ in wet],
        "orphans_at": [(x, y, int(t * texel * texel)) for x, y, t in orphans],
        "near_misses_at": [(x, y) for x, y, _ in near_misses],
        "roads_unjoined_at": unjoined,
        "steps_at": steps,
    })
    view = (img, x0, y0, texel, X, Y, water_t, road_t, wet, orphans, near_misses, steps)
    return report, view


def draw(view, path, scale=2):
    """The top view: the ground (grey-green), the water, the roads, the decal over them,
    the places found ringed"""
    img, x0, y0, texel, X, Y, water_t, road_t, wet, orphans, near_misses, steps = view
    rgb = np.zeros(img.shape[:2] + (3,), np.float32)
    rgb[:] = (120, 140, 100)
    rgb[water_t] = (60, 110, 190)
    al = img[..., 3:4] / 255.0
    rgb = rgb * (1 - al) + img[..., :3] * al
    # (the roads' ribbons over the decal, as the hub draws them)
    rgb[road_t] = (118, 110, 104)
    out = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    out = out.resize((out.width // scale, out.height // scale), Image.BILINEAR)
    pen = ImageDraw.Draw(out)
    k = texel * scale
    for colour, pts in (((255, 0, 0), wet), ((255, 0, 255), orphans),
                        ((255, 150, 0), near_misses), ((255, 255, 0), steps)):
        for x, y, *_ in pts:
            u, v = (x - x0) / k, (y - y0) / k
            pen.ellipse((u - 12, v - 12, u + 12, v + 12), outline=colour, width=3)
    out.save(path)


def main():
    args = sys.argv[1:]
    png = args[args.index("--png") + 1] if "--png" in args else None
    most = int(args[args.index("--max") + 1]) if "--max" in args else None
    skip = {png, str(most)}
    rest = [a for a in args if not a.startswith("--") and a not in skip]
    base = rest[0] if rest else os.path.join(os.path.dirname(__file__), "..", "..",
                                             "src", "assets", "hub", "island1")
    report, view = check(base)
    if png and view is not None:
        draw(view, png)
    if "--json" in args:
        print(json.dumps(report, indent=2))
    else:
        for k, v in report.items():
            print("%s: %s" % (k, v))
    total = sum(report.get(k, 0)
                for k in ("wet", "orphans", "near_misses", "roads_unjoined"))
    sys.exit(1 if most is not None and total > most else 0)


if __name__ == "__main__":
    main()
