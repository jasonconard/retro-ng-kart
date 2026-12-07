"""
Neon Harbour's security fence: its circuit, laid into the island on the west coast
(circuits.py, `harbour`), closed off like an industrial port by a chain-link fence
topped with barbed wire (`harbourfence`: one model, a section 16 model units long
along x, its barbed arms leaning out, -y; a solid the kart stops on, island.ts
SOLID_PROPS), with a single way in: where its spur road from the river's west bank
comes into the square (island1_map.py HARBOUR_EDGE, HARBOUR_STUB).

The fence runs round the circuit's square INSET px inside its sides: along its north
side from the sea, down its east side, along its south side to the canal. It is laid
on the dry ground only: on the sea's side (its west side, the canal along its south
side) it stops at the quay's edge, the water closing the way (a kart falling in is
fished out on the last dry ground). Where the line comes within ROAD_CLEAR px of a
road (its flags: the spur road, the circuit's own track) it is left open: the
entrance. Each straight run of dry, open line is cut into sections of equal length,
about SECTION_PX each (their scale stretching the model to fit), turned along it,
their arms out of the square.

Nothing moves outside the square's sides (the fence is inside them); the plants and
small things within CLEAR px of a section removed (none are expected: the circuit's
ground is bare). island1_map.py's export calls it last, after Retro City's park: every
other site, road, trail and prop stays where it was. SEED + 2063 is its random offset
(none drawn: the fence is regular).
"""

import math

import numpy as np
from scipy import ndimage

#: px inside the circuit square's sides
INSET = 12
#: A section's length (px): the model's 16 units at 100 % (HUB_PROP_SCALE 1.5)
SECTION_PX = 24
#: px from a road's flagged points: the line left open (the entrance)
ROAD_CLEAR = 10
#: The line's samples (px); a run shorter than this is not laid (px)
STEP = 2
MIN_RUN = 8
#: px round a section's line: the plants and small things removed
CLEAR = 6
CLEARED = {"oak", "birch", "bush", "grass", "flowers", "rock", "boulder", "pebbles",
           "deadwood", "log", "mushroom", "butterflies", "crabs", "reeds", "palm",
           "fern", "pine"}


def _segment_dist(px, py, ax, ay, bx, by):
    """The distance (px) from points (px, py) to the segment a-b"""
    dx, dy = bx - ax, by - ay
    t = np.clip(((px - ax) * dx + (py - ay) * dy) / max(1e-9, dx * dx + dy * dy), 0, 1)
    return np.hypot(px - ax - t * dx, py - ay - t * dy)


def fence_harbour(fin, props, prop_types, cell, square, trails, scale_k, seed):
    """Neon Harbour's fence round its circuit's square (`square`: x0, y0, x1, y1 px,
    its sides). `trails`: px polylines (checked, never crossed); `scale_k`: the props
    drawn this much bigger; `seed`: unused (the fence is regular). Returns the props
    (the plants under its sections removed, its sections added)"""
    del seed
    rows, cols = fin["h"].shape
    x0, y0, x1, y1 = [float(v) for v in square]
    t_fence = prop_types.index("harbourfence")
    wet = fin["water"] | fin["lava"] | fin["bridge"]
    # (the roads' distance (px) in the square's window: the line left open near one)
    j0, j1 = max(0, int(y0 // cell) - 4), min(rows, int(y1 // cell) + 5)
    i0, i1 = max(0, int(x0 // cell) - 4), min(cols, int(x1 // cell) + 5)
    road_px = ndimage.distance_transform_edt(~fin["road"][j0:j1, i0:i1]) * cell

    def at(x, y):
        return min(rows - 1, max(0, int(round(y / cell)))), \
            min(cols - 1, max(0, int(round(x / cell))))

    def state(x, y):
        """'w' wet, 'r' by a road, '.' open"""
        j, i = at(x, y)
        if wet[j, i]:
            return "w"
        if road_px[j - j0, i - i0] - cell / 2 <= ROAD_CLEAR:
            return "r"
        return "."

    # The line: the north side from the west (the sea), the east side, the south side
    # back west (the canal)
    W, E, N, S = x0 + INSET, x1 - INSET, y0 + INSET, y1 - INSET
    legs = [((W, N), (E, N)), ((E, N), (E, S)), ((E, S), (W, S))]
    centre = ((x0 + x1) / 2, (y0 + y1) / 2)
    out, runs, gaps, wet_ends = [], [], [], 0
    for (ax, ay), (bx, by) in legs:
        length = math.hypot(bx - ax, by - ay)
        n = int(length // STEP)
        ts = np.linspace(0, 1, n + 1)
        marks = [state(ax + (bx - ax) * t, ay + (by - ay) * t) for t in ts]
        k = 0
        while k <= n:
            if marks[k] != ".":
                # (a stretch by a road: an opening, its middle reported)
                if marks[k] == "r":
                    m = k
                    while m <= n and marks[m] == "r":
                        m += 1
                    tm = (ts[k] + ts[m - 1]) / 2
                    gaps.append((ax + (bx - ax) * tm, ay + (by - ay) * tm,
                                 (ts[m - 1] - ts[k]) * length))
                    k = m
                else:
                    k += 1
                continue
            m = k
            while m <= n and marks[m] == ".":
                m += 1
            ta, tb = ts[k], ts[m - 1]
            # (a run's end at the water: on to the last dry sample's half step)
            if k > 0 and marks[k - 1] == "w":
                ta = max(0.0, ta - STEP / 2 / length)
                wet_ends += 1
            if m <= n and marks[m] == "w":
                tb = min(1.0, tb + STEP / 2 / length)
                wet_ends += 1
            runs.append(((ax + (bx - ax) * ta, ay + (by - ay) * ta),
                         (ax + (bx - ax) * tb, ay + (by - ay) * tb)))
            k = m
    sections = []
    for (ax, ay), (bx, by) in runs:
        length = math.hypot(bx - ax, by - ay)
        if length < MIN_RUN:
            continue
        n = max(1, int(round(length / SECTION_PX)))
        for k in range(n):
            sa = (ax + (bx - ax) * k / n, ay + (by - ay) * k / n)
            sb = (ax + (bx - ax) * (k + 1) / n, ay + (by - ay) * (k + 1) / n)
            dx, dy = sb[0] - sa[0], sb[1] - sa[1]
            mx, my = (sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2
            # (its arms, the model's -y: map (-dy, dx) along a-b; turned out of the
            # square)
            if -dy * (mx - centre[0]) + dx * (my - centre[1]) < 0:
                sa, sb, dx, dy = sb, sa, -dx, -dy
            rot = math.degrees(math.atan2(-dy, dx)) % 360
            scale = 100 / scale_k * (length / n) / 16
            sections.append((sa, sb))
            out.append([t_fence, int(round(mx)), int(round(my)), int(round(scale)),
                        int(round(rot)) % 360])
    # The plants and small things under the sections removed
    xs = np.array([p[1] for p in props], float)
    ys = np.array([p[2] for p in props], float)
    near = np.zeros(len(props), bool)
    for (ax, ay), (bx, by) in sections:
        near |= _segment_dist(xs, ys, ax, ay, bx, by) <= CLEAR
    removed = [k for k in np.flatnonzero(near) if prop_types[props[k][0]] in CLEARED]
    left = [prop_types[props[k][0]] for k in np.flatnonzero(near)
            if prop_types[props[k][0]] not in CLEARED]
    gone = set(removed)
    props = [p for k, p in enumerate(props) if k not in gone]
    # (the trails: none crosses the line)
    crossed = 0
    for trail in trails:
        pts = np.asarray(trail, float)
        for (ax, ay), (bx, by) in sections:
            if (_segment_dist(pts[:, 0], pts[:, 1], ax, ay, bx, by) <= 16).any():
                crossed += 1
                break
    print("harbour fence: %d sections in %d runs (%d px), %d ends at the water, "
          "openings %s, %d plants removed%s%s" % (
              len(out), len(runs),
              int(sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in sections)),
              wet_ends,
              ", ".join("(%d, %d) %d px" % (round(x), round(y), round(w))
                        for x, y, w in gaps) or "none",
              len(removed),
              ", other props by it: %s" % ", ".join(left) if left else "",
              ", %d trails crossed" % crossed if crossed else ""))
    return props + out
