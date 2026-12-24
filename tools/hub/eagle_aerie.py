"""
The Eagle of the peaks' aerie (« L'Aigle des cimes », the mountains' boss): a flat disc of
the peaks chosen by hand (no water, no road, no trail within 90 px of its floor), levelled
and cleared by boss_arenas.py, dressed here: boulders and pines round it, open to the south
(GATE), where a gentle ramp comes up from the trail (`ramp`: the peaks' own slopes round it
are too steep for a kart).

What stands ON its floor (the shelter rocks, the perches, the nest's spire and its marked
wall) is the game's own (src/app/engine/hub/boss/aerie.ts), worked out from the arena's
middle, radius and direction; the arena also gives its floor's height (`floor`, px), which
those rocks stand on. Its own random numbers, last of the arenas: the others don't move.
"""

import math

import numpy as np

#: Its middle, its floor's radius (px); the kart's way in (degrees: it heads to (sin, cos)):
#: west, toward the highest peaks and the nest
AERIE = {"x": 21360, "y": 3440, "radius": 240, "direction": 270}
#: The ring round it: (type, how many, px beyond the floor (from, to), scale)
RING = [("boulder", 26, (34, 58), (90, 150)), ("snowpine", 22, (62, 104), (95, 140)),
        ("rock", 30, (28, 84), (80, 140))]
#: The way up: from this point of the trail to its floor, level this far each side of its
#: axis, back to the ground's own over RAMP_EDGE px; nothing within GATE px of the axis
TRAIL = (21442, 3870)
RAMP_HALF, RAMP_EDGE = 30, 42
GATE = 50

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _way():
    """The way up's axis, from the floor's middle to the trail: (gx, gy), its length"""
    dx, dy = TRAIL[0] - AERIE["x"], TRAIL[1] - AERIE["y"]
    far = math.hypot(dx, dy)
    return dx / far, dy / far, far


def ramp(heights, floor, cell):
    """The way up, laid in `heights` (px, in place) once the floor is levelled at `floor`"""
    gx, gy, far = _way()
    start = AERIE["radius"] + 14
    low = float(heights[int(round(TRAIL[1] / cell)), int(round(TRAIL[0] / cell))])
    r = int(far / cell) + 4
    j0, i0 = int(AERIE["y"] // cell), int(AERIE["x"] // cell)
    for j in range(j0 - r, j0 + r + 1):
        for i in range(i0 - r, i0 + r + 1):
            rx, ry = i * cell - AERIE["x"], j * cell - AERIE["y"]
            along, side = rx * gx + ry * gy, abs(rx * gy - ry * gx)
            if not start < along < far or side > RAMP_HALF + RAMP_EDGE:
                continue
            t = (along - start) / (far - start)
            s = min(1, max(0, (side - RAMP_HALF) / RAMP_EDGE))
            w = (1 - s * s * (3 - 2 * s)) * min(1, (1 - t) * 8)
            heights[j, i] = heights[j, i] * (1 - w) + (floor + (low - floor) * t) * w


def grade(h, cell):
    """The way up's steepest step (height / distance), on an exported island"""
    gx, gy, far = _way()
    path = [float(h[int(round((AERIE["y"] + gy * d) / cell)),
                    int(round((AERIE["x"] + gx * d) / cell))])
            for d in np.arange(AERIE["radius"] - 30, far + 1, cell)]
    return max(a - b for a, b in zip(path, path[2:])) / (2 * cell)


def dress(props, prop_types, attrs, cell, seed):
    """The props with the aerie's ring (its floor clear)"""
    rng = np.random.default_rng(seed)
    x0, y0, radius = AERIE["x"], AERIE["y"], AERIE["radius"]
    gx, gy, _ = _way()
    hard = (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0

    def gate(rx, ry):
        return rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE

    out = []
    for kind, count, (b0, b1), (s0, s1) in RING:
        for k in range(count):
            a = (k + rng.uniform(-0.35, 0.35)) / count * 2 * math.pi
            away = radius + rng.uniform(b0, b1)
            x, y = x0 + math.cos(a) * away, y0 + math.sin(a) * away
            scale, rot = rng.uniform(s0, s1), rng.integers(360)
            if gate(x - x0, y - y0) or hard[int(round(y / cell)), int(round(x / cell))]:
                continue
            if any(math.hypot(q[1] - x, q[2] - y) < 15 for q in out):
                continue
            out.append([prop_types.index(kind), int(x), int(y), int(scale), int(rot), 0])
    spots = np.array([(p[1], p[2]) for p in out], float)
    reach = radius + 120
    kept = []
    for p in props:
        rx, ry = p[1] - x0, p[2] - y0
        near = abs(rx) < reach and abs(ry) < reach
        if near and (gate(rx, ry) or
                     np.min(np.hypot(spots[:, 0] - p[1], spots[:, 1] - p[2])) < 14):
            continue
        kept.append(p)
    print("eagle's aerie: %d boulders and pines, %d props under them removed" % (
        len(out), len(props) - len(kept)))
    return kept + out


def check(info, h, attrs, props):
    """An exported island's aerie: (problems, report). Its arena listed with its floor's
    height, flat and dry, no trail across it, nothing standing on it, its way in open"""
    problems = []
    types, cell = info["propTypes"], info["cell"]
    arena = next((b for b in info.get("bosses", []) if b["id"] == "aigle"), None)
    if arena is None:
        return ["eagle's aerie: its arena missing"], {}
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    k = int(radius // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    on = np.hypot(fj, fi) * cell <= radius - cell
    j, i = int(round(y / cell)) + fj[on], int(round(x / cell)) + fi[on]
    if np.ptp(h[j, i]) > 1.0:
        problems.append("eagle's aerie: its floor %.1f px uneven" % np.ptp(h[j, i]))
    if abs(float(h[j, i].mean()) - arena.get("floor", -999)) > 1.0:
        problems.append("eagle's aerie: its floor's height is not the ground's")
    if (attrs[j, i] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("eagle's aerie: water, lava or a road on its floor")
    near = min(math.hypot(p[0] - x, p[1] - y) for road in info["roads"] for p in road)
    if near < radius + 60:
        problems.append("eagle's aerie: a road or a trail %d px from its middle" % near)
    inside = [types[p[0]] for p in props if math.hypot(p[1] - x, p[2] - y) < radius]
    if inside:
        problems.append("eagle's aerie: on its floor: %s" % sorted(set(inside)))
    gx, gy, _ = _way()
    steep = grade(h, cell)
    if steep > 0.35:
        problems.append("eagle's aerie: its way up too steep for a kart (%.2f)" % steep)
    ring = [(p[1] - x, p[2] - y) for p in props if types[p[0]] in ("boulder", "snowpine")
            and math.hypot(p[1] - x, p[2] - y) < radius + 110]
    if any(rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE - 20 for rx, ry in ring):
        problems.append("eagle's aerie: something in its way in")
    return problems, {"eagle's aerie": "floor at %.1f px, %d boulders and pines, a trail at "
                                       "%d px, its way up %.0f %% at most" % (
                                           arena.get("floor", 0), len(ring), near,
                                           steep * 100)}
