"""
The village's and the hamlet's houses made homes. island1_map.py's place_buildings
places them facing the village square or the road beside them (their footprints in
FOOTPRINTS, their front at the model's +y); place_gardens then gives each one:

- a garden behind it, or beside it when there is no room behind: closed by a trimmed
  hedge (`hedge`, sections stretched along its sides as the circuits' fence) or by the
  fence, the house's wall closing it on its side (a gate in the fence toward the road
  for a garden beside the house); a vegetable patch in it (dark soil painted on the
  ground, rows of `croprow` on it; by draws of their own, a row of tomato stakes,
  pumpkins at a row's end, a scarecrow: `potager`'s variants, farms.py POTAGER), a
  fruit tree, sometimes a swing, a bench or a
  clothesline (`gardenprop`: one model, its variant the prop's 6th number, a bit each:
  GARDEN_PROPS);
- a footpath from its door to the road's edge (straight out of the door, then to the
  nearest point of the road): flagstones or gravel painted on the ground.

The paths and the patches are painted by one ground decal (hub-decals.ts, as the farms'
fields): one image over all the village's and the hamlet's houses (DECAL_TEXELS a side
at most, ~2-4 map px a texel), transparent elsewhere, `bare` (no wild grass on them).
No decal left: the paths and the patches are not painted (the gardens stay).

Its own random numbers (the other props stay where they were). Called once the farms
are placed: the cells the gardens and the paths take are returned as a mask, marked in
`taken` with the farms' yards (place_props), before the trees, rocks, flowers and small
things are placed: those keep out of the gardens and off the paths.
"""

import math

import numpy as np
from PIL import Image
from scipy import ndimage

#: The houses given a garden
HOUSES = ("house", "house2", "cottage")
#: px: a garden's depth behind the house (from, to), its width beside it (from, to),
#: the gap between the house's wall and its garden
BACK_DEPTH = (58, 86)
SIDE_WIDTH = (56, 78)
WALL_GAP = 4
#: px: a garden's edge from a road's centreline; the most its ground may rise across it
GARDEN_ROAD = 46
GARDEN_SLOPE = 34
#: The share of the gardens closed by a hedge (the others by the fence)
HEDGE_SHARE = 0.6
#: A hedge's or a fence's section (px, as drawn: the models are 16 long)
SECTION_PX = 18
#: The garden's props' variants (`gardenprop`'s 6th number: a bit per model, as its
#: parts in hub-props.ts) and their weights, the share of gardens with one
GARDEN_PROPS = {"swing": 1, "bench": 2, "clothesline": 4}
FRUIT_TREE = 8
GARDEN_PROP_SHARE = 0.55
#: The vegetable patch: its rows' spacing (px), the croprows' scale (%: 24 px long at
#: 100), its colours (soil, darker furrows)
PATCH_ROW = 11
CROPROW_SCALE = (58, 70)
#: The share of the patches given a row of tomato stakes, pumpkins at a row's end, a
#: scarecrow (at least SCARECROW_PATCH px² of patch)
PATCH_TOMATOES = 0.4
PATCH_PUMPKINS = 0.35
PATCH_SCARECROW = 0.2
SCARECROW_PATCH = 1400
SOIL = (126, 94, 66)
FURROW = (106, 78, 54)
#: The footpath: its width (px), the longest (px), how far it goes straight out of the
#: door (px); its kinds: flagstones (grey stones, grass between), gravel (beige)
PATH_WIDTH = 13
PATH_MAX = 320
PATH_OUT = 26
STONE = (176, 170, 158)
STONE_DARK = (150, 144, 134)
STONE_PX = (11, 15)  # a flagstone's length along the path, its period
GRAVEL = (196, 182, 150)
GRAVEL_DARK = (170, 156, 126)
#: The road's half width (px, as island1_map.ROAD_HALF): no paint on the road
ROAD_EDGE = 28
#: The decal: its image's side at most (texels), its fade at the edges, the margin
DECAL_TEXELS = 2048
DECAL_FADE = 16
DECAL_MARGIN = 48


class Frame:
    """A house's frame: map px from (u, v) (u along its front, v behind it)"""

    def __init__(self, x, y, rot):
        r = math.radians(rot)
        self.x, self.y, self.rot = x, y, rot
        self.back = (math.sin(r), math.cos(r))
        self.side = (math.cos(r), -math.sin(r))

    def at(self, u, v):
        return (self.x + u * self.side[0] + v * self.back[0],
                self.y + u * self.side[1] + v * self.back[1])

    def local(self, x, y):
        dx, dy = x - self.x, y - self.y
        return (dx * self.side[0] + dy * self.side[1],
                dx * self.back[0] + dy * self.back[1])


def place_gardens(houses, square, fin, names, taken, blocked, mask, prop_types, cell,
                  footprints, prop_scale, footprint_cells, n_decals, seed, own_seed):
    """The gardens and paths of the houses (`houses`: [type, x, y, scale, rot], the
    village's and the hamlet's; `square`: the village square's centre and radius, px;
    `mask`: the cells the farms' yards and fields take,
    kept clear; `n_decals`: the decals left). Returns the props [type, x, y, scale,
    rot(, variant)], the decal [(RGBA image, x px, y px, side px)] (none or one) and the
    cells the gardens and the paths take (to mark in `taken` later). `own_seed`: the
    patches' own pieces' draws (the others as they were)"""
    H, W = taken.shape
    rng = np.random.default_rng(seed)
    patch_rng = np.random.default_rng(own_seed)
    mine = np.zeros_like(taken)
    allowed = [names.index(n) for n in ("meadow", "forest", "beach")]
    biome = fin["biome"]
    road_px = fin["road_dist"] * cell
    h = fin["h"]
    keep_out = blocked | mask
    if "circuit" in fin:
        keep_out = keep_out | ndimage.binary_dilation(fin["circuit"], iterations=2)
    road_f = fin["road_dist"].astype(np.float32)
    props = []
    counts = {"hedge": 0, "fence": 0, "croprow": 0, "gardenprop": 0,
              "potager": 0}
    patches = []  # (frame, u0, u1, v0, v1)
    paths = []  # (polyline [(x, y)], kind 0 flagstones / 1 gravel)
    skipped = {"far": 0, "blocked": 0}
    gardens = 0

    def cells_in(points):
        """The cells (j, i) whose centre is inside a convex quad (map px, in order)"""
        pts = np.array(points)
        i0, j0 = np.floor(pts.min(0) / cell).astype(int)
        i1, j1 = np.ceil(pts.max(0) / cell).astype(int)
        ii, jj = np.meshgrid(np.arange(max(0, i0), min(W, i1 + 1)),
                             np.arange(max(0, j0), min(H, j1 + 1)))
        x, y = ii * cell, jj * cell
        a = sum(pts[k][0] * pts[(k + 1) % len(pts)][1] -
                pts[(k + 1) % len(pts)][0] * pts[k][1] for k in range(len(pts)))
        sign = 1 if a > 0 else -1
        inside = np.ones(x.shape, bool)
        for k in range(len(pts)):
            ax, ay = pts[k]
            bx, by = pts[(k + 1) % len(pts)]
            inside &= sign * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) >= 0
        return jj[inside], ii[inside]

    def put(kind, x, y, scale, rot, variant=None):
        p = [prop_types.index(kind), int(round(x)), int(round(y)), int(round(scale)),
             int(round(rot)) % 360]
        if variant is not None:
            p.append(int(variant))
        props.append(p)
        counts[kind] += 1

    def along(ax, ay, bx, by):
        """The rotation laying a section's x axis (the model's) from a to b"""
        return math.degrees(math.atan2(-(by - ay), bx - ax))

    def enclose(f, u0, u1, v0, v1, kind, skip):
        """A hedge or a fence round a garden (u, v box), `skip(side, t)`: no section
        there (the house's wall, a gate)"""
        corners = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for k in range(4):
            (au, av), (bu, bv) = corners[k], corners[(k + 1) % 4]
            ax, ay = f.at(au, av)
            bx, by = f.at(bu, bv)
            length = math.hypot(bx - ax, by - ay)
            n = max(1, round(length / SECTION_PX))
            rot = along(ax, ay, bx, by)
            for m in range(n):
                t = (m + 0.5) / n
                if skip(k, au + (bu - au) * t, av + (bv - av) * t, m, n):
                    continue
                put(kind, ax + (bx - ax) * t, ay + (by - ay) * t,
                    100 / prop_scale * (length / n) / 16, rot)

    for kind_i, x, y, scale, rot in houses:
        kind = prop_types[kind_i]
        hx, hy = (v * prop_scale * scale / 100 for v in footprints[kind])
        f = Frame(x, y, rot)
        oj, oi = footprint_cells(x, y, rot, hx, hy, cell * 1.5)
        own = np.zeros((H, W), bool)
        own[oj, oi] = True

        def free(u0, u1, v0, v1):
            jj, ii = cells_in([f.at(u0, v0), f.at(u1, v0), f.at(u1, v1), f.at(u0, v1)])
            if len(jj) == 0:
                return None
            if keep_out[jj, ii].any() or mine[jj, ii].any() or \
                    (taken[jj, ii] & ~own[jj, ii]).any():
                return None
            if not np.isin(biome[jj, ii], allowed).all() or \
                    (road_px[jj, ii] < GARDEN_ROAD).any():
                return None
            if np.ptp(h[jj, ii]) > GARDEN_SLOPE:
                return None
            return jj, ii

        # The garden: behind the house, else beside it (either side)
        depth = rng.uniform(*BACK_DEPTH)
        width = rng.uniform(*SIDE_WIDTH)
        extra = rng.uniform(4, 22)
        side_first = rng.uniform() < 0.5
        options = [("back", -hx - extra, hx + extra, hy + WALL_GAP, hy + WALL_GAP + depth)]
        sides = [("right", hx + WALL_GAP, hx + WALL_GAP + width, -hy + 10, hy + depth * 0.5),
                 ("left", -hx - WALL_GAP - width, -hx - WALL_GAP, -hy + 10, hy + depth * 0.5)]
        options += sides[::-1] if side_first else sides
        hedge = rng.uniform() < HEDGE_SHARE
        fruit = rng.uniform(0.25, 0.75), rng.uniform(0.3, 0.7)
        extra_prop = rng.uniform() < GARDEN_PROP_SHARE
        which = list(GARDEN_PROPS.values())[rng.integers(len(GARDEN_PROPS))]
        garden = None
        yard = np.zeros(0, int), np.zeros(0, int)
        for where, u0, u1, v0, v1 in options:
            got = free(u0 - 4, u1 + 4, v0, v1 + 4)
            if got is not None:
                garden = (where, u0, u1, v0, v1)
                mine[got] = True
                yard = got
                break
        if garden is not None:
            gardens += 1
            where, u0, u1, v0, v1 = garden
            fence = "hedge" if hedge else "fence"

            def skip(k, u, v, m, n, where=where, u0=u0, u1=u1):
                if where == "back":
                    # (the house's wall closes the side along it)
                    return k == 0 and abs(u) < hx + 2
                # (the side along the house's wall left open, a gate at the front)
                wall = 3 if where == "right" else 1
                if k == wall and v < hy + 2:
                    return True
                return k == 0 and n >= 3 and m == n // 2
            enclose(f, u0, u1, v0, v1, fence, skip)
            # Inside: the patch on one half (its rows across the garden's depth), the
            # fruit tree and the garden's prop on the other
            pad = 7
            iu0, iu1, iv0, iv1 = u0 + pad, u1 - pad, v0 + pad, v1 - pad
            along_u = (iu1 - iu0) >= (iv1 - iv0)
            if along_u:
                cut = iu0 + (iu1 - iu0) * rng.uniform(0.45, 0.6)
                left = rng.uniform() < 0.5
                patch = (iu0, cut, iv0, iv1) if left else (iu1 - (cut - iu0), iu1, iv0, iv1)
                rest = (patch[1] + 4, iu1, iv0, iv1) if left else (iu0, patch[0] - 4, iv0, iv1)
            else:
                cut = iv0 + (iv1 - iv0) * rng.uniform(0.45, 0.6)
                patch = (iu0, iu1, cut - (cut - iv0), cut) if rng.uniform() < 0.5 else \
                    (iu0, iu1, iv1 - (cut - iv0), iv1)
                rest = (iu0, iu1, patch[3] + 4, iv1) if patch[2] == iv0 else \
                    (iu0, iu1, iv0, patch[2] - 4)
            pu0, pu1, pv0, pv1 = patch
            patches.append((f, pu0, pu1, pv0, pv1))
            # (the rows along the patch's longer side)
            rows_u = (pu1 - pu0) >= (pv1 - pv0)
            a0, a1, b0, b1 = (pu0, pu1, pv0, pv1) if rows_u else (pv0, pv1, pu0, pu1)
            row_rot = math.degrees(math.atan2(-f.side[1], f.side[0]) if rows_u else
                                   math.atan2(-f.back[1], f.back[0]))
            crop = int(rng.integers(4))
            # (its own pieces, draws of their own: a row of tomato stakes, the last
            # head of another row pumpkins, a scarecrow in the middle)
            n_rows = max(1, math.ceil((b1 - 3 - b0 - PATCH_ROW / 2) / PATCH_ROW))
            tomato_row = int(patch_rng.integers(n_rows)) if patch_rng.uniform() < PATCH_TOMATOES \
                else -1
            pumpkin_row = int(patch_rng.integers(n_rows)) if patch_rng.uniform() < PATCH_PUMPKINS \
                else -1
            scarecrow = patch_rng.uniform() < PATCH_SCARECROW and \
                (a1 - a0) * (b1 - b0) >= SCARECROW_PATCH
            k = 0
            b = b0 + PATCH_ROW / 2
            while b < b1 - 3:
                s = rng.uniform(*CROPROW_SCALE)
                step = 24 * s / 100 + 1.5
                a = a0 + 3 + step / 2
                while a < a1 - 3 - step / 2:
                    cx, cy = f.at(a, b) if rows_u else f.at(b, a)
                    if k == tomato_row:
                        put("potager", cx, cy, s, row_rot, 1)
                    elif k == pumpkin_row and a + step >= a1 - 3 - step / 2:
                        put("potager", cx, cy, s, row_rot + 180, 2)
                    else:
                        put("croprow", cx, cy, s, row_rot, (crop + k) % 4)
                    a += step
                b += PATCH_ROW
                k += 1
            if scarecrow:
                cx, cy = f.at(*(((a0 + a1) / 2, b0 + PATCH_ROW) if rows_u else
                                (b0 + PATCH_ROW, (a0 + a1) / 2)))
                put("potager", cx, cy, patch_rng.uniform(75, 90),
                    (f.rot + 180 + patch_rng.uniform(-30, 30)) % 360, 4)
            # (the fruit tree, the swing, bench or clothesline)
            ru0, ru1, rv0, rv1 = rest
            if ru1 - ru0 > 10 and rv1 - rv0 > 10:
                tu = ru0 + (ru1 - ru0) * fruit[0]
                tv = rv0 + (rv1 - rv0) * fruit[1]
                tx, ty = f.at(tu, tv)
                put("gardenprop", tx, ty, rng.uniform(85, 110), rng.uniform(0, 360),
                    FRUIT_TREE)
                if extra_prop and max(ru1 - ru0, rv1 - rv0) > 30:
                    # (at the far end of the free part from the tree)
                    if ru1 - ru0 >= rv1 - rv0:
                        pu = ru1 - 10 if tu < (ru0 + ru1) / 2 else ru0 + 10
                        pv = (rv0 + rv1) / 2
                        prot = math.degrees(math.atan2(-f.back[1], f.back[0]))
                    else:
                        pv = rv1 - 10 if tv < (rv0 + rv1) / 2 else rv0 + 10
                        pu = (ru0 + ru1) / 2
                        prot = math.degrees(math.atan2(-f.side[1], f.side[0]))
                    px, py = f.at(pu, pv)
                    put("gardenprop", px, py, rng.uniform(85, 100),
                        prot + 90 * rng.integers(2) * 2, which)
        # The path: from the door straight out, then to the nearest point of the road
        # (or to the village square's edge, if nearer)
        door = f.at(0, -hy - 1)
        out = f.at(0, -hy - PATH_OUT)
        oi_, oj_ = int(round(out[0] / cell)), int(round(out[1] / cell))
        path_kind = int(rng.integers(2))
        if not (0 <= oj_ < H and 0 <= oi_ < W):
            continue
        ends = []
        rx, ry = fin["road_x"][oj_, oi_] * cell, fin["road_y"][oj_, oi_] * cell
        dist = math.hypot(rx - out[0], ry - out[1])
        if dist > 1:
            # (it ends at the road's edge)
            k = max(0.0, dist - ROAD_EDGE + 4) / dist
            ends.append((out[0] + (rx - out[0]) * k, out[1] + (ry - out[1]) * k))
        sx, sy, sr = square
        dist = math.hypot(sx - out[0], sy - out[1])
        if sr < dist < sr + PATH_MAX:
            k = (dist - sr) / dist
            ends.append((out[0] + (sx - out[0]) * k, out[1] + (sy - out[1]) * k))
        ends.sort(key=lambda e: math.hypot(e[0] - out[0], e[1] - out[1]))
        others = mine.copy()
        others[yard] = False
        line = None
        for ex, ey in ends:
            # (never back across the house)
            lu, lv = f.local(ex, ey)
            if PATH_OUT + math.hypot(ex - out[0], ey - out[1]) > PATH_MAX or lv > -hy:
                skipped["far"] += 1
                continue
            line = [door, out, (ex, ey)]
            # (its cells: never over another building, garden, yard or the water)
            pj, pi = [], []
            for (ax, ay), (bx, by) in zip(line, line[1:]):
                n = max(2, int(math.hypot(bx - ax, by - ay) / 4))
                for t in np.linspace(0, 1, n):
                    pj.append(int(round((ay + (by - ay) * t) / cell)))
                    pi.append(int(round((ax + (bx - ax) * t) / cell)))
            pj = np.clip(pj, 0, H - 1)
            pi = np.clip(pi, 0, W - 1)
            on_road = road_px[pj, pi] < ROAD_EDGE + 8
            if ((taken[pj, pi] & ~own[pj, pi]) | mask[pj, pi] | others[pj, pi] |
                    (fin["water"][pj, pi]))[~on_road].any():
                skipped["blocked"] += 1
                line = None
                continue
            mine[pj[~on_road], pi[~on_road]] = True
            break
        if line is not None:
            paths.append((line, path_kind))

    # The decal: the patches and the paths painted in one image
    decals = []
    boxes = [np.array(line) for line, _ in paths] + \
        [np.array([f.at(u0, v0), f.at(u1, v1), f.at(u0, v1), f.at(u1, v0)])
         for f, u0, u1, v0, v1 in patches]
    if n_decals > 0 and boxes:
        pts = np.concatenate(boxes)
        lo, hi = pts.min(0), pts.max(0)
        side = float((hi - lo).max() + 2 * DECAL_MARGIN)
        x0, y0 = lo - DECAL_MARGIN + ((hi - lo) - (hi - lo).max()) / 2
        res = min(DECAL_TEXELS, int(math.ceil(side / 2)))
        texel = side / res
        rgb = np.zeros((res, res, 3), np.float32)
        alpha = np.zeros((res, res), bool)
        noise = rng.uniform(-1, 1, (res, res)).astype(np.float32)

        def window(points, reach):
            """The texels' (rows, cols) slices around points, their map coordinates"""
            p = np.array(points)
            c0 = max(0, int((p[:, 0].min() - reach - x0) / texel))
            c1 = min(res, int((p[:, 0].max() + reach - x0) / texel) + 2)
            r0 = max(0, int((p[:, 1].min() - reach - y0) / texel))
            r1 = min(res, int((p[:, 1].max() + reach - y0) / texel) + 2)
            X, Y = np.meshgrid(x0 + (np.arange(c0, c1) + 0.5) * texel,
                               y0 + (np.arange(r0, r1) + 0.5) * texel)
            return (slice(r0, r1), slice(c0, c1)), X, Y

        for f, u0, u1, v0, v1 in patches:
            sl, X, Y = window([f.at(u0, v0), f.at(u1, v1), f.at(u0, v1), f.at(u1, v0)], 2)
            lu, lv = f.local(X, Y)
            inside = (lu >= u0) & (lu <= u1) & (lv >= v0) & (lv <= v1)
            rows_u = (u1 - u0) >= (v1 - v0)
            across = (lv - v0) if rows_u else (lu - u0)
            on_row = np.abs(np.mod(across, PATCH_ROW) - PATCH_ROW / 2) < PATCH_ROW * 0.3
            colour = np.where(on_row[..., None], np.array(SOIL, np.float32),
                              np.array(FURROW, np.float32))
            colour *= (1 + 0.05 * noise[sl])[..., None]
            rgb[sl][inside] = colour[inside]
            alpha[sl] |= inside
        for line, path_kind in paths:
            sl, X, Y = window(line, PATH_WIDTH)
            rd = ndimage.map_coordinates(road_f, [Y / cell, X / cell], order=1) * cell
            best = np.full(X.shape, 1e9, np.float32)
            s_at = np.zeros(X.shape, np.float32)
            s0 = 0.0
            for (ax, ay), (bx, by) in zip(line, line[1:]):
                dx, dy = bx - ax, by - ay
                seg = math.hypot(dx, dy) or 1.0
                t = np.clip(((X - ax) * dx + (Y - ay) * dy) / seg ** 2, 0, 1)
                d = np.hypot(X - (ax + dx * t), Y - (ay + dy * t))
                closer = d < best
                best = np.where(closer, d, best)
                s_at = np.where(closer, s0 + t * seg, s_at)
                s0 += seg
            inside = (best < PATH_WIDTH / 2) & (rd > ROAD_EDGE)
            if path_kind == 0:
                # (flagstones: a stone across the path every period, grass between)
                stone = np.mod(s_at, STONE_PX[1]) < STONE_PX[0]
                inside &= stone & (best < PATH_WIDTH / 2 - 1)
                edge = (np.mod(s_at, STONE_PX[1]) < 1.5) | (best > PATH_WIDTH / 2 - 3)
                colour = np.where(edge[..., None], np.array(STONE_DARK, np.float32),
                                  np.array(STONE, np.float32))
            else:
                edge = best > PATH_WIDTH / 2 - 2
                colour = np.where(edge[..., None], np.array(GRAVEL_DARK, np.float32),
                                  np.array(GRAVEL, np.float32))
            colour *= (1 + 0.07 * noise[sl])[..., None]
            rgb[sl][inside] = colour[inside]
            alpha[sl] |= inside
        img = np.dstack([np.clip(np.round(rgb), 0, 255),
                         np.where(alpha, 255, 0)]).astype(np.uint8)
        decals.append((Image.fromarray(img), int(round(x0)), int(round(y0)),
                       int(round(side))))
        print("gardens' decal: %d px a side, %d texels (%.1f px a texel)" % (
            side, res, texel))
    print("gardens: %d of %d houses (%s), %d paths (tries too long %d, blocked %d)" % (
        gardens, len(houses), ", ".join("%s %d" % kv for kv in counts.items()),
        len(paths), skipped["far"], skipped["blocked"]))
    return props, decals, mine
