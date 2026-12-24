"""
The Eagle of the peaks' aerie (« L'Aigle des cimes », the mountains' boss): a flat disc of
the peaks chosen by hand (no water, no road, no trail within 90 px of its floor), levelled
and cleared by boss_arenas.py, dressed here: boulders and pines round it, open toward the
kart's way in (GATE).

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
#: The way in: nothing this near its axis (px each side)
GATE = 62

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def dress(props, prop_types, attrs, cell, seed):
    """The props with the aerie's ring (its floor clear)"""
    rng = np.random.default_rng(seed)
    x0, y0, radius = AERIE["x"], AERIE["y"], AERIE["radius"]
    d = math.radians(AERIE["direction"])
    gx, gy = -math.sin(d), -math.cos(d)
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
    d = math.radians(arena["direction"])
    gx, gy = -math.sin(d), -math.cos(d)
    ring = [(p[1] - x, p[2] - y) for p in props if types[p[0]] in ("boulder", "snowpine")
            and math.hypot(p[1] - x, p[2] - y) < radius + 110]
    if any(rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE - 20 for rx, ry in ring):
        problems.append("eagle's aerie: something in its way in")
    return problems, {"eagle's aerie": "floor at %.1f px, %d boulders and pines, a trail at "
                                       "%d px" % (arena.get("floor", 0), len(ring), near)}
