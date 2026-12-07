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
- 2 or 3 half tunnels (`cliffgallery`, lay_half_tunnels) where a road runs along a
  cliff (the slope steep above it all along, the ground falling away below): the rock
  cut in an overhang over the road on the uphill side (its vault's segments,
  overlapping as the galleries'), open on the void by an arcade of stone pillars on a
  low wall, a head at each end (a masonry arch round the opening, a big pier), lamps
  under it lit at night. The kart drives under it; its rock face and its arcade stop
  it as walls (SOLID_VARIANTS, island.ts). Never near the avalanche galleries, Frost
  Peak's tunnel, the sites, the junctions, the trails; only plants and walls under it
  (removed).

island1_map.py's export calls lay_mountain_roads after the bridges (the other props
stay where they were): walls kept off the water, the bridges, the circuits, the race
sites, the junctions (another road beside) and the solid props already there; it
calls lay_half_tunnels after the Frost Peak tunnel (its own random numbers, SEED +
2053: every other prop, road and trail stays where it was).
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


# ---- The half tunnels: galleries cut in the cliff, open on the void ----

#: A half tunnel's length: ARCHES bays of ARCH px (the pillars' spacing: the model's
#: 24 units drawn x1.5), the most that fit; its vault's segments (VAULT_SECTION px)
#: one every VAULT_STEP px (overlapping, as the galleries'), a lamp on every
#: LAMP_EVERY-th
ARCH = 36
ARCHES = (6, 5, 4)
VAULT_SECTION = 36
VAULT_STEP = 12
LAMP_EVERY = 4
#: How many at most, px between two of their centres at least
HALF_TUNNELS = 3
HALF_GAP = 450
#: Along it (sampled every HALF_STEP px), the ground FAR_PROBE cells beyond the edges
#: (as far as its rock reaches): above the road's by HALF_RISE px on average on the
#: uphill side, under it by HALF_DROP px on the downhill side, at least half as much
#: at HALF_SHARE of its samples; the road's grade over it at most HALF_GRADE
HALF_STEP = 15
FAR_PROBE = (3.0, 4.0, 5.0)
HALF_RISE = 20
HALF_DROP = 18
HALF_SHARE = 0.75
HALF_GRADE = 0.31
#: px from its centreline to the avalanche galleries' segments and to Frost Peak
#: tunnel's portals and sections at least
HALF_CLEAR = {"gallery": 60, "tunnel": 300, "tunnelsection": 300}
#: The band it covers (px): uphill from the road's centreline (its rock), downhill
#: (its arcade), beyond its ends along the road
BAND = (78, 40, 8)
#: The props it may stand on (removed under it): the plants, the small things on the
#: ground, the walls it replaces
CLEARED = SOFT + ("pine", "snowpine", "oak", "birch", "deadtree", "rock", "boulder",
                  "mushroom", "cactus", "palm", "jungletree", "sakura", "woodland",
                  "parapet")
#: Its pieces (`cliffgallery`'s variants, hub-props.ts): a segment of its vault, a
#: lamp under it, a pillar and its arches, a head opening toward the model's +y or -y
VAULT, PILLAR, HEAD, LAMP, HEAD_BACK = 1, 2, 4, 8, 16
#: Each piece leaning with the road and set on its smoothed profile (island.ts
#: SLOPED_PROPS): its hue the variant's bits under SLOPE_SPAN, above them a code
#: times SLOPE_SPAN: the road's grade along the model's +y in hundredths (SLOPE_ZERO
#: for a level road) plus SLOPE_CODES times its lift over the ground at its centre in
#: tenths of px (LIFT_ZERO: none). The profile: the road's heights along it (every
#: 3 px) smoothed over PROFILE_SIGMA px, its bumps under a cell kept off the vault
#: (its segments meeting with no step)
SLOPE_SPAN = 32
SLOPE_ZERO = 64
SLOPE_CODES = 128
LIFT_ZERO = 32
PROFILE_SIGMA = 18
#: When fewer than HALF_TUNNELS found: a stretch kept off only by an avalanche
#: gallery tried again shortened (whole bays off its ends, at least min(ARCHES)), its
#: centreline FIT_CLEAR px from the gallery's segments' centres (their half length,
#: 18, the head's reach beyond its end and a gap)
FIT_CLEAR = 40


def _along(path, cell, r0, r1, d):
    """A road's points (its samples r0..r1 in the path, cells) at distances d (px)
    along it: x, y (cells), its unit tangent there (map)"""
    pts = path[r0:r1]
    arc = np.cumsum(np.concatenate([[0], np.hypot(*np.diff(pts, axis=0).T)])) * cell
    x, y = np.interp(d, arc, pts[:, 0]), np.interp(d, arc, pts[:, 1])
    dx = np.interp(d + 8, arc, pts[:, 0]) - np.interp(d - 8, arc, pts[:, 0])
    dy = np.interp(d + 8, arc, pts[:, 1]) - np.interp(d - 8, arc, pts[:, 1])
    n = np.maximum(np.hypot(dx, dy), 1e-6)
    return x, y, dx / n, dy / n


def _cliff(up, down):
    """A stretch along a cliff: the ground beyond the edges `up` above the road on
    the uphill side, `down` (negative) under it on the downhill side (px, sampled
    along it)"""
    return up.mean() > HALF_RISE and down.mean() < -HALF_DROP and \
        (up > HALF_RISE / 2).mean() >= HALF_SHARE and \
        (down < -HALF_DROP / 2).mean() >= HALF_SHARE


def lay_half_tunnels(fin, cell, prop_types, props, site_px, trails, road_half, seed):
    """2 or 3 half tunnels where a road runs along a cliff (the slope steep above it,
    the ground falling away below): the rock cut over the road on the uphill side, open
    on the void by an arcade of stone pillars, a head at each end, lamps under it lit
    at night (`cliffgallery`, hub-props.ts). The plants and walls under it removed
    (every other prop stays where it was). Returns props (its pieces added) and the
    half tunnels: their entrance (x, y, px), the road's way into them (degrees, map: 0
    east, 90 south) and their length (px)."""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    path = fin["road_path"]
    hard = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"] |
                                   fin.get("deck", False) | fin["circuit"] |
                                   fin.get("ring", False), iterations=2)
    sites = np.array(site_px, float).reshape(-1, 2)
    t_gallery = prop_types.index("cliffgallery")
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    keep_off = np.array([(p[1], p[2], HALF_CLEAR[prop_types[p[0]]]) for p in props
                         if prop_types[p[0]] in HALF_CLEAR], float).reshape(-1, 3)
    pxy = np.array([(p[1], p[2]) for p in props], float)
    trail_pts = np.concatenate([np.asarray(t, float) for t in trails]) if len(trails) \
        else np.zeros((0, 2))

    # The stretches along a cliff, the longest and steepest first
    cands = []
    stretches = {}
    for r0, r1 in _roads(path):
        pts = path[r0:r1]
        arc = np.cumsum(np.concatenate([[0], np.hypot(*np.diff(pts, axis=0).T)])) * cell
        if arc[-1] < ARCH * min(ARCHES) + 2 * SECTION:
            continue
        d = np.arange(SECTION, arc[-1] - SECTION, HALF_STEP)
        x, y, tx, ty = _along(path, cell, r0, r1, d)
        nx, ny = -ty, tx
        z = _sample(h, x, y)
        own = r0 + np.minimum(np.searchsorted(arc, d), len(arc) - 1)
        diff, free = {}, np.ones(len(d), bool)
        for s in (1, -1):
            ex, ey = x + s * nx * EDGE, y + s * ny * EDGE
            diff[s] = np.mean([_sample(h, x + s * nx * (EDGE + p), y + s * ny * (EDGE + p))
                               for p in FAR_PROBE], axis=0) - z
            ei = np.clip(np.round(ex).astype(int), 0, cols - 1)
            ej = np.clip(np.round(ey).astype(int), 0, rows - 1)
            # (off the water, the circuits and their rings, the junctions and the sites)
            other = (np.abs(fin["road_i"][ej, ei] - own) > JUNCTION) & \
                (fin["road_dist"][ej, ei] < road_half + 0.75)
            free &= ~hard[ej, ei] & ~other
            if len(sites):
                free &= np.min(np.hypot(ex[:, None] * cell - sites[:, 0],
                                        ey[:, None] * cell - sites[:, 1]),
                               axis=1) > SITE_CLEAR
        stretches[r0] = (d, z, diff, free)
        for bays in ARCHES:
            length = ARCH * bays
            span = int(math.ceil(length / HALF_STEP))
            for k in range(0, len(d) - span):
                win = slice(k, k + span + 1)
                if not free[win].all() or abs(z[k + span] - z[k]) > HALF_GRADE * length:
                    continue
                for s in (1, -1):
                    up, down = diff[s][win], diff[-s][win]
                    if _cliff(up, down):
                        score = (up.mean() - down.mean()) * bays
                        cands.append((score, r0, r1, d[k], s, length))
    cands.sort(key=lambda c: -c[0])

    def under(r0, r1, d0, length, s, xy):
        """Which points xy (px) the half tunnel from d0 along the road covers (its
        slope on side s)"""
        out = np.zeros(len(xy), bool)
        dd = np.arange(d0 - BAND[2], d0 + length + BAND[2] + 1, 6.0)
        x, y, tx, ty = _along(path, cell, r0, r1, dd)
        cx, cy = x * cell, y * cell
        if not len(xy):
            return out
        idx = np.nonzero((xy[:, 0] > cx.min() - BAND[0]) & (xy[:, 0] < cx.max() + BAND[0]) &
                         (xy[:, 1] > cy.min() - BAND[0]) & (xy[:, 1] < cy.max() + BAND[0]))[0]
        if not len(idx):
            return out
        k = np.hypot(xy[idx, 0, None] - cx, xy[idx, 1, None] - cy).argmin(axis=1)
        ox, oy = xy[idx, 0] - cx[k], xy[idx, 1] - cy[k]
        along = ox * tx[k] + oy * ty[k]
        # (uphill positive)
        across = s * (ox * -ty[k] + oy * tx[k])
        out[idx] = (np.abs(along) < 6) & (across < BAND[0]) & (across > -BAND[1])
        return out

    # The best ones, apart, off the galleries and the tunnel, only plants and walls
    # under them, no trail joining the road there
    def fits(r0, r1, d0, length, s, clear):
        """Its centre (px) if the half tunnel from d0 along the road (its slope on side
        s) stands apart from those chosen, `clear` px off the galleries and the tunnel
        (by type), only plants and walls under it, no trail joining the road there;
        else None"""
        x, y = _along(path, cell, r0, r1, np.arange(d0, d0 + length + 1, 6.0))[:2]
        cx, cy = float(x.mean()) * cell, float(y.mean()) * cell
        if any(math.hypot(cx - c[5], cy - c[6]) < HALF_GAP for c in chosen):
            return None
        if len(keep_off) and (np.hypot(x[:, None] * cell - keep_off[:, 0],
                                       y[:, None] * cell - keep_off[:, 1]) <
                              clear).any():
            return None
        if any(props[i][0] not in cleared
               for i in np.nonzero(under(r0, r1, d0, length, s, pxy))[0]):
            return None
        if under(r0, r1, d0, length, s, trail_pts).any():
            return None
        return cx, cy

    chosen = []
    for score, r0, r1, d0, s, length in cands:
        centre = fits(r0, r1, d0, length, s, keep_off[:, 2])
        if centre is None:
            continue
        chosen.append((r0, r1, d0, length, s, *centre))
        if len(chosen) == HALF_TUNNELS:
            break
    # (too few: a stretch kept off by a gallery only, shortened to stand clear of it,
    # still along the cliff all along; the longest, then the best, first)
    if len(chosen) < HALF_TUNNELS and len(keep_off):
        near = keep_off[:, 2].copy()
        near[keep_off[:, 2] == HALF_CLEAR["gallery"]] = FIT_CLEAR
        # (kept off by the galleries only: clear of the rest)
        far = np.where(keep_off[:, 2] == HALF_CLEAR["gallery"], 0, keep_off[:, 2])
        for score, r0, r1, d0, s, length in cands:
            if len(chosen) == HALF_TUNNELS:
                break
            if fits(r0, r1, d0, length, s, far) is None:
                continue
            d, z, diff, _ = stretches[r0]
            bays = int(round(length / ARCH))
            for nb in range(bays - 1, min(ARCHES) - 1, -1):
                best = None
                for j in range(bays - nb + 1):
                    a, b = d0 + j * ARCH, d0 + (j + nb) * ARCH
                    dd = np.arange(a, b + 1, HALF_STEP)
                    za = np.interp([a, b], d, z)
                    up = np.interp(dd, d, diff[s])
                    down = np.interp(dd, d, diff[-s])
                    if abs(za[1] - za[0]) > HALF_GRADE * (b - a) or not _cliff(up, down):
                        continue
                    centre = fits(r0, r1, a, b - a, s, near)
                    if centre is not None and (best is None or
                                               up.mean() - down.mean() > best[0]):
                        best = (up.mean() - down.mean(), a, b - a, centre)
                if best:
                    chosen.append((r0, r1, best[1], best[2], s, *best[3]))
                    break

    removed = np.zeros(len(props), bool)
    out = []
    entrances = []
    for r0, r1, d0, length, s, _, _ in chosen:
        removed |= under(r0, r1, d0, length, s, pxy)

        # (the road's profile along it, smoothed: its height and grade along the way)
        pd = np.arange(d0 - 4 * PROFILE_SIGMA, d0 + length + 4 * PROFILE_SIGMA + 1, 3.0)
        px_, py_ = _along(path, cell, r0, r1, pd)[:2]
        pz = ndimage.gaussian_filter1d(_sample(h, px_, py_), PROFILE_SIGMA / 3.0,
                                       mode="nearest")
        pg = np.gradient(pz, pd)

        def piece(dd, hue):
            x, y, tx, ty = _along(path, cell, r0, r1, np.array([dd]))
            # (the model's +x on the downhill side: the right of the road's way (map y
            # down), turned over when the slope is there; its +y back along the way)
            rot = int(round(math.degrees(math.atan2(-tx[0], -ty[0])) +
                            (180 if s > 0 else 0))) % 360
            mx, my = int(round(x[0] * cell)), int(round(y[0] * cell))
            # (the model's +y: map (-sin, -cos) of its rotation, along the way or back)
            way = -math.sin(math.radians(rot)) * tx[0] - math.cos(math.radians(rot)) * ty[0]
            grade = int(round(100 * float(np.interp(dd, pd, pg)) * np.sign(way)))
            lift = int(round(10 * (float(np.interp(dd, pd, pz)) -
                                   float(_sample(h, mx / cell, my / cell)[0]))))
            code = min(max(grade + SLOPE_ZERO, 0), SLOPE_CODES - 1) + SLOPE_CODES * \
                min(max(lift + LIFT_ZERO, 0), 2 * LIFT_ZERO - 1)
            out.append([t_gallery, mx, my, 100, rot, hue + SLOPE_SPAN * code])
            return x[0] * cell, y[0] * cell, math.degrees(math.atan2(ty[0], tx[0]))

        # The vault's segments, overlapping, a lamp under some
        m = int(round((length - VAULT_SECTION) / VAULT_STEP)) + 1
        first = int(rng.integers(0, LAMP_EVERY))
        for k, dd in enumerate(np.linspace(d0 + VAULT_SECTION / 2,
                                           d0 + length - VAULT_SECTION / 2, m)):
            piece(dd, VAULT | (LAMP if (k - first) % LAMP_EVERY == 0 else 0))
        # The pillars between its bays, its heads at both ends (opening toward the
        # model's +y at its start unless turned over)
        for k in range(1, int(round(length / ARCH))):
            piece(d0 + k * ARCH, PILLAR)
        x, y, way = piece(d0, HEAD if s < 0 else HEAD_BACK)
        piece(d0 + length, HEAD_BACK if s < 0 else HEAD)
        entrances.append((int(round(x)), int(round(y)), int(round(way)) % 360, length))
    kept = [p for p, r in zip(props, removed) if not r]
    print("half tunnels: %d (%s), %d pieces, %d props removed" % (
        len(entrances), ", ".join("(%d, %d) heading %d, %d px" % e for e in entrances),
        len(out), int(removed.sum())))
    return kept + out, entrances
