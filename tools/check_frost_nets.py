"""
Frost Peak's orange nets round the banks between its lacets (frost_peak_map.py
ridge_nets) checked against those banks' edge, on the race's map and on the island
(frost_run.py: `frostvault` 8 sections): each net's segment's angle to the edge's
local tangent (degrees) and its distance to the edge (px). A net is askew when one of
its segments is more than MAX_ANGLE off the edge (MAX_CORNER for the short ones round
its corners) or more than MAX_DIST away from it.

The edge: the banks' mask's (build()'s `ridge`) outlines, on their pixels' sides,
their steps lightly smoothed; its tangent by the segment's middle.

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


def race_nets():
    meta = json.load(open(os.path.join(ROOT, "json", "maps", "frost-peak.json")))
    return [m["points"] for m in meta["models"] if m["type"] == "frost-net"]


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
            out.append((c - u * half, c + u * half))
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
    if "--island" in sys.argv:
        rows = check(field, [[a, b] for a, b in island_sections()], ISLAND_SLACK)
        askew += report("island (sections)", rows)
    if "--plot" in sys.argv:
        plot(t, race_nets_rows, sys.argv[sys.argv.index("--plot") + 1])
    sys.exit(1 if askew else 0)


if __name__ == "__main__":
    main()
