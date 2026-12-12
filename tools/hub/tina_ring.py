"""
Circuit Tina (« Grand circuit · Tribunes », tools/circuit_specs.py: a classic racetrack,
red and white kerbs, flags and tyre walls, walled stands), its track laid into the
island (circuits.py, `built`: flat, in the meadow north-west of its former site, the
crossroads where the roads from the village, Retro City and the Soirée de Gala meet),
dressed as a racing venue: its pieces along its start straight, and at the crossroads
a few signs of the circuit nearby.

Along the start straight (its south side, heading west; `n` its outward normal, `d`
the driving direction, offsets in px from the start line):

- the covered grandstand (`tinastand` 1, a landmark seen from afar) outside the
  straight, past the start line, its seats and crowd toward the track;
- the pit building (`tinastand` 4: garages lit at night, the race control's glass room)
  in the infield facing the straight, the podium (`tinaprop` 32) beside it;
- the timing tower (`tinastand` 2, a landmark: a white column, its position board lit
  at night, a chequered crown) in the infield by the start line;
- chequered flags (`tinaprop` 4) on both sides of the track short of the start line
  (the arch stands on it), billboards (`tinaprop` 16, their strip light lit at night)
  outside the straight facing it, beyond the grandstand and before the line;
- floodlight masts (`tinaprop` 8, lit at night) round the track, on its open side,
  turned toward it.

At the crossroads (the former site): chequered flags and tyre walls round it,
billboards along the roads leaving it (none on a road: ROAD_KEEP).

The circuit's own pieces (its walled stands as grandstands, its flags and tyre stacks:
circuits.py) are laid before; the venue's pieces find room round them and stay inside
the circuit's square (its flat ground), off its track and roads. The plants and small
things under the crossroads' pieces are removed (the farms' fields and fences, the
houses, made things and the other sites' pieces stay).

island1_map.py's export calls dress_tina after the other dressed sites (before the
footings): every other site, road, trail and prop is laid before and stays where it
was; its own random numbers (SEED + 2040).
"""

import math

import numpy as np
from scipy import ndimage

from neon_rooftop import splash_light

#: The crossroads' reach round the former site (px): nothing changed beyond it
REACH = 700
#: The grandstand: its scale, its gap from the track's edge (px), along the straight
#: past the start line (px)
STAND = (140, 14, 330)
#: The pits: along the straight past the start line (px), scale, gap from the track's
#: edge (px)
PITS = (170, 120, 18)
#: The timing tower: along the straight (px, before the line), its gap in from the
#: track's edge (px), scale; the podium: along (px), in (px), scale
TOWER = (-40, 40, 135)
PODIUM = (330, 60, 140)
#: The flags short of the start line: along (px, before it), their gap out of the
#: track (px), scale
FLAGS = (-90, 22, 120)
#: The billboards outside the straight: along (px), their gap out of the track (px),
#: scale
BOARDS = ([-200, -130, 520, 600, 680], 26, 130)
#: The floodlight masts: their gap out of the track (px), their count round it, scale;
#: the open room wanted round a mast (px from any part of the track's centreline: its
#: gap and the track's half, a little less)
LIGHTS = (70, 10, 125)
#: By the site: the flags (px off the site), the tyre walls (px off the site), the
#: billboards along the roads (px from the site along each road leaving it, px aside)
SITE_FLAGS = [(-120, 120), (130, -110), (-140, -110)]
SITE_TYRES = [(-175, 60), (95, 140)]
SITE_BOARDS = ([260, 520], 95)
SITE_SCALE = 120
#: px kept from the island's roads' centre (the props' foot), from the track's edge,
#: from the site (its arch and light), from a trail
ROAD_KEEP = 70
TRACK_KEEP = 8
SITE_KEEP = 110
TRAIL_KEEP = 30
#: The models' radius (model units) kept free round each, by kind (as the engine's
#: island.ts SOLID_VARIANTS)
RADIUS = {"stand": 38, "tower": 6, "pits": 30, "tyres": 6.3, "flag": 2, "light": 3,
          "board": 7.2, "podium": 7}
#: Their depth (model units: half, across their front)
DEPTH = {"stand": 13, "pits": 9}
#: Variant bits (the props' 6th number): tinastand's, tinaprop's
STAND_BIT, TOWER_BIT, PITS_BIT = 1, 2, 4
VARIANT = {"stand": ("tinastand", STAND_BIT), "tower": ("tinastand", TOWER_BIT),
           "pits": ("tinastand", PITS_BIT), "tyres": ("tinaprop", 2),
           "flag": ("tinaprop", 4), "light": ("tinaprop", 8), "board": ("tinaprop", 16),
           "podium": ("tinaprop", 32)}
#: The props removed under the crossroads' pieces (their plants and small things)
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "fern", "woodland"}
#: The props kept (made things, the farms' fields and fences, the other sites' pieces,
#: the circuit's own): the pieces find room round them (their radius, model units)
KEPT_RADIUS = 10
#: The big ones kept: their radius (model units; the circuit's walled stands laid as
#: grandstands)
KEPT_BIG = {"tinastand": 38}
#: The circuit's own small pieces (`tinaprop` bits: its tyre stacks, its flags) the
#: venue's pieces may be laid over (they are removed then), and the room round a piece
#: they are removed from (px)
SMALL_BITS = (2, 4)
SMALL_ROOM = 10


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


def _disc(x, y, r, cell, rows, cols):
    """The cells (j, i arrays) within r px of (x, y) px (at least the one under it)"""
    r = max(r, cell * 0.5)
    a0, a1 = max(0, int((x - r) // cell)), min(cols, int((x + r) // cell) + 2)
    b0, b1 = max(0, int((y - r) // cell)), min(rows, int((y + r) // cell) + 2)
    jj, ii = np.mgrid[b0:b1, a0:a1]
    inside = np.hypot(ii * cell - x, jj * cell - y) <= r
    return jj[inside], ii[inside]


def dress_tina(fin, props, prop_types, cell, site, track, track_half, start, trails,
               scale_k, seed):
    """Circuit Tina's venue along its track's start straight and its signs at its former
    site (map px): see above. `track`: its centreline (px, closed, in its driving
    order), `track_half` its road's half (px), `start` its start line (px); `trails`:
    px polylines; `scale_k`: the props drawn this much bigger. Returns the props (the
    plants under the crossroads' pieces removed, its own added)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    site = np.asarray(site, float)
    track = np.asarray(track, float)
    start = np.asarray(start, float)

    near_trails = [np.asarray(t, float) for t in trails
                   if np.min(np.hypot(np.asarray(t, float)[:, 0] - site[0],
                                      np.asarray(t, float)[:, 1] - site[1])) < REACH + 400]
    # (the island's roads' distance: the track's square holds its own, the track's)
    road_full = fin["road_dist"] * cell
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["sea"]
    square = fin["circuit"]
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    taken = np.zeros_like(hard)
    lo, hi = np.minimum(track.min(0), site) - 400, np.maximum(track.max(0), site) + 400
    big = {prop_types.index(t): r for t, r in KEPT_BIG.items() if t in prop_types}
    tinaprop = prop_types.index("tinaprop")

    def small(p):
        """One of the circuit's own flags and tyre stacks (in its square): the venue's
        pieces laid over them, they are removed"""
        if p[0] != tinaprop or len(p) < 6 or p[5] not in SMALL_BITS:
            return False
        i = min(cols - 1, max(0, int(round(p[1] / cell))))
        j = min(rows - 1, max(0, int(round(p[2] / cell))))
        return bool(square[j, i])

    for p in props:
        if p[0] not in cleared and lo[0] < p[1] < hi[0] and lo[1] < p[2] < hi[1] and \
                not small(p):
            r = big.get(p[0], KEPT_RADIUS) * scale_k * p[3] / 100
            jj, ii = _disc(p[1], p[2], r, cell, rows, cols)
            taken[jj, ii] = True
    out = []
    discs = []
    counts = {}
    covered = np.zeros_like(hard)

    def trail_near(x, y, r):
        return any(_polyline_dist(pts, x, y) < TRAIL_KEEP + r for pts in near_trails)

    def place(kind, x, y, scale, rot, venue=True):
        """A piece of `kind` at (x, y) if its disc is free (taken then): `venue`, in the
        track's square off its road; otherwise by the site, within its reach"""
        rad = RADIUS[kind] * scale_k * scale / 100
        i = min(cols - 1, max(0, int(round(x / cell))))
        j = min(rows - 1, max(0, int(round(y / cell))))
        jj, ii = _disc(x, y, rad, cell, rows, cols)
        # (a long piece: its box, its front (model +y) toward `rot`)
        outline = np.array([[x, y]])
        if kind in DEPTH:
            r = math.radians(rot)
            fy = np.array([-math.sin(r), -math.cos(r)])
            fx = np.array([-fy[1], fy[0]])
            depth = DEPTH[kind] * scale_k * scale / 100
            rel = np.stack([ii * cell - x, jj * cell - y], axis=1)
            inside = (np.abs(rel @ fx) <= rad + cell * 0.5) & \
                (np.abs(rel @ fy) <= depth + cell * 0.5)
            jj, ii = jj[inside], ii[inside]
            outline = np.array([[x, y] + fx * a * rad + fy * b * depth
                                for a in np.linspace(-1, 1, 9) for b in (-1, 1)])
            rad = 0
        if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
            return False
        if venue:
            near = min(float(_polyline_dist(track, px, py)) for px, py in outline)
            if not square[jj, ii].all() or near < track_half + TRACK_KEEP + rad * 0.6 or \
                    road_full[j, i] < track_half + TRACK_KEEP + rad * 0.6:
                return False
        else:
            dist = math.hypot(x - site[0], y - site[1])
            if dist > REACH - rad or dist < SITE_KEEP + rad * 0.5 or \
                    road_full[j, i] < ROAD_KEEP + rad * 0.6 or square[jj, ii].any():
                return False
        if trail_near(x, y, rad * 0.6):
            return False
        taken[jj, ii] = True
        if venue:
            covered[jj, ii] = True
        discs.append((x, y, rad, venue))
        t, bit = VARIANT[kind]
        out.append([prop_types.index(t), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360, bit])
        key = kind if venue else kind + " (crossroads)"
        counts[key] = counts.get(key, 0) + 1
        return True

    def place_near(kind, x, y, scale, rot, tries=10, spread=30, venue=True):
        for k in range(tries):
            ox, oy = (0, 0) if k == 0 else rng.uniform(-spread, spread, 2)
            if place(kind, x + ox, y + oy, scale, rot, venue):
                return True
        return False

    # --- The start straight: the driving direction at the start line, the outward
    # normal (away from the track's middle)
    k0 = int(np.argmin(np.hypot(track[:, 0] - start[0], track[:, 1] - start[1])))
    m = len(track)
    d = track[(k0 + 8) % m] - track[(k0 - 8) % m]
    d /= np.hypot(*d)
    n = np.array([-d[1], d[0]])
    if (start - track.mean(0)) @ n < 0:
        n = -n
    edge = track_half

    def at(along, out_):
        return start + d * along + n * out_

    # The grandstand outside the straight, toward the track (model y across)
    sscale, sgap, salong = STAND
    place_near("stand", *at(salong, edge + sgap + DEPTH["stand"] * scale_k * sscale / 100),
               sscale, facing(*-n), spread=20)
    # The pits in the infield, toward the straight; the podium; the tower
    palong, pscale, pgap = PITS
    place_near("pits", *at(palong, -(edge + pgap + DEPTH["pits"] * scale_k * pscale / 100)),
               pscale, facing(*n), spread=15)
    palong, pin, pscale = PODIUM
    place_near("podium", *at(palong, -(edge + pin)), pscale, facing(*n), spread=20)
    talong, tin, tscale = TOWER
    place_near("tower", *at(talong, -(edge + tin)), tscale, facing(*n), spread=15)
    # The flags short of the line, on both sides of the track
    falong, fgap, fscale = FLAGS
    for s in (-1, 1):
        place_near("flag", *at(falong + rng.uniform(-14, 14), s * (edge + fgap)), fscale,
                   facing(*(-s * n)), spread=10)
    # The billboards outside the straight, facing it
    balongs, bgap, bscale = BOARDS
    for balong in balongs:
        place_near("board", *at(balong, edge + bgap), bscale, facing(*-n), spread=12)
    # The floodlight masts round the track, on its open side, their lamps toward it
    lgap, ln, lscale = LIGHTS
    for k in range(ln):
        idx = (k0 + int((k + 0.5) / ln * m)) % m
        p = track[idx]
        t = track[(idx + 4) % m] - track[(idx - 4) % m]
        t /= np.hypot(*t)
        best = None
        for s in (-1, 1):
            q = p + np.array([-t[1], t[0]]) * s * (edge + lgap)
            room = float(_polyline_dist(track, q[0], q[1]))
            if best is None or room > best[0]:
                best = (room, q, s)
        room, q, s = best
        if room < edge + lgap - 10:
            continue
        place_near("light", *q, lscale, facing(*(p - q)), spread=20)

    # --- By the former site: flags, tyre walls, billboards along the roads leaving it
    for dx, dy in SITE_FLAGS:
        place_near("flag", *(site + (dx, dy)), SITE_SCALE, facing(dx, dy), spread=25,
                   venue=False)
    for dx, dy in SITE_TYRES:
        place_near("tyres", *(site + (dx, dy)), SITE_SCALE, facing(dx, dy), spread=25,
                   venue=False)
    dists, aside = SITE_BOARDS
    # (the ways the roads leave the site: the middles of the runs of directions on a
    # road at the first board's distance)
    hits = []
    for a in range(0, 360, 3):
        p = site + np.array([math.cos(math.radians(a)), math.sin(math.radians(a))]) * dists[0]
        hits.append(bool(fin["road"][int(round(p[1] / cell)), int(round(p[0] / cell))]))
    ways = []
    first = hits.index(False) if False in hits else 0
    run = []
    for k in range(1, len(hits) + 1):
        idx = (first + k) % len(hits)
        if hits[idx]:
            run.append(idx * 3 if idx * 3 >= first * 3 else idx * 3 + 360)
        elif run:
            ways.append(math.radians(sum(run) / len(run)))
            run = []
    for a in ways:
        u = np.array([math.cos(a), math.sin(a)])
        # (boards beside the road, facing it)
        for dist in dists:
            q = site + u * dist
            for s in (-1, 1):
                side = np.array([-u[1], u[0]]) * s
                b = q + side * aside
                if place_near("board", *b, SITE_SCALE, facing(*-side), tries=4,
                              spread=15, venue=False):
                    break

    # The plants and small things under the crossroads' pieces removed
    def under(x, y):
        return any(math.hypot(x - cx, y - cy) < r + 8 for cx, cy, r, v in discs if not v)

    removed = len(props)
    props = [p for p in props if not (p[0] in cleared and
                                      abs(p[1] - site[0]) < REACH + 50 and
                                      abs(p[2] - site[1]) < REACH + 50 and
                                      under(p[1], p[2]))]
    removed -= len(props)
    # (the circuit's flags and tyre stacks under the venue's pieces)
    reach = int(math.ceil(SMALL_ROOM / cell))
    under_venue = ndimage.binary_dilation(covered, iterations=reach) if reach else covered
    swept = len(props)
    props = [p for p in props if not (small(p) and under_venue[
        min(rows - 1, max(0, int(round(p[2] / cell)))),
        min(cols - 1, max(0, int(round(p[1] / cell))))])]
    swept -= len(props)
    print("tina: start (%d, %d), heading %.0f°; %d plants removed by the crossroads, %d "
          "of the circuit's flags and tyres under the venue; %s"
          % (start[0], start[1], math.degrees(math.atan2(d[1], d[0])), removed, swept,
             ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return props + out


#: The floodlights lighting the track at night (the island's glow map, a box of its own
#: round them all): per mast, pools of cold white light thrown toward the track (its
#: front), each (px at LIGHTS' scale, strength before the exposure, spread in cells):
#: a strong one at its foot of the track, a wider one across it (the stadium's banks
#: of lamps: hub-props.ts TINA_FLOOD); their color (sRGB); the box's margin round the
#: pools (cells)
FLOOD_POOLS = [(80, 1.2, 3.6), (190, 0.75, 5.2)]
FLOOD_TINT = (225, 236, 255)
FLOOD_PAD = 9
#: The anti-gravity sections' neon (hub antigravity-view.ts: cyan lines along both
#: edges of their road) washing the ground beside them at night: its color (sRGB),
#: px out of the road's edge, spacing along it (px), strength, spread (cells)
ZONE_TINT = (56, 232, 255)
ZONE_GLOW = (10, 40, 0.35, 1.6)


def zone_spots(zones):
    """The glow spots along the anti-gravity sections' edges (`zones`: their
    centrelines on the island, circuit_features.py), as splash_light's; in a
    section's own color (its `neon`), along its low edge alone when it lies on a
    rock wall (`wall`)"""
    out, step, power, spread = ZONE_GLOW
    spots = []
    for zone in zones:
        reach = zone["half"] + zone.get("curb", 0) + out
        tint = tuple(int(zone["neon"][k:k + 2], 16) for k in (1, 3, 5)) \
            if zone.get("neon") else ZONE_TINT
        pts = np.asarray(zone["points"], float)
        for a, b in zip(pts[:-1], pts[1:]):
            length = float(np.hypot(*(b - a)))
            if length < 1e-6:
                continue
            nx, ny = (b - a)[1] / length, -(b - a)[0] / length
            for t in np.arange(0, length, step) / length:
                x, y = a + (b - a) * t
                for side in (-1, 1):
                    # ((nx, ny): the driving direction's left, the map's y down)
                    if zone.get("wall") and side == -zone["side"]:
                        continue
                    spots.append((x + side * nx * reach, y + side * ny * reach,
                                  tint, power, spread))
    return spots


def flood_light(props, prop_types, cell, exposure, strongest, zones=()):
    """The light the floodlights throw on the track, and its anti-gravity sections'
    neon beside them (`zones`: their centrelines on the island), (linear RGB, a pixel
    per cell, as island1_map.py's glow maps) and its box (cells: x, y, width, height);
    (None, None) without any. `exposure`, `strongest`: the glow maps' (light =
    strongest * (1 - exp(-sum * exposure)))"""
    t, bit = VARIANT["light"]
    kind = prop_types.index(t)
    spots = zone_spots(zones)
    for p in props:
        if p[0] == kind and len(p) > 5 and p[5] == bit:
            r = math.radians(p[4])
            for throw, power, spread in FLOOD_POOLS:
                throw *= p[3] / LIGHTS[2]
                # (the model's front, +y, on the map: (-sin, -cos))
                spots.append((p[1] - math.sin(r) * throw, p[2] - math.cos(r) * throw,
                              FLOOD_TINT, power, spread))
    return splash_light(spots, cell, exposure, strongest, FLOOD_PAD)
