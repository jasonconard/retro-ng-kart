"""
Gorge rouage's test bench: the race « Cité rouage » (gorge_race.py: races.json's entry,
made from the island as exported) written beside the engine's tests, which run it
without the island's files (src/app/engine/hub/race/gorge-bench.spec.ts: the AI karts
round the whole lap and up the wall, the checkpoints by level, the shortcut, a fall).

The same entry as races.json's (check_island.py compares that one with the island);
run it again after an export that moved the track.

usage: .venv/bin/python tools/hub/gorge_bench.py [island dir]
       (writes src/app/engine/hub/race/testing/gorge-bench.json)
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "race", "testing",
                   "gorge-bench.json")


def main():
    sys.path.insert(0, HERE)
    from gorge_race import race_data
    base = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        HERE, "..", "..", "src", "assets", "hub", "island1")
    entry = race_data(base)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(entry, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    sheet = entry["sheets"][0]
    print("gorge bench: %d line points (%d on the wall), %d checkpoints, the seam at "
          "point %d (+%.1f px); %d KB" % (
              len(entry["line"]) // 2, sheet["to"] - sheet["from"] + 1,
              len(entry["checkpoints"]), entry["seams"][0][0], entry["seams"][0][1],
              os.path.getsize(OUT) // 1024))


if __name__ == "__main__":
    main()
