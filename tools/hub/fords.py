"""
The fords: every ~600 px along the rivers (FORD_RIVERS: the Grand fleuve, the
Rivière de la jungle, the Ruisseau du port down to the city: its canals and quays
stay deep), a band across the water where it is shallow from bank to bank
(shallows.py's levels, forced: the kart wades through, hub-wade.ts), lighter in the
water's shader (hub-water.ts: the shore map's green), its banks cut down to a gentle
slope on both sides so that the kart drives in and out.

- A river's line: island.json's (`rivers`, a point every ~64 px), a point every cell
  along it (`river_line`). At a point, the river's cross-section is walked across the
  line to the land on both sides (`_section`).
- A point may take a ford (`ford_valid`, the same function for the export and for
  check_island.py) when: its water is liquid river water (no ice, no lava, not the
  city's canals) with land on both sides within MAX_HALF cells (not a lake, not the
  sea) all along the band; no bridge within BRIDGE_CLEAR px; no fall (the water's
  surface stepping more than shallows.FALL_STEP px) within FALL_CLEAR px, the water
  level over the band (LEVEL px at most); its banks' cut (below) at most MAX_CUT px
  deep, inside the band's reach, and touching no road, tunnel, circuit's square nor
  made thing (a prop that is not a plant or a stone: `blocked`).
- The places (`ford_places`): from the source down, each ford SPACING px (drawn in its
  range, SEED + 2750) after the one before, the best point (the least cut, the nearest
  to its target) within the WINDOW after it (at least GAP_MIN, at most GAP_MAX px
  on); none there (a bridge, a gorge, a fall, a lake): the first point further down.
- The band (`_band`): the points within its half length of the cross-section (HALF
  cells along the stream, waved by a little noise: 80 to 120 px long, no square
  step), from bank to bank and REACH cells onto the land.
- The bed: the band's water levels 3 on the shore's edge, 2 on its second ring and
  down the ford's middle, 1 on its rim along the stream (the deep water beyond): the
  kart never out of its depth from bank to bank.
- The banks: the land in the band at most BANK px over the water at its edge, rising
  SLOPE px per px away from it (and SIDE px per px beyond the band's half length: the
  cut's own sides, no wall); the plants and stones standing in the band taken away.

- The marks (`place_ford_marks`, SEED + 2890): on each bank of each ford, a small
  thing the kart knows it by as it comes (`gardenprop`'s variants: two stakes with a
  pennant, MARK_STAKES; a cairn in the stony biomes, MARK_CAIRN), on the dry bank
  MARK_BACK px behind the waterline, at the band's edge (MARK_ALONG px from its middle,
  upstream if it can: the way through stays open), off the water, the roads and
  trails, the circuits and every other prop. The stakes stop nothing, the cairn hardly
  (island.ts SOLID_VARIANTS). Placed after everything else (the animals too): they
  move nothing.

island1_map.py's export calls lay_fords last of the relief (after the streams and
every prop, before the heights and the shallows are written): only the ground and the
plants in the bands change. island.json's `fords`: [x, y, the stream's way there
(degrees, x east, y north: the crossing is square to it), the water's width (px), the
river's index].
"""

import math

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

from circuits import CIRCUITS, square_cells
from river_jumps import NATURAL
from shallows import FALL_STEP

#: The rivers forded (indices in island1_map.py RIVERS / island.json rivers)
FORD_RIVERS = (0, 1, 2)
#: px along the river from a ford to the next: drawn in SPACING; the next one sought
#: between GAP_MIN and GAP_MAX px on
SPACING = (520.0, 680.0)
GAP_MIN, GAP_MAX = 400.0, 780.0
#: The first ford's target: this far from the river's source (px, drawn)
FIRST = (150.0, 400.0)
#: The band's half length along the stream (cells): its noise's share, its wave (cells)
HALF = 3.0
HALF_WAVE = 0.6
#: A cross-section: the land at most this far from the line on each side (cells)
MAX_HALF = 16
#: px from a bridge; px from a fall; px the water's surface may vary over the band
BRIDGE_CLEAR = 150.0
FALL_CLEAR = 112.0
LEVEL = 6.0
#: The banks: px over the water at its edge, px per px away from it, px per px beyond
#: the band's half length; the land shaped up to REACH cells from the water; a cut at
#: most MAX_CUT px deep
BANK = 2.0
SLOPE = 0.2
SIDE = 0.5
REACH = 12
MAX_CUT = 46.0
#: Cells round a made thing (a building, a lamp, a wall...) kept as they are
MADE_CLEAR = 4
#: The props a ford takes the place of: the plants and stones, the water's own (the
#: lilies, the fish, the rapids' foam: a fall's is FALL_CLEAR away); any other: made
REMOVABLE = NATURAL | {"lilypads", "fish", "foam", "glowtall"}
#: The marks on the banks: their type, its variants (hub-props.ts gardenPropParts):
#: the stakes and their pennant, the cairn; the biomes of the cairn (stone, no wood)
MARK_TYPE = "gardenprop"
MARK_STAKES, MARK_CAIRN = 16, 32
MARK_CAIRN_BIOMES = {"rock", "snow", "volcano", "desert", "wasteland", "gorge",
                     "redcanyon", "crystalwaste", "forgevalley", "helcrater"}
#: px behind the waterline; px from the ford's middle along the stream (the band's
#: edge); each try further by MARK_STEP px, MARK_TRIES at most a side
MARK_BACK = (18.0, 28.0)
MARK_ALONG = (34.0, 44.0)
MARK_STEP = 5.0
MARK_TRIES = 6
#: px from any water or lava; px beyond a road's or a trail's ribbon; px from another
#: prop (but the MARK_SOFT ones: the grass, what flies); the ground's slope at most
MARK_DRY = 14.0
MARK_ROAD = 14.0
MARK_APART = 14.0
MARK_SOFT = {"grass", "flowers", "birds", "butterflies", "wisps", "mist"}
MARK_SLOPE = 0.9
#: A bank with no room for its mark so (a road along it, its ribbon's margin over the
#: whole bank: the jungle river's two fords at (23 199, 10 551) and (23 505, 10 976)):
#: tried again nearer the road and the water (px beyond the ribbon, px from the water;
#: px behind the waterline, from the nearest out), further along the stream (this many
#: more steps); no random number more, nothing else moved
NEAR_ROAD = 3.0
NEAR_DRY = 8.0
NEAR_BACK = (8.0, 12.0, 16.0, 20.0)
NEAR_TRIES = 12
#: Their size (%), their turn off the stream's way (degrees)
MARK_SCALE = (60, 72)
MARK_TURN = 14.0
#: The heights' unit as exported
HEIGHT_UNIT = 0.1
#: The flags (island1_map.py A_*)
A_TUNNEL, A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 1, 16, 32, 64, 128


def river_line(points, cell):
    """A river's line (map px, island.json's) as a point every cell: (points, px along
    it, unit tangents)"""
    pts = np.asarray(points, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    t = np.arange(0.0, s[-1], cell)
    line = np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], axis=1)
    tangent = np.gradient(line, axis=0)
    tangent = ndimage.gaussian_filter1d(tangent, 4, axis=0, mode="nearest")
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True) + 1e-9
    return line, t, tangent


def _fields(h, attrs, biome, names, props, prop_types, cell):
    """What the fords read, from the island as exported: the liquid water, the banks'
    cap (the height a ford's banks are cut down to) and their cut, the distances (px)
    to the bridges and the falls, the points not to touch"""
    water = (attrs & A_WATER) != 0
    bridge = (attrs & A_BRIDGE) != 0
    liquid = water & ~bridge & (attrs & A_LAVA == 0)
    if "snow" in names:
        liquid &= biome != names.index("snow")
    canal = np.zeros(h.shape, bool)
    for name in ("city", "sea"):
        if name in names:
            canal |= biome == names.index(name)
    # (the banks: the land's distance to the water, its nearest water's surface)
    away, (ji, ii) = ndimage.distance_transform_edt(~water, return_indices=True)
    surf = h[ji, ii]
    cap = surf + BANK + SLOPE * cell * np.maximum(away - 1.0, 0.0)
    cut = np.where(water, 0.0, np.maximum(h - cap, 0.0))
    # (the falls: a water point whose surface steps from a water neighbour's)
    step = np.zeros(h.shape, bool)
    for axis in (0, 1):
        diff = np.abs(np.diff(h, axis=axis))
        both = water[:-1, :] & water[1:, :] if axis == 0 else water[:, :-1] & water[:, 1:]
        steep = both & (diff > FALL_STEP)
        if axis == 0:
            step[:-1, :] |= steep
            step[1:, :] |= steep
        else:
            step[:, :-1] |= steep
            step[:, 1:] |= steep
    falls = ndimage.distance_transform_edt(~step) * cell if step.any() else \
        np.full(h.shape, 1e9)
    bridges = ndimage.distance_transform_edt(~bridge) * cell if bridge.any() else \
        np.full(h.shape, 1e9)
    blocked = (attrs & (A_ROAD | A_TUNNEL | A_BRIDGE | A_LAVA)) != 0
    for spec in CIRCUITS:
        blocked[square_cells(spec, cell)] = True
    made = np.zeros(h.shape, bool)
    natural = {k for k, t in enumerate(prop_types) if t in REMOVABLE}
    for p in props:
        if p[0] not in natural:
            j = min(h.shape[0] - 1, max(0, int(round(p[2] / cell))))
            i = min(h.shape[1] - 1, max(0, int(round(p[1] / cell))))
            made[j, i] = True
    blocked |= ndimage.binary_dilation(made, iterations=MADE_CLEAR)
    return {"water": water, "liquid": liquid, "canal": canal, "cap": cap, "cut": cut,
            "falls": falls, "bridges": bridges, "blocked": blocked, "h": h}


def _section(mask, cell, p, n, limit=MAX_HALF):
    """The water across the line at `p` (map px) along the unit normal `n`: px to the
    land on the left (-n) and on the right (+n), None when `p` is dry or the land
    further than `limit` cells on a side"""
    rows, cols = mask.shape
    out = []
    for sign in (-1.0, 1.0):
        reach = None
        for k in range(0, limit * 4 + 1):
            d = k * cell / 4.0
            j = int(round((p[1] + sign * n[1] * d) / cell))
            i = int(round((p[0] + sign * n[0] * d) / cell))
            if not (0 <= j < rows and 0 <= i < cols):
                return None
            if not mask[j, i]:
                reach = d
                break
        if reach is None or (reach == 0.0):
            return None
        out.append(reach)
    return out


def _band(shape, cell, p, t, left, right, half, phase=None):
    """The grid points of a ford's band: (j, i, u along the stream px, v across px, the
    band's half length there px), from REACH cells beyond the left bank to REACH cells
    beyond the right one, SIDE's ease included along the stream"""
    n = (-t[1], t[0])
    ease = MAX_CUT / SIDE
    ext = half * cell * (1 + HALF_WAVE) + ease
    wide = max(left, right) + REACH * cell
    r = math.hypot(ext, wide) + cell
    i0, i1 = max(0, int((p[0] - r) // cell)), min(shape[1] - 1, int((p[0] + r) // cell) + 1)
    j0, j1 = max(0, int((p[1] - r) // cell)), min(shape[0] - 1, int((p[1] + r) // cell) + 1)
    jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
    dx, dy = ii * cell - p[0], jj * cell - p[1]
    u = dx * t[0] + dy * t[1]
    v = dx * n[0] + dy * n[1]
    length = np.full(u.shape, half * cell)
    if phase is not None:
        # (its edges waved across the stream: no straight cut)
        length = length * (1 + HALF_WAVE * 0.5 * (
            np.sin(v / 37.0 + phase[0]) * 0.6 + np.sin(v / 17.0 + phase[1]) * 0.4))
    keep = (v >= -left - REACH * cell) & (v <= right + REACH * cell) & \
        (np.abs(u) <= length + ease)
    return jj[keep], ii[keep], u[keep], v[keep], length[keep]


def ford_valid(h, attrs, biome, names, lines, props, prop_types, cell):
    """Per river line (river_line's): (ok per point, the banks' deepest cut there px,
    the sections px, a letter per point: '#' valid, else the test it failed, in the code's order). `h`: the heights
    as exported (px)"""
    f = _fields(h, attrs, biome, names, props, prop_types, cell)
    out = []
    rows, cols = h.shape
    for line, _, tangent in lines:
        ok = np.zeros(len(line), bool)
        cost = np.full(len(line), 1e9)
        sections = [None] * len(line)
        why = ['.'] * len(line)
        for k, (p, t) in enumerate(zip(line, tangent)):
            j, i = int(round(p[1] / cell)), int(round(p[0] / cell))
            if not (0 <= j < rows and 0 <= i < cols) or not f["liquid"][j, i] or \
                    f["canal"][j, i]:
                why[k] = 'a'
                continue
            if f["bridges"][j, i] < BRIDGE_CLEAR + HALF * cell or \
                    f["falls"][j, i] < FALL_CLEAR:
                why[k] = 'b'
                continue
            n = np.array([-t[1], t[0]])
            section = _section(f["water"], cell, p, n)
            if section is None:
                why[k] = 'c'
                continue
            # (a river all along the band: not a lake's shore, not the mouth)
            ends = [_section(f["water"], cell, p + t * e * HALF * cell, n)
                    for e in (-1.4, 1.4)]
            if any(e is None for e in ends):
                why[k] = 'd'
                continue
            left = max(section[0], ends[0][0], ends[1][0])
            right = max(section[1], ends[0][1], ends[1][1])
            jj, ii, u, v, length = _band(h.shape, cell, p, t, left, right, HALF)
            core = np.abs(u) <= length * (1 + HALF_WAVE * 0.5)
            wet = f["water"][jj, ii] & core & (v > -left - cell) & (v < right + cell)
            if not wet.any() or not f["liquid"][jj, ii][wet].all() or \
                    f["canal"][jj, ii][wet].any():
                why[k] = 'e'
                continue
            level = f["h"][jj, ii][wet]
            if level.max() - level.min() > LEVEL:
                why[k] = 'f'
                continue
            # (the banks' cut: within the band, its sides eased)
            cap = f["cap"][jj, ii] + SIDE * np.maximum(np.abs(u) - length, 0.0)
            cut = np.where(f["water"][jj, ii], 0.0, np.maximum(f["h"][jj, ii] - cap, 0.0))
            if cut.max() > MAX_CUT:
                why[k] = 'g'
                continue
            touched = cut > 0.05
            edge = (v < -left - (REACH - 1) * cell) | (v > right + (REACH - 1) * cell)
            if (touched & edge).any():
                why[k] = 'h'
                continue
            near = touched | (core & (v > -left - 4 * cell) & (v < right + 4 * cell))
            if f["blocked"][jj, ii][near].any():
                why[k] = 'i'
                continue
            ok[k] = True
            why[k] = '#'
            cost[k] = cut.max()
            sections[k] = (section[0], section[1], left, right)
        out.append((ok, cost, sections, ''.join(why)))
    return out


def ford_places(lines, valid, seed):
    """The fords' places: per river, the indices of its line's points"""
    rng = np.random.default_rng(seed)
    out = []
    for (line, s, _), (ok, cost, _, _) in zip(lines, valid):
        picks = []
        prev = rng.uniform(*FIRST) - GAP_MIN - 0.5 * (GAP_MAX - GAP_MIN)
        while True:
            target = prev + rng.uniform(*SPACING)
            window = ok & (s >= prev + GAP_MIN) & (s <= prev + GAP_MAX)
            if window.any():
                score = np.where(window, cost * 2.0 + np.abs(s - target), 1e9)
                k = int(np.argmin(score))
            else:
                beyond = np.flatnonzero(ok & (s > prev + GAP_MAX))
                if not len(beyond):
                    break
                k = int(beyond[0])
            picks.append(k)
            prev = s[k]
        out.append(picks)
    return out


def lay_fords(fin, names, props, prop_types, lines_px, cell, seed):
    """The fords laid: fin["h"] (the banks cut), the props (the plants in the bands
    taken away). Returns (props, the fords' levels per point (uint8, 0: none),
    [[x, y, way degrees, width px, river]])"""
    h = fin["h"]
    hq = np.round(h / HEIGHT_UNIT) * HEIGHT_UNIT
    attrs = fin["attrs"]
    lines = [river_line(lines_px[r], cell) for r in FORD_RIVERS]
    valid = ford_valid(hq, attrs, fin["biome"], names, lines, props, prop_types, cell)
    places = ford_places(lines, valid, seed)
    f = _fields(hq, attrs, fin["biome"], names, props, prop_types, cell)
    water = f["water"]
    # (the water's distance to the land, as shallows.py's)
    inside = ndimage.distance_transform_edt(f["liquid"]) - 0.5
    level = np.zeros(h.shape, np.uint8)
    cleared = np.zeros(h.shape, bool)
    fords = []
    rng = np.random.default_rng(seed + 1)
    for r, (line, s, tangent), (_, _, sections, _), picks in zip(
            FORD_RIVERS, lines, valid, places):
        for k in picks:
            p, t = line[k], tangent[k]
            sl, sr, left, right = sections[k]
            phase = rng.uniform(0, 2 * math.pi, 2)
            jj, ii, u, v, length = _band(h.shape, cell, p, t, left, right, HALF, phase)
            across = (v > -left - cell) & (v < right + cell)
            wet = f["liquid"][jj, ii] & across & (np.abs(u) <= length)
            d = inside[jj, ii]
            lv = np.where(d <= 0.95, 3, 2)
            lv = np.where((np.abs(u) > length - cell) & (d > 0.95), 1, lv)
            level[jj[wet], ii[wet]] = np.maximum(level[jj[wet], ii[wet]], lv[wet])
            # (the banks)
            cap = f["cap"][jj, ii] + SIDE * np.maximum(np.abs(u) - length, 0.0)
            land = ~water[jj, ii] & ~f["blocked"][jj, ii]
            low = land & (h[jj, ii] > cap)
            h[jj[low], ii[low]] = cap[low]
            clear = (np.abs(u) <= length + cell) & (v > -left - 4 * cell) & \
                (v < right + 4 * cell)
            cleared[jj[clear | low], ii[clear | low]] = True
            way = math.degrees(math.atan2(-t[1], t[0])) % 360
            fords.append([int(round(p[0])), int(round(p[1])), int(round(way)) % 360,
                          int(round(sl + sr)), r])
    natural = {k for k, t in enumerate(prop_types) if t in REMOVABLE}
    kept = []
    removed = 0
    for q in props:
        j = min(h.shape[0] - 1, max(0, int(round(q[2] / cell))))
        i = min(h.shape[1] - 1, max(0, int(round(q[1] / cell))))
        if cleared[j, i] and q[0] in natural:
            removed += 1
            continue
        kept.append(q)
    print("fords: %s (%d plants and stones taken away)" % (", ".join(
        "%d on river %d" % (len(pk), r) for r, pk in zip(FORD_RIVERS, places)), removed))
    return kept, level, fords


def place_ford_marks(fin, names, props, prop_types, fords, roads, road_halves, cell,
                     seed):
    """[type, x, y, scale, rot, variant] for the fords' marks, one on each bank
    (`props`: every other prop, read; `roads`: every ribbon the engine draws, map px,
    and their half widths)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    attrs = fin["attrs"]
    water = (attrs & A_WATER) != 0
    wet = water | ((attrs & A_LAVA) != 0)
    dry = ndimage.distance_transform_edt(~wet) * cell
    # (where none goes: the roads' and trails' ribbons, the bridges, the tunnels, the
    # circuits)
    img = Image.new("L", (cols, rows), 0)
    draw = ImageDraw.Draw(img)
    for pts, half in zip(roads, road_halves):
        width = max(1, int(math.ceil(2 * (half + MARK_ROAD) / cell)) + 1)
        draw.line([(x / cell, y / cell) for x, y in pts], fill=255, width=width,
                  joint="curve")
    # (and nearer the ribbons, for a bank with no room otherwise: NEAR_ROAD)
    near = Image.new("L", (cols, rows), 0)
    draw_near = ImageDraw.Draw(near)
    for pts, half in zip(roads, road_halves):
        width = max(1, int(math.ceil(2 * (half + NEAR_ROAD) / cell)) + 1)
        draw_near.line([(x / cell, y / cell) for x, y in pts], fill=255, width=width,
                       joint="curve")
    made = ndimage.binary_dilation((attrs & (A_ROAD | A_BRIDGE | A_TUNNEL)) != 0)
    for spec in CIRCUITS:
        made[square_cells(spec, cell)] = True
    if "hole" in fin:
        made |= fin["hole"]
    off = (np.asarray(img) > 0) | made
    off_near = (np.asarray(near) > 0) | made
    gy, gx = np.gradient(h)
    slope = np.hypot(gx, gy) / cell
    soft = {k for k, t in enumerate(prop_types) if t in MARK_SOFT}
    taken = [(q[1], q[2]) for q in props if q[0] not in soft]
    tree = cKDTree(np.asarray(taken, float)) if taken else None
    kind = prop_types.index(MARK_TYPE)
    out, missing, cairns = [], [], 0

    def free(x, y, closer=False):
        j, i = int(round(y / cell)), int(round(x / cell))
        if not (0 <= j < rows and 0 <= i < cols):
            return False
        if wet[j, i] or (off_near if closer else off)[j, i] or \
                dry[j, i] < (NEAR_DRY if closer else MARK_DRY) or slope[j, i] > MARK_SLOPE:
            return False
        if tree is not None and tree.query_ball_point((x, y), MARK_APART):
            return False
        return all(math.hypot(x - o[1], y - o[2]) >= MARK_APART for o in out[-3:])

    def on_bank(fx, fy, t, n, sign, u, back, closer=False):
        """The point `back` px behind the waterline across the stream from the ford's
        axis `u` px along it, on the bank `sign`, if free there; else None"""
        cx, cy = fx + t[0] * u, fy + t[1] * u
        # (the waterline there: across the stream to the land)
        for step in range(0, (MAX_HALF + 6) * 4):
            d = step * cell / 4.0
            x, y = cx + sign * n[0] * d, cy + sign * n[1] * d
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (0 <= j < rows and 0 <= i < cols):
                return None
            if not water[j, i]:
                x += sign * n[0] * back
                y += sign * n[1] * back
                return (x, y) if free(x, y, closer) else None
        return None

    for fx, fy, way, _, _ in fords:
        a = math.radians(way)
        t = (math.cos(a), -math.sin(a))
        n = (-t[1], t[0])
        for sign in (-1.0, 1.0):
            spot = None
            # (upstream first, then downstream; each try a little further out; every
            # try drawn, taken or not: a mark never moves another ford's)
            for side in (-1.0, 1.0):
                for k in range(MARK_TRIES):
                    u = side * (rng.uniform(*MARK_ALONG) + MARK_STEP * k)
                    back = rng.uniform(*MARK_BACK) + MARK_STEP * 0.5 * k
                    if spot is None:
                        spot = on_bank(fx, fy, t, n, sign, u, back)
            # (its size and turn drawn too, placed or not)
            scale = rng.uniform(*MARK_SCALE)
            rot = way + rng.uniform(-MARK_TURN, MARK_TURN)
            # (no room: a road along the bank; tried again nearer it and the water,
            # further along the stream, no number drawn)
            for k in range(MARK_TRIES + NEAR_TRIES):
                for side in (-1.0, 1.0):
                    for back in NEAR_BACK:
                        if spot is None:
                            u = side * (MARK_ALONG[0] + MARK_STEP * k)
                            spot = on_bank(fx, fy, t, n, sign, u, back, closer=True)
            if spot is None:
                missing.append((fx, fy))
                continue
            j, i = int(round(spot[1] / cell)), int(round(spot[0] / cell))
            cairn = names[int(fin["biome"][j, i])] in MARK_CAIRN_BIOMES
            cairns += cairn
            # (the stakes along the bank, their pennant flying down the stream)
            out.append([kind, int(round(spot[0])), int(round(spot[1])),
                        int(round(scale)), int(round(rot)) % 360,
                        MARK_CAIRN if cairn else MARK_STAKES])
    print("ford marks: %d on the banks of %d fords (%d cairns), %d banks without%s" % (
        len(out), len(fords), cairns, len(missing),
        ": " + ", ".join("(%d, %d)" % m for m in missing[:6]) if missing else ""))
    return out


def ford_faults(h, attrs, biome, names, rivers, fords, props, prop_types, cell,
                gap=800.0):
    """check_island.py: (the stretches of the forded rivers longer than `gap` px with
    no ford where one could be [(river, from px, to px)], the fords not waded from
    bank to bank [(x, y, why)])"""
    lines = [river_line(rivers[r], cell) for r in FORD_RIVERS]
    valid = ford_valid(h, attrs, biome, names, lines, props, prop_types, cell)
    wade = (attrs >> 2) & 3
    water = ((attrs & A_WATER) != 0) & ((attrs & A_BRIDGE) == 0)
    gaps, broken = [], []
    for r, (line, s, tangent), (ok, _, _, _) in zip(FORD_RIVERS, lines, valid):
        at = sorted(float(s[int(np.argmin(np.hypot(line[:, 0] - x, line[:, 1] - y)))])
                    for x, y, _, _, rr in fords if rr == r)
        marks = [None] + at + [None]
        for a, b in zip(marks[:-1], marks[1:]):
            if a is None:
                if b is not None and b <= gap:
                    continue
                # (the first ford's window, whatever its draw)
                half = 0.5 * (GAP_MAX - GAP_MIN)
                lo, hi = FIRST[1] - half, FIRST[0] + half
            elif b is None:
                lo, hi = a + GAP_MIN, s[-1]
            else:
                if b - a <= gap:
                    continue
                lo, hi = a + GAP_MIN, min(a + GAP_MAX, b - 150.0)
            free = ok & (s >= lo) & (s <= hi)
            if free.any():
                gaps.append((r, round(float(s[free][0])), round(float(s[free][-1]))))
    rows, cols = h.shape
    for x, y, way, _, r in fords:
        a = math.radians(way)
        t = (math.cos(a), -math.sin(a))
        n = (-t[1], t[0])
        why = None
        for off in (-cell, 0.0, cell):
            c = (x + t[0] * off, y + t[1] * off)
            for sign in (-1, 1):
                landed = False
                for k in range(0, MAX_HALF * 4 + 16):
                    d = k * cell / 4.0
                    j = int(round((c[1] + sign * n[1] * d) / cell))
                    i = int(round((c[0] + sign * n[0] * d) / cell))
                    if not (0 <= j < rows and 0 <= i < cols):
                        break
                    if not water[j, i]:
                        landed = True
                        # (the bank: the kart drives out)
                        j2 = int(round((c[1] + sign * n[1] * (d + 3 * cell)) / cell))
                        i2 = int(round((c[0] + sign * n[0] * (d + 3 * cell)) / cell))
                        j0 = int(round((c[1] + sign * n[1] * (d - cell)) / cell))
                        i0 = int(round((c[0] + sign * n[0] * (d - cell)) / cell))
                        rise = h[j2, i2] - h[j0, i0]
                        if rise > BANK + 4 * cell * SLOPE + 8.0:
                            why = "a bank %.0f px high" % rise
                        break
                    if wade[j, i] == 0:
                        why = "deep at (%d, %d)" % (i * cell, j * cell)
                        break
                if not landed and why is None:
                    why = "no bank"
        if why:
            broken.append((x, y, why))
    return gaps, broken
