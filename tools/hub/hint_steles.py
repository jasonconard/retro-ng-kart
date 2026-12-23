"""
The hint steles (island.json's "hintSteles"): a carved stone by the roadside telling, in
a short poem, where and when a rare animal shows itself. The kart driving by (within
~80 px, hint-steles.ts) opens its card; the first reading writes the hint into the
notebook (carnet.service.ts readHint). The first one: the white fox's (« Renard blanc »),
by a road of the Collines sakura far from its shrine (highlands_west.py's
« Sanctuaire du Renard blanc », hw-sanctuaire).

- `hintstele` (one prop each, at SCALE): a low-poly stone stele on its plinth, a glyph
  glowing softly in azure on both faces, engraved lines under it (hub-props.ts
  hintStele). It stops the kart (island.ts SOLID_PROPS).
- Its spot: by one of the island's roads (not a trail, not a circuit: a road one drives
  along), OFF px from its centreline on either side, between NEAR and FAR px from its
  site (the shrine), in its biome all round (BIOME_KEEP px), off the roads, trails,
  water, lava and bridges (ROAD_KEEP px from every ribbon's edge), on flat ground
  (FLAT px of spread within FLAT_R px, the road beside it no more than STEP px higher
  or lower: seen from it), away from the sites (SITE_KEEP) and from every prop that is
  not a plant (PROP_KEEP: the signposts, the buildings). The candidates sorted by their
  flatness and their distance's gap to AIM px; one of the BEST drawn with
  `np.random.default_rng(SEED + 8600)`. Turned to face the road; the plants within
  CLEAR px removed.

island1_map.py's export calls place_hint_steles last of the props (after the bosses'
arenas: the ground as written), before the region files are written: nothing else
moves.
"""

import math

import numpy as np

#: The steles: their id, the species they hint at (carnet-catalog.ts), its site (the
#: place it lives by), the biome the stele stands in, its distance from the site (px)
STELES = [
    {"id": "stele-renard-blanc", "species": "renard-blanc", "site": "hw-sanctuaire",
     "biome": "sakura", "near": 1500, "far": 3000},
]
#: Les suivantes (`more`), posées une fois tous les décors en place : elles ne déplacent
#: rien. `at` : le lieu de l'animal s'il n'est pas un site de l'île ; `aim`, `flat` :
#: ceux de cette stèle
MORE_STELES = [
    {"id": "stele-mouton-nuage", "species": "mouton-nuage", "at": (12810, 10566),
     "biome": "meadow", "near": 500, "far": 3000, "aim": 1300},
    {"id": "stele-yeti-timide", "species": "yeti-timide", "at": (16080, 2976),
     "biome": "snow", "near": 400, "far": 3000, "aim": 1100, "flat": 8.0},
    {"id": "stele-macareux-pirate", "species": "macareux-pirate", "at": (27460, 9840),
     "biome": "basalt", "near": 300, "far": 2600, "aim": 1000, "flat": 8.0,
     # (une côte étroite, sans grande route : au bord de son chemin d'accès)
     "sites": 160, "paths": True},
    {"id": "stele-bebe-dinosaure", "species": "bebe-dinosaure", "at": (15743, 12065),
     "biome": "desert", "near": 400, "far": 3000, "aim": 1200},
    {"id": "stele-pigeon-dore", "species": "pigeon-dore", "at": (3922, 12360),
     "biome": "city", "near": 200, "far": 3000, "aim": 900, "sites": 200, "flat": 6.0},
    {"id": "stele-dragon-bambou", "species": "dragon-bambou", "at": (2805, 6220),
     # (loin de la clairière du Roi singe)
     "biome": "bamboo", "near": 200, "far": 3000, "aim": 900,
     "avoid": (3344, 5328, 420), "flat": 6.0, "sites": 160,
     "paths": True},
    {"id": "stele-cerf-spores", "species": "cerf-spores", "at": (14681, 7342),
     "biome": "mushroom", "near": 300, "far": 3000, "aim": 1000, "flat": 6.0},
    {"id": "stele-ours-moussu", "species": "ours-moussu", "at": (9799, 7102),
     "biome": "forest", "near": 500, "far": 3000, "aim": 1200, "flat": 6.0},
    {"id": "stele-mammouth-fantome", "species": "mammouth-fantome", "at": (15400, 4370),
     # (aucune route dans la toundra : sur celle de la taïga, au sud)
     "biome": "taiga", "near": 300, "far": 3500, "aim": 1200, "flat": 8.0, "sites": 160},
    {"id": "stele-phenix-cendre", "species": "phenix-cendre", "at": (24453, 4123),
     "biome": "volcano", "near": 250, "far": 4000, "aim": 900, "flat": 10.0, "sites": 160,
     "paths": True},
    {"id": "stele-dragon-cascade", "species": "dragon-cascade", "at": (27440, 19700),
     # (loin du départ du défi des piliers)
     "avoid": (27232, 20744, 170),
     "biome": "sandstone", "near": 250, "far": 3000, "aim": 700, "flat": 8.0,
     "sites": 160, "paths": True},
    {"id": "stele-singe-musicien", "species": "singe-musicien", "at": (27232, 20736),
     "biome": "sandstone", "near": 250, "far": 3000, "aim": 700, "flat": 8.0,
     "sites": 160, "paths": True},
    {"id": "stele-axolotl-lanterne", "species": "axolotl-lanterne", "at": (10888, 17181),
     "biome": "swamp", "near": 250, "far": 3000, "aim": 800, "flat": 6.0},
    # (le littoral : une bande étroite, au bord de ses chemins)
    {"id": "stele-baleine-etoiles", "species": "baleine-etoiles", "at": (24563, 1914),
     "biome": "beach", "near": 200, "far": 5000, "aim": 900, "flat": 9.0, "sites": 160,
     "paths": True},
    {"id": "stele-bernard-kart", "species": "bernard-kart", "at": (10654, 1780),
     "biome": "beach", "near": 150, "far": 2500, "aim": 900, "flat": 9.0, "sites": 100,
     "paths": True},
    {"id": "stele-tortue-ile", "species": "tortue-ile", "at": (18800, 20800),
     "biome": "beach", "near": 200, "far": 4000, "aim": 1500, "flat": 9.0, "sites": 100,
     "paths": True},
    {"id": "stele-perroquet-fantome", "species": "perroquet-fantome", "at": (26239, 17745),
     "biome": "beach", "near": 150, "far": 3000, "aim": 900, "flat": 9.0, "sites": 100,
     "paths": True},
]
#: The model's scale (%): ~27 px high, ~13 px wide (hub-props.ts HINT_STELE)
SCALE = 100
#: px from the road's centreline (its half 26, the stele's half ~7, a margin)
OFF = 58
#: Its distance from the site aimed at (px): the middle of the ring
AIM = 2250
#: px kept from every ribbon's edge (roads, trails, circuits)
ROAD_KEEP = 20
#: Its biome all round within this (px)
BIOME_KEEP = 48
#: Flat: the ground's spread within FLAT_R px at most FLAT px; the road's ground beside
#: it within STEP px of its foot
FLAT_R = 28
FLAT = 3.0
STEP = 5.0
#: px from the sites (their arches, their dressing), from the props not plants
SITE_KEEP = 450
PROP_KEEP = 36
#: The plants removed round its foot (px)
CLEAR = 22
#: Samples along the roads (px), the best drawn among
SAMPLE = 24
BEST = 6
#: The plants (and small things) a stele may stand among
PLANTS = {"oak", "birch", "pine", "snowpine", "palm", "jungletree", "sakura",
          "cactus", "deadtree", "bush", "grass", "flowers", "rock", "pebbles",
          "deadwood", "log", "mushroom", "butterflies", "fern", "reed", "reeds",
          "woodland", "bones", "glowshroom", "glowcluster", "bamboo"}
#: The creatures moved in the shader: they wander, they block nothing
LOOSE = {"birds", "butterflies", "fish", "crabs", "squirrel", "monkey", "fox", "owl",
         "frog", "hare", "parrot", "bat", "macaque", "duck", "pigeon"}

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _disc(radius, cell):
    r = int(np.ceil(radius / cell))
    jj, ii = np.mgrid[-r:r + 1, -r:r + 1]
    inside = np.hypot(jj, ii) * cell <= radius
    return jj[inside], ii[inside]


def _segments(roads):
    """Every ribbon's segments: (a, b) arrays of [x, y] px, and their index's road"""
    a, b, k = [], [], []
    for n, road in enumerate(roads):
        pts = np.asarray(road, float)[:, :2]
        if len(pts) < 2:
            continue
        a.append(pts[:-1])
        b.append(pts[1:])
        k.append(np.full(len(pts) - 1, n))
    return np.concatenate(a), np.concatenate(b), np.concatenate(k)


def _clearance(x, y, seg_a, seg_b, seg_k, halves):
    """The smallest distance from (x, y) to a ribbon's edge (negative: on one)"""
    d = seg_b - seg_a
    t = np.clip(((x - seg_a[:, 0]) * d[:, 0] + (y - seg_a[:, 1]) * d[:, 1]) /
                np.maximum((d * d).sum(1), 1e-9), 0, 1)
    px = seg_a[:, 0] + t * d[:, 0] - x
    py = seg_a[:, 1] + t * d[:, 1] - y
    return float((np.hypot(px, py) - halves[seg_k]).min())


def _home(spec, sites):
    """Le lieu de l'animal d'une stèle : son point, ou son site (None : absent)"""
    if "at" in spec:
        return {"x": spec["at"][0], "y": spec["at"][1]}
    return next((s for s in sites if s["id"] == spec["site"]), None)


def place_hint_steles(props, prop_types, heights, attrs, biomes, names, roads,
                      all_roads, road_halves, sites, cell, seed, specs=STELES):
    """
    The props with the steles added (the plants under them removed), the steles:
    [{id, species, x, y, direction}]. `heights`: the exported grid (px); `roads`: the
    island's roads (px polylines: where a stele stands by); `all_roads`, `road_halves`:
    every ribbon the engine draws and its half width (kept clear); `sites`: island.json's.
    """
    rng = np.random.default_rng(seed)
    rows, cols = attrs.shape
    kind = prop_types.index("hintstele")
    blocked = (attrs & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) != 0
    seg_a, seg_b, seg_k = _segments(all_roads)
    halves = np.asarray(road_halves, float)
    bj, bi = _disc(BIOME_KEEP, cell)
    fj, fi = _disc(FLAT_R, cell)
    solid = np.array([[p[1], p[2]] for p in props
                      if prop_types[p[0]] not in PLANTS and
                      prop_types[p[0]] not in LOOSE], float).reshape(-1, 2)
    steles = []
    for spec in specs:
        site = _home(spec, sites)
        flat = spec.get("flat", FLAT)
        if site is None:
            print("hint stele %s: WARNING its site %s is not on the island" % (
                spec["id"], spec.get("site")))
            continue
        own = biomes == names.index(spec["biome"])
        found = []
        for road in all_roads if spec.get("paths") else roads:
            pts = np.asarray(road, float)[:, :2]
            for a, b in zip(pts[:-1], pts[1:]):
                length = float(np.hypot(*(b - a)))
                if length < 1:
                    continue
                t = (b - a) / length
                n = np.array([-t[1], t[0]])
                for s in np.arange(0, length, SAMPLE):
                    on = a + t * s
                    d = math.hypot(on[0] - site["x"], on[1] - site["y"])
                    if not spec["near"] + OFF <= d <= spec["far"] - OFF:
                        continue
                    for side in (1, -1):
                        x, y = on + n * side * OFF
                        j, i = int(round(y / cell)), int(round(x / cell))
                        reach = int(np.ceil(BIOME_KEEP / cell)) + 1
                        if not (reach <= j < rows - reach and reach <= i < cols - reach):
                            continue
                        if not own[j + bj, i + bi].all() or blocked[j + fj, i + fi].any():
                            continue
                        if any(math.hypot(x - o["x"], y - o["y"]) <
                               spec.get("sites", SITE_KEEP) for o in sites):
                            continue
                        ax, ay, clear = spec.get("avoid", (0, 0, 0))
                        if math.hypot(x - ax, y - ay) < clear:
                            continue
                        dist = math.hypot(x - site["x"], y - site["y"])
                        if not spec["near"] <= dist <= spec["far"]:
                            continue
                        ground = heights[j + fj, i + fi]
                        spread = float(ground.max() - ground.min())
                        if spread > flat:
                            continue
                        rj = int(round(on[1] / cell))
                        ri = int(round(on[0] / cell))
                        if abs(float(heights[rj, ri]) - float(heights[j, i])) > STEP:
                            continue
                        if len(solid) and np.hypot(*(solid - [x, y]).T).min() < PROP_KEEP:
                            continue
                        if _clearance(x, y, seg_a, seg_b, seg_k, halves) < ROAD_KEEP:
                            continue
                        score = spread + abs(dist - spec.get("aim", AIM)) / 400.0
                        found.append((score, float(x), float(y), float(on[0]),
                                      float(on[1]), dist, spread))
        if not found:
            print("hint stele %s: WARNING no spot by a road of the %s" % (
                spec["id"], spec["biome"]))
            continue
        found.sort()
        # (the best ones are neighbours: one drawn among the BEST spots apart)
        best = []
        for cand in found:
            if all(math.hypot(cand[1] - o[1], cand[2] - o[2]) > 120 for o in best):
                best.append(cand)
            if len(best) == BEST:
                break
        _, x, y, rx, ry, dist, spread = best[int(rng.integers(0, len(best)))]
        x, y = int(round(x)), int(round(y))
        rot = int(round(facing(rx - x, ry - y))) % 360
        kept = [p for p in props
                if not (prop_types[p[0]] in PLANTS and
                        math.hypot(p[1] - x, p[2] - y) < CLEAR)]
        print("hint stele %s: at (%d, %d), %d px from %s, ground spread %.1f px, "
              "facing its road at (%d, %d), %d plants removed" % (
                  spec["id"], x, y, dist, spec.get("site", "its place"), spread, rx, ry,
                  len(props) - len(kept)))
        props = kept + [[kind, x, y, SCALE, rot]]
        steles.append({"id": spec["id"], "species": spec["species"], "x": x, "y": y,
                       "direction": rot})
    return props, steles


def check(info, h, attrs, biomes, props):
    """An exported island's hint steles: (problems, report). Each one in island.json
    and its prop at its place, in its biome, off the roads, the water and the lava, on
    flat ground, between its distances from its site"""
    cell = info["cell"]
    types = info["propTypes"]
    names = [b["id"] for b in info["biomes"]]
    problems = []
    if "hintstele" not in types:
        return ["hint steles: hintstele not among the island's prop types"], {}
    kind = types.index("hintstele")
    listed = info.get("hintSteles") or []
    placed = [p for p in props if p[0] == kind]
    if len(listed) != len(STELES + MORE_STELES) or len(placed) != len(listed):
        problems.append("hint steles: %d in island.json, %d props (expected %d)" % (
            len(listed), len(placed), len(STELES + MORE_STELES)))
    fj, fi = _disc(FLAT_R, cell)
    rows, cols = attrs.shape
    report = []
    for stele in listed:
        spec = next((s for s in STELES + MORE_STELES if s["id"] == stele.get("id")), None)
        if spec is None:
            problems.append("hint stele %s: unknown" % stele.get("id"))
            continue
        x, y = stele["x"], stele["y"]
        if not any(p[1] == x and p[2] == y for p in placed):
            problems.append("hint stele %s: no prop at (%d, %d)" % (spec["id"], x, y))
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        jj = np.clip(j + fj, 0, rows - 1)
        ii = np.clip(i + fi, 0, cols - 1)
        if (np.asarray(attrs)[jj, ii] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)).any():
            problems.append("hint stele %s at (%d, %d): on a road, the water or the "
                            "lava" % (spec["id"], x, y))
        b = int(biomes[j, i])
        if b >= len(names) or names[b] != spec["biome"]:
            problems.append("hint stele %s at (%d, %d): out of the %s" % (
                spec["id"], x, y, spec["biome"]))
        ground = np.asarray(h)[jj, ii]
        if float(ground.max() - ground.min()) > spec.get("flat", FLAT) + 0.5:
            problems.append("hint stele %s at (%d, %d): not on flat ground (%.1f px)" % (
                spec["id"], x, y, float(ground.max() - ground.min())))
        site = _home(spec, info["sites"])
        if site is None:
            problems.append("hint stele %s: its site %s missing" % (spec["id"],
                                                                     spec.get("site")))
            continue
        d = math.hypot(x - site["x"], y - site["y"])
        if not spec["near"] <= d <= spec["far"]:
            problems.append("hint stele %s at (%d, %d): %d px from %s (%d to %d)" % (
                spec["id"], x, y, d, spec.get("site", "its place"), spec["near"], spec["far"]))
        report.append("%s (%d, %d) %d px from %s" % (
            spec["id"], x, y, d, spec.get("site", "its place")))
    return problems, {"hint_steles": ", ".join(report)}
