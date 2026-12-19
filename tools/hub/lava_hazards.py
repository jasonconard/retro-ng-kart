"""
Lava Works in the volcano, step 3 (docs/nuit/lava-works/cahier.md, 1-trace.png): the
track's dangers that pour, spurt and fall, as traps of the circuits' (features.json, a
group of their own: hub-features.ts runs them with the races' traps' code,
traps/lava-traps.ts):

- two pouring ladles (`ladle`: the factory's ladle, hub-props.ts LAVA_WORKS.ladle, on
  a portal straddling the foundry's high deck, `lw-pont`, section 4; its legs down to
  the floor): each tips its pot over a band of the deck now and then (its warning, the
  pot shivering and glowing, an orange shadow on the deck; its pour ~2 s, half the
  deck's width or all of it in turn, `pours`), then rights it. Laid on the deck's level
  stretch before its ramp (never by the jump's lip and its rings: RAMP_CLEAR);
- three lava spouts (`spout`) by the track's edge: the twisted ribbons' way out (west),
  the start straight's lake side (south), the spiral's foot; each throws an arc of
  lava over the road's edge (`to`, `radius`) for a while, after a warning;
- the lake's chimney (volcano_crater.py VENT) throwing lava bombs (`bombs`: the races'
  volcano's, world/volcano.ts) on ZONES of the track, one bomb a zone an eruption,
  their shadow on the ground before they land.

Everything runs on a fixed rhythm (`period`, `phase`, ms): in a race from its start
(the race's clock), the hub's own clock elsewhere. Heights are the track's (`z`: the
deck's roadway, the ground's piece's), the karts on another level left alone.

Its random numbers: the island's SEED + 8500 (none drawn: the places are computed from
the fixed line, lava_track.py).

`python tools/hub/lava_hazards.py` prints the group's numbers and its problems.
"""

import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lava_track import DECK_SPECS, HALF, RAMP, _deck_line, pieces  # noqa: E402
from volcano_crater import CENTRE, LAVA_H, VENT  # noqa: E402

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8500
SEED = 1987 + 8500
GROUP = "lava-works-dangers"
NAME = "Lava Works"
#: The group's square round its dangers (px)
MARGIN = 160.0

# --- The ladles (hub-props.ts LAVA_WORKS.ladle: its portal's legs y ± 21 model units)
#: px along the high deck (lw-pont, from the tunnel 3's mouth) of each portal; its
#: pours' rhythm (ms) and phase, the side of each pour in turn (-1 the left half of
#: the deck, 1 the right one, 0 its whole width)
LADLES = [(520.0, 0.0, [-1, 0, 1]), (900.0, 3600.0, [1, -1, 0])]
LADLE_PERIOD = 7200.0
#: The deck's ramp and its lip kept clear (px before the deck's end: the ramp, the
#: lip, the rings over the flight beyond it)
RAMP_CLEAR = RAMP + 160.0

# --- The spouts: (piece, px along it (negative: from its end), side (1: left of the
#: way, -1: right), the vent's distance off the road's edge (px), the arc's reach in
#: over the road (px from the edge), phase ms)
SPOUTS = [("lw-rubans-sortie", 40.0, 1, 16.0, 26.0, 0.0),
          ("lw-tribunes", 60.0, 1, 16.0, 26.0, 1800.0),
          ("lw-spirale", -70.0, -1, 22.0, 26.0, 3600.0)]
SPOUT_PERIOD = 5400.0
SPOUT_ON = 1400.0
SPOUT_RADIUS = 22.0

# --- The bombs: the chimney's mouth (volcano_crater.py VENT: its top over the lava),
#: the zones (piece, from, to px along it), TARGETS a zone (across the road: their
#: offsets off its line, px), the eruptions' rhythm and first one (ms)
ZONES = [("lw-lacets", 160.0, 460.0), ("lw-lacets", 720.0, 1000.0),
         ("lw-grilles", -300.0, -60.0), ("lw-pont", 90.0, 330.0)]
TARGETS = 4
ACROSS = (-22.0, 18.0, -8.0, 26.0)
BOMB_PERIOD = 8000.0
BOMB_PHASE = 3000.0


def _r(v, digits=1):
    return round(float(v), digits)


def _lines():
    """Every piece of the lap (ground and decks): id -> (xy, z, s) every 16 px or less"""
    out = {}
    for p in pieces():
        out[p["id"]] = (p["xy"], p["z"], p["s"])
    for spec in DECK_SPECS:
        xy, z, s = _deck_line(spec)
        out[spec["id"]] = (xy, z, s)
    return out


def _at(line, d):
    """A line's point, height and unit way at `d` px along it (negative: from its end)"""
    xy, z, s = line
    d = d if d >= 0 else s[-1] + d
    x = np.interp(d, s, xy[:, 0])
    y = np.interp(d, s, xy[:, 1])
    h = np.interp(d, s, z)
    k = min(len(s) - 2, max(0, int(np.searchsorted(s, d)) - 1))
    w = xy[k + 1] - xy[k]
    w = w / (np.hypot(*w) or 1.0)
    grade = (z[k + 1] - z[k]) / max(1e-6, s[k + 1] - s[k])
    return x, y, h, w, grade


def ladles(lines):
    xy, z, s = lines["lw-pont"]
    out = []
    for d, phase, pours in LADLES:
        x, y, h, w, grade = _at(lines["lw-pont"], d)
        out.append({"type": "ladle", "x": _r(x), "y": _r(y), "z": _r(h),
                    "angle": _r(math.degrees(math.atan2(w[1], w[0]))),
                    "grade": _r(grade, 3), "half": HALF, "period": LADLE_PERIOD,
                    "phase": phase, "pours": pours})
    return out


def spouts(lines):
    out = []
    for piece, d, side, off, reach, phase in SPOUTS:
        x, y, h, w, _ = _at(lines[piece], d)
        # (the way's left on the map, y down: (w.y, -w.x))
        n = np.array([w[1], -w[0]]) * side
        half = HALF
        vent = np.array([x, y]) + n * (half + off)
        to = np.array([x, y]) + n * (half - reach + SPOUT_RADIUS * 0.4)
        out.append({"type": "spout", "vent": [_r(vent[0]), _r(vent[1])],
                    "to": [_r(to[0]), _r(to[1])], "z": _r(h), "radius": SPOUT_RADIUS,
                    "period": SPOUT_PERIOD, "on": SPOUT_ON, "phase": phase})
    return out


def bombs(lines):
    vx, vy, _, vh, mr, md = VENT
    targets = []
    for piece, a, b in ZONES:
        line = lines[piece]
        length = line[2][-1]
        a = a if a >= 0 else length + a
        b = b if b >= 0 else length + b
        for i in range(TARGETS):
            d = a + (b - a) * (i + 0.5) / TARGETS
            x, y, h, w, _ = _at(line, d)
            n = np.array([w[1], -w[0]])
            p = np.array([x, y]) + n * ACROSS[i % len(ACROSS)]
            targets += [_r(p[0]), _r(p[1]), _r(h)]
    return {"type": "bombs", "vent": [_r(CENTRE[0] + vx), _r(CENTRE[1] + vy)],
            "top": _r(LAVA_H + vh - md * 0.5), "mouth": _r(mr), "targets": targets,
            "zones": [TARGETS] * len(ZONES), "period": BOMB_PERIOD,
            "phase": BOMB_PHASE}


def group():
    """features.json's group: the ladles, the spouts, the chimney's bombs"""
    lines = _lines()
    traps = ladles(lines) + spouts(lines) + [bombs(lines)]
    pts = []
    for t in traps:
        for key in ("vent", "to"):
            if key in t:
                pts.append(t[key])
        if "x" in t:
            pts.append([t["x"], t["y"]])
        if t["type"] == "bombs":
            tg = t["targets"]
            pts += [[tg[k], tg[k + 1]] for k in range(0, len(tg), 3)]
    pts = np.array(pts, float)
    x0, y0 = pts.min(0) - MARGIN
    x1, y1 = pts.max(0) + MARGIN
    return {"id": GROUP, "name": NAME, "box": [_r(x0, 0), _r(y0, 0), _r(x1, 0), _r(y1, 0)],
            "traps": traps, "conveyors": []}


def check(g=None):
    """The group's rules: the ladles on the deck's stretch before its ramp, every
    target and spout's splash within the road (problems, report)"""
    g = g or group()
    lines = _lines()
    problems = []
    length = lines["lw-pont"][2][-1]
    for d, _, _ in LADLES:
        # (its band lies ~60 px ahead of the portal: kept off the ramp too)
        if d + 120.0 > length - RAMP_CLEAR:
            problems.append("ladle at %.0f px: on the ramp or by the lip" % d)
    road = np.vstack([np.c_[xy, np.full(len(xy), HALF)] for xy, _, _ in lines.values()])
    for t in g["traps"]:
        pts = []
        if t["type"] == "spout":
            pts = [t["to"]]
        elif t["type"] == "bombs":
            tg = t["targets"]
            pts = [tg[k:k + 2] for k in range(0, len(tg), 3)]
        for p in pts:
            dist = np.hypot(road[:, 0] - p[0], road[:, 1] - p[1]).min()
            if dist > HALF:
                problems.append("%s at (%.0f, %.0f): off the road (%.0f px)" % (
                    t["type"], p[0], p[1], dist))
    report = "%d ladles, %d spouts, %d bomb targets, box %s" % (
        sum(t["type"] == "ladle" for t in g["traps"]),
        sum(t["type"] == "spout" for t in g["traps"]),
        sum(len(t["targets"]) // 3 for t in g["traps"] if t["type"] == "bombs"),
        g["box"])
    return problems, report


def main():
    g = group()
    problems, report = check(g)
    print(report)
    for t in g["traps"]:
        print(" ", {k: v for k, v in t.items() if k != "targets"})
    for p in problems:
        print("PROBLEM:", p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
