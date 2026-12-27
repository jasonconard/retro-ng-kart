"""
The races run on the island itself (src/app/engine/hub/race): a laid circuit whose spec
has `island_race` (circuits.py CIRCUITS) is raced where it lies, on the island's relief,
instead of on its map apart. Everything its race needs is written here, in the
island's frame, to races.json beside island.json (its own file: the other files' format
unchanged); nothing is computed at run time.

For each such circuit, from its race map (src/assets/json/maps/<id>.json, its grounds
image) and its pose (circuits.py to_island: turned `turns` quarter turns, its corner at
x0, y0; one map px an island px):

- `start`: its start (island px) and the karts' `direction` there (degrees, a kart
  heading (sin, cos): a quarter turn clockwise takes 90 off);
- `grid`: its 8 places, as painted on its decal (circuits.py start_grid: the pole
  first, the player's the last);
- `checkpoints`: its race's, in lap order ([ax, ay, bx, by]; the last one its finish
  line), and `gates`: the lines driven through, drawn on past their ends over the
  drivable ground as its race does (racing-line.ts sealCheckpoint, ported: seal);
- `line`: the racing line the AI karts follow, a closed loop of points LINE_STEP px
  apart from the finish line, in the lap's direction: its track's centreline
  (circuits.py _centerline), the island's own anti-gravity corners spliced in (their
  arc: island_zones), smoothed where the road leaves room; `clearance`: each point's
  distance to its road's edge (px: the AI's offsets, ai-driver.ts); a spec's
  `island_race` `hug`: its tight bends' line moved toward their inside, the AIs'
  lanes closed there (hug, hug_lanes: Frost Peak's hairpins);
  `checkpointIndexes`: for each checkpoint, the line's point on it;
- `boxes`: its item boxes, where its race has them (powers.ts placeBoxes, ported:
  item_boxes): rows of BOXES_PER_ROW across the racing line at BOX_ROWS shares of the
  lap, as wide as the road leaves room; `music`, `musicVolume`: its race's music (its
  map's);
- `dome`: the closed outline (island px) of the wall raised round the circuit while it
  is raced (hub-dome.ts): its track's reach (its centreline, `margin` px beyond its
  road's edge), the ground it encloses included, simplified to a low polygon;
- `box`: the dome's bounding box;
- `volcano` (a circuit with a volcano: Jungle Volcanique): its eruptions
  (world/volcano.ts, eruptions): its crater's middle, its bombs' targets (x, y, x,
  y...) on the island, its rim's height over its lava (`rise`), their rhythm;
- `over` (a lap crossing itself on two levels only: Valhalla's figure of eight): the
  stretches of the line passing over another one, [from, to] (the line's points'
  indexes): the mini-map draws them across the one under them.

Two races have no map on the island apart from it: Gorge rouage's « Cité rouage »
(gorge_race.py) and Lava Works in the volcano's crater (lava_race.py: its map apart
stays the menu's): their entry made from the lap as laid on the exported island, added
to races.json here.

Migrating a circuit: see tools/hub/README.md (« Races on the island »).

usage: .venv/bin/python tools/hub/circuit_races.py [island dir]   (races.json alone,
without the whole export; island1_map.py --export writes it too)
       .venv/bin/python tools/hub/circuit_races.py --test
"""

import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from circuits import (ASSETS, BORE_LANE, BORE_STOP, CIRCUITS, _centerline,
                      detour_courses, detour_field, detour_road, island_zones,
                      map_size, race_line, splice_zone, start_grid, to_island,
                      zone_road)

FORMAT = 1
#: The racing line's points this far apart (px: racing-line.ts's cells, the AI's search
#: windows and the missed checkpoints' count are in points of this size)
LINE_STEP = 5.0
#: The line smoothed over this many points each way, this many times; a smoothed point
#: is kept only this far from its road's edge at least (px)
SMOOTH_RADIUS = 6
SMOOTH_PASSES = 3
SMOOTH_ROOM = 24.0
#: The dome's wall this far beyond the road's edge (px) by default (a spec's
#: `island_race` may give its own `margin`), drawn on a grid of DOME_CELL px, its
#: outline simplified within DOME_SIMPLIFY px
DOME_MARGIN = 72.0
DOME_CELL = 8
DOME_SIMPLIFY = 9.0
#: A bend's line moved toward its inside (`hug`): the side it turns to measured over
#: this many points each way, the moved line kept this far from the road's edge (px)
HUG_CHORD = 6
HUG_ROOM = 20.0
#: ...and the AIs' lanes closed there: its clearance written this much at most (px:
#: ai-driver.ts OFFSET_MIN_CLEARANCE, no offset)
HUG_LANE = 16.0
#: A checkpoint's line drawn on past its ends (racing-line.ts sealCheckpoint)
SEAL_REACH = 160
SEAL_ROAD = 0.9
SEAL_OFFROAD = 48
SEAL_STEP = 2
SEAL_WALL = 8
SEAL_CLEARANCE = 50
SEAL_OWN_POINTS = 40
WALL = 0.05
GRID_PLACES = 8
#: The item boxes (world/powers.ts placeBoxes: its BOX_ROWS, BOXES_PER_ROW,
#: BOX_SPACING): rows across the racing line at these shares of a lap, this many
#: boxes a row, this far apart at most (px), the row's ends BOX_EDGE px off the road's
#: edge at least
BOX_ROWS = (0.12, 0.38, 0.63, 0.86)
BOXES_PER_ROW = 4
BOX_SPACING = 9.0
BOX_EDGE = 6.0
#: A circuit's own lap on the island (`detour`): the ground this far beyond its road's
#: half beside its bridges and its tunnels a wall (px: the lake, the peak); its
#: bridges' checkpoints this far beyond its road's half (px: tools/build_circuits.py's);
#: its race's checkpoints kept: their middle this close to its lap (px); its
#: `divider` (a low wall between two stretches side by side) a wall this wide (px, half)
DETOUR_WALL = 40
CHECKPOINT_OUT = 22
CHECKPOINT_ON = 8.0
DIVIDER_HALF = 10.0
#: Its two passages crossing, one over the other: the higher one's stretch of the
#: racing line this far either side of the crossing (px: `over`, the mini-map draws it
#: over the other)
OVER_REACH = 55.0


def raced(circuits=CIRCUITS):
    """The circuits raced on the island (their spec's `island_race`)"""
    return [spec for spec in circuits if spec.get("island_race")]


def _meta(spec):
    return json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))


def grounds(spec):
    """The circuit's grounds as its race reads them (map px, [y, x]: 1 its road, 0 a
    wall, between: slower ground), the island's own sections' road in (their rounded
    inner side) and the race's road past their wall out (circuits.py zone_road)"""
    image = Image.open(os.path.join(ASSETS, "img", "maps", spec["id"] + "-grounds.png"))
    g = np.array(image.convert("RGB"))[..., 0].astype(float) / 255
    if "detour" in spec:
        # (the island's own lap: road along it on the ground, between its bridges'
        # railings and in its tunnels' lanes; the lake and the peak beside them
        # walls; the road of its race's ring it leaves a wall too: the lake there)
        size = g.shape[0]
        road, _ = detour_road(spec, size)
        g = np.where(g >= SEAL_ROAD, 0.0, g)
        lanes = np.zeros(g.shape, bool)
        for way in detour_courses(spec):
            t, s, on = detour_field(way, size)
            beside = on & (t > way["decks"][0][0]) & (t < way["decks"][1][1]) & \
                (np.abs(s) <= spec["road_half"] + DETOUR_WALL)
            g = np.where(beside, 0.0, g)
            lanes |= on & (t > way["ta"] - BORE_STOP) & (t < way["tb"] + BORE_STOP) & \
                (np.abs(s) <= BORE_LANE)
        if "divider" in spec["detour"]:
            pts = np.array(spec["detour"]["divider"], float)
            arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
            fine = np.arange(0, arc[-1], 2.0)
            near = np.ones(g.shape, bool)
            near[np.round(np.interp(fine, arc, pts[:, 1])).astype(int),
                 np.round(np.interp(fine, arc, pts[:, 0])).astype(int)] = False
            g = np.where(ndimage.distance_transform_edt(near) <= DIVIDER_HALF, 0.0, g)
        g = np.where(road | lanes, 1.0, g)
    if spec.get("anti_gravity"):
        road, apron = zone_road(spec, g.shape[0])
        g = np.where(apron & (g >= SEAL_ROAD), 0.6, g)
        g = np.where(road, 1.0, g)
    return g


def _resample(points, step):
    """A closed polyline's points `step` px apart (its first one kept)"""
    loop = np.concatenate([points, points[:1]])
    seg = np.hypot(*np.diff(loop, axis=0).T)
    arc = np.r_[0, np.cumsum(seg)]
    n = max(8, int(round(arc[-1] / step)))
    s = np.arange(n) * arc[-1] / n
    return np.stack([np.interp(s, arc, loop[:, 0]), np.interp(s, arc, loop[:, 1])], axis=1)


def centerline(spec):
    """The track's centreline as driven on the island (map px, a closed loop in the
    lap's direction): its race's, the island's own sections spliced in"""
    line = np.asarray(_centerline(spec), float)
    for zone in island_zones(spec):
        line = splice_zone(line, zone)
    meta = _meta(spec)
    # (in the lap's direction: at the start, along the karts' way)
    start = np.array([meta["startPosition"]["x"], meta["startPosition"]["y"]], float)
    a = math.radians(meta.get("direction", 0))
    k = int(np.argmin(np.hypot(*(line - start).T)))
    way = line[(k + 3) % len(line)] - line[k - 3]
    if way[0] * math.sin(a) + way[1] * math.cos(a) < 0:
        line = line[::-1]
    return line


def checkpoints(spec):
    """The race's checkpoints on the island (map px, in lap order, the last one the
    finish line): its race's; with a lap of its own (`detour`): those of its race it
    still drives through, one across the middle of each of its bridges (a tunnel
    between two of them: where the two tunnels cross in the peak, each kart's
    stretch of the line is its own passage's), and its spec's own (`checkpoints`)"""
    meta = _meta(spec)
    cps = [((c["a"]["x"], c["a"]["y"]), (c["b"]["x"], c["b"]["y"]))
           for c in meta["checkpoints"]]
    if "detour" not in spec:
        return cps
    line = centerline(spec)
    n = len(line)

    def index(cp):
        mid = (np.array(cp[0], float) + np.array(cp[1], float)) / 2
        d = np.hypot(*(line - mid).T)
        return int(np.argmin(d)), float(d.min())

    finish = index(cps[-1])[0]
    reach = spec["road_half"] + CHECKPOINT_OUT
    for way in detour_courses(spec):
        for a, b in way["decks"]:
            mid = way["start"] + (a + b) / 2 * way["u"]
            cps.append((tuple(np.round(mid - reach * way["n"])),
                        tuple(np.round(mid + reach * way["n"]))))
    for a, b in spec["detour"].get("checkpoints", ()):
        cps.append((tuple(a), tuple(b)))
    kept = [cp for cp in cps if index(cp)[1] <= CHECKPOINT_ON]
    return sorted(kept, key=lambda cp: (index(cp)[0] - finish - 1) % n)


def _cross(p, q, a, b):
    """Does the segment p-q cross the segment a-b (racer.service isThroughCheckpoint's
    question, for the line's steps)"""
    def side(u, v, w):
        return (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
    d1, d2 = side(a, b, p), side(a, b, q)
    d3, d4 = side(p, q, a), side(p, q, b)
    return d1 * d2 <= 0 and d3 * d4 <= 0 and (d1 != d2)


def checkpoint_index(line, a, b, after=0):
    """The index of the line's point just past the checkpoint a-b (the first crossing
    from `after` on), or -1"""
    n = len(line)
    for k in range(n):
        i = (after + k) % n
        if _cross(line[i], line[(i + 1) % n], a, b):
            return (i + 1) % n
    return -1


def racing_line(spec, ground=None):
    """The racing line on the circuit's map (map px): (its points LINE_STEP px apart
    from the finish line, their clearance px, each checkpoint's index)"""
    ground = grounds(spec) if ground is None else ground
    meta = _meta(spec)
    size = ground.shape[0]
    # (the distance to the road's edge, from inside it)
    room = ndimage.distance_transform_edt(ground >= SEAL_ROAD)

    def room_at(p):
        x, y = int(round(p[0])), int(round(p[1]))
        return float(room[y, x]) if 0 <= x < size and 0 <= y < size else 0.0

    raw = _resample(centerline(spec), LINE_STEP)
    points = raw.copy()
    n = len(points)
    for _ in range(SMOOTH_PASSES):
        total = np.zeros_like(points)
        for k in range(-SMOOTH_RADIUS, SMOOTH_RADIUS + 1):
            total += np.roll(points, k, axis=0)
        smooth = total / (2 * SMOOTH_RADIUS + 1)
        # (smoothing cuts the corners: kept only where the road leaves room)
        ok = np.array([room_at(p) >= SMOOTH_ROOM for p in smooth])
        points = np.where(ok[:, None], smooth, points)
    options = spec["island_race"] if isinstance(spec["island_race"], dict) else {}
    for at, reach, by in options.get("hug", ()):
        points = hug(points, at, reach, by, room_at)
    cps = checkpoints(spec)
    # (the line starts on the last checkpoint: the finish line)
    first = checkpoint_index(points, *cps[-1])
    assert first >= 0, "%s: its racing line misses its finish line" % spec["id"]
    points = np.roll(points, -first, axis=0)
    indexes, after = [], 0
    for a, b in cps[:-1]:
        index = checkpoint_index(points, a, b, after)
        assert index >= after, "%s: its racing line misses a checkpoint" % spec["id"]
        indexes.append(index)
        after = index
    indexes.append(0)
    clearance = [room_at(p) for p in points]
    return points, clearance, indexes


def hug(points, at, reach, by, room_at=None):
    """A bend's line moved toward its inside (a spec's `island_race` `hug`: (x, y) map
    px, `reach` px, `by` px): its points within `reach` of `at` moved up to `by` px
    across it toward the side the line turns to there, eased out by their distance
    (a cosine), never closer than HUG_ROOM px to the road's edge (`room_at`: the
    distance to it at a point). The AIs aim ahead and turn no tighter than their
    speed lets them (~80 px round at 1 px a tick, a slow turner): on a centreline
    round a hairpin of 51 px they go wide, and speed up out of it before they are
    round (the line straight again at their point of it); moved inward, the road
    they run wide over is still the road, and the line's bend tighter, they take it
    slower (speed-plan.ts). Frost Peak at 200cc: a kart up the bank outside its
    hairpin west of the gorge, or off the road out of its hairpin over the gorge,
    down into it, carried back"""
    d = np.hypot(*(points - np.asarray(at, float)).T)
    w = 0.5 * (1 + np.cos(np.pi * np.minimum(d / reach, 1.0)))
    tangent = np.roll(points, -HUG_CHORD, axis=0) - np.roll(points, HUG_CHORD, axis=0)
    tangent /= np.maximum(np.hypot(*tangent.T), 1e-9)[:, None]
    before = points - np.roll(points, HUG_CHORD, axis=0)
    after = np.roll(points, -HUG_CHORD, axis=0) - points
    # (the side the line turns to, on the map, its y down: > 0 to the right of its way)
    turn = np.sign(before[:, 0] * after[:, 1] - before[:, 1] * after[:, 0])
    # (the normal to the right of its way, on the map)
    normal = np.stack([-tangent[:, 1], tangent[:, 0]], axis=1)
    moved = points.copy()
    for i in np.flatnonzero(w > 0):
        for share in np.linspace(1.0, 0.0, 11):
            p = points[i] + normal[i] * turn[i] * by * w[i] * share
            if room_at is None or room_at(p) >= HUG_ROOM or share == 0:
                moved[i] = p
                break
    return moved


def hug_lanes(spec, points, clearance):
    """The clearance written (the AIs' room aside of the line, ai-driver.ts
    offsetPoint): within a `hug`'s reach, no more than HUG_LANE px (no lane of its
    own for a kart there: on the line, not 10 px outside it)"""
    options = spec["island_race"] if isinstance(spec["island_race"], dict) else {}
    out = np.asarray(clearance, float).copy()
    for at, reach, _ in options.get("hug", ()):
        near = np.hypot(*(points - np.asarray(at, float)).T) <= reach
        out[near] = np.minimum(out[near], HUG_LANE)
    return list(out)


def item_boxes(points, clearance, rows=BOX_ROWS):
    """world/powers.ts placeBoxes, ported: the item boxes' places (map px), rows across
    the racing line (its points from the finish line, their clearance px) at `rows`
    shares of the lap (the race's; a circuit's own, its `island_race`'s `rows`: none
    on its banked corner nor in its tunnel)"""
    n = len(points)
    boxes = []
    assert len(rows) == len(BOX_ROWS)
    for share in rows:
        index = int(math.floor(n * share))
        p, q = points[index], points[(index + 3) % n]
        length = math.hypot(q[0] - p[0], q[1] - p[1]) or 1.0
        ax, ay = -(q[1] - p[1]) / length, (q[0] - p[0]) / length
        room = max(0.0, clearance[index] - BOX_EDGE)
        spacing = min(BOX_SPACING, 2 * room / (BOXES_PER_ROW - 1))
        for k in range(BOXES_PER_ROW):
            offset = (k - (BOXES_PER_ROW - 1) / 2) * spacing
            boxes.append((p[0] + ax * offset, p[1] + ay * offset))
    return boxes


def seal(ground, checkpoint, points, own):
    """racing-line.ts sealCheckpoint: the checkpoint's line drawn on past both its ends
    over the drivable ground (and thin walls), up to SEAL_REACH px, not near another
    stretch of the line (`own`: the index of the line's point on the checkpoint), nor
    over more than SEAL_OFFROAD px of slow ground in a row"""
    count = len(points)
    size = ground.shape[0]
    apart = np.abs(np.arange(count) - own)
    other = points[np.minimum(apart, count - apart) > SEAL_OWN_POINTS]

    def near_other(x, y):
        return len(other) > 0 and \
            float(((other[:, 0] - x) ** 2 + (other[:, 1] - y) ** 2).min()) < \
            SEAL_CLEARANCE ** 2

    def ground_at(x, y):
        i, j = int(round(x)), int(round(y))
        return float(ground[j, i]) if 0 <= i < size and 0 <= j < size else 0.0

    def extend(end, start):
        length = math.hypot(end[0] - start[0], end[1] - start[1]) or 1.0
        ux, uy = (end[0] - start[0]) / length, (end[1] - start[1]) / length
        reach = offroad = 0
        for t in range(SEAL_STEP, SEAL_REACH + 1, SEAL_STEP):
            x, y = end[0] + ux * t, end[1] + uy * t
            g = ground_at(x, y)
            offroad = offroad + SEAL_STEP if WALL < g < SEAL_ROAD else 0
            if near_other(x, y) or t - reach > SEAL_WALL + SEAL_STEP or \
                    offroad > SEAL_OFFROAD:
                break
            if g > WALL:
                reach = t
        return (end[0] + ux * reach, end[1] + uy * reach)

    a, b = checkpoint
    return extend(a, b), extend(b, a)


def _outline(mask):
    """The outline of a filled mask's cells (grid corners, a closed loop, the inside on
    its right as it goes: clockwise on the map, its y down)"""
    edges = {}
    h, w = mask.shape
    inside = np.pad(mask, 1)
    for j, i in np.argwhere(mask):
        p = (j + 1, i + 1)
        if not inside[p[0] - 1, p[1]]:
            edges.setdefault((i, j), []).append((i + 1, j))
        if not inside[p[0], p[1] + 1]:
            edges.setdefault((i + 1, j), []).append((i + 1, j + 1))
        if not inside[p[0] + 1, p[1]]:
            edges.setdefault((i + 1, j + 1), []).append((i, j + 1))
        if not inside[p[0], p[1] - 1]:
            edges.setdefault((i, j + 1), []).append((i, j))
    start = min(edges)
    loop, at = [start], edges[start][0]
    while at != start:
        loop.append(at)
        nexts = edges[at]
        assert len(nexts) == 1, "the dome's outline pinched at %s" % (at,)
        at = nexts[0]
        assert len(loop) <= 4 * (h + w) * 8, "the dome's outline does not close"
    return np.array(loop, float)


def _simplify(points, tolerance):
    """Douglas-Peucker on a closed loop (cut at its two farthest points)"""
    def run(pts):
        if len(pts) < 3:
            return pts[:1]
        a, b = pts[0], pts[-1]
        d = b - a
        length = math.hypot(*d) or 1.0
        off = np.abs((pts[:, 0] - a[0]) * d[1] - (pts[:, 1] - a[1]) * d[0]) / length
        k = int(np.argmax(off))
        if off[k] <= tolerance:
            return pts[:1]
        return np.concatenate([run(pts[:k + 1]), run(pts[k:])])
    far = int(np.argmax(np.hypot(*(points - points[0]).T)))
    first = run(np.concatenate([points[:far + 1]]))
    second = run(np.concatenate([points[far:], points[:1]]))
    return np.concatenate([first, second])


def dome(spec, line=None):
    """The dome's outline on the circuit's map (map px, a closed low polygon, clockwise
    on the map): every point within the road's half and the margin of the track's
    centreline, the ground it encloses filled in"""
    options = spec["island_race"] if isinstance(spec["island_race"], dict) else {}
    reach = spec["road_half"] + float(options.get("margin", DOME_MARGIN))
    line = centerline(spec) if line is None else line
    if "detour" in spec:
        # (round its race's ring too: the stretches its lap leaves, its crater)
        line = np.concatenate([line, race_line(spec)])
    size = map_size(spec)
    pad = int(math.ceil(reach / DOME_CELL)) + 2
    n = size // DOME_CELL + 2 * pad
    far = np.ones((n, n), bool)
    ii = np.clip(np.round(line[:, 0] / DOME_CELL).astype(int) + pad, 0, n - 1)
    jj = np.clip(np.round(line[:, 1] / DOME_CELL).astype(int) + pad, 0, n - 1)
    far[jj, ii] = False
    mask = ndimage.distance_transform_edt(far) * DOME_CELL <= reach
    mask = ndimage.binary_fill_holes(mask)
    # (no pinch: a cell touching the rest by a corner only)
    mask = ndimage.binary_opening(mask, np.ones((3, 3), bool))
    lab, count = ndimage.label(mask)
    if count > 1:
        mask = lab == 1 + int(np.argmax(ndimage.sum(mask, lab, range(1, count + 1))))
    outline = (_outline(mask) - pad) * DOME_CELL - DOME_CELL / 2
    return _simplify(outline, DOME_SIMPLIFY)


def inside(polygon, x, y):
    """Is (x, y) inside the closed polygon (hub-race-data.ts insidePolygon)"""
    hit = False
    n = len(polygon)
    for k in range(n):
        (x0, y0), (x1, y1) = polygon[k], polygon[(k + 1) % n]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            hit = not hit
    return hit


def over_stretches(spec, points):
    """Where a circuit's own lap crosses itself on two levels (`detour`: its passages
    crossing in the peak): the racing line's stretches passing over another one,
    [from, to] (its points' indexes); [] without"""
    ways = detour_courses(spec)
    out = []
    for hi in ways:
        for lo in ways:
            if hi["floor"] <= lo["floor"]:
                continue
            # (where the two axes cross: along the higher one)
            m = np.stack([hi["u"], -lo["u"]], axis=1)
            if abs(np.linalg.det(m)) < 1e-6:
                continue
            t = float(np.linalg.solve(m, lo["start"] - hi["start"])[0])
            r = points - hi["start"]
            along = r[:, 0] * hi["u"][0] + r[:, 1] * hi["u"][1]
            across = r[:, 0] * hi["n"][0] + r[:, 1] * hi["n"][1]
            # (the line's points going its way: not the other passage's, across it)
            way = np.roll(points, -1, axis=0) - np.roll(points, 1, axis=0)
            going = (way[:, 0] * hi["u"][0] + way[:, 1] * hi["u"][1]) > \
                0.9 * np.hypot(*way.T)
            on = np.flatnonzero(going & (np.abs(across) < 8) &
                                (np.abs(along - t) <= OVER_REACH))
            if len(on) and 0 < t < hi["length"]:
                assert on[-1] - on[0] == len(on) - 1, "%s: a stretch over another " \
                    "one across its finish line" % spec["id"]
                out.append([int(on[0]), int(on[-1])])
    return out


def turn_direction(direction, turns):
    """A kart's direction (degrees, heading (sin, cos)) on the island: the map turned
    `turns` quarter turns clockwise (its y down) takes 90 off each"""
    return (direction - 90 * turns) % 360


#: The line as written, rounded to this (px), a point nudged that much at a time
ROUNDING = 0.1


def keep_sides(line, crossings, indexes, reach=2):
    """The line as written (island px, rounded to ROUNDING) crossing each of its lines
    (`crossings`: its checkpoints', its gates', [ax, ay, bx, by]) between the same two
    points as on its map (`indexes`: the point just past each): its points within
    `reach` of the crossing kept strictly on their side, a point the rounding put on
    the line or past it nudged back off it (Circuit Tina's 10th checkpoint: a point
    0.02 px short of it on its map, past it rounded; Dédale Ninja's 18th: a point on
    it, crossed twice). The line, its points [x, y], changed in place"""
    n = len(line)

    def side(a, b, p):
        return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

    for (ax, ay, bx, by), index in zip(crossings, indexes):
        a, b = (ax, ay), (bx, by)
        # (the side before the line, after it: the points well away from it)
        before = side(a, b, line[(index - reach - 2) % n]) > 0
        # (a step off the line toward its positive side, on the rounding's axis)
        nx, ny = -(by - ay), bx - ax
        sign = 1 if side(a, b, (a[0] + nx, a[1] + ny)) > 0 else -1
        if abs(nx) >= abs(ny):
            step = (ROUNDING * sign * (1 if nx > 0 else -1), 0.0)
        else:
            step = (0.0, ROUNDING * sign * (1 if ny > 0 else -1))
        for k in range(-reach, reach):
            p = line[(index + k) % n]
            # (wanted: on its positive side)
            wanted = before if k < 0 else not before
            for _ in range(5):
                d = side(a, b, p)
                if d != 0 and (d > 0) == wanted:
                    break
                to = 1 if wanted else -1
                p[0] = round(p[0] + to * step[0], 1)
                p[1] = round(p[1] + to * step[1], 1)
    return line


def race_data(spec):
    """A circuit's race on the island (races.json's entry, island px)"""
    meta = _meta(spec)
    size = map_size(spec)
    ground = grounds(spec)
    points, clearance, indexes = racing_line(spec, ground)

    def place(p):
        x, y = to_island(spec, float(p[0]), float(p[1]), size)
        return [round(x, 1), round(y, 1)]

    cps = checkpoints(spec)
    gates = [seal(ground, cp, points, index) for cp, index in zip(cps, indexes)]
    places, _ = start_grid(spec)
    outline = [place(p) for p in dome(spec)]
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    start = meta["startPosition"]
    over = over_stretches(spec, points)
    cp_lines = [place(a) + place(b) for a, b in cps]
    gate_lines = [place(a) + place(b) for a, b in gates]
    line = keep_sides([place(p) for p in points], cp_lines + gate_lines, indexes * 2)
    return {
        **({"over": over} if over else {}),
        "id": spec["id"],
        "name": meta.get("name", spec["id"]),
        "start": {"x": place((start["x"], start["y"]))[0],
                  "y": place((start["x"], start["y"]))[1],
                  "direction": round(turn_direction(meta.get("direction", 0),
                                                    spec["turns"]), 1)},
        "grid": [place(p) for p in places[:GRID_PLACES]],
        "checkpoints": cp_lines,
        "gates": gate_lines,
        "line": [v for p in line for v in p],
        "clearance": [round(c, 1) for c in hug_lanes(spec, points, clearance)],
        "checkpointIndexes": indexes,
        "boxes": [place(p) for p in item_boxes(
            points, clearance, (spec["island_race"] if isinstance(
                spec["island_race"], dict) else {}).get("rows", BOX_ROWS))],
        "music": meta.get("music"),
        "musicVolume": meta.get("musicVolume", 0.5),
        "dome": [v for p in outline for v in p],
        "box": [math.floor(min(xs)), math.floor(min(ys)),
                math.ceil(max(xs)), math.ceil(max(ys))],
        **({"volcano": eruptions(meta, place)} if meta.get("volcano") else {}),
    }


def eruptions(meta, place):
    """A circuit's volcano's eruptions on the island (world/volcano.ts, its race's
    `volcano`): its crater's middle and the bombs' targets moved to the island (px),
    its rim's height over its lava lake (`rise`: the lake the island's own lava, at
    its ground there); its lake's radius, its eruptions' rhythm and bombs as they are"""
    volcano = meta["volcano"]
    x, y = place((volcano["x"], volcano["y"]))
    return {
        "x": x, "y": y,
        "craterRadius": volcano["craterRadius"],
        "rise": round(volcano["rimHeight"] - volcano["lavaHeight"], 1),
        "every": list(volcano["every"]),
        "bombs": volcano["bombs"],
        "targets": [v for p in volcano["targets"] for v in place(p)],
    }


def races(circuits=CIRCUITS):
    return [race_data(spec) for spec in raced(circuits)]


def island_only(base):
    """The races made from the island as exported in `base` (gorge_race.py: « Cité
    rouage »; lava_race.py: Lava Works; either left out while its wall is not
    exported)"""
    from gorge_race import race_data as gorge_race
    from lava_race import race_data as lava_race
    from robot_factory import race_data as factory_race
    from gala_palace import race_data as gala_race
    from mushroom_forest import race_data as mushroom_race
    from toxic_lab import race_data as lab_race
    from crystal_mine import race_data as mine_race
    from alien_mothership import race_data as ship_race
    from orbital_station import race_data as station_race
    from retro_city import race_data as city_race
    from visite_urbaine import race_data as urban_race
    out = []
    for name, make in (("Cité rouage", gorge_race), ("Lava Works", lava_race),
                       ("Usine de robots", factory_race),
                       ("Soirée de Gala", gala_race),
                       ("Forêt des Champignons", mushroom_race),
                       ("Labo Toxique", lab_race),
                       ("Mine de cristaux", mine_race),
                       ("Vaisseau alien", ship_race),
                       ("Station orbitale", station_race),
                       ("Retro City", city_race), ("Visite Urbaine", urban_race)):
        try:
            out.append(make(base))
        except (AssertionError, OSError) as error:
            print("races: %s not written (%s)" % (name, error))
    return out


def write_races(out_dir, circuits=CIRCUITS):
    """races.json in the island's folder"""
    groups = races(circuits) + (island_only(out_dir) if circuits is CIRCUITS else [])
    with open(os.path.join(out_dir, "races.json"), "w", encoding="utf-8") as f:
        json.dump({"format": FORMAT, "circuits": groups}, f, ensure_ascii=False,
                  separators=(",", ":"))
    print("races: %s" % (", ".join(
        "%s %d line points, %d checkpoints, %d item boxes, a dome of %d sides" % (
            g["id"], len(g["line"]) // 2, len(g["checkpoints"]), len(g["boxes"]),
            len(g["dome"]) // 2)
        for g in groups) or "none"))
    return groups


#: check: a line's point this far from the island's road at most (px: the island's
#: road flags are its 16 px points'), the share of its points that may be further
LINE_OFF_ROAD = 20.0
LINE_OFF_SHARE = 0.0
#: ...the dome this far beyond every point of the line at least (px), a step of the
#: line this long at most (px)
DOME_ROOM = 40.0
LINE_MAX_STEP = 9.0


def check(base, road, water, cell, circuits=CIRCUITS):
    """check_island.py's: races.json is there for every circuit raced on the island,
    as this module writes it today, and each race holds together on the island as
    exported (`road`, `water`: its points' flags, `cell` px apart): its racing line a
    closed loop of short steps, on the island's road, never over the water; its
    checkpoints crossed by the line in lap order, at their indexes; its gates
    holding their checkpoints; its item boxes in rows on the road, in the dome, off
    the water; its starting grid on the road, before the finish line,
    heading for it; its dome a simple closed outline holding the line with room, the
    grid and the start. Returns (the report's line, problems)"""
    wanted = raced(circuits)
    path = os.path.join(base, "races.json")
    if not os.path.exists(path):
        return "none written", (["missing races.json (run tools/hub/circuit_races.py)"]
                                if wanted else [])
    data = json.load(open(path))
    problems = []
    if data.get("format") != FORMAT:
        problems.append("races.json: format %s (written: %s)" % (data.get("format"),
                                                                  FORMAT))
    groups = {g["id"]: g for g in data.get("circuits", [])}
    for spec in wanted:
        cid = spec["id"]
        group = groups.get(cid)
        if group is None:
            problems.append("%s: raced on the island, not in races.json" % cid)
            continue
        if group != json.loads(json.dumps(race_data(spec))):
            problems.append("%s: races.json out of date (run tools/hub/"
                            "circuit_races.py)" % cid)
        problems += ["%s: %s" % (cid, p) for p in check_race(group, road, water, cell)]
    # (the races made from the island: their own check, gorge_race.py, lava_race.py)
    from gorge_race import ID as GORGE_RACE, check as check_gorge_race
    from lava_race import ID as LAVA_RACE, check as check_lava_race
    from robot_factory import ID as FACTORY_RACE, check as check_factory_race
    from gala_palace import ID as GALA_RACE, check as check_gala_race
    from mushroom_forest import ID as MUSHROOM_RACE, check as check_mushroom_race
    from toxic_lab import ID as LAB_RACE, check as check_lab_race
    from crystal_mine import ID as MINE_RACE, check as check_mine_race
    from alien_mothership import ID as SHIP_RACE, check as check_ship_race
    from orbital_station import ID as STATION_RACE, check as check_station_race
    from retro_city import ID as CITY_RACE, check as check_city_race
    from visite_urbaine import ID as URBAN_RACE, check as check_urban_race
    from riviera import ID as RIVIERA_RACE, check_race as check_riviera_race
    for check_made in (check_gorge_race, check_lava_race, check_factory_race,
                       check_gala_race, check_mushroom_race, check_lab_race,
                       check_mine_race, check_ship_race, check_station_race,
                       check_city_race, check_urban_race, check_riviera_race):
        more, _ = check_made(base) if circuits is CIRCUITS else ([], "")
        problems += more
    extra = sorted(set(groups) - {spec["id"] for spec in wanted} -
                   {GORGE_RACE, LAVA_RACE, FACTORY_RACE, GALA_RACE,
                    MUSHROOM_RACE, LAB_RACE, MINE_RACE, SHIP_RACE, STATION_RACE,
                    CITY_RACE, URBAN_RACE, RIVIERA_RACE})
    if extra:
        problems.append("races.json: %s not raced on the island" % ", ".join(extra))
    return "%d (%s)" % (len(groups), ", ".join(
        "%s: %d line points, %d checkpoints, %d dome sides" % (
            g["id"], len(g["line"]) // 2, len(g["checkpoints"]), len(g["dome"]) // 2)
        for g in groups.values())), problems


def _road_near(road, cell, x, y, reach):
    """Is an island road point within `reach` px of (x, y)"""
    r = int(math.ceil(reach / cell))
    i, j = int(round(x / cell)), int(round(y / cell))
    j0, i0 = max(0, j - r), max(0, i - r)
    box = road[j0:j + r + 1, i0:i + r + 1]
    if not box.any():
        return False
    jj, ii = np.nonzero(box)
    return float(np.hypot((ii + i0) * cell - x, (jj + j0) * cell - y).min()) <= reach


def check_race(group, road, water, cell):
    """One race's data on the island's points: its problems"""
    problems = []
    line = np.array(group["line"], float).reshape(-1, 2)
    n = len(line)
    steps = np.hypot(*(np.roll(line, -1, axis=0) - line).T)
    if n < 20 or steps.max() > LINE_MAX_STEP:
        problems.append("its racing line is not a closed loop of short steps (%d "
                        "points, a step of %.1f px)" % (n, steps.max() if n else 0))
    if len(group["clearance"]) != n:
        problems.append("%d clearances for %d line points" % (len(group["clearance"]), n))
    off = [p for p in line if not _road_near(road, cell, p[0], p[1], LINE_OFF_ROAD)]
    if len(off) > LINE_OFF_SHARE * n:
        problems.append("%d points of its racing line off the island's road, first: "
                        "%s" % (len(off), ", ".join("(%d, %d)" % (p[0], p[1])
                                                    for p in off[:4])))
    wet = [p for p in line if water[min(water.shape[0] - 1, int(round(p[1] / cell))),
                                    min(water.shape[1] - 1, int(round(p[0] / cell)))]]
    if wet:
        problems.append("%d points of its racing line over the water, first: (%d, %d)"
                        % (len(wet), wet[0][0], wet[0][1]))
    cps = [((c[0], c[1]), (c[2], c[3])) for c in group["checkpoints"]]
    gates = [((c[0], c[1]), (c[2], c[3])) for c in group["gates"]]
    indexes = group["checkpointIndexes"]
    if not (len(cps) == len(gates) == len(indexes)) or len(cps) < 3:
        problems.append("%d checkpoints, %d gates, %d indexes" % (
            len(cps), len(gates), len(indexes)))
        return problems
    if indexes[-1] != 0 or any(b <= a for a, b in zip(indexes[:-2], indexes[1:-1])) \
            or not 0 < indexes[0] and indexes[-2] < n:
        problems.append("its checkpoints' indexes not in lap order: %s" % indexes)
    for k, ((a, b), index) in enumerate(zip(cps, indexes)):
        p, q = line[(index - 1) % n], line[index % n]
        if not _cross(p, q, a, b):
            problems.append("checkpoint %d not crossed by the line at its index %d"
                            % (k, index))
        ga, gb = gates[k]
        # (a gate: its checkpoint's line, longer)
        length = math.hypot(gb[0] - ga[0], gb[1] - ga[1])
        for end in (a, b):
            d = abs((end[0] - ga[0]) * (gb[1] - ga[1]) -
                    (end[1] - ga[1]) * (gb[0] - ga[0])) / (length or 1)
            if d > 1.5 or length < math.hypot(b[0] - a[0], b[1] - a[1]) - 1:
                problems.append("gate %d does not hold its checkpoint" % k)
                break
    dome_pts = [tuple(p) for p in np.array(group["dome"], float).reshape(-1, 2)]
    m = len(dome_pts)
    if m < 4:
        problems.append("its dome has %d sides" % m)
        return problems
    for k in range(m):
        for l in range(k + 2, m):
            if (l + 1) % m == k:
                continue
            if _cross(dome_pts[k], dome_pts[(k + 1) % m], dome_pts[l],
                      dome_pts[(l + 1) % m]):
                problems.append("its dome's outline crosses itself (sides %d, %d)"
                                % (k, l))
    edges = np.array(dome_pts + dome_pts[:1], float)

    def to_dome(p):
        a, b = edges[:-1], edges[1:]
        d = b - a
        t = np.clip(((p[0] - a[:, 0]) * d[:, 0] + (p[1] - a[:, 1]) * d[:, 1]) /
                    np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
        return float(np.hypot(a[:, 0] + t * d[:, 0] - p[0],
                              a[:, 1] + t * d[:, 1] - p[1]).min())

    tight = [p for p in line if not inside(dome_pts, p[0], p[1])
             or to_dome(p) < DOME_ROOM]
    if tight:
        problems.append("%d points of its racing line out of its dome or within %d px "
                        "of it, first: (%d, %d)" % (len(tight), DOME_ROOM, tight[0][0],
                                                    tight[0][1]))
    boxes = group.get("boxes", [])
    if len(boxes) != len(BOX_ROWS) * BOXES_PER_ROW:
        problems.append("%d item boxes" % len(boxes))
    for k, (x, y) in enumerate(boxes):
        if not inside(dome_pts, x, y) or to_dome((x, y)) < DOME_ROOM / 2:
            problems.append("its item box %d out of its dome or against it" % (k + 1))
        if not _road_near(road, cell, x, y, LINE_OFF_ROAD):
            problems.append("its item box %d off the island's road" % (k + 1))
        if water[min(water.shape[0] - 1, int(round(y / cell))),
                 min(water.shape[1] - 1, int(round(x / cell)))]:
            problems.append("its item box %d over the water" % (k + 1))
        # (a row: on the racing line, within the road's half)
        if float(np.hypot(line[:, 0] - x, line[:, 1] - y).min()) > \
                BOX_SPACING * BOXES_PER_ROW / 2:
            problems.append("its item box %d off its racing line" % (k + 1))
    start = group["start"]
    a = math.radians(start["direction"])
    way = (math.sin(a), math.cos(a))
    grid = group["grid"]
    if len(grid) != GRID_PLACES:
        problems.append("%d places on its starting grid" % len(grid))
    for k, (x, y) in enumerate(grid + [[start["x"], start["y"]]]):
        if not inside(dome_pts, x, y):
            problems.append("its grid's place %d out of its dome" % (k + 1))
        if not _road_near(road, cell, x, y, LINE_OFF_ROAD):
            problems.append("its grid's place %d off the island's road" % (k + 1))
    # (the karts head for the finish line: it lies ahead of the start, near)
    fa, fb = cps[-1]
    mid = ((fa[0] + fb[0]) / 2, (fa[1] + fb[1]) / 2)
    ahead = (mid[0] - start["x"]) * way[0] + (mid[1] - start["y"]) * way[1]
    if not 0 < ahead < 200:
        problems.append("its finish line %.0f px ahead of its start" % ahead)
    # (...and the line leaves it the karts' way)
    lap = line[3 % n] - line[0]
    if lap[0] * way[0] + lap[1] * way[1] <= 0:
        problems.append("its racing line runs against its start's direction")
    return problems


def selftest():
    """--test: the direction turned with the map, the outline of a mask, the polygon
    test, a checkpoint sealed, and each raced circuit's data whole on its own map"""
    size = 100
    for turns in range(4):
        spec = {"id": "test", "x0": 1000, "y0": 2000, "turns": turns}
        p, d = (30.0, 40.0), 25.0
        a = math.radians(d)
        q = (p[0] + 10 * math.sin(a), p[1] + 10 * math.cos(a))
        pa, pb = to_island(spec, *p, size), to_island(spec, *q, size)
        t = math.radians(turn_direction(d, turns))
        assert abs(pb[0] - pa[0] - 10 * math.sin(t)) < 1e-9, turns
        assert abs(pb[1] - pa[1] - 10 * math.cos(t)) < 1e-9, turns
    mask = np.zeros((6, 6), bool)
    mask[1:4, 1:5] = True
    loop = _outline(mask)
    assert len(loop) == 14 and inside([tuple(p) for p in loop], 2.5, 2.5)
    assert not inside([tuple(p) for p in loop], 0.5, 0.5)
    square = _simplify(loop, 0.1)
    assert len(square) == 4, square
    # (a gate: on along the road, stopped by a thick wall, by the slow ground)
    ground = np.full((200, 200), 0.6)
    ground[:, 60:140] = 1.0
    ground[:, 150:] = 0.0
    line = np.stack([np.full(60, 100.0), np.arange(60) * 3.0], axis=1)
    a, b = seal(ground, ((80.0, 90.0), (120.0, 90.0)), line, 30)
    assert a[0] == 80 - 20 - SEAL_OFFROAD and b[0] == 140 + 8, (a, b)
    # (a bend hugged: its line moved toward its inside, eased out, kept off the
    # road's edge, part of the way; nothing moved beyond its reach)
    arc = np.stack([100 + 50 * np.cos(np.linspace(0, np.pi, 40)),
                    100 + 50 * np.sin(np.linspace(0, np.pi, 40))], axis=1)
    hugged = hug(arc, (100, 150), 30, 10, lambda p: 30.0)
    assert np.allclose(hugged[[0, -1]], arc[[0, -1]])
    assert np.hypot(*(hugged[19] - (100, 100))) < np.hypot(*(arc[19] - (100, 100))) - 9
    kept = hug(arc, (100, 150), 30, 10, lambda p: 30.0 if p[1] > 145 else 10.0)
    assert 145 < kept[19][1] < arc[19][1] - 3, kept[19]
    # (the boxes: rows across the line, narrower where the road is)
    boxes = item_boxes(line, [30.0] * 30 + [10.0] * 30)
    assert len(boxes) == len(BOX_ROWS) * BOXES_PER_ROW
    assert [round(abs(x - 100), 1) for x, _ in boxes[:4]] == [13.5, 4.5, 4.5, 13.5]
    assert all(y == 3.0 * int(60 * BOX_ROWS[0]) for _, y in boxes[:4])
    assert [round(abs(x - 100), 1) for x, _ in boxes[-4:]] == [4.0, 1.3, 1.3, 4.0]
    for spec in raced():
        group = race_data(spec)
        size = map_size(spec)
        g = grounds(spec)
        road = np.zeros((size // 16 + 2, size // 16 + 2), bool)
        jj, ii = np.nonzero(g >= SEAL_ROAD)
        tx, ty = [], []
        for x, y in zip(ii[::7], jj[::7]):
            px, py = to_island(spec, float(x), float(y), size)
            tx.append(px - spec["x0"])
            ty.append(py - spec["y0"])
        road[np.round(np.array(ty) / 16).astype(int),
             np.round(np.array(tx) / 16).astype(int)] = True
        local = json.loads(json.dumps(group))
        for key in ("line", "dome"):
            local[key] = [v - (spec["x0"], spec["y0"])[k % 2]
                          for k, v in enumerate(local[key])]
        for key in ("checkpoints", "gates"):
            local[key] = [[v - (spec["x0"], spec["y0"])[k % 2] for k, v in enumerate(c)]
                          for c in local[key]]
        for key in ("grid", "boxes"):
            local[key] = [[x - spec["x0"], y - spec["y0"]] for x, y in local[key]]
        local["start"] = dict(local["start"], x=local["start"]["x"] - spec["x0"],
                              y=local["start"]["y"] - spec["y0"])
        problems = check_race(local, road, np.zeros_like(road), 16)
        assert not problems, "%s: %s" % (spec["id"], problems)
        if "volcano" in group:
            # (its volcano's bombs fall on its track, in its dome; its crater too)
            v = group["volcano"]
            hull = [tuple(p) for p in np.array(group["dome"], float).reshape(-1, 2)]
            targets = np.array(v["targets"], float).reshape(-1, 2)
            assert len(targets) == len(_meta(spec)["volcano"]["targets"]), spec["id"]
            assert all(inside(hull, x, y) for x, y in targets), spec["id"]
            assert inside(hull, v["x"], v["y"]) and v["rise"] > 0, spec["id"]
    print("circuit_races: OK (%s)" % (", ".join(s["id"] for s in raced()) or "none"))


if __name__ == "__main__":
    if "--test" in sys.argv:
        selftest()
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    write_races(args[0] if args else os.path.join(ASSETS, "hub", "island1"))
