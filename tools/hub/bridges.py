"""
The island's bridges: where a road's centerline crosses a river or a lake, a real
bridge over water that stays water (instead of a mound of earth in the river).

- the road's profile (island1_map.finalize): a level deck from bank to bank (the
  banks' line lifted above the water by the clearance), ramps on the banks;
- the deck's points (lay_bridges, once the other props are placed: they stay where
  they were): the road's points over the water and a ring beside them (DECK_WIDEN
  cells) keep the deck's height (the kart rolls on it) and get both the water and the
  bridge bits: the engine draws them as the water under the deck (its level read
  from the water beside), the kart never falls in;
- the bridge itself: props along the road, one per span (BRIDGE_TYPES, a model of
  unit length stretched to fit by its scale), from bank to bank: a stone arch on the
  old roads, planks on posts on the forest trails, a deck on piers over the lakes and
  the long crossings. Their parapets stop the kart (SOLID_PROPS, island.ts).
"""

import math

import numpy as np

#: A span's length (map px, the model drawn x1.5) per bridge type
BRIDGE_TYPES = {"bridgestone": 48, "bridgewood": 24, "bridgedeck": 60}
#: The deck's points: this many cells beyond the road's half width
DECK_WIDEN = 1.0
#: A span's model stretched (its scale) at most this much (a short crossing's lone
#: span a little short or long of its banks: the abutments hide it)
STRETCH = (0.85, 1.15)
#: The bridge reaches this far onto each bank beyond the water (map px)
ABUTMENT = 24
#: Samples (half cells) of the road around its water counted in the crossing
PAD = 2
#: Longer than this (map px): a deck on piers whatever the biome
LONG = 400
#: The biomes of the wooden bridges (with the mushroom trail)
WOOD_BIOMES = ("forest", "jungle", "swamp", "mushroom", "taiga")


def walkway_strip(shape, cell, start, direction, length, half):
    """The cells (a mask) of a strip from `start` (map px) along the unit `direction`
    over `length` px, `half` px on each side, and each cell's distance along it (px,
    from `start`; NaN outside)"""
    (x0, y0), (dx, dy) = start, direction
    H, W = shape
    reach = length + half + cell
    i0, i1 = max(0, int((x0 - reach) // cell)), min(W, int((x0 + reach) // cell) + 2)
    j0, j1 = max(0, int((y0 - reach) // cell)), min(H, int((y0 + reach) // cell) + 2)
    J, I = np.mgrid[j0:j1, i0:i1]
    ox, oy = I * cell - x0, J * cell - y0
    t = ox * dx + oy * dy
    s = -ox * dy + oy * dx
    inside = (t >= 0) & (t <= length) & (np.abs(s) <= half)
    mask = np.zeros(shape, bool)
    along = np.full(shape, np.nan)
    mask[j0:j1, i0:i1] = inside
    along[j0:j1, i0:i1] = np.where(inside, t, np.nan)
    return mask, along


def lay_walkway(fin, a_bits, under, heights):
    """A walkway over the water as the bridges' decks: the water points of `under` (a
    mask) keep the walkway's floor `heights` (px, an array over the map, read there)
    and get both the water and the bridge bits (the kart rolls on them, never falls
    in; the engine draws the water under them, its level read from the water beside).
    fin["deck"] gets them too (the shore drawn as under the bridges). Returns them."""
    a_water, a_bridge = a_bits
    deck = under & fin["water"] & ~fin["lava"]
    fin["h"][deck] = heights[deck]
    fin["water"] &= ~deck
    fin["bridge"] |= deck
    fin["attrs"][deck] |= a_water | a_bridge
    fin["deck"] = fin["deck"] | deck if "deck" in fin else deck
    return deck


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def level_deck(prof, req, wet, a, b, ids):
    """The deck over a crossing (samples a..b of a road's profile, `ids` its wet
    samples): the straight line from bank to bank, lifted where the water needs it
    (`req`: the water's surface plus the clearance) by the same amount all across the
    water, eased back to the banks over the ramps (no hump: the bridge's spans sit
    level)"""
    k = np.arange(a, b + 1, dtype=float)
    lin = prof[a] + (prof[b] - prof[a]) * (k - a) / max(b - a, 1)
    up = smoothstep(a, ids[0], k) if ids[0] > a else np.ones_like(k)
    down = 1 - smoothstep(ids[-1], b, k) if b > ids[-1] else np.ones_like(k)
    plateau = np.minimum(up, down)
    w = wet[a:b + 1]
    need = (req[a:b + 1] - lin)[w]
    amp = max(0.0, need.max()) if need.size else 0.0
    return lin + amp * plateau


def _kind(fin, names, cross, js, is_, length, trail):
    """A crossing's bridge type: its water (a lake), its length, its road, its biome"""
    if fin["lakes"][js, is_].any() or length > LONG:
        return "bridgedeck"
    biome = names[int(np.bincount(fin["biome"][js, is_]).argmax())]
    if cross[2] == trail or biome in WOOD_BIOMES:
        return "bridgewood"
    return "bridgestone"


def lay_bridges(fin, cell, names, prop_types, a_bits, road_half, trail):
    """The crossings' deck points (fin's heights, masks and attributes changed, fin
    ["deck"] set) and their bridges' props [type, x, y, scale, rot]. `trail`: the
    mushroom trail's road index (its bridges of wood)."""
    a_water, a_bridge = a_bits
    path = fin["road_path"]
    step = np.concatenate([[0], np.hypot(*np.diff(path, axis=0).T)])
    # (the roads are concatenated: no length across from one to the next)
    arc = np.cumsum(np.where(step > 2, 0, step)) * cell
    cross_id = np.full(len(path), -1)
    for n, (s0, s1, _) in enumerate(fin["crossings"]):
        cross_id[max(0, s0 - PAD):s1 + PAD + 1] = n
    on = cross_id[fin["road_i"]] >= 0
    deck = on & (fin["water"] | fin["bridge"]) & ~fin["lava"] & \
        (fin["road_dist"] <= road_half + DECK_WIDEN)
    new = deck & fin["water"]
    fin["h"][new] = fin["road_p"][new]
    fin["water"] &= ~new
    fin["bridge"] |= deck
    fin["attrs"][deck] |= a_water | a_bridge
    # (the walkways laid before, the swamp's boardwalks, kept)
    fin["deck"] = fin["deck"] | deck if "deck" in fin else deck

    props, counts = [], {k: 0 for k in BRIDGE_TYPES}
    for cross in fin["crossings"]:
        s0, s1, _ = cross
        pts = path[s0:s1 + 1]
        js = np.clip(np.round(pts[:, 1]).astype(int), 0, fin["h"].shape[0] - 1)
        is_ = np.clip(np.round(pts[:, 0]).astype(int), 0, fin["h"].shape[1] - 1)
        start, end = arc[s0] - ABUTMENT, arc[s1] + ABUTMENT
        kind = _kind(fin, names, cross, js, is_, end - start, trail)
        span = BRIDGE_TYPES[kind]
        n = max(1, int(round((end - start) / span)))
        length = (end - start) / n
        # (the road's samples of this crossing, a little beyond: the abutments)
        lo, hi = max(0, s0 - 8), min(len(path) - 1, s1 + 8)
        seg_arc, seg_x, seg_y = arc[lo:hi + 1], path[lo:hi + 1, 0], path[lo:hi + 1, 1]
        for k in range(n):
            d = start + (k + 0.5) * length
            x = np.interp(d, seg_arc, seg_x) * cell
            y = np.interp(d, seg_arc, seg_y) * cell
            dx = (np.interp(d + 8, seg_arc, seg_x) - np.interp(d - 8, seg_arc, seg_x))
            dy = (np.interp(d + 8, seg_arc, seg_y) - np.interp(d - 8, seg_arc, seg_y))
            rot = math.degrees(math.atan2(-dx, -dy)) % 360
            props.append([prop_types.index(kind), int(round(x)), int(round(y)),
                          int(round(100 * np.clip(length / span, *STRETCH))),
                          int(round(rot)) % 360])
        counts[kind] += 1
    print("bridges: %d (%s), %d spans, %d deck points" % (
        len(fin["crossings"]), ", ".join("%s %d" % kv for kv in counts.items()),
        len(props), deck.sum()))
    return props
