"""
The city's quays: where the city (its biome, its streets and sidewalks) meets the
water (the sea, the rivers, the canals), the bank no longer slopes gently into it as in
the countryside (shape_banks: the land's first ring a few px above the water, the cut
halfway to the water point: a soft beach): a quay, its edge QUAY_LIP_MIN to QUAY_LIP px
over the water's surface, a near vertical wall down to the water, grey concrete.

- The relief: every land point within QUAY_REACH cells of the water in the city raised
  (never lowered) to the quay's top: QUAY_OVER px over the nearest street beyond the
  promenade (smoothed along the quay over CREST_SMOOTH cells), but at least
  QUAY_LIP_MIN and at most QUAY_LIP px over its nearest water's surface (the highest
  one next to the first ring); flat over QUAY_FLAT cells (the promenade, promenade.py),
  falling QUAY_FALL px per cell beyond back to the ground (the city's ground is only
  0 to 5 px above the water: no levee between the street and the water where the
  street is QUAY_LIP_MIN - QUAY_OVER px over it or more; where it is lower, along most
  of the river whose surface steps down beside flat lots, the quay stays QUAY_LIP_MIN
  over the water, a low levee: the export prints how many such points).
  fin["promenade"]: the ground paved by promenade.py (QUAY_FLAT cells from the water
  by a wall, the buildings' lots included), fin["promenade_reach"]: as far as its
  paving may go (QUAY_PAVE cells).
  Faded out over ROAD_BLEND cells toward the roads and bridges (their profiles and
  decks kept: no step at a bridge's abutment, the bridge still resting on the quay)
  and URBAN_BLEND cells toward the countryside (its banks kept). Left alone: the
  roads, bridges, water, lava, the circuits laid into the island (CIRCUIT_KEEP cells
  round them: Neon Harbour's own quays), the tunnel's cut (fin["keep"]), the big
  solid props' footprints (their ground as laid) and the discs `keep_off` (Neon
  Harbour's container port: its quay's sections on the waterline).
- The wall: the quay's first ring (its points next to the water, diagonals included,
  at least WALL_MIN px over it) recorded in fin["quay"]; island1_map.py's shore field
  puts them right on the waterline (quay_shore: SHORE_LAND, their water neighbours at
  least SHORE_WATER), so the engine cuts the shore's facets next to the land point
  (hub-shore.ts cutShare: its margin, ~2 px): the land part drops from the quay to the
  water over a couple of px, a wall. The engine draws the steep cut of a city facet
  as rock (chunks.ts: no `hubBank` on the city's banks; the city's rock is concrete
  grey, hub-ground.ts).
- The furniture, on the quay's edge (WALL_IN px inland of its first ring, facing
  along it), off the roads (ROAD_CLEAR px) and every prop
  standing there (the plants and small things under them removed): mooring bollards
  along the sea (`portprop` BOLLARD, Neon Harbour's own) every BOLLARD_STEP px or so,
  a low stone railing along the rivers and canals (`parapet` 0, the mountain roads'
  low wall, SECTION px a section) in runs broken by gaps (GAP_SHARE, drawn by place:
  local_random.py).

check_island.py: no water wall (the water is lower than the quays), no spike (a wall
of QUAY_LIP px at most). island1_map.py's export calls lay_quays after the signposts,
then lay_promenade (promenade.py: the promenade, its lamps and benches, the breakwater),
before the steps are rounded off (the water's banks are never rounded) and the footings
laid: every road, bridge, trail, site and other prop stays where it was; its own random
numbers (SEED + 2065).
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_uniform

#: The quay's edge over the water's surface (px): at most QUAY_LIP, at least
#: QUAY_LIP_MIN, and at most QUAY_OVER over the street beside it (its nearest street
#: beyond the promenade, its height smoothed along the quay over CREST_SMOOTH cells)
#: where the water allows: no levee between the street and the water
QUAY_LIP = 8.0
QUAY_LIP_MIN = 5.0
QUAY_OVER = 2.0
CREST_SMOOTH = 2.0
#: Its reach inland (cells), flat over (cells: the promenade, promenade.py), then
#: falling (px per cell) back to the ground
QUAY_REACH = 7
QUAY_FLAT = 4.0
QUAY_FALL = 2.5
#: The promenade's paving reaching this far (cells) from the water at most, on the
#: water's side of the streets (promenade.py)
QUAY_PAVE = 10.0
#: Faded out over this many cells toward the roads / bridges, toward the countryside
ROAD_BLEND = 3.0
URBAN_BLEND = 3.0
#: cells round the circuits laid into the island left alone
CIRCUIT_KEEP = 4
#: A first ring point at least this over the water (px) is a wall (fin["quay"]; a
#: hair under QUAY_LIP_MIN: its rounding)
WALL_MIN = 4.9
#: The shore field (island1_map.py shore_field, Int8) on a wall's point and its water
#: neighbours (the cut ~0.9 of the way to the land point: hub-shore.ts's margin)
SHORE_LAND = -4
SHORE_WATER = 48
#: The furniture: px inland of the wall's points; off the roads (px); bollards' step
#: (px), scale; the railing's sections (px: 20 model units at scale 100), the share of
#: gaps
WALL_IN = 5.0
ROAD_CLEAR = 44.0
BOLLARD_STEP = 88.0
BOLLARD_SCALE = 115
SECTION = 30.0
GAP_SHARE = 0.22
#: Neon Harbour's bollard (portprop's variant), the railing's (parapet's: low wall)
BOLLARD = 8
RAILING = 0
#: The props the furniture may stand on (removed under it)
LOOSE = {"grass", "flowers", "pebbles", "fern", "bush", "reeds", "butterflies",
         "birds", "deadwood"}


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def lay_quays(fin, names, props, prop_types, cell, footprint, footprints, scale_k,
              keep_off, seed):
    """The city's quays: its banks raised into walls (fin["h"] changed, fin["quay"]: the
    walls' points), bollards and railings on them. `footprint(x, y, rot, hx, hy,
    margin)`: the cells under a footprint; `footprints`: the buildings' half extents
    (model units), `scale_k`: the props drawn this much bigger; `keep_off`: [(x, y, r)]
    px discs left alone. Returns the props (the small things under the furniture
    removed, the furniture added)"""
    h = fin["h"]
    rows, cols = h.shape
    city = names.index("city")
    water = fin["water"] & ~fin["frozen"] & ~fin["lava"]
    hard = fin["road"] | fin["bridge"]
    urban = (fin["biome"] == city) | fin.get("street_cells", False)
    urban &= ~fin["sea"]

    # Left alone
    fixed = water | hard | fin["lava"] | fin["sea"]
    fixed |= ndimage.binary_dilation(fin["circuit"], iterations=CIRCUIT_KEEP)
    if "keep" in fin:
        fixed |= fin["keep"]
    J, I = np.mgrid[0:rows, 0:cols]
    for x, y, r in keep_off:
        fixed |= np.hypot(I * cell - x, J * cell - y) < r
    # (the ground kept but the buildings' footprints: the promenade's)
    kept = fixed.copy()
    feet = []
    for p in props:
        half = footprints.get(prop_types[p[0]])
        if half is not None:
            k = scale_k * p[3] / 100
            jj, ii = footprint(p[1], p[2], p[4], half[0] * k, half[1] * k, cell)
            fixed[jj, ii] = True
            feet.append((jj, ii))

    # The quay's heights: the nearest water's surface + QUAY_LIP, flat, falling
    dist, (iy, ix) = ndimage.distance_transform_edt(~water, return_indices=True)
    band = ~fixed & (dist <= QUAY_REACH) & ndimage.binary_dilation(urban)
    if not band.any():
        fin["quay"] = np.zeros_like(water)
        return props
    # (the nearest water's surface, the highest next to the first ring: a river's
    # surface steps down along it)
    top = np.maximum(h[iy, ix], ndimage.grey_dilation(np.where(water, h, -1e9), size=3))
    # (the quay's top: QUAY_OVER over its nearest street beyond the promenade, smoothed
    # along it, between QUAY_LIP_MIN and QUAY_LIP over the water)
    streets = fin.get("street_cells")
    if streets is None or not np.any(streets):
        streets = urban
    ref_cells = streets & ~water & ~hard & (dist > QUAY_FLAT + 0.5)
    if ref_cells.any():
        _, (ry, rx) = ndimage.distance_transform_edt(~ref_cells, return_indices=True)
        ref = h[ry, rx]
    else:
        ref = top + QUAY_LIP - QUAY_OVER
    near = (dist <= QUAY_REACH) & ~water
    k = ndimage.gaussian_filter(near.astype(float), CREST_SMOOTH)
    smooth = ndimage.gaussian_filter(np.where(near, ref, 0.0), CREST_SMOOTH) / \
        np.maximum(k, 1e-6)
    crest = np.clip(np.where(near, smooth, ref) + QUAY_OVER, top + QUAY_LIP_MIN,
                    top + QUAY_LIP)
    target = crest - QUAY_FALL * np.maximum(dist - QUAY_FLAT, 0)
    weight = _smoothstep(0.5, ROAD_BLEND, ndimage.distance_transform_edt(~hard))
    # (the water counts as the city: the fade only toward the countryside's land)
    weight *= _smoothstep(0.0, URBAN_BLEND,
                          ndimage.distance_transform_edt(urban | fin["water"]))
    # (the buildings on the promenade: their footprint and its margin lifted whole to
    # the quay's top there, flat, the ground round them falling QUAY_FALL px per cell
    # from it: the promenade flat up to their walls, no pit round them)
    raised = h + weight * np.maximum(target - h, 0)
    plateau = np.full(h.shape, -1e9)
    lifted = 0
    reach = ndimage.binary_dilation(urban) & (dist <= QUAY_FLAT)
    for jj, ii in feet:
        if not len(jj) or kept[jj, ii].any():
            continue
        on = reach[jj, ii]
        if not on.any():
            continue
        level = float(raised[jj, ii][on].max())
        if level <= float(h[jj, ii].max()) + 0.05:
            continue
        plateau[jj, ii] = np.maximum(plateau[jj, ii], level)
        lifted += 1
    if lifted:
        fall = plateau.copy()
        for _ in range(int(math.ceil(QUAY_LIP / QUAY_FALL))):
            fall = np.maximum(fall, ndimage.grey_dilation(fall, size=3) - QUAY_FALL)
        target = np.maximum(target, fall)
        top_lift = np.where(plateau > -1e8, np.maximum(plateau - h, 0), 0)
    else:
        top_lift = np.zeros_like(h)
    raise_by = np.where(band & (top > -1e8), weight * np.maximum(target - h, 0), 0)
    raise_by = np.maximum(raise_by, top_lift)
    h += raise_by
    # The walls: the first ring well over its water
    low = ndimage.grey_erosion(np.where(water, h, 1e9), size=3)
    quay = band & (dist <= 1.5) & (h - low >= WALL_MIN)
    fin["quay"] = quay
    # The promenade along the walls (promenade.py): the city's dry ground within
    # QUAY_FLAT cells of the water by a wall, off the roads, the circuits, the port and
    # the kept ground (the buildings' lots included: paved round them), the quay's top
    # there (its heights flat but under the buildings and on the higher ground)
    by_wall = ndimage.binary_dilation(quay, iterations=int(QUAY_PAVE) + 1)
    paved = urban & ~water & ~hard & ~fin["lava"] & by_wall & ~kept & (weight > 0.5)
    promenade = paved & (dist <= QUAY_FLAT)
    fin["promenade"] = promenade
    fin["promenade_reach"] = paved & (dist <= QUAY_PAVE)
    fin["quay_top"] = np.where(promenade | quay, crest, np.nan)
    # (the quays along the rivers and canals: their top over the street beside them, the
    # water under it, px)
    river = quay & ~ndimage.binary_dilation(fin["sea"] & water, iterations=2)
    if river.any():
        over = (h - ref)[river]
        lip = (h - low)[river]
        was = (top + QUAY_LIP - ref)[river]
        print("quays: along the rivers %d wall points, their top over the street "
              "beside: median %.1f px (%.1f at QUAY_LIP), over %.0f px at %d (the "
              "street lower than the water + %.0f px; max %.1f px), the water under "
              "it %.1f px at least" % (
                  int(river.sum()), float(np.median(over)), float(np.median(was)),
                  QUAY_OVER, int((over > QUAY_OVER + 0.05).sum()),
                  QUAY_LIP_MIN - QUAY_OVER, float(over.max()), float(lip.min())))

    # The furniture along the walls: their side's normal (toward the water)
    soft = ndimage.gaussian_filter(water.astype(float), 1.5)
    gy, gx = np.gradient(soft)
    sea_near = ndimage.binary_dilation(fin["sea"] & water, iterations=2)
    road_px = ndimage.distance_transform_edt(~hard) * cell
    gone = set()
    loose = {prop_types.index(t) for t in LOOSE if t in prop_types}
    near = {}
    for n, p in enumerate(props):
        near.setdefault((p[1] // 32, p[2] // 32), []).append(n)
    t_bollard, t_railing = prop_types.index("portprop"), prop_types.index("parapet")
    out = []
    counts = {"bollards": 0, "railings": 0}
    placed = {"bollards": [], "railings": []}
    for j, i in np.argwhere(quay):
        nx, ny = gx[j, i], gy[j, i]
        norm = math.hypot(nx, ny)
        if norm < 1e-6:
            continue
        nx, ny = nx / norm, ny / norm
        x, y = i * cell - nx * WALL_IN, j * cell - ny * WALL_IN
        if road_px[j, i] < ROAD_CLEAR:
            continue
        by_sea = sea_near[j, i]
        kind = "bollards" if by_sea else "railings"
        step = BOLLARD_STEP if by_sea else SECTION * 0.9
        if any(math.hypot(x - a, y - b) < step for a, b in placed[kind]):
            continue
        if not by_sea and local_uniform(seed, i // 3, j // 3)[..., 0] < GAP_SHARE:
            continue
        # (nothing but small things there)
        hit = []
        clear = True
        for key in ((int(x) // 32 + a, int(y) // 32 + b) for a in (-1, 0, 1)
                    for b in (-1, 0, 1)):
            for n in near.get(key, ()):
                q = props[n]
                if math.hypot(q[1] - x, q[2] - y) < (10 if by_sea else 18):
                    if q[0] in loose:
                        hit.append(n)
                    else:
                        clear = False
        if not clear:
            continue
        gone.update(hit)
        placed[kind].append((x, y))
        # (a bollard facing the water, a section along the wall: its length on its y)
        if by_sea:
            rot = int(round(math.degrees(math.atan2(-nx, -ny)))) % 360
            out.append([t_bollard, int(round(x)), int(round(y)), BOLLARD_SCALE, rot,
                        BOLLARD])
        else:
            rot = int(round(math.degrees(math.atan2(ny, -nx)))) % 360
            out.append([t_railing, int(round(x)), int(round(y)), 105, rot, RAILING])
        counts[kind] += 1
    print("quays: %d wall points (raised %d points, up to %.1f px; %d buildings on "
          "the promenade lifted with it), %d bollards, %d railing sections" % (
              int(quay.sum()), int((raise_by > 0.05).sum()), float(raise_by.max()),
              lifted, counts["bollards"], counts["railings"]))
    return [p for n, p in enumerate(props) if n not in gone] + out


def quay_shore(fin, v):
    """The shore field (Int8, island1_map.py shore_field) with the quays' walls on the
    waterline: their points SHORE_LAND, their water neighbours at least SHORE_WATER"""
    quay = fin.get("quay")
    if quay is None:
        return v
    water = fin["water"] | fin.get("deck", False)
    quay = quay & ~water
    v = np.where(quay, SHORE_LAND, v)
    wet = water & ndimage.binary_dilation(quay, structure=np.ones((3, 3), bool))
    return np.where(wet, np.maximum(v, SHORE_WATER), v)
