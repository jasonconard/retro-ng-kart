"""
Toit Néon's climbing lanes (« La Façade » on the island): two lanes up its tower's west
face, from the ground at its foot to its deck 520 px higher, either side of its main
door (circuits.py: the `roof`'s `climb`), driven both ways.

The engine's physics is flat (a kart's place on the map, its speed, the walls): a
lane is anti-gravity, as « La Façade » in the race (an `antiGravity` fold, engine/
world/antigravity.ts), the map unfolded. Its road is a straight strip of the map lying
where it stands, `under` the tower's deck (as Gorge rouage's wall under its plateau,
wall_fold.py): from its edge at the tower's foot on east at its foot's level (`base`),
only for the karts at that level (hub-climb.ts: the karts on the deck are 538 px
higher), its sides walls. It is drawn folded: its flat start on the ground at the
tower's foot (BEFORE px), a quarter pipe (RADIUS) up the wall, straight up, a bend over
the parapet (the same radius) and its flat end on the deck (AFTER px). Its top is a
seam: a kart going past it is moved on the map to where it is drawn, drawn where it was
(the camera too); a kart driving onto its flat end on the deck is moved into its sheet.
So the karts drive up a vertical wall and over the parapet onto the deck, or down from
it, in one go.

Laid by the island1_map.py export (`lay_climbs`, last, after every prop): the ground
under the lanes' flat starts levelled (BEFORE + PAD px out from the wall, PAD px either
side), the façades' sections across the lanes taken out (their gaps: the lanes' width,
`roofshell` 1, 2, 8 there), the props on the lanes' flat starts and on their flat ends
on the deck removed.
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
#: flat start and flat end (px), the room its sheet takes past its end (hub-climb.ts
#: CLIMB_ROOM), the ground levelled round its flat start (px)
HALF = 32
RADIUS = 16
BEFORE = 40
AFTER = 40
ROOM = 40
PAD = 16
#: The levelled ground eased into the island's over this far (px)
EASE = 32
#: The heights' step at run time (island1_map.py HEIGHT_UNIT): the levels on it
HEIGHT_UNIT = 0.1
#: The façades' pieces taken out of the gaps: `roofshell` sections and half sections
GAP_VARIANTS = 1 | 2 | 8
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
    (from its `from` to its `to`: u on its right, map y down), its edge's middle
    (`drawn`: at the tower's foot, RADIUS px out from the wall's foot)"""
    size = map_size(spec)
    roof = spec["roof"]
    climb = roof["climb"]
    middle = np.array((spec["x0"] + size / 2, spec["y0"] + size / 2), float)
    out = np.array(FACES[climb["face"]], float)
    u = -out
    along = np.abs(out[::-1])
    e = np.array((u[1], -u[0]))
    frames_ = []
    for off in climb["lanes"]:
        drawn = middle + out * (roof["edge"] + 2 * RADIUS) + along * off
        frames_.append({"u": u, "e": e, "drawn": drawn, "middle": middle, "out": out})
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
        edge, e = frame["drawn"], frame["e"]
        out.append({
            "kind": "fold",
            "from": [round(float(v), 1) for v in edge - e * HALF],
            "to": [round(float(v), 1) for v in edge + e * HALF],
            "radius": RADIUS, "depth": round(depth_of(rise), 1),
            # (up: its wall rises past its edge)
            "angle": -90, "rise": round(rise, 1), "before": BEFORE,
            # (unfolded where it stands, under the deck)
            "shift": [0.0, 0.0], "base": round(base, 1), "under": True,
            "texture": TEXTURE, "neon": NEON,
        })
    return out


def kept_clear(frame, x, y, margin):
    """Map points (arrays) where no prop may stand: its flat start at the tower's
    foot, its flat end on the deck (`margin` px more round)"""
    x, y = np.asarray(x, float), np.asarray(y, float)
    t, d = _local(frame, frame["drawn"], x, y)
    foot = (np.abs(t) <= HALF + margin) & (d >= -BEFORE - margin) & (d <= RADIUS)
    deck = (np.abs(t) <= HALF + margin) & (d >= 2 * RADIUS) & \
        (d <= 2 * RADIUS + AFTER + margin)
    return foot | deck


def in_gap(frame, x, y):
    """Map points on a lane's gap in the façades (their sections' middles there)"""
    t, d = _local(frame, frame["drawn"], np.asarray(x, float), np.asarray(y, float))
    return (np.abs(t) < HALF) & (d > RADIUS) & (d < 2 * RADIUS + 24)


def lay_climbs(fin, props, prop_types, cell, circuits, margin=8):
    """The export's (last): each climbing lane's flat start's ground levelled (eased
    into the island's round it), the façades' sections across it taken out, the props
    on its flat start and its flat end removed (`margin` px round).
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
                    kept_clear(fr, x, y, margin) for fr in frames(spec)):
                continue
            kept.append(p)
        props = kept
        removed = before - len(props) - gaps
        print("climbs %s: %s; %d façade pieces out of the gaps, %d props removed" % (
            spec["id"], ", ".join(
                "up %.0f px from %.0f px at (%.0f, %.0f)" % (
                    f["rise"], f["base"], fr["drawn"][0], fr["drawn"][1])
                for f, fr in zip(laid, frames(spec))),
            gaps, removed))
    return props


def check(group, folds_, water, heights, props, prop_types, cell):
    """check_island.py's (through circuit_features.check): a circuit's lanes, each
    sheet under its tower's deck (its room past its end too), dry, its flat start and
    flat end flat at their levels, no prop on them. Returns the problems"""
    from circuits import CIRCUITS
    spec = next((c for c in CIRCUITS if c["id"] == group["id"]), None)
    problems = []
    if spec is None or not climbing(spec):
        return ["%s: climbing lanes but no `climb`" % group["id"]]
    edge = spec["roof"]["edge"]
    for frame, fold in zip(frames(spec), folds_):
        where = "%s climbing lane at (%.0f, %.0f)" % (group["id"], *frame["drawn"])
        # (its edge where it stands, its sheet and its room past it within the tower)
        middle = (np.asarray(fold["from"]) + np.asarray(fold["to"])) / 2
        end = frame["drawn"] + frame["u"] * (fold["depth"] + ROOM)
        if not fold.get("under") or np.abs(middle - frame["drawn"]).max() > 1 or \
                np.abs(end - frame["middle"]).max() > edge:
            problems.append("%s: its sheet not under its deck" % where)
        J, I = _grid(heights, cell, frame["drawn"], BEFORE + HALF)
        t, d = _local(frame, frame["drawn"], I * cell, J * cell)
        on = (np.abs(t) <= HALF) & (d >= -BEFORE) & (d <= 0)
        if water[J[on], I[on]].any():
            problems.append("%s: its flat start in the water" % where)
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
            near = kept_clear(frame, xy[:, 0], xy[:, 1], 0)
            for k in np.flatnonzero(near):
                name = prop_types[props[k][0]] if prop_types else props[k][0]
                if name != "roofspire":
                    problems.append("%s: a prop (%s) at (%.0f, %.0f) in its way" % (
                        where, name, xy[k, 0], xy[k, 1]))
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
    """The frames: the lanes at the door's face either side of it, their sheets under
    the tower's deck; a fold's profile reaching its deck"""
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
    # (their sheets under the deck, their rooms too)
    for f in laid:
        assert f["under"] and f["shift"] == [0.0, 0.0]
        assert f["from"][0] + f["depth"] + ROOM <= cx + spec["roof"]["edge"]
    print("facade_climb: OK")


if __name__ == "__main__":
    import sys
    if "--test" in sys.argv:
        selftest()
        sys.exit(0)
    Image.fromarray(texture()).save(TEXTURE_FILE, optimize=True)
    print("wrote %s" % TEXTURE_FILE)
