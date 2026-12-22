"""
The island's animals, each in its biome (fauna.py's birds, butterflies, fish and crabs
apart): purely decorative (no obstacle, no AI, no physics), the engine moves them in
their vertex shader (hub-wildlife.ts, hub-props.ts FAUNA) and the notebook lists them
(carnet-catalog.ts).

- on a tree, its prop at the tree's own place, scale and turn (the engine draws it on
  the trunk or the crown, swaying with it): `squirrel` (an oak's trunk, up and down),
  `monkey` (a jungle tree: one climbing, one swinging under its leaves), `parrot` (a
  jungle tree's top, a loop now and then; 6th number: red, blue, green), `owl` (a
  pine's top, at night; a white one, its 6th number 2, on the snowed firs);
- on the water: `crocodile` (the swamp's ponds and the jungle's calm rivers, half
  under), `frog` (on a water lily: its prop at the lilies' own place), `flamingo` (three
  wading in the calm fresh shallows: ponds, marshes, lake shores, the rivers by their
  fords, the oases; a couple of groups off the beaches at most), `penguin` (three
  waddling on the glacier's frozen lake);
- on the ground: `scorpion` (the desert, the red canyon), `lizard` (the red canyon,
  the wasteland, the volcano, the crystal waste), `reindeer` (a herd of three grazing,
  the taiga and the snow's gentle ground), `hare` (the snow), `ibex` (the rock), `fox`
  (the forest, the meadows, the orchards), `turtle` (the beaches);
- in the air: `bat` (four over the volcano, the mushroom forest, the wastes, at night).

island1_map.py's export calls place_wildlife once every road, site, water and prop is
where it stays (after the fords and the shallows): its own random numbers, nothing else
moved. Nothing on a road, a trail, a circuit's square, round a site, by anything built;
the herds and the runners on gentle ground only (drawn at their prop's height).
check_island.py lets the four of the water stand on it (WET_OK).

Their sizes, one rule (hub-wildlife.ts WILD_SIZES has the tree dwellers'): the kart
is drawn about 3.5 px high, a seated adult, so 3.5 px a metre; a prop's scale of 100
draws a model unit as 1.5 px. A reindeer's withers 1.3 karts high, an ibex's 0.9, a
flamingo 1.3, a penguin 0.8, a fox's back half a kart, a crocodile 3.5 m long, a
turtle's shell 0.9 m; the small ones bigger than life to be seen (a hare 1.3 px high,
a lizard ~3 px long, a scorpion ~1 px high). The scales of the older kinds are brought
to it at the end of the export (world_scale.py).
"""

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

#: The props an animal may stand by (the plants, the stones): their trunk kept off by
#: TRUNK_CLEAR px only...
TRUNKS = ("pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "rock", "boulder", "bush", "basalt", "spire", "bamboo",
          "swamptree", "woodland", "log", "mushroom", "glowgiant", "glowtall",
          "glowshroom", "glowcluster", "crystal", "petrified", "reed")
#: ...and the ones that do not count at all (low, soft, or in the air)
SOFT = ("grass", "flowers", "pebbles", "deadwood", "fern", "bones", "reeds", "lilypads",
        "glowreed", "birds", "butterflies", "fish", "crabs", "wisps")
#: Anything else is built (a house, a fence, a lamppost, a fall...): kept off by this
BUILT_CLEAR = 96  # px
TRUNK_CLEAR = 22  # px
ROAD_CLEAR = 30  # px beyond a road's edge
SITE_CLEAR = 320  # px round a site
TRACK_REACH = 3  # cells round a circuit's square
APART = 70  # px between two animals on the ground or the water

#: On a tree: kind -> (the trees' types, their biomes, grid spacing px, keep
#: probability, hues). The trees of a usual size only (the model made for them).
RIDERS = {
    "squirrel": (("oak",), ("forest", "meadow"), 640, 0.5, (0, 1, 2)),
    "monkey": (("jungletree",), ("jungle",), 900, 0.6, (0, 1, 2)),
    "parrot": (("jungletree",), ("jungle",), 1000, 0.6, (0, 1, 2)),
    "owl": (("pine", "snowpine"), ("taiga", "forest", "snow", "rock"), 1100, 0.6, (0, 1)),
}
RIDER_SCALES = (85, 135)
#: The owls of the snowed firs: white (their hue)
SNOW_OWL = 2
#: The frogs: on the water lilies (banks.py), a bucket of this size keeping one at most
FROGS = (240, 0.75, (0, 1))
#: On the ground: kind -> (biome -> keep probability, grid spacing px, the steepest
#: ground (px per px), (min scale, max scale), hues, along). `along`: turned along the
#: slope's contour line, their model's x (they run, or stand in a row, along it: level)
WALKERS = {
    "scorpion": ({"desert": 0.4, "redcanyon": 0.4}, 480, 0.2, (40, 48), (0, 1, 2),
                 False),
    "lizard": ({"redcanyon": 0.3, "wasteland": 0.35, "volcano": 0.3,
                "crystalwaste": 0.35, "desert": 0.03}, 400, 0.45, (38, 46),
               (0, 1, 2), True),
    "reindeer": ({"taiga": 0.6}, 560, 0.5, (49, 56), (0, 1), True),
    "hare": ({"snow": 0.6, "taiga": 0.1}, 420, 0.7, (34, 40), (0,), True),
    "ibex": ({"rock": 0.5}, 700, 0.5, (44, 50), (0, 1), True),
    "fox": ({"forest": 0.36, "meadow": 0.26, "sakura": 0.3}, 900, 0.2, (37, 43),
            (0,), True),
}
#: The reindeer of the snowed mountains: on their shelves and gentle slopes (a finer
#: grid than the taiga's: the gentle ground is scarce up there)
REINDEER_SNOW = (380, 0.85, 0.4, (49, 56), (0, 1))
#: The turtles: on the beaches, this many cells from the sea at most
TURTLES = (240, 0.5, 0.1, (46, 54), (0, 1))
TURTLE_REACH = 8
#: The crocodiles: biome -> keep probability; in the still water (flatter than
#: CALM_SLOPE px per cell) this many cells from the bank at least
CROCODILES = ({"swamp": 0.6, "jungle": 0.3}, 300, (48, 55), (0, 1))
CROCODILE_REACH = 2.0
CALM_SLOPE = 1.5
#: The flamingos: in the shallows (shallows.py's levels) of these biomes' fresh water,
#: and of the sea by the beaches; this many cells from the bank at least
FLAMINGOS = ({"desert": 0.8, "beach": 0.8, "sakura": 0.7, "meadow": 0.7,
              "forest": 0.5, "jungle": 0.4, "swamp": 0.45}, 210, (33, 38), (0, 1))
#: ...and off the beaches: this many groups at most
FLAMINGO_SEA = 2
FLAMINGO_REACH = 1.0
#: The penguins: on the ice, this many cells from its edge at least
PENGUINS = (170, 0.6, (37, 43), (0,))
PENGUIN_REACH = 1.5
#: The bats: biome -> keep probability
BATS = ({"volcano": 0.4, "mushroom": 0.4, "crystalwaste": 0.5, "wasteland": 0.35,
         "rock": 0.1}, 620, (32, 40), (0, 1))


def _road_mask(shape, roads, halves, cell, clear):
    """The cells within `clear` px of a road's ribbon (every road the engine draws)"""
    H, W = shape
    img = Image.new("L", (W, H), 0)
    draw = ImageDraw.Draw(img)
    for pts, half in zip(roads, halves):
        pts = np.asarray(pts, float) / cell
        width = max(1, int(np.ceil(2 * (half + clear) / cell)) + 1)
        draw.line([tuple(p) for p in pts], fill=255, width=width, joint="curve")
        r = width / 2
        for x, y in pts[[0, -1]]:
            draw.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return np.asarray(img) > 0


def place_wildlife(fin, names, props, prop_types, cell, roads, road_halves, sites, seed):
    """[type, x, y, scale, rot, hue] for every animal (`props`: all the others, read:
    the trees and the lilies they live on, what they keep off)"""
    rng = np.random.default_rng(seed)
    biome = fin["biome"]
    H, W = biome.shape
    water, sea, frozen = fin["water"], fin["sea"], fin["frozen"]
    wet = water | fin["lava"]
    fresh = water & ~sea & ~frozen & ~fin["bridge"] & ~fin["lava"]
    is_biome = {name: biome == k for k, name in enumerate(names)}

    def cells(x, y):
        return (np.clip(np.round(np.asarray(y) / cell).astype(int), 0, H - 1),
                np.clip(np.round(np.asarray(x) / cell).astype(int), 0, W - 1))

    # --- Where nothing goes: the roads, the circuits, the sites, what is built
    off = _road_mask((H, W), roads, road_halves, cell, ROAD_CLEAR)
    off |= ndimage.binary_dilation(fin["road"] | fin["bridge"], iterations=2)
    off |= ndimage.binary_dilation(fin["circuit"], iterations=TRACK_REACH)
    if "hole" in fin:
        off |= fin["hole"]
    site_far = np.ones((H, W), bool)
    for site in sites:
        site_far[cells(site["x"], site["y"])] = False
    off |= ndimage.distance_transform_edt(site_far) * cell < SITE_CLEAR
    trunk_types = {prop_types.index(t) for t in TRUNKS if t in prop_types}
    soft_types = {prop_types.index(t) for t in SOFT if t in prop_types}
    built = np.zeros((H, W), bool)
    trunks = np.zeros((H, W), bool)
    for p in props:
        if p[0] in soft_types:
            continue
        j, i = cells(p[1], p[2])
        (trunks if p[0] in trunk_types else built)[j, i] = True
    off |= ndimage.distance_transform_edt(~built) * cell < BUILT_CLEAR
    by_trunk = ndimage.distance_transform_edt(~trunks) * cell < TRUNK_CLEAR
    # (the ground's slope, px per px: the steepest of each cell and its neighbours)
    gy, gx = np.gradient(fin["h"])
    slope = ndimage.maximum_filter(np.hypot(gx, gy) / cell, size=3)
    land = ~wet & ~off & ~by_trunk

    out = []
    counts = {}
    placed = []  # (the animals of the ground and the water: APART from each other)

    def add(kind, x, y, scale, rot, hue, apart=True):
        """(False: too near another animal)"""
        if apart:
            if placed and np.min(np.hypot(np.array(placed)[:, 0] - x,
                                          np.array(placed)[:, 1] - y)) < APART:
                return False
            placed.append((x, y))
        out.append([prop_types.index(kind), int(x), int(y), int(scale), int(rot),
                    int(hue)])
        counts[kind] = counts.get(kind, 0) + 1
        return True

    def scatter(kind, spacing, keep, where, scales, hues, apart=True, along=False,
                limit=None):
        """One at most per square of a jittered grid, where `where` holds (`keep`: a
        probability, or one per cell: an array)"""
        gx_, gy_ = np.meshgrid(np.arange(spacing / 2, W * cell, spacing),
                               np.arange(spacing / 2, H * cell, spacing))
        x = (gx_ + rng.uniform(-0.5, 0.5, gx_.shape) * spacing).ravel()
        y = (gy_ + rng.uniform(-0.5, 0.5, gy_.shape) * spacing).ravel()
        x = np.clip(np.floor(x), 0, W * cell - 1)
        y = np.clip(np.floor(y), 0, H * cell - 1)
        j, i = cells(x, y)
        roll = rng.uniform(0, 1, x.shape)
        u = rng.uniform(0, 1, x.shape)
        rot = rng.integers(0, 360, x.shape)
        hue = rng.integers(0, 1 << 16, x.shape)
        ok = where[j, i] & (roll < (keep[j, i] if isinstance(keep, np.ndarray) else keep))
        if along:
            # (the model's x in the map: (cos, -sin) of its turn; the contour: across
            # the slope, either way)
            turn = np.degrees(np.arctan2(-gx[j, i], -gy[j, i])) + 180 * (rot % 2)
            rot = np.where(np.hypot(gx[j, i], gy[j, i]) > 1e-6, np.round(turn) % 360, rot)
        for k in np.nonzero(ok)[0]:
            if limit is not None and limit <= 0:
                break
            if add(kind, x[k], y[k], scales[0] + (scales[1] - scales[0]) * u[k], rot[k],
                   hues[hue[k] % len(hues)], apart) and limit is not None:
                limit -= 1

    def keep_map(by_biome):
        keep = np.zeros((H, W))
        for name, value in by_biome.items():
            if name in is_biome:
                keep[is_biome[name]] = value
        return keep

    def hosts(types, spacing, keep, where, used, scales=(0, 1000)):
        """The props of `types` chosen: one at most per square of a grid, where `where`
        holds at their foot, of a size within `scales`, none of `used` (their places:
        the chosen ones added)"""
        wanted = {prop_types.index(t) for t in types if t in prop_types}
        found = [p for p in props if p[0] in wanted and (p[1], p[2]) not in used and
                 scales[0] <= p[3] <= scales[1]]
        found = [p for p, ok in zip(found, where[cells([p[1] for p in found],
                                                       [p[2] for p in found])])
                 if ok] if found else []
        order = rng.permutation(len(found))
        roll = rng.uniform(0, 1, len(found))
        taken = set()
        chosen = []
        for n in order:
            p = found[n]
            square = (p[1] // spacing, p[2] // spacing)
            if square in taken:
                continue
            taken.add(square)
            if roll[n] >= keep:
                continue
            used.add((p[1], p[2]))
            chosen.append(p)
        return sorted(chosen, key=lambda p: (p[2], p[1]))

    # --- On the trees: at their own place, scale and turn
    used = set()
    for kind, (types, biomes, spacing, keep, hues) in RIDERS.items():
        where = ~off & np.any([is_biome[b] for b in biomes if b in is_biome], axis=0)
        snowed = prop_types.index("snowpine") if "snowpine" in prop_types else -1
        for p in hosts(types, spacing, keep, where, used, RIDER_SCALES):
            hue = hues[rng.integers(len(hues))]
            add(kind, p[1], p[2], p[3], p[4],
                SNOW_OWL if kind == "owl" and p[0] == snowed else hue, apart=False)

    # --- The frogs on their water lilies
    spacing, keep, hues = FROGS
    for p in hosts(("lilypads",), spacing, keep, ~off & fresh, set()):
        add("frog", p[1], p[2], p[3], p[4], hues[rng.integers(len(hues))])

    # --- In the water: crocodiles, flamingos; penguins on the ice
    calm = ndimage.binary_erosion(np.hypot(gx, gy) < CALM_SLOPE, iterations=1)
    from_bank = ndimage.distance_transform_edt(fresh)
    by_biome, spacing, scales, hues = CROCODILES
    scatter("crocodile", spacing, keep_map(by_biome),
            fresh & calm & ~off & (from_bank >= CROCODILE_REACH), scales, hues)
    by_biome, spacing, scales, hues = FLAMINGOS
    shallow = fin["wade"] > 0 if fin.get("wade") is not None else water
    wading = water & ~frozen & ~fin["bridge"] & ~fin["lava"]
    wading &= shallow & calm & ~off & \
        (ndimage.distance_transform_edt(wading) >= FLAMINGO_REACH)
    scatter("flamingo", spacing, keep_map(by_biome), wading & ~sea, scales, hues)
    if "beach" in is_biome:
        # (the sea's shallows off the beaches: a couple of groups)
        lagoon = sea & ndimage.binary_dilation(is_biome["beach"], iterations=4)
        scatter("flamingo", 3 * spacing, 0.5, wading & lagoon, scales, hues,
                limit=FLAMINGO_SEA)
    spacing, keep, scales, hues = PENGUINS
    scatter("penguin", spacing, keep,
            frozen & ~off & (ndimage.distance_transform_edt(frozen) >= PENGUIN_REACH),
            scales, hues)

    # --- On the ground
    for kind, (by_biome, spacing, steep, scales, hues, along) in WALKERS.items():
        scatter(kind, spacing, keep_map(by_biome), land & (slope < steep), scales, hues,
                along=along)
    if "snow" in is_biome:
        spacing, keep, steep, scales, hues = REINDEER_SNOW
        scatter("reindeer", spacing, keep, land & is_biome["snow"] & (slope < steep),
                scales, hues, along=True)
    if "beach" in is_biome:
        spacing, keep, steep, scales, hues = TURTLES
        near_sea = ndimage.distance_transform_edt(~sea) <= TURTLE_REACH
        scatter("turtle", spacing, keep,
                land & is_biome["beach"] & near_sea & (slope < steep), scales, hues)

    # --- In the air, at night: the bats (over the land, off the roads all the same)
    by_biome, spacing, scales, hues = BATS
    scatter("bat", spacing, keep_map(by_biome), ~wet & ~off, scales, hues, apart=False)

    print("wildlife: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out
