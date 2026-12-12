"""
Gorge rouage, step 5: a test bench for the race to come (step 7), NOT a race of the
island: nothing here is written to races.json, no arch, no pad, no dome of its own.

It writes the lap of « Cité rouage » as laid (gorge_track.py `lap`, the wall's lane
with it: gorge_wall.py) in the shape of a race of the island (races.json's entries,
hub-race-data.ts HubRaceEntry), for the engine's tests and a trial in the game:

- `line`: the lap's centre line from the start line (gorge_track.py START) in the
  lap's way, a point every STEP px, WHERE THE PHYSICS HAS IT: up the wall it runs in
  the wall's sheet unfolded under the plateau, then goes on from the plateau;
- `seams`: [the first point past the wall's top, the kart's move there: dx, dy];
- `sheets`: the wall's stretch of the line ({from, to, h: its ground's height, seen:
  where its points are drawn, on the wall's face});
- `checkpoints` / `gates`: lines across the track every CHECK px or so, one in the
  middle of the wall's lane (across the lane only: its borders), one just past the
  wall's top, the last one the start line;
- `heights`: the height of the line's ground at each point (the decks' roadway, the
  tunnel's floor, the wall's sheet: a kart put back on the line is put on that
  ground, not on the island's under a deck);
- `grid`: the eight boxes painted behind the line; `clearance`: the track's half
  width less MARGIN px, OPEN px where a deck has no rail on a side (the lacets' two
  openings for step 6's shortcut: the karts keep to the middle there); `dome`, `box`:
  the circuit's square and a margin (a trial needs one); no item box, no music.

usage: .venv/bin/python tools/hub/gorge_bench.py [island dir]
       (writes src/app/engine/hub/race/testing/gorge-bench.json)
"""

import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "race", "testing",
                   "gorge-bench.json")
#: The line's step (px), the checkpoints' spacing (px), the clearance's margin (px),
#: a checkpoint's line past the track's edge (px), the dome's margin round the square
STEP = 6.0
CHECK = 520.0
MARGIN = 6.0
OPEN = 14.0
OPEN_NEAR = 40.0
PAST = 10.0
DOME = 48.0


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


def _resample(xy, half, z, step, last=True):
    s = _along(xy)
    n = max(2, int(round(s[-1] / step)))
    at = np.linspace(0, s[-1], n + 1)
    if not last:
        at = at[:-1]
    k = np.clip(np.searchsorted(s, at, side="right") - 1, 0, len(s) - 2)
    return (np.stack([np.interp(at, s, xy[:, 0]), np.interp(at, s, xy[:, 1])], 1),
            half[k + 1], at, np.interp(at, s, z))


def bench(base):
    from check_island import _features, load
    from decks import DECKS
    from gorge_track import (HALF, LAP, PIECES, SQUARE, START, grid_boxes, lap,
                             seam as wall_seam)
    from gorge_wall import EDGE_X, SHEET_Y, drawn, group_fold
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
    # From the start line round to the wall's top, then from the plateau round to it
    east = course["low-east"]
    k = int(np.argmin(np.hypot(east[:, 0] - START, east[:, 1] - 18327.0)))
    first = [(np.vstack([[START, 18327.0], east[k + 1:]]), halves["low-east"],
              np.concatenate([[level["low-east"][k]], level["low-east"][k + 1:]]))]
    names = LAP[LAP.index("low-east") + 1:] + LAP[:LAP.index("low-east")]
    cut = names.index("wall")
    first += [(course[n], halves[n], level[n]) for n in names[:cut + 1]]
    second = [(course[n], halves[n], level[n]) for n in names[cut + 1:]]
    second.append((np.vstack([east[:k + 1], [START, 18327.0]]), halves["low-east"],
                   np.concatenate([level["low-east"][:k + 1], [level["low-east"][k]]])))
    a_xy, a_half, a_level = _chain(first)
    b_xy, b_half, b_level = _chain(second)
    foot = float(_along(a_xy)[-1] - _along(course["wall"])[-1])
    a, a_h, a_s, a_z = _resample(a_xy, a_half, a_level, STEP)
    # (the loop's last point is its first)
    b, b_h, b_s, b_z = _resample(b_xy, b_half, b_level, STEP, last=False)
    move, _ = wall_seam(wall)
    assert np.hypot(*(a[-1] + move - b[0])) < 1.0, "the wall's top does not meet"
    # (the plateau's first point is the sheet's last, moved: once)
    b = b[1:]
    b_h, b_s, b_z = b_h[-len(b):], b_s[-len(b):], b_z[-len(b):]
    line = np.vstack([a, b])
    half = np.concatenate([a_h, b_h])
    z = np.concatenate([a_z, b_z])
    # (a deck's stretches without a rail on a side: the karts kept to its middle)
    room = half - MARGIN
    for deck in info.get("decks", []):
        points = np.asarray(deck["line"], float)[:, :2]
        for start, end, sides in deck.get("rails", []):
            if sides != 3:
                near = np.hypot(line[:, None, 0] - points[None, start:end + 1, 0],
                                line[:, None, 1] - points[None, start:end + 1, 1]).min(1)
                room[near < OPEN_NEAR] = OPEN
    count = len(line)
    cut_index = len(a)
    on_wall = np.flatnonzero(a_s >= foot - 1e-6)
    td = np.stack([a[on_wall][:, 1] - SHEET_Y[0], EDGE_X - a[on_wall][:, 0]], 1)
    seen = drawn(td, wall["rise"])[:, :2]

    def gate(i, extra=PAST):
        """The line across the track at the line's point i: [ax, ay, bx, by]"""
        p = line[i]
        q = line[i + 1] if i + 1 < count and i + 1 != cut_index else line[i - 1]
        way = (q - p) if i + 1 < count and i + 1 != cut_index else (p - q)
        way = way / np.hypot(*way)
        n = np.array([-way[1], way[0]]) * (half[i] + extra)
        return [round(float(v), 1) for v in (*(p - n), *(p + n))]

    # The checkpoints: along the first part, the wall's middle, past its top, along
    # the second part; the last one the start line
    marks = [int(np.argmin(np.abs(a_s - d))) for d in np.arange(CHECK, foot - 80, CHECK)]
    wall_mark = int(np.argmin(np.abs(a_s - (foot + a_s[-1]) / 2)))
    marks.append(wall_mark)
    top_mark = cut_index + 2
    marks.append(top_mark)
    marks += [cut_index + int(np.argmin(np.abs(b_s - d)))
              for d in np.arange(CHECK, b_s[-1] - 200, CHECK)]
    marks.append(0)
    gates = [gate(i, 0.0 if i == wall_mark else PAST) for i in marks]
    (_, _), boxes = grid_boxes()
    x0, y0, size = SQUARE
    box = [x0 - DOME, y0 - DOME, x0 + size + DOME, y0 + size + DOME]
    return {
        "id": "gorge-bench", "name": "Cité rouage (banc d'essai)", "bench": True,
        "start": {"x": START, "y": 18327.0, "direction": 270},
        "grid": [[round(float(x), 1), round(float(y), 1)] for x, y in boxes],
        "checkpoints": gates, "gates": gates,
        "line": [round(float(v), 1) for v in line.ravel()],
        "clearance": [round(float(v), 1) for v in room],
        "heights": [round(float(v), 1) for v in z],
        "checkpointIndexes": marks,
        "boxes": [], "music": None,
        "dome": [box[0], box[1], box[2], box[1], box[2], box[3], box[0], box[3]],
        "box": box,
        "seams": [[cut_index, round(float(move[0]), 2), round(float(move[1]), 2)]],
        "sheets": [{"from": int(on_wall[0]), "to": int(on_wall[-1]),
                    "h": float(wall["base"]),
                    "seen": [round(float(v), 1) for v in seen.ravel()]}],
    }


def main():
    sys.path.insert(0, HERE)
    base = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        HERE, "..", "..", "src", "assets", "hub", "island1")
    entry = bench(base)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(entry, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    steps = np.hypot(*np.diff(np.array(entry["line"]).reshape(-1, 2), axis=0).T)
    print("gorge bench: %d line points (%d on the wall), %d checkpoints, the seam at "
          "point %d (+%.1f px); steps %.1f..%.1f px but the seam's %.1f; %d KB" % (
              len(entry["line"]) // 2,
              entry["sheets"][0]["to"] - entry["sheets"][0]["from"] + 1,
              len(entry["checkpoints"]), entry["seams"][0][0], entry["seams"][0][1],
              steps.min(), np.sort(steps)[-2], steps.max(),
              os.path.getsize(OUT) // 1024))


if __name__ == "__main__":
    main()
