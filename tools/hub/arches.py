"""
The sites' arches kept clear: the engine draws an arch over the road at each race and
arena site (`hub-markers.ts` `arch`: its pillars ARCH_HALF px, or the road's half width
plus PILLAR_OFF, either side of the road's middle, across the road nearest the site,
`roadAt`); nothing may stand in it nor in its passage (a tree through a pillar, a bench
under it). `clear_arches` takes out every prop in a site's passage (a box round the
arch: PASSAGE_SIDE px beyond its pillars across the road, PASSAGE_ALONG px before and
after it along the road), but the ground's own (FLOOR_OK: paving, bridge decks, Toit
Néon's façades along its deck's edge) and the birds flying above, and every prop
through a pillar (PILLAR_KEEP px round its axis) of any arch, a circuit's start's
too; `in_arches` lists those left (check_island.py).

`arch_faults` (check_island.py) checks the arches against the roads: each arch on its
road's centreline (ARCH_ON_ROAD px: the meanders pushed some roads away from their
sites, island1_map.py ON_THEIR_ROAD puts those arches back on it) and its pillars off
every other road (PILLAR_CLEAR px beyond its half width: a road ending at the site, a
crossroads), a circuit's start's too (its arch across the track: the island's road
running by it or its spur road joining the track there kept off its pillars,
island1_map.py PILLAR_DETOURS and the spur roads' ends).

The road at a site as `roadAt` picks it: among the roads (the island's, the circuits',
the trails, the tunnel's approaches: island.json's order) within ROAD_REACH px of the
site, a road going through it wins over one ending there, a circuit's (wider) over the
island's. A site with no road within reach (an arena laid into the island: its arch
turned toward its spur road far off) or on a circuit's road (its start line, the
circuit's own props round it) has its passage left alone (its pillars cleared all the
same); a site entered by its teleport pad or the village has no arch.

island1_map.py's export calls `clear_arches` last, after the streams (every other prop
stays where it was); no random numbers.
"""

import math

#: The arch (hub-markers.ts): its pillars this far from the road's middle at least, or
#: the road's half width plus this; the island's roads' half width; the road's reach
ARCH_HALF = 44
PILLAR_OFF = 18
ROAD_HALF = 26
ROAD_REACH = 120
#: The passage kept clear: px beyond the pillars' axis across the road (a pillar's cap
#: 6, a prop's trunk and crown), px before and after the arch along the road
PASSAGE_SIDE = 22
PASSAGE_ALONG = 48
#: An arch on its road: its middle at most this far (px) from the road's centreline;
#: its pillars (over an island road) at least the road's half width plus this from
#: another road's centreline (a pillar's cap 6, a margin); a prop's trunk at least
#: this far (px) from a pillar's axis, every arch's (the pillar 9 px square, its cap
#: 12; the trunk's own few px)
ARCH_ON_ROAD = 8
PILLAR_CLEAR = 16
PILLAR_KEEP = 12
#: Props left in a passage: types, or (type, variant bit) for one variant only: the
#: ground's own (Visite Urbaine's paving, the bridges' decks), the birds above; Toit
#: Néon's façades and its ramp's walls (`roofshell` 1, 2, 4, 8, 16: the deck's edge,
#: out of its arch's way, its ramp through their gap, circuits.py ROOF_SHELL,
#: ROOF_RAMP_WALL)
FLOOR_OK = {"bridgestone", "bridgewood", "bridgedeck", "birds", ("tourplace", 16),
            ("roofshell", 31)}


def road_at(site, roads, halves, index=False):
    """The road at a site (hub-markers.ts roadAt, without its fallback): (its unit
    direction (x, y px), its half width), or None with no road within ROAD_REACH; with
    `index`, (its direction, its half width, its index in roads); None for an arch
    given its own way (`archWay`: in the air, the Vaisseau alien's start, no road nor
    ground of the island under it)"""
    if site.get("archWay"):
        return None
    best, found = math.inf, None
    for r, road in enumerate(roads):
        if len(road) < 2:
            continue
        dist = [math.hypot(x - site["x"], y - site["y"]) for x, y in road]
        nearest = min(range(len(road)), key=dist.__getitem__)
        if dist[nearest] > ROAD_REACH:
            continue
        through = 0 < nearest < len(road) - 1
        half = halves[r] if r < len(halves) else ROAD_HALF
        score = dist[nearest] - (1000 if through else 0) - (2000 if half > ROAD_HALF else 0)
        if score < best:
            best = score
            ax, ay = road[max(0, nearest - 1)]
            bx, by = road[min(len(road) - 1, nearest + 1)]
            norm = math.hypot(bx - ax, by - ay) or 1
            found = ((bx - ax) / norm, (by - ay) / norm), half, r
    return found if found is None or index else found[:2]


def passages(sites, roads, halves):
    """The arches' passages: per arch, (site id, x, y, the road's direction, half its
    width across: the pillars plus PASSAGE_SIDE)"""
    out = []
    for site in sites:
        if site.get("entry") == "pad" or site["kind"] in ("village", "place"):
            continue
        road = road_at(site, roads, halves)
        if road is None or road[1] > ROAD_HALF:
            continue
        (dx, dy), half = road
        out.append((site["id"], site["x"], site["y"], (dx, dy),
                    max(ARCH_HALF, half + PILLAR_OFF) + PASSAGE_SIDE))
    return out


def _kept(p, prop_types):
    kind = prop_types[p[0]] if 0 <= p[0] < len(prop_types) else None
    hue = p[5] if len(p) > 5 else 0
    return kind in FLOOR_OK or any(
        isinstance(k, tuple) and k[0] == kind and hue & k[1] for k in FLOOR_OK)


def pillars(sites, roads, halves):
    """Every arch's pillars (the circuits' starts' too): [(site id, (x, y) px, the
    road's index, its half width)]"""
    out = []
    for site in sites:
        if site.get("entry") == "pad" or site["kind"] in ("village", "place"):
            continue
        found = road_at(site, roads, halves, index=True)
        if found is None:
            continue
        (dx, dy), half, r = found
        arch = max(ARCH_HALF, half + PILLAR_OFF)
        for s in (-1, 1):
            out.append((site["id"], (site["x"] - s * arch * dy, site["y"] + s * arch * dx),
                        r, half))
    return out


def in_pillars(props, sites, roads, halves, prop_types):
    """The props through an arch's pillar, every arch's (but FLOOR_OK): [(site id,
    prop)]"""
    found = []
    for sid, (x, y), _, _ in pillars(sites, roads, halves):
        for p in props:
            if math.hypot(p[1] - x, p[2] - y) < PILLAR_KEEP and not _kept(p, prop_types):
                found.append((sid, p))
    return found


def in_arches(props, sites, roads, halves, prop_types):
    """The props in an arch's passage or through a pillar (but FLOOR_OK): [(site id,
    prop)]"""
    found = in_pillars(props, sites, roads, halves, prop_types)
    for sid, x, y, (dx, dy), side in passages(sites, roads, halves):
        for p in props:
            ox, oy = p[1] - x, p[2] - y
            if abs(ox * dx + oy * dy) < PASSAGE_ALONG and abs(ox * dy - oy * dx) < side \
                    and not _kept(p, prop_types) and all(q is not p for _, q in found):
                found.append((sid, p))
    return found


def clear_arches(props, sites, roads, halves, prop_types):
    """The props without those in the arches' passages; prints what went"""
    out = in_arches(props, sites, roads, halves, prop_types)
    gone = {id(p) for _, p in out}
    for sid, p in out:
        print("arch %s: %s (%d, %d) removed" % (sid, prop_types[p[0]], p[1], p[2]))
    return [p for p in props if id(p) not in gone]


def _polyline_dist(x, y, road):
    """px from (x, y) to a polyline (px)"""
    best = math.inf
    for (ax, ay), (bx, by) in zip(road[:-1], road[1:]):
        abx, aby = bx - ax, by - ay
        t = max(0.0, min(1.0, ((x - ax) * abx + (y - ay) * aby) /
                         max(abx * abx + aby * aby, 1e-9)))
        best = min(best, math.hypot(x - ax - abx * t, y - ay - aby * t))
    return best


def arch_faults(sites, roads, halves):
    """Every arch (the circuits' starts' too) against the roads: [(site id, fault)],
    the fault "off its road by N px" (its middle more than ARCH_ON_ROAD px off its
    road's centreline: beside it, a pillar on it) or "pillar on road R" (a pillar
    within another road's half width plus PILLAR_CLEAR of its centreline; a circuit's
    start's arch too)"""
    faults = []
    for site in sites:
        if site.get("entry") == "pad" or site["kind"] in ("village", "place"):
            continue
        found = road_at(site, roads, halves, index=True)
        # (a tower's site, entered by its doors: its arch on its deck, its spur road
        # ending at its main door at its foot, circuits.py _door)
        if found is None or site.get("doors"):
            continue
        off = _polyline_dist(site["x"], site["y"], roads[found[2]])
        if off > ARCH_ON_ROAD:
            faults.append((site["id"], "off its road by %d px" % off))
    for sid, (x, y), r, half in pillars(sites, roads, halves):
        for k, road in enumerate(roads):
            other = halves[k] if k < len(halves) else ROAD_HALF
            if k != r and len(road) > 1 and \
                    _polyline_dist(x, y, road) < other + PILLAR_CLEAR:
                faults.append((sid, "pillar on road %d" % k))
    return faults
