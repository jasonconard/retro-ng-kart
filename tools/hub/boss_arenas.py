"""
The bosses' arenas (island.json's "bosses"): a flat, clear disc of the island where a
boss fight is played under a dome, as the races of the island (hub-boss.ts). The first
one: the Sand Serpent's (« Serpent des sables »), in the great desert (the notebook's
« desert » zone: the fight unlocks there once its time trial, drift and jump challenges
have a bronze medal at least, boss-catalog.ts).

The disc is chosen among the desert's points (the biome as exported) whose whole disc
of ARENA_RADIUS + MARGIN px is desert, off the roads, the water, the lava and the
bridges, far from the sites and the circuits' squares: the flattest ones (their
heights' spread), one of the BEST drawn with `np.random.default_rng(SEED + 6900)`. Its
ground is then levelled towards its mean (no step for the serpent's jumps, smooth over
EDGE px beyond the disc) and every prop in it removed (nothing else moves).

The second: Wukong's (« Wukong »), in the sakura hills (the notebook's « sakura »
zone): his clearing is not searched here but planned before the late paths
(bamboo_grove.py `plan`: its trail one of them, its own random numbers SEED + 9100),
its ground levelled and its props removed as the Serpent's, then dressed
(bamboo_grove.py `dress`, SEED + 9101: the bamboo grove, the ruined shrine, the
perches; its arena also lists its `perches` and its `temple`). The Serpent's draws
come first and are untouched.

The third: Bourbeux's (« Le Grand Bourbeux »), in the swamp (the notebook's « sud »
zone): a clearing chosen by hand (bourbeux_glade.py: its trees, its glowing reeds, its
`puddles`), levelled and cleared as the others, after them.

The fourth: the Azure Dragon's (« Dragon azur »), on the sandstone pillars' plateau (the
notebook's « gres » zone): a small terrace chosen by hand (dragon_terrace.py: its stones,
its pines, its paper lanterns), levelled and cleared as the others. The fight is up
in the sky. Its land is raised after everything else: place_dragon_terrace, called once
it is (sandstone_biome.py), not place_boss_arenas.

The fourth: the Eagle's (« L'Aigle des cimes »), in the peaks (the notebook's « montagne »
zone): a disc chosen by hand (eagle_aerie.py), its floor's height given with it.

island1_map.py's export calls place_boss_arenas last of the props, before the region
files are written.
"""

import numpy as np

import bamboo_grove
import bourbeux_glade
import dragon_terrace
import eagle_aerie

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
    # (his clearing planned with its trail: bamboo_grove.py)
    # (his zone the bamboo grove's since it became a biome, bamboo_biome.py; his
    # clearing planned in the sakura hills before it was repainted)
    {"id": "wukong", "name": "Wukong", "biome": "sakura", "zone": "bambou"},
    {"id": "bourbeux", "name": "Le Grand Bourbeux", "biome": "swamp", "zone": "sud"},
    {"id": "aigle", "name": "L'Aigle des cimes", "biome": "rock", "zone": "montagne"},
]
#: The one whose land comes later (place_dragon_terrace)
DRAGON = {"id": "dragon-azur", "name": "Terrasse du Dragon", "zone": "gres"}

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _disc(radius, cell):
    r = int(np.ceil(radius / cell))
    jj, ii = np.mgrid[-r:r + 1, -r:r + 1]
    inside = np.hypot(jj, ii) * cell <= radius
    return jj[inside], ii[inside]


def place_boss_arenas(props, prop_types, heights, attrs, biomes, names, sites,
                      squares, cell, seed, planned=None, trail_half=13, grove_seed=0,
                      lantern_seed=0, glade_seed=0, aerie_seed=0):
    """
    The props with the arenas' removed, the arenas: [{id, name, zone, x, y, radius,
    direction}]. `heights` (px, the exported grid) is levelled in place under each
    arena; `squares`: the circuits' boxes (x0, y0, x1, y1, px). `planned`: by id, the
    arenas chosen before (bamboo_grove.py plan: x, y, radius, direction, path), dressed
    with `grove_seed`'s numbers (their perches and temple added), their paper lanterns
    hung with `lantern_seed`'s (bamboo_grove.lanterns)
    """
    planned = planned or {}
    rng = np.random.default_rng(seed)
    rows, cols = biomes.shape
    blocked = (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0
    dj, di = _disc(ARENA_RADIUS + MARGIN, cell)
    fj, fi = _disc(ARENA_RADIUS, cell)
    arenas = []
    for boss in BOSSES:
        if boss["id"] in planned or boss["id"] == "wukong":
            grove = planned.get(boss["id"])
            if grove is None:
                print("boss arena %s: WARNING not planned" % boss["id"])
                continue
            props, arena = _planned_arena(props, prop_types, heights, attrs, biomes,
                                          names, boss, grove, cell, trail_half,
                                          grove_seed)
            props = bamboo_grove.lanterns(props, prop_types, attrs, grove,
                                          arena["temple"], cell, trail_half,
                                          lantern_seed)
            arenas.append(arena)
            continue
        if boss["id"] == "bourbeux":
            props, arena = _glade(props, prop_types, heights, attrs, boss, cell,
                                  glade_seed)
            arenas.append(arena)
            continue
        if boss["id"] == "aigle":
            props, arena = _aerie(props, prop_types, heights, attrs, boss, cell,
                                  aerie_seed)
            arenas.append(arena)
            continue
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
        mean = _level(heights, x, y, ARENA_RADIUS, cell)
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


def _level(heights, x, y, radius, cell):
    """The ground levelled towards the disc's mean (smoothly over EDGE px beyond it),
    in place: the mean (px)"""
    rows, cols = heights.shape
    fj, fi = _disc(radius, cell)
    j0, i0 = int(y // cell), int(x // cell)
    mean = float(heights[j0 + fj, i0 + fi].mean())
    r = int(np.ceil((radius + EDGE) / cell))
    for j in range(max(0, j0 - r), min(rows, j0 + r + 1)):
        for i in range(max(0, i0 - r), min(cols, i0 + r + 1)):
            d = np.hypot(j - j0, i - i0) * cell
            t = np.clip((d - radius) / EDGE, 0, 1)
            w = 1 - t * t * (3 - 2 * t)
            heights[j, i] = heights[j, i] * (1 - w) + mean * w
    return mean


def _glade(props, prop_types, heights, attrs, boss, cell, seed):
    """Bourbeux's clearing (bourbeux_glade.py): levelled, cleared, dressed; the props
    and the arena with its puddles"""
    glade = bourbeux_glade.GLADE
    x, y, radius = glade["x"], glade["y"], glade["radius"]
    fj, fi = _disc(radius + MARGIN / 2, cell)
    under = attrs[int(y // cell) + fj, int(x // cell) + fi]
    if (under & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("boss arena %s: WARNING water or a road on its floor" % boss["id"])
    mean = _level(heights, x, y, radius, cell)
    kept = [p for p in props if np.hypot(p[1] - x, p[2] - y) > radius + 12]
    print("boss arena %s: at (%d, %d), levelled to %.1f px, %d props removed" % (
        boss["id"], x, y, mean, len(props) - len(kept)))
    props = bourbeux_glade.dress(kept, prop_types, attrs, cell, seed)
    return props, {"id": boss["id"], "name": boss["name"], "zone": boss["zone"],
                   "x": x, "y": y, "radius": radius, "direction": glade["direction"],
                   "puddles": bourbeux_glade.puddles()}


def place_dragon_terrace(props, prop_types, heights, attrs, cell, seed):
    """The Azure Dragon's terrace (dragon_terrace.py): its ground levelled in place in
    `heights` (px), cleared, dressed; the props and the arena"""
    boss = DRAGON
    terrace = dragon_terrace.TERRACE
    x, y, radius = terrace["x"], terrace["y"], terrace["radius"]
    fj, fi = _disc(radius + MARGIN / 2, cell)
    under = attrs[int(y // cell) + fj, int(x // cell) + fi]
    if (under & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
        print("boss arena %s: WARNING water or a road on its floor" % boss["id"])
    mean = _level(heights, x, y, radius, cell)
    kept = [p for p in props if np.hypot(p[1] - x, p[2] - y) > radius + 12]
    print("boss arena %s: at (%d, %d), levelled to %.1f px, %d props removed" % (
        boss["id"], x, y, mean, len(props) - len(kept)))
    props = dragon_terrace.dress(kept, prop_types, attrs, cell, seed)
    return props, {"id": boss["id"], "name": boss["name"], "zone": boss["zone"],
                   "x": x, "y": y, "radius": radius,
                   "direction": terrace["direction"]}


def _aerie(props, prop_types, heights, attrs, boss, cell, seed):
    """The Eagle's aerie (eagle_aerie.py): levelled, cleared, dressed; the props and the
    arena with its floor's height"""
    aerie = eagle_aerie.AERIE
    x, y, radius = aerie["x"], aerie["y"], aerie["radius"]
    mean = _level(heights, x, y, radius + MARGIN / 3, cell)
    eagle_aerie.ramp(heights, mean, cell)
    kept = [p for p in props if np.hypot(p[1] - x, p[2] - y) > radius + 26]
    print("boss arena %s: at (%d, %d), levelled to %.1f px, %d props removed" % (
        boss["id"], x, y, mean, len(props) - len(kept)))
    props = eagle_aerie.dress(kept, prop_types, attrs, cell, seed)
    return props, {"id": boss["id"], "name": boss["name"], "zone": boss["zone"],
                   "x": x, "y": y, "radius": radius, "direction": aerie["direction"],
                   "floor": round(mean, 2)}


def _planned_arena(props, prop_types, heights, attrs, biomes, names, boss, grove, cell,
                   trail_half, seed):
    """An arena chosen before (bamboo_grove.py plan): its ground levelled, its props
    removed, its grove dressed round it; the props and the arena"""
    x, y, radius = grove["x"], grove["y"], grove["radius"]
    fj, fi = _disc(radius, cell)
    floor = heights[int(y // cell) + fj, int(x // cell) + fi]
    spread = float(floor.max() - floor.min())
    mean = _level(heights, x, y, radius, cell)
    kept = [p for p in props if np.hypot(p[1] - x, p[2] - y) > radius + MARGIN / 2]
    print("boss arena %s: at (%d, %d), floor spread %.1f px levelled to %.1f px, "
          "%d props removed" % (boss["id"], x, y, spread, mean, len(props) - len(kept)))
    props, perches, temple = bamboo_grove.dress(kept, prop_types, attrs, biomes, names,
                                                grove, cell, trail_half, seed)
    return props, {"id": boss["id"], "name": boss["name"], "zone": boss["zone"],
                   "x": int(x), "y": int(y), "radius": int(radius),
                   "direction": int(grove["direction"]), "perches": perches,
                   "temple": temple}
