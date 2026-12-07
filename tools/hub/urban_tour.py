"""
Visite Urbaine (« Visite Urbaine », a walled street circuit through a city at dusk:
its circuit runs through the city's blocks, not on the island) dressed round its site
so it reads as a sightseeing quarter on arriving: on the south-east edge of Retro City,
where the road to the robot factory leaves the city's grid, in the city's empty lots
(its parks) west and south of the site, across the road from the countryside.

The pieces, in the lots round the site's own lot (the site's lot itself left as it is,
its light clear; its arch on the road beside it, `arch`: the road's meanders drew it
~75 px away from the site, island1_map.py SITES_ON_ROAD, kept clear too, the boards by
it, the pieces' fronts toward it), each lot paved as a square (`tourplace` 16: its slabs flat
on the ground, the kart drives on them, no grass: island.ts FLOOR_PROPS), its
pieces on it:

- the clock tower's square (the lot north-west of the site's): the clock tower
  (`tourplace` 1, a landmark seen from afar) in its middle, its front toward the
  site: a pale stone shaft, its windows lit at night, four clock faces lit at night,
  its belfry and bell, its slate spire and gilded finial; benches (the city's
  `streetprop` 1) facing it, an information board (`tourprop` 1);
- the fountain's square (the lot west of the site's): a fountain (`tourplace` 2: its
  octagonal basin, its two bowls, its jets) in its middle, café tables under their
  parasols (`tourprop` 2, 4: red and white, green and cream) round it, strings of
  lights (`tourprop` 8: two posts, their bulbs lit at night) along two of its sides;
- the bandstand's square (the lot south-west of the site's): a bandstand (`tourplace`
  4: its stone base, its iron columns, its roof and the bulbs round it lit at night)
  in its middle, benches round it, strings of lights along two of its sides;
- the tour bus's square (the lot south of the site's): an open-top double-decker tour
  bus (`tourplace` 8) parked on it along the street, an information board by it;
- information boards by the site, outside its clearing.

No relief changed (the city's ground is flat there). Nothing on a road, a trail, the
city's streets (the street decal's painted texels: city_streets.py) nor the props
already there (the buildings and the furniture: a square whose lot holds one is left
out, a piece on it too); the plants under the squares removed.

island1_map.py's export calls dress_urban_tour after the other dressed sites (after
dress_orbital, before the steps are softened and the footings laid): every other site,
road, trail and prop is laid before and stays where it was; its own random numbers
(SEED + 2047).
"""

import math

import numpy as np

from neon_rooftop import STREET_ALPHA, facing, splash_light

#: The dressing's reach round the site (px): nothing changed beyond it
REACH = 500
#: px kept from a road's centre (a square's edge); from the site (its arch and light: a
#: square's edge, a board's); from a trail
ROAD_KEEP = 56
SITE_KEEP = (90, 60)
TRAIL_KEEP = 30
#: px kept round the props already there (not plants): the buildings' footprints, the
#: others' spots
KEEP_AROUND = (8, 6)
#: The squares: (lot off the site's lot (x, y in lots), the piece in its middle (its
#: bit, scale %), what stands round it)
SQUARES = [((-1, -1), (1, 112), "clock"),
           ((-1, 0), (2, 110), "cafe"),
           ((-1, 1), (4, 110), "band"),
           ((0, 1), (8, 110), "bus")]
#: The squares' paving: half side (model units, as tourplace 16 in hub-props.ts), scale
PAVING_HALF = 29.5
PAVING_SCALE = 100
#: The street decal sampled under a square every so many px
PAVING_STEP = 3
#: The pieces round a square's middle, at (x, y) px off it: the benches (facing the
#: middle), the café tables, the strings of lights (along x: their middle; or along y
#: for those marked so), the information boards (their front toward the site)
BENCHES = {"clock": [(-26, 0), (26, 0), (0, 26)], "band": [(-30, -30), (30, -30),
                                                          (-30, 30), (30, 30)]}
CAFE_TABLES = [(-30, -30), (30, -30), (-30, 30), (30, 30), (-34, 0), (34, 0)]
LIGHTS = {"cafe": [((0, -43), "x"), ((0, 43), "x")],
          "band": [((-43, 0), "y"), ((43, 0), "y")]}
BOARDS = {"clock": [(28, 28)], "bus": [(-26, 26), (26, -26)]}
#: The information boards by the site's arch (px off it), outside its clearing, either
#: side of the road (south-south-east through the arch, across the city's blocks), in
#: the lots beside it: per board, its spots tried in turn (the first free one taken)
SITE_BOARDS = [[(-46, 104), (-37, 122), (-60, 89), (-32, 142), (-69, 116), (-112, -19),
                (-131, -32)],
               [(95, -50), (90, -70), (105, -30), (80, -90), (112, 19), (46, -104)]]
#: Scales %: benches, café tables, strings of lights, boards
BENCH_SCALE = 110
TABLE_SCALE = (100, 115)
LIGHTS_SCALE = 125
BOARD_SCALE = 115
#: Their half extents (model units: island.ts SOLID_VARIANTS / SOLID_PROPS; a string
#: of lights: its posts' span)
CENTRE_HALF = {1: (8, 8), 2: (10, 10), 4: (9.5, 9.5), 8: (16, 4.6)}
BENCH_HALF = (2.5, 2.5)
TABLE_HALF = (3.6, 3.6)
LIGHTS_HALF = (10.5, 0.6)
BOARD_HALF = (3.4, 0.8)
#: The props removed under the squares (plants and small things)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fern", "woodland"}
#: tourplace's and tourprop's variants; the city's bench (streetprop)
CLOCK, FOUNTAIN, BANDSTAND, BUS, PAVING = 1, 2, 4, 8, 16
BOARD, TABLE_RED, TABLE_GREEN, LIGHTS_BIT = 1, 2, 4, 8
BENCH = 1


def _decal_alpha(decals, x, y):
    """The street decals' opacity at (x, y) px (arrays): the most of them"""
    out = np.zeros(np.shape(x))
    for img, x0, y0, size in decals:
        a = np.asarray(img)[:, :, 3]
        n = a.shape[0]
        u = np.floor((x - x0) / size * n).astype(int)
        v = np.floor((y - y0) / size * n).astype(int)
        ok = (u >= 0) & (u < n) & (v >= 0) & (v < n)
        out[ok] = np.maximum(out[ok], a[v[ok], u[ok]])
    return out


def dress_urban_tour(fin, props, prop_types, cell, site, lot, trails, footprint,
                     footprints, scale_k, seed, arch=None):
    """Visite Urbaine's sightseeing quarter round its site (map px): its squares, the
    clock tower, the fountain, the bandstand, the tour bus, the café tables, the
    strings of lights, the benches, the information boards (see above). `lot`: the
    city's lots' spacing (px, their centres at half a lot); `trails`: px polylines;
    `footprint(x, y, rot, hx, hy, margin)`: the cells under a footprint; `footprints`:
    the buildings' half extents (model units); `scale_k`: the props drawn this much
    bigger; `arch`: the site's arch (map px; default the site). Returns the props (the
    plants under its squares removed, its own added)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    site = np.asarray(site, float)
    arch = site if arch is None else np.asarray(arch, float)
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    road_px = fin["road_dist"] * cell
    decals = fin.get("street_decals", [])

    def at(x, y):
        return min(rows - 1, max(0, int(round(y / cell)))), \
            min(cols - 1, max(0, int(round(x / cell))))

    # --- What is there already: the buildings and the furniture (their spots kept
    # round: px, x, y, reach), the trails
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    standing = []
    for p in props:
        if p[0] in cleared or abs(p[1] - site[0]) > REACH + 200 or \
                abs(p[2] - site[1]) > REACH + 200:
            continue
        kind = prop_types[p[0]]
        if kind in footprints:
            r = math.hypot(*footprints[kind]) * scale_k * p[3] / 100 + KEEP_AROUND[0]
        else:
            r = KEEP_AROUND[1]
        standing.append((p[1], p[2], r))
    standing = np.array(standing, float).reshape(-1, 3)
    near_trails = [np.asarray(t, float) for t in trails
                   if np.min(np.hypot(np.asarray(t, float)[:, 0] - site[0],
                                      np.asarray(t, float)[:, 1] - site[1])) < REACH + 400]

    def clear_of_trails(xs, ys):
        for pts in near_trails:
            for k in range(len(pts) - 1):
                a, b = pts[k], pts[k + 1]
                d = b - a
                t = np.clip(((xs - a[0]) * d[0] + (ys - a[1]) * d[1]) /
                            max(d @ d, 1e-9), 0, 1)
                if (np.hypot(xs - a[0] - t * d[0], ys - a[1] - t * d[1]) <
                        TRAIL_KEEP).any():
                    return False
        return True

    def ground_free(c, rot, hx, hy, keep):
        """No street, road, water, trail nor standing prop under the rectangle (px half
        extents, turned by rot), `keep` px off the site and its arch at least"""
        r = math.radians(rot)
        u = np.arange(-hx, hx + 0.1, PAVING_STEP)
        v = np.arange(-hy, hy + 0.1, PAVING_STEP)
        U, V = np.meshgrid(u, v)
        # (as footprint_cells: model x, y turned by rot, the map's y down)
        xs = c[0] + math.cos(r) * U - math.sin(r) * V
        ys = c[1] - (math.sin(r) * U + math.cos(r) * V)
        if (_decal_alpha(decals, xs, ys) >= STREET_ALPHA).any():
            return False
        J = np.clip(np.round(ys / cell).astype(int), 0, rows - 1)
        I = np.clip(np.round(xs / cell).astype(int), 0, cols - 1)
        if hard[J, I].any() or (road_px[J, I] < ROAD_KEEP).any():
            return False
        if min(np.min(np.hypot(xs - site[0], ys - site[1])),
               np.min(np.hypot(xs - arch[0], ys - arch[1]))) < keep:
            return False
        if np.max(np.hypot(xs - site[0], ys - site[1])) > REACH:
            return False
        for sx, sy, sr in standing:
            if (np.hypot(xs - sx, ys - sy) < sr).any():
                return False
        return clear_of_trails(xs, ys)

    out = []
    counts = {}
    paved = []
    mine = np.zeros((rows, cols), bool)

    def add(t, bit, c, rot, scale):
        out.append([prop_types.index(t), int(round(c[0])), int(round(c[1])),
                    int(round(scale)), int(round(rot)) % 360, bit])
        key = "%s %d" % (t, bit)
        counts[key] = counts.get(key, 0) + 1

    def piece(t, bit, c, rot, half, scale, pieces):
        """A piece on a square at c (px) if nothing stands there (its footprint clear of
        the props standing round) nor another piece (their larger half apart)"""
        hx, hy = (q * scale_k * scale / 100 for q in half)
        reach = max(hx, hy)
        for px, py, pr in pieces:
            if math.hypot(c[0] - px, c[1] - py) < reach + pr:
                return False
        r = math.radians(rot)
        for sx, sy, sr in standing:
            # (in the piece's frame, as footprint_cells: the map's y down)
            ox, wy = sx - c[0], -(sy - c[1])
            lx = math.cos(r) * ox + math.sin(r) * wy
            ly = -math.sin(r) * ox + math.cos(r) * wy
            if math.hypot(max(0.0, abs(lx) - hx), max(0.0, abs(ly) - hy)) < sr:
                return False
        pieces.append((c[0], c[1], reach))
        add(t, bit, c, rot, scale)
        return True

    # The site's lot: the lots round it, each paved if free, its pieces on it
    home = (np.floor(site / lot) + 0.5) * lot
    for (di, dj), (bit, scale), kind in SQUARES:
        c = home + np.array([di, dj], float) * lot
        half = PAVING_HALF * scale_k * PAVING_SCALE / 100
        if not ground_free(c, 0, half, half, SITE_KEEP[0]):
            print("urban tour: no room for the %s square at %d, %d" % (kind, *c))
            continue
        jj, ii = footprint(c[0], c[1], 0, half, half, 0)
        mine[jj, ii] = True
        paved.append(c)
        add("tourplace", PAVING, c, 0, PAVING_SCALE)
        # (the middle piece's front toward the site, square to the streets)
        to_site = arch - c
        rot = facing(*to_site)
        rot = round(rot / 90) * 90 % 360
        pieces = []
        if kind == "bus":
            # (along the street between it and the site's lot (along x), its nose
            # toward the road)
            rot = 0 if to_site[0] >= 0 else 180
        piece("tourplace", bit, c, rot, CENTRE_HALF[bit], scale, pieces)
        for dx, dy in BENCHES.get(kind, []):
            piece("streetprop", BENCH, c + (dx, dy), facing(-dx, -dy), BENCH_HALF,
                  BENCH_SCALE, pieces)
        if kind == "cafe":
            for k, (dx, dy) in enumerate(CAFE_TABLES):
                piece("tourprop", TABLE_RED if k % 2 == 0 else TABLE_GREEN, c + (dx, dy),
                      rng.uniform(0, 360), TABLE_HALF, rng.uniform(*TABLE_SCALE), pieces)
        for (dx, dy), along in LIGHTS.get(kind, []):
            piece("tourprop", LIGHTS_BIT, c + (dx, dy), 0 if along == "x" else 90,
                  LIGHTS_HALF, LIGHTS_SCALE, pieces)
        for dx, dy in BOARDS.get(kind, []):
            p = c + (dx, dy)
            piece("tourprop", BOARD, p, facing(*(arch - p)), BOARD_HALF, BOARD_SCALE,
                  pieces)

    # The information boards by the site, on free ground off the streets and the other
    # boards (a board's first free spot)
    boards = []
    for spots in SITE_BOARDS:
        for dx, dy in spots:
            p = arch + (dx, dy)
            rot = facing(-dx, -dy)
            hx, hy = (q * scale_k * BOARD_SCALE / 100 for q in BOARD_HALF)
            if all(math.hypot(*(p - b)) > 30 for b in boards) and \
                    ground_free(p, rot, hx + 2, hy + 2, SITE_KEEP[1]):
                add("tourprop", BOARD, p, rot, BOARD_SCALE)
                boards.append(p)
                break
        else:
            print("urban tour: no room for a board by the site")

    # (the plants and small things under the squares removed)
    kept = [q for q in props if not (q[0] in cleared and mine[at(q[1], q[2])])]
    relief = [fin["h"][footprint(c[0], c[1], 0, 44, 44, 0)] for c in paved]
    print("urban tour: squares %s, relief %s px; %d plants removed; %s" % (
        ", ".join("(%d, %d)" % tuple(c) for c in paved),
        ", ".join("%.1f..%.1f" % (r.min(), r.max()) for r in relief),
        len(props) - len(kept), ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out


#: The squares' lights washing their paving warm at night (the island's glow map, a box
#: of their own): per string of lights, splashes along it (model units off its middle,
#: along its x: its posts at +-10); the bandstand's lantern and bulbs, the fountain's
#: pool lights, the clock tower's fanlight; (sRGB color, strength before the exposure,
#: spread in cells) each; the box `SQUARE_PAD` cells round them
BULB_WARM = (255, 196, 110)
STRING_SPLASHES = [(-8, 0.8, 1.5), (0, 0.9, 1.6), (8, 0.8, 1.5)]
CENTRE_LIGHTS = {BANDSTAND: ((255, 190, 100), 1.3, 2.6),
                 FOUNTAIN: ((150, 220, 255), 0.7, 2.0),
                 CLOCK: ((255, 210, 140), 0.6, 1.8)}
SQUARE_PAD = 4


def square_light(props, prop_types, cell, scale_k, exposure, strongest):
    """The light the squares' strings of lights, bandstand, fountain and clock tower
    cast on their paving (linear RGB, a pixel per cell, as island1_map.py's glow maps)
    and its box (cells: x, y, width, height); (None, None) without a string of lights.
    `scale_k`: the props drawn this much bigger; `exposure`, `strongest`: the glow
    maps' (light = strongest * (1 - exp(-sum * exposure)))"""
    strings = prop_types.index("tourprop")
    places = prop_types.index("tourplace")
    spots = []
    for p in props:
        if p[0] == strings and len(p) > 5 and p[5] == LIGHTS_BIT:
            r = math.radians(p[4])
            k = scale_k * p[3] / 100
            for mx, power, spread in STRING_SPLASHES:
                # (the model's +x on the map: (cos, -sin))
                spots.append((p[1] + math.cos(r) * mx * k, p[2] - math.sin(r) * mx * k,
                              BULB_WARM, power, spread))
        elif p[0] == places and len(p) > 5 and p[5] in CENTRE_LIGHTS:
            spots.append((p[1], p[2], *CENTRE_LIGHTS[p[5]]))
    if not any(c == BULB_WARM for _, _, c, _, _ in spots):
        return None, None
    return splash_light(spots, cell, exposure, strongest, SQUARE_PAD)
