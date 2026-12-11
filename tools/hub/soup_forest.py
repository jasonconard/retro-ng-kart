"""
Forêt Potage (« une forêt où poussent les légumes géants », an outdoor race; its track
now laid into the island north-west of here, circuits.py; the great soup pot now in
the middle of its loop, potage_forest.py: `pot` False, a giant broccoli tree on the
hearth's mound in its place, OLD_HEARTH_TREE) dressed at its former site so it reads as its map on
arriving (src/assets/json/maps/soup-forest.json: a sunny green forest of huge old trees;
giant carrots, red toadstools and broccoli trees round its dirt track): the forest's
soup kitchen, where the vegetables grow too big to be picked, round the crossroads of
its two roads (the road from the village bending north-east to Valhalla, the road to
Frost Peak leaving it east).

The pieces at (x east, y south) px from the site:

- the relief: a low round mound west of the site, its top flat, its slopes eased into
  the forest floor, the great pot on it; the vegetable garden's plot south-west of it
  flattened to its median; both softly capped at MAX_RELIEF px, faded to nothing within
  ROAD_GAP of a road (the roads' profiles untouched: no fill) and TRAIL_GAP of a trail,
  never on the water;
- the great soup pot (`soupprop` 1, a landmark seen from afar): a cast-iron cauldron on
  three legs over a log fire (glowing at night) in a ring of hearth stones, full of an
  orange soup with carrot rounds and peas floating in it, a giant wooden ladle leaning
  out, steam puffing above; heaps of chopped vegetables (`soupprop` 8) round it, a ring
  of giant red toadstools (`mushroom`, the forest's own) round the clearing;
- the vegetable garden: giant carrots (`soupprop` 2: their orange shoulder out of a
  mound of soil, their tall feathery leaves) in rows on the flattened plot;
- giant broccoli trees (`soupprop` 4: a pale stalk branching into a dome of dark green
  florets) in groves round the crossroads, toadstools under them, a few wild carrots.

The plants and small things under the pieces are removed (the woods' variety, made
things and the other sites' pieces stay: a piece finds room round them).

island1_map.py's export calls dress_soup_forest after the other sites are dressed, the
woods' variety and the countryside's landmarks, before the footings: every other site,
road, trail and prop is laid before and stays where it was; its own random numbers
(SEED + 2035).
"""

import math

import numpy as np

#: The garden's reach round the site (px): nothing changed beyond it
REACH = 1100
#: px: the relief left alone within ROAD_GAP[0] of a road's centre, eased in by [1];
#: the same round the trails
ROAD_GAP = (80, 170)
TRAIL_GAP = (40, 110)
#: px: the most the ground is raised or lowered (softly)
MAX_RELIEF = 20
#: The hearth's mound: its centre off the site (px), its flat top's and foot's radius
#: (px), how far its top rises over the ground there (px)
HEARTH = (-430, 20)
HEARTH_TOP = 120
HEARTH_FOOT = 340
HEARTH_RISE = 12
#: The vegetable garden's plot: (x, y) of its centre off the site, its half sides (px),
#: eased over (px)
GARDEN = (-470, 470, 230, 130, 110)
#: The carrots' rows in it: rows, carrots per row, scale range %
CARROT_ROWS = (4, 6)
CARROT_SCALE = (115, 150)
#: The great pot's scale %, the vegetable heaps round it (count, ring px, scale range)
POT_SCALE = 220
#: Without the pot (moved to the circuit): a giant broccoli tree on the mound, scale %
OLD_HEARTH_TREE = 300
HEAPS = (4, 135, (130, 160))
#: The toadstools' ring round the clearing: count, ring px, scale range %
TOADSTOOLS = (11, 280, (110, 165))
#: The broccoli groves: (x, y) off the site, trees in each; their spread (px), scales
GROVES = [((-250, -430), 3), ((-760, -120), 3), ((-820, 380), 2), ((430, 320), 4),
          ((640, 60), 3), ((330, -620), 2), ((-120, 820), 3), ((520, 760), 2)]
GROVE_SPREAD = 150
BROCCOLI_SCALE = (150, 210)
#: Toadstools under each grove (count range), their scale range %; wild carrots (count)
GROVE_TOADSTOOLS = (1, 3)
SMALL_TOADSTOOLS = (90, 150)
WILD_CARROTS = 8
#: Two carrots standing by the site's arch, on its far side from the roads (px off
#: the site), their scale %
SITE_CARROTS = [(-210, -110), (-210, 120)]
SITE_CARROT_SCALE = 165
#: px kept from the roads' centre (the props' foot), from the site (its arch and light)
ROAD_KEEP = 70
SITE_KEEP = 170
#: The models' radius (model units) kept free round each, by variant / kind (as the
#: engine's island.ts SOLID_VARIANTS, a little more for the leaves and crowns)
RADIUS = {"pot": 26, "carrot": 7, "broccoli": 14, "heap": 6.5, "toadstool": 10}
#: Variant bits (the props' 6th number)
POT, CARROT, BROCCOLI, HEAP = 1, 2, 4, 8
#: The props removed under the pieces (their plants and small things)
CLEARED = {"pine", "oak", "birch", "bush", "fern", "flowers", "grass", "deadtree",
           "mushroom", "deadwood", "log", "rock", "boulder", "pebbles", "reed",
           "butterflies"}
#: The props kept (made things, the woods' variety, the other sites' pieces): the
#: pieces find room round them (their radius, model units)
KEPT_RADIUS = 10


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _polyline_dist(pts, X, Y):
    """The distance (px) from each (X, Y) px to the polyline"""
    pts = np.asarray(pts, float)
    best = np.full(X.shape, np.inf)
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        d = b - a
        t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1]))
    return best


def _disc(x, y, r, cell, rows, cols):
    """The cells (j, i arrays) within r px of (x, y) px (at least the one under it)"""
    r = max(r, cell * 0.5)
    a0, a1 = max(0, int((x - r) // cell)), min(cols, int((x + r) // cell) + 2)
    b0, b1 = max(0, int((y - r) // cell)), min(rows, int((y + r) // cell) + 2)
    jj, ii = np.mgrid[b0:b1, a0:a1]
    inside = np.hypot(ii * cell - x, jj * cell - y) <= r
    return jj[inside], ii[inside]


def dress_soup_forest(fin, props, prop_types, cell, site, trails, scale_k, seed,
                      pot=True):
    """Forêt Potage's soup kitchen at its site (map px): the mound, the great pot, the
    garden, the broccoli groves and the rest (see above). `trails`: px polylines;
    `scale_k`: the props drawn this much bigger; `pot` False: no pot here (a giant
    broccoli tree on its mound). Returns the props (the plants under the pieces
    removed, its own added)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)

    # --- The window round the site (cells)
    i0, i1 = max(0, int((site[0] - REACH) // cell)), min(cols, int((site[0] + REACH) // cell) + 1)
    j0, j1 = max(0, int((site[1] - REACH) // cell)), min(rows, int((site[1] + REACH) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    X, Y = I * cell, J * cell

    # --- The relief: the hearth's mound and the garden's plot, eased out, never near
    # the roads, the trails or the water
    road_px = fin["road_dist"][win] * cell
    trail_px = np.full(X.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])) > REACH + 400:
            continue
        trail_px = np.minimum(trail_px, _polyline_dist(pts, X, Y))
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win] | fin["lava"][win] | fin["road"][win]
    fade = smoothstep(*ROAD_GAP, road_px) * smoothstep(*TRAIL_GAP, trail_px) * ~keep_out
    # (and to nothing at the window's edge)
    fade *= 1 - smoothstep(REACH - 200, REACH - 40, np.hypot(X - site[0], Y - site[1]))
    h0 = h[win].copy()
    hw = h0.copy()
    hearth = site + HEARTH
    d = np.hypot(X - hearth[0], Y - hearth[1])
    level = float(np.median(h0[d < HEARTH_TOP])) + HEARTH_RISE
    w = 1 - smoothstep(HEARTH_TOP, HEARTH_FOOT, d)
    hw = hw + MAX_RELIEF * np.tanh((level - hw) / MAX_RELIEF) * w * fade
    gx, gy, ghx, ghy, ease = GARDEN
    garden = site + (gx, gy)
    dx = np.maximum(np.abs(X - garden[0]) - ghx, 0)
    dy = np.maximum(np.abs(Y - garden[1]) - ghy, 0)
    plot = float(np.median(h0[(dx == 0) & (dy == 0)]))
    w = 1 - smoothstep(0, ease, np.hypot(dx, dy))
    hw = hw + MAX_RELIEF * np.tanh((plot - hw) / MAX_RELIEF) * w * fade
    h[win] = hw
    delta = hw - h0

    # --- The props: their pieces placed where free, the plants under them removed
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    road_full = fin["road_dist"] * cell
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    taken = np.zeros_like(hard)
    for p in props:
        if p[0] not in cleared and abs(p[1] - site[0]) < REACH + 100 and \
                abs(p[2] - site[1]) < REACH + 100:
            r = KEPT_RADIUS * scale_k * p[3] / 100
            jj, ii = _disc(p[1], p[2], r, cell, rows, cols)
            taken[jj, ii] = True
    soupprop = prop_types.index("soupprop")
    mushroom = prop_types.index("mushroom")
    out = []
    discs = []
    counts = {}

    def place(kind, x, y, scale, rot):
        """A piece of `kind` at (x, y) if its disc is free (taken then)"""
        rad = RADIUS[kind] * scale_k * scale / 100
        if math.hypot(x - site[0], y - site[1]) > REACH - rad or \
                math.hypot(x - site[0], y - site[1]) < SITE_KEEP + rad:
            return False
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        if road_full[j, i] < ROAD_KEEP + rad * 0.6:
            return False
        jj, ii = _disc(x, y, rad, cell, rows, cols)
        if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
            return False
        taken[jj, ii] = True
        discs.append((x, y, rad))
        if kind == "toadstool":
            out.append([mushroom, int(round(x)), int(round(y)), int(scale),
                        int(round(rot)) % 360])
        else:
            bit = {"pot": POT, "carrot": CARROT, "broccoli": BROCCOLI, "heap": HEAP}[kind]
            out.append([soupprop, int(round(x)), int(round(y)), int(scale),
                        int(round(rot)) % 360, bit])
        counts[kind] = counts.get(kind, 0) + 1
        return True

    def place_near(kind, x, y, scale, rot, tries=12, spread=40):
        for k in range(tries):
            ox, oy = (0, 0) if k == 0 else rng.uniform(-spread, spread, 2)
            if place(kind, x + ox, y + oy, scale, rot):
                return True
        return False

    # The great pot on its mound, its ladle toward the site; the heaps round it
    if pot:
        place_near("pot", *hearth, POT_SCALE, facing(*(site - hearth)), spread=60)
    else:
        place_near("broccoli", *hearth, OLD_HEARTH_TREE, facing(*(site - hearth)),
                   spread=60)
    n, ring, scales = HEAPS
    a0 = rng.uniform(0, 2 * math.pi)
    for k in range(n):
        a = a0 + k / n * 2 * math.pi
        p = hearth + np.array([math.cos(a), math.sin(a)]) * ring
        place_near("heap", *p, int(rng.uniform(*scales)), rng.uniform(0, 360), spread=25)
    # (the toadstools' ring round the clearing)
    n, ring, scales = TOADSTOOLS
    a0 = rng.uniform(0, 2 * math.pi)
    for k in range(n):
        a = a0 + (k + rng.uniform(-0.2, 0.2)) / n * 2 * math.pi
        p = hearth + np.array([math.cos(a), math.sin(a)]) * ring * rng.uniform(0.9, 1.1)
        place_near("toadstool", *p, int(rng.uniform(*scales)), rng.uniform(0, 360),
                   spread=35)

    # The vegetable garden: the carrots in rows
    n_rows, per_row = CARROT_ROWS
    for r_ in range(n_rows):
        for c_ in range(per_row):
            x = garden[0] - ghx + (c_ + 0.5) * 2 * ghx / per_row + rng.uniform(-8, 8)
            y = garden[1] - ghy + (r_ + 0.5) * 2 * ghy / n_rows + rng.uniform(-6, 6)
            place_near("carrot", x, y, int(rng.uniform(*CARROT_SCALE)),
                       rng.uniform(0, 360), tries=4, spread=14)

    # The two carrots by the site's arch
    for dx_, dy_ in SITE_CARROTS:
        place_near("carrot", *(site + (dx_, dy_)), SITE_CARROT_SCALE,
                   rng.uniform(0, 360), spread=30)

    # The broccoli groves, toadstools under them
    for (gx_, gy_), n in GROVES:
        centre = site + (gx_, gy_)
        for _ in range(n):
            a, r = rng.uniform(0, 2 * math.pi), GROVE_SPREAD * math.sqrt(rng.uniform())
            place_near("broccoli", *(centre + np.array([math.cos(a), math.sin(a)]) * r),
                       int(rng.uniform(*BROCCOLI_SCALE)), rng.uniform(0, 360), spread=60)
        for _ in range(int(rng.integers(GROVE_TOADSTOOLS[0], GROVE_TOADSTOOLS[1] + 1))):
            a, r = rng.uniform(0, 2 * math.pi), GROVE_SPREAD * rng.uniform(0.6, 1.3)
            place_near("toadstool", *(centre + np.array([math.cos(a), math.sin(a)]) * r),
                       int(rng.uniform(*SMALL_TOADSTOOLS)), rng.uniform(0, 360),
                       spread=40)

    # A few wild carrots in the forest round the crossroads
    for _ in range(WILD_CARROTS * 4):
        if counts.get("wild", 0) >= WILD_CARROTS:
            break
        a, r = rng.uniform(0, 2 * math.pi), rng.uniform(300, REACH - 80)
        if place("carrot", *(site + np.array([math.cos(a), math.sin(a)]) * r),
                 int(rng.uniform(*CARROT_SCALE)), rng.uniform(0, 360)):
            counts["wild"] = counts.get("wild", 0) + 1

    # The plants and small things under the pieces removed
    def under(x, y):
        return any(math.hypot(x - cx, y - cy) < r + 8 for cx, cy, r in discs)

    removed = len(props)
    props = [p for p in props if not (p[0] in cleared and
                                      abs(p[1] - site[0]) < REACH + 50 and
                                      abs(p[2] - site[1]) < REACH + 50 and
                                      under(p[1], p[2]))]
    removed -= len(props)
    print("soup forest: mound (%d, %d) top %.0f px, plot %.0f px; relief %+.0f..%+.0f px; "
          "%d plants removed; %s" % (hearth[0], hearth[1], level, plot, delta.min(),
                                     delta.max(), removed,
                                     ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return props + out


#: The great pot's fire lighting the ground, the hearth and the pot's belly round it at
#: night (the island's glow map, a box of its own): its color (sRGB), its strength (a
#: splash's peak, before the exposure), its spread (cells, a gaussian), the box's half
#: size (cells)
FIRE_TINT = (255, 138, 52)
FIRE_POWER = 1.6
FIRE_SPREAD = 3.2
FIRE_BOX = 14


def hearth_light(props, prop_types, cell, exposure, strongest):
    """The light the great pot's fire casts round it (linear RGB, a pixel per cell,
    as island1_map.py's glow maps) and its box (cells: x, y, width, height); (None,
    None) without a pot. `exposure`, `strongest`: the glow maps' (light = strongest *
    (1 - exp(-sum * exposure)))"""
    kind = prop_types.index("soupprop")
    pot = next((p for p in props if p[0] == kind and len(p) > 5 and p[5] == POT), None)
    if pot is None:
        return None, None
    ci, cj = int(round(pot[1] / cell)), int(round(pot[2] / cell))
    n = 2 * FIRE_BOX + 1
    jj, ii = np.mgrid[0:n, 0:n] - FIRE_BOX
    # (the pot's model scaled, its hearth's ring ~ the light's spread)
    spread = FIRE_SPREAD * pot[3] / POT_SCALE
    splash = np.exp(-(ii ** 2 + jj ** 2) / (2 * spread ** 2)) * FIRE_POWER
    tint = (np.array(FIRE_TINT, float) / 255) ** 2.2
    light = strongest * (1 - np.exp(-splash[..., None] * tint * exposure))
    return light, (ci - FIRE_BOX, cj - FIRE_BOX, n, n)
