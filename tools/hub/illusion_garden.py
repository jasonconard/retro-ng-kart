"""
Route des illusions (« une route de montagne sous la lune », an outdoor race not laid
into the island: the decals all used) dressed at its site so it reads as its map on
arriving (src/assets/json/maps/illusions.json: its background, purple mountains and
dark pines under a huge moon; gilded mirrors round its track, lit pink at night): a
garden of illusions on the salt flat at the end of its two roads, strange by day as by
night:

- the relief: a belvedere, a round mound rising over the flat east of the site (its top
  flat, its slopes eased into the ground, faded out round the roads: the two roads in
  are untouched, never a fill);
- an alley of arches to nowhere (`impossible`, variant 2: their doorways hung with
  another sky, high enough to drive under) from the site up the belvedere's slope, moon
  lanterns (`monolith`, variant 4) along it and round the belvedere's rim;
- an endless stair on the belvedere's top (`impossible`, variant 1: four flights
  climbing round a square, the last arriving over the first landing), another on the
  flat; cubes balanced on one corner (`impossible`, variant 4);
- standing mirrors in a ring round the site, facing it (`monolith`, variant 2: the
  circuit's mirrors), polished monoliths mirroring the sky (`monolith`, variant 1);
- floating rocks hovering and circling slowly (`floatrock`, moved in the vertex
  shader as the wildlife: nothing stops the kart under them).

island1_map.py's export calls dress_illusion_garden last, after Lava Works' valley:
every other site, road, trail and prop is laid before and stays where it was (the
garden's plants removed); its own random numbers (SEED + 2027).
"""

import math

import numpy as np

#: The garden: its centre off the site (px, map x east, y south), its reach (px)
CENTRE = (380, -80)
REACH = 900
#: The belvedere: its centre off the site (px), its flat top's and foot's radius (px),
#: how far its top rises over the ground there (px), its edge's noise (share)
BELVEDERE = (720, -330)
TOP = 150
FOOT = 440
RISE = 55
EDGE_NOISE = 0.08
#: px: the relief faded out round the roads
ROAD_GAP = (160, 420)
#: The arches' alley: from this point off the site to the belvedere's rim, this many
#: arches (scale %), lanterns between them this far to each side (px)
ALLEY_FROM = (230, -30)
ARCHES = 4
ARCH_SCALE = 130
ALLEY_LANTERN = 46
#: The moon lanterns round the belvedere's rim: this many, this far in from it (px)
RIM_LANTERNS = 7
RIM_IN = 22
#: The endless stairs: on the belvedere (scale %), others off the site (x, y, scale)
STAIR_TOP = 160
STAIRS = [(880, 400, 120)]
#: The cubes on their corner: (x, y px off the site, scale %)
CUBES = [(540, 470, 140), (-380, 330, 125), (1020, -560, 150)]
#: The mirrors round the site: their ring's radius (px), the angles tried, scale %
MIRROR_RING = 270
MIRRORS = 12
MIRROR_SCALE = 115
#: The monoliths: (x, y px off the site), scale range %
MONOLITHS = [(500, 250), (280, 430), (780, 130), (1000, -80), (-120, 400), (60, 640),
             (420, -560), (1180, 160)]
MONOLITH_SCALE = (105, 140)
#: The floating rocks: this many, at least this far apart (px), scale range %; a few
#: round the belvedere's stair (px from it)
FLOAT_ROCKS = 16
FLOAT_APART = 150
FLOAT_SCALE = (140, 230)
STAIR_ROCKS = (3, 150)
#: px kept from the roads (the props' foot), from the site (its arch, its light column)
ROAD_KEEP = 60
SITE_KEEP = 170
#: The models' radius (model units) kept free round each, by kind
RADIUS = {"stair": 22, "arch": 18, "cube": 15, "mirror": 6, "monolith": 8,
          "lantern": 4}
#: Variant bits (the props' 6th number)
STAIR, ARCH, CUBE = 1, 2, 4
SLAB, MIRROR, LANTERN = 1, 2, 4
#: The props removed from the garden: its plants and small things (rocks kept)
CLEARED = {"cactus", "deadtree", "bush", "bones", "deadwood", "log", "grass",
           "flowers", "pebbles", "mushroom", "butterflies"}


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def dress_illusion_garden(fin, props, prop_types, cell, site, footprint, scale_k,
                          seed):
    """Route des illusions' garden at its site (map px): the belvedere, the arches, the
    stairs, the mirrors and the rest (see above). `footprint(x, y, rot, hx, hy,
    margin)`: the cells under a footprint; `scale_k`: the props drawn this much bigger.
    Returns the props (the garden's plants removed, its own added)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)
    centre = site + CENTRE
    bel = site + BELVEDERE

    # --- The belvedere: its top flat, its slopes eased into the ground
    reach = FOOT * (1 + EDGE_NOISE) + cell
    i0, i1 = max(0, int((bel[0] - reach) // cell)), min(cols, int((bel[0] + reach) // cell) + 1)
    j0, j1 = max(0, int((bel[1] - reach) // cell)), min(rows, int((bel[1] + reach) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    X, Y = I * cell, J * cell
    ang = np.arctan2(Y - bel[1], X - bel[0])
    phase = rng.uniform(0, 2 * math.pi, 3)
    wobble = 1 + EDGE_NOISE * (np.sin(3 * ang + phase[0]) * 0.6 +
                               np.sin(5 * ang + phase[1]) * 0.4)
    d = np.hypot(X - bel[0], Y - bel[1]) / wobble
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win] | fin["road"][win] | fin["lava"][win]
    top_m = (d < TOP) & ~keep_out
    level = float(np.median(h[win][top_m])) + RISE
    w = 1 - smoothstep(TOP, FOOT, d)
    w *= smoothstep(*ROAD_GAP, fin["road_dist"][win] * cell)
    raised = h[win] + (level - h[win]) * w
    h[win] = np.where(keep_out, h[win], np.maximum(h[win], raised))

    # --- The props: the garden's plants removed, the rocks left in it kept clear
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}

    def in_garden(x, y):
        return math.hypot(x - centre[0], y - centre[1]) < REACH

    props = [p for p in props if not (p[0] in cleared and in_garden(p[1], p[2]))]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    taken = np.zeros_like(hard)
    for p in props:
        if in_garden(p[1], p[2]):
            jj, ii = footprint(p[1], p[2], 0, 10, 10, 0)
            taken[jj, ii] = True
    out = []
    impossible, monolith = prop_types.index("impossible"), prop_types.index("monolith")
    floatrock = prop_types.index("floatrock")

    def road_px(x, y):
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        return fin["road_dist"][j, i] * cell

    def place(kind, x, y, scale, rot, flatten=False):
        """A prop of `kind` at (x, y) if its disc is free (taken then); its ground
        flattened under it (the stairs, the arches)"""
        rad = RADIUS[kind] * scale_k * scale / 100
        if math.hypot(x - site[0], y - site[1]) < SITE_KEEP + rad or \
                road_px(x, y) < ROAD_KEEP + rad * 0.5:
            return False
        # (at least the point under it: a lantern is thinner than a cell)
        jj, ii = footprint(x, y, 0, max(rad, cell * 0.5), max(rad, cell * 0.5), 0)
        if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
            return False
        if flatten:
            target = float(np.median(h[jj, ii]))
            rj, ri = footprint(x, y, 0, rad, rad, cell * 3)
            free = ~hard[rj, ri]
            h[rj[free], ri[free]] = h[rj[free], ri[free]] * 0.5 + target * 0.5
            h[jj, ii] = target
        taken[jj, ii] = True
        hue = {"stair": STAIR, "arch": ARCH, "cube": CUBE, "mirror": MIRROR,
               "monolith": SLAB, "lantern": LANTERN}[kind]
        out.append([impossible if kind in ("stair", "arch", "cube") else monolith,
                    int(round(x)), int(round(y)), int(scale), int(round(rot)) % 360, hue])
        return True

    # The endless stair on the belvedere's top, the others on the flat
    place("stair", *bel, STAIR_TOP, rng.uniform(0, 90), True)
    for dx, dy, scale in STAIRS:
        place("stair", *(site + (dx, dy)), scale, rng.uniform(0, 90), True)

    # The alley of arches from the site up to the belvedere's rim (driven through:
    # their opening across the way), lanterns between them on either side
    start = site + ALLEY_FROM
    toward = (site - bel) / np.hypot(*(site - bel))
    end = bel + toward * (TOP - 10)
    way = end - start
    rot = facing(*way)
    side = np.array([-way[1], way[0]]) / np.hypot(*way)
    for k in range(ARCHES):
        place("arch", *(start + way * k / (ARCHES - 1)), ARCH_SCALE, rot, True)
    for k in range(ARCHES - 1):
        mid = start + way * (k + 0.5) / (ARCHES - 1)
        for s in (-1, 1):
            place("lantern", *(mid + side * s * ALLEY_LANTERN), 100, rot + 90 * s)

    # The moon lanterns round the belvedere's rim (not across the alley's way in)
    a0 = math.atan2(toward[1], toward[0])
    for k in range(RIM_LANTERNS):
        a = a0 + (k + 0.5) / RIM_LANTERNS * 2 * math.pi
        p = bel + np.array([math.cos(a), math.sin(a)]) * (TOP - RIM_IN)
        place("lantern", *p, 100, facing(*(bel - p)) + 90)

    # The cubes balanced on their corner
    for dx, dy, scale in CUBES:
        place("cube", *(site + (dx, dy)), scale, rng.uniform(0, 120))

    # The mirrors in a ring round the site, facing it
    for k in range(MIRRORS):
        a = k / MIRRORS * 2 * math.pi
        p = site + np.array([math.cos(a), math.sin(a)]) * MIRROR_RING
        place("mirror", *p, MIRROR_SCALE, facing(*(site - p)))

    # The polished monoliths, turned at random
    for dx, dy in MONOLITHS:
        place("monolith", *(site + (dx, dy)), int(rng.uniform(*MONOLITH_SCALE)),
              rng.uniform(0, 360))

    # The floating rocks: a few round the belvedere's stair, the others over the garden
    rocks = []

    def float_rock(x, y):
        if not in_garden(x, y) or road_px(x, y) < ROAD_KEEP or \
                math.hypot(x - site[0], y - site[1]) < SITE_KEEP or \
                any(math.hypot(x - rx, y - ry) < FLOAT_APART for rx, ry in rocks):
            return
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        if hard[j, i]:
            return
        rocks.append((x, y))
        out.append([floatrock, int(round(x)), int(round(y)),
                    int(rng.uniform(*FLOAT_SCALE)), int(rng.integers(360)),
                    int(rng.integers(3))])

    n, dist = STAIR_ROCKS
    for k in range(n):
        a = rng.uniform(0, 2 * math.pi)
        float_rock(*(bel + np.array([math.cos(a), math.sin(a)]) * dist))
    for _ in range(FLOAT_ROCKS * 6):
        if len(rocks) >= FLOAT_ROCKS:
            break
        a, r = rng.uniform(0, 2 * math.pi), REACH * math.sqrt(rng.uniform(0.04, 0.9))
        float_rock(*(centre + np.array([math.cos(a), math.sin(a)]) * r))

    counts = {}
    names = {(impossible, STAIR): "stair", (impossible, ARCH): "arch",
             (impossible, CUBE): "cube", (monolith, SLAB): "monolith",
             (monolith, MIRROR): "mirror", (monolith, LANTERN): "lantern"}
    for p in out:
        key = names.get((p[0], p[5]), prop_types[p[0]])
        counts[key] = counts.get(key, 0) + 1
    print("illusion garden: belvedere (%d, %d) top %.0f px, %s" % (
        bel[0], bel[1], level, ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return props + out
