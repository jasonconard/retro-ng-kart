"""
Le Camp des Montgolfières (2026-12-30), au bord du plateau du désert, au-dessus du bayou :
le sol seulement, SUR L'ÎLE DÉJÀ EXPORTÉE (docs/nuit/regles-carte.md).

- une prairie ronde et plate sur le plateau ;
- le chemin qui y descend du nord, et l'anneau des tremplins ;
- la lumière de la nuit (glow.png).

Ce qui s'y dresse est dessiné par le jeu : src/app/engine/hub/balloons/. Reparti de BASE
pour sa fenêtre seulement : le relancer ne cumule rien.

    .venv/bin/python tools/hub/balloons.py
    (puis far_terrain.py, horizon.py, painted_map.py)
"""

import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kermesse  # noqa: E402
import riviera  # noqa: E402
from riviera import OUT, base_dir, read, write  # noqa: E402
from stadium import smooth  # noqa: E402

#: L'île d'avant lui (feat/montgolfieres, le stade posé)
BASE = "309bf908"
CELL, WATER, WADE = 16, 0x10, 0x0c
#: y0, y1, x0, x1
WINDOW = (13376, 14736, 13616, 14656)
#: balloons-layout.ts : les mêmes nombres
MID, LEVEL, FLAT, EDGE = (14140, 14220), 73.0, 372.0, 470.0
RING = 262.0
TRAIL = [(14122, 13400), (14118, 13540), (14130, 13700), (14140, 13840), (14140, 13958)]
#: Une petite mare, comblée (x0, x1, y0, y1)
POND = (13824, 14016, 14096, 14304)


def at(degrees, r):
    a = math.radians(degrees)
    return MID[0] + r * math.cos(a), MID[1] + r * math.sin(a)


RINGS = [[tuple(round(v) for v in at(a + k * 15, RING)) for k in range(7)]
         for a in (0, 90, 180, 270)]


def lights():
    warm, pink = (255, 196, 120), (255, 150, 130)
    out = [(*at(a, 336), warm, .55, 4.6) for a in range(14, 360, 24)]
    out += [(*at(a, RING), warm, .35, 3.0) for a in range(0, 360, 20)]
    out += [(*MID, pink, .7, 11.0)]
    return out


def ground(info, layers):
    y0, y1, x0, x1 = WINDOW
    win = np.s_[y0 // CELL:y1 // CELL, x0 // CELL:x1 // CELL]
    Y, X = np.mgrid[win].astype(float) * CELL
    unit = info["heightUnit"]
    heights, flags, biomes, shore = layers
    d = np.hypot(X - MID[0], Y - MID[1])
    pond = (X >= POND[0]) & (X < POND[1]) & (Y >= POND[2]) & (Y < POND[3])
    flags[win] = np.where(pond, flags[win] & (0xFF ^ (WATER | WADE)), flags[win])
    shore[win] = np.where(pond, -127, shore[win])
    dry = flags[win] & WATER == 0
    assert dry[d < EDGE].all(), "de l'eau dans la prairie"
    was = heights[win] * unit
    k = 1 - smooth((d - FLAT) / (EDGE - FLAT))
    new = was + (LEVEL - was) * k
    heights[win] = np.where((d < EDGE) & dry, np.round(new / unit), heights[win])
    names = [one["id"] for one in info["biomes"]]
    wave = 16 * np.sin(X * .037) * np.cos(Y * .041) + 9 * np.sin(X * .08 + Y * .06)
    biomes[win] = np.where((d < FLAT + 24 + wave) & dry, names.index("meadow"), biomes[win])


def build(out=OUT):
    base = base_dir(BASE)
    was, was_layers, was_props = read(base)
    info, layers, props = read(out)
    y0, y1, x0, x1 = WINDOW
    win = np.s_[y0 // CELL:y1 // CELL, x0 // CELL:x1 // CELL]
    for layer, old in zip(layers, was_layers):
        layer[win] = old[win]
    ground(info, layers)

    def own(p):
        return x0 < p[1] < x1 and y0 < p[2] < y1

    def free(p):
        return (math.hypot(p[1] - MID[0], p[2] - MID[1]) > EDGE - 30
                and float(kermesse.off(TRAIL, p[1], p[2])) > 44)
    gone = 0
    for key in props:
        if any(own(p) for p in props[key]) or any(own(p) for p in was_props[key]):
            old = [p for p in was_props[key] if own(p)]
            stay = [p for p in old if free(p)]
            gone += len(old) - len(stay)
            props[key] = [p for p in props[key] if not own(p)] + stay
    lines = [kermesse.curve(t) for t in [TRAIL, *RINGS]]
    keys = ("roads", "roadHalves", "roadStyles", "roadSurfaces", "roadTown")
    mine = [k for k, road in enumerate(info["roads"]) if road not in lines]
    for key in keys:
        info[key] = [info[key][k] for k in mine]
    for line in lines:
        long = int(sum(math.dist(a, b) for a, b in zip(line, line[1:])))
        for key, value in zip(keys, (line, 14, "trail", [[0, 1.0], [long, 1.0]], [])):
            info[key].append(value)
    kermesse.lights = lights
    info["glow"] = was["glow"]
    kermesse.glow(info, base, out)
    write(info, layers, props, out)
    riviera.ZONE = (x0 // CELL, y0 // CELL, x1 // CELL, y1 // CELL)
    riviera.shore_image(base, out, layers)
    print("montgolfières : %d décors enlevés, %d chemins" % (gone, len(lines)))


if __name__ == "__main__":
    build(*sys.argv[1:2])
