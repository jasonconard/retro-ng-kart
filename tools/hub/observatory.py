"""
L'Observatoire des étoiles (2026-12-29), sur la plaine au pied du volcan (23 630, 2 835) : le
sol seulement, SUR L'ÎLE DÉJÀ EXPORTÉE (l'export complet est interdit : docs/nuit/regles-carte.md).
Le plan : docs/nuit/observatoire/plan.png.

- une terrasse à plat, raccordée avant la cible du défi du saut, qui ne bouge pas ;
- la roche violette aux cristaux (le biome crystalwaste), au bord irrégulier ;
- les pierres et les plantes enlevées de ce qui sert ;
- la piste depuis la route de la côte ;
- la lumière de la nuit (glow.png).

Ce qui s'y dresse est dessiné par le jeu : src/app/engine/hub/observatory/. Reparti de BASE
pour sa fenêtre seulement : le relancer ne cumule rien.

    .venv/bin/python tools/hub/observatory.py
    (puis far_terrain.py, horizon.py, painted_map.py)
"""

import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kermesse  # noqa: E402
from riviera import OUT, base_dir, read, write  # noqa: E402

#: L'île d'avant lui (feat/kermesse)
BASE = "a2c148b2"
CELL = 16
GROUND_TS = os.path.join(HERE, "../../src/app/engine/hub/observatory/observatory-ground.data.ts")
WATER = 0x10
WINDOW = (2280, 3400, 22960, 24300)
#: observatory-layout.ts : les mêmes nombres
MID, LEVEL, FLAT, EASED = (23630, 2835), 34.0, 292.0, 332.0
SCOPES = [(23965, 2590), (23985, 3080), (23250, 2790)]
GEODES = [(23270, 2560), (23332, 2528), (23356, 2598), (23296, 2634), (23214, 2610)]
TRAIL = [(23420, 2408), (23424, 2470), (23440, 2530), (23468, 2590), (23496, 2644)]
#: L'atterrissage du dernier tremplin du défi des anneaux (rings-montagne) : la terrasse y
#: monte en pente douce
LANDING = [(24139, 2896), (23853, 2656)]
RIDGE = [(23180, 3196), (23400, 3190), (23620, 3200), (23840, 3196), (24030, 3180)]
"""La crête de cristaux"""


def noise(x, y):
    return (np.sin(x * .021 + 1.3) * np.cos(y * .027) + .6 * np.sin(x * .047 - y * .039) +
            .4 * np.sin(x * .091 + y * .083 + 2))


def past(x, y):
    """Jusqu'à ce qui sert (px, < 0 : dessus)"""
    d = np.hypot(x - MID[0], y - MID[1]) - EASED
    for cx, cy in SCOPES:
        d = np.minimum(d, np.hypot(x - cx, y - cy) - 62)
    for cx, cy in GEODES:
        d = np.minimum(d, np.hypot(x - cx, y - cy) - 34)
    d = np.minimum(d, kermesse.off(TRAIL, x, y) - 20)
    return np.minimum(d, kermesse.off(RIDGE, x, y) - 34)


def lights():
    violet, blue, warm = (190, 130, 255), (120, 190, 255), (255, 196, 110)
    out = [(*MID, warm, .8, 9.0)]
    out += [(MID[0] + 300 * math.cos(a), MID[1] + 300 * math.sin(a), (violet, blue)[k % 2], .4, 3.6)
            for k, a in enumerate(np.linspace(0, 2 * math.pi, 14, endpoint=False))]
    out += [(x, y, violet, .55, 3.2) for x, y in GEODES]
    out += [(x, y, blue, .4, 3.6) for x, y in SCOPES]
    out += [(x, y - 10, (violet, blue)[k % 2], .6, 4.4)
            for k, (x, y) in enumerate(kermesse.curve(RIDGE, 90))]
    return out


def ground(h):
    """Le sol, un point tous les 32 px : le jeu y pose ce qu'il dessine"""
    rows = [[int(round(v)) for v in row] for row in h[::2, ::2]]
    with open(GROUND_TS, "w", encoding="utf-8") as f:
        f.write("// Généré par tools/hub/observatory.py : ne pas modifier à la main.\n"
                "/* eslint-disable */\n\n"
                "/** Le sol autour de l'observatoire (px), un point tous les `step` px */\n"
                "export const GROUND = { x: %d, y: %d, step: 32, rows: [\n%s\n] } as const;\n" % (
                    WINDOW[2] // CELL * CELL, WINDOW[0] // CELL * CELL,
                    "\n".join("[" + ",".join(map(str, r)) + "]," for r in rows)))


def build(out=OUT):
    base = base_dir(BASE)
    was, was_layers, was_props = read(base)
    info, layers, props = read(out)
    unit = info["heightUnit"]
    y0, y1, x0, x1 = WINDOW
    win = np.s_[y0 // CELL:y1 // CELL, x0 // CELL:x1 // CELL]
    for layer, old in zip(layers, was_layers):
        layer[win] = old[win]
    Y, X = np.mgrid[win].astype(float) * CELL
    heights, flags, biomes, _ = layers
    h = heights[win] * unit
    d = np.hypot(X - MID[0], Y - MID[1])
    eased = EASED + 150 * np.clip((120 - kermesse.off(LANDING, X, Y)) / 60, 0, 1)
    k = np.clip((eased - d) / (eased - FLAT), 0, 1)
    k = k * k * (3 - 2 * k)
    # (les télescopes et les géodes : un socle à plat, à la hauteur de leur milieu)
    new = h + (LEVEL - h) * k
    for (cx, cy), r in [(p, 40) for p in SCOPES] + [(p, 20) for p in GEODES]:
        z = float(h[int(round(cy / CELL)) - y0 // CELL, int(round(cx / CELL)) - x0 // CELL])
        t = np.clip((r + 44 - np.hypot(X - cx, Y - cy)) / 44, 0, 1) * (1 - k)
        new += (z - new) * t * t * (3 - 2 * t)
    heights[win] = np.where(np.abs(new - h) > .05, np.round(new / unit), heights[win])
    names = [b["id"] for b in info["biomes"]]
    rock = biomes[win] == names.index("rock")
    violet = rock & (past(X, Y) + 26 * noise(X, Y) < 40) & ((flags[win] & WATER) == 0)
    biomes[win] = np.where(violet, names.index("crystalwaste"), biomes[win])
    # Les décors : ceux d'avant, moins ce qui gêne
    types = info["propTypes"]
    kept = {types.index(n) for n in ("roadlight", "parapet", "signpost", "cliffgallery")}

    def own(p):
        return x0 < p[1] < x1 and y0 < p[2] < y1
    gone = 0
    for key in props:
        if any(own(p) for p in props[key]) or any(own(p) for p in was_props[key]):
            old = [p for p in was_props[key] if own(p)]
            stay = [p for p in old if (p[0] in kept and float(kermesse.off(TRAIL, p[1], p[2])) > 20)
                    or float(past(p[1], p[2])) > 12]
            gone += len(old) - len(stay)
            props[key] = [p for p in props[key] if not own(p)] + stay
    line = kermesse.curve(TRAIL)
    keys = [k for k in ("roads", "roadHalves", "roadStyles", "roadSurfaces", "roadTown")
            if k in info]
    mine = [k for k, road in enumerate(info["roads"]) if road != line]
    long = int(sum(math.dist(a, b) for a, b in zip(line, line[1:])))
    add = {"roads": line, "roadHalves": 13, "roadStyles": "trail", "roadTown": [],
           "roadSurfaces": [[0, 1.0], [long, 1.0]]}
    for key in keys:
        info[key] = [info[key][k] for k in mine] + [add[key]]
    kermesse.lights = lights
    info["glow"] = was["glow"]
    kermesse.glow(info, base, out)
    write(info, layers, props, out)
    ground(heights[win] * unit)
    print("terrasse : %d points ; %d de roche violette ; %d décors enlevés" % (
        int((k == 1).sum()) if hasattr(k, "sum") else 0, int(violet.sum()), gone))


if __name__ == "__main__":
    build(*sys.argv[1:2])
