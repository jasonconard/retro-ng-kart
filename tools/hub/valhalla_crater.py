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
  the ledge under their wall as wide as it (ZONE_LEDGE).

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


def crater(spec, line, mx, my, grid, zones=(), calm=()):
    """The crater's relief at map px points (`mx`, `my`: the circuit's map, before it
    is turned; beyond its sides too): a dict of `h` (px, relative to the circuit's
    0), `mix` (1: the crater's own ground, down to 0: the island's, beyond the wall's
    foot), `water` (the lake), `wall` (0..1: up the wall, 1 on its crest and beyond),
    `snow`, `track` (the distance to the track, px) and `sd` (to its hull). `line`:
    the centerline (map px), `grid`: the starting grid's places, `zones`: the island's
    own anti-gravity sections, `calm`: polylines (map px) the wall stays even round"""
    c = spec["crater"]
    half = spec["road_half"]
    profile = lap_profile(c, line, zones)
    tree = cKDTree(line)
    shape = np.shape(mx)
    points = np.stack([np.ravel(mx), np.ravel(my)], axis=1).astype(float)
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
    sd, ledge = _hull(line, profile, mx, my)

    # The land: the track and its shoulder at the lap's height, eased beyond into the
    # hull's own height (the ledges: gently, driven over)
    near = 1 - _smoothstep((d - half - SHOULDER) / LEDGE_EASE)
    land = ledge + (profile[at] - ledge) * near
    # The pit: inside the hull, CLIFF px beyond the track's shoulder, the lake's
    # floor; only where it holds water: a hollow too narrow to reach the lake's
    # level (the foot of a notch's causeway against the hull's side) would be a dry
    # trench a kart falls into and never leaves, so it stays a ledge
    pit = _smoothstep((d - half - SHOULDER) / CLIFF) * _smoothstep(-sd / CLIFF)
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
    for k, (px, py, height, top, foot) in enumerate(
            [c["peak"]] + [(x, y, z, 0.0, r) for x, y, z, r in c.get("stacks", ())]):
        # (its flanks uneven, its top's edge as drawn: the hall stands on it)
        r = np.hypot(mx - px, my - py)
        r = r + (foot - top) * 0.3 * rough * np.clip((r - top) / (foot - top), 0, 1) \
            if top else r + foot * 0.1 * rough
        w = 1 - _smoothstep((r - top) / (foot - top))
        assert d[w > 0].min() > half + SHOULDER + CLIFF * 0.5, \
            "%s: a rock's foot on its track (%d)" % (spec["id"], k)
        # (its top level, its flanks a little rough)
        h = h + (height - h) * w + ROUGH * 0.5 * rough * w * (1 - w) * 4
        water &= w < 0.04
    h = np.where(water, LAKE, h)

    # The wall beyond the ledge, its crest, its fall to the island's ground
    wander = WANDER * _noise(SEED + 2, WANDER_FEATURE, mx, my) * lively
    out = sd + wander - (half + SHOULDER + LEDGE)
    for zone in zones:
        # (the ledge under a section's curled road as wide as it)
        dz = cKDTree(_zone_line(zone)).query(points)[0].reshape(shape)
        out = np.minimum(out, dz - zone.get("ledge", half + SHOULDER + LEDGE))
    s = np.clip(out / WALL, 0, 1)
    face = 1 - (1 - s) ** 2.2
    crest = CREST + CREST_ROUGH * _noise(SEED + 3, CREST_FEATURE, mx, my) * lively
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
    grade = np.abs(np.diff(np.r_[profile, profile[:1]])) / _step(line)
    info = "hairpins %+.0f..%+.0f px along its lap (%.0f px of relief, steepest %.0f " \
        "%%), its lake at %+.0f px (drops of %.0f to %.0f px), its peak %+.0f px, its " \
        "wall's crest %+.0f px, its starting grid level within %.1f px" % (
            profile.min(), profile.max(), np.ptp(profile), 100 * grade.max(), LAKE,
            profile.min() - LAKE, profile.max() - LAKE, c["peak"][2], CREST, level)
    return {"h": h, "mix": mix, "water": water, "wall": face, "snow": snow, "track": d,
            "sd": sd, "inner": out < WALL + TOP / 2, "info": info, "profile": profile}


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
        (d_spur > GATE_HALF)
    h = despike(h, free)
    on_track = square & (f["track"] <= spec["road_half"])
    assert (mix[on_track] == 1).all() and \
        np.abs(h - base - f["h"])[on_track].max() < 0.01, \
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
    for pts, half in lines:
        d = cKDTree(np.asarray(pts, float)).query(points, distance_upper_bound=half + 40)[0]
        steep &= ~(d.reshape(steep.shape) < half + SLOPE_ROAD)
    return steep, (x0, y0)


def main():
    """The relief alone, shaded (flat ground round it)"""
    import sys
    from PIL import Image
    from circuits import CIRCUITS, _centerline, island_zones, map_size, start_grid
    spec = next(c for c in CIRCUITS if c["id"] == "valhalla")
    size = map_size(spec)
    line = _centerline(spec)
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
    out = sys.argv[1] if len(sys.argv) > 1 else "valhalla-crater.png"
    # (turned as on the island)
    Image.fromarray(np.rot90(rgb.clip(0, 255).astype(np.uint8), k=-spec["turns"])).save(out)
    med = ndimage.median_filter(h, 3)
    print(f["info"])
    print("%s: %d x %d, heights %+.0f..%+.0f px" % (out, h.shape[1], h.shape[0],
                                                     h.min(), h.max()))


if __name__ == "__main__":
    main()
