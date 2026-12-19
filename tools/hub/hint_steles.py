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


def place_hint_steles(props, prop_types, heights, attrs, biomes, names, roads,
                      all_roads, road_halves, sites, cell, seed):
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
    for spec in STELES:
        site = next((s for s in sites if s["id"] == spec["site"]), None)
        if site is None:
            print("hint stele %s: WARNING its site %s is not on the island" % (
                spec["id"], spec["site"]))
            continue
        own = biomes == names.index(spec["biome"])
        found = []
        for road in roads:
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
                        if any(math.hypot(x - o["x"], y - o["y"]) < SITE_KEEP
                               for o in sites):
                            continue
                        dist = math.hypot(x - site["x"], y - site["y"])
                        if not spec["near"] <= dist <= spec["far"]:
                            continue
                        ground = heights[j + fj, i + fi]
                        spread = float(ground.max() - ground.min())
                        if spread > FLAT:
                            continue
                        rj = int(round(on[1] / cell))
                        ri = int(round(on[0] / cell))
                        if abs(float(heights[rj, ri]) - float(heights[j, i])) > STEP:
                            continue
                        if len(solid) and np.hypot(*(solid - [x, y]).T).min() < PROP_KEEP:
                            continue
                        if _clearance(x, y, seg_a, seg_b, seg_k, halves) < ROAD_KEEP:
                            continue
                        score = spread + abs(dist - AIM) / 400.0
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
                  spec["id"], x, y, dist, spec["site"], spread, rx, ry,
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
    if len(listed) != len(STELES) or len(placed) != len(listed):
        problems.append("hint steles: %d in island.json, %d props (expected %d)" % (
            len(listed), len(placed), len(STELES)))
    fj, fi = _disc(FLAT_R, cell)
    rows, cols = attrs.shape
    report = []
    for stele in listed:
        spec = next((s for s in STELES if s["id"] == stele.get("id")), None)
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
        if float(ground.max() - ground.min()) > FLAT + 0.5:
            problems.append("hint stele %s at (%d, %d): not on flat ground (%.1f px)" % (
                spec["id"], x, y, float(ground.max() - ground.min())))
        site = next((s for s in info["sites"] if s["id"] == spec["site"]), None)
        if site is None:
            problems.append("hint stele %s: its site %s missing" % (spec["id"],
                                                                     spec["site"]))
            continue
        d = math.hypot(x - site["x"], y - site["y"])
        if not spec["near"] <= d <= spec["far"]:
            problems.append("hint stele %s at (%d, %d): %d px from %s (%d to %d)" % (
                spec["id"], x, y, d, spec["site"], spec["near"], spec["far"]))
        report.append("%s (%d, %d) %d px from %s" % (spec["id"], x, y, d, spec["site"]))
    return problems, {"hint_steles": ", ".join(report)}
