"""
Soirée de Gala (« Soirée de Gala », an indoor race: the first half of its circuit runs
through a manor's gardens at night, under gold lanterns, before the party inside; its
site on the island is the palace, `galapalace`, race_buildings.py) dressed round the
palace as a French formal garden, seen from the road on arriving, lit at night:

- the forecourt (cour d'honneur) between the road and the portico, light gravel, the
  red carpet (the palace's own) on a pale paved drive (the allée d'honneur) out to the
  road's edge; lantern posts (`galaprop` 8) either side of the drive, two statues
  (`galaprop` 1) facing it, clipped yew cones (`galaprop` 2) at its corners;
- either side of the palace, a parterre: four compartments round a cross of gravel
  walks, each closed by a low clipped hedge (`hedge`, open in the middle of its sides)
  round its broderie (box scrolls painted on a lawn, a red brick-dust medallion), a
  yew cone at its corners; a round pool and its jet (`galaprop` 16) at the cross,
  lanterns round it, urns (`galaprop` 32) at the parterre's outer corners;
- behind the palace, the great perspective: a gravel avenue on the palace's axis,
  two long broderie compartments either side of it (hedged, statues at their corners
  facing the avenue), the fountain (`tourplace` 2, the town's fountain) in a round
  gravel clearing ringed by statues, then the avenue going on between orange trees in
  their Versailles planters (`galaprop` 4) to a statue at its end; lanterns along it;
  rows of clipped yew cones along the garden's outer edges (the alignments).

The ground is painted by decals of its own (hub-decals.ts, as the village's paths:
`bare`, `soft`; one painting cut into GRID x GRID overlapping tiles, small enough for
the strip left on the atlas' first page): the gravel, the drive's slabs, the
compartments' broderie; no relief changed (the meadow round the palace is gentle).
Nothing on a road, the site's arch (on the road before the palace, island1_map.py
ON_THEIR_ROAD: `arch`) and its passage, a trail nor a prop already there
(but the plants and small things under the garden, removed); a piece whose spot is not
free left out.

island1_map.py's export calls dress_gala_gardens with the dressed sites' call
(site_dressed) but last, after the streams (their search for sources runs round every
prop over the whole island: a prop more anywhere moves them all), before
clear_arches: every other site, road, trail, prop and the ground stay as they were;
its own random numbers (SEED + 2056). gala_light: the lanterns warming the gravel
round them at night (a box of its own on the glow map, made after it).
"""

import math

import numpy as np
from PIL import Image
from scipy import ndimage

from arches import (ARCH_HALF, PASSAGE_ALONG, PASSAGE_SIDE, PILLAR_OFF, ROAD_HALF,
                    road_at)
from neon_rooftop import facing, splash_light
from race_buildings import FOOTPRINTS as BUILDING_FOOTPRINTS

#: px kept from a road's centre (a piece's edge; the paint: ROAD_PAINT); from the site
#: (its arch); from a trail's centre
ROAD_KEEP = 44
ROAD_PAINT = 34
SITE_KEEP = 56
TRAIL_KEEP = 30
#: px kept round the props already there (not plants): the palace's footprint, the
#: others' spots
PALACE_KEEP = 8
KEEP_AROUND = 6
#: The props removed under the garden (plants and small things)
CLEARED = {"oak", "birch", "pine", "bush", "grass", "flowers", "rock", "boulder",
           "pebbles", "deadwood", "log", "mushroom", "butterflies", "fern", "woodland",
           "reed"}
#: galaprop's variants (hub-props.ts galaPropParts), tourplace's fountain
STATUE, YEW, ORANGE, LANTERN, POOL, URN = 1, 2, 4, 8, 16, 32
FOUNTAIN = 2
#: Their solids' reach (model units, island.ts SOLID_VARIANTS) for the free spots
REACH = {STATUE: 2.8, YEW: 2.6, ORANGE: 3.0, LANTERN: 0.8, POOL: 8.5, URN: 1.5}
FOUNTAIN_REACH = 10
#: Scales %
SCALE = {STATUE: 120, YEW: 110, ORANGE: 115, LANTERN: 125, POOL: 95, URN: 120}
FOUNTAIN_SCALE = 125
#: px in the palace's frame (u along its front, v toward the road): the gap between
#: the palace and the parterres beside it; a side parterre's width and its reach
#: behind (v from -BACK to the front's line + FRONT_OUT); the cross walks' width
SIDE_GAP = 44
SIDE_WIDTH = 176
SIDE_BACK = 40
FRONT_OUT = 24
CROSS = 30
#: The forecourt: its half width beyond the palace's; the drive's half width
COURT_OUT = 30
DRIVE_HALF = 20
#: The great perspective behind: from the palace's back (gap), the avenue's half
#: width, the compartments' length and half width, the fountain's clearing (its centre
#: past them, its radius), the avenue's end past the clearing, the orange trees'
#: spacing
BACK_GAP = 28
AVENUE_HALF = 22
BACK_LEN = 170
BACK_HALF = 150
CLEARING = (70, 52)
AVENUE_END = 190
ORANGE_STEP = 34
#: The alignments of yew cones along the garden's outer edges: their spacing, their
#: line off the parterres' outer edge
ROW_STEP = 36
ROW_OUT = 16
#: Hedges: a section's length (px: the model 16 long, drawn bigger), their inset from a
#: compartment's edge (px)
SECTION_PX = 22
HEDGE_INSET = 6
#: The decal: GRID x GRID square tiles of TILE_TEXELS a side (the atlas' first page is
#: full but for a strip TILE_TEXELS high: tiles this size fit there, the others' places
#: unchanged), TEXEL_PX px a texel (a tile a whole number of px), overlapping by
#: OVERLAP_TEXELS (their faded edges, DECAL_FADE px, hidden by the next one's paint)
GRID = 2
TILE_TEXELS = 256
TEXEL_PX = 1.625
OVERLAP_TEXELS = 8
DECAL_FADE = 2
#: Colours: the gravel (light, its edging darker), the drive's slabs and their joints,
#: the lawn, the box broderie, the brick dust
GRAVEL = (224, 214, 190)
GRAVEL_EDGE = (190, 178, 152)
SLAB = (236, 230, 216)
SLAB_JOINT = (196, 188, 170)
LAWN = (98, 150, 66)
LAWN_STRIPE = (108, 160, 72)
BOX = (46, 92, 40)
BRICK = (178, 98, 74)
#: The broderie's lines' half width (share of a compartment's half size), the slabs'
#: size (px)
LINE = 0.055
SLAB_PX = 9


class Frame:
    """The palace's frame: map px from (u, v), u along its model's x, v along its
    front (+y, toward the road)"""

    def __init__(self, x, y, rot):
        r = math.radians(rot)
        self.o = np.array([x, y], float)
        self.ux = np.array([math.cos(r), -math.sin(r)])
        self.vy = np.array([-math.sin(r), -math.cos(r)])
        self.rot = rot

    def at(self, u, v):
        return self.o + self.ux * u + self.vy * v

    def local(self, X, Y):
        dx, dy = X - self.o[0], Y - self.o[1]
        return dx * self.ux[0] + dy * self.ux[1], dx * self.vy[0] + dy * self.vy[1]

    def along(self, du, dv):
        """The rotation laying a model's x axis along (du, dv) in the frame"""
        d = self.ux * du + self.vy * dv
        return math.degrees(math.atan2(-d[1], d[0])) % 360

    def facing(self, du, dv):
        """The rotation turning a model's front toward (du, dv) in the frame"""
        d = self.ux * du + self.vy * dv
        return facing(d[0], d[1])


def _broderie(a, b):
    """A compartment's broderie at (a, b) (its half sizes' shares, -1..1): 0 lawn, 1
    box, 2 brick dust (mirrored on both axes)"""
    A, B = np.abs(a), np.abs(b)
    out = np.zeros(np.shape(a), np.uint8)
    r = np.hypot(a, b)
    brick = r < 0.2
    box = (np.abs(r - 0.24) < LINE) | (np.abs(np.maximum(A, B) - 0.86) < LINE)
    # (a scroll in each quarter, a diagonal tying it to the medallion, a bud past it)
    box |= np.abs(np.hypot(A - 0.55, B - 0.55) - 0.22) < LINE
    box |= (np.abs(A - B) < LINE * 0.8) & (r > 0.24) & (r < 0.5)
    box |= np.hypot(A - 0.55, B - 0.55) < 0.07
    box |= (np.abs(np.hypot(A - 0.86, B) - 0.18) < LINE) & (A < 0.86)
    box |= (np.abs(np.hypot(A, B - 0.86) - 0.18) < LINE) & (B < 0.86)
    out[brick] = 2
    out[box] = 1
    return out


def dress_gala_gardens(fin, props, prop_types, cell, site, roads, trails, footprint,
                       scale_k, seed, arch=None):
    """Soirée de Gala's French garden round its palace (map px; see above): `roads`,
    `trails`: px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a
    footprint; `scale_k`: the props drawn this much bigger. Returns the props (the
    plants under the garden removed, its own added); its decal in
    fin["gala_decals"]"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    site = np.asarray(site, float)
    fin["gala_decals"] = []
    # (the site's arch, on the road before the palace: default the site)
    gate = site if arch is None else np.asarray(arch, float)
    kind = prop_types.index("galapalace")
    palace = min((p for p in props if p[0] == kind),
                 key=lambda p: math.hypot(p[1] - site[0], p[2] - site[1]), default=None)
    if palace is None or math.hypot(palace[1] - site[0], palace[2] - site[1]) > 400:
        print("gala gardens: no palace by the site")
        return props
    f = Frame(palace[1], palace[2], palace[4])
    hx, hy = (q * scale_k * palace[3] / 100 for q in BUILDING_FOOTPRINTS["galapalace"])
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    road_px = fin["road_dist"] * cell

    # --- The garden's plan (u0, u1, v0, v1 in the frame), the pieces' spots after
    front = hy
    back = -hy - BACK_GAP
    # (the forecourt: from the palace's front out to the road)
    court = (-hx - COURT_OUT, hx + COURT_OUT, front - 4, front + 120)
    drive = (-DRIVE_HALF, DRIVE_HALF, front - 4, front + 120)
    # (the side parterres: four compartments each round a cross of walks)
    sides = []
    for s in (-1, 1):
        u_in, u_out = s * (hx + SIDE_GAP), s * (hx + SIDE_GAP + SIDE_WIDTH)
        sides.append((min(u_in, u_out), max(u_in, u_out), -hy - SIDE_BACK,
                      front + FRONT_OUT))
    # (the great perspective behind: the avenue, the compartments either side, the
    # clearing round the fountain, the avenue on to its end)
    clear_v = back - BACK_LEN - CLEARING[0]
    end_v = clear_v - CLEARING[1] - AVENUE_END
    avenue = (-AVENUE_HALF, AVENUE_HALF, end_v - 20, back + 10)
    perspective = (-BACK_HALF - 8, BACK_HALF + 8, back - BACK_LEN - 8, back + 6)
    # (the gravel terrace round the palace, tying them together)
    terrace = (-hx - SIDE_GAP - 2, hx + SIDE_GAP + 2, back, front + 2)
    garden = [court, terrace] + sides + [perspective, avenue]

    # --- What is there already (not plants): the palace's rectangle, the others' spots;
    # the trails near
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    standing = []
    for p in props:
        if p[0] in cleared or p is palace or \
                math.hypot(p[1] - palace[1], p[2] - palace[2]) > 1200:
            continue
        standing.append((p[1], p[2], KEEP_AROUND))
    standing = np.array(standing, float).reshape(-1, 3)
    near_trails = [np.asarray(t, float) for t in trails
                   if np.min(np.hypot(np.asarray(t, float)[:, 0] - palace[1],
                                      np.asarray(t, float)[:, 1] - palace[2])) < 1400]

    def trail_dist(x, y):
        best = 1e9
        for pts in near_trails:
            a, b = pts[:-1], pts[1:]
            d = b - a
            t = np.clip(((x - a[:, 0]) * d[:, 0] + (y - a[:, 1]) * d[:, 1]) /
                        np.maximum((d * d).sum(1), 1e-9), 0, 1)
            best = min(best, float(np.min(np.hypot(x - a[:, 0] - t * d[:, 0],
                                                   y - a[:, 1] - t * d[:, 1]))))
        return best

    found = road_at({"x": gate[0], "y": gate[1]}, roads, [ROAD_HALF] * len(roads))
    passage = None if found is None else (
        found[0], max(ARCH_HALF, found[1] + PILLAR_OFF) + PASSAGE_SIDE)

    def free(c, r):
        """Nothing under a piece of reach r px at c (map px)"""
        x, y = c
        j, i = int(round(y / cell)), int(round(x / cell))
        if not (0 <= j < rows and 0 <= i < cols):
            return False
        jj = slice(max(0, j - 1), j + 2)
        ii = slice(max(0, i - 1), i + 2)
        if hard[jj, ii].any() or road_px[j, i] < ROAD_KEEP + r:
            return False
        if math.hypot(x - site[0], y - site[1]) < SITE_KEEP + r or \
                math.hypot(x - gate[0], y - gate[1]) < SITE_KEEP + r:
            return False
        # (nor in the arch's passage: arches.py, as clear_arches)
        if passage is not None:
            (dx, dy), across = passage
            ox, oy = x - gate[0], y - gate[1]
            if abs(ox * dx + oy * dy) < PASSAGE_ALONG + r and \
                    abs(ox * dy - oy * dx) < across + r:
                return False
        lu, lv = f.local(x, y)
        if abs(lu) < hx + PALACE_KEEP + r and abs(lv) < hy + PALACE_KEEP + r:
            return False
        if len(standing) and (np.hypot(standing[:, 0] - x, standing[:, 1] - y) <
                              standing[:, 2] + r).any():
            return False
        return trail_dist(x, y) > TRAIL_KEEP + r

    out = []
    counts = {}
    spots = []

    def add(t, bit, c, rot, scale):
        out.append([prop_types.index(t), int(round(c[0])), int(round(c[1])),
                    int(round(scale)), int(round(rot)) % 360] +
                   ([] if bit is None else [bit]))
        key = t if bit is None else "%s %d" % (t, bit)
        counts[key] = counts.get(key, 0) + 1

    def piece(bit, u, v, rot=None, toward=None, scale=None, jitter=0.0):
        """A galaprop at (u, v) if free and clear of the pieces laid (their reach);
        turned by rot (degrees in the frame's terms: its front toward `toward` (du, dv)
        or along the frame's +v)"""
        scale = (scale or SCALE[bit]) * (1 + rng.uniform(-jitter, jitter))
        r = REACH[bit] * scale_k * scale / 100
        c = f.at(u, v)
        if not free(c, r) or any(math.hypot(*(c - q)) < r + qr for q, qr in spots):
            return False
        if rot is None:
            rot = f.facing(*(toward if toward is not None else (0, 1)))
        spots.append((c, r))
        add("galaprop", bit, c, rot, scale)
        return True

    def hedge_box(u0, u1, v0, v1):
        """A compartment's low hedge, open in the middle of each side"""
        corners = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for k in range(4):
            (au, av), (bu, bv) = corners[k], corners[(k + 1) % 4]
            length = math.hypot(bu - au, bv - av)
            n = max(1, round(length / SECTION_PX))
            rot = f.along(bu - au, bv - av)
            for m in range(n):
                if n >= 3 and m == n // 2:
                    continue
                t = (m + 0.5) / n
                c = f.at(au + (bu - au) * t, av + (bv - av) * t)
                if not free(c, length / n / 2):
                    continue
                add("hedge", None, c, rot, 100 / scale_k * (length / n) / 16)

    compartments = []

    # --- The forecourt: lanterns along the drive, statues facing it, yews at its
    # corners
    for s in (-1, 1):
        for v in (front + 14, front + 40):
            piece(LANTERN, s * (DRIVE_HALF + 8), v)
        piece(STATUE, s * (DRIVE_HALF + 58), front + 26, toward=(-s, 0.4))
        piece(URN, s * (hx - 12), front + 18)
        piece(YEW, s * (hx + COURT_OUT - 10), front + 12, jitter=0.05)
        piece(YEW, s * (hx + COURT_OUT - 10), front + 40, jitter=0.05)

    # --- The side parterres
    for u0, u1, v0, v1 in sides:
        uc, vc = (u0 + u1) / 2, (v0 + v1) / 2
        half = CROSS / 2
        for a0, a1 in ((u0, uc - half), (uc + half, u1)):
            for b0, b1 in ((v0, vc - half), (vc + half, v1)):
                box = (a0 + HEDGE_INSET, a1 - HEDGE_INSET, b0 + HEDGE_INSET,
                       b1 - HEDGE_INSET)
                compartments.append(box)
                hedge_box(*box)
                for cu, cv in ((box[0] + 7, box[2] + 7), (box[1] - 7, box[2] + 7),
                               (box[1] - 7, box[3] - 7), (box[0] + 7, box[3] - 7)):
                    # (a yew in the corners off the walks only)
                    if (abs(cu - uc) > (u1 - u0) / 4) and (abs(cv - vc) > (v1 - v0) / 4):
                        piece(YEW, cu, cv, jitter=0.06)
        piece(POOL, uc, vc)
        for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            piece(LANTERN, uc + du * (half + 4), vc + dv * (half + 4))
        out_u = u0 if abs(u0) > abs(u1) else u1
        for v in (v0 + 4, v1 - 4):
            piece(URN, out_u, v)

    # --- The great perspective: the compartments either side of the avenue, statues
    # at their corners facing it, lanterns along it
    for s in (-1, 1):
        a0, a1 = sorted((s * (AVENUE_HALF + 10), s * BACK_HALF))
        box = (a0 + HEDGE_INSET, a1 - HEDGE_INSET, back - BACK_LEN + HEDGE_INSET,
               back - HEDGE_INSET)
        compartments.append(box)
        hedge_box(*box)
        inner = box[1] if s < 0 else box[0]
        for v in (box[2] - 10, box[3] + 4):
            piece(STATUE, inner, v, toward=(-s, 0))
        for v in np.arange(back - 20, back - BACK_LEN, -56):
            piece(LANTERN, s * (AVENUE_HALF + 4), v)
        for v in np.arange(back - 18, back - BACK_LEN, -ROW_STEP):
            piece(YEW, s * (BACK_HALF + ROW_OUT), v, jitter=0.06)
    # (the fountain in its clearing, statues round it facing it)
    fc = f.at(0, clear_v)
    fr = FOUNTAIN_REACH * scale_k * FOUNTAIN_SCALE / 100
    if free(fc, fr):
        spots.append((fc, fr))
        add("tourplace", FOUNTAIN, fc, f.facing(0, 1), FOUNTAIN_SCALE)
    for k in range(6):
        a = math.radians(30 + k * 60)
        du, dv = math.sin(a) * (CLEARING[1] - 6), math.cos(a) * (CLEARING[1] - 6)
        piece(STATUE if k % 3 else LANTERN, du, clear_v + dv, toward=(-du, -dv))
    # (the avenue on, between orange trees, lanterns now and then, a statue at its end)
    for k, v in enumerate(np.arange(clear_v - CLEARING[1] - 14, end_v + 10,
                                    -ORANGE_STEP)):
        for s in (-1, 1):
            piece(LANTERN if k % 3 == 1 else ORANGE, s * (AVENUE_HALF + 8), v,
                  jitter=0.04)
    piece(STATUE, 0, end_v - 6, scale=150)
    # (the alignments: yews along the side parterres' outer edges and the clearing's
    # sides)
    for u0, u1, v0, v1 in sides:
        out_u = u0 - ROW_OUT if abs(u0) > abs(u1) else u1 + ROW_OUT
        for v in np.arange(v1 - 6, v0 - ROW_STEP, -ROW_STEP):
            piece(YEW, out_u, v, jitter=0.06)

    # --- The decal: the gravel, the drive's slabs, the compartments' broderie
    clearing = (clear_v, CLEARING[1])
    corners = []
    for u0, u1, v0, v1 in garden:
        corners += [f.at(u0, v0), f.at(u1, v0), f.at(u0, v1), f.at(u1, v1)]
    corners.append(f.at(-CLEARING[1], clear_v - CLEARING[1]))
    corners.append(f.at(CLEARING[1], clear_v + CLEARING[1]))
    pts = np.array(corners)
    lo, hi = pts.min(0), pts.max(0)
    step = TILE_TEXELS - OVERLAP_TEXELS
    res = step * (GRID - 1) + TILE_TEXELS
    texel = TEXEL_PX
    side = res * texel
    if (hi - lo).max() > side:
        print("gala gardens: the garden (%d px) wider than its decal (%d px)" % (
            (hi - lo).max(), side))
    x0, y0 = np.round((lo + hi) / 2 - side / 2)
    X, Y = np.meshgrid(x0 + (np.arange(res) + 0.5) * texel,
                       y0 + (np.arange(res) + 0.5) * texel)
    U, V = f.local(X, Y)
    noise = rng.uniform(-1, 1, (res, res)).astype(np.float32)

    def inside(box, pad=0.0):
        u0, u1, v0, v1 = box
        return (U >= u0 - pad) & (U <= u1 + pad) & (V >= v0 - pad) & (V <= v1 + pad)

    J = np.clip(np.round(Y / cell).astype(int), 0, rows - 1)
    I = np.clip(np.round(X / cell).astype(int), 0, cols - 1)
    # (the road's edge from its distance read between the points: a smooth line)
    rd = ndimage.map_coordinates(road_px, [Y / cell, X / cell], order=1)
    ok = ~(hard & ~fin["road"])[J, I] & (rd > ROAD_PAINT)
    gravel = np.zeros((res, res), bool)
    for box in garden:
        gravel |= inside(box)
    gravel |= np.hypot(U, V - clearing[0]) < clearing[1]
    gravel &= ok
    # (the edging: the gravel's texels by its edge)
    edge = gravel & ~(np.roll(gravel, 2, 0) & np.roll(gravel, -2, 0) &
                      np.roll(gravel, 2, 1) & np.roll(gravel, -2, 1))
    rgb = np.where(edge[..., None], np.array(GRAVEL_EDGE, np.float32),
                   np.array(GRAVEL, np.float32))
    rgb = rgb * (1 + 0.06 * noise)[..., None]
    # (the drive's slabs, from the portico out to the road)
    slabs = inside(drive) & ok
    joint = (np.mod(V, SLAB_PX) < 1.2) | (np.mod(U + (np.floor(V / SLAB_PX) % 2) *
                                                 SLAB_PX / 2, SLAB_PX * 1.6) < 1.2)
    slab_rgb = np.where(joint[..., None], np.array(SLAB_JOINT, np.float32),
                        np.array(SLAB, np.float32)) * (1 + 0.03 * noise)[..., None]
    rgb = np.where(slabs[..., None], slab_rgb, rgb)
    # (the compartments: lawn, its box scrolls, its brick-dust medallion)
    for u0, u1, v0, v1 in compartments:
        m = inside((u0 + 3, u1 - 3, v0 + 3, v1 - 3)) & ok
        if not m.any():
            continue
        a = (U - (u0 + u1) / 2) / ((u1 - u0) / 2 - 3)
        b = (V - (v0 + v1) / 2) / ((v1 - v0) / 2 - 3)
        long_u = (u1 - u0) >= (v1 - v0)
        # (long compartments: two medallions along their length)
        if max(u1 - u0, v1 - v0) > 1.7 * min(u1 - u0, v1 - v0):
            if long_u:
                a = np.mod(a + 1, 1) * 2 - 1
            else:
                b = np.mod(b + 1, 1) * 2 - 1
        pattern = _broderie(a, b)
        stripe = np.mod((U if long_u else V), 16) < 8
        lawn = np.where(stripe[..., None], np.array(LAWN_STRIPE, np.float32),
                        np.array(LAWN, np.float32))
        colour = np.where((pattern == 1)[..., None], np.array(BOX, np.float32),
                          np.where((pattern == 2)[..., None],
                                   np.array(BRICK, np.float32), lawn))
        colour = colour * (1 + 0.04 * noise)[..., None]
        rgb = np.where(m[..., None], colour, rgb)
    painted = gravel | slabs
    img = np.dstack([np.clip(np.round(rgb), 0, 255),
                     np.where(painted, 255, 0)]).astype(np.uint8)
    tile_px = int(round(TILE_TEXELS * texel))
    for tj in range(GRID):
        for ti in range(GRID):
            r0, c0 = tj * step, ti * step
            tile = img[r0:r0 + TILE_TEXELS, c0:c0 + TILE_TEXELS]
            if tile[..., 3].any():
                fin["gala_decals"].append((
                    Image.fromarray(tile), int(round(x0 + c0 * texel)),
                    int(round(y0 + r0 * texel)), tile_px))

    # (the plants and small things under the garden removed)
    def in_garden(x, y):
        u, v = f.local(x, y)
        return any(b[0] - 8 <= u <= b[1] + 8 and b[2] - 8 <= v <= b[3] + 8
                   for b in garden) or math.hypot(u, v - clearing[0]) < clearing[1] + 8
    kept = [q for q in props if not (q[0] in cleared and in_garden(q[1], q[2]))]
    print("gala gardens: palace (%d, %d) rot %d; decal (%d, %d), %d px a side in %d "
          "tiles of %d texels (%.3f px a texel); %d plants removed; %s" % (
              palace[1], palace[2], palace[4], x0, y0, side, len(fin["gala_decals"]),
              TILE_TEXELS, texel, len(props) - len(kept),
              ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out


#: The lanterns warming the gravel round them at night (the island's glow map, a box
#: of their own): the circuit's gold lanterns' colour (gala.json: #ffd47a), the
#: strength before the exposure, the spread (cells); the box `GALA_PAD` cells round
LANTERN_GOLD = (255, 212, 122)
LANTERN_POWER = 1.2
LANTERN_SPREAD = 1.8
GALA_PAD = 4


def gala_light(props, prop_types, cell, exposure, strongest):
    """The light the garden's lanterns cast round them (linear RGB, a pixel per cell,
    as island1_map.py's glow maps) and its box (cells: x, y, width, height); (None,
    None) without a lantern. `exposure`, `strongest`: the glow maps' (light =
    strongest * (1 - exp(-sum * exposure)))"""
    kind = prop_types.index("galaprop")
    spots = [(p[1], p[2], LANTERN_GOLD, LANTERN_POWER, LANTERN_SPREAD) for p in props
             if p[0] == kind and len(p) > 5 and p[5] == LANTERN]
    return splash_light(spots, cell, exposure, strongest, GALA_PAD)
