"""
Checks that the island's random numbers are local: exports the island twice (into a
temporary directory, never src/assets), once as it is and once with empty squares
cut into it (HOLES: nothing placed in them, no stream through them, their ground
kept, as a new site would be), and compares the two outside the squares and a
margin:

- the woods' trees and woodland.py's variants (birches, autumn trees, dead trees,
  fallen trunks, stumps, saplings, giants): the same props, at the same places, the
  same scale, turn and variant;
- the streams (streams.py): only those touching a square (and its margin) may change,
  and those a changed one pushes in turn (a stream rerouted round a square crowding
  its neighbour, a source near one gone taking its place: a chain from the squares);
  every other stream the same (its source, mouth, line), the water and the ground
  outside the changed streams' banks the same.

Prints a report (and the other props that changed, for the record); exits 1 when
something changed outside.

usage: .venv/bin/python tools/hub/check_locality.py [--hole I,J,SIZE ...]
       [--margin CELLS] [--keep DIR]
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
from collections import Counter

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

#: The squares cut by default (cells: left, top, size): one in the forest's thickest
#: wood (many woodland variants) west of Valhalla, one across a stream's course in the
#: north-west
HOLES = [(630, 240, 30), (440, 225, 30)]
#: Cells round a square where a change is allowed (a fallen trunk's length, a
#: smoothed step, a stream's banks)
MARGIN = 12
#: Cells round a stream gone, come or moved where a change is allowed (its water,
#: banks, bed cleared, stones, reeds and pebbles)
STREAM_REACH = 10
#: A changed stream pushes another (gone, come or moved) whose line comes within this
#: many cells of its line or whose source within APART px of its source (streams.py's
#: STREAM_APART twice, its APART)
PUSH = 30
APART = 1800
#: The woods' props compared
WOOD_TYPES = ("woodland", "oak", "birch", "pine")

HERE = os.path.dirname(os.path.abspath(__file__))


def worker(out, holes):
    """One export (into `out`), its props, streams, water and heights dumped there"""
    sys.path.insert(0, HERE)
    import island1_map as m
    data = m.generate()
    fin, props = m.export(data, os.path.join(out, "island"), holes)
    with open(os.path.join(out, "props.json"), "w") as f:
        json.dump([[m.PROP_TYPES[p[0]]] + [int(v) for v in p[1:]] for p in props], f)
    with open(os.path.join(out, "streams.json"), "w") as f:
        json.dump(fin["streams"], f,
                  default=lambda o: o.tolist() if hasattr(o, "tolist") else float(o))
    np.savez_compressed(os.path.join(out, "ground.npz"), water=fin["water"], h=fin["h"])


def run(base, test, holes):
    """The two exports, side by side"""
    procs = [subprocess.Popen([sys.executable, os.path.abspath(__file__), "--worker", d] +
                              sum([["--hole", "%d,%d,%d" % h] for h in hs], []),
                              stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
             for d, hs in ((base, []), (test, holes))]
    for p in procs:
        if p.wait():
            sys.exit("check_locality: an export failed")


def load(d):
    with open(os.path.join(d, "props.json")) as f:
        props = json.load(f)
    with open(os.path.join(d, "streams.json")) as f:
        streams = json.load(f)
    g = np.load(os.path.join(d, "ground.npz"))
    return props, streams, g["water"], g["h"]


def _mark_line(mask, line, cell, reach):
    pts = np.round(np.array(line, float) / cell).astype(int)
    marks = np.zeros_like(mask)
    marks[np.clip(pts[:, 1], 0, mask.shape[0] - 1), np.clip(pts[:, 0], 0, mask.shape[1] - 1)] = True
    mask |= ndimage.binary_dilation(marks, iterations=reach)


def compare(base, test, holes, margin):
    cell = 16
    pa, sa, wa, ha = load(base)
    pb, sb, wb, hb = load(test)
    rows, cols = wa.shape
    hole = np.zeros((rows, cols), bool)
    for i0, j0, n in holes:
        hole[j0:j0 + n, i0:i0 + n] = True
    zone = ndimage.binary_dilation(hole, iterations=margin)
    failures = []

    # ---- The streams: those changed (gone, come or moved: a new mouth, a new line)
    # must be a chain from a square: touching it, or pushed by a changed one (its line
    # within PUSH cells of that one's, its source within APART px of that one's: the
    # room streams.py keeps between two)
    key = lambda s: (tuple(s["source"]), tuple(s["mouth"]), len(s["line"]))
    ka, kb = {key(s): s for s in sa}, {key(s): s for s in sb}
    gone = [ka[k] for k in ka if k not in kb]
    come = [kb[k] for k in kb if k not in ka]
    changed_streams = gone + come

    def touches(s):
        pts = np.round(np.array(s["line"], float) / cell).astype(int)
        return bool(zone[np.clip(pts[:, 1], 0, rows - 1),
                         np.clip(pts[:, 0], 0, cols - 1)].any())

    def pushes(s, t):
        a, b = np.array(s["line"], float), np.array(t["line"], float)
        return cKDTree(a).query(b)[0].min() < PUSH * cell or \
            np.hypot(*np.subtract(s["source"], t["source"])) < APART
    reached = [touches(s) for s in changed_streams]
    touching = sum(reached)
    grew = True
    while grew:
        grew = False
        for k, s in enumerate(changed_streams):
            if not reached[k] and any(reached[m] and pushes(changed_streams[m], s)
                                      for m in range(len(changed_streams))):
                reached[k] = grew = True
    for s, r in zip(changed_streams, reached):
        if not r:
            failures.append("stream from %s changed far from any square" % (s["source"],))
    changed = zone.copy()
    for s in changed_streams:
        _mark_line(changed, s["line"], cell, STREAM_REACH)
    out = ~changed
    water_diff = int((wa != wb)[out].sum())
    h_diff = np.abs(ha - hb)[out]
    if water_diff:
        failures.append("%d water points changed outside" % water_diff)
    if (h_diff > 0.01).any():
        failures.append("%d ground points changed outside (up to %.1f px)" % (
            int((h_diff > 0.01).sum()), float(h_diff.max())))

    # ---- The props outside the changed area
    def outside(props):
        c = Counter()
        for p in props:
            j = min(rows - 1, max(0, int(round(p[2] / cell))))
            i = min(cols - 1, max(0, int(round(p[1] / cell))))
            if not changed[j, i]:
                c[tuple(p)] += 1
        return c
    ca, cb = outside(pa), outside(pb)
    diff = (ca - cb) + (cb - ca)
    wood = sum(n for p, n in diff.items() if p[0] in WOOD_TYPES)
    if wood:
        failures.append("%d trees or woodland props changed outside" % wood)
    others = Counter(p[0] for p, n in diff.items() for _ in range(n)
                     if p[0] not in WOOD_TYPES)
    total_wood = sum(n for p, n in ca.items() if p[0] in WOOD_TYPES)

    print("check_locality: squares %s, margin %d cells" % (
        ", ".join("(%d, %d) %dx%d" % (i, j, n, n) for i, j, n in holes), margin))
    print("  streams: %d before, %d after, %d unchanged; changed: %d gone, %d come (%d "
          "touching a square, %d pushed by a changed one)" % (
              len(sa), len(sb), len(set(ka) & set(kb)), len(gone), len(come), touching,
              sum(reached) - touching))
    for s in gone:
        print("    gone: %s -> %s" % (tuple(s["source"]), tuple(s["mouth"])))
    for s in come:
        print("    come: %s -> %s" % (tuple(s["source"]), tuple(s["mouth"])))
    print("  outside the changed area (%.2f%% of the island): %d water points, %d "
          "ground points differ" % (100 * changed.mean(), water_diff,
                                    int((h_diff > 0.01).sum())))
    print("  woods: %d trees and woodland props compared outside, %d differ" % (
        total_wood, wood))
    print("  other props differing outside (for the record, not checked): %s" % (
        ", ".join("%s %d" % kv for kv in sorted(others.items())) or "none"))
    for f in failures:
        print("FAIL: " + f)
    print("OK" if not failures else "NOT LOCAL")
    return not failures


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--worker", metavar="DIR")
    parser.add_argument("--hole", action="append", default=None,
                        help="a square cut: I,J,SIZE cells (default: HOLES)")
    parser.add_argument("--margin", type=int, default=MARGIN)
    parser.add_argument("--keep", metavar="DIR", help="keep the exports there")
    args = parser.parse_args()
    holes = [tuple(int(v) for v in h.split(",")) for h in args.hole] \
        if args.hole else HOLES
    if args.worker:
        worker(args.worker, holes if args.hole else [])
        return
    root = args.keep or tempfile.mkdtemp(prefix="locality-")
    base, test = os.path.join(root, "base"), os.path.join(root, "holes")
    os.makedirs(base, exist_ok=True)
    os.makedirs(test, exist_ok=True)
    run(base, test, holes)
    ok = compare(base, test, holes, args.margin)
    print("  exports in %s" % root)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
