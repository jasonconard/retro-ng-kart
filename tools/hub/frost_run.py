"""
Frost Peak's run laid into the island with its relief (circuits.py: its spec's `run`):
the pieces of its map's models that the hub draws its own way, on the relief as laid
(after its square is stamped and eased), as props of the island.

- its two tunnels (`frost-tunnel`: the rock tunnel down to the cliff, the gallery back
  up the west side): their vault over the road in sections (`frostvault` 1, its lamp
  on every other one: 2) along their axis, every SECTION_STEP px, leaning with the
  road (island.ts SLOPED_PROPS: the grade between the section's ends, the vault
  sheared along it), on the trench's floor its relief cuts; a portal (`frostvault` 4:
  rock and timber round the mouth, its front out of the tunnel) at each end. The
  vault's walls stop the kart (SOLID_VARIANTS); the camera, 8 px over the road, stays
  under its ceiling (26 px, its map's);
- its orange safety nets (`frost-net`) along the hairpin over the cliff and the tunnel's
  way down: sections (`frostvault` 8) every NET_STEP px along their points, leaning
  with the ground, stopping the kart;
- its banners along the col (`banner`: a pole and its pennant, `frostrun` 1, 2, 4, 8 by
  colour), its finish banner across the road (`frost-arch`, `frostrun` 16: two posts, a
  chequered board), the site's own arch on the start just behind it (hub-markers.ts);
- its chairlift (`frost-lift`): the cable car's stations (`cablestation` 1: no cables nor
  cabins of their own) at its ends, its cables and chairs between them in spans
  (`frostvault` 16, ~LIFT_LENGTH px, leaning from one joint to the next: the cables
  LIFT_CLEAR px over the ground at every joint, as at the stations' anchors, the
  ground's bulge between two joints taken up by the span's lift), a pylon
  (`cablepylon`, scaled to reach the cables) every LIFT_PYLONS joints.

Sizes: the map's models' px (frost.ts), the hub's model units being 1.5 px at scale 100
(HUB_PROP_SCALE): hub-props.ts builds these in px / 1.5. No random numbers.
"""

import math

import numpy as np

from footings import facet_heights

#: The map's models laid here (circuits.py skips them)
RUN_TYPES = {"frost-tunnel", "frost-arch", "frost-net", "frost-lift", "banner"}
#: `frostvault`'s variants (bits; its slope code above SLOPE_SPAN: island.ts
#: SLOPED_PROPS)
SECTION, LAMP, PORTAL, NET, SPAN = 1, 2, 4, 8, 16
SLOPE_SPAN = 32
#: `frostrun`'s: the banners by their colour, the finish banner
BANNERS = {"#d8342f": 1, "#2f6fd6": 2, "#f2c230": 4, "#2fa84f": 8}
FINISH = 16
#: A sloped prop's hue codes (island.ts): grade (hundredths) + SLOPE_ZERO, plus
#: SLOPE_CODES x (lift in tenths of px + LIFT_ZERO)
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32
#: px: a vault's section (hub-props.ts FROST_VAULT.length at scale 100) laid every
#: SECTION_STEP px (overlapping: no gap on the bends, the steps on the slope small)
SECTION_LENGTH = 36
SECTION_STEP = 24
#: px: a net's section (hub-props.ts FROST_NET.length at scale 100)
NET_STEP = 24
#: The finish banner's span between its posts (px at scale 100, hub-props.ts)
FINISH_SPAN = 104
#: The chairlift: its stations' scale (%: their cables' anchor CABLE.anchor at
#: LIFT_CLEAR), their cables' anchor ahead of their middle (hub-props.ts CABLE.front,
#: model units at scale 1), the pylons' height at scale 1 (CABLE.pylon); its spans'
#: length (px at scale 100, about: hub-props.ts FROST_LIFT), their cables over the
#: ground at their ends and middle (px: the model's at scale 100), a pylon every so
#: many spans
STATION_SCALE = 83
STATION_FRONT = 16
PYLON = 40
LIFT_LENGTH = 48
LIFT_CLEAR = 30
LIFT_PYLONS = 3
#: A pylon's footing's half width (model units, footings.py's cablepylon)
PYLON_FOOT = 4
#: px: how far the ground under it may fall below its centre at most (footings.py)
PYLON_DIP = 2.5
#: px: a sloped prop's lift at most (its hue's code, island.ts)
LIFT_MAX = 3.1


def _facing(dx, dy):
    """The rotation turning a model's front (+y) toward (dx, dy), map px"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _code(grade, lift=0.0):
    """A sloped prop's code (its hue over its variant's bits, island.ts propSlope)"""
    g = min(max(int(round(100 * grade)) + SLOPE_ZERO, 0), SLOPE_CODES - 1)
    l_ = min(max(int(round(10 * lift)) + LIFT_ZERO, 0), 2 * LIFT_ZERO - 1)
    return g + SLOPE_CODES * l_


def _resample(points, step):
    """A polyline's points (px) every `step` px along it, its length"""
    pts = np.asarray(points, np.float64)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    u = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])], s[-1]


def lay_run(spec, meta, fin, cell, prop_types, track, k):
    """Frost Peak's run's props on the island ([type, x, y, scale, rot, hue], island
    px), from its map's models (`meta`: its JSON); `track`: its centerline (island
    px), `k`: the hub's props' scale (HUB_PROP_SCALE)"""
    assert spec["turns"] == 0, "Frost Peak's run is laid unturned"
    ox, oy = spec["x0"], spec["y0"]
    vault, run = prop_types.index("frostvault"), prop_types.index("frostrun")
    out = []
    counts = {}

    def ground(x, y):
        return float(facet_heights(fin["h"], x, y, cell))

    def add(kind, x, y, scale, rot, hue, name):
        out.append([kind, int(round(x)), int(round(y)), int(round(scale)),
                    int(round(rot)) % 360, int(hue)])
        counts[name] = counts.get(name, 0) + 1

    for m in meta.get("models", []):
        kind = m["type"]
        if kind == "frost-tunnel":
            pts, length = _resample(np.array(m["points"]) + [ox, oy], 4)
            scale = 100 * m.get("scale", 1.0)
            n = max(1, int(round(length / SECTION_STEP)))
            s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])

            def at(q):
                return np.array([np.interp(q, s, pts[:, 0]), np.interp(q, s, pts[:, 1])])

            half = SECTION_LENGTH * scale / 200
            for j in range(n + 1):
                q = min(max(length * j / n, half), length - half)
                a, b = at(q - half), at(q + half)
                u = (b - a) / max(1e-9, np.hypot(*(b - a)))
                c = at(q)
                grade = (ground(*b) - ground(*a)) / (2 * half)
                bits = SECTION | (LAMP if j % 2 else 0)
                add(vault, c[0], c[1], scale, _facing(*u), bits + SLOPE_SPAN * _code(grade),
                    "vault")
            # (its portals: their front out of the tunnel)
            for end, inward in ((0, 1), (-1, -1)):
                p = pts[end]
                q = 0 if end == 0 else length
                u = at(q + inward * 8) - at(q)
                u /= np.hypot(*u)
                out_u = -u
                grade = (ground(*(p + out_u * 8)) - ground(*(p - out_u * 8))) / 16
                add(vault, p[0], p[1], scale, _facing(*out_u),
                    PORTAL + SLOPE_SPAN * _code(grade), "portal")
        elif kind == "frost-net":
            pts, length = _resample(np.array(m["points"]) + [ox, oy], NET_STEP)
            for a, b in zip(pts[:-1], pts[1:]):
                seg = np.hypot(*(b - a))
                c = (a + b) / 2
                grade = (ground(*b) - ground(*a)) / max(seg, 1e-9)
                add(vault, c[0], c[1], 100 * seg / NET_STEP, _facing(*(b - a)),
                    NET + SLOPE_SPAN * _code(grade), "net")
        elif kind == "banner":
            # (all flying east, the wind's way over the pass)
            add(run, m["x"] + ox, m["y"] + oy, 100 * m.get("scale", 1.0), 0,
                BANNERS.get(m.get("color", "#d8342f"), 1), "banner")
        elif kind == "frost-arch":
            a = np.array([m["x"] + ox, m["y"] + oy])
            b = np.array(m["points"][0]) + [ox, oy]
            c = (a + b) / 2
            span = float(np.hypot(*(b - a)))
            add(run, c[0], c[1], 100 * span / FINISH_SPAN,
                math.degrees(math.atan2(-(b - a)[1], (b - a)[0])), FINISH, "finish")
        elif kind == "frost-lift":
            _lift(m, (ox, oy), ground, add, prop_types, vault, k)
    print("frost peak's run: %s" % ", ".join("%s %d" % kv for kv in sorted(counts.items())))
    return out


def _lift(m, origin, ground, add, prop_types, vault, k):
    """The chairlift from its bottom (the model's x, y) to its top (its points[0]):
    its stations, its spans and pylons (see the module's docstring)"""
    ox, oy = origin
    bottom = np.array([m["x"] + ox, m["y"] + oy])
    top = np.array(m["points"][0]) + [ox, oy]
    u = (top - bottom) / np.hypot(*(top - bottom))
    station = prop_types.index("cablestation")
    pylon = prop_types.index("cablepylon")
    front = STATION_FRONT * k * STATION_SCALE / 100
    add(station, *bottom, STATION_SCALE, _facing(*u), 1, "lift station")
    add(station, *top, STATION_SCALE, _facing(*-u), 1, "lift station")
    a, b = bottom + u * front, top - u * front
    length = float(np.hypot(*(b - a)))
    n = max(2, int(round(length / LIFT_LENGTH)))
    piece = length / n
    scale = piece / LIFT_LENGTH
    joints = [a + (b - a) * j / n for j in range(n + 1)]
    g = np.array([ground(*p) for p in joints])
    # The cables' height at each joint, from each station's anchor to the middle: each
    # span straight from one joint to the next, its middle where its model leaves it
    # (its ground's height plus its cables' clearance) give or take its lift
    # (LIFT_MAX), that lift drawn to bring its far joint LIFT_CLEAR over the ground;
    # the two halves meeting at the middle joint (where the slope is even)
    middle = [ground(*(joints[j] + joints[j + 1]) / 2) + LIFT_CLEAR * scale
              for j in range(n)]
    cables = np.zeros(n + 1)
    lifts = np.zeros(n)
    half = n // 2
    for ends, step in (((0, half), 1), ((n, half), -1)):
        j = ends[0]
        cables[j] = g[j] + LIFT_CLEAR
        while j != ends[1]:
            span = min(j, j + step)
            far = j + step
            lift = min(max((cables[j] + g[far] + LIFT_CLEAR) / 2 - middle[span],
                           -LIFT_MAX), LIFT_MAX)
            meet = 2 * (middle[span] + lift) - cables[j]
            if far == half and step < 0:
                # (the joint's height from below kept: the gap left here)
                gap = meet - cables[far]
            else:
                cables[far] = meet
            lifts[span] = lift
            j = far
    for j in range(n):
        # (the upper half's spans going down: their grade the other way round)
        rise = cables[j + 1] - cables[j] if j < half else \
            cables[j + 1] - (cables[j] + (gap if j == half else 0))
        add(vault, *(joints[j] + joints[j + 1]) / 2, 100 * scale, _facing(*u),
            SPAN + SLOPE_SPAN * _code(rise / piece, lifts[j]), "lift span")
    clear = cables - g

    def dip(j):
        """How far the ground under a pylon at joint j (its footing, PYLON_FOOT model
        units round it, to its corners) falls below its centre (px)"""
        r = PYLON_FOOT * clear[j] / PYLON * math.sqrt(2)
        return g[j] - min(ground(*(joints[j] + r * np.array([math.cos(t), math.sin(t)])))
                          for t in np.linspace(0, 2 * math.pi, 12, endpoint=False))

    last = 0
    for j in range(LIFT_PYLONS, n, LIFT_PYLONS):
        # (at the joint, or the one before or after it, where the ground under it is
        # the flattest, not next to the one before; none where its feet would show:
        # footings.py's TOLERANCE, the cables spanning on to the next)
        j = min((c for c in (j, j - 1, j + 1) if 0 < c < n and c > last + 1), key=dip)
        if dip(j) > PYLON_DIP:
            continue
        last = j
        add(pylon, *joints[j], 100 * clear[j] / (PYLON * k), _facing(*u), 0, "lift pylon")
    print("frost peak's chairlift: %.0f px, %d spans, its cables %.0f..%.0f px over the "
          "ground at their joints, %.1f px apart where the halves meet" % (
              length, n, clear.min(), clear.max(), gap))
