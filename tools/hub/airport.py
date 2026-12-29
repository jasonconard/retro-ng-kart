"""
L'aéroport de Retro City (2026-12-29), sur la mer à l'ouest de la ville : le sol seulement,
SUR L'ÎLE DÉJÀ EXPORTÉE (l'export complet est interdit : docs/nuit/regles-carte.md).
Le plan : docs/nuit/aeroport/plan.png.

- une île artificielle plate : ses quais de béton, son herbe, ses parkings ;
- la piste, les voies des avions et la rue de l'aérogare : des routes de l'île ;
- le pont, depuis une rue du quai de la ville ;
- la lumière de la nuit (glow.png) et le rivage (shore.png).

Ce qui s'y dresse est dessiné par le jeu : src/app/engine/hub/airport/. Reparti de BASE
pour sa fenêtre seulement : le relancer ne cumule rien.

    .venv/bin/python tools/hub/airport.py
    (puis far_terrain.py, horizon.py, painted_map.py)
"""

import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kermesse  # noqa: E402
import riviera  # noqa: E402
from riviera import OUT, base_dir, read, write  # noqa: E402

#: L'île d'avant lui (feat/retours-3)
BASE = "e7c4e10c"
CELL, SEED = 16, 20261229
WATER, WADE = 0x10, 0x0c
#: y0, y1, x0, x1
WINDOW = (12416, 14704, 128, 1664)
#: airport-layout.ts : les mêmes nombres
LAND, CORNER, LEVEL = (262, 12542, 1262, 14578), 110.0, 10.0
#: Le béton : le tour de l'île, les parkings, l'aérogare et sa place, le hangar
RIM = 30.0
CONCRETE = [(616, 12660, 900, 13130), (616, 13116, 1130, 14000), (900, 13020, 1070, 13120),
            (690, 14090, 960, 14320),
            # (l'intérieur des virages : les roues n'y touchent pas l'herbe)
            (505, 12700, 616, 12830), (505, 13470, 616, 13580), (505, 14310, 616, 14420)]
RUNWAY = 430
#: (points, demi-largeur)
ROADS = [
    ([(RUNWAY, 12680), (RUNWAY, 13560), (RUNWAY, 14440)], 85),
    ([(600, 12720), (600, 13560), (600, 14400)], 28),
    ([(RUNWAY, 12720), (600, 12720)], 22),
    ([(RUNWAY, 13560), (600, 13560)], 22),
    ([(RUNWAY, 14400), (600, 14400)], 22),
    ([(1236, 13496), (1150, 13496), (900, 13496), (600, 13496)], 20),
    ([(1040, 13070), (1120, 13096), (1150, 13150), (1150, 13496), (1150, 13930),
      (1126, 14030), (1040, 14110), (930, 14150)], 18),
]
BRIDGE = [(1604, 13496), (1236, 13496)]


#: Les palmiers et les réverbères de la rue (type, x, y, taille, tour)
PLANTS = [("palm", 1212 + (k % 2) * 14, y, 92 + (k * 7) % 22, (k * 67) % 360)
          for k, y in enumerate([*range(13180, 13440, 52), *range(13560, 13900, 52)])]
PLANTS += [("palm", x, y, 96, (x * 3) % 360) for x, y in
           ((1160, 14230), (1200, 14290), (950, 12640), (1010, 12690), (1090, 12640),
            (1120, 12760), (990, 12820), (300, 12780), (298, 13980), (304, 14240))]
PLANTS += [("lamppost", 1176, y, 65, 90) for y in range(13190, 13920, 104)
           if abs(y - 13496) > 40]


def land(x, y):
    """Jusqu'au bord de l'île (px, > 0 : dessus)"""
    x0, y0, x1, y1 = LAND
    dx = np.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + CORNER
    dy = np.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + CORNER
    out = np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0)
    return CORNER - out


def line(points):
    """Droite entre deux points, douce au-delà, un point tous les 24 px"""
    return kermesse.curve(points) if len(points) > 4 else [
        [int(round(a[0] + (b[0] - a[0]) * t)), int(round(a[1] + (b[1] - a[1]) * t))]
        for a, b in zip(points, points[1:])
        for t in np.linspace(0, 1, max(2, int(np.hypot(b[0] - a[0], b[1] - a[1]) / 24)),
                             endpoint=False)] + [list(points[-1])]


def lights():
    warm, blue, white = (255, 205, 130), (90, 150, 255), (235, 240, 255)
    out = [(1150, y, warm, .7, 3.4) for y in range(13150, 13960, 90)]
    out += [(x, 13496, warm, .5, 2.4) for x in range(700, 1620, 56)]
    out += [(1000, y, (120, 230, 235), .55, 4.4) for y in range(13220, 13940, 120)]
    out += [(x, y, blue, .3, 1.5) for x in (572, 628) for y in range(12720, 14420, 100)]
    out += [(x, y, white, .4, 1.8) for x in (336, 524) for y in range(12700, 14440, 116)]
    out += [(x, y, warm, .5, 4.0) for x, y in
            ((770, 12860), (830, 14260), (1080, 14390), (770, 13250), (770, 13700))]
    return out


def bridge(h):
    from boost_pads import height_at
    top = max(height_at(h, CELL, *p) for p in BRIDGE) + 15
    return {"id": "aeroport-pont", "style": "stone", "half": 20.0, "rim": 6.0, "span": 72.0,
            "river": True, "line": BRIDGE, "ease": 90.0,
            "profile": [(0, "ground"), (8, "ground"), (184, top), (-8, "ground"),
                        (-1, "ground")]}


def build(out=OUT):
    from decks import lay_decks
    base = base_dir(BASE)
    was, was_layers, was_props = read(base)
    info, layers, props = read(out)
    y0, y1, x0, x1 = WINDOW
    win = np.s_[y0 // CELL:y1 // CELL, x0 // CELL:x1 // CELL]
    for layer, old in zip(layers, was_layers):
        layer[win] = old[win]
    Y, X = np.mgrid[win].astype(float) * CELL
    heights, flags, biomes, shore = layers
    names = [b["id"] for b in info["biomes"]]
    edge = land(X, Y)
    on = edge > 0
    assert ((flags[win][on] & WATER) != 0).all(), "l'île mord sur la terre"
    heights[win] = np.where(on, round(LEVEL / info["heightUnit"]), heights[win])
    flags[win] = np.where(on, flags[win] & (0xFF ^ (WATER | WADE)), flags[win])
    paved = edge < RIM
    for a, b, c, d in CONCRETE:
        paved |= (X >= a) & (X <= c) & (Y >= b) & (Y <= d)
    ground = np.where(paved, names.index("city"), names.index("meadow"))
    biomes[win] = np.where(on, ground, biomes[win])
    # (le rivage : le contour même, au pixel ; le plus proche des deux, île ou ville)
    v = np.clip(-edge * 4, -127, 127)
    shore[win] = np.where(on, np.minimum(v, -4), np.minimum(shore[win], np.maximum(v, 4)))

    def own(p):
        return x0 < p[1] < x1 and y0 < p[2] < y1
    types = info["propTypes"]
    wall = types.index("breakwater")
    flat = [p for key in props for p in was_props[key] if own(p)
            and not (p[0] == wall and abs(p[2] - BRIDGE[0][1]) < 36)]
    flat, laid = lay_decks(flat, types, heights * info["heightUnit"], flags, CELL, SEED,
                           decks=[bridge(heights * info["heightUnit"])])
    left = {id(p) for p in flat}
    for key in props:
        if any(own(p) for p in props[key]) or any(own(p) for p in was_props[key]):
            props[key] = [p for p in props[key] if not own(p)] + [
                p for p in was_props[key] if id(p) in left]
    n = info["region"] * CELL
    for name, x, y, size, turn in PLANTS:
        props[x // n, y // n].append([types.index(name), x, y, size, turn])
    info["decks"] = [d for d in info["decks"] if d["id"] != "aeroport-pont"] + laid

    new = [(line(points), half) for points, half in ROADS]
    lines = [road for road, _ in new]
    keys = ("roads", "roadHalves", "roadStyles", "roadSurfaces", "roadTown")
    # (les siennes, d'une fois d'avant : tout entières sur l'île)
    mine = [k for k, road in enumerate(info["roads"])
            if not all(land(x, y) > 0 for x, y in road)]
    for key in keys:
        info[key] = [info[key][k] for k in mine]
    for road, half in zip(lines, (h for _, h in new)):
        long = int(sum(np.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(road, road[1:])))
        for key, value in zip(keys, (road, half, "road", [[0, 3.0], [long, 3.0]], [])):
            info[key].append(value)
    # (la tortue-île nageait là : plus au sud, rare_fauna.py)
    for one in info["rareFauna"]:
        one["spots"] = [[700, 15900, 270] if spot[:2] == [700, 14000] else spot
                        for spot in one["spots"]]
    kermesse.lights = lights
    info["glow"] = was["glow"]
    kermesse.glow(info, base, out)
    write(info, layers, props, out)
    riviera.ZONE = (x0 // CELL, y0 // CELL, x1 // CELL, y1 // CELL)
    riviera.shore_image(base, out, layers)
    print("aéroport : %d points sur la mer, %d routes, %d décors enlevés" % (
        int(on.sum()), len(new),
        sum(own(p) for key in props for p in was_props[key]) - len(flat)))


if __name__ == "__main__":
    build(*sys.argv[1:2])
