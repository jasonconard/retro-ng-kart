"""
Gorge rouage's sky (the player's step 3, part 1): a steampunk airship going slowly
round the canyon, high over its rims, its propellers turning: a landmark seen from the
gorge's floor, its plateaus and afar.

One piece: `gorgeworks` AIRSHIP (8192), its foot the centre of its loop, on the
machinery's terrace (FOOT), turn 0. The engine draws it in its own mesh
(hub-props.ts SPLIT_VARIANTS, LOOSE_VARIANTS: its model left out of the other pieces',
its sphere round the whole loop) and moves it round the loop in its vertex shader
(worksMaterial, GORGE_WORKS.airship: an ellipse round its foot, its nose along the
way, leaning into the turn, a lap in PERIOD s of the hub's clock): no work on the CPU
a frame. Its foot stops nothing (island.ts SOLID_VARIANTS 8192: 0); it is a landmark
(island1_map.py LANDMARK_VARIANTS), drawn afar beyond the props' range.

The clock on the machinery's tower (gorge_works.py TOWER, hub-props.ts worksClock:
four dials, their hands on the island's hour) is the tower's own model: nothing laid
here.

The loop (model units, mirrored from hub-props.ts GORGE_WORKS.airship; drawn at
SCALE % of the props' 1.5): half spans A (east) and B (north), height Z over the foot.
check() samples it: over the ground everywhere (no cliff, no mountain within the
airship's reach under it, CLEAR px under its gondola at least).

`python tools/hub/gorge_sky.py [island dir]` checks an exported island; `--write`
lays the airship on it without an export (2 s).
"""

import json
import math
import os
import sys

import numpy as np

from boost_pads import height_at

WORKS = "gorgeworks"
AIRSHIP = 8192
#: The loop's centre (map px: on the machinery's terrace, west of the gear block, off
#: every piece), the airship's turn and scale (%)
FOOT = (19784, 17656)
TURN = 0
SCALE = 150
#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: Mirrors hub-props.ts GORGE_WORKS.airship (model units, s)
A, B, Z, PERIOD = 392.0, 312.0, 166.0, 240.0
#: The airship's model (hub-props.ts worksAirship): half its length (its nose's tip
#: and its pusher's blades), half its span (its side propellers), its lowest point
#: (its gondola's rail) under its envelope's axis, its highest (its top fin)
HALF_LENGTH, HALF_SPAN, LOW, HIGH = 37.5, 14.2, -17.9, 13.2
#: Its gondola this far over the ground at least, under it and round it (px: within
#: the airship's half length round each point of the loop)
CLEAR = 60.0
#: The loop's points checked
SAMPLES = 360


def pieces(prop_types):
    """The airship: [[gorgeworks, x, y, scale, turn, AIRSHIP]]"""
    return [[prop_types.index(WORKS), FOOT[0], FOOT[1], SCALE, TURN, AIRSHIP]]


def loop(n=SAMPLES):
    """The loop's points (map px, as the shader: x east, y north, so the map's y goes
    down: -sin), its heading's way"""
    k = DRAWN * SCALE / 100
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return FOOT[0] + A * k * np.cos(t), FOOT[1] - B * k * np.sin(t)


def lay(props, prop_types):
    """The airship added to the props (nothing removed: it stands on nothing)"""
    if WORKS not in prop_types:
        return props
    print("gorge sky: the airship round (%d, %d), %d x %d px, %.0f px over its foot" % (
        FOOT[0], FOOT[1], 2 * A * DRAWN * SCALE / 100, 2 * B * DRAWN * SCALE / 100,
        Z * DRAWN * SCALE / 100))
    return props + pieces(prop_types)


def check(info, h, props):
    """An exported island's airship: (problems, report). Laid once at its foot; its
    gondola CLEAR px over the ground at least all round its loop (within its half
    length of each point)"""
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if WORKS not in types:
        return ["the gorge's sky: no %s among the island's prop types" % WORKS], report
    works = types.index(WORKS)
    ships = [p for p in props if p[0] == works and len(p) > 5 and p[5] == AIRSHIP]
    if [p[1:5] for p in ships] != [[FOOT[0], FOOT[1], SCALE, TURN]]:
        problems.append("the gorge's sky: %d airships on the island (one wanted at "
                        "(%d, %d))" % (len(ships), FOOT[0], FOOT[1]))
    k = DRAWN * SCALE / 100
    base = height_at(h, cell, *FOOT)
    low = base + (Z + LOW) * k
    xs, ys = loop()
    reach = HALF_LENGTH * k
    worst = (1e9, 0, 0)
    for x, y in zip(xs, ys):
        i0, i1 = int((x - reach) / cell), int((x + reach) / cell) + 1
        j0, j1 = int((y - reach) / cell), int((y + reach) / cell) + 1
        ground = float(np.asarray(h)[max(0, j0):j1 + 1, max(0, i0):i1 + 1].max())
        if low - ground < worst[0]:
            worst = (low - ground, x, y)
    if worst[0] < CLEAR:
        problems.append("the gorge's sky: the airship's gondola %.0f px over the "
                        "ground at (%d, %d) (%d wanted)" % (worst[0], worst[1], worst[2],
                                                            CLEAR))
    lap = math.pi * (3 * (A + B) - math.sqrt((3 * A + B) * (A + 3 * B))) * k
    report["sky"] = "the airship round (%d, %d): %d x %d px, its envelope %.0f px " \
        "high (%.0f over its foot), its gondola %.0f px over the ground at least " \
        "(at (%d, %d)); a lap %.0f px in %d s (%.0f px/s)" % (
            FOOT[0], FOOT[1], 2 * A * k, 2 * B * k, base + Z * k, Z * k, worst[0],
            worst[1], worst[2], lap, PERIOD, lap / PERIOD)
    return problems, report


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    from check_island import load
    argv = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    info, heights, attrs, _, props = load(base)
    if "--write" in sys.argv:
        # (the airship taken out and laid again in its region's props: no export)
        types = info["propTypes"]
        works = types.index(WORKS)
        size = info["region"] * info["cell"]
        rx, ry = FOOT[0] // size, FOOT[1] // size
        path = os.path.join(base, "r%d-%d.props.json" % (rx, ry))
        region = [p for p in json.load(open(path))
                  if not (p[0] == works and len(p) > 5 and p[5] == AIRSHIP)]
        region = lay(region, types)
        with open(path, "w") as f:
            json.dump(region, f, separators=(",", ":"))
        # (and among the landmarks)
        path = os.path.join(base, "landmarks.json")
        marks = [m for m in json.load(open(path))
                 if not (m[0] == works and m[5] == AIRSHIP)]
        j, i = int(round(FOOT[1] / info["cell"])), int(round(FOOT[0] / info["cell"]))
        p = pieces(types)[0]
        marks.append([*p, round(float(heights[j, i]), 1), int(_[j, i])])
        with open(path, "w") as f:
            json.dump(marks, f, separators=(",", ":"))
        info, heights, attrs, _, props = load(base)
        print("written: %s" % base)
    problems, report = check(info, heights, props)
    for line in report.values():
        print(line)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
