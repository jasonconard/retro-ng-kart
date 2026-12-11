"""
Frost Peak's invisible walls, on the race's map and on the island: every place where
the kart is stopped, checked against something it sees there.

A wall (the race's grounds' red 0 off the water; the island's `walls` mask,
features.json) is seen along its face (its pixels next to the ground the kart can
reach from the start) when, within TOL px, there is

- a piece drawn there that stands in the way: a net, a tunnel's vault or portal, a
  prop's foot (a fir, a boulder, a chalet, a pole), the finish banner's or a chevron
  board's posts;
- or a bank rising before the kart: the ground as the engine draws it RISE px higher,
  within REACH px into the wall, than where the kart stands;
- or the map's end (the race: its ground stops there, MAP_END px).

Anything else is an invisible wall: flat ground, or a brink the kart is stopped on
with the slope going down before it. Its faces are listed by runs (MIN_RUN px at
least), the longest first.

The banks too steep to drive are no walls any more: in the race the circuit's `banks`
(the engine stops a kart climbing a slope over 1, as a ledge, and lets it down), on the
island the `slopes` mask (hub-features.ts `climbing`: the same, where the mask says).
Checked: the race's road nowhere a ledge the race's way (its climb as drawn under
ROAD_SLOPE: the karts would stop on it); the island's `slopes` patches all steep as drawn and SLOPE_RELIEF px high at
least (frost_run.py), and no ground closed in by walls and banks the kart could drive
down into and never out of (POCKET px at least).

usage: .venv/bin/python tools/check_frost_walls.py [--island] [--plot out.png]
(exits 1 when a wall is not seen)
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

import frost_peak_map as fpm

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets")
#: Frost Peak's square on the island (circuits.py: its spec's x0, y0)
ISLAND_ORIGIN = (15808, 5344)

#: px: a wall's face this close to a drawn piece is seen
TOL = 3
#: A bank seen: the ground RISE px higher within REACH px into the wall
REACH = 8
RISE = 5.0
#: px: a run of unseen faces shorter than this is not counted (narrower than a kart:
#: the slot between a net's last post and a portal's rock, the kart against both)
MIN_RUN = 8
#: px: the race's map's end (its grounds' border, 6 px)
MAP_END = 8
#: The race's road's climb as drawn, its way, at most (the engine stops a climb over 1)
ROAD_SLOPE = 0.9
#: ...on its core, this far in from its edge (px: the cliff's brink and a hairpin's
#: seam, drawn every 8 px, spill a few px onto its edge)
ROAD_CORE = 10
#: The island's banks: a cell of `slopes` within this many px of ground steeper than
#: STEEP as drawn (under the export's 1.0: its heights rounded since); ground closed in (px) the kart could not drive out of
STEEP = 0.9
STEEP_NEAR = 3
POCKET = 64
POCKET_CELL = 4
#: The drawn pieces' feet (px, the race's models at scale 1: frost_peak_map.py
#: grounds_image stamps the same)
FEET = {"ice-pine": 4, "ice-cabin": 16, "ice-boulder": 8, "spire": 10, "rock": 4,
        "ice-snowman": 3, "banner": 1.5, "frost-pole": 1.5}
#: A tunnel's vault's wall off its axis (px at scale 1: frost.ts, hub-props.ts
#: FROST_VAULT half)
VAULT_HALF = 44.0
#: ...its portals' rock beyond it (px: frost.ts, frost_run.py RUN_SOLIDS: half + 18)
PORTAL_ROCK = 18.0


def disc(r):
    y, x = np.mgrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r


def unseen_walls(wall, open_, ground, seed, seen, end=None):
    """The walls' faces nobody sees: (faces, unseen, runs, reached). `wall`, `open_`
    (the ground driven on), `seen` (the drawn pieces), `end` (the map's end): masks, a
    px each; `ground`: its height as drawn; `seed`: a point (x, y) the kart starts
    from. A run: (its length px, its middle x, y)"""
    labels, _ = ndimage.label(open_)
    reached = labels == labels[int(seed[1]), int(seed[0])]
    faces = wall & ndimage.binary_dilation(reached, np.ones((3, 3), bool))
    up = ndimage.grey_dilation(np.where(wall, ground, -1e9), footprint=disc(REACH))
    low = ndimage.grey_erosion(np.where(reached, ground, 1e9), size=3)
    bank = (up - low) >= RISE
    near = ndimage.binary_dilation(seen, disc(TOL))
    unseen = faces & ~bank & ~near
    if end is not None:
        unseen &= ~end
    groups, n = ndimage.label(ndimage.binary_dilation(unseen, disc(2)))
    runs = []
    for k in range(1, n + 1):
        ys, xs = np.nonzero(unseen & (groups == k))
        if len(xs) >= MIN_RUN:
            runs.append((len(xs), int(xs.mean()), int(ys.mean())))
    runs.sort(reverse=True)
    return faces, unseen, runs, reached


def _line(mask, a, b, width=1):
    n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) * 2))
    for k in range(n + 1):
        x = a[0] + (b[0] - a[0]) * k / n
        y = a[1] + (b[1] - a[1]) * k / n
        x0, y0 = int(round(x - width / 2)), int(round(y - width / 2))
        mask[max(0, y0):y0 + width + 1, max(0, x0):x0 + width + 1] = True


def _offset_lines(pts, dist):
    """A polyline's two sides `dist` px off it"""
    pts = np.asarray(pts, float)
    t = np.gradient(pts, axis=0)
    t /= np.maximum(np.hypot(*t.T), 1e-9)[:, None]
    n = np.c_[-t[:, 1], t[:, 0]]
    return pts + n * dist, pts - n * dist


def race_seen(meta, size):
    """The race's drawn pieces that stand in the way (a mask, a px each)"""
    seen = np.zeros((size, size), bool)
    stamp = np.ones((size, size), np.uint8)
    for m in meta["models"]:
        kind = m["type"]
        if kind == "frost-net":
            for a, b in zip(m["points"], m["points"][1:]):
                _line(seen, a, b)
        elif kind == "frost-tunnel":
            scale = m.get("scale", 1)
            for side in _offset_lines(m["points"], VAULT_HALF * scale):
                for a, b in zip(side[:-1], side[1:]):
                    _line(seen, a, b, 2)
            # (its portals: their face and the rock heaped either side)
            left, right = _offset_lines(m["points"], (VAULT_HALF + PORTAL_ROCK) * scale)
            for end in (0, -1):
                _line(seen, left[end], right[end], 2)
        elif kind in ("frost-arch", "frost-chevron"):
            for x, y in [(m["x"], m["y"])] + [tuple(p) for p in m["points"]]:
                fpm.stamp(stamp, x, y, 3 if kind == "frost-arch" else 1.5)
        elif kind in FEET:
            radius = FEET[kind] * m.get("scale", 1)
            if kind == "ice-pine":
                radius = 4 + (m.get("scale", 1) - 1) * 2
            fpm.stamp(stamp, m["x"], m["y"], radius)
    for sprite in meta.get("sprites", {}).values():
        for p in sprite.get("positions", []):
            fpm.stamp(stamp, p["x"], p["y"], 1.5)
    return seen | (stamp == 0)


def race(maps=None, meta=None):
    """The race's map: (problems, a summary, what to plot). `maps`: its images' folder
    (img/maps), `meta`: its JSON (the assets' by default)"""
    from PIL import Image
    maps = maps or os.path.join(ROOT, "img", "maps")
    meta = meta or json.load(open(os.path.join(ROOT, "json", "maps", "frost-peak.json")))
    red = np.asarray(Image.open(os.path.join(maps, "frost-peak-grounds.png"))
                     .convert("RGB"))[..., 0]
    im = np.asarray(Image.open(os.path.join(maps, "frost-peak-heights.png"))
                    .convert("RGB")).astype(np.float64)
    h = (im[..., 0] + im[..., 1] / 256 - 128) / 127 * meta.get("heightScale", 1)
    size = red.shape[0]
    t = fpm.build()
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float64)
    ground = fpm.engine_ground(h, meta.get("terrainCell", fpm.TERRAIN_CELL))(xs, ys)
    water = t["water"]
    wall = (red == 0) & ~water
    side = np.minimum.reduce([xs, ys, size - 1 - xs, size - 1 - ys])
    start = meta["startPosition"]
    faces, unseen, runs, reached = unseen_walls(
        wall, red > 0, ground, (start["x"], start["y"]), race_seen(meta, size),
        side < MAP_END)
    problems = ["a wall nobody sees at (%d, %d), %d px" % (x, y, n) for n, x, y in runs]
    # The road never a ledge the race's way (its climb along its centreline's way, as
    # drawn; across it, a hairpin's banking and the cliff's brink may be)
    gy, gx = np.gradient(ground)
    xy, idx = t["track"]["xy"], t["idx"]
    way = xy[(idx + 1) % len(xy)] - xy[idx]
    way /= np.maximum(np.hypot(way[..., 0], way[..., 1]), 1e-9)[..., None]
    road = t["d"] < t["edge"] - ROAD_CORE
    climb = float((gx * way[..., 0] + gy * way[..., 1])[road].max())
    banks = bool(meta.get("banks") or meta.get("ledges"))
    if banks and climb > ROAD_SLOPE:
        problems.append("the road climbing as steep as a ledge (%.2f, %.2f at most)" % (
            climb, ROAD_SLOPE))
    closed = []
    if banks:
        # (its banks: the ground steeper than 1 as drawn, off the road)
        steep = (np.hypot(gx, gy) > 1.0) & (red < 255) & (red > 0)
        closed = pockets(red == 0, steep, water, ground, start)
        problems += ["ground closed in by banks at (%d, %d), %d px" % c for c in closed]
    summary = ("race: walls %.1f %% of the map, %d px of faces, %d px unseen in %d runs "
               "(banks %s, the road's climb %.2f at most, %d pockets)" % (
                   100 * wall.mean(), faces.sum(), sum(r[0] for r in runs), len(runs),
                   "climbed only" if banks else "walled", climb, len(closed)))
    return problems, summary, (ground, wall, faces, unseen, water)


def _mask(walls):
    """features.json's walls unpacked, a px each (hub-features.ts unpackWalls)"""
    cells = np.zeros((len(walls["rows"]), walls["cols"]), bool)
    for j, runs in enumerate(walls["rows"]):
        at = 0
        for k, run in enumerate(runs):
            if k % 2:
                cells[j, at:at + run] = True
            at += run
    return np.kron(cells, np.ones((walls["cell"], walls["cell"]), bool))


def island_seen(props, types, size, k=1.5):
    """The island's run's pieces standing in the way (frost_run.py RUN_SOLIDS: a net's
    section, a vault's, a portal), a mask over the square"""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "hub"))
    from frost_run import RUN_SOLIDS, SLOPE_SPAN
    vault = types.index("frostvault")
    seen = np.zeros((size, size), bool)
    ys, xs = np.mgrid[0:size, 0:size]
    for p in props:
        box = RUN_SOLIDS.get(p[5] % SLOPE_SPAN) if p[0] == vault else None
        if box is None:
            continue
        x, y = p[1] - ISLAND_ORIGIN[0], p[2] - ISLAND_ORIGIN[1]
        s = k * p[3] / 100
        across, along = box[0] * s, box[1] * s
        reach = int(math.hypot(across, along)) + 2
        x0, x1 = max(0, int(x) - reach), min(size, int(x) + reach + 1)
        y0, y1 = max(0, int(y) - reach), min(size, int(y) + reach + 1)
        if x0 >= x1 or y0 >= y1:
            continue
        r = math.radians(p[4])
        ux, uy = -math.sin(r), -math.cos(r)
        dx, dy = xs[y0:y1, x0:x1] - x, ys[y0:y1, x0:x1] - y
        seen[y0:y1, x0:x1] |= ((np.abs(dx * ux + dy * uy) <= along + 0.5)
                               & (np.abs(dx * uy - dy * ux) <= across + 0.5))
    return seen


def island(base=None, group=None):
    """The island's Frost Peak: (problems, a summary, what to plot). `base`: the
    island's folder, `group`: its features (features.json's by default)"""
    hub = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hub")
    if hub not in sys.path:
        sys.path.insert(0, hub)
    from check_island import load
    from footings import facet_heights
    base = base or os.path.join(ROOT, "hub", "island1")
    info, h, attrs, _biomes, props = load(base)
    cell = info["cell"]
    if group is None:
        data = json.load(open(os.path.join(base, "features.json")))
        group = next(g for g in data["circuits"] if g["id"] == "frost-peak")
    ox, oy = ISLAND_ORIGIN
    size = fpm.SIZE
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float64)
    ground = facet_heights(h, ox + xs + 0.5, oy + ys + 0.5, cell)

    def full(mask):
        out = np.zeros((size, size), bool)
        out[:mask.shape[0], :mask.shape[1]] = mask[:size, :size]
        return out

    wall = full(_mask(group["walls"])) if "walls" in group else np.zeros((size, size), bool)
    slopes = full(_mask(group["slopes"])) if "slopes" in group else np.zeros_like(wall)
    n = size // cell
    water = np.kron((attrs[oy // cell:oy // cell + n, ox // cell:ox // cell + n] & 0x70) == 0x10,
                    np.ones((cell, cell), bool))
    meta = json.load(open(os.path.join(ROOT, "json", "maps", "frost-peak.json")))
    start = meta["startPosition"]
    faces, unseen, runs, reached = unseen_walls(
        wall, ~wall & ~water, ground, (start["x"], start["y"]),
        island_seen(props, info["propTypes"], size))
    problems = ["a wall nobody sees at (%d, %d), %d px" % (x + ox, y + oy, n)
                for n, x, y in runs]
    # The banks: steep as drawn, high enough to be seen
    gy, gx = np.gradient(ground)
    steep = ndimage.binary_dilation(np.hypot(gx, gy) > STEEP, disc(STEEP_NEAR))
    flat = slopes & ~steep
    labels, count = ndimage.label(ndimage.binary_dilation(flat, disc(1)))
    for k in range(1, count + 1):
        yy, xx = np.nonzero(flat & (labels == k))
        if len(xx) >= MIN_RUN * 4:
            problems.append("a bank not steep as drawn at (%d, %d), %d px" % (
                xx.mean() + ox, yy.mean() + oy, len(xx)))
    low = 0
    if slopes.any():
        sys.path.insert(0, hub)
        from frost_run import SLOPE_RELIEF
        labels, count = ndimage.label(slopes, np.ones((3, 3)))
        index = np.arange(1, count + 1)
        relief = ndimage.maximum(ground, labels, index) - ndimage.minimum(ground, labels, index)
        # (a cell's rounding: a px either way)
        for k in np.flatnonzero(relief < SLOPE_RELIEF - 2):
            yy, xx = np.nonzero(labels == k + 1)
            low += 1
            problems.append("a bank %.0f px high at (%d, %d): nothing to see" % (
                relief[k], xx.mean() + ox, yy.mean() + oy))
    # No ground the kart drives down into and never out of
    closed = pockets(wall, slopes, water, ground, start)
    problems += ["ground closed in by banks at (%d, %d), %d px" % (x + ox, y + oy, n)
                 for x, y, n in closed]
    pockets_n = len(closed)
    summary = ("island: walls %.1f %% of the square, banks to climb %.1f %%, %d px of "
               "wall faces, %d px unseen in %d runs, %d low banks, %d pockets" % (
                   100 * wall.mean(), 100 * slopes.mean(), faces.sum(),
                   sum(r[0] for r in runs), len(runs), low, pockets_n))
    return problems, summary, (ground, wall | slopes, faces, unseen, water)


def pockets(wall, slopes, water, ground, start):
    """The ground the kart could drive into and never out of, closed in by walls and
    by banks (`slopes`) it would have to climb: [(x, y, its px)], POCKET px at least.
    On a grid of POCKET_CELL px: the cells reached from the start (a step onto a bank
    only if it does not climb, hub-features.ts SLOPE_CLIMB; none onto a wall; the
    water ends the way: the kart falls in and is put back on the road), less those
    the start (or the water) is reached from"""
    from collections import deque
    c = POCKET_CELL
    rows, cols = wall.shape[0] // c, wall.shape[1] // c

    def cells(mask):
        return mask[:rows * c, :cols * c].reshape(rows, c, cols, c).any(axis=(1, 3))

    wall, slopes, water = cells(wall), cells(slopes), cells(water)
    g = ground[c // 2::c, c // 2::c][:rows, :cols]
    climb = 0.5 * c

    def flood(seeds, back):
        seen = np.zeros((rows, cols), bool)
        todo = deque()
        for y, x in seeds:
            if not seen[y, x]:
                seen[y, x] = True
                todo.append((y, x))
        while todo:
            y, x = todo.popleft()
            if water[y, x] and not back:
                continue
            for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                v, u = y + dy, x + dx
                if not (0 <= v < rows and 0 <= u < cols) or seen[v, u] or wall[v, u]:
                    continue
                # (the step driven: from (y, x) to (v, u), or back the other way)
                a, b = ((v, u), (y, x)) if back else ((y, x), (v, u))
                if slopes[b] and g[b] - g[a] > climb:
                    continue
                if back and water[v, u]:
                    continue
                seen[v, u] = True
                todo.append((v, u))
        return seen

    home = (int(start["y"]) // c, int(start["x"]) // c)
    reached = flood([home], False)
    out_of = flood([home] + list(zip(*np.nonzero(water))), True)
    labels, count = ndimage.label(reached & ~out_of & ~water)
    out = []
    for k in range(1, count + 1):
        yy, xx = np.nonzero(labels == k)
        if len(xx) * c * c >= POCKET:
            out.append((int(xx.mean() * c + c / 2), int(yy.mean() * c + c / 2),
                        len(xx) * c * c))
    return out


def plot(parts, path):
    from PIL import Image
    ground, wall, faces, unseen, water = parts
    gy, gx = np.gradient(ground)
    shade = np.clip(0.6 + 0.2 * (-gx - gy), 0, 1)
    img = np.stack([shade * 230] * 3, -1)
    img[wall] = img[wall] * 0.6 + np.array([60, 60, 200]) * 0.4
    img[water] = (90, 150, 200)
    img[faces] = (0, 160, 0)
    img[ndimage.binary_dilation(unseen, disc(1))] = (255, 0, 0)
    Image.fromarray(img.astype(np.uint8)).save(path)


def main():
    on_island = "--island" in sys.argv
    problems, summary, parts = island() if on_island else race()
    print(summary)
    for p in problems[:40]:
        print("  " + p)
    if "--plot" in sys.argv:
        plot(parts, sys.argv[sys.argv.index("--plot") + 1])
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
