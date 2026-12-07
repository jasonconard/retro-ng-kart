"""
Neon Harbour (« un port à conteneurs de nuit, sous la pluie », an outdoor race not laid
into the island) dressed at its site so it reads as its map on arriving
(src/assets/json/maps/harbour.json and its props, src/app/engine/world/props/harbour.ts:
stacks of painted containers, gantry cranes, a cargo ship, bollards and quay lights,
dark steel and neon): the city's container port, on the bay west of Retro City where
the road from the south ends at the water.

The site is the road's end, ~130 px from the bay's shore (running roughly north-north-
west, the sea to the west). Its pieces, along the shore traced from QUAY[0] to QUAY[1]
px south of the site (the waterline: halfway between the last land point and the first
sea point, smoothed), in the shore's own frame (along it, out to sea, inland):

- the quay: concrete sections (`portprop` 512, flat: the kart drives on them) laid end
  to end along the waterline, their face down into the water, a yellow edge line and
  rubber fenders; bollards (`portprop` 8) along its edge, floodlight masts (`portprop`
  16, lit at night) behind;
- two gantry cranes (`portcrane` 1, a landmark seen from afar) on the quay north of the
  site, their legs on the land, their booms out over the water, the kart driving
  between their legs; the container ship (`portcrane` 2) moored alongside under their
  booms, on the water;
- the container yard behind the cranes: blocks of two rows of stacks (`portprop` 1, 2,
  4: painted containers, along the quay), lanes between them, floodlights in the lanes;
- warehouses (`portcrane` 4: cladding, roller doors, a neon sign lit at night): one at
  the yard's inland end, two east of the road south of the site, their doors toward
  it, crates and barrels (`crate`, `barrel`, Cratère's) by their doors;
- south of the site: a wooden pier (`pier`, the fishing villages' own) out into the
  bay, tugs (`portprop` 256) moored along the quay and by the pier, racks of drying
  nets (`portprop` 32) at its root;
- the channel out to sea: red and green buoys (`portprop` 64, 128, their lights lit at
  night) in pairs.

No relief changed (the city's ground is flat there); nothing on a road, a trail, the
city's streets (the lines between its built lots, their sidewalks) nor its buildings
and furniture: a piece finds room round them or is left out; the plants and small
things under the pieces removed. The ship, the tugs, the buoys and the pier stand on
the sea (check_island.py's WET_OK).

island1_map.py's export calls dress_harbour after the other dressed sites (before the
footings): every other site, road, trail and prop is laid before and stays where it
was; its own random numbers (SEED + 2037).
"""

import math

import numpy as np

from neon_rooftop import splash_light

#: The harbour's reach round the site (px): nothing changed beyond it
REACH = 900
#: px south of the site: the shore traced from, to; the samples' step; the smoothing's
#: window (samples)
QUAY = (-380, 236)
QUAY_STEP = 8
QUAY_SMOOTH = 11
#: The quay's sections: their scale % (24 model units long, a little overlapping), their
#: centre inland of the waterline (px: the edge a little out over the water)
QUAY_SCALE = 104
QUAY_IN = 4
#: px from a road's centre: the big pieces and stacks, the small ones, the quay; the quay
#: and the rest from the site (its arch and light); from a trail
ROAD_KEEP = 72
SMALL_ROAD_KEEP = 44
QUAY_ROAD_KEEP = 36
QUAY_SITE_KEEP = 70
SITE_KEEP = 120
TRAIL_KEEP = 34
#: The city's lots (island1_map.CITY_LOT: px apart) and its streets' half width round
#: the lines between them (the sidewalks, city_streets.SIDEWALK, and a margin)
CITY_LOT = 150
STREET_HALF = 34
#: The city's buildings (island1_map.CITY_BUILDINGS)
CITY_BUILDINGS = ("tower", "tower2", "block", "block2", "shop", "warehouse", "house2")
#: px kept round the props already there (not plants): the buildings' footprints, the
#: others' spots
KEEP_AROUND = (10, 18)
#: The cranes: their place (px south of the site, along the shore), their scale %,
#: their centre inland of the waterline (px), their legs' half spread (model units:
#: island.ts PORT_CRANE_LEGS, a bogie round each)
CRANES = ([-272, -158], 125, 28)
LEGS = (11, 8, 1.8, 2.6)
#: The ship: its place (px south of the site), its scale %, half extents (model units,
#: island.ts SOLID_VARIANTS), the gaps between it and the waterline tried (px: from,
#: to), the gap tried first (out from the quay, still under the cranes' booms)
SHIP = (-212, 115, (10.5, 50), (14, 48), 26)
#: The warehouses: their centre off the site (px), the way their doors face, scale %;
#: half extents (model units)
WAREHOUSES = [((72, -232), (-1, 0.15), 130), ((160, 30), (-1, 0), 140),
              ((160, 150), (-1, 0), 135)]
WAREHOUSE_HALF = (21, 14)
#: The container yard: along the shore (px south of the site: from, to), the stacks'
#: rows inland of the waterline (px), their spacing along the rows (px), their scale %
#: range; the stacks' half extents by variant (model units)
YARD = ((-345, -130), [78, 116, 186, 224, 294, 332], 34, (112, 126))
STACKS = {1: (6.2, 5.2), 2: (6.2, 7.8), 4: (6.2, 5.2)}
#: The floodlights: every so many quay sections, inland of the waterline (px); in the
#: yard's lanes (inland px); their scale
LIGHT_EVERY = 3
LIGHT_IN = 44
LANE_LIGHTS = [152, 262]
LIGHT_SCALE = 120
#: The bollards: every so many quay sections, inland of the waterline (px: tried in
#: turn, where the shore steps out), scale; as close to the site as the quay
BOLLARD_EVERY = 2
BOLLARD_IN = (3, 7, 11, 15)
BOLLARD_SCALE = 115
#: The pier south of the site (px south of the site, its segments), the tugs alongside
#: the quay (px south of the site), their scale, their gap from the waterline tried
PIER = (92, 4)
TUGS = ([10, 168], 115, (6, 30))
TUG_HALF = (3.4, 9.4)
#: The nets' racks: by the pier's root (along the shore px from it, inland px), moved
#: south along the shore (px, in turn) where the spot is taken or by the site
NETS = [(-34, 30), (34, 34), (70, 28)]
NETS_SHIFT = (0, 24, 48, 72, 96)
#: The channel's buoys: off the ship (px out), half the channel's width (px)
BUOYS = ([170, 300, 430], 70)
#: The props removed under the pieces (plants and small things; the fish and crabs
#: under the hulls)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fish", "crabs", "reeds",
           "palm", "fern"}
#: portcrane's and portprop's variants
CRANE, SHIP_HULL, WAREHOUSE = 1, 2, 4
BOLLARD, LIGHT, NETRACK, BUOY_RED, BUOY_GREEN, TUG, QUAY_SECTION = \
    8, 16, 32, 64, 128, 256, 512
#: The jitter tried round a place (px)
JITTER = [(0, 0), (12, 0), (-12, 0), (0, 12), (0, -12), (24, 0), (-24, 0), (0, 24),
          (0, -24)]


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


def dress_harbour(fin, props, prop_types, cell, site, trails, footprint, footprints,
                  scale_k, seed):
    """Neon Harbour's container port at its site (map px): the quay, the cranes and the
    ship, the yard, the warehouses, the pier and the tugs, the buoys (see above).
    `trails`: px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a
    footprint; `footprints`: the buildings' half extents (model units); `scale_k`: the
    props drawn this much bigger. Returns the props (the plants under its pieces
    removed, its own added)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    site = np.asarray(site, float)
    sea = fin["sea"]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    road_px = fin["road_dist"] * cell

    def at(x, y):
        return min(rows - 1, max(0, int(round(y / cell)))), \
            min(cols - 1, max(0, int(round(x / cell))))

    # --- What is there already: the buildings and the furniture (kept round), the
    # city's streets (round its built lots), the trails
    taken = np.zeros_like(hard)
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    near = [p for p in props if abs(p[1] - site[0]) < REACH + 200 and
            abs(p[2] - site[1]) < REACH + 200]
    lots = set()
    for p in near:
        kind = prop_types[p[0]]
        if p[0] in cleared:
            continue
        if kind in footprints:
            hx, hy = (q * scale_k * p[3] / 100 for q in footprints[kind])
            jj, ii = footprint(p[1], p[2], p[4], hx, hy, KEEP_AROUND[0])
            taken[jj, ii] = True
        else:
            r = KEEP_AROUND[1]
            jj, ii = footprint(p[1], p[2], 0, r, r, 0)
            taken[jj, ii] = True
        if kind in CITY_BUILDINGS:
            lots.add((int(p[1] // CITY_LOT), int(p[2] // CITY_LOT)))
    i0, i1 = max(0, int((site[0] - REACH) // cell)), min(cols, int((site[0] + REACH) // cell) + 1)
    j0, j1 = max(0, int((site[1] - REACH) // cell)), min(rows, int((site[1] + REACH) // cell) + 1)
    J, I = np.mgrid[j0:j1, i0:i1]
    X, Y = I * cell, J * cell
    for a, b in lots:
        # (a built lot's four sides: the streets round it, their sidewalks)
        x0, x1, y0, y1 = a * CITY_LOT, (a + 1) * CITY_LOT, b * CITY_LOT, (b + 1) * CITY_LOT
        inside = (X > x0 - STREET_HALF) & (X < x1 + STREET_HALF) & \
            (Y > y0 - STREET_HALF) & (Y < y1 + STREET_HALF)
        edge = (np.abs(X - x0) < STREET_HALF) | (np.abs(X - x1) < STREET_HALF) | \
            (np.abs(Y - y0) < STREET_HALF) | (np.abs(Y - y1) < STREET_HALF)
        taken[j0:j1, i0:i1] |= inside & edge & ~sea[j0:j1, i0:i1]
    trail_px = np.full(X.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])) < REACH + 400:
            trail_px = np.minimum(trail_px, _polyline_dist(pts, X, Y))
    taken[j0:j1, i0:i1] |= trail_px < TRAIL_KEEP
    mine = np.zeros_like(hard)
    out = []
    counts = {}

    def put(t, x, y, scale, rot, hue=None):
        p = [prop_types.index(t), int(round(x)), int(round(y)), int(round(scale)),
             int(round(rot)) % 360]
        if hue is not None:
            p.append(int(hue))
        out.append(p)
        key = t if hue is None else "%s %d" % (t, hue)
        counts[key] = counts.get(key, 0) + 1

    def far_from_site(x, y, r=0.0, site_keep=SITE_KEEP):
        return math.hypot(x - site[0], y - site[1]) >= site_keep + r

    def free_box(x, y, rot, hx, hy, keep, wet=False, margin=4, site_keep=SITE_KEEP):
        jj, ii = footprint(x, y, rot, hx, hy, margin)
        if len(jj) == 0:
            # (smaller than a cell: the cell under its centre)
            j, i = at(x, y)
            jj, ii = np.array([j]), np.array([i])
        if taken[jj, ii].any():
            return False
        if wet:
            return bool(sea[jj, ii].all() and not fin["bridge"][jj, ii].any())
        return not hard[jj, ii].any() and (road_px[jj, ii] >= keep).all() and \
            far_from_site(x, y, max(hx, hy), site_keep)

    def take_box(x, y, rot, hx, hy, margin=0):
        jj, ii = footprint(x, y, rot, hx, hy, margin)
        if len(jj) == 0:
            j, i = at(x, y)
            jj, ii = np.array([j]), np.array([i])
        taken[jj, ii] = True
        mine[jj, ii] = True

    def place(t, base, rot, half, scale, hue=None, keep=ROAD_KEEP, wet=False,
              jitter=JITTER, margin=4):
        hx, hy = (q * scale_k * scale / 100 for q in half)
        for dx, dy in jitter:
            x, y = base[0] + dx, base[1] + dy
            if free_box(x, y, rot, hx, hy, keep, wet, margin):
                take_box(x, y, rot, hx, hy)
                put(t, x, y, scale, rot, hue)
                return x, y
        return None

    def small(hue, x, y, rot, scale, r=8, keep=SMALL_ROAD_KEEP, wet=False, t="portprop",
              site_keep=SITE_KEEP):
        """A small piece at (x, y) if its spot is free (r px round it)"""
        j, i = at(x, y)
        if wet:
            if not sea[j, i] or not free_box(x, y, 0, r, r, keep, True, 0):
                return False
        elif hard[j, i] or road_px[j, i] < keep or \
                not far_from_site(x, y, 0, site_keep) or \
                not free_box(x, y, 0, r, r, keep, False, 0, site_keep):
            return False
        take_box(x, y, 0, r, r)
        put(t, x, y, scale, rot, hue)
        return True

    # --- The shore: the waterline traced south, smoothed; along it, out to sea
    def waterline(dy):
        j = int(round((site[1] + dy) / cell))
        i = int((site[0] + 220) // cell)
        while i > 0 and not sea[j, i]:
            i -= 1
        return (i + 0.5) * cell

    dys = np.arange(QUAY[0], QUAY[1] + 1, QUAY_STEP, dtype=float)
    xs = np.array([waterline(d) for d in dys])
    pad = QUAY_SMOOTH // 2
    xs = np.convolve(np.pad(xs, pad, mode="edge"), np.ones(QUAY_SMOOTH) / QUAY_SMOOTH,
                     mode="valid")
    shore = np.stack([xs, site[1] + dys], 1)
    seg = np.hypot(*np.diff(shore, axis=0).T)
    arc = np.concatenate([[0], np.cumsum(seg)])

    def on_shore(s):
        """The waterline's point at arc length s, its direction along (south) and out
        to sea"""
        s = float(np.clip(s, 0, arc[-1]))
        p = np.array([np.interp(s, arc, shore[:, 0]), np.interp(s, arc, shore[:, 1])])
        k = min(len(seg) - 1, int(np.searchsorted(arc, s, side="right")) - 1)
        lo, hi = max(0, k - 3), min(len(shore) - 1, k + 4)
        t = shore[hi] - shore[lo]
        t /= np.hypot(*t)
        return p, t, np.array([-t[1], t[0]])

    def arc_at(dy):
        return float(np.interp(site[1] + dy, shore[:, 1], arc))

    # The cranes on the quay, their booms out to sea
    cranes = []
    (crane_dys, crane_scale, crane_in) = CRANES
    k_crane = scale_k * crane_scale / 100
    for dy in crane_dys:
        p, t, n = on_shore(arc_at(dy))
        rot = facing(*n)
        for extra in (0, 6, 12, 18):
            c = p - n * (crane_in + extra)
            legs = [c + (t * sx * LEGS[0] - n * sy * LEGS[1]) * k_crane
                    for sx in (-1, 1) for sy in (-1, 1)]
            if all(free_box(*q, rot, LEGS[2] * k_crane, LEGS[3] * k_crane, ROAD_KEEP,
                            margin=8) for q in legs):
                for q in legs:
                    take_box(*q, rot, LEGS[2] * k_crane, LEGS[3] * k_crane, 2)
                # (the portal between its legs kept clear of the yard)
                take_box(*c, rot, (LEGS[0] + 2) * k_crane, (LEGS[1] + 3) * k_crane)
                put("portcrane", *c, crane_scale, rot, CRANE)
                cranes.append(c)
                break
        else:
            print("harbour: no room for a crane at %d" % dy)

    # The ship alongside under their booms, its bow north
    ship_dy, ship_scale, ship_half, (gap0, gap1), gap_first = SHIP
    p, t, n = on_shore(arc_at(ship_dy))
    hx_ship = ship_half[0] * scale_k * ship_scale / 100
    # (from the gap wanted out to the widest, then closer in)
    gaps = list(range(gap_first, gap1 + 1, 4)) + list(range(gap_first - 4, gap0 - 1, -4))
    ship = place("portcrane", p, facing(*-t), ship_half, ship_scale, SHIP_HULL, wet=True,
                 jitter=[tuple(n * (gap + hx_ship)) for gap in gaps], margin=2)
    if ship is None:
        print("harbour: no room for the ship")

    # The quay's sections along the waterline, the bollards on its edge, the
    # floodlights behind
    k_quay = scale_k * QUAY_SCALE / 100
    step = 24 * k_quay * 0.98
    sections = 0
    for m in range(int(arc[-1] // step)):
        p, t, n = on_shore((m + 0.5) * step)
        # (its centre on the land: a little further in where the shore steps out)
        c = next((c for c in (p - n * (QUAY_IN + back) for back in (0, 4, 8, 12))
                  if not hard[at(*c)]), None)
        if c is None or road_px[at(*c)] < QUAY_ROAD_KEEP or \
                not far_from_site(*c, QUAY_SITE_KEEP - SITE_KEEP):
            continue
        put("portprop", *c, QUAY_SCALE, facing(*n), QUAY_SECTION)
        jj, ii = footprint(*c, facing(*n), 12 * k_quay, 6 * k_quay, 0)
        mine[jj, ii] = True
        sections += 1
        if m % BOLLARD_EVERY == 0:
            # (a little further in where the waterline's cell is still the water's)
            rot = rng.integers(360)
            any(small(BOLLARD, *(p - n * back), rot, BOLLARD_SCALE, 5,
                      keep=QUAY_ROAD_KEEP, site_keep=QUAY_SITE_KEEP)
                for back in BOLLARD_IN)
        if m % LIGHT_EVERY == 1:
            small(LIGHT, *(p - n * LIGHT_IN), facing(*n), LIGHT_SCALE, 6)

    # The warehouses, crates and barrels by their doors
    for (dx, dy), (fx, fy), scale in WAREHOUSES:
        rot = facing(fx, fy)
        w = place("portcrane", site + (dx, dy), rot, WAREHOUSE_HALF, scale, WAREHOUSE)
        if w is None:
            print("harbour: no room for a warehouse at %d, %d" % (dx, dy))
            continue
        f = np.array([fx, fy]) / math.hypot(fx, fy)
        side = np.array([-f[1], f[0]])
        k = scale_k * scale / 100
        door = np.array(w) + f * (WAREHOUSE_HALF[1] * k + 14)
        for s in (-1, 1):
            spot = door + side * s * (WAREHOUSE_HALF[0] * k - 6)
            small(None, *spot, rng.integers(360), rng.uniform(90, 110), 7,
                  t="crate" if s < 0 else "barrel")
            small(None, *(spot + f * 12 + side * s * 4), rng.integers(360),
                  rng.uniform(85, 105), 6, t="barrel")

    # The container yard behind the cranes: rows of stacks along the quay, lanes
    # between the blocks, floodlights in the lanes
    (y_from, y_to), yard_rows, spacing, (s_lo, s_hi) = YARD
    a0, a1 = arc_at(y_from), arc_at(y_to)
    for row, inland in enumerate(yard_rows):
        u = a0 + rng.uniform(0, spacing / 2)
        while u < a1:
            p, t, n = on_shore(u)
            variant = int(rng.choice([1, 2, 4], p=[0.4, 0.35, 0.25]))
            scale = rng.uniform(s_lo, s_hi)
            rot = facing(*(n if rng.uniform() < 0.5 else -n))
            # (a gap here and there: a stack taken away)
            if rng.uniform() > 0.12:
                place("portprop", p - n * inland, rot, STACKS[variant], scale, variant,
                      jitter=[(0, 0), tuple(t * 6), tuple(-t * 6)], margin=2)
            u += spacing
    for inland in LANE_LIGHTS:
        for u in np.arange(a0 + 40, a1, 110):
            p, t, n = on_shore(u)
            small(LIGHT, *(p - n * inland), facing(*n), LIGHT_SCALE, 6)

    # South of the site: the pier out into the bay, tugs alongside it and the quay,
    # the nets' racks at its root
    pier_dy, pier_n = PIER
    p, t, n = on_shore(arc_at(pier_dy))
    seg_len = 20 * scale_k
    root = p
    # (from the first sea point out)
    start = next((d for d in range(0, 40, 4) if sea[at(*(p + n * d))]), 40)
    laid = 0
    for k in range(pier_n):
        if small(None, *(p + n * (start + seg_len * (k + 0.5))), facing(*n), 100, 4,
                 wet=True, t="pier"):
            laid += 1
        else:
            break
    tug_dys, tug_scale, (g0, g1) = TUGS
    hx_tug = TUG_HALF[0] * scale_k * tug_scale / 100
    if laid >= 2:
        for s in (-1, 1):
            place("portprop", p + n * (start + seg_len * 1.6) + t * s * (hx_tug + 12),
                  facing(*n),
                  TUG_HALF, tug_scale, TUG, wet=True,
                  jitter=[(0, 0), tuple(n * 10), tuple(t * s * 8)], margin=1)
    for dy in tug_dys:
        p, t, n = on_shore(arc_at(dy))
        place("portprop", p, facing(*(t if dy > pier_dy else -t)), TUG_HALF, tug_scale,
              TUG, wet=True,
              jitter=[tuple(n * (gap + hx_tug)) for gap in range(g0, g1 + 1, 4)],
              margin=1)
    p, t, n = on_shore(arc_at(pier_dy))
    for along, inland in NETS:
        scale = rng.uniform(95, 115)
        any(small(NETRACK, *(root + t * (along + shift) - n * inland), facing(*n), scale,
                  9) for shift in NETS_SHIFT)

    # The channel's buoys off the ship, red to the north, green to the south
    p, t, n = on_shore(arc_at(ship_dy))
    for out_px in BUOYS[0]:
        for s, hue in ((-1, BUOY_RED), (1, BUOY_GREEN)):
            small(hue, *(p + n * out_px + t * s * BUOYS[1]), rng.integers(360),
                  rng.uniform(110, 125), 6, wet=True)

    # (the plants and small things under the pieces removed)
    kept = [q for q in props if not (q[0] in cleared and mine[at(q[1], q[2])])]
    print("harbour: %d quay sections, cranes %s, ship %s; %d plants removed; %s" % (
        sections, [(int(c[0]), int(c[1])) for c in cranes],
        None if ship is None else (int(ship[0]), int(ship[1])), len(props) - len(kept),
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out


#: The floodlight masts lighting the quay and the yard's lanes at night (the island's
#: glow map, a box of its own round them all): per mast, a pool of sodium light at its
#: foot: its color (sRGB), strength (before the exposure), spread (cells, at
#: LIGHT_SCALE); the box's margin round the pools (cells)
MAST_TINT = (255, 196, 110)
MAST_POWER = 1.0
MAST_SPREAD = 3.2
MAST_PAD = 7


def mast_light(props, prop_types, cell, exposure, strongest):
    """The light the harbour's floodlight masts cast round them (linear RGB, a pixel
    per cell, as island1_map.py's glow maps) and its box (cells: x, y, width, height);
    (None, None) without a mast. `exposure`, `strongest`: the glow maps' (light =
    strongest * (1 - exp(-sum * exposure)))"""
    kind = prop_types.index("portprop")
    return splash_light(
        [(p[1], p[2], MAST_TINT, MAST_POWER, MAST_SPREAD * p[3] / LIGHT_SCALE)
         for p in props if p[0] == kind and len(p) > 5 and p[5] == LIGHT],
        cell, exposure, strongest, MAST_PAD)
