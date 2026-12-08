"""
Retro City's streets. island1_map.py's place_buildings sets the city's buildings on a
grid of lots (CITY_LOT px apart, their centres at half a lot), leaving alleys between
them on the lines between the lots; lay_city_streets makes them streets:

- a carriageway (dark asphalt, a dashed centre line) along every line between two lots
  one of which at least is built (or a park), all of the stretch from crossing to
  crossing on the city's ground: its sidewalks clear of the water (never a street into
  a canal, the river or the sea: it stops at the crossing before, a dead end its
  sidewalk closes) and of the late circuits' squares (`keep_off`), its carriageway in
  the city; carried on to an island's road it stops one stretch short of (the lots
  along the road left empty: a link, across the road when the street goes on beyond,
  else cut at its middle); the pieces joined to no road linked to the nearest one
  (LINK_REACH stretches at most) or removed; the late roads (`late_dist`) joined as
  the others; a sidewalk on each side (light grey
  slabs, a lighter curb against the carriageway, a darker gutter), the crossings'
  corners paved; zebra crossings (white stripes) on the arms of most crossings of 3 or
  4 streets; a sidewalk along the island's roads through the city too (the lampposts
  stand on it), the roads themselves untouched (transparent over them, the paint
  tucked ROAD_UNDER px under their ribbon's edge: no ground seen at a junction);
- a paved footpath from the door of some buildings (their front: the model's +y) to
  the sidewalk in front;
- the street furniture on the sidewalks, never on the carriageway: benches facing the
  street, bins, fire hydrants, trees in planters (`streetprop`: one model, its variant
  the prop's 6th number, a bit each: STREET_PROPS; the tree an existing birch), traffic
  lights on two corners of the zebra crossings of 4 streets on the main avenues (one
  north-south street in TRAFFIC_AVENUE: `trafficlight`, their heads turning red and
  green in the shader), bus
  shelters on the streets and along the island's roads, newsstand kiosks in the parks
  (`busstop`: its variants BUS_STOP, KIOSK). All thin solids (island.ts's SOLID_PROPS).

Everything painted is one ground decal (hub-decals.ts, as the farms' fields and the
village's paths): one image over the city's streets (STREET_TEXEL map px a texel,
DECAL_TEXELS a side at most), transparent elsewhere, `bare` (no wild grass on it).
No decal left: the streets are not painted, the furniture stays.

Its own random numbers (the other props stay where they were). Called once the city's
buildings, parks and lampposts are placed; returns the cells it paints, marked in
`taken` before the small things are placed (those keep off the streets).
"""

import math

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

#: px: the carriageway's half width, the sidewalk's outer edge (from the line between
#: two lots), the furniture's line on the sidewalk
CARRIAGE = 16
SIDEWALK = 28
FURNITURE = 22
#: px: the sidewalk along the island's roads (from the road's centreline: its edge,
#: the sidewalk's outer edge) and the road's half width (island1_map.ROAD_HALF; no
#: paint inside it)
ROAD_EDGE = 30
ROAD_SIDEWALK = 52
#: px: the road's ribbon as the hub draws it (its half width, chunks.ts' ROAD_HALF),
#: the paint tucked under it from this far (its streets and sidewalks reaching it
#: whatever its centreline's rounding: no ground seen between)
ROAD_RIBBON = 26
ROAD_UNDER = 18
#: The island's roads in town (their stretches through the city: an avenue of the
#: city painted on the decal, no ribbon drawn there, chunks.ts `roadTown`): its
#: carriageway's half width (the ribbon's: the kart's road as wide), the points along
#: the road checked every TOWN_STEP px, its centre this far from the water at least
#: (px), the gaps closed and the stretches kept at least (px along the road; a side's
#: sidewalk SIDE_MIN at least), the ribbon's colour (island1_map.ROAD_COLOR) turning to
#: the asphalt's over TOWN_BLEND px from a ribbon's end
AVENUE = ROAD_RIBBON
TOWN_STEP = 4
TOWN_WET = 56
TOWN_GAP = 96
TOWN_MIN = 160
SIDE_MIN = 64
RIBBON_COLOR = (118, 110, 104)
TOWN_BLEND = 96
#: px: the ribbons' points (their nearest one found for each texel: the exact distance
#: to the road as drawn, not the cells'); the narrow gaps between the avenue's
#: sidewalks and the streets' (and the lots' slivers between) paved up to this wide,
#: within FILL_NEAR px of the road; the sharp slivers of sidewalk between the avenue and
#: a street meeting it at a slant asphalt up to SLIVER px wide, the islands of sidewalk
#: left in the asphalt there too up to ISLAND px²
RIBBON_STEP = 2
FILL = 8
SLIVER = 16
ISLAND = 1600
FILL_NEAR = 40
#: The zebra crossings: their length along the street (px, past the crossing's
#: corner), their stripes' period and white share (px), the share of crossings of 3 or
#: 4 streets given one
ZEBRA_LEN = 14
ZEBRA_PERIOD = 8
ZEBRA_WHITE = 4
ZEBRA_SHARE = 0.35
#: The centre line's dashes: length, period (px)
DASH = (14, 32)
#: The sidewalk's slabs (px a side)
SLAB = 16
#: The colours: asphalt, its gutter, the centre line, the zebra's white, the sidewalk,
#: its curb, the slabs' joints, the footpaths' pavers and their edges
ASPHALT = (74, 76, 84)
GUTTER = (60, 61, 68)
DASH_PAINT = (214, 210, 186)
ZEBRA = (236, 236, 230)
PAVEMENT = (178, 176, 170)
CURB = (214, 212, 204)
JOINT = (158, 156, 150)
PAVER = (190, 150, 118)
PAVER_EDGE = (160, 124, 96)
#: The footpaths: their width (px), the longest (px), the share of buildings given one
PATH_WIDTH = 12
PATH_MAX = 90
PATH_SHARE = {"shop": 0.6, "block": 0.4, "block2": 0.4, "tower": 0.35, "tower2": 0.35,
              "house2": 0.5}
#: `streetprop`'s variants (its 6th number: a bit per model, as its parts in
#: hub-props.ts), their weights (the share of a sidewalk's stretches given one) and
#: radii (px, as drawn: kept clear around them)
STREET_PROPS = {"bench": (1, 3, 8), "bin": (2, 3, 4), "hydrant": (4, 2, 3),
                "planter": (8, 3, 6)}
FURNISHED = 0.45  # the share of a sidewalk's stretches given something
PLANTER_TREE = ("birch", (52, 64))  # the tree in a planter: its type, scale (%)
#: `busstop`'s variants: a bus shelter, a newsstand kiosk; their radius (px)
BUS_STOP, KIOSK = 1, 2
SHELTER_R = 13
SHELTER_SHARE = 0.02  # the streets' stretches given a shelter
ROAD_STOP_STEP = 560  # px along the island's roads in the city between two shelters
KIOSK_SHARE = 0.35  # the parks given a kiosk
TRAFFIC_R = 3
#: The main avenues: one north-south street in this many (its crossings of 4 streets
#: with a zebra crossing given traffic lights, ~1 crossing in 3)
TRAFFIC_AVENUE = 3
#: The decal: its texel (px), its image's side at most (texels), its fade, the margin
STREET_TEXEL = 4
DECAL_TEXELS = 2048
DECAL_FADE = 12
DECAL_MARGIN = 48
#: The props kept this far (px, plus both radii) from the props already there
CLEAR = 4
#: px between the points a stretch's band is checked at (its cells on dry ground)
BAND_STEP = 8
#: The links to the island's roads: the stretches a street is carried on at most (a
#: piece of the streets joined to no road; the others one), the length of its line
#: beside a road before reaching it at most (px: across the road, not along it)
LINK_REACH = 3
LINK_ALONG = 120


def lay_city_streets(fin, names, buildings, parks, props, roads, prop_types, cell, lot,
                     footprints, prop_scale, sites, site_clear, n_decals, seed,
                     late_dist=None, keep_off=None, ribbons=()):
    """The city's streets (`buildings`: [type, x, y, scale, rot] the city's, on its grid
    of `lot` px; `parks`: the lots left empty, (x, y); `props`: those placed so far,
    kept clear; `roads`: the island's roads, [(x, y)] px each; `n_decals`: the decals
    left; `late_dist`: the distance (cells) to the roads laid later, joined as the
    others; `keep_off`: the cells kept off, the circuits' squares laid later;
    `ribbons`: [(index, [(x, y)] px)] the island's roads as the hub draws them, the
    late ones included: their stretches in town painted as the city's avenues,
    fin["road_town"] {index: [[from, to] px along it]}, no ribbon there).
    Returns the props [type, x, y, scale,
    rot(, variant)], the decal [(RGBA image, x px, y px, side px)] (none or one) and
    the cells painted (to mark in `taken`)"""
    H, W = fin["h"].shape
    rng = np.random.default_rng(seed)
    city = fin["biome"] == names.index("city")
    wet = ndimage.binary_dilation(fin["water"]) | fin["lava"] | fin["bridge"]
    road_d = fin["road_dist"] if late_dist is None else \
        np.minimum(fin["road_dist"], late_dist)
    road_f = road_d.astype(np.float32)
    dry = ~wet if keep_off is None else ~wet & ~keep_off
    ground = city & dry

    def cells(x, y):
        i = np.clip(np.round(np.asarray(x) / cell).astype(int), 0, W - 1)
        j = np.clip(np.round(np.asarray(y) / cell).astype(int), 0, H - 1)
        return j, i

    def road_at(x, y):
        """The roads' distance (px) at points (bilinear)"""
        return ndimage.map_coordinates(road_f, [np.asarray(y, float) / cell,
                                                np.asarray(x, float) / cell],
                                       order=1, mode="nearest") * cell

    def band(xa, ya, xb, yb, half, mask):
        """Whether a band along a line (half px either side, half px past its ends,
        sampled every BAND_STEP px) lies on a mask's cells"""
        length = math.hypot(xb - xa, yb - ya)
        ux, uy = (xb - xa) / length, (yb - ya) / length
        t = np.linspace(-half, length + half, int((length + 2 * half) / BAND_STEP) + 2)
        s = np.linspace(-half, half, int(2 * half / BAND_STEP) + 2)
        T, S = np.meshgrid(t, s)
        return bool(mask[cells(xa + T * ux - S * uy, ya + T * uy + S * ux)].all())

    def stretch_ok(xa, ya, xb, yb, inland=True):
        """A street's stretch: its sidewalks clear of the water (never a street running
        into it) and of the squares kept off, its carriageway in the city (`inland`)"""
        return band(xa, ya, xb, yb, SIDEWALK, dry) and \
            (not inland or band(xa, ya, xb, yb, CARRIAGE, city))

    # --- Buildings and props kept clear (their footprints, their positions)
    foot = []
    for kind, x, y, scale, rot in buildings:
        hx, hy = (v * prop_scale * scale / 100 for v in footprints[kind])
        foot.append((x, y, hx, hy, math.radians(rot)))
    foot_tree = cKDTree(np.array([(f[0], f[1]) for f in foot])) if foot else None
    reach = max((math.hypot(f[2], f[3]) for f in foot), default=0)
    placed = [(p[1], p[2], 6) for p in props
              if 0 <= p[1] < W * cell and 0 <= p[2] < H * cell and
              city[cells(p[1], p[2])]]
    near = cKDTree(np.array([(x, y) for x, y, _ in placed])) if placed else None

    def in_building(x, y, r):
        if foot_tree is None:
            return False
        for n in foot_tree.query_ball_point((x, y), reach + r):
            fx, fy, hx, hy, a = foot[n]
            ox, wy = x - fx, -(y - fy)
            lx = math.cos(a) * ox + math.sin(a) * wy
            ly = -math.sin(a) * ox + math.cos(a) * wy
            if abs(lx) < hx + r and abs(ly) < hy + r:
                return True
        return False

    # --- The streets: a stretch of line between two lots, one of them built, all of it
    # on the city's dry ground
    built = {(int(x // lot), int(y // lot)) for _, x, y, _, _ in buildings}
    built |= {(int(x // lot), int(y // lot)) for x, y in parks}
    if not built:
        return [], [], np.zeros((H, W), bool)
    ks = [k for k, _ in built]
    ms = [m for _, m in built]
    k0, m0 = min(ks) - 1 - LINK_REACH, min(ms) - 1 - LINK_REACH
    nk, nm = max(ks) - k0 + 3 + LINK_REACH, max(ms) - m0 + 3 + LINK_REACH
    # (hseg[m, k]: the line y = m lot from x = k lot to (k + 1) lot; vseg[k, m]: the
    # line x = k lot from y = m lot to (m + 1) lot; indices from k0, m0; hlim, vlim:
    # the part kept, px along its line, a link cut at the road it reaches)
    hseg = np.zeros((nm, nk), bool)
    vseg = np.zeros((nk, nm), bool)
    hlim = np.zeros((nm, nk, 2))
    hlim[..., 0], hlim[..., 1] = -np.inf, np.inf
    vlim = np.zeros((nk, nm, 2))
    vlim[..., 0], vlim[..., 1] = -np.inf, np.inf
    for k in range(nk):
        for m in range(nm):
            a, b = k + k0, m + m0
            if (a, b - 1) in built or (a, b) in built:
                hseg[m, k] = stretch_ok(a * lot, b * lot, (a + 1) * lot, b * lot)
            if (a - 1, b) in built or (a, b) in built:
                vseg[k, m] = stretch_ok(a * lot, b * lot, a * lot, (b + 1) * lot)

    def arms(k, m):
        """A crossing's streets: east, west, south, north (indices from k0, m0; a link
        cut short not reaching it)"""
        x, y = (k + k0) * lot, (m + m0) * lot
        e = 0 <= m < nm and 0 <= k < nk and hseg[m, k] and hlim[m, k, 0] <= x
        w = 0 <= m < nm and 0 < k <= nk and hseg[m, k - 1] and hlim[m, k - 1, 1] >= x
        s = 0 <= k < nk and 0 <= m < nm and vseg[k, m] and vlim[k, m, 0] <= y
        n = 0 <= k < nk and 0 < m <= nm and vseg[k, m - 1] and vlim[k, m - 1, 1] >= y
        return bool(e), bool(w), bool(s), bool(n)

    # --- The links: a street stopping short of an island's road (the lots along the
    # road left empty) carried on along its line to the road, LINK_REACH stretches at
    # most; across it when the street goes on beyond, else cut at its middle
    def segment(horizontal, k, m):
        """A stretch's ends (px) and its flag's index"""
        a, b = (k + k0) * lot, (m + m0) * lot
        return ((a, b, a + lot, b) if horizontal else (a, b, a, b + lot))

    def has(horizontal, k, m):
        if not (0 <= k < nk and 0 <= m < nm):
            return False
        return bool(hseg[m, k] if horizontal else vseg[k, m])

    def touches_road(horizontal, k, m):
        """Whether a stretch's kept part meets a road"""
        xa, ya, xb, yb = segment(horizontal, k, m)
        lo, hi = (hlim[m, k] if horizontal else vlim[k, m])
        t = np.arange(0, lot + 1, 4.0)
        along = (xa + t) if horizontal else (ya + t)
        t = t[(along >= lo) & (along <= hi)]
        x = xa + t if horizontal else np.full(t.shape, xa)
        y = np.full(t.shape, ya) if horizontal else ya + t
        return bool(len(t)) and bool((road_at(x, y) < ROAD_EDGE).any())

    def link(k, m, dk, dm, reach):
        """From crossing (k, m) along (dk, dm): the stretches to the road it reaches
        [(horizontal, k, m, limit)] (limit: None, or (lo, hi) px along the line), or
        None"""
        horizontal = dm == 0
        out = []
        ck, cm = k, m
        for _ in range(reach):
            # (the stretch from (ck, cm) toward (dk, dm))
            sk, sm = (ck if dk >= 0 else ck - 1), (cm if dm >= 0 else cm - 1)
            if not (0 <= sk < nk and 0 <= sm < nm) or has(horizontal, sk, sm):
                return None
            xa, ya = (ck + k0) * lot, (cm + m0) * lot
            xb, yb = xa + dk * lot, ya + dm * lot
            t = np.arange(0, lot + 1, 4.0)
            x, y = xa + dk * t, ya + dm * t
            rd = road_at(x, y)
            if in_building_line(x, y):
                return None
            hit = np.nonzero(rd < ROAD_EDGE - 4)[0]
            if not len(hit):
                if not stretch_ok(xa, ya, xb, yb, inland=False):
                    return None
                out.append((horizontal, sk, sm, None))
                ck, cm = ck + dk, cm + dm
                continue
            # (crossing the road, not along it: not beside it a long way before)
            first = hit[0]
            if (rd[:first] < ROAD_EDGE + CARRIAGE).sum() * 4.0 > LINK_ALONG:
                return None
            window = np.arange(first, min(len(t), first + int(2 * ROAD_EDGE / 4) + 1))
            cut = t[window[np.argmin(rd[window])]]
            if first == 0:
                # (the crossing on the road already)
                return None
            beyond = any(arms(ck + dk, cm + dm)) and \
                stretch_ok(xa, ya, xb, yb, inland=False)
            if beyond:
                out.append((horizontal, sk, sm, None))
                return out
            ex, ey = xa + dk * cut, ya + dm * cut
            if not band(xa, ya, ex, ey, SIDEWALK, dry):
                return None
            pos = (ex if horizontal else ey)
            start = (xa if horizontal else ya)
            out.append((horizontal, sk, sm, (min(start, pos), max(start, pos))))
            return out
        return None

    def in_building_line(x, y):
        return any(in_building(px, py, CARRIAGE) for px, py in zip(x[::4], y[::4]))

    def add(links):
        for horizontal, sk, sm, limit in links:
            if horizontal:
                hseg[sm, sk] = True
                if limit is not None:
                    hlim[sm, sk] = limit
            else:
                vseg[sk, sm] = True
                if limit is not None:
                    vlim[sk, sm] = limit

    def crossings():
        return [(k, m) for k in range(nk + 1) for m in range(nm + 1) if any(arms(k, m))]

    def directions(k, m):
        e, w, s, n = arms(k, m)
        return [d for d, there in (((1, 0), e), ((-1, 0), w), ((0, 1), s), ((0, -1), n))
                if not there]

    links = 0
    for k, m in crossings():
        # (a crossing on the road: nothing to carry on)
        if road_at([(k + k0) * lot], [(m + m0) * lot])[0] < ROAD_EDGE - 4:
            continue
        for dk, dm in directions(k, m):
            found = link(k, m, dk, dm, 1)
            if found:
                add(found)
                links += 1

    def pieces():
        """The streets' pieces: [(their crossings, whether one of their stretches meets
        a road)]"""
        label = {}
        out = []
        for start in crossings():
            if start in label:
                continue
            todo, mine, joined = [start], [], False
            label[start] = len(out)
            while todo:
                k, m = todo.pop()
                mine.append((k, m))
                e, w, s, n = arms(k, m)
                for there, (horizontal, sk, sm), nxt in (
                        (e, (True, k, m), (k + 1, m)),
                        (w, (True, k - 1, m), (k - 1, m)),
                        (s, (False, k, m), (k, m + 1)),
                        (n, (False, k, m - 1), (k, m - 1))):
                    if not there:
                        continue
                    joined = joined or touches_road(horizontal, sk, sm)
                    if nxt not in label and any(arms(*nxt)):
                        label[nxt] = len(out)
                        todo.append(nxt)
            out.append((mine, joined))
        return out

    # --- The pieces joined to no road: a link from them LINK_REACH stretches away at
    # most (the shortest), else removed
    removed = 0
    for mine, joined in pieces():
        if joined:
            continue
        best = None
        for k, m in mine:
            for dk, dm in directions(k, m):
                found = link(k, m, dk, dm, LINK_REACH)
                if found and (best is None or len(found) < len(best)):
                    best = found
        if best:
            add(best)
            links += 1
            continue
        for k, m in mine:
            for horizontal, sk, sm in ((True, k, m), (True, k - 1, m), (False, k, m),
                                       (False, k, m - 1)):
                if has(horizontal, sk, sm):
                    if horizontal:
                        hseg[sm, sk] = False
                    else:
                        vseg[sk, sm] = False
                    removed += 1

    def on_street(x, y):
        """Whether a point is on a street's stretch (its carriageway or sidewalks)"""
        kv, mv = round(x / lot) - k0, int(y // lot) - m0
        if abs(x - (kv + k0) * lot) < SIDEWALK and 0 <= kv < nk and 0 <= mv < nm and \
                vseg[kv, mv] and vlim[kv, mv, 0] <= y <= vlim[kv, mv, 1]:
            return True
        mh, kh = round(y / lot) - m0, int(x // lot) - k0
        return abs(y - (mh + m0) * lot) < SIDEWALK and 0 <= mh < nm and 0 <= kh < nk and \
            bool(hseg[mh, kh]) and hlim[mh, kh, 0] <= x <= hlim[mh, kh, 1]

    zebras = set()
    for k in range(nk + 1):
        for m in range(nm + 1):
            if sum(arms(k, m)) >= 3 and rng.uniform() < ZEBRA_SHARE:
                zebras.add((k, m))

    mine_pts = []  # (x, y, r) of the street props placed

    def free(x, y, r):
        j, i = cells(x, y)
        if not ground[j, i] or road_d[j, i] * cell < ROAD_EDGE + r:
            return False
        if np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) < site_clear:
            return False
        if in_building(x, y, r + 2):
            return False
        if near is not None and near.query_ball_point((x, y), r + 6 + CLEAR):
            return False
        return all(math.hypot(x - px, y - py) >= r + pr + CLEAR for px, py, pr in mine_pts)

    out = []
    counts = {"bench": 0, "bin": 0, "hydrant": 0, "planter": 0, "trafficlight": 0,
              "shelter": 0, "kiosk": 0}
    street_types = list(STREET_PROPS)
    weights = np.array([w for _, w, _ in STREET_PROPS.values()], float)
    weights /= weights.sum()

    def put(kind, x, y, scale, rot, variant=None):
        entry = [prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                 int(round(rot)) % 360]
        if variant is not None:
            entry.append(int(variant))
        out.append(entry)

    # --- The furniture along the streets' stretches, each side
    lo_t = SIDEWALK + ZEBRA_LEN + 6
    for k in range(nk):
        for m in range(nm):
            for horizontal in (True, False):
                if not (hseg[m, k] if horizontal else vseg[k, m]):
                    continue
                a, b = (k + k0) * lot, (m + m0) * lot
                for side in (1, -1):
                    roll = rng.uniform()
                    t = rng.uniform(lo_t, lot - lo_t)
                    if horizontal:
                        x, y = a + t, b + side * FURNITURE
                        toward = (0, -side)
                        along = 90
                    else:
                        x, y = a + side * FURNITURE, b + t
                        toward = (-side, 0)
                        along = 0
                    rot = math.degrees(math.atan2(-toward[0], -toward[1])) % 360
                    # (a link cut at its road: nothing past its end)
                    if not on_street(x, y):
                        continue
                    if roll < SHELTER_SHARE:
                        if free(x, y, SHELTER_R):
                            put("busstop", x, y, 100, rot, BUS_STOP)
                            mine_pts.append((x, y, SHELTER_R))
                            counts["shelter"] += 1
                        continue
                    if roll > SHELTER_SHARE + FURNISHED:
                        continue
                    name = street_types[rng.choice(len(street_types), p=weights)]
                    bit, _, r = STREET_PROPS[name]
                    if name in ("bin", "hydrant"):
                        rot = along + 90 * rng.integers(2)
                    if not free(x, y, r):
                        continue
                    put("streetprop", x, y, int(rng.uniform(92, 108)), rot, bit)
                    mine_pts.append((x, y, r))
                    counts[name] += 1
                    if name == "planter":
                        tree, (s0, s1) = PLANTER_TREE
                        put(tree, x, y, int(rng.uniform(s0, s1)), int(rng.integers(360)))

    # --- The traffic lights: two corners of each zebra crossing of 4 streets on a main
    # avenue (the coin tossed for every crossing all the same: the random numbers after
    # it unchanged)
    for k, m in sorted(zebras):
        if sum(arms(k, m)) < 4:
            continue
        cx, cy = (k + k0) * lot, (m + m0) * lot
        flip = rng.uniform() < 0.5
        if (k + k0) % TRAFFIC_AVENUE:
            continue
        for sx, sy in (((1, -1), (-1, 1)) if flip else ((1, 1), (-1, -1))):
            x, y = cx + sx * FURNITURE, cy + sy * FURNITURE
            if not free(x, y, TRAFFIC_R):
                continue
            # (its heads facing the crossing: the model's +y and +x turned toward it)
            if sy == -sx:
                rot = 0 if sy > 0 else 180
            else:
                rot = 90 if sx > 0 else 270
            put("trafficlight", x, y, 100, rot)
            mine_pts.append((x, y, TRAFFIC_R))
            counts["trafficlight"] += 1

    # --- Bus shelters along the island's roads through the city, sides in turn
    side = 1
    stops = []
    for path in roads:
        seg = np.hypot(*np.diff(path, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        for d in np.arange(ROAD_STOP_STEP / 2, s[-1], ROAD_STOP_STEP / 4):
            px, py = np.interp(d, s, path[:, 0]), np.interp(d, s, path[:, 1])
            dx = np.interp(d + 8, s, path[:, 0]) - np.interp(d - 8, s, path[:, 0])
            dy = np.interp(d + 8, s, path[:, 1]) - np.interp(d - 8, s, path[:, 1])
            norm = math.hypot(dx, dy) or 1
            nx, ny = -dy / norm * side, dx / norm * side
            off = (ROAD_EDGE + ROAD_SIDEWALK) / 2 + 1
            x, y = px + nx * off, py + ny * off
            j, i = cells(x, y)
            if not ground[j, i] or any(math.hypot(x - qx, y - qy) < ROAD_STOP_STEP * 0.8
                                       for qx, qy in stops):
                continue
            # (on the road's own sidewalk: nearer the road than the streets' props)
            if road_d[j, i] * cell < ROAD_EDGE + 4 or \
                    np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) < site_clear or \
                    in_building(x, y, SHELTER_R + 2) or \
                    (near is not None and near.query_ball_point((x, y), SHELTER_R + 4)) or \
                    any(math.hypot(x - qx, y - qy) < SHELTER_R + r + CLEAR
                        for qx, qy, r in mine_pts):
                continue
            put("busstop", x, y, 100, math.degrees(math.atan2(nx, ny)) % 360, BUS_STOP)
            mine_pts.append((x, y, SHELTER_R))
            stops.append((x, y))
            counts["shelter"] += 1
            side = -side

    # --- Newsstand kiosks in some parks, their front toward the nearest street
    for x, y in parks:
        if rng.uniform() > KIOSK_SHARE:
            continue
        gx, gy = x - (x // lot) * lot, y - (y // lot) * lot
        options = [(gx, (-1, 0)), (lot - gx, (1, 0)), (gy, (0, -1)), (lot - gy, (0, 1))]
        _, (fx, fy) = min(options)
        kx, ky = x + fx * 34, y + fy * 34
        if not free(kx, ky, SHELTER_R):
            continue
        put("busstop", kx, ky, 100, math.degrees(math.atan2(-fx, -fy)) % 360, KIOSK)
        mine_pts.append((kx, ky, SHELTER_R))
        counts["kiosk"] += 1

    # --- The footpaths: from a door straight out to the street in front
    paths = []
    for kind, x, y, scale, rot in buildings:
        if rng.uniform() > PATH_SHARE.get(kind, 0):
            continue
        hy = footprints[kind][1] * prop_scale * scale / 100
        r = math.radians(rot)
        fx, fy = -math.sin(r), -math.cos(r)
        dx0, dy0 = x + fx * hy, y + fy * hy
        end = None
        for t in np.arange(0, PATH_MAX, 2.0):
            px, py = dx0 + fx * t, dy0 + fy * t
            on_line = on_street(px, py)
            j, i = cells(px, py)
            rd = road_d[j, i] * cell
            if on_line or rd < ROAD_SIDEWALK:
                end = t
                break
            if t > 4 and in_building(px, py, 2):
                break
        if end is not None and end > 4:
            paths.append(((dx0, dy0), (dx0 + fx * (end + 2), dy0 + fy * (end + 2))))

    # --- The island's roads in town: the city's avenues (their ribbons left out there)
    town = town_roads(ribbons, ground, wet, cell)
    fin["road_town"] = {k: road["stretches"] for k, road in town.items()
                        if road["stretches"]}
    print("city avenues: %d stretches on %d roads, %d px" % (
        sum(len(v) for v in fin["road_town"].values()), len(fin["road_town"]),
        sum(b - a for v in fin["road_town"].values() for a, b in v)))

    # --- The decal
    decals = []
    mine = np.zeros((H, W), bool)
    segs = [((k + k0) * lot, (m + m0) * lot) for k in range(nk) for m in range(nm)
            if hseg[m, k] or vseg[k, m]]
    if n_decals > 0 and segs:
        pts = np.array(segs, float)
        lo = pts.min(0) - DECAL_MARGIN
        hi = pts.max(0) + lot + DECAL_MARGIN
        side_px = float((hi - lo).max())
        texel = max(STREET_TEXEL, side_px / DECAL_TEXELS)
        res = int(math.ceil(side_px / texel))
        side_px = res * texel
        x0, y0 = lo + ((hi - lo) - side_px) / 2
        img = paint(x0, y0, res, texel, lot, k0, m0, hseg, vseg, hlim, vlim, arms, zebras,
                    paths, road_f, ground, dry, cell, rng, town)
        alpha = img[..., 3] > 0
        # (the cells painted: a cell's texels any)
        jj, ii = np.nonzero(alpha)
        cj = np.clip(np.round((y0 + (jj + 0.5) * texel) / cell).astype(int), 0, H - 1)
        ci = np.clip(np.round((x0 + (ii + 0.5) * texel) / cell).astype(int), 0, W - 1)
        mine[cj, ci] = True
        decals.append((Image.fromarray(img), int(round(x0)), int(round(y0)),
                       int(round(side_px))))
        print("city streets' decal: (%d, %d), %d px a side, %d texels (%.1f px a texel)" % (
            x0, y0, side_px, res, texel))
    print("city streets: %d stretches (%d links to the roads, %d unjoined removed), %d "
          "zebra crossings, %d footpaths (%s)" % (
        int(hseg.sum() + vseg.sum()), links, removed, len(zebras), len(paths),
        ", ".join("%s %d" % kv for kv in counts.items())))
    return out, decals, mine


def runs(flags, close, least):
    """A row of flags (a point every TOWN_STEP px) cleaned: its gaps shorter than
    `close` px filled, then its runs shorter than `least` px dropped"""
    n_close = max(1, int(round(close / TOWN_STEP)))
    n_least = max(1, int(round(least / TOWN_STEP)))
    out = flags.copy()
    lab, n = ndimage.label(~out)
    for k in range(1, n + 1):
        idx = np.nonzero(lab == k)[0]
        if idx[0] > 0 and idx[-1] < len(out) - 1 and len(idx) < n_close:
            out[idx] = True
    lab, n = ndimage.label(out)
    for k in range(1, n + 1):
        idx = np.nonzero(lab == k)[0]
        if len(idx) < n_least:
            out[idx] = False
    return out


def along(path, step):
    """A polyline (px) every `step` px: its points, their distance along it (px), their
    unit directions"""
    path = np.asarray(path, float)
    seg = np.hypot(*np.diff(path, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], step)
    t = np.append(t, s[-1]) if s[-1] - t[-1] > 1e-6 else t
    x, y = np.interp(t, s, path[:, 0]), np.interp(t, s, path[:, 1])
    dx = np.gradient(x) if len(t) > 1 else np.ones(1)
    dy = np.gradient(y) if len(t) > 1 else np.zeros(1)
    norm = np.hypot(dx, dy)
    norm[norm == 0] = 1
    return x, y, t, dx / norm, dy / norm


def town_roads(ribbons, ground, wet, cell):
    """The island's roads through the city ({index: {"x", "y", "t", "dx", "dy": a point
    every TOWN_STEP px; "town", "left", "right": its avenue there and its sidewalk on
    each side (left: toward the normal (dy, -dx), right: away);
    "stretches": [[from, to]] px along it, "ribbon": the stretches' ends a ribbon
    meets}}): its centre on the city's ground TOWN_WET px from the water at least, a
    sidewalk on at least one side (its outer edge on the city's dry ground, ROAD_EDGE
    px out dry too), the gaps closed and the short stretches dropped"""
    H, W = ground.shape
    ground_f = ground.astype(np.float32)
    wet_px = (ndimage.distance_transform_edt(~wet) * cell).astype(np.float32)

    def at(field, x, y):
        return ndimage.map_coordinates(field, [y / cell, x / cell], order=1,
                                       mode="nearest")

    out = {}
    for index, path in ribbons:
        x, y, t, ux, uy = along(path, TOWN_STEP)
        centre = (at(ground_f, x, y) > 0.5) & (at(wet_px, x, y) >= TOWN_WET)
        sides = []
        for sign in (1, -1):
            nx, ny = uy * sign, -ux * sign
            ok = centre.copy()
            for off in (ROAD_EDGE, ROAD_SIDEWALK):
                ok &= at(ground_f, x + nx * off, y + ny * off) > 0.5
            sides.append(ok)
        town = runs(centre & (sides[0] | sides[1]), TOWN_GAP, TOWN_MIN) & centre
        town = runs(town, 0, TOWN_MIN)
        left, right = (runs(s & town, TOWN_GAP, SIDE_MIN) & town for s in sides)
        stretches, ends = [], []
        lab, n = ndimage.label(town)
        for k in range(1, n + 1):
            idx = np.nonzero(lab == k)[0]
            a, b = float(t[idx[0]]), float(t[idx[-1]])
            stretches.append([round(a), round(b)])
            # (a ribbon meets the stretch where the road goes on out of town)
            ends += ([a] if idx[0] > 0 else []) + ([b] if idx[-1] < len(t) - 1 else [])
        out[index] = {"x": x, "y": y, "t": t, "dx": ux, "dy": uy, "town": town,
                      "left": left, "right": right, "stretches": stretches,
                      "ends": np.array(ends)}
    return out


def avenues(town, X, Y, near):
    """The avenues' paint for the texels `near` the roads: per texel (flat arrays over
    `near`'s texels) whether on an avenue's carriageway (nothing painted on it: a
    line along a slanting road is a stair of texels), on its sidewalk, its colour's share of the ribbon's (near a ribbon's end), the exact
    distance to the nearest road as drawn (px) and whether that road is in town
    there"""
    pts, info = [], []
    for index, road in town.items():
        x, y, t, ux, uy = road["x"], road["y"], road["t"], road["dx"], road["dy"]
        # (finer than TOWN_STEP: the nearest point's distance within RIBBON_STEP / 2)
        sub = max(1, int(round(TOWN_STEP / RIBBON_STEP)))
        tt = np.arange(0, t[-1], TOWN_STEP / sub)
        k = np.minimum((tt / TOWN_STEP).round().astype(int), len(t) - 1)
        xx, yy = np.interp(tt, t, x), np.interp(tt, t, y)
        pts.append(np.stack([xx, yy], -1))
        ends = road["ends"]
        to_end = np.min(np.abs(tt[:, None] - ends[None, :]), axis=1) if len(ends) \
            else np.full(tt.shape, np.inf)
        info.append(np.stack([np.full(tt.shape, index, float), tt, ux[k], uy[k],
                              road["town"][k], road["left"][k], road["right"][k],
                              to_end], -1))
    px = np.stack([X[near], Y[near]], -1)
    if not pts:
        z = np.zeros(len(px), bool)
        return z, z, np.zeros(len(px)), np.full(len(px), np.inf), z
    pts = np.concatenate(pts)
    info = np.concatenate(info)
    dist, nearest = cKDTree(pts).query(px)
    q = info[nearest]
    rel = px - pts[nearest]
    # (the side: the offset across the road, + to its left, (dy, -dx))
    s = rel[:, 0] * q[:, 3] - rel[:, 1] * q[:, 2]
    town = q[:, 4] > 0.5
    side_ok = np.where(s >= 0, q[:, 5], q[:, 6]) > 0.5
    carriage = town & (dist < AVENUE)
    walk = town & side_ok & (dist >= AVENUE) & (dist < ROAD_SIDEWALK)
    ribbon = np.clip(1 - (q[:, 7] - ROAD_SAMPLE_PX) / (TOWN_BLEND - ROAD_SAMPLE_PX), 0, 1)
    return carriage, walk, ribbon, dist, town


#: px: the hub's ribbons' points (chunks.ts ROAD_SAMPLE): a ribbon reaches this far
#: into a stretch at most, the avenue's colour the ribbon's there
ROAD_SAMPLE_PX = 12


def paint(x0, y0, res, texel, lot, k0, m0, hseg, vseg, hlim, vlim, arms, zebras, paths,
          road_f, ground, dry, cell, rng, town=None):
    """The streets' image (RGBA, res a side, from map px x0, y0, texel px a texel; the
    streets on the dry ground, the sidewalks along the roads on the city's)"""
    H, W = ground.shape
    nm, nk = hseg.shape
    X, Y = np.meshgrid(x0 + (np.arange(res) + 0.5) * texel,
                       y0 + (np.arange(res) + 0.5) * texel)
    X = X.astype(np.float32)
    Y = Y.astype(np.float32)
    # The nearest vertical line, horizontal line, the stretches the texel is beside
    kv = np.round(X / lot).astype(int)
    dx = X - kv * lot
    mv = np.floor(Y / lot).astype(int)
    mh = np.round(Y / lot).astype(int)
    dy = Y - mh * lot
    kh = np.floor(X / lot).astype(int)

    def lookup(table, a, b):
        ok = (a >= 0) & (b >= 0) & (a < table.shape[0]) & (b < table.shape[1])
        out = np.zeros(a.shape, bool)
        out[ok] = table[a[ok], b[ok]]
        return out

    def within(lim, a, b, v):
        """Whether a point is on the part of its stretch kept (`v` px along its line)"""
        ok = (a >= 0) & (b >= 0) & (a < lim.shape[0]) & (b < lim.shape[1])
        out = np.ones(a.shape, bool)
        out[ok] = (v[ok] >= lim[a[ok], b[ok], 0]) & (v[ok] <= lim[a[ok], b[ok], 1])
        return out

    on_v = lookup(vseg, kv - k0, mv - m0) & (np.abs(dx) < SIDEWALK) & \
        within(vlim, kv - k0, mv - m0, Y)
    on_h = lookup(hseg, mh - m0, kh - k0) & (np.abs(dy) < SIDEWALK) & \
        within(hlim, mh - m0, kh - k0, X)
    # The crossings: each one's arms
    ck, cm = kv - k0, mh - m0
    arm = np.zeros((nk + 2, nm + 2, 4), bool)
    for k in range(nk + 1):
        for m in range(nm + 1):
            arm[k, m] = arms(k, m)
    okc = (ck >= 0) & (cm >= 0) & (ck <= nk) & (cm <= nm)
    a_at = np.zeros(X.shape + (4,), bool)
    a_at[okc] = arm[ck[okc], cm[okc]]
    node = (np.abs(dx) < SIDEWALK) & (np.abs(dy) < SIDEWALK) & a_at.any(-1)
    east, west, south, north = (a_at[..., n] for n in range(4))
    ax_, ay_ = np.abs(dx) < CARRIAGE, np.abs(dy) < CARRIAGE
    node_asphalt = (ax_ & ay_) | \
        (ax_ & np.where(dy < 0, north, south)) | (ay_ & np.where(dx < 0, west, east))
    # (a link cut at its road short of the crossing beyond: painted up to its cut)
    street = node | on_v | on_h
    asphalt = np.where(node, node_asphalt, (on_v & ax_) | (on_h & ay_)) & street
    # The island's roads: through the town an avenue of the city (its carriageway as
    # wide as the ribbon, its sidewalks; no ribbon drawn there),
    # elsewhere the streets' paint tucked ROAD_UNDER px under the ribbon; the distance
    # to them exact near them (their points, not the cells': no stairs along them)
    rd = ndimage.map_coordinates(road_f, [Y / cell, X / cell], order=1) * cell
    # (the city's dry ground interpolated: its edges as smooth as the cells allow)
    on_ground = ndimage.map_coordinates(ground.astype(np.float32), [Y / cell, X / cell],
                                        order=1) > 0.5
    on_dry = ndimage.map_coordinates(dry.astype(np.float32), [Y / cell, X / cell],
                                     order=1) > 0.5
    near = rd < ROAD_SIDEWALK + FILL_NEAR + 2 * cell
    carriage = np.zeros(X.shape, bool)
    av_walk = np.zeros(X.shape, bool)
    in_town = np.zeros(X.shape, bool)
    ribbon = np.zeros(X.shape, np.float32)
    exact = rd.copy()
    if town:
        c, w, r, dist, t = avenues(town, X, Y, near)
        carriage[near], av_walk[near] = c, w
        ribbon[near], exact[near], in_town[near] = r, dist, t
    under = (exact < ROAD_UNDER) & ~in_town
    painted = street & on_dry & ~under
    grid = asphalt & painted & ~carriage
    asphalt = grid | carriage
    # (a street running into the avenue at a slant: the sharp slivers of sidewalk left
    # between their carriageways, SLIVER px wide at most, asphalt)
    sliver = ndimage.binary_closing(asphalt, np.ones((3, 3), bool),
                                    max(1, int(round(SLIVER / 2 / texel)))) & \
        ~asphalt & in_town & (exact < ROAD_SIDEWALK)
    grid |= sliver
    asphalt |= sliver
    # (the streets' carriageways crossing the avenue's sidewalks: its side streets'
    # mouths, the avenue's sidewalk elsewhere, the streets' own merged into it)
    walk = (painted | av_walk) & ~asphalt
    # (the narrow gaps left between the avenue's sidewalks and the streets', and the
    # lots' slivers between them, paved)
    reach = max(1, int(math.ceil(FILL / 2 / texel)))
    gaps = ndimage.binary_closing(asphalt | walk, np.ones((3, 3), bool), reach) & \
        ~(asphalt | walk) & (exact < ROAD_SIDEWALK + FILL_NEAR) & on_ground & on_dry & \
        ~under
    walk |= gaps
    # (a crossing's paved corner left alone in the asphalt where a street meets the
    # avenue, ISLAND px² at most: asphalt)
    lab, n = ndimage.label(walk)
    if n:
        size = ndimage.sum(np.ones(walk.shape), lab, np.arange(1, n + 1))
        shore = ndimage.binary_dilation(~(asphalt | walk))
        open_ = np.zeros(n + 1, bool)
        open_[np.unique(lab[shore & walk])] = True
        alone = np.zeros(n + 1, bool)
        alone[1:] = (size * texel * texel <= ISLAND) & ~open_[1:]
        by_town = np.zeros(n + 1, bool)
        by_town[np.unique(lab[walk & in_town])] = True
        alone &= by_town
        alone[0] = False
        islands = alone[lab]
        walk &= ~islands
        asphalt |= islands
    painted = asphalt | walk

    noise = rng.uniform(-1, 1, X.shape).astype(np.float32)
    rgb = np.zeros(X.shape + (3,), np.float32)
    rgb[asphalt] = ASPHALT
    rgb[walk] = PAVEMENT
    joint = (np.mod(X, SLAB) < texel) | (np.mod(Y, SLAB) < texel)
    rgb[walk & joint] = JOINT
    near_asphalt = ndimage.binary_dilation(asphalt) | ((exact < AVENUE + texel) & ~in_town)
    rgb[walk & near_asphalt] = CURB
    rgb[asphalt & ndimage.binary_dilation(walk)] = GUTTER
    # The centre lines' dashes, away from the crossings
    far_x = np.abs(dx) >= SIDEWALK + ZEBRA_LEN + 4
    far_y = np.abs(dy) >= SIDEWALK + ZEBRA_LEN + 4
    dash_v = on_v & ~node & (np.abs(dx) < texel / 2) & far_y & \
        (np.mod(Y, DASH[1]) < DASH[0])
    dash_h = on_h & ~node & (np.abs(dy) < texel / 2) & far_x & \
        (np.mod(X, DASH[1]) < DASH[0])
    rgb[grid & (dash_v | dash_h)] = DASH_PAINT
    # (the avenue's asphalt the ribbon's colour where a ribbon ends, turning to the
    # streets' over TOWN_BLEND px)
    share = np.where(carriage, ribbon, 0)[..., None]
    rgb = rgb * (1 - share) + np.array(RIBBON_COLOR, np.float32) * share
    # The zebra crossings: on each arm of the crossings chosen, past its corner
    zk = np.zeros((nk + 2, nm + 2), bool)
    for k, m in zebras:
        zk[k, m] = True
    z_at = np.zeros(X.shape, bool)
    z_at[okc] = zk[ck[okc], cm[okc]]
    band_y = (np.abs(dy) >= SIDEWALK + 1) & (np.abs(dy) < SIDEWALK + 1 + ZEBRA_LEN)
    band_x = (np.abs(dx) >= SIDEWALK + 1) & (np.abs(dx) < SIDEWALK + 1 + ZEBRA_LEN)
    stripes_v = np.mod(dx + CARRIAGE, ZEBRA_PERIOD) < ZEBRA_WHITE
    stripes_h = np.mod(dy + CARRIAGE, ZEBRA_PERIOD) < ZEBRA_WHITE
    zebra_v = z_at & band_y & (np.abs(dx) < CARRIAGE - 2) & stripes_v & \
        np.where(dy < 0, north, south)
    zebra_h = z_at & band_x & (np.abs(dy) < CARRIAGE - 2) & stripes_h & \
        np.where(dx < 0, west, east)
    rgb[grid & (zebra_v | zebra_h)] = ZEBRA
    rgb *= (1 + 0.05 * noise)[..., None]
    # The footpaths: pavers from the door to the sidewalk
    for (ax, ay), (bx, by) in paths:
        c0 = max(0, int((min(ax, bx) - PATH_WIDTH - x0) / texel))
        c1 = min(res, int((max(ax, bx) + PATH_WIDTH - x0) / texel) + 2)
        r0 = max(0, int((min(ay, by) - PATH_WIDTH - y0) / texel))
        r1 = min(res, int((max(ay, by) + PATH_WIDTH - y0) / texel) + 2)
        if c0 >= c1 or r0 >= r1:
            continue
        sx, sy = X[r0:r1, c0:c1], Y[r0:r1, c0:c1]
        ddx, ddy = bx - ax, by - ay
        seg = math.hypot(ddx, ddy) or 1.0
        t = np.clip(((sx - ax) * ddx + (sy - ay) * ddy) / seg ** 2, 0, 1)
        d = np.hypot(sx - (ax + ddx * t), sy - (ay + ddy * t))
        inside = (d < PATH_WIDTH / 2) & ~asphalt[r0:r1, c0:c1] & \
            (rd[r0:r1, c0:c1] >= ROAD_EDGE)
        edge = (d > PATH_WIDTH / 2 - texel) | (np.mod(t * seg, 8) < texel)
        colour = np.where(edge[..., None], np.array(PAVER_EDGE, np.float32),
                          np.array(PAVER, np.float32))
        colour *= (1 + 0.05 * noise[r0:r1, c0:c1])[..., None]
        block = rgb[r0:r1, c0:c1]
        block[inside] = colour[inside]
        painted[r0:r1, c0:c1] |= inside
    return np.dstack([np.clip(np.round(rgb), 0, 255),
                      np.where(painted, 255, 0)]).astype(np.uint8)
