"""
The poorest biomes' animals: the wildlife counted per biome (animals and species per
km², /tmp/fauna/biomes.txt in its night's notes), the three emptiest lands of the
island given a species of their own each, and a few of the existing ones where they
were missing. Purely decorative as the rest (no obstacle, no AI, no physics): the
engine moves them in their vertex shader (hub-wildlife.ts, hub-props.ts FAUNA), the
notebook lists them (carnet-catalog.ts).

- `pigeon`: three pigeons pecking round a bench of Retro City (the city's streets'
  and its park's benches: `streetprop`'s variant 1, city_streets.py, city_park.py),
  beside it on its line (the street's benches face the carriageway: the flock kept on
  the sidewalk, off the curb), on its side freer of the other furniture; now and then the three fly off together, a round over the bench,
  and land again (the city: 2 animals a km², 2 species, before them);
- `salamander`: a fire salamander, black and yellow, crawling slow rounds on the
  cinders by the lava of the forge valley (forge_valley.py's canals and pools) and,
  fewer, by the volcano's lava (the forge valley: 3 a km², 1 species);
- `snail`: a giant snail gliding very slowly on the mushroom forest's moss, its eye
  stalks waving, its shell amber, blue or pink (the mushroom forest: no animal on its
  ground by day, its bats out at night only).

And more of the existing ones where they were missing (DENSER): jerboas in the desert
(only on the south-west's red lands before), bats over the forge valley at night.

Nothing on a road or a path, a circuit's square, round a site, by anything built or
in the water or the lava; APART px from every other animal on the ground (the ones
placed before included). Sizes as wildlife.py's rule (3.5 px a metre, the small ones
bigger than life): a pigeon ~2 px long, a salamander ~4.3 px with its tail, a giant
snail ~4.5 px (a snail the size of a dog: the mushrooms' forest is giant too).

Its random numbers: `np.random.default_rng(SEED + 6500 + n)` (n: 0 the grids, 1 the
turns, scales and hues, 2 the benches chosen); its own draws, after every other animal:
nothing else moves (wildlife.py's draws change with the props' list, not these).

island1_map.py's export calls `wildlife` after open_lands.py's animals; check_island.py
calls `check`.
"""

import math

import numpy as np
from scipy import ndimage

FAUNA = ("pigeon", "salamander", "snail")
#: The animals already on the island (kept APART from)
ANIMALS = ("squirrel", "monkey", "crocodile", "scorpion", "reindeer", "fox", "owl",
           "frog", "flamingo", "turtle", "lizard", "ibex", "hare", "parrot", "penguin",
           "marmot", "dipper", "marsbot", "jerboa", "yak", "wolf", "macaque", "duck",
           "crabs") + FAUNA
#: What does not keep the animals off (low, soft, in the air; the mushroom forest's
#: small glowing caps and clusters)
SOFT = ("grass", "flowers", "pebbles", "deadwood", "fern", "bones", "reeds", "lilypads",
        "glowreed", "birds", "butterflies", "fish", "crabs", "wisps", "bat", "foam",
        "glowcluster", "glowshroom", "eagle", "falcon", "owl", "parrot", "squirrel",
        "monkey")
#: The plants and stones: their foot kept off by TRUNK_CLEAR px only; anything else is
#: built (a forge, a crucible, a wagon, a lamppost...): kept off by BUILT_CLEAR
TRUNKS = ("pine", "snowpine", "oak", "birch", "palm", "jungletree", "cactus", "deadtree",
          "rock", "boulder", "bush", "basalt", "glowgiant", "glowtall", "mushroom",
          "crystal", "reed", "log")
TRUNK_CLEAR = 20.0
BUILT_CLEAR = 44.0
ROAD_CLEAR = 26.0  # px beyond a road's or a path's edge
SITE_CLEAR = 170.0  # px round a site
TRACK_REACH = 3  # cells round a circuit's square
APART = 70.0  # px between two animals on the ground

#: The pigeons: by the city's benches (streetprop's variant BENCH), beside the bench
#: on its own line (px at its scale 100: this far along its x, on the side kept freer
#: of the other furniture; this far in front, its front +y: the street's benches face
#: the carriageway, the flock kept on the sidewalk, city_streets.py FURNITURE), one
#: bench at most per grid square of this size kept so often, PIGEON_MOST flocks at
#: most; (scale from, to), hues
BENCH = 1
PIGEON_SIDE = 10.0
PIGEONS = (0.0, 300, 0.55, (56, 62), (0, 1, 2))
#: The furniture a flock keeps off (px from its spot), its side chosen by
PIGEON_FURNITURE = ("streetprop", "busstop", "lamppost", "trafficlight", "birch")
PIGEON_ROOM = 8.0
PIGEON_MOST = 40
#: Their road clearance: the city's own streets are the carriageways' decals (no road:
#: the pigeons on their sidewalks), the island's roads through it kept off this far
PIGEON_ROAD_CLEAR = 14.0
#: The salamanders: biome -> (keep by the lava, keep elsewhere), this many px from the
#: lava's edge at most to be "by" it; grid px, the steepest ground, scales, hues
SALAMANDERS = ({"forgevalley": (0.9, 0.45), "volcano": (0.6, 0.0)}, 160.0, 190, 0.35,
               (60, 68), (0, 1))
#: Their lava kept off this many px (the lava bites)
LAVA_CLEAR = 18.0
#: The snails: on the mushroom forest's ground, grid px, keep, the steepest ground,
#: scales, hues (the shell: amber, blue, pink)
SNAILS = ("mushroom", 300, 0.36, 0.35, (64, 72), (0, 1, 2))
#: More of the existing ones: kind -> (biome, keep, grid px, the steepest ground,
#: scales, hues, along the slope, on the ground (False: in the air, not kept APART))
DENSER = {
    "jerboa": ("desert", 0.22, 560, 0.3, (58, 66), (0, 1), True, True),
    "bat": ("forgevalley", 0.6, 480, 9.0, (32, 40), (0, 1), False, False),
}


def wildlife(fin, names, props, prop_types, cell, roads, road_halves, sites, seed):
    """The poorest biomes' animals: [type, x, y, scale, turn, hue] (`props`: the
    island's others, read: what they keep off, the benches; `roads`: every road and
    path, map px, `road_halves` their half widths)"""
    from wildlife import _road_mask
    grids = np.random.default_rng(seed)
    draws = np.random.default_rng(seed + 1)
    benches = np.random.default_rng(seed + 2)
    biome = fin["biome"]
    rows, cols = biome.shape
    wet = fin["water"] | fin["lava"]
    is_biome = {name: biome == k for k, name in enumerate(names)}

    def at(x, y):
        return (np.clip(np.round(np.asarray(y) / cell).astype(int), 0, rows - 1),
                np.clip(np.round(np.asarray(x) / cell).astype(int), 0, cols - 1))

    off_tracks = ndimage.binary_dilation(fin["road"] | fin["bridge"], iterations=1)
    off_tracks |= ndimage.binary_dilation(fin["circuit"], iterations=TRACK_REACH)
    if "hole" in fin:
        off_tracks |= fin["hole"]
    far = np.ones((rows, cols), bool)
    for s in sites:
        far[at(s["x"], s["y"])] = False
    off_tracks |= ndimage.distance_transform_edt(far) * cell < SITE_CLEAR
    soft = {prop_types.index(t) for t in SOFT if t in prop_types}
    trunk_types = {prop_types.index(t) for t in TRUNKS if t in prop_types}
    animals = {prop_types.index(t) for t in ANIMALS if t in prop_types}
    built = np.zeros((rows, cols), bool)
    trunks = np.zeros((rows, cols), bool)
    placed = []
    for p in props:
        if p[0] in animals:
            placed.append((p[1], p[2]))
            continue
        if p[0] in soft:
            continue
        (trunks if p[0] in trunk_types else built)[at(p[1], p[2])] = True
    near_built = ndimage.distance_transform_edt(~built) * cell < BUILT_CLEAR
    near_trunk = ndimage.distance_transform_edt(~trunks) * cell < TRUNK_CLEAR
    by_road = _road_mask((rows, cols), roads, road_halves, cell, ROAD_CLEAR)
    gy, gx = np.gradient(fin["h"])
    slope = ndimage.maximum_filter(np.hypot(gx, gy) / cell, size=3)
    from_lava = ndimage.distance_transform_edt(~fin["lava"]) * cell
    ground = ~wet & ~off_tracks & ~near_built & ~near_trunk & ~by_road & \
        (from_lava >= LAVA_CLEAR)
    out = []
    counts = {}

    def add(kind, x, y, scale, turn, hue, apart=True):
        """(False: too near another animal)"""
        if apart:
            if placed and np.min(np.hypot(*(np.asarray(placed) - [x, y]).T)) < APART:
                return False
            placed.append((x, y))
        out.append([prop_types.index(kind), int(x), int(y), int(round(scale)),
                    int(turn) % 360, int(hue)])
        counts[kind] = counts.get(kind, 0) + 1
        return True

    def scatter(kind, spacing, keep, where, scales, hues, along=False, apart=True):
        """One at most per square of a jittered grid over the island, where `where`
        holds (`keep`: a probability, or one per cell: an array)"""
        if kind not in prop_types:
            return
        gxs, gys = np.meshgrid(np.arange(spacing / 2, cols * cell, spacing),
                               np.arange(spacing / 2, rows * cell, spacing))
        x = np.floor(gxs + grids.uniform(-0.5, 0.5, gxs.shape) * spacing).ravel()
        y = np.floor(gys + grids.uniform(-0.5, 0.5, gys.shape) * spacing).ravel()
        x = np.clip(x, 0, cols * cell - 1)
        y = np.clip(y, 0, rows * cell - 1)
        roll = grids.uniform(0, 1, x.shape)
        j, i = at(x, y)
        chance = keep[j, i] if isinstance(keep, np.ndarray) else keep
        for n in np.nonzero(where[j, i] & (roll < chance))[0]:
            scale = scales[0] + (scales[1] - scales[0]) * draws.uniform()
            turn = int(draws.integers(0, 360))
            hue = hues[int(draws.integers(len(hues)))]
            if along:
                gxx, gyy = gx[j[n], i[n]], gy[j[n], i[n]]
                if math.hypot(gxx, gyy) > 1e-6:
                    turn = int(round(math.degrees(math.atan2(-gxx, -gyy)) +
                                     180 * (turn % 2)))
            add(kind, x[n], y[n], scale, turn, hue, apart)

    # --- The pigeons: in front of the city's benches
    if "city" in is_biome and "streetprop" in prop_types and "pigeon" in prop_types:
        ahead, spacing, keep, scales, hues = PIGEONS
        street = prop_types.index("streetprop")
        city_ground = is_biome["city"] & ~wet & ~off_tracks & ~_road_mask(
            (rows, cols), roads, road_halves, cell, PIGEON_ROAD_CLEAR)
        furniture = {prop_types.index(t) for t in PIGEON_FURNITURE if t in prop_types}
        stand = np.array([(p[1], p[2]) for p in props if p[0] in furniture], float)
        spots = []
        for p in props:
            if p[0] != street or len(p) < 6 or not p[5] & BENCH:
                continue
            # (its front +y: (-sin, -cos) of its turn in the map, its x (cos, -sin))
            r = math.radians(p[4])
            d = ahead * p[3] / 100
            sd = PIGEON_SIDE * p[3] / 100
            best = None
            for side in (1, -1):
                x = p[1] - math.sin(r) * d + side * math.cos(r) * sd
                y = p[2] - math.cos(r) * d - side * math.sin(r) * sd
                near = stand[np.abs(stand[:, 0] - x) + np.abs(stand[:, 1] - y) < 60]
                room = float(np.min(np.hypot(near[:, 0] - x, near[:, 1] - y))) \
                    if len(near) else 99.0
                if city_ground[at(x, y)] and room >= PIGEON_ROOM and \
                        (best is None or room > best[0]):
                    best = (room, x, y)
            if best:
                spots.append((best[1], best[2], p[4]))
        order = benches.permutation(len(spots))
        roll = benches.uniform(0, 1, len(spots))
        taken = set()
        flocks = 0
        for n in order:
            x, y, r = spots[n]
            square = (int(x // spacing), int(y // spacing))
            if square in taken or flocks >= PIGEON_MOST:
                continue
            taken.add(square)
            if roll[n] >= keep:
                continue
            scale = scales[0] + (scales[1] - scales[0]) * draws.uniform()
            if add("pigeon", x, y, scale, int(draws.integers(0, 360)),
                   hues[int(draws.integers(len(hues)))]):
                flocks += 1

    # --- The salamanders by the lava
    by_biome, near, spacing, steep, scales, hues = SALAMANDERS
    keep = np.zeros((rows, cols))
    by_lava = from_lava <= near
    for name, (lava_keep, other_keep) in by_biome.items():
        if name in is_biome:
            keep[is_biome[name]] = np.where(by_lava[is_biome[name]], lava_keep,
                                            other_keep)
    scatter("salamander", spacing, keep, ground & (slope < steep), scales, hues)

    # --- The giant snails on the mushroom forest's moss
    home, spacing, keep, steep, scales, hues = SNAILS
    if home in is_biome:
        scatter("snail", spacing, keep, ground & is_biome[home] & (slope < steep),
                scales, hues)

    # --- More of the existing ones where they were missing
    for kind, (home, keep, spacing, steep, scales, hues, along, on_ground) in \
            DENSER.items():
        if home not in is_biome:
            continue
        where = is_biome[home] & ((ground & (slope < steep)) if on_ground else
                                  (~wet & ~off_tracks))
        scatter(kind, spacing, keep, where, scales, hues, along=along, apart=on_ground)

    print("poorest biomes' wildlife: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out


def check(info, h, attrs, biomes, props):
    """An exported island's pigeons, salamanders and snails: (problems, report). Each
    species there; none on a road, a bridge, the water or the lava; each in its
    biome (the salamanders: the forge valley's or the volcano's)"""
    cell = info["cell"]
    types = info["propTypes"]
    names = [b["id"] for b in info["biomes"]]
    problems, report = [], {}
    missing = [t for t in FAUNA if t not in types]
    if missing:
        return ["the poorest biomes: no %s among the island's prop types" %
                " nor ".join(missing)], report
    attrs = np.asarray(attrs)
    rows, cols = attrs.shape
    homes = {"pigeon": ("city",), "salamander": ("forgevalley", "volcano", "blacksand"),
             "snail": ("mushroom",)}
    found = {}
    for p in props:
        kind = types[p[0]]
        if kind not in FAUNA:
            continue
        found[kind] = found.get(kind, 0) + 1
        j = min(rows - 1, max(0, int(round(p[2] / cell))))
        i = min(cols - 1, max(0, int(round(p[1] / cell))))
        if int(attrs[j, i]) & (0x10 | 0x20 | 0x40 | 0x80):
            problems.append("%s at (%d, %d): on a road, the water or the lava" % (
                kind, p[1], p[2]))
        b = int(biomes[j, i])
        if b >= len(names) or names[b] not in homes[kind]:
            problems.append("%s at (%d, %d): out of its biome (%s)" % (
                kind, p[1], p[2], names[b] if b < len(names) else b))
    for kind in FAUNA:
        if not found.get(kind):
            problems.append("the poorest biomes: no %s on the island" % kind)
    report["poorest biomes"] = ", ".join("%s %d" % (k, found.get(k, 0)) for k in FAUNA)
    return problems, report
