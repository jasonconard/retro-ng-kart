"""
The shallows: the water the kart wades through (hub: island.ts wadeAt). The water
has no bed (a point of water is its surface): its depth is read from its distance to
the land, the same distance the water's shader paints its shallows by (shore_map).

- A point of liquid water (the water bit, not under a bridge's deck, not frozen: the
  snow biome's ice is driven on already, not lava) is wadeable within WADE_REACH cells
  of the land (its distance as shore_map's: the nearest land point's, less half a
  cell), its depth level (2 bits, the flags' bits 2..3, WADE_SHIFT) from 3 (its first
  ring: the shore's edge) down to 1 (the last ring the kart may drive in); 0 beyond:
  the deep water, where the kart falls in as before. A stream (1 to 2 cells across), a
  narrow river (up to ~5 cells) is wadeable from bank to bank: the kart fords it; a
  wide river, a lake, the sea only along their shores.
- Not where the kart could not drive out of it: the nearest land more than WADE_BANK
  px over the water (a cliff, a high bank), within QUAY_CLEAR cells of a quay's wall or
  of a bridge (its abutments, its deck over the water), in the city (its canals, its
  harbour: walls), nor where the water itself falls (its surface stepping more than
  FALL_STEP px from a point to the next: a waterfall, a rapid; FALL_CLEAR cells round
  it).

island1_map.py's export ORs the levels into the region files' flags (format 2's bits
2..3, free until now: an older file reads as no shallows at all) and puts the wadeable
water in the shore map's green channel (the shader's fords, hub-water.ts). No random
numbers; every point depends only on the water and land within a few cells of it.
"""

import numpy as np
from scipy import ndimage

#: Cells from the land (shore_map's distance) the kart may wade out to; the depth
#: levels' limits (3: up to the first, 2: the second, 1: the third)
WADE_REACH = 2.5
WADE_LEVELS = (0.95, 1.75, WADE_REACH)
#: px: the nearest land at most this much over the water's surface
WADE_BANK = 12.0
#: Cells kept deep round a quay's wall, a bridge (its points, its deck)
QUAY_CLEAR = 3
#: px between two water points' surfaces (a fall) and cells kept deep round it
FALL_STEP = 6.0
FALL_CLEAR = 2
#: The level's place in the flags' byte (bits 2..3)
WADE_SHIFT = 2
WADE_MASK = 0x0C


def wade_levels(attrs, h, biome, names, quay=None, a_water=16, a_bridge=64, a_lava=128):
    """The wadeable water's depth levels per point (uint8, 0: none or deep, 1 deepest
    .. 3 shallowest). `attrs`: the flags, `h`: the heights (px, the water at its
    surface), `biome`: the biome indices (`names` their ids), `quay`: the quays' walls"""
    water = (attrs & a_water) != 0
    bridge = (attrs & a_bridge) != 0
    lava = (attrs & a_lava) != 0
    snow = names.index("snow") if "snow" in names else -1
    liquid = water & ~bridge & ~lava & (biome != snow)
    # (the distance as shore_map's: the bridges, the ice count as land)
    inside, (ji, ii) = ndimage.distance_transform_edt(liquid, return_indices=True)
    d = inside - 0.5
    bank = h[ji, ii] - h
    ok = liquid & (d <= WADE_REACH) & (bank <= WADE_BANK)
    # (the bridges, the quays: their walls and abutments)
    walls = bridge.copy()
    if quay is not None:
        walls |= quay
    ok &= ~ndimage.binary_dilation(walls, iterations=QUAY_CLEAR)
    if "city" in names:
        ok &= biome != names.index("city")
    # (the falls: a water point whose surface steps from a water neighbour's)
    step = np.zeros(h.shape, bool)
    for axis in (0, 1):
        diff = np.abs(np.diff(h, axis=axis))
        both = liquid[:-1, :] & liquid[1:, :] if axis == 0 else \
            liquid[:, :-1] & liquid[:, 1:]
        steep = both & (diff > FALL_STEP)
        if axis == 0:
            step[:-1, :] |= steep
            step[1:, :] |= steep
        else:
            step[:, :-1] |= steep
            step[:, 1:] |= steep
    if step.any():
        ok &= ~ndimage.binary_dilation(step, iterations=FALL_CLEAR)
    level = np.zeros(h.shape, np.uint8)
    for n, limit in enumerate(reversed(WADE_LEVELS)):
        level[ok & (d <= limit)] = n + 1
    return level


def wade_bits(level):
    """The levels as the flags' bits (OR them into the flags' byte)"""
    return (level.astype(np.uint8) << WADE_SHIFT) & WADE_MASK
