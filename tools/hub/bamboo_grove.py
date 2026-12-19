"""
Wukong's bamboo grove (the island's second boss, « Wukong »): a round clearing of
flat ground in the sakura hills' west (the notebook's « sakura » zone: its fight unlocks
there, boss-catalog.ts), shut in by giant bamboo, a small ruined shrine at its back,
tall bamboo perches scattered over its floor (Wukong lands on their tops; the kart
drives round them), in a ring of dense bamboo forest with a light mist. No biome of its
own: a dressing of the sakura biome (design/roam-riders.pen, page « 12 · Boss Wukong »).

Two steps, called by island1_map.py's export:

- `plan` (before the late paths, so its trail is one of them and evened as the
  others, road_surface.py): the clearing's middle, among the sakura points (a STEP
  cells grid) whose grove fits in the biome (EDGE_AWAY px from its edge and from the
  water), near enough a road for a short way in (ROAD_NEAR px from a ribbon), far from
  the sites (SITE_AWAY) and from anything made (MADE_AWAY: only plants round it); the
  north-western share NW_SHARE of them (the least x + y), the flattest BEST of those
  (their floor's heights' spread), one drawn with `np.random.default_rng(SEED + 9100)`
  (then the next ones if its trail fails). Its trail (landmarks_country.trail_to:
  from the nearest road round the grove's wall to the gap left in it, on into the
  clearing; the ground eased under it, the plants along it removed), the kart's way
  in (`direction`: the karts' angle, heading (sin, cos), from the gap to the middle).
- `dress` (boss_arenas.place_boss_arenas, once the floor is levelled and every prop
  on it removed): its own random numbers (`SEED + 9101`). The plants of the ring
  (R + 30 to R + RING - FADE) removed (the animals and anything made stay, walked
  round); the clearing's wall: WALL_ROWS rows of giant bamboo (`bamboogrove` 1) from
  R + 48 px, a clump every WALL_STEP px, its gap where the trail comes in; the forest
  round it to R + RING: a jittered grid of giant clumps, the sakura biome's `bamboo`
  and ferns, thinning out toward its edge; young shoots (`bamboogrove` 16) and
  `bamboo` at the wall's foot; the light mist (`helmist`, Valhalla's pale sheets) in
  the forest and at the clearing's edge; on the floor, PERCHES tall perches
  (`bamboogrove` 2: their cut top PERCH_TOP model units high, hub-props.ts
  BAMBOO_GROVE.perchTop), the ruined shrine (`bamboogrove` 4) at the back facing the
  way in, two stone lanterns (Dojo Sakura's `dojowall` 2) before it, rubble
  (`bamboogrove` 8) and shoots round it. island.json's boss gets `perches` ([{x, y,
  h}]: px, h the perch's top over the floor) and `temple` ({x, y, direction}: its
  front's way, the karts' angle).

The kart is 4 px long, a human 5 px: the giant canes ~75 px high, the perches 41-60 px,
the shrine ~40 px wide, its door ~15 px high.
"""

import math

import numpy as np
from scipy import ndimage

from landmarks_country import _clear_trail, facing, to_map, trail_to

#: The clearing's floor (px; the dome a little beyond, hub-boss.ts)
ARENA_RADIUS = 280
#: The grove beyond the floor (px): the forest's outer edge; its plants kept beyond
#: RING - FADE (the cherry trees mixing in)
RING = 520
FADE = 90
#: The candidates: every STEP cells; px from the biome's edge and the water; from a
#: ribbon's centre (at least: the wall and some forest, at most: a short way in); from
#: the sites; from anything made
STEP = 4
EDGE_AWAY = ARENA_RADIUS + 300
ROAD_NEAR = (ARENA_RADIUS + 220, ARENA_RADIUS + 900)
SITE_AWAY = 900
MADE_AWAY = ARENA_RADIUS + RING
#: The north-western share kept (the least x + y), the flattest drawn among
NW_SHARE = 1 / 3
BEST = 6
#: The trail: its start beyond the wall (px from the middle), its last points into the
#: clearing; the grove's disc it walks round
TRAIL_START = ARENA_RADIUS + 170
TRAIL_INTO = (ARENA_RADIUS + 60, ARENA_RADIUS - 50)
TRAIL_RING = ARENA_RADIUS + 140
#: The wall: its first row's distance beyond the floor, its rows, px between them and
#: between two clumps along a row (jittered), their scale (%)
WALL_FROM = 48
WALL_ROWS = 3
WALL_ROW = 30
WALL_STEP = 17
GIANT_SCALE = (100, 135)
#: The bamboo kept off the trail by this much beyond its half width (px)
TRAIL_CLEAR = 12
#: The forest: its grid (px), the share of its points planted at its inner and outer
#: edges, its mix (giant clumps, the biome's bamboo, the rest ferns)
FOREST_STEP = 34
FOREST_FILL = (0.95, 0.4)
FOREST_MIX = (0.58, 0.3)
#: At the wall's foot (px beyond the floor): the biome's bamboo and young shoots, px
#: between them along the edge
FOOT = (10, 34)
FOOT_STEP = 34
#: The mist's sheets: in the forest (px beyond the floor), at the clearing's edge
#: (px inside it), how many, their scale (%)
MIST_FOREST = (40, 320, 12)
MIST_EDGE = (20, 70, 4)
MIST_SCALE = (100, 140)
#: The perches: how many, their ring (share of the floor's radius), px apart at least,
#: px from the kart's start and from the shrine, their scale (%), their cut top (model
#: units: hub-props.ts BAMBOO_GROVE.perchTop), a model unit's px at scale 100
PERCHES = 7
PERCH_RING = (0.38, 0.8)
PERCH_APART = 100
PERCH_START = 80
PERCH_SHRINE = 90
PERCH_SCALE = (85, 125)
PERCH_TOP = 32
DRAWN = 1.5
#: The kart's start on its way in (share of the radius: hub-boss.ts START_SHARE)
START_SHARE = 0.75
#: The shrine: px from the middle, its scale (%); its lanterns, rubble and shoots
#: (px in its frame, its front +y toward the middle: x, y, variant, scale)
SHRINE_AT = ARENA_RADIUS - 36
SHRINE_SCALE = 120
SHRINE_PIECES = [("dojowall", 2, -26, 34, 100), ("dojowall", 2, 26, 34, 100),
                 ("bamboogrove", 8, -44, 4, 110), ("bamboogrove", 8, 46, -6, 95),
                 ("bamboogrove", 8, -36, 40, 80), ("bamboogrove", 16, 40, 26, 110),
                 ("bamboogrove", 16, -52, -18, 100), ("bamboogrove", 16, 30, -30, 90)]
#: Its variants (hub-props.ts BAMBOO_GROVE.bits)
GIANT, PERCH, SHRINE, RUBBLE, SHOOTS, GARLAND, POST = 1, 2, 4, 8, 16, 32, 64
#: The paper lanterns (`lanterns`, SEED + 9103): the garlands' cord (model units,
#: hub-props.ts BAMBOO_GROVE.garland.span) tied between two giant clumps of the wall's
#: first row whose distance is within GARLAND_FIT px (its scale stretched to it), one
#: after the other round the clearing (none across the trail's gap: GARLAND_GAP px
#: off the trail); the posts along the trail every POST_STEP px (jittered), sides in
#: turn, POST_OFF px beyond its half width, none in its first POST_FROM px (the road),
#: their scale (%); two before the shrine (px in its frame, as SHRINE_PIECES)
GARLAND_SPAN = 24
GARLAND_FIT = (28, 46)
GARLAND_GAP = 26
POST_STEP = 70
POST_OFF = 6
POST_FROM = 40
POST_SCALE = (95, 115)
SHRINE_POSTS = [(-15, 30), (15, 30)]
#: Their light on the ground at night (the island's glow map, a box of its own): its
#: colour (a lantern's warm red-orange), per garland, post and the shrine (strength
#: before the exposure, spread in cells), the clearing's soft warm fill (strength, its
#: spread a share of the radius in cells: the lanterns all round it), the box's margin
LANTERN_TINT = (255, 150, 80)
FILL_TINT = (255, 196, 130)
GARLAND_LIGHT = (0.35, 2.4)
POST_LIGHT = (0.45, 2.0)
SHRINE_LIGHT = (0.9, 3.2)
FILL_LIGHT = (0.65, 0.7)
LIGHT_PAD = 10

#: The plants (removed under the grove; the only props round a candidate)
PLANTS = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
          "fern", "bamboo", "pebbles", "deadwood", "log", "bones", "reeds", "lilypads",
          "woodland"}
#: The animals (moved in the shader: kept, as the birds and butterflies)
ANIMALS = {"birds", "butterflies", "fish", "crabs", "squirrel", "monkey", "crocodile",
           "scorpion", "reindeer", "fox", "owl", "frog", "flamingo", "turtle", "lizard",
           "ibex", "hare", "parrot", "bat", "penguin", "marmot", "dipper", "falcon",
           "marsbot", "jerboa", "yak", "wolf", "eagle", "macaque", "duck", "pigeon",
           "salamander", "snail", "treant"}

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _disc(radius, cell):
    r = int(np.ceil(radius / cell))
    jj, ii = np.mgrid[-r:r + 1, -r:r + 1]
    inside = np.hypot(jj, ii) * cell <= radius
    return jj[inside], ii[inside]


def _ribbon_mask(shape, roads, cell):
    """The cells under the ribbons' centrelines (px polylines), a point every 8 px"""
    rows, cols = shape
    mask = np.zeros(shape, bool)
    for road in roads:
        pts = np.asarray(road, float).reshape(-1, 2)
        if len(pts) < 2:
            continue
        seg = np.hypot(*np.diff(pts, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        t = np.linspace(0, s[-1], max(2, int(s[-1] / 8) + 1))
        xs, ys = np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])
        j = np.clip(np.round(ys / cell).astype(int), 0, rows - 1)
        i = np.clip(np.round(xs / cell).astype(int), 0, cols - 1)
        mask[j, i] = True
    return mask


def plan(fin, names, props, prop_types, cell, roads, sites, seed):
    """The grove's clearing, its trail and its way in: {x, y, radius, direction, path
    (px polyline, from the road's centreline into the clearing)}, None when none is
    found. `roads`: the island's ribbons (px polylines: its roads, trails, approaches,
    not the circuits' tracks); `sites`: [(name, (x, y))] px. fin["h"] eased under the
    trail; the plants along it removed from `props` (returned)"""
    h = fin["h"]
    rows, cols = h.shape
    own = fin["biome"] == names.index("sakura")
    wet = fin["water"] | fin["lava"] | fin.get("sea", fin["water"])
    edge_d = ndimage.distance_transform_edt(own) * cell
    wet_d = ndimage.distance_transform_edt(~wet) * cell
    road_d = ndimage.distance_transform_edt(~_ribbon_mask(h.shape, roads, cell)) * cell
    # (the roads a trail joins, landmarks_country.trail_to: the gap faces the nearest)
    joins = fin["road"] & ~fin["bridge"] & ~fin["circuit"]
    _, (join_j, join_i) = ndimage.distance_transform_edt(~joins, return_indices=True)
    made = np.zeros(h.shape, bool)
    for p in props:
        t = prop_types[p[0]]
        if t in PLANTS or t in ANIMALS:
            continue
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if 0 <= j < rows and 0 <= i < cols:
            made[j, i] = True
    made_d = ndimage.distance_transform_edt(~made) * cell
    fj, fi = _disc(ARENA_RADIUS, cell)
    reach = int(np.ceil(EDGE_AWAY / cell))
    found = []
    for j in range(reach, rows - reach, STEP):
        for i in range(reach, cols - reach, STEP):
            if not own[j, i] or edge_d[j, i] < EDGE_AWAY or wet_d[j, i] < EDGE_AWAY:
                continue
            if not ROAD_NEAR[0] <= road_d[j, i] <= ROAD_NEAR[1] or \
                    made_d[j, i] < MADE_AWAY:
                continue
            x, y = i * cell, j * cell
            if any(math.hypot(sx - x, sy - y) < SITE_AWAY for _, (sx, sy) in sites):
                continue
            floor = h[j + fj, i + fi]
            found.append((x + y, float(floor.max() - floor.min()), x, y))
    if not found:
        print("bamboo grove: WARNING no clearing found in the sakura hills")
        return props, None
    found.sort()
    north_west = sorted(found[:max(1, int(len(found) * NW_SHARE))],
                        key=lambda c: c[1])
    rng = np.random.default_rng(seed)
    first = list(rng.permutation(min(BEST, len(north_west))))
    order = first + list(range(len(first), len(north_west)))
    for k in order:
        _, spread, x, y = north_west[int(k)]
        # (the gap faces the nearest road's point)
        j, i = y // cell, x // cell
        dx, dy = join_i[j, i] * cell - x, join_j[j, i] * cell - y
        d = math.hypot(dx, dy) or 1.0
        ux, uy = dx / d, dy / d
        start = (x + ux * TRAIL_START, y + uy * TRAIL_START)
        inner = [(x + ux * r, y + uy * r) for r in TRAIL_INTO]
        path = trail_to(fin, cell, prop_types, props, sites, start, inner,
                        (x, y, TRAIL_RING), lambda p, t: None, "bamboo grove")
        if path is None:
            continue
        props = _clear_trail(props, prop_types, path, cell)
        px = [[int(round(a * cell)), int(round(b * cell))] for a, b in path]
        direction = int(round(math.degrees(math.atan2(-ux, -uy)))) % 360
        print("bamboo grove: clearing at (%d, %d), floor spread %.1f px, its trail %d "
              "points from (%d, %d), way in %d degrees" % (
                  x, y, spread, len(px), px[0][0], px[0][1], direction))
        return props, {"x": int(x), "y": int(y), "radius": ARENA_RADIUS,
                       "direction": direction, "path": px}
    print("bamboo grove: WARNING no trail found to a clearing")
    return props, None


def _near_path(path, x, y, reach):
    """Whether (x, y) px is within `reach` px of the polyline (px)"""
    pts = np.asarray(path, float)
    a, b = pts[:-1], pts[1:]
    d = b - a
    t = np.clip(((x - a[:, 0]) * d[:, 0] + (y - a[:, 1]) * d[:, 1]) /
                np.maximum((d * d).sum(1), 1e-9), 0, 1)
    return bool(np.min(np.hypot(a[:, 0] + d[:, 0] * t - x,
                                a[:, 1] + d[:, 1] * t - y)) < reach)


def dress(props, prop_types, attrs, biomes, names, grove, cell, trail_half, seed):
    """The grove's props (see above) round the levelled clearing `grove` (plan's, its
    floor's props already removed): the props, its perches [{x, y, h}] and its shrine
    {x, y, direction}"""
    rng = np.random.default_rng(seed)
    rows, cols = biomes.shape
    cx, cy, radius = grove["x"], grove["y"], grove["radius"]
    path = grove["path"]
    t_grove = prop_types.index("bamboogrove")
    t_bamboo = prop_types.index("bamboo")
    t_fern = prop_types.index("fern")
    t_mist = prop_types.index("helmist")
    own = biomes == names.index("sakura")
    bad = ndimage.binary_dilation(
        (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0, iterations=1)
    # The ring's plants removed (beyond its fade the biome's own kept)
    plants = {prop_types.index(t) for t in PLANTS if t in prop_types}
    kept, removed = [], 0
    for p in props:
        d = math.hypot(p[1] - cx, p[2] - cy)
        if p[0] in plants and d < radius + RING - FADE:
            removed += 1
            continue
        kept.append(p)
    props = kept
    # (what stays in the ring, walked round: anything made, the animals' foot)
    stays = [(p[1], p[2]) for p in props
             if math.hypot(p[1] - cx, p[2] - cy) < radius + RING + 40 and
             prop_types[p[0]] not in ANIMALS]
    placed = []

    def free(x, y, apart=0.0, trail=True):
        j, i = int(round(y / cell)), int(round(x / cell))
        if not (0 <= j < rows and 0 <= i < cols) or not own[j, i] or bad[j, i]:
            return False
        if trail and _near_path(path, x, y, trail_half + TRAIL_CLEAR):
            return False
        if any(math.hypot(x - sx, y - sy) < 14 for sx, sy in stays):
            return False
        return not apart or all(math.hypot(x - px, y - py) >= apart
                                for px, py in placed)

    new = []

    def add(t, x, y, scale, variant=None, rot=None):
        p = [t, int(round(x)), int(round(y)), int(scale),
             int(rng.integers(360)) if rot is None else int(rot) % 360]
        if variant is not None:
            p.append(int(variant))
        new.append(p)
        placed.append((x, y))

    # The wall: rows of giant clumps round the floor, its gap at the trail
    for row in range(WALL_ROWS):
        r = radius + WALL_FROM + row * WALL_ROW
        n = int(2 * math.pi * r / WALL_STEP)
        phase = rng.uniform(0, 2 * math.pi)
        for k in range(n):
            a = phase + 2 * math.pi * k / n + rng.uniform(-0.3, 0.3) / n * 2 * math.pi
            rr = r + rng.uniform(-8, 8)
            x, y = cx + math.cos(a) * rr, cy + math.sin(a) * rr
            if free(x, y):
                add(t_grove, x, y, rng.integers(GIANT_SCALE[0], GIANT_SCALE[1] + 1),
                    GIANT)
    walls = len(new)
    # The forest round it, thinning out
    inner, outer = radius + WALL_FROM + WALL_ROWS * WALL_ROW, radius + RING
    giants = bamboos = ferns = 0
    for gy in np.arange(cy - outer, cy + outer + 1, FOREST_STEP):
        for gx in np.arange(cx - outer, cx + outer + 1, FOREST_STEP):
            x = gx + rng.uniform(-0.4, 0.4) * FOREST_STEP
            y = gy + rng.uniform(-0.4, 0.4) * FOREST_STEP
            d = math.hypot(x - cx, y - cy)
            roll, kind = rng.random(), rng.random()
            if not inner <= d <= outer:
                continue
            share = (d - inner) / (outer - inner)
            if roll > FOREST_FILL[0] + (FOREST_FILL[1] - FOREST_FILL[0]) * share:
                continue
            if not free(x, y, 12):
                continue
            if kind < FOREST_MIX[0]:
                add(t_grove, x, y, rng.integers(GIANT_SCALE[0] - 5, GIANT_SCALE[1] + 1),
                    GIANT)
                giants += 1
            elif kind < FOREST_MIX[0] + FOREST_MIX[1]:
                add(t_bamboo, x, y, rng.integers(95, 135))
                bamboos += 1
            else:
                add(t_fern, x, y, rng.integers(90, 130))
                ferns += 1
    # At the wall's foot: the biome's bamboo and young shoots, off the trail
    r = radius + (FOOT[0] + FOOT[1]) / 2
    n = int(2 * math.pi * r / FOOT_STEP)
    foot = 0
    for k in range(n):
        a = 2 * math.pi * (k + rng.uniform(-0.3, 0.3)) / n
        rr = rng.uniform(*FOOT)
        x, y = cx + math.cos(a) * (radius + rr), cy + math.sin(a) * (radius + rr)
        if free(x, y):
            if k % 3 == 0:
                add(t_bamboo, x, y, rng.integers(85, 120))
            else:
                add(t_grove, x, y, rng.integers(80, 130), SHOOTS)
            foot += 1
    # The ruined shrine at the back, facing the way in; its lanterns, rubble, shoots
    a = math.radians(grove["direction"])
    hx, hy = math.sin(a), math.cos(a)
    sx, sy = cx + hx * SHRINE_AT, cy + hy * SHRINE_AT
    rot = facing(-hx, -hy)
    add(t_grove, sx, sy, SHRINE_SCALE, SHRINE, rot)
    for kind, variant, mx, my, scale in SHRINE_PIECES:
        px, py = to_map(sx, sy, rot, 1, mx, my)
        add(prop_types.index(kind), px, py, scale, variant,
            None if kind == "bamboogrove" else rot)
    temple = {"x": int(round(sx)), "y": int(round(sy)),
              "direction": int(round(math.degrees(math.atan2(-hx, -hy)))) % 360}
    # The perches on the floor: off the kart's start, the shrine, each other
    start = (cx - hx * radius * START_SHARE, cy - hy * radius * START_SHARE)
    perches = []
    for _ in range(PERCHES * 60):
        if len(perches) >= PERCHES:
            break
        pa = rng.uniform(0, 2 * math.pi)
        pr = radius * rng.uniform(*PERCH_RING)
        x, y = cx + math.cos(pa) * pr, cy + math.sin(pa) * pr
        if math.hypot(x - start[0], y - start[1]) < PERCH_START or \
                math.hypot(x - sx, y - sy) < PERCH_SHRINE or \
                any(math.hypot(x - p["x"], y - p["y"]) < PERCH_APART for p in perches):
            continue
        scale = int(rng.integers(PERCH_SCALE[0], PERCH_SCALE[1] + 1))
        add(t_grove, x, y, scale, PERCH)
        perches.append({"x": int(round(x)), "y": int(round(y)),
                        "h": round(PERCH_TOP * DRAWN * scale / 100, 1)})
    if len(perches) < PERCHES:
        print("bamboo grove: WARNING only %d perches" % len(perches))
    perches.sort(key=lambda p: math.atan2(p["y"] - cy, p["x"] - cx))
    # The light mist: in the forest, at the clearing's edge (off the shrine, the start)
    mists = 0
    for (lo, hi, count), inside in ((MIST_FOREST, False), (MIST_EDGE, True)):
        for _ in range(count * 30):
            if count <= 0:
                break
            ma = rng.uniform(0, 2 * math.pi)
            mr = radius - rng.uniform(lo, hi) if inside else radius + rng.uniform(lo, hi)
            x, y = cx + math.cos(ma) * mr, cy + math.sin(ma) * mr
            if inside and (math.hypot(x - sx, y - sy) < 80 or
                           math.hypot(x - start[0], y - start[1]) < 90):
                continue
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (0 <= j < rows and 0 <= i < cols) or not own[j, i] or bad[j, i]:
                continue
            new.append([t_mist, int(round(x)), int(round(y)),
                        int(rng.integers(MIST_SCALE[0], MIST_SCALE[1] + 1)),
                        int(rng.integers(360))])
            count -= 1
            mists += 1
    print("bamboo grove: %d plants removed; wall %d giant clumps, forest %d giant "
          "clumps, %d bamboo, %d ferns; %d at the wall's foot; shrine at (%d, %d); "
          "%d perches (%s px high); %d mist sheets" % (
              removed, walls, giants, bamboos, ferns, foot, sx, sy, len(perches),
              ", ".join("%.0f" % p["h"] for p in perches), mists))
    return props + new, perches, temple


def lanterns(props, prop_types, attrs, grove, temple, cell, trail_half, seed):
    """The grove's paper lanterns (`bamboogrove` GARLAND and POST, their own random
    numbers `seed`: nothing else moves): garlands from clump to clump of the wall's
    first row round the clearing (off the trail's gap), posts along the trail (sides in
    turn) and two before the shrine. Returns the props with them"""
    rng = np.random.default_rng(seed)
    rows, cols = attrs.shape
    cx, cy, radius = grove["x"], grove["y"], grove["radius"]
    path = grove["path"]
    t_grove = prop_types.index("bamboogrove")
    new = []
    # The garlands: the wall's first row's clumps round the clearing, by their angle
    r0 = radius + WALL_FROM
    ring = sorted(
        ((math.atan2(p[2] - cy, p[1] - cx), p[1], p[2]) for p in props
         if p[0] == t_grove and len(p) > 5 and p[5] == GIANT and
         abs(math.hypot(p[1] - cx, p[2] - cy) - r0) <= 10))
    k, garlands = 0, 0
    n = len(ring)
    while n and k < n:
        a, ax, ay = ring[k]
        best = None
        for step in range(1, 5):
            if k + step >= n + (1 if garlands else 0):
                break
            _, bx, by = ring[(k + step) % n]
            d = math.hypot(bx - ax, by - ay)
            if GARLAND_FIT[0] <= d <= GARLAND_FIT[1] and \
                    (best is None or abs(d - 36) < abs(best[1] - 36)):
                best = (step, d, bx, by)
        if best is None:
            k += 1
            continue
        step, d, bx, by = best
        mx, my = (ax + bx) / 2, (ay + by) / 2
        if _near_path(path, mx, my, trail_half + GARLAND_GAP) or \
                _near_path(path, ax, ay, trail_half + 4) or \
                _near_path(path, bx, by, trail_half + 4):
            k += 1
            continue
        # (its cord along the model's x: from a to b)
        rot = math.degrees(math.atan2(-(by - ay), bx - ax)) % 360
        scale = int(round(d / (GARLAND_SPAN * DRAWN) * 100))
        new.append([t_grove, int(round(mx)), int(round(my)), scale, int(round(rot)) % 360,
                    GARLAND])
        garlands += 1
        k += step
    # The posts along the trail, from the road to the clearing's edge
    pts = np.asarray(path, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    posts, side, at = 0, 1, POST_FROM
    while at < s[-1]:
        x, y = np.interp(at, s, pts[:, 0]), np.interp(at, s, pts[:, 1])
        if math.hypot(x - cx, y - cy) < radius + 16:
            break
        i = min(int(np.searchsorted(s, at, side="right")) - 1, len(pts) - 2)
        ux, uy = (pts[i + 1] - pts[i]) / max(seg[i], 1e-9)
        nx, ny = -uy * side, ux * side
        off = trail_half + POST_OFF
        px, py = x + nx * off, y + ny * off
        j, ii = int(round(py / cell)), int(round(px / cell))
        if 0 <= j < rows and 0 <= ii < cols and \
                not attrs[j, ii] & (A_WATER | A_BRIDGE | A_LAVA) and \
                not _near_path(path, px, py, trail_half + POST_OFF - 1):
            # (its arm toward the trail: its front +y facing -n)
            new.append([t_grove, int(round(px)), int(round(py)),
                        int(rng.integers(POST_SCALE[0], POST_SCALE[1] + 1)),
                        int(round(facing(-nx, -ny))) % 360, POST])
            posts += 1
        side = -side
        at += POST_STEP * rng.uniform(0.85, 1.15)
    # Two before the shrine, their arms toward its middle line
    a = math.radians(temple["direction"])
    shrine_rot = facing(math.sin(a), math.cos(a))
    ax, ay = to_map(0, 0, shrine_rot, 1, 1, 0)
    for mx, my in SHRINE_POSTS:
        px, py = to_map(temple["x"], temple["y"], shrine_rot, 1, mx, my)
        toward = 1 if mx < 0 else -1
        new.append([t_grove, int(round(px)), int(round(py)), 105,
                    int(round(facing(ax * toward, ay * toward))) % 360, POST])
    print("bamboo grove: lanterns: %d garlands round the clearing (%d lanterns), %d "
          "posts along its trail, 2 before the shrine" % (
              garlands, garlands * 4, posts))
    return props + new


def light(props, prop_types, grove, cell, exposure, strongest):
    """The light the grove's lanterns cast round them at night (the island's glow map,
    a box of its own: neon_rooftop.splash_light) and the clearing's warm fill; (None,
    None) without a grove"""
    from neon_rooftop import splash_light
    if not grove or "bamboogrove" not in prop_types:
        return None, None
    t_grove = prop_types.index("bamboogrove")
    t_dojo = prop_types.index("dojowall") if "dojowall" in prop_types else -1
    cx, cy, radius = grove["x"], grove["y"], grove["radius"]
    spots = []
    for p in props:
        if math.hypot(p[1] - cx, p[2] - cy) > radius + RING + 1200 or len(p) < 6:
            continue
        if p[0] == t_grove and p[5] == GARLAND:
            spots.append((p[1], p[2], LANTERN_TINT) + GARLAND_LIGHT)
        elif p[0] == t_grove and p[5] == POST:
            spots.append((p[1], p[2], LANTERN_TINT) + POST_LIGHT)
        elif p[0] == t_grove and p[5] == SHRINE:
            spots.append((p[1], p[2], LANTERN_TINT) + SHRINE_LIGHT)
        elif p[0] == t_dojo and p[5] == 2 and math.hypot(p[1] - cx, p[2] - cy) < radius:
            spots.append((p[1], p[2], LANTERN_TINT) + POST_LIGHT)
    if not spots:
        return None, None
    spots.append((cx, cy, FILL_TINT, FILL_LIGHT[0], FILL_LIGHT[1] * radius / cell))
    print("bamboo grove: its lanterns' light, %d splashes" % len(spots))
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's Wukong clearing: (problems, report). His arena listed, its
    floor flat and dry; PERCHES perches on it (a perch prop at each, its top's height
    as drawn), off the kart's start; the shrine on its back, its prop there; nothing
    else standing on the floor but its own pieces; its wall round it; a trail into it"""
    problems, report = [], {}
    types = info["propTypes"]
    cell = info["cell"]
    arena = next((b for b in info.get("bosses", []) if b["id"] == "wukong"), None)
    if arena is None:
        return ["bamboo grove: Wukong's arena missing"], report
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    fj, fi = _disc(radius, cell)
    j0, i0 = int(round(y / cell)), int(round(x / cell))
    floor = h[j0 + fj, i0 + fi]
    if floor.max() - floor.min() > 1.0:
        problems.append("bamboo grove: its floor %.1f px uneven" % (floor.max() - floor.min()))
    if (attrs[j0 + fj, i0 + fi] & (A_WATER | A_LAVA)).any():
        problems.append("bamboo grove: water or lava on its floor")
    grove = types.index("bamboogrove") if "bamboogrove" in types else -1
    perches = arena.get("perches", [])
    if not 6 <= len(perches) <= 8:
        problems.append("bamboo grove: %d perches" % len(perches))
    a = math.radians(arena["direction"])
    start = (x - math.sin(a) * radius * START_SHARE, y - math.cos(a) * radius * START_SHARE)
    for p in perches:
        here = [q for q in props if q[0] == grove and len(q) > 5 and q[5] == PERCH and
                math.hypot(q[1] - p["x"], q[2] - p["y"]) < 1.5]
        if not here:
            problems.append("bamboo grove: no perch at (%d, %d)" % (p["x"], p["y"]))
        elif abs(PERCH_TOP * DRAWN * here[0][3] / 100 - p["h"]) > 0.2:
            problems.append("bamboo grove: the perch at (%d, %d) %.1f px high, listed %.1f" %
                            (p["x"], p["y"], PERCH_TOP * DRAWN * here[0][3] / 100, p["h"]))
        if math.hypot(p["x"] - x, p["y"] - y) > radius - 30:
            problems.append("bamboo grove: the perch at (%d, %d) off its floor" % (
                p["x"], p["y"]))
        if math.hypot(p["x"] - start[0], p["y"] - start[1]) < PERCH_START - 1:
            problems.append("bamboo grove: the perch at (%d, %d) on the kart's start" % (
                p["x"], p["y"]))
    temple = arena.get("temple")
    if not temple or not [q for q in props if q[0] == grove and len(q) > 5 and
                          q[5] == SHRINE and math.hypot(q[1] - temple["x"],
                                                        q[2] - temple["y"]) < 1.5]:
        problems.append("bamboo grove: its shrine missing")
    elif math.hypot(temple["x"] - x, temple["y"] - y) > radius:
        problems.append("bamboo grove: its shrine off its floor")
    # (on the floor: its own pieces, the lanterns and the mist; the animals)
    own = {"bamboogrove", "dojowall", "helmist", "bamboo"} | ANIMALS
    strays = [(types[q[0]], q[1], q[2]) for q in props
              if math.hypot(q[1] - x, q[2] - y) < radius and types[q[0]] not in own]
    if strays:
        problems.append("bamboo grove: %d props on its floor, first: %s" % (
            len(strays), strays[0]))
    wall = [q for q in props if q[0] == grove and len(q) > 5 and q[5] == GIANT and
            radius + 20 < math.hypot(q[1] - x, q[2] - y) < radius + WALL_FROM +
            WALL_ROWS * WALL_ROW + 20]
    if len(wall) < 200:
        problems.append("bamboo grove: its wall of %d giant clumps only" % len(wall))
    # (a trail's ribbon from beyond its forest into its floor)
    trails = [r for r, style in zip(info["roads"], info.get("roadStyles", []))
              if style == "trail" and
              min(math.hypot(px - x, py - y) for px, py in r) < radius and
              max(math.hypot(px - x, py - y) for px, py in r) > radius + RING]
    if not trails:
        problems.append("bamboo grove: no trail into its clearing")
    counts = {}
    for q in props:
        if q[0] == grove and len(q) > 5:
            counts[q[5]] = counts.get(q[5], 0) + 1
    report["bamboo grove"] = (
        "clearing (%d, %d) r %d, way in %d°, floor %.1f px; %d perches (%s px high), "
        "shrine (%d, %d); pieces %s; wall %d giant clumps; %d trail" % (
            x, y, radius, arena["direction"], float(floor.mean()), len(perches),
            ", ".join("%.0f" % p["h"] for p in perches),
            (temple or {}).get("x", 0), (temple or {}).get("y", 0),
            ", ".join("%d: %d" % kv for kv in sorted(counts.items())), len(wall),
            len(trails)))
    return problems, report


#: The grove's ground (a decal, hub-decals.ts: `bare`, no grass under it): px a texel,
#: its colours (the clearing's moss, the forest's darker floor, earth and dead leaves
#: in patches), its edge fading out over DECAL_FADE px to the forest's outer edge
DECAL_PX = 4
DECAL_FADE = 140
MOSS = [(95, 128, 58), (84, 116, 52), (106, 140, 64)]
FLOOR = [(70, 98, 44), (62, 88, 40), (80, 106, 48)]
EARTH = (107, 96, 58)
LEAVES = (150, 146, 78)


def decal(grove, seed, trail_half, trail_color):
    """The grove's ground: (RGBA image, its decal entry), hub-decals.ts. The pink
    hills' grass under the bamboo replaced by moss (the clearing) and a dark green
    forest floor, patches of earth and dead leaves; no grass there (`bare`: its alpha
    over half), the forest's edge fading into the hills; its trail painted over it in
    the trails' colour (`trail_half` px wide each side: the decal covers the island's
    own trail paint)"""
    rng = np.random.default_rng(seed)
    radius = grove["radius"]
    reach = radius + RING + 32
    texels = int(np.ceil(2 * reach / DECAL_PX / 64)) * 64
    size = texels * DECAL_PX
    x0, y0 = grove["x"] - size / 2, grove["y"] - size / 2
    c = (np.arange(texels) + 0.5) * DECAL_PX - size / 2
    gx, gy = np.meshgrid(c, c)
    d = np.hypot(gx, gy)
    # (a coarse noise: patches ~40 px; a fine one: the texels' grain)
    coarse = ndimage.zoom(rng.random((texels // 10 + 2, texels // 10 + 2)), 10,
                          order=1)[:texels, :texels]
    fine = rng.random((texels, texels))
    rgb = np.zeros((texels, texels, 3))
    inside = d < radius + 18
    for k in range(3):
        moss = np.choose((fine * 3).astype(int), [m[k] for m in MOSS])
        floor = np.choose((fine * 3).astype(int), [f[k] for f in FLOOR])
        rgb[..., k] = np.where(inside, moss, floor)
        rgb[..., k] = np.where(coarse > 0.78, EARTH[k], rgb[..., k])
        rgb[..., k] = np.where((coarse < 0.2) & (fine > 0.55), LEAVES[k], rgb[..., k])
    # (the trail: its texels within its half width, in its colour, a little grain)
    pts = np.asarray(grove["path"], float) - [grove["x"], grove["y"]]
    near = np.full(d.shape, np.inf)
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a
        t = np.clip(((gx - a[0]) * ab[0] + (gy - a[1]) * ab[1]) /
                    max(float(ab @ ab), 1e-9), 0, 1)
        near = np.minimum(near, np.hypot(gx - a[0] - ab[0] * t, gy - a[1] - ab[1] * t))
    on = near < trail_half
    for k in range(3):
        rgb[..., k] = np.where(on, np.clip(trail_color[k] + (fine - 0.5) * 14, 0, 255),
                               rgb[..., k])
    t = np.clip((radius + RING - d) / DECAL_FADE, 0, 1)
    alpha = (t * t * (3 - 2 * t) * 255).astype(np.uint8)
    rgba = np.dstack([rgb.astype(np.uint8), alpha])
    from PIL import Image
    return (Image.fromarray(rgba, "RGBA"),
            {"x": int(round(x0)), "y": int(round(y0)), "size": int(size), "fade": 0,
             "bare": True})
