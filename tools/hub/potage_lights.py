"""
Forêt Potage's circuit on the island lit and dressed along its track (after
potage_forest.py's forest and pot), with the pieces of `potageprop` (hub-props.ts
potagePropParts, a bit each):

- giant leek lamps (1) along the lap, one every LAMP_EVERY px or so, on one side then
  the other, LAMP_OUT px from the centerline (on the verge, over the bank), their bell
  hanging toward the track; gourd lanterns on their gallows (64) between them, on the
  other side, LANTERN_OUT px out, and POT_LANTERNS round the great pot; each lights
  the ground at night (`spots`: one box on the island's glow map, light_layer);
- log walls (16, a section in WALL_WHITE painted white, 32; 18 px high) outside WALL_CORNERS
  (map px: the centerline's vertices; round the corner's outer edge and WALL_LEAD px of
  its two straights) and along WALL_RUNS (map px on the centerline, the side, the
  sections), WALL_OUT px from the centerline, in the track's dug shoulder: solid;
- round cabbages (4, three sizes) and leeks without a lamp (2) in the forest near the
  track, small pumpkins in clumps (8, driven through) at the track's edge.

None on the track, on its anti-gravity section (ZONE_KEEP px round its wall), within
SITE_KEEP px of its start (its arch, its grid), SPUR_KEEP px of its spur road, nor on
a prop kept (made things). The lamps, lanterns and walls take the place of the
vegetables and plants under them (removed); the cabbages, leeks and pumpkins find room
between them.

island1_map.py's export calls dress_potage_lights after dress_potage_forest; its own
random numbers (SEED + 2740).
"""

import math

import numpy as np
from scipy.spatial import cKDTree

from circuit_features import zone_distance, zone_reach
from circuits import map_size, start_px, to_island
from neon_rooftop import splash_light
from soup_forest import BROCCOLI, CARROT, CLEARED, facing

#: The variants' bits (hub-props.ts potagePropParts)
LEEK_LAMP, LEEK, CABBAGE, PUMPKINS, WALL, WALL_PAINTED, LANTERN = 1, 2, 4, 8, 16, 32, 64
#: The leek lamps: one every this far along the lap (px), this far from the
#: centerline, their scale %; slid along the lap by these (px) to find room
LAMP_EVERY = 300
LAMP_OUT = 98
LAMP_SCALE = (160, 185)
LAMP_SLIDES = (0, 40, -40, 80, -80)
#: The gourd lanterns between them: px from the centerline, scale %; round the pot:
#: how many, their ring (px)
LANTERN_OUT = 84
LANTERN_SCALE = (140, 165)
POT_LANTERNS = (4, 172)
#: A lamp's bell and a lantern's gourd from their foot toward their front (model
#: units), their light on the ground: color (sRGB), strength, spread (cells); the
#: box's margin (cells: the light gone at its edge); their light's strongest (linear:
#: over the glow maps' own, GLOW_MAX: a clear green-yellow pool under each bell at
#: night, the track between two lamps left dark)
LAMP_REACH = 14
LAMP_LIGHT = ((170, 255, 90), 1.1, 2.8)
LANTERN_REACH = 6.2
LANTERN_LIGHT = ((255, 168, 70), 0.8, 2.0)
LIGHT_PAD = 11
LIGHT_MAX = 1.0
#: The low walls: px from the centerline, a section's length (model units), their
#: scale %, one painted white every this many; the corners walled on their outer
#: side (map px), px of their straights walled too; the runs on the straights (map px
#: on the centerline, the side: 1 the right of the driving direction, -1 its left,
#: the sections)
WALL_OUT = 59
WALL_SECTION = 16
WALL_SCALE = 100
WALL_WHITE = 3
WALL_CORNERS = [(1024, 160), (1152, 448), (960, 640), (1120, 896), (384, 1152)]
WALL_LEAD = 40
WALL_RUNS = [((640, 192), -1, 5), ((1008, 1024), 1, 4), ((480, 1088), -1, 5),
             ((1040, 768), -1, 4)]
#: The cabbages: (how many, scale range %) by size, px from the centerline (range);
#: the leeks without a lamp: how many, scale range %, px from the centerline; the
#: pumpkins' clumps: how many, scale range %, px from the centerline
CABBAGES = [(10, (190, 250)), (26, (120, 180)), (40, (60, 110))]
CABBAGE_OUT = (96, 300)
LEEKS = (30, (95, 150), (100, 320))
PUMPKIN_CLUMPS = (46, (110, 190), (58, 70))
#: px kept from the anti-gravity section's wall, the start, the spur road's centre
ZONE_KEEP = 26
#: No cabbage, leek nor pumpkin this near the great pot (px: seen from all round)
POT_CLEAR = 215
SITE_KEEP = 150
SPUR_KEEP = 80
#: The pieces' radius (model units): their foot, by variant
FOOT = {LEEK_LAMP: 4.6, LEEK: 3.7, CABBAGE: 7, PUMPKINS: 4.2, LANTERN: 1.2}
#: The others' (model units): the forest's carrots and broccoli trees, the
#: toadstools; the props kept: at least this (px)
VEGETABLE_FOOT = {CARROT: 6, BROCCOLI: 4.5}
TOADSTOOL_FOOT = 6
KEPT_MIN = 30
TRIES = 60


def _unit(v):
    return v / max(float(np.hypot(*v)), 1e-9)


def dress_potage_lights(fin, props, prop_types, cell, spec, track, zones, spur,
                        scale_k, seed):
    """Forêt Potage's circuit's lamps, lanterns, low walls, cabbages, leeks and
    pumpkins (see above). `track`: its centerline (island px, a loop); `zones`: its
    anti-gravity sections (island px); `spur`: its spur road (px polyline). Returns
    (the props, the lights' spots as splash_light's)"""
    rng = np.random.default_rng(seed)
    size = map_size(spec)
    kind = prop_types.index("potageprop")
    soupprop = prop_types.index("soupprop")
    mushroom = prop_types.index("mushroom")
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    half = spec["road_half"]
    n = len(track)
    step = float(np.hypot(*np.diff(np.r_[track, track[:1]], axis=0).T).mean())
    tree = cKDTree(track)
    site = np.array(start_px(spec), float)
    px, py = spec["hills"]["plateaus"][0][:2]
    pot = np.array(to_island(spec, px, py, size), float)
    spur_pts = []
    spur = np.asarray(spur, float)
    for a, b in zip(spur[:-1], spur[1:]):
        k = max(1, int(np.hypot(*(b - a)) / 8))
        spur_pts += [a + (b - a) * t / k for t in range(k + 1)]
    spur_tree = cKDTree(np.array(spur_pts))
    x0, y0 = spec["x0"], spec["y0"]

    def way(k, span=4):
        return _unit(track[(k + span) % n] - track[(k - span) % n])

    def right(k):
        # (the driving direction's right, the map's y down)
        t = way(k)
        return np.array([-t[1], t[0]])

    def allowed(p, clear=0.0):
        """Off the anti-gravity section, the start and the spur road"""
        if any(zone_distance(z, p[0], p[1]) < zone_reach(z) + ZONE_KEEP + clear
               for z in zones):
            return False
        if np.hypot(*(p - site)) < SITE_KEEP + clear:
            return False
        return spur_tree.query(p)[0] >= SPUR_KEEP + clear

    # --- The props there: the vegetables and toadstools (a lamp or a wall takes their
    # place), the plants (removed under the pieces), the others (kept)
    near = [p for p in props if x0 - 60 <= p[1] <= x0 + size + 60 and
            y0 - 60 <= p[2] <= y0 + size + 60]
    soft, kept = [], []
    for p in near:
        if p[0] == soupprop and len(p) > 5 and p[5] in VEGETABLE_FOOT:
            soft.append((p[1], p[2], VEGETABLE_FOOT[p[5]] * scale_k * p[3] / 100, id(p)))
        elif p[0] == mushroom:
            soft.append((p[1], p[2], TOADSTOOL_FOOT * scale_k * p[3] / 100, id(p)))
        elif p[0] not in cleared:
            kept.append((p[1], p[2], max(10 * scale_k * p[3] / 100, KEPT_MIN)))
    soft_xy = np.array([s[:3] for s in soft], float).reshape(-1, 3)
    kept = np.array(kept, float).reshape(-1, 3)
    taken = set()          # (the vegetables a piece takes the place of: their ids)
    discs = []             # (x, y, radius) of the pieces laid
    out = []
    spots = []
    counts = {}

    def on_kept(p, r):
        return len(kept) and bool((np.hypot(kept[:, 0] - p[0], kept[:, 1] - p[1]) <
                                   kept[:, 2] + r).any())

    def on_piece(p, r, gap=4.0):
        return any(math.hypot(p[0] - x, p[1] - y) < r + q + gap for x, y, q in discs)

    def lay(bit, p, scale, rot, r, name, replace):
        """A piece at p; `replace`: the vegetables under it taken away (else it must
        stand clear of them)"""
        if on_kept(p, r) or on_piece(p, r):
            return False
        if len(soft_xy):
            hit = np.flatnonzero(np.hypot(soft_xy[:, 0] - p[0], soft_xy[:, 1] - p[1]) <
                                 soft_xy[:, 2] + r + 3)
            hit = [k for k in hit if soft[k][3] not in taken]
            if hit and not replace:
                return False
            taken.update(soft[k][3] for k in hit)
        discs.append((p[0], p[1], r))
        out.append([kind, int(round(p[0])), int(round(p[1])), int(round(scale)),
                    int(round(rot)) % 360, bit])
        counts[name] = counts.get(name, 0) + 1
        return True

    def light(p, rot_to, reach, scale, spec_light):
        tint, power, spread = spec_light
        at = p + _unit(rot_to) * reach * scale_k * scale / 100
        spots.append((float(at[0]), float(at[1]), tint, power, spread))

    # --- The low walls: outside the corners, along the runs (laid first: the lamps
    # and the rest find room behind them)
    def wall_line(line):
        """Sections along a polyline (px), end to end"""
        line = np.array(line, float)
        seg = np.hypot(*np.diff(line, axis=0).T)
        arc = np.r_[0, np.cumsum(seg)]
        length = WALL_SECTION * scale_k * WALL_SCALE / 100
        count = int(arc[-1] // length)
        start = (arc[-1] - count * length) / 2
        for k in range(count):
            a, b = (np.array([np.interp(start + (k + e) * length, arc, line[:, 0]),
                              np.interp(start + (k + e) * length, arc, line[:, 1])])
                    for e in (0, 1))
            mid = (a + b) / 2
            if not allowed(mid) or on_kept(mid, length / 2):
                continue
            if tree.query(mid)[0] < half + 4:
                continue
            white = counts.get("wall", 0) % WALL_WHITE == WALL_WHITE - 1
            # (the section along the model's x: turned about z, the map's y down)
            rot = math.degrees(math.atan2(-(b[1] - a[1]), b[0] - a[0]))
            if len(soft_xy):
                hit = np.flatnonzero(np.hypot(soft_xy[:, 0] - mid[0],
                                              soft_xy[:, 1] - mid[1]) <
                                     soft_xy[:, 2] + length / 2)
                taken.update(soft[h][3] for h in hit)
            discs.append((mid[0], mid[1], length / 2 - 4))
            out.append([kind, int(round(mid[0])), int(round(mid[1])), WALL_SCALE,
                        int(round(rot)) % 360, WALL_PAINTED if white else WALL])
            counts["wall"] = counts.get("wall", 0) + 1
            if white:
                counts["white"] = counts.get("white", 0) + 1

    lead = int(round(WALL_LEAD / step))
    for cx_, cy_ in WALL_CORNERS:
        k = int(tree.query(to_island(spec, cx_, cy_, size))[1])
        t1, t2 = way(k - 12), way(k + 12)
        cross = float(t1[0] * t2[1] - t1[1] * t2[0])
        # (its outer side: the left of a turn to the right)
        out_side = -1.0 if cross > 0 else 1.0
        n1 = out_side * np.array([-t1[1], t1[0]])
        n2 = out_side * np.array([-t2[1], t2[0]])
        v = track[k]
        line = [track[(k - j) % n] + n1 * WALL_OUT for j in range(lead, 0, -4)]
        a1, a2 = math.atan2(n1[1], n1[0]), math.atan2(n2[1], n2[0])
        sweep = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        line += [v + WALL_OUT * np.array([math.cos(a1 + sweep * t),
                                          math.sin(a1 + sweep * t)])
                 for t in np.linspace(0, 1, 9)]
        line += [track[(k + j) % n] + n2 * WALL_OUT for j in range(4, lead + 1, 4)]
        wall_line(line)
    for (mx, my), side, sections in WALL_RUNS:
        k = int(tree.query(to_island(spec, mx, my, size))[1])
        reach = int(round(sections * WALL_SECTION * scale_k * WALL_SCALE / 100 / 2 / step))
        wall_line([track[(k + j) % n] + side * right(k + j) * WALL_OUT
                   for j in range(-reach, reach + 1, 4)])

    # --- The leek lamps along the lap, one side then the other; the gourd lanterns
    # between them, on the other side
    lamps = max(1, int(round(n * step / LAMP_EVERY)))
    first = int(tree.query(site)[1])
    for m in range(lamps):
        side = 1 if m % 2 else -1
        for bit, at, out_px, scales, reach, glow, name in (
                (LEEK_LAMP, m, LAMP_OUT, LAMP_SCALE, LAMP_REACH, LAMP_LIGHT, "lamp"),
                (LANTERN, m + 0.5, LANTERN_OUT, LANTERN_SCALE, LANTERN_REACH,
                 LANTERN_LIGHT, "lantern")):
            s = -side if bit == LANTERN else side
            scale = int(rng.uniform(*scales))
            for slide in LAMP_SLIDES:
                k = int(first + (at + 0.5) * n / lamps + slide / step) % n
                p = track[k] + s * right(k) * out_px
                r = FOOT[bit] * scale_k * scale / 100
                # (on its own stretch of the lap: no other stretch nearer)
                if not allowed(p, 20) or tree.query(p)[0] < out_px - 4:
                    continue
                to = track[k] - p
                if lay(bit, p, scale, facing(*to), r, name, True):
                    light(p, to, reach, scale, glow)
                    break
    count, ring = POT_LANTERNS
    a0 = rng.uniform(0, 2 * math.pi)
    for m in range(count):
        a = a0 + m / count * 2 * math.pi
        p = pot + ring * np.array([math.cos(a), math.sin(a)])
        scale = int(rng.uniform(*LANTERN_SCALE))
        if lay(LANTERN, p, scale, facing(*(pot - p)), FOOT[LANTERN] * scale_k *
               scale / 100, "lantern", True):
            light(p, pot - p, LANTERN_REACH, scale, LANTERN_LIGHT)

    # --- The cabbages, the leeks and the pumpkins, where there is room
    def scatter(bit, wanted, scales, out_range, name):
        placed = 0
        for _ in range(wanted * TRIES):
            if placed >= wanted:
                break
            k = int(rng.integers(n))
            side = 1 if rng.uniform() < 0.5 else -1
            d = rng.uniform(*out_range)
            scale = int(rng.uniform(*scales))
            rot = rng.uniform(0, 360)
            p = track[k] + side * right(k) * d
            r = FOOT[bit] * scale_k * scale / 100
            i, j = int(round(p[0] / cell)), int(round(p[1] / cell))
            if not (x0 + 24 <= p[0] <= x0 + size - 24 and
                    y0 + 24 <= p[1] <= y0 + size - 24):
                continue
            if fin["water"][j, i] or not allowed(p, r):
                continue
            # (as far from every stretch of the track; clear of the pot's top)
            if tree.query(p)[0] < min(d, out_range[0]) - 2 or \
                    np.hypot(*(p - pot)) < POT_CLEAR + r:
                continue
            if lay(bit, p, scale, rot, r, name, False):
                placed += 1

    for wanted, scales in CABBAGES:
        scatter(CABBAGE, wanted, scales, CABBAGE_OUT, "cabbage")
    scatter(LEEK, LEEKS[0], LEEKS[1], LEEKS[2], "leek")
    scatter(PUMPKINS, PUMPKIN_CLUMPS[0], PUMPKIN_CLUMPS[1], PUMPKIN_CLUMPS[2],
            "pumpkins")

    # --- The vegetables a lamp, a lantern or a wall took the place of, and the plants
    # under the pieces, removed
    d = np.array(discs)
    disc_tree = cKDTree(d[:, :2])
    reach = float(d[:, 2].max()) + 6
    near_ids = {id(p) for p in near}

    def under(x, y):
        return any(math.hypot(x - d[k, 0], y - d[k, 1]) < d[k, 2] + 4
                   for k in disc_tree.query_ball_point([x, y], reach))

    total = len(props)
    props = [p for p in props if not (id(p) in taken or (
        id(p) in near_ids and p[0] in cleared and under(p[1], p[2])))]
    print("potage lights: %s; %d lights; %d vegetables and plants removed" % (
        ", ".join("%s %d" % kv for kv in counts.items()), len(spots),
        total - len(props)))
    return props + out, spots


def light_layer(spots, cell, exposure, strongest):
    """The lamps' and lanterns' light on the ground at night (linear RGB, a pixel per
    cell, as island1_map.py's glow maps) and its box (cells): one light of the map,
    brighter than the others (LIGHT_MAX)"""
    return splash_light(spots, cell, exposure, max(strongest, LIGHT_MAX), LIGHT_PAD)
