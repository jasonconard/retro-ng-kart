"""
A player's idea: « Valhalla : dans un cratère, invisible de loin, accès par un tunnel des
enfers ; dedans, du relief et de vrais précipices, une autre teinte d'eau, et
l'anti-gravité pour rouler sur les parois du cratère. »

Valhalla's relief on the island (circuits.py, its spec's `crater`): its race's map is
all but flat (a built circuit: its void 4 px under its slabs; the race stays as it
is); laid into the island its track runs round the floor of a crater of dark rock, a
relief drawn here from a few numbers, as Forêt Potage's (forest_relief.py: the same
profile along the lap, level across the track and through its corners):

- `profile`: the track's height along its lap, (x, y, height px) at points of its
  centerline (map px, before it is turned), smoothed, level through each corner and on
  the starting grid (forest_relief.py lap_profile): hairpins going up and down round
  the peak in the middle;
- the pit: inside the track's loop and in its two notches (inside the convex hull of
  its centerline) the ground falls CLIFF px beyond the road's SHOULDER to the crater's
  floor, a lake LAKE px under the circuit's 0 (the island's water: a kart driving off
  the edge falls in and is fished out, as in its race's void): real drops, 45 to 155 px;
- `peak`: (x, y, height px, its top's radius, its foot's radius px) the rock peak in
  the middle of the loop, its top level (the hall of the fallen's, valhalla_decor.py),
  its sides uneven, standing in the lake; `stacks`: (x, y, height px, radius px) lone
  rocks standing in the lake;
- the wall: outside the track's hull the ground stays at the track's height (a ledge,
  LEDGE px beyond the shoulder), then rises WALL px to the crest, CREST px over the
  circuit's 0 (uneven: CREST_ROUGH, a ridged crown), level over TOP px, then falls
  back to the island's own ground over OUTER px (steeper at the top: a ring of rock
  seen from outside, nothing of the circuit seen over it); never on the island's
  roads (ROAD_CLEAR, ROAD_EASE);
- the gate: the wall cut down to the circuit's 0 along its spur road (GATE_HALF px
  flat either side, its sides rising GATE_SIDE px per px), or bored under by its
  tunnel (valhalla_gate.py, which shapes its portals' faces);
- the island's own anti-gravity sections (circuits.py island_zones): level along,
  the ledge under their wall as wide as it; one on the wall itself (`wall`: a
  player's request, « rouler en anti-gravité sur la paroi du cratère elle-même »):
  the rock rises from under its curled road's top edge (circuits.py zone_wall_foot),
  the crater's wall brought in to it round its corner;
- the island's own lap (its spec's `detour`, `course`): the ground under its two
  ends (abutments), the peak cut down to its bridges' decks before its tunnel's
  portals and shaped round them (the gate's portals' numbers, tunnels.py), the lake
  under its bridges their decks (the island's bridges': the water drawn under them).

Its random numbers: the island's SEED + 2800 (the wall's and the peak's unevenness: a
noise read at each point's place on the map, the same whatever the window).

circuits.py's _stamp calls lay_crater in place of the square's blend into the island
(_ease): the square's points and those OUT px round it. `python
tools/hub/valhalla_crater.py [out.png]` draws the relief alone (no island: flat ground
round it), to look at it without the ten minutes of an export.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import ConvexHull, cKDTree

from forest_relief import GRID_LEVEL, SHOULDER, _smoothstep, _step, _zone_line, \
    lap_profile
from tunnels import COVER, HEAD, HEAD_HALF, MOUTH_LEVEL, SIDE, STRIP, TUBE_HALF

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 2800
SEED = 1987 + 2800
#: The lake at the bottom of the pit (px, relative to the circuit's 0)
LAKE = -70.0
#: The fall from the track's shoulder to the pit (px across)
CLIFF = 40.0
#: The track's height eased into the ledge's own over this far beyond its shoulder (px:
#: a slope a kart drives), a pond's least size (points)
LEDGE_EASE = 140.0
POND = 6
#: Outside the hull: the ledge beyond the track's shoulder (px), the wall's face (px
#: across), its crest (px over the circuit's 0), the crest's unevenness (px either
#: way; its features, px), its level top (px across), its fall back to the island's
#: ground outside (px across)
LEDGE = 30.0
WALL = 160.0
CREST = 250.0
CREST_ROUGH = 42.0
CREST_FEATURE = 150.0
TOP = 30.0
OUTER = 240.0
#: The wall's foot wandering (px either way; its features, px), the rock's small
#: unevenness on the wall (px either way; its features, px)
WANDER = 18.0
WANDER_FEATURE = 130.0
ROUGH = 12.0
ROUGH_FEATURE = 44.0
#: Calm (no wandering, no unevenness) within this of the gate's axis and of an
#: anti-gravity section (px), eased back over as much again
CALM = 110.0
#: The island's roads: the island's ground kept within ROAD_CLEAR px of them, the
#: crater's eased in over ROAD_EASE px beyond
ROAD_CLEAR = 36.0
ROAD_EASE = 90.0
#: The points round the square laid with it (px: the wall and its fall, their
#: wandering)
OUT = 480
#: The gate cut through the wall along the spur road (px flat either side of it, its
#: sides' slope px per px)
GATE_HALF = 40.0
GATE_SIDE = 1.3
#: The snow on the wall: over this share of its height (and a noise's share)
SNOW_FROM = 0.62
SNOW_NOISE = 0.14
#: Water: the points this deep in the pit (the share of the fall)
WET = 0.9
#: The circuit's own props kept where the ground slopes less than this (px per px)
LEDGE_SLOPE = 0.35
#: features.json's `slopes`: the ground steeper than this (px per px) stops a kart
#: climbing it (hub-features.ts SLOPE_CLIMB is 0.5: the gentle foot outside is driven
#: up to where the rock rises), its mask's cell (px), off the roads' edge by this (px)
CLIMB = 0.8
SLOPE_CELL = 8
SLOPE_ROAD = 20.0
#: No lone point more than this off its neighbours' median (px: check_island.py's
#: SPIKE is 60), off the track
DESPIKE = 48.0
#: The island's own lap (`detour`): its bridges' decks' points this far from its axis
#: (px: the road's half and a cell and a half, the kart's ground level between its
#: railings), the peak cut down to them this far from the axis before each portal (px;
#: its sides rising tunnels.py's SIDE beyond)
DECK_HALF = 74.0
COURT_HALF = 64.0
#: Beside it (within SHEER px of its axis, eased over SHEER_EASE px beyond) the lake
#: comes nearer the track's edge: the shoulder there (px), its bridges longer for it
#: (the fall as wide as elsewhere: a sheer one left lone points, check_island.py's
#: spikes); not this close to an anti-gravity section (px: its ground level)
SHEER = 110.0
SHEER_EASE = 50.0
SHEER_SHOULDER = 8.0
SHEER_ZONE = 100.0
#: Its ring's height at its two ends this close to its floor's (px)
FLOOR_OFF = 3.0


def _noise(seed, feature, mx, my):
    """A smooth noise (-1..1, about) read at map px points: a lattice of `feature` px
    drawn once over the map and far round it (the same whatever the points asked)"""
    lo, hi = -1024.0, 2304.0
    n = int((hi - lo) / feature) + 4
    lattice = np.random.default_rng(seed).uniform(-1, 1, (n, n))
    u = (np.asarray(mx, float) - lo) / feature + 1
    v = (np.asarray(my, float) - lo) / feature + 1
    return ndimage.map_coordinates(lattice, [v, u], order=3, mode="nearest") * 1.4


def _hull(line, profile, mx, my):
    """The track's convex hull: each point's signed distance to it (px: < 0 inside)
    and the height of the hull's nearest point (the track's there; across a notch,
    from one corner's height straight to the other's)"""
    hull = ConvexHull(line)
    idx = hull.vertices
    verts = line[idx]
    pts = np.stack([np.ravel(mx), np.ravel(my)], axis=1).astype(float)
    best = np.full(len(pts), np.inf)
    level = np.zeros(len(pts))
    foot = np.zeros((len(pts), 2))
    inside = np.ones(len(pts), bool)
    # (qhull's order: counter-clockwise in its own axes; the sign taken from the
    # hull's centre, whatever the order)
    centre = verts.mean(0)
    for k in range(len(verts)):
        a, b = verts[k], verts[(k + 1) % len(verts)]
        ab = b - a
        t = np.clip(((pts[:, 0] - a[0]) * ab[0] + (pts[:, 1] - a[1]) * ab[1]) /
                    float(ab[0] ** 2 + ab[1] ** 2), 0, 1)
        q = a + t[:, None] * ab
        dist = np.hypot(*(pts - q).T)
        side = ab[0] * (pts[:, 1] - a[1]) - ab[1] * (pts[:, 0] - a[0])
        ref = ab[0] * (centre[1] - a[1]) - ab[1] * (centre[0] - a[0])
        inside &= side * ref >= 0
        nearer = dist < best
        best = np.where(nearer, dist, best)
        ta, tb = profile[idx[k]], profile[idx[(k + 1) % len(verts)]]
        level = np.where(nearer, ta + t * (tb - ta), level)
        foot = np.where(nearer[:, None], q, foot)
    # (along the track itself: its own height there, not the chord's)
    d_line, at = cKDTree(line).query(foot)
    level = np.where(d_line < 6.0, profile[at], level)
    shape = np.shape(mx)
    return np.where(inside, -best, best).reshape(shape), level.reshape(shape)


def _rock(rock, rough, mx, my):
    """A rock's share at map px points (1 on its level top, 0 beyond its foot):
    `rock` (x, y, height, its top's radius, its foot's), its flanks uneven (`rough`:
    the small unevenness there), its top's edge as drawn"""
    px, py, _, top, foot = rock
    r = np.hypot(mx - px, my - py)
    r = r + (foot - top) * 0.3 * rough * np.clip((r - top) / (foot - top), 0, 1) \
        if top else r + foot * 0.1 * rough
    return 1 - _smoothstep((r - top) / (foot - top))


def course(spec, line, zones=()):
    """The island's own lap's detour off the race's ring (its spec's `detour`; map px,
    before the circuit is turned), None without one: straight from `leave` to `back`,
    its `start`, its unit way `u`, the unit across it `n`, its `length`; `ends` (px along
    it): the ground under it up to the first, from the second on (its abutments);
    `ta`, `tb`: its tunnel's portals, where the peak stands COVER px over its floor
    across the whole tube; `floor`: its height, level all the way (its bridges' spans
    are drawn level), the ring's at its two ends within FLOOR_OFF px"""
    if "detour" not in spec:
        return None
    c, det = spec["crater"], spec["detour"]
    line = np.asarray(line, float)
    profile = lap_profile(c, line, zones)
    start, end = np.array(det["leave"], float), np.array(det["back"], float)
    tree = cKDTree(line)
    floor = float(det["floor"])
    for p in (start, end):
        off = float(profile[tree.query(p)[1]]) - floor
        assert abs(off) <= FLOOR_OFF, "%s: its ring %+.1f px off its detour's floor " \
            "at (%d, %d)" % (spec["id"], off, p[0], p[1])
    length = float(np.hypot(*(end - start)))
    u = (end - start) / length
    n = np.array([-u[1], u[0]])
    # (the peak as it stands in the lake, over the tube's whole width)
    t = np.arange(0, length + 1, 2.0)
    cover = np.full(len(t), np.inf)
    for s in np.linspace(-TUBE_HALF, TUBE_HALF, 9):
        q = start + np.outer(t, u) + s * n
        rough = _noise(SEED + 1, ROUGH_FEATURE, q[:, 0], q[:, 1])
        w = _rock(c["peak"], rough, q[:, 0], q[:, 1])
        rock = LAKE + (c["peak"][2] - LAKE) * w + ROUGH * 0.5 * rough * w * (1 - w) * 4
        cover = np.minimum(cover, rock - floor)
    # (a little more than the tunnel's own: the grid's points beside the samples)
    deep = np.flatnonzero(cover >= COVER + 4)
    assert len(deep) and (cover[deep[0]:deep[-1] + 1] >= COVER).all(), \
        "%s: its peak too low over its detour's tunnel" % spec["id"]
    ta, tb = float(t[deep[0]]), float(t[deep[-1]])
    ends = (float(det["abutment"][0]), length - float(det["abutment"][1]))
    assert ends[0] + 2 * MOUTH_LEVEL < ta and tb + 2 * MOUTH_LEVEL < ends[1], \
        "%s: no room for its detour's bridges" % spec["id"]
    return {"start": start, "end": end, "u": u, "n": n, "length": length,
            "ends": ends, "ta": ta, "tb": tb, "floor": floor}


def crater(spec, line, mx, my, grid, zones=(), calm=()):
    """The crater's relief at map px points (`mx`, `my`: the circuit's map, before it
    is turned; beyond its sides too): a dict of `h` (px, relative to the circuit's
    0), `mix` (1: the crater's own ground, down to 0: the island's, beyond the wall's
    foot), `water` (the lake), `wall` (0..1: up the wall, 1 on its crest and beyond),
    `snow`, `track` (the distance to the track, px) and `sd` (to its hull). `line`:
    the race's centerline (map px: its ring, all of it a road on the island), `grid`:
    the starting grid's places, `zones`: the island's
    own anti-gravity sections, `calm`: polylines (map px) the wall stays even round;
    with the island's own lap (`detour`): `deck` (its bridges' decks' points: no
    water of the lake's there) and `lap` (the points along it left as shaped)"""
    c = spec["crater"]
    half = spec["road_half"]
    profile = lap_profile(c, line, zones)
    way = course(spec, line, zones)
    shape = np.shape(mx)
    points = np.stack([np.ravel(mx), np.ravel(my)], axis=1).astype(float)
    if way is not None:
        # (the ground under its two ends: the ring's height there, level)
        stubs = [(np.arange(0, way["ends"][0], 3.0), way["floor"]),
                 (np.arange(way["ends"][1], way["length"], 3.0), way["floor"])]
        line = np.concatenate([line] + [way["start"] + np.outer(t, way["u"])
                                        for t, _ in stubs])
        ring = profile
        profile = np.concatenate([profile] + [np.full(len(t), z) for t, z in stubs])
    else:
        ring = profile
    hull_line = line[:len(ring)]
    tree = cKDTree(line)
    d, at = tree.query(points)
    quiet = np.full(len(points), np.inf)
    for zone in zones:
        pts = np.asarray(zone["points"], float)
        _, z_at = tree.query(pts)
        assert float(np.ptp(profile[z_at])) <= 0.05, \
            "%s: its anti-gravity section on a slope" % spec["id"]
        dz = cKDTree(_zone_line(zone)).query(points)[0]
        d = np.minimum(d, dz)
        quiet = np.minimum(quiet, dz)
    for poly in calm:
        quiet = np.minimum(quiet, cKDTree(_zone_line({"points": poly})).query(points)[0])
    d, at, quiet = d.reshape(shape), at.reshape(shape), quiet.reshape(shape)
    lively = _smoothstep((quiet - CALM) / CALM)
    sd, ledge = _hull(hull_line, ring, mx, my)

    # The land: the track and its shoulder at the lap's height, eased beyond into the
    # hull's own height (the ledges: gently, driven over)
    near = 1 - _smoothstep((d - half - SHOULDER) / LEDGE_EASE)
    land = ledge + (profile[at] - ledge) * near
    # The pit: inside the hull, CLIFF px beyond the track's shoulder, the lake's
    # floor; only where it holds water: a hollow too narrow to reach the lake's
    # level (the foot of a notch's causeway against the hull's side) would be a dry
    # trench a kart falls into and never leaves, so it stays a ledge
    shoulder = SHOULDER
    if way is not None:
        # (its points in the detour's frame: along it, across it; the lake up to
        # the track's edge beside its bridges' ends)
        t_pt = (mx - way["start"][0]) * way["u"][0] + (my - way["start"][1]) * way["u"][1]
        s_pt = (mx - way["start"][0]) * way["n"][0] + (my - way["start"][1]) * way["n"][1]
        sheer = (1 - _smoothstep((np.abs(s_pt) - SHEER) / SHEER_EASE)) * \
            (1 - _smoothstep(np.maximum(-t_pt, t_pt - way["length"]) / SHEER_EASE))
        sheer = sheer * _smoothstep((quiet - SHEER_ZONE) / SHEER_EASE)
        shoulder = SHOULDER + (SHEER_SHOULDER - SHOULDER) * sheer
    pit = _smoothstep((d - half - shoulder) / CLIFF) * _smoothstep(-sd / CLIFF)
    water = pit > WET
    lab, _ = ndimage.label(water)
    water &= (np.bincount(lab.ravel()) >= POND)[lab] & (lab > 0)
    if water.any():
        to_water = cKDTree(points[water.ravel()]).query(points)[0].reshape(shape)
        pit = pit * (1 - _smoothstep((to_water - CLIFF * 1.2) / (CLIFF * 0.8)))
    else:
        pit = np.zeros(shape)
    h = land * (1 - pit) + LAKE * pit
    # (the peak in the loop's middle and the lone rocks: uneven sides, standing in
    # the lake)
    rough = _noise(SEED + 1, ROUGH_FEATURE, mx, my)
    rocky = np.zeros(shape, bool)
    for k, rock in enumerate(
            [c["peak"]] + [(x, y, z, 0.0, r) for x, y, z, r in c.get("stacks", ())]):
        # (its flanks uneven, its top's edge as drawn: the hall stands on it)
        height = rock[2]
        w = _rock(rock, rough, mx, my)
        assert not (w > 0).any() or d[w > 0].min() > half + SHOULDER + CLIFF * 0.5, \
            "%s: a rock's foot on its track (%d)" % (spec["id"], k)
        # (its top level, its flanks a little rough)
        h = h + (height - h) * w + ROUGH * 0.5 * rough * w * (1 - w) * 4
        water &= w < 0.04
        rocky |= w >= 0.04
    h = np.where(water, LAKE, h)
    deck = np.zeros(shape, bool)
    lap = np.zeros(shape, bool)
    if way is not None:
        # The island's own lap: before each portal the peak cut down to the bridge's
        # deck; the portals' faces (the ground over each capped at its headwall's
        # top, rising behind its strip and beyond its sides); the decks' points at
        # the deck's height (the lake's and the lower half of the fall to it: the
        # water drawn under them; the others: the rock the bridge stands on at its
        # ends, the peak's before its portals)
        ta, tb, floor = way["ta"], way["tb"], way["floor"]
        level = floor
        over = (t_pt > way["ends"][0]) & (t_pt < way["ends"][1])
        outside = over & ((t_pt <= ta + 2) | (t_pt >= tb - 2))
        cap = level + np.maximum(0.0, np.abs(s_pt) - COURT_HALF) * SIDE
        h = np.where(outside, np.minimum(h, cap), h)
        for inward in (t_pt - ta, tb - t_pt):
            top = floor + HEAD + (np.maximum(0, inward - STRIP[1]) +
                                  np.maximum(0, np.abs(s_pt) - HEAD_HALF)) * SIDE
            h = np.where((inward >= 0) & (h > top) & (t_pt >= ta) & (t_pt <= tb), top, h)
        # (not the ring's own ground at its two ends: the road it leaves there)
        strip = outside & (np.abs(s_pt) <= DECK_HALF) & (pit > 0.02)
        deck = strip & (water | ((pit > 0.5) & ~rocky))
        h = np.where(strip, level, h)
        water = water & ~deck
        lap = strip | ((t_pt >= ta) & (t_pt <= tb) & (np.abs(s_pt) <= TUBE_HALF + 16))

    # The wall beyond the ledge, its crest, its fall to the island's ground
    wander = WANDER * _noise(SEED + 2, WANDER_FEATURE, mx, my) * lively
    out = sd + wander - (half + SHOULDER + LEDGE)
    for zone in zones:
        # (the ledge under a section's curled road as wide as it)
        dz = cKDTree(_zone_line(zone)).query(points)[0].reshape(shape)
        out = np.minimum(out, dz - zone.get("ledge", half + SHOULDER + LEDGE))
    hugged = np.zeros(shape, bool)
    for zone in zones:
        if not zone.get("wall"):
            continue
        # (a section on the wall itself: the rock from under its curled road's top
        # edge, the wall brought in to it round its corner and a little way on
        # either side, its foot drawn back to the wall's own beyond its ends)
        from circuits import ZONE_WALL_SLOPE, zone_frame, zone_wall_foot
        _, s_z, u_z = zone_frame(zone, mx, my)
        hug = u_z - zone_wall_foot(zone, s_z)
        hugged |= (hug > out) & (u_z > 0)
        out = np.where(u_z > 0, np.maximum(out, hug), out)
    s = np.clip(out / WALL, 0, 1)
    face = 1 - (1 - s) ** 2.2
    crest = CREST + CREST_ROUGH * _noise(SEED + 3, CREST_FEATURE, mx, my) * lively
    if hugged.any():
        # (under a section: its foot as steep as its curled road lets it be,
        # ZONE_WALL_SLOPE px per px, the rock right behind the road's top edge)
        face = np.where(hugged, 1 - (1 - s) ** (ZONE_WALL_SLOPE * WALL / np.maximum(
            crest - h, 1.0)), face)
    h = h + (crest - h) * face + ROUGH * rough * face * lively
    t = np.clip((out - WALL - TOP) / OUTER, 0, 1)
    mix = (1 - t) ** 1.5
    snow = (face * mix > SNOW_FROM + SNOW_NOISE * _noise(SEED + 4, 70.0, mx, my)) & \
        (out > 0)

    level = 0.0
    if len(grid):
        _, g_at = tree.query(np.array(grid, float))
        level = float(np.ptp(profile[g_at]))
    assert level <= GRID_LEVEL, "%s: its starting grid on a slope (%.1f px)" % (
        spec["id"], level)
    grade = np.abs(np.diff(np.r_[ring, ring[:1]])) / _step(hull_line)
    info = "hairpins %+.0f..%+.0f px along its lap (%.0f px of relief, steepest %.0f " \
        "%%), its lake at %+.0f px (drops of %.0f to %.0f px), its peak %+.0f px, its " \
        "wall's crest %+.0f px, its starting grid level within %.1f px" % (
            profile.min(), profile.max(), np.ptp(profile), 100 * grade.max(), LAKE,
            profile.min() - LAKE, profile.max() - LAKE, c["peak"][2], CREST, level)
    return {"h": h, "mix": mix, "water": water, "wall": face, "snow": snow, "track": d,
            "sd": sd, "inner": out < WALL + TOP / 2, "info": info, "profile": profile,
            "deck": deck, "lap": lap, "course": way}


def _polyline_distance(poly, x, y):
    """Each point's distance (px) to a polyline, and how far along it its nearest
    point is (px)"""
    pts = np.asarray(poly, float)
    best = np.full(np.shape(x), np.inf)
    along = np.zeros(np.shape(x))
    run = 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a
        length = float(np.hypot(*ab))
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / max(length ** 2, 1e-9),
                    0, 1)
        dist = np.hypot(x - a[0] - t * ab[0], y - a[1] - t * ab[1])
        nearer = dist < best
        best = np.where(nearer, dist, best)
        along = np.where(nearer, run + t * length, along)
        run += length
    return best, along


def despike(h, free, limit=DESPIKE):
    """The lone points of a sheer edge brought within `limit` px of their 3x3
    neighbours' median (`free`: the points that may move)"""
    for _ in range(6):
        med = ndimage.median_filter(h, 3, mode="nearest")
        h = np.where(free, np.clip(h, med - limit, med + limit), h)
    return h


def lay_crater(spec, fin, before, cell, names, base, i0, j0, n, size, line, grid, zones,
               to_map, spur=None, gate=None):
    """The crater laid into fin: the square's points (i0, j0, n a side) and those OUT
    px round it. `before`: the island's heights before the square was laid (the
    ground the wall falls back to, in the square's far corners too). `to_map(x, y)`: the map's point under an island px point; `spur`: its
    spur road (island px, from the island's road to its track); `gate`: None (the wall
    cut down along the spur road) or a function (valhalla_gate.py: the tunnel's
    portals shaped, `gate(window, x, y, h, base)` returning the heights). Returns the
    window's slices and its fields (crater's dict, in the window)"""
    rows, cols = fin["h"].shape
    m = OUT // cell
    win = (slice(max(0, j0 - m), min(rows, j0 + n + m)),
           slice(max(0, i0 - m), min(cols, i0 + n + m)))
    jj, ii = np.mgrid[win]
    x, y = ii * cell, jj * cell
    mx, my = to_map(x, y)
    calm = []
    if spur is not None:
        sx, sy = to_map(np.array([p[0] for p in spur], float),
                        np.array([p[1] for p in spur], float))
        calm.append(np.stack([sx, sy], axis=1))
    f = crater(spec, line, mx, my, grid, zones, calm)
    ground = before[win].copy()
    square = np.zeros(ground.shape, bool)
    square[j0 - win[0].start:j0 - win[0].start + n,
           i0 - win[1].start:i0 - win[1].start + n] = True
    # The island's roads (but the spur): their ground kept
    # (not the circuit's own track, flagged in its square already)
    road = fin["road"][win] & ~square
    d_spur = np.full(ground.shape, np.inf)
    if spur is not None:
        d_spur, along = _polyline_distance(spur, x, y)
        road &= ~((d_spur < 44) & (along > 44))
    d_road = ndimage.distance_transform_edt(~road) * cell if road.any() else \
        np.full(ground.shape, np.inf)
    near_gate = d_spur < CALM
    by_road = _smoothstep((d_road - ROAD_CLEAR) / ROAD_EASE)
    mix = f["mix"] * np.where(near_gate, np.maximum(by_road, _smoothstep(
        (d_road - ROAD_CLEAR) / 24.0)), by_road)
    fixed = (fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"])[win] & ~square
    assert not (fixed & (mix > 0)).any(), "%s: its wall over the island's water" % \
        spec["id"]
    h = ground + (base + f["h"] - ground) * mix
    if gate is None and spur is not None:
        # (the wall cut down along the spur road, level with the circuit's 0)
        cap = base + np.maximum(0.0, d_spur - GATE_HALF) * GATE_SIDE
        cut = np.minimum(h, cap)
        h = h + (cut - h) * _smoothstep(mix / 0.3)
    elif gate is not None:
        h = gate(win, x, y, h, base, mix)
    free = (mix > 0) & (f["track"] > spec["road_half"] + SHOULDER) & ~f["water"] & \
        (d_spur > GATE_HALF) & ~f["lap"]
    h = despike(h, free)
    on_track = square & (f["track"] <= spec["road_half"])
    # (within a tenth of a px: the gate's forecourt, level at the circuit's 0, where
    # the lap's profile comes down to it)
    assert (mix[on_track] == 1).all() and \
        np.abs(h - base - f["h"])[on_track].max() < 0.1, \
        "%s: its track off its lap's profile" % spec["id"]
    changed = mix > 0
    fin["h"][win] = np.where(changed, h, ground)
    # (the crater's own dark rock inside, up to the crest; outside, the island's
    # rock where the wall stands a third of the way up at least (a mountain as the
    # others, seen from afar), the island's own biome below; snow on its top)
    rock = (mix > 0.3) | square
    biome = fin["biome"][win]
    biome = np.where(rock, names.index("rock"), biome)
    biome = np.where((rock & f["inner"]) | square, names.index(spec["biome"]), biome)
    biome = np.where(f["snow"] & rock, names.index("snow"), biome)
    fin["biome"][win] = biome
    # (its lake: the island's water, in its square only)
    assert not (f["water"] & ~square).any(), "%s: its lake out of its square" % spec["id"]
    fin["water"][win] = np.where(square, f["water"], fin["water"][win])
    if f["deck"].any():
        # (its lap's bridges' decks: the island's bridges', the water drawn under
        # them at the lake's level, the kart rolling on their height)
        assert not (f["deck"] & ~square).any(), "%s: its bridges out of its square" % \
            spec["id"]
        if "deck" not in fin:
            fin["deck"] = np.zeros((rows, cols), bool)
        fin["deck"][win] |= f["deck"]
        fin["bridge"][win] |= f["deck"]
    keep = np.zeros((rows, cols), bool)
    keep[win] = changed
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    for name in ("banks_kept", "ring"):
        if name not in fin:
            fin[name] = np.zeros((rows, cols), bool)
        fin[name][win] |= changed
    # (the ground as it was under the wall: natural_heights)
    fin.setdefault("made_relief", []).append((win, changed, ground))
    print("circuit %s: a crater, %s; %d points laid round its square (the wall up to "
          "%.0f px over the island's ground, %d of snow)" % (
              spec["id"], f["info"], int((changed & ~square).sum()),
              float((h - ground)[changed & ~square].max()),
              int((f["snow"] & rock).sum())))
    f["mix"] = mix
    return win, f


def natural_heights(fin):
    """The island's heights without the craters' walls and pits (lay_crater: the
    ground as it was there), for the placers looking for the countryside's hilltops"""
    h = fin["h"]
    for win, changed, ground in fin.get("made_relief", ()):
        h = h.copy()
        h[win] = np.where(changed, ground, h[win])
    return h


def on_ledges(props, win, f, cell):
    """The circuit's own props (its map's trees and runestones) left on the crater's
    level ground: none in the lake, on a cliff, on a rock or up the wall"""
    j0, i0 = win[0].start, win[1].start
    gy, gx = np.gradient(f["h"])
    level = (np.hypot(gx, gy) < LEDGE_SLOPE * cell) & ~f["water"] & (f["wall"] < 0.02)
    # (none on its island lap's bridges nor before its portals)
    level &= ~f["lap"]
    level = ndimage.binary_erosion(level, iterations=1)
    kept = []
    for p in props:
        i, j = int(round(p[1] / cell)) - i0, int(round(p[2] / cell)) - j0
        if 0 <= j < level.shape[0] and 0 <= i < level.shape[1] and level[j, i]:
            kept.append(p)
    return kept


def crater_slopes(spec, heights, cell, roads):
    """The crater's slopes too steep to climb, for features.json (the hub's ground has
    no walls of its own: a kart climbs any slope; hub-features.ts stops it climbing
    these, as Frost Peak's banks, frost_run.py run_walls): a mask (bool, SLOPE_CELL px
    a cell) over its square and OUT px round it, and its corner (island px): the
    ground as laid (`heights`: the island's points) steeper than CLIMB, off its track
    and the island's roads (`roads`: [(points px, half px)], its spur road in)"""
    from circuits import map_size, ring_px, track_px
    size = map_size(spec)
    x0, y0 = spec["x0"] - OUT, spec["y0"] - OUT
    n = (size + 2 * OUT) // SLOPE_CELL
    yy, xx = np.mgrid[0:n, 0:n] * SLOPE_CELL + SLOPE_CELL / 2
    gx, gy = (xx + x0) / cell, (yy + y0) / cell
    ground = ndimage.map_coordinates(np.asarray(heights, float), [gy, gx], order=1,
                                     mode="nearest")
    sy, sx = np.gradient(ground, SLOPE_CELL)
    steep = np.hypot(sx, sy) > CLIMB
    points = np.stack([(xx + x0).ravel(), (yy + y0).ravel()], axis=1)
    lines = [(track_px(spec), spec["road_half"]),
             (ring_px(spec), spec["road_half"])] + [
        (_zone_line({"points": pts}), half) for pts, half in roads
        if (np.abs(np.asarray(pts, float) - (x0 + n * SLOPE_CELL / 2,
                                             y0 + n * SLOPE_CELL / 2))
            < n * SLOPE_CELL / 2 + 64).all(axis=1).any()]
    climbed = steep.copy()
    for pts, half in lines:
        d = cKDTree(np.asarray(pts, float)).query(points, distance_upper_bound=half + 40)[0]
        steep &= ~(d.reshape(steep.shape) < half + SLOPE_ROAD)
    from circuit_features import circuit_features
    from circuits import ZONE_APRON, zone_frame, zone_rock
    for zone in (circuit_features(spec) or {}).get("antiGravity", []):
        if zone.get("wall"):
            # (the rock behind a section on the wall, past its curbs: not climbed
            # from its ends, where its bank is still low)
            reach = zone["half"] + zone.get("curb", 0)
            _, _, u = zone_frame(zone, xx + x0, yy + y0)
            steep |= climbed & (u > reach + SLOPE_CELL) & \
                zone_rock(zone, xx + x0, yy + y0, reach + ZONE_APRON + half)
    return steep, (x0, y0)


def main():
    """The relief alone, shaded (flat ground round it)"""
    import sys
    from PIL import Image
    from circuits import CIRCUITS, _centerline, island_zones, map_size, race_line, \
        start_grid
    spec = next(c for c in CIRCUITS if c["id"] == "valhalla")
    size = map_size(spec)
    line = race_line(spec)
    step = 4
    my, mx = np.mgrid[-OUT:size + OUT:step, -OUT:size + OUT:step]
    f = crater(spec, line, mx, my, start_grid(spec)[0], island_zones(spec))
    h = f["h"] * f["mix"]
    gy, gx = np.gradient(h / step)
    shade = np.clip(0.62 + 0.5 * (-gx - gy) / np.sqrt(1 + gx * gx + gy * gy), 0, 1)
    rgb = np.dstack([shade * 150, shade * 150, shade * 160])
    rgb[f["snow"]] = (shade[f["snow"]] * 255)[:, None]
    rgb[f["water"]] = (60, 200, 150)
    on = f["track"] <= spec["road_half"]
    rgb[on] = rgb[on] * 0.5 + np.array((40, 60, 110))
    # (its bridges' decks, the island's own lap)
    rgb[f["deck"]] = (150, 110, 70)
    lap = np.round((_centerline(spec) + OUT) / step).astype(int)
    rgb[lap[:, 1], lap[:, 0]] = (255, 230, 120)
    if f["course"]:
        print("its detour: %d px, abutments to %d and from %d, its tunnel %d to %d "
              "(%d px), level at %.0f px" % (
                  f["course"]["length"], *f["course"]["ends"], f["course"]["ta"],
                  f["course"]["tb"], f["course"]["tb"] - f["course"]["ta"],
                  f["course"]["floor"]))
    out = sys.argv[1] if len(sys.argv) > 1 else "valhalla-crater.png"
    # (turned as on the island)
    Image.fromarray(np.rot90(rgb.clip(0, 255).astype(np.uint8), k=-spec["turns"])).save(out)
    med = ndimage.median_filter(h, 3)
    print(f["info"])
    print("%s: %d x %d, heights %+.0f..%+.0f px" % (out, h.shape[1], h.shape[0],
                                                     h.min(), h.max()))


if __name__ == "__main__":
    main()
