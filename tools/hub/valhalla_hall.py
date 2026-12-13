"""
Valhalla (« Forêt spectrale · Vide », its track now laid into the island south-west of
here, circuits.py) dressed at its former site so it reads as its map on arriving (src/assets/json/maps/
valhalla.json: grey slabs carved with glowing blue runes, spectral trees glowing pale
blue, runestones for lamps): a hall of the fallen on the taiga's edge, where the road
from Dédale Ninja meets the road down to the Forêt Potage, the mountain rising behind.

The site is the roads' corner: the road from the west ends there, the other leaves it
southward. Its pieces at (east, south) px from the site, in the map's own axes:

- the relief: a terrace for the compound (the ground eased toward its median), a low
  butte under the hall (raised a little), a terrace for the thing's stone circle and
  the longship's yard, each eased into the slope round it; never within ROAD_GAP of a
  road (no fill under the road: its profile stays as it was), nor near a trail, the
  water, a circuit;
- the compound up the slope north of the site: the great hall on its butte (`longhall`
  1: bowed walls of tarred planks, shields under its eaves, a long saddle-backed roof,
  crossed bargeboards ending in dragon heads, its doors open on the fire), its front
  toward the site; a palisade of sharpened stakes round it (`nordprop` 8), its gate
  (`nordprop` 16: two carved posts and a lintel, the kart drives through) facing the
  site; braziers (`nordprop` 2) at the gate, the hall's doors and the corners, shield
  racks (`nordprop` 4) along the hall, two runestones inside;
- an avenue of runestones (`nordprop` 1, their runes glowing blue) from the site to
  the gate;
- the thing's ring of runestones on the plateau east of the road south, a brazier in
  its middle;
- the longship drawn up on its rollers (`longhall` 2: no water near, beached) in the
  angle between the two roads, braziers at its prow, a shield rack and a runestone by
  it;
- spectral trees (`nordprop` 32), pale, their twigs' tips glowing, round the compound,
  the ring and the ship.

island1_map.py's export calls dress_valhalla last, after the other dressed sites, the
woods' variety and the countryside's landmarks (before the footings): every other
site, road, trail and prop is laid before and stays where it was (the plants under
its pieces removed); its own random numbers (SEED + 2034).
"""

import math

import numpy as np
from scipy import ndimage

from neon_rooftop import splash_light

#: px: the relief left alone within ROAD_GAP[0] of a road's centre, eased in by [1]; the
#: same round the trails
ROAD_GAP = (70, 150)
TRAIL_GAP = (40, 110)
#: Cells: eased in from the circuits laid into the island
CIRCUIT_FADE = (4, 12)
#: px: the props kept this far from a road's centre, from the site (its arch and light)
ROAD_KEEP = 80
SITE_KEEP = 110
#: The terraces and the butte: (east, south, half east, half south, raised px, eased
#: over px), px from the site; the compound's, the hall's butte, the ring's, the ship's
#: yard
COMPOUND = (70, -430, 165, 180, 0, 130)
BUTTE = (70, -450, 60, 100, 14, 90)
RING = (300, 110, 100, 100, 0, 90)
YARD = (-340, 270, 115, 55, 0, 100)
#: px: the most the ground is raised or lowered (softly)
MAX_RELIEF = 30
#: The hall: its place (px from the site), its scale; its half extents and the
#: longship's (model units: the room they take; island.ts SOLID_VARIANTS the hall's
#: solid, the longship's hull within its box: LONGSHIP_HULL)
HALL = ((70, -450), 150)
HALL_HALF = (17, 37)
SHIP = ((-340, 270), 130)
SHIP_HALF = (10, 34)
#: The palisade: its half extents round the compound's centre (px), its sections' length
#: (24 model units at 150), the gate's scale and its half opening (px, its posts 11
#: model units out)
PALISADE = (150, 165)
SECTION = 36
GATE_SCALE = 140
#: The pieces' scales
RUNE_SCALE = (120, 150)
BRAZIER_SCALE = 130
RACK_SCALE = 120
GHOST_SCALE = (110, 150)
#: The avenue's runestones: the distances along the way from the site to the gate,
#: their offset across it (px)
AVENUE = ([150, 200], 34)
#: The thing's ring: its runestones' count and radius (px)
RING_STONES = (9, 78)
#: The spectral trees: (centre, inner and outer radius px, count)
GHOSTS = [((70, -430), 250, 380, 8), ((300, 110), 120, 220, 3), ((-340, 270), 110, 220, 3)]
#: The jitter tried round a place (px)
JITTER = [(0, 0), (20, 0), (-20, 0), (0, 20), (0, -20), (35, 35), (-35, 35), (35, -35),
          (-35, -35)]
#: The props removed under the pieces (their plants and small things)
CLEARED = {"pine", "snowpine", "oak", "birch", "bush", "fern", "flowers", "grass",
           "deadtree", "mushroom", "deadwood", "log", "rock", "boulder", "pebbles",
           "woodland", "butterflies"}
#: nordprop's and longhall's variants
RUNESTONE, BRAZIER, RACK, STAKES, GATE, GHOST = 1, 2, 4, 8, 16, 32
GREAT_HALL, LONGSHIP = 1, 2


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def along(ax, ay, bx, by):
    """The rotation laying a model's x axis from a to b"""
    return math.degrees(math.atan2(-(by - ay), bx - ax)) % 360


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


def dress_valhalla(fin, props, prop_types, cell, site, trails, footprint, scale_k, seed):
    """Valhalla's hall of the fallen at its site (map px): the relief, the compound and
    its hall, the avenue, the ring, the longship and the rest (see above). `trails`: px
    polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a footprint;
    `scale_k`: the props drawn this much bigger. Returns the props (the plants under
    its pieces removed, its own added)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)

    def px(dx, dy):
        return site + np.array([dx, dy], float)

    # --- The window round the site (cells)
    reach = 1100
    i0, i1 = max(0, int((site[0] - reach) // cell)), min(cols, int((site[0] + reach) // cell) + 1)
    j0, j1 = max(0, int((site[1] - reach) // cell)), min(rows, int((site[1] + reach) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    DX, DY = I * cell - site[0], J * cell - site[1]

    # --- The relief: the terraces and the butte, eased out, never near the roads
    road_px = fin["road_dist"][win] * cell
    trail_px = np.full(DX.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])) > reach + 400:
            continue
        trail_px = np.minimum(trail_px, _polyline_dist(pts, I * cell, J * cell))
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win] | fin["lava"][win]
    circuit_d = ndimage.distance_transform_edt(~fin["circuit"][win])
    fade = smoothstep(*ROAD_GAP, road_px) * smoothstep(*TRAIL_GAP, trail_px) * \
        smoothstep(*CIRCUIT_FADE, circuit_d) * ~keep_out
    h0 = h[win].copy()
    hw = h0.copy()
    for cx, cy, hx, hy, rise, ease in (COMPOUND, BUTTE, RING, YARD):
        dx = np.maximum(np.abs(DX - cx) - hx, 0)
        dy = np.maximum(np.abs(DY - cy) - hy, 0)
        inside = (dx == 0) & (dy == 0)
        target = float(np.median(h0[inside])) + rise
        w = 1 - smoothstep(0, ease, np.hypot(dx, dy))
        hw = hw + MAX_RELIEF * np.tanh((target - hw) / MAX_RELIEF) * w * fade
    h[win] = hw
    delta = hw - h0

    # --- The props: the plants under the pieces removed
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    gate = (COMPOUND[0], COMPOUND[1] + PALISADE[1])
    way = np.array(gate, float) / np.hypot(*gate)
    clear_rects = [(COMPOUND[:4], 30), (RING[:4], 20), (YARD[:4], 25)]
    clear_discs = [(px(*gate) * t / 250 + site * (1 - t / 250), 45)
                   for t in range(110, 260, 25)]

    def under(x, y, extra):
        dx, dy = x - site[0], y - site[1]
        if any(abs(dx - r[0]) <= r[2] + m and abs(dy - r[1]) <= r[3] + m
               for r, m in clear_rects):
            return True
        return any(math.hypot(x - c[0], y - c[1]) < r for c, r in clear_discs + extra)

    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    road_full = fin["road_dist"] * cell
    taken = np.zeros_like(hard)
    out = []
    counts = {}

    def put(t, x, y, scale, rot, hue):
        out.append([prop_types.index(t), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360, int(hue)])
        key = "%s %d" % (t, hue)
        counts[key] = counts.get(key, 0) + 1

    def ok_point(x, y, keep=ROAD_KEEP):
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        return not hard[j, i] and road_full[j, i] >= keep and \
            math.hypot(x - site[0], y - site[1]) >= SITE_KEEP

    def free_box(x, y, rot, hx, hy, margin):
        jj, ii = footprint(x, y, rot, hx, hy, margin)
        if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
            return False
        return (road_full[jj, ii] >= ROAD_KEEP).all() and \
            math.hypot(x - site[0], y - site[1]) >= SITE_KEEP + max(hx, hy)

    def take_box(x, y, rot, hx, hy, margin=0):
        jj, ii = footprint(x, y, rot, hx, hy, margin)
        taken[jj, ii] = True

    def place(t, base, rot, half, scale, hue, margin=6, jitter=JITTER):
        hx, hy = (q * scale_k * scale / 100 for q in half)
        for dx, dy in jitter:
            x, y = base[0] + dx, base[1] + dy
            if free_box(x, y, rot, hx, hy, margin):
                take_box(x, y, rot, hx, hy)
                put(t, x, y, scale, rot, hue)
                return x, y
        print("valhalla: no room for %s %d" % (t, hue))
        return None

    def small(hue, x, y, rot, scale, r=8):
        """A small piece at (x, y) if its spot is free (r px round it)"""
        if not ok_point(x, y) or not free_box(x, y, 0, r, r, 0):
            return False
        take_box(x, y, 0, r, r)
        put("nordprop", x, y, scale, rot, hue)
        return True

    # The great hall on its butte, its front toward the site
    (hx_, hy_), hall_scale = HALL
    hall = place("longhall", px(hx_, hy_), facing(0, 1), HALL_HALF, hall_scale,
                 GREAT_HALL, jitter=[(0, 0)])
    k_hall = scale_k * hall_scale / 100
    front = px(hx_, hy_ + HALL_HALF[1] * k_hall)

    # The palisade round the compound, its gate facing the site
    cx, cy = COMPOUND[:2]
    ph, pv = PALISADE
    gate_half = 11 * scale_k * GATE_SCALE / 100 + 2
    corners = [px(cx - ph, cy + pv), px(cx - ph, cy - pv), px(cx + ph, cy - pv),
               px(cx + ph, cy + pv)]
    g = px(cx, cy + pv)
    runs = [(corners[0], corners[1]), (corners[1], corners[2]), (corners[2], corners[3]),
            (corners[3], g + [gate_half, 0]), (g - [gate_half, 0], corners[0])]
    for p0, p1 in runs:
        length = math.hypot(*(p1 - p0))
        n = max(1, round(length / SECTION))
        rot = along(*p0, *p1)
        for m in range(n):
            x, y = p0 + (p1 - p0) * (m + 0.5) / n
            if ok_point(x, y):
                put("nordprop", x, y, 150 * (length / n) / SECTION, rot, STAKES)
                take_box(x, y, rot, length / n / 2, 4)
    if ok_point(*g):
        put("nordprop", *g, GATE_SCALE, facing(0, 1), GATE)
    # (braziers outside the gate, at the hall's doors, in the compound's corners)
    for x, y in [g + [-gate_half - 18, 22], g + [gate_half + 18, 22],
                 front + [-34, 26], front + [34, 26],
                 px(cx - ph + 30, cy - pv + 30), px(cx + ph - 30, cy - pv + 30)]:
        small(BRAZIER, x, y, rng.integers(360), BRAZIER_SCALE)
    # (shield racks along the hall's sides, facing out; two runestones inside the gate)
    if hall is not None:
        for s in (-1, 1):
            for dy in (-40, 35):
                x, y = hall[0] + s * (HALL_HALF[0] * k_hall + 26), hall[1] + dy
                small(RACK, x, y, facing(s, 0), RACK_SCALE, 12)
    for s in (-1, 1):
        x, y = g + [s * 70, -40]
        small(RUNESTONE, x, y, facing(-s * 0.3, 1), int(rng.uniform(*RUNE_SCALE)))

    # The avenue of runestones from the site to the gate, facing across it
    side = np.array([-way[1], way[0]])
    for t in AVENUE[0]:
        for s in (-1, 1):
            x, y = site + way * t + side * s * AVENUE[1]
            small(RUNESTONE, x, y, facing(*(-side * s)), int(rng.uniform(*RUNE_SCALE)))

    # The thing's ring: its runestones facing its middle, a brazier there
    rx, ry = RING[:2]
    n, radius = RING_STONES
    a0 = rng.uniform(0, 2 * math.pi)
    for k in range(n):
        a = a0 + 2 * math.pi * k / n
        x, y = px(rx + math.cos(a) * radius, ry + math.sin(a) * radius)
        small(RUNESTONE, x, y, facing(-math.cos(a), -math.sin(a)),
              int(rng.uniform(*RUNE_SCALE)))
    small(BRAZIER, *px(rx, ry), rng.integers(360), BRAZIER_SCALE + 20)

    # The longship on its rollers in its yard, its prow down the slope (westward),
    # braziers at its prow, a shield rack and a runestone by it
    (sx_, sy_), ship_scale = SHIP
    ship_rot = facing(-1, 0.12)
    ship = place("longhall", px(sx_, sy_), ship_rot, SHIP_HALF, ship_scale, LONGSHIP,
                 jitter=[(0, 0), (-20, 0), (20, 0)])
    if ship is not None:
        k_ship = scale_k * ship_scale / 100
        r = math.radians(ship_rot)
        # (the model's +y on the map: (-sin, -cos); its +x: (cos, -sin))
        fwd = np.array([-math.sin(r), -math.cos(r)])
        right = np.array([math.cos(r), -math.sin(r)])
        prow = np.array(ship) + fwd * (SHIP_HALF[1] * k_ship + 18)
        for s in (-1, 1):
            small(BRAZIER, *(prow + right * s * 30), rng.integers(360), BRAZIER_SCALE)
        small(RACK, *(np.array(ship) + right * (SHIP_HALF[0] * k_ship + 30)),
              facing(*right), RACK_SCALE, 12)
        small(RUNESTONE, *(np.array(ship) - fwd * (SHIP_HALF[1] * k_ship + 30)),
              facing(*fwd), int(rng.uniform(*RUNE_SCALE)))

    # The spectral trees
    for (gx, gy), r0, r1, n in GHOSTS:
        placed = 0
        for _ in range(n * 8):
            if placed >= n:
                break
            a = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(r0, r1)
            x, y = px(gx + math.cos(a) * r, gy + math.sin(a) * r)
            if small(GHOST, x, y, rng.integers(360), int(rng.uniform(*GHOST_SCALE)), 12):
                placed += 1

    # (the plants under the pieces and round the small ones removed)
    extra = [((p[1], p[2]), 26) for p in out if prop_types[p[0]] == "nordprop"]
    kept = [p for p in props if not (p[0] in cleared and (
        under(p[1], p[2], extra) or
        taken[min(rows - 1, max(0, round(p[2] / cell))), min(cols - 1, max(0, round(p[1] / cell)))]))]
    print("valhalla: relief %+.0f..%+.0f px; %d plants removed; %s" % (
        delta.min(), delta.max(), len(props) - len(kept),
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out


#: The braziers' fire lighting the ground round them at night (the island's glow map, a
#: box of its own round them all): its color (sRGB: fire orange, no blue, its peak kept
#: off white: on the night's blue snow a bluer one read pink), its strength (a splash's peak,
#: before the exposure), its spread (cells, a gaussian, at BRAZIER_SCALE), the box's
#: margin round the braziers (cells)
BRAZIER_TINT = (255, 140, 4)
BRAZIER_POWER = 1.2
BRAZIER_SPREAD = 2.8
BRAZIER_PAD = 6


def brazier_light(props, prop_types, cell, exposure, strongest):
    """The light Valhalla's braziers cast round them (linear RGB, a pixel per cell, as
    island1_map.py's glow maps) and its box (cells: x, y, width, height); (None, None)
    without a brazier. `exposure`, `strongest`: the glow maps' (light = strongest * (1 -
    exp(-sum * exposure)))"""
    kind = prop_types.index("nordprop")
    return splash_light(
        [(p[1], p[2], BRAZIER_TINT, BRAZIER_POWER, BRAZIER_SPREAD * p[3] / BRAZIER_SCALE)
         for p in props if p[0] == kind and len(p) > 5 and p[5] == BRAZIER],
        cell, exposure, strongest, BRAZIER_PAD)
