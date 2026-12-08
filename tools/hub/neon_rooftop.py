"""
Toit Néon (« Toit-terrasse · Néons », an arena laid into the island east of here,
raised on its building: circuits.py `roof`; a car park on a city rooftop at night, src/app/engine/world/props/rooftop.ts: concrete parapets lined
with pink and cyan neon tubes, parked cars, AC units and vents, lamp posts, a stairwell
and its EXIT sign, a water tower, antennas, neon signs, the city's skyscrapers round
it) dressed at its site so it reads as its arena on arriving: on the north-east edge
of Retro City, where the road to the sakura hills leaves the city's grid.

The pieces, at (x east, y south) px from the site, in the city's empty lots round it
(the site's clearing, its lots left as parks: city_streets.py paints their streets);
its arch on the road beside it (`arch`: the road's meanders drew it ~100 px away from
the site, island1_map.py SITES_ON_ROAD), kept clear as the site and the lamps and the
signs round it:

- the arena's tower (`rooftower` 1, a landmark seen from afar) in the lot north of the
  site, its front toward it: a dark concrete shaft, neon strips up its corners lit at
  night, a fire escape zigzagging up its east side, and on its roof the arena: a car
  park ringed by a parapet and its neon tube, parked cars, lamp posts, a water tower
  with its neon ring, the stairwell's EXIT sign, an antenna, a big « TOIT NEON » sign;
- two lower blocks (`rooftower` 2: a fire escape, a vertical HOTEL sign, a water tower
  and AC units on their roof) in the lots west of the site, their fronts toward it;
- in front of the tower and along the road: parked cars (`roofprop` 2, 4) in a row, a
  concrete barrier with its neon tube (`roofprop` 8) along it, neon lamp posts
  (`roofprop` 32) by the site and the cars, neon signs on their legs (`roofprop` 1)
  round the site's arch and beside the road leaving it, AC units (`roofprop` 16) by the
  buildings' back walls.

No relief changed (the city's ground is flat there: the big pieces' footings level
what is left, footings.py). Nothing on a road, a trail, the city's streets (the street
decal's painted cells: city_streets.py) nor the props already there (buildings and
furniture: a piece finds room round them, its place searched round its aim, or is left
out); the plants and small things under the pieces removed.

island1_map.py's export calls dress_rooftop after the other dressed sites (after
dress_tina, before the steps are softened and the footings laid): every other site,
road, trail and prop is laid before and stays where it was; its own random numbers
(SEED + 2043).
"""

import math

import numpy as np

#: The dressing's reach round the site (px): nothing changed beyond it
REACH = 700
#: px kept from a road's centre (a piece's edge): the big pieces, the small ones; from
#: the site (its arch and light): the big pieces, the small ones; from a trail
ROAD_KEEP = (72, 44)
SITE_KEEP = (110, 76)
TRAIL_KEEP = 30
#: px kept round the props already there (not plants): the buildings' footprints, the
#: others' spots
KEEP_AROUND = (8, 10)
#: The street decal's texels counted as painted (alpha at least)
STREET_ALPHA = 8
#: The big pieces: (offset off the site px, the way their front faces, scale %);
#: their half extents (model units: island.ts SOLID_VARIANTS)
TOWER = ((-26, -172), (0, 1), 116)
BLOCKS = [((-176, -22), (1, 0), 100), ((-176, -172), (0, 1), 94)]
TOWER_HALF = (25, 22)
BLOCK_HALF = (24.5, 16)
#: The search round a piece's aim: rings of this step (px) out to this far
SEARCH = (8, 64)
#: The cars' row: its start off the site (px), its direction, the cars' spacing along it
#: (px), their count, scale range %; the barrier behind them (px back, scale)
CARS = ((40, -112), (0.45, -0.89), 26, 5, (100, 112))
CAR_HALF = (5.5, 2.6)
BARRIER = (24, 110)
BARRIER_HALF = (6, 1)
#: The lamp posts: by the site (px off it), along the cars' row (every so many cars,
#: px aside), scale
SITE_LAMPS = [(-95, -60), (95, -95), (-80, 95)]
ROW_LAMPS = (2, 28)
LAMP_SCALE = 120
#: The neon signs: round the site (px off it), beside the road leaving it (px from the
#: site along each way, px aside), scale
SITE_SIGNS = [(-120, 40), (110, 60), (-60, 120)]
ROAD_SIGNS = ([230, 420], 70)
SIGN_SCALE = 120
SIGN_HALF = (6.5, 0.8)
#: The AC units: behind the buildings (px off their back wall), scale
AC_BACK = 16
AC_SCALE = 115
AC_HALF = (4, 3)
#: The props removed under the pieces (plants and small things)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fern", "woodland"}
#: rooftower's and roofprop's variants
TOWER_BIT, BLOCK_BIT = 1, 2
SIGN, CAR_PINK, CAR_TEAL, BARRIER_BIT, AC, LAMP = 1, 2, 4, 8, 16, 32


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _polyline_dist(pts, X, Y):
    """The distance (px) from each (X, Y) px to the polyline"""
    pts = np.asarray(pts, float)
    best = np.full(np.shape(X), np.inf)
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        d = b - a
        t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1]))
    return best


def _search(step, reach):
    """The offsets tried round an aim (px): itself, then rings outward"""
    out = [(0.0, 0.0)]
    for r in np.arange(step, reach + 1, step):
        n = max(6, int(2 * math.pi * r / step))
        out += [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n))
                for k in range(n)]
    return out


def street_mask(decals, shape, cell):
    """The cells under the city's painted streets (the street decals' texels at least
    STREET_ALPHA opaque): [(RGBA image, x px, y px, side px)]"""
    rows, cols = shape
    mask = np.zeros(shape, bool)
    for img, x0, y0, size in decals:
        a = np.asarray(img)[:, :, 3]
        n = a.shape[0]
        j0, j1 = max(0, int(y0 // cell)), min(rows, int((y0 + size) // cell) + 1)
        i0, i1 = max(0, int(x0 // cell)), min(cols, int((x0 + size) // cell) + 1)
        J, I = np.mgrid[j0:j1, i0:i1]
        u = ((I * cell - x0) / size * n).astype(int)
        v = ((J * cell - y0) / size * n).astype(int)
        ok = (u >= 0) & (u < n) & (v >= 0) & (v < n)
        hit = np.zeros(J.shape, bool)
        hit[ok] = a[v[ok], u[ok]] >= STREET_ALPHA
        mask[j0:j1, i0:i1] |= hit
    return mask


def dress_rooftop(fin, props, prop_types, cell, site, roads, trails, footprint,
                  footprints, scale_k, seed, arch=None):
    """Toit Néon's tower and its neon block at its site (map px): the tower, the blocks,
    the cars, the barrier, the lamps, the signs, the AC units (see above). `roads`,
    `trails`: px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a
    footprint; `footprints`: the buildings' half extents (model units); `scale_k`: the
    props drawn this much bigger; `arch`: the site's arch (map px; default the site).
    Returns the props (the plants under its pieces removed, its own added)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    site = np.asarray(site, float)
    arch = site if arch is None else np.asarray(arch, float)
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    if "roof_walls" in fin:
        # (its arena's ramp's walls, circuits.py ROOF_RAMP_WALL)
        hard = hard | fin["roof_walls"]
    road_px = fin["road_dist"] * cell

    def at(x, y):
        return min(rows - 1, max(0, int(round(y / cell)))), \
            min(cols - 1, max(0, int(round(x / cell))))

    # --- What is there already: the buildings and the furniture (kept round), the
    # city's streets, the trails
    taken = street_mask(fin.get("street_decals", []), (rows, cols), cell)
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    for p in props:
        if p[0] in cleared or abs(p[1] - site[0]) > REACH + 200 or \
                abs(p[2] - site[1]) > REACH + 200:
            continue
        kind = prop_types[p[0]]
        if kind in footprints:
            hx, hy = (q * scale_k * p[3] / 100 for q in footprints[kind])
            jj, ii = footprint(p[1], p[2], p[4], hx, hy, KEEP_AROUND[0])
        else:
            jj, ii = footprint(p[1], p[2], 0, KEEP_AROUND[1], KEEP_AROUND[1], 0)
        taken[jj, ii] = True
    i0, i1 = max(0, int((site[0] - REACH) // cell)), min(cols, int((site[0] + REACH) // cell) + 1)
    j0, j1 = max(0, int((site[1] - REACH) // cell)), min(rows, int((site[1] + REACH) // cell) + 1)
    J, I = np.mgrid[j0:j1, i0:i1]
    trail_px = np.full(J.shape, np.inf)
    for t in trails:
        pts = np.asarray(t, float)
        if np.min(np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])) < REACH + 400:
            trail_px = np.minimum(trail_px, _polyline_dist(pts, I * cell, J * cell))
    taken[j0:j1, i0:i1] |= trail_px < TRAIL_KEEP
    mine = np.zeros_like(hard)
    out = []
    counts = {}
    search = _search(*SEARCH)

    def free(x, y, rot, hx, hy, big):
        if math.hypot(x - site[0], y - site[1]) > REACH - max(hx, hy) or \
                min(math.hypot(x - site[0], y - site[1]), math.hypot(x - arch[0], y - arch[1])) < \
                SITE_KEEP[not big] + max(hx, hy):
            return None
        jj, ii = footprint(x, y, rot, hx, hy, 2)
        if len(jj) == 0:
            j, i = at(x, y)
            jj, ii = np.array([j]), np.array([i])
        if taken[jj, ii].any() or hard[jj, ii].any() or \
                (road_px[jj, ii] < ROAD_KEEP[not big]).any():
            return None
        return jj, ii

    def place(t, bit, aim, rot, half, scale, big=False, tries=search):
        """A piece at the first free spot round `aim` (its footprint taken then)"""
        hx, hy = (q * scale_k * scale / 100 for q in half)
        for dx, dy in tries:
            x, y = aim[0] + dx, aim[1] + dy
            cells = free(x, y, rot, hx, hy, big)
            if cells is None:
                continue
            taken[cells] = True
            mine[cells] = True
            out.append([prop_types.index(t), int(round(x)), int(round(y)),
                        int(round(scale)), int(round(rot)) % 360, bit])
            key = "%s %d" % (t, bit)
            counts[key] = counts.get(key, 0) + 1
            return np.array([x, y])
        return None

    # The tower and the blocks, their fronts toward the site
    placed = []
    for (off, front, scale), bit, half in [(TOWER, TOWER_BIT, TOWER_HALF)] + \
            [(b, BLOCK_BIT, BLOCK_HALF) for b in BLOCKS]:
        rot = facing(*front)
        p = place("rooftower", bit, site + off, rot, half, scale, big=True)
        if p is None:
            print("rooftop: no room for %s at %d, %d" % (
                "the tower" if bit == TOWER_BIT else "a block", *off))
            continue
        placed.append((p, np.array(front, float), half, scale))

    # The AC units behind them, against their back wall
    for p, f, half, scale in placed:
        back = p - f * (half[1] * scale_k * scale / 100 + AC_BACK)
        side = np.array([-f[1], f[0]])
        for s in (-0.5, 0.5):
            place("roofprop", AC, back + side * s * half[0] * scale_k * scale / 100,
                  facing(*-f) + 90 * rng.integers(2), AC_HALF, AC_SCALE,
                  tries=search[:12])

    # The cars' row, nose out, a barrier behind it, lamps along it
    start, u, spacing, n, (s_lo, s_hi) = CARS
    u = np.array(u) / math.hypot(*u)
    nrm = np.array([u[1], -u[0]])
    first = site + start
    for k in range(n):
        c = first + u * spacing * k
        bit = CAR_PINK if rng.uniform() < 0.5 else CAR_TEAL
        # (the car along x, across the row: nose in or out)
        place("roofprop", bit, c, facing(*u) + 180 * rng.integers(2), CAR_HALF,
              rng.uniform(s_lo, s_hi), tries=search[:7])
        if k % ROW_LAMPS[0] == 1:
            place("roofprop", LAMP, c - nrm * ROW_LAMPS[1], 0, (0.6, 0.6), LAMP_SCALE,
                  tries=search[:7])
    bgap, bscale = BARRIER
    blen = 2 * BARRIER_HALF[0] * scale_k * bscale / 100
    for k in range(int(spacing * (n - 1) / blen) + 1):
        place("roofprop", BARRIER_BIT, first - nrm * bgap + u * blen * (k + 0.5),
              facing(*nrm), BARRIER_HALF, bscale, tries=search[:7])

    # The lamps and the signs round the arch; the signs beside the road leaving it
    for dx, dy in SITE_LAMPS:
        place("roofprop", LAMP, arch + (dx, dy), 0, (0.6, 0.6), LAMP_SCALE,
              tries=search[:13])
    for dx, dy in SITE_SIGNS:
        place("roofprop", SIGN, arch + (dx, dy), facing(-dx, -dy), SIGN_HALF,
              SIGN_SCALE, tries=search[:13])
    dists, aside = ROAD_SIGNS
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - arch[0], pts[:, 1] - arch[1])
        if d.min() > 120:
            continue
        k0 = int(np.argmin(d))
        for way in (-1, 1):
            # (along the road from its point nearest the site, each way)
            k, run = k0, 0.0
            for dist in dists:
                while 0 <= k + way < len(pts) and run < dist:
                    run += math.hypot(*(pts[k + way] - pts[k]))
                    k += way
                if run < dist:
                    break
                tdir = pts[min(len(pts) - 1, k + 1)] - pts[max(0, k - 1)]
                tdir /= math.hypot(*tdir)
                for s in (-1, 1):
                    side = np.array([-tdir[1], tdir[0]]) * s
                    if place("roofprop", SIGN, pts[k] + side * aside, facing(*-side),
                             SIGN_HALF, SIGN_SCALE, tries=search[:7]) is not None:
                        break

    # (the plants and small things under the pieces removed)
    kept = [q for q in props if not (q[0] in cleared and mine[at(q[1], q[2])])]
    print("rooftop: %s; %d plants removed; %s" % (
        ", ".join("(%d, %d)" % (p[0], p[1]) for p, *_ in placed),
        len(props) - len(kept), ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return kept + out


#: The tower's neon washing the ground round its foot at night (the island's glow map,
#: a box of its own): the splashes (model units in the tower's frame, its front +y:
#: x, y, sRGB color, strength before the exposure, spread in cells): pink at its front
#: (the lobby's canopy and its front corners' strips), cyan at its back corners; the
#: box's half size (cells)
NEON_PINK = (255, 63, 168)
NEON_CYAN = (40, 224, 255)
NEON_SPLASHES = [(0, 30, NEON_PINK, 1.3, 2.6), (-27, 24, NEON_PINK, 0.9, 2.2),
                 (27, 24, NEON_PINK, 0.9, 2.2), (-27, -24, NEON_CYAN, 0.9, 2.2),
                 (27, -24, NEON_CYAN, 0.9, 2.2)]
NEON_BOX = 12


def tower_light(props, prop_types, cell, scale_k, exposure, strongest):
    """The light the tower's neon casts round its foot (linear RGB, a pixel per cell,
    as island1_map.py's glow maps) and its box (cells: x, y, width, height); (None,
    None) without the tower. `scale_k`: the props drawn this much bigger; `exposure`,
    `strongest`: the glow maps' (light = strongest * (1 - exp(-sum * exposure)))"""
    kind = prop_types.index("rooftower")
    tower = next((p for p in props if p[0] == kind and len(p) > 5 and p[5] == TOWER_BIT),
                 None)
    if tower is None:
        return None, None
    ci, cj = int(round(tower[1] / cell)), int(round(tower[2] / cell))
    k = scale_k * tower[3] / 100
    r = math.radians(tower[4])
    c, s = math.cos(r), math.sin(r)
    n = 2 * NEON_BOX + 1
    jj, ii = np.mgrid[0:n, 0:n] - NEON_BOX
    total = np.zeros((n, n, 3))
    for mx, my, color, power, spread in NEON_SPLASHES:
        # (the splash's centre on the map, in cells from the tower's)
        dx = (mx * c - my * s) * k + tower[1] - ci * cell
        dy = -(mx * s + my * c) * k + tower[2] - cj * cell
        d2 = (ii - dx / cell) ** 2 + (jj - dy / cell) ** 2
        splash = np.exp(-d2 / (2 * spread ** 2)) * power
        total += splash[..., None] * (np.array(color, float) / 255) ** 2.2
    light = strongest * (1 - np.exp(-total * exposure))
    return light, (ci - NEON_BOX, cj - NEON_BOX, n, n)


def splash_light(spots, cell, exposure, strongest, pad):
    """The light a few lamps cast round them (linear RGB, a pixel per cell, as
    island1_map.py's glow maps) and its box (cells: x, y, width, height), the box round
    them all `pad` cells wider; (None, None) without a spot. `spots`: (x, y px, sRGB
    color, strength before the exposure, spread in cells) each; `exposure`,
    `strongest`: the glow maps' (light = strongest * (1 - exp(-sum * exposure)))"""
    if not spots:
        return None, None
    xs = [s[0] / cell for s in spots]
    ys = [s[1] / cell for s in spots]
    i0, j0 = int(math.floor(min(xs))) - pad, int(math.floor(min(ys))) - pad
    w = int(math.ceil(max(xs))) + pad - i0 + 1
    h = int(math.ceil(max(ys))) + pad - j0 + 1
    jj, ii = np.mgrid[0:h, 0:w]
    total = np.zeros((h, w, 3))
    for (x, y, color, power, spread), sx, sy in zip(spots, xs, ys):
        d2 = (ii + i0 - sx) ** 2 + (jj + j0 - sy) ** 2
        splash = np.exp(-d2 / (2 * spread ** 2)) * power
        total += splash[..., None] * (np.array(color, float) / 255) ** 2.2
    light = strongest * (1 - np.exp(-total * exposure))
    return light, (i0, j0, w, h)


#: The immense tower's (`roofspire`, circuits.py ROOF_SPIRE) neon washing the ground
#: round its foot at night (the island's glow map, a box of its own): its faces' half
#: side (model units: the façades', ROOF_SHELL), the splashes along each face (px
#: out of it, spacing along it px, strength before the exposure, spread in cells), its
#: corners' (strength, spread: their strips, pink and cyan in turn as hub-props.ts
#: roofSpireParts), its main door's (`roofspire` 2: px out in front of it, strength,
#: spread; its pink canopy and lit doorway); the box's margin (cells)
SPIRE_HALF = 239.3
SPIRE_ALONG = (36, 80, 0.5, 2.0)
SPIRE_CORNER = (1.0, 2.4)
SPIRE_DOOR = (30, 1.6, 2.6)
SPIRE_PAD = 8


def spire_light(props, prop_types, cell, scale_k, exposure, strongest):
    """The light the immense tower's neon casts round its foot (linear RGB, a pixel per
    cell, as island1_map.py's glow maps) and its box (cells: x, y, width, height);
    (None, None) without it: cyan and pink in turn along its faces, its corners' strips
    in their colour, its main door's pink canopy brightest. `scale_k`: the props drawn
    this much bigger; `exposure`, `strongest`: the glow maps'"""
    if "roofspire" not in prop_types:
        return None, None
    kind = prop_types.index("roofspire")
    body = next((p for p in props if p[0] == kind and len(p) > 5 and p[5] == 1), None)
    if body is None:
        return None, None
    half = SPIRE_HALF * body[3] / 100 * scale_k
    out, step, power, spread = SPIRE_ALONG
    spots = []
    # (each face: its outward way and its way along, on the map; y south)
    for f, (nx, ny) in enumerate([(0, 1), (1, 0), (0, -1), (-1, 0)]):
        ax, ay = -ny, nx
        n = int(2 * half // step)
        for s in range(n + 1):
            u = -half + (s + 0.5) * (2 * half / (n + 1))
            spots.append((body[1] + nx * (half + out) + ax * u,
                          body[2] + ny * (half + out) + ay * u,
                          NEON_CYAN if (s + f) % 2 else NEON_PINK, power, spread))
    for c, (sx, sy) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
        spots.append((body[1] + sx * (half + out), body[2] + sy * (half + out),
                      NEON_CYAN if c % 2 else NEON_PINK, *SPIRE_CORNER))
    for p in props:
        if p[0] == kind and len(p) > 5 and p[5] == 2:
            r = math.radians(p[4])
            ahead, dpower, dspread = SPIRE_DOOR
            # (the model's front, +y, on the map: (-sin, -cos))
            spots.append((p[1] - math.sin(r) * ahead, p[2] - math.cos(r) * ahead,
                          NEON_PINK, dpower, dspread))
    return splash_light(spots, cell, exposure, strongest, SPIRE_PAD)
