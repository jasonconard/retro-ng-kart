"""
Forêt Potage's relief on the island (circuits.py, its spec's `hills`): its race's map
is flat (a built circuit, no heightmap: the race stays as it is); laid into the island
its track rolls over the forest floor, a gentle relief drawn here from a few numbers:

- `profile`: the track's height along its lap, (x, y, height px) at points of its
  centerline (map px, before it is turned; each taken at the centerline's nearest
  point), joined straight round the loop then smoothed along it (PROFILE_SMOOTH): the
  flat of its starting grid, a first rise, the knoll it climbs, the way down to its
  dell, back up to its start; level through each of its corners (the centerline
  turning CORNER_TURN degrees or more: CORNER_LEVEL px either side of it at the
  corner's height, eased back into the profile over CORNER_EASE px beyond):
  the track's height being its centerline's nearest point's, a slope through a corner
  is no plane on its inner side (the nearest point jumps from one arm to the other
  across the bisector), and the ribbon's rows fanned round the corner
  (road_surface.py turn_limits) make thin triangles there that any unevenness bends
  (check_island.py's road kinks: 39° at (9 631, 6 557)); level, there is none;
- across the track no camber: every point within the road's half and SHOULDER px takes
  the height of the centerline's nearest point (the road's edges and verges follow it);
  beyond, over REACH px, the ground eases into the forest's own (`mounds`: (x, y,
  height px, radius px) rounded knolls and hollows off the track, and a faint roll of
  the ground, ROLL px, features ROLL_FEATURE cells, SEED + 2720);
- the square's border keeps the relief it has there (no window): circuits.py's _ease
  draws the island's ground into it over its ring, no step;
- `plateaus`: (x, y, height px, its flat top's radius, its foot's radius px) a knoll
  with a level top off the track (the great soup pot's, in the loop's middle:
  potage_forest.py), set over the forest's ground, eased down to it from its top's
  edge to its foot (which stays off the track's band: an assert);
- `dig`: the track dug this many px under its verges all round the lap, as the park's
  sand under its grass in Retro City's old race (its tools/city_heights.py, gone): its road and
  DIG_SHOULDER px beyond its edge (the facets under its ribbon's edges, level across:
  no camber, no kink) lowered by it, the ground back up over DIG_BANK px beyond (a
  cell: a bank, the grass over the road, driven over; its earth flank and the
  shoulder at its foot painted on the circuit's decal, circuits.py _paint_banks). Dug after
  the grid is smoothed: the bank keeps its edge;
- the island's own anti-gravity sections (circuits.py island_zones: `zones`, map px):
  the profile level all along each (its middle's height held over its length and
  ZONE_LEVEL px more, eased back as a corner's), the ground under its road, its
  rounded inner side and its wall as the track's (circuit_features.py flatten_zones
  finds it flat already).

circuits.py's _stamp calls forest_hills for the island's points of the square; its
grid is then smoothed once (GRID_SMOOTH cells: no facet's crease at the foot of a
bank), the road's band wide enough to stay level across.
"""

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

#: The profile smoothed along the lap (px, a gaussian's sigma, round the loop)
PROFILE_SMOOTH = 80.0
#: A corner of the centerline: its direction turning this much or more (degrees, over
#: CORNER_SPAN px either side); the profile level this far either side of it (px: the
#: road's half and more, the whole fan of its inner side), eased back into the
#: profile over CORNER_EASE px beyond
CORNER_TURN = 20.0
CORNER_SPAN = 9.0
CORNER_LEVEL = 52.0
CORNER_EASE = 90.0
#: Beyond the road's half: the verge at the track's height (px)
SHOULDER = 28.0
#: The ground eased from the track's height into the forest's own over this far beyond
#: the verge (px)
REACH = 260.0
#: The forest floor's faint roll off the track (px, either way) and its features (cells)
ROLL = 5.0
ROLL_FEATURE = 6
#: The square's grid smoothed (cells, a gaussian's sigma)
GRID_SMOOTH = 1.0
#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 2720
ROLL_SEED = 1987 + 2720
#: The track dug under its verges (`dig`): level this far beyond the road's edge (px:
#: a cell's diagonal and a little, the facets under the ribbon's edges), the ground
#: back up to the verge's height over this far beyond (px: a cell)
DIG_SHOULDER = 24.0
DIG_BANK = 16.0
#: An anti-gravity section's profile level this far beyond its two ends (px: its wall's
#: reach round its end and a cell, circuit_features.py zone_cells), and at
#: most this uneven along it (px)
ZONE_LEVEL = 76.0
ZONE_UNEVEN = 0.05
#: The starting grid's places must lie this level (px between the highest and the
#: lowest of the track's heights under them)
GRID_LEVEL = 1.5


def _smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _step(line):
    """The centerline's spacing (px, its mean round the loop)"""
    return float(np.hypot(*np.diff(np.r_[line, line[:1]], axis=0).T).mean())


def lap_profile(hills, line, zones=()):
    """The track's height at each point of its centerline (`line`: map px, a closed
    loop, evenly spaced); `zones`: the island's anti-gravity sections on it (map px),
    level all along"""
    pts = np.array(hills["profile"], float)
    _, at = cKDTree(line).query(pts[:, :2])
    order = np.argsort(at)
    at, height = at[order], pts[order, 2]
    n = len(line)
    # (round the loop: the last point before the first, the first after the last)
    p = np.interp(np.arange(n), np.r_[at[-1] - n, at, at[0] + n],
                  np.r_[height[-1], height, height[0]])
    step = _step(line)
    p = ndimage.gaussian_filter1d(p, PROFILE_SMOOTH / step, mode="wrap")
    # Level through the corners: each corner's height held either side of it
    span = max(1, int(round(CORNER_SPAN / step)))
    way = np.roll(line, -span, 0) - line
    back = line - np.roll(line, span, 0)
    turn = np.abs(np.degrees(np.arctan2(way[:, 0] * back[:, 1] - way[:, 1] * back[:, 0],
                                        (way * back).sum(1))))
    # (a corner: the sharpest point of each run of turning points)
    lab, count = ndimage.label(np.r_[turn, turn] >= CORNER_TURN)
    corners = sorted({int(np.argmax(np.where(lab == k, np.r_[turn, turn], 0))) % n
                      for k in range(1, count + 1)})
    level = [CORNER_LEVEL] * len(corners)
    tree = cKDTree(line)
    for zone in zones:
        # (a section: held at its middle's height over its whole length; the corner
        # it rounds held with it, not on its own)
        _, at = tree.query(np.asarray(zone["points"], float))
        first, last = int(at[0]), int(at[-1])
        span = (last - first) % n
        inside = [k for k, c in enumerate(corners) if (c - first) % n <= span]
        for k in reversed(inside):
            del corners[k], level[k]
        corners.append((first + span // 2) % n)
        level.append(span * step / 2 + ZONE_LEVEL)
    if not corners:
        return p
    # (each corner's hold: 1 on its level stretch; along the lap from the corner,
    # either way round the loop; two corners' eases overlapping: their mean by hold)
    away = np.abs((np.arange(n)[None, :] - np.array(corners)[:, None] + n // 2) % n
                  - n // 2) * step
    hold = 1 - _smoothstep((away - np.array(level)[:, None]) / CORNER_EASE)
    free = 1 - hold.max(0)
    return ((hold * p[corners][:, None]).sum(0) + free * p) / (hold.sum(0) + free)


def _zone_line(zone):
    """A section's centreline, a point every 2 px"""
    pts = np.asarray(zone["points"], float)
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    fine = np.arange(0, arc[-1], 2.0)
    return np.stack([np.interp(fine, arc, pts[:, 0]),
                     np.interp(fine, arc, pts[:, 1])], axis=1)


def dig_share(spec, line, cx, cy, zones=()):
    """How much of the track's dig (`dig`) each point has (1 on the road and its
    shoulder, 0 beyond its bank): forest_hills' own, for the bank's paint on the
    circuit's decal (circuits.py _paint_banks)"""
    points = np.stack([np.ravel(cx), np.ravel(cy)], axis=1).astype(float)
    d = cKDTree(line).query(points)[0]
    for zone in zones:
        d = np.minimum(d, cKDTree(_zone_line(zone)).query(points)[0])
    d = d.reshape(np.shape(cx))
    return 1 - _smoothstep((d - spec["road_half"] - DIG_SHOULDER) / DIG_BANK)


def forest_hills(spec, line, cx, cy, grid, zones=()):
    """The relief (px, relative to the circuit's 0) at the island's points of the
    square (`cx`, `cy`: the map's pixel under each); `line`: the circuit's centerline
    (map px); `grid`: its starting grid's places (map px); `zones`: its anti-gravity
    sections of the island's own (map px)"""
    hills = spec["hills"]
    profile = lap_profile(hills, line, zones)
    tree = cKDTree(line)
    points = np.stack([cx.ravel(), cy.ravel()], axis=1).astype(float)
    d, at = tree.query(points)
    d, at = d.reshape(cx.shape), at.reshape(cx.shape)
    for zone in zones:
        # (level along it; its rounded corner's inner side and its wall's foot as
        # near the track as its own centreline)
        pts = np.asarray(zone["points"], float)
        _, z_at = tree.query(pts)
        uneven = float(np.ptp(profile[z_at]))
        assert uneven <= ZONE_UNEVEN, \
            "%s: its anti-gravity section on a slope (%.2f px)" % (spec["id"], uneven)
        dz, _ = cKDTree(_zone_line(zone)).query(points)
        d = np.minimum(d, dz.reshape(cx.shape))
    near = 1 - _smoothstep((d - spec["road_half"] - SHOULDER) / REACH)
    # The forest's own ground off the track: its knolls and hollows, a faint roll
    floor = np.zeros(cx.shape)
    for mx, my, height, radius in hills.get("mounds", ()):
        floor += height * np.exp(-((cx - mx) ** 2 + (cy - my) ** 2) / (2 * radius ** 2))
    rng = np.random.default_rng(ROLL_SEED)
    roll = ndimage.gaussian_filter(rng.standard_normal(cx.shape), ROLL_FEATURE,
                                   mode="nearest")
    floor += ROLL * roll / max(float(np.abs(roll).max()), 1e-9)
    h = near * profile[at] + (1 - near) * floor
    for px, py, height, top, foot in hills.get("plateaus", ()):
        # (a knoll with a level top: set over the forest's ground, off the track)
        r = np.hypot(cx - px, cy - py)
        w = 1 - _smoothstep((r - top) / (foot - top))
        assert d[w > 0].min() > spec["road_half"] + SHOULDER, \
            "%s: a plateau's foot on its track" % spec["id"]
        h = h + (height - h) * w
    h = ndimage.gaussian_filter(h, GRID_SMOOTH, mode="nearest")
    dig = float(hills.get("dig", 0))
    if dig:
        # (the track dug under its verges, after the smoothing: its bank's edge kept)
        h = h - dig * dig_share(spec, line, cx, cy, zones)

    grade = np.abs(np.diff(np.r_[profile, profile[:1]])) / _step(line)
    level = 0.0
    if len(grid):
        _, g_at = tree.query(np.array(grid, float))
        level = float(np.ptp(profile[g_at]))
    assert level <= GRID_LEVEL, "%s: its starting grid on a slope (%.1f px)" % (
        spec["id"], level)
    print("circuit %s: hills %+.0f..%+.0f px along its lap (%.0f px of relief, "
          "steepest %.0f %%), %+.0f..%+.0f px over its square, its starting grid level "
          "within %.1f px, its track dug %.0f px, %d anti-gravity section(s) level" % (
              spec["id"], profile.min(), profile.max(), np.ptp(profile),
              100 * grade.max(), h.min(), h.max(), level, dig, len(zones)))
    return h
