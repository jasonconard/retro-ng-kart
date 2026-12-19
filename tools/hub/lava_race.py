"""
Lava Works in the volcano, step 2 (docs/nuit/lava-works/plan-etape2.md, sub-tasks 9
and 10): the race « Lava Works » run on the island itself, in the crater, as Gorge
rouage's « Cité rouage » (gorge_race.py, whose way this module follows: its racing
line, its checkpoints by level, its falls). Its entry in races.json (circuit_races.py
`island_only`) is made from the lap as laid on the exported island (lava_track.py
`lap`: the ground's pieces, the decks as exported, the tunnel 3, the rings' jump's
flight; lava_tower.py: the furnace tower's wall, its lane where the physics has it,
the seam at its top, the roof's road). The id is the circuit's (`lava-works`: its
scores, cups and menus the same; its map apart stays the game's for the menu's races).

Its entry (hub-race-data.ts HubRaceEntry), beyond what every race has:

- `line`: a TRUE racing line (gorge_race.py racing_offsets, K1999), a point every
  STEP px, unrolled at the tower's seam (`seams`: [the first point past the wall's
  top, the kart's move there]; `sheets`: the wall's stretch, where it is drawn);
- `heights`: the height of the line's ground at each point (a deck's roadway, the
  tunnel's floor, the wall's sheet; in the jump's flight, straight from the lip to
  the landing: a kart there is in the air);
- `checkpoints`, `gates`, `levels`: each checkpoint's height. The track has many
  levels one over the other (the spiral's three floors, the landing over its lower
  ones): a line is driven through by a kart at its height only (models/checkpoint.ts),
  and hub-race.ts nearestIndex looks for a kart among the line's points between its
  last checkpoint and its next one, whatever their height: no two points of one such
  stretch one over the other (`check`: SPIRAL_MARKS, one every less than half a turn);
- `falls`: "checkpoint": a kart fallen (the ravine's bank under the landing, the
  floor under the lacets or the spiral; hub-race.ts `dropped`: more than DROP px
  under the line's ground there, off the road) is carried back to the last
  checkpoint it validated; the lava everywhere a fall at once (the island's lava is
  water without depth: the races' `isWater`);
- `boxes`, `boxLevels`: ROWS of BOXES item boxes on straight stretches, their height;
- `over`: the line's stretches passing over another one (the mini-map draws them over);
- `dome`: the lap's reach and DOME px (the wall's sheet in it);
- `dryLine`: the line's stretch along the twisted ribbons' low lane moved onto their
  right lane (`dry_line`): the AIs' while the rising lava covers the low lane or is
  about to (lava_track.py lava_rise, features.json; hub-race.ts). No checkpoint on
  either lane: a kart fallen in the risen lava is put back on the ribbons' entry.

Its random numbers: the island's SEED + 8030 (none drawn today: the line, its
checkpoints and its boxes are all computed).

usage: .venv/bin/python tools/hub/lava_race.py [island dir]   (prints the entry's
       numbers and its problems; `--view out.png`: the line drawn)
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from gorge_race import _along, _chain, _cross, _curvature, racing_offsets  # noqa: E402

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8030
SEED = 1987 + 8030
ID = "lava-works"
NAME = "Lava Works"
#: Its music: its map's (src/assets/json/maps/lava-works.json)
MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: The line's step (px); the racing line this far from the track's edge at least
#: (px); by a deck's open side (px from it: OPEN_NEAR) it keeps OPEN_BIAS px to the
#: railed side; a point's clearance: its distance to the edge less MARGIN px, OPEN px
#: by an open side
STEP = 6.0
EDGE = 26.0
#: In a bend (the axis bent more than 1 / BEND px, BEND_NEAR px either side) the line
#: goes no further than OUTSIDE px to the outer side of the axis, DECK_INSIDE px inside
#: it on a deck (its rails: the AI karts brake for 0.62 of the line's bend and run a
#: little wide, gorge_race.py)
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
DECK_INSIDE = 12.0
#: The tunnel's lane told TUBE_NEAR px before and past it (its own room: a kart comes
#: in straight)
TUBE_NEAR = 72.0
#: Dead on the axis from SEAM_NEAR px before the wall's top to SEAM_PAST px past it;
#: and from FLIGHT_NEAR px before the jump's lip to its landing (the jump straight)
SEAM_NEAR = 70.0
SEAM_PAST = 14.0
SEAM_LANE = 3.0
FLIGHT_NEAR = 160.0
OPEN_BIAS = 16.0
OPEN_LANE = 3.0
OPEN_NEAR = 48.0
OPEN = 14.0
MARGIN = 6.0
EASE = 1.5
#: A checkpoint's line past the track's edge (px); a wide one's (on open ground: its
#: gate drawn SEAL px further); the dome's margin (px)
PAST = 10.0
SEAL = 110.0
DOME = 240.0
#: The checkpoints, in lap order (the start line the last one, added): (leg, its share
#: along it) or ("foot",) / ("top",) (just before the wall's fold, just past its top);
#: `wide`: on open ground (the crater's floor), its gate sealed SEAL px past its ends
#: (the lacets' first bend; their middle; their head before the tunnel; the tunnel's
#: far mouth; the high deck's bend; the ramp's foot; none on the landing (a kart at
#: 200cc flies over most of it, more than 40 px over its level, and may land on the
#: spiral's top floor beyond it: such a flight missed a line there, the player's
#: word); the spiral, one every 1 / SPIRAL_MARKS of it, the first (its 1/14th, ~200
#: px in, the end of its top floor) beyond every flight's landing; the ribbons'
#: entry; the wall's foot and top; the
#: descent's middle; its foot). None on either lane of the twisted ribbons: a kart
#: takes the one it likes (the low one covered by the rising lava for a while: one
#: fallen in it put back on the ribbons' entry, dry)
SPIRAL_MARKS = 7
MARKS = [("lw-lacets", 0.18), ("lw-lacets", 0.5), ("lw-lacets", 0.85),
         ("lw-pont", 0.06), ("lw-pont", 0.45), ("lw-pont", 0.8)] + \
    [("lw-spirale", (k + 0.5) / SPIRAL_MARKS) for k in range(SPIRAL_MARKS)] + \
    [("lw-rubans-entree", 0.5, "wide"), ("foot",), ("top",),
     ("lw-grilles", 0.5), ("lw-grilles-bas", 0.5, "wide")]
#: The dry line (`dryLine`): the racing line's stretch along the low lane moved onto
#: the twisted right lane (its centre), eased from one to the other over the lanes'
#: first and last DRY_EASE px (side by side there, no wall between); the AIs' while
#: the lava covers the low lane or is about to (hub-race.ts)
DRY_EASE = 110.0
#: The wall's foot's checkpoint this far before the fold's edge, its top's this many
#: points past the seam
FOOT_BEFORE = 50.0
TOP_AFTER = 2
#: The item boxes' rows: (leg, its share along it): the straight past the start line,
#: the high deck's straight after the tunnel, the ribbons' entry off the spiral, the
#: descent's last straight; BOXES a row, SPACING px apart
ROWS = (("lw-tribunes", 0.82), ("lw-pont", 0.14), ("lw-rubans-entree", 0.3),
        ("lw-grilles", 0.85))
BOXES = 4
SPACING = 9.0
#: The mini-map's stretches over another (`over`): a point this far over another
#: point of the line (px) within this across (px)
OVER_RISE = 40.0
OVER_NEAR = 40.0


def _legs(base):
    """The lap as laid on the exported island, in its order: [(name, kind, xy, z,
    half)] (the ground's pieces on the island's heights; the decks as exported; the
    tunnel's floor; the jump's flight; the wall's lane in its sheet, at its foot's
    height; the roof's road), and the fold, the info"""
    from check_island import _features, height_at, load
    from lava_tower import group_parts, roof_line, WALL_FOLD
    from lava_track import FLIGHT, HALF, LANDING_Z, LAP, RAMP_TOP, TUNNEL, TUNNEL_Z, \
        pieces
    from tunnels import DRIVE_HALF
    info, heights, _, _, _ = load(base)
    cell = info["cell"]
    _, fold = group_parts(_features(base))
    assert fold is not None, "no tower's wall in features.json (export the island first)"
    by_piece = {p["id"]: p for p in pieces()}
    decks = {d["id"]: d for d in info.get("decks", [])}
    out = []
    for name, kind in LAP:
        if kind == "ground":
            full = by_piece[name]["xy"]
            xy = full[::8]
            if not np.allclose(xy[-1], full[-1]):
                xy = np.vstack([xy, full[-1]])
            z = np.array([height_at(heights, cell, x, y) for x, y in xy])
            out.append((name, kind, xy, z, by_piece[name]["half"]))
        elif kind == "deck":
            assert name in decks, "no deck %s on the island" % name
            line = np.asarray(decks[name]["line"], float)
            if out and np.hypot(*(line[0, :2] - out[-1][2][-1])) > \
                    np.hypot(*(line[-1, :2] - out[-1][2][-1])):
                line = line[::-1]
            out.append((name, kind, line[:, :2], line[:, 2], decks[name]["half"]))
        elif kind == "tunnel":
            out.append((name, kind, np.array(TUNNEL, float),
                        np.array([TUNNEL_Z, TUNNEL_Z]), DRIVE_HALF))
        elif kind == "flight":
            a, b = np.array(FLIGHT, float)
            t = np.linspace(0, 1, 9)[:, None]
            out.append((name, kind, a + (b - a) * t,
                        RAMP_TOP + (LANDING_Z - RAMP_TOP) * t[:, 0], HALF))
        elif kind == "wall":
            full, _ = WALL_FOLD.line(fold)
            xy = full[::4]
            if not np.allclose(xy[-1], full[-1]):
                xy = np.vstack([xy, full[-1]])
            out.append((name, kind, xy, np.full(len(xy), float(fold["base"])),
                        WALL_FOLD.half))
            roof, _, _ = roof_line(fold["rise"])
            part = roof[::4]
            if not np.allclose(part[-1], roof[-1]):
                part = np.vstack([part, roof[-1]])
            out.append(("roof", "roof", part,
                        np.array([height_at(heights, cell, x, y) for x, y in part]),
                        HALF))
    return out, fold, info


def _chained(parts):
    """Legs end to end (gorge_race.py _chain), and each one's first point's index"""
    starts, done, prev = [], 0, None
    for points, _, _ in parts:
        joined = prev is not None and np.hypot(*(np.asarray(points[0], float) -
                                                 prev)) < 1.5
        starts.append(done - 1 if joined else done)
        done += len(points) - (1 if joined else 0)
        prev = np.asarray(points[-1], float)
    xy, half, z = _chain(parts)
    return xy, half, z, starts


def axis(base):
    """The track's axis from the start line round the lap, UNROLLED at the tower's
    seam (the roof and on moved back by it, so that they go on from the sheet's end:
    the lap then ends a seam's move short of its start). A dict: `xy`, `half`, `z`,
    `s` (px along it), `legs` (each leg's name: its first and last px along it),
    `foot`, `top` (px along it: the wall's lane's ends), `move` (the seam's), `fold`,
    `info`, `start`, `flight` (the jump's lip and landing, px along it)"""
    from lava_tower import WALL_FOLD
    from lava_track import grid_boxes
    laid, fold, info = _legs(base)
    (sx, sy), _ = grid_boxes()
    names = [n for n, _, _, _, _ in laid]
    first_leg = laid[0]
    xy0 = first_leg[2]
    k = int(np.searchsorted(xy0[:, 0], sx))
    cut = names.index("wall")
    head = (np.vstack([[sx, sy], xy0[k:]]), first_leg[4],
            np.concatenate([[first_leg[3][k]], first_leg[3][k:]]))
    tail = (np.vstack([xy0[:k], [sx, sy]]), first_leg[4],
            np.concatenate([first_leg[3][:k], [first_leg[3][k - 1]]]))
    names_a = ["lw-tribunes"] + names[1:cut + 1]
    names_b = names[cut + 1:] + ["lw-tribunes-end"]
    a_parts = [head] + [(xy, h, z) for _, _, xy, z, h in laid[1:cut + 1]]
    b_parts = [(xy, h, z) for _, _, xy, z, h in laid[cut + 1:]] + [tail]
    a_xy, a_half, a_z, a_from = _chained(a_parts)
    b_xy, b_half, b_z, b_from = _chained(b_parts)
    _, move = WALL_FOLD.line(fold)
    move = np.array(move, float)
    assert np.hypot(*(a_xy[-1] + move - b_xy[0])) < 2.0, "the wall's top does not meet"
    xy = np.vstack([a_xy, (b_xy - move)[1:]])
    s = _along(xy)
    # (each leg's span along the axis: from its first point to the next one's)
    starts = list(zip(names_a, a_from)) + \
        [(name, len(a_xy) - 1 + k) for name, k in zip(names_b, b_from)]
    spans = {}
    for (name, k), nxt in zip(starts, starts[1:] + [(None, len(xy) - 1)]):
        spans[name] = (float(s[min(k, len(s) - 1)]), float(s[nxt[1]]))
    top = spans["wall"][1]
    foot = spans["wall"][0]
    return {"xy": xy, "half": np.concatenate([a_half, b_half[1:]]),
            "z": np.concatenate([a_z, b_z[1:]]), "s": s, "legs": spans,
            "foot": foot, "top": top, "move": move, "fold": fold, "info": info,
            "start": (sx, sy), "flight": spans["flight"]}


def _open_sides(info, xy, move, past):
    """The axis' points by a deck's stretch without a rail on a side: 0 none, 1 its
    left is open, 2 its right (gorge_race.py's, the lap unrolled at the seam)"""
    near = np.zeros(len(xy), int)
    real = xy + np.where(past[:, None], move[None, :], 0.0)
    for deck in info.get("decks", []):
        if not deck["id"].startswith("lw-"):
            continue
        points = np.asarray(deck["line"], float)[:, :2]
        for start, end, sides in deck.get("rails", []):
            if sides != 3:
                d = np.hypot(real[:, None, 0] - points[None, start:end + 1, 0],
                             real[:, None, 1] - points[None, start:end + 1, 1]).min(1)
                near[d < OPEN_NEAR] = 3 - sides
    return near


def racing_line(base):
    """The race's line, unrolled (see `axis`): a dict: `line` (a point every STEP px
    or so from the start line, the lap's end left out), `at` (each point's px along
    the track's axis), `off` (its offset across), `length`, and the axis' own"""
    ax = axis(base)
    total = ax["s"][-1]
    from gorge_race import SPACINGS
    n = int(round(total / STEP / SPACINGS[0])) * SPACINGS[0]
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
    # (the decks' rails: none on an open side; the jump: none, a straight)
    open_side = _open_sides(ax["info"], centre, ax["move"], past)
    limit = np.maximum(half - EDGE, OPEN_LANE)
    a0, a1 = ax["legs"]["tunnel"]
    tube = (at > a0 - TUBE_NEAR) & (at < a1 + TUBE_NEAR)
    limit = np.where(tube, max(OPEN_LANE, float(half[(at > a0) & (at < a1)].min()) - EDGE),
                     limit)
    limit = np.where((at > ax["top"] - SEAM_NEAR) & (at < ax["top"] + SEAM_PAST),
                     SEAM_LANE, limit)
    f0, f1 = ax["flight"]
    jump = (at > f0 - FLIGHT_NEAR) & (at < f1 + 20.0)
    limit = np.where(jump, SEAM_LANE, limit)
    open_side = np.where(jump, 0, open_side)
    low, high = -limit, limit.copy()
    span = 4

    def lap_at(index):
        return centre[index % n] + (index // n)[:, None] * shift[None, :]

    every = np.arange(n)
    bend = _curvature(lap_at(every - span), centre, lap_at(every + span))
    turn = np.where(np.abs(bend) > 1 / BEND, np.sign(bend), 0)
    reach = int(round(BEND_NEAR / (total / n)))
    for j in range(1, reach + 1):
        for moved in (np.roll(turn, j), np.roll(turn, -j)):
            turn = np.where((turn == 0) & (np.abs(bend) <= 1 / BEND), moved, turn)
    on_deck = np.zeros(n, bool)
    for name, (s0, s1) in ax["legs"].items():
        if name.startswith("lw-") and name not in (
                "lw-tribunes", "lw-tribunes-end", "lw-rubans-entree", "lw-rubans-basse",
                "lw-rubans-sortie", "lw-grilles-bas"):
            on_deck |= (at >= s0) & (at <= s1)
    out = np.where(on_deck, -DECK_INSIDE, OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    bias = np.where(open_side == 1, OPEN_BIAS, np.where(open_side == 2, -OPEN_BIAS, 0))
    low = np.where(open_side > 0, bias - OPEN_LANE, low)
    high = np.where(open_side > 0, bias + OPEN_LANE, high)
    # (never more room than the track's, whatever the bends ask)
    low, high = np.minimum(low, limit), np.maximum(high, -limit)
    low, high = np.maximum(low, -limit), np.minimum(high, limit)
    high = np.maximum(high, low)
    for _ in range(2):
        for j in range(1, 2 * n):
            i, h = j % n, (j - 1) % n
            high[i] = min(high[i], high[h] + EASE)
            low[i] = max(low[i], low[h] - EASE)
        for j in range(2 * n - 1, 0, -1):
            i, h = (j - 1) % n, j % n
            high[i] = min(high[i], high[h] + EASE)
            low[i] = max(low[i], low[h] - EASE)
    high = np.maximum(high, low)
    d = racing_offsets(centre, normal, low, high, shift)
    line = centre + d[:, None] * normal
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


def overs(line, z, sheet, near=OVER_NEAR, rise=OVER_RISE):
    """The line's stretches passing over another one (the mini-map's `over`): [from,
    to] its points' indexes (the wall's sheet left out: drawn where it is seen)"""
    from scipy.spatial import cKDTree
    tree = cKDTree(line)
    over = np.zeros(len(line), bool)
    for i, j in tree.query_pairs(near):
        if sheet[0] <= i <= sheet[1] or sheet[0] <= j <= sheet[1]:
            continue
        if abs(z[i] - z[j]) > rise:
            over[i if z[i] > z[j] else j] = True
    runs = []
    k = 0
    while k < len(line):
        if over[k]:
            e = k
            while e + 1 < len(line) and over[e + 1]:
                e += 1
            runs.append([k, e])
            k = e + 1
        else:
            k += 1
    return runs


_CACHE = {}


def race_data(base):
    """races.json's entry of the race (island px)"""
    key = tuple(os.path.getmtime(os.path.join(base, f))
                for f in ("island.json", "features.json"))
    if _CACHE.get("key") == (base, key):
        return json.loads(_CACHE["entry"])
    from circuit_races import _outline, _simplify, DOME_CELL, DOME_SIMPLIFY
    from lava_tower import WALL_FOLD
    from lava_track import GRID_FIRST, HALF, grid_boxes
    from scipy import ndimage
    r = racing_line(base)
    fold, move, info = r["fold"], r["move"], r["info"]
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
    z[sheet[0]:cut] = float(fold["base"])
    axis_xy = np.stack([np.interp(at, r["s"], r["xy"][:, 0]),
                        np.interp(at, r["s"], r["xy"][:, 1])], 1)
    axis_real = axis_xy + np.where(past[:, None], move[None, :], 0.0)
    open_side = _open_sides(info, axis_xy, move, past)
    room = np.where(open_side > 0, OPEN, half - np.abs(r["off"]) - MARGIN)
    t_, d_ = WALL_FOLD.frame(line[sheet[0]:cut, 0], line[sheet[0]:cut, 1])
    seen = WALL_FOLD.drawn(np.stack([t_, d_], 1), fold["rise"])[:, :2]

    def way_at(i):
        j, h = min(i + 1, count - 1), max(i - 1, 0)
        w = axis_xy[j] - axis_xy[h]
        return w / np.hypot(*w)

    def gate(i, past_=PAST):
        w = way_at(i)
        nrm = np.array([-w[1], w[0]]) * (half[i] + past_)
        mid = axis_real[i] + w * STEP / 2
        return [round(float(v), 1) for v in (*(mid - nrm), *(mid + nrm))]

    def index_past(g, after):
        a, b = g[:2], g[2:]
        for i in range(max(after, 1), count):
            if i == cut:
                continue
            if _cross(line[i - 1], line[i], a, b):
                return i
        raise AssertionError("the line misses a checkpoint: %s" % (g,))

    def at_leg(name, share):
        s0, s1 = r["legs"][name]
        return s0 + (s1 - s0) * share

    gates, sealed, marks, levels = [], [], [], []
    for mark in MARKS:
        after = marks[-1] if marks else 0
        if mark[0] == "top":
            i = cut + TOP_AFTER
        elif mark[0] == "foot":
            i = int(np.argmin(np.abs(at - (r["foot"] - FOOT_BEFORE))))
        else:
            i = int(np.argmin(np.abs(at - at_leg(mark[0], mark[1]))))
        g = gate(i)
        wide = gate(i, PAST + SEAL) if mark[-1] == "wide" else None
        # (the top's past the seam: the sheet under the roof crosses it too, lower)
        i = index_past(g, cut if mark[0] == "top" else after)
        gates.append(g)
        sealed.append(wide or g)
        marks.append(i)
        levels.append(round(float(z[i]), 1))
    sx, sy = r["start"]
    h0 = half[0] + PAST
    gates.append([sx, sy - h0, sx, sy + h0])
    sealed.append([sx, sy - h0 - SEAL, sx, sy + h0 + SEAL])
    marks.append(0)
    levels.append(round(float(z[0]), 1))

    boxes, box_levels = [], []
    for name, share in ROWS:
        i = int(np.argmin(np.abs(at - at_leg(name, share))))
        w = way_at(i)
        nrm = np.array([-w[1], w[0]])
        spacing = min(SPACING, 2 * max(0.0, room[i]) / (BOXES - 1))
        for b in range(BOXES):
            p = line[i] + nrm * (b - (BOXES - 1) / 2) * spacing
            boxes.append([round(float(p[0]), 1), round(float(p[1]), 1)])
            box_levels.append(round(float(z[i]), 1))

    # The dome: round the line where it is driven (the sheet under the roof too)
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
    _, places = grid_boxes()
    entry = {
        "id": ID, "name": NAME,
        # (the grid's front, the pole's place GRID_FIRST px behind the start line,
        # heading east: hub-race-data.ts direction 90)
        "start": {"x": sx - GRID_FIRST, "y": sy, "direction": 90},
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
        "over": overs(line, z, sheet),
        "seams": [[cut, round(float(move[0]), 2), round(float(move[1]), 2)]],
        "sheets": [{"from": sheet[0], "to": sheet[1], "h": float(fold["base"]),
                    "seen": [round(float(v), 1) for v in seen.ravel()]}],
    }
    entry["dryLine"] = dry_line(r, line, z)
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"], float(r["s"][-1]))
    return entry


def dry_line(r, line, z):
    """The dry line (`dryLine`): {from, to (the racing line's indexes along the low
    lane), line (x, y... its points from `from` to `to` on the right lane), heights}"""
    from lava_track import pieces
    s0, s1 = r["legs"]["lw-rubans-basse"]
    at = r["at"]
    idx = np.flatnonzero((at >= s0) & (at <= s1))
    a, b = int(idx[0]), int(idx[-1])
    right = next(p for p in pieces() if p["id"] == "lw-rubans-droite")
    f = (at[a:b + 1] - s0) / (s1 - s0)
    along = f * right["s"][-1]
    px = np.interp(along, right["s"], right["xy"][:, 0])
    py = np.interp(along, right["s"], right["xy"][:, 1])
    pz = np.interp(along, right["s"], right["z"])
    w = np.clip(np.minimum(along, right["s"][-1] - along) / DRY_EASE, 0, 1)
    w = w * w * (3 - 2 * w)
    xy = line[a:b + 1] + (np.stack([px, py], 1) - line[a:b + 1]) * w[:, None]
    hz = z[a:b + 1] + (pz - z[a:b + 1]) * w
    return {"from": a, "to": b,
            "line": [round(float(v), 1) for v in xy.ravel()],
            "heights": [round(float(v), 1) for v in hz]}


#: check: the line this far inside the dome at least (px); a checkpoint's level this
#: close to its line's (px: the engine's CHECKPOINT_LEVELS is 40); two points of the
#: line between two checkpoints this far apart in height at most where one is over
#: the other (px, within NEAR_LEVEL px across: hub-race.ts nearestIndex, height-blind)
DOME_ROOM = 40.0
GATE_LEVELS = 30.0
SEGMENT_RISE = 40.0
NEAR_LEVEL = 104.0


def check(base):
    """check_island.py's (through circuit_races.py `check`): the entry as written
    (races.json) is the one made today, and it holds together: (problems, report)"""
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
    z = np.array(entry["heights"])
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
        wide = np.array(entry["gates"][k], float)
        for i in range(1, n):
            if i != cut and abs(i - m) > 30 and n - abs(i - m) > 30 and \
                    abs(z[i] - entry["levels"][k]) <= 40 and \
                    _cross(line[i - 1], line[i], wide[:2], wide[2:]):
                problems.append("%s: gate %d crossed again at the line's point %d"
                                % (ID, k, i))
                break
        if abs(entry["levels"][k] - z[m]) > GATE_LEVELS:
            problems.append("%s: checkpoint %d's level %.0f px from its line's" % (
                ID, k, abs(entry["levels"][k] - z[m])))
    # (between two checkpoints, no point of the line over another one: a kart is
    # looked for among them whatever its height)
    from scipy.spatial import cKDTree
    bounds = [0] + sorted(marks[:-1]) + [n]
    worst = 0.0
    for a, b in zip(bounds[:-1], bounds[1:]):
        pts = line[a:b]
        if len(pts) < 2:
            continue
        for i, j in cKDTree(pts).query_pairs(NEAR_LEVEL):
            # (two passes, not two neighbours along the line: a ramp, the flight)
            if abs(i - j) * STEP < 3 * NEAR_LEVEL:
                continue
            rise = abs(z[a + i] - z[a + j])
            worst = max(worst, rise)
            if rise > SEGMENT_RISE:
                problems.append("%s: between checkpoints, the line at (%d, %d) %.0f px "
                                "over itself" % (ID, *pts[i], rise))
                break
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
        if not any(abs(z[i] - level) < 4 for i in near):
            problems.append("%s: an item box off its line at (%d, %d)" % (ID, x, y))
    # The dry line: on the right lane where the lanes are apart, its ends the line's
    from lava_track import LANE_HALF, PART, pieces
    dry = entry["dryLine"]
    pts = np.array(dry["line"]).reshape(-1, 2)
    right = next(p for p in pieces() if p["id"] == "lw-rubans-droite")
    d, k = cKDTree(right["xy"]).query(pts)
    parted = (right["s"][k] > PART) & (right["s"][k] < right["s"][-1] - PART)
    if len(pts) != dry["to"] - dry["from"] + 1 or len(dry["heights"]) != len(pts):
        problems.append("%s: its dry line's points do not fit its stretch" % ID)
    elif d[parted].max() > LANE_HALF - EDGE or \
            np.hypot(*(pts[0] - line[dry["from"]])) > 0.5 or \
            np.hypot(*(pts[-1] - line[dry["to"]])) > 0.5:
        problems.append("%s: its dry line %.0f px off the right lane's centre" % (
            ID, d[parted].max()))
    off, length, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints (%d in the spiral), %d item boxes, %d stretches over another, " \
        "a dome of %d sides; between two checkpoints the line %.0f px over itself " \
        "at most; a dry line of %d points on the right lane (%.0f px off its centre " \
        "at most where the lanes are apart)" % (
            ID, n, length, total, off, len(marks), SPIRAL_MARKS, len(entry["boxes"]),
            len(entry["over"]), len(dome), worst, len(pts), d[parted].max())
    return problems, report


def view(base, out):
    """The line drawn over the track's axis (its checkpoints, boxes, dome, the
    stretches over another in white)"""
    from PIL import Image, ImageDraw
    entry = race_data(base)
    r = racing_line(base)
    past = r["s"] > r["top"] + 1e-6
    real = r["xy"] + np.where(past[:, None], r["move"][None, :], 0.0)
    x0, y0, x1, y1 = entry["box"]
    scale = 0.5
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
    over = np.zeros(len(line), bool)
    for a, b in entry["over"]:
        over[a:b + 1] = True
    for k, (a, b) in enumerate(zip(line[:-1], line[1:])):
        if np.hypot(*(b - a)) < 60:
            draw.line([at(a), at(b)], fill=(255, 255, 255) if over[k] else
                      (255, 210, 60), width=2)
    for g in entry["checkpoints"]:
        draw.line([at(g[:2]), at(g[2:])], fill=(90, 220, 255), width=2)
    for x, y in entry["boxes"]:
        draw.rectangle([at((x - 3, y - 3)), at((x + 3, y + 3))], fill=(255, 90, 160))
    dome = np.array(entry["dome"]).reshape(-1, 2)
    draw.polygon([at(p) for p in dome], outline=(200, 80, 200))
    image.save(out)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    view_out = None
    if "--view" in sys.argv:
        view_out = sys.argv[sys.argv.index("--view") + 1]
        args = [a for a in args if a != view_out]
    base = args[0] if args else os.path.join(HERE, "..", "..", "src", "assets", "hub",
                                             "island1")
    problems, report = check(base)
    print(report)
    entry = race_data(base)
    print("checkpoints at the line's points %s, their levels %s" % (
        entry["checkpointIndexes"], entry["levels"]))
    for p in problems:
        print("  ! " + p)
    if view_out:
        view(base, view_out)


if __name__ == "__main__":
    main()
