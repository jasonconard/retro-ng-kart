"""
A player's request after racing Valhalla on the island: « Le tracé gagne en
complexité : au lieu d'un cercle simple, la piste quitte l'anneau par un pont en bois
qui mène au piton, traverse un tunnel dans le piton, et un second pont en bois ramène
sur l'anneau du circuit. »

The island's own lap (circuits.py: its spec's `detour`, `_centerline`; its race on its
map apart keeps its ring): straight from the ring's east side to its west corner, level
all the way, over the lake on two wooden bridges and through the peak, under the hall,
by a tunnel. The stretch of the ring it cuts short stays a road, off the race (its
ribbon, its slabs, its low walls: circuits.py spare_line).

In three steps:

- the relief (with the crater: valhalla_crater.py `course`, `crater`): the lake
  brought up to the track's edge at the bridges' two ends, the peak cut down to the
  decks before each portal and shaped round them, the lake's points under the bridges
  their decks (the island's bridges': both bits, the kart rolls on their height, the
  engine draws the water under them);
- its road (circuits.py detour_road, _detour_slabs, _track): the road's flag at its
  ends, on its bridges and before its portals, the track's slabs on the ground there
  (none on the planks), its ribbon from one portal's apron round the lap to the
  other's (none over the peak);
- `lay_detour` (right after the gate's tunnel, valhalla_gate.py lay_gate): the tube's
  points and the portals' strips flagged (tunnels.py), kept by the softened steps and
  the streams; its portals and sections the gate's (the underworld's look); the
  bridges' spans (`valhallaprop` 128, hub-props.ts helBridgeSpan: planks, low railings
  that stop the kart, posts down into the lake; 48 px each, drawn level, a little
  onto the rock at both ends); the plants on its way removed.

Its tunnel is `open` (island.json's `tunnels`, hub-tunnels.ts): nothing drives on the
peak over it (the lake all round it), so any kart in its band is on its floor, the
race's AI karts too (the other tunnels are entered by a portal, the player's kart
alone).

No random numbers.
"""

import math

import numpy as np

from circuits import DECK_SPAN, detour_course, map_size, to_island
from tunnels import (A_PORTAL, A_TUNNEL, AIRBORNE, CLEAR, DRIVE_HALF, SECTION, STRIP,
                     TUBE_HALF, _height)
from valhalla_crater import DECK_HALF
from valhalla_gate import HEL, HEL_LIT

#: The bridges' spans' variant (hub-props.ts valhallaPropParts; their places:
#: circuits.py detour_course's `spans`, DECK_SPAN px each)
BRIDGE = 128


def frame(spec):
    """The detour on the island (px): its course (circuits.py detour_course) with its
    `start`, `u` and `n` turned and moved as the circuit"""
    way = dict(detour_course(spec))
    size = map_size(spec)
    start = np.array(to_island(spec, *way["start"], size), float)
    end = np.array(to_island(spec, *way["end"], size), float)
    u = (end - start) / np.hypot(*(end - start))
    way.update(start=start, end=end, u=u, n=np.array([-u[1], u[0]]))
    return way


def lay_detour(fin, cell, prop_types, props, spec):
    """The detour's tunnel and bridges (see above): returns (props, the tunnels [it])"""
    way = frame(spec)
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
    count = max(1, int(math.ceil((tb - ta) / SECTION)))
    step = (tb - ta) / count
    for k in range(count):
        c = pa + (k + 0.5) * step * u
        new.append([section, int(round(c[0])), int(round(c[1])),
                    int(round(100 * step / SECTION)), int(round(rot_in)) % 360,
                    HEL | (HEL_LIT if k % 2 == 0 else 0)])
    # The bridges: spans end to end along the axis (the model's x), from a little
    # before each deck's first point to a little past its last (no span in a
    # portal's apron)
    span = prop_types.index("valhallaprop")
    rot = math.degrees(math.atan2(-u[1], u[0])) % 360
    spans = []
    for first, many in way["spans"]:
        spans.append(many)
        for k in range(many):
            c = start + (first + (k + 0.5) * DECK_SPAN) * u
            new.append([span, int(round(c[0])), int(round(c[1])), 100,
                        int(round(rot)) % 360, BRIDGE])
    tunnel = {"a": [int(round(pa[0])), int(round(pa[1])), round(floor, 1)],
              "b": [int(round(pb[0])), int(round(pb[1])), round(floor, 1)],
              "half": DRIVE_HALF, "width": TUBE_HALF, "open": True}
    cover = fin["h"][win][tube] - floor
    print("Valhalla's detour: (%d, %d) to (%d, %d), level at %.0f px; its bridges "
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
    return kept + new, [tunnel]
