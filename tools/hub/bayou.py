"""
Le Bayou aux lanternes (2026-12-30), dans les marais du sud : le sol seulement, SUR L'ÎLE
DÉJÀ EXPORTÉE (docs/nuit/regles-carte.md).

- une lagune ronde, un gué partout ; une île au milieu, une berge plate tout autour ;
- les chemins qui y mènent ; la lumière de la nuit (glow.png) ;
- la voie du bateau, jusqu'au lac du nord : plus un arbre dessus.

Ce qui s'y dresse est dessiné par le jeu : src/app/engine/hub/bayou/. Reparti de BASE pour
sa fenêtre seulement : le relancer ne cumule rien.

    .venv/bin/python tools/hub/bayou.py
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

#: L'île d'avant lui (feat/bayou, le camp des montgolfières posé)
BASE = "34b2d937"
CELL, WATER, ROAD, WADE = 16, 0x10, 0x20, 0x0c
#: y0, y1, x0, x1
WINDOW = (15904, 17024, 13344, 14272)
#: bayou-layout.ts : les mêmes nombres
MID, LEVEL, SURFACE = (13850, 16640), 20.0, 17.0
ISLE, BANK, RING, EDGE = 105.0, 225.0, 320.0, 364.0
TRAILS = [[(13378, 16640), (13430, 16646), (13480, 16640), (13536, 16640), (13604, 16640)],
          [(13850, 17003), (13852, 16980), (13850, 16955), (13850, 16935), (13850, 16886)]]
#: Le lac du nord et retour (bayou-ride.ts)
LAKE = [(13768, 16498), (13722, 16400), (13690, 16300), (13640, 16200), (13620, 16090),
        (13720, 16020), (13850, 15990), (13800, 16080), (13745, 16180), (13800, 16290),
        (13880, 16400), (13932, 16497)]


def at(degrees, r):
    a = math.radians(degrees)
    return MID[0] + r * math.cos(a), MID[1] + r * math.sin(a)


#: Le chemin de la course : entre l'eau et les palétuviers
TRACK = 246
RINGS = [[tuple(round(v) for v in at(a + k * 15, TRACK)) for k in range(7)]
         for a in (0, 90, 180, 270)]


def lights():
    warm, green = (255, 190, 110), (130, 255, 190)
    out = [(*at(a, 312), warm, .5, 3.6) for a in range(0, 360, 30)]
    out += [(*at(a, 214), warm, .6, 4.0) for a in (45, 135, 225, 315)]
    out += [(*at(a, 165), green, .35, 3.4) for a in range(15, 360, 45)]
    out += [(*at(a, 84), warm, .6, 4.2) for a in (45, 135, 225, 315)]
    return out + [(*MID, warm, .8, 6.0)]


def ground(info, layers):
    y0, y1, x0, x1 = WINDOW
    win = np.s_[y0 // CELL:y1 // CELL, x0 // CELL:x1 // CELL]
    Y, X = np.mgrid[win].astype(float) * CELL
    unit = info["heightUnit"]
    heights, flags, biomes, shore = layers
    d = np.hypot(X - MID[0], Y - MID[1])
    was = heights[win] * unit
    k = 1 - smooth((d - RING) / (EDGE - RING))
    wet = (d > ISLE) & (d < BANK)
    # (px jusqu'à la rive, > 0 dans l'eau)
    deep = np.minimum(d - ISLE, BANK - d)
    new = np.where(wet, SURFACE, was + (LEVEL - was) * k)
    heights[win] = np.where(d < EDGE, np.round(new / unit), heights[win])
    # (les petites mares d'avant, sur la berge : comblées ; la lagune : un gué partout)
    dry = flags[win] & (0xFF ^ (WATER | WADE))
    level = np.where(deep < 15, 3, np.where(deep < 28, 2, 1)) << 2
    flags[win] = np.where(wet, dry | WATER | level, np.where(d < EDGE, dry, flags[win]))
    # (les chemins roulent comme une route : le bit que lit le kart)
    lane = np.minimum.reduce([kermesse.off(line, X, Y) for line in [*TRAILS, *RINGS]])
    flags[win] = np.where((lane < 19) & (d < EDGE) & ~wet, flags[win] | ROAD, flags[win])
    v = np.clip(deep * 4, -127, 127)
    shore[win] = np.where(d < RING, np.where(wet, np.maximum(v, 4), np.minimum(v, -4)),
                          np.where(d < EDGE, -90, shore[win]))
    names = [one["id"] for one in info["biomes"]]
    biomes[win] = np.where(d < EDGE, names.index("swamp"), biomes[win])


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
        return (math.hypot(p[1] - MID[0], p[2] - MID[1]) > EDGE - 16
                and float(kermesse.off(LAKE, p[1], p[2])) > 34
                and all(float(kermesse.off(t, p[1], p[2])) > 40 for t in TRAILS))
    gone = 0
    for key in props:
        if any(own(p) for p in props[key]) or any(own(p) for p in was_props[key]):
            old = [p for p in was_props[key] if own(p)]
            stay = [p for p in old if free(p)]
            gone += len(old) - len(stay)
            props[key] = [p for p in props[key] if not own(p)] + stay
    lines = [kermesse.curve(t) for t in [*TRAILS, *RINGS]]
    keys = ("roads", "roadHalves", "roadStyles", "roadSurfaces", "roadTown")
    # (ses chemins d'avant : ceux de sa fenêtre que l'île de départ n'a pas)
    mine = [k for k, road in enumerate(info["roads"])
            if road in was["roads"] or
            not all(x0 - 32 < x < x1 + 32 and y0 - 32 < y < y1 + 32 for x, y in road)]
    for key in keys:
        info[key] = [info[key][k] for k in mine]
    for line in lines:
        long = int(sum(math.dist(a, b) for a, b in zip(line, line[1:])))
        for key, value in zip(keys, (line, 16, "trail", [[0, 1.0], [long, 1.0]], [])):
            info[key].append(value)
    kermesse.lights = lights
    info["glow"] = was["glow"]
    kermesse.glow(info, base, out)
    write(info, layers, props, out)
    riviera.ZONE = (x0 // CELL, y0 // CELL, x1 // CELL, y1 // CELL)
    riviera.shore_image(base, out, layers)
    unit = info["heightUnit"]
    print("bayou : %d décors enlevés ; la voie du bateau : %s" % (gone, [
        (x, y, round(float(layers[0][y // CELL, x // CELL] * unit), 1)) for x, y in LAKE]))


if __name__ == "__main__":
    build(*sys.argv[1:2])
