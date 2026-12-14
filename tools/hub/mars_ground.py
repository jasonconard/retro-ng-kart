"""
The red ground of the south-west's « Mars » (the outpost of mars_base.py): most of the
wasteland (`wasteland`, « Friche », its dry beige-olive ground and its tufts of grass)
given to the red canyon's biome (`redcanyon`, « Canyon rouge »), no new biome:

- its ground the canyon's red-orange dusty sandstone, its wind-blown sand ripples (the
  ground's shader, hub-ground.ts: the biome's slot, no new uniform), its sparse dry
  tufts (hub-grass.ts), its small things the canyon's rust pebbles and bones
  (ground_details.py), its skies the desert's (the sand blowing low, no rain:
  hub-weather-catalog.ts), its animals scorpions and lizards (wildlife.py);
- none of the wasteland's plants (island1_map.py PROP_RULES has no rule for the
  canyon: no bush nor dead tree), nor the canyon's terraces (desert_biomes.py: its own
  mask, in the desert's east, only);
- light dunes: long low ripples of the ground across the wind (a few px), fading out
  at the zone's edge and near the roads, the water, the bridges, the circuits and every
  taken cell.

The zone: the wasteland's cells away from the other biomes (a margin of beige
wasteland left, noisy, between the red and the meadows, the city and the swamp: no
red ground straight against the green; down to the beach on the coast), west of a
noisy line east of « La Grande Oreille » (the wasteland's east, by the swamp, kept),
off a noisy disc round « Usine de robots » (the factory keeps its wasteland and its
road's end); its largest piece, its holes filled. Its edge wobbles (a smooth noise),
the ground's colours blend across it as between any two biomes.

The map's name: the red area is « Plaine de Tharsis » (place_names.py, kind
`marsplain`, a name of its own: no root drawn, the other places keep theirs).

Its random numbers: `np.random.default_rng(SEED + 5300)` (the edge's noise) and
`SEED + 5301` (the dunes' phase and strength).

island1_map.py's place_props calls `paint_mars_ground` after the crystal waste (before
the plants: the wasteland's keep out, their draws unchanged; before mars_base.py: its
pieces flattened and its craters dug over the dunes). mars_base.py places its decor
and its animals on `mars_land` (the wasteland and the red ground: the wasteland as it
was) and checks its places stand on the red ground.
"""

import math

import numpy as np
from scipy import ndimage

#: The window the zone is cut in (map px: x0, x1, y0, y1)
WINDOW = (2000, 9400, 14600, 19400)
#: « Usine de robots » (island1_map.py SITES' robot-factory, its site in px) and the
#: disc of wasteland kept round it (px), its edge's wobble (px)
FACTORY = (6021, 16589)
FACTORY_KEEP = (430.0, 110.0)
#: The wasteland's east kept (by the swamp): west of this x (px), its wobble (px)
EAST = (7300.0, 160.0)
#: The beige margin kept between the red and the other land biomes (px), its wobble
MARGIN = (190.0, 120.0)
#: The biomes the red ground may touch without a margin (the coast)
COAST = ("beach", "sea")
#: The edge's noise: features about this many cells wide (two octaves)
NOISE = (30, 9)
#: The dunes: their height (px, crest to mean), wavelength (px), the wind's heading
#: (degrees, from the x axis), the strength's noise (features in cells, 0..1 range);
#: faded out within these px of the zone's edge, a road, the water, a taken cell
DUNE_HEIGHT = 5.0
DUNE_WAVE = 330.0
DUNE_WIND = 28.0
DUNE_NOISE = (40, (0.35, 1.0))
DUNE_FADE = {"edge": 160.0, "road": 150.0, "water": 120.0, "taken": 60.0}


def _noise(rng, shape, scale):
    """A smooth noise (about -1..1), features about `scale` cells wide"""
    H, W = shape
    g = rng.uniform(-1, 1, (H // scale + 4, W // scale + 4))
    return ndimage.zoom(g, scale, order=3)[:H, :W]


def _window(shape, cell):
    rows, cols = shape
    x0, x1, y0, y1 = WINDOW
    return (slice(max(0, y0 // cell), min(rows, y1 // cell)),
            slice(max(0, x0 // cell), min(cols, x1 // cell)))


def mars_zone(biome, names, cell, seed):
    """The red ground's cells (a mask of the whole map) cut out of the wasteland"""
    win = _window(biome.shape, cell)
    b = biome[win]
    shape = b.shape
    rng = np.random.default_rng(seed)
    wobble = _noise(rng, shape, NOISE[0]) * 0.75 + _noise(rng, shape, NOISE[1]) * 0.25
    waste = b == names.index("wasteland")
    coast = np.isin(b, [names.index(n) for n in COAST if n in names])
    # (away from the other land biomes: a margin of wasteland left)
    other = ~waste & ~coast
    margin = ndimage.distance_transform_edt(~other) * cell
    zone = waste & (margin > MARGIN[0] + MARGIN[1] * wobble)
    jj, ii = np.mgrid[win[0], win[1]]
    x, y = ii * cell, jj * cell
    zone &= x < EAST[0] + EAST[1] * wobble
    zone &= np.hypot(x - FACTORY[0], y - FACTORY[1]) > \
        FACTORY_KEEP[0] + FACTORY_KEEP[1] * wobble
    # (its largest piece, its holes filled: no stray red specks, no beige islands)
    lab, n = ndimage.label(zone)
    if n:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        zone = lab == 1 + int(np.argmax(sizes))
    zone = ndimage.binary_fill_holes(zone) & waste
    out = np.zeros(biome.shape, bool)
    out[win] = zone
    return out


def paint_mars_ground(fin, names, taken, cell, seed):
    """The wasteland's south-west given to the red canyon's biome, its light dunes
    raised (fin["biome"] and fin["h"] changed in place). Returns the zone's cells"""
    if "redcanyon" not in names or "wasteland" not in names:
        return np.zeros(fin["biome"].shape, bool)
    zone = mars_zone(fin["biome"], names, cell, seed)
    fin["biome"][zone] = names.index("redcanyon")
    # --- The dunes: long low ripples across the wind, faded near what keeps its ground
    win = _window(zone.shape, cell)
    z = zone[win]
    rng = np.random.default_rng(seed + 1)
    jj, ii = np.mgrid[win[0], win[1]]
    a = math.radians(DUNE_WIND)
    along = (ii * cell * math.cos(a) + jj * cell * math.sin(a)) / DUNE_WAVE
    phase = _noise(rng, z.shape, DUNE_NOISE[0]) * 1.2
    lo, hi = DUNE_NOISE[1]
    strength = lo + (hi - lo) * (0.5 + 0.5 * _noise(rng, z.shape, DUNE_NOISE[0]))
    # (a dune's profile: a gentle windward back, a steeper lee)
    t = (along + phase) % 1.0
    profile = np.where(t < 0.7, t / 0.7, (1 - t) / 0.3)
    ripple = (profile - 0.5) * 2 * DUNE_HEIGHT * strength

    def fade(mask, reach):
        d = ndimage.distance_transform_edt(~mask) * cell
        return np.clip(d / reach, 0, 1)

    hard = (fin["water"] | fin["lava"] | fin["bridge"] | fin["circuit"])[win]
    w = np.clip(ndimage.distance_transform_edt(z) * cell / DUNE_FADE["edge"], 0, 1)
    w *= np.clip(fin["road_dist"][win] * cell / DUNE_FADE["road"] - 0.3, 0, 1)
    w *= fade(hard, DUNE_FADE["water"]) * fade(taken[win], DUNE_FADE["taken"])
    w = w * w * (3 - 2 * w)
    fin["h"][win] += ripple * w
    js, is_ = np.nonzero(zone)
    print("mars ground: %d cells of the wasteland turned red, x %d..%d, y %d..%d px; "
          "dunes %.1f px at most" % (zone.sum(), is_.min() * cell, is_.max() * cell,
                                     js.min() * cell, js.max() * cell,
                                     float(np.abs(ripple * w).max())))
    return zone


def mars_land(biome, names, cell):
    """The Mars of the south-west's land: the wasteland and the red ground cut out of
    it (the red canyon's biome within the window: the canyon's own is in the desert's
    east), i.e. the wasteland as it was"""
    land = biome == names.index("wasteland")
    if "redcanyon" in names:
        win = _window(biome.shape, cell)
        red = np.zeros(biome.shape, bool)
        red[win] = biome[win] == names.index("redcanyon")
        land |= red
    return land


def red_ground(biome, names, cell):
    """The red ground's cells (the red canyon's biome within the window)"""
    red = np.zeros(biome.shape, bool)
    if "redcanyon" in names:
        win = _window(biome.shape, cell)
        red[win] = biome[win] == names.index("redcanyon")
    return red
