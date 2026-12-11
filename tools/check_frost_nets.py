"""
Frost Peak's orange nets checked, on the race's map and on the island (frost_run.py:
`frostvault` 8 sections). (What stops the kart with nothing to see: check_frost_walls.py.)

In plan, the nets round the banks between its lacets (frost_peak_map.py ridge_nets)
against those banks' edge: each segment's angle to the edge's local tangent (degrees)
and its distance to the edge (px). Such a net is askew when one of its segments is
more than MAX_ANGLE off the edge (MAX_CORNER for the short ones round its corners) or
more than MAX_DIST away from it. The edge: the banks' mask's (build()'s `ridge`)
outlines, on their pixels' sides, their steps lightly smoothed; its tangent by the
segment's middle. Every net (the cliff's too): none of its points doubling back (a
turn over MAX_TURN from a segment to the next); the cliff's along the road (MAX_ANGLE
off the centreline's way at most).

Upright, every net's panels as the engine stands them (frost.ts net: from post to post
at its `feet`, the ground's height at its posts without): a panel's grade (its foot's
rise per px along it) over MAX_GRADE (steep), its lean's side flipping from a panel to
the next (both over MIN_LEAN: a zigzag), its grade changing by more than MAX_KINK from
one to the next (a twist in the line), its top under the ground (buried: more than
MAX_BURIED px, its netting hidden) or its foot over it (floating: more than MAX_FLOAT
px, the cliff's brink aside, its posts reaching down). On the island its sections'
grades (their hue's code), chained end to end: steep, flips and twists as the race's.

usage: .venv/bin/python tools/check_frost_nets.py [--island] [--plot out.png]
(exits 1 when a net is askew)
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import frost_peak_map as fpm

#: Degrees off the edge's tangent (a segment MIN_RUN px long at least: a straight run;
#: a shorter one round a corner or a bank's thin tip, MAX_CORNER), px off the edge:
#: beyond, askew
MAX_ANGLE = 15.0
MIN_RUN = 8.0
MAX_CORNER = 25.0
MAX_DIST = 3.0
#: px: the island's props stand on whole px (their centre half a px off at most each
#: way): its sections' distance to the edge allowed that much more
ISLAND_SLACK = 0.75
#: A net this close to a bank (px, all its points) is one of the banks' nets (not
#: the cliff's, along the road)
NEAR = 6.0
#: The edge's tangent at a point: from EDGE_SPAN points (px) before it to as many
#: after; its pixels' steps smoothed out along it (a blur, points)
EDGE_SPAN = 5
EDGE_SMOOTH = 2.0

#: Degrees a net turns at a post at most between two straight runs (MIN_RUN px each
#: at least: none doubling back; round a bank's corners and thin tips, its short
#: segments, it turns further)
MAX_TURN = 60.0
#: A panel's grade (rise per px along it): steep over MAX_GRADE (the race's walls'
#: slope: down a lacet's slope it may lean, regularly); its lean's side
#: flipping from one to the next both over MIN_LEAN; a twist over MAX_KINK from one to
#: the next
MAX_GRADE = 1.0
MIN_LEAN = 0.15
MAX_KINK = 0.4
#: px: a panel's top under the ground (its netting hidden), its foot over it (beyond
#: the netting's skirt, frost.ts NET_SKIRT, 2 px)
MAX_BURIED = 1.0
MAX_FLOAT = 3.0 + 2.0
#: A panel's top over its feet, its foot (frost.ts net)
NET_TOP = 5.0
NET_FOOT = 1.0

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets")
#: Frost Peak's square on the island (circuits.py: its spec's x0, y0)
ISLAND_ORIGIN = (15808, 5344)


def edge_field(ridge):
    """The banks' edges: their outlines (the middles of their pixels' sides facing
    out, frost_peak_map._outline), smoothed (the pixels' steps), each point's
    tangent (unit, over EDGE_SPAN points either side): (points, tangents, their tree)"""
    labels, n = ndimage.label(ridge)
    pts, tng = [], []
    for k in range(1, n + 1):
        loop = fpm._outline(ndimage.binary_fill_holes(labels == k))
        if loop is None:
            continue
        loop = ndimage.gaussian_filter1d(loop, EDGE_SMOOTH, axis=0, mode="wrap")
        t = np.roll(loop, -EDGE_SPAN, axis=0) - np.roll(loop, EDGE_SPAN, axis=0)
        pts.append(loop)
        tng.append(t / np.maximum(np.hypot(*t.T), 1e-9)[:, None])
    pts, tng = np.vstack(pts), np.vstack(tng)
    return pts, tng, cKDTree(pts)


def distance(field, pts):
    return field[2].query(np.atleast_2d(pts))[0]


def segment_faults(field, a, b, slack=0.0):
    """A segment's (a to b, px) angle to the edge beside it (degrees: the greatest
    to its tangent by the segment's quarters and middle: a segment cutting a corner
    off its tangents' either side; a short one round a corner, to the edge's chord
    between the points nearest its ends), its greatest distance to the edge (its ends and
    middle), whether it is askew (MAX_ANGLE, MAX_CORNER for a short one, MAX_DIST)"""
    pts, tng, tree = field
    a, b = np.asarray(a, float), np.asarray(b, float)
    u = b - a
    length = float(np.hypot(*u))
    u /= max(length, 1e-9)
    along = a + np.outer([0.25, 0.5, 0.75], b - a)
    t = tng[tree.query(along)[1]]
    chord = pts[tree.query(b)[1]] - pts[tree.query(a)[1]]
    if length < MIN_RUN and np.hypot(*chord) >= 1.5:
        # (a short piece round a corner or a thin bank's tip: to the edge's own way
        # over the stretch it spans, its tangent turning fast there)
        t = [chord / np.hypot(*chord)]
    angle = max(math.degrees(math.asin(min(1.0, abs(float(u[0] * q[1] - u[1] * q[0])))))
                for q in t)
    dist = float(distance(field, np.array([a, (a + b) / 2, b])).max())
    limit = MAX_ANGLE if length >= MIN_RUN else MAX_CORNER
    return angle, dist, angle > limit or dist > MAX_DIST + slack


def race_models():
    meta = json.load(open(os.path.join(ROOT, "json", "maps", "frost-peak.json")))
    return [m for m in meta["models"] if m["type"] == "frost-net"]


def race_nets():
    return [m["points"] for m in race_models()]


def engine_ground():
    """The race's ground as the engine reads it (its heightmap: grey level + 1/256 in
    green, every terrainCell px, bilinear)"""
    from PIL import Image
    meta = json.load(open(os.path.join(ROOT, "json", "maps", "frost-peak.json")))
    im = np.asarray(Image.open(os.path.join(ROOT, "img", "maps", "frost-peak-heights.png"))
                    .convert("RGB")).astype(np.float64)
    h = (im[..., 0] + im[..., 1] / 256 - 128) / 127 * meta.get("heightScale", 1)
    return fpm.engine_ground(h, meta.get("terrainCell", fpm.TERRAIN_CELL))


def turns(pts):
    """The net's turn at each of its inner posts between two straight runs (degrees;
    0 where either is shorter than MIN_RUN)"""
    d = np.diff(np.asarray(pts, float), axis=0)
    length = np.hypot(*d.T)
    d, length = d[length > 1e-6], length[length > 1e-6]
    a = np.arctan2(d[:, 1], d[:, 0])
    turn = np.degrees(np.abs((np.diff(a) + np.pi) % (2 * np.pi) - np.pi))
    return np.where((length[:-1] >= MIN_RUN) & (length[1:] >= MIN_RUN), turn, 0.0)


def track_angles(tr, pts):
    """Each segment's angle to the centreline's way beside it (degrees)"""
    xy = tr["xy"]
    tree = cKDTree(xy)
    pts = np.asarray(pts, float)
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        i = tree.query((a + b) / 2)[1]
        t = xy[(i + 3) % len(xy)] - xy[i - 3]
        u = b - a
        sin = abs(u[0] * t[1] - u[1] * t[0]) / max(np.hypot(*u) * np.hypot(*t), 1e-9)
        out.append(math.degrees(math.asin(min(1.0, sin))))
    return out


def lean_faults(grades, lengths):
    """A run of panels' grades' faults (their lengths, px): (steep, flips, twists; a
    twist between two straight runs, MIN_RUN px each at least: round a bank's tip, its
    short segments, the net cresting)"""
    g = np.asarray(grades, float)
    run = np.asarray(lengths, float) >= MIN_RUN
    steep = int((np.abs(g) > MAX_GRADE).sum())
    if len(g) < 2:
        return steep, 0, 0
    a, b = g[:-1], g[1:]
    flips = int(((np.sign(a) != np.sign(b)) & (np.abs(a) > MIN_LEAN)
                 & (np.abs(b) > MIN_LEAN)).sum())
    twists = int(((np.abs(b - a) > MAX_KINK) & run[:-1] & run[1:]).sum())
    return steep, flips, twists


def upright(models, ground, tr):
    """Every race net as the engine stands it: [(its first point, its faults by name,
    its panels)]; the cliff's (`brink`, or without feet nor bank: as before them)
    along the road too"""
    rows = []
    for m in models:
        pts = np.asarray(m["points"], float)
        g = ground(pts[:, 0], pts[:, 1])
        feet = np.asarray(m.get("feet", g), float)
        grades, lengths, buried, floating = [], [], 0, 0
        for k in range(len(pts) - 1):
            a, b = pts[k], pts[k + 1]
            length = float(np.hypot(*(b - a)))
            if length < 1e-6:
                continue
            grades.append((feet[k + 1] - feet[k]) / length)
            lengths.append(length)
            u = np.linspace(0, 1, max(2, int(length / 2) + 1))
            q = a + np.outer(u, b - a)
            under = ground(q[:, 0], q[:, 1])
            foot = feet[k] + (feet[k + 1] - feet[k]) * u
            buried += bool((under - (foot + NET_TOP)).max() > MAX_BURIED)
            if not m.get("brink"):
                floating += bool((foot + NET_FOOT - under).max() > MAX_FLOAT)
        steep, flips, twists = lean_faults(grades, lengths)
        faults = {"steep": steep, "flips": flips, "twists": twists, "buried": buried,
                  "floating": floating, "turns": int((turns(pts) > MAX_TURN).sum())}
        rows.append((pts[0], faults, len(pts) - 1))
    return rows


def along_road(models, field, tr):
    """The nets off the banks (the cliff's): [(first point, segments off the road's way)]"""
    out = []
    for m in models:
        pts = np.asarray(m["points"], float)
        if distance(field, pts).max() <= NEAR:
            continue
        out.append((pts[0], int((np.array(track_angles(tr, pts)) > MAX_ANGLE).sum())))
    return out


def island_chains(sections):
    """The island's net sections ((a, b, grade)) chained end to end: [[(grade,
    length)]]"""
    tree = cKDTree(np.array([s[0] for s in sections]))
    nxt, has_prev = {}, set()
    for i, (_a, b, _g) in enumerate(sections):
        for j in tree.query_ball_point(b, 1.5):
            if j != i and j not in has_prev:
                nxt[i] = j
                has_prev.add(j)
                break
    chains, seen = [], set()
    order = [i for i in range(len(sections)) if i not in has_prev] + list(range(len(sections)))
    for start in order:
        if start in seen:
            continue
        chain, i = [], start
        while i is not None and i not in seen:
            seen.add(i)
            a, b, grade = sections[i]
            chain.append((grade, float(np.hypot(*(b - a)))))
            i = nxt.get(i)
        chains.append(chain)
    return chains


def report_upright(name, rows):
    total = {}
    bad = 0
    for _p, f, _n in rows:
        for k, v in f.items():
            total[k] = total.get(k, 0) + v
        bad += any(f.values())
    print("%s upright: %d nets, %d panels, %d with a fault (%s)" % (
        name, len(rows), sum(r[2] for r in rows), bad,
        ", ".join("%s %d" % kv for kv in sorted(total.items()))))
    for p, f, _n in rows:
        if any(f.values()):
            print("  at (%d, %d): %s" % (p[0], p[1], ", ".join(
                "%s %d" % kv for kv in sorted(f.items()) if kv[1])))
    return bad


def island_sections():
    """The island's net sections ([(a, b)], race px)"""
    base = os.path.join(ROOT, "hub", "island1")
    info = json.load(open(os.path.join(base, "island.json")))
    vault = info["propTypes"].index("frostvault")
    out = []
    for name in sorted(os.listdir(base)):
        if not name.endswith(".props.json"):
            continue
        for p in json.load(open(os.path.join(base, name))):
            if p[0] != vault or p[5] % 32 != 8:
                continue
            r = math.radians(p[4])
            u = np.array([-math.sin(r), -math.cos(r)])
            half = 24 * p[3] / 100 / 2
            c = np.array([p[1] - ISLAND_ORIGIN[0], p[2] - ISLAND_ORIGIN[1]], float)
            # (its grade along its +y, a to b: its hue's code over the span 32)
            grade = (p[5] // 32 % 128 - 64) / 100
            out.append((c - u * half, c + u * half, grade))
    return out


def check(field, nets, slack=0.0):
    """[(net, its worst angle, its worst distance, askew)] for the banks' nets"""
    out = []
    for pts in nets:
        pts = np.asarray(pts, float)
        if distance(field, pts).max() > NEAR:
            continue
        faults = [segment_faults(field, a, b, slack) for a, b in zip(pts[:-1], pts[1:])]
        out.append((pts, max(f[0] for f in faults), max(f[1] for f in faults),
                    any(f[2] for f in faults)))
    return out


def report(name, rows):
    askew = [r for r in rows if r[3]]
    angles = [r[1] for r in rows]
    print("%s: %d nets, %d askew (worst %.1f deg, %.1f px)" % (
        name, len(rows), len(askew), max(angles, default=0),
        max((r[2] for r in rows), default=0)))
    for pts, ang, dist, _ in askew[:40]:
        print("  askew at (%d, %d): %.1f deg, %.1f px" % (pts[0][0], pts[0][1], ang, dist))
    return askew


def plot(t, rows, path):
    from PIL import Image, ImageDraw
    ridge = t["ridge"]
    img = np.full(ridge.shape + (3,), 236, np.uint8)
    img[t["d"] < t["edge"]] = (150, 150, 160)
    img[ridge] = (176, 196, 226)
    ys, xs = np.nonzero(ridge)
    x0, x1, y0, y1 = xs.min() - 30, xs.max() + 30, ys.min() - 30, ys.max() + 30
    k = 3
    im = Image.fromarray(img[y0:y1, x0:x1]).resize(((x1 - x0) * k, (y1 - y0) * k),
                                                   Image.NEAREST)
    dr = ImageDraw.Draw(im)
    for pts, _ang, _dist, bad in rows:
        q = [((x - x0) * k, (y - y0) * k) for x, y in pts]
        dr.line(q, fill=(220, 30, 30) if bad else (255, 122, 26), width=3)
        for p in q:
            dr.ellipse([p[0] - 2, p[1] - 2, p[0] + 2, p[1] + 2], fill=(40, 40, 50))
    im.save(path)


def main():
    t = fpm.build()
    field = edge_field(t["ridge"])
    askew = report("race", race_nets_rows := check(field, race_nets()))
    models = race_models()
    off = along_road(models, field, t["track"])
    print("race (off the banks): %d nets, %d segments off the road's way" % (
        len(off), sum(n for _p, n in off)))
    bad = sum(n > 0 for _p, n in off)
    bad += report_upright("race", upright(models, engine_ground(), t["track"]))
    if "--island" in sys.argv:
        sections = island_sections()
        rows = check(field, [[a, b] for a, b, _g in sections], ISLAND_SLACK)
        askew += report("island (sections)", rows)
        faults = [lean_faults(*zip(*c)) for c in island_chains(sections)]
        sums = [sum(f[k] for f in faults) for k in range(3)]
        print("island upright: %d nets (chained), %d sections, %d with a fault "
              "(flips %d, steep %d, twists %d)" % (
                  len(faults), len(sections), sum(any(f) for f in faults),
                  sums[1], sums[0], sums[2]))
        bad += sum(any(f) for f in faults)
    askew = askew + [None] * bad
    if "--plot" in sys.argv:
        plot(t, race_nets_rows, sys.argv[sys.argv.index("--plot") + 1])
    sys.exit(1 if askew else 0)


if __name__ == "__main__":
    main()
