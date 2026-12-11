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
  draws the island's ground into it over its ring, no step.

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
#: The starting grid's places must lie this level (px between the highest and the
#: lowest of the track's heights under them)
GRID_LEVEL = 1.5


def _smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _step(line):
    """The centerline's spacing (px, its mean round the loop)"""
    return float(np.hypot(*np.diff(np.r_[line, line[:1]], axis=0).T).mean())


def lap_profile(hills, line):
    """The track's height at each point of its centerline (`line`: map px, a closed
    loop, evenly spaced)"""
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
    if not corners:
        return p
    # (each corner's hold: 1 on its level stretch; along the lap from the corner,
    # either way round the loop; two corners' eases overlapping: their mean by hold)
    away = np.abs((np.arange(n)[None, :] - np.array(corners)[:, None] + n // 2) % n
                  - n // 2) * step
    hold = 1 - _smoothstep((away - CORNER_LEVEL) / CORNER_EASE)
    free = 1 - hold.max(0)
    return ((hold * p[corners][:, None]).sum(0) + free * p) / (hold.sum(0) + free)


def forest_hills(spec, line, cx, cy, grid):
    """The relief (px, relative to the circuit's 0) at the island's points of the
    square (`cx`, `cy`: the map's pixel under each); `line`: the circuit's centerline
    (map px); `grid`: its starting grid's places (map px)"""
    hills = spec["hills"]
    profile = lap_profile(hills, line)
    tree = cKDTree(line)
    d, at = tree.query(np.stack([cx.ravel(), cy.ravel()], axis=1).astype(float))
    d, at = d.reshape(cx.shape), at.reshape(cx.shape)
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
    h = ndimage.gaussian_filter(h, GRID_SMOOTH, mode="nearest")

    grade = np.abs(np.diff(np.r_[profile, profile[:1]])) / _step(line)
    level = 0.0
    if len(grid):
        _, g_at = tree.query(np.array(grid, float))
        level = float(np.ptp(profile[g_at]))
    assert level <= GRID_LEVEL, "%s: its starting grid on a slope (%.1f px)" % (
        spec["id"], level)
    print("circuit %s: hills %+.0f..%+.0f px along its lap (%.0f px of relief, "
          "steepest %.0f %%), %+.0f..%+.0f px over its square, its starting grid level "
          "within %.1f px" % (spec["id"], profile.min(), profile.max(),
                              np.ptp(profile), 100 * grade.max(), h.min(), h.max(),
                              level))
    return h
