"""
The Kraken's cove (« Le Kraken », the basalt coast's boss): its arena is out at sea, off
the coast, under nothing but water: no ground levelled, no prop removed. Laid here:

- its arena in island.json's `bosses` (its middle, its radius, the kart's way in): the
  same numbers as the game's own (engine/hub/boss/kraken-cove.ts, which adds it to an
  island exported without it; kraken-cove.spec.ts compares them);
- its landmarks, beyond the dome so that nothing stands in the fight: three groups of
  basalt organs rising out of the sea (`basaltprop` ORGAN, STUMPS), at the arena's north,
  east and south, unevenly wide: one always knows which way the shore is;
- the channel from the end of its pier to the dome, red and green buoys (`portprop` 64,
  128, lit at night) as Neon Harbour's.

The pier itself is a deck of the game's (kraken-cove.ts krakenPier). Its own random
numbers, after the others' props: nothing else moves.
"""

import math

import numpy as np

ARENA = {"id": "kraken", "name": "Le Kraken", "zone": "basalte",
         "x": 28240, "y": 11930, "radius": 300, "direction": 90}
#: The pier's end, where it is called from (px)
DOOR = (27878, 11400)
ORGAN, STUMPS = 1, 2
RED, GREEN = 64, 128
#: Beyond the arena's floor (px): the dome 26 px past it
CLEAR = 60
#: The groups of organs: their way from the middle (degrees, 0 east, 90 south), columns
GROUPS = ((-70, 5), (8, 7), (100, 6))
#: The buoys' pairs along the channel, half its width (px)
PAIRS, HALF = 3, 34

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _wet(attrs, cell, x, y):
    j, i = int(round(y / cell)), int(round(x / cell))
    return 0 <= j < attrs.shape[0] and 0 <= i < attrs.shape[1] and \
        bool(attrs[j, i] & A_WATER)


def build(props, prop_types, attrs, cell, seed):
    """The props with the cove's, its arena"""
    rng = np.random.default_rng(seed)
    x0, y0, radius = ARENA["x"], ARENA["y"], ARENA["radius"]
    t_organ, t_buoy = prop_types.index("basaltprop"), prop_types.index("portprop")
    out = []

    def put(kind, x, y, scale, variant):
        if _wet(attrs, cell, x, y):
            out.append([kind, int(x), int(y), int(scale), int(rng.integers(360)),
                        variant])

    for way, count in GROUPS:
        for k in range(count):
            a = math.radians(way + (k - (count - 1) / 2) * 7.5 + rng.uniform(-1.5, 1.5))
            away = radius + CLEAR + 26 + rng.uniform(0, 60)
            # (the tallest in the group's middle)
            tall = 1 - abs(k - (count - 1) / 2) / count
            put(t_organ, x0 + math.cos(a) * away, y0 + math.sin(a) * away,
                170 + 150 * tall + rng.uniform(-15, 15), ORGAN)
            put(t_organ, x0 + math.cos(a + 0.05) * (away - 14),
                y0 + math.sin(a + 0.05) * (away - 14), rng.uniform(110, 160), STUMPS)
    dx, dy = x0 - DOOR[0], y0 - DOOR[1]
    far = math.hypot(dx, dy)
    ux, uy = dx / far, dy / far
    for k in range(PAIRS):
        along = 50 + (far - radius - CLEAR - 50) * k / (PAIRS - 1)
        for side, variant in ((1, RED), (-1, GREEN)):
            put(t_buoy, DOOR[0] + ux * along - uy * HALF * side,
                DOOR[1] + uy * along + ux * HALF * side, 150, variant)
    print("kraken's cove: %d organs and buoys on the sea" % len(out))
    return props + out, dict(ARENA)


def check(info, attrs, props):
    """An exported island's cove: (problems, report). Its arena listed, all sea, nothing
    in it, its organs round it, its channel's buoys there"""
    arena = next((b for b in info.get("bosses", []) if b["id"] == "kraken"), None)
    if arena is None:
        return ["the kraken's cove: its arena missing"], {}
    problems = []
    types, cell = info["propTypes"], info["cell"]
    x, y, radius = arena["x"], arena["y"], arena["radius"]
    k = int((radius + CLEAR) // cell)
    fj, fi = np.mgrid[-k:k + 1, -k:k + 1]
    on = np.hypot(fj, fi) * cell <= radius + CLEAR
    under = attrs[int(round(y / cell)) + fj[on], int(round(x / cell)) + fi[on]]
    if not (under & A_WATER).all() or (under & (A_ROAD | A_BRIDGE | A_LAVA)).any():
        problems.append("the kraken's cove: not all sea")
    near = [(types[p[0]], math.hypot(p[1] - x, p[2] - y), p[5] if len(p) > 5 else 0)
            for p in props if abs(p[1] - x) < 700 and abs(p[2] - y) < 700]
    inside = sorted({name for name, d, _ in near if d < radius + CLEAR - 10})
    if inside:
        problems.append("the kraken's cove: in its arena: %s" % inside)
    organs = sum(1 for name, d, v in near
                 if name == "basaltprop" and v == ORGAN and d < radius + 160)
    buoys = sum(1 for name, _, v in near if name == "portprop" and v in (RED, GREEN))
    if organs < 15 or buoys != 2 * PAIRS:
        problems.append("the kraken's cove: %d organs, %d buoys" % (organs, buoys))
    return problems, {"kraken's cove": "%d organs, %d buoys" % (organs, buoys)}
