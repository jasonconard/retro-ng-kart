"""
The village's farms made whole. island1_map.py's place_buildings places a barn facing
a road and a windmill behind it; place_farms then gives each one:

- a farmhouse beside the barn, facing the same road (the village's house or cottage);
- its yard: haystacks between the barn and the windmill, a fenced paddock behind (the
  circuits' fence, a gate toward the barn) with a few animals in it (sheep, cows, pigs:
  one model, `livestock`, its variant the prop's 6th number), a vegetable garden by
  the house (rows of `croprow` on dark soil; by draws of their own, a row of tomato
  stakes, pumpkins, a scarecrow: `potager`'s variants, POTAGER);
- its fields around: rectangular plots in a patchwork aligned on the barn (grass
  verges between them), each with its crop drawn in rows on the ground (golden wheat,
  pale yellow rapeseed, greyish mauve lavender, mid-brown ploughed earth, tender green
  cabbages: a soft toon palette, the rows only a little lighter than their furrows),
  the cabbage plots planted with low `croprow`s along some of their rows (seen up
  close only: the small things' range). A share of the wheat, rapeseed and ploughed
  plots turned to tall crops by draws of their own (TALL_CROPS: maize, a green maze
  taller than the kart, more often the far and the large plots; sunflowers, their
  heads all turned east), grown in relief as the others (hub-crops.ts); They are painted by ground decals
  (hub-decals.ts, as the circuits' ground): one image per group of nearby farms,
  transparent outside the plots, so the meadow's ground and relief stay as they are.
  The paddocks are painted too (grazed grass). The decals are `bare`: no wild grass
  grows on them (hub-grass.ts reads their alpha; short grass in the verges). Never on
  a road, the water's banks, a building or a site.

Its own random numbers (the other props stay where they were). The farmhouses take
their cells in `taken` at once (as the village's buildings); the yards and the fields
are returned as a mask, marked in `taken` by place_props once the desert's sites and
the banks are done (they read `taken`: left as they were) and before the trees, rocks,
flowers and small things are placed: those keep out of the yards and the fields.
"""

import math

import numpy as np
from PIL import Image
from scipy import ndimage

#: The yard, in the barn's frame (px): u along its side (+ toward the windmill), v
#: behind it (away from the road)
HOUSE_SPOTS = [(-175, 10), (-180, 60), (-195, -25), (170, -20)]
PADDOCK_SPOTS = [(-175, 220), (0, 300), (-60, 330)]
PADDOCK_SIZE = (180, 140)  # px along u, v
HAYSTACK_SPOTS = [(80, 25), (105, 70), (65, 95), (120, 5)]
GARDEN_SIZE = (84, 54)  # px: along the house's front, its depth
#: No plot over this box (the yard), barn frame px: u from, u to, v from, v to
YARD = (-300, 260, -110, 380)
#: The plots: as far as this from the barn (px), their sizes (px along u, along v), the
#: grass verge between two, the share of a plot that must be free to be sown
FIELD_REACH = 760
PLOT_U = (150, 270)
PLOT_V = (120, 230)
VERGE = 14
PLOT_FREE = 0.6
PLOT_KEEP = 0.85
#: px: a plot's edge from a road's centreline, from the water, from a race site
FIELD_ROAD = 44
FIELD_WATER = 80
#: The crops: (name, weight, row colour, furrow colour, row px, period px). Soft toon
#: tones beside the meadow's (128, 178, 82), each furrow ~12 % darker than its row
CROPS = [
    ("wheat", 3.0, (224, 194, 116), (200, 170, 100), 8, 11),
    ("rapeseed", 2.0, (234, 222, 128), (204, 198, 112), 8, 12),
    ("lavender", 1.2, (168, 150, 180), (146, 138, 150), 6, 12),
    ("ploughed", 1.5, (152, 118, 86), (134, 102, 74), 6, 10),
    ("greens", 2.0, (140, 184, 98), (124, 160, 88), 7, 12),
]
#: The tall crops a share of the plots is turned to (by draws of their own, the
#: others' kept): (name, row colour, furrow colour, row px, period px), the crops
#: they may replace, the share turned (maize: on a plot at least TALL_FAR px from the
#: barn or TALL_LARGE px² large, less elsewhere)
TALL_CROPS = [
    ("maize", (122, 158, 74), (128, 108, 74), 7, 16),
    ("sunflower", (204, 184, 76), (122, 146, 72), 7, 16),
]
TALL_FROM = ("wheat", "rapeseed", "ploughed")
MAIZE_SHARE = (0.24, 0.1)
SUNFLOWER_SHARE = 0.16
TALL_FAR = 320
TALL_LARGE = 26000
#: The vegetable gardens' own pieces (`potager`'s variants, a bit each: hub-props.ts):
#: tomato stakes along x (16 long, as a croprow), pumpkins, a scarecrow facing +y;
#: the share of the farm gardens given each (their back row of stakes, the front
#: row's last head pumpkins, a scarecrow between the rows)
POTAGER = {"tomatoes": 1, "pumpkins": 2, "scarecrow": 4}
FARM_TOMATOES = 0.5
FARM_PUMPKINS = 0.45
FARM_SCARECROW = 0.4
#: The rows painted on the decal: their contrast (a share of the crop's row-to-furrow
#: difference, round the field's mean: seen up close, the rows a gentle ribbing, not
#: stripes), each texel's grain (+/- share of its colour)
ROW_CONTRAST = 0.45
ROW_GRAIN = 0.02
GARDEN = ((146, 112, 80), (128, 98, 70), 6, 12)
#: The paddock's grazed grass (broad faint bands)
PADDOCK = ((152, 176, 100), (142, 166, 94), 13, 26)
#: The greens' low crops in relief (green kinds only): on every CROPROW_EVERY-th row, `croprow`s at this
#: scale (%: 24 px long at 100), CROPROW_GAP px apart, at most CROPROW_MAX on the island
CROPROW_EVERY = 3
CROPROW_SCALE = (48, 56)
CROPROW_GAP = 2
CROPROW_MAX = 1800
#: The decals: their side at most (px, a group of farms in each), their image's side at
#: most (texels: mobiles first), their fade at the edges (px), the margin around
DECAL_MAX = 3400
DECAL_TEXELS = 1024
DECAL_FADE = 16
DECAL_MARGIN = 48
#: The animals per paddock, their kinds (the `livestock` variants: sheep, brown cow,
#: black cow, pig) and scales (%)
ANIMALS = (3, 7)
HERDS = [[0], [1], [1, 2], [3], [0, 3]]
ANIMAL_SCALE = {0: 85, 1: 105, 2: 105, 3: 80}
#: A fence section's length (px, as drawn: the circuits' fence at 75 %)
FENCE_PX = 18


def _rows_upto(x, row_px, period):
    """px of rows along the way across from 0 to x (rows [k period, k period + row_px))"""
    return np.floor(x / period) * row_px + np.minimum(np.mod(x, period), row_px)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


class Frame:
    """A barn's frame: map px from (u, v) (u along its side, v behind it)"""

    def __init__(self, x, y, rot, s):
        r = math.radians(rot)
        self.x, self.y, self.rot = x, y, rot
        self.back = (math.sin(r), math.cos(r))
        self.side = (math.cos(r) * s, -math.sin(r) * s)

    def at(self, u, v):
        return (self.x + u * self.side[0] + v * self.back[0],
                self.y + u * self.side[1] + v * self.back[1])

    def local(self, x, y):
        dx, dy = x - self.x, y - self.y
        return (dx * self.side[0] + dy * self.side[1],
                dx * self.back[0] + dy * self.back[1])


def place_farms(barns, fin, names, taken, blocked, try_place, sites, site_clear,
                prop_types, cell, n_decals, seed, own_seed):
    """The farms around each barn (`barns`: (x, y, rot, windmill (x, y) or None);
    `try_place(kind, x, y, rot, scale, allowed biomes, road clear, max slope)`: the
    village's buildings' placement, flattening the ground; `n_decals`: the decals left
    for the fields). Returns the props [type, x, y, scale, rot(, variant)] and the
    fields' decals [(RGBA image, x px, y px, side px)] and the cells the yards and the
    fields take (to mark in `taken` later), and the sown plots [crop, origin x, y,
    along the rows x, y, across them x, y, a0, a1 (along), b0, b1 (across), the rows'
    period, a row's width (px)] (island.json's "fields": hub-crops.ts). `own_seed`: the
    tall crops' and the gardens' pieces' draws (the others as they were)"""
    H, W = taken.shape
    mine = np.zeros_like(taken)
    rng = np.random.default_rng(seed)
    tall_rng = np.random.default_rng(own_seed)
    meadow = names.index("meadow")
    biome = fin["biome"]
    road_px = fin["road_dist"] * cell
    props = []
    counts = {"house": 0, "haystack": 0, "livestock": 0, "fence": 0, "croprow": 0,
              "potager": 0}

    def cells_in(points):
        """The cells (j, i) whose centre is inside a convex quad (map px, in order)"""
        pts = np.array(points)
        i0, j0 = np.floor(pts.min(0) / cell).astype(int)
        i1, j1 = np.ceil(pts.max(0) / cell).astype(int)
        ii, jj = np.meshgrid(np.arange(max(0, i0), min(W, i1 + 1)),
                             np.arange(max(0, j0), min(H, j1 + 1)))
        x, y = ii * cell, jj * cell
        inside = np.ones(x.shape, bool)
        for k in range(len(pts)):
            ax, ay = pts[k]
            bx, by = pts[(k + 1) % len(pts)]
            inside &= (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0
        return jj[inside], ii[inside]

    def rect(f, u0, u1, v0, v1):
        corners = [f.at(u0, v0), f.at(u1, v0), f.at(u1, v1), f.at(u0, v1)]
        # (counter-clockwise on the map's grid: the side test's sign)
        a = sum(corners[k][0] * corners[(k + 1) % 4][1] - corners[(k + 1) % 4][0] *
                corners[k][1] for k in range(4))
        return corners if a > 0 else corners[::-1]

    def free(jj, ii, road=50):
        return len(jj) > 0 and not (blocked[jj, ii].any() or taken[jj, ii].any() or
                                 mine[jj, ii].any()) and \
            (biome[jj, ii] == meadow).all() and (road_px[jj, ii] > road).all()

    def put(kind, x, y, scale, rot, variant=None):
        p = [prop_types.index(kind), int(round(x)), int(round(y)), int(round(scale)),
             int(round(rot)) % 360]
        if variant is not None:
            p.append(int(variant))
        props.append(p)
        counts[kind] = counts.get(kind, 0) + 1

    # (the cells sown by each farm: its garden, its plots)
    owner = np.full((H, W), -1, np.int16)
    farms = []  # (frame, garden quad or None)
    for x, y, rot, wind in barns:
        s = 1
        if wind is not None:
            s = 1 if (wind[0] - x) * math.cos(math.radians(rot)) - \
                (wind[1] - y) * math.sin(math.radians(rot)) >= 0 else -1
        f = Frame(x, y, rot, s)
        # The farmhouse, facing the road as the barn
        house = None
        for u, v in HOUSE_SPOTS:
            kind = "house" if rng.uniform() < 0.6 else "cottage"
            hx, hy = f.at(u, v)
            jj, ii = cells_in(rect(f, u - 40, u + 40, v - 36, v + 36))
            if mine[jj, ii].any():
                continue
            if try_place(kind, hx, hy, rot, rng.uniform(125, 140), [meadow], 60, 36):
                house = (u, v)
                counts["house"] += 1
                break
        # Its vegetable garden, behind it
        garden = None
        if house is not None:
            gu, gv = house[0], house[1] + 70
            q = rect(f, gu - GARDEN_SIZE[0] / 2, gu + GARDEN_SIZE[0] / 2,
                     gv - GARDEN_SIZE[1] / 2, gv + GARDEN_SIZE[1] / 2)
            jj, ii = cells_in(q)
            if free(jj, ii):
                garden = q
                mine[jj, ii] = True
                owner[jj, ii] = len(farms)
                # (its back row tomato stakes, its front row's last head pumpkins, a
                # scarecrow between the rows: draws of their own)
                tomatoes = tall_rng.uniform() < FARM_TOMATOES
                pumpkins = tall_rng.uniform() < FARM_PUMPKINS
                scarecrow = tall_rng.uniform() < FARM_SCARECROW
                row_rot = math.degrees(math.atan2(-f.side[1], f.side[0]))
                for k, dv in enumerate((-16, 0, 16)):
                    for du in (-26, 0, 26):
                        cx, cy = f.at(gu + du, gv + dv)
                        scale = 70 + rng.uniform(0, 12)
                        variant = (k + rng.integers(2)) % 4
                        if tomatoes and k == 2:
                            put("potager", cx, cy, scale, row_rot, POTAGER["tomatoes"])
                        elif pumpkins and k == 0 and du == 26:
                            put("potager", cx, cy, scale, row_rot + 180,
                                POTAGER["pumpkins"])
                        else:
                            put("croprow", cx, cy, scale, row_rot, variant)
                if scarecrow:
                    cx, cy = f.at(gu + tall_rng.uniform(-14, 14), gv + 8)
                    put("potager", cx, cy, tall_rng.uniform(80, 95),
                        (f.rot + 180 + tall_rng.uniform(-30, 30)) % 360, POTAGER["scarecrow"])
        # Haystacks between the barn and the windmill
        for u, v in HAYSTACK_SPOTS[:rng.integers(2, 5)]:
            u, v = u + rng.uniform(-8, 8), v + rng.uniform(-8, 8)
            hx, hy = f.at(u, v)
            jj, ii = cells_in(rect(f, u - 12, u + 12, v - 15, v + 15))
            if free(jj, ii, 60):
                mine[jj, ii] = True
                put("haystack", hx, hy, rng.uniform(95, 120), rng.uniform(0, 360))
        # The paddock: its fence (a gate toward the barn), its animals, its grass
        paddock = None
        pu, pv = PADDOCK_SIZE[0] / 2, PADDOCK_SIZE[1] / 2
        for cu, cv in PADDOCK_SPOTS:
            jj, ii = cells_in(rect(f, cu - pu - 8, cu + pu + 8, cv - pv - 8, cv + pv + 8))
            if not free(jj, ii, 70):
                continue
            mine[jj, ii] = True
            owner[jj, ii] = len(farms)
            paddock = rect(f, cu - pu - 4, cu + pu + 4, cv - pv - 4, cv + pv + 4)
            corners = [(cu - pu, cv - pv), (cu + pu, cv - pv), (cu + pu, cv + pv),
                       (cu - pu, cv + pv)]
            # (the gate: on the side nearest the barn)
            sides = [(corners[k], corners[(k + 1) % 4]) for k in range(4)]
            gate = min(range(4), key=lambda k: math.hypot(
                (sides[k][0][0] + sides[k][1][0]) / 2, (sides[k][0][1] + sides[k][1][1]) / 2))
            for k, ((u0, v0), (u1, v1)) in enumerate(sides):
                ax, ay = f.at(u0, v0)
                bx, by = f.at(u1, v1)
                length = math.hypot(bx - ax, by - ay)
                n = max(1, round(length / FENCE_PX))
                rot_f = math.degrees(math.atan2(-(by - ay), bx - ax))
                for m in range(n):
                    if k == gate and m in (n // 2 - 1, n // 2):
                        continue
                    t = (m + 0.5) / n
                    put("fence", ax + (bx - ax) * t, ay + (by - ay) * t,
                        100 / 1.5 * (length / n) / 16, rot_f)
            herd = HERDS[rng.integers(len(HERDS))]
            for _ in range(rng.integers(*ANIMALS)):
                kind = herd[rng.integers(len(herd))]
                ax, ay = f.at(cu + rng.uniform(-pu + 22, pu - 22),
                              cv + rng.uniform(-pv + 22, pv - 22))
                put("livestock", ax, ay, ANIMAL_SCALE[kind] * rng.uniform(0.9, 1.1),
                    rng.uniform(0, 360), kind)
            break
        farms.append((f, garden, paddock))

    # The fields: where a plot may be sown (cells), the water and the sites kept clear
    water_px = ndimage.distance_transform_edt(~fin["water"]) * cell
    ok = ~blocked & ~taken & ~mine & (biome == meadow) & (road_px > FIELD_ROAD - 12) & \
        (water_px > FIELD_WATER)
    if "circuit" in fin:
        ok &= ~ndimage.binary_dilation(fin["circuit"], iterations=2)
    jj, ii = np.mgrid[0:H, 0:W]
    for sx, sy in sites:
        r = int(site_clear / cell) + 1
        j0, j1 = max(0, int(sy / cell) - r), min(H, int(sy / cell) + r + 1)
        i0, i1 = max(0, int(sx / cell) - r), min(W, int(sx / cell) + r + 1)
        near = np.hypot(ii[j0:j1, i0:i1] * cell - sx, jj[j0:j1, i0:i1] * cell - sy) < site_clear
        ok[j0:j1, i0:i1] &= ~near
    weights = np.array([c[1] for c in CROPS])
    plots = []  # (farm, quad, crop colours, along u or v, frame)
    rows = []  # the greens' plots: (farm, frame, u0, u1, v0, v1, along u)
    sown_plots = []  # every field: (farm, crop, frame, u0, u1, v0, v1, along u, rows)
    for n, (f, garden, paddock) in enumerate(farms):
        u = -FIELD_REACH
        while u < FIELD_REACH:
            w = rng.uniform(*PLOT_U)
            v = -FIELD_REACH
            while v < FIELD_REACH:
                h = rng.uniform(*PLOT_V)
                u0, u1, v0, v1 = u, u + w - VERGE, v, v + h - VERGE
                keep = rng.uniform() < PLOT_KEEP
                crop = rng.choice(len(CROPS), p=weights / weights.sum())
                v += h
                cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
                if not keep or math.hypot(cu, cv) > FIELD_REACH or \
                        (u1 > YARD[0] and u0 < YARD[1] and v1 > YARD[2] and v0 < YARD[3]):
                    continue
                q = rect(f, u0, u1, v0, v1)
                cj, ci = cells_in(q)
                # (never around a building or a yard: only a road, the water or the
                # meadow's edge may cut a plot short)
                if len(cj) == 0 or taken[cj, ci].any() or mine[cj, ci].any():
                    continue
                sowable = ok[cj, ci] & ((owner[cj, ci] < 0) | (owner[cj, ci] == n))
                if sowable.mean() < PLOT_FREE:
                    continue
                owner[cj[sowable], ci[sowable]] = n
                # (a share turned to a tall crop: draws of their own, the others' kept)
                sort = CROPS[crop]
                turn = tall_rng.uniform()
                if sort[0] in TALL_FROM:
                    maize = MAIZE_SHARE[0] if math.hypot(cu, cv) > TALL_FAR or \
                        (u1 - u0) * (v1 - v0) > TALL_LARGE else MAIZE_SHARE[1]
                    if turn < maize:
                        sort = (TALL_CROPS[0][0], 0) + TALL_CROPS[0][1:]
                    elif turn < maize + SUNFLOWER_SHARE:
                        sort = (TALL_CROPS[1][0], 0) + TALL_CROPS[1][1:]
                counts[sort[0]] = counts.get(sort[0], 0) + 1
                plots.append((n, q, sort[2:], (u1 - u0) >= (v1 - v0), f))
                sown_plots.append((n, sort[0], f, u0, u1, v0, v1,
                                   (u1 - u0) >= (v1 - v0), sort[4:]))
                if CROPS[crop][0] == "greens":
                    rows.append((n, f, u0, u1, v0, v1, (u1 - u0) >= (v1 - v0)))
            u += w
        if garden is not None:
            plots.append((n, garden, GARDEN, True, f))
        if paddock is not None:
            plots.append((n, paddock, PADDOCK, True, f))

    # The decals: the farms in groups (each within DECAL_MAX), one image per group
    boxes = {}
    for n, q, *_ in plots:
        pts = np.array(q)
        lo, hi = pts.min(0), pts.max(0)
        b = boxes.get(n)
        boxes[n] = (np.minimum(b[0], lo), np.maximum(b[1], hi)) if b else (lo, hi)
    groups = []
    for n in sorted(boxes, key=lambda k: boxes[k][0][0]):
        lo, hi = boxes[n]
        for g in groups:
            glo, ghi = np.minimum(g[1], lo), np.maximum(g[2], hi)
            if (ghi - glo).max() + 2 * DECAL_MARGIN <= DECAL_MAX:
                g[0].append(n)
                g[1], g[2] = glo, ghi
                break
        else:
            groups.append([[n], lo, hi])
    # (the biggest groups first: the others' fields are not sown if there are too many)
    groups.sort(key=lambda g: -len(g[0]))
    dropped = groups[n_decals:]
    groups = groups[:n_decals]
    decals = []
    road_f = fin["road_dist"].astype(np.float32)
    for members, lo, hi in groups:
        side = float((hi - lo).max() + 2 * DECAL_MARGIN)
        x0, y0 = lo - DECAL_MARGIN + ((hi - lo) - (hi - lo).max()) / 2
        res = min(DECAL_TEXELS, int(math.ceil(side / 2)))
        texel = side / res
        tx = x0 + (np.arange(res) + 0.5) * texel
        ty = y0 + (np.arange(res) + 0.5) * texel
        X, Y = np.meshgrid(tx, ty)
        ci = np.clip(np.round(X / cell).astype(int), 0, W - 1)
        cj = np.clip(np.round(Y / cell).astype(int), 0, H - 1)
        # (the road's edge followed finely: its distance read between the points)
        rd = ndimage.map_coordinates(road_f, [Y / cell, X / cell], order=1) * cell
        rgb = np.zeros((res, res, 3), np.float32)
        alpha = np.zeros((res, res), bool)
        noise = rng.uniform(-1, 1, (res, res)).astype(np.float32)
        for n, q, (row, furrow, row_px, period), along_u, f in plots:
            if n not in members:
                continue
            pts = np.array(q)
            inside = np.ones((res, res), bool)
            for k in range(4):
                ax, ay = pts[k]
                bx, by = pts[(k + 1) % 4]
                inside &= (bx - ax) * (Y - ay) - (by - ay) * (X - ax) >= 0
            inside &= owner[cj, ci] == n
            inside &= rd > FIELD_ROAD
            if not inside.any():
                continue
            lu, lv = f.local(X[inside], Y[inside])
            across = lv if along_u else lu
            # (each texel the share of it a row covers, across its footprint: the rows
            # anti-aliased, no damier where a texel holds a third of a period; their
            # contrast ROW_CONTRAST of the crop's, round the field's mean)
            r = math.radians(f.rot)
            reach = texel * (abs(math.sin(r)) + abs(math.cos(r)))
            cover = (_rows_upto(across + reach / 2, row_px, period) -
                     _rows_upto(across - reach / 2, row_px, period)) / reach
            duty = row_px / period
            row_c, furrow_c = np.array(row, np.float32), np.array(furrow, np.float32)
            mean = furrow_c + (row_c - furrow_c) * duty
            tone = 1 + ROW_GRAIN * noise[inside][:, None] + rng.uniform(-0.04, 0.04)
            colour = (mean + (row_c - furrow_c) * ROW_CONTRAST *
                      (cover - duty)[:, None]) * tone
            rgb[inside] = colour
            alpha |= inside
        img = np.dstack([np.clip(np.round(rgb), 0, 255),
                         np.where(alpha, 255, 0)]).astype(np.uint8)
        decals.append((Image.fromarray(img), int(round(x0)), int(round(y0)),
                       int(round(side))))
        # The sown cells taken: no tree, rock or flower in the fields
        on = ndimage.binary_dilation(alpha, iterations=1)
        mine[cj[on], ci[on]] = True
    # The greens' low crops in relief, along every few rows (on the decal's rows: the
    # same phase), within the sown cells only
    kept = {n for g in groups for n in g[0]}
    period, row_px = CROPS[4][5], CROPS[4][4]
    planted = []
    for n, f, u0, u1, v0, v1, along_u in rows:
        if n not in kept:
            continue
        a0, a1, b0, b1 = (u0, u1, v0, v1) if along_u else (v0, v1, u0, u1)
        rot = math.degrees(math.atan2(-f.side[1], f.side[0]) if along_u else
                           math.atan2(-f.back[1], f.back[0]))
        kind = (0, 1, 2)[rng.integers(3)]  # (cabbages, lettuces, kale: no beetroot)
        k = math.ceil((b0 + 6) / period)
        while k * period + row_px / 2 < b1 - 6:
            if k % CROPROW_EVERY == 0:
                across = k * period + row_px / 2
                scale = rng.uniform(*CROPROW_SCALE)
                step = 24 * scale / 100 + CROPROW_GAP
                a = a0 + 8 + step / 2
                while a < a1 - 8 - step / 2:
                    x, y = f.at(a, across) if along_u else f.at(across, a)
                    j, i = int(round(y / cell)), int(round(x / cell))
                    if 0 <= j < H and 0 <= i < W and owner[j, i] == n and \
                            road_px[j, i] > FIELD_ROAD + 10:
                        planted.append((x, y, scale, rot, kind))
                    a += step
            k += 1
    if len(planted) > CROPROW_MAX:
        planted = [planted[k] for k in sorted(
            rng.choice(len(planted), CROPROW_MAX, replace=False))]
    for x, y, scale, rot, kind in planted:
        put("croprow", x, y, scale, rot, kind)
    # The fields' plots for the crops in relief (hub-crops.ts: wheat's ears, rapeseed,
    # lavender, maize, sunflowers grown along their painted rows, near the kart), in the order sown: a
    # point within two plots is the first one's (the decal paints its owner's)
    fields = []
    for n, crop, f, u0, u1, v0, v1, along_u, (row_px, period) in sown_plots:
        if n not in kept:
            continue
        a, b = (f.side, f.back) if along_u else (f.back, f.side)
        a0, a1, b0, b1 = (u0, u1, v0, v1) if along_u else (v0, v1, u0, u1)
        fields.append([crop, round(f.x, 1), round(f.y, 1), round(a[0], 4),
                       round(a[1], 4), round(b[0], 4), round(b[1], 4), round(a0, 1),
                       round(a1, 1), round(b0, 1), round(b1, 1), period, row_px])
    sown = sum(1 for n, *_ in plots if any(n in g[0] for g in groups))
    print("farms: %d (%s), %d plots in %d decals%s" % (
        len(barns), ", ".join("%s %d" % kv for kv in counts.items()), sown, len(decals),
        ", %d farms' fields dropped (no decal left)" % sum(len(g[0]) for g in dropped)
        if dropped else ""))
    return props, decals, mine, fields

