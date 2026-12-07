"""
Frost Peak (« Neige · Verglas », an outdoor race not laid into the island: no relief of
its own to stamp) dressed at its site so it reads as its map on arriving
(src/assets/json/maps/frost-peak.json: a pale blue sky, snowed firs and rocks round an
icy track): a high-altitude station on the pass, where the road from the Forêt Potage
climbs into the bare rock under the snowfields on its way to Patinoire Glacier.

The site is on the pass's floor: the road comes up from the south-west, crosses it and
leaves it eastward; the slopes rise north of it in a shallow bowl under the snow. Its
pieces at (east, south) px from the site, in the map's own axes:

- the snow: the bowl north of the site and its station under snow (the `snow` biome, a
  noisy edge, the roads, bridges, water and circuits left as they were);
- the relief: a terrace for the station (the ground eased toward its median), a low
  butte under the observatory (raised a little), a pad under the weather mast, each
  eased into the slope round it; never within ROAD_GAP of a road (its profile stays as
  it was), nor near a trail, the water, a circuit;
- the observatory on its butte up the bowl (`frostpeak` 1, a landmark: a stone station
  house, its windows lit at night, a round tower behind it under a silver dome, its
  slit open on a telescope, a radio mast with its red light), its front toward the
  site; the weather mast beside it (`frostpeak` 2, a landmark too: a lattice tower, a
  white radar ball, an anemometer and a wind vane on top, its red light at night), two
  instrument shelters (`frostprop` 16: white louvred boxes on legs) by it;
- the station's lodges: two chalets snowed under and a stone refuge (`chalet` 1 and 3,
  the mountain's own, mountain_sites.py) round the terrace, facing it;
- the way up from the site to the station: snow poles (`frostprop` 2, banded red and
  white) on both sides, lanterns on posts (`frostprop` 4, lit at night), two lines of
  pennants (`frostprop` 8) strung across it high over the kart; more pennant lines by
  the observatory and the lodges;
- snowdrifts (`frostprop` 1) carved by the wind, all lying the same way, round the
  station and along the bowl; snowed firs (`snowpine`) in clumps round the bowl, the
  bowl's own pines turned to snowed ones (where they stood).

The plants and small things under the pieces are removed.

island1_map.py's export calls dress_frost_peak last, after the other dressed sites, the
woods' variety and the countryside's landmarks (before the footings): every other
site, road, trail and prop is laid before and stays where it was; its own random
numbers (SEED + 2038).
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
#: The snow: its centre (px from the site), its radius (px), the noise on its edge (a
#: share of the radius, features in cells)
SNOWFIELD = ((-20, -400), 470, 0.22, 9)
#: The terrace, the butte and the mast's pad: (east, south, half east, half south,
#: raised px, eased over px), px from the site
TERRACE = (-10, -440, 210, 120, 0, 130)
BUTTE = (-40, -490, 52, 52, 12, 80)
PAD = (190, -480, 38, 38, 0, 70)
#: px: the most the ground is raised or lowered (softly)
MAX_RELIEF = 30
#: The observatory and the weather mast: their place (px from the site), scale; their
#: half extents (model units, island.ts SOLID_VARIANTS)
OBSERVATORY = ((-40, -490), 150)
OBSERVATORY_HALF = (17, 17)
MAST = ((190, -480), 140)
MAST_HALF = (3.8, 3.8)
#: The lodges: (east, south, scale, chalet's variant: 1 snowed roof, 2 stone walls)
LODGES = [(-270, -380, 110, 1), (-240, -560, 100, 3), (230, -330, 105, 1)]
CHALET_HALF = (11, 9)
#: The instrument shelters by the mast (east, south)
SHELTERS = [(130, -400), (250, -420)]
#: The way up: its end (px from the site, before the station), the poles' distances
#: along it and their offset across it (px), the lanterns' distances, the pennant
#: lines' distances (strung across the way: their scale, poles 12 model units out)
WAY_END = (-25, -330)
POLES = (range(140, 320, 45), 40)
LANTERNS = [165, 255]
BANNERS = ([205, 315], 250)
#: The other pennant lines: (east, south, rotation, scale)
PENNANTS = [(-200, -470, 70, 160), (90, -560, 100, 160), (-180, -300, 20, 140)]
#: The pieces' scales
POLE_SCALE = 130
LANTERN_SCALE = 140
SHELTER_SCALE = 130
DRIFT_SCALE = (90, 190)
PINE_SCALE = (85, 140)
#: The drifts: (centre, inner and outer radius px, count); the wind's spread (degrees)
DRIFTS = [((-20, -420), 170, 330, 9), ((-20, -380), 330, 560, 10), ((0, 0), 140, 300, 4)]
WIND_SPREAD = 18
#: The snowed firs' clumps: (centre, inner and outer radius px, count)
PINES = [((-20, -420), 300, 520, 10), ((-420, -200), 0, 140, 4), ((380, -260), 0, 130, 4)]
#: The jitter tried round a place (px)
JITTER = [(0, 0), (20, 0), (-20, 0), (0, 20), (0, -20), (35, 35), (-35, 35), (35, -35),
          (-35, -35)]
#: The props removed under the pieces (their plants and small things)
CLEARED = {"pine", "snowpine", "oak", "birch", "bush", "fern", "flowers", "grass",
           "deadtree", "mushroom", "deadwood", "log", "rock", "boulder", "pebbles",
           "woodland", "butterflies"}
#: frostpeak's and frostprop's variants
STATION, WEATHER_MAST = 1, 2
DRIFT, POLE, LANTERN, PENNANTS_LINE, SHELTER = 1, 2, 4, 8, 16


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _noise(rng, shape, feature):
    """A smooth noise in -1..1 over `shape` cells, features of `feature` cells"""
    g = rng.uniform(-1, 1, (shape[0] // feature + 3, shape[1] // feature + 3))
    return ndimage.zoom(g, feature, order=3)[:shape[0], :shape[1]]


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


def dress_frost_peak(fin, names, props, prop_types, cell, site, trails, footprint,
                     scale_k, seed):
    """Frost Peak's high-altitude station at its site (map px): the snow, the relief,
    the observatory and the weather mast, the lodges, the way up and the rest (see
    above). `trails`: px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells
    under a footprint; `scale_k`: the props drawn this much bigger. Returns the props
    (the plants under its pieces removed, the bowl's pines snowed, its own added)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    site = np.asarray(site, float)

    def px(dx, dy):
        return site + np.array([dx, dy], float)

    # --- The window round the site (cells)
    reach = 1000
    i0, i1 = max(0, int((site[0] - reach) // cell)), min(cols, int((site[0] + reach) // cell) + 1)
    j0, j1 = max(0, int((site[1] - reach) // cell)), min(rows, int((site[1] + reach) // cell) + 1)
    win = (slice(j0, j1), slice(i0, i1))
    J, I = np.mgrid[win]
    DX, DY = I * cell - site[0], J * cell - site[1]
    keep_out = fin["water"][win] | fin["bridge"][win] | fin["sea"][win] | \
        fin["circuit"][win] | fin["lava"][win]

    # --- The snow over the bowl and the station (not the roads)
    (sx, sy), radius, wobble, feature = SNOWFIELD
    edge = radius * (1 + wobble * _noise(rng, DX.shape, feature))
    snowed = (np.hypot(DX - sx, DY - sy) < edge) & ~keep_out & ~fin["road"][win]
    fin["biome"][win] = np.where(snowed, names.index("snow"), fin["biome"][win])

    # --- The relief: the terrace, the butte and the pad, eased out, never near the roads
    road_px = fin["road_dist"][win] * cell
    trail_px = np.full(DX.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])) > reach + 400:
            continue
        trail_px = np.minimum(trail_px, _polyline_dist(pts, I * cell, J * cell))
    circuit_d = ndimage.distance_transform_edt(~fin["circuit"][win])
    fade = smoothstep(*ROAD_GAP, road_px) * smoothstep(*TRAIL_GAP, trail_px) * \
        smoothstep(*CIRCUIT_FADE, circuit_d) * ~keep_out
    h0 = h[win].copy()
    hw = h0.copy()
    for cx, cy, hx, hy, rise, ease in (TERRACE, BUTTE, PAD):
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
    way_end = np.array(WAY_END, float)
    way = way_end / np.hypot(*way_end)
    side = np.array([-way[1], way[0]])
    clear_rects = [(TERRACE[:4], 25), (PAD[:4], 20)]
    clear_discs = [(site + way_end * t / 10, 50) for t in range(3, 11)]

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

    def put(t, x, y, scale, rot, hue=None):
        p = [prop_types.index(t), int(round(x)), int(round(y)), int(scale),
             int(round(rot)) % 360]
        if hue is not None:
            p.append(int(hue))
        out.append(p)
        key = "%s %d" % (t, hue or 0)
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
        print("frost peak: no room for %s %d" % (t, hue))
        return None

    def small(t, hue, x, y, rot, scale, r=8):
        """A small piece at (x, y) if its spot is free (r px round it)"""
        if not ok_point(x, y) or not free_box(x, y, 0, r, r, 0):
            return False
        take_box(x, y, 0, r, r)
        put(t, x, y, scale, rot, hue)
        return True

    # The observatory on its butte, its front toward the site; the weather mast by it
    (ox, oy), obs_scale = OBSERVATORY
    obs = place("frostpeak", px(ox, oy), facing(0, 1), OBSERVATORY_HALF, obs_scale,
                STATION, jitter=[(0, 0)])
    (mx, my), mast_scale = MAST
    place("frostpeak", px(mx, my), rng.integers(360), MAST_HALF, mast_scale,
          WEATHER_MAST, margin=4, jitter=[(0, 0), (20, 0), (0, 20)])
    for x, y in SHELTERS:
        small("frostprop", SHELTER, *px(x, y), facing(-0.2, 1), SHELTER_SCALE, 12)

    # The lodges round the terrace, facing its middle
    for x, y, scale, hue in LODGES:
        place("chalet", px(x, y), facing(TERRACE[0] - x, TERRACE[1] - y), CHALET_HALF,
              scale, hue)

    # Lanterns at the observatory's door
    if obs is not None:
        k_obs = scale_k * obs_scale / 100
        door = np.array(obs) + [0, OBSERVATORY_HALF[1] * k_obs + 20]
        for s in (-1, 1):
            small("frostprop", LANTERN, *(door + [s * 34, 0]), facing(0, 1),
                  LANTERN_SCALE)

    # The way up: the pennant lines strung across it, the poles and lanterns along it
    banner_t, banner_scale = BANNERS
    for t in banner_t:
        x, y = site + way * t
        half = 12.6 * scale_k * banner_scale / 100
        rot = facing(*way)
        if all(ok_point(*(np.array([x, y]) + side * s * half)) for s in (-1, 1)):
            put("frostprop", x, y, banner_scale, rot, PENNANTS_LINE)
            for s in (-1, 1):
                take_box(*(np.array([x, y]) + side * s * half), 0, 8, 8)
    for t in POLES[0]:
        for s in (-1, 1):
            x, y = site + way * t + side * s * POLES[1]
            small("frostprop", POLE, x, y, rng.integers(360), POLE_SCALE, 6)
    for k, t in enumerate(LANTERNS):
        s = 1 if k % 2 else -1
        x, y = site + way * t + side * s * (POLES[1] + 18)
        small("frostprop", LANTERN, x, y, facing(*(-side * s)), LANTERN_SCALE)

    # The other pennant lines
    for x, y, rot, scale in PENNANTS:
        place("frostprop", px(x, y), rot, (12.6, 1.5), scale, PENNANTS_LINE, margin=2)

    # The snowdrifts, lying with the wind
    wind = rng.uniform(0, 180)
    for (gx, gy), r0, r1, n in DRIFTS:
        placed = 0
        for _ in range(n * 8):
            if placed >= n:
                break
            a = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(r0, r1)
            x, y = px(gx + math.cos(a) * r, gy + math.sin(a) * r)
            # (never on the way up)
            if any(math.hypot(x - c[0], y - c[1]) < r for c, r in clear_discs):
                continue
            rot = wind + rng.uniform(-WIND_SPREAD, WIND_SPREAD)
            if small("frostprop", DRIFT, x, y, rot, int(rng.uniform(*DRIFT_SCALE)), 14):
                placed += 1

    # The snowed firs' clumps
    pines = []
    for (gx, gy), r0, r1, n in PINES:
        placed = 0
        for _ in range(n * 8):
            if placed >= n:
                break
            a = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(r0, r1)
            x, y = px(gx + math.cos(a) * r, gy + math.sin(a) * r)
            if not ok_point(x, y) or not free_box(x, y, 0, 12, 12, 0) or under(x, y, []):
                continue
            take_box(x, y, 0, 12, 12)
            put("snowpine", x, y, int(rng.uniform(*PINE_SCALE)), rng.integers(360))
            pines.append((x, y))
            placed += 1

    # (the plants under the pieces and round the small ones removed; the pines in the
    # snow snowed under)
    extra = [((p[1], p[2]), 24) for p in out if prop_types[p[0]] == "frostprop"]
    pine, snowpine = prop_types.index("pine"), prop_types.index("snowpine")
    kept = []
    snowed_pines = 0
    for p in props:
        j = min(rows - 1, max(0, round(p[2] / cell)))
        i = min(cols - 1, max(0, round(p[1] / cell)))
        if p[0] in cleared and (under(p[1], p[2], extra) or taken[j, i]):
            continue
        if p[0] == pine and j0 <= j < j1 and i0 <= i < i1 and snowed[j - j0, i - i0]:
            p = [snowpine, *p[1:]]
            snowed_pines += 1
        kept.append(p)
    print("frost peak: snow %d cells, relief %+.0f..%+.0f px; %d plants removed, %d pines "
          "snowed; %s" % (snowed.sum(), delta.min(), delta.max(),
                          len(props) - len(kept), snowed_pines,
                          ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out


#: The station's lanterns and lit windows warming the snow round them at night (the
#: island's glow map, a box of its own round them all): per lantern, per lit house (the
#: observatory, the lodges within LODGE_REACH px of it), its color (sRGB), strength
#: (before the exposure), spread (cells, at its scale); the box's margin (cells)
LANTERN_TINT = (255, 176, 84)
LANTERN_POWER = 0.9
LANTERN_SPREAD = 2.2
WINDOW_TINT = (255, 196, 120)
WINDOW_POWER = 0.7
WINDOW_SPREAD = 4.0
LODGE_REACH = 420
STATION_PAD = 6


def station_light(props, prop_types, cell, exposure, strongest):
    """The light the station's lanterns and windows cast on the snow (linear RGB, a
    pixel per cell, as island1_map.py's glow maps) and its box (cells: x, y, width,
    height); (None, None) without a station. `exposure`, `strongest`: the glow maps'
    (light = strongest * (1 - exp(-sum * exposure)))"""
    prop, peak = prop_types.index("frostprop"), prop_types.index("frostpeak")
    chalet = prop_types.index("chalet")
    spots = [(p[1], p[2], LANTERN_TINT, LANTERN_POWER,
              LANTERN_SPREAD * p[3] / LANTERN_SCALE)
             for p in props if p[0] == prop and len(p) > 5 and p[5] == LANTERN]
    station = [p for p in props if p[0] == peak and len(p) > 5 and p[5] == STATION]
    spots += [(p[1], p[2], WINDOW_TINT, WINDOW_POWER, WINDOW_SPREAD * p[3] / 100)
              for p in station]
    spots += [(p[1], p[2], WINDOW_TINT, WINDOW_POWER * 0.7, WINDOW_SPREAD * p[3] / 140)
              for p in props if p[0] == chalet and any(
                  math.hypot(p[1] - s[1], p[2] - s[2]) < LODGE_REACH for s in station)]
    return splash_light(spots, cell, exposure, strongest, STATION_PAD)
