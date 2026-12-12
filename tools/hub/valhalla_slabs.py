"""
Valhalla's track on the island: its ground of dark stone, drawn here (the island's own:
the race keeps its map, src/assets/img/maps/valhalla.png, its blue rune slabs in pixel
art), as the illustration of its crater has it (docs/nuit/retours-2026-12-08/
valhalla-reference.png): anthracite basalt flagstones, their joints darker, a few
runes carved into them glowing a dim blue-green, a border of paler dressed stones
along its two edges, some of them carved too.

Everything follows the track as the tool gives it: the circuit's centerline
(circuits.py _centerline), its half width (`road_half`) and its starting grid
(start_grid), map px before the map is turned; no place of its own. Changing the track
moves the stone with it (the flagstones are drawn by position: those away from the
change stay as they were).

- The flagstones: the cells of a jittered grid of sites (SLAB px apart, Voronoi), flat
  shades (SLAB_SHADES, by the site, a slow noise over them), a joint between two cells
  (JOINT px wide), a thin bevel inside it (lit from the north-west, shaded on the
  other side: the toon look of the island's facets), a crack across a few of them.
- The runes: a flagstone in RUNE_SLABS whose site is well inside the road carries one
  glyph (GLYPHS: strokes, turned by the site), a dark groove, a glowing core, a faint
  halo round it.
- The border: the last BORDER px of the road's half, blocks BLOCK px long along the
  track (round a corner's outer side: along its arc), a joint between two and along
  their inner side; one in RUNE_BLOCKS darker, three small glyphs along it.
- The start line: two rows of black and white squares across the road, ahead of the
  grid's first place (as the race's map has it, tools/build_circuits.py), between the
  borders. The grid's boxes and the anti-gravity section's paint are laid over the
  stone afterwards (circuits.py decal_image).

Drawn AA times finer than the decal and averaged down (smooth edges, no stairs), a
texel a map px as the other circuits' decals; the decal is read `smooth`
(hub-decals.ts: between its texels) and not as pixel art. Its random numbers by
position (local_random.py), from the seed given (island1_map.py: SEED + 2860).

usage: .venv/bin/python tools/hub/valhalla_slabs.py [out.png]   (a preview of the
track's ground alone on the crater's rock, without the whole export)
"""

import math
import sys

import numpy as np
from scipy.spatial import cKDTree

from local_random import local_uniform

#: Drawn this many times finer than the decal (a side), averaged down
AA = 3
#: The flagstones: their sites' grid (px), the sites' jitter (a share of it), their
#: joint's half width and their bevel's width (px)
SLAB = 30.0
SLAB_JITTER = 0.4
JOINT = 1.0
BEVEL = 1.3
#: Their shades (anthracite, a little cold: the crater's rock, hub-ground.ts
#: `helcrater`, a little paler), the joint's, the bevel's lift and drop, the slow
#: noise's cells (px) and its share
SLAB_SHADES = [(53, 56, 63), (60, 63, 71), (67, 70, 78), (74, 77, 85), (82, 85, 92)]
JOINT_SHADE = (23, 25, 30)
BEVEL_SHADE = 12.0
WEAR = 110.0
WEAR_SHARE = 0.08
#: The cracked ones' share, a crack's half width (px)
CRACKS = 0.14
CRACK = 0.55
#: The border: its width (px, the road's edge in), its blocks' length (px), its
#: shades, its outer lip's (the last LIP px)
BORDER = 8.0
BLOCK = 22.0
BORDER_SHADES = [(92, 96, 105), (102, 106, 114), (84, 88, 98)]
LIP = 1.6
LIP_SHADE = (58, 61, 69)
#: The runes: their glow, the carved flagstones' share (a site this far inside the
#: border at least, px), a glyph's height on a flagstone (px), its groove's and its
#: core's half widths, its halo's reach (px) and share; the carved blocks' share,
#: their shade, their glyphs' height and half width
RUNE = (92, 236, 204)
RUNE_SLABS = 0.11
RUNE_INSIDE = 9.0
RUNE_HEIGHT = 15.0
RUNE_GROOVE = 1.7
RUNE_CORE = 0.9
RUNE_HALO = (5.0, 0.2)
RUNE_BLOCKS = 0.13
RUNE_BLOCK_SHADE = (44, 48, 56)
RUNE_BLOCK_HEIGHT = 5.6
RUNE_BLOCK_CORE = 0.6
#: The start line (tools/build_circuits.py's: its near side this far ahead of the
#: start, its two rows of squares, px), its two paints
LINE_AHEAD = 20.0
LINE_SQUARE = 6.0
LINE_ROWS = 2
LINE_PAINTS = [(18, 18, 22), (235, 235, 232)]
#: The glyphs: strokes (x0, y0, x1, y1) in a box 1 high (x to the right, y down,
#: about its middle), the old runes' straight cuts
GLYPHS = [
    [(-0.15, -0.5, -0.15, 0.5), (-0.15, -0.15, 0.25, -0.5), (-0.15, 0.12, 0.25, -0.2)],
    [(-0.22, 0.5, -0.22, -0.5), (-0.22, -0.5, 0.22, -0.1), (0.22, -0.1, 0.22, 0.5)],
    [(-0.15, -0.5, -0.15, 0.5), (-0.15, -0.28, 0.22, 0.0), (0.22, 0.0, -0.15, 0.28)],
    [(-0.18, -0.5, -0.18, 0.5), (-0.18, -0.5, 0.2, -0.25), (0.2, -0.25, -0.18, 0.0),
     (-0.18, 0.0, 0.2, 0.5)],
    [(0.2, -0.4, -0.2, 0.0), (-0.2, 0.0, 0.2, 0.4)],
    [(-0.25, -0.45, 0.25, 0.45), (0.25, -0.45, -0.25, 0.45)],
    [(0.0, -0.5, 0.0, 0.5), (0.0, -0.5, -0.28, -0.18), (0.0, -0.5, 0.28, -0.18)],
    [(-0.25, -0.5, -0.25, 0.5), (0.25, -0.5, 0.25, 0.5), (-0.25, -0.5, 0.25, 0.0),
     (0.25, -0.5, -0.25, 0.0)],
    [(0.0, -0.5, 0.25, -0.15), (0.25, -0.15, -0.25, 0.5), (0.0, -0.5, -0.25, -0.15),
     (-0.25, -0.15, 0.25, 0.5)],
    [(0.0, -0.5, 0.0, 0.5), (0.0, 0.0, -0.28, -0.4), (0.0, 0.0, 0.28, -0.4)],
]


def _strokes(glyph, x, y):
    """The distance from the points (x, y: a glyph's box units) to its strokes"""
    out = np.full(x.shape, np.inf)
    for x0, y0, x1, y1 in glyph:
        wx, wy = x1 - x0, y1 - y0
        t = np.clip(((x - x0) * wx + (y - y0) * wy) / (wx * wx + wy * wy), 0, 1)
        out = np.minimum(out, np.hypot(x - x0 - t * wx, y - y0 - t * wy))
    return out


def _carve(rgb, dist, groove, core, shade=1.0):
    """A glyph carved into the stone (dist: px to its strokes): its halo, its groove,
    its glowing core"""
    reach, share = RUNE_HALO
    halo = np.clip(1 - dist / reach, 0, 1) ** 2 * share * shade
    rgb += (np.array(RUNE, float) - rgb) * halo[:, None]
    cut = dist < groove
    rgb[cut] = JOINT_SHADE
    lit = dist < core
    rgb[lit] = RUNE


def _wear(seed, x, y):
    """A slow noise over the stone (-1 to 1): the sites of a WEAR px grid, mixed"""
    gx, gy = x / WEAR, y / WEAR
    i, j = np.floor(gx).astype(int), np.floor(gy).astype(int)
    fx, fy = gx - i, gy - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def at(di, dj):
        return local_uniform(seed + 7, i + di, j + dj)[..., 0]
    top = at(0, 0) * (1 - fx) + at(1, 0) * fx
    low = at(0, 1) * (1 - fx) + at(1, 1) * fx
    return (top * (1 - fy) + low * fy) * 2 - 1


def slab_ground(line, half, grid, size, seed):
    """The track's stone (RGB float, `size` px a side, map px before the map is
    turned; the border's stone beyond the road, its alpha the caller's). `line`: its
    centerline (a closed loop, map px), `half`: its road's half width, its edge
    included (px), `grid`: its starting grid (circuits.py start_grid: its places, the
    way forward), `seed`: its random numbers'"""
    line = np.asarray(line, float)
    # (the centerline a px apart: the nearest sample's distance the line's)
    closed = np.r_[line, line[:1]]
    seg = np.hypot(*np.diff(closed, axis=0).T)
    arc = np.r_[0, np.cumsum(seg)]
    s_fine = np.arange(0, arc[-1], 1.0)
    fine = np.stack([np.interp(s_fine, arc, closed[:, 0]),
                     np.interp(s_fine, arc, closed[:, 1])], axis=1)
    way = np.roll(fine, -1, axis=0) - np.roll(fine, 1, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    tree = cKDTree(fine)
    # (the decal's pixels near the road, then their AA x AA points)
    yy, xx = np.mgrid[0:size, 0:size]
    near = tree.query(np.stack([xx.ravel() + 0.5, yy.ravel() + 0.5], axis=1),
                      distance_upper_bound=half + 6)[0].reshape(size, size) < np.inf
    py, px = np.nonzero(np.kron(near, np.ones((AA, AA), bool)))
    x, y = (px + 0.5) / AA, (py + 0.5) / AA
    d, at = tree.query(np.stack([x, y], axis=1))
    ox, oy = x - fine[at, 0], y - fine[at, 1]
    along = ox * way[at, 0] + oy * way[at, 1]
    # (the driving direction's right, the map's y down)
    u = -ox * way[at, 1] + oy * way[at, 0]
    inner = half - BORDER

    # --- The flagstones: the nearest site, then the nearest joint (the bisector with
    # a neighbour's site)
    ci, cj = np.floor(x / SLAB).astype(int), np.floor(y / SLAB).astype(int)
    sites = []
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            r = local_uniform(seed, ci + di, cj + dj, n=2)
            sites.append((
                (ci + di + 0.5 + (r[:, 0] - 0.5) * 2 * SLAB_JITTER) * SLAB,
                (cj + dj + 0.5 + (r[:, 1] - 0.5) * 2 * SLAB_JITTER) * SLAB,
                ci + di, cj + dj))
    d2 = np.stack([(x - sx) ** 2 + (y - sy) ** 2 for sx, sy, _, _ in sites])
    first = np.argmin(d2, axis=0)
    pick = np.arange(len(x))
    sx = np.stack([s[0] for s in sites])[first, pick]
    sy = np.stack([s[1] for s in sites])[first, pick]
    si = np.stack([s[2] for s in sites])[first, pick]
    sj = np.stack([s[3] for s in sites])[first, pick]
    d1 = d2[first, pick]
    edge = np.full(len(x), np.inf)
    ex, ey = np.zeros(len(x)), np.zeros(len(x))
    for k, (qx, qy, _, _) in enumerate(sites):
        gap = np.maximum(np.hypot(qx - sx, qy - sy), 1e-9)
        e = np.where(first == k, np.inf, (d2[k] - d1) / (2 * gap))
        closer = e < edge
        edge = np.where(closer, e, edge)
        ex = np.where(closer, (qx - sx) / gap, ex)
        ey = np.where(closer, (qy - sy) / gap, ey)
    del d2
    # (a site's own numbers: its shade, its crack, its rune, their angles)
    r = local_uniform(seed + 1, si, sj, n=6)
    shades = np.array(SLAB_SHADES, float)
    rgb = shades[np.minimum((r[:, 0] * len(shades)).astype(int), len(shades) - 1)]
    rgb = rgb * (1 + WEAR_SHARE * _wear(seed, x, y))[:, None]
    # (a crack: a line through the site, a little off it)
    a = r[:, 2] * math.pi
    off = (x - sx) * np.cos(a) + (y - sy) * np.sin(a) - (r[:, 3] - 0.5) * 0.4 * SLAB
    run = -(x - sx) * np.sin(a) + (y - sy) * np.cos(a)
    crack = (r[:, 1] < CRACKS) & (np.abs(off + 1.2 * np.sin(run * 0.45)) < CRACK)
    rgb[crack] = JOINT_SHADE
    # (the bevel inside the joint: lit from the north-west)
    bevel = (edge >= JOINT) & (edge < JOINT + BEVEL)
    rgb[bevel] += (BEVEL_SHADE * (ex + ey) / math.sqrt(2))[bevel, None]
    rgb[edge < JOINT] = JOINT_SHADE
    # (a rune on some of them: the site well inside the road, the glyph turned)
    site_d = tree.query(np.stack([sx, sy], axis=1))[0]
    carved = (r[:, 4] < RUNE_SLABS) & (site_d < inner - RUNE_INSIDE) & (d < inner)
    turn = np.floor(r[:, 5] * 8) * (math.pi / 4)
    which = np.minimum((r[:, 4] / RUNE_SLABS * len(GLYPHS)).astype(int),
                       len(GLYPHS) - 1)
    gx = ((x - sx) * np.cos(turn) + (y - sy) * np.sin(turn)) / RUNE_HEIGHT
    gy = (-(x - sx) * np.sin(turn) + (y - sy) * np.cos(turn)) / RUNE_HEIGHT
    for k, glyph in enumerate(GLYPHS):
        m = carved & (which == k)
        part = rgb[m]
        # (its halo kept on its own flagstone: off the joint)
        dist = _strokes(glyph, gx[m], gy[m]) * RUNE_HEIGHT
        _carve(part, dist, RUNE_GROOVE, RUNE_CORE,
               np.clip((edge[m] - JOINT) / 2, 0, 1))
        rgb[m] = part

    # --- The start line: squares across the road, ahead of the grid's first places
    places, (fx, fy) = grid
    if places:
        mx = (places[0][0] + places[1][0]) / 2
        my = (places[0][1] + places[1][1]) / 2
        v = (x - mx) * fx + (y - my) * fy - LINE_AHEAD
        w = -(x - mx) * fy + (y - my) * fx
        on = (v >= 0) & (v < LINE_ROWS * LINE_SQUARE) & (np.abs(w) < half + 8) & \
            (d < inner)
        paint = (np.floor(v / LINE_SQUARE) + np.floor(w / LINE_SQUARE)).astype(int) % 2
        rgb[on] = np.array(LINE_PAINTS, float)[paint][on]

    # --- The border: blocks along the track (a corner's outer side: along its arc)
    border = d >= inner
    s = s_fine[at] + d * np.arctan2(along, np.maximum(np.abs(u), 1e-9))
    block = np.floor(s / BLOCK).astype(int)
    side = (u > 0).astype(int)
    b = local_uniform(seed + 2, block, side, n=3)
    b_shades = np.array(BORDER_SHADES, float)
    stone = b_shades[np.minimum((b[:, 0] * len(b_shades)).astype(int),
                                len(b_shades) - 1)]
    stone = stone * (1 + WEAR_SHARE * _wear(seed, x, y))[:, None]
    runic = b[:, 1] < RUNE_BLOCKS
    stone[runic] = RUNE_BLOCK_SHADE
    # (its bevel: lit along its inner or outer side, whichever faces north-west)
    across = d - inner
    in_block = s - block * BLOCK
    lit = -(ox + oy) / np.maximum(d, 1e-9) / math.sqrt(2)
    stone[across < JOINT + BEVEL] += (BEVEL_SHADE * lit)[across < JOINT + BEVEL, None]
    stone[d > half - LIP] = LIP_SHADE
    # (three small glyphs along a carved block)
    mid = BORDER / 2 + JOINT / 2
    for slot in range(3):
        which_b = np.minimum((local_uniform(seed + 3, block, side, slot)[:, 0] *
                              len(GLYPHS)).astype(int), len(GLYPHS) - 1)
        bx = (in_block - BLOCK * (slot + 1) / 4) / RUNE_BLOCK_HEIGHT
        by = (across - mid) / RUNE_BLOCK_HEIGHT
        for k, glyph in enumerate(GLYPHS):
            m = border & runic & (which_b == k) & (np.abs(bx) < 1)
            dist = _strokes(glyph, bx[m], by[m]) * RUNE_BLOCK_HEIGHT
            part = stone[m]
            part[dist < RUNE_BLOCK_CORE] = RUNE
            stone[m] = part
    joint = (across < JOINT) | (np.minimum(in_block, BLOCK - in_block) < JOINT / 2)
    stone[joint] = JOINT_SHADE
    rgb[border] = stone[border]

    # --- Averaged down to the decal's texels
    fine_rgb = np.empty((size * AA, size * AA, 3), np.float32)
    fine_rgb[:] = LIP_SHADE
    fine_rgb[py, px] = np.clip(rgb, 0, 255)
    return fine_rgb.reshape(size, AA, size, AA, 3).mean(axis=(1, 3)).astype(np.float64)


def main():
    from PIL import Image
    from circuits import CIRCUITS, decal_image
    out = sys.argv[1] if len(sys.argv) > 1 else "valhalla-slabs.png"
    spec = next(c for c in CIRCUITS if c["id"] == "valhalla")
    # (island1_map.py's SEED + 2860)
    image, _ = decal_image(spec, seed=1987 + 2860)
    # (on the crater's rock: island1_map.py's `helcrater`)
    under = Image.new("RGBA", image.size, (52, 56, 70, 255))
    under.alpha_composite(image)
    under.convert("RGB").save(out)
    print("%s: %d x %d" % (out, *image.size))


if __name__ == "__main__":
    main()
