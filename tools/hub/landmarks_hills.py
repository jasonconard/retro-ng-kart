"""
The hills' landmarks: the last two points of interest of the countryside, away from
the sites (after the water mills and the ruined castle, landmarks_country.py).

- Stone watchtowers (`castle` 8: the castle's stones, hub-props.ts stoneLookout), up
  to TOWERS, alone on clear crests and promontories of the meadows, the forest's hills
  and the low mountain, seen from afar (landmarks): a round tower on its battered
  footing, its door facing the nearest road under a slit lit at night, a corbelled
  parapet and, on its top, a signal fire glowing at night. A crest: the highest point
  within CREST cells, rising RISE px above the lowest within LOW cells, below TOO_HIGH
  px, near enough a road to be seen from it, far from the ways, the water, the sites,
  the castle and each other. Its ground levelled under it and eased into the slope,
  the plants round it removed.
- A sakura temple, one, in the sakura hills (the cherry trees' biome), away from Dojo
  Sakura (and its former place) and Dédale Ninja's village: a small wooden shrine (Dojo
  Sakura's side hall, `dojohall` 2, small) on a low mound raised BUTTE px over the
  hillside (its top levelled flat, its sides eased into the slope), a torii (`dojohall`
  32) at the top of a flight of stone steps (`dojowall` 8, hub-props.ts templeSteps)
  climbing the mound's front toward the nearest road (the ground under them a ramp of
  their own slope), stone lanterns lit at night (`dojowall` 2) beside the shrine and at
  the steps' foot, cherry trees in bloom (`sakura`) round it. A dirt trail (trails.py's
  search, landmarks_country.trail_to) leads from the nearest road to the steps' foot,
  added last to the trails.

island1_map.py's export calls place_hill_landmarks after the dressed sites, before the
steps are rounded and the footings laid: every other site, road, trail and prop stays
where it was; its own random numbers (SEED + 2052), drawn at their places
(local_random.py: a crest come or gone elsewhere, a circuit laid into the island,
changes no other tower's nor the temple's).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from landmarks_country import (PLANTS, _clear_trail, _level, facing, to_map,
                               trail_to)
from local_random import local_rng, local_uniform
from neon_rooftop import splash_light
from trails import _resample

# ---- The stone watchtowers ----
#: Their biomes: the meadows, the forest's hills, the low mountain
TOWER_BIOMES = ("meadow", "forest", "rock", "taiga")
#: How many at most, px between two at least (and from the castle)
TOWERS = 3
TOWER_APART = 3500
#: Their scale (%), the castle's variant, their reach (model units: their footing)
TOWER_SCALE = (115, 130)
LOOKOUT = 8
TOWER_REACH = 8.6
#: A crest: the highest point within CREST cells, rising RISE px above the lowest
#: within LOW cells, below TOO_HIGH px
CREST = 41
LOW = 61
RISE = 40
TOO_HIGH = 900
#: px: the most the ground may vary under it (and a cell round it), levelled to its
#: centre and eased over TOWER_EASE cells
TOWER_FLAT = 40
TOWER_EASE = 3.0
#: px kept from the ways' edges, the water, a site's centre, a made thing; the nearest
#: road at most (seen from it)
TOWER_WAY = 160
TOWER_WATER = 200
TOWER_SITE = 1200
TOWER_MADE = 220
TOWER_ROAD_FAR = 3000
#: px round it cleared of plants (clear: seen from afar)
TOWER_CLEAR = 70

# ---- The sakura temple ----
#: Its biome; px from Dojo Sakura's and Dédale Ninja's sites at least
TEMPLE_BIOME = "sakura"
TEMPLE_SITE = 1400
#: The mound: its top's radius (px, levelled flat), raised BUTTE px above the steps'
#: foot; the steps' run (px) up its front, the mound's sides eased over the same
TOP = 88
BUTTE = 20
#: The steps (hub-props.ts TEMPLE_STEPS: half 5 wide, 24 long, rising 6 model units):
#: their scale (%) so that their 24 run RUN px (their slope: BUTTE / RUN = 6 / 24)
STEPS_LENGTH, STEPS_HALF = 24, 6.2
RUN = BUTTE * 4
STEPS_SCALE = int(round(RUN / (STEPS_LENGTH * 1.5) * 100))
#: The mound's sides, eased (cells)
MOUND_EASE = RUN / 16
#: px: the most the ground may vary over the mound and its steps
TEMPLE_FLAT = 30
#: px kept from the ways' edges, the water, a made thing; the nearest road: at least,
#: at most
TEMPLE_WAY = 260
TEMPLE_WATER = 260
TEMPLE_MADE = 240
TEMPLE_ROAD = (320, 1400)
#: The pieces (px in the temple's frame, its front +y toward the steps): (type,
#: variant, x, y, scale, turn degrees); the shrine at the back, the torii at the top of
#: the steps, stone lanterns beside the shrine's front and at the steps' foot
PIECES = [("dojohall", 2, 0, -30, 45, 0),
          ("dojohall", 32, 0, TOP - 10, 52, 0),
          ("dojowall", 2, -34, 6, 100, 0), ("dojowall", 2, 34, 6, 100, 0),
          ("dojowall", 2, -30, TOP + RUN + 14, 95, 0),
          ("dojowall", 2, 30, TOP + RUN + 14, 95, 0)]
#: The cherry trees round the mound: how many, their distance from the centre (px),
#: kept off the steps' side (degrees from the front), apart (px), their scale (%)
SAKURAS = 10
SAKURA_RING = (64, 150)
SAKURA_FRONT = 38
SAKURA_APART = 44
SAKURA_SCALE = (95, 135)
#: px: the shrine's footprint kept clear of the trees (half extents in its frame)
SHRINE_HALF = (62, 30)
#: The trail: from beyond the steps' foot (px past it) to the foot itself
TRAIL_OUT = 26
TRAIL_IN = 2


def place_hill_landmarks(fin, names, props, prop_types, cell, sites, trails, scale_k,
                         seed):
    """The stone watchtowers and the sakura temple (see above). `sites`: [(name, (x,
    y))] px; `trails`: px polylines (the temple's appended last); `scale_k`: the props
    drawn this much bigger. fin["h"] levelled under them. Returns the props (the plants
    under the new ones removed, the new ones added) and the trails"""
    h = fin["h"]
    rows, cols = h.shape
    by_index = {prop_types.index(t): t for t in prop_types}
    t_castle = prop_types.index("castle")
    bad = fin["water"] | fin["road"] | fin["bridge"] | fin["circuit"] | fin["lava"] | \
        fin["sea"]
    ways = fin["road"] & ~fin["circuit"]
    for t in trails:
        for x, y in t:
            j, i = int(round(y / cell)), int(round(x / cell))
            if 0 <= j < rows and 0 <= i < cols:
                ways[j, i] = True
    way_px = ndimage.distance_transform_edt(~ways) * cell
    water_px = ndimage.distance_transform_edt(~(fin["water"] | fin["sea"])) * cell
    road_px = fin["road_dist"] * cell
    jj, ii = np.mgrid[0:rows, 0:cols]
    site_px = np.full((rows, cols), np.inf)
    for _, (sx, sy) in sites:
        j0, j1 = max(0, int(sy / cell) - 120), min(rows, int(sy / cell) + 121)
        i0, i1 = max(0, int(sx / cell) - 120), min(cols, int(sx / cell) + 121)
        d = np.hypot(ii[j0:j1, i0:i1] * cell - sx, jj[j0:j1, i0:i1] * cell - sy)
        site_px[j0:j1, i0:i1] = np.minimum(site_px[j0:j1, i0:i1], d)
    made = [p for p in props if by_index[p[0]] not in PLANTS]
    made_tree = cKDTree(np.array([[p[1], p[2]] for p in made], float))
    locked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"] |
                                     fin["sea"], iterations=1) | fin["road"] | \
        fin["circuit"] | ways
    biome = fin["biome"]
    new, clear = [], []

    # ---- The stone watchtowers ----
    castles = [(p[1], p[2]) for p in props
               if p[0] == t_castle and len(p) > 5 and p[5] == 1]
    hills = np.isin(biome, [names.index(b) for b in TOWER_BIOMES if b in names])
    hs = ndimage.uniform_filter(h, 5)
    crest = (hs == ndimage.maximum_filter(hs, CREST)) & hills & ~bad & \
        (hs - ndimage.minimum_filter(hs, LOW) > RISE) & (hs < TOO_HIGH) & \
        (way_px > TOWER_WAY) & (water_px > TOWER_WATER) & (site_px > TOWER_SITE) & \
        (road_px < TOWER_ROAD_FAR)
    cands = []
    for j, i in np.argwhere(crest):
        rise = hs[j, i] - hs[max(0, j - LOW // 2):j + LOW // 2 + 1,
                             max(0, i - LOW // 2):i + LOW // 2 + 1].min()
        jitter = float(local_uniform(seed, i, j)[0]) * 10
        cands.append((-rise + 0.02 * road_px[j, i] + jitter, int(i),
                      int(j), float(rise)))
    cands.sort()
    towers = []
    for _, i, j, rise in cands:
        if len(towers) >= TOWERS:
            break
        x, y = i * cell, j * cell
        if any(math.hypot(x - tx, y - ty) < TOWER_APART
               for tx, ty in [(t[0], t[1]) for t in towers] + castles):
            continue
        if made_tree.query_ball_point((x, y), TOWER_MADE):
            continue
        scale = int(local_rng(seed + 1, x, y).integers(TOWER_SCALE[0],
                                                        TOWER_SCALE[1] + 1))
        reach = TOWER_REACH * scale_k * scale / 100 / cell + 1  # cells
        r = int(math.ceil(reach))
        disc = np.hypot(jj[j - r:j + r + 1, i - r:i + r + 1] - j,
                        ii[j - r:j + r + 1, i - r:i + r + 1] - i) <= reach
        sub = h[j - r:j + r + 1, i - r:i + r + 1][disc]
        if sub.max() - sub.min() > TOWER_FLAT or \
                bad[j - r:j + r + 1, i - r:i + r + 1][disc].any():
            continue
        # (its door facing the nearest road)
        rot = int(round(facing(fin["road_x"][j, i] - i, fin["road_y"][j, i] - j))) % 360
        towers.append((x, y, scale, rot, rise, reach))
    for x, y, scale, rot, rise, reach in towers:
        _level(h, locked, x, y, cell, reach, TOWER_EASE,
               float(h[int(round(y / cell)), int(round(x / cell))]))
        new.append([t_castle, x, y, scale, rot, LOOKOUT])
        clear.append((x, y, TOWER_CLEAR))

    # ---- The sakura temple ----
    near = [(x, y) for s, (x, y) in sites if s in ("dojo-arena", "ninja-maze")]
    zone = biome == names.index(TEMPLE_BIOME)
    for x, y in near:
        zone &= np.hypot(ii * cell - x, jj * cell - y) > TEMPLE_SITE
    reach = (TOP + RUN) / cell  # cells: the mound and its steps
    ok = zone & ~bad & (way_px > TEMPLE_WAY) & (water_px > TEMPLE_WATER) & \
        (road_px > TEMPLE_ROAD[0]) & (road_px < TEMPLE_ROAD[1])
    ok &= hs == ndimage.maximum_filter(hs, 9)
    best = None
    r = int(math.ceil(reach + 1))
    for j, i in np.argwhere(ok):
        if j < r or i < r or j + r >= rows or i + r >= cols:
            continue
        win = (slice(j - r, j + r + 1), slice(i - r, i + r + 1))
        disc = np.hypot(jj[win] - j, ii[win] - i) <= reach + 1
        sub = h[win][disc]
        if sub.max() - sub.min() > TEMPLE_FLAT or bad[win][disc].any() or \
                ways[win][disc].any() or zone[win][disc].mean() < 0.95:
            continue
        if made_tree.query_ball_point((i * cell, j * cell), TEMPLE_MADE + TOP + RUN):
            continue
        score = -(sub.max() - sub.min()) - 0.01 * road_px[j, i] + \
            float(local_uniform(seed + 2, i, j)[0]) * 4
        if best is None or score > best[0]:
            best = (score, int(i), int(j))
    temple = None
    if best is not None:
        _, ci, cj = best
        x, y = ci * cell, cj * cell
        # (its steps facing the nearest road)
        rot = int(round(facing(fin["road_x"][cj, ci] - ci,
                               fin["road_y"][cj, ci] - cj))) % 360
        fx, fy = to_map(x, y, rot, 1, 0, TOP + RUN)
        foot = float(ndimage.map_coordinates(h, [[fy / cell], [fx / cell]], order=1)[0])
        top = foot + BUTTE
        _level(h, locked, x, y, cell, TOP / cell, MOUND_EASE, top)
        _ramp(h, locked, x, y, rot, cell, top)
        for kind, variant, mx, my, scale, turn in PIECES:
            px, py = to_map(x, y, rot, 1, mx, my)
            new.append([prop_types.index(kind), int(round(px)), int(round(py)), scale,
                        (rot + turn) % 360, variant])
        sx, sy = to_map(x, y, rot, 1, 0, TOP + RUN / 2)
        new.append([prop_types.index("dojowall"), int(round(sx)), int(round(sy)),
                    STEPS_SCALE, rot, 8])
        # (the cherry trees round it, off the steps and the shrine)
        t_sakura = prop_types.index("sakura")
        rng = local_rng(seed + 3, x, y)
        trees = []
        for _ in range(SAKURAS * 20):
            if len(trees) >= SAKURAS:
                break
            a = rng.uniform(SAKURA_FRONT, 360 - SAKURA_FRONT)
            d = rng.uniform(*SAKURA_RING)
            mx, my = d * math.sin(math.radians(a)), d * math.cos(math.radians(a))
            if abs(mx) < SHRINE_HALF[0] and abs(my + 30) < SHRINE_HALF[1] or \
                    abs(mx) < 50 and my > TOP - 30:
                continue
            px, py = to_map(x, y, rot, 1, mx, my)
            if any(math.hypot(px - tx, py - ty) < SAKURA_APART for tx, ty in trees):
                continue
            trees.append((px, py))
            new.append([t_sakura, int(round(px)), int(round(py)),
                        int(rng.integers(SAKURA_SCALE[0], SAKURA_SCALE[1] + 1)),
                        int(rng.integers(360))])
        clear.append((x, y, TOP + RUN + 20))
        temple = (x, y, rot, top, len(trees))

    # The plants under the new props removed
    kept = []
    removed = 0
    for p in props:
        if by_index[p[0]] in PLANTS and any(
                math.hypot(p[1] - cx, p[2] - cy) < r for cx, cy, r in clear):
            removed += 1
            continue
        kept.append(p)
    props = kept + new

    # ---- The temple's trail, from the nearest road to its steps' foot ----
    trail = None
    if temple is not None:
        x, y, rot = temple[0], temple[1], temple[2]

        def reach_of(p, t):
            # (the temple's own pieces: inside the mound's ring)
            return 0 if math.hypot(p[1] - x, p[2] - y) < TOP + RUN + 30 else None

        trail = trail_to(fin, cell, prop_types, props, sites,
                         to_map(x, y, rot, 1, 0, TOP + RUN + TRAIL_OUT),
                         [to_map(x, y, rot, 1, 0, TOP + RUN + TRAIL_IN)],
                         (x, y, TOP + RUN - cell), reach_of, "the temple's")
        if trail is not None:
            props = _clear_trail(props, prop_types, trail, cell)
            trails = trails + [[[int(round(px)), int(round(py))]
                                for px, py in _resample(trail, 4.0) * cell]]
    print("hill landmarks: %d stone watchtowers (%s); sakura temple %s; %d plants "
          "cleared" % (
              len(towers), ", ".join("(%d, %d) rot %d, rise %.0f px" % (x, y, r, rise)
                                     for x, y, _, r, rise, _ in towers),
              "(%d, %d) rot %d, top %.0f px, %d cherry trees, trail %s" % (
                  temple[0], temple[1], temple[2], temple[3], temple[4],
                  "%d px" % (np.hypot(*np.diff(trail, axis=0).T).sum() * cell)
                  if trail is not None else "none") if temple else "none", removed))
    return props, trails


def _ramp(h, locked, x, y, rot, cell, top):
    """The ground under the temple's steps (and a cell and a half beside them) a ramp
    of their slope: `top` at the mound's edge (TOP px out its front), BUTTE px lower at
    their foot (RUN px further); the locked points kept"""
    rows, cols = h.shape
    half = STEPS_HALF * 1.5 * STEPS_SCALE / 100
    blend = 1.5 * cell
    r = (TOP + RUN + 2 * cell) / cell
    j0, j1 = max(0, int(y / cell - r)), min(rows, int(y / cell + r) + 2)
    i0, i1 = max(0, int(x / cell - r)), min(cols, int(x / cell + r) + 2)
    sub_j, sub_i = np.mgrid[j0:j1, i0:i1]
    dx, dy = sub_i * cell - x, sub_j * cell - y
    # (in the temple's frame: to_map's inverse)
    a = math.radians(rot)
    c, s = math.cos(a), math.sin(a)
    mx = dx * c - dy * s
    my = -(dx * s + dy * c)
    along = np.clip((my - TOP) / RUN, 0, 1)
    w = np.clip((half + blend - np.abs(mx)) / blend, 0, 1)
    w *= np.clip((my - TOP + cell) / cell, 0, 1) * np.clip((TOP + RUN + cell - my) / cell,
                                                           0, 1)
    w[locked[j0:j1, i0:i1]] = 0
    sub = h[j0:j1, i0:i1]
    sub += w * (top - BUTTE * along - sub)


# ---- Their lights at night ----
#: The watchtowers' signal fire and the temple's stone lanterns lighting the ground round
#: them at night (the island's glow map, a box of their own each): color (sRGB, warm:
#: fire orange for the fire, a softer amber for the lanterns' candles), strength (a
#: splash's peak, before the exposure), spread (cells, a gaussian; the fire's at
#: TOWER_SCALE[0], high on its tower: a wide faint pool), the box's margin (cells)
FIRE_TINT = (255, 140, 24)
FIRE_POWER = 0.7
FIRE_SPREAD = 3.2
LANTERN_TINT = (255, 176, 84)
LANTERN_POWER = 0.45
LANTERN_SPREAD = 1.4
LIGHT_PAD = 9
#: px round the temple's steps (`dojowall` 8, the temple's alone) where a stone
#: lantern (`dojowall` 2) is the temple's (Dojo Sakura's own lanterns farther)
TEMPLE_LANTERNS = TOP + RUN


def hill_lights(props, prop_types, cell, exposure, strongest):
    """The light the stone watchtowers' signal fires and the sakura temple's lanterns
    cast round them (linear RGB, a pixel per cell, as island1_map.py's glow maps): a
    (light, box) per tower, then the temple's (cells: x, y, width, height). `exposure`,
    `strongest`: the glow maps' (light = strongest * (1 - exp(-sum * exposure)))"""
    t_castle, t_wall = prop_types.index("castle"), prop_types.index("dojowall")
    layers = [splash_light([(p[1], p[2], FIRE_TINT, FIRE_POWER,
                             FIRE_SPREAD * p[3] / TOWER_SCALE[0])],
                           cell, exposure, strongest, LIGHT_PAD)
              for p in props if p[0] == t_castle and len(p) > 5 and p[5] == LOOKOUT]
    steps = [(p[1], p[2]) for p in props
             if p[0] == t_wall and len(p) > 5 and p[5] == 8]
    lanterns = [(p[1], p[2], LANTERN_TINT, LANTERN_POWER, LANTERN_SPREAD * p[3] / 100)
                for p in props if p[0] == t_wall and len(p) > 5 and p[5] == 2 and
                any(math.hypot(p[1] - x, p[2] - y) < TEMPLE_LANTERNS for x, y in steps)]
    if lanterns:
        layers.append(splash_light(lanterns, cell, exposure, strongest, LIGHT_PAD))
    return layers
