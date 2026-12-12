"""
Valhalla's only way in: « accès par un tunnel des enfers ». Its spur road no longer
cuts through the crater's wall (valhalla_crater.py): it is bored under it, a tunnel as
Frost Peak's pass's (tunnels.py: the relief is a height field, the tunnel a floor of
its own under the ground, island.json's `tunnels`; hub-tunnels.ts drives the kart on
it), straight and level at the circuit's 0, from the road down to the Forêt Potage to
the track's corner before its start.

In three steps of the export:

- `shape_gate` (circuits.py's _stamp, through lay_crater's `gate`): on the wall as
  laid, the portals where the ground over the tube's whole width rises COVER px over
  the floor (the bored stretch in one piece); out of each a forecourt cut down to the
  floor (GATE_HALF px flat either side of the axis, its sides rising GATE_SIDE px per
  px: valhalla_crater.py's), the ground over each portal capped at its headwall's top
  (tunnels.py HEAD, HEAD_HALF, SIDE), the island's road flag cleared under the wall;
  the gate kept in fin["hel_gate"];
- `gate_roads` (island1_map.py, right after the circuits are stamped): the spur road
  (ROADS, its meanders as they were for the rest of the island) now the outer
  approach, straight on the axis from its junction to the outer portal's apron;
- `lay_gate` (after lay_tunnel): the tube's points and the portals' strips flagged
  (A_TUNNEL, A_PORTAL: the chunks drop the strips' facets, the portals' models hide
  them), kept by the softened steps and the streams; the inner approach's road bit;
  the props on the forecourts and strips removed; the two portals (`tunnel`, variant
  HEL: dark stone, a dragon's head over the mouth, runes and braziers burning green)
  and the tube's sections (`tunnelsection`, variant HEL: dark rock, green runes, a
  green lamp on every other one: dark inside, green glows); returns the inner
  approach (a road of island.json, after the trails) and the tunnel.

No random numbers.
"""

import math

import numpy as np

from tunnels import (A_PORTAL, A_TUNNEL, AIRBORNE, CLEAR, COVER, DRIVE_HALF, HEAD,
                     HEAD_HALF, RIBBON_STOP, ROAD_HALF, SECTION, SIDE, STRIP, TUBE_HALF,
                     _height)
from valhalla_crater import GATE_HALF, GATE_SIDE, _smoothstep

#: The portals' and sections' variant (the 6th number: hub-props.ts tunnelParts,
#: tunnelSectionParts), a section's green lights' (every other one)
HEL = 2
HEL_LIT = 4
#: The forecourts' cut eased into the island's ground over this share of the wall's
#: mix (valhalla_crater.py: 0 at its foot)
CUT_MIX = 0.3
#: The inner portal no nearer the track's edge than this (px along the axis: its apron
#: and a kart's length of forecourt)
INNER_COURT = 60.0


def _frame(spec, spur):
    """The gate's axis: from the spur road's junction on the island's road (its first
    point) straight to its end on the track; (start, unit along, unit across, length)"""
    start = np.array(spur[0], float)
    end = np.array(spur[-1], float)
    axis = end - start
    length = float(np.hypot(*axis))
    u = axis / length
    return start, u, np.array([-u[1], u[0]]), length


def shape_gate(spec, fin, cell, spur):
    """lay_crater's `gate`: a function (window, x, y, h, base, mix) -> the heights with
    the portals' forecourts and faces shaped; the gate left in fin["hel_gate"]"""
    start, u, n, length = _frame(spec, spur)
    half = spec["road_half"]

    def gate(win, x, y, h, base, mix):
        floor = base
        t_pt = (x - start[0]) * u[0] + (y - start[1]) * u[1]
        s_pt = (x - start[0]) * n[0] + (y - start[1]) * n[1]
        grid = {"h": np.zeros(fin["h"].shape)}
        grid["h"][win] = h
        # The portals: the bored stretch, in one piece
        t = np.arange(0, length + 1, 4.0)
        cover = np.full(len(t), np.inf)
        for s in np.linspace(-TUBE_HALF, TUBE_HALF, 7):
            p = start + np.outer(t, u) + s * n
            cover = np.minimum(cover, _height(grid, cell, p[:, 0], p[:, 1]) - floor)
        deep = np.flatnonzero(cover >= COVER)
        assert len(deep), "%s: no ground over its gate's tunnel" % spec["id"]
        k0, k1 = deep[0], deep[-1]
        assert (cover[k0:k1 + 1] >= COVER).all(), \
            "%s: its gate's tunnel's ground is not in one piece" % spec["id"]
        ta, tb = float(t[k0]), float(t[k1])
        assert tb <= length - half - INNER_COURT, \
            "%s: its gate's inner portal on its track" % spec["id"]
        # The forecourts: down to the floor out of each portal
        outside = (t_pt <= ta + 2) | (t_pt >= tb - 2)
        along = (t_pt >= -GATE_HALF) & (t_pt <= length)
        cap = floor + np.maximum(0.0, np.abs(s_pt) - GATE_HALF) * GATE_SIDE
        cut = np.where(outside & along, np.minimum(h, cap), h)
        # (level under the forecourts' road itself, the island's ground a little off
        # the floor near the junction eased in)
        core = outside & along & (np.abs(s_pt) <= GATE_HALF) & (t_pt > GATE_HALF)
        cut = np.where(core, floor, cut)
        h = h + (cut - h) * np.maximum(_smoothstep(mix / CUT_MIX), core)
        # The portals' faces: the ground over each capped at its headwall's top,
        # rising behind its strip and beyond its sides into the wall
        for inward in (t_pt - ta, tb - t_pt):
            top = floor + HEAD + (np.maximum(0, inward - STRIP[1]) +
                                  np.maximum(0, np.abs(s_pt) - HEAD_HALF)) * SIDE
            face = (inward >= 0) & (h > top) & (t_pt >= ta) & (t_pt <= tb)
            h = np.where(face, top, h)
        # (no road under the wall: the spur's flag between the forecourts)
        under = (t_pt > ta - RIBBON_STOP) & (t_pt < tb + RIBBON_STOP) & \
            (np.abs(s_pt) <= TUBE_HALF + cell)
        fin["road"][win] &= ~under
        pa, pb = start + ta * u, start + tb * u
        fin["hel_gate"] = {"start": start, "u": u, "n": n, "length": length, "ta": ta,
                           "tb": tb, "pa": pa, "pb": pb, "floor": float(floor),
                           "cover": (float(cover[k0:k1 + 1].min()),
                                     float(cover[k0:k1 + 1].max()))}
        return h

    return gate


def gate_roads(fin, spur_px):
    """The spur road once the gate is shaped: the outer approach alone, straight on the
    axis from its junction to the outer portal's apron (int px points)"""
    g = fin["hel_gate"]
    stop = g["ta"] - RIBBON_STOP
    ts = np.r_[np.arange(0, stop, 32.0), stop]
    return [[int(round(v)) for v in g["start"] + t * g["u"]] for t in ts]


def lay_gate(fin, cell, prop_types, props, a_road):
    """The tunnel's flags, props and inner approach (see above): returns (props, the
    approaches [the inner one] px, the tunnels [it])"""
    g = fin["hel_gate"]
    start, u, n, length = g["start"], g["u"], g["n"], g["length"]
    ta, tb, floor = g["ta"], g["tb"], g["floor"]
    rows, cols = fin["h"].shape
    reach = TUBE_HALF + 4 * cell
    xs = [start[0], start[0] + length * u[0]]
    ys = [start[1], start[1] + length * u[1]]
    win = (slice(max(0, int((min(ys) - reach) // cell)),
                 min(rows, int((max(ys) + reach) // cell) + 2)),
           slice(max(0, int((min(xs) - reach) // cell)),
                 min(cols, int((max(xs) + reach) // cell) + 2)))
    jj, ii = np.mgrid[win]
    x, y = ii * cell, jj * cell
    t_pt = (x - start[0]) * u[0] + (y - start[1]) * u[1]
    s_pt = (x - start[0]) * n[0] + (y - start[1]) * n[1]
    tube = (t_pt >= ta) & (t_pt <= tb) & (np.abs(s_pt) <= TUBE_HALF)
    before, after, half = STRIP
    strip = (np.abs(s_pt) <= half) & (
        ((t_pt >= ta - before) & (t_pt <= ta + after)) |
        ((t_pt >= tb - after) & (t_pt <= tb + before)))
    # (the inner approach's road: from the inner portal to the track)
    core = (t_pt >= tb) & (t_pt <= length) & (np.abs(s_pt) <= ROAD_HALF)
    fin["road"][win] |= core
    flags = np.where(tube, A_TUNNEL, 0) | np.where(strip, A_PORTAL, 0) | \
        np.where(core, a_road, 0)
    fin["attrs"][win] |= flags.astype(np.uint8)
    mine = np.zeros((rows, cols), bool)
    mine[win] = tube | strip
    fin["tunnel"] = fin["tunnel"] | mine if "tunnel" in fin else mine
    court = (np.abs(s_pt) <= GATE_HALF + cell) & (t_pt >= -cell) & (t_pt <= length)
    keep = np.zeros((rows, cols), bool)
    keep[win] = tube | strip | court
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep

    def cleared(px, py):
        r = np.array([px, py], float) - start
        tt, ss = float(r @ u), float(r @ n)
        if abs(ss) > max(half, GATE_HALF) + CLEAR:
            return False
        # (the forecourts, the strips; the tube's own ground above left as it is)
        return -CLEAR <= tt <= ta + after or tb - after <= tt <= length

    kept = [p for p in props if prop_types[p[0]] in AIRBORNE or not cleared(p[1], p[2])]
    removed = len(props) - len(kept)
    pa, pb = g["pa"], g["pb"]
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
    inner = [[int(round(v)) for v in start + t * u]
             for t in np.r_[np.arange(tb + RIBBON_STOP, length, 32.0), length]]
    tunnel = {"a": [int(round(pa[0])), int(round(pa[1])), round(floor, 1)],
              "b": [int(round(pb[0])), int(round(pb[1])), round(floor, 1)],
              "half": DRIVE_HALF, "width": TUBE_HALF}
    print("Valhalla's gate: a tunnel (%d, %d) to (%d, %d), %d px bored at %.0f px (the "
          "wall %.0f..%.0f px over it), forecourts %d + %d px, %d sections, %d props "
          "removed" % (pa[0], pa[1], pb[0], pb[1], tb - ta, floor, *g["cover"], ta,
                       length - tb, count, removed))
    return kept + new, [inner], [tunnel]
