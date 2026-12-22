"""
The city's waterfront: along its quays (quays.py: the walls, fin["quay"]; the ground
within QUAY_FLAT cells of the water by a wall, at the quay's top, fin["promenade"]),

- a paved promenade instead of the strip of grass between the buildings and the wall:
  painted on the city's street decal (city_streets.py: its texels still transparent
  only, the streets and sidewalks kept; `bare`, no wild grass on it), large stone slabs
  in a running bond (SLAB), a lighter coping along the wall's edge (COPING px), carried
  on round the buildings to the streets' sidewalks (fin["promenade_reach"]: QUAY_PAVE
  cells from the water at most, only the paving joined to the wall's edge without
  crossing a street: the lots behind a street stay as they were); no street laid
  (check_streets.py: no carriageway nearer the water);
- its furniture, on the promenade only, off the roads (ROAD_CLEAR px), the buildings
  (BUILT_CLEAR px round their footprint) and every prop standing there (the small
  things under it and on the paving removed: LOOSE): street
  lamps (`lamppost`, the city's) every LAMP_STEP px or so, LAMP_IN px inland of the
  wall, benches facing the water (`streetprop` BENCH, the streets' own) between them,
  BENCH_IN px inland, some left out (BENCH_SKIP); the bollards (along the sea) and the
  railings (along the rivers) are the quays' own;
- a rubble breakwater at the foot of the walls facing the open sea (a wall point whose
  rays toward the sea, OPEN_RAYS within OPEN_SPREAD degrees of its normal, run FETCH px
  over water at least OPEN_MIN of them: not the sheltered bay, the river's mouth nor a
  canal): granite blocks (`breakwater`, its model going under the water's surface),
  BLOCKS_PER a wall point, BLOCK_OUT px out of the wall's point (the first offset whose
  facet lies all in the water: the block stands on the water's surface, never on the
  quay's top), scaled and turned at random.

Its own random numbers (local_random.py, SEED + 2067): every other prop stays where it
was. island1_map.py's export calls it right after lay_quays.
"""

import math

import numpy as np
from PIL import Image
from scipy import ndimage

from local_random import local_uniform

#: The paving: its slabs (px, a running bond along x), the coping's width along the
#: wall's edge (px)
SLAB = (24, 16)
COPING = 6.0
#: The colours: the slabs, their joints, the coping
STONE = (190, 182, 166)
STONE_JOINT = (160, 152, 138)
STONE_COPING = (222, 218, 206)
#: The furniture: px inland of the wall's points, px between two of a kind, the share
#: of the benches' places left empty, px off the roads, px clear round them and round
#: the buildings' footprints
LAMP_IN = 40.0
LAMP_STEP = 170.0
BENCH_IN = 24.0
BENCH_STEP = 85.0
BENCH_SKIP = 0.3
ROAD_CLEAR = 44.0
LAMP_R = 10.0
BENCH_R = 12.0
BUILT_CLEAR = 12.0
#: `streetprop`'s bench (city_streets.STREET_PROPS), the lamps' scale
BENCH = 1
LAMP_SCALE = 100
#: The open sea: rays cast from a wall point, their spread about its normal (degrees),
#: their length and step (px), the share of them reaching it
OPEN_RAYS = 13
OPEN_SPREAD = 60.0
FETCH = 2400.0
FETCH_STEP = 32.0
OPEN_MIN = 0.75
#: The breakwater's blocks: per wall point, px out of it (tried in turn), px along it
#: (jitter), their scale (%), px between two
BLOCKS_PER = 2
BLOCK_OUT = (9.0, 11.0, 13.0, 15.0, 17.0)
BLOCK_ALONG = 7.0
BLOCK_SCALE = (80, 125)
BLOCK_GAP = 8.0
#: The props the furniture and the paving may cover (removed under them)
LOOSE = {"grass", "flowers", "pebbles", "fern", "bush", "reeds", "butterflies",
         "deadwood"}


def lay_promenade(fin, props, prop_types, cell, footprints, scale_k, seed):
    """The waterfront: the promenade painted on the street decal (fin["street_decals"]
    changed), its lamps and benches, the breakwater's blocks. `footprints`: the
    buildings' half extents (model units), `scale_k`: the props drawn this much
    bigger. Returns the props (the small things on the paving removed, the furniture
    and blocks added)"""
    prom = fin.get("promenade")
    quay = fin.get("quay")
    if prom is None or quay is None or not quay.any():
        return props
    rows, cols = prom.shape
    water = fin["water"] & ~fin["frozen"] & ~fin["lava"]
    hard = fin["road"] | fin["bridge"]
    # (px from the water's points: the waterline about 0.9 cell from them by a wall)
    dist = ndimage.distance_transform_edt(~water)

    # --- The paving, on the street decal's transparent texels
    painted = 0
    texel_px = 0
    paved_cells = prom.copy()
    reach_cells = fin.get("promenade_reach", prom)
    decals = []
    # (sa pierre, texel par texel : city_sidewalks.py la relève en trottoir)
    fin["promenade_paint"] = []
    for img, x0, y0, size in fin.get("street_decals", []):
        rgba = np.array(img.convert("RGBA"))
        res_y, res_x = rgba.shape[:2]
        texel = size / res_x
        # (the promenade's box only)
        jj, ii = np.nonzero(reach_cells)
        if not len(jj):
            decals.append((img, x0, y0, size))
            continue
        c0 = max(0, int(((ii.min() - 2) * cell - x0) / texel))
        c1 = min(res_x, int(((ii.max() + 3) * cell - x0) / texel))
        r0 = max(0, int(((jj.min() - 2) * cell - y0) / texel))
        r1 = min(res_y, int(((jj.max() + 3) * cell - y0) / texel))
        if c0 >= c1 or r0 >= r1:
            decals.append((img, x0, y0, size))
            continue
        X, Y = np.meshgrid(x0 + (np.arange(c0, c1) + 0.5) * texel,
                           y0 + (np.arange(r0, r1) + 0.5) * texel)
        gi, gj = X / cell, Y / cell
        # (the promenade's cells, their edge smoothed; the waterline's distance)
        soft = ndimage.gaussian_filter(prom.astype(np.float32), 0.6)
        on = ndimage.map_coordinates(soft, [gj, gi], order=1) > 0.35
        d = ndimage.map_coordinates(dist.astype(np.float32), [gj, gi], order=1)
        on &= d >= 0.92
        # (no paint under a road's ribbon, the roads' cells)
        road_d = ndimage.distance_transform_edt(~hard).astype(np.float32)
        on &= ndimage.map_coordinates(road_d, [gj, gi], order=1) >= 1.2
        block = rgba[r0:r1, c0:c1]
        free = block[..., 3] == 0
        # (out to the streets' sidewalks and the buildings, QUAY_PAVE cells at most:
        # the paving joined to the wall's edge on the water's side of the streets)
        wide = ndimage.map_coordinates(
            ndimage.gaussian_filter(reach_cells.astype(np.float32), 0.6), [gj, gi],
            order=1) > 0.35
        wide &= (d >= 0.92) & \
            (ndimage.map_coordinates(road_d, [gj, gi], order=1) >= 1.2)
        on = (on | wide) & free
        lab, _ = ndimage.label(on)
        edge = np.unique(lab[on & (d < 1.6)])
        on &= np.isin(lab, edge[edge > 0])
        # (the slabs in a running bond, the coping by the wall)
        row = np.floor(Y / SLAB[1])
        u = np.mod(X + (row % 2) * SLAB[0] / 2, SLAB[0])
        v = np.mod(Y, SLAB[1])
        joint = (u < texel) | (v < texel)
        noise = local_uniform(seed, X / texel, Y / texel)[..., 0] * 2 - 1
        rgb = np.where(joint[..., None], np.array(STONE_JOINT, np.float32),
                       np.array(STONE, np.float32))
        by_wall = ndimage.map_coordinates(
            ndimage.binary_dilation(quay).astype(np.float32), [gj, gi], order=0) > 0.5
        coping = by_wall & (d < 0.92 + COPING / cell)
        rgb = np.where(coping[..., None], np.array(STONE_COPING, np.float32), rgb)
        rgb = rgb * (1 + 0.05 * noise)[..., None]
        block[on, :3] = np.clip(np.round(rgb[on]), 0, 255).astype(np.uint8)
        block[on, 3] = 255
        pj = np.clip(np.round(gj[on]).astype(int), 0, rows - 1)
        pi = np.clip(np.round(gi[on]).astype(int), 0, cols - 1)
        paved_cells[pj, pi] = True
        painted += int(on.sum())
        paint = np.zeros((res_y, res_x), bool)
        paint[r0:r1, c0:c1] = on
        fin["promenade_paint"].append((paint, x0, y0, size))
        decals.append((Image.fromarray(rgba), x0, y0, size))
        texel_px = texel
    fin["street_decals"] = decals

    # --- The furniture along the walls: their side's normal (toward the water)
    soft_w = ndimage.gaussian_filter(water.astype(float), 1.5)
    gy, gx = np.gradient(soft_w)
    sea = ndimage.binary_dilation(fin["sea"] & water, iterations=2)
    road_px = ndimage.distance_transform_edt(~hard) * cell
    # (the buildings by the quays: their footprints, px, BUILT_CLEAR round them kept
    # clear)
    rects = []
    for p in props:
        half = footprints.get(prop_types[p[0]])
        if half is not None:
            i = min(cols - 1, max(0, round(p[1] / cell)))
            j = min(rows - 1, max(0, round(p[2] / cell)))
            if reach_cells[max(0, j - 8):j + 9, max(0, i - 8):i + 9].any():
                k = scale_k * p[3] / 100
                rects.append((p[1], p[2], math.radians(p[4]), half[0] * k, half[1] * k))

    def built(x, y):
        """Whether a point is on a building's footprint (BUILT_CLEAR px round it)"""
        for cx, cy, r, hx, hy in rects:
            ox, wy = x - cx, -(y - cy)
            if abs(ox) > 400 or abs(wy) > 400:
                continue
            lx = math.cos(r) * ox + math.sin(r) * wy
            ly = -math.sin(r) * ox + math.cos(r) * wy
            if abs(lx) <= hx + BUILT_CLEAR and abs(ly) <= hy + BUILT_CLEAR:
                return True
        return False
    loose = {prop_types.index(t) for t in LOOSE if t in prop_types}
    near = {}
    for n, p in enumerate(props):
        near.setdefault((p[1] // 32, p[2] // 32), []).append(n)
    gone = set()
    # (the small things on the paving: its cells, painted or the promenade's)
    for n, p in enumerate(props):
        if p[0] in loose:
            i = min(cols - 1, max(0, round(p[1] / cell)))
            j = min(rows - 1, max(0, round(p[2] / cell)))
            if paved_cells[j, i]:
                gone.add(n)

    def clear(x, y, r):
        """Nothing but small things within r px (those taken away)"""
        hit = []
        for key in ((int(x) // 32 + a, int(y) // 32 + b) for a in (-1, 0, 1)
                    for b in (-1, 0, 1)):
            for n in near.get(key, ()):
                q = props[n]
                if n not in gone and math.hypot(q[1] - x, q[2] - y) < r:
                    if q[0] in loose:
                        hit.append(n)
                    else:
                        return None
        return hit

    t_lamp, t_bench = prop_types.index("lamppost"), prop_types.index("streetprop")
    t_block = prop_types.index("breakwater")
    out = []
    placed = {"lamps": [], "benches": [], "blocks": []}

    def normal(j, i):
        nx, ny = gx[j, i], gy[j, i]
        norm = math.hypot(nx, ny)
        return (nx / norm, ny / norm) if norm > 1e-6 else None

    points = [tuple(p) for p in np.argwhere(quay)]
    for kind, inland, step, r in (("lamps", LAMP_IN, LAMP_STEP, LAMP_R),
                                  ("benches", BENCH_IN, BENCH_STEP, BENCH_R)):
        for j, i in points:
            n_ = normal(j, i)
            if n_ is None:
                continue
            nx, ny = n_
            x, y = i * cell - nx * inland, j * cell - ny * inland
            ci, cj = int(round(x / cell)), int(round(y / cell))
            if not (0 <= ci < cols and 0 <= cj < rows) or not prom[cj, ci] or \
                    road_px[cj, ci] < ROAD_CLEAR or built(x, y):
                continue
            if any(math.hypot(x - a, y - b) < step for a, b in placed[kind]):
                continue
            if kind == "benches":
                if any(math.hypot(x - a, y - b) < 36 for a, b in placed["lamps"]):
                    continue
                if local_uniform(seed, i, j, 1)[..., 0] < BENCH_SKIP:
                    continue
            hit = clear(x, y, r)
            if hit is None or any(math.hypot(x - a, y - b) < r + 4
                                  for a, b, _ in out_points(out)):
                continue
            gone.update(hit)
            placed[kind].append((x, y))
            # (facing the water: the model's front, +y, turned toward it)
            rot = int(round(math.degrees(math.atan2(-nx, -ny)))) % 360
            if kind == "lamps":
                out.append([t_lamp, int(round(x)), int(round(y)), LAMP_SCALE, rot])
            else:
                s = 92 + int(local_uniform(seed, i, j, 2)[..., 0] * 16)
                out.append([t_bench, int(round(x)), int(round(y)), s, rot, BENCH])

    # --- The breakwater at the foot of the walls facing the open sea
    open_share = {}
    angles = np.radians(np.linspace(-OPEN_SPREAD, OPEN_SPREAD, OPEN_RAYS))
    steps = np.arange(FETCH_STEP, FETCH + 1, FETCH_STEP)
    for j, i in points:
        n_ = normal(j, i)
        if n_ is None or not sea[j, i]:
            continue
        a0 = math.atan2(n_[1], n_[0])
        ax = np.cos(a0 + angles)[:, None] * steps[None, :] + i * cell
        ay = np.sin(a0 + angles)[:, None] * steps[None, :] + j * cell
        ri = np.clip(np.round(ax / cell).astype(int), 0, cols - 1)
        rj = np.clip(np.round(ay / cell).astype(int), 0, rows - 1)
        reach = water[rj, ri].all(axis=1)
        open_share[(j, i)] = float(reach.mean())

    def wet_facet(x, y):
        """Whether the facet under (x, y) (island.ts heightAt: the cell cut along its
        diagonal) has all its points in the water: the block on its surface"""
        gx_, gy_ = x / cell, y / cell
        i0, j0 = int(math.floor(gx_)), int(math.floor(gy_))
        if not (0 <= i0 < cols - 1 and 0 <= j0 < rows - 1):
            return False
        fx, fy = gx_ - i0, gy_ - j0
        third = (i0 + 1, j0) if fx >= fy else (i0, j0 + 1)
        return all(water[b, a] for a, b in ((i0, j0), (i0 + 1, j0 + 1), third))

    n_open = 0
    for j, i in points:
        if open_share.get((j, i), 0.0) < OPEN_MIN:
            continue
        n_open += 1
        nx, ny = normal(j, i)
        tx, ty = -ny, nx
        for b in range(BLOCKS_PER):
            u = local_uniform(seed, i, j, 10 + b, n=4)
            along = (u[0] * 2 - 1) * BLOCK_ALONG + (b - (BLOCKS_PER - 1) / 2) * 8
            for out_px in BLOCK_OUT:
                x = i * cell + nx * out_px + tx * along
                y = j * cell + ny * out_px + ty * along
                if wet_facet(x, y):
                    break
            else:
                continue
            if any(math.hypot(x - a, y - b_) < BLOCK_GAP for a, b_ in placed["blocks"]):
                continue
            placed["blocks"].append((x, y))
            s = BLOCK_SCALE[0] + int(u[1] * (BLOCK_SCALE[1] - BLOCK_SCALE[0]))
            out.append([t_block, int(round(x)), int(round(y)), s, int(u[2] * 360) % 360])
    print("promenade: %d texels paved (%.0f px a texel), %d lamps, %d benches; "
          "breakwater: %d of %d sea wall points on the open sea, %d blocks; %d small "
          "things removed" % (
              painted, texel_px, len(placed["lamps"]),
              len(placed["benches"]), n_open, len(open_share), len(placed["blocks"]),
              len(gone)))
    return [p for n, p in enumerate(props) if n not in gone] + out


def out_points(out):
    """The furniture placed so far: [(x, y, type)]"""
    return [(p[1], p[2], p[0]) for p in out]
