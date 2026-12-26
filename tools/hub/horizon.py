"""
L'horizon de l'île (demande du joueur du 2026-12-26 : le fond des panoramas est pauvre) :
les arbres et les maisons de l'île publiée, réduits à quelques nombres, que le jeu dessine
au-delà de la portée des décors en formes de quelques triangles (hub-horizon.ts). Rien
n'est inventé : chacun est à la place, à la taille et dans la teinte du vrai.

À relancer après chaque export ou retouche de l'île, après far_terrain.py (la hauteur du
relief lointain, sous leurs pieds une fois loin, vient de far.bin).

usage : .venv/bin/python tools/hub/horizon.py [dossier de l'île]
  écrit <île>/horizon.json : le côté d'un secteur (px), le nombre d'éléments, les sortes
  (KINDS : forme, taille en unités de modèle, couleurs du bas et du haut) ;
  et <île>/horizon.bin, un tableau après l'autre : Uint16[n] x, Uint16[n] y (px),
  Int16[n] sol, Int16[n] sol du relief lointain (px), Uint8[n] sorte, biome, rotation
  (256 = un tour), échelle (% / 2). Rangés par secteur, puis au hasard : en garder le
  début, c'est éclaircir partout pareil.
"""

import json
import os
import sys

import numpy as np

SEED = 20261227
TILE = 3072

#: type → {bit de variante (0 : toutes) : (forme, largeur, profondeur, hauteur, bas,
#: haut)} ; tailles et couleurs moyennes des modèles (hub-props.ts ; hub-horizon.spec.ts
#: vérifie qu'elles leur ressemblent encore)
CONE, CROWN, PALM, CAP, HOUSE, TOWER, ROCK = \
    "cone", "crown", "palm", "cap", "house", "tower", "rock"
MODELS = {
    "pine": {0: (CONE, 25, 25, 28, (45, 103, 67), (42, 96, 64))},
    "snowpine": {0: (CONE, 25, 25, 28, (94, 135, 117), (148, 175, 166))},
    "oak": {0: (CROWN, 23, 21, 30, (53, 145, 52), (54, 151, 52))},
    "birch": {0: (CROWN, 13, 12, 30, (131, 187, 87), (126, 190, 76))},
    "jungletree": {0: (CROWN, 28, 26, 36, (52, 107, 56), (32, 123, 62))},
    "sakura": {0: (CROWN, 23, 19, 25, (230, 158, 184), (241, 169, 196))},
    "palm": {0: (PALM, 28, 27, 26, (116, 74, 36), (68, 127, 46))},
    "swamptree": {0: (CROWN, 25, 21, 30, (88, 100, 63), (83, 110, 55))},
    "woodland": {1: (CROWN, 14, 13, 32, (168, 207, 112), (167, 210, 105)),
                 2: (CROWN, 23, 19, 30, (204, 128, 50), (197, 105, 45))},
    "bamboogrove": {1: (CROWN, 20, 19, 50, (109, 156, 56), (122, 164, 64))},
    "soupprop": {4: (CROWN, 25, 24, 37, (88, 142, 66), (67, 132, 52))},
    "potageprop": {1: (CROWN, 23, 30, 43, (140, 191, 101), (89, 154, 63)),
                   2: (CROWN, 18, 14, 36, (127, 181, 96), (66, 137, 52))},
    "sandstoneprop": {32: (CROWN, 19, 17, 28, (67, 119, 58), (74, 130, 61))},
    "parisprop": {16: (CROWN, 23, 20, 35, (100, 143, 69), (98, 146, 65)),
                  1: (HOUSE, 40, 24, 59, (212, 202, 179), (151, 149, 145)),
                  2: (HOUSE, 40, 24, 59, (202, 188, 165), (151, 149, 145)),
                  4: (HOUSE, 40, 24, 59, (200, 190, 167), (151, 149, 145)),
                  8: (HOUSE, 36, 36, 63, (205, 193, 169), (160, 162, 159))},
    "hoodoo": {0: (ROCK, 18, 17, 34, (185, 97, 58), (162, 113, 85))},
    "basaltprop": {1: (ROCK, 18, 16, 26, (67, 65, 73), (72, 70, 79))},
    "house": {0: (HOUSE, 32, 28, 27, (242, 230, 197), (174, 69, 49))},
    "house2": {0: (HOUSE, 32, 28, 27, (183, 211, 229), (76, 71, 77))},
    "cottage": {0: (HOUSE, 28, 24, 22, (242, 240, 236), (146, 117, 79))},
    "barn": {0: (HOUSE, 38, 28, 28, (179, 74, 63), (99, 72, 73))},
    "chalet": {0: (HOUSE, 28, 24, 32, (155, 140, 122), (156, 148, 142))},
    "fishhut": {0: (HOUSE, 24, 18, 20, (106, 71, 40), (110, 105, 98))},
    "hut": {0: (HOUSE, 24, 24, 24, (128, 83, 40), (215, 182, 90))},
    "warehouse": {0: (HOUSE, 66, 46, 24, (131, 147, 158), (106, 125, 142))},
    "shop": {0: (TOWER, 40, 28, 21, (224, 211, 183), (161, 149, 133))},
    "block": {0: (TOWER, 54, 38, 58, (151, 79, 69), (132, 67, 60))},
    "block2": {0: (TOWER, 50, 34, 45, (135, 178, 163), (174, 199, 190))},
    "tower": {0: (TOWER, 44, 44, 117, (60, 125, 144), (120, 162, 177))},
    "tower2": {0: (TOWER, 42, 42, 90, (176, 165, 140), (214, 197, 163))},
    "homeprop": {1: (TOWER, 36, 24, 51, (151, 83, 68), (168, 137, 121)),
                 2: (TOWER, 36, 24, 40, (138, 177, 162), (174, 186, 174)),
                 4: (TOWER, 36, 24, 61, (110, 151, 168), (157, 182, 176)),
                 8: (TOWER, 36, 24, 83, (179, 168, 143), (195, 187, 165)),
                 16: (HOUSE, 36, 22, 21, (188, 186, 165), (150, 113, 105)),
                 32: (HOUSE, 36, 23, 25, (119, 81, 82), (107, 96, 101)),
                 2048: (TOWER, 36, 24, 43, (212, 202, 180), (189, 181, 170)),
                 4096: (HOUSE, 36, 23, 25, (111, 120, 126), (104, 115, 125))},
    "shopprop": {1: (TOWER, 36, 24, 33, (193, 162, 127), (202, 195, 180)),
                 2: (TOWER, 36, 24, 38, (133, 103, 80), (185, 152, 135)),
                 4: (TOWER, 36, 24, 34, (194, 163, 133), (207, 199, 182)),
                 8: (TOWER, 36, 24, 25, (162, 157, 89), (196, 183, 152)),
                 16: (TOWER, 36, 24, 32, (170, 146, 123), (193, 174, 161)),
                 32: (TOWER, 36, 24, 26, (110, 129, 148), (172, 183, 193)),
                 64: (TOWER, 36, 24, 31, (132, 81, 64), (182, 153, 138)),
                 128: (TOWER, 36, 24, 32, (64, 60, 95), (86, 93, 106)),
                 256: (TOWER, 36, 24, 25, (163, 178, 186), (168, 182, 192)),
                 512: (TOWER, 36, 24, 31, (209, 218, 187), (201, 196, 182)),
                 1024: (TOWER, 36, 24, 34, (195, 178, 172), (204, 181, 172)),
                 2048: (TOWER, 36, 24, 25, (204, 143, 93), (195, 183, 152)),
                 4096: (TOWER, 36, 24, 25, (116, 123, 135), (169, 183, 193)),
                 8192: (TOWER, 58, 26, 34, (173, 71, 78), (185, 131, 117))},
}
#: Les grands champignons luisants : le pied, le chapeau dans sa teinte (hub-props.ts
#: GLOW_TINTS), qui luit la nuit
GLOW_TINTS = [(200, 255, 58), (57, 255, 122), (46, 230, 214), (155, 92, 255),
              (255, 79, 216), (255, 138, 42), (255, 225, 74)]
GLOWING = {"glowgiant": (48, 48, 51), "glowtall": (22, 22, 30)}
GLOW_STEM = (50, 67, 72)
#: Plus petit à l'écran (unités de modèle × échelle) : pas à l'horizon
SMALLEST = 14


def kinds():
    """Les sortes, et l'index de chacune par (type, bit ou teinte)"""
    out, index = [], {}
    for name, variants in MODELS.items():
        for bit, (shape, w, d, h, low, high) in variants.items():
            index[name, bit] = len(out)
            out.append({"type": name, "variant": bit, "shape": shape,
                        "size": [w, d, h], "low": list(low), "high": list(high)})
    for name, size in GLOWING.items():
        for k, tint in enumerate(GLOW_TINTS):
            index[name, k] = len(out)
            out.append({"type": name, "variant": k, "shape": CAP, "size": list(size),
                        "low": list(GLOW_STEM), "high": list(tint)})
    return out, index


def far_ground(base, info):
    """La hauteur du relief lointain (px) : ses facettes, telles que FarTerrain les pose"""
    raw = open(os.path.join(base, "far.bin"), "rb").read()
    cols, rows, step = np.frombuffer(raw, "<i4", 3)
    grid = np.frombuffer(raw, "<i2", cols * rows, 12).reshape(rows, cols) \
        * float(info["heightUnit"])
    cell = info["cell"]
    px = np.minimum(np.arange(cols) * step, info["cols"] - 1) * cell
    py = np.minimum(np.arange(rows) * step, info["rows"] - 1) * cell

    def at(x, y):
        a = np.clip(np.searchsorted(px, x, "right") - 1, 0, cols - 2)
        b = np.clip(np.searchsorted(py, y, "right") - 1, 0, rows - 2)
        fx, fy = (x - px[a]) / (px[a + 1] - px[a]), (y - py[b]) / (py[b + 1] - py[b])
        p, q = grid[b, a], grid[b + 1, a + 1]
        return np.where(fx >= fy,
                        p + (grid[b, a + 1] - p) * fx + (q - grid[b, a + 1]) * fy,
                        p + (grid[b + 1, a] - p) * fy + (q - grid[b + 1, a]) * fx)
    return at


def ground(base, info):
    """Les points de l'île : hauteur (px) et biome"""
    side = info["region"] + 1
    heights = np.zeros((info["rows"], info["cols"]))
    biomes = np.zeros((info["rows"], info["cols"]), np.uint8)
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = open(os.path.join(base, "r%d-%d.bin" % (rx, ry)), "rb").read()
            h = np.frombuffer(raw, "<i2", side * side).reshape(side, side)
            b = np.frombuffer(raw, np.uint8, side * side, side * side * 3)
            i, j = rx * info["region"], ry * info["region"]
            part = heights[j:j + side, i:i + side]
            part[:] = h[:part.shape[0], :part.shape[1]] * float(info["heightUnit"])
            biomes[j:j + side, i:i + side] = \
                b.reshape(side, side)[:part.shape[0], :part.shape[1]]
    return heights, biomes


def elements(base, info, index):
    """Chaque arbre et maison : x, y, rotation (°), échelle (%), sorte ; les repères
    (landmarks.json) dessinés de loin en entier n'en sont pas"""
    names = info["propTypes"]
    seen = {(r[0], r[1], r[2]) for r in json.load(open(os.path.join(base,
                                                                    "landmarks.json")))}
    out = []
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            path = os.path.join(base, "r%d-%d.props.json" % (rx, ry))
            if not os.path.exists(path):
                continue
            for p in json.load(open(path)):
                name, hue = names[p[0]], p[5] if len(p) > 5 else 0
                if (p[0], p[1], p[2]) in seen:
                    continue
                if name in GLOWING:
                    key = (name, hue % len(GLOW_TINTS))
                elif name in MODELS:
                    bits = MODELS[name]
                    key = (name, 0) if 0 in bits else next(
                        ((name, b) for b in bits if hue & b), None)
                else:
                    continue
                if key is not None:
                    out.append((p[1], p[2], p[4], p[3], index[key]))
    return np.array(out, float)


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "assets", "hub",
        "island1")
    info = json.load(open(os.path.join(base, "island.json")))
    table, index = kinds()
    found = elements(base, info, index)
    tall = np.array([k["size"][2] for k in table])[found[:, 4].astype(int)]
    found = found[tall * found[:, 3] / 100 >= SMALLEST]
    x, y = found[:, 0], found[:, 1]
    cell = info["cell"]
    heights, biomes = ground(base, info)
    # (le sol : entre les quatre points de sa case)
    i = np.clip((x // cell).astype(int), 0, info["cols"] - 2)
    j = np.clip((y // cell).astype(int), 0, info["rows"] - 2)
    fx, fy = x / cell - i, y / cell - j
    z = (heights[j, i] * (1 - fx) + heights[j, i + 1] * fx) * (1 - fy) + \
        (heights[j + 1, i] * (1 - fx) + heights[j + 1, i + 1] * fx) * fy
    far = far_ground(base, info)(x, y)
    tile = (y // TILE) * 1000 + x // TILE
    order = np.lexsort((np.random.default_rng(SEED).random(len(x)), tile))
    columns = [(x, "<u2"), (y, "<u2"), (z, "<i2"), (far, "<i2"), (found[:, 4], "u1"),
               (biomes[j, i], "u1"), (found[:, 2] / 360 * 256 % 256, "u1"),
               (np.minimum(found[:, 3] / 2, 255), "u1")]
    with open(os.path.join(base, "horizon.bin"), "wb") as f:
        for values, kind in columns:
            f.write(np.floor(values[order] + (0.5 if kind != "u1" else 0))
                    .astype(kind).tobytes())
    with open(os.path.join(base, "horizon.json"), "w") as f:
        json.dump({"tile": TILE, "count": len(x), "kinds": table}, f,
                  separators=(",", ":"))
    shapes = {}
    for k in found[:, 4].astype(int):
        shapes[table[k]["shape"]] = shapes.get(table[k]["shape"], 0) + 1
    print("horizon : %d éléments, %s ; relief lointain au-dessus du sol : médiane %.0f, "
          "90 %% sous %.0f px" % (len(x), shapes, np.median(far - z),
                                  np.percentile(far - z, 90)))


if __name__ == "__main__":
    main()
