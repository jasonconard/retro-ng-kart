"""
The island's wildlife, purely decorative (no obstacle, no AI, no physics): the engine
moves them in their vertex shader (hub-props.ts FAUNA), from the wind's phase.

- `birds`: a flock of 3 to 5 circling high above the forests, the lakes and the coast
  (gulls there); the prop is the circle's centre, its radius, height and way round
  drawn in the shader from its position. Its 6th number: 0 a gull, 1 dark, 2 brown.
- `butterflies`: a small swarm fluttering over the meadows, the cherry orchards and the
  flowers (its 6th number: their color).
- `fish`: two fish leaping out of the lakes and the calm rivers now and then (under the
  water the rest of the time: not drawn); 6th number: silver or golden.
- `crabs`: a crab on the beaches, taking a slow step sideways now and then (6th
  number: red, orange, sandy).

island1_map.py's place_props calls place_fauna last, after the small things on the
ground: its own random numbers, nothing else moved. Birds and fish stand over the water
(check_island.py's WET_OK), the birds over the roads too (ON_ROAD_OK).
"""

import numpy as np
from scipy import ndimage

#: The birds' grounds: biome -> (grid spacing px, keep probability, hues)
BIRD_BIOMES = {
    "forest": (800, 0.4, (1, 2)),
    "taiga": (900, 0.35, (1,)),
    "jungle": (850, 0.35, (1, 2)),
    "swamp": (900, 0.35, (1, 2)),
    "sakura": (1000, 0.3, (2,)),
}
#: Over the lakes (at least LAKE_REACH cells from their shore): spacing, keep, hues
BIRD_LAKES = (600, 0.6, (0, 1))
LAKE_REACH = 3
#: Gulls along the coast: within COAST_REACH cells of the sea's shore, on either side
BIRD_COAST = (700, 0.4, (0,))
COAST_REACH = 8
#: Butterflies: biome -> (spacing, keep); more by the flowers (FLOWER_BOOST)
BUTTERFLY_BIOMES = {"meadow": (320, 0.13), "sakura": (300, 0.22), "forest": (700, 0.05)}
FLOWER_BOOST = 2.5
BUTTERFLY_HUES = 5
#: Fish: in the lakes and the calm rivers (water this many cells from the land at
#: least, the surface sloping less than CALM_SLOPE px per cell)
FISH = (220, 0.35)
FISH_REACH = 1.5
CALM_SLOPE = 1.5
FISH_HUES = 2
#: Crabs on the beaches, not too far from the sea
CRABS = (200, 0.3)
CRAB_REACH = 10
CRAB_HUES = 3
ROAD_CLEAR = 40  # px from a road's centerline (the butterflies and crabs)


def place_fauna(fin, names, taken, props, prop_types, cell, sites, site_clear, seed):
    """[type, x, y, scale, rot, hue] for every flock, swarm, fish pair and crab
    (`props`: the ones placed before, their flowers drawing the butterflies; `taken` is
    read, never changed)"""
    rng = np.random.default_rng(seed)
    H, W = fin["biome"].shape
    biome = fin["biome"]
    water, sea = fin["water"], fin["sea"]
    frozen = fin["frozen"]
    fresh = water & ~sea & ~frozen & ~fin["bridge"] & ~fin["lava"]
    land = ~water & ~fin["lava"]
    road_far = fin["road_dist"] * cell >= ROAD_CLEAR
    sites = np.asarray(sites, float)

    flowers = np.zeros((H, W))
    if "flowers" in prop_types:
        f = prop_types.index("flowers")
        for p in props:
            if p[0] == f:
                flowers[min(H - 1, round(p[2] / cell)), min(W - 1, round(p[1] / cell))] = 1
        flowers = np.minimum(1, ndimage.gaussian_filter(flowers, 3) * 12)

    out = []
    counts = {}

    def scatter(kind, spacing, keep, where, hues, scales=(85, 115), boost=None,
                clear_sites=True):
        gx, gy = np.meshgrid(np.arange(spacing / 2, W * cell, spacing),
                             np.arange(spacing / 2, H * cell, spacing))
        x = (gx + rng.uniform(-0.5, 0.5, gx.shape) * spacing).ravel()
        y = (gy + rng.uniform(-0.5, 0.5, gy.shape) * spacing).ravel()
        x = np.clip(np.floor(x), 0, W * cell - 1)
        y = np.clip(np.floor(y), 0, H * cell - 1)
        i = np.clip(np.round(x / cell).astype(int), 0, W - 1)
        j = np.clip(np.round(y / cell).astype(int), 0, H - 1)
        roll = rng.uniform(0, 1, x.shape)
        u = rng.uniform(0, 1, x.shape)
        rot = rng.integers(0, 360, x.shape)
        hue = rng.integers(0, 1 << 16, x.shape)
        ok = where[j, i] & (roll < keep * (1 if boost is None else boost[j, i]))
        if clear_sites and len(sites):
            d = np.min(np.hypot(x[:, None] - sites[:, 0], y[:, None] - sites[:, 1]),
                       axis=1)
            ok &= d >= site_clear
        t = prop_types.index(kind)
        for k in np.nonzero(ok)[0]:
            scale = int(scales[0] + (scales[1] - scales[0]) * u[k])
            out.append([t, int(x[k]), int(y[k]), scale, int(rot[k]),
                        int(hues[hue[k] % len(hues)])])
            counts[kind] = counts.get(kind, 0) + 1

    # --- Birds, high up: over the woods, the lakes, the coast (gulls)
    for name, (spacing, keep, hues) in BIRD_BIOMES.items():
        if name in names:
            scatter("birds", spacing, keep, biome == names.index(name), hues,
                    clear_sites=False)
    lakes = fin["lakes"] & ~frozen
    scatter("birds", BIRD_LAKES[0], BIRD_LAKES[1],
            lakes & (ndimage.distance_transform_edt(lakes) >= LAKE_REACH),
            BIRD_LAKES[2], clear_sites=False)
    coast = (ndimage.distance_transform_edt(~sea) <= COAST_REACH) & \
        (ndimage.distance_transform_edt(sea) <= COAST_REACH)
    scatter("birds", BIRD_COAST[0], BIRD_COAST[1], coast, BIRD_COAST[2],
            clear_sites=False)

    # --- Butterflies over the meadows and the flowers
    free = land & road_far & ~taken & ~ndimage.binary_dilation(fin["circuit"],
                                                               iterations=2)
    hues = tuple(range(BUTTERFLY_HUES))
    for name, (spacing, keep) in BUTTERFLY_BIOMES.items():
        if name in names:
            scatter("butterflies", spacing, keep, free & (biome == names.index(name)),
                    hues, (80, 110), 1 + FLOWER_BOOST * flowers)

    # --- Fish in the lakes and the calm rivers
    gy_, gx_ = np.gradient(fin["h"])
    calm = np.hypot(gx_, gy_) < CALM_SLOPE
    calm = ndimage.binary_erosion(calm, iterations=1)
    deep = ndimage.distance_transform_edt(fresh) >= FISH_REACH
    scatter("fish", FISH[0], FISH[1], fresh & deep & calm & road_far,
            tuple(range(FISH_HUES)), (80, 120))

    # --- Crabs on the beaches, near the sea
    if "beach" in names:
        near_sea = ndimage.distance_transform_edt(~sea) <= CRAB_REACH
        scatter("crabs", CRABS[0], CRABS[1],
                free & (biome == names.index("beach")) & near_sea,
                tuple(range(CRAB_HUES)), (85, 120))

    print("fauna: %d (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in sorted(counts.items()))))
    return out
