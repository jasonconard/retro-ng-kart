"""
The big solid props' footings: the buildings, ruins and large pieces laid on a slope
showed their downhill feet floating (the engine stands a prop at the ground's height
at its centre, hub-props.ts). Once every prop is laid, the ground under each such
footprint is levelled to the height at its centre (the prop stays exactly where it
was, at the same height), eased into the slope round it over a few cells:

- only where it shows: the ground under the footprint dipping more than TOLERANCE px
  below its centre (the props already laid on flattened ground are left alone);
- never the roads, trails, bridges, water and lava and their banks, the circuits laid
  into the island, the sea: those points keep their height (no road or trail moves);
- the biggest first, each footprint's levelled points kept by the smaller ones after
  it (two neighbours never undo each other); a step too high for the easing (a
  cliff) is left as it was rather than cut (no spike).

island1_map.py's export calls lay_footings last, after every site is dressed (no
random numbers: the rest of the island unchanged).

What is left (a footprint by a road, a trail, the water or the lava, whose ground may
not move): the models' own base carried down under the ground (hub-props.ts
FOOTING_Z: a plinth, a foot, stilts; PLINTHS below). `floating` lists the big props
whose feet still show (the export prints them, check_island.py counts them).
"""

import math

import numpy as np
from scipy import ndimage

#: px: the ground dipping this much under a footprint below its centre shows its feet
TOLERANCE = 3.0
#: px: a footprint whose ground strays further than this from its centre (a cliff) is
#: left as it was
MAX_STEP = 60.0
#: The easing round a footprint: (margin px, share of the way to the level), outermost
#: first
EASE = ((48, 0.25), (32, 0.5), (16, 0.75))
#: Cells kept round the water, the lava and the bridges (their banks)
BANK_KEEP = 2
#: px kept round the trails' centrelines (their half width and a margin)
TRAIL_KEEP = 13 + 16
#: The footprints levelled: half width (model x), half depth (model y), model units
#: (as the engine's island.ts SOLID_PROPS; a pair of feet: their whole span); the
#: buildings' and ruins' own come from island1_map.py (FOOTPRINTS, RUIN_FOOTPRINTS)
FOOTINGS = {
    # (the desert's oases, statues and camps; the farms' haystacks)
    "caravanserai": (35, 35), "colossus": (16, 20), "colossushead": (28, 18),
    "tent": (11, 7), "haystack": (7, 9.5),
    # (the coast's lighthouses and fishing huts)
    "lighthouse": (9.5, 9.5), "fishhut": (10, 9),
    # (the red canyon's natural arches, its fairy chimneys)
    "stonearch": (31, 5), "hoodoo": (6.5, 6.5),
    # (the mountain's chalets and refuges, its cable car's stations and pylons)
    "chalet": (11, 9), "cablestation": (14, 16), "cablepylon": (4, 4),
    # (the indoor races' buildings)
    "factory": (48, 30), "toxiclab": (46, 26), "launchbase": (44, 20),
    "galapalace": (50, 26),
    # (Lava Works' forges and crucibles; Dédale Ninja's watchtowers)
    "forge": (34, 23), "crucible": (10, 10), "watchtower": (7, 8),
    # (Station orbitale's dish antennas: their base)
    "orbitdish": (6, 6),
}
#: The props drawn in variants: by type, the variant's footprint, by its hue (as the
#: engine's SOLID_VARIANTS)
FOOTING_VARIANTS = {
    # (Dojo Sakura's and Dédale Ninja's halls, gate, bell pavilion, pagoda, torii)
    "dojohall": {1: (107, 38), 2: (77, 30), 4: (48, 24), 8: (24, 24), 16: (20, 20),
                 32: (28.7, 2.7)},
    # (Route des illusions' endless stair, arch to nowhere, cube on its corner; its
    # monolith)
    "impossible": {1: (15, 15), 2: (17.25, 3.25), 4: (7, 7)},
    "monolith": {1: (6.5, 3)},
    # (Forêt Potage's great soup pot on its hearth)
    "soupprop": {1: (24, 24)},
    # (Valhalla's great hall, its longship on its rollers)
    "longhall": {1: (17, 37), 2: (10, 34)},
    # (Frost Peak's observatory, its weather mast)
    "frostpeak": {1: (17, 17), 2: (3.8, 3.8)},
    # (Neon Harbour's gantry crane (the span of its legs), its warehouse)
    "portcrane": {1: (12.8, 10.6), 4: (20.4, 13.4)},
    # (Circuit Tina's grandstand, timing tower, pit building)
    "tinastand": {1: (38, 13), 2: (4.7, 4.7), 4: (30, 9)},
    # (Toit Néon's tower, its lower blocks)
    "rooftower": {1: (25, 22), 2: (24.5, 16)},
    # (Station orbitale's launch pad, control centre, tanks, bunker)
    "orbitpad": {1: (30, 30), 2: (26, 14), 4: (16, 9), 8: (11, 8)},
    # (Visite Urbaine's clock tower, fountain, bandstand)
    "tourplace": {1: (8, 8), 2: (10, 10), 4: (9.5, 9.5)},
    # (the stone watchtowers on the crests: their footing)
    "castle": {8: (8.6, 8.6)},
    # (Skjaldvik's longhouses and great hall, viking_village.py)
    "vikingvillage": {1: (8.6, 19.4), 2: (14.2, 30.4)},
}
#: Model units: the types whose base the engine carries down under the ground
#: (hub-props.ts FOOTING_Z; the dojo's halls: its pagoda, variant 16, alone)
PLINTH = 35
PLINTHS = {"house", "house2", "ruinwall", "ruinfallen", "watchtower", "forge",
           "crucible", "lighthouse", "fishhut", "chalet", "hoodoo", ("dojohall", 16),
           ("longhall", 1), ("frostpeak", 1), ("frostpeak", 2),
           ("portcrane", 1), ("portcrane", 4),
           ("tinastand", 1), ("tinastand", 2), ("tinastand", 4),
           ("rooftower", 1), ("rooftower", 2),
           "cablepylon",
           ("orbitpad", 1), ("orbitpad", 2), ("orbitpad", 8),
           ("tourplace", 1), ("castle", 8),
           ("vikingvillage", 1), ("vikingvillage", 2)}
#: Not standing on the ground (a gate's lintel on its two pillars)
AIRBORNE = {"ruinlintel"}
#: The points sampled across a footprint, along each side
SAMPLES = 17


def facet_heights(h, x, y, cell):
    """The ground's height (px) at points (x, y px arrays), on the facets the engine
    draws (island.ts facetAt: each cell cut along its diagonal)"""
    rows, cols = h.shape
    gx, gy = np.asarray(x, float) / cell, np.asarray(y, float) / cell
    i = np.clip(np.floor(gx).astype(int), 0, cols - 2)
    j = np.clip(np.floor(gy).astype(int), 0, rows - 2)
    fx, fy = gx - i, gy - j
    z00, z10, z11, z01 = h[j, i], h[j, i + 1], h[j + 1, i + 1], h[j + 1, i]
    return np.where(fx >= fy, z00 + fx * (z10 - z00) + fy * (z11 - z10),
                    z00 + fy * (z01 - z00) + fx * (z11 - z01))


def floating(h, props, prop_types, cell, footprints, scale_k):
    """The big solid props whose feet still show: (dip px beyond their base, type, hue,
    x, y), the deepest first. A prop stands at the ground's height at its centre; its
    dip: how far the ground under its footprint falls below that, less what its base
    reaches down (PLINTHS)"""
    shapes = {**footprints, **FOOTINGS}
    u = np.linspace(-1, 1, SAMPLES)
    U, V = [a.ravel() for a in np.meshgrid(u, u)]
    out = []
    for p in props:
        kind = prop_types[p[0]]
        hue = p[5] if len(p) > 5 else 0
        half = FOOTING_VARIANTS[kind].get(hue) if kind in FOOTING_VARIANTS else \
            shapes.get(kind)
        if half is None or kind in AIRBORNE:
            continue
        k = scale_k * p[3] / 100
        r = math.radians(p[4])
        lx, ly = U * half[0] * k, V * half[1] * k
        # (model x, y turned, y up: map y down)
        xs = p[1] + math.cos(r) * lx - math.sin(r) * ly
        ys = p[2] - (math.sin(r) * lx + math.cos(r) * ly)
        level = float(facet_heights(h, [p[1]], [p[2]], cell)[0])
        base = PLINTH * k if kind in PLINTHS or (kind, hue) in PLINTHS else 0.0
        dip = level - float(facet_heights(h, xs, ys, cell).min()) - base
        if dip > TOLERANCE:
            out.append((dip, kind, hue, p[1], p[2]))
    out.sort(key=lambda t: -t[0])
    return out


def lay_footings(fin, props, prop_types, cell, trails, footprint, footprints,
                 scale_k):
    """The ground levelled under the big solid props on a slope (fin["h"] changed, see
    above). `trails`: px polylines; `footprint(x, y, rot, hx, hy, margin)`: the cells
    under a footprint; `footprints`: the buildings' and ruins' own (type: half extents,
    model units); `scale_k`: the props drawn this much bigger. Returns the number of
    props levelled, by type"""
    h = fin["h"]
    rows, cols = h.shape
    wet = fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"]
    locked = ndimage.binary_dilation(wet, iterations=BANK_KEEP) | fin["road"] | \
        fin["circuit"]
    # (the trails: their band, from their polylines)
    near = np.zeros_like(locked)
    for t in trails:
        for x, y in np.asarray(t, float):
            i0, i1 = max(0, int((x - TRAIL_KEEP) // cell)), min(cols, int((x + TRAIL_KEEP) // cell) + 2)
            j0, j1 = max(0, int((y - TRAIL_KEEP) // cell)), min(rows, int((y + TRAIL_KEEP) // cell) + 2)
            J, I = np.mgrid[j0:j1, i0:i1]
            near[j0:j1, i0:i1] |= np.hypot(I * cell - x, J * cell - y) < TRAIL_KEEP
    locked |= near
    shapes = {**footprints, **FOOTINGS}
    todo = []
    for p in props:
        kind = prop_types[p[0]]
        hue = p[5] if len(p) > 5 else 0
        half = FOOTING_VARIANTS[kind].get(hue) if kind in FOOTING_VARIANTS else \
            shapes.get(kind)
        if half is None:
            continue
        k = scale_k * p[3] / 100
        todo.append((half[0] * half[1] * k * k, kind, p[1], p[2], p[4],
                     half[0] * k, half[1] * k))
    todo.sort(key=lambda t: -t[0])
    levelled = np.zeros_like(locked)
    counts = {}
    worst = 0.0
    cliffs = 0
    for _, kind, x, y, rot, hx, hy in todo:
        # (the points round it too: the ground's facets under its edges)
        jj, ii = footprint(x, y, rot, hx, hy, cell)
        free = ~locked[jj, ii] & ~levelled[jj, ii]
        if not free.any():
            continue
        level = float(ndimage.map_coordinates(h, [[y / cell], [x / cell]], order=1,
                                              mode="nearest")[0])
        # (the dip under its free points: the locked ones keep their height)
        core = h[jj, ii]
        dip = level - core[free].min()
        if dip <= TOLERANCE:
            continue
        if np.abs(core - level).max() > MAX_STEP:
            cliffs += 1
            continue
        for margin, share in EASE:
            rj, ri = footprint(x, y, rot, hx, hy, cell + margin)
            ok = ~locked[rj, ri] & ~levelled[rj, ri]
            rj, ri = rj[ok], ri[ok]
            h[rj, ri] += (level - h[rj, ri]) * share
        cj, ci = jj[free], ii[free]
        worst = max(worst, float(dip))
        h[cj, ci] = level
        levelled[cj, ci] = True
        counts[kind] = counts.get(kind, 0) + 1
    print("footings: %d of %d big props levelled (worst dip %.0f px, %d on a cliff "
          "left), %s" % (sum(counts.values()), len(todo), worst, cliffs,
                         ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    left = floating(h, props, prop_types, cell, footprints, scale_k)
    print("footings: %d big props still floating%s" % (len(left), "".join(
        "\n  %s/%d (%d, %d) %.0f px" % (kind, hue, x, y, dip)
        for dip, kind, hue, x, y in left)))
    return counts
