"""
The mountain roads: where a road runs along a steep slope, its edges built up.

- parapets (`parapet`, hue 0): a stone wall with its bollard, a section of unit length
  along the road (stretched to fit by its scale), on the road's edge where the ground
  falls away beside it (the road's height minus the ground's 2 to 3 cells beyond its
  edge over DROP px);
- retaining walls (`parapet`, hue 1: taller, no bollard) on the uphill edge where the
  road is cut into the slope (the ground beyond rising over RISE px);
- the hairpins (the road turning back on itself over a short stretch): parapets on
  their outer edge whatever the slope (the bends marked);
- 2 or 3 avalanche galleries (`gallery`, a segment repeated along the road, centred
  on it) on the most exposed stretches high in the mountain (snow): a concrete roof
  on pillars on the downhill side, against the slope on the uphill side (its back
  wall). The kart drives under it; its two walls stop it (SOLID_PROPS, island.ts). A
  prop cannot lean with the road's slope: its segments overlap (one every
  GALLERY_STEP px), so the roof's steps between them stay within its slab's thickness
  on the steep stretches.

island1_map.py's export calls lay_mountain_roads after the bridges (the other props
stay where they were): walls kept off the water, the bridges, the circuits, the race
sites, the junctions (another road beside) and the solid props already there.
"""

import math

import numpy as np
from scipy import ndimage

#: A parapet's section along the road (map px: the model's 20 units drawn x1.5)
SECTION = 30
#: A gallery's segment along the road (map px: 24 units drawn x1.5); one laid every
#: GALLERY_STEP px (overlapping: the roof's steps on a slope a third as high)
GALLERY_SECTION = 36
GALLERY_STEP = 12
#: The walls' line: this many cells from the road's centreline (its edge: 1.75)
EDGE = 2.05
#: The ground compared with the road's: 2 to 3 cells beyond the edge
PROBE = (2.0, 3.0)
#: A drop beside the road (px) for a parapet, a rise for a retaining wall (the ground
#: there already eased toward the road's by its shoulder: a fraction of the slope's)
DROP = 14
RISE = 18
#: A run of walls at least this many sections long (gaps of one section filled)
MIN_RUN = 3
#: A section stretched (its scale) at most this much (inner and outer edges of bends)
STRETCH = (0.8, 1.3)
#: The hairpins: the road's heading turning by more than this (degrees) over this
#: stretch of road (px, centred on the section)
HAIRPIN = (115, 260)
#: The galleries: how many at most, their length (px), px between two of their centres
#: at least, their biomes (high mountain), their lowest height (px)
GALLERIES = 3
GALLERY_LEN = 180
GALLERY_GAP = 290
GALLERY_BIOMES = ("snow", "rock")
GALLERY_HEIGHT = 380
#: The edge's nearest road sample this many samples (half cells) from the section's:
#: another road there (a junction, no wall across it)
JUNCTION = 24
#: Nothing within this distance (px) of a race site's centre
SITE_CLEAR = 320
#: The solid props a wall keeps clear of (px from their centre)
PROP_CLEAR = 18
#: The props walls may stand beside (the small things, the plants on the ground)
SOFT = ("grass", "flowers", "fern", "pebbles", "deadwood", "bones", "birds",
        "butterflies", "fish", "crabs", "reed", "bush", "reeds", "lilypads")


def _sample(arr, x, y):
    """`arr` at points (cells) x, y: bilinear"""
    return ndimage.map_coordinates(arr, [np.atleast_1d(y), np.atleast_1d(x)], order=1,
                                   mode="nearest")


def _runs(mask, min_run):
    """`mask` with its one-section gaps filled, its runs shorter than min_run dropped"""
    m = mask.copy()
    m[1:-1] |= mask[:-2] & mask[2:]
    lab, n = ndimage.label(m)
    if not n:
        return m
    sizes = np.bincount(lab.ravel())
    return m & (sizes >= min_run)[lab] & (lab > 0)


def _roads(path):
    """The roads' sample ranges in the concatenated path (a jump: the next road)"""
    step = np.hypot(*np.diff(path, axis=0).T)
    cuts = np.nonzero(step > 2)[0] + 1
    bounds = np.concatenate([[0], cuts, [len(path)]])
    return [(bounds[k], bounds[k + 1]) for k in range(len(bounds) - 1)
            if bounds[k + 1] - bounds[k] > 4]


def lay_mountain_roads(fin, cell, names, prop_types, props, site_px, road_half, seed):
    """The walls and galleries along the mountain roads: props [type, x, y, scale,
    rot, hue]. `props`: the props already placed (kept clear of), `site_px`: the race
    sites' centres (map px)."""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    path = fin["road_path"]
    # Where no wall goes: water, lava, bridges, circuits (dilated a little)
    hard = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"] |
                                   fin.get("deck", False) | fin["circuit"], iterations=2)
    # The solid props already there (a cell grid)
    solid = np.zeros((rows, cols), bool)
    soft = {prop_types.index(t) for t in SOFT if t in prop_types}
    for p in props:
        if p[0] in soft:
            continue
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if 0 <= j < rows and 0 <= i < cols:
            solid[j, i] = True
    solid = ndimage.binary_dilation(solid, iterations=max(1, round(PROP_CLEAR / cell)))
    sites = np.array(site_px, float).reshape(-1, 2)
    snow = [names.index(b) for b in GALLERY_BIOMES if b in names]
    t_parapet, t_gallery = prop_types.index("parapet"), prop_types.index("gallery")

    out = []
    counts = {"parapet": 0, "retaining": 0, "hairpin": 0, "gallery": 0}
    galleries = []
    roads = []
    for r0, r1 in _roads(path):
        pts = path[r0:r1]
        step = np.concatenate([[0], np.hypot(*np.diff(pts, axis=0).T)])
        arc = np.cumsum(step) * cell
        if arc[-1] < SECTION * (MIN_RUN + 2):
            continue
        # The sections' centres along the road (a random phase: the runs' ends)
        start = SECTION / 2 + rng.uniform(0, SECTION / 2)
        d = np.arange(start, arc[-1] - SECTION / 2, SECTION)
        x = np.interp(d, arc, pts[:, 0])
        y = np.interp(d, arc, pts[:, 1])
        dx = np.interp(d + 8, arc, pts[:, 0]) - np.interp(d - 8, arc, pts[:, 0])
        dy = np.interp(d + 8, arc, pts[:, 1]) - np.interp(d - 8, arc, pts[:, 1])
        n = np.maximum(np.hypot(dx, dy), 1e-6)
        tx, ty = dx / n, dy / n
        # (the model's +x: the right of the road's way, map y down)
        nx, ny = -ty, tx
        z = _sample(h, x, y)
        # (the road's own samples there: another one nearest the edge is another road)
        own = r0 + np.minimum(np.searchsorted(arc, d), len(arc) - 1)
        heading = np.unwrap(np.arctan2(dy, dx))
        k_turn = max(1, int(round(HAIRPIN[1] / 2 / SECTION)))
        turn = np.zeros(len(d))
        turn[k_turn:-k_turn] = heading[2 * k_turn:] - heading[:-2 * k_turn]
        hairpin = np.abs(np.degrees(turn)) > HAIRPIN[0]
        sides = {}
        for s in (1, -1):
            ex, ey = x + s * nx * EDGE, y + s * ny * EDGE
            far = np.mean([_sample(h, x + s * nx * (EDGE + p), y + s * ny * (EDGE + p))
                           for p in PROBE], axis=0)
            diff = far - z
            ei = np.clip(np.round(ex).astype(int), 0, cols - 1)
            ej = np.clip(np.round(ey).astype(int), 0, rows - 1)
            # (the galleries: off the water, the circuits, the junctions (another road
            # beside) and the sites; the walls: off the solid props too)
            near = fin["road_i"][ej, ei]
            other = (np.abs(near - own) > JUNCTION) & \
                (fin["road_dist"][ej, ei] < road_half + 0.75)
            free = ~hard[ej, ei] & ~other
            if len(sites):
                free &= np.min(np.hypot(ex[:, None] * cell - sites[:, 0],
                                        ey[:, None] * cell - sites[:, 1]),
                               axis=1) > SITE_CLEAR
            ok = free & ~solid[ej, ei]
            # (the outer edge of a hairpin: turning right (heading up, map y down), the left)
            outer = hairpin & (np.sign(turn) == -s)
            sides[s] = {"ex": ex, "ey": ey, "diff": diff, "ok": ok, "free": free,
                        "drop": _runs(ok & ((diff < -DROP) | outer), MIN_RUN) & ok,
                        "rise": _runs(ok & (diff > RISE), MIN_RUN) & ok,
                        "outer": outer}
        roads.append({"d": d, "x": x, "y": y, "tx": tx, "ty": ty, "nx": nx, "ny": ny,
                      "z": z, "sides": sides, "arc": arc, "pts": pts,
                      "biome": fin["biome"][np.clip(np.round(y).astype(int), 0, rows - 1),
                                            np.clip(np.round(x).astype(int), 0, cols - 1)]})

    # The galleries: the most exposed stretches high in the snow (the slope above the
    # road on one side, the ground clear on both)
    span = int(round(GALLERY_LEN / SECTION))
    cands = []
    for ri, r in enumerate(roads):
        high = np.isin(r["biome"], snow) & (r["z"] > GALLERY_HEIGHT)
        both = r["sides"][1]["free"] & r["sides"][-1]["free"]
        for s in (1, -1):
            rise = np.maximum(r["sides"][s]["diff"], 0)
            good = high & both & (r["sides"][s]["diff"] > RISE * 0.6)
            for k in range(0, len(r["d"]) - span):
                # (exposed: the slope above, the ground falling away below)
                if good[k:k + span].all() and \
                        r["sides"][-s]["diff"][k:k + span].mean() < -DROP / 2:
                    score = rise[k:k + span].sum() - \
                        np.minimum(r["sides"][-s]["diff"][k:k + span], 0).sum()
                    cands.append((score, ri, k, s))
    cands.sort(reverse=True)
    for score, ri, k, s in cands:
        r = roads[ri]
        cx, cy = r["x"][k + span // 2] * cell, r["y"][k + span // 2] * cell
        if any(math.hypot(cx - gx, cy - gy) < GALLERY_GAP for _, _, _, _, gx, gy in galleries):
            continue
        galleries.append((ri, k, s, score, cx, cy))
        if len(galleries) == GALLERIES:
            break
    taken = [np.zeros(len(r["d"]), bool) for r in roads]
    for ri, k, s, _, _, _ in galleries:
        r = roads[ri]
        taken[ri][k:k + span] = True
        # The gallery's segments along the stretch, centred on the road, overlapping
        # (GALLERY_STEP); its pillars (the model's +x) on the downhill side
        d0, d1 = r["d"][k] - SECTION / 2, r["d"][k + span - 1] + SECTION / 2
        m = max(1, int(round((d1 - d0 - GALLERY_SECTION) / GALLERY_STEP)) + 1)
        for dd in np.linspace(d0 + GALLERY_SECTION / 2, d1 - GALLERY_SECTION / 2, m):
            gx = np.interp(dd, r["arc"], r["pts"][:, 0])
            gy = np.interp(dd, r["arc"], r["pts"][:, 1])
            ddx = np.interp(dd + 8, r["arc"], r["pts"][:, 0]) - \
                np.interp(dd - 8, r["arc"], r["pts"][:, 0])
            ddy = np.interp(dd + 8, r["arc"], r["pts"][:, 1]) - \
                np.interp(dd - 8, r["arc"], r["pts"][:, 1])
            rot = math.degrees(math.atan2(-ddx, -ddy)) + (180 if s > 0 else 0)
            out.append([t_gallery, int(round(gx * cell)), int(round(gy * cell)),
                        100, int(round(rot)) % 360])
            counts["gallery"] += 1

    # The walls: a section on each edge marked (not under a gallery)
    for ri, r in enumerate(roads):
        for s in (1, -1):
            side = r["sides"][s]
            drop, rise = side["drop"] & ~taken[ri], side["rise"] & ~taken[ri] & ~side["drop"]
            for k in np.nonzero(drop | rise)[0]:
                # (the edge's own length over the section: the bends' inner and outer)
                kk = [max(0, k - 1), min(len(r["d"]) - 1, k + 1)]
                edge = np.hypot(np.diff(side["ex"][kk]), np.diff(side["ey"][kk]))[0] * cell
                along = (r["d"][kk[1]] - r["d"][kk[0]]) or SECTION
                scale = np.clip(edge / along, *STRETCH)
                rot = math.degrees(math.atan2(-r["tx"][k], -r["ty"][k]))
                out.append([t_parapet, int(round(side["ex"][k] * cell)),
                            int(round(side["ey"][k] * cell)), int(round(100 * scale)),
                            int(round(rot)) % 360, 0 if drop[k] else 1])
                if rise[k]:
                    counts["retaining"] += 1
                elif side["diff"][k] < -DROP:
                    counts["parapet"] += 1
                else:
                    counts["hairpin"] += 1
    print("mountain roads: %d parapets, %d retaining walls, %d hairpin walls, "
          "%d galleries (%d segments: %s)" % (
              counts["parapet"], counts["retaining"], counts["hairpin"], len(galleries),
              counts["gallery"], ", ".join("(%d, %d)" % (g[4], g[5]) for g in galleries)))
    return out
