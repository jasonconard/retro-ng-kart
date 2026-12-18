"""
The bosses' arenas (island.json's "bosses"): a flat, clear disc of the island where a
boss fight is played under a dome, as the races of the island (hub-boss.ts). The first
one: the Sand Serpent's (« Serpent des sables »), in the great desert (the notebook's
« desert » zone: the fight unlocks there once 80 % of its places and animals are found,
boss-catalog.ts).

The disc is chosen among the desert's points (the biome as exported) whose whole disc
of ARENA_RADIUS + MARGIN px is desert, off the roads, the water, the lava and the
bridges, far from the sites and the circuits' squares: the flattest ones (their
heights' spread), one of the BEST drawn with `np.random.default_rng(SEED + 6900)`. Its
ground is then levelled towards its mean (no step for the serpent's jumps, smooth over
EDGE px beyond the disc) and every prop in it removed (nothing else moves).

island1_map.py's export calls place_boss_arenas last of the props, before the region
files are written.
"""

import numpy as np

#: The arena's floor (px): where the kart drives, the dome a little beyond
ARENA_RADIUS = 230
#: Clear ground round it (px): no road, no water, nothing but the biome
MARGIN = 60
#: The levelled ground's edge (px): from the disc's mean back to the ground's own
EDGE = 80
#: Far from the sites (their arches, pads) and the circuits' squares (px)
SITE_AWAY = 700
#: Candidates every so many cells; the drawn one among the flattest
STEP = 6
BEST = 8

#: The bosses laid, their biome, their notebook zone
BOSSES = [
    {"id": "sand-serpent", "name": "Serpent des sables", "biome": "desert",
     "zone": "desert"},
]

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _disc(radius, cell):
    r = int(np.ceil(radius / cell))
    jj, ii = np.mgrid[-r:r + 1, -r:r + 1]
    inside = np.hypot(jj, ii) * cell <= radius
    return jj[inside], ii[inside]


def place_boss_arenas(props, prop_types, heights, attrs, biomes, names, sites,
                      squares, cell, seed):
    """
    The props with the arenas' removed, the arenas: [{id, name, zone, x, y, radius,
    direction}]. `heights` (px, the exported grid) is levelled in place under each
    arena; `squares`: the circuits' boxes (x0, y0, x1, y1, px).
    """
    rng = np.random.default_rng(seed)
    rows, cols = biomes.shape
    blocked = (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0
    dj, di = _disc(ARENA_RADIUS + MARGIN, cell)
    fj, fi = _disc(ARENA_RADIUS, cell)
    arenas = []
    for boss in BOSSES:
        own = biomes == names.index(boss["biome"])
        found = []
        reach = int(np.ceil((ARENA_RADIUS + MARGIN) / cell))
        for j in range(reach, rows - reach, STEP):
            for i in range(reach, cols - reach, STEP):
                if not own[j, i]:
                    continue
                x, y = i * cell, j * cell
                if any(np.hypot(s["x"] - x, s["y"] - y) < SITE_AWAY for s in sites):
                    continue
                if any(x0 - SITE_AWAY < x < x1 + SITE_AWAY and
                       y0 - SITE_AWAY < y < y1 + SITE_AWAY
                       for x0, y0, x1, y1 in squares):
                    continue
                if not own[j + dj, i + di].all() or blocked[j + dj, i + di].any():
                    continue
                floor = heights[j + fj, i + fi]
                found.append((float(floor.max() - floor.min()), x, y))
        if not found:
            print("boss arena %s: WARNING no clear disc in the %s" % (
                boss["id"], boss["biome"]))
            continue
        found.sort()
        spread, x, y = found[int(rng.integers(0, min(BEST, len(found))))]
        # The ground levelled towards the disc's mean (smoothly beyond it)
        j0, i0 = y // cell, x // cell
        mean = float(heights[j0 + fj, i0 + fi].mean())
        r = int(np.ceil((ARENA_RADIUS + EDGE) / cell))
        for j in range(max(0, j0 - r), min(rows, j0 + r + 1)):
            for i in range(max(0, i0 - r), min(cols, i0 + r + 1)):
                d = np.hypot(j - j0, i - i0) * cell
                t = np.clip((d - ARENA_RADIUS) / EDGE, 0, 1)
                w = 1 - t * t * (3 - 2 * t)
                heights[j, i] = heights[j, i] * (1 - w) + mean * w
        kept = [p for p in props
                if np.hypot(p[1] - x, p[2] - y) > ARENA_RADIUS + MARGIN / 2]
        direction = int(rng.integers(0, 360))
        print("boss arena %s: at (%d, %d), floor spread %.1f px levelled to %.1f px, "
              "%d props removed" % (boss["id"], x, y, spread, mean,
                                    len(props) - len(kept)))
        props = kept
        arenas.append({"id": boss["id"], "name": boss["name"], "zone": boss["zone"],
                       "x": int(x), "y": int(y), "radius": ARENA_RADIUS,
                       "direction": direction})
    return props, arenas
