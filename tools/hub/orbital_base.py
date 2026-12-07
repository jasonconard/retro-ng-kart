"""
Station orbitale (« Station orbitale », a race held in orbit: its circuit runs through a
space station's corridors, not on the island) dressed round its site so its launch
base reads as a whole space centre on arriving: at the end of the desert road east of
the alien crater, round the launch base race_buildings.py set by the site (a control
building under its dome, a dish, a small rocket by its gantry: left as it is).

The pieces, at (x east, y south) px from the site, in the desert round it:

- the heavy launch pad (`orbitpad` 1, a landmark seen from afar) east of the launch
  base: a concrete pad raised on its plinth, its flame trench, a tall three-stage rocket
  and its two boosters on their launch mount, a red lattice service tower beside it,
  its swing arms reaching the rocket, a hammerhead crane and a lightning mast on top,
  red lights blinking on its top at night;
- the control centre (`orbitpad` 2) north-east of the site, its front toward it: a long
  white building, its glazed front lit by its screens (blue, green, amber), an upper
  floor, a radome, a mast and its blinking light;
- the propellant tanks (`orbitpad` 4: two spheres on their legs, their pipes) by the
  pad, the bunker (`orbitpad` 8: a blockhouse under its sand berms, its viewing slit
  lit) between the site and the pad, its slit toward the pad;
- the dish antennas (`orbitdish`, their heads turning slowly round, day and night:
  hub-props.ts SPINNING) in an array south-west of the site, across the road from the
  base;
- the beacons (`orbitpad` 16: a mast, its red light blinking at night) round the pad and
  along the road arriving at the site;
- the pad's low wire fence (`orbitpad` 32: sections 16 long laid end to end, steel
  posts, rails and crossed strands, a red and white band) round the pad and its beacons,
  a square FENCE px out from its centre, turned with it, an opening (FENCE_GATE sections
  left out) in the side toward the nearest road; a section left out where it would
  stand on a road, a trail or another piece;
- a service trail (a dirt trail, trails.py's style) from the nearest road, away from the
  site's arch, straight in through the fence's opening to the pad's front edge; the
  plants and small things along it removed; appended last to the trails (none if its
  way is blocked or too steep).

No relief changed (the big pieces are laid where the desert is gentle: their
footings level what is left, footings.py). Nothing on a road, a trail nor the props
already there (the launch base: its footprint kept round); the plants and small things
under the pieces removed.

island1_map.py's export calls dress_orbital after the other dressed sites (after
dress_rooftop, before the steps are softened and the footings laid): every other site,
road, trail and prop is laid before and stays where it was; its own random numbers
(SEED + 2044; the fence and the service trail use none).
"""

import math

import numpy as np
from scipy import ndimage
from scipy.sparse.csgraph import dijkstra

from landmarks_country import free_full
from race_buildings import FOOTPRINTS as RACE_FOOTPRINTS
from trails import TRAIL_HALF, _graph, _resample, _smooth

#: The dressing's reach round the site (px): nothing changed beyond it
REACH = 800
#: px kept from a road's centre (a piece's edge): the big pieces, the small ones; from
#: the site (its arch and light): the big pieces, the small ones; from a trail
ROAD_KEEP = (80, 40)
SITE_KEEP = (130, 70)
TRAIL_KEEP = 34
#: px kept round the props already there (not plants): the buildings' footprints, the
#: others' spots
KEEP_AROUND = (24, 10)
#: px: a big piece's ground spanning more than this under its footprint (a ridge, a
#: gully) is not taken (the footings level the rest)
SLOPE_MAX = 34
#: The search round a piece's aim: rings of this step (px) out to this far
SEARCH = (12, 120)
#: The big pieces: (their bit, offset off the site px, scale %, half extents (model
#: units: island.ts SOLID_VARIANTS), the way their front faces: toward the site, the
#: pad, or a fixed direction)
PAD = (1, (430, 90), 120, (30, 30), "site")
CONTROL = (2, (160, -230), 110, (26, 14), "site")
TANKS = [(4, (360, 300), 100, (16, 9), "pad"), (4, (520, -150), 95, (16, 9), "pad")]
BUNKER = (8, (250, 250), 100, (11, 8), "pad")
#: The dish antennas: offsets off the site (px), scale range %, their solid's radius
#: (model units)
DISHES = [(-150, 200), (-300, 250), (-40, 320), (-260, -230)]
DISH_SCALE = (105, 130)
DISH_HALF = (6, 6)
#: The beacons: round the pad (px out from its corners), beside the road arriving at
#: the site (px from the site along it, px aside), by the site (px off it); scale
PAD_BEACONS = 26
ROAD_BEACONS = ([150, 300, 450], 52)
SITE_BEACONS = [(-90, -90), (90, 110)]
BEACON_SCALE = 120
BEACON_HALF = (0.6, 0.6)
#: The pad's fence: its half side (px from the pad's centre), its sections' count a side
#: (stretched to fit), the sections left out in the middle of the side toward the road
FENCE = 100
FENCE_SECTIONS = 8
FENCE_GATE = 2
FENCE_HALF = (8.4, 0.4)
#: The service trail: its half width (px, trails.py TRAIL_HALF), its points this far
#: apart (px), its straight run out from the fence's opening (px), its end inside (px
#: from the pad's centre: its front edge), its road point at least this far from the
#: site (its arch)
SERVICE_HALF = TRAIL_HALF
SERVICE_STEP = 24
SERVICE_RUN = 48
SERVICE_END = 62
SERVICE_SITE = 150
#: The service trail's search window: cells beyond the site and the pad
SERVICE_WINDOW = 40
#: The props removed under the pieces (plants and small things)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fern", "cactus", "deadtree",
           "bones", "palm"}
#: orbitpad's variants
PAD_BIT, CONTROL_BIT, TANK_BIT, BUNKER_BIT, BEACON_BIT, FENCE_BIT = 1, 2, 4, 8, 16, 32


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


def dress_orbital(fin, props, prop_types, cell, site, roads, trails, footprint,
                  footprints, scale_k, seed):
    """Station orbitale's space centre round its site (map px): the launch pad, the
    control centre, the tanks, the bunker, the dishes, the beacons (see above). `roads`,
    `trails`: px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells under a
    footprint; `footprints`: the buildings' half extents (model units); `scale_k`: the
    props drawn this much bigger. Returns the props (the plants under its pieces and
    its service trail removed, its own added) and the service trail (px polyline, from
    the road to the pad; None if none)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    h = fin["h"]
    site = np.asarray(site, float)
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"] | \
        fin["sea"]
    road_px = fin["road_dist"] * cell
    footprints = {**footprints, **RACE_FOOTPRINTS}

    def at(x, y):
        return min(rows - 1, max(0, int(round(y / cell)))), \
            min(cols - 1, max(0, int(round(x / cell))))

    # --- What is there already: the buildings and the furniture (kept round), the
    # trails
    taken = np.zeros((rows, cols), bool)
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
        d = math.hypot(x - site[0], y - site[1])
        if d > REACH - max(hx, hy) or d < SITE_KEEP[not big] + max(hx, hy):
            return None
        jj, ii = footprint(x, y, rot, hx, hy, 2)
        if len(jj) == 0:
            j, i = at(x, y)
            jj, ii = np.array([j]), np.array([i])
        if taken[jj, ii].any() or hard[jj, ii].any() or \
                (road_px[jj, ii] < ROAD_KEEP[not big]).any():
            return None
        if big and np.ptp(h[jj, ii]) > SLOPE_MAX:
            return None
        return jj, ii

    def place(t, bit, aim, rot, half, scale, big=False, tries=search, face=None):
        """A piece at the first free spot round `aim` (its footprint taken then);
        `face(x, y)`: its rotation there (else `rot`)"""
        hx, hy = (q * scale_k * scale / 100 for q in half)
        for dx, dy in tries:
            x, y = aim[0] + dx, aim[1] + dy
            r = face(x, y) if face else rot
            cells = free(x, y, r, hx, hy, big)
            if cells is None:
                continue
            taken[cells] = True
            mine[cells] = True
            row = [prop_types.index(t), int(round(x)), int(round(y)), int(round(scale)),
                   int(round(r)) % 360]
            if bit:
                row.append(bit)
            out.append(row)
            key = "%s %d" % (t, bit)
            counts[key] = counts.get(key, 0) + 1
            return np.array([x, y])
        return None

    # The launch pad first, facing the site; the control centre facing the site; the
    # tanks and the bunker facing the pad
    bit, off, scale, half, _ = PAD
    pad = place("orbitpad", bit, site + off, 0, half, scale, big=True,
                face=lambda x, y: facing(site[0] - x, site[1] - y))
    if pad is None:
        print("orbital: no room for the launch pad")
        pad = site + off
    placed = [pad]
    for bit, off, scale, half, toward in [CONTROL] + TANKS + [BUNKER]:
        goal = site if toward == "site" else pad
        p = place("orbitpad", bit, site + off, 0, half, scale, big=True,
                  face=lambda x, y, g=goal: facing(g[0] - x, g[1] - y))
        if p is None:
            print("orbital: no room for orbitpad %d at %d, %d" % (bit, *off))
        else:
            placed.append(p)

    # The dish antennas (their heads turn: any rotation)
    lo, hi = DISH_SCALE
    for dx, dy in DISHES:
        place("orbitdish", 0, site + (dx, dy), rng.uniform(0, 360), DISH_HALF,
              rng.uniform(lo, hi), big=True, tries=search[:40])

    # The beacons: out from the pad's corners, beside the road arriving, by the site
    if pad is not None:
        _, _, scale, half, _ = PAD
        k = scale_k * scale / 100
        r = math.radians(facing(site[0] - pad[0], site[1] - pad[1]))
        for sx in (-1, 1):
            for sy in (-1, 1):
                lx, ly = sx * (half[0] * k + PAD_BEACONS), sy * (half[1] * k + PAD_BEACONS)
                # (model x, y turned, y up: map y down)
                x = pad[0] + math.cos(r) * lx - math.sin(r) * ly
                y = pad[1] - (math.sin(r) * lx + math.cos(r) * ly)
                place("orbitpad", BEACON_BIT, (x, y), 0, BEACON_HALF, BEACON_SCALE,
                      tries=search[:20])
    dists, aside = ROAD_BEACONS
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - site[0], pts[:, 1] - site[1])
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
                    place("orbitpad", BEACON_BIT, pts[k] + side * aside, 0, BEACON_HALF,
                          BEACON_SCALE, tries=search[:7])
    for dx, dy in SITE_BEACONS:
        place("orbitpad", BEACON_BIT, site + (dx, dy), 0, BEACON_HALF, BEACON_SCALE,
              tries=search[:13])

    # The service trail and the pad's fence, its opening toward the trail
    trail = None
    if pad is not None:
        trail, gate = _service_trail(pad, facing(site[0] - pad[0], site[1] - pad[1]),
                                     site, fin, taken, hard, h, cell)
        if trail is not None:
            _, _, scale, half, _ = PAD
            r = math.radians(facing(site[0] - pad[0], site[1] - pad[1]))
            side = FENCE * 2 / FENCE_SECTIONS
            f_scale = 100 * side / (16 * scale_k)
            skip = set(range((FENCE_SECTIONS - FENCE_GATE) // 2,
                             (FENCE_SECTIONS + FENCE_GATE) // 2))
            # (the trail's band kept: no section over it but in the opening)
            for (ux, uy), along in (((0, 1), False), ((0, -1), False), ((1, 0), True),
                                    ((-1, 0), True)):
                for m in range(FENCE_SECTIONS):
                    if (ux, uy) == gate and m in skip:
                        continue
                    t = -FENCE + (m + 0.5) * side
                    lx, ly = (ux * FENCE, t) if along else (t, uy * FENCE)
                    x = pad[0] + math.cos(r) * lx - math.sin(r) * ly
                    y = pad[1] - (math.sin(r) * lx + math.cos(r) * ly)
                    rot = math.degrees(r) + (90 if along else 0)
                    place("orbitpad", FENCE_BIT, (x, y), rot, FENCE_HALF, f_scale,
                          tries=[(0.0, 0.0)])
            pts = np.asarray(trail, float)
            X, Y = I * cell, J * cell
            band = _polyline_dist(pts, X, Y) < SERVICE_HALF + 4
            mine[j0:j1, i0:i1] |= band
        else:
            print("orbital: no way for the service trail, no fence")

    # (the plants and small things under the pieces removed)
    kept = [q for q in props if not (q[0] in cleared and mine[at(q[1], q[2])])]
    print("orbital: %s; %d plants removed; %s; service trail %s" % (
        ", ".join("(%d, %d)" % (p[0], p[1]) for p in placed),
        len(props) - len(kept), ", ".join("%s %d" % kv for kv in sorted(counts.items())),
        "%d px" % sum(math.hypot(b[0] - a[0], b[1] - a[1])
                      for a, b in zip(trail, trail[1:])) if trail else "none"))
    return kept + out, trail


def _service_trail(pad, rot, site, fin, taken, hard, h, cell):
    """The service trail (px polyline, from a road's centreline to the pad's front edge)
    through the fence's opening on one of its sides: trails.py's search (never steeper
    than its MAX_GRADE) from just outside the opening to the nearest road away from the
    site's arch, round the props, anything hard and the fence; the cheapest side's; and
    that side (model (ux, uy)). (None, None) when none is"""
    rows, cols = h.shape
    r = math.radians(rot)

    def to_map(lx, ly):
        return np.array([pad[0] + math.cos(r) * lx - math.sin(r) * ly,
                         pad[1] - (math.sin(r) * lx + math.cos(r) * ly)])

    # (the window round the site and the pad)
    lo = np.minimum(site, pad) / cell - SERVICE_WINDOW
    hi = np.maximum(site, pad) / cell + SERVICE_WINDOW
    j0, j1 = max(0, int(lo[1])), min(rows, int(hi[1]) + 1)
    i0, i1 = max(0, int(lo[0])), min(cols, int(hi[0]) + 1)
    J, I = np.mgrid[j0:j1, i0:i1]
    X, Y = I * cell, J * cell
    road = fin["road"][j0:j1, i0:i1] & ~fin["bridge"][j0:j1, i0:i1] & \
        (np.hypot(X - site[0], Y - site[1]) >= SERVICE_SITE)
    # (the fence's square and a little more kept clear: the way comes in square on)
    dx, dy = X - pad[0], Y - pad[1]
    lx = dx * math.cos(r) - dy * math.sin(r)
    ly = -(dx * math.sin(r) + dy * math.cos(r))
    fence = np.maximum(np.abs(lx), np.abs(ly)) <= FENCE + SERVICE_HALF
    blocked = ndimage.binary_dilation((taken | hard)[j0:j1, i0:i1],
                                      iterations=max(1, int(SERVICE_HALF // cell)))
    free = (~blocked & ~fence) | road
    graph = _graph(h[j0:j1, i0:i1], free, np.zeros(free.shape), cell)
    best = None
    for side in ((0, 1), (1, 0), (-1, 0), (0, -1)):
        out = to_map(side[0] * (FENCE + SERVICE_RUN), side[1] * (FENCE + SERVICE_RUN))
        sj, si = int(round(out[1] / cell)) - j0, int(round(out[0] / cell)) - i0
        if not (0 <= sj < free.shape[0] and 0 <= si < free.shape[1]) or not free[sj, si]:
            continue
        cost, pred = dijkstra(graph, directed=False, indices=sj * free.shape[1] + si,
                              return_predecessors=True)
        cost = cost.reshape(free.shape)
        reached = road & np.isfinite(cost)
        if not reached.any():
            continue
        node = int(np.argmin(np.where(reached, cost, np.inf)))
        total = cost.flat[node]
        if best is not None and total >= best[0]:
            continue
        cells = []
        while node >= 0:
            cells.append((node % free.shape[1] + i0, node // free.shape[1] + j0))
            node = pred[node]
        best = (total, side, np.array(cells, float), out)
    if best is None:
        return None, None
    _, side, path, out = best
    # (from the road's centreline, smoothed, then straight in through the opening)
    rj, ri = int(path[0, 1]), int(path[0, 0])
    path = np.vstack([[fin["road_x"][rj, ri], fin["road_y"][rj, ri]], path])
    path = _resample(_smooth(_resample(path, 0.5), free_full(free, j0, i0, rows, cols)),
                     0.5)
    gate = to_map(side[0] * FENCE, side[1] * FENCE)
    end = to_map(side[0] * SERVICE_END, side[1] * SERVICE_END)
    path = _resample(np.vstack([path, gate / cell, end / cell]), SERVICE_STEP / cell)
    return [[int(round(x * cell)), int(round(y * cell))] for x, y in path], side
