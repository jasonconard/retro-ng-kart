"""
Life on the island's coast, away from its roads, race sites and the harbour:

- lighthouses on the capes (land points with the sea all around, high if possible): a
  white and red tower, its lantern glowing at night (its beam turning, hub-props.ts),
  the keeper's cottage a little inland;
- fishing villages on the sheltered beaches (the bays: little sea around): huts on
  stilts along the waterline (each with its rowboat pulled up on the sand), facing the
  sea, one or two wooden piers running out over the water (a segment of planks on
  piles, repeated);
- wrecks run aground in the shallows off the beaches (a hull on its side, its masts
  broken).

island1_map.py's place_props calls place_coast_sites after the other sites: its own
random numbers (the other props stay where they were), the cells it takes marked in
`taken` (the plants and the small things keep out), the ground flattened under the
lighthouses and the cottages (fin["h"] changed). The piers and the wrecks stand on the
water (check_island.py's WET_OK).
"""

import math

import numpy as np
from scipy import ndimage

#: How many of each
LIGHTHOUSES = 4
VILLAGES = 4
WRECKS = 3
#: px: between two coast sites; from a road's centreline; from a race site; from the
#: harbour's site; from a circuit
APART = 3200
ROAD_CLEAR = {"lighthouse": 220, "village": 260, "wreck": 300}
SITE_CLEAR = 900
HARBOUR_CLEAR = 2600
CIRCUIT_CLEAR = 500
#: px between two lighthouses
LIGHT_APART = 6500
#: cells: the reach the sea is counted within around a point (a gaussian's sigma: a
#: cape has much sea around it, a bay little); the coast's share of points open enough
#: for a lighthouse (the most open), sheltered enough for a village (the least)
OPEN_SIGMA = 40
CAPE_SHARE = 0.12
BAY_SHARE = 0.45
#: The models' half extents (model units, as SOLID_PROPS in island.ts)
FOOTPRINTS = {"lighthouse": (9.5, 9.5), "cottage": (12, 10), "fishhut": (10, 9)}
#: The ground's height range (px) allowed under a lighthouse, a cottage, a hut
MAX_SLOPE = {"lighthouse": 70, "cottage": 50, "fishhut": 40}
#: A pier's segment: its length (model units, along its y)
PIER_SEGMENT = 20


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def place_coast_sites(fin, names, taken, prop_types, cell, sites, harbour, footprint,
                      scale_k, seed):
    """[type, x, y, scale, rot] for the lighthouses, the fishing villages and the wrecks
    (`sites`: the race sites, px; `harbour`: the harbour's site, px, or None;
    `footprint(x, y, rot, hx, hy, margin)`: the cells under a footprint; `scale_k`: the
    props drawn this much bigger)"""
    rng = np.random.default_rng(seed)
    biome = fin["biome"]
    h = fin["h"]
    H, W = biome.shape
    sea = fin["sea"]
    land = ~fin["water"]
    beach = biome == names.index("beach")
    yy, xx = np.mgrid[0:H, 0:W]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    # (cells: from the sea on land, from the land in the sea)
    d_sea = ndimage.distance_transform_edt(~sea)
    d_land = ndimage.distance_transform_edt(sea)
    # The seaward direction: down the signed distance, smoothed
    signed = ndimage.gaussian_filter(d_sea - d_land, 3.0)
    gy, gx = np.gradient(signed)
    norm = np.hypot(gx, gy) + 1e-9
    out_x, out_y = -gx / norm, -gy / norm
    openness = ndimage.gaussian_filter(sea.astype(np.float32), OPEN_SIGMA)
    coast_open = openness[land & (d_sea <= 5)]
    cape = float(np.quantile(coast_open, 1 - CAPE_SHARE))
    bay = float(np.quantile(coast_open, BAY_SHARE))
    d_road = fin["road_dist"] * cell
    d_circuit = ndimage.distance_transform_edt(~fin["circuit"]) * cell
    d_taken = ndimage.distance_transform_edt(~taken) * cell
    d_bridge = ndimage.distance_transform_edt(~fin["bridge"]) * cell
    d_site = np.full((H, W), np.inf)
    for sx, sy in np.asarray(sites, float):
        d_site = np.minimum(d_site, np.hypot(xx * cell - sx, yy * cell - sy))
    d_harbour = np.hypot(xx * cell - harbour[0], yy * cell - harbour[1]) \
        if harbour is not None else np.full((H, W), np.inf)
    rough = ndimage.maximum_filter(h, size=5) - ndimage.minimum_filter(h, size=5)
    base = (d_site > SITE_CLEAR) & (d_harbour > HARBOUR_CLEAR) & \
        (d_circuit > CIRCUIT_CLEAR) & (d_bridge > 400)
    placed = []  # (x, y) px of every site
    out = []

    def pick(score, ok, count, spread, apart=APART):
        """Up to `count` cells: the best scores (a little shuffled), APART from the
        sites before (`apart` from each other)"""
        js, is_ = np.nonzero(ok)
        s = score[js, is_] + rng.uniform(0, spread, len(js))
        found = []
        for k in np.argsort(-s):
            x, y = is_[k] * cell + 8.0, js[k] * cell + 8.0
            if all(math.hypot(x - px, y - py) >= APART for px, py in placed) and \
                    all(math.hypot(x - px, y - py) >= apart for px, py in found):
                placed.append((x, y))
                found.append((x, y))
                if len(found) >= count:
                    break
        return found

    def at(x, y):
        return min(H - 1, max(0, int(round(y / cell)))), \
            min(W - 1, max(0, int(round(x / cell))))

    def put(kind, x, y, rot, scale, flatten=False, wet=False):
        """A prop. A building: its cells on free land, fairly flat, the ground
        flattened under it (a ring around blending in), its cells taken. On the water
        (`wet`): its cell in the sea"""
        scale = int(scale)
        if kind in FOOTPRINTS:
            hx, hy = (v * scale_k * scale / 100 for v in FOOTPRINTS[kind])
            jj, ii = footprint(x, y, rot, hx, hy, cell * 0.5)
            if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
                return False
            core = h[jj, ii]
            if core.max() - core.min() > MAX_SLOPE[kind]:
                return False
            if flatten:
                target = float(np.median(core))
                rj, ri = footprint(x, y, rot, hx, hy, cell * 3)
                free = ~hard[rj, ri] & ~taken[rj, ri]
                h[rj[free], ri[free]] = h[rj[free], ri[free]] * 0.5 + target * 0.5
                h[jj, ii] = target
            taken[jj, ii] = True
        else:
            j, i = at(x, y)
            if wet:
                if not sea[j, i] or fin["bridge"][j, i]:
                    return False
            elif hard[j, i] or taken[j, i]:
                return False
            taken[j, i] = True
        out.append([prop_types.index(kind), int(x), int(y), scale, int(rot) % 360])
        return True

    def seaward(x, y):
        j, i = at(x, y)
        return float(out_x[j, i]), float(out_y[j, i])

    def lighthouse(x, y):
        """The tower facing the sea, the keeper's cottage inland, a few rocks"""
        nx, ny = seaward(x, y)
        if not put("lighthouse", x, y, facing(nx, ny), rng.uniform(100, 115), True):
            return False
        start = rng.uniform(-1, 1)
        for d in (95, 130, 170):
            for k in range(7):
                a = math.atan2(-ny, -nx) + (start + (k - 3) * 0.45)
                cx, cy = x + math.cos(a) * d, y + math.sin(a) * d
                if put("cottage", cx, cy, facing(nx, ny), rng.uniform(95, 110), True):
                    break
            else:
                continue
            break
        for _ in range(int(rng.integers(4, 8))):
            a = math.atan2(ny, nx) + rng.choice([-1, 1]) * rng.uniform(0.9, 2.0)
            d = rng.uniform(45, 110)
            put(["rock", "boulder"][rng.integers(2)], x + math.cos(a) * d,
                y + math.sin(a) * d, rng.uniform(0, 360), rng.uniform(60, 120))
        return True

    def pier(x, y, nx, ny, segments):
        """Segments from the first sea cell along (nx, ny), as far as the sea goes"""
        rot = facing(nx, ny)
        step = PIER_SEGMENT * scale_k
        d = 0.0
        while d < 6 * cell:
            j, i = at(x + nx * d, y + ny * d)
            if sea[j, i]:
                break
            d += 4
        else:
            return 0
        laid = 0
        for k in range(segments):
            t = d + (k + 0.5) * step
            if not put("pier", x + nx * t, y + ny * t, rot, 100, wet=True):
                break
            laid += 1
        return laid

    coast = land & (d_sea >= 1) & (d_sea <= 3)

    def snap(px, py, reach=4):
        """The free coast point (px) nearest (px, py), within `reach` cells, or None"""
        j, i = at(px, py)
        j0, j1 = max(0, j - reach), min(H, j + reach + 1)
        i0, i1 = max(0, i - reach), min(W, i + reach + 1)
        cj, ci = np.nonzero(coast[j0:j1, i0:i1] & ~taken[j0:j1, i0:i1])
        if len(cj) == 0:
            return None
        k = np.argmin(np.hypot(cj + j0 - j, ci + i0 - i))
        return (ci[k] + i0) * cell, (cj[k] + j0) * cell

    def village(x, y):
        """A pier in the middle (another one some way along), huts along the
        waterline on each side, facing the sea"""
        nx, ny = seaward(x, y)
        tx, ty = -ny, nx
        piers = [pier(x, y, nx, ny, int(rng.integers(5, 8)))]
        side = 1 if rng.uniform() < 0.5 else -1
        u2 = side * rng.uniform(260, 330)
        second = snap(x + tx * u2, y + ty * u2, 6)
        if second:
            piers.append(pier(*second, *seaward(*second), int(rng.integers(3, 5))))
        huts = 0
        for u in sorted(np.arange(-380, 381, 76) + rng.uniform(-12, 12, 11), key=abs):
            if abs(u) < 50 or abs(u - u2) < 50:
                continue
            spot = snap(x + tx * u, y + ty * u)
            if spot is None:
                continue
            hx, hy = spot
            mx, my = seaward(hx, hy)
            # (a little back from the water: the stilts on the sand)
            hx, hy = hx - mx * 6, hy - my * 6
            if put("fishhut", hx, hy, facing(mx, my) + rng.uniform(-12, 12),
                   rng.uniform(95, 115), True):
                huts += 1
        return huts, piers

    report = {"lighthouse": [], "village": [], "wreck": []}
    # --- Lighthouses: on the capes, high if possible
    ok = base & land & ~hard & (d_sea >= 2) & (d_sea <= 5) & \
        (d_road > ROAD_CLEAR["lighthouse"]) & (d_taken > 200) & (rough < 60) & \
        (openness >= cape)
    score = (openness - cape) * 8 + np.clip(h / 150, 0, 1) * 0.3
    for x, y in pick(score, ok, LIGHTHOUSES + 2, 0.1, LIGHT_APART):
        if len(report["lighthouse"]) < LIGHTHOUSES and lighthouse(x, y):
            report["lighthouse"].append((int(x), int(y)))
        else:
            placed.remove((x, y))
    # --- Fishing villages: on the sheltered beaches (open sea in front of them)
    ahead = np.ones((H, W), bool)
    for d in (4, 8, 12, 16):
        sj = np.clip(np.round(yy + out_y * d).astype(int), 0, H - 1)
        si = np.clip(np.round(xx + out_x * d).astype(int), 0, W - 1)
        ahead &= sea[sj, si]
    ok = base & land & ~hard & beach & (d_sea >= 1) & (d_sea <= 2.5) & ahead & \
        (d_road > ROAD_CLEAR["village"]) & (d_taken > 300) & (rough < 24) & \
        (openness <= bay)
    for x, y in pick(-openness, ok, VILLAGES + 2, 0.15):
        if len(report["village"]) >= VILLAGES:
            placed.remove((x, y))
            continue
        huts, piers = village(x, y)
        if huts >= 3:
            report["village"].append((int(x), int(y), huts, piers))
        else:
            placed.remove((x, y))
    # --- Wrecks: in the shallows off a beach
    near_beach = ndimage.binary_dilation(beach & land, iterations=6)
    ok = base & sea & near_beach & (d_land >= 1.5) & (d_land <= 3.5) & \
        (d_road > ROAD_CLEAR["wreck"]) & ~fin["bridge"]
    for x, y in pick(openness, ok, WRECKS, 0.4):
        nx, ny = seaward(x, y)
        rot = facing(-ny, nx) + rng.uniform(-35, 35)
        if put("wreck", x, y, rot, rng.uniform(110, 140), wet=True):
            report["wreck"].append((int(x), int(y)))

    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("coast sites: lighthouses %s, villages %s (x, y, huts, piers), wrecks %s (%s)" % (
        report["lighthouse"], report["village"], report["wreck"],
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return out
