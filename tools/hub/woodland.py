"""
The woods' variety: the island's generic woods (the meadow, the temperate forest, the
taiga, the low mountain's pines) repeated a few models; a small share of their trees is
replaced here by the `woodland` prop's variants (its 6th number, one bit each: PARTS,
hub-props.ts woodlandParts):

- 1: a clump of three slender silver birches, white bark with its black marks, pale
  crowns (in birch groves);
- 2: an autumn broadleaf, its russet, orange and gold crown, leaves fallen at its foot
  (in autumn groves);
- 4: a dead tree, grey and bare, snapped high (scattered; more on the mountain);
- 8: a mossy trunk fallen along x, its root plate up, mushrooms along it (only where it
  lies flat, clear of the roads, trails, water and the other props);
- 16: a mossy stump.

The groves: the island cut in GROVE px squares, each drawn a theme (autumn, birch or
none): the birches and the autumn trees come in patches, not sprinkled. The sizes vary
more too: a share of the trees kept turned into saplings or old giants (giants only
far from the roads and the buildings).

Nothing is added: a replaced tree keeps its place (it stood clear of the roads, the
water and the sites), the fallen trunks checked along their length. The dressed sites
(Lava Works' valley of forges, Route des illusions' garden, Dédale Ninja's village)
and their surroundings are left as they are, as the other biomes (the swamp, the
jungle, the sakura hills...).

island1_map.py's export calls dress_woodland last, after the ninja village: every
other site, road, trail and prop stays where it was; its own random numbers
(SEED + 2030), drawn by position (local_random.py: a hash of the tree's place, the
grove's square): a tree removed or added somewhere (a site placed in a wood) changes
nothing elsewhere.
"""

import math

import numpy as np
from scipy.spatial import cKDTree

from local_random import local_uniform, scaled_int

#: The biomes dressed: biome -> (the trees replaced, their shares: (birch clump in a
#: birch grove, autumn tree in an autumn grove, dead tree, fallen trunk, stump)
#: anywhere else), the themes' odds (birch, autumn) per grove
BIOMES = {
    "forest": ({"oak", "birch", "pine"}, (0.32, 0.4, 0.03, 0.035, 0.035), (0.22, 0.24)),
    "meadow": ({"oak", "birch"}, (0.35, 0.45, 0.05, 0.03, 0.06), (0.24, 0.28)),
    "taiga": ({"pine", "birch"}, (0.3, 0.0, 0.05, 0.04, 0.04), (0.3, 0.0)),
    "rock": ({"pine"}, (0.0, 0.0, 0.22, 0.03, 0.08), (0.0, 0.0)),
}
#: px: a grove's square
GROVE = 1100
#: The variants' bits (the prop's 6th number)
BIRCH, AUTUMN, DEAD, FALLEN, STUMP = 1, 2, 4, 8, 16
#: Their scales (%)
SCALES = {BIRCH: (80, 135), AUTUMN: (75, 140), DEAD: (70, 135), FALLEN: (85, 120),
          STUMP: (70, 130)}
#: The fallen trunk's half length (model units, along x: island.ts SOLID_VARIANTS)
FALLEN_HALF = 14
#: px: the most the ground may differ between the fallen trunk's two ends (at 100 %)
FALLEN_SLOPE = 7
#: px: the fallen trunk kept this far from another prop's foot, a trail, a road's edge
FALLEN_CLEAR = 14
TRAIL_CLEAR = 36
ROAD_CLEAR = 70
#: The sizes of the trees kept: the share turned into saplings, into giants; their
#: scales (%); the giants this far (px) from a road's centre and from a building
SAPLINGS = (0.045, (55, 78))
GIANTS = (0.04, (135, 165))
GIANT_ROAD = 150
GIANT_BUILDING = 130
#: px: the sites already dressed left alone this far round (those recorded in
#: fin["dressed_sites"], soft_steps.dressed_site), the others this far
DRESSED_KEEP = 1500
SITE_KEEP = 450
#: px: no variant this close to a building or another made thing (not a plant)
BUILDING_KEEP = 60
#: The props that are plants or small things on the ground (the rest: buildings, made
#: things: kept clear)
PLANTS = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
          "fern", "bamboo", "pebbles", "deadwood", "log", "bones", "reeds", "lilypads",
          "birds", "butterflies", "fish", "crabs", "woodland"}
BIOME_LABELS = {"forest": "forest", "meadow": "meadow", "taiga": "taiga", "rock": "rock"}
NAMES = {BIRCH: "birches", AUTUMN: "autumn", DEAD: "dead", FALLEN: "fallen",
         STUMP: "stump"}


def dress_woodland(fin, names, props, prop_types, cell, sites, trails, scale_k, seed):
    """The woods' variety (see above). `sites`: [(name, (x, y))] px; `trails`: px
    polylines; `scale_k`: the props drawn this much bigger. Returns the props (a few
    trees replaced by `woodland`'s variants, a few resized) and the counts per biome"""
    h = fin["h"]
    rows, cols = h.shape
    biome = fin["biome"]
    bad = fin["water"] | fin["road"] | fin["bridge"] | fin["circuit"] | fin["lava"] | \
        fin["sea"]
    road_px = fin["road_dist"] * cell
    woodland = prop_types.index("woodland")
    by_index = {prop_types.index(t): t for t in prop_types}
    targets = {names.index(b): b for b in BIOMES if b in names}

    def at(x, y):
        return (min(rows - 1, max(0, int(round(y / cell)))),
                min(cols - 1, max(0, int(round(x / cell)))))

    # The props' feet (another prop under a fallen trunk), the made things'
    xy = np.array([[p[1], p[2]] for p in props], float)
    feet = cKDTree(xy)
    made = [k for k, p in enumerate(props) if by_index[p[0]] not in PLANTS]
    made_tree = cKDTree(xy[made]) if made else None
    pts = []
    for t in trails:
        t = np.asarray(t, float)
        for a, b in zip(t[:-1], t[1:]):
            n = max(1, int(np.hypot(*(b - a)) // 12))
            pts.extend(a + (b - a) * k / n for k in range(n))
    trail_tree = cKDTree(np.array(pts)) if pts else None
    dressed = fin.get("dressed_sites", {})
    keep = [(np.asarray(p, float), DRESSED_KEEP if s in dressed else SITE_KEEP)
            for s, p in sites]

    # The groves' themes, drawn once per square (a fixed grid over the island: each
    # square's number its own, whatever is placed elsewhere)
    gcols, grows = cols * cell // GROVE + 1, rows * cell // GROVE + 1
    themes = np.random.default_rng(seed).random((grows, gcols))
    # (each tree's numbers drawn by its place: the variant's two rolls, its scale, its
    # turn, the stump's scale, the size's roll and scale)
    draws = local_uniform(seed + 1, xy[:, 0], xy[:, 1], n=7) if len(xy) else \
        np.zeros((0, 7))

    def theme(x, y, odds):
        r = themes[min(grows - 1, int(y // GROVE)), min(gcols - 1, int(x // GROVE))]
        if r < odds[0]:
            return BIRCH
        if r < odds[0] + odds[1]:
            return AUTUMN
        return 0

    def near_made(x, y, r):
        return made_tree is not None and bool(made_tree.query_ball_point((x, y), r))

    def fallen_fits(k, x, y, scale, rot):
        half = FALLEN_HALF * scale_k * scale / 100
        a = math.radians(rot)
        # (the model's x axis turned by rot: as island1_map's facing)
        dx, dy = math.cos(a), -math.sin(a)
        ends = [(x + dx * half * s, y + dy * half * s) for s in (-1, -0.5, 0, 0.5, 1)]
        for ex, ey in ends:
            j, i = at(ex, ey)
            if bad[j, i] or road_px[j, i] < ROAD_CLEAR:
                return False
            if trail_tree is not None and trail_tree.query((ex, ey))[0] < TRAIL_CLEAR:
                return False
        (j0, i0), (j1, i1) = at(*ends[0]), at(*ends[-1])
        if abs(h[j0, i0] - h[j1, i1]) > FALLEN_SLOPE * scale / 100:
            return False
        # (no other prop's foot along it)
        for o in feet.query_ball_point((x, y), half + FALLEN_CLEAR):
            if o == k:
                continue
            ox, oy = xy[o][0] - x, xy[o][1] - y
            t = max(-half, min(half, ox * dx + oy * dy))
            if math.hypot(ox - t * dx, oy - t * dy) < FALLEN_CLEAR:
                return False
        return True

    counts = {b: {} for b in BIOMES}
    out = []
    for k, p in enumerate(props):
        t = by_index[p[0]]
        x, y = p[1], p[2]
        j, i = at(x, y)
        b = targets.get(int(biome[j, i]))
        if b is None or len(p) > 5 or t not in BIOMES[b][0]:
            out.append(p)
            continue
        if any(np.hypot(x - s[0], y - s[1]) < r for s, r in keep) or bad[j, i]:
            out.append(p)
            continue
        shares, odds = BIOMES[b][1], BIOMES[b][2]
        th = theme(x, y, odds)
        u = draws[k]
        r = u[0]
        variant = 0
        if th == BIRCH and r < shares[0]:
            variant = BIRCH
        elif th == AUTUMN and t != "pine" and r < shares[1]:
            variant = AUTUMN
        else:
            r = u[1]
            if r < shares[2]:
                variant = DEAD
            elif r < shares[2] + shares[3]:
                variant = FALLEN
            elif r < shares[2] + shares[3] + shares[4]:
                variant = STUMP
        if variant and near_made(x, y, BUILDING_KEEP):
            variant = 0
        if variant:
            scale = int(scaled_int(u[2], *SCALES[variant]))
            rot = int(scaled_int(u[3], 0, 360))
            if variant == FALLEN and not fallen_fits(k, x, y, scale, rot):
                variant = STUMP
                scale = int(scaled_int(u[4], *SCALES[STUMP]))
            out.append([woodland, x, y, scale, rot, variant])
            counts[b][NAMES[variant]] = counts[b].get(NAMES[variant], 0) + 1
            continue
        # (the trees kept: a few saplings, a few old giants)
        r = u[5]
        q = list(p)
        if r < SAPLINGS[0]:
            q[3] = int(scaled_int(u[6], *SAPLINGS[1]))
            counts[b]["sapling"] = counts[b].get("sapling", 0) + 1
        elif r < SAPLINGS[0] + GIANTS[0] and road_px[j, i] > GIANT_ROAD and \
                not near_made(x, y, GIANT_BUILDING):
            q[3] = int(scaled_int(u[6], *GIANTS[1]))
            counts[b]["giant"] = counts[b].get("giant", 0) + 1
        out.append(q)
    print("woodland: " + "; ".join(
        "%s %s" % (BIOME_LABELS[b], ", ".join("%s %d" % kv for kv in sorted(c.items())))
        for b, c in counts.items()))
    return out, counts
