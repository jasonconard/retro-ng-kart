"""
The Azure Dragon's terrace (« Terrasse du Dragon », the sandstone pillars' boss): a flat
round of the plateau south of the Dragon's Falls (chosen by hand: off the roads, the
water, the cliffs and the zone's challenges' lines, their time trial 280 px away). The fight itself is up in the sky, on cloud rails (azure-dragon.ts,
azure-dragon-view.ts): the terrace is where it is started and seen from, so it is small.
boss_arenas.py levels it and removes its props; dressed here:

- broken sandstone stumps, tallest facing the way in, twisted pines between them, a few
  boulders at their feet;
- paper lanterns on their posts (`bamboogrove` POST), by twos: the ring read at night;
- the way in, open toward the road (GATE), two lanterns on its sides.

Its own random numbers, last of the arenas: the others don't move.
"""

import math

import numpy as np

import bamboo_grove
import sandstone_biome

#: The terrace's middle, its floor's radius (px); the way the kart faces (degrees: it
#: heads to (sin, cos)), from the side of the road
TERRACE = {"x": 27032, "y": 20536, "radius": 120, "direction": 166}
#: The stumps: how many round, px beyond the floor, their scale (far from, facing the gate)
STUMPS, STUMP_AWAY, STUMP_SCALE = 11, 40, (58, 112)
#: The pines and the boulders: how many, px beyond the floor, their scale
PINES, PINE_AWAY, PINE_SCALE = 14, (30, 74), (105, 150)
ROCKS, ROCK_AWAY, ROCK_SCALE = 16, (18, 34), (60, 115)
#: The lanterns: how many round, px beyond the floor
LANTERNS, LANTERN_AWAY = 10, 13
#: The way in: nothing this near its axis (px each side), its lanterns there
GATE, GATE_LANTERNS = 46, 40

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _way():
    """The unit vector from the middle toward the way in (the kart comes from there)"""
    d = math.radians(TERRACE["direction"])
    return -math.sin(d), -math.cos(d)


def dress(props, prop_types, attrs, cell, seed):
    """The props with the terrace's stones, pines and lanterns (its floor clear)"""
    rng = np.random.default_rng(seed)
    x0, y0, radius = TERRACE["x"], TERRACE["y"], TERRACE["radius"]
    gx, gy = _way()
    hard = (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0
    stone, lantern = prop_types.index("sandstoneprop"), prop_types.index("bamboogrove")
    gate = math.atan2(gy, gx)
    out = []

    def put(kind, a, away, scale, rot, hue, wide):
        x, y = x0 + math.cos(a) * away, y0 + math.sin(a) * away
        rx, ry = x - x0, y - y0
        if rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE + wide:
            return
        if hard[int(round(y / cell)), int(round(x / cell))]:
            return
        if any(math.hypot(x - q[1], y - q[2]) < wide + q[6] for q in out):
            return
        out.append([kind, int(round(x)), int(round(y)), int(scale), int(rot) % 360, hue,
                    wide])

    def toward(a):
        """The rotation whose front (+y of the model) looks at the middle"""
        return round(bamboo_grove.facing(-math.cos(a), -math.sin(a)))

    # (the lanterns first: evenly round, half a step from the way in)
    for k in range(LANTERNS):
        a = gate + (k + 0.5) / LANTERNS * 2 * math.pi
        put(lantern, a, radius + LANTERN_AWAY, 110, toward(a), bamboo_grove.POST, 4)
    for k in range(STUMPS):
        a = gate + (k + 0.5 + rng.uniform(-0.14, 0.14)) / STUMPS * 2 * math.pi
        facing = (1 - math.cos(a - gate)) / 2
        scale = STUMP_SCALE[0] + (STUMP_SCALE[1] - STUMP_SCALE[0]) * facing
        put(stone, a, radius + STUMP_AWAY + rng.uniform(-6, 6),
            scale * rng.uniform(0.92, 1.08), rng.integers(360), sandstone_biome.STUMP,
            20)
    for kind, count, (b0, b1), (s0, s1), wide in (
            (sandstone_biome.PINE, PINES, PINE_AWAY, PINE_SCALE, 9),
            (sandstone_biome.BOULDER, ROCKS, ROCK_AWAY, ROCK_SCALE, 7)):
        for k in range(count):
            a = gate + (k + rng.uniform(-0.4, 0.4)) / count * 2 * math.pi
            put(stone, a, radius + rng.uniform(b0, b1), rng.uniform(s0, s1),
                rng.integers(360), kind, wide)
    # (the way in's two lanterns, their arms over it)
    nx, ny = -gy, gx
    for side in (-1, 1):
        x = x0 + gx * (radius + 34) + nx * side * GATE_LANTERNS
        y = y0 + gy * (radius + 34) + ny * side * GATE_LANTERNS
        out.append([lantern, int(round(x)), int(round(y)), 120,
                    round(bamboo_grove.facing(-nx * side, -ny * side)) % 360,
                    bamboo_grove.POST, 4])
    # (the plateau's own plants and stones under the new ones or in the way in gone)
    kept = []
    for p in props:
        rx, ry = p[1] - x0, p[2] - y0
        if math.hypot(rx, ry) < radius + 130:
            if rx * gx + ry * gy > 0 and abs(rx * gy - ry * gx) < GATE:
                continue
            if any(math.hypot(p[1] - q[1], p[2] - q[2]) < q[6] + 8 for q in out):
                continue
        kept.append(p)
    print("dragon's terrace: %d stones, pines and lanterns, %d props under them removed" % (
        len(out), len(props) - len(kept)))
    return kept + [q[:6] for q in out]


def check(info, h, attrs, props):
    """An exported island's terrace: (problems, report). Its arena listed, its floor flat,
    dry and clear, off the roads, its lanterns round it, its way in open"""
    problems = []
    types, cell = info["propTypes"], info["cell"]
    arena = next((b for b in info.get("bosses", []) if b["id"] == "dragon-azur"), None)
    if arena is None:
        return ["dragon's terrace: its arena missing"], {}
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    k = int(radius // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    on = np.hypot(fj, fi) * cell <= radius - cell
    j, i = int(round(y / cell)) + fj[on], int(round(x / cell)) + fi[on]
    if np.ptp(h[j, i]) > 1.0:
        problems.append("dragon's terrace: its floor %.1f px uneven" % np.ptp(h[j, i]))
    if (attrs[j, i] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("dragon's terrace: water, lava or a road on its floor")
    near = min(math.hypot(p[0] - x, p[1] - y) for road in info["roads"] for p in road)
    if near < radius + 60:
        problems.append("dragon's terrace: a road %d px from its middle" % near)
    inside = [types[p[0]] for p in props if math.hypot(p[1] - x, p[2] - y) < radius]
    if inside:
        problems.append("dragon's terrace: on its floor: %s" % sorted(set(inside)))
    gx, gy = _way()
    ring = [(types[p[0]], p[1] - x, p[2] - y) for p in props
            if math.hypot(p[1] - x, p[2] - y) < radius + 90 and
            types[p[0]] in ("sandstoneprop", "bamboogrove")]
    lanterns = sum(1 for kind, _, _ in ring if kind == "bamboogrove")
    if lanterns < 8:
        problems.append("dragon's terrace: %d lanterns round it" % lanterns)
    if any(kind == "sandstoneprop" and rx * gx + ry * gy > 0 and
           abs(rx * gy - ry * gx) < GATE - 10 for kind, rx, ry in ring):
        problems.append("dragon's terrace: a stone in its way in")
    return problems, {"dragon's terrace": "%d stones and pines, %d lanterns" % (
        len(ring) - lanterns, lanterns)}
