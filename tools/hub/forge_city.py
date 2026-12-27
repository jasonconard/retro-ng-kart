"""
La cité des forges (Vallée des forges) dessinée par le jeu (src/app/engine/hub/forges/) :
le sol aplani sous la grande fonderie et son parvis, l'ancienne grande forge, ses creusets
et les rails retirés, des nappes de lumière la nuit. Repart toujours des données de BASE,
et seulement dans la vallée : le relancer ne change rien.

usage : .venv/bin/python tools/hub/forge_city.py [dossier de l'île]
"""

import io
import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

import riviera
from riviera import CELL, OUT, read, write

#: L'île d'avant ce chantier (v0.1.73)
BASE = "cbd0cc6d"
#: La fonderie (foundry-layout.ts SITE) : son seuil, son sol, le sens de son entrée
SITE = (25648.0, 6970.0)
FLOOR = 47.0
WAY = math.radians(-37)
#: Le sol aplani (u, v), ce qu'il faut pour rejoindre le relief (px)
PAD = (-118, 326, -106, 122)
EASE = 70.0
#: Le pont sur la rivière de lave (foundry-layout.ts BRIDGE), son dégagement
BRIDGE = ((25474, 7322), (25533, 7172), 34)
#: Son tablier : ses deux bouts, sa bosse (hauteurs)
DECK = (71.0, 59.4, 9.0)
#: La vallée (px) : rien ne bouge en dehors
BOX = (24700, 6300, 26250, 7950)
LAVA = 0x80
#: Le tour de la fonderie, au sec : le petit bassin recule jusque-là (u, v)
WAY_ROUND = (-20, 150, 0, 152)
#: Les bornes de sortie de la Coulée (obsidian-places.ts) : leur sol ne bouge pas
GATES = ((25500, 6860), (25590, 6860))
#: Ce qui s'en va partout dans la vallée ; près de la fonderie, tout s'en va
RAILS = ("minecart",)
#: Des berges tièdes pour les salamandres délogées
NESTS = ((25648, 6720), (25705, 7170), (25430, 7060))
#: L'ancienne grande forge et ses creusets
OLD = ((25803, 6843), (25761, 6940), (25698, 6853))


def to_hall(x, y):
    c, s = math.cos(WAY), math.sin(WAY)
    dx, dy = x - SITE[0], y - SITE[1]
    return dx * c + dy * s, dy * c - dx * s


def to_map(u, v):
    c, s = math.cos(WAY), math.sin(WAY)
    return SITE[0] + u * c - v * s, SITE[1] + u * s + v * c


def outside(u, v):
    """La distance au sol aplani (0 dedans)"""
    u0, u1, v0, v1 = PAD
    return np.hypot(np.maximum(np.maximum(u0 - u, u - u1), 0),
                    np.maximum(np.maximum(v0 - v, v - v1), 0))


def near_bridge(x, y):
    a, b, wide = BRIDGE
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = min(1, max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < wide


def level(layers):
    """Le sol à FLOOR sous la fonderie ; la lave et ses bords gardent leur hauteur"""
    x0, y0, x1, y1 = (n // CELL for n in BOX)
    at = np.s_[y0:y1, x0:x1]
    Y, X = np.mgrid[y0:y1, x0:x1] * float(CELL)
    t = np.clip(1 - outside(*to_hall(X, Y)) / EASE, 0, 1)
    share = t * t * (3 - 2 * t)
    U, V = to_hall(X, Y)
    u0, u1, v0, v1 = WAY_ROUND
    dry = (U > u0) & (U < u1) & (V > v0) & (V < v1)
    layers[1][at] = np.where(dry, layers[1][at] & ~np.uint8(LAVA), layers[1][at])
    lava = (layers[1][at] & LAVA) != 0
    # (la berge : les points de la lave et leurs voisins ne bougent pas)
    away = ndimage.distance_transform_edt(~lava) * CELL
    share *= np.clip((away - CELL * 1.2) / CELL, 0, 1)
    for gx, gy in GATES:
        share *= np.clip((np.hypot(X - gx, Y - gy) - 24) / 24, 0, 1)
    old = layers[0][at] * .1
    new = old + (FLOOR - old) * share
    # (sous le pont, le sol reste plus bas que le tablier)
    (ax, ay), (bx, by), wide = BRIDGE
    long = math.hypot(bx - ax, by - ay)
    along = ((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / long ** 2
    off = np.abs((X - ax) * (by - ay) - (Y - ay) * (bx - ax)) / long
    deck = DECK[0] + (DECK[1] - DECK[0]) * along + \
        DECK[2] * np.sin(np.pi * np.clip(along, 0, 1))
    under = (along > .02) & (along < .98) & (off < wide) & ~lava
    new = np.where(under, np.minimum(new, deck - 3), new)
    share = np.where(under, 1, share)
    layers[0][at] = np.where(share > 0, np.round(new * 10), layers[0][at])
    return old, new, lava, share


def clear(info, props):
    types = info["propTypes"]
    gone, nests = {}, list(NESTS)
    for key, listed in props.items():
        kept = []
        for p in listed:
            name, x, y = types[p[0]], p[1], p[2]
            if not (BOX[0] < x < BOX[2] and BOX[1] < y < BOX[3]):
                kept.append(p)
                continue
            # (les salamandres qui gênent vont se chauffer un peu plus loin)
            if name == "salamander" and (outside(*to_hall(x, y)) < 14 or near_bridge(x, y)):
                nest = min(nests, key=lambda n: math.hypot(n[0] - x, n[1] - y))
                nests.remove(nest)
                p = [p[0], *nest, *p[3:]]
                kept.append(p)
                continue
            if name in RAILS or outside(*to_hall(x, y)) < 14 or near_bridge(x, y) or \
                    any(math.hypot(x - a, y - b) < 6 for a, b in OLD):
                gone[name] = gone.get(name, 0) + 1
            else:
                kept.append(p)
        props[key] = kept
    return gone


def lights():
    """La nuit : (x, y, couleur, force, rayon en cellules)"""
    fire, lamp = (255, 120, 40), (255, 190, 110)
    spots = [(*to_map(u, v), lamp, .55, 2.6) for u, v in (
        (-52, -44), (-52, 44), (-100, -44), (-100, 44), (304, 32), (304, 90))]
    spots += [(*to_map(-18, 0), fire, .7, 3.4), (*to_map(300, 60), fire, .6, 3)]
    spots += [(*to_map(u, v), fire, .35, 2.4)
              for u in (40, 110, 180, 250) for v in (-112, 114)]
    a, b, _ = BRIDGE
    return spots + [(*p, lamp, .5, 2.4) for p in (a, b)]


def glow(info, base, out):
    from PIL import Image
    from neon_rooftop import splash_light
    tiles = info["glow"]["tiles"]
    k, g, ac = tiles["size"] // 16, tiles["gutter"], tiles["across"]
    side = k + 2 * g
    old = np.asarray(Image.open(os.path.join(base, "glow.png")).convert("RGB"))
    full = np.zeros((tiles["rows"] * k, tiles["columns"] * k, 3), np.uint8)
    for i, t in enumerate(tiles["index"]):
        if t:
            y, x = i // tiles["columns"] * k, i % tiles["columns"] * k
            v, u = t // ac * side + g, t % ac * side + g
            full[y:y + k, x:x + k] = old[v:v + k, u:u + k]
    light, (i, j, w, h) = splash_light(lights(), 16, 1.6, .55, 5)
    now = (full[j:j + h, i:i + w] / 255.) ** 2.2
    lit = 1 - (1 - now) * (1 - light)
    full[j:j + h, i:i + w] = np.where(light > 1e-4, np.round(lit ** (1 / 2.2) * 255),
                                      full[j:j + h, i:i + w])
    pad = np.pad(full, ((g, g), (g, g), (0, 0)))
    cells = [(y, x) for y in range(tiles["rows"]) for x in range(tiles["columns"])
             if pad[y * k:y * k + side, x * k:x * k + side].any()]
    ac = -int(-(len(cells) + 1) ** .5 // 1)
    atlas = np.zeros((-(-(len(cells) + 1) // ac) * side, ac * side, 3), np.uint8)
    index = [0] * len(tiles["index"])
    for t, (y, x) in enumerate(cells, 1):
        v, u = t // ac * side, t % ac * side
        atlas[v:v + side, u:u + side] = pad[y * k:y * k + side, x * k:x * k + side]
        index[y * tiles["columns"] + x] = t
    Image.fromarray(atlas).save(os.path.join(out, "glow.png"), optimize=True)
    tiles["across"], tiles["index"] = ac, index


def marks(base, out):
    """Les repères vus de loin : sans l'ancienne grande forge"""
    listed = json.load(open(os.path.join(base, "landmarks.json")))
    riviera.dump(os.path.join(out, "landmarks.json"), [
        m for m in listed
        if not any(math.hypot(m[1] - a, m[2] - b) < 6 for a, b in OLD)])


def build(out=OUT):
    base = riviera.base_dir(BASE)
    info, layers, props = read(base)
    old, new, lava, share = level(layers)
    print("sol : de %.1f à %.1f px, %d points" % (
        (new - old).min(), (new - old).max(), (share > 0).sum()))
    print("retirés :", clear(info, props))
    glow(info, base, out)
    write(info, layers, props, out)
    marks(base, out)


if __name__ == "__main__":
    build(*sys.argv[1:2])
