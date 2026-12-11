"""
The rivers' waterfalls and rapids (island1_map.py --export calls place_falls after the
circuits are stamped, before place_props).

The rivers' water comes down smoothly (their surface is blurred along them): where a
river runs down a steep stretch (more than STEEP px per cell, not frozen, away from the
roads, bridges and circuits), the stretch becomes a staircase of flat pools, each one
at the level of its downstream end (the water only ever goes down: the banks stay above
it, never a wall of water), and a fall at each step: a veil of water (`waterfall`,
scaled to the drop, a few side by side across the river, facing downstream) and foam at
its foot (`foam`), and a light mist over the pool (`mist`: translucent sheets and
sprays swaying in the engine's shader, MIST_PER_SHEET per veil, drawn with their own
generator so the falls and the foam keep their places). Stretches of medium slope get
rapids: small foam patches scattered on the water. These types stand on the water
(check_island.py's WET_OK) and stop nothing.
"""

import math

import numpy as np
from scipy import ndimage

#: px of drop per cell (along the river, smoothed) from which a stretch is steep
STEEP = 1.6
#: A steep stretch drops at least this much (px) to get falls
MIN_DROP = 30.0
#: The drop of one fall (px, about: the stretch's drop shared evenly)
FALL_DROP = 42.0
#: px per cell from which a stretch has rapids (below STEEP)
RAPIDS = 0.3
#: A rapid's foam every this many cells along the river (and its chance)
RAPID_STEP = 7
RAPID_KEEP = 0.75
#: No fall nor rapid this close to a road (px) or a circuit (cells)
ROAD_CLEAR = 360
CIRCUIT_CLEAR = 8
#: The window (cells) the slope is measured over, on each side
WINDOW = 5
#: The veil's model (hub-props.ts "waterfall"): width, height (model units); the
#: props are drawn HUB_PROP_SCALE bigger
VEIL_WIDTH = 24.0
VEIL_HEIGHT = 20.0
HUB_PROP_SCALE = 1.5
#: The veil's foot this far (px) downstream of the step's last upper point
FOOT = 20.0
#: The mist (hub-props.ts "mist", ~30 model units across): one patch per veil (at
#: least MIST_MIN a fall), a little downstream of the foot; none under this drop (px)
MIST_PER_SHEET = 1
MIST_MIN = 1
MIST_AHEAD = (6.0, 16.0)
MIST_DROP = 16.0


def facing(dx, dy):
    """The rotation (degrees) turning a model's front (+y) toward map direction (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _runs(mask):
    """The [start, stop) index ranges where a 1D mask is set"""
    lab, n = ndimage.label(mask)
    return [(s[0].start, s[0].stop) for s in ndimage.find_objects(lab)]


def _nearest_index(path, box, cols, rows):
    """For each cell of box (j0, j1, i0, i1): the nearest path point's index"""
    j0, j1, i0, i1 = box
    mask = np.ones((j1 - j0, i1 - i0), dtype=bool)
    idx_img = np.full(mask.shape, -1, dtype=np.int32)
    for k, (x, y) in enumerate(path):
        i, j = int(round(x)) - i0, int(round(y)) - j0
        if 0 <= i < mask.shape[1] and 0 <= j < mask.shape[0]:
            mask[j, i] = False
            idx_img[j, i] = k
    _, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
    return idx_img[iy, ix]


def _width(water, x, y, nx, ny, reach=24):
    """The water's extent (cells) on each side of (x, y) along the normal (nx, ny)"""
    rows, cols = water.shape
    sides = []
    for sign in (1, -1):
        d = 0
        while d < reach:
            i = int(round(x + nx * sign * (d + 1)))
            j = int(round(y + ny * sign * (d + 1)))
            if not (0 <= i < cols and 0 <= j < rows) or not water[j, i]:
                break
            d += 1
        sides.append(d)
    return sides


def place_falls(fin, paths, cell, prop_types, seed, mist_seed=None):
    """The falls (fin["h"] terraced on the rivers' steep stretches) and their props
    ([type, x, y, scale %, rot]); paths: the rivers' centrelines (cells, a point per
    cell, from the source). The mist at their foot (with mist_seed, its own generator:
    the other props unchanged) comes after all the others. Returns the props and the
    falls [(x, y, drop px)]"""
    rng = np.random.default_rng(seed)
    mist_rng = np.random.default_rng(mist_seed) if mist_seed is not None else None
    mist_type = prop_types.index("mist") if "mist" in prop_types else None
    mists = []
    h = fin["h"]
    rows, cols = h.shape
    water = fin["water"]
    river = water & ~fin["sea"] & ~fin["frozen"] & ~fin["bridge"]
    bad = (fin["road_dist"] * cell < ROAD_CLEAR) | fin["bridge"] | \
        ndimage.binary_dilation(fin["circuit"], iterations=CIRCUIT_CLEAR)
    veil, foam = prop_types.index("waterfall"), prop_types.index("foam")
    props, falls = [], []
    for path in paths:
        xi = np.clip(path[:, 0].round().astype(int), 0, cols - 1)
        yi = np.clip(path[:, 1].round().astype(int), 0, rows - 1)
        ok = river[yi, xi] & ~bad[yi, xi]
        s = h[yi, xi]
        n = len(s)
        k = np.arange(n)
        lo, hi = np.maximum(k - WINDOW, 0), np.minimum(k + WINDOW, n - 1)
        slope = (s[lo] - s[hi]) / np.maximum(hi - lo, 1)
        # a stretch is good only where all its window is (no fall across a bridge)
        ok = ndimage.minimum_filter1d(ok.astype(np.uint8), 2 * WINDOW + 1) > 0
        tangent = np.gradient(path, axis=0)
        tangent = ndimage.gaussian_filter1d(tangent, 3, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1, keepdims=True) + 1e-9

        # --- Falls: the steep stretches terraced
        steep = ok & (slope > STEEP)
        for a, b in _runs(steep):
            b -= 1
            drop = s[a] - s[b]
            if drop < MIN_DROP or b - a < 4:
                continue
            count = max(1, int(round(drop / FALL_DROP)))
            # the steps where the smooth surface crosses evenly shared levels
            levels = s[a] - drop * np.arange(count + 1) / count
            marks = [a] + [int(np.argmax(s[a:b + 1] <= lv)) + a for lv in levels[1:-1]] + [b]
            seg = path[a:b + 1]
            margin = 30
            box = (max(0, int(seg[:, 1].min()) - margin), min(rows, int(seg[:, 1].max()) + margin),
                   max(0, int(seg[:, 0].min()) - margin), min(cols, int(seg[:, 0].max()) + margin))
            idx = _nearest_index(path, box, cols, rows)
            j0, j1, i0, i1 = box
            wet = river[j0:j1, i0:i1]
            sub = h[j0:j1, i0:i1]
            for m in range(count):
                p, q = marks[m], marks[m + 1]
                pool = wet & (idx > p) & (idx <= q)
                sub[pool] = np.minimum(sub[pool], s[q])
            for m in range(count):
                p = marks[m]
                d = s[p] - s[marks[m + 1]]
                if d < 8:
                    continue
                tx, ty = tangent[p]
                nx, ny = -ty, tx
                left, right = _width(river, path[p, 0], path[p, 1], nx, ny)
                width = (left + right + 1) * cell
                scale = d / (VEIL_HEIGHT * HUB_PROP_SCALE)
                one = VEIL_WIDTH * HUB_PROP_SCALE * scale * 0.9  # (a little overlap)
                sheets = max(1, int(math.ceil(width / one)))
                cx = path[p, 0] * cell + tx * FOOT
                cy = path[p, 1] * cell + ty * FOOT
                mid = (left - right) / 2 * cell
                rot = int(round(facing(tx, ty))) % 360
                for t in range(sheets):
                    off = mid + (t - (sheets - 1) / 2) * one
                    props.append([veil, int(cx + nx * off), int(cy + ny * off),
                                  int(round(scale * 100)), rot])
                # the foam at its foot: blocks spread across, a little downstream
                for _ in range(max(3, sheets * 2)):
                    off = mid + rng.uniform(-0.5, 0.5) * width * 0.8
                    ahead = FOOT + rng.uniform(4, 28) * min(2.0, scale)
                    x = path[p, 0] * cell + tx * ahead + nx * off
                    y = path[p, 1] * cell + ty * ahead + ny * off
                    props.append([foam, int(x), int(y),
                                  int(rng.uniform(70, 120) * min(1.6, scale)),
                                  int(rng.integers(360))])
                # the mist over the pool: patches across, facing downstream
                if mist_rng is not None and mist_type is not None and d >= MIST_DROP:
                    count_mist = max(MIST_MIN, sheets * MIST_PER_SHEET)
                    for t in range(count_mist):
                        off = mid + (t - (count_mist - 1) / 2) * one + \
                            mist_rng.uniform(-0.15, 0.15) * one
                        ahead = FOOT + mist_rng.uniform(*MIST_AHEAD) * min(2.0, scale)
                        x = path[p, 0] * cell + tx * ahead + nx * off
                        y = path[p, 1] * cell + ty * ahead + ny * off
                        mists.append([mist_type, int(x), int(y),
                                      int(mist_rng.uniform(80, 105) *
                                          min(1.8, max(0.8, scale))),
                                      int(rot + mist_rng.uniform(-20, 20)) % 360])
                falls.append((int(cx + nx * mid), int(cy + ny * mid), round(float(d))))
            ok[max(0, a - WINDOW):b + WINDOW + 1] = False  # (no rapids on the pools)

        # --- Rapids: small foam patches on the medium slopes
        medium = ok & (slope > RAPIDS) & (slope <= STEEP)
        for k0 in range(0, n, RAPID_STEP):
            if not medium[k0] or rng.uniform() > RAPID_KEEP:
                continue
            tx, ty = tangent[k0]
            nx, ny = -ty, tx
            left, right = _width(river, path[k0, 0], path[k0, 1], nx, ny)
            if left + right < 2:
                continue
            for _ in range(1 + int(rng.uniform() < 0.5)):
                off = rng.uniform(-right + 0.8, left - 0.8)
                x = (path[k0, 0] + nx * off + tx * rng.uniform(-2, 2)) * cell
                y = (path[k0, 1] + ny * off + ty * rng.uniform(-2, 2)) * cell
                i = min(cols - 1, max(0, int(round(x / cell))))
                j = min(rows - 1, max(0, int(round(y / cell))))
                if not river[j, i]:
                    continue
                props.append([foam, int(x), int(y), int(rng.uniform(35, 70)),
                              int(rng.integers(360))])
    if mists:
        print("falls' mist: %d patches" % len(mists))
    return props + mists, falls


# --- The veils settled on the final relief (island1_map.py's export, once the heights
# are written: the falls are placed early, and the relief changes after them; the
# banks reshaped round the buildings, the steps rounded off, the roads embanked and
# evened, the streams, the tremplins... moved the pools under veils that stayed put:
# a veil standing on its upper pool or on the bank, its top in the air over the
# cliff, Cascade (14 751, 4 857) and (19 737, 6 003))

#: The profile along a veil's axis (px from its foot, upstream negative), its step
PROFILE = (-80, 64, 2)
#: The upper pool's level: the water over this stretch (px from the first foot)...
UPPER = (-64, -24)
#: ...the lower pool's over this one
LOWER = (8, 48)
#: The foot where the water comes within this of the lower pool's level (px)
FOOT_TOL = 2.0
#: A veil's foot searched this far up and down its axis (px)
FOOT_REACH = (-48, 48)
#: No veil under this drop (px)
SETTLE_MIN_DROP = 8.0
#: check_island.py: a veil's top at most this far over the highest water or ground
#: upstream of its lip (TOP_REACH px), its foot at most this far over the pool beyond it
TOP_GAP = 4.0
FOOT_GAP = 4.0
TOP_REACH = 32.0
#: The foam whose ground (within FOAM_REACH px of its centre) spans more than this (px)
#: lies on the fall's slope, half sunk: removed
FOAM_SPREAD = 4.0
FOAM_REACH = 8.0


def ground_at(h, cell, x, y):
    """The ground's height (px) on the facets the engine draws (island.ts heightAt: each
    cell cut along its diagonal from (i, j) to (i + 1, j + 1))"""
    gx = min(max(x / cell, 0.0), h.shape[1] - 1.001)
    gy = min(max(y / cell, 0.0), h.shape[0] - 1.001)
    i, j = int(gx), int(gy)
    fx, fy = gx - i, gy - j
    if fx >= fy:
        return (1 - fx) * h[j, i] + (fx - fy) * h[j, i + 1] + fy * h[j + 1, i + 1]
    return (1 - fy) * h[j, i] + fx * h[j + 1, i + 1] + (fy - fx) * h[j + 1, i]


def veil_axis(rot):
    """The map direction (dx, dy) a veil turned by `rot` degrees faces (downstream)"""
    r = math.radians(rot)
    return -math.sin(r), -math.cos(r)


def veil_gaps(h, cell, x, y, scale_pct, rot):
    """A veil's top over the highest ground within TOP_REACH px upstream of its lip, and
    its foot over the pool 16 px beyond it (px; > 0: in the air)"""
    s = scale_pct / 100.0
    tx, ty = veil_axis(rot)
    foot = ground_at(h, cell, x, y)
    top = foot - 0.5 + VEIL_HEIGHT * HUB_PROP_SCALE * s
    lip = VEIL_HEIGHT / 2 * HUB_PROP_SCALE * s
    up = max(ground_at(h, cell, x - tx * (lip + d), y - ty * (lip + d))
             for d in np.arange(0.0, TOP_REACH + 1, 4.0))
    return top - up, foot - ground_at(h, cell, x + tx * 16, y + ty * 16)


def settle_falls(h, water, props, prop_types, cell):
    """The falls' veils slid along their axis onto the final relief (h: the heights the
    engine reads, px; water: the liquid water): each one's foot where the water reaches
    its lower pool, its height from there up to its upper pool (scale), the veils on
    no step (on the bank, the pools merged) removed; the foam on the slope of a fall
    removed. Returns (props, veils settled, veils removed, foam removed)"""
    veil, foam = prop_types.index("waterfall"), prop_types.index("foam")
    rows, cols = h.shape
    ds = np.arange(*PROFILE, dtype=float)
    out, moved, gone, sunk = [], 0, 0, 0
    for p in props:
        if p[0] == foam:
            r = FOAM_REACH * min(1.6, p[3] / 100.0)
            g = [ground_at(h, cell, p[1] + dx, p[2] + dy)
                 for dx in (-r, 0, r) for dy in (-r, 0, r)]
            if max(g) - min(g) > FOAM_SPREAD:
                sunk += 1
                continue
            out.append(p)
            continue
        if p[0] != veil:
            out.append(p)
            continue
        x, y, rot = p[1], p[2], p[4]
        tx, ty = veil_axis(rot)
        g = np.array([ground_at(h, cell, x + tx * d, y + ty * d) for d in ds])
        wet = np.array([water[min(rows - 1, max(0, int(round((y + ty * d) / cell)))),
                              min(cols - 1, max(0, int(round((x + tx * d) / cell))))]
                        for d in ds])
        up = wet & (ds >= UPPER[0]) & (ds <= UPPER[1])
        low = wet & (ds >= LOWER[0]) & (ds <= LOWER[1])
        if not up.any() or not low.any():
            gone += 1
            continue
        upper, lower = float(np.median(g[up])), float(np.median(g[low]))
        reach = (ds >= FOOT_REACH[0]) & (ds <= FOOT_REACH[1]) & (g <= lower + FOOT_TOL)
        if upper - lower < SETTLE_MIN_DROP or not reach.any():
            gone += 1
            continue
        k = int(np.argmax(reach))
        fx, fy = x + tx * ds[k], y + ty * ds[k]
        foot = ground_at(h, cell, fx, fy)
        # (the top at the upper pool, but not over the ground upstream of the lip)
        scale = (upper - foot + 0.5) / (VEIL_HEIGHT * HUB_PROP_SCALE)
        for _ in range(3):
            lip = VEIL_HEIGHT / 2 * HUB_PROP_SCALE * scale
            top = max(ground_at(h, cell, fx - tx * (lip + d), fy - ty * (lip + d))
                      for d in np.arange(0.0, TOP_REACH + 1, 4.0))
            scale = (min(upper, top) - foot + 0.5) / (VEIL_HEIGHT * HUB_PROP_SCALE)
        if scale * VEIL_HEIGHT * HUB_PROP_SCALE < SETTLE_MIN_DROP:
            gone += 1
            continue
        q = list(p)
        q[1], q[2] = int(round(fx)), int(round(fy))
        # (the scale rounded down: the top never over the pool)
        q[3] = int(math.floor(scale * 100))
        moved += q[1:4] != p[1:4]
        out.append(q)
    return out, moved, gone, sunk
