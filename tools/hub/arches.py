"""
The sites' arches kept clear: the engine draws an arch over the road at each race and
arena site (`hub-markers.ts` `arch`: its pillars ARCH_HALF px, or the road's half width
plus PILLAR_OFF, either side of the road's middle, across the road nearest the site,
`roadAt`); nothing may stand in it nor in its passage (a tree through a pillar, a bench
under it). `clear_arches` takes out every prop in a site's passage (a box round the
arch: PASSAGE_SIDE px beyond its pillars across the road, PASSAGE_ALONG px before and
after it along the road), but the ground's own (FLOOR_OK: paving, bridge decks, Toit
Néon's façades along its deck's edge) and the birds flying above; `in_arches` lists those left (check_island.py).

The road at a site as `roadAt` picks it: among the roads (the island's, the circuits',
the trails, the tunnel's approaches: island.json's order) within ROAD_REACH px of the
site, a road going through it wins over one ending there, a circuit's (wider) over the
island's. A site with no road within reach (an arena laid into the island: its arch
turned toward its spur road far off) or on a circuit's road (its start line, the
circuit's own props round it) is left alone; so is a site entered by its teleport pad
or the village (no arch).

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
#: Props left in a passage: types, or (type, variant bit) for one variant only: the
#: ground's own (Visite Urbaine's paving, the bridges' decks), the birds above; Toit
#: Néon's façades and its ramp's walls (`roofshell` 1, 2, 4, 8, 16: the deck's edge,
#: out of its arch's way, its ramp through their gap, circuits.py ROOF_SHELL,
#: ROOF_RAMP_WALL)
FLOOR_OK = {"bridgestone", "bridgewood", "bridgedeck", "birds", ("tourplace", 16),
            ("roofshell", 31)}


def road_at(site, roads, halves):
    """The road at a site (hub-markers.ts roadAt, without its fallback): (its unit
    direction (x, y px), its half width), or None with no road within ROAD_REACH"""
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
            found = ((bx - ax) / norm, (by - ay) / norm), half
    return found


def passages(sites, roads, halves):
    """The arches' passages: per arch, (site id, x, y, the road's direction, half its
    width across: the pillars plus PASSAGE_SIDE)"""
    out = []
    for site in sites:
        if site.get("entry") == "pad" or site["kind"] == "village":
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


def in_arches(props, sites, roads, halves, prop_types):
    """The props in an arch's passage (but FLOOR_OK): [(site id, prop)]"""
    found = []
    for sid, x, y, (dx, dy), side in passages(sites, roads, halves):
        for p in props:
            ox, oy = p[1] - x, p[2] - y
            if abs(ox * dx + oy * dy) < PASSAGE_ALONG and abs(ox * dy - oy * dx) < side \
                    and not _kept(p, prop_types):
                found.append((sid, p))
    return found


def clear_arches(props, sites, roads, halves, prop_types):
    """The props without those in the arches' passages; prints what went"""
    out = in_arches(props, sites, roads, halves, prop_types)
    gone = {id(p) for _, p in out}
    for sid, p in out:
        print("arch %s: %s (%d, %d) removed" % (sid, prop_types[p[0]], p[1], p[2]))
    return [p for p in props if id(p) not in gone]
