"""
Le Stade de la Casse (2026-12-30), dans la prairie à l'est de Retro City : le sol
seulement, SUR L'ÎLE DÉJÀ EXPORTÉE (l'export complet est interdit : docs/nuit/regles-carte.md).
Le plan : docs/nuit/stade/plan.png.

- la piste de terre : une cuvette, quatre bosses, son bord relevé ;
- le talus des gradins, percé de deux portes (au nord l'entrée, à l'est la dépanneuse) ;
- la casse de voitures, à l'est, et les deux chemins ;
- la bataille (arenas.json) : départs, caisses, flaques de boue, chemins des adversaires ;
- la lumière de la nuit (glow.png).

Ce qui s'y dresse est dessiné par le jeu : src/app/engine/hub/stadium/. Reparti de BASE
pour sa fenêtre seulement : le relancer ne cumule rien.

    .venv/bin/python tools/hub/stadium.py
    (puis far_terrain.py, horizon.py, painted_map.py)
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kermesse  # noqa: E402
from riviera import OUT, base_dir, read, write  # noqa: E402

#: L'île d'avant lui (feat/aeroport)
BASE = "bc85f5c7"
CELL = 16
WATER = 0x10
#: y0, y1, x0, x1
WINDOW = (9408, 10784, 5328, 6960)
#: stadium-layout.ts : les mêmes nombres
MID, LEVEL = (5870, 10150), 60.0
#: Le mur de pneus, le dos des gradins, le bas du talus
WALL, BACK, FOOT = 306.0, 440.0, 520.0
BANK, BANK_FROM = 14.0, 236.0
#: La cuvette ; les bosses (angle, rayon) à MOUND_AT du milieu
DIP, DIP_R = 9.0, 92.0
MOUNDS, MOUND_AT, MOUND_R, MOUND_H = (45, 135, 225, 315), 172.0, 54.0, 14.0
#: Les flaques : (angle, distance du milieu, rayon) ; la carte : 0 à l'est, 90 au sud
MUD = [(0, 176, 27), (90, 168, 30), (180, 180, 28), (270, 172, 26), (68, 46, 22)]
#: Les portes : une demi-largeur à plat, puis le talus
GATE, GATE_EASE = 34.0, 40.0
YARD = (6560, 9990, 6840, 10330)
TRAILS = [[(5894, 9398), (5886, 9520), (5870, 9660), (5870, 9846)],
          [(6176, 10150), (6330, 10150), (6440, 10150), (6590, 10160)],
          [(6690, 10010), (6680, 9860), (6540, 9760), (6462, 9640)]]
SITE = {"id": "stadium-arena", "name": "Stade de la Casse", "kind": "arena",
        "x": 5870, "y": 9780, "h": LEVEL,
        # (hors des panneaux : ils comptent les lieux dans l'ordre)
        "unsigned": True, "ownArch": True}
DOME = 303.0


def at(degrees, r):
    a = math.radians(degrees)
    return MID[0] + r * math.cos(a), MID[1] + r * math.sin(a)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def gates(x, y):
    """Dans une porte (1), sur le talus (0)"""
    dx, dy = x - MID[0], y - MID[1]
    north = np.where(dy < 0, np.abs(dx), 1e6)
    east = np.where(dx > 0, np.abs(dy), 1e6)
    return 1 - smooth((np.minimum(north, east) - GATE) / GATE_EASE)


def floor(x, y):
    """La hauteur voulue, du milieu au bas du talus (px)"""
    d = np.hypot(x - MID[0], y - MID[1])
    h = LEVEL - DIP * (1 - smooth(d / DIP_R))
    for a in MOUNDS:
        cx, cy = at(a, MOUND_AT)
        h = h + MOUND_H * (1 - smooth(np.hypot(x - cx, y - cy) / MOUND_R))
    bank = smooth((d - BANK_FROM) / (WALL - 8 - BANK_FROM)) * (1 - gates(x, y))
    return h + BANK * bank


def ground(info, layers):
    y0, y1, x0, x1 = WINDOW
    win = np.s_[y0 // CELL:y1 // CELL, x0 // CELL:x1 // CELL]
    Y, X = np.mgrid[win].astype(float) * CELL
    unit = info["heightUnit"]
    heights, flags, biomes, _ = layers
    was = heights[win] * unit
    # (la tour de la ville, à l'ouest, garde son pied droit)
    wet = flags[win] & WATER != 0
    dry = ~wet & (was < LEVEL + 120)
    d = np.hypot(X - MID[0], Y - MID[1])
    assert not wet[d < FOOT].any(), "de l'eau sous le stade"
    # (au nord-est, le talus finit plus tôt : le défi de dérapage de la ville passe là)
    a = np.degrees(np.arctan2(Y - MID[1], X - MID[0])) % 360
    short = 44 * smooth((a - 285) / 12) * smooth((352 - a) / 12)
    k = 1 - smooth((d - BACK + short) / (FOOT - BACK))
    new = was + (floor(X, Y) - was) * k
    # (la casse et les deux portes : à plat)
    a, b, c, e = YARD
    out = np.hypot(np.maximum(np.maximum(a - X, X - c), 0), np.maximum(np.maximum(b - Y, Y - e), 0))
    lane = np.minimum(kermesse.off(TRAILS[1], X, Y), kermesse.off(TRAILS[0][2:], X, Y))
    flat = np.maximum(1 - smooth(out / 90), 1 - smooth((lane - GATE) / 60)) * (d > WALL)
    new = new + (LEVEL - new) * flat
    heights[win] = np.where((np.abs(new - was) > .05) & dry, np.round(new / unit), heights[win])
    names = [one["id"] for one in info["biomes"]]
    wave = 14 * np.sin(X * .043) * np.cos(Y * .037) + 8 * np.sin(X * .09 + Y * .07)
    dirt = d < WALL + 8
    dust = (d < BACK + 26 + wave) | (out < 30 + wave) | (lane < GATE + 10 + wave * .5)
    kind = np.where(dirt, names.index("redcanyon"), names.index("wasteland"))
    biomes[win] = np.where((dirt | dust) & dry, kind, biomes[win])


def lights():
    warm, white, red = (255, 205, 130), (240, 240, 255), (255, 110, 70)
    out = [(*at(a, 210), white, .75, 11.0) for a in (45, 135, 225, 315)]
    out += [(*MID, white, .6, 10.0)]
    out += [(*at(a, 384), warm, .4, 4.2) for a in range(30, 160, 16)]
    out += [(*at(a, 384), warm, .4, 4.2) for a in range(172, 246, 16)]
    out += [(5830, 9770, red, .7, 3.4), (5910, 9770, red, .7, 3.4)]
    out += [(6650, 10060, warm, .7, 5.0), (6790, 10260, warm, .6, 5.0), (6590, 10160, warm, .5, 3.6)]
    return out


def arena():
    """La bataille, comme arena_battles.py l'écrit"""
    dome = [round(v, 1) for k in range(40) for v in at(k * 9, DOME)]
    box = [int(MID[0] - DOME), int(MID[1] - DOME), int(MID[0] + DOME) + 1, int(MID[1] + DOME) + 1]
    x0, y0 = box[0] // 5 * 5, box[1] // 5 * 5
    cols, rows = (box[2] - x0) // 5 + 1, (box[3] - y0) // 5 + 1
    mud = [[*(round(v, 1) for v in at(a, d)), r] for a, d, r in MUD]

    def cell(c, r):
        x, y = x0 + c * 5 + 2.5, y0 + r * 5 + 2.5
        if math.hypot(x - MID[0], y - MID[1]) > DOME - 12:
            return "0"
        return "5" if any(math.hypot(x - a, y - b) < z for a, b, z in mud) else "9"
    spawns = []
    for k in range(8):
        a = 292.5 - 45 * k
        x, y = at(a, 232)
        turn = math.degrees(math.atan2(MID[0] - x, MID[1] - y)) % 360
        spawns.append([round(x, 1), round(y, 1), round(turn, 1)])
    return {
        "id": SITE["id"], "name": SITE["name"],
        "arena": {"x": MID[0], "y": MID[1], "radius": 284.0},
        "spawns": spawns,
        "itemSpots": [[round(v, 1) for v in at(a, r)] for r, n, o in
                      ((92, 6, 0), (228, 14, 12.857)) for a in
                      (360 / n * k + o for k in range(n))],
        "bases": [[round(v, 1) for v in at(a, 236)] for a in (180, 0)],
        "line": [round(v, 1) for k in range(216) for v in at(k / .6, 214)],
        "clearance": 40.0, "dome": dome, "box": box,
        "nav": {"x0": x0, "y0": y0, "cols": cols, "rows": rows, "cell": 5,
                "ground": "".join(cell(c, r) for c in range(cols) for r in range(rows))},
        "music": "assets/m4a/pixel-speedster.m4a", "musicVolume": 0.5,
        "mud": mud,
    }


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
        d = math.hypot(p[1] - MID[0], p[2] - MID[1])
        a, b, c, e = YARD
        return (d > FOOT - 20 and not (a - 60 < p[1] < c + 60 and b - 60 < p[2] < e + 60)
                and min(float(kermesse.off(t, p[1], p[2])) for t in TRAILS) > 52)
    types = info["propTypes"]
    lamp = types.index("roadlight")
    gone = 0
    for key in props:
        if any(own(p) for p in props[key]) or any(own(p) for p in was_props[key]):
            old = [p for p in was_props[key] if own(p)]
            stay = [p for p in old if p[0] == lamp or free(p)]
            gone += len(old) - len(stay)
            props[key] = [p for p in props[key] if not own(p)] + stay
    lines = [kermesse.curve(t) for t in TRAILS]
    keys = ("roads", "roadHalves", "roadStyles", "roadSurfaces", "roadTown")
    # (ses chemins d'avant : ceux de sa fenêtre que l'île de départ n'a pas)
    mine = [k for k, road in enumerate(info["roads"])
            if road in was["roads"] or
            not all(x0 - 32 < x < x1 and y0 - 32 < y < y1 for x, y in road)]
    for key in keys:
        info[key] = [info[key][k] for k in mine]
    for line in lines:
        long = int(sum(math.dist(a, b) for a, b in zip(line, line[1:])))
        for key, value in zip(keys, (line, 15, "trail", [[0, 1.0], [long, 1.0]], [])):
            info[key].append(value)
    info["sites"] = [s for s in info["sites"] if s["id"] != SITE["id"]] + [SITE]
    kermesse.lights = lights
    info["glow"] = was["glow"]
    kermesse.glow(info, base, out)
    write(info, layers, props, out)
    path = os.path.join(out, "arenas.json")
    file = json.load(open(path, encoding="utf-8"))
    file["arenas"] = [a for a in file["arenas"] if a["id"] != SITE["id"]] + [arena()]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(file, f, ensure_ascii=False, separators=(",", ":"))
    print("stade : %d décors enlevés, %d chemins" % (gone, len(lines)))


if __name__ == "__main__":
    build(*sys.argv[1:2])
