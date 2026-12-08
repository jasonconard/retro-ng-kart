"""
A small secret in the desert: a dinosaur egg in its nest on the little island of grass
in the sand west of the road to the oasis (around 15 723, 12 085), a meadow patch a few
cells wide in a hollow of the dunes.

- `dinoegg` (one prop, at SCALE): a huge speckled egg (~40 px high, 2 to 3 times the
  kart's height) leaning in its nest of twigs, tall grass, ferns, a bone and shell
  flakes round it (hub-props.ts dinoEgg). The egg stops the kart (island.ts SOLID_PROPS), its
  nest is driven over.

The patch is found again in the exported biomes (the meadow's connected cells nearest
to TARGET, at most PATCH_MAX cells: an island of grass, not the meadow north-west of
it); the egg stands at its middle, turned at random (`np.random.default_rng(SEED +
2630)`). The small things on the ground under the nest (grass, flowers, pebbles,
bones, butterflies...) are taken away; the grass of the patch stays. Nothing if the
patch is not found (a warning).

island1_map.py's place_props calls place_dino_egg last (after the wildlife): nothing
else moved.
"""

import numpy as np
from scipy import ndimage

#: The player's point (map px): the patch nearest to it, within TARGET_REACH px
TARGET = (15723, 12085)
TARGET_REACH = 320
#: An island of grass: at most this many cells
PATCH_MAX = 200
#: The props taken away under the nest (px from the egg's foot)
NEST_CLEAR = 44
#: The small things on the ground the nest takes the place of
SMALL = {"grass", "flowers", "pebbles", "bones", "deadwood", "bush", "rock", "fern",
         "butterflies", "cactus", "mushroom", "log"}
SCALE = 170


def place_dino_egg(fin, names, props, prop_types, cell, seed):
    """The props with the egg added (the small things under its nest taken away)"""
    biome = fin["biome"]
    meadow = biome == names.index("meadow")
    labels, _ = ndimage.label(meadow)
    tj, ti = TARGET[1] / cell, TARGET[0] / cell
    r = int(TARGET_REACH / cell) + 1
    j0, i0 = max(0, int(tj) - r), max(0, int(ti) - r)
    window = labels[j0:int(tj) + r + 1, i0:int(ti) + r + 1]
    best = None
    for label in np.unique(window[window > 0]):
        jj, ii = np.nonzero(labels == label)
        if len(jj) > PATCH_MAX:
            continue
        d = np.hypot(jj - tj, ii - ti).min() * cell
        if d <= TARGET_REACH and (best is None or d < best[0]):
            best = (d, jj, ii)
    if best is None:
        print("dino egg: WARNING no island of grass near (%d, %d)" % TARGET)
        return props
    _, jj, ii = best
    x, y = int(round(ii.mean() * cell)), int(round(jj.mean() * cell))
    rng = np.random.default_rng(seed)
    rot = int(rng.integers(0, 360))
    kept = [p for p in props
            if not (prop_types[p[0]] in SMALL and
                    np.hypot(p[1] - x, p[2] - y) < NEST_CLEAR)]
    print("dino egg: at (%d, %d) on an island of grass of %d cells, %d small props "
          "taken away" % (x, y, len(jj), len(props) - len(kept)))
    return kept + [[prop_types.index("dinoegg"), x, y, SCALE, rot]]
