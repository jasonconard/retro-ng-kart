"""
Retro City (« Retro City », night streets in the rain: its circuit runs along the
city's walled avenues and through a park round a pond) brought into the city round its
site, without moving a lot or a street: the circuit's park and pond in the city's empty
lots by the crossroads, its course marked along the city's existing streets.

- The course: a loop along the streets (the lines between the city's lots, `lot` px
  apart: city_streets.py's carriageways) round LOOP_LOTS lots off the site's own lot,
  through the site's arch: north up the loop's east street, through the arch along its
  axis (the arch stands on the road to the harbour by the crossroads, across it:
  island1_map.py ON_THEIR_ROAD, hub-markers.ts `roadAt`), west along its north street,
  south, east and back. Painted
  on the city's street decal (its texels in the loop's box only): the circuit's
  pink and white curbs along both edges of its carriageways (not across the crossings
  nor over the island's roads), a white turn arrow on the carriageway before each of
  its corners, a chequered start line across the arch's passage. Its corners walled
  on their outside by the circuit's pink barriers (Toit Néon's low concrete barrier
  with its pink neon strip, `roofprop` 8: one at the corner's apex, two along each
  outer sidewalk), on the sidewalks only: no street closed, the side streets open.
- The park: the loop's lots left empty (no building on them, no road, water nor trail
  across them: the city's parks) painted as the circuit's park (its grass and sand
  paths, a grass island in the middle of each), the plants and the kiosks on them
  replaced by its own: an oak or birch on each island, bushes, a lamppost at two
  corners, benches. In the lot farthest from the roads, the circuit's pond: real
  water (fin["water"], a few points rounded into an oval, POND_DROP px under the lot's
  lowest ground: the kart falls in and is put back, as in the race), its wooden deck
  (the coast's `pier`) out from its north bank, reeds and water lilies, benches facing
  it.

island1_map.py's export calls dress_city_park last of the dressed sites (after
dress_gala_gardens, before the glow map is made and the arches cleared): every other
site, road, trail, stream and prop is laid before and stays where it was; its pond's
water and ground are set after the streams and the steps' rounding (nothing else reads
them but the export's maps). Its own random numbers (`seed`).
"""

import math

import numpy as np
from PIL import Image

#: The loop's corners, in lots off the site's own lot's middle (its lines between the
#: lots: x, y), in its driving order from the arch's corner (north-east): north-east,
#: north-west, south-west, south-east
LOOP_LOTS = [(0.5, -0.5), (-2.5, -0.5), (-2.5, 2.5), (0.5, 2.5)]
#: The city's streets (city_streets.py): the carriageway's half width, the sidewalk's
#: outer edge, the furniture's line (px from the line between two lots)
CARRIAGE = 16
SIDEWALK = 28
FURNITURE = 22
#: px: the curbs' band (from the line), their stripes' length (pink, then white)
CURB = (11.5, 15.5)
CURB_STRIPE = 8
#: px from an island road's centreline: no paint (city_streets.py ROAD_EDGE)
ROAD_EDGE = 30
#: The start line: its half length across the arch's passage, its half width along it,
#: its squares (px)
START_HALF = (40, 8)
START_SQUARE = 8
#: A turn arrow's middle before the corner (px along the street from the crossing)
ARROW_BEFORE = 62
#: The park: its lots' interior inset from the lines (px: the sidewalks' edge), the
#: sand path's band inside it (px from the interior's edge), the grass island's radius
PARK_INSET = SIDEWALK + 0.5
PATH_BAND = (5, 15)
ISLAND_R = 25
#: The pond: its half extents (px, an oval round its lot's middle: the water points in
#: it), its surface under the lot's lowest ground (px)
POND_HALF = (38, 30)
POND_DROP = 4.0
#: A park lot: an island road clipping its corner over this share of its interior at
#: most, none within ROAD_KEEP px of its middle (ROAD_MIDDLE px round it); px kept from
#: a trail; a park's prop from a road's centreline
ROAD_CLIP = 0.1
ROAD_KEEP = 40
ROAD_MIDDLE = 40
TRAIL_KEEP = 30
PROP_ROAD_KEEP = 44
#: The street decal's texels painted already (city_streets.py: opaque at least this)
STREET_ALPHA = 8
#: The colours: the circuit's barrier pink, the paint's white, its park's grass (and a
#: darker grass at the island's edge), sand, the chequers' black
PINK = (203, 36, 104)
#: The old course's kerbs once it is no more raced (COURSE): the city's own (city_streets.py
#: CURB)
PLAIN_KERB = (214, 212, 204)
WHITE = (236, 236, 230)
GRASS = (62, 116, 44)
GRASS_DARK = (50, 98, 38)
SAND = (222, 210, 128)
BLACK = (28, 28, 30)
#: The barriers: `roofprop` 8 (its half length, model units), their scale %
BARRIER, BARRIER_HALF, BARRIER_SCALE = 8, 6, 100
#: The barriers along a corner's outer sidewalks: px along the street off the crossing
BARRIER_ALONG = (46, 66)
#: The props removed off the park's lots and under the barriers (plants, small things,
#: the city's furniture and kiosks)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fern", "woodland",
           "streetprop", "busstop"}
#: The props that keep a barrier away (px round them)
KEEP_AROUND = 10
#: Scales %: trees, bushes, lampposts, benches, the deck, reeds, water lilies
TREE_SCALE = (90, 115)
BUSH_SCALE = (70, 95)
LAMP_SCALE = 100
BENCH_SCALE = 110
PIER_SCALE = 90
#: The city's bench (streetprop's variant)
BENCH = 1


#: The old course round the park painted and barred (curbs, arrows, start line,
#: barriers): no more since Retro City's integrated circuit (retro_city.py), the
#: park and its pond kept
COURSE = False


def _facing(dx, dy):
    """The rotation turning a model's front (+y) toward (dx, dy) map px"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _along(dx, dy):
    """The rotation laying a model's x along (dx, dy) map px (its +x: (cos, -sin))"""
    return math.degrees(math.atan2(-dy, dx)) % 360


def _seg_dist(px, py, a, b):
    """Distance from (px, py) (arrays) to the segment a-b, and the position along it"""
    d = np.subtract(b, a, dtype=float)
    n = float(d @ d) or 1e-9
    t = np.clip(((px - a[0]) * d[0] + (py - a[1]) * d[1]) / n, 0, 1)
    return np.hypot(px - a[0] - t * d[0], py - a[1] - t * d[1]), t * math.sqrt(n)


def _polyline_dist(pts, X, Y):
    best = np.full(np.shape(X), np.inf)
    for a, b in zip(pts[:-1], pts[1:]):
        best = np.minimum(best, _seg_dist(X, Y, a, b)[0])
    return best


def dress_city_park(fin, props, prop_types, cell, site, lot, buildings, roads, trails,
                    scale_k, a_water, seed, arch=None):
    """Retro City's park, pond and course round its site (map px; its arch, `arch`,
    on the road by it: default the site, see above). `lot`: the city's lots' spacing
    (px, their centres at half a lot);
    `buildings`: the city's building types; `roads`: the island's roads, `trails`: px
    polylines; `scale_k`: the props
    drawn this much bigger; `a_water`: the water's attribute bit. Changes fin (the
    street decal's texels in the loop's box, the pond's water, heights and attributes).
    Returns the props (the plants and furniture off its lots and barriers removed, its
    own added)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    site = np.asarray(site, float)
    home = (np.floor(site / lot) + 0.5) * lot
    # (the course and its start line through the arch, the loop round the site's lot)
    site = site if arch is None else np.asarray(arch, float)
    corners = [home + np.array(c, float) * lot for c in LOOP_LOTS]
    x0 = min(c[0] for c in corners)
    x1 = max(c[0] for c in corners)
    y0 = min(c[1] for c in corners)
    y1 = max(c[1] for c in corners)
    road_px = fin["road_dist"] * cell

    def at(x, y):
        return min(rows - 1, max(0, int(round(y / cell)))), \
            min(cols - 1, max(0, int(round(x / cell))))

    # --- The arch: its axis along the road through it (as hub-markers.ts roadAt: the
    # nearest road going through within 120 px), the course through it along that
    # axis, heading toward the loop's north street (west)
    axis = None
    best = math.inf
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])
        n = int(np.argmin(d))
        if d[n] > 120 or not 0 < n < len(pts) - 1:
            continue
        if d[n] < best:
            best = d[n]
            v = pts[n + 1] - pts[n - 1]
            axis = v / (np.hypot(*v) or 1)
    if axis is None:
        axis = np.array([-1.0, 0.0])
    if axis[0] > 0:
        axis = -axis
    ne = corners[0]
    # (where the arch's axis meets the loop's east and north streets)
    t_east = (ne[0] - site[0]) / axis[0]
    t_north = (ne[1] - site[1]) / axis[1] if abs(axis[1]) > 1e-6 else math.inf
    enter = site + axis * min(t_east, -abs(t_east))
    leave = site + axis * max(t_north, 0) if math.isfinite(t_north) else site + axis * 80
    course = [leave, corners[1], corners[2], corners[3], enter, site, leave]
    course = [np.asarray(p, float) for p in course]
    # (the loop's straight streets: (a, b) along the lines between the lots, in the
    # driving order; the corners where they turn)
    streets = [(corners[0], corners[1]), (corners[1], corners[2]),
               (corners[2], corners[3]), (corners[3], corners[0])]
    turns = [(corners[1], (-1, 0), (0, 1)), (corners[2], (0, 1), (1, 0)),
             (corners[3], (1, 0), (0, -1))]

    # --- The park's lots: those inside the loop with no building, road, water nor
    # trail on them
    standing = [(p[1], p[2]) for p in props if prop_types[p[0]] in buildings]
    parks = []
    for gy in np.arange(y0 + lot / 2, y1, lot):
        for gx in np.arange(x0 + lot / 2, x1, lot):
            c = np.array([gx, gy])
            half = lot / 2 - PARK_INSET
            if any(abs(sx - gx) < lot / 2 and abs(sy - gy) < lot / 2 for sx, sy in standing):
                continue
            I, J = np.meshgrid(np.arange(gx - half, gx + half + 1, 8),
                               np.arange(gy - half, gy + half + 1, 8))
            jj = np.clip(np.round(J / cell).astype(int), 0, rows - 1)
            ii = np.clip(np.round(I / cell).astype(int), 0, cols - 1)
            # (an island road may clip a corner of it, not cross it: its middle clear)
            middle = np.hypot(I - gx, J - gy) < ROAD_MIDDLE
            if (road_px[jj, ii] < ROAD_EDGE).mean() > ROAD_CLIP or \
                    (road_px[jj, ii][middle] < ROAD_KEEP).any() or \
                    fin["water"][jj, ii].any() or fin["bridge"][jj, ii].any():
                continue
            if any((_polyline_dist(np.asarray(t, float), I, J) < TRAIL_KEEP).any()
                   for t in trails if np.min(np.hypot(np.asarray(t, float)[:, 0] - gx,
                                                     np.asarray(t, float)[:, 1] - gy)) <
                   lot * 2):
                continue
            parks.append(c)
    pond = max(parks, key=lambda c: road_px[at(*c)]) if parks else None

    # --- The paint: the street decal's texels in the loop's box
    for k, (img, dx0, dy0, size) in enumerate(fin.get("street_decals", [])):
        arr = np.array(img)
        n = arr.shape[0]
        tex = size / n
        m = SIDEWALK + ARROW_BEFORE + 40
        u0 = max(0, int((x0 - m - dx0) / tex))
        u1 = min(n, int((x1 + m - dx0) / tex) + 1)
        v0 = max(0, int((y0 - m - dy0) / tex))
        v1 = min(n, int((y1 + m - dy0) / tex) + 1)
        if u0 >= u1 or v0 >= v1:
            continue
        U, V = np.meshgrid(np.arange(u0, u1), np.arange(v0, v1))
        X = dx0 + (U + 0.5) * tex
        Y = dy0 + (V + 0.5) * tex
        jj = np.clip(np.round(Y / cell).astype(int), 0, rows - 1)
        ii = np.clip(np.round(X / cell).astype(int), 0, cols - 1)
        on_road = road_px[jj, ii] < ROAD_EDGE
        out = arr[v0:v1, u0:u1].copy()

        def paint(mask, rgb):
            out[mask, :3] = rgb
            out[mask, 3] = 255

        # The park's lots: grass, a sand path round inside, a grass island in the
        # middle (round the pond: grass); not over the street paint already there (an
        # island road's sidewalk across a lot's corner)
        free = out[:, :, 3] < STREET_ALPHA
        for c in parks:
            half = lot / 2 - PARK_INSET
            ex = half - np.maximum(np.abs(X - c[0]), np.abs(Y - c[1]))
            inside = (ex >= 0) & free & ~on_road
            r = np.hypot(X - c[0], Y - c[1])
            paint(inside, GRASS)
            if c is not pond:
                sand = inside & (ex >= PATH_BAND[0]) & (r > ISLAND_R)
                paint(sand, SAND)
                paint(inside & (r <= ISLAND_R) & (r > ISLAND_R - 4), GRASS_DARK)
            else:
                paint(inside & (ex >= PATH_BAND[0]) & (ex < PATH_BAND[1]), SAND)
        # The curbs: pink and white stripes along both edges of the loop's
        # carriageways, not across the crossings nor over the roads
        for a, b in streets:
            d, s = _seg_dist(X, Y, a, b)
            length = math.hypot(*(np.subtract(b, a)))
            band = (d >= CURB[0]) & (d <= CURB[1]) & (s > SIDEWALK) & \
                (s < length - SIDEWALK) & ~on_road
            # (off the side streets' crossings along the way)
            gx = np.abs((X / lot) - np.round(X / lot)) * lot
            gy = np.abs((Y / lot) - np.round(Y / lot)) * lot
            band &= ~((gx < SIDEWALK) & (gy < SIDEWALK))
            pink = (np.floor(s / CURB_STRIPE).astype(int) % 2) == 0
            # (pink and white while the course was raced; a plain kerb since:
            # COURSE, the streets' carriageways the same width as before)
            paint(band & pink, PINK if COURSE else PLAIN_KERB)
            paint(band & ~pink, WHITE if COURSE else PLAIN_KERB)
        # (the old course's paint: only while it was raced, COURSE)
        if COURSE:
            # The turn arrows: on the carriageway before each corner, turning the loop's
            # way (u: ahead, v: toward the turn)
            for c, din, dout in turns:
                din, dout = np.array(din, float), np.array(dout, float)
                mid = c - din * ARROW_BEFORE
                u = (X - mid[0]) * din[0] + (Y - mid[1]) * din[1]
                v = (X - mid[0]) * dout[0] + (Y - mid[1]) * dout[1]
                stem = (np.abs(v) <= 3.5) & (u >= -18) & (u <= 3.5)
                bar = (u >= -3.5) & (u <= 3.5) & (v >= 0) & (v <= 6)
                head = (v >= 5) & (v <= 15) & (np.abs(u) <= (15 - v) * 0.85)
                paint((stem | bar | head) & ~on_road, WHITE)
            # The start line: chequers across the arch's passage (its axis: along)
            w = np.array([-axis[1], axis[0]])
            u = (X - site[0]) * axis[0] + (Y - site[1]) * axis[1]
            v = (X - site[0]) * w[0] + (Y - site[1]) * w[1]
            line = (np.abs(u) <= START_HALF[1]) & (np.abs(v) <= START_HALF[0])
            cu = np.floor((u + START_HALF[1]) / START_SQUARE).astype(int)
            cv = np.floor((v + START_HALF[0]) / START_SQUARE).astype(int)
            dark = (cu + cv) % 2 == 1
            paint(line & dark, BLACK)
            paint(line & ~dark, WHITE)
        arr[v0:v1, u0:u1] = out
        fin["street_decals"][k] = (Image.fromarray(arr), dx0, dy0, size)

    # --- The pond: real water, an oval of points round its lot's middle
    water_pts = 0
    if pond is not None:
        half = lot / 2 - PARK_INSET
        j0, j1 = int((pond[1] - half) // cell), int((pond[1] + half) // cell) + 2
        i0, i1 = int((pond[0] - half) // cell), int((pond[0] + half) // cell) + 2
        J, I = np.mgrid[j0:j1, i0:i1]
        oval = ((I * cell - pond[0]) / POND_HALF[0]) ** 2 + \
            ((J * cell - pond[1]) / POND_HALF[1]) ** 2 <= 1
        ground = fin["h"][j0:j1, i0:i1]
        level = float(ground[oval].min()) - POND_DROP
        fin["h"][j0:j1, i0:i1] = np.where(oval, level, ground)
        fin["water"][j0:j1, i0:i1] |= oval
        fin["attrs"][j0:j1, i0:i1] |= np.where(oval, a_water, 0).astype(np.uint8)
        water_pts = int(oval.sum())

    # --- The props: the park's lots cleared of plants and furniture, its own
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}

    def in_park(x, y, inset=0.0):
        half = lot / 2 - PARK_INSET - inset
        return any(abs(x - c[0]) <= half and abs(y - c[1]) <= half for c in parks)

    kept = [p for p in props if not (p[0] in cleared and in_park(p[1], p[2], -4))]
    removed = len(props) - len(kept)
    out = []
    counts = {}

    def add(t, x, y, scale, rot, bit=None):
        if t != "roofprop" and road_px[at(x, y)] < PROP_ROAD_KEEP:
            return
        q = [prop_types.index(t), int(round(x)), int(round(y)), int(round(scale)),
             int(round(rot)) % 360]
        if bit is not None:
            q.append(bit)
        out.append(q)
        key = t if bit is None else "%s %d" % (t, bit)
        counts[key] = counts.get(key, 0) + 1

    for c in parks:
        half = lot / 2 - PARK_INSET
        # (a lamppost at two opposite corners of the interior, on the path)
        k = 1 if rng.uniform() < 0.5 else -1
        for sx, sy in ((-1, -k), (1, k)):
            add("lamppost", c[0] + sx * (half - 9), c[1] + sy * (half - 9), LAMP_SCALE,
                _facing(-sx, -sy))
        if c is pond:
            # The deck out from the north bank (its segment along y: rot 0 = its
            # length north-south), benches on the bank facing the water, reeds and
            # water lilies
            add("pier", c[0] + rng.uniform(-8, 8), c[1] - POND_HALF[1] + 8,
                PIER_SCALE, 0)
            for sx in (-1, 1):
                p = c + (sx * (half - 10), POND_HALF[1] - 4)
                add("streetprop", *p, BENCH_SCALE, _facing(*(c - p)), BENCH)
            for a in np.linspace(0, 2 * math.pi, 7, endpoint=False) + rng.uniform(0, 1):
                ex, ey = math.cos(a) * POND_HALF[0], math.sin(a) * POND_HALF[1]
                if ey < -POND_HALF[1] * 0.5 and abs(ex) < 16:
                    continue
                if rng.uniform() < 0.6:
                    add("reeds", c[0] + ex * 1.12, c[1] + ey * 1.12,
                        rng.uniform(70, 95), rng.uniform(0, 360))
                else:
                    add("lilypads", c[0] + ex * 0.55, c[1] + ey * 0.55,
                        rng.uniform(70, 95), rng.uniform(0, 360))
            for sx in (-1, 1):
                add("bush", c[0] + sx * (half - 8) + rng.uniform(-3, 3),
                    c[1] - half + 8 + rng.uniform(-3, 3), rng.uniform(*BUSH_SCALE),
                    rng.uniform(0, 360))
        else:
            # A tree on the grass island, bushes round it, benches on the path facing it
            add("oak" if rng.uniform() < 0.6 else "birch", c[0] + rng.uniform(-4, 4),
                c[1] + rng.uniform(-4, 4), rng.uniform(*TREE_SCALE), rng.uniform(0, 360))
            for a in np.linspace(0, 2 * math.pi, 3, endpoint=False) + rng.uniform(0, 2):
                add("bush", c[0] + math.cos(a) * (ISLAND_R - 9),
                    c[1] + math.sin(a) * (ISLAND_R - 9), rng.uniform(*BUSH_SCALE),
                    rng.uniform(0, 360))
            for sy in (-1, 1):
                p = c + np.array([0.0, sy * (ISLAND_R + 12)])
                add("streetprop", *p, BENCH_SCALE, _facing(*(c - p)), BENCH)

    # The barriers on the corners' outside: one at the apex across the corner, two
    # along each outer sidewalk (the incoming street's before the crossing, the
    # outgoing one's after it); on the sidewalks: no street closed
    solid = [(p[1], p[2]) for p in kept + out if p[0] not in cleared]
    solid = np.array(solid, float).reshape(-1, 2)
    gone = np.zeros(len(kept), bool)
    half_px = BARRIER_HALF * scale_k * BARRIER_SCALE / 100

    def barrier(p, direction):
        d = np.hypot(solid[:, 0] - p[0], solid[:, 1] - p[1])
        if (d < half_px + KEEP_AROUND).any():
            return False
        i = at(*p)
        if road_px[i] < ROAD_EDGE + 8 or fin["water"][i]:
            return False
        for k, q in enumerate(kept):
            if q[0] in cleared and math.hypot(q[1] - p[0], q[2] - p[1]) < half_px + 4:
                gone[k] = True
        add("roofprop", p[0], p[1], BARRIER_SCALE, _along(*direction), BARRIER)
        return True

    for c, din, dout in (turns + [(corners[0], (0, -1), (-1, 0))]) if COURSE else []:
        din, dout = np.array(din, float), np.array(dout, float)
        if c is corners[0]:
            # (the arch's corner: cut through the arch, no apex nor walls there but
            # along the loop's east street's outer sidewalk before it)
            for s in BARRIER_ALONG:
                barrier(c - din * (s + 40) - dout * FURNITURE, din)
            continue
        barrier(c + (din - dout) * FURNITURE, din + dout)
        for s in BARRIER_ALONG:
            barrier(c - din * s - dout * FURNITURE, din)
            barrier(c + dout * s + din * FURNITURE, dout)
    kept = [q for k, q in enumerate(kept) if not gone[k]]
    removed += int(gone.sum())

    print("city park: course %s (%d px), arch axis (%.2f, %.2f); park lots %s, pond %s "
          "(%d water points); %d props removed; %s" % (
              ", ".join("(%d, %d)" % tuple(p) for p in course[:-1]),
              sum(math.hypot(*(b - a)) for a, b in zip(course[:-1], course[1:])),
              axis[0], axis[1], ", ".join("(%d, %d)" % tuple(c) for c in parks),
              "(%d, %d)" % tuple(pond) if pond is not None else "none", water_pts,
              removed, ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out
