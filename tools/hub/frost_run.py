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
- its orange safety nets (`frost-net`) along the hairpin over the cliff and round the
  banks between the lacets: sections (`frostvault` 8) from post to post of their
  points, the straight runs joined up to NET_STEP px (_net_sections: none cutting a
  corner), leaning with the ground, stopping the kart;
- its banners along the col (`banner`: a pole and its pennant, `frostrun` 1, 2, 4, 8 by
  colour), its finish banner across the road (`frost-arch`, `frostrun` 16: two posts, a
  chequered board), the site's own arch on the start just behind it (hub-markers.ts);
  its turns' chevron boards (`frost-chevron`, `frostrun` 32: two posts, a board, red
  chevrons pointing the way);
- its chairlift (`frost-lift`): the cable car's stations (`cablestation` 1: no cables nor
  cabins of their own) at its ends, LIFT_CLEAR px over the ground at their anchors; a
  pylon (`cablepylon`, scaled to reach the cables) wherever the relief needs one
  (lift_supports: as few as can be, the cables never closer to the ground than
  LIFT_MIN_CLEAR); the cables continuous from one station to the other through each
  pylon's arm, straight and sagging a little between two supports, drawn in spans
  (`frostvault` 16, LIFT_LENGTH px, overlapping, each leaning with the cables and
  lifted up to them over the ground: its lift unbounded upward, island.ts propSlope).

Sizes: the map's models' px (frost.ts), the hub's model units being 1.5 px at scale 100
(HUB_PROP_SCALE): hub-props.ts builds these in px / 1.5. No random numbers.
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

from footings import facet_heights

#: The track's kinds at the tunnels' foot (the cliff out of the rock tunnel, the
#: valley's floor into the gallery): their cuttings' last stretch levelled
#: (flatten_turns) in front of the portals, more than PORTAL_FRONT px out of their face
#: (behind it, beside the vault: the rock kept)
FOOT_KINDS = ("cliff", "bottom")
PORTAL_FRONT = 8

#: The map's models laid here (circuits.py skips them)
RUN_TYPES = {"frost-tunnel", "frost-arch", "frost-net", "frost-lift", "banner",
             "frost-chevron"}
#: `frostvault`'s variants (bits; its slope code above SLOPE_SPAN: island.ts
#: SLOPED_PROPS)
SECTION, LAMP, PORTAL, NET, SPAN = 1, 2, 4, 8, 16
SLOPE_SPAN = 32
#: `frostrun`'s: the banners by their colour, the finish banner, a turn's chevron board
BANNERS = {"#d8342f": 1, "#2f6fd6": 2, "#f2c230": 4, "#2fa84f": 8}
FINISH = 16
CHEVRON = 32
#: A sloped prop's hue codes (island.ts): grade (hundredths) + SLOPE_ZERO, plus
#: SLOPE_CODES x (lift in tenths of px + LIFT_ZERO)
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32
#: px: a net's section lifted onto its feet (or lowered) that much at most (its lift's
#: code, _code: under 2 * LIFT_ZERO tenths)
LIFT_MAX = 3.1
#: px: a net's feet smoothed over that much along it (frost_peak_map.py net_feet: the
#: race's 12 px), the island's ground in coarser cells (16 px) rippling more along
#: its banks
NET_FOOT_SMOOTH = 24.0
#: px: a vault's section (hub-props.ts FROST_VAULT.length at scale 100) laid every
#: SECTION_STEP px (overlapping: no gap on the bends, the steps on the slope small)
SECTION_LENGTH = 36
SECTION_STEP = 24
#: px: a net's section (hub-props.ts FROST_NET.length at scale 100), laid along its
#: map's posts, the straight runs joined (none straying more than NET_SAG px off the
#: net's line: round a bank's corners, its short segments one section each)
NET_STEP = 24
NET_SAG = 0.75
#: The finish banner's and a chevron board's span between their posts (px at scale
#: 100, hub-props.ts)
FINISH_SPAN = 104
CHEVRON_SPAN = 16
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
#: The cables between their supports: their sag (per px of span, a light catenary),
#: their clearance over the ground at least (under the chairs too), a pylon's
#: clearance usually and at most (raised where the ground bulges), the spans between
#: two pylons (px: at least, at most), the sampling step along the line (px), the
#: cables' half spread (model units at scale 1: hub-props.ts FROST_LIFT.rail)
LIFT_SAG = 0.025
LIFT_MIN_CLEAR = 28
LIFT_PYLON = 34
LIFT_PYLON_MAX = 70
LIFT_SPANS = (60, 170)
LIFT_STEP = 4
LIFT_RAIL = 5 * 0.83
#: A pylon's footing's half width (model units, footings.py's cablepylon)
PYLON_FOOT = 4
#: px: how far the ground under it may fall below its centre at most (footings.py)
PYLON_DIP = 2.5
#: Its banks too steep to climb (run_walls, features.json `slopes`): a slope over
#: WALL_SLOPE (the race's, frost_peak_map.py grounds_image); their mask's cell (px);
#: none within WALL_BORDER px of the square's sides (its ground eased into the
#: island's there) nor within WALL_ROAD px of an island road's edge (its spur in)
WALL_SLOPE = 1.0
WALL_CELL = 2
WALL_BORDER = 24
WALL_ROAD = 24
#: A patch of banks lower than this from its foot to its top (px): no bank to see, open
SLOPE_RELIEF = 8.0
#: A hollow closed in by banks and nets (check_frost_walls.py pockets): the banks
#: within this many px round it opened (climbed out of), looked for this many times
POCKET_OPEN = 14
POCKET_ROUNDS = 4


#: The run's solid pieces (`frostvault` bits) as boxes round their centre (model units
#: at scale 1, the road along their length): a net's section its netting (thin), a
#: vault's section its walls and roof (hub-props.ts FROST_VAULT: half 29.3, its walls
#: and rock beyond), a portal its face and the rock blobs either side (half + 18,
#: about 10 deep); their half width across, half length along
RUN_SOLIDS = {NET: (0.5, 8.0), SECTION: (31.5, 12.0), SECTION | LAMP: (31.5, 12.0),
              PORTAL: (47.5, 10.0)}
#: The island's decor kept out of them (clear_run): its plants and stones, their
#: radius (model units at scale 1: a tree its crown's lower tiers, hub-props.ts pine
#: 11; a rock or a boulder its body). Their circuit's snow poles, banners and signs
#: are not decor: they stand along the nets on purpose
RUN_DECOR = {"pine": 9, "snowpine": 9, "oak": 9, "birch": 6, "palm": 6,
             "jungletree": 10, "sakura": 9, "cactus": 3, "deadtree": 5, "bush": 5,
             "rock": 5, "boulder": 9, "reed": 2, "mushroom": 6, "fern": 3, "bamboo": 3,
             "glowgiant": 6, "glowtall": 3, "glowshroom": 2, "glowcluster": 3,
             "deadwood": 4, "log": 8, "hoodoo": 6, "crystal": 4, "petrified": 4,
             "swamptree": 8, "woodland": 8, "snowman": 3, "igloo": 10, "basalt": 7,
             "spire": 9}


def run_crossings(props, types, k=1.5):
    """The island's decor (RUN_DECOR) crossing one of the run's solid pieces (a net's,
    a vault's section, a portal: RUN_SOLIDS), its body overlapping the piece's box:
    their indices in `props`; `k`: the hub's props' scale (HUB_PROP_SCALE)"""
    vault = types.index("frostvault") if "frostvault" in types else -1
    boxes = []
    for p in props:
        if p[0] != vault:
            continue
        size = RUN_SOLIDS.get(p[5] % SLOPE_SPAN)
        if size is None:
            continue
        r = math.radians(p[4])
        u = np.array([-math.sin(r), -math.cos(r)])
        s = k * p[3] / 100
        boxes.append((p[1], p[2], u, size[0] * s, size[1] * s))
    if not boxes:
        return []
    bx = np.array([b[0] for b in boxes], np.float64)
    by = np.array([b[1] for b in boxes], np.float64)
    ux = np.array([b[2][0] for b in boxes])
    uy = np.array([b[2][1] for b in boxes])
    across = np.array([b[3] for b in boxes])
    along = np.array([b[4] for b in boxes])
    reach = np.hypot(across, along).max()
    radius = {types.index(t): r for t, r in RUN_DECOR.items() if t in types}
    out = []
    for n, p in enumerate(props):
        if p[0] not in radius:
            continue
        dx, dy = p[1] - bx, p[2] - by
        rad = radius[p[0]] * k * p[3] / 100
        near = np.hypot(dx, dy) < reach + rad
        if not near.any():
            continue
        a = dx * ux + dy * uy
        c = dx * uy - dy * ux
        if ((np.abs(a) < along + rad) & (np.abs(c) < across + rad) & near).any():
            out.append(n)
    return out


def clear_run(props, types, k=1.5):
    """The island's props but its decor crossing Frost Peak's run's solid pieces
    (run_crossings: a fir through a net, a rock in a vault)"""
    gone = set(run_crossings(props, types, k))
    if gone:
        print("frost peak's run: %d decor props through its nets and vaults removed (%s)"
              % (len(gone), ", ".join("%s (%d, %d)" % (types[props[n][0]], props[n][1],
                                                      props[n][2])
                                      for n in sorted(gone)[:8])))
    return [p for n, p in enumerate(props) if n not in gone]


def _race_module():
    """The race's builder (tools/frost_peak_map.py), not built"""
    tools = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import frost_peak_map as mod
    return mod


def _race():
    """The race's builder (tools/frost_peak_map.py) and its build (cached; its random
    generator left as it was: the decal's build, circuits.py, draws the same jitter)"""
    if "t" not in _RACE:
        tools = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
        if tools not in sys.path:
            sys.path.insert(0, tools)
        import frost_peak_map as mod
        state = mod.nrng.bit_generator.state
        mod.nrng = np.random.default_rng(77)
        t = mod.build()
        mod.nrng.bit_generator.state = state
        _RACE["mod"], _RACE["t"] = mod, t
    return _RACE["mod"], _RACE["t"]


_RACE = {}


def flatten_turns(cx, cy, h_rel, water):
    """The snow beside the turns at the tunnels' foot (the race's turn_zone: the cliff
    hairpin's inner side, the valley's bottom bending into the gallery; and the whole
    valley's floor) as the race has it but without its walls (the hub has none in its
    ground): flat at the road's height within TURN_FLAT px of its curb (no jitter of
    the low-poly ground: no bump driven over nor hiding the turn, no hollow), then
    rising TURN_BANK per px (a steep bank) up to the mountain's ground, never under the
    road; the tunnels' cuttings as they are but in front of their lower portals
    (FOOT_KINDS, PORTAL_FRONT), the cliff's drop and the water as they are. `cx`, `cy`:
    the race's pixel under each point; returns the relative heights"""
    mod, t = _race()
    d, edge, road_h = t["d"][cy, cx], t["edge"][cy, cx], t["road_h"][cy, cx]
    turn = mod.turn_zone(t["track"], t["kind"], t["position"], t["side"])[cy, cx]
    # (the whole valley's floor too, both sides: no mound of snow beside it)
    foot = np.isin(t["kind"], FOOT_KINDS)[cy, cx]
    turn |= foot & (t["kind"][cy, cx] == "bottom")
    weight = np.clip(mod.smooth(t["track"]["tunnel"], 21) * 2, 0, 1)[t["idx"]][cy, cx]
    cut = (weight > 0) & (d < edge + 140)
    # (the tunnels' cuttings out past their lower portals: the race's rock walls fading
    # out along the road, mounds of snow on the island beside the way out of the rock
    # tunnel and into the gallery; levelled too in front of the portals, the rock
    # behind their faces kept)
    cut &= ~(foot & _in_front(cx, cy))
    zone = turn & (d > edge) & ~cut & ~t["drop"][cy, cx] & ~t["water"][cy, cx] & ~water
    bank = road_h + np.clip(d - edge - mod.TURN_FLAT, 0, None) * mod.TURN_BANK
    level = np.maximum(np.minimum(t["ground"][cy, cx], bank), road_h)
    print("frost peak's turns: %d points of snow levelled beside the road (%d within "
          "%d px of its curb), up to %.1f px moved" % (
              zone.sum(), (zone & (d < edge + mod.TURN_FLAT)).sum(), mod.TURN_FLAT,
              float(np.abs(level - h_rel)[zone].max()) if zone.any() else 0))
    return np.where(zone, level, h_rel)


def _in_front(cx, cy):
    """The race's pixels (cx, cy) in front of one of its tunnels' portals: more than
    PORTAL_FRONT px out of its face, along the tunnel's axis there"""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src",
                        "assets", "json", "maps", "frost-peak.json")
    out = np.zeros(np.shape(cx), bool)
    for m in json.load(open(path))["models"]:
        if m["type"] != "frost-tunnel":
            continue
        pts = np.asarray(m["points"], np.float64)
        for end, inner in ((pts[0], pts[1]), (pts[-1], pts[-2])):
            u = (end - inner) / np.hypot(*(end - inner))
            out |= (cx - end[0]) * u[0] + (cy - end[1]) * u[1] > PORTAL_FRONT
    return out


def _facing(dx, dy):
    """The rotation turning a model's front (+y) toward (dx, dy), map px"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _code(grade, lift=0.0, free=False):
    """A sloped prop's code (its hue over its variant's bits, island.ts propSlope);
    `free`: its lift unbounded upward (the chairlift's spans, up to their cables)"""
    g = min(max(int(round(100 * grade)) + SLOPE_ZERO, 0), SLOPE_CODES - 1)
    l_ = max(int(round(10 * lift)) + LIFT_ZERO, 0)
    if not free:
        l_ = min(l_, 2 * LIFT_ZERO - 1)
    return g + SLOPE_CODES * l_


def _resample(points, step):
    """A polyline's points (px) every `step` px along it, its length"""
    pts = np.asarray(points, np.float64)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    u = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])], s[-1]


def _net_sections(points, step=NET_STEP, sag=NET_SAG):
    """A net's sections' ends along its points (px): its straight runs (none of its
    posts more than `sag` px off them) cut in even sections `step` px long at most;
    round a bank's corners its own short segments, a section each (none cutting
    across)"""
    pts = np.asarray(points, np.float64)
    out = [0]
    i = 0
    while i < len(pts) - 1:
        j = i + 1
        while j < len(pts) - 1:
            a, b = pts[i], pts[j + 1]
            ab = b - a
            span = np.hypot(*ab)
            rel = pts[i + 1:j + 1] - a
            if (np.abs(ab[0] * rel[:, 1] - ab[1] * rel[:, 0]) / max(span, 1e-9)).max() > sag:
                break
            j += 1
        out.append(j)
        i = j
    ends = [pts[out[0]]]
    for a, b in zip(out[:-1], out[1:]):
        n = max(1, int(math.ceil(np.hypot(*(pts[b] - pts[a])) / step - 1e-6)))
        ends += [pts[a] + (pts[b] - pts[a]) * (q / n) for q in range(1, n + 1)]
    return np.array(ends)


def _net_feet(line, h, cell, track, brink):
    """A net's feet on the island's ground (`h`, its points every `cell` px, on its
    facets), as the race's (frost_peak_map.py net_feet: the ground along it smoothed,
    level with the road along the cliff's brink): a function of a point on its line
    (px), the feet at its nearest"""
    mod = _race_module()
    feet = mod.net_feet(line, lambda xs, ys: facet_heights(h, xs, ys, cell),
                        np.asarray(track, np.float64), brink, NET_FOOT_SMOOTH)
    dense, _ = _resample(line, 1)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    u = np.linspace(0, s[-1], len(dense))
    z = np.interp(u, s, feet)
    tree = mod.cKDTree(dense)
    return lambda p: float(z[tree.query(p)[1]])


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
            line = np.array(m["points"], np.float64) + [ox, oy]
            foot = _net_feet(line, fin["h"], cell, track, m.get("brink", False))
            pts = _net_sections(line)
            for a, b in zip(pts[:-1], pts[1:]):
                seg = np.hypot(*(b - a))
                c = (a + b) / 2
                # (on the net's feet, the ground along it smoothed: its sections level
                # with it, not tilting up and down from one to the next; lifted onto
                # them, LIFT_MAX at most)
                fa, fb = foot(a), foot(b)
                grade = (fb - fa) / max(seg, 1e-9)
                lift = min(max((fa + fb) / 2 - ground(*c), -LIFT_MAX), LIFT_MAX)
                add(vault, c[0], c[1], 100 * seg / NET_STEP, _facing(*(b - a)),
                    NET + SLOPE_SPAN * _code(grade, lift), "net")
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
        elif kind == "frost-chevron":
            # (its chevrons pointing from its first post to its second: the turn's way)
            a = np.array([m["x"] + ox, m["y"] + oy])
            b = np.array(m["points"][0]) + [ox, oy]
            c = (a + b) / 2
            add(run, c[0], c[1], 100 * float(np.hypot(*(b - a))) / CHEVRON_SPAN,
                math.degrees(math.atan2(-(b - a)[1], (b - a)[0])), CHEVRON, "chevron")
        elif kind == "frost-lift":
            _lift(m, (ox, oy), ground, add, prop_types, vault, k)
    print("frost peak's run: %s" % ", ".join("%s %d" % kv for kv in sorted(counts.items())))
    return out


def _cable_at(a, b, t):
    """The cables' height at `t` on the span from support `a` to `b` ((t, z) each):
    straight, sagging LIFT_SAG of its length at most (a light catenary)"""
    span = b[0] - a[0]
    u = (t - a[0]) / span if span > 0 else 0.0
    return a[1] + (b[1] - a[1]) * u - LIFT_SAG * span * 4 * u * (1 - u)


def _cable(supports, t):
    """The cables' height at `t` along the line through all its supports"""
    for a, b in zip(supports, supports[1:]):
        if t <= b[0]:
            return _cable_at(a, b, t)
    return _cable_at(supports[-2], supports[-1], t)


def lift_supports(length, ground, anchor, dip=lambda t, h: 0.0):
    """The chairlift's supports (t along its line, the cables' height): its stations'
    anchors (`anchor` over the ground) and pylons in between, as few as the relief
    allows: each span reaching as far as it can (LIFT_SPANS) with its cables never
    closer to `ground(t)` (its highest across them) than LIFT_MIN_CLEAR, a pylon
    raised (up to LIFT_PYLON_MAX) where the ground bulges, none where its footing
    would show (`dip(t, h)`, a pylon h high at t, over PYLON_DIP). As frost.ts liftSupports in the race."""
    lo, hi = LIFT_SPANS

    def clears(a, b):
        t = a[0] + LIFT_STEP
        while t < b[0]:
            if _cable_at(a, b, t) < ground(t) + LIFT_MIN_CLEAR:
                return False
            t += LIFT_STEP
        return True

    end = (length, ground(length) + anchor)
    supports = [(0.0, ground(0) + anchor)]
    for _ in range(100):
        start = supports[-1]
        if start[0] >= length - lo or (length - start[0] <= hi and clears(start, end)):
            break
        best = lowest = None
        t = min(start[0] + hi, length - lo)
        while t >= start[0] + lo:
            base = ground(t)
            for h in range(LIFT_PYLON, LIFT_PYLON_MAX + 1, 2):
                # (taller, its footing wider: none where it would show)
                if dip(t, h) > PYLON_DIP:
                    break
                if clears(start, (t, base + h)):
                    if h == LIFT_PYLON and best is None:
                        best = (t, base + h)
                    if lowest is None or h < lowest[1] - ground(lowest[0]):
                        lowest = (t, base + h)
                    break
            if best is not None:
                break
            t -= LIFT_STEP
        nxt = best or lowest
        if nxt is None:
            # (nothing clears: a tall pylon a short span on, the next span tries again)
            t = min(start[0] + lo, length - lo)
            if t <= start[0]:
                break
            nxt = (t, ground(t) + LIFT_PYLON_MAX)
        supports.append(nxt)
    # (the last pylon raised if the span on to the top station would graze the ground)
    if len(supports) > 1:
        t, z = supports[-1]
        base = ground(t)
        while z - base < LIFT_PYLON_MAX and not (clears(supports[-2], (t, z))
                                                  and clears((t, z), end)):
            z += 2
        supports[-1] = (t, z)
    supports.append(end)
    return supports


def _lift(m, origin, ground, add, prop_types, vault, k):
    """The chairlift from its bottom (the model's x, y) to its top (its points[0]):
    its stations, its pylons where the relief needs them, its spans (see the module's
    docstring)"""
    ox, oy = origin
    bottom = np.array([m["x"] + ox, m["y"] + oy])
    top = np.array(m["points"][0]) + [ox, oy]
    u = (top - bottom) / np.hypot(*(top - bottom))
    left = np.array([u[1], -u[0]])
    station = prop_types.index("cablestation")
    pylon = prop_types.index("cablepylon")
    front = STATION_FRONT * k * STATION_SCALE / 100
    add(station, *bottom, STATION_SCALE, _facing(*u), 1, "lift station")
    add(station, *top, STATION_SCALE, _facing(*-u), 1, "lift station")
    a, b = bottom + u * front, top - u * front
    length = float(np.hypot(*(b - a)))
    rail = LIFT_RAIL * k

    def at(t):
        return a + u * t

    def under(t):
        """The ground's highest under the cables and their chairs at t"""
        return max(ground(*(at(t) + left * s)) for s in (-rail - 3, 0, rail + 3))

    def dip(t, h):
        """How far the ground under a pylon h px high at t (its square footing,
        PYLON_FOOT model units either side at its scale) falls below its centre (px)"""
        p = at(t)
        h += under(t) - ground(*p)
        r = PYLON_FOOT * h / PYLON
        # (its square footing, along the line: as footings.py checks it)
        return ground(*p) - min(ground(*(p + u * a * r + left * b * r))
                                for a in np.linspace(-1, 1, 7) for b in np.linspace(-1, 1, 7))

    supports = lift_supports(length, under, LIFT_CLEAR, dip)
    # The spans (LIFT_LENGTH px each, at scale 100: their cables' spread as the
    # pylons' arms carry them) from one support to the next, the first from its start,
    # the last to its end, overlapping between (the cables straight on): each leaning
    # with the cables (its grade) and lifted to them over the ground at its middle
    spans = 0
    for (t0, _), (t1, _) in zip(supports, supports[1:]):
        n = max(1, math.ceil((t1 - t0) / LIFT_LENGTH))
        for j in range(n):
            mid = t0 + LIFT_LENGTH / 2 + ((t1 - t0 - LIFT_LENGTH) * j / (n - 1) if n > 1 else 0)
            c = np.round(at(mid))
            grade = (_cable(supports, mid + LIFT_LENGTH / 2)
                     - _cable(supports, mid - LIFT_LENGTH / 2)) / LIFT_LENGTH
            lift = _cable(supports, mid) - ground(*c) - LIFT_CLEAR
            add(vault, *c, 100, _facing(*u), SPAN + SLOPE_SPAN * _code(grade, lift, free=True),
                "lift span")
            spans += 1
    for t, z in supports[1:-1]:
        p = np.round(at(t))
        add(pylon, *p, 100 * (z - ground(*p)) / (PYLON * k), _facing(*u), 0, "lift pylon")
    clear = [_cable(supports, t) - under(t) for t in np.arange(0, length, LIFT_STEP)]
    print("frost peak's chairlift: %.0f px, %d pylons, %d spans, its cables %.0f..%.0f px "
          "over the ground" % (length, len(supports) - 2, spans, min(clear), max(clear)))


def run_walls(spec, h, cell, roads):
    """Frost Peak's walls on the island (the hub's ground has no walls of its own), as
    two masks (bool, a WALL_CELL px cell each, from the square's corner): (walls,
    slopes).

    `walls` stop the kart whichever way it goes, each fenced by something it sees: the
    race's banks of packed snow along the middle between two legs of the track (its
    lacets: none cut across; their nets all round), and the tunnels' cuttings from the
    road's edge out to the nets on top of them (the race's TUNNEL_NET: a kart up on
    the mountain never falls onto a vault).

    `slopes` are its banks too steep to drive: a pixel of its square off its road
    where the island's ground as laid (`h`, its points, on the facets the engine
    draws) is steeper than WALL_SLOPE. They stop a kart climbing them only
    (hub-features.ts `climbing`: a bank it sees rising before it); down them it
    drives (walled all round, their brink stopped it with nothing in its way). Not
    the cliff's face over the gorge, the kicker's and moguls' sides, the hairpin's
    apex (as before), nor the water; none in a patch of them lower than SLOPE_RELIEF
    px from foot to top (a step in the snow nobody sees as a bank).

    None near the square's sides nor the island's own roads (`roads`: [(points px,
    half px)]: its spur in)"""
    assert spec["turns"] == 0, "Frost Peak's run is laid unturned"
    mod, t = _race()
    size = mod.SIZE
    ox, oy = spec["x0"], spec["y0"]
    d, edge = t["d"], t["edge"]
    road = d < edge
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float64)
    ground = facet_heights(h, ox + xs + 0.5, oy + ys + 0.5, cell)
    gy, gx = np.gradient(ground)
    steep = np.hypot(gx, gy) > WALL_SLOPE
    gorge = t["gorge_d"] < 110
    ramp = np.isin(t["kind"], ("kick", "bumps")) & (d < edge + 8)
    turn = mod.turn_zone(t["track"], t["kind"], t["position"], t["side"])
    apex = turn & (d < edge + 8)
    # (the strips of snow between two legs of the track: the race's walls along their
    # middle, fenced by its nets, ridge_band; the tunnels' cuttings under their nets)
    wall = t["ridge"] | (t["in_tunnel"] & (d < edge + mod.TUNNEL_NET + 2))
    slope = steep & ~gorge & ~ramp & ~apex & ~wall
    # (none near the square's sides, nor near the island's roads)
    side = np.minimum.reduce([xs, ys, size - 1 - xs, size - 1 - ys])
    keep = ~road & ~t["water"] & (side >= WALL_BORDER)
    points = np.c_[xs.ravel(), ys.ravel()]
    for pts, half in roads:
        pts = _densify(np.asarray(pts, np.float64) - (ox, oy))
        reach = half + WALL_ROAD
        if not ((pts > -reach) & (pts < size + reach)).all(axis=1).any():
            continue
        dist, _ = mod.cKDTree(pts).query(points, distance_upper_bound=reach)
        keep &= ~(dist.reshape(size, size) < reach)
    wall &= keep
    slope &= keep

    def high(mask):
        """The mask less its patches too low to be seen as a bank (SLOPE_RELIEF)"""
        labels, count = ndimage.label(mask, np.ones((3, 3)))
        if not count:
            return mask
        index = np.arange(1, count + 1)
        relief = ndimage.maximum(ground, labels, index) - ndimage.minimum(ground, labels, index)
        return mask & ~np.r_[False, relief < SLOPE_RELIEF][labels]

    slope = high(slope)
    # (a cell a wall if any of its pixels is, none with a pixel of the road)
    n = size // WALL_CELL
    shape = (n, WALL_CELL, n, WALL_CELL)

    def cells_of(mask):
        return mask[:n * WALL_CELL, :n * WALL_CELL].reshape(shape).any(axis=(1, 3))

    def pixels_of(cells):
        return np.kron(cells, np.ones((WALL_CELL, WALL_CELL), bool))

    walls = cells_of(wall) & ~cells_of(road)
    slopes = cells_of(slope) & ~cells_of(road) & ~walls
    # (no hollow the kart drives down into and never out of, between a bank and a net:
    # the banks round it opened, POCKET_OPEN px, climbed out of)
    tools = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    from check_frost_walls import pockets
    start = {"x": t["track"]["xy"][0][0], "y": t["track"]["xy"][0][1]}
    opened = 0
    for _ in range(POCKET_ROUNDS):
        closed = pockets(pixels_of(walls), pixels_of(slopes), t["water"], ground, start)
        if not closed:
            break
        opened += len(closed)
        for x, y, area in closed:
            reach = POCKET_OPEN + math.sqrt(area / math.pi)
            near = np.hypot(xs - x, ys - y) <= reach
            slopes &= ~cells_of(near)
    if opened:
        # (what is left of a bank opened: no low patch)
        slopes &= cells_of(high(pixels_of(slopes)))
    print("frost peak's walls: %d cells of %d px fenced (%.1f %% of its square; %d banks "
          "between two legs), %d of banks too steep to climb (%.1f %%), %d hollows "
          "opened" % (walls.sum(), WALL_CELL, 100 * walls.mean(),
                      ndimage.label(t["ridge"])[1], slopes.sum(), 100 * slopes.mean(),
                      opened))
    return walls, slopes


def _densify(pts, step=2.0):
    """A polyline's points every `step` px at most"""
    out = [pts[:1]]
    for a, b in zip(pts[:-1], pts[1:]):
        k = max(1, int(math.ceil(math.dist(a, b) / step)))
        out.append(a + (b - a) * (np.arange(1, k + 1)[:, None] / k))
    return np.concatenate(out)


def encode_walls(spec, cells):
    """The mask for features.json: its corner (island px), its cell (px), its columns,
    each row its runs of cells from its west side, alternately open and walled (the
    rest of a row open)"""
    rows = []
    for row in cells:
        change = np.flatnonzero(np.diff(np.r_[0, row.astype(np.int8), 0]))
        rows.append(np.diff(np.r_[0, change]).astype(int).tolist())
    return {"x": spec["x0"], "y": spec["y0"], "cell": WALL_CELL,
            "cols": int(cells.shape[1]), "rows": rows}
