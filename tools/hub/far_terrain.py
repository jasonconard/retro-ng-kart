"""
The island seen from afar: a coarse copy of its relief (one point every STEP cells,
the highest point around it so the peaks keep their height), read from the region
files exported by island1_map.py --export. The hub draws it beyond the chunks, so
the mountains and the volcano show on the horizon.

usage: .venv/bin/python tools/hub/far_terrain.py [island dir]
  writes <island dir>/far.bin: Int32 cols, rows, step; Int16[cols*rows] heights
  (heightUnit, as the regions); Uint8[cols*rows] flags, then (island.json's "format" 2)
  Uint8[cols*rows] biomes, as the regions (format 1: the attribute bytes alone, the
  biome in their low 4 bits).
"""

import json
import os
import sys

import numpy as np

from circuits import CIRCUITS, map_size

STEP = 8


def flatten_towers(heights, cell):
    """A raised arena's tower (circuits.py `roof` with a `door`) left out of the far
    relief: its footprint at the ground round it (its body is a landmark, drawn afar
    in its own model: hub-props.ts roofSpireParts; the far relief keeps the highest
    point round each of its points, its deck would stand out as a wide sloping block)"""
    rows, cols = heights.shape
    for spec in CIRCUITS:
        roof = spec.get("roof")
        if not roof or not roof.get("door"):
            continue
        size = map_size(spec)
        cx, cy = (spec["x0"] + size / 2) / cell, (spec["y0"] + size / 2) / cell
        reach = (roof["edge"] + roof["fall"]) / cell + 1
        J, I = np.mgrid[0:rows, 0:cols]
        d = np.maximum(np.abs(I - cx), np.abs(J - cy))
        inside = d <= reach
        ring = (d > reach) & (d <= reach + 2)
        heights[inside] = int(np.median(heights[ring]))


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(__file__), "..", "..", "src", "assets", "hub", "island1")
    info = json.load(open(os.path.join(base, "island.json")))
    cols, rows, size = info["cols"], info["rows"], info["region"]
    side = size + 1
    v2 = info.get("format", 1) >= 2
    heights = np.zeros((rows, cols), dtype=np.int16)
    attrs = np.zeros((rows, cols), dtype=np.uint8)
    biomes = np.zeros((rows, cols), dtype=np.uint8)
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = open(os.path.join(base, "r%d-%d.bin" % (rx, ry)), "rb").read()
            h = np.frombuffer(raw[:side * side * 2], dtype="<i2").reshape(side, side)
            a = np.frombuffer(raw[side * side * 2:side * side * 3],
                              dtype=np.uint8).reshape(side, side)
            i0, j0 = rx * size, ry * size
            w = min(size, cols - i0)
            hh = min(size, rows - j0)
            heights[j0:j0 + hh, i0:i0 + w] = h[:hh, :w]
            attrs[j0:j0 + hh, i0:i0 + w] = a[:hh, :w]
            if v2:
                bs = np.frombuffer(raw[side * side * 3:side * side * 4],
                                   dtype=np.uint8).reshape(side, side)
                biomes[j0:j0 + hh, i0:i0 + w] = bs[:hh, :w]

    flatten_towers(heights, info["cell"])
    fi = list(range(0, cols, STEP)) + ([cols - 1] if (cols - 1) % STEP else [])
    fj = list(range(0, rows, STEP)) + ([rows - 1] if (rows - 1) % STEP else [])
    out_h = np.zeros((len(fj), len(fi)), dtype=np.int16)
    out_a = np.zeros((len(fj), len(fi)), dtype=np.uint8)
    out_b = np.zeros((len(fj), len(fi)), dtype=np.uint8)
    half = STEP // 2
    for b, j in enumerate(fj):
        for a, i in enumerate(fi):
            block = heights[max(0, j - half):j + half + 1, max(0, i - half):i + half + 1]
            attr = attrs[j, i]
            water = attr & 0x10
            # (water stays flat at its surface; land keeps its highest point around;
            # under a bridge's deck, the water beside it)
            if water and attr & 0x40:
                around = attrs[max(0, j - half):j + half + 1, max(0, i - half):i + half + 1]
                pure = (around & 0x50) == 0x10
                out_h[b, a] = block[pure].min() if pure.any() else heights[j, i]
            else:
                out_h[b, a] = heights[j, i] if water else max(int(block.max()), 0)
            out_a[b, a] = attr
            out_b[b, a] = biomes[j, i]
    header = np.array([len(fi), len(fj), STEP], dtype="<i4")
    with open(os.path.join(base, "far.bin"), "wb") as f:
        f.write(header.tobytes())
        f.write(out_h.astype("<i2").tobytes())
        f.write(out_a.tobytes())
        if v2:
            f.write(out_b.tobytes())
    print("far.bin: %d x %d points, %d bytes" % (
        len(fi), len(fj), 12 + out_h.size * (4 if v2 else 3)))


if __name__ == "__main__":
    main()
