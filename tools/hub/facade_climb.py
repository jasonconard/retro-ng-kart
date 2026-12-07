"""
Toit Néon's climbing lanes (« La Façade » on the island): two lanes up its tower's west
face, from the ground at its foot to its deck 520 px higher, either side of its main
door (circuits.py: the `roof`'s `climb`), driven both ways.

The engine's physics is flat (a kart's place on the map, its speed, the walls): a
lane is anti-gravity, as « La Façade » in the race (an `antiGravity` fold, engine/
world/antigravity.ts), the map unfolded. Its road is a straight strip of the map, its
corridor, in the meadow north of the tower (`corridors`: nothing else there, no prop,
its sides walls, its ground its own height for the karts: hub-climb.ts), and drawn
elsewhere (`shift`): its flat start on the ground at the tower's foot (BEFORE px), a
quarter pipe (RADIUS) up the wall, straight up, a bend over the parapet (the same
radius) and its flat end on the deck (AFTER px). Its two ends are seams: a kart going
past one is moved on the map to where it is drawn, drawn where it was (the camera
too); a kart driving into a lane's flat start at the tower's foot (or its flat end on
the deck) is moved into its corridor. So the karts drive up a vertical wall and over
the parapet onto the deck, or down from it, in one go.

Laid by the island1_map.py export (`lay_climbs`, last, after every prop): the ground
under the lanes' flat starts levelled (BEFORE + PAD px out from the wall, PAD px either
side), the façades' sections across the lanes taken out (their gaps: the lanes' width,
`roofshell` 1, 2, 8 there), the props in the corridors (and their room, hub-climb.ts
CLIMB_ROOM, CLIMB_SIDE), on the lanes' flat starts and on their flat ends on the deck
removed.
Their corridors closed off in the meadow by a hedge (`hedge`: HEDGE_OUT px out from
their rooms, against the tower's wall on its side, the plants under it removed): the
kart stopped by it before their sides (walls unseen otherwise), never driving into one
by chance.
Their folds written to features.json with the circuit's (circuit_features.py: `folds`,
from the heights as laid: the flat start's level `base`, the deck's over it `rise`).

The lanes' image (TEXTURE, `python facade_climb.py` writes it): « La Façade »'s
asphalt, neon edges and chevrons pointing up, its columns across the lane (from the
fold's `from`), its rows from the flat start up to the flat end (stretched to the
lane's length).

usage: .venv/bin/python tools/hub/facade_climb.py   (the image)
"""

import math
import os

import numpy as np
from PIL import Image

from circuits import ASSETS, map_size

#: A lane's half width (px: the façades' gap, two sections), its pipes' radius, its
#: flat start and flat end (px), the room kept round its corridor past its ends and
#: beside it (hub-climb.ts CLIMB_ROOM, CLIMB_SIDE), the ground levelled round its flat
#: start (px)
HALF = 32
RADIUS = 16
BEFORE = 40
AFTER = 40
ROOM = 40
SIDE = 16
PAD = 16
#: The levelled ground eased into the island's over this far (px)
EASE = 32
#: The heights' step at run time (island1_map.py HEIGHT_UNIT): the levels on it
HEIGHT_UNIT = 0.1
#: The façades' pieces taken out of the gaps: `roofshell` sections and half sections
GAP_VARIANTS = 1 | 2 | 8
#: The hedge round the corridors in the meadow (`hedge_runs`): px out from their
#: rooms, closed against the tower's wall within HEDGE_GAP px of it; a section's length
#: (px: the hub's "hedge", 16 model units at 100 %, the props drawn PROP_SCALE bigger,
#: island1_map.py HUB_PROP_SCALE); the plants within HEDGE_CLEAR px of it removed
HEDGE_OUT = 10
HEDGE_GAP = 64
HEDGE_PX = 24
PROP_SCALE = 1.5
HEDGE_CLEAR = 6
HEDGE_CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder",
                 "pebbles", "deadwood", "log", "mushroom", "butterflies", "fern",
                 "pine", "reed", "reeds"}
#: Its image (served path, file), its size (px), its colours
TEXTURE = "assets/img/maps/rooftop-arena-climb.png"
TEXTURE_FILE = os.path.join(ASSETS, "img", "maps", "rooftop-arena-climb.png")
TEXTURE_SIZE = (64, 640)
NEON = "#28e0ff"
ASPHALT = [(28, 30, 64), (32, 34, 70), (36, 38, 78), (30, 32, 68)]
CHEVRON = (150, 240, 255)
CHEVRON_STEP = 26
EDGE = (40, 224, 255)
STRIPES = ((255, 70, 170), (30, 30, 36))
#: The faces' outward ways (map px, y south)
FACES = {"W": (-1, 0), "E": (1, 0), "N": (0, -1), "S": (0, 1)}


def climbing(spec):
    """The circuit has climbing lanes"""
    return "climb" in spec.get("roof", {})


def frames(spec):
    """Each lane's frame (map px): `u` its way up (into the tower), `e` along its edge
    (from its `from` to its `to`: u on its right, map y down), its edge's middle on the
    map (`edge`: its corridor's) and where it is drawn (`drawn`: at the tower's foot,
    RADIUS px out from the wall's foot)"""
    size = map_size(spec)
    roof = spec["roof"]
    climb = roof["climb"]
    middle = np.array((spec["x0"] + size / 2, spec["y0"] + size / 2), float)
    out = np.array(FACES[climb["face"]], float)
    u = -out
    along = np.abs(out[::-1])
    e = np.array((u[1], -u[0]))
    frames_ = []
    for off, corridor in zip(climb["lanes"], climb["corridors"]):
        drawn = middle + out * (roof["edge"] + 2 * RADIUS) + along * off
        start = middle + np.asarray(corridor, float)
        frames_.append({"u": u, "e": e, "edge": start + u * BEFORE, "drawn": drawn,
                        "middle": middle, "out": out})
    return frames_


def _local(frame, origin, X, Y):
    """Points (arrays, map px) in a frame from `origin`: along its edge (t), up (d)"""
    dx, dy = X - origin[0], Y - origin[1]
    e, u = frame["e"], frame["u"]
    return dx * e[0] + dy * e[1], dx * u[0] + dy * u[1]


def _grid(heights, cell, centre, reach):
    rows, cols = heights.shape
    i0 = max(0, int((centre[0] - reach) // cell))
    i1 = min(cols, int((centre[0] + reach) // cell) + 2)
    j0 = max(0, int((centre[1] - reach) // cell))
    j1 = min(rows, int((centre[1] + reach) // cell) + 2)
    J, I = np.mgrid[j0:j1, i0:i1]
    return J, I


def _level(v):
    return round(float(v) / HEIGHT_UNIT) * HEIGHT_UNIT


def pad_cells(spec, frame, shape, cell, margin=0.0):
    """The points (j, i) under a lane's flat start at the tower's foot (and PAD px
    round it, `margin` more), short of the tower's foot"""
    roof = spec["roof"]
    J, I = _grid(np.zeros(shape), cell, frame["drawn"], BEFORE + HALF + PAD + margin + 64)
    t, d = _local(frame, frame["drawn"], I * cell, J * cell)
    mx, my = frame["middle"]
    cheb = np.maximum(np.abs(I * cell - mx), np.abs(J * cell - my))
    on = (np.abs(t) <= HALF + PAD + margin) & (d >= -BEFORE - PAD - margin) & \
        (d <= RADIUS + cell) & (cheb > roof["edge"] + roof["fall"])
    return J[on], I[on]


def top_cells(spec, frame, shape, cell):
    """The deck's points under a lane's flat end"""
    J, I = _grid(np.zeros(shape), cell, frame["drawn"], 2 * RADIUS + AFTER + HALF + 32)
    t, d = _local(frame, frame["drawn"], I * cell, J * cell)
    on = (np.abs(t) <= HALF) & (d >= 2 * RADIUS + cell / 2) & (d <= 2 * RADIUS + AFTER)
    return J[on], I[on]


def lane_levels(spec, frame, heights, cell):
    """A lane's flat start's level, its deck's (px)"""
    jj, ii = pad_cells(spec, frame, heights.shape, cell)
    tj, ti = top_cells(spec, frame, heights.shape, cell)
    return _level(np.median(heights[jj, ii])), _level(np.median(heights[tj, ti]))


def depth_of(rise):
    """A lane's length past its edge: up its pipe, the wall, over its top, its flat end"""
    return math.pi * RADIUS + max(0.0, rise - 2 * RADIUS) + AFTER


def folds(spec, heights, cell):
    """The circuit's lanes as anti-gravity folds (features.json, island px), from the
    island's heights as laid"""
    if not climbing(spec):
        return []
    out = []
    for frame in frames(spec):
        base, deck = lane_levels(spec, frame, heights, cell)
        rise = deck - base
        edge, e = frame["edge"], frame["e"]
        shift = frame["drawn"] - edge
        out.append({
            "kind": "fold",
            "from": [round(float(v), 1) for v in edge - e * HALF],
            "to": [round(float(v), 1) for v in edge + e * HALF],
            "radius": RADIUS, "depth": round(depth_of(rise), 1),
            # (up: its wall rises past its edge)
            "angle": -90, "rise": round(rise, 1), "before": BEFORE,
            "shift": [round(float(v), 1) for v in shift], "base": round(base, 1),
            "texture": TEXTURE, "neon": NEON,
        })
    return out


def corridor_box(fold, room=ROOM, side=SIDE):
    """A lane's corridor and its room: (origin, e, u, t range, d range) on the map"""
    o = np.asarray(fold["from"], float)
    to = np.asarray(fold["to"], float)
    length = float(np.hypot(*(to - o)))
    e = (to - o) / length
    u = np.array((-e[1], e[0]))
    return o, e, u, (-side, length + side), (-fold["before"] - room, fold["depth"] + room)


def in_corridor(fold, x, y, margin=0.0):
    """Map points (arrays) in a lane's corridor or its room (`margin` px more)"""
    o, e, u, (t0, t1), (d0, d1) = corridor_box(fold)
    dx, dy = np.asarray(x, float) - o[0], np.asarray(y, float) - o[1]
    t, d = dx * e[0] + dy * e[1], dx * u[0] + dy * u[1]
    return (t >= t0 - margin) & (t <= t1 + margin) & (d >= d0 - margin) & \
        (d <= d1 + margin)


def kept_clear(spec, frame, fold, x, y, margin):
    """Map points (arrays) where no prop may stand: its corridor, its flat start at
    the tower's foot, its flat end on the deck (`margin` px more round)"""
    x, y = np.asarray(x, float), np.asarray(y, float)
    t, d = _local(frame, frame["drawn"], x, y)
    foot = (np.abs(t) <= HALF + margin) & (d >= -BEFORE - margin) & (d <= RADIUS)
    deck = (np.abs(t) <= HALF + margin) & (d >= 2 * RADIUS) & \
        (d <= 2 * RADIUS + AFTER + margin)
    return in_corridor(fold, x, y, margin) | foot | deck


def in_gap(frame, x, y):
    """Map points on a lane's gap in the façades (their sections' middles there)"""
    t, d = _local(frame, frame["drawn"], np.asarray(x, float), np.asarray(y, float))
    return (np.abs(t) < HALF) & (d > RADIUS) & (d < 2 * RADIUS + 24)


def hedge_runs(spec, laid):
    """The hedge's straight runs round a circuit's corridors (map px: pairs of
    points): a rectangle HEDGE_OUT px out from their rooms, its side facing the tower
    moved into the tower's wall when within HEDGE_GAP px of it (no alley left), off
    the tower's square (its walls close it there)"""
    corners = []
    for fold in laid:
        o, e, u, (t0, t1), (d0, d1) = corridor_box(fold)
        corners += [o + e * t + u * d for t in (t0, t1) for d in (d0, d1)]
    c = np.array(corners)
    x0, y0 = c.min(0) - HEDGE_OUT
    x1, y1 = c.max(0) + HEDGE_OUT
    size = map_size(spec)
    mx, my = spec["x0"] + size / 2, spec["y0"] + size / 2
    half = spec["roof"]["edge"] + spec["roof"]["fall"]
    tx0, ty0, tx1, ty1 = mx - half, my - half, mx + half, my + half
    across_x = x0 < tx1 and x1 > tx0
    across_y = y0 < ty1 and y1 > ty0
    if across_x and 0 <= ty0 - y1 <= HEDGE_GAP:
        y1 = ty0 + 4
    if across_x and 0 <= y0 - ty1 <= HEDGE_GAP:
        y0 = ty1 - 4
    if across_y and 0 <= tx0 - x1 <= HEDGE_GAP:
        x1 = tx0 + 4
    if across_y and 0 <= x0 - tx1 <= HEDGE_GAP:
        x0 = tx1 - 4
    legs = [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)),
            ((x0, y1), (x0, y0))]
    runs = []
    for (ax, ay), (bx, by) in legs:
        n = max(1, int(math.hypot(bx - ax, by - ay) // 2))
        ts = np.linspace(0, 1, n + 1)
        xs, ys = ax + (bx - ax) * ts, ay + (by - ay) * ts
        off = (xs <= tx0) | (xs >= tx1) | (ys <= ty0) | (ys >= ty1)
        k = 0
        while k <= n:
            if not off[k]:
                k += 1
                continue
            m = k
            while m <= n and off[m]:
                m += 1
            if ts[m - 1] - ts[k] > 0:
                runs.append(((xs[k], ys[k]), (xs[m - 1], ys[m - 1])))
            k = m
    return runs


def hedge(spec, laid, fin, props, prop_types, cell):
    """The hedge round a circuit's corridors laid (`hedge` sections, about HEDGE_PX
    long each, stretched to fit their run), the plants under it removed. Returns the
    props, the sections laid, the runs' samples on a road"""
    t_hedge = prop_types.index("hedge")
    out, segments = [], []
    for (ax, ay), (bx, by) in hedge_runs(spec, laid):
        length = math.hypot(bx - ax, by - ay)
        n = max(1, int(round(length / HEDGE_PX)))
        for k in range(n):
            sa = (ax + (bx - ax) * k / n, ay + (by - ay) * k / n)
            sb = (ax + (bx - ax) * (k + 1) / n, ay + (by - ay) * (k + 1) / n)
            dx, dy = sb[0] - sa[0], sb[1] - sa[1]
            rot = math.degrees(math.atan2(-dy, dx)) % 360
            scale = 100 / PROP_SCALE * (length / n) / 16
            segments.append((sa, sb))
            out.append([t_hedge, int(round((sa[0] + sb[0]) / 2)),
                        int(round((sa[1] + sb[1]) / 2)), int(round(scale)),
                        int(round(rot)) % 360])
    xy = np.array([[p[1], p[2]] for p in props], float).reshape(-1, 2)
    near = np.zeros(len(props), bool)
    on_road = 0
    rows, cols = fin["road"].shape
    for (ax, ay), (bx, by) in segments:
        near |= _segment_dist(xy[:, 0], xy[:, 1], ax, ay, bx, by) <= HEDGE_CLEAR
        for t in np.linspace(0, 1, 9):
            j = min(rows - 1, max(0, int(round((ay + (by - ay) * t) / cell))))
            i = min(cols - 1, max(0, int(round((ax + (bx - ax) * t) / cell))))
            on_road += bool(fin["road"][j, i])
    gone = {k for k in np.flatnonzero(near) if prop_types[props[k][0]] in HEDGE_CLEARED}
    props = [p for k, p in enumerate(props) if k not in gone]
    return props + out, len(out), on_road


def _segment_dist(px, py, ax, ay, bx, by):
    """The distance (px) from points (px, py) to the segment a-b"""
    dx, dy = bx - ax, by - ay
    t = np.clip(((px - ax) * dx + (py - ay) * dy) / max(1e-9, dx * dx + dy * dy), 0, 1)
    return np.hypot(px - ax - t * dx, py - ay - t * dy)


def lay_climbs(fin, props, prop_types, cell, circuits, margin=8):
    """The export's (last): each climbing lane's flat start's ground levelled (eased
    into the island's round it), the façades' sections across it taken out, the props
    in its corridor, on its flat start and its flat end removed (`margin` px round).
    Returns the props; fin["climbs"]: {circuit id: its folds}"""
    h = fin["h"]
    shell = prop_types.index("roofshell") if "roofshell" in prop_types else -1
    keep_types = {prop_types.index(t) for t in ("roofspire",) if t in prop_types}
    fin["climbs"] = {}
    for spec in circuits:
        if not climbing(spec):
            continue
        for frame in frames(spec):
            jj, ii = pad_cells(spec, frame, h.shape, cell)
            level = _level(np.median(h[jj, ii]))
            # (eased: the points round it drawn toward its level)
            ej, ei = pad_cells(spec, frame, h.shape, cell, EASE)
            t, d = _local(frame, frame["drawn"], ei * cell, ej * cell)
            outside = np.maximum(np.abs(t) - HALF - PAD, -d - BEFORE - PAD)
            w = np.clip(1 - outside / EASE, 0, 1)
            h[ej, ei] = h[ej, ei] * (1 - w) + level * w
            h[jj, ii] = level
        laid = folds(spec, h, cell)
        fin["climbs"][spec["id"]] = laid
        before = len(props)
        gaps = 0
        kept = []
        for p in props:
            x, y = p[1], p[2]
            if p[0] == shell and len(p) > 5 and p[5] & GAP_VARIANTS and \
                    any(in_gap(fr, x, y) for fr in frames(spec)):
                gaps += 1
                continue
            if p[0] not in keep_types and any(
                    kept_clear(spec, fr, fold, x, y, margin)
                    for fr, fold in zip(frames(spec), laid)):
                continue
            kept.append(p)
        props = kept
        removed = before - len(props) - gaps
        # (the hedge round the corridors in the meadow: their sides seen)
        props, sections, on_road = hedge(spec, laid, fin, props, prop_types, cell)
        print("climbs %s: %s; %d façade pieces out of the gaps, %d props removed; "
              "a hedge of %d sections round the corridors%s" % (
                  spec["id"], ", ".join(
                      "up %.0f px from %.0f px at (%.0f, %.0f), its corridor from "
                      "(%.0f, %.0f)" % (f["rise"], f["base"], fr["drawn"][0],
                                        fr["drawn"][1], f["from"][0], f["from"][1])
                      for f, fr in zip(laid, frames(spec))),
                  gaps, removed, sections,
                  ", %d of its points on a road" % on_road if on_road else ""))
    return props


def check(group, folds_, water, heights, props, prop_types, cell):
    """check_island.py's (through circuit_features.check): a circuit's lanes, each in
    its square, its corridor dry, its flat start and flat end flat at their levels, no
    prop kept clear of them. Returns the problems"""
    from circuits import CIRCUITS
    spec = next((c for c in CIRCUITS if c["id"] == group["id"]), None)
    problems = []
    if spec is None or not climbing(spec):
        return ["%s: climbing lanes but no `climb`" % group["id"]]
    x0, y0, x1, y1 = group["box"]
    for frame, fold in zip(frames(spec), folds_):
        where = "%s climbing lane at (%.0f, %.0f)" % (group["id"], *frame["drawn"])
        o, e, u, (t0, t1), (d0, d1) = corridor_box(fold)
        corners = [o + e * t + u * d for t in (t0, t1) for d in (d0, d1)]
        if not all(x0 <= c[0] <= x1 and y0 <= c[1] <= y1 for c in corners):
            problems.append("%s: its corridor out of its square" % where)
        J, I = _grid(heights, cell, o + e * (t1 / 2) + u * (d1 / 2),
                     (d1 - d0) + (t1 - t0))
        on = in_corridor(fold, I * cell, J * cell)
        if water[J[on], I[on]].any():
            problems.append("%s: its corridor in the water" % where)
        jj, ii = pad_cells(spec, frame, heights.shape, cell)
        tj, ti = top_cells(spec, frame, heights.shape, cell)
        if np.abs(heights[jj, ii] - fold["base"]).max() > 0.5:
            problems.append("%s: its flat start not at its level %.1f px (%.1f..%.1f)" % (
                where, fold["base"], heights[jj, ii].min(), heights[jj, ii].max()))
        if np.abs(heights[tj, ti] - fold["base"] - fold["rise"]).max() > 1.5:
            problems.append("%s: its deck not flat at %.1f px" % (
                where, fold["base"] + fold["rise"]))
        if props:
            xy = np.array([[p[1], p[2]] for p in props], float)
            near = kept_clear(spec, frame, fold, xy[:, 0], xy[:, 1], 0)
            for k in np.flatnonzero(near):
                name = prop_types[props[k][0]] if prop_types else props[k][0]
                if name != "roofspire":
                    problems.append("%s: a prop (%s) at (%.0f, %.0f) in its way" % (
                        where, name, xy[k, 0], xy[k, 1]))
    # The hedge round the corridors: no opening along its runs
    if props and prop_types and "hedge" in prop_types:
        t_hedge = prop_types.index("hedge")
        hedges = np.array([[p[1], p[2]] for p in props if p[0] == t_hedge],
                          float).reshape(-1, 2)
        holes = 0
        for (ax, ay), (bx, by) in hedge_runs(spec, folds_):
            for t in np.linspace(0, 1, max(2, int(math.hypot(bx - ax, by - ay) // 4))):
                x, y = ax + (bx - ax) * t, ay + (by - ay) * t
                if not len(hedges) or np.hypot(hedges[:, 0] - x,
                                               hedges[:, 1] - y).min() > HEDGE_PX:
                    holes += 1
        if holes:
            problems.append("%s: its corridors' hedge open (%d points)" % (
                group["id"], holes))
    return problems


def texture():
    """The lanes' image (see above)"""
    w, h = TEXTURE_SIZE
    J, I = np.mgrid[0:h, 0:w].astype(float)
    g = np.random.default_rng(2060)
    small = g.random((h // 2 + 1, w // 2 + 1))
    noise = np.kron(small, np.ones((2, 2)))[:h, :w]
    colors = np.array(ASPHALT, float)
    img = colors[np.minimum((noise * len(colors)).astype(int), len(colors) - 1)]
    across = I + 0.5 - w / 2
    # (chevrons pointing up the lane: rows from its flat start up to its flat end)
    chevron = (np.abs(across) <= HALF - 8) & \
        ((J - np.abs(across) * 0.8) % CHEVRON_STEP < 4)
    img = np.where(chevron[..., None], np.array(CHEVRON, float), img)
    edge = np.abs(across) >= HALF - 3
    img = np.where(edge[..., None], np.array(EDGE, float), img)
    # (hazard stripes across its two ends: the seams at the foot and on the deck)
    ends = (J < 6) | (J >= h - 6)
    stripe = ((I + J) // 6) % 2 == 0
    img = np.where((ends & stripe)[..., None], np.array(STRIPES[0], float), img)
    img = np.where((ends & ~stripe)[..., None], np.array(STRIPES[1], float), img)
    return np.clip(np.round(img), 0, 255).astype(np.uint8)


def selftest():
    """The frames: the lanes drawn at the door's face either side of it, their
    corridors in the tower's circuit square; a fold's profile reaching its deck"""
    from circuits import CIRCUITS
    spec = next(c for c in CIRCUITS if climbing(c))
    for frame in frames(spec):
        # (its way up into the tower, its edge's `to` on its left: u on its right)
        e, u = frame["e"], frame["u"]
        assert abs(-e[1] - u[0]) < 1e-9 and abs(e[0] - u[1]) < 1e-9
    h = np.full((1280, 1792), 37.0)
    size = map_size(spec)
    cx, cy = spec["x0"] + size / 2, spec["y0"] + size / 2
    j0, i0 = int((cy - 328) // 16), int((cx - 328) // 16)
    h[j0:int((cy + 328) // 16) + 1, i0:int((cx + 328) // 16) + 1] = 575.0
    laid = folds(spec, h, 16)
    assert len(laid) == 2 and all(f["rise"] == 538.0 and f["base"] == 37.0 for f in laid)
    assert abs(laid[0]["depth"] - (math.pi * 16 + 506 + 40)) < 0.1
    # (the hedge round the corridors: off the tower, closed against its wall)
    runs = hedge_runs(spec, laid)
    half = spec["roof"]["edge"] + spec["roof"]["fall"]
    assert runs
    for a, b in runs:
        for x, y in (a, b):
            assert max(abs(x - cx), abs(y - cy)) >= half - 1e-6
            assert not any(in_corridor(f, x, y, HEDGE_OUT - 1) for f in laid)
    print("facade_climb: OK")


if __name__ == "__main__":
    import sys
    if "--test" in sys.argv:
        selftest()
        sys.exit(0)
    Image.fromarray(texture()).save(TEXTURE_FILE, optimize=True)
    print("wrote %s" % TEXTURE_FILE)
