"""
Gorge rouage, step 7: the race « Cité rouage », run on the island itself as Forêt
potage's and Valhalla's (circuit_races.py, races.json), but with no map apart: its
entry is made here from the lap as laid on the exported island (gorge_track.py `lap`:
the ground's pieces, the decks, the tunnel, the wall's lane, gorge_wall.py).

Its entry (hub-race-data.ts HubRaceEntry), beyond what every race has:

- `line`: a TRUE racing line, not the track's axis: each point moved across the track
  (K1999's way: the curvature evened out along the lap, within the track's width less
  EDGE px; kept to the middle by a deck's open side, the lacets' two openings where
  the shortcut's planks leave and land), a point every STEP px, WHERE THE PHYSICS
  HAS IT: up the wall it runs in the wall's sheet unfolded under the plateau, then
  goes on from the plateau (`seams`: [the first point past the wall's top, the
  kart's move there]; `sheets`: the wall's stretch, where it is drawn: the mini-map);
- `heights`: the height of the line's ground at each point (a deck's roadway, the
  tunnel's floor, the wall's sheet: a kart put back on the line is put on it);
- `checkpoints`, `gates` (the lines driven through: the checkpoints', drawn on
  SEAL px past both ends on the open ground, the plateau's grass and the low
  terrace: a kart running wide of a bend there still validates it, as the other
  races' sealed lines; on the decks, in the tunnel and at the wall the same lines)
  and `levels`: each checkpoint's height (px). The track has two levels and more (the lacets over the
  gorge's floor, the wall's sheet under the plateau): a line is driven through by a
  kart at its height only (models/checkpoint.ts), a kart fallen under a deck
  validates nothing. None on the wall's sheet (a kart is never put back there).
  The checkpoint of the lacets' west hairpin (HAIRPIN_GATE) is one line across the
  hairpin AND the shortcut's planks (decks.py `gorge-raccourci`): the shortcut is a
  valid way, by the hairpin or by the planks the same checkpoint;
- `falls`: "checkpoint": a kart FALLEN (put back from a ground more than 12 px off
  the line's there: the gorge's floor, the terrace under the planks, the water under
  them; or on the wall) is carried back to the last checkpoint it validated, not to
  the nearest point of the line: a fall from the planks or the lacets costs more
  than the shortcut gains (hub-race.ts FALL_DROP). A kart merely off the road on the
  line's own level (the plateau's grass) is put back on the nearest point, as in the
  other races;
- `boxes`, `boxLevels`: 4 rows of 4 item boxes on straight stretches (ROWS), each
  row's height. An AI kart uses a boost 1 to 4 s after its box: no row within that
  of a bend with a void outside it (the first rows stood on the cornice and the
  north-east viaduct: boosted karts ran wide at the bends after them);
- `dome`: the lap's reach and DOME px (the wall's sheet under the plateau in it).

usage: .venv/bin/python tools/hub/gorge_race.py [island dir]   (prints the entry's
       numbers; `--view out.png`: the line drawn)
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ID = "gear-city"
NAME = "Cité rouage"
#: Its music: the races' (Route des illusions', which it replaces on the island)
MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: The line's step (px); the racing line this far from the track's edge at least
#: (px), from the middle by an open side (px: within OPEN_NEAR px of a deck's stretch
#: without a rail on a side); a point's clearance: its distance to the edge less
#: MARGIN px, OPEN px by an open side
STEP = 6.0
EDGE = 26.0
#: In a bend (the axis bent more than 1 / BEND px, and BEND_NEAR px either side) the
#: line never goes further than OUTSIDE px to the outer side of the axis: it cuts the
#: bend's inside, and leaves it in the middle of the track. The AI karts aim ahead and
#: brake for 0.62 of the line's bend (ai/speed-plan.ts BEND_DRIVEN): on a line going
#: out to the outer edge they ran wide of it, into the lacets' hairpin's outer rail at
#: 200cc (and from there out through the lower opening), over the plateau's edge
#: past the bend before the lacets' head
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
#: ...in a deck's bend (its rails; the lacets' hairpins) it keeps this far INSIDE the
#: axis (px): at 200cc four karts of seven still rubbed the west hairpin's outer rail
#: every lap with the line let out to the axis there
DECK_INSIDE = 12.0
#: (step 8: 12, was 10: a kart now and then still rubbed the west hairpin's outer
#: rail at 200cc.) The tunnel's lane is 60 px wide, the track 104: the line is held
#: to the tunnel's own room from TUBE_NEAR px before its mouth to as far past it, a
#: kart comes in straight (it came in from the track's edge, turning in the mouth:
#: at 200cc one rubbed the tube's wall now and then)
TUBE_NEAR = 72.0
#: Dead on the axis from SEAM_NEAR px before the wall's top to SEAM_PAST px past it
#: (its seam is crossed straight; past it the line cuts the bend's inside at once: the
#: plateau outside that bend is open, a kart running wide there is off the road)
SEAM_NEAR = 70.0
SEAM_PAST = 14.0
SEAM_LANE = 3.0
#: By a deck's open side the line keeps OPEN_BIAS px to the railed side of the axis,
#: within OPEN_LANE px; the room across the track changes by EASE px a point at most
OPEN_BIAS = 16.0
OPEN_LANE = 3.0
OPEN_NEAR = 48.0
OPEN = 14.0
MARGIN = 6.0
EASE = 1.5
#: K1999: the node spacings (points), the passes at each (times its square root)
SPACINGS = (64, 32, 16, 8, 4, 2, 1)
PASSES = 60
#: A checkpoint's line past the track's edge (px); the dome's margin (px)
PAST = 10.0
DOME = 240.0
#: The checkpoints: px along the track's axis from the start line (the last one the
#: start line itself), but the two of the wall (just before its foot's fold, just
#: past its top) and the hairpin's (HAIRPIN_GATE)
#: (the stone bridge; the cornice, twice; the north-west viaduct; the tunnel's east
#: mouth; the north-east viaduct's end; the lacets' first bend; the lower lacet east of
#: the planks' landing: a kart landing on it without the hairpin's has missed one; the
#: lacets' east hairpin; their foot; the great bend)
#: (`wide`: on open ground, its gate drawn on SEAL px past both ends)
MARKS = ("s", 560.0), ("foot",), ("top",), ("xy", 19132.0, 17640.0, "wide"), \
    ("xy", 19200.0, 17090.0, "wide"), ("xy", 19560.0, 17001.0), \
    ("xy", 20060.0, 17001.0), ("xy", 20560.0, 16960.0), ("xy", 20640.0, 17400.0), \
    ("hairpin",), ("xy", 20530.0, 17735.0), ("xy", 20700.0, 17890.0), \
    ("xy", 20692.0, 18100.0), ("xy", 20560.0, 18300.0, "wide")
SEAL = 110.0
#: The hairpin's checkpoint: the line y = its y from west of the hairpin to east of
#: the planks (px); where it crosses the planks they are still within 40 px of the
#: hairpin's roadway's height there, and well over the terrace under them
HAIRPIN_GATE = (20080.0, 20416.0, 17560.0)
#: The wall's foot's checkpoint this far before the fold's edge, its top's this many
#: points past the seam
FOOT_BEFORE = 30.0
TOP_AFTER = 2
#: The item boxes' rows: a point of the track's axis each (px): past the start line,
#: past the cornice's north bend before the north-west viaduct, between that viaduct
#: and the tunnel, on the lacets' last ramp; BOXES a row, SPACING px apart
ROWS = ((20040.0, 18327.0), (19330.0, 17001.0), (19720.0, 17001.0), (20692.0, 17960.0))
BOXES = 4
SPACING = 9.0


def site(heights, cell):
    """island.json's site of the race: its arch over its start line (hub-markers.ts),
    where the race is launched from (`heights`: px, a point every `cell` px).
    `unsigned`: not one of the signposts' destinations (signposts.py counts their
    arrows' names along SITES, then SIGN_PLACES: this one is in neither)"""
    from gorge_track import PIECES, START
    x, y = int(START), int(PIECES[0]["line"][-1][1])
    return {"id": ID, "name": NAME, "kind": "race", "x": x, "y": y,
            "h": round(float(heights[int(round(y / cell)), int(round(x / cell))]), 1),
            "unsigned": True}


def write_site(base):
    """--write: the site put into an exported island.json (no export needed)"""
    from check_island import load
    info, heights, _, _, _ = load(base)
    path = os.path.join(base, "island.json")
    raw = json.load(open(path))
    raw["sites"] = [s for s in raw["sites"] if s["id"] != ID] + \
        [site(heights, info["cell"])]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(raw, f, ensure_ascii=False, separators=(",", ":"))
    print("site written: %s" % raw["sites"][-1])


def _along(xy):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])


def _chain(parts):
    """Pieces end to end: their points (the joints once), each point's half width"""
    xy, half, z = [], [], []
    for points, h, heights in parts:
        points = np.asarray(points, float)
        heights = np.asarray(heights, float)
        if xy and np.hypot(*(points[0] - xy[-1])) < 1.5:
            points, heights = points[1:], heights[1:]
        xy += [tuple(p) for p in points]
        half += [h] * len(points)
        z += list(heights)
    return np.array(xy), np.array(half), np.array(z)


def axis(base):
    """The track's axis from the start line round the lap, UNROLLED: the plateau's
    part moved back by the wall's seam, so that it goes on from the sheet's end (the
    lap then ends a seam's move short of its start). A dict: `xy`, `half`, `z` (its
    points, their half width and ground's height), `s` (px along it), `foot`, `top`
    (px along it: the wall's lane's ends), `move` (the seam's), `wall` (the fold),
    `info`"""
    from check_island import _features, load
    from gorge_track import HALF, LAP, PIECES, START, lap, seam as wall_seam
    from gorge_wall import group_fold
    from tunnels import DRIVE_HALF
    info, heights, _, _, _ = load(base)
    wall = group_fold(_features(base))
    assert wall is not None, "no wall in features.json (export the island first)"
    halves = {p["id"]: p.get("half", HALF) for p in PIECES}
    halves.update({d["id"]: d["half"] for d in info.get("decks", [])})
    halves.update({"tunnel": DRIVE_HALF, "wall": wall["lane"]["half"]})
    laid = lap(info, heights, info["cell"], wall)
    course = {name: xy for name, _, xy, _ in laid}
    level = {name: z for name, _, _, z in laid}
    east = course["low-east"]
    y0 = float(east[-1][1])
    k = int(np.argmin(np.hypot(east[:, 0] - START, east[:, 1] - y0)))
    first = [(np.vstack([[START, y0], east[k + 1:]]), halves["low-east"],
              np.concatenate([[level["low-east"][k]], level["low-east"][k + 1:]]))]
    names = LAP[LAP.index("low-east") + 1:] + LAP[:LAP.index("low-east")]
    cut = names.index("wall")
    first += [(course[n], halves[n], level[n]) for n in names[:cut + 1]]
    second = [(course[n], halves[n], level[n]) for n in names[cut + 1:]]
    second.append((np.vstack([east[:k + 1], [START, y0]]), halves["low-east"],
                   np.concatenate([level["low-east"][:k + 1], [level["low-east"][k]]])))
    a_xy, a_half, a_z = _chain(first)
    b_xy, b_half, b_z = _chain(second)
    move, _ = wall_seam(wall)
    assert np.hypot(*(a_xy[-1] + move - b_xy[0])) < 1.0, "the wall's top does not meet"
    top = float(_along(a_xy)[-1])
    foot = top - float(_along(course["wall"])[-1])
    xy = np.vstack([a_xy, (b_xy - move)[1:]])
    return {"xy": xy, "half": np.concatenate([a_half, b_half[1:]]),
            "z": np.concatenate([a_z, b_z[1:]]), "s": _along(xy), "foot": foot,
            "top": top, "move": move, "wall": wall, "info": info, "start": (START, y0)}


def _open_sides(info, xy, move, past):
    """The axis' points by a deck's stretch without a rail on a side (unrolled: the
    points past the wall's top are the map's less the seam's move): 0 none, 1 its
    left is open, 2 its right (of the deck's own way: the lacets', the lap's)"""
    near = np.zeros(len(xy), int)
    real = xy + np.where(past[:, None], move[None, :], 0.0)
    for deck in info.get("decks", []):
        points = np.asarray(deck["line"], float)[:, :2]
        if deck["half"] < 30:
            continue
        for start, end, sides in deck.get("rails", []):
            if sides != 3:
                d = np.hypot(real[:, None, 0] - points[None, start:end + 1, 0],
                             real[:, None, 1] - points[None, start:end + 1, 1]).min(1)
                near[d < OPEN_NEAR] = 3 - sides
    return near


def _on_decks(info, xy, move, past):
    """The axis' points on a deck's roadway (the track's: not the planks)"""
    on = np.zeros(len(xy), bool)
    real = xy + np.where(past[:, None], move[None, :], 0.0)
    for deck in info.get("decks", []):
        points = np.asarray(deck["line"], float)[:, :2]
        if deck["half"] >= 30:
            on |= np.hypot(real[:, None, 0] - points[None, :, 0],
                           real[:, None, 1] - points[None, :, 1]).min(1) < 12
    return on


def _curvature(p, q, r):
    """The signed curvature of the circle through three points (arrays of points)"""
    a, b, c = q - p, r - q, r - p
    cross = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
    den = np.hypot(*a.T) * np.hypot(*b.T) * np.hypot(*c.T)
    return 2 * cross / np.maximum(den, 1e-9)


def racing_offsets(centre, normal, low, high, shift):
    """K1999 (R. Coulom): each point's offset across the track (px along `normal`,
    within `low`..`high`) evening the line's curvature out. The loop closes by a move
    (`shift`: the lap's end to its start; the wall's seam, unrolled). Its count a
    multiple of SPACINGS[0]"""
    n = len(centre)
    assert n % SPACINGS[0] == 0, n
    d = np.zeros(n)

    def at(index):
        index = np.asarray(index)
        k = index % n
        return centre[k] + d[k, None] * normal[k] + \
            (index // n)[:, None] * shift[None, :]

    def adjust(index, before, after, target):
        k = index % n
        c = centre[k] + (index // n)[:, None] * shift[None, :]
        nrm = normal[k]
        p, q = at(before), at(after)
        v = q - p
        den = nrm[:, 0] * v[:, 1] - nrm[:, 1] * v[:, 0]
        ok = np.abs(den) > 1e-6
        den = np.where(ok, den, 1.0)
        # (on the chord from `before` to `after`)
        on = -((c[:, 0] - p[:, 0]) * v[:, 1] - (c[:, 1] - p[:, 1]) * v[:, 0]) / den
        delta = 0.2
        k0 = _curvature(p, c + on[:, None] * nrm, q)
        k1 = _curvature(p, c + (on + delta)[:, None] * nrm, q)
        slope = (k1 - k0) / delta
        fine = ok & (np.abs(slope) > 1e-9)
        on = on + np.where(fine, target / np.where(fine, slope, 1.0), 0.0)
        new = np.clip(on, low[k], high[k])
        d[k] = np.where(ok, new, d[k])

    for step in SPACINGS:
        nodes = np.arange(0, n, step)
        halves = (nodes[0::2], nodes[1::2]) if len(nodes) % 2 == 0 else (nodes,)
        for _ in range(int(PASSES * math.sqrt(step))):
            for part in halves:
                prev, nxt = at(part - step), at(part + step)
                here = at(part)
                before = _curvature(at(part - 2 * step), prev, here)
                after = _curvature(here, nxt, at(part + 2 * step))
                l0 = np.hypot(*(here - prev).T)
                l1 = np.hypot(*(nxt - here).T)
                target = (l1 * before + l0 * after) / np.maximum(l0 + l1, 1e-9)
                adjust(part, part - step, part + step, target)
        if step > 1:
            # (the points between two nodes: the curvature from one to the next)
            c0 = _curvature(at(nodes - step), at(nodes), at(nodes + step))
            c1 = _curvature(at(nodes), at(nodes + step), at(nodes + 2 * step))
            for j in range(1, step):
                x = j / step
                adjust(nodes + j, nodes, nodes + step, (1 - x) * c0 + x * c1)
    return d


def racing_line(base):
    """The race's line, unrolled (see `axis`): a dict: `xy` (a point every STEP px or
    so from the start line, the lap's end left out), `s` (each point's px along the
    track's axis), `d` (its offset across), `z`, `half`, `open`, and the axis' own"""
    ax = axis(base)
    total = ax["s"][-1]
    n = int(round(total / STEP / SPACINGS[0])) * SPACINGS[0]
    # (its first point half a step past the start line, its last one before it: none
    # on the line itself, a step of the line drives through it)
    at = (np.arange(n) + 0.5) * total / n
    centre = np.stack([np.interp(at, ax["s"], ax["xy"][:, 0]),
                       np.interp(at, ax["s"], ax["xy"][:, 1])], 1)
    k = np.clip(np.searchsorted(ax["s"], at, side="right") - 1, 0, len(ax["s"]) - 2)
    half = ax["half"][k + 1]
    shift = -ax["move"]
    ahead = np.vstack([centre[1:], centre[:1] + shift])
    behind = np.vstack([centre[-1:] - shift, centre[:-1]])
    way = ahead - behind
    way /= np.hypot(*way.T)[:, None]
    normal = np.stack([-way[:, 1], way[:, 0]], 1)
    past = at > ax["top"]
    open_side = _open_sides(ax["info"], centre, ax["move"], past)
    limit = np.maximum(half - EDGE, OPEN_LANE)
    # (the tunnel's narrow lane told TUBE_NEAR px before and past it)
    narrow = half < float(np.median(half)) - 1
    near = int(round(TUBE_NEAR / (total / n)))
    tube = narrow.copy()
    for k in range(1, near + 1):
        tube |= np.roll(narrow, k) | np.roll(narrow, -k)
    limit = np.where(tube, limit[narrow].min() if narrow.any() else limit, limit)
    limit = np.where((at > ax["top"] - SEAM_NEAR) & (at < ax["top"] + SEAM_PAST),
                     SEAM_LANE, limit)
    low, high = -limit, limit.copy()
    # (the axis' bends: `normal` points to the right of the way, a bend to the right
    # has its inside there; its sign carried BEND_NEAR px either side)
    span = 4

    def lap_at(index):
        return centre[index % n] + (index // n)[:, None] * shift[None, :]

    every = np.arange(n)
    bend = _curvature(lap_at(every - span), centre, lap_at(every + span))
    turn = np.where(np.abs(bend) > 1 / BEND, np.sign(bend), 0)
    reach = int(round(BEND_NEAR / (total / n)))
    for k in range(1, reach + 1):
        for moved in (np.roll(turn, k), np.roll(turn, -k)):
            turn = np.where((turn == 0) & (np.abs(bend) <= 1 / BEND), moved, turn)
    # (in the map's frame, y down: a positive curvature turns to the right)
    out = np.where(_on_decks(ax["info"], centre, ax["move"], past), -DECK_INSIDE,
                   OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    # (by an open left, the line keeps to the right)
    bias = np.where(open_side == 1, OPEN_BIAS, np.where(open_side == 2, -OPEN_BIAS, 0))
    low = np.where(open_side > 0, bias - OPEN_LANE, low)
    high = np.where(open_side > 0, bias + OPEN_LANE, high)
    # (never a step in the room left: EASE px a point)
    for _ in range(2):
        for k in range(1, 2 * n):
            i, j = k % n, (k - 1) % n
            high[i] = min(high[i], high[j] + EASE)
            low[i] = max(low[i], low[j] - EASE)
        for k in range(2 * n - 1, 0, -1):
            i, j = (k - 1) % n, k % n
            high[i] = min(high[i], high[j] + EASE)
            low[i] = max(low[i], low[j] - EASE)
    d = racing_offsets(centre, normal, low, high, shift)
    line = centre + d[:, None] * normal
    # (its points STEP px apart again)
    loop = np.vstack([line, line[:1] + shift])
    arc = _along(loop)
    m = int(round(arc[-1] / STEP))
    t = np.arange(m) * arc[-1] / m
    s_loop = np.concatenate([at, [at[0] + total]])
    return {**ax,
            "line": np.stack([np.interp(t, arc, loop[:, 0]),
                              np.interp(t, arc, loop[:, 1])], 1),
            "at": np.interp(t, arc, s_loop),
            "off": np.interp(t, arc, np.concatenate([d, d[:1]])),
            "length": float(arc[-1])}


def _cross(p, q, a, b):
    def side(u, v, w):
        return (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
    d1, d2 = side(a, b, p), side(a, b, q)
    d3, d4 = side(p, q, a), side(p, q, b)
    return d1 * d2 <= 0 and d3 * d4 <= 0 and d1 != d2


_CACHE = {}


def race_data(base):
    """races.json's entry of the race (island px)"""
    key = tuple(os.path.getmtime(os.path.join(base, f))
                for f in ("island.json", "features.json"))
    if _CACHE.get("key") == (base, key):
        return json.loads(_CACHE["entry"])
    from circuit_races import _outline, _simplify, DOME_CELL, DOME_SIMPLIFY
    from gorge_track import GRID_FIRST, grid_boxes
    from gorge_wall import EDGE_X, SHEET_Y, drawn
    from scipy import ndimage
    r = racing_line(base)
    wall, move, info = r["wall"], r["move"], r["info"]
    unrolled = r["line"]
    count = len(unrolled)
    at = r["at"]
    past = at > r["top"] + 1e-6
    cut = int(np.argmax(past))
    line = unrolled + np.where(past[:, None], move[None, :], 0.0)
    on_wall = np.flatnonzero((at >= r["foot"] - 1e-6) & ~past)
    sheet = (int(on_wall[0]), cut - 1)
    k = np.clip(np.searchsorted(r["s"], at, side="right") - 1, 0, len(r["s"]) - 2)
    half = r["half"][k + 1]
    z = np.interp(at, r["s"], r["z"])
    z[sheet[0]:cut] = float(wall["base"])
    axis_xy = np.stack([np.interp(at, r["s"], r["xy"][:, 0]),
                        np.interp(at, r["s"], r["xy"][:, 1])], 1)
    axis_real = axis_xy + np.where(past[:, None], move[None, :], 0.0)
    open_side = _open_sides(info, axis_xy, move, past)
    room = np.where(open_side > 0, OPEN, half - np.abs(r["off"]) - MARGIN)
    td = np.stack([line[sheet[0]:cut, 1] - SHEET_Y[0],
                   EDGE_X - line[sheet[0]:cut, 0]], 1)
    seen = drawn(td, wall["rise"])[:, :2]

    def way_at(i):
        """The axis' way at the line's point i (unrolled: no jump at the seam)"""
        j, h = min(i + 1, count - 1), max(i - 1, 0)
        w = axis_xy[j] - axis_xy[h]
        return w / np.hypot(*w)

    def gate(i, past=PAST):
        """The line across the track at the line's point i: [ax, ay, bx, by]"""
        w = way_at(i)
        n = np.array([-w[1], w[0]]) * (half[i] + past)
        # (between two points of the line: none on it)
        mid = axis_real[i] + w * STEP / 2
        return [round(float(v), 1) for v in (*(mid - n), *(mid + n))]

    def index_past(g, after):
        """The first point of the line past the gate `g` from `after` on"""
        a, b = g[:2], g[2:]
        for i in range(max(after, 1), count):
            if i == cut:
                continue
            if _cross(line[i - 1], line[i], a, b):
                return i
        raise AssertionError("the line misses a checkpoint: %s" % (g,))

    gates, sealed, marks, levels = [], [], [], []
    for mark in MARKS:
        after = marks[-1] if marks else 0
        wide = None
        if mark[0] == "hairpin":
            x0, x1, y = HAIRPIN_GATE
            g = [x0, y, x1, y]
        elif mark[0] == "top":
            g = gate(cut + TOP_AFTER)
        else:
            if mark[0] == "s":
                i = int(np.argmin(np.abs(at - mark[1])))
            elif mark[0] == "foot":
                i = int(np.argmin(np.abs(at - (r["foot"] - FOOT_BEFORE))))
            else:
                d = np.hypot(axis_real[:, 0] - mark[1], axis_real[:, 1] - mark[2])
                d[:after] = np.inf
                i = int(np.argmin(d))
            g = gate(i)
            if mark[-1] == "wide":
                wide = gate(i, PAST + SEAL)
        i = index_past(g, after)
        gates.append(g)
        sealed.append(wide or g)
        marks.append(i)
        levels.append(round(float(z[i]), 1))
    if any(m[0] == "hairpin" for m in MARKS):
        k = [m[0] for m in MARKS].index("hairpin")
        planks = next(d for d in info["decks"] if d["id"] == "gorge-raccourci")
        pl = np.asarray(planks["line"], float)
        on_planks = float(np.interp(HAIRPIN_GATE[2], pl[:, 1], pl[:, 2]))
        # (one line for the hairpin and the planks: its height between theirs)
        levels[k] = round((levels[k] + on_planks) / 2, 1)
    # (the last one: the start line)
    sx, sy = r["start"]
    h0 = half[0] + PAST
    gates.append([sx, sy - h0, sx, sy + h0])
    sealed.append([sx, sy - h0 - SEAL, sx, sy + h0 + SEAL])
    marks.append(0)
    levels.append(round(float(z[0]), 1))

    boxes, box_levels = [], []
    for x, y in ROWS:
        i = int(np.argmin(np.hypot(axis_real[:, 0] - x, axis_real[:, 1] - y)))
        w = way_at(i)
        n = np.array([-w[1], w[0]])
        spacing = min(SPACING, 2 * max(0.0, room[i]) / (BOXES - 1))
        for b in range(BOXES):
            p = line[i] + n * (b - (BOXES - 1) / 2) * spacing
            boxes.append([round(float(p[0]), 1), round(float(p[1]), 1)])
            box_levels.append(round(float(z[i]), 1))

    # The dome: round the line where it is driven (the sheet under the plateau too)
    from gorge_track import HALF
    reach = HALF + DOME
    x0, y0 = np.floor(line.min(0) - reach - 4 * DOME_CELL)
    pad = 2
    size = np.ceil((line.max(0) - (x0, y0) + reach) / DOME_CELL).astype(int) + 2 * pad
    far = np.ones((size[1], size[0]), bool)
    ij = np.round((line - (x0, y0)) / DOME_CELL).astype(int) + pad
    far[ij[:, 1], ij[:, 0]] = False
    mask = ndimage.distance_transform_edt(far) * DOME_CELL <= reach
    mask = ndimage.binary_fill_holes(mask)
    mask = ndimage.binary_opening(mask, np.ones((3, 3), bool))
    outline = (_outline(mask) - pad) * DOME_CELL - DOME_CELL / 2 + (x0, y0)
    outline = [[round(float(x), 1), round(float(y), 1)]
               for x, y in _simplify(outline, DOME_SIMPLIFY)]
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    (_, _), places = grid_boxes()
    entry = {
        "id": ID, "name": NAME,
        # (the grid's front, as every race's: the pole's place, GRID_FIRST px behind
        # the start line)
        "start": {"x": sx + GRID_FIRST, "y": sy, "direction": 270},
        "grid": [[round(float(x), 1), round(float(y), 1)] for x, y in places],
        "checkpoints": gates, "gates": sealed, "levels": levels,
        "line": [round(float(v), 1) for v in line.ravel()],
        "clearance": [round(float(v), 1) for v in room],
        "heights": [round(float(v), 1) for v in z],
        "checkpointIndexes": marks,
        "boxes": boxes, "boxLevels": box_levels,
        "music": MUSIC, "musicVolume": MUSIC_VOLUME,
        "falls": "checkpoint",
        "dome": [v for p in outline for v in p],
        "box": [math.floor(min(xs)), math.floor(min(ys)),
                math.ceil(max(xs)), math.ceil(max(ys))],
        "seams": [[cut, round(float(move[0]), 2), round(float(move[1]), 2)]],
        "sheets": [{"from": sheet[0], "to": sheet[1], "h": float(wall["base"]),
                    "seen": [round(float(v), 1) for v in seen.ravel()]}],
    }
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"], float(r["s"][-1]))
    return entry


#: check: the line this far inside the dome at least (px), a checkpoint's level this
#: close to both the hairpin's roadway and the planks at its line (px: the engine's
#: CHECKPOINT_LEVELS is 40) and the ground under the planks this far under it
DOME_ROOM = 40.0
GATE_LEVELS = 30.0
GATE_OVER = 55.0


def check(base):
    """check_island.py's (through circuit_races.py `check`): the entry as written
    (races.json) is the one made today, and it holds together: (problems, report)"""
    from boost_pads import height_at
    from check_island import load
    from circuit_races import inside
    problems = []
    try:
        entry = race_data(base)
    except AssertionError as error:
        return ["%s: %s" % (ID, error)], "not made"
    path = os.path.join(base, "races.json")
    written = next((g for g in json.load(open(path)).get("circuits", [])
                    if g["id"] == ID), None) if os.path.exists(path) else None
    if written is None:
        problems.append("%s: not in races.json (run tools/hub/circuit_races.py)" % ID)
    elif written != json.loads(json.dumps(entry)):
        problems.append("%s: races.json out of date (run tools/hub/circuit_races.py)"
                        % ID)
    line = np.array(entry["line"]).reshape(-1, 2)
    n = len(line)
    cut, dx, dy = entry["seams"][0]
    steps = np.hypot(*(np.roll(line, -1, axis=0) - line).T)
    steps[cut - 1] = np.hypot(*(line[cut] - (dx, dy) - line[cut - 1]))
    if steps.max() > STEP + 1.5:
        problems.append("%s: a step of its line of %.1f px" % (ID, steps.max()))
    marks = entry["checkpointIndexes"]
    if marks[-1] != 0 or any(b <= a for a, b in zip(marks[:-2], marks[1:-1])):
        problems.append("%s: its checkpoints' indexes not in lap order" % ID)
    sheet = entry["sheets"][0]
    if any(sheet["from"] - 3 <= m <= sheet["to"] for m in marks):
        problems.append("%s: a checkpoint on the wall's sheet" % ID)
    for k, (g, m) in enumerate(zip(entry["checkpoints"], marks)):
        if not _cross(line[m - 1], line[m], g[:2], g[2:]):
            problems.append("%s: checkpoint %d not crossed at its index" % (ID, k))
        # (its gate: the same line, longer)
        wide = np.array(entry["gates"][k], float)
        mid, way = wide[:2], wide[2:] - wide[:2]
        reach = float(np.hypot(*way))
        for end in (g[:2], g[2:]):
            off = abs(way[0] * (end[1] - mid[1]) - way[1] * (end[0] - mid[0])) / reach
            if off > 1.5 or reach < math.hypot(g[2] - g[0], g[3] - g[1]) - 1:
                problems.append("%s: gate %d does not hold its checkpoint" % (ID, k))
                break
        # (...through no other stretch of the line at its level)
        for i in range(1, n):
            if i != cut and abs(i - m) > 30 and n - abs(i - m) > 30 and \
                    abs(entry["heights"][i] - entry["levels"][k]) <= 40 and \
                    _cross(line[i - 1], line[i], wide[:2], wide[2:]):
                problems.append("%s: gate %d crossed again at the line's point %d"
                                % (ID, k, i))
                break
        if abs(entry["levels"][k] - entry["heights"][m]) > GATE_LEVELS:
            problems.append("%s: checkpoint %d's level %.0f px from its line's" % (
                ID, k, abs(entry["levels"][k] - entry["heights"][m])))
        # (no other stretch of the line through it at its level: the physics' points)
        for i in range(1, n):
            if i != cut and abs(i - m) > 30 and n - abs(i - m) > 30 and \
                    abs(entry["heights"][i] - entry["levels"][k]) <= 40 and \
                    _cross(line[i - 1], line[i], g[:2], g[2:]):
                problems.append("%s: checkpoint %d crossed again at the line's point "
                                "%d" % (ID, k, i))
                break
    info, heights, attrs, _, _ = load(base)
    if any(m[0] == "hairpin" for m in MARKS):
        k = [m[0] for m in MARKS].index("hairpin")
        x0, x1, y = HAIRPIN_GATE
        planks = next(d for d in info["decks"] if d["id"] == "gorge-raccourci")
        pl = np.asarray(planks["line"], float)
        on_planks = float(np.interp(y, pl[:, 1], pl[:, 2]))
        under = height_at(heights, info["cell"], float(pl[0, 0]), y)
        level = entry["levels"][k]
        if not (x0 < pl[0, 0] - planks["half"] and pl[0, 0] + planks["half"] < x1):
            problems.append("%s: the hairpin's checkpoint misses the planks" % ID)
        if abs(on_planks - level) > GATE_LEVELS or level - under < GATE_OVER:
            problems.append("%s: the hairpin's checkpoint at %.0f px, the planks at "
                            "%.0f, the ground under them at %.0f" % (
                                ID, level, on_planks, under))
    dome = [tuple(p) for p in np.array(entry["dome"]).reshape(-1, 2)]
    edges = np.array(dome + dome[:1], float)

    def to_dome(p):
        a, b = edges[:-1], edges[1:]
        d = b - a
        t = np.clip(((p[0] - a[:, 0]) * d[:, 0] + (p[1] - a[:, 1]) * d[:, 1]) /
                    np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
        return float(np.hypot(a[:, 0] + t * d[:, 0] - p[0],
                              a[:, 1] + t * d[:, 1] - p[1]).min())

    tight = [p for p in line[::4] if not inside(dome, p[0], p[1])
             or to_dome(p) < DOME_ROOM]
    if tight:
        problems.append("%s: %d points of its line out of its dome or against it" % (
            ID, len(tight)))
    for x, y in entry["grid"] + entry["boxes"]:
        if not inside(dome, x, y):
            problems.append("%s: a grid's place or an item box out of its dome" % ID)
            break
    if len(entry["boxes"]) != len(ROWS) * BOXES or \
            len(entry["boxLevels"]) != len(entry["boxes"]):
        problems.append("%s: %d item boxes" % (ID, len(entry["boxes"])))
    for (x, y), level in zip(entry["boxes"], entry["boxLevels"]):
        d = np.hypot(line[:, 0] - x, line[:, 1] - y)
        near = np.flatnonzero(d < SPACING * BOXES)
        if not any(abs(entry["heights"][i] - level) < 4 for i in near):
            problems.append("%s: an item box off its line at (%d, %d)" % (ID, x, y))
        if sheet["from"] - 20 <= int(np.argmin(d)) <= sheet["to"] + 4:
            problems.append("%s: an item box on the wall" % ID)
    off, length, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, a dome of %d sides" % (
            ID, n, length, total, off, len(marks), len(entry["boxes"]), len(dome))
    return problems, report


def view(base, out):
    """The line drawn over the track's axis (a look at the racing line)"""
    from PIL import Image, ImageDraw
    entry = race_data(base)
    r = racing_line(base)
    past = r["s"] > r["top"] + 1e-6
    real = r["xy"] + np.where(past[:, None], r["move"][None, :], 0.0)
    x0, y0, x1, y1 = entry["box"]
    scale = 0.75
    image = Image.new("RGB", (int((x1 - x0) * scale), int((y1 - y0) * scale)),
                      (24, 26, 30))
    draw = ImageDraw.Draw(image)

    def at(p):
        return ((p[0] - x0) * scale, (p[1] - y0) * scale)

    way = np.gradient(real, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    nrm = np.stack([-way[:, 1], way[:, 0]], 1)
    for side in (-1, 1):
        edge = real + side * nrm * r["half"][:, None]
        for a, b in zip(edge[:-1], edge[1:]):
            if np.hypot(*(b - a)) < 60:
                draw.line([at(a), at(b)], fill=(120, 120, 130))
    line = np.array(entry["line"]).reshape(-1, 2)
    for a, b in zip(line[:-1], line[1:]):
        if np.hypot(*(b - a)) < 60:
            draw.line([at(a), at(b)], fill=(255, 210, 60), width=2)
    for g in entry["checkpoints"]:
        draw.line([at(g[:2]), at(g[2:])], fill=(90, 220, 255), width=2)
    for x, y in entry["boxes"]:
        draw.rectangle([at((x - 3, y - 3)), at((x + 3, y + 3))], fill=(255, 90, 160))
    dome = np.array(entry["dome"]).reshape(-1, 2)
    draw.polygon([at(p) for p in dome], outline=(200, 80, 200))
    image.save(out)


def main():
    sys.path.insert(0, HERE)
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = args[0] if args and "--view" not in sys.argv else os.path.join(
        HERE, "..", "..", "src", "assets", "hub", "island1")
    if "--write" in sys.argv:
        write_site(base)
    problems, report = check(base)
    print(report)
    entry = race_data(base)
    print("checkpoints at the line's points %s, their levels %s" % (
        entry["checkpointIndexes"], entry["levels"]))
    for p in problems:
        print("  ! " + p)
    if "--view" in sys.argv:
        view(base, sys.argv[sys.argv.index("--view") + 1])


if __name__ == "__main__":
    main()
