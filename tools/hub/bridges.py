"""
The island's bridges: where a road's centerline crosses a river or a lake, a real
bridge over water that stays water (instead of a mound of earth in the river).

- the road's profile (island1_map.finalize, level_deck): a level deck, one height
  from beyond one bank to beyond the other (the banks' mean, at least the clearance
  over the water: its spans, each drawn level, never a staircase), ramps on the banks
  easing into it with no step;
- the deck's points (lay_bridges, once the other props are placed: they stay where
  they were): the road's points over the water and a ring beside them (DECK_WIDEN
  cells) keep the deck's height (the kart rolls on it), the water beside the road
  within that width up to SIDE_PAD beyond the crossing too (its ribbon's edge never
  over a bank), and get both the water and the bridge bits: the engine draws them as the water under the deck (its level read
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
#: The deck level this far beyond the water along the road (map px): the abutments,
#: and a span stretched past them (STRETCH), all on the level deck
DECK_PAD = ABUTMENT + 16
#: A ramp from the road up (or down) to the deck: at least this long (map px)
RAMP = 192
#: Samples (half cells) of the road around its water counted in the crossing
PAD = 2
#: The water beside the road this far (map px) beyond its crossing along it (its level
#: deck, DECK_PAD, and the ramp's first rows) within the deck's width also decked: the
#: bank's water reaching under the ribbon's edge next to an abutment (a river along the
#: road there) left a facet down to the water under its edge, a dihedral across the
#: road at the deck's end (road 5's bridge, (11 290, 9 530))
SIDE_PAD = DECK_PAD + 96
#: Longer than this (map px): a deck on piers whatever the biome
LONG = 400
#: The biomes of the wooden bridges (with the mushroom trail)
WOOD_BIOMES = ("forest", "jungle", "swamp", "mushroom", "taiga")


def walkway_strip(shape, cell, start, direction, length, half, across=False):
    """The cells (a mask) of a strip from `start` (map px) along the unit `direction`
    over `length` px, `half` px on each side, and each cell's distance along it (px,
    from `start`; NaN outside); with `across`, each cell's distance off its axis too
    (px, NaN outside)"""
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
    if across:
        off = np.full(shape, np.nan)
        off[j0:j1, i0:i1] = np.where(inside, np.abs(s), np.nan)
        return mask, along, off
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


def level_deck(prof, req, arc, w0, w1, grade, fixed):
    """The deck over a crossing (a road's profile, px or any unit; `arc` its samples'
    distance along the road, map px; w0..w1 its samples over the water; `grade` the
    steepest ramp, height per map px): level from DECK_PAD before the water to DECK_PAD
    after it (the spans drawn level, one height for all: no step between them), at
    the banks' mean height, lifted where the water needs it (`req`: the water's
    surface plus the clearance), eased back to the road on each bank over a ramp of
    RAMP px at least (longer when the bank is far below or above the deck: never
    steeper than `grade`), its ends' slopes nil (the ramp meets the deck with no
    step). `fixed`: the samples another deck holds (left alone, set with this one's).
    Returns the new profile and the deck's level."""
    flat = (arc >= arc[w0] - DECK_PAD) & (arc <= arc[w1] + DECK_PAD)
    f0, f1 = np.nonzero(flat)[0][[0, -1]]
    level = max(float(req[f0:f1 + 1].max()), (prof[f0] + prof[f1]) / 2)
    out = prof.copy()
    for end, side in ((f0, -1), (f1, 1)):
        # (a smoothstep's steepest slope: 1.5 times its mean)
        run = max(RAMP, 1.5 * abs(level - prof[end]) / grade)
        away = side * (arc - arc[end])
        ramp = (away > 0) & (away < run) & ~fixed
        t = smoothstep(0, run, away[ramp])
        out[ramp] = level + (prof[ramp] - level) * t
    out[flat] = level
    fixed |= flat
    return out, level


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
    # (each sample's road: the samples of the crossing's own road only)
    seg = np.cumsum(step > 2)
    cross_id = np.full(len(path), -1)
    for n, (s0, s1, _) in enumerate(fin["crossings"]):
        cross_id[max(0, s0 - PAD):s1 + PAD + 1] = n
        beside = (seg == seg[s0]) & (arc >= arc[s0] - SIDE_PAD) & \
            (arc <= arc[s1] + SIDE_PAD)
        cross_id[beside & (cross_id < 0)] = n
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
