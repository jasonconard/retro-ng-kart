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
  the starting grid (forest_relief.py lap_profile): the island's own lap's two levels
  (below), the way down from one to the other, the last ramp back up to the grid;
- the pit: inside the convex hull of its race's ring (the crater's shape) the ground
  falls CLIFF px beyond the road's SHOULDER to the crater's floor, a lake LAKE px
  under the circuit's 0 (the island's water: a kart driving off the edge falls in and
  is fished out, as in its race's void): real drops, 46 to 134 px; where the island's
  lap leaves its race's ring (its north-east and south-west stretches: « maintenant
  c'est un gouffre ») no ledge is left along the hull: the lake up to the wall's foot;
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
- the island's own lap (its spec's `detour`, `courses`; `lap`: its centerline, the
  track on the island): a figure of eight on two levels, its two passages straight
  across the lake and through the peak, one over the other: the ground under each
  one's two ends (abutments), the peak cut down to its bridges' decks before its
  tunnel's portals and shaped round them (the gate's portals' numbers, tunnels.py; the
  low passage's portals at the end of a spur of rock out of the peak's foot, `spur`:
  the peak's top, 150 px over its floor, left whole), the lake under its bridges
  their decks (the island's bridges': the water drawn under them).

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
#: Its lap's height at a passage's two ends this close to its floor's (px)
FLOOR_OFF = 3.0
#: Its two tunnels' floors this far apart at least, one over the other in the peak (px:
#: the lower one's vault, ~47 px, and the rock between them)
LEVELS_APART = 72.0
#: A low passage's portals' spurs (its spec's `spur`: from, to, px from the peak's
#: middle along the passage): their sides' slope (px per px, beyond the headwall's
#: half), the rock's rise behind the headwall's strip (px per px: the peak's flank)
SPUR_SIDE = 3.0
SPUR_BEHIND = 5.0
#: ...their sides uneven: bulging out by up to this (px; its features, px)
SPUR_BULGE = 14.0
SPUR_FEATURE = 38.0
#: The scree at the peak's and the spurs' foot (a player's request: « plus rocailleux à
#: la base, plutôt qu'un mur plat »): fallen rock standing out of the lake this far
#: round them (px, uneven: its share either way, its features px), this high over the
#: lake at their foot at most (px: under the low passage's decks), in ledges of this
#: height (px); none within this of a passage's axis (px: its bridges, their posts).
#: Its random numbers: the island's SEED + 2870
TALUS = 62.0
TALUS_UNEVEN = 0.45
TALUS_FEATURE = 46.0
TALUS_HIGH = 38.0
TALUS_LEDGE = 9.0
TALUS_CLEAR = 86.0
TALUS_SEED = 1987 + 2870
#: The gulf (features.json's `pit`, hub-features.ts: a kart there has fallen, it is
#: put back on the track as one fallen in the water): the ground this share of the
#: way down the fall to the lake (the fall is too steep to climb back from there on:
#: `crater_slopes`' CLIMB; higher, 0.35, a kart stood on the fall under the last ramp,
#: neither put back nor able to drive up), its mask's cell (px), the lap's road's
#: edge this clear of it (px: checked)
PIT_FALL = 0.04
PIT_CELL = 8
PIT_CLEAR = 4.0
#: ...grown by PIT_GROW cells (the slivers of ground between it and the decks' edges,
#: the decks' own sides beyond their railings: a kart that jumped them), never within
#: PIT_LANE px of a passage's axis nor PIT_ROAD px of the road's edge
PIT_GROW = 2
PIT_LANE = 62.0
PIT_ROAD = 12.0
#: ...and, but the lake's bottom itself (the water, the scree, the rocks), only where
#: the island's ground as exported is this far under the track's height nearest it
#: (px, at the cell's middle; PIT_BRINK px at its highest corner: a player's bug,
#: « certains bords de falaise sont comptés comme une chute alors qu'on est encore en
#: haut »: the island's points are 16 px apart, the fall's top is where they put it,
#: not where the crater's numbers do)
PIT_DROP = 10.0
PIT_BRINK = 6.0
PIT_NEAR = 60.0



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
    """The track's convex hull: each point's signed distance to it (px: < 0 inside),
    the height of the hull's nearest point (the track's there; across a notch, from
    one corner's height straight to the other's) and that nearest point (x, y)"""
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
    return np.where(inside, -best, best).reshape(shape), level.reshape(shape), foot


def _rock(rock, rough, mx, my):
    """A rock's share at map px points (1 on its level top, 0 beyond its foot):
    `rock` (x, y, height, its top's radius, its foot's), its flanks uneven (`rough`:
    the small unevenness there), its top's edge as drawn"""
    px, py, _, top, foot = rock
    r = np.hypot(mx - px, my - py)
    r = r + (foot - top) * 0.3 * rough * np.clip((r - top) / (foot - top), 0, 1) \
        if top else r + foot * 0.1 * rough
    return 1 - _smoothstep((r - top) / (foot - top))


def courses(spec, lap, profile):
    """The island's own lap's passages across the lake (its spec's `detour`; map px,
    before the circuit is turned; `lap`: its centerline, `profile`: its height along
    it), in the lap's order: each straight from its `leave` to its `back`, its
    `start`, its unit way `u`, the unit across it `n`, its `length`; `ends` (px along
    it): the ground under it up to the first, from the second on (its abutments);
    `ta`, `tb`: its tunnel's portals, where the peak stands COVER px over its floor
    across the whole tube; `floor`: its height, level all the way (its bridges' spans
    are drawn level), the lap's at its two ends within FLOOR_OFF px"""
    c = spec["crater"]
    tree = cKDTree(lap)
    ways = []
    for det in spec["detour"]["passages"]:
        start, end = np.array(det["leave"], float), np.array(det["back"], float)
        floor = float(det["floor"])
        for p in (start, end):
            near, at = tree.query(p)
            off = float(profile[at]) - floor
            assert near < 2.0 and abs(off) <= FLOOR_OFF, \
                "%s: its lap %+.1f px off its passage's floor at (%d, %d)" % (
                    spec["id"], off, p[0], p[1])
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
            if "spur" in det:
                r = np.abs(t - float((np.array(c["peak"][:2], float) - start) @ u))
                rock = np.where((r >= det["spur"][0]) & (r <= det["spur"][1]),
                                np.maximum(rock, floor + HEAD), rock)
            cover = np.minimum(cover, rock - floor)
        # (a little more than the tunnel's own: the grid's points beside the samples)
        deep = np.flatnonzero(cover >= COVER + 4)
        assert len(deep) and (cover[deep[0]:deep[-1] + 1] >= COVER).all(), \
            "%s: its peak too low over its lap's tunnel" % spec["id"]
        ta, tb = float(t[deep[0]]), float(t[deep[-1]])
        ends = (float(det["abutment"][0]), length - float(det["abutment"][1]))
        assert ends[0] + 2 * MOUTH_LEVEL < ta and tb + 2 * MOUTH_LEVEL < ends[1], \
            "%s: no room for its lap's bridges" % spec["id"]
        ways.append({"start": start, "end": end, "u": u, "n": n, "length": length,
                     "ends": ends, "ta": ta, "tb": tb, "floor": floor,
                     "spur": det.get("spur")})
    # (two tunnels crossing in the peak: one clear under the other, its vault and the
    # rock between them)
    floors = sorted(w["floor"] for w in ways)
    assert all(b - a >= LEVELS_APART for a, b in zip(floors[:-1], floors[1:])), \
        "%s: its lap's tunnels too close, one over the other" % spec["id"]
    return ways


def crater(spec, line, mx, my, grid, zones=(), calm=(), lap=None):
    """The crater's relief at map px points (`mx`, `my`: the circuit's map, before it
    is turned; beyond its sides too): a dict of `h` (px, relative to the circuit's
    0), `mix` (1: the crater's own ground, down to 0: the island's, beyond the wall's
    foot), `water` (the lake), `wall` (0..1: up the wall, 1 on its crest and beyond),
    `snow`, `track` (the distance to the track, px) and `sd` (to its hull). `line`:
    the race's centerline (map px: its ring, the crater's shape: its hull, its
    wall), `grid`: the starting grid's places, `zones`: the island's
    own anti-gravity sections, `calm`: polylines (map px) the wall stays even round;
    `lap`: the island's own lap's centerline (`detour`; map px, a closed loop: the
    track on the island, the ring's stretches it leaves the lake up to the wall):
    with it, `deck` (its bridges' decks' points: no water of the lake's there),
    `decks` (each passage's), `lap` (the points along its passages left as shaped)
    and `courses` (its passages)"""
    c = spec["crater"]
    half = spec["road_half"]
    hull_line = np.asarray(line, float)
    shape = np.shape(mx)
    points = np.stack([np.ravel(mx), np.ravel(my)], axis=1).astype(float)
    ways = []
    if lap is not None:
        # (the track: the lap on the ground, not over its passages between their
        # abutments: their bridges and tunnels)
        lap = np.asarray(lap, float)
        whole = lap_profile(c, lap, zones)
        ways = courses(spec, lap, whole)
        on_ground = np.ones(len(lap), bool)
        for way in ways:
            r = lap - way["start"]
            t = r[:, 0] * way["u"][0] + r[:, 1] * way["u"][1]
            across = r[:, 0] * way["n"][0] + r[:, 1] * way["n"][1]
            on_ground &= ~((np.abs(across) < 2.0) & (t > way["ends"][0]) &
                           (t < way["ends"][1]))
        lap_line, lap_step = lap, _step(lap)
        line, profile = lap[on_ground], whole[on_ground]
    else:
        lap_line, lap_step = hull_line, _step(hull_line)
        line, profile = hull_line, lap_profile(c, hull_line, zones)
        whole = profile
    tree = cKDTree(line)
    # (the hull's own height: the track's nearest it)
    ring = profile[tree.query(hull_line)[1]]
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
    sd, ledge, foot = _hull(hull_line, ring, mx, my)

    # The wall's foot beyond the ledge (the wall itself below)
    wander = WANDER * _noise(SEED + 2, WANDER_FEATURE, mx, my) * lively
    out = sd + wander - (half + SHOULDER + LEDGE)
    for zone in zones:
        # (the ledge under a section's curled road as wide as it)
        dz = cKDTree(_zone_line(zone)).query(points)[0].reshape(shape)
        out = np.minimum(out, dz - zone.get("ledge", half + SHOULDER + LEDGE))

    # The land: the track and its shoulder at the lap's height, eased beyond into the
    # hull's own height (the ledges: gently, driven over)
    near = 1 - _smoothstep((d - half - SHOULDER) / LEDGE_EASE)
    land = ledge + (profile[at] - ledge) * near
    # The pit: inside the hull, CLIFF px beyond the track's shoulder, the lake's
    # floor; only where it holds water: a hollow too narrow to reach the lake's
    # level (the foot of a notch's causeway against the hull's side) would be a dry
    # trench a kart falls into and never leaves, so it stays a ledge
    shoulder = SHOULDER
    frames = []
    inner = _smoothstep(-sd / CLIFF)
    if lap is not None:
        # (its points in each passage's frame: along it, across it; the lake up to
        # the track's edge beside its bridges' ends)
        sheer = np.zeros(shape)
        for way in ways:
            t_pt = (mx - way["start"][0]) * way["u"][0] + \
                (my - way["start"][1]) * way["u"][1]
            s_pt = (mx - way["start"][0]) * way["n"][0] + \
                (my - way["start"][1]) * way["n"][1]
            frames.append((t_pt, s_pt))
            sheer = np.maximum(sheer, (1 - _smoothstep((np.abs(s_pt) - SHEER) / SHEER_EASE)) *
                               (1 - _smoothstep(np.maximum(-t_pt, t_pt - way["length"])
                                                / SHEER_EASE)))
        sheer = sheer * _smoothstep((quiet - SHEER_ZONE) / SHEER_EASE)
        shoulder = SHOULDER + (SHEER_SHOULDER - SHOULDER) * sheer
        # (the stretches of its race's ring the lap leaves: no ledge there, the lake
        # up to the wall's foot: where the hull's nearest point is itself off the
        # lap's shoulder; beside the lap, the ledge as it is)
        off = tree.query(foot)[0].reshape(shape)
        inner = np.maximum(inner, _smoothstep((off - half - SHOULDER) / CLIFF))
    pit = _smoothstep((d - half - shoulder) / CLIFF) * inner
    # (no water up the wall: its foot stands in the lake there)
    water = (pit > WET) & (out <= 0)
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
            "%s: a rock's foot on its track (%d): %.0f px" % (
                spec["id"], k, d[w > 0].min())
        # (its top level, its flanks a little rough)
        h = h + (height - h) * w + ROUGH * 0.5 * rough * w * (1 - w) * 4
        water &= w < 0.04
        rocky |= w >= 0.04
    for way, (t_pt, s_pt) in zip(ways, frames):
        if not way["spur"]:
            continue
        # (a low passage's portals: a spur of rock out of the peak's foot either side,
        # as high as their headwalls, the portal at its end: the peak's top, far over
        # it, left whole)
        r = np.abs(t_pt - float((np.array(c["peak"][:2], float) - way["start"]) @ way["u"]))
        bulge = SPUR_BULGE * np.clip(
            0.5 + 0.5 * _noise(TALUS_SEED + 2, SPUR_FEATURE, mx, my), 0, 1)
        top = way["floor"] + HEAD - \
            np.maximum(0.0, np.abs(s_pt) - HEAD_HALF - bulge) * SPUR_SIDE
        spur = (r >= way["spur"][0]) & (r <= way["spur"][1]) & (top > h)
        h = np.where(spur, top, h)
        water &= ~spur
        rocky |= spur
    if ways:
        # The scree at the peak's foot and the spurs': ledges of fallen rock out of
        # the lake, uneven, none under the passages (their decks, their posts)
        px, py, _, _, foot = c["peak"]
        off = np.hypot(mx - px, my - py) - foot
        clear = np.ones(shape, bool)
        for way, (t_pt, s_pt) in zip(ways, frames):
            clear &= ~((np.abs(s_pt) <= TALUS_CLEAR) & (t_pt > 0) & (t_pt < way["length"]))
            if way["spur"]:
                r = np.abs(t_pt - float(
                    (np.array(c["peak"][:2], float) - way["start"]) @ way["u"]))
                side = np.abs(s_pt) - HEAD_HALF - SPUR_BULGE - \
                    (way["floor"] + HEAD - LAKE) / SPUR_SIDE
                off = np.minimum(off, np.maximum(side, r - way["spur"][1]))
        reach = TALUS * (1 + TALUS_UNEVEN * np.clip(
            _noise(TALUS_SEED, TALUS_FEATURE, mx, my), -1, 1))
        share = np.clip(1 - off / reach, 0, 1)
        rise = TALUS_HIGH * share * (0.75 + 0.25 * np.clip(
            _noise(TALUS_SEED + 1, TALUS_FEATURE * 0.6, mx, my), -1, 1))
        rise = np.round(rise / TALUS_LEDGE) * TALUS_LEDGE
        scree = water & clear & (rise > 0)
        h = np.where(scree, LAKE + rise, h)
        water &= ~scree
        rocky |= scree
    h = np.where(water, LAKE, h)
    deck = np.zeros(shape, bool)
    decks = []
    shaped = np.zeros(shape, bool)
    if ways:
        # The island's own lap's passages: before each portal the peak cut down to the
        # bridge's deck; the portals' faces (the ground over each capped at its
        # headwall's top, rising behind its strip and beyond its sides); the decks'
        # points at the deck's height (the lake's and the lower half of the fall to
        # it: the water drawn under them; the others: the rock the bridge stands on
        # at its ends, the peak's before its portals). Where two passages' strips
        # meet round the peak, each point the nearer one's
        nearest = np.argmin([np.where((t_pt > way["ends"][0]) & (t_pt < way["ends"][1]),
                                      np.abs(s_pt), np.inf)
                             for way, (t_pt, s_pt) in zip(ways, frames)], axis=0)
        for k, (way, (t_pt, s_pt)) in enumerate(zip(ways, frames)):
            ta, tb, floor = way["ta"], way["tb"], way["floor"]
            over = (t_pt > way["ends"][0]) & (t_pt < way["ends"][1])
            outside = over & ((t_pt <= ta + 2) | (t_pt >= tb - 2))
            cap = floor + np.maximum(0.0, np.abs(s_pt) - COURT_HALF) * SIDE
            h = np.where(outside, np.minimum(h, cap), h)
            # (behind a spur's headwall: the peak's own sheer flank)
            behind = SPUR_BEHIND if way["spur"] else SIDE
            for inward in (t_pt - ta, tb - t_pt):
                top = floor + HEAD + np.maximum(0, inward - STRIP[1]) * behind + \
                    np.maximum(0, np.abs(s_pt) - HEAD_HALF) * SIDE
                h = np.where((inward >= 0) & (h > top) & (t_pt >= ta) & (t_pt <= tb),
                             top, h)
        for k, (way, (t_pt, s_pt)) in enumerate(zip(ways, frames)):
            ta, tb, floor = way["ta"], way["tb"], way["floor"]
            over = (t_pt > way["ends"][0]) & (t_pt < way["ends"][1])
            outside = over & ((t_pt <= ta + 2) | (t_pt >= tb - 2))
            # (not the lap's own ground at its two ends: the road it leaves there)
            strip = outside & (np.abs(s_pt) <= DECK_HALF) & (pit > 0.02) & (nearest == k)
            mine = strip & (water | ((pit > 0.5) & ~rocky))
            h = np.where(strip, floor, h)
            water = water & ~mine
            deck |= mine
            decks.append(mine)
            shaped |= strip | ((t_pt >= ta) & (t_pt <= tb) &
                               (np.abs(s_pt) <= TUBE_HALF + 16))

    # The wall beyond the ledge, its crest, its fall to the island's ground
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
    water = water & (face <= 0)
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
    grade = np.abs(np.diff(np.r_[whole, whole[:1]])) / lap_step
    info = "its lap %+.0f..%+.0f px (%.0f px of relief, steepest %.0f %%), its " \
        "lake at %+.0f px (drops of %.0f to %.0f px), its peak %+.0f px, its " \
        "wall's crest %+.0f px, its starting grid level within %.1f px" % (
            profile.min(), profile.max(), np.ptp(profile), 100 * grade.max(), LAKE,
            profile.min() - LAKE, profile.max() - LAKE, c["peak"][2], CREST, level)
    # The gulf (a player's bug: « j'ai réussi à me bloquer en bas du circuit »): where
    # a kart has fallen off the lap and can't drive back to it: the fall to the lake
    # from PIT_FALL of the way down, the lake, the scree, the lone rocks, the wall's
    # foot standing in the lake; never the road, the passages (their decks, the rock
    # before their portals, their tunnels' bands over the peak)
    gulf = ((pit > PIT_FALL) | rocky | water) & (d > half) & ~shaped & ~deck
    # (the passages' lanes: between the railings, in the tubes, with room)
    lanes = np.zeros(shape, bool)
    for way, (t_pt, s_pt) in zip(ways, frames):
        lanes |= (np.abs(s_pt) <= PIT_LANE) & (t_pt > 0) & (t_pt < way["length"])
    # (what is at the bottom whatever its height: the lake, the scree, the rocks; the
    # track's height nearest each point: a kart fallen is under it)
    # (...and the decks' sides beyond their railings: a kart that jumped them stands
    # on the deck's own height, the lake drawn under it)
    bottom = ((rocky | water) & (d > half) & ~shaped & ~deck) | (deck & ~lanes)
    return {"h": h, "mix": mix, "water": water, "wall": face, "snow": snow, "track": d,
            "gulf": gulf, "lanes": lanes, "bottom": bottom, "land": line,
            "sd": sd, "inner": out < WALL + TOP / 2, "info": info, "profile": profile,
            "deck": deck, "decks": decks, "lap": shaped, "courses": ways,
            "grade": grade, "lap_line": lap_line}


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
               to_map, spur=None, gate=None, lap=None):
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
    f = crater(spec, line, mx, my, grid, zones, calm, lap)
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
    from circuits import map_size, track_px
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
    lines = [(track_px(spec), spec["road_half"])] + [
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


def crater_pit(spec, heights, cell):
    """The crater's gulf for features.json (`pit`): a mask (bool, PIT_CELL px a cell)
    over its square and its corner (island px): `crater`'s `gulf` at each cell's
    middle, where the island's ground as laid (`heights`: its points, `cell` px
    apart) has really fallen PIT_DROP px under the track's height, and the lake's
    bottom. Without a lap of its own (`detour`): None"""
    if "detour" not in spec:
        return None
    from circuits import _centerline, island_zones, map_size, race_line, start_grid, \
        to_island, unturn
    size = map_size(spec)
    n = size // PIT_CELL
    yy, xx = np.mgrid[0:n, 0:n] * PIT_CELL + PIT_CELL / 2
    mx, my = unturn(xx, yy, size, spec["turns"])
    places, _ = start_grid(spec)
    lap = _centerline(spec)
    f = crater(spec, race_line(spec), mx, my, places, island_zones(spec), lap=lap)
    gulf = f["gulf"]
    gulf = gulf | (ndimage.binary_dilation(gulf, iterations=PIT_GROW) & ~f["lanes"] &
                   (f["track"] > spec["road_half"] + PIT_ROAD))
    # (the ground as exported: the highest of each cell's corners and middle)
    base = float(heights[int(round(spec["base_at"][1] / cell)),
                         int(round(spec["base_at"][0] / cell))])
    top = np.full(gulf.shape, -np.inf)
    for ox, oy in ((0, 0), (-1, -1), (1, -1), (-1, 1), (1, 1)):
        gx = (xx + spec["x0"] + ox * PIT_CELL / 2) / cell
        gy = (yy + spec["y0"] + oy * PIT_CELL / 2) / cell
        at = ndimage.map_coordinates(np.asarray(heights, float), [gy, gx], order=1,
                                     mode="nearest")
        if (ox, oy) == (0, 0):
            middle = at
        top = np.maximum(top, at)
    # (the track's height near each cell: the lowest within PIT_NEAR px more than its
    # nearest point: on a slope, the track a little further down is no higher)
    land, heights_along = f["land"][::4], f["profile"][::4]
    dist, at = cKDTree(land).query(np.stack([mx.ravel(), my.ravel()], axis=1), k=24)
    near = np.where(dist <= dist[:, :1] + PIT_NEAR, heights_along[at], np.inf)
    level = near.min(axis=1).reshape(gulf.shape)
    fallen = (middle <= base + level - PIT_DROP) & (top <= base + level - PIT_BRINK)
    gulf = (gulf & fallen) | f["bottom"]
    # (the lap's road and the grid clear of it: nobody driving is put back)
    room = ndimage.distance_transform_edt(~gulf) * PIT_CELL
    for x, y in list(lap[::4]) + list(places):
        ix, iy = to_island(spec, x, y, size)
        i, j = int((ix - spec["x0"]) // PIT_CELL), int((iy - spec["y0"]) // PIT_CELL)
        assert room[min(n - 1, j), min(n - 1, i)] >= spec["road_half"] + PIT_CLEAR, \
            "%s: its gulf %d px from its lap at (%d, %d)" % (
                spec["id"], room[min(n - 1, j), min(n - 1, i)], ix, iy)
    return gulf, (spec["x0"], spec["y0"])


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
    f = crater(spec, line, mx, my, start_grid(spec)[0], island_zones(spec),
               lap=_centerline(spec) if "detour" in spec else None)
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
    for way in f["courses"]:
        print("a passage: %d px, abutments to %d and from %d, its tunnel %d to %d "
              "(%d px), level at %.0f px" % (
                  way["length"], *way["ends"], way["ta"], way["tb"],
                  way["tb"] - way["ta"], way["floor"]))
    if len(f["courses"]):
        seg = np.hypot(*np.diff(np.r_[f["lap_line"], f["lap_line"][:1]], axis=0).T)
        steep = np.flatnonzero(f["grade"] > 0.2)
        print("its lap: %d px, %d points steeper than 20 %%" % (seg.sum(), len(steep)))
    out = sys.argv[1] if len(sys.argv) > 1 else "valhalla-crater.png"
    # (turned as on the island)
    Image.fromarray(np.rot90(rgb.clip(0, 255).astype(np.uint8), k=-spec["turns"])).save(out)
    med = ndimage.median_filter(h, 3)
    print(f["info"])
    print("%s: %d x %d, heights %+.0f..%+.0f px" % (out, h.shape[1], h.shape[0],
                                                     h.min(), h.max()))


if __name__ == "__main__":
    main()
