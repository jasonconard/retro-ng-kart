"""
A player's drawing after racing Valhalla on the island: « on avance, on a un virage
antigravité, on passe un pont et un tunnel pour traverser le piton, au bout on tourne à
gauche et ça descend plus bas, on tourne ensuite pour repasser un pont et un tunnel
sous l'autre tunnel, ensuite on passe un pont qui nous remet proche de l'arrivée et on
monte une pente pour se remettre au niveau du sol. J'ai agrandi la zone de gouffre :
on pouvait se méprendre entre le chemin qui fait le tour du cratère et les ponts. »

The island's own lap (circuits.py: its spec's `detour`, `_centerline`; its race on its
map apart keeps its ring): a figure of eight on two levels. From the grid on the east
side south to the banked corner on the crater's wall, west along the south side, then
north across the lake: a wooden bridge, a tunnel through the peak under the hall, a
second bridge (the high passage, level); left on the north side, down the north-west
arc to the low level on the west side; east again: a bridge, a tunnel through the
peak UNDER the first one, a bridge (the low passage, level); then left up the last
ramp to the north side and round to the grid. The stretches of its race's ring the lap
leaves (north-east, south-west) are no road any more: the lake, up to the wall's foot.

In three steps:

- the relief (with the crater: valhalla_crater.py `courses`, `crater`): the lake
  brought up to the track's edge at the bridges' ends, the peak cut down to the decks
  before each portal and shaped round them (the low passage's portals at the end of a
  spur of rock out of the peak's foot), the lake's points under the bridges their
  decks (the island's bridges': both bits, the kart rolls on their height, the engine
  draws the water under them);
- its road (circuits.py detour_road, _track): the road's flag along the lap on the
  ground, on its bridges and before its portals, the track's slabs on the ground
  there (none on the planks), its ribbons from each passage's last bridge round to
  the next one's first (none over the peak);
- `lay_detour` (right after the gate's tunnel, valhalla_gate.py lay_gate): each
  passage's tube's points and portals' strips flagged (tunnels.py), kept by the
  softened steps and the streams; its portals and sections the gate's (the
  underworld's look); the bridges' spans (`valhallaprop` 128, hub-props.ts
  helBridgeSpan: planks, low railings that stop the kart, posts down into the lake;
  48 px each, drawn level, a little onto the rock at both ends); the plants on its
  way removed.

Its tunnels are `open` (island.json's `tunnels`, hub-tunnels.ts): nothing drives on
the peak over them (the lake all round it), so a kart in a tunnel's band is on its
floor, the race's AI karts too (the other tunnels are entered by a portal, the player's
kart alone). They cross in the peak, one 88 px over the other: there a kart stays on
the floor nearest its own height (the tunnel it came in by).

No random numbers.
"""

import math

import numpy as np

from circuits import DECK_SPAN, detour_courses, map_size, to_island
from tunnels import (A_PORTAL, A_TUNNEL, AIRBORNE, CLEAR, DRIVE_HALF, SECTION, STRIP,
                     TUBE_HALF, _height)
from valhalla_crater import DECK_HALF
from valhalla_gate import HEL, HEL_LIT

#: The bridges' spans' variant (hub-props.ts valhallaPropParts; their places:
#: circuits.py detour_courses' `spans`, DECK_SPAN px each)
BRIDGE = 128
#: A portal's rock footing's variant (hub-props.ts helRockFoot), its origin this far
#: out of the portal's face (px: on the deck, level: HEL_FOOT.face model units)
FOOTING = 256
FOOT_OUT = 24
#: No tube's section's middle this close to the two tunnels' crossing (px: each stands
#: on its own tunnel's floor, the one whose axis it is nearest: hub-tunnels.ts
#: tunnelFloorAt)
CROSSING_CLEAR = 6.0


def frames(spec):
    """The lap's passages on the island (px), in the lap's order: their courses
    (circuits.py detour_courses) with their `start`, `u` and `n` turned and moved as
    the circuit"""
    out = []
    size = map_size(spec)
    for found in detour_courses(spec):
        way = dict(found)
        start = np.array(to_island(spec, *way["start"], size), float)
        end = np.array(to_island(spec, *way["end"], size), float)
        u = (end - start) / np.hypot(*(end - start))
        way.update(start=start, end=end, u=u, n=np.array([-u[1], u[0]]))
        out.append(way)
    return out


def lay_detour(fin, cell, prop_types, props, spec):
    """The lap's passages' tunnels and bridges (see above): returns (props, the
    tunnels, in the lap's order)"""
    ways = frames(spec)
    tunnels = []
    for k, way in enumerate(ways):
        props, tunnel = _lay(fin, cell, prop_types, props, spec, way, ways[:k] + ways[k + 1:])
        tunnels.append(tunnel)
    return props, tunnels


def _lay(fin, cell, prop_types, props, spec, way, others):
    """A passage's tunnel and bridges: returns (props, its tunnel)"""
    start, u, n = way["start"], way["u"], way["n"]
    ta, tb, length = way["ta"], way["tb"], way["length"]
    rows, cols = fin["h"].shape
    reach = DECK_HALF + 4 * cell
    xs, ys = (start[0], way["end"][0]), (start[1], way["end"][1])
    win = (slice(max(0, int((min(ys) - reach) // cell)),
                 min(rows, int((max(ys) + reach) // cell) + 2)),
           slice(max(0, int((min(xs) - reach) // cell)),
                 min(cols, int((max(xs) + reach) // cell) + 2)))
    jj, ii = np.mgrid[win]
    x, y = ii * cell, jj * cell
    t_pt = (x - start[0]) * u[0] + (y - start[1]) * u[1]
    s_pt = (x - start[0]) * n[0] + (y - start[1]) * n[1]
    # (the tube's points: between its portals as written, island.json's `tunnels`)
    pa, pb = np.round(start + ta * u), np.round(start + tb * u)
    bored = float(np.hypot(*(pb - pa)))
    axis = (pb - pa) / bored
    along = (x - pa[0]) * axis[0] + (y - pa[1]) * axis[1]
    across = (y - pa[1]) * axis[0] - (x - pa[0]) * axis[1]
    tube = (along >= 0) & (along <= bored) & (np.abs(across) <= TUBE_HALF)
    before, after, half = STRIP
    strip = (np.abs(s_pt) <= half) & (
        ((t_pt >= ta - before) & (t_pt <= ta + after)) |
        ((t_pt >= tb - after) & (t_pt <= tb + before)))
    flags = np.where(tube, A_TUNNEL, 0) | np.where(strip, A_PORTAL, 0)
    fin["attrs"][win] |= flags.astype(np.uint8)
    mine = np.zeros((rows, cols), bool)
    mine[win] = tube | strip
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    # (its way as shaped, its decks: left as they are by the softened steps)
    keep = np.zeros((rows, cols), bool)
    keep[win] = (t_pt >= way["ends"][0]) & (t_pt <= way["ends"][1]) & \
        (np.abs(s_pt) <= DECK_HALF + cell)
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    # (the floor as laid: the ground before the first portal, on the axis)
    floor = float(_height(fin, cell, *(start + (ta - 36) * u)))

    def cleared(px, py):
        r = np.array([px, py], float) - start
        tt, ss = float(r @ u), float(r @ n)
        # (its bridges, the rock before its portals, the strips; the peak's own
        # ground over the tube left as it is)
        return abs(ss) <= DECK_HALF + CLEAR and way["ends"][0] <= tt <= way["ends"][1] \
            and not ta + after < tt < tb - after

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    removed = len(props) - len(kept)
    rot_in = math.degrees(math.atan2(-u[0], -u[1])) % 360
    rot_out = (rot_in + 180) % 360
    portal, section = prop_types.index("tunnel"), prop_types.index("tunnelsection")
    new = [[portal, int(round(pa[0])), int(round(pa[1])), 100, int(round(rot_out)) % 360,
            HEL],
           [portal, int(round(pb[0])), int(round(pb[1])), 100, int(round(rot_in)) % 360,
            HEL]]
    # The tube's sections at their own size (a prop's scale is its whole model's: a
    # section drawn shorter was narrower and lower too, a slit of daylight between it
    # and its portal's block), the first and the last flush with the portals' faces,
    # the others evenly between them, a little into one another
    count = max(2, int(math.ceil((tb - ta) / SECTION)))

    def middles(many):
        return [pa + (SECTION / 2 + k * (tb - ta - SECTION) / (many - 1)) * u
                for k in range(many)]

    def crossed(many):
        """A section's middle on another passage's axis (the tunnels' crossing)"""
        return any(abs(float((c - o["start"]) @ o["n"])) < CROSSING_CLEAR
                   for c in middles(many) for o in others)

    if crossed(count):
        count += 1
        assert not crossed(count)
    for k, c in enumerate(middles(count)):
        new.append([section, int(round(c[0])), int(round(c[1])), 100,
                    int(round(rot_in)) % 360, HEL | (HEL_LIT if k % 2 == 0 else 0)])
    # Under each portal the spur's end is the lake's (the strip's facets left out, the
    # deck before it drawn as the water under it): a rock footing there (`valhallaprop`
    # FOOTING, hub-props.ts helRockFoot: the model's +y out of the mountain as the
    # portal's, its origin FOOT_OUT px out of the face, on the deck: the floor's height)
    for at, rot_p in ((ta - FOOT_OUT, rot_out), (tb + FOOT_OUT, rot_in)):
        c = start + at * u
        new.append([prop_types.index("valhallaprop"), int(round(c[0])), int(round(c[1])),
                    100, int(round(rot_p)) % 360, FOOTING])
    # The bridges: spans end to end along the axis (the model's x), from a little
    # before each deck's first point to a little past its last (no span in a
    # portal's apron)
    span = prop_types.index("valhallaprop")
    rot = math.degrees(math.atan2(-u[1], u[0])) % 360
    spans = []
    for first, many, each in way["spans"]:
        spans.append(many)
        for k in range(many):
            c = start + (first + (k + 0.5) * each) * u
            new.append([span, int(round(c[0])), int(round(c[1])),
                        int(round(100 * each / DECK_SPAN)), int(round(rot)) % 360,
                        BRIDGE])
    tunnel = {"a": [int(round(pa[0])), int(round(pa[1])), round(floor, 1)],
              "b": [int(round(pb[0])), int(round(pb[1])), round(floor, 1)],
              "half": DRIVE_HALF, "width": TUBE_HALF, "open": True}
    cover = fin["h"][win][tube] - floor
    print("Valhalla's lap's passage: (%d, %d) to (%d, %d), level at %.0f px; its bridges "
          "(%d, %d) %d px and (%d, %d) %d px, %d + %d spans; its tunnel (%d, %d) to "
          "(%d, %d), %d px (the peak %.0f..%.0f px over it), %d sections; %d props "
          "removed" % (
              *start, *way["end"], floor,
              *(start + sum(way["decks"][0]) / 2 * u),
              way["decks"][0][1] - way["decks"][0][0],
              *(start + sum(way["decks"][1]) / 2 * u),
              way["decks"][1][1] - way["decks"][1][0], *spans,
              pa[0], pa[1], pb[0], pb[1], tb - ta, cover.min(), cover.max(), count,
              removed))
    return kept + new, tunnel
