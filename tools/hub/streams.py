"""
The streams: narrow brooks (STREAM_HALF: 1 to 2 cells of water across) springing from
a source up on the meadows, the forest's hills or the low mountain and running down
the slope to a river or a lake that is already there.

- A source: a little stone basin (a pool of POOL cells of water, a mossy `boulder` on
  its upper side the water comes out from under, a few `rock`s round its rim). Its
  stream: the cheapest way down to the fresh water (a shortest path over the cells, 8
  neighbours, searched up from the rivers and lakes: never climbing more than CLIMB px
  from one cell to the next, CLIMB_COST per px it would climb, a smooth noise making
  it meander a little), its line smoothed and waved (WAVE), as long as it stays clear.
- Never on or near a bridge, a circuit, a site, the tunnel's cut and approaches, the
  lava, the sea, the frozen water nor a made thing (a building, a wall, a lamp, a big
  stone...: their reach, as trails.py walks round them): a stream that would is not
  laid. A road (and its shoulders) or a trail is crossed by a culvert only: the first
  streams are searched crossing none (as they were); then more, from the sources
  left, each passing under one or two roads or trails (CULVERTS): the water stops
  within the span (ROAD_GAP cells from the road's centreline, TRAIL_GAP from the
  trail's), the road or the trail and its heights and flags untouched (the kart feels
  nothing), and starts again on the other side; a stone headwall (`culvert`) on each
  side, along the road, facing the water. So the roads, bridges, trails and every prop
  off the streams' beds and culverts stay exactly where they were.
- Its water: the island's fresh water's flags (water bit, the land's own biome: drawn
  by the chunks as the rivers, hub-water.ts's shallows by their shores); its surface
  the smoothed ground along its line, never rising downstream, DEPTH px below it, not
  below the water it joins; a stream that would cut more than MAX_CUT px into the
  ground is not laid; upstream of a culvert it comes down to DEPTH px below the road's
  side at least. Its banks (_banks) as the rivers' (just above the water, cut down
  rising gently) but their cut fading out to STREAM_BANK cells (no step where it ends:
  the mountain's banks gentle), only round the new water.
- The plants and small things on its bed removed (their trunk within the water or its
  first ring); a few `reeds` (banks.py's) and wet `pebbles` (ground_details.py's)
  along its banks.

island1_map.py's export calls lay_streams last (after the footings: every road,
bridge, trail, site, circuit and prop stays where it was; only the ground within
STREAM_BANK cells of the new water changes): its own random numbers (SEED + 2054),
drawn by position (local_random.py): the sources tried in the order of a score per
cell (its height times a hash of its place, not a shuffle of the island's
candidates), each stream's meanders, stones, reeds, pebbles and culvert heads from a
generator keyed by its source's cell. A site placed somewhere removes or moves only
the streams that touch it (and lets a source near them take their place), the
others stay exactly as they were (check_locality.py).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

from local_random import local_rng, local_uniform
from banks import PEBBLE_HUES, PEBBLE_SCALES, REED_HUES, REED_SCALES
from landmarks_country import PLANTS
from trails import AIRBORNE, OBSTACLE_DEFAULT, OBSTACLES, facing

#: How many streams: at least (reported), at most
STREAMS = (6, 14)
#: The sources' biomes (meadows, the forest's hills, the low mountain), and the ones a
#: stream may run through
SOURCE_BIOMES = ("meadow", "forest", "taiga", "rock", "sakura")
RUN_BIOMES = ("meadow", "forest", "taiga", "rock", "sakura", "jungle")
#: A stream's length (cells along its line): at least, at most; its drop (px from its
#: source's surface to the water it joins) at least
LENGTH = (36, 150)
DROP = 30.0
#: Sources tried at most (each search)
TRIES = 4000
#: px between two sources at least; cells between two streams' lines at least
APART = 1800
STREAM_APART = 14
#: The search: a step never climbs more than CLIMB px (the ground smoothed), costs
#: CLIMB_COST per px climbed, and NOISE x a smooth noise (NOISE_STEP cells) more per
#: cell (its meanders); never steeper than STEEP px per cell
CLIMB = 4.0
CLIMB_COST = 6.0
NOISE = 0.8
NOISE_STEP = 9
STEEP = 14.0
#: Its line: smoothed (cells), waved across by WAVE cells every WAVE_LENGTH cells
SMOOTH = 2.0
WAVE = 0.7
WAVE_LENGTH = 16.0
#: The water's half width (cells from the line: from the source to the mouth)
STREAM_HALF = (0.75, 1.15)
#: The source's pool (cells: its radius)
POOL = 1.4
#: The surface: DEPTH px below the smoothed ground (SURFACE_SMOOTH samples), never
#: rising downstream; a stream cutting more than MAX_CUT px into the ground is not laid
DEPTH = 4.0
SURFACE_SMOOTH = 4.0
MAX_CUT = 18.0
#: Kept clear of the stream's line (cells): the roads' centrelines (their half width
#: and shoulders), the trails' lines, the bridges, the circuits, the lava, the sea,
#: the tunnel's cut; px from a site's centre; px beyond a made thing's reach
ROAD_CLEAR = 11.0
TRAIL_CLEAR = 6.0
BRIDGE_CLEAR = 14
CIRCUIT_CLEAR = 8
LAVA_CLEAR = 6
SEA_CLEAR = 4
KEEP_CLEAR = 6
SITE_CLEAR = 700
MADE_MARGIN = 40
#: The rivers' white water (falls, rapids, mills): no mouth within this many cells
WHITE_CLEAR = 12
WHITE_WATER = ("waterfall", "foam", "mist", "watermill", "pier")
#: The culverts: the water stops within ROAD_GAP cells of a road's centreline (its
#: half width 1.75), TRAIL_GAP of a trail's line (its ribbon 0.8), passing under it;
#: a cell of the road's or the trail's clearance costs CULVERT_COST more to the search
#: (crossing it square, not along); at most CULVERTS a stream, each span at most
#: CULVERT_SPAN cells along its line; the water upstream at most CULVERT_RAMP px per
#: cell above the road's side
ROAD_GAP = 3.0
TRAIL_GAP = 2.0
CULVERT_COST = 1.0
CULVERTS = 2
CULVERT_SPAN = 9.0
CULVERT_RAMP = 3.0
#: A culvert's heads (`culvert`): HEAD_IN cells within the span from its edge (out of it:
#: on its bank's slope, its mouth over the water), its
#: scale, its hues (variants: hub-props.ts), the plants cleared within HEAD_CLEAR
#: cells of it
HEAD_IN = -0.35
HEAD_SCALE = (95, 112)
HEAD_HUES = 2
HEAD_CLEAR = 1.6
#: The banks: shaped within STREAM_BANK cells of the new water, BANK_LIP px above it
#: on the first ring at least (the land beyond falling away at LEVEE_SLOPE px per cell
#: at most: no terrace), cut to BANK_LIP + BANK_LIP_MAX on the first ring and rising
#: beyond by BANK_SLOPE px per cell (the rivers'), or by SLOPE_KEEP x the ground's own
#: slope (smoothed by SLOPE_SMOOTH cells) when steeper (on the mountain: no deep
#: trench), the cut fading out from BANK_FADE cells to STREAM_BANK (the old ground
#: back with no step); BANK_REACH: near a road or trail (no culvert there), the ground
#: left as it was
STREAM_BANK = 6.0
BANK_FADE = 1.0
BANK_LIP = 2.5
BANK_LIP_MAX = 4.0
BANK_SLOPE = 10.0
SLOPE_KEEP = 1.0
SLOPE_SMOOTH = 2.0
LEVEE_SLOPE = 12.0
BANK_REACH = 4
#: The props removed: their trunk within this many cells of the stream's line beyond
#: its half width
BED_CLEAR = 1.2
#: Along the banks: a reed clump every REED_EVERY cells (kept with REED_KEEP), a few
#: wet pebbles every PEBBLE_EVERY cells (kept with PEBBLE_KEEP), on the land's first
#: cells; round the source's pool: RIM rocks
REED_EVERY = 5
REED_KEEP = 0.55
PEBBLE_EVERY = 9
PEBBLE_KEEP = 0.5
RIM = (3, 5)
BOULDER_SCALE = (85, 115)
RIM_SCALE = (55, 85)


def _noise(shape, step, rng):
    """A smooth noise in 0..1 over the grid (cells per noise step)"""
    rows, cols = shape
    coarse = rng.random((rows // step + 3, cols // step + 3))
    fine = ndimage.zoom(coarse, step, order=3)[:rows, :cols]
    lo, hi = fine.min(), fine.max()
    return (fine - lo) / max(hi - lo, 1e-9)


def _disc(mask, j, i, r):
    """Mark a disc of radius r (cells) around (j, i) in mask"""
    rows, cols = mask.shape
    j0, j1 = max(0, int(j - r) - 1), min(rows, int(j + r) + 2)
    i0, i1 = max(0, int(i - r) - 1), min(cols, int(i + r) + 2)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    mask[j0:j1, i0:i1] |= np.hypot(jj - j, ii - i) <= r


def _line_dist(shape, lines, reach=4):
    """The distance (cells) from each point within `reach` cells of the polylines
    (cells, sampled densely) to the nearest of their samples (inf beyond), and the
    index of that sample (-1: none)"""
    rows, cols = shape
    dist = np.full(shape, np.inf)
    near = np.full(shape, -1, np.int64)
    if not lines:
        return dist, near
    pts = np.concatenate(lines)
    marks = np.zeros(shape, bool)
    marks[np.clip(np.round(pts[:, 1]).astype(int), 0, rows - 1),
          np.clip(np.round(pts[:, 0]).astype(int), 0, cols - 1)] = True
    jj, ii = np.nonzero(ndimage.binary_dilation(marks, iterations=reach))
    d, k = cKDTree(pts).query(np.stack([ii, jj], axis=1))
    dist[jj, ii] = d
    near[jj, ii] = k
    return dist, near


def _dense(pts, step=0.5):
    """A polyline (cells) a point every `step` cells"""
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(math.ceil(s[-1] / step)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], axis=1)


def _graph(hs, ok, target, extra, rows, cols, span=None):
    """The upstream moves: from a reached cell (downstream: the water, or land) to a
    free neighbour, weighted by their length, the climb the water would make and the
    noise (directed: searched up from the water); a move into or out of a culvert's
    span (`span`: the water passing under the road or the trail) neither limited nor
    weighed by its climb (the road's own embankment)"""
    idx = np.arange(rows * cols).reshape(rows, cols)
    src = ok | target
    a_all, b_all, w_all = [], [], []
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1), (0, -1), (-1, 0), (-1, -1), (-1, 1)):
        ja = slice(max(0, -dj), rows - max(0, dj))
        jb = slice(max(0, dj), rows - max(0, -dj))
        ia = slice(max(0, -di), cols - max(0, di))
        ib = slice(max(0, di), cols - max(0, -di))
        d = math.hypot(dj, di)
        # (a: downstream, b: upstream; the water flows from b down to a)
        climb = hs[ja, ia] - hs[jb, ib]
        valid = (climb <= CLIMB) & (np.abs(climb) <= STEEP * d)
        if span is not None:
            under = span[ja, ia] | span[jb, ib]
            valid |= under
            climb = np.where(under, 0, climb)
        valid &= src[ja, ia] & ok[jb, ib]
        w = d * (1 + 0.5 * (extra[ja, ia] + extra[jb, ib])) + \
            CLIMB_COST * np.maximum(climb, 0)
        a_all.append(idx[ja, ia][valid])
        b_all.append(idx[jb, ib][valid])
        w_all.append(w[valid])
    a, b, w = np.concatenate(a_all), np.concatenate(b_all), np.concatenate(w_all)
    return coo_matrix((w, (a, b)), shape=(rows * cols, rows * cols)).tocsr()


def lay_streams(fin, names, props, prop_types, cell, sites, trails, approaches,
                footprint_cells, footprints, scale_k, a_water, seed):
    """The streams (see above). `sites`: [(name, (x, y))] px; `trails`: px polylines
    (the trails: crossed by a culvert), `approaches`: the tunnel's approaches (px
    polylines, never crossed); `footprints`: the buildings' half extents (px,
    footprint_cells). fin's heights, water and flags changed round the new water.
    Returns (the props: those on the beds removed, the sources' stones, the culverts'
    heads and the banks' reeds and pebbles added; the streams [{"source": (x, y) px,
    "mouth": (x, y) px, "length": px, "drop": px, "culverts": [(x, y) px]}])"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    biome = fin["biome"]
    by_index = {k: t for k, t in enumerate(prop_types)}

    # ---- Where the water may run (its line and its banks)
    fresh = fin["water"] & ~fin["sea"] & ~fin["frozen"] & ~fin["lava"] & ~fin["bridge"]
    run = np.isin(biome, [names.index(b) for b in RUN_BIOMES if b in names])
    trail_d, _ = _line_dist((rows, cols), [_dense(np.array(t, float) / cell)
                                          for t in trails if len(t) > 1],
                            int(TRAIL_CLEAR) + 1)
    approach_d, _ = _line_dist((rows, cols), [_dense(np.array(t, float) / cell)
                                             for t in approaches if len(t) > 1],
                               int(TRAIL_CLEAR) + 1)
    # (a road's or a trail's clearance: crossed by a culvert only, the water stopping
    # within its span)
    cross = (fin["road_dist"] < ROAD_CLEAR) | (trail_d < TRAIL_CLEAR)
    gap = (fin["road_dist"] < ROAD_GAP) | (trail_d < TRAIL_GAP)
    hard = ~run | fin["water"] | fin["circuit"]
    # (a road point the roads' distance does not know: the tunnel's approaches)
    hard |= fin["road"] & (fin["road_dist"] >= ROAD_GAP)
    hard |= approach_d < TRAIL_CLEAR
    hard |= ndimage.binary_dilation(fin["bridge"] | fin.get("deck", fin["bridge"]),
                                    iterations=BRIDGE_CLEAR)
    hard |= ndimage.binary_dilation(fin["circuit"], iterations=CIRCUIT_CLEAR)
    hard |= ndimage.binary_dilation(fin["lava"], iterations=LAVA_CLEAR)
    hard |= ndimage.binary_dilation(fin["sea"] | fin["frozen"], iterations=SEA_CLEAR)
    if "keep" in fin:
        hard |= ndimage.binary_dilation(fin["keep"], iterations=KEEP_CLEAR)
    if "tunnel" in fin:
        hard |= ndimage.binary_dilation(fin["tunnel"] > 0, iterations=KEEP_CLEAR)
    for _, (sx, sy) in sites:
        _disc(hard, sy / cell, sx / cell, SITE_CLEAR / cell)
    # (the made things: walked round, their reach and a margin; the buildings their
    # footprint)
    soft = {k for k, t in by_index.items() if t in PLANTS}
    air = {k for k, t in by_index.items() if t in AIRBORNE}
    made = np.zeros((rows, cols), bool)
    white = np.zeros((rows, cols), bool)
    for p in props:
        if p[0] in soft or p[0] in air and by_index[p[0]] not in WHITE_WATER:
            continue
        j, i = p[2] / cell, p[1] / cell
        if not (0 <= j < rows and 0 <= i < cols):
            continue
        kind = by_index[p[0]]
        if kind in WHITE_WATER:
            _disc(white, j, i, WHITE_CLEAR)
        reach = OBSTACLES.get(kind, OBSTACLE_DEFAULT) * scale_k * p[3] / 100
        _disc(made, j, i, (reach + MADE_MARGIN) / cell)
        if kind in footprints:
            hx, hy = footprints[kind]
            fj, fi = footprint_cells(p[1], p[2], p[4], hx * p[3] / 100, hy * p[3] / 100,
                                     MADE_MARGIN)
            made[fj, fi] = True
    hard |= made
    # (ok: no road nor trail crossed; ok_cross: crossed by a culvert)
    ok = ~(hard | cross)
    ok_cross = ~hard
    # (the water it may join: the rivers and lakes away from the bridges, the falls,
    # the made things by the water, the roads)
    target = fresh & ~ndimage.binary_dilation(fin["bridge"], iterations=BRIDGE_CLEAR) & \
        ~white & ~made & ~(fin["road_dist"] < ROAD_CLEAR)
    target &= ndimage.binary_dilation(ok, iterations=1)

    # ---- The search up from the water: first crossing nothing, then under the roads
    # and trails (a culvert: its own random numbers, the first streams as they were)
    hs = np.where(fin["water"], h, ndimage.gaussian_filter(h, 1.0))
    extra = NOISE * _noise((rows, cols), NOISE_STEP, rng)
    src_biome = np.isin(biome, [names.index(b) for b in SOURCE_BIOMES if b in names])
    pool_r = int(math.ceil(POOL + 2))
    clear_pool = ~ndimage.binary_dilation(hard | cross, iterations=pool_r)
    streams, taken = [], np.zeros((rows, cols), bool)
    starts = np.flatnonzero(target)
    tried = _pick(_graph(hs, ok, target, extra, rows, cols), starts, ok | fresh, h, hs, fin,
                  fresh, src_biome & clear_pool, None, streams, taken, seed, cell,
                  STREAMS[1])
    first = len(streams)
    tried += _pick(_graph(hs, ok_cross, target, extra + CULVERT_COST * cross, rows, cols,
                          gap),
                   starts, ok_cross | fresh, h, hs, fin, fresh, src_biome & clear_pool, gap,
                   streams, taken, seed, cell, STREAMS[1])
    lines = [s["line"] for s in streams]

    if not streams:
        print("streams: none")
        return props, []

    # ---- The water: along each line (wider downstream), the source's pool
    dist, near = _line_dist((rows, cols), lines)
    along = np.concatenate([np.linspace(0, 1, len(s["line"])) for s in streams])
    level = np.concatenate([s["prof"] for s in streams])
    half = STREAM_HALF[0] + (STREAM_HALF[1] - STREAM_HALF[0]) * along[near]
    new = (dist <= half) & ~fin["water"]
    surface = level[near]
    for s in streams:
        si, sj = s["line"][0]
        pool = np.zeros((rows, cols), bool)
        _disc(pool, sj, si, POOL)
        new |= pool & ~fin["water"]
        surface = np.where(pool, s["prof"][0], surface)
    # (never on a forbidden point: the line kept clear, its edge too; nor within a
    # culvert's span, under the road or the trail)
    new &= ~(fin["road"] | fin["bridge"] | fin["circuit"] | fin["lava"] | made | gap)
    # (no lone speck: the stream's water touches its mouth's, or the line of a stream
    # passing a culvert, upstream of it)
    lab, _ = ndimage.label(new | fresh, np.ones((3, 3)))
    seeds = fresh & ndimage.binary_dilation(new, iterations=1)
    for s in streams[first:]:
        sj = np.clip(np.round(s["line"][:, 1]).astype(int), 0, rows - 1)
        si = np.clip(np.round(s["line"][:, 0]).astype(int), 0, cols - 1)
        seeds[sj, si] |= new[sj, si]
    keep_lab = np.unique(lab[seeds])
    new &= np.isin(lab, keep_lab[keep_lab > 0])

    # ---- The heights: the water at its surface, its banks shaped round it (the
    # roads, trails and culverts' spans fixed)
    hpx = np.where(new, surface, h)
    water = fin["water"] | new
    by_culvert = ndimage.binary_dilation(gap & ndimage.binary_dilation(
        new, iterations=2), iterations=BANK_REACH + 4)
    fixed = fin["road"] | fin["bridge"] | fin["circuit"] | made | gap | \
        (approach_d < 3) | (((fin["road_dist"] < 8) | (trail_d < 3)) & ~by_culvert)
    if "keep" in fin:
        fixed |= fin["keep"]
    h[...] = np.where(new, surface, _banks(h, hpx, new, water, fixed))
    fin["water"] |= new
    fin["attrs"] |= np.where(new, a_water, 0).astype(np.uint8)

    # ---- The props on the beds removed (the plants, the small things; under the
    # roads and trails kept, but at the culverts' heads)
    bed = (dist <= half + BED_CLEAR) & ~(water & ~new) & ~gap
    for s in streams:
        si, sj = s["line"][0]
        _disc(bed, sj, si, POOL + BED_CLEAR + 0.5)
        for x, y, _ in s["culverts"]:
            _disc(bed, y, x, HEAD_CLEAR)
    kept, removed = [], 0
    for p in props:
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if p[0] in soft and 0 <= j < rows and 0 <= i < cols and (bed[j, i] or new[j, i]):
            removed += 1
            continue
        kept.append(p)

    # ---- The sources' stones, the culverts' heads, the banks' reeds and pebbles
    t_boulder, t_rock = prop_types.index("boulder"), prop_types.index("rock")
    t_reeds, t_pebbles = prop_types.index("reeds"), prop_types.index("pebbles")
    t_culvert = prop_types.index("culvert")
    added = []
    for s in streams:
        # (its own numbers, by its source's cell)
        rng = local_rng(seed, 2, *s["src"])
        line = s["line"]
        si, sj = line[0]
        dx, dy = line[min(4, len(line) - 1)] - line[0]
        n = math.hypot(dx, dy) or 1.0
        ux, uy = dx / n, dy / n  # downstream
        # (the boulder on the upper side, the water coming out from under it)
        bx, by = si - ux * (POOL + 0.9), sj - uy * (POOL + 0.9)
        added.append([t_boulder, int(round(bx * cell)), int(round(by * cell)),
                      int(rng.integers(*BOULDER_SCALE)), int(rng.integers(0, 360)), 0])
        rim = int(rng.integers(RIM[0], RIM[1] + 1))
        base = math.atan2(uy, ux)
        for k in range(rim):
            # (round the pool, leaving its outflow open)
            a = base + math.radians(50 + 260 * (k + 0.5) / rim + rng.uniform(-12, 12))
            r = POOL + 0.7
            added.append([t_rock, int(round((si + math.cos(a) * r) * cell)),
                          int(round((sj + math.sin(a) * r) * cell)),
                          int(rng.integers(*RIM_SCALE)), int(rng.integers(0, 360)), 0])
        # (along its banks: reeds in clumps, wet pebbles)
        for k in range(6, len(line) - 6, 2):
            x, y = line[k]
            tx, ty = line[k + 1] - line[k - 1]
            tn = math.hypot(tx, ty) or 1.0
            nx, ny = -ty / tn, tx / tn
            hw = STREAM_HALF[0] + (STREAM_HALF[1] - STREAM_HALF[0]) * k / len(line)
            for every, keep, kind, scales, hues in (
                    (REED_EVERY, REED_KEEP, t_reeds, REED_SCALES, REED_HUES),
                    (PEBBLE_EVERY, PEBBLE_KEEP, t_pebbles, PEBBLE_SCALES, PEBBLE_HUES)):
                if k % (2 * every) or rng.random() > keep:
                    continue
                side = 1 if rng.random() < 0.5 else -1
                off = hw + rng.uniform(0.5, 1.1)
                px = int(round((x + nx * off * side) * cell))
                py = int(round((y + ny * off * side) * cell))
                pj, pi = int(round(py / cell)), int(round(px / cell))
                if not (0 <= pj < rows and 0 <= pi < cols) or water[pj, pi] or \
                        made[pj, pi] or trail_d[pj, pi] < 3 or \
                        fin["road_dist"][pj, pi] < 8:
                    continue
                added.append([kind, px, py,
                              int(rng.integers(*scales)),
                              int(round(facing(nx * side, ny * side))) % 360,
                              int(hues[int(rng.integers(len(hues)))])])
    # (a culvert's two heads: a stone headwall on each side of the road or the trail,
    # along it, facing the water, its hue the stone's tint)
    for s in streams:
        rng_c = local_rng(seed, 3, *s["src"])
        for x, y, (fx, fy) in s["culverts"]:
            added.append([t_culvert, int(round(x * cell)), int(round(y * cell)),
                          int(rng_c.integers(*HEAD_SCALE)),
                          int(round(facing(fx, fy))) % 360,
                          int(rng_c.integers(HEAD_HUES))])
    out = []
    for s in streams:
        (si, sj), (mi, mj) = s["line"][0], s["mouth"]
        out.append({"source": (int(round(si * cell)), int(round(sj * cell))),
                    "mouth": (mi * cell, mj * cell), "length": int(s["length"] * cell),
                    "drop": int(s["prof"][0] - s["prof"][-1]),
                    "line": [(round(float(x) * cell, 1), round(float(y) * cell, 1))
                             for x, y in s["line"]],
                    "culverts": [(int(round(x * cell)), int(round(y * cell)))
                                 for x, y, _ in s["culverts"]]})
    print("streams: %d (%d water points, %d culverts: %d heads), %d plants cleared, "
          "%d stones, heads, reeds and pebbles: %s" % (
              len(streams), int(new.sum()),
              sum(len(s["culverts"]) for s in streams) // 2,
              sum(len(s["culverts"]) for s in streams), removed, len(added), "; ".join(
                  "(%d, %d) -> (%d, %d) %d px, %d px down%s" % (
                      *o["source"], *o["mouth"], o["length"], o["drop"],
                      "".join(", culvert head (%d, %d)" % c for c in o["culverts"]))
                  for o in out)))
    if len(streams) < STREAMS[0]:
        print("streams: only %d (wanted %d)" % (len(streams), STREAMS[0]))
    return kept + added, out


def _pick(graph, starts, free, h, hs, fin, fresh, src_ok, gap, streams, taken, seed, cell,
          most):
    """The streams found on a graph (_graph's, searched up from `starts`) added to `streams` (up to `most` in
    all): its sources high on their biomes, reached, a long enough way down, apart
    from the others'; with `gap` (the culverts' spans) only those passing one (at most
    CULVERTS, each at most CULVERT_SPAN cells long). The candidates tried in the order
    of their height times a number drawn by their place (0.6 to 1), each stream's line
    waved by numbers of its own (its source's cell). Returns how many were tried"""
    rows, cols = h.shape
    cost, pred, _ = dijkstra(graph, directed=True, indices=starts, min_only=True,
                             return_predecessors=True)
    cost = cost.reshape(rows, cols)
    cand = np.argwhere(src_ok & np.isfinite(cost) &
                       (cost > LENGTH[0] * 1.2) & (cost < LENGTH[1] * 1.2))
    score = 0.6 + 0.4 * local_uniform(seed, cand[:, 0], cand[:, 1])[:, 0]
    order = np.argsort(-hs[cand[:, 0], cand[:, 1]] * score, kind="stable")
    cand = cand[order]
    tried = 0
    for j, i in cand:
        if len(streams) >= most or tried > TRIES:
            break
        if taken[j, i] or any(math.hypot((i - s["src"][0]) * cell,
                                         (j - s["src"][1]) * cell) < APART
                              for s in streams):
            continue
        tried += 1
        node, cells = int(j * cols + i), []
        while node >= 0:
            cells.append((node % cols, node // cols))
            node = pred[node]
        path = np.array(cells, float)  # from the source down to the water
        mj, mi = int(path[-1, 1]), int(path[-1, 0])
        if not fresh[mj, mi]:
            continue
        length = np.hypot(*np.diff(path, axis=0).T).sum()
        if not LENGTH[0] <= length <= LENGTH[1]:
            continue
        pj, pi = path[:, 1].astype(int), path[:, 0].astype(int)
        if taken[pj, pi].any():
            continue
        line = _shape(path, free, local_rng(seed, 1, i, j))
        culverts, spans = [], np.zeros(len(line), bool)
        if gap is not None:
            spans = gap[np.clip(np.round(line[:, 1]).astype(int), 0, rows - 1),
                        np.clip(np.round(line[:, 0]).astype(int), 0, cols - 1)]
            culverts = _culverts(line, spans, gap)
            if culverts is None or not culverts:
                continue
        prof = _surface(h, line, spans)
        mouth_level = float(h[mj, mi])
        prof = np.maximum(prof, mouth_level)
        ground = ndimage.map_coordinates(h, [line[:, 1], line[:, 0]], order=1)
        on_land = ~(ndimage.map_coordinates(fin["water"].astype(float),
                                            [line[:, 1], line[:, 0]], order=0) > 0.5)
        if (ground - prof)[on_land & ~spans].max(initial=0) > MAX_CUT:
            continue
        if prof[0] - mouth_level < DROP:
            continue
        streams.append({"src": (i, j), "line": line, "prof": prof, "mouth": (mi, mj),
                        "length": length, "culverts": culverts})
        for x, y in line[::2]:
            _disc(taken, y, x, STREAM_APART)
    return tried


def _culverts(line, spans, gap):
    """A line's culverts: its runs within the spans (gap), each at most CULVERT_SPAN
    cells long, at most CULVERTS, none at its ends; their heads [(x, y, (fx, fy))]
    cells: at each end of a run, facing away from the span (along the road). None:
    not passable"""
    runs, k = [], 0
    while k < len(line):
        if spans[k]:
            a = k
            while k < len(line) and spans[k]:
                k += 1
            runs.append((a, k - 1))
        k += 1
    if len(runs) > CULVERTS:
        return None
    # (the span's edge: its outward normal, a signed distance smoothed)
    heads = []
    for a, b in runs:
        if a < 8 or b > len(line) - 9 or (b - a) * 0.5 > CULVERT_SPAN:
            return None
        for k, out in ((a, line[max(0, a - 3)] - line[a]),
                       (b, line[min(len(line) - 1, b + 3)] - line[b])):
            x, y = line[k]
            fx, fy = _outward(gap, x, y, out)
            heads.append((x - fx * HEAD_IN, y - fy * HEAD_IN, (fx, fy)))
    return heads


def _outward(gap, x, y, fallback):
    """The unit normal out of the span (gap) at (x, y) cells: the gradient of its
    smoothed mask (pointing away from it); the fallback (the stream's way out of
    it) when flat"""
    rows, cols = gap.shape
    j0, j1 = max(0, int(y) - 6), min(rows, int(y) + 7)
    i0, i1 = max(0, int(x) - 6), min(cols, int(x) + 7)
    win = ndimage.gaussian_filter(gap[j0:j1, i0:i1].astype(float), 2.0)
    gy, gx = np.gradient(win)
    jj, ii = int(round(y)) - j0, int(round(x)) - i0
    jj, ii = min(max(jj, 0), win.shape[0] - 1), min(max(ii, 0), win.shape[1] - 1)
    vx, vy = -gx[jj, ii], -gy[jj, ii]
    n = math.hypot(vx, vy)
    if n < 1e-6:
        vx, vy = fallback
        n = math.hypot(vx, vy) or 1.0
    vx, vy = vx / n, vy / n
    # (on the stream's side of the span)
    if vx * fallback[0] + vy * fallback[1] < 0:
        vx, vy = -vx, -vy
    return vx, vy


def _banks(ground, hpx, new, water, fixed):
    """The new water's banks (px heights, the water at its surface; `ground`: the
    heights before): the land within STREAM_BANK cells of it (nearer to it than to the
    older water) at least BANK_LIP above the nearest surface on the first ring (the
    highest one next to it), falling away beyond at LEVEE_SLOPE at most; cut down to
    BANK_LIP + BANK_LIP_MAX above it on the first ring, rising beyond by BANK_SLOPE per
    cell or the ground's own slope, the cut fading out from BANK_FADE cells to the
    reach (no step where it ends: a gentle bank). `fixed` points never change"""
    dist, (iy, ix) = ndimage.distance_transform_edt(~water, return_indices=True)
    d_new = ndimage.distance_transform_edt(~new)
    s_near = hpx[iy, ix]
    s_max = ndimage.grey_dilation(np.where(water, hpx, -1e9), size=3)
    zone = ~water & ~fixed & (d_new <= STREAM_BANK) & (d_new <= dist + 0.5)
    low = np.where(s_max > -1e8, s_max, s_near) + BANK_LIP
    gy, gx = np.gradient(ndimage.gaussian_filter(ground, SLOPE_SMOOTH))
    slope = np.maximum(BANK_SLOPE, SLOPE_KEEP * np.hypot(gx, gy))
    cap = s_near + BANK_LIP + BANK_LIP_MAX + slope * np.maximum(dist - 1, 0)
    cut = np.minimum(hpx, cap)
    t = np.clip((dist - BANK_FADE) / (STREAM_BANK - BANK_FADE), 0, 1)
    fade = t * t * (3 - 2 * t)
    out = cut + (hpx - cut) * fade
    # (lifted: the first ring above the water, the land beyond falling away from it
    # at LEVEE_SLOPE at most, no terrace)
    out = np.maximum(out, np.where(dist <= 1.5, low, s_near + BANK_LIP -
                                   LEVEE_SLOPE * (dist - 1.5)))
    return np.where(zone, out, hpx)


def _shape(path, free, rng):
    """The cell path smoothed and waved across (its ends kept), as long as it stays on
    free cells; a point every half cell"""
    dense = _dense(path, 0.5)
    for wave in (WAVE, WAVE / 2, 0.0):
        s = ndimage.gaussian_filter1d(dense, SMOOTH * 2, axis=0, mode="nearest")
        if wave:
            t = np.diff(s, axis=0, prepend=s[:1])
            t[0] = t[1]
            n = np.hypot(t[:, 0], t[:, 1])[:, None]
            nrm = np.stack([-t[:, 1], t[:, 0]], axis=1) / np.maximum(n, 1e-9)
            k = np.arange(len(s)) * 0.5
            fade = np.clip(np.minimum(k, k[-1] - k) / 4.0, 0, 1)
            phase = rng.uniform(0, 2 * math.pi)
            s = s + nrm * (wave * fade * np.sin(2 * math.pi * k / WAVE_LENGTH +
                                                phase))[:, None]
        s[0], s[-1] = dense[0], dense[-1]
        jj = np.clip(np.round(s[:, 1]).astype(int), 0, free.shape[0] - 1)
        ii = np.clip(np.round(s[:, 0]).astype(int), 0, free.shape[1] - 1)
        if free[jj, ii].all():
            return _dense(s, 0.5)
    return dense


def _surface(h, line, spans):
    """The water's surface along a line (px): the ground smoothed, never rising
    downstream, DEPTH below it; under a culvert's span (`spans`: the line's samples
    under a road or a trail) DEPTH below the road at least, the water upstream coming
    down to it (at most CULVERT_RAMP px per cell above it: no water standing higher
    than the road's side by the span)"""
    ground = ndimage.map_coordinates(h, [line[:, 1], line[:, 0]], order=1)
    prof = ndimage.gaussian_filter1d(ground, SURFACE_SMOOTH, mode="nearest")
    prof = np.minimum(prof, ground)
    if spans.any():
        ceil = np.where(spans, ground, np.inf)
        for k in range(len(ceil) - 2, -1, -1):
            ceil[k] = min(ceil[k], ceil[k + 1] + CULVERT_RAMP * 0.5)
        prof = np.minimum(prof, ceil)
    return np.minimum.accumulate(prof) - DEPTH
