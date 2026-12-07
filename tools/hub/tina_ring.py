"""
Circuit Tina (« Grand circuit · Tribunes », an outdoor race not laid into the island:
tools/circuit_specs.py, a classic racetrack, red and white kerbs, flags and tyre walls,
walled stands) dressed at its site so it reads as its map on arriving: the circuit's
practice ring in the meadow south-west of the crossroads where the roads from the
village, Retro City and the Soirée de Gala meet, a racing venue seen from afar.

The pieces at (x east, y south) px from the site:

- the relief: the ring's ground (a stadium shape round its two straights, out to its
  stands) flattened toward its median, softly capped at MAX_RELIEF px, eased out over
  EASE px, faded to nothing within ROAD_GAP of a road (the roads' profiles untouched)
  and TRAIL_GAP of a trail, never on the water;
- the practice ring: two straights along x joined by two half circles, laid in track
  sections (`tinaprop` 1: dark asphalt, red and white kerbs on both edges, flat: the
  kart drives on them) end to end along its centreline, the ground levelled exactly
  under them (the meadow's grass still pokes through: the decals are all used, and a
  paved biome would bring the city's weather);
- the timing tower (`tinastand` 2, a landmark seen from afar: a white column, its
  position board lit at night, a chequered crown) in the infield by the east bend;
- the covered grandstand (`tinastand` 1, a landmark too) outside the south straight,
  its seats and crowd toward the track; the start gantry (`tinastand` 8, its red start
  lights lit at night) over that straight, chequered flags (`tinaprop` 4) at its feet;
  the pit building (`tinastand` 4: garages lit at night, the race control's glass room)
  in the infield facing the straight, the podium (`tinaprop` 32) beside it;
- tyre walls (`tinaprop` 2) round the outside of the bends, billboards (`tinaprop` 16,
  their strip light lit at night) along the north straight facing it, floodlight masts
  (`tinaprop` 8, lit at night) round the ring turned toward it;
- by the site: chequered flags and tyre walls round its arch, billboards along the
  roads leaving it (none on a road: ROAD_KEEP).

The plants and small things under the pieces are removed (the farms' fields and
fences, the houses, made things and the other sites' pieces stay: a piece finds room
round them or is left out; the track's sections, the gantry and the grandstand are laid
first, in any case: the ring's ground holds none of those).

island1_map.py's export calls dress_tina after the other dressed sites (before the
footings): every other site, road, trail and prop is laid before and stays where it
was; its own random numbers (SEED + 2040).
"""

import math

import numpy as np

from neon_rooftop import splash_light

#: The venue's reach round the site (px): nothing changed beyond it
REACH = 1350
#: px: the relief left alone within ROAD_GAP[0] of a road's centre, eased in by [1];
#: the same round the trails
ROAD_GAP = (80, 170)
TRAIL_GAP = (40, 110)
#: px: the most the ground is raised or lowered (softly)
MAX_RELIEF = 30
#: The ring: its centre off the site (px), its straights' half length along x (px),
#: its bends' radius (px, the track's centreline)
RING = (-600, 560)
STRAIGHT = 220
BEND = 190
#: The flattened ground: out to this far from the ring's centreline segment (px, the
#: stands within), eased over (px)
PLOT = 285
EASE = 130
#: The track's sections: their scale %, their step along the centreline (px: 24 model
#: units long drawn at HUB_PROP_SCALE, a little overlapping)
TRACK_SCALE = 100
TRACK_STEP = 30
#: The track's half width (model units, hub-props.ts: kerbs included)
TRACK_HALF = 17
#: px: the ground levelled exactly under the track out to this far past its edge,
#: eased over the next TRACK_EASE px
TRACK_LEVEL = 6
TRACK_EASE = 50
#: The grandstand: its scale, its gap from the track's edge (px); the pits: their
#: centre off the ring's centre along x, scale, gap from the track's edge (px)
STAND = (140, 14)
PITS = (-40, 120, 18)
#: The timing tower: off the ring's centre (px), scale; the podium's, scale
TOWER = ((165, 30), 135)
PODIUM = ((-215, 95), 140)
#: The start gantry: along the south straight off the ring's centre (px), scale; the
#: flags at its feet: their gap out of the track (px), scale
GANTRY = (70, 100)
GANTRY_FLAGS = (22, 120)
#: The tyre walls round the bends' outside: their gap out of the track (px), the arc
#: they cover (degrees each side of the bend's apex), their step (px), scale
TYRES = (22, 75, 34, 120)
#: The billboards along the north straight: their gap out of the track (px), along x
#: (px off the ring's centre), scale
BOARDS = (26, [-150, -50, 50, 150], 130)
#: The floodlight masts: their gap out of the track (px), their count round the ring,
#: scale
LIGHTS = (70, 10, 125)
#: By the site: the flags (px off the site), the tyre walls (px off the site), the
#: billboards along the roads (px from the site along each road leaving it, px aside)
SITE_FLAGS = [(-120, 120), (130, -110), (-140, -110)]
SITE_TYRES = [(-175, 60), (95, 140)]
SITE_BOARDS = ([260, 520], 95)
SITE_SCALE = 120
#: px kept from the roads' centre (the props' foot), from the site (its arch and light),
#: from a trail
ROAD_KEEP = 70
SITE_KEEP = 110
TRAIL_KEEP = 30
#: The models' radius (model units) kept free round each, by kind (as the engine's
#: island.ts SOLID_VARIANTS)
RADIUS = {"stand": 38, "tower": 6, "pits": 30, "gantry": 21, "track": 14, "tyres": 6.3,
          "flag": 2, "light": 3, "board": 7.2, "podium": 7}
#: Variant bits (the props' 6th number): tinastand's, tinaprop's
STAND_BIT, TOWER_BIT, PITS_BIT, GANTRY_BIT = 1, 2, 4, 8
VARIANT = {"stand": ("tinastand", STAND_BIT), "tower": ("tinastand", TOWER_BIT),
           "pits": ("tinastand", PITS_BIT), "gantry": ("tinastand", GANTRY_BIT),
           "track": ("tinaprop", 1), "tyres": ("tinaprop", 2), "flag": ("tinaprop", 4),
           "light": ("tinaprop", 8), "board": ("tinaprop", 16),
           "podium": ("tinaprop", 32)}
#: The props removed under the pieces (their plants and small things)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fern", "woodland"}
#: The props kept (made things, the farms' fields and fences, the other sites'
#: pieces): the pieces find room round them (their radius, model units)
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
    best = np.full(np.shape(X), np.inf)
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


def ring_points(centre, step):
    """The ring's centreline every `step` px: (point, outward normal) pairs, from the
    south straight's west end eastward, round the east bend, the north straight
    westward and the west bend"""
    cx, cy = centre
    out = []
    n = max(1, int(round(2 * STRAIGHT / step)))
    for k in range(n):
        out.append(((cx - STRAIGHT + k * 2 * STRAIGHT / n, cy + BEND), (0.0, 1.0)))
    m = max(2, int(round(math.pi * BEND / step)))
    for k in range(m):
        a = math.pi / 2 - k * math.pi / m
        out.append(((cx + STRAIGHT + math.cos(a) * BEND, cy + math.sin(a) * BEND),
                    (math.cos(a), math.sin(a))))
    for k in range(n):
        out.append(((cx + STRAIGHT - k * 2 * STRAIGHT / n, cy - BEND), (0.0, -1.0)))
    for k in range(m):
        a = -math.pi / 2 - k * math.pi / m
        out.append(((cx - STRAIGHT + math.cos(a) * BEND, cy + math.sin(a) * BEND),
                    (math.cos(a), math.sin(a))))
    return out


def dress_tina(fin, props, prop_types, cell, site, trails, scale_k, seed):
    """Circuit Tina's practice ring at its site (map px): the flattened ground, the
    track, the stands, the tower, the pits and the rest (see above). `trails`: px
    polylines; `scale_k`: the props drawn this much bigger. Returns the props (the
    plants under the pieces removed, its own added)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)
    centre = site + RING
    half = TRACK_HALF * scale_k * TRACK_SCALE / 100

    # --- The window round the site (cells)
    i0, i1 = max(0, int((site[0] - REACH) // cell)), min(cols, int((site[0] + REACH) // cell) + 1)
    j0, j1 = max(0, int((site[1] - REACH) // cell)), min(rows, int((site[1] + REACH) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    X, Y = I * cell, J * cell

    # --- The relief: the ring's plot flattened toward its median, eased out, never
    # near the roads, the trails or the water
    road_px = fin["road_dist"][win] * cell
    near_trails = [np.asarray(t, float) for t in trails
                   if np.min(np.hypot(np.asarray(t, float)[:, 0] - site[0],
                                      np.asarray(t, float)[:, 1] - site[1])) < REACH + 400]
    trail_px = np.full(X.shape, np.inf)
    for pts in near_trails:
        trail_px = np.minimum(trail_px, _polyline_dist(pts, X, Y))
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win] | fin["lava"][win] | fin["road"][win]
    fade = smoothstep(*ROAD_GAP, road_px) * smoothstep(*TRAIL_GAP, trail_px) * ~keep_out
    fade *= 1 - smoothstep(REACH - 200, REACH - 40, np.hypot(X - site[0], Y - site[1]))
    h0 = h[win].copy()
    spine = [centre - (STRAIGHT, 0), centre + (STRAIGHT, 0)]
    d = _polyline_dist(spine, X, Y)
    on_track = np.abs(d - BEND) < half
    level = float(np.median(h0[on_track]))
    w = 1 - smoothstep(PLOT, PLOT + EASE, d)
    hw = h0 + MAX_RELIEF * np.tanh((level - h0) / MAX_RELIEF) * w * fade
    # (the track's band levelled exactly: the sections lie flat on it)
    band = np.abs(d - BEND) - half
    hw = hw + (level - hw) * (1 - smoothstep(TRACK_LEVEL, TRACK_LEVEL + TRACK_EASE,
                                             band)) * fade
    h[win] = hw
    delta = hw - h0
    rest = hw[on_track]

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
    out = []
    discs = []
    counts = {}

    def trail_near(x, y, r):
        return any(_polyline_dist(pts, x, y) < TRAIL_KEEP + r for pts in near_trails)

    def place(kind, x, y, scale, rot, free=False):
        """A piece of `kind` at (x, y) if its disc is free (taken then); `free`: laid
        whatever is there (the track and the gantry over it)"""
        rad = RADIUS[kind] * scale_k * scale / 100
        dist = math.hypot(x - site[0], y - site[1])
        if dist > REACH - rad or dist < SITE_KEEP + rad * 0.5:
            return False
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        if road_full[j, i] < ROAD_KEEP + rad * 0.6 or trail_near(x, y, rad * 0.6):
            return False
        jj, ii = _disc(x, y, rad, cell, rows, cols)
        if len(jj) == 0 or hard[jj, ii].any() or (not free and taken[jj, ii].any()):
            return False
        taken[jj, ii] = True
        discs.append((x, y, rad))
        t, bit = VARIANT[kind]
        out.append([prop_types.index(t), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360, bit])
        counts[kind] = counts.get(kind, 0) + 1
        return True

    def place_near(kind, x, y, scale, rot, tries=10, spread=30):
        for k in range(tries):
            ox, oy = (0, 0) if k == 0 else rng.uniform(-spread, spread, 2)
            if place(kind, x + ox, y + oy, scale, rot):
                return True
        return False

    # The track: its sections along the centreline, the kerbs across (model x along it)
    for (x, y), (nx, ny) in ring_points(centre, TRACK_STEP):
        place("track", x, y, TRACK_SCALE, facing(nx, ny), free=True)
    # The start gantry over the south straight, its legs either side (model y along x)
    gx, gscale = GANTRY
    gantry = centre + (gx, BEND)
    place("gantry", *gantry, gscale, facing(1, 0), free=True)
    gap, fscale = GANTRY_FLAGS
    for s in (-1, 1):
        place_near("flag", gantry[0] + rng.uniform(-14, 14), gantry[1] + s * (half + gap),
                   fscale, facing(0, -s), spread=10)

    # The grandstand outside the south straight, toward the track
    sscale, sgap = STAND
    stand_y = BEND + half + sgap + 13 * scale_k * sscale / 100
    place("stand", centre[0], centre[1] + stand_y, sscale, facing(0, -1), free=True)
    # The pits in the infield, toward the south straight; the podium; the tower
    px_, pscale, pgap = PITS
    pits_y = BEND - half - pgap - 9 * scale_k * pscale / 100
    place_near("pits", centre[0] + px_, centre[1] + pits_y, pscale, facing(0, 1),
               spread=15)
    (ox, oy), pscale = PODIUM
    place_near("podium", centre[0] + ox, centre[1] + oy, pscale, facing(0, 1), spread=20)
    (ox, oy), tscale = TOWER
    place_near("tower", centre[0] + ox, centre[1] + oy, tscale,
               facing(*(site - centre)), spread=25)

    # The tyre walls round the bends' outside (model x along the track)
    tgap, arc, tstep, tyscale = TYRES
    r = BEND + half + tgap
    n = int(math.radians(2 * arc) * r / tstep)
    for end, apex in ((1, 0.0), (-1, math.pi)):
        c = centre + (end * STRAIGHT, 0)
        for k in range(n + 1):
            a = apex + math.radians(-arc + 2 * arc * k / n)
            p = c + np.array([math.cos(a), math.sin(a)]) * r
            place("tyres", *p, tyscale, facing(math.cos(a), math.sin(a)))
    # The billboards along the north straight, facing it
    bgap, bxs, bscale = BOARDS
    for bx in bxs:
        place_near("board", centre[0] + bx, centre[1] - BEND - half - bgap, bscale,
                   facing(0, 1), spread=12)
    # The floodlight masts round the ring, their lamps toward it
    lgap, ln, lscale = LIGHTS
    pts = ring_points(centre, 8)
    for k in range(ln):
        (x, y), (nx, ny) = pts[int((k + 0.5) / ln * len(pts))]
        place_near("light", x + nx * (half + lgap), y + ny * (half + lgap), lscale,
                   facing(-nx, -ny), spread=20)

    # By the site: flags, tyre walls, billboards along the roads leaving it
    for dx, dy in SITE_FLAGS:
        place_near("flag", *(site + (dx, dy)), SITE_SCALE, facing(dx, dy), spread=25)
    for dx, dy in SITE_TYRES:
        place_near("tyres", *(site + (dx, dy)), SITE_SCALE, facing(dx, dy), spread=25)
    dists, aside = SITE_BOARDS
    # (the ways the roads leave the site: the middles of the runs of directions on a
    # road at the first board's distance)
    hits = []
    for a in range(0, 360, 3):
        p = site + np.array([math.cos(math.radians(a)), math.sin(math.radians(a))]) * dists[0]
        hits.append(bool(fin["road"][int(round(p[1] / cell)), int(round(p[0] / cell))]))
    ways = []
    start = hits.index(False) if False in hits else 0
    run = []
    for k in range(1, len(hits) + 1):
        idx = (start + k) % len(hits)
        if hits[idx]:
            run.append(idx * 3 if idx * 3 >= start * 3 else idx * 3 + 360)
        elif run:
            ways.append(math.radians(sum(run) / len(run)))
            run = []
    for a in ways:
        u = np.array([math.cos(a), math.sin(a)])
        # (boards beside the road, facing it)
        for dist in dists:
            q = site + u * dist
            for s in (-1, 1):
                side = np.array([-u[1], u[0]]) * s
                b = q + side * aside
                if place_near("board", *b, SITE_SCALE, facing(*-side), tries=4,
                              spread=15):
                    break

    # The plants and small things under the pieces removed
    def under(x, y):
        return any(math.hypot(x - cx, y - cy) < r + 8 for cx, cy, r in discs)

    removed = len(props)
    props = [p for p in props if not (p[0] in cleared and
                                      abs(p[1] - site[0]) < REACH + 50 and
                                      abs(p[2] - site[1]) < REACH + 50 and
                                      under(p[1], p[2]))]
    removed -= len(props)
    print("tina: ring (%d, %d) level %.0f px (its track %.0f..%.0f); relief %+.0f..%+.0f "
          "px; %d plants removed; %s" % (centre[0], centre[1], level, rest.min(),
                                         rest.max(), delta.min(), delta.max(), removed,
                                         ", ".join("%s %d" % kv
                                                   for kv in sorted(counts.items()))))
    return props + out


#: The floodlights lighting the ring's track at night (the island's glow map, a box of
#: its own round them all): per mast, a pool of cold white light thrown toward the ring
#: (its front) this far (px, at LIGHTS' scale), its color (sRGB), strength (before the
#: exposure), spread (cells); the box's margin round the pools (cells)
FLOOD_THROW = 80
FLOOD_TINT = (225, 236, 255)
FLOOD_POWER = 1.0
FLOOD_SPREAD = 3.6
FLOOD_PAD = 7


def flood_light(props, prop_types, cell, exposure, strongest):
    """The light the ring's floodlights throw on its track (linear RGB, a pixel per
    cell, as island1_map.py's glow maps) and its box (cells: x, y, width, height); (None,
    None) without a mast. `exposure`, `strongest`: the glow maps' (light = strongest *
    (1 - exp(-sum * exposure)))"""
    t, bit = VARIANT["light"]
    kind = prop_types.index(t)
    spots = []
    for p in props:
        if p[0] == kind and len(p) > 5 and p[5] == bit:
            r = math.radians(p[4])
            throw = FLOOD_THROW * p[3] / LIGHTS[2]
            # (the model's front, +y, on the map: (-sin, -cos))
            spots.append((p[1] - math.sin(r) * throw, p[2] - math.cos(r) * throw,
                          FLOOD_TINT, FLOOD_POWER, FLOOD_SPREAD))
    return splash_light(spots, cell, exposure, strongest, FLOOD_PAD)
